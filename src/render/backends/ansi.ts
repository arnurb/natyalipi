import { CellBuffer } from '../cell-buffer';
import type { Renderer } from '../renderer';
import { type Color, alpha, named } from '../../core/color';

/** Colors the terminal can show (see platform/terminal's terminalColors). */
export type AnsiColors = 'truecolor' | '256' | '16';

export interface AnsiOptions {
  colors?: AnsiColors;
  /** Background for cells whose bg alpha is 0. Default black, like the canvas. */
  clearColor?: Color;
  /** Terminal cell of the buffer's top-left corner, 0-based. */
  originX?: number;
  originY?: number;
}

const ESC = '\x1b';
/** Synchronized output: terminals that know it show the whole frame at once, others ignore it. */
const SYNC_BEGIN = `${ESC}[?2026h`;
const SYNC_END = `${ESC}[?2026l`;

/**
 * Presents a CellBuffer in a terminal with ANSI escape codes: cursor moves,
 * 24-bit (or 256 or 16) colors and the glyphs themselves. Like the canvas
 * backend it only redraws cells that changed since the last present, and it
 * only sends a color code when the color changes, so a frame where little
 * moves is a few hundred bytes.
 *
 * Output goes to `write`; the terminal host (platform/terminal) passes stdout.
 * `frame()` returns the bytes without writing them, for tests.
 *
 * Every cell must stay one terminal column wide, so double-width glyphs
 * (katakana, CJK, emoji) are swapped for a one-column stand-in (see narrow()).
 */
export class AnsiRenderer implements Renderer {
  lastDirtyCount = 0;
  /** Bytes in the last frame, for profiling. */
  lastBytes = 0;
  colors: AnsiColors;
  private readonly previous: CellBuffer;
  private readonly clearColor: Color;
  private originX: number;
  private originY: number;
  private forceFull = true;
  private readonly fgCodes = new Map<number, string>();
  private readonly bgCodes = new Map<number, string>();

  constructor(
    private readonly buffer: CellBuffer,
    private readonly write: (data: string) => void = () => {},
    options: AnsiOptions = {},
  ) {
    this.previous = new CellBuffer(buffer.cols, buffer.rows);
    this.colors = options.colors ?? 'truecolor';
    this.clearColor = options.clearColor ?? named.black;
    this.originX = options.originX ?? 0;
    this.originY = options.originY ?? 0;
  }

  /** Move the buffer on screen (after a terminal resize). Redraws everything. */
  setOrigin(x: number, y: number): void {
    this.originX = x;
    this.originY = y;
    this.forceFull = true;
  }

  invalidate(): void {
    this.forceFull = true;
  }

  present(): void {
    const out = this.frame();
    if (out) this.write(out);
  }

  /** Build the escape codes that bring the screen up to date with the buffer, and mark it presented. */
  frame(): string {
    const { buffer, previous } = this;
    const full = this.forceFull;
    const parts: string[] = [];
    if (full) parts.push(`${ESC}[0m${ESC}[2J`);
    let dirty = 0;
    // Colors are compared by the code sent, since in 16 colors a foreground's code depends on its background.
    let curFg = '';
    let curBg = '';
    // Where the terminal's cursor is, in buffer cells; -1 when unknown.
    let cx = -1;
    let cy = -1;
    for (let y = 0; y < buffer.rows; y++) {
      for (let x = 0; x < buffer.cols; x++) {
        const i = y * buffer.cols + x;
        if (!full && !buffer.cellDiffers(previous, i)) continue;
        dirty++;
        if (cx !== x || cy !== y) parts.push(`${ESC}[${this.originY + y + 1};${this.originX + x + 1}H`);
        const bgRaw = buffer.bg[i]!;
        const bg = alpha(bgRaw) === 0 ? this.clearColor : alpha(bgRaw) === 255 ? bgRaw : blend(bgRaw, this.clearColor);
        let glyph = buffer.glyph[i]!;
        let fg = buffer.fg[i]!;
        if (glyph === 32 || alpha(fg) === 0) {
          glyph = 32;
          fg = bg;
        } else if (alpha(fg) !== 255) fg = blend(fg, bg);
        const bgCode = this.bgCode(bg);
        const fgCode = glyph === 32 && curFg !== '' ? curFg : this.fgCode(fg, bg); // a blank cell needs no foreground change
        if (fgCode !== curFg && bgCode !== curBg) parts.push(`${ESC}[${fgCode};${bgCode}m`);
        else if (fgCode !== curFg) parts.push(`${ESC}[${fgCode}m`);
        else if (bgCode !== curBg) parts.push(`${ESC}[${bgCode}m`);
        curFg = fgCode;
        curBg = bgCode;
        parts.push(glyph < 32 || (glyph >= 0x7f && glyph < 0xa0) ? ' ' : isWide(glyph) ? narrow(glyph) : String.fromCodePoint(glyph));
        cx = x + 1;
        cy = y;
      }
    }
    previous.copyFrom(buffer);
    this.forceFull = false;
    this.lastDirtyCount = dirty;
    if (parts.length === 0) {
      this.lastBytes = 0;
      return '';
    }
    const out = SYNC_BEGIN + parts.join('') + `${ESC}[0m` + SYNC_END;
    this.lastBytes = out.length;
    return out;
  }

  private fgCode(color: Color, bg: Color): string {
    const c = readableOn(color, bg, this.colors);
    let s = this.fgCodes.get(c);
    if (s === undefined) this.fgCodes.set(c, (s = sgr(c, this.colors, true)));
    return s;
  }

