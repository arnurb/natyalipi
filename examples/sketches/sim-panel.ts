import { type Color, type Sketch, rgb } from '../../src';

/**
 * A side panel of tunable numbers for the simulation showcases: each row is
 * a label, an ASCII slider and the value. Up/Down (or W/S) pick a row,
 * Left/Right (or A/D) nudge it (hold to repeat), and clicking or dragging on
 * a slider sets it directly.
 */
export interface Param {
  label: string;
  min: number;
  max: number;
  step: number;
  get: () => number;
  set: (v: number) => void;
  format?: (v: number) => string;
}

export class ParamPanel {
  params: Param[];
  selected = 0;
  /** Where the panel draws: left column, first row and width in cells. */
  x: number;
  y: number;
  width: number;
  private hold = 0;
  private repeat = 0;
  private dragging = -1;

  constructor(params: Param[], x: number, y: number, width: number) {
    this.params = params;
    this.x = x;
    this.y = y;
    this.width = width;
  }

  get barX(): number {
    return this.x + 10;
  }

  get barW(): number {
    return this.width - 16;
  }

  /** Handle keys and the mouse. Returns true when the panel used the input this step. */
  update(g: Sketch, dt: number): boolean {
    let used = false;
    const n = this.params.length;
    if (!n) return false;
    if (g.pressed('up')) (this.selected = (this.selected + n - 1) % n), (used = true);
    if (g.pressed('down')) (this.selected = (this.selected + 1) % n), (used = true);
    const dir = (g.down('right') ? 1 : 0) - (g.down('left') ? 1 : 0);
    if (dir) {
      used = true;
      if (g.pressed('left') || g.pressed('right')) {
        this.nudge(dir);
        this.hold = 0;
        this.repeat = 0;
      } else {
        this.hold += dt;
        if (this.hold > 0.35) {
          this.repeat += dt;
          while (this.repeat > 0.05) (this.repeat -= 0.05), this.nudge(dir);
        }
      }
    }
    const p = g.pointer;
    if (p.pressed && p.inside) {
      const row = Math.floor(p.y) - this.y;
      if (row >= 0 && row < n && p.x >= this.x && p.x < this.x + this.width) {
        this.selected = row;
        if (p.x >= this.barX - 1) this.dragging = row;
        used = true;
      }
    }
    if (!p.down) this.dragging = -1;
    if (this.dragging >= 0) {
      const prm = this.params[this.dragging]!;
      const f = Math.max(0, Math.min(1, (p.x - this.barX) / this.barW));
      this.setValue(prm, prm.min + f * (prm.max - prm.min));
      used = true;
    }
    return used;
  }

  /** Whether a cell is on the panel's rows (so a demo can ignore clicks there). */
  contains(x: number, y: number): boolean {
    return x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.params.length;
  }

  private nudge(dir: number): void {
    const prm = this.params[this.selected]!;
    this.setValue(prm, prm.get() + dir * prm.step);
  }

  private setValue(prm: Param, v: number): void {
    const snapped = Math.round(v / prm.step) * prm.step;
    prm.set(Math.max(prm.min, Math.min(prm.max, Number(snapped.toFixed(6)))));
  }

  draw(g: Sketch, bg: Color): void {
    const dim = rgb(110, 115, 130);
    this.params.forEach((prm, i) => {
      const y = this.y + i;
      const on = i === this.selected;
      const rowBg = on ? rgb(36, 42, 56) : bg;
      g.rect(this.x, y, this.width, 1, ' ', dim, rowBg);
      g.text(this.x, y, (on ? '>' : ' ') + prm.label, on ? rgb(255, 255, 255) : dim, rowBg);
      const v = prm.get();
      const f = (v - prm.min) / (prm.max - prm.min || 1);
      const filled = Math.round(f * this.barW);
      g.text(this.barX - 1, y, '[', dim, rowBg);
      for (let k = 0; k < this.barW; k++) g.char(this.barX + k, y, k < filled ? '=' : '-', k < filled ? rgb(150, 200, 255) : rgb(55, 60, 74), rowBg);
      g.text(this.barX + this.barW, y, ']', dim, rowBg);
      const s = (prm.format ?? fmt)(v);
      g.text(this.x + this.width - s.length, y, s, rgb(200, 205, 215), rowBg);
    });
  }
}

function fmt(v: number): string {
  return Math.abs(v) >= 10 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(2).replace(/0$/, '');
}

/** Word-wrap text into the panel; returns the next free row. */
export function wrapText(g: Sketch, text: string, x: number, y: number, width: number, color: Color, bg: Color): number {
  let line = '';
  for (const w of text.split(' ')) {
    if ((line + ' ' + w).trim().length > width) {
      g.text(x, y++, line.trim(), color, bg);
      line = '';
    }
    line += ' ' + w;
  }
  if (line.trim()) g.text(x, y++, line.trim(), color, bg);
  return y;
}
