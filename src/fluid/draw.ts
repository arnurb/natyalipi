import { type Color, rgb } from '../core/color';
import { datan2 } from '../core/dmath';
import { type Ramp, ramps } from '../assets/ramp';
import type { CellBuffer } from '../render/cell-buffer';
import type { Fluid } from './fluid';

/** What drawFluid shows: the dye, the flow direction, the spin, or the pressure. */
export type FluidView = 'dye' | 'velocity' | 'curl' | 'pressure';

export interface DrawFluidOptions {
  /** Screen cell of the grid's top-left corner. */
  left?: number;
  top?: number;
  /** Fluid rows per screen row. Default 2, so square fluid cells look square. */
  rowCells?: number;
  view?: FluidView;
  /** Brightness multiplier (dye, speed, curl or pressure). */
  gain?: number;
  /** Ramp for dye, curl and pressure brightness. */
  ramp?: Ramp;
  /** Glyph and colors for solid cells. */
  solid?: { glyph: string; fg: Color; bg: Color };
  /** Background glow: how much of the dye color tints the cell background, 0..1. */
  glow?: number;
}

const ARROWS = {
  h: '-'.codePointAt(0)!,
  v: '|'.codePointAt(0)!,
  back: '\\'.codePointAt(0)!,
  fwd: '/'.codePointAt(0)!,
  dot: '.'.codePointAt(0)!,
  space: 32,
  top: "'".codePointAt(0)!,
  bottom: ','.codePointAt(0)!,
};

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/**
 * The ASCII glyph for a flow direction on screen: - | \ /. Rows point down,
 * so (1, 1) runs down and right, which is '\'. Directions are in square
 * units (screen cells are drawn twice as tall as wide).
 */
export function flowGlyph(vx: number, vy: number): string {
  return String.fromCodePoint(flowCode(vx, vy));
}

function flowCode(vx: number, vy: number): number {
  const ax = Math.abs(vx);
  const ay = Math.abs(vy);
  if (ax > ay * 2.4) return ARROWS.h;
  if (ay > ax * 2.4) return ARROWS.v;
  return vx * vy > 0 ? ARROWS.back : ARROWS.fwd;
}

/**
 * Draw a fluid into a cell buffer: each screen cell shows two fluid cells
 * (top and bottom), as a glyph from a brightness ramp colored by the dye
 * that is there. Other views show flow direction (- | \ / colored by
 * heading, brighter when faster), curl (red clockwise, blue counter) or
 * pressure. Solid cells draw as walls.
 */
export function drawFluid(buffer: CellBuffer, fluid: Fluid, o: DrawFluidOptions = {}): void {
  const left = o.left ?? 0;
  const top = o.top ?? 0;
  const rc = o.rowCells ?? 2;
  const view = o.view ?? 'dye';
  const gain = o.gain ?? 1;
  const ramp = o.ramp ?? ramps.standard;
  const solid = o.solid ?? { glyph: '#', fg: rgb(120, 125, 140), bg: rgb(46, 50, 62) };
  const solidCode = solid.glyph.codePointAt(0)!;
  const glow = o.glow ?? 0.22;
  const cols = fluid.width;
  const rows = Math.ceil(fluid.height / rc);
  const { u, v, r, g, b, p, kind, stride: S } = fluid;
  if (view === 'curl') fluid.computeCurl();
  const c = fluid.curlField;

  for (let sy = 0; sy < rows; sy++) {
    for (let sx = 0; sx < cols; sx++) {
      const bi = buffer.index(left + sx, top + sy);
      if (bi < 0) continue;
      // Average the fluid cells under this screen cell; count solids.
      let R = 0, G = 0, B = 0, U = 0, V = 0, P = 0, C = 0, n = 0, solids = 0, topD = 0, botD = 0;
      for (let k = 0; k < rc; k++) {
        const fy = sy * rc + k;
        if (fy >= fluid.height) break;
        const i = fluid.idx(sx, fy);
        if (kind[i] === 1) {
          solids++;
          continue;
        }
        n++;
        R += r[i]!;
        G += g[i]!;
        B += b[i]!;
        U += 0.5 * (u[i]! + u[i + 1]!);
        V += 0.5 * (v[i]! + v[i + S]!);
        P += p[i]!;
        C += c[i]!;
        const d = r[i]! + g[i]! + b[i]!;
        if (k < rc / 2) topD += d;
        else botD += d;
      }
      if (solids > n) {
        buffer.glyph[bi] = solidCode;
        buffer.fg[bi] = solid.fg;
        buffer.bg[bi] = solid.bg;
        continue;
      }
      if (n === 0) continue;
      R /= n;
      G /= n;
      B /= n;
      U /= n;
      V /= n;
      P /= n;
      C /= n;
      let code = ARROWS.space;
      let fg = 0;
      let bg = 0;
      if (view === 'dye') {
        const m = Math.max(R, G, B) * gain;
        const level = Math.min(1, (m / (1 + m)) * 1.35);
        if (level >= 0.05) {
          code = ramp.at(level);
          // Thin wisps keep their shape: dye only in the top or bottom half.
          if (level < 0.3) {
            if (topD > botD * 3) code = ARROWS.top;
            else if (botD > topD * 3) code = ARROWS.bottom;
          }
          const mx = Math.max(R, G, B);
          const lift = 0.4 + 0.6 * level;
          fg = rgb(byte((R / mx) * 255 * lift + 30 * level), byte((G / mx) * 255 * lift + 30 * level), byte((B / mx) * 255 * lift + 30 * level));
          const gl = glow * level;
          bg = rgb(byte((R / mx) * 255 * gl), byte((G / mx) * 255 * gl), byte((B / mx) * 255 * gl));
        }
      } else if (view === 'velocity') {
        const s = Math.sqrt(U * U + V * V) * gain;
        const level = s / (s + 12);
        if (level < 0.08) {
          code = ARROWS.dot;
          fg = rgb(40, 44, 56);
        } else {
          code = flowCode(U, V);
          // Hue follows the heading so whirls read as color wheels.
          const h = (datan2(V, U) / (2 * Math.PI) + 1) % 1;
          fg = hueRgb(h, 0.25 + 0.75 * level);
        }
      } else {
        const x = view === 'curl' ? C * gain * 0.25 : P * gain * 0.5;
        const level = Math.min(1, Math.abs(x) / (1 + Math.abs(x)) * 1.3);
        if (level >= 0.05) {
          code = ramp.at(level);
          const l = 0.35 + 0.65 * level;
          fg = x > 0 ? rgb(byte(255 * l), byte(90 * l), byte(70 * l)) : rgb(byte(80 * l), byte(160 * l), byte(255 * l));
        }
      }
      buffer.glyph[bi] = code;
      if (fg) buffer.fg[bi] = fg;
      if (bg) buffer.bg[bi] = bg;
    }
  }
}

/** A bright hue in [0, 1) scaled by brightness l. */
function hueRgb(h: number, l: number): Color {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return 1 - Math.max(0, Math.min(1, Math.min(k, 4 - k)));
  };
  return rgb(byte(f(5) * 255 * l + 40 * l), byte(f(3) * 255 * l + 40 * l), byte(f(1) * 255 * l + 40 * l));
}
