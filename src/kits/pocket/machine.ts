import { type Color, rgb } from '../../core/color';
import type { CellBuffer } from '../../render/cell-buffer';
import { type BasicDialect, type BasicDisplay, type BasicProgram, PocketBasic, parseBasic } from './basic';

/**
 * A programmable calculator: its character LCD, its keys and how fast its
 * BASIC runs. The presets stand for the three kinds of Casio machine games
 * were typed into: the 12-column pocket computers (PB-100, FX-700P), the
 * 20-column FX-702P, and the graphing models with a 21 x 7 text screen
 * (fx-9860G). Names on the case are our own.
 */
export interface PocketModel {
  /** Name printed on the case. */
  name: string;
  /** The machines it stands for, for notes and tiles. */
  like: string;
  cols: number;
  rows: number;
  dialect: BasicDialect;
  /** BASIC statements run per second. */
  speed: number;
  /** Program memory: steps on the pocket machines, bytes on the graphing ones. */
  memory: number;
  keypad: 'pocket' | 'graph';
}

export const POCKET_12: PocketModel = { name: 'POCKET-12', like: 'PB-100, FX-700P', cols: 12, rows: 1, dialect: 'pocket', speed: 180, memory: 1568, keypad: 'pocket' };
export const POCKET_20: PocketModel = { name: 'POCKET-20', like: 'FX-702P', cols: 20, rows: 1, dialect: 'pocket', speed: 220, memory: 1680, keypad: 'pocket' };
export const GRAPH_21: PocketModel = { name: 'GRAPH-21', like: 'fx-9860G', cols: 21, rows: 7, dialect: 'casio', speed: 420, memory: 64000, keypad: 'graph' };

/** The character LCD: a grid of characters with a print cursor and an output line. */
export class PocketLcd implements BasicDisplay {
  readonly cols: number;
  readonly rows: number;
  cursorX = 0;
  cursorY = 0;
  private outLine = 0;
  private readonly cells: string[][];

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.cells = Array.from({ length: rows }, () => new Array<string>(cols).fill(' '));
  }

  clear(): void {
    for (const row of this.cells) row.fill(' ');
    this.outLine = 0;
  }

  write(text: string): void {
    for (const ch of text) {
      if (this.cursorX >= 0 && this.cursorX < this.cols) this.cells[this.cursorY]![this.cursorX] = printable(ch);
      this.cursorX++;
    }
  }

  cursor(x: number, y: number): void {
    this.cursorX = x;
    this.cursorY = Math.max(0, Math.min(this.rows - 1, y));
  }

  put(x: number, y: number, text: string): void {
    const row = this.cells[y];
    if (!row) return;
    [...text].forEach((ch, i) => {
      if (x + i < this.cols) row[x + i] = printable(ch);
    });
  }

  line(text: string): void {
    if (this.outLine >= this.rows) {
      this.cells.push(this.cells.shift()!.fill(' '));
      this.outLine = this.rows - 1;
    }
    this.cells[this.outLine]!.fill(' ');
    this.put(0, this.outLine, text);
    this.outLine++;
  }

  /** The screen as text, one string per row. */
  lines(): string[] {
    return this.cells.map((r) => r.join(''));
  }

  at(x: number, y: number): string {
    return this.cells[y]?.[x] ?? ' ';
  }
}

function printable(ch: string): string {
  return ch >= ' ' && ch <= '~' ? ch : '?';
}

/** Getkey codes of the graphing models: column and row on the keyboard. */
export const GETKEY = { left: 38, right: 27, up: 28, down: 37, exe: 31, exit: 47, del: 44, ac: 32 } as const;

/**
 * One calculator with a program in it. Feed it keys, run it every frame and
 * draw it with `drawCalculator`.
 */
export class PocketMachine {
  readonly model: PocketModel;
  readonly program: BasicProgram;
  readonly lcd: PocketLcd;
  basic: PocketBasic;
  /** Statements per second; the model's speed unless sped up. */
  speed: number;
  /** Keys lit on the keypad, by label, with seconds left. */
  readonly lit = new Map<string, number>();
  /** Called when the program beeps. */
  onBeep: ((n: number) => void) | undefined;
  private pending = '';
  private held = 0;
  private latched = 0;
  private readonly random: () => number;

  constructor(model: PocketModel, source: string, random: () => number = Math.random) {
    this.model = model;
    this.program = parseBasic(source, model.dialect);
    this.lcd = new PocketLcd(model.cols, model.rows);
    this.speed = model.speed;
    this.random = random;
    this.basic = this.boot();
  }

