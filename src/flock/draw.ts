import { type Color, rgb } from '../core/color';
import { type Ramp } from '../assets/ramp';
import type { CellBuffer } from '../render/cell-buffer';
import type { Boid, Flock, Predator } from './flock';

/**
 * The ASCII glyph for a heading on screen: > < ^ v for the four main
 * directions and / \ for the diagonals. Rows point down, so (1, -1) is up
 * and to the right: '/'. Headings are in square units.
 */
export function headingGlyph(vx: number, vy: number): string {
  const ax = Math.abs(vx);
  const ay = Math.abs(vy);
  if (ax > ay * 2.4) return vx >= 0 ? '>' : '<';
  if (ay > ax * 2.4) return vy >= 0 ? 'v' : '^';
  return vx * vy < 0 ? '/' : '\\';
}

export interface FlockViewOptions {
  /** Screen cell of world point (0, 0). */
  left?: number;
  top?: number;
  /** World units per column and per row. Default 1 and 2 (square units on screen). */
  unitX?: number;
  unitY?: number;
}

export interface DrawFlockOptions extends FlockViewOptions {
  /** Color per species (cycled). */
  colors?: readonly Color[];
  /** Glyph for a boid. Default: headingGlyph. */
  glyph?: (b: Boid) => string;
  /** Faster boids draw brighter. Default true. */
  speedShade?: boolean;
  predatorGlyph?: (p: Predator) => string;
  predatorColor?: Color;
  /** Glyph and color for obstacles (drawn as filled discs). Leave out to skip them. */
  obstacle?: { glyph: string; fg: Color; bg?: Color };
}

const DEFAULT_COLORS = [rgb(140, 220, 255), rgb(255, 190, 90), rgb(150, 255, 140), rgb(255, 130, 200)];

const scale = (c: Color, k: number): Color =>
  rgb(Math.min(255, Math.round(((c >>> 24) & 255) * k)), Math.min(255, Math.round(((c >>> 16) & 255) * k)), Math.min(255, Math.round(((c >>> 8) & 255) * k)));

/**
 * Draw a flock: obstacles as filled discs, each boid as a heading glyph in
 * its species color (brighter when fast), predators on top.
 */
export function drawFlock(buffer: CellBuffer, flock: Flock, o: DrawFlockOptions = {}): void {
  const left = o.left ?? 0;
  const top = o.top ?? 0;
  const ux = o.unitX ?? 1;
  const uy = o.unitY ?? 2;
  const colors = o.colors ?? DEFAULT_COLORS;
  const glyph = o.glyph ?? ((b: Boid) => headingGlyph(b.vx, b.vy));
  const shadeOn = o.speedShade ?? true;
  if (o.obstacle) {
    for (const ob of flock.obstacles) {
      for (let cy = Math.floor((ob.y - ob.r) / uy); cy <= Math.floor((ob.y + ob.r) / uy); cy++) {
        for (let cx = Math.floor((ob.x - ob.r) / ux); cx <= Math.floor((ob.x + ob.r) / ux); cx++) {
          const dx = (cx + 0.5) * ux - ob.x;
          const dy = (cy + 0.5) * uy - ob.y;
          if (dx * dx + dy * dy <= ob.r * ob.r) buffer.set(left + cx, top + cy, o.obstacle.glyph, o.obstacle.fg, o.obstacle.bg);
        }
      }
    }
  }
  const range = Math.max(1e-6, flock.maxSpeed - flock.minSpeed);
  for (const b of flock.boids) {
    const base = colors[b.species % colors.length]!;
    let c = base;
    if (shadeOn) {
      const s = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      c = scale(base, 0.55 + 0.5 * Math.min(1, Math.max(0, (s - flock.minSpeed) / range)));
    }
    buffer.set(left + Math.floor(b.x / ux), top + Math.floor(b.y / uy), glyph(b), c);
  }
  const pg = o.predatorGlyph ?? (() => '@');
  const pc = o.predatorColor ?? rgb(255, 80, 70);
  for (const p of flock.predators) buffer.set(left + Math.floor(p.x / ux), top + Math.floor(p.y / uy), pg(p), p.rest > 0 ? scale(pc, 0.6) : pc);
}

/**
 * Fading trails on the cell grid: mark where things pass, fade every frame,
 * and draw what is left through a short ramp. Works for boids, sparks,
 * tracers in a fluid, anything that moves.
 */
export class Trail {
  readonly cols: number;
  readonly rows: number;
  readonly level: Float32Array;
  readonly color: Uint32Array;

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.level = new Float32Array(cols * rows);
    this.color = new Uint32Array(cols * rows);
  }

  /** Add to the trail at cell (x, y). */
  mark(x: number, y: number, color: Color, amount = 1): void {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return;
    const i = cx + cy * this.cols;
    this.level[i] = Math.min(1, this.level[i]! + amount);
    this.color[i] = color;
  }

  /** Mark every boid of a flock (positions in world units, as in drawFlock). */
  markFlock(flock: Flock, colors: readonly Color[] = DEFAULT_COLORS, o: FlockViewOptions = {}, amount = 0.5): void {
    const ux = o.unitX ?? 1;
    const uy = o.unitY ?? 2;
    for (const b of flock.boids) this.mark(Math.floor(b.x / ux) + (o.left ?? 0), Math.floor(b.y / uy) + (o.top ?? 0), colors[b.species % colors.length]!, amount);
  }

  /** Multiply every cell by keep (0..1). */
  fade(keep: number): void {
    for (let i = 0; i < this.level.length; i++) this.level[i] = this.level[i]! * keep;
  }

  clear(): void {
    this.level.fill(0);
  }

  /** Draw cells above a small threshold with glyphs from the ramp (default ` .:`), dimmed by level. */
  draw(buffer: CellBuffer, ramp?: Ramp, left = 0, top = 0): void {
    const glyphs = ramp ? undefined : ['.', '.', ':'];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const l = this.level[x + y * this.cols]!;
        if (l < 0.04) continue;
        const ch = ramp ? ramp.at(l) : glyphs![Math.min(2, Math.floor(l * 3))]!;
        buffer.set(left + x, top + y, ch, scale(this.color[x + y * this.cols]!, 0.2 + 0.5 * l));
      }
    }
  }
}
