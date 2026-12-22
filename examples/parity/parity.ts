import {
  type AnsiColors,
  Canvas2DRenderer,
  type Charset,
  CharsetDecoder,
  type SketchHandle,
  TerminalSerializer,
  VirtualTerminal,
  type WireFrame,
  type WireKind,
  compareScreens,
  serializeGrid,
  sketch,
  toCss,
} from '../../src';
import { startAnalytics } from '../site/analytics';
import { mountCrtToggle } from '../site/crt-toggle';
import { demos } from '../sketches';
import { techCredits } from '../sketches/credits';
import { parityTorus } from './scene';

startAnalytics('/parity', 'Terminal parity');
mountCrtToggle();

const COLS = 80;
const ROWS = 45;
const FONT = 10;
/** Bytes of the stream shown at once; more would make the page sluggish. */
const VIEW_BYTES = 3072;
/** 8 data bits, a start bit and a stop bit (8N1). */
const BITS_PER_BYTE = 10;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

// Scenes: any built-in game or demo on the usual 80 x 45 grid that a terminal can run.
const scenes = [
  { id: 'torus', title: 'Parity torus', setup: parityTorus, credits: techCredits(), bindings: undefined },
  ...demos.filter((d) => !d.browserOnly && !d.scriptFont && !d.screen),
];
const sceneSelect = $<HTMLSelectElement>('scene');
for (const d of scenes) sceneSelect.append(new Option(d.title, d.id));

const state = {
  scene: scenes.some((d) => d.id === params.get('scene')) ? params.get('scene')! : 'torus',
  colors: (params.get('colors') as AnsiColors) ?? 'truecolor',
  charset: (params.get('charset') as Charset) ?? 'utf8',
  baud: Number(params.get('baud') ?? 0),
  hex: false,
  frozen: false,
};
if (!['truecolor', '256', '16'].includes(state.colors)) state.colors = 'truecolor';
if (!['utf8', 'cp437', 'ascii', 'mojibake'].includes(state.charset)) state.charset = 'utf8';
if (![0, 300, 2400].includes(state.baud)) state.baud = 0;
sceneSelect.value = state.scene;

// The terminal: an emulator reading the wire, drawn by the same canvas backend.
const serializer = new TerminalSerializer(COLS, ROWS, { colors: state.colors, charset: state.charset });
const vt = new VirtualTerminal(COLS, ROWS, { charset: state.charset });
const termCanvas = document.createElement('canvas');
termCanvas.className = 'natyalipi';
$('terminal').append(termCanvas);
const termRenderer = new Canvas2DRenderer(vt.screen, termCanvas, { fontSize: FONT });

let source: SketchHandle | undefined;
function startScene(id: string): void {
  source?.stop();
  const demo = scenes.find((d) => d.id === id) ?? scenes[0]!;
  state.scene = demo.id;
  source = sketch({ cols: COLS, rows: ROWS, fontSize: FONT, credits: demo.credits, bindings: demo.bindings, splash: false }, demo.setup, $('browser'));
  restartWire();
}

/** What is on the wire now: a frame and how much of it the terminal has read. */
let sending: { frame: WireFrame; sent: number } | undefined;
let budget = 0;
/** Bytes and frames delivered, for the rates. */
const delivered: { t: number; bytes: number; frame: boolean }[] = [];
let totalBytes = 0;

function restartWire(): void {
  serializer.colors = state.colors;
  serializer.charset = state.charset;
  serializer.reset();
  vt.charset = state.charset;
  vt.reset();
  termRenderer.invalidate();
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
  const done = end === sending.frame.bytes.length;
  delivered.push({ t, bytes: end - sending.sent, frame: done });
  totalBytes += end - sending.sent;
  sending.sent = end;
}