  private boot(): PocketBasic {
    this.lcd.clear();
    this.lcd.cursor(0, 0);
    this.pending = '';
    this.latched = 0;
    return new PocketBasic(
      this.program,
      {
        lcd: this.lcd,
        key: () => {
          const k = this.pending;
          this.pending = '';
          return k;
        },
        getkey: () => {
          if (this.held) return this.held;
          const k = this.latched;
          this.latched = 0;
          return k;
        },
        beep: (n) => this.onBeep?.(n),
      },
      this.random,
    );
  }

  /** Start the program again from the top (RUN). */
  restart(): void {
    this.basic = this.boot();
  }

  /** A character key pressed: typed at an INPUT prompt, or kept for KEY. */
  press(ch: string): void {
    const key = ch.toUpperCase();
    this.light(key === ' ' ? 'SPC' : key);
    if (this.basic.state === 'input') this.basic.type(key);
    else this.pending = key;
  }

  /** EXE pressed. */
  exe(): void {
    this.light('EXE');
    if (this.basic.state === 'exe' || this.basic.state === 'input') this.basic.exe();
    else if (this.basic.state === 'ended' || this.basic.state === 'error') this.restart();
    else this.latched = GETKEY.exe;
  }

  /** DEL pressed: rub out at an INPUT prompt. */
  del(): void {
    this.light('DEL');
    if (this.basic.state === 'input') this.basic.type('\b');
  }

  /** Graphing models: the Getkey code of the key held down now (0 for none), and a press to latch. */
  hold(code: number, label?: string): void {
    this.held = code;
    if (code && label) this.light(label);
  }
  tap(code: number, label?: string): void {
    this.latched = code;
    if (label) this.light(label);
  }

  light(label: string): void {
    this.lit.set(label, 0.18);
  }

  /** Run the program for dt seconds. */
  update(dt: number): void {
    for (const [k, t] of this.lit) {
      if (t - dt <= 0) this.lit.delete(k);
      else this.lit.set(k, t - dt);
    }
    this.basic.run(dt, this.speed);
  }
}

// ---------------------------------------------------------------- drawing

export interface CalculatorColors {
  body: Color;
  edge: Color;
  label: Color;
  lcd: Color;
  ink: Color;
  ghost: Color;
  key: Color;
  keyLit: Color;
  keyLitBg: Color;
  dim: Color;
}

export const calculatorColors: CalculatorColors = {
  body: rgb(36, 38, 44),
  edge: rgb(92, 98, 110),
  label: rgb(214, 176, 98),
  lcd: rgb(150, 164, 134),
  ink: rgb(26, 32, 22),
  ghost: rgb(138, 152, 122),
  key: rgb(206, 208, 212),
  keyLit: rgb(20, 20, 20),
  keyLitBg: rgb(242, 193, 78),
  dim: rgb(120, 124, 132),
};

const POCKET_KEYS = ['Q W E R T Y U I O P 7 8 9 /', 'A S D F G H J K L = 4 5 6 *', 'Z X C V B N M ; , $ 1 2 3 -', '< > SPC DEL AC    0 . EXE +'];
const GRAPH_KEYS = ['F1  F2  F3  F4  F5  F6', 'SHIFT  OPTN  EXIT     ^', 'ALPHA  VARS  MENU   <   >', '                     v', ' 7   8   9   DEL  AC', ' 4   5   6    *   /', ' 1   2   3    +   -', ' 0   .   E   (-)  EXE'];

/** Width of the drawn calculator, in cells. */
export const CALC_WIDTH = 31;

/** Height of the drawn calculator for a model, in cells. */
export function calculatorHeight(model: PocketModel): number {
  return model.rows + 8 + (model.keypad === 'graph' ? GRAPH_KEYS.length : POCKET_KEYS.length * 2 - 1) + 2;
}

/**
 * Draw the calculator: case, maker line, LCD (lit characters on a pale
 * ground, unlit cells faintly showing), status marks, and the keypad with
 * the keys just pressed lit up.
 */