  private bgCode(c: Color): string {
    let s = this.bgCodes.get(c);
    if (s === undefined) this.bgCodes.set(c, (s = sgr(c, this.colors, false)));
    return s;
  }
}

/** `top` drawn over an opaque `under` by its alpha. */
function blend(top: Color, under: Color): Color {
  const a = alpha(top) / 255;
  const mix = (shift: number) => Math.round(((top >>> shift) & 255) * a + ((under >>> shift) & 255) * (1 - a));
  return ((mix(24) << 24) | (mix(16) << 16) | (mix(8) << 8) | 255) >>> 0;
}

/** Largest channel difference at which two colors count as the same on purpose, such as ink fading into its background. */
const SAME_ON_PURPOSE = 16;

/**
 * The foreground to send for ink `c` on `bg`. With 16 colors, dark ink on a dark
 * background can round to the background and vanish; it then becomes the nearest
 * palette color that still shows. Other modes, and colors a player could not
 * tell apart anyway, come back unchanged.
 */
export function readableOn(c: Color, bg: Color, colors: AnsiColors): Color {
  if (colors !== '16') return c;
  const [r, g, b] = [c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255];
  const [br, bg_, bb] = [bg >>> 24, (bg >>> 16) & 255, (bg >>> 8) & 255];
  if (Math.max(Math.abs(r - br), Math.abs(g - bg_), Math.abs(b - bb)) <= SAME_ON_PURPOSE) return c;
  const under = nearest16(br, bg_, bb);
  return nearest16(r, g, b) === under ? xtermColor(nearest16(r, g, b, under)) : c;
}

/** SGR parameters for an opaque color as foreground or background. */
export function sgr(c: Color, colors: AnsiColors, fg: boolean): string {
  const r = c >>> 24;
  const g = (c >>> 16) & 255;
  const b = (c >>> 8) & 255;
  if (colors === 'truecolor') return `${fg ? 38 : 48};2;${r};${g};${b}`;
  if (colors === '256') return `${fg ? 38 : 48};5;${xterm256(r, g, b)}`;
  const i = nearest16(r, g, b);
  return String(i < 8 ? (fg ? 30 : 40) + i : (fg ? 90 : 100) + i - 8);
}

const CUBE = [0, 95, 135, 175, 215, 255];
const cubeIndex = (v: number) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40)));

/** Nearest color in the xterm 256-color palette (the 6x6x6 cube or the gray ramp). */
export function xterm256(r: number, g: number, b: number): number {
  const ri = cubeIndex(r);
  const gi = cubeIndex(g);
  const bi = cubeIndex(b);
  const cr = CUBE[ri]!;
  const cg = CUBE[gi]!;
  const cb = CUBE[bi]!;
  const avg = (r + g + b) / 3;
  const grayIndex = avg > 238 ? 23 : Math.max(0, Math.round((avg - 8) / 10));
  const gv = 8 + grayIndex * 10;
  const d = (x: number, y: number, z: number) => (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
  return d(gv, gv, gv) < d(cr, cg, cb) ? 232 + grayIndex : 16 + 36 * ri + 6 * gi + bi;
}

const BASIC16 = [
  [0, 0, 0], [205, 0, 0], [0, 205, 0], [205, 205, 0], [0, 0, 238], [205, 0, 205], [0, 205, 205], [229, 229, 229],
  [127, 127, 127], [255, 0, 0], [0, 255, 0], [255, 255, 0], [92, 92, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255],
];

/** The color a terminal shows for palette entry `n` (0 to 255): the xterm defaults, the 6x6x6 cube and the gray ramp. */
export function xtermColor(n: number): Color {
  let r: number, g: number, b: number;
  if (n < 16) [r, g, b] = BASIC16[n] as [number, number, number];
  else if (n < 232) [r, g, b] = [CUBE[Math.floor((n - 16) / 36)]!, CUBE[Math.floor((n - 16) / 6) % 6]!, CUBE[(n - 16) % 6]!];
  else r = g = b = 8 + (n - 232) * 10;
  return ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;
}

function nearest16(r: number, g: number, b: number, except = -1): number {
  let best = 0;
  let bestD = Infinity;
  BASIC16.forEach(([x, y, z], i) => {
    const d = (r - x!) ** 2 + (g - y!) ** 2 + (b - z!) ** 2;
    if (d < bestD && i !== except) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

const KATAKANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワンヲー';
const HALFWIDTH = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝｦｰ';

/**
 * A one-cell stand-in for a glyph terminals draw two cells wide, which would
 * push the rest of the row out of line: halfwidth katakana for katakana, ASCII
 * for fullwidth ASCII, and '?' for anything else (CJK, emoji).
 */
export function narrow(c: number): string {
  if (c >= 0xff01 && c <= 0xff5e) return String.fromCharCode(c - 0xfee0);
  const k = KATAKANA.indexOf(String.fromCharCode(c));
  return k >= 0 ? HALFWIDTH[k]! : '?';
}

/** East Asian wide and emoji code points, which terminals draw two cells wide. */
export function isWide(c: number): boolean {
  return (
    (c >= 0x1100 && c <= 0x115f) ||
    (c >= 0x2e80 && c <= 0xa4cf && c !== 0x303f) ||
    (c >= 0xac00 && c <= 0xd7a3) ||
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0xfe30 && c <= 0xfe4f) ||
    (c >= 0xff00 && c <= 0xff60) ||
    (c >= 0xffe0 && c <= 0xffe6) ||
    (c >= 0x1f300 && c <= 0x1faff) ||
    (c >= 0x20000 && c <= 0x3fffd)
  );
}
