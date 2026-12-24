import { CellBuffer } from './cell-buffer';
import { type AnsiColors, readableOn, sgr } from './backends/ansi';
import { type Charset, encodeGlyph, glyphBytes, glyphFor } from './charset';
import { type Color, alpha, named } from '../core/color';

/** What a stretch of the byte stream does. */
export type WireKind = 'clear' | 'move' | 'color' | 'text' | 'reset';

/** A stretch of a WireFrame's bytes, `start` to `end` (exclusive). */
export interface WireSpan {
  kind: WireKind;
  start: number;
  end: number;
  /** For 'color': the colors it sets (what the cell asked for, before the terminal's palette rounds it). */
  fg?: Color;
  bg?: Color;
}

/** One frame on the wire. */
export interface WireFrame {
  bytes: Uint8Array;
  spans: WireSpan[];
  /** Bytes by kind; they add up to bytes.length. */
  bytesBy: Record<WireKind, number>;
  /** Cells sent (changed since the last frame, or all of them on a full frame). */
  cells: number;
  /** Whether the frame clears the screen and sends every cell. */
  full: boolean;
}

export interface TerminalSerializerOptions {
  colors?: AnsiColors;
  charset?: Charset;
  /** Background for cells whose bg alpha is 0. Default black, like the canvas. */
  clearColor?: Color;
}

/** Unchanged cells worth re-sending instead of a cursor move over them. */
const MAX_REWRITE = 6;

/**
 * Turns a CellBuffer into the bytes a terminal needs to show it, using only the
 * most portable escape sequences: clear screen (`ESC[2J`), cursor home and
 * absolute row/column (`ESC[H`, `ESC[r;cH`), relative moves (`ESC[nA` up,
 * `B` down, `C` right, `D` left, and carriage return), and SGR colors given
 * explicitly for foreground and background every time they change (`38;2`
 * truecolor, `38;5` 256-color, `30-37`/`90-97` 16-color). No scroll regions,
 * no private modes, no synchronized output.
 *
 * Like the terminal backend it only sends cells that changed since the last
 * frame and picks the shortest way to the next one: an absolute jump, a
 * relative move, or re-sending a few unchanged cells in between.
 *
 * Every frame comes with spans that say which bytes move the cursor, set
 * colors or carry glyphs, for the wire inspector.
 */
export class TerminalSerializer {
  private readonly previous: CellBuffer;
  private _colors: AnsiColors;
  private _charset: Charset;
  private readonly clearColor: Color;
  private forceFull = true;
  private readonly codes = new Map<string, string>();

  constructor(
    readonly cols: number,
    readonly rows: number,
    options: TerminalSerializerOptions = {},
  ) {
    this.previous = new CellBuffer(cols, rows);
    this._colors = options.colors ?? 'truecolor';
    this._charset = options.charset ?? 'utf8';
    this.clearColor = options.clearColor ?? named.black;
  }

  get colors(): AnsiColors {
    return this._colors;
  }
  /** Changing the color mode redraws everything on the next frame. */
  set colors(c: AnsiColors) {
    if (c !== this._colors) this.reset();
    this._colors = c;
  }

  get charset(): Charset {
    return this._charset;
  }
  /** Changing the charset redraws everything on the next frame. */
  set charset(c: Charset) {
    if (c !== this._charset) this.reset();
    this._charset = c;
  }

  /** Send the whole screen next frame, as after connecting or a resize. */
  reset(): void {
    this.forceFull = true;
  }

