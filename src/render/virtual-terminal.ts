import { CellBuffer } from './cell-buffer';
import { xtermColor } from './backends/ansi';
import { type Charset, CharsetDecoder } from './charset';
import { type Color, named } from '../core/color';

export interface VirtualTerminalOptions {
  /** How the terminal reads glyph bytes. `mojibake` reads Windows-1252. */
  charset?: Charset;
  /** Colors after `ESC[0m`, `39` and `49`. */
  defaultFg?: Color;
  defaultBg?: Color;
}

/** Parser states. */
const State = { Ground: 0, Escape: 1, Csi: 2 } as const;

/**
 * A small terminal emulator that reads the bytes TerminalSerializer (or
 * AnsiRenderer) sends and draws them into its own CellBuffer, so a page can
 * show what a real terminal would: palette rounding, charset fallbacks,
 * mojibake and all. It understands what those send and a little more:
 * CR, LF, BS, TAB; CSI H/f, A, B, C, D, G, d, J, K and SGR (0, 39, 49,
 * 30-37, 40-47, 90-97, 100-107, 38;5 / 48;5, 38;2 / 48;2). Anything else is
 * skipped. Bytes may arrive in pieces of any size.
 *
 * Like xterm, writing in the last column leaves the cursor there with a wrap
 * pending; the next glyph goes to the start of the next row, and past the last
 * row the screen scrolls up.
 */
export class VirtualTerminal {
  readonly screen: CellBuffer;
  cursorX = 0;
  cursorY = 0;
  private fg: Color;
  private bg: Color;
  private readonly defaultFg: Color;
  private readonly defaultBg: Color;
  private readonly decoder: CharsetDecoder;
  private state: number = State.Ground;
  private params = '';
  private pendingWrap = false;
  /** Bytes read since creation or reset. */
  bytesRead = 0;

  constructor(cols: number, rows: number, options: VirtualTerminalOptions = {}) {
    this.screen = new CellBuffer(cols, rows);
    this.defaultFg = options.defaultFg ?? named.white;
    this.defaultBg = options.defaultBg ?? named.black;
    this.fg = this.defaultFg;
    this.bg = this.defaultBg;
    this.decoder = new CharsetDecoder(options.charset ?? 'utf8');
    this.screen.clear(32, this.defaultFg, this.defaultBg);
  }

  get charset(): Charset {
    return this.decoder.charset;
  }
  set charset(c: Charset) {
    this.decoder.charset = c;
    this.decoder.reset();
  }

  /** Power-cycle: blank screen, cursor home, default colors. */
  reset(): void {
    this.screen.clear(32, this.defaultFg, this.defaultBg);
    this.cursorX = this.cursorY = 0;
    this.fg = this.defaultFg;
    this.bg = this.defaultBg;
    this.state = State.Ground;
    this.pendingWrap = false;
    this.decoder.reset();
    this.bytesRead = 0;
  }

  /** Read bytes `start` to `end` of `bytes`. */
  feed(bytes: Uint8Array, start = 0, end = bytes.length): void {
    for (let k = start; k < end; k++) this.byte(bytes[k]!);
    this.bytesRead += end - start;
  }

  /** Read a string of byte values (char codes 0 to 255) or plain ASCII. */
  write(s: string): void {
    for (let k = 0; k < s.length; k++) this.byte(s.charCodeAt(k) & 255);
    this.bytesRead += s.length;
  }

  private byte(b: number): void {
    if (this.state === State.Escape) {
      if (b === 0x5b) {
        this.state = State.Csi;
        this.params = '';
      } else this.state = State.Ground; // other escapes (ESC 7, ESC c...) are not used by the wire
      return;
    }
    if (this.state === State.Csi) {
      if (b >= 0x40 && b <= 0x7e) {
        this.state = State.Ground;
        this.csi(String.fromCharCode(b), this.params);
      } else if (b >= 0x20 && b < 0x40) this.params += String.fromCharCode(b);
      else if (b === 0x1b) this.state = State.Escape;
      else if (b >= 0x80 || b < 0x20) this.state = State.Ground; // a broken sequence ends
      return;
    }
    if (b === 0x1b) {
      this.decoder.reset();
      this.state = State.Escape;
      return;
    }
    if (b < 0x20 && !this.decoder.glyphControl(b)) {
      this.control(b);
      return;
    }
    const cp = this.decoder.push(b);
    if (cp >= 0) this.put(cp);
  }

