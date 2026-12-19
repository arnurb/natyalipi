import type { CellBuffer } from '../render/cell-buffer';
import type { Color } from '../core/color';
import { defaultTheme, type Theme } from './draw';
import { Menu, type MenuItem, pointerIn, type UIInput } from './widgets';

/**
 * A DOS-style menu bar: a row of titles across the top of the screen, each
 * dropping down a Menu. Open one with its hotkey (by default the title's
 * first letter, KeyG for "Game") or a click; move between menus with left
 * and right, pick with Enter or a click, close with Escape or a click
 * outside. Items can be rebuilt each time a menu opens, so costs, check
 * marks and disabled states stay current.
 *
 *   const bar = new MenuBar({ cols: 80, menus: [{ title: 'Game', items: () => [...] }] });
 *   const action = bar.update(g); // undefined, or the picked item's action
 *   if (!bar.isOpen) { ...the rest of the game's input... }
 *   bar.draw(g.buffer);
 */

export interface MenuBarMenu<A> {
  title: string;
  /** The items, or a function that builds them each time the menu opens. */
  items: MenuItem<A>[] | (() => MenuItem<A>[]);
  /** KeyboardEvent.code that opens the menu. Default: Key + the title's first letter. */
  hotkey?: string;
}

export interface MenuBarOptions<A> {
  menus: MenuBarMenu<A>[];
  /** Screen width, for the bar's background. */
  cols: number;
  /** Row of the bar. Default 0. */
  y?: number;
  /** Colors of the dropdowns. */
  theme?: Theme;
  /** Bar colors: text, background, the hotkey letter, and an open title. */
  barFg?: Color;
  barBg?: Color;
  hotFg?: Color;
  openFg?: Color;
  openBg?: Color;
  /** Text drawn at the right end of the bar (a date, a clock). */
  right?: () => string;
  /** Action names for switching menus and closing. Default left, right and Escape. */
  keys?: { left?: string; right?: string; close?: string };
  /** Open menus with their hotkeys. Default true; turn off while a text field has focus. */
  hotkeys?: boolean;
}

export class MenuBar<A = string> {
  readonly menus: MenuBarMenu<A>[];
  /** Index of the open menu, or -1. */
  open = -1;
  hotkeys: boolean;
  private menu: Menu<A> | undefined;
  private readonly o: MenuBarOptions<A>;
  private readonly xs: number[] = [];
  private readonly keys: { left: string; right: string; close: string };

  constructor(o: MenuBarOptions<A>) {
    this.o = o;
    this.menus = o.menus;
    this.hotkeys = o.hotkeys ?? true;
    this.keys = { left: o.keys?.left ?? 'left', right: o.keys?.right ?? 'right', close: o.keys?.close ?? 'Escape' };
    let x = 1;
    for (const m of o.menus) {
      this.xs.push(x);
      x += m.title.length + 3;
    }
  }

  get isOpen(): boolean {
    return this.open >= 0;
  }

  private get y(): number {
    return this.o.y ?? 0;
  }

  /** Open menu `i` (or close with -1). */
  show(i: number): void {
    if (i < 0 || i >= this.menus.length) {
      this.open = -1;
      this.menu = undefined;
      return;
    }
    this.open = i;
    const def = this.menus[i]!;
    const items = typeof def.items === 'function' ? def.items() : def.items;
    this.menu = new Menu<A>({ x: Math.max(0, this.xs[i]! - 1), y: this.y + 1, items, theme: this.o.theme ?? defaultTheme, cursor: ' ' });
    // Keep the dropdown on screen.
    const over = this.menu.x + this.menu.width - this.o.cols;
    if (over > 0) this.menu.x = Math.max(0, this.menu.x - over);
  }

  close(): void {
    this.show(-1);
  }

  /** The menu title under a cell, if any. */
  titleAt(x: number, y: number): number {
    if (Math.floor(y) !== this.y) return -1;
    for (let i = 0; i < this.menus.length; i++) {
      const x0 = this.xs[i]! - 1;
      if (x >= x0 && x < x0 + this.menus[i]!.title.length + 2) return i;
    }
    return -1;
  }

  /** Handle input. Returns the picked action on the step an item is picked. */
  update(io: UIInput): A | undefined {
    const p = io.pointer;
    const n = this.menus.length;
    if (p.pressed) {
      const t = this.titleAt(p.x, p.y);
      if (t >= 0) {
        this.show(this.open === t ? -1 : t);
        return undefined;
      }
      if (this.menu && !pointerIn(p, this.menu.x, this.menu.y, this.menu.width, this.menu.height)) {
        this.close();
        return undefined;
      }
    }
    if (!this.isOpen) {
      if (this.hotkeys) {
        for (let i = 0; i < n; i++) {
          const m = this.menus[i]!;
          if (io.input.pressed(m.hotkey ?? `Key${m.title[0]!.toUpperCase()}`)) {
            this.show(i);
            return undefined;
          }
        }
      }
      return undefined;
    }
    // Hovering another title while one is open switches to it, like DOS menus.
    const hover = this.titleAt(p.x, p.y);
    if (hover >= 0 && hover !== this.open && !p.pressed) this.show(hover);
    if (io.input.pressed(this.keys.close)) {
      this.close();
      return undefined;
    }
    if (io.input.pressed(this.keys.left)) {
      this.show((this.open + n - 1) % n);
      return undefined;
    }
    if (io.input.pressed(this.keys.right)) {
      this.show((this.open + 1) % n);
      return undefined;
    }
    const a = this.menu?.update(io);
    if (a !== undefined) {
      this.close();
      return a;
    }
    return undefined;
  }

  draw(buf: CellBuffer): void {
    const o = this.o;
    const t = o.theme ?? defaultTheme;
    const fg = o.barFg ?? t.fg;
    const bg = o.barBg ?? t.bg;
    const hot = o.hotFg ?? t.accent;
    buf.rect(0, this.y, o.cols, 1, ' ', fg, bg);
    this.menus.forEach((m, i) => {
      const x = this.xs[i]!;
      const isOpen = i === this.open;
      const tfg = isOpen ? (o.openFg ?? t.accent) : fg;
      const tbg = isOpen ? (o.openBg ?? t.hoverBg) : bg;
      buf.text(x - 1, this.y, ` ${m.title} `, tfg, tbg);
      if (!isOpen) buf.text(x, this.y, m.title[0]!, hot, tbg);
    });
    const r = o.right?.();
    if (r) buf.text(o.cols - r.length - 1, this.y, r, fg, bg);
    this.menu?.draw(buf);
  }
}
