import { type Color, rgb } from '../../core/color';
import type { Input } from '../../input/input';
import type { CellBuffer } from '../../render/cell-buffer';
import { wrapText } from '../../ui/draw';
import type { FictionWorld } from './world';

export interface FictionColors {
  text: Color;
  input: Color;
  room: Color;
  status: Color;
  statusBg: Color;
  more: Color;
  bg: Color;
}

export const amberColors: FictionColors = {
  text: rgb(232, 176, 90),
  input: rgb(255, 222, 150),
  room: rgb(255, 238, 200),
  status: rgb(20, 14, 6),
  statusBg: rgb(232, 176, 90),
  more: rgb(150, 110, 60),
  bg: rgb(16, 11, 5),
};

interface Line {
  text: string;
  kind: 'out' | 'room' | 'input' | 'end';
}

/** Codes the screen reads; a game binds them so the page does not scroll on them. */
export const FICTION_KEYS = ['Enter', 'NumpadEnter', 'Backspace', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'];

/**
 * The interpreter's screen, the way 1980s text adventures looked on a
 * terminal: one inverted status line (room on the left, score and moves on the
 * right), a scrolling transcript that pauses with [MORE] when a reply is
 * longer than the screen, and a ">" prompt with a blinking cursor, line
 * editing and command history (Up and Down).
 */
export class FictionScreen {
  readonly world: FictionWorld;
  readonly cols: number;
  readonly rows: number;
  colors: FictionColors;
  /** The line being typed. */
  input = '';
  private readonly lines: Line[] = [];
  private readonly history: string[] = [];
  private historyAt = -1;
  /** Lines shown so far; below lines.length while [MORE] is waiting. */
  private shownTo = 0;
  /** Lines scrolled back with Page Up. */
  private back = 0;
  private time = 0;
  /** Called with each line the player enters, before the world runs it. */
  onCommand: ((line: string) => void) | undefined;

  constructor(world: FictionWorld, cols: number, rows: number, colors: FictionColors = amberColors) {
    this.world = world;
    this.cols = cols;
    this.rows = rows;
    this.colors = colors;
    this.print(world.opening());
  }

  /** Transcript rows between the status line and the prompt. */
  get view(): number {
    return this.rows - 2;
  }

  get waitingMore(): boolean {
    return this.shownTo < this.lines.length;
  }

  /** Show the next page of a reply that is waiting at [MORE]. */
  more(): void {
    this.shownTo = Math.min(this.lines.length, this.shownTo + this.view - 1);
  }

  /** Add text to the transcript (wrapped, with room headings picked out). */
  print(text: string, kind: Line['kind'] = 'out'): void {
    const rooms = new Set([...this.world.rooms.values()].map((r) => r.name));
    rooms.add('Darkness');
    const start = this.lines.length;
    for (const para of text.split('\n')) {
      const k = kind === 'out' && rooms.has(para) ? 'room' : kind;
      if (para === '') this.lines.push({ text: '', kind: k });
      else {
        // Keep a paragraph's indent (inventory lists) on every wrapped line.
        const indent = para.match(/^ */)![0];
        for (const l of wrapText(para.trimStart(), this.cols - 2 - indent.length)) this.lines.push({ text: indent + l, kind: k });
      }
    }
    let first = start;
    if (this.lines.length > 2000) {
      const cut = this.lines.length - 2000;
      this.lines.splice(0, cut);
      this.shownTo = Math.max(0, this.shownTo - cut);
      first = Math.max(0, first - cut);
    }
    // Page long replies: show what fits, then wait for a key.
    if (this.lines.length - first > this.view - 1) this.shownTo = Math.max(this.shownTo, first + this.view - 1);
    else this.shownTo = this.lines.length;
    this.back = 0;
  }

  /** Enter a command as if typed. */
  submit(line: string): void {
    const text = line.trim();
    this.lines.push({ text: '', kind: 'out' });
    this.print(`>${text}`, 'input');
    if (text) {
      this.history.push(text);
      if (this.history.length > 50) this.history.shift();
    }
    this.historyAt = -1;
    this.onCommand?.(text);
    const reply = this.world.command(text);
    this.print(reply);
    if (this.world.over) {
      const result = this.world.over === 'won' ? '*** You have won ***' : '*** The story has ended ***';
      this.print(`\n${result}\n\nIn that game you scored ${this.world.score} out of a possible ${this.world.story.maxScore}, in ${this.world.moves} moves.\nType RESTART, RESTORE or UNDO.`, 'end');
    }
  }

  /** Read keys for one step. */
  update(input: Input, dt: number): void {
    this.time += dt;
    if (this.waitingMore) {
      if (input.anyPressed()) this.more();
      return;
    }
    if (input.pressed('PageUp')) this.back = Math.min(Math.max(0, this.lines.length - this.view + 1), this.back + this.view - 2);
    if (input.pressed('PageDown')) this.back = Math.max(0, this.back - (this.view - 2));
    if (input.pressed('ArrowUp') && this.history.length) {
      this.historyAt = this.historyAt < 0 ? this.history.length - 1 : Math.max(0, this.historyAt - 1);
      this.input = this.history[this.historyAt]!;
    }
    if (input.pressed('ArrowDown') && this.historyAt >= 0) {
      this.historyAt++;
      if (this.historyAt >= this.history.length) {
        this.historyAt = -1;
        this.input = '';
      } else this.input = this.history[this.historyAt]!;
    }
    if (input.pressed('Backspace')) this.input = this.input.slice(0, -1);
    const typed = input.typed.replace(/[^\x20-\x7e]/g, '');
    if (typed) {
      this.input = (this.input + typed).slice(0, this.cols - 4);
      this.back = 0;
    }
    if (input.pressed('Enter') || input.pressed('NumpadEnter')) {
      const line = this.input;
      this.input = '';
      this.submit(line);
    }
  }

  draw(buf: CellBuffer): void {
    const c = this.colors;
    buf.clear(32, c.text, c.bg);
    // Status line.
    const w = this.world;
    const left = ` ${w.isDark() ? 'Darkness' : w.room.name}`;
    const right = `Score: ${w.score}   Moves: ${w.moves} `;
    buf.text(0, 0, left.padEnd(this.cols - right.length) + right, c.status, c.statusBg);

    const end = this.shownTo - this.back;
    const top = Math.max(0, end - this.view);
    for (let i = top; i < end; i++) {
      const l = this.lines[i]!;
      const fg = l.kind === 'input' ? c.input : l.kind === 'room' || l.kind === 'end' ? c.room : c.text;
      buf.text(1, 1 + i - top, l.text, fg);
    }
    const y = this.rows - 1;
    if (this.waitingMore) buf.text(1, y, '[MORE]', c.bg, c.more);
    else if (this.back > 0) buf.text(1, y, `[scrolled back ${this.back} lines: Page Down]`, c.more);
    else {
      buf.text(1, y, `>${this.input}`, c.input);
      if (Math.floor(this.time * 2) % 2 === 0) buf.set(2 + this.input.length, y, '_', c.input);
    }
  }
}