  /** The bytes that bring the terminal up to date with `buffer`; it is then counted as sent. */
  frame(buffer: CellBuffer): WireFrame {
    if (buffer.cols !== this.cols || buffer.rows !== this.rows) throw new Error(`TerminalSerializer is ${this.cols} x ${this.rows}, buffer is ${buffer.cols} x ${buffer.rows}`);
    const { previous, cols } = this;
    const full = this.forceFull;
    const w = new Writer();
    if (full) {
      w.ascii('reset', '\x1b[0m');
      w.ascii('clear', '\x1b[2J');
      w.ascii('move', '\x1b[H');
    }
    let cells = 0;
    // Colors are compared by the code sent, so two colors the palette rounds alike need no change.
    let curFg = '';
    let curBg = '';
    // The terminal's cursor in cells; -1 when unknown (after the last column it may wrap or not).
    let cx = full ? 0 : -1;
    let cy = full ? 0 : -1;
    const cell = { glyph: 32, fg: 0, bg: 0 };
    const gap = { glyph: 32, fg: 0, bg: 0 };
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (!full && !buffer.cellDiffers(previous, i)) continue;
        cells++;
        resolveCell(buffer, i, this.clearColor, this._charset, cell);
        const bg = this.code(cell.bg, false);
        // A blank cell needs no foreground change.
        const fg = cell.glyph === 32 && curFg !== '' ? curFg : this.fgCode(cell.fg, cell.bg);
        if (cx !== x || cy !== y) this.moveTo(w, buffer, cx, cy, x, y, curFg, curBg, gap);
        if (fg !== curFg || bg !== curBg) {
          const parts: string[] = [];
          if (fg !== curFg) parts.push(fg);
          if (bg !== curBg) parts.push(bg);
          w.ascii('color', `\x1b[${parts.join(';')}m`, fg !== curFg ? cell.fg : undefined, bg !== curBg ? cell.bg : undefined);
          curFg = fg;
          curBg = bg;
        }
        w.glyph(cell.glyph, this._charset);
        cx = x + 1 < cols ? x + 1 : -1;
        cy = x + 1 < cols ? y : -1;
      }
    }
    previous.copyFrom(buffer);
    this.forceFull = false;
    if (cells > 0 || full) w.ascii('reset', '\x1b[0m');
    return w.finish(cells, full);
  }

  /** The shortest of: absolute position, relative moves, or re-sending unchanged cells in between. */
  private moveTo(w: Writer, buffer: CellBuffer, cx: number, cy: number, x: number, y: number, curFg: string, curBg: string, gap: { glyph: number; fg: number; bg: number }): void {
    const abs = x === 0 && y === 0 ? '\x1b[H' : `\x1b[${y + 1};${x + 1}H`;
    if (cx < 0 || cy < 0) {
      w.ascii('move', abs);
      return;
    }
    // Same row, a few cells ahead: send the unchanged cells again if they need no color change.
    if (cy === y && x > cx && x - cx <= MAX_REWRITE) {
      let bytes = 0;
      let ok = true;
      for (let gx = cx; gx < x && ok; gx++) {
        resolveCell(buffer, y * this.cols + gx, this.clearColor, this._charset, gap);
        ok = this.code(gap.bg, false) === curBg && (gap.glyph === 32 || this.fgCode(gap.fg, gap.bg) === curFg);
        bytes += glyphBytes(gap.glyph, this._charset);
      }
      if (ok && bytes < relative(cx, cy, x, y).length) {
        for (let gx = cx; gx < x; gx++) {
          resolveCell(buffer, y * this.cols + gx, this.clearColor, this._charset, gap);
          w.glyph(gap.glyph, this._charset);
        }
        return;
      }
    }
    const rel = relative(cx, cy, x, y);
    const cr = '\r' + relative(0, cy, x, y);
    const best = [abs, rel, cr].reduce((a, b) => (b.length < a.length ? b : a));
    w.ascii('move', best);
  }

  private fgCode(c: Color, bg: Color): string {
    return this.code(readableOn(c, bg, this._colors), true);
  }

  private code(c: Color, fg: boolean): string {
    const key = `${this._colors}${fg ? 'f' : 'b'}${c}`;
    let s = this.codes.get(key);
    if (s === undefined) this.codes.set(key, (s = sgr(c, this._colors, fg)));
    return s;
  }
}