  private control(b: number): void {
    switch (b) {
      case 0x0d:
        this.cursorX = 0;
        this.pendingWrap = false;
        break;
      case 0x0a:
      case 0x0b:
      case 0x0c:
        this.lineFeed();
        break;
      case 0x08:
        if (this.cursorX > 0) this.cursorX--;
        this.pendingWrap = false;
        break;
      case 0x09:
        this.cursorX = Math.min(this.screen.cols - 1, (Math.floor(this.cursorX / 8) + 1) * 8);
        break;
    }
  }

  private put(cp: number): void {
    const s = this.screen;
    if (this.pendingWrap) {
      this.pendingWrap = false;
      this.cursorX = 0;
      this.lineFeed();
    }
    const i = this.cursorY * s.cols + this.cursorX;
    s.glyph[i] = cp;
    s.fg[i] = this.fg;
    s.bg[i] = this.bg;
    if (this.cursorX === s.cols - 1) this.pendingWrap = true;
    else this.cursorX++;
  }

  private lineFeed(): void {
    const s = this.screen;
    if (this.cursorY < s.rows - 1) {
      this.cursorY++;
      return;
    }
    // Scroll up one row, the new row blank in the current background.
    const n = s.cols * (s.rows - 1);
    s.glyph.copyWithin(0, s.cols);
    s.fg.copyWithin(0, s.cols);
    s.bg.copyWithin(0, s.cols);
    s.glyph.fill(32, n);
    s.fg.fill(this.fg, n);
    s.bg.fill(this.bg, n);
  }

  private csi(final: string, raw: string): void {
    if (raw.startsWith('?') || raw.startsWith('>') || raw.startsWith('=')) return; // private modes: ignored
    const p = raw.split(';').map((v) => (v === '' ? NaN : Number(v)));
    const n = (k: number, d = 1) => (Number.isFinite(p[k]) && p[k]! > 0 ? p[k]! : d);
    const s = this.screen;
    const clampX = (x: number) => Math.max(0, Math.min(s.cols - 1, x));
    const clampY = (y: number) => Math.max(0, Math.min(s.rows - 1, y));
    switch (final) {
      case 'H':
      case 'f':
        this.cursorY = clampY(n(0) - 1);
        this.cursorX = clampX(n(1) - 1);
        break;
      case 'A':
        this.cursorY = clampY(this.cursorY - n(0));
        break;
      case 'B':
        this.cursorY = clampY(this.cursorY + n(0));
        break;
      case 'C':
        this.cursorX = clampX(this.cursorX + n(0));
        break;
      case 'D':
        this.cursorX = clampX(this.cursorX - n(0));
        break;
      case 'G':
        this.cursorX = clampX(n(0) - 1);
        break;
      case 'd':
        this.cursorY = clampY(n(0) - 1);
        break;
      case 'J':
        this.erase(p[0] || 0, true);
        break;
      case 'K':
        this.erase(p[0] || 0, false);
        break;
      case 'm':
        this.sgr(p);
        break;
      default:
        return;
    }
    this.pendingWrap = false;
  }

  /** Erase in display (`screen`) or line: 0 to the end, 1 to the start, 2 all. Blank cells take the current background. */
  private erase(mode: number, screen: boolean): void {
    const s = this.screen;
    const here = this.cursorY * s.cols + this.cursorX;
    const lineStart = this.cursorY * s.cols;
    let from = 0;
    let to = s.size;
    if (screen) {
      if (mode === 0) from = here;
      else if (mode === 1) to = here + 1;
    } else {
      from = mode === 0 ? here : lineStart;
      to = mode === 1 ? here + 1 : lineStart + s.cols;
    }
    s.glyph.fill(32, from, to);
    s.fg.fill(this.fg, from, to);
    s.bg.fill(this.bg, from, to);
  }

