import {
  type AnsiColors,
  Canvas2DRenderer,
  type CellBuffer,
  type Charset,
  CharsetDecoder,
  TerminalSerializer,
  VirtualTerminal,
  type WireFrame,
  type WireKind,
  compareScreens,
  serializeGrid,
  toCss,
} from '../../src';

/** Bytes of the stream shown at once; more would make the page sluggish. */
const VIEW_BYTES = 3072;
/** 8 data bits, a start bit and a stop bit (8N1). */
const BITS_PER_BYTE = 10;

export interface ParityState {
  colors: AnsiColors;
  charset: Charset;
  baud: number;
}

export interface ParityInspectorOptions {
  /** The grid the browser shows; read every frame. */
  source: () => CellBuffer | undefined;
  cols: number;
  rows: number;
  /** Font size of the emulated terminal, in CSS pixels. */
  fontSize: number;
  /** Where the color and charset switches go. */
  controls: HTMLElement;
  /** Where the terminal screen (a figure) goes. */
  screen: HTMLElement;
  /** Where the parity score and the wire inspector go. */
  inspector: HTMLElement;
  /** Starting modes (from the URL, say). */
  initial?: Partial<ParityState>;
  /** Name used for the downloaded .ans file. */
  name?: () => string;
  /** Called when a mode changes, e.g. to keep the URL in step. */
  onChange?: (state: ParityState) => void;
  /** Whether the wire inspector starts open. Default true. */
  inspectorOpen?: boolean;
}

export interface ParityInspector {
  readonly state: ParityState;
  readonly serializer: TerminalSerializer;
  readonly vt: VirtualTerminal;
  /** Start over with a full frame, e.g. after the source changes. */
  restart(): void;
  /** Stop or resume the loop; while stopped nothing is serialized (for a closed panel). */
  setActive(on: boolean): void;
}