/** Relative cursor move from (cx, cy) to (x, y): up/down then right/left. */
function relative(cx: number, cy: number, x: number, y: number): string {
  const n = (k: number) => (k === 1 ? '' : String(k));
  let s = '';
  if (y > cy) s += `\x1b[${n(y - cy)}B`;
  else if (y < cy) s += `\x1b[${n(cy - y)}A`;
  if (x > cx) s += `\x1b[${n(x - cx)}C`;
  else if (x < cx) s += `\x1b[${n(cx - x)}D`;
  return s;
}

/**
 * What cell `i` looks like on an opaque terminal: the glyph after charset
 * fallback, and colors with alpha blended over the background and clear color.
 * A blank cell (space, or invisible ink) gets its background as foreground.
 */
export function resolveCell(buffer: CellBuffer, i: number, clearColor: Color, charset: Charset, out: { glyph: number; fg: number; bg: number }): void {
  const bgRaw = buffer.bg[i]!;
  const a = alpha(bgRaw);
  const bg = a === 0 ? clearColor : a === 255 ? bgRaw : blendOver(bgRaw, clearColor);
  let glyph = buffer.glyph[i]!;
  let fg = buffer.fg[i]!;
  if (glyph === 32 || alpha(fg) === 0) {
    glyph = 32;
    fg = bg;
  } else {
    glyph = glyphFor(glyph, charset);
    if (glyph === 32) fg = bg;
    else if (alpha(fg) !== 255) fg = blendOver(fg, bg);
  }
  out.glyph = glyph;
  out.fg = fg >>> 0;
  out.bg = bg >>> 0;
}

/** `top` drawn over an opaque `under` by its alpha. */
function blendOver(top: Color, under: Color): Color {
  const a = alpha(top) / 255;
  const mix = (shift: number) => Math.round(((top >>> shift) & 255) * a + ((under >>> shift) & 255) * (1 - a));
  return ((mix(24) << 24) | (mix(16) << 16) | (mix(8) << 8) | 255) >>> 0;
}

/** One full frame of `buffer` as terminal bytes (clear screen, then every cell). */
export function serializeGrid(buffer: CellBuffer, options: TerminalSerializerOptions = {}): WireFrame {
  return new TerminalSerializer(buffer.cols, buffer.rows, options).frame(buffer);
}

/** Growable byte array that records spans as it goes; neighbouring glyphs share one 'text' span. */
class Writer {
  private bytes = new Uint8Array(4096);
  private length = 0;
  private readonly spans: WireSpan[] = [];
  private readonly by: Record<WireKind, number> = { clear: 0, move: 0, color: 0, text: 0, reset: 0 };

  push(...bs: number[]): void {
    for (const b of bs) {
      if (this.length === this.bytes.length) {
        const grown = new Uint8Array(this.bytes.length * 2);
        grown.set(this.bytes);
        this.bytes = grown;
      }
      this.bytes[this.length++] = b;
    }
  }

  ascii(kind: WireKind, s: string, fg?: Color, bg?: Color): void {
    const start = this.length;
    for (let k = 0; k < s.length; k++) this.push(s.charCodeAt(k));
    const span: WireSpan = { kind, start, end: this.length };
    if (fg !== undefined) span.fg = fg;
    if (bg !== undefined) span.bg = bg;
    this.spans.push(span);
    this.by[kind] += s.length;
  }

  glyph(cp: number, charset: Charset): void {
    const start = this.length;
    encodeGlyph(cp, charset, this);
    const last = this.spans[this.spans.length - 1];
    if (last && last.kind === 'text' && last.end === start) last.end = this.length;
    else this.spans.push({ kind: 'text', start, end: this.length });
    this.by.text += this.length - start;
  }

  finish(cells: number, full: boolean): WireFrame {
    return { bytes: this.bytes.slice(0, this.length), spans: this.spans, bytesBy: this.by, cells, full };
  }
}