let lastT = performance.now();
let lastView = -1;
function tick(t: number): void {
  const dt = Math.min(0.25, (t - lastT) / 1000);
  lastT = t;
  if (source) {
    if (state.baud === 0) {
      // Instant: every frame the browser draws goes out whole.
      const frame = serializer.frame(source.g.buffer);
      if (frame.bytes.length > 0) {
        sending = { frame, sent: 0 };
        deliver(frame.bytes.length, t);
      }
    } else {
      // A slow line: the next frame is taken only once this one is through, so the terminal drops frames.
      if (!sending || sending.sent === sending.frame.bytes.length) {
        const frame = serializer.frame(source.g.buffer);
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
  termRenderer.present();
  while (delivered.length && delivered[0]!.t < t - 1000) delivered.shift();
  if (t - lastView > 250) {
    lastView = t;
    showStats();
    if (!state.frozen) showStream();
  }
  requestAnimationFrame(tick);
}

// ---- stats ----

const KINDS: WireKind[] = ['clear', 'move', 'color', 'text', 'reset'];
const NAMES: Record<WireKind, string> = { clear: 'clear', move: 'cursor moves', color: 'color codes', text: 'glyphs', reset: 'reset' };
const fmt = (n: number) => n.toLocaleString('en-US');

function duration(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 90) return `${seconds.toFixed(1)} s`;
  const m = Math.floor(seconds / 60);
  return m < 90 ? `${m} min ${Math.round(seconds % 60)} s` : `${(seconds / 3600).toFixed(1)} h`;
}

function showStats(): void {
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
  const stats = $('wire-stats');
  stats.replaceChildren(
    ...rows.flatMap(([k, v]) => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      return [dt, dd];
    }),
  );
  // Proportions of the frame by kind, as a strip.
  const mix = $('wire-mix');
  mix.replaceChildren(
    ...(f ? KINDS.filter((k) => f.bytesBy[k] > 0) : []).map((k) => {
      const s = document.createElement('span');
      s.className = `w-${k}`;
      s.style.flexGrow = String(f!.bytesBy[k]);
      s.title = `${NAMES[k]}: ${fmt(f!.bytesBy[k])} B`;
      return s;
    }),
  );
  if (source) {
    const p = compareScreens(source.g.buffer, vt.screen);
    $('parity-score').textContent = `parity: ${((100 * p.glyphsMatch) / p.cells).toFixed(1)}% of cells show the same glyph · color error ${(100 * p.colorError).toFixed(1)}%`;
  }
}

// ---- stream view ----

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hex2 = (b: number) => `\\x${b.toString(16).padStart(2, '0').toUpperCase()}`;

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
  const pre = $('wire-stream');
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

function segmented(id: string, get: () => string, set: (v: string) => void): void {
  const box = $(id);
  const buttons = [...box.querySelectorAll('button')];
  const mark = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === get())));
  for (const b of buttons) {
    b.addEventListener('click', () => {
      set(b.dataset.v!);
      mark();
      b.blur(); // keep keys for the scene
    });
  }
  mark();
}

function caption(): void {
  const c = { truecolor: '24-bit color', '256': '256-color palette', '16': '16 colors' }[state.colors];
  const s = { utf8: 'UTF-8', cp437: 'code page 437', ascii: '7-bit ASCII', mojibake: 'sent as UTF-8, read as Latin-1' }[state.charset];
  $('terminal-caption').textContent = `terminal · ${c} · ${s}${state.baud ? ` · ${fmt(state.baud)} baud` : ''}`;
  const url = new URL(location.href);
  url.searchParams.set('scene', state.scene);
  url.searchParams.set('colors', state.colors);
  url.searchParams.set('charset', state.charset);
  url.searchParams.set('baud', String(state.baud));
  history.replaceState(null, '', url);
}

segmented('colors', () => state.colors, (v) => {
  state.colors = v as AnsiColors;
  restartWire();
  caption();
});
segmented('charset', () => state.charset, (v) => {
  state.charset = v as Charset;
  restartWire();
  caption();
});
segmented('baud', () => String(state.baud), (v) => {
  state.baud = Number(v);
  // A new line speed starts over with a full frame, as after dialing in.
  restartWire();
  caption();
});
sceneSelect.addEventListener('change', () => {
  startScene(sceneSelect.value);
  sceneSelect.blur();
  caption();
});
$<HTMLInputElement>('hex').addEventListener('change', (e) => {
  state.hex = (e.target as HTMLInputElement).checked;
  showStream();
});
$('freeze').addEventListener('click', () => {
  state.frozen = !state.frozen;
  $('freeze').textContent = state.frozen ? 'unfreeze view' : 'freeze view';
  if (!state.frozen) showStream();
});
$('download').addEventListener('click', () => {
  if (!source) return;
  const frame = serializeGrid(source.g.buffer, { colors: state.colors, charset: state.charset === 'mojibake' ? 'utf8' : state.charset });
  const blob = new Blob([frame.bytes as BlobPart], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `natyalipi-${state.scene}-${state.colors}-${state.charset === 'mojibake' ? 'utf8' : state.charset}.ans`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

startScene(state.scene);
caption();
requestAnimationFrame(tick);
// For smoke tests and debugging from the console.
(window as unknown as { parity: unknown }).parity = { state, serializer, vt, source: () => source };