  private sgr(p: number[]): void {
    for (let k = 0; k < p.length; k++) {
      const v = Number.isFinite(p[k]) ? p[k]! : 0;
      if (v === 0) {
        this.fg = this.defaultFg;
        this.bg = this.defaultBg;
      } else if (v === 39) this.fg = this.defaultFg;
      else if (v === 49) this.bg = this.defaultBg;
      else if (v >= 30 && v <= 37) this.fg = xtermColor(v - 30);
      else if (v >= 40 && v <= 47) this.bg = xtermColor(v - 40);
      else if (v >= 90 && v <= 97) this.fg = xtermColor(v - 82);
      else if (v >= 100 && v <= 107) this.bg = xtermColor(v - 92);
      else if (v === 38 || v === 48) {
        let c: Color | undefined;
        if (p[k + 1] === 5) {
          c = xtermColor(Math.max(0, Math.min(255, p[k + 2] ?? 0)));
          k += 2;
        } else if (p[k + 1] === 2) {
          const ch = (j: number) => Math.max(0, Math.min(255, p[k + j] ?? 0));
          c = ((ch(2) << 24) | (ch(3) << 16) | (ch(4) << 8) | 255) >>> 0;
          k += 4;
        }
        if (c !== undefined) {
          if (v === 38) this.fg = c;
          else this.bg = c;
        }
      }
      // Bold, underline, reverse and the rest are not drawn.
    }
  }
}

/** How close a terminal screen is to the frame it was sent. */
export interface ScreenParity {
  cells: number;
  /** Cells showing the same glyph as the source (blanks count as the same). */
  glyphsMatch: number;
  /** Mean color error over all cells, 0 (exact) to 1, foreground and background weighted alike. */
  colorError: number;
}

/**
 * Compare a terminal screen with the CellBuffer the browser draws. Source
 * colors with alpha are blended over `clearColor` first, as the wire does.
 */
export function compareScreens(source: CellBuffer, screen: CellBuffer, clearColor: Color = named.black): ScreenParity {
  const cells = Math.min(source.size, screen.size);
  let glyphsMatch = 0;
  let err = 0;
  for (let i = 0; i < cells; i++) {
    const sa = source.bg[i]! & 255;
    const bg = sa === 0 ? clearColor : sa === 255 ? source.bg[i]! : mix(source.bg[i]!, clearColor, sa / 255);
    const blank = source.glyph[i] === 32 || (source.fg[i]! & 255) === 0;
    const fa = source.fg[i]! & 255;
    const fg = blank ? bg : fa === 255 ? source.fg[i]! : mix(source.fg[i]!, bg, fa / 255);
    const tBlank = screen.glyph[i] === 32;
    if (blank ? tBlank : screen.glyph[i] === source.glyph[i]) glyphsMatch++;
    err += distance(bg, screen.bg[i]!);
    if (!blank || !tBlank) err += distance(fg, tBlank ? screen.bg[i]! : screen.fg[i]!);
  }
  return { cells, glyphsMatch, colorError: cells ? err / (cells * 2) : 0 };
}

function mix(top: Color, under: Color, a: number): Color {
  const m = (sh: number) => Math.round(((top >>> sh) & 255) * a + ((under >>> sh) & 255) * (1 - a));
  return ((m(24) << 24) | (m(16) << 16) | (m(8) << 8) | 255) >>> 0;
}

/** RGB distance scaled to 0..1. */
function distance(a: Color, b: Color): number {
  const d = (sh: number) => ((a >>> sh) & 255) - ((b >>> sh) & 255);
  return Math.sqrt(d(24) ** 2 + d(16) ** 2 + d(8) ** 2) / 441.673;
}