export function drawCalculator(buf: CellBuffer, x0: number, y0: number, m: PocketMachine, status: { left?: string; right?: string } = {}, c: CalculatorColors = calculatorColors): void {
  const model = m.model;
  const w = CALC_WIDTH;
  const h = calculatorHeight(model);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = y === 0 || y === h - 1 || x === 0 || x === w - 1;
      let ch = ' ';
      if (edge) ch = (y === 0 || y === h - 1) && (x === 0 || x === w - 1) ? (y === 0 ? '.' : "'") : y === 0 || y === h - 1 ? '-' : '|';
      buf.set(x0 + x, y0 + y, ch, c.edge, c.body);
    }
  }
  buf.text(x0 + 2, y0 + 1, 'NATYALIPI', c.label, c.body);
  buf.text(x0 + w - 2 - model.name.length, y0 + 1, model.name, c.label, c.body);
  // The LCD in its bezel.
  const lw = model.cols + 2;
  const lx = x0 + Math.floor((w - lw - 2) / 2) + 1;
  const ly = y0 + 2;
  buf.text(lx, ly, `.${'-'.repeat(lw)}.`, c.edge, c.body);
  for (let r = 0; r < model.rows + 2; r++) {
    buf.set(lx, ly + 1 + r, '|', c.edge, c.body);
    buf.set(lx + lw + 1, ly + 1 + r, '|', c.edge, c.body);
    for (let i = 0; i < lw; i++) {
      const cx = i - 1;
      const cy = r - 1;
      const inside = cx >= 0 && cx < model.cols && cy >= 0 && cy < model.rows;
      const ch = inside ? m.lcd.at(cx, cy) : ' ';
      buf.set(lx + 1 + i, ly + 1 + r, ch === ' ' && inside ? '.' : ch, ch === ' ' ? c.ghost : c.ink, c.lcd);
    }
  }
  buf.text(lx, ly + model.rows + 3, `'${'-'.repeat(lw)}'`, c.edge, c.body);
  const sy = ly + model.rows + 4;
  if (status.left) buf.text(x0 + 3, sy, status.left, c.label, c.body);
  if (status.right) buf.text(x0 + w - 3 - status.right.length, sy, status.right, c.label, c.body);
  // Keypad.
  const rows = model.keypad === 'graph' ? GRAPH_KEYS : POCKET_KEYS;
  const ky = sy + 2;
  const kx = x0 + 1 + Math.floor((w - 2 - Math.max(...rows.map((r) => r.length))) / 2);
  rows.forEach((row, r) => {
    const y = ky + (model.keypad === 'graph' ? r : r * 2);
    for (const m2 of row.matchAll(/\S+/g)) {
      const label = m2[0];
      const lit = m.lit.has(label);
      buf.text(kx + m2.index!, y, label, lit ? c.keyLit : c.key, lit ? c.keyLitBg : c.body);
    }
  });
}

export interface ListingColors {
  text: Color;
  number: Color;
  current: Color;
  currentBg: Color;
  head: Color;
  dim: Color;
}

export const listingColors: ListingColors = {
  text: rgb(190, 214, 170),
  number: rgb(120, 150, 110),
  current: rgb(16, 20, 12),
  currentBg: rgb(190, 214, 170),
  head: rgb(214, 176, 98),
  dim: rgb(110, 118, 104),
};

/**
 * The program listing beside the machine, the line running now picked out,
 * scrolled to keep it in view, with the memory it takes.
 */
export function drawListing(buf: CellBuffer, x0: number, y0: number, w: number, h: number, m: PocketMachine, title: string, c: ListingColors = listingColors): void {
  const p = m.program;
  const unit = m.model.dialect === 'pocket' ? 'STEPS' : 'BYTES';
  buf.text(x0, y0, title.slice(0, w), c.head);
  buf.text(x0, y0 + 1, `${p.steps}/${m.model.memory} ${unit}`.slice(0, w), c.dim);
  const rows = h - 3;
  // Which source line is running.
  const running = m.basic.currentLine;
  const shown = p.lines.map((text, i) => ({ text, no: m.model.dialect === 'pocket' ? Number(/^\s*(\d+)/.exec(text)?.[1] ?? -1) : i + 1 }));
  const at = Math.max(0, shown.findIndex((l) => l.no === running));
  const top = Math.max(0, Math.min(shown.length - rows, at - Math.floor(rows / 3)));
  for (let r = 0; r < rows && top + r < shown.length; r++) {
    const l = shown[top + r]!;
    const cur = l.no === running && m.basic.state !== 'ended';
    let text = l.text.replace(/\t/g, ' ');
    if (text.length > w) text = `${text.slice(0, w - 1)}>`;
    const y = y0 + 3 + r;
    if (cur) buf.text(x0, y, text.padEnd(w, ' '), c.current, c.currentBg);
    else {
      const num = m.model.dialect === 'pocket' ? (/^\s*\d+/.exec(text)?.[0] ?? '') : '';
      buf.text(x0, y, num, c.number);
      buf.text(x0 + num.length, y, text.slice(num.length), c.text);
    }
  }
}