const KINDS: WireKind[] = ['clear', 'move', 'color', 'text', 'reset'];
const NAMES: Record<WireKind, string> = { clear: 'clear', move: 'cursor moves', color: 'color codes', text: 'glyphs', reset: 'reset' };
const fmt = (n: number) => n.toLocaleString('en-US');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hex2 = (b: number) => `\\x${b.toString(16).padStart(2, '0').toUpperCase()}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A row of toggle buttons; `values` are [value, label, title?]. */
function segmented(legend: string, values: [string, string, string?][]): { box: HTMLFieldSetElement; buttons: HTMLButtonElement[] } {
  const box = el('fieldset', 'seg');
  box.append(el('legend', undefined, legend));
  const buttons = values.map(([v, label, title]) => {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.dataset.v = v;
    if (title) b.title = title;
    return b;
  });
  box.append(...buttons);
  return { box, buttons };
}

function duration(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 90) return `${seconds.toFixed(1)} s`;
  const m = Math.floor(seconds / 60);
  return m < 90 ? `${m} min ${Math.round(seconds % 60)} s` : `${(seconds / 3600).toFixed(1)} h`;
}

/**
 * The terminal side of the parity view, ready to mount on any page with a
 * live CellBuffer: color and charset switches, an emulated terminal fed by
 * TerminalSerializer, a parity score, and the wire inspector (highlighted
 * byte stream, bytes per frame, a 300 / 2400 baud / instant line).
 */
export function mountParityInspector(o: ParityInspectorOptions): ParityInspector {
  const state: ParityState & { hex: boolean; frozen: boolean } = {
    colors: 'truecolor',
    charset: 'utf8',
    baud: 0,
    ...o.initial,
    hex: false,
    frozen: false,
  };
  if (!['truecolor', '256', '16'].includes(state.colors)) state.colors = 'truecolor';
  if (!['utf8', 'cp437', 'ascii', 'mojibake'].includes(state.charset)) state.charset = 'utf8';
  if (![0, 300, 2400].includes(state.baud)) state.baud = 0;

  // ---- DOM ----
  const colorSeg = segmented('color', [['truecolor', 'Truecolor (Browser)'], ['256', 'ANSI 256-Color'], ['16', '16-Color']]);
  const charsetSeg = segmented('charset', [
    ['utf8', 'UTF-8'],
    ['cp437', 'CP437'],
    ['ascii', '7-bit ASCII'],
    ['mojibake', 'Mojibake (Latin-1 mismatch)', 'UTF-8 bytes read by a terminal set to Latin-1 (Windows-1252)'],
  ]);
  o.controls.append(colorSeg.box, charsetSeg.box);

  const figure = el('figure');
  const screenBox = el('div', 'screen');
  const caption = el('figcaption', undefined, 'terminal');
  figure.append(screenBox, caption);
  o.screen.append(figure);

  const score = el('p', 'parity-score');
  score.setAttribute('aria-live', 'off');
  const wire = el('details', 'wire');
  wire.open = o.inspectorOpen ?? true;
  wire.append(el('summary', undefined, 'Terminal wire inspector'));
  const bar = el('div', 'wire-bar');
  const baudSeg = segmented('line speed', [['300', '300 baud'], ['2400', '2400 baud'], ['0', 'instant']]);
  const tools = el('span', 'wire-tools');
  const hexLabel = el('label');
  const hexBox = el('input');
  hexBox.type = 'checkbox';
  hexLabel.append(hexBox, ' high bytes as hex');
  const freeze = el('button', 'tool-button', 'freeze view');
  freeze.type = 'button';
  const download = el('button', 'tool-button', 'download .ans');
  download.type = 'button';
  download.title = 'One full frame as raw bytes: cat it in a terminal';
  tools.append(hexLabel, freeze, download);
  bar.append(baudSeg.box, tools);
  const stats = el('dl', 'wire-stats');
  const mix = el('div', 'wire-mix');
  mix.setAttribute('aria-hidden', 'true');
  const legend = el('p', 'wire-legend');
  legend.innerHTML =
    '<span class="w-clear">clear</span> <span class="w-move">cursor move</span> <span class="w-color">color</span> <span class="w-text">glyphs</span> <span class="w-reset">reset</span> &middot; <code>␛</code> is the escape byte (0x1B), <code>␍</code> carriage return';
  const pre = el('pre', 'wire-stream');
  wire.append(bar, stats, mix, legend, pre);
  o.inspector.append(score, wire);

  // ---- terminal ----
  const serializer = new TerminalSerializer(o.cols, o.rows, { colors: state.colors, charset: state.charset });
  const vt = new VirtualTerminal(o.cols, o.rows, { charset: state.charset });
  const canvas = el('canvas', 'natyalipi');
  screenBox.append(canvas);
  const renderer = new Canvas2DRenderer(vt.screen, canvas, { fontSize: o.fontSize });

  /** What is on the wire now: a frame and how much of it the terminal has read. */
  let sending: { frame: WireFrame; sent: number } | undefined;
  let budget = 0;
  const delivered: { t: number; bytes: number; frame: boolean }[] = [];
  let totalBytes = 0;
  let lastView = -1;

  function restart(): void {
    serializer.colors = state.colors;
    serializer.charset = state.charset;
    serializer.reset();
    vt.charset = state.charset;
    vt.reset();
    renderer.invalidate();
    sending = undefined;
    budget = 0;
    delivered.length = 0;
    totalBytes = 0;
    lastView = -1;
  }

  function deliver(n: number, t: number): void {
    if (!sending) return;
    const end = Math.min(sending.frame.bytes.length, sending.sent + n);
    vt.feed(sending.frame.bytes, sending.sent, end);
    delivered.push({ t, bytes: end - sending.sent, frame: end === sending.frame.bytes.length });
    totalBytes += end - sending.sent;
    sending.sent = end;
  }

  let active = true;
  let raf = 0;
  let lastT = performance.now();
  function tick(t: number): void {
    const dt = Math.min(0.25, (t - lastT) / 1000);
    lastT = t;
    const src = o.source();
    if (src) {
      if (state.baud === 0) {
        // Instant: every frame the browser draws goes out whole.
        const frame = serializer.frame(src);
        if (frame.bytes.length > 0) {
          sending = { frame, sent: 0 };
          deliver(frame.bytes.length, t);
        }
      } else {
        // A slow line: the next frame is taken only once this one is through, so the terminal drops frames.
        if (!sending || sending.sent === sending.frame.bytes.length) {
          const frame = serializer.frame(src);
          if (frame.bytes.length > 0) sending = { frame, sent: 0 };
          else budget = 0;
        }
        if (sending && sending.sent < sending.frame.bytes.length) {
          budget += (dt * state.baud) / BITS_PER_BYTE;
          const n = Math.floor(budget);
          budget -= n;
          if (n > 0) deliver(n, t);
        }
      }
    }
    renderer.present();
    while (delivered.length && delivered[0]!.t < t - 1000) delivered.shift();
    if (t - lastView > 250) {
      lastView = t;
      showStats(src);
      if (!state.frozen && wire.open) showStream();
    }
    raf = requestAnimationFrame(tick);
  }

  function setActive(on: boolean): void {
    if (on === active) return;
    active = on;
    if (on) {
      // Whatever changed while stopped comes over as one full frame, as after reconnecting.
      restart();
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    } else cancelAnimationFrame(raf);
  }

  // ---- stats ----

  function showStats(src: CellBuffer | undefined): void {
    const f = sending?.frame;
    const rate = delivered.reduce((n, d) => n + d.bytes, 0);
    const fps = delivered.filter((d) => d.frame).length;
    const rows: [string, string][] = [];
    if (f) {
      rows.push(['bytes this frame', `${fmt(f.bytes.length)} B${f.full ? ' (full redraw)' : ''} · ${fmt(f.cells)} cells · ${(f.bytes.length / Math.max(1, f.cells)).toFixed(1)} B per cell`]);
      rows.push(['where they go', KINDS.filter((k) => f.bytesBy[k] > 0).map((k) => `${NAMES[k]} ${Math.round((100 * f.bytesBy[k]) / f.bytes.length)}%`).join(' · ')]);
      if (state.baud > 0) {
        const left = f.bytes.length - sending!.sent;
        rows.push(['on the wire', left > 0 ? `${fmt(sending!.sent)} / ${fmt(f.bytes.length)} B sent (${Math.floor((100 * sending!.sent) / f.bytes.length)}%) · ${duration((left * BITS_PER_BYTE) / state.baud)} to go` : 'frame sent, waiting for the next change']);
      }
      rows.push(['this frame takes', [300, 2400, 9600, 115200].map((b) => `${duration((f.bytes.length * BITS_PER_BYTE) / b)} at ${fmt(b)}`).join(' · ')]);
    } else rows.push(['bytes this frame', '…']);
    rows.push(['delivered', `${fmt(rate)} B/s · ${fps} frames/s · ${fmt(totalBytes)} B since the last mode change`]);
    stats.replaceChildren(...rows.flatMap(([k, v]) => [el('dt', undefined, k), el('dd', undefined, v)]));
    // Proportions of the frame by kind, as a strip.
    mix.replaceChildren(
      ...(f ? KINDS.filter((k) => f.bytesBy[k] > 0) : []).map((k) => {
        const s = el('span', `w-${k}`);
        s.style.flexGrow = String(f!.bytesBy[k]);
        s.title = `${NAMES[k]}: ${fmt(f!.bytesBy[k])} B`;
        return s;
      }),
    );
    if (src) {
      const p = compareScreens(src, vt.screen);
      score.textContent = `parity: ${((100 * p.glyphsMatch) / p.cells).toFixed(1)}% of cells show the same glyph · color error ${(100 * p.colorError).toFixed(1)}%`;
    }
  }

  // ---- stream view ----

  /** A glyph run as text: UTF-8 decoded, CP437 bytes shown as their glyphs, high bytes as \xNN when asked. */
  function glyphText(bytes: Uint8Array, start: number, end: number): string {
    let out = '';
    if (state.charset === 'cp437' || state.charset === 'ascii') {
      const dec = new CharsetDecoder(state.charset);
      for (let k = start; k < end; k++) {
        const b = bytes[k]!;
        out += b >= 0x20 && b < 0x80 ? String.fromCharCode(b) : state.hex ? hex2(b) : String.fromCodePoint(dec.push(b));
      }
      return esc(out);
    }
    let k = start;
    while (k < end) {
      const b = bytes[k]!;
      // A lead byte's sequence length; 1 for ASCII and for stray bytes (the view can start mid-glyph).
      const len = b < 0xc2 || b >= 0xf5 ? 1 : b < 0xe0 ? 2 : b < 0xf0 ? 3 : 4;
      if (len === 1 || k + len > end) {
        out += b < 0x80 ? esc(String.fromCharCode(b)) : hex2(b);
        k++;
        continue;
      }
      const seq = Array.from(bytes.subarray(k, k + len));
      if (state.hex) out += `<span class="w-multi">${seq.map(hex2).join('')}</span>`;
      else {
        const dec = new CharsetDecoder('utf8');
        let cp = -1;
        for (const s of seq) cp = dec.push(s);
        if (cp < 0) {
          out += seq.map(hex2).join('');
          k += len;
          continue;
        }
        out += `<span class="w-multi" title="${seq.map((s) => s.toString(16).padStart(2, '0')).join(' ')}">${esc(String.fromCodePoint(cp))}</span>`;
      }
      k += len;
    }
    return out;
  }

  function escapeText(bytes: Uint8Array, start: number, end: number): string {
    let out = '';
    for (let k = start; k < end; k++) {
      const b = bytes[k]!;
      out += b === 0x1b ? '␛' : b === 0x0d ? '␍' : String.fromCharCode(b);
    }
    return esc(out);
  }

  function showStream(): void {
    if (!sending) {
      pre.textContent = '';
      return;
    }
    const { frame, sent } = sending;
    const { bytes } = frame;
    // Instant: the start of the frame. On a slow line: a window around the byte being sent.
    const from = state.baud > 0 ? Math.max(0, Math.min(sent - VIEW_BYTES / 3, bytes.length - VIEW_BYTES)) : 0;
    const to = Math.min(bytes.length, from + VIEW_BYTES);
    const html: string[] = [];
    if (from > 0) html.push(`<span class="w-more">… ${fmt(from)} bytes before …</span>\n`);
    for (const s of frame.spans) {
      if (s.end <= from || s.start >= to) continue;
      const a = Math.max(from, s.start);
      const b = Math.min(to, s.end);
      // A span the wire is in the middle of is cut in two: sent, then waiting.
      const pieces: [number, number, boolean][] = state.baud > 0 && sent > a && sent < b ? [[a, sent, true], [sent, b, false]] : [[a, b, state.baud === 0 || b <= sent]];
      for (const [p, q, done] of pieces) {
        if (state.baud > 0 && p === sent) html.push('<span class="w-caret"></span>');
        const body = s.kind === 'text' ? glyphText(bytes, p, q) : escapeText(bytes, p, q);
        html.push(`<span class="w-${s.kind}${done ? '' : ' w-unsent'}">${body}</span>`);
      }
      if (s.kind === 'color' && s.end <= to) {
        if (s.fg !== undefined) html.push(`<i class="w-swatch" style="background:${toCss(s.fg)}" title="foreground"></i>`);
        if (s.bg !== undefined) html.push(`<i class="w-swatch w-bg" style="background:${toCss(s.bg)}" title="background"></i>`);
      }
    }
    if (to < bytes.length) html.push(`\n<span class="w-more">… ${fmt(bytes.length - to)} more bytes …</span>`);
    pre.innerHTML = html.join('');
  }

  // ---- controls ----

  function describe(): void {
    const c = { truecolor: '24-bit color', '256': '256-color palette', '16': '16 colors' }[state.colors];
    const s = { utf8: 'UTF-8', cp437: 'code page 437', ascii: '7-bit ASCII', mojibake: 'sent as UTF-8, read as Latin-1' }[state.charset];
    caption.textContent = `terminal · ${c} · ${s}${state.baud ? ` · ${fmt(state.baud)} baud` : ''}`;
    o.onChange?.({ colors: state.colors, charset: state.charset, baud: state.baud });
  }

  function wireUp(seg: { buttons: HTMLButtonElement[] }, get: () => string, set: (v: string) => void): void {
    const mark = () => seg.buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === get())));
    for (const b of seg.buttons) {
      b.addEventListener('click', () => {
        set(b.dataset.v!);
        mark();
        restart();
        describe();
        b.blur(); // keep keys for the scene
      });
    }
    mark();
  }
  wireUp(colorSeg, () => state.colors, (v) => (state.colors = v as AnsiColors));
  wireUp(charsetSeg, () => state.charset, (v) => (state.charset = v as Charset));
  // A new line speed starts over with a full frame, as after dialing in.
  wireUp(baudSeg, () => String(state.baud), (v) => (state.baud = Number(v)));
  hexBox.addEventListener('change', () => {
    state.hex = hexBox.checked;
    showStream();
  });
  freeze.addEventListener('click', () => {
    state.frozen = !state.frozen;
    freeze.textContent = state.frozen ? 'unfreeze view' : 'freeze view';
    if (!state.frozen) showStream();
  });
  wire.addEventListener('toggle', () => {
    if (wire.open && !state.frozen) showStream();
  });
  download.addEventListener('click', () => {
    const src = o.source();
    if (!src) return;
    const charset = state.charset === 'mojibake' ? 'utf8' : state.charset;
    const frame = serializeGrid(src, { colors: state.colors, charset });
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([frame.bytes as BlobPart], { type: 'application/octet-stream' }));
    a.download = `natyalipi-${o.name?.() ?? 'frame'}-${state.colors}-${charset}.ans`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  describe();
  raf = requestAnimationFrame(tick);
  return { state, serializer, vt, restart, setActive };
}
