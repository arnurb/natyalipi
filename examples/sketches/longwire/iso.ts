import { type CellBuffer, type Color, hash3, rgb } from '../../../src';
import { INK, lit, mix } from './palette';
import { heightAt, N, type SiteKind, woodAt, type World } from './world';

/**
 * The 3D map: a height field seen from above at an angle, turnable in
 * quarter turns. For each screen column a ray walks the ground from the
 * nearest edge to the farthest and paints every row the ground rises past,
 * so hills hide what is behind them. Buildings are part of the same height
 * field: a jump in height paints a wall. Everything ends up as shaded
 * characters.
 */

export interface View {
  /** World point at the center of the map window. */
  x: number;
  y: number;
  /** Cells across per unit of ground. */
  zoom: number;
  /** Quarter turns, 0..3. */
  rot: number;
}
export const ZOOMS = [1.15, 2.1, 3.8];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Tint = 'none' | 'civic' | 'owner';

export interface CityLook {
  pop: number;
  /** Tint of the ground around it, when an overlay is on. */
  tint?: Color;
}

/** Rows per unit of depth and of height, as a share of the zoom. */
const DEPTH = 0.3;
const RISE = 0.8;
/** How far the cut edge of the map hangs below sea level. */
const SLAB = 1.1;

const SQ = Math.SQRT1_2;
const MID = N / 2;

function turn(x: number, y: number, rot: number): [number, number] {
  const a = x - MID;
  const b = y - MID;
  return rot === 0 ? [a, b] : rot === 1 ? [b, -a] : rot === 2 ? [-a, -b] : [-b, a];
}
function unturn(a: number, b: number, rot: number): [number, number] {
  return rot === 0 ? [a + MID, b + MID] : rot === 1 ? [-b + MID, a + MID] : rot === 2 ? [-a + MID, -b + MID] : [b + MID, -a + MID];
}

/** Screen position (float cells) and depth of a world point at height h. */
export function project(v: View, r: Rect, x: number, y: number, h: number): { sx: number; sy: number; d: number } {
  const [a, b] = turn(x, y, v.rot);
  const [ca, cb] = turn(v.x, v.y, v.rot);
  const u = (a - b - (ca - cb)) * SQ;
  const d = (a + b - (ca + cb)) * SQ;
  return { sx: r.x + r.w / 2 + u * v.zoom, sy: r.y + r.h / 2 + 2 + d * v.zoom * DEPTH * 1.4 - h * v.zoom * RISE, d };
}

// ---- Buildings ---------------------------------------------------------------

interface Lot {
  h: number;
  wall: Color;
  roof: Color;
  /** 0 plain, 1 windows, 2 columns. */
  style: number;
}
const BRICK: Color[] = [rgb(176, 104, 78), rgb(190, 166, 128), rgb(150, 142, 138), rgb(200, 188, 164), rgb(132, 92, 80), rgb(116, 128, 146)];
const STONE = rgb(214, 208, 192);

function cityLot(dx: number, dy: number, pop: number, id: number, modern: boolean): Lot | undefined {
  const rad = 0.75 + Math.min(1.75, Math.sqrt(pop) * 0.095);
  const q = 0.42;
  const ix = Math.floor(dx / q);
  const iy = Math.floor(dy / q);
  const d = Math.hypot((ix + 0.5) * q, (iy + 0.5) * q);
  if (d > rad) return undefined;
  // Streets: a thin gap on two sides of each lot.
  if (dx / q - ix > 0.8 || dy / q - iy > 0.8) return { h: 0, wall: 0, roof: rgb(96, 88, 78), style: 0 };
  const r = hash3(ix, iy, id * 31 + 5);
  if (r < 0.12) return { h: 0.12, wall: rgb(52, 110, 50), roof: rgb(66, 134, 58), style: 0 };
  const tall = Math.max(0, 1 - d / rad);
  const h = 0.32 + r * 0.45 + tall * tall * Math.min(modern ? 5.2 : 2.6, pop * (modern ? 0.028 : 0.017)) * (0.45 + r * 0.8);
  const c = BRICK[Math.floor(hash3(ix, iy, id + 77) * BRICK.length)]!;
  return { h, wall: modern && h > 1.7 ? mix(c, rgb(110, 150, 186), 0.65) : c, roof: mix(c, INK.black, 0.35), style: 1 };
}

function siteLot(dx: number, dy: number, kind: SiteKind): Lot | undefined {
  const d = Math.hypot(dx, dy);
  const box = (w: number, h: number) => Math.abs(dx) < w && Math.abs(dy) < h;
  switch (kind) {
    case 'capitol':
      if (d < 0.6) return { h: 0.75 + Math.sqrt(0.36 - d * d) * 1.9, wall: rgb(236, 226, 196), roof: rgb(232, 196, 96), style: 2 };
      if (box(1.3, 0.5)) return { h: 0.62, wall: STONE, roof: rgb(188, 182, 168), style: 2 };
      return undefined;
    case 'exchange':
      if (box(0.75, 0.75)) return { h: 1.25 - Math.abs(dx) * 0.45, wall: rgb(196, 204, 190), roof: rgb(96, 150, 118), style: 2 };
      return undefined;
    case 'courthouse':
      if (box(0.95, 0.6)) return { h: 1.05 - Math.abs(dy) * 0.6, wall: rgb(206, 196, 186), roof: rgb(150, 84, 74), style: 2 };
      return undefined;
    case 'ballpark':
      if (d < 0.75) return { h: 0.04, wall: rgb(90, 170, 74), roof: Math.abs(dx) + Math.abs(dy) < 0.4 ? rgb(196, 146, 92) : rgb(86, 178, 74), style: 0 };
      if (d < 1.15) return { h: 0.35 + (d - 0.75) * 1.3, wall: rgb(170, 110, 84), roof: rgb(214, 206, 186), style: 1 };
      return undefined;
    case 'university':
      if (box(0.28, 0.28)) return { h: 2, wall: rgb(178, 104, 84), roof: rgb(90, 120, 110), style: 1 };
      if (box(1.05, 0.85) && !box(0.65, 0.5)) return { h: 0.7, wall: rgb(178, 104, 84), roof: rgb(92, 104, 112), style: 1 };
      return undefined;
    case 'theater':
      if (box(0.7, 0.6)) return { h: 1.15, wall: rgb(184, 60, 84), roof: rgb(232, 190, 88), style: 1 };
      return undefined;
    case 'harbor':
      if (box(0.12, 1) && dx > 0) return { h: 1.5, wall: rgb(224, 150, 60), roof: rgb(240, 180, 84), style: 0 };
      if (box(1, 0.8)) return { h: hash3(Math.floor(dx * 2.5), Math.floor(dy * 2.5), 9) < 0.45 ? 0.15 : 0.5, wall: rgb(120, 128, 140), roof: rgb(150, 92, 70), style: 0 };
      return undefined;
    case 'mine':
      if (box(0.22, 0.22)) return { h: 1.7, wall: rgb(120, 104, 92), roof: rgb(200, 90, 60), style: 1 };
      if (d < 1.1) return { h: Math.max(0.1, 0.95 - d * 0.8), wall: rgb(72, 66, 66), roof: rgb(88, 80, 78), style: 0 };
      return undefined;
    case 'airfield':
      if (Math.abs(dy) < 0.24 && Math.abs(dx) < 1.4) return { h: 0.03, wall: 0, roof: Math.abs(dy) < 0.07 ? rgb(240, 236, 210) : rgb(94, 94, 98), style: 0 };
      if (Math.abs(dx) < 0.55 && dy > -1 && dy < -0.45) return { h: 0.72 - Math.abs(dx) * 0.5, wall: rgb(164, 172, 178), roof: rgb(196, 204, 210), style: 0 };
      return undefined;
    case 'resort':
      if (d < 0.5) return { h: 1.5 - d * 2.2, wall: rgb(238, 214, 120), roof: Math.floor(Math.atan2(dy, dx) * 2.55) & 1 ? rgb(230, 80, 80) : rgb(244, 236, 220), style: 0 };
      if (d > 0.8 && d < 1.1) return { h: 0.12, wall: rgb(150, 120, 84), roof: rgb(190, 156, 110), style: 0 };
      return undefined;
  }
}

// ---- Terrain -------------------------------------------------------------------

const SEA_DEEP = rgb(20, 52, 98);
const SEA = rgb(34, 86, 138);
const SAND = rgb(196, 176, 122);
const GRASS = rgb(84, 134, 58);
const GRASS2 = rgb(116, 146, 66);
const WHEAT = rgb(182, 160, 76);
const WOOD = rgb(38, 88, 44);
const ROCK = rgb(126, 112, 98);
const SNOW = rgb(232, 238, 244);

/** A drawn map window, kept until the view changes. */
export interface MapCache {
  key: string;
  glyph: Uint32Array;
  fg: Uint32Array;
  bg: Uint32Array;
  /** Depth of the surface in each cell (larger is nearer), for hiding wires behind hills. */
  depth: Float32Array;
  water: number[];
}

export interface Scene {
  world: World;
  cities: CityLook[];
  tint: Tint;
  year: number;
  winter: boolean;
}

export function renderMap(s: Scene, v: View, r: Rect): MapCache {
  const w = s.world;
  const size = r.w * r.h;
  const c: MapCache = { key: '', glyph: new Uint32Array(size), fg: new Uint32Array(size), bg: new Uint32Array(size), depth: new Float32Array(size).fill(-1e9), water: [] };
  c.glyph.fill(32);
  const sky = rgb(14, 12, 14);
  c.bg.fill(sky);
  c.fg.fill(sky);
  // Which node, if any, stands near each ground square.
  const near = new Int16Array(N * N).fill(-1);
  w.nodes.forEach((n, i) => {
    const R = n.type === 'city' ? 3 : 2;
    for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      const gx = Math.floor(n.x) + k;
      const gy = Math.floor(n.y) + j;
      if (gx >= 0 && gy >= 0 && gx < N && gy < N) near[gy * N + gx] = i;
    }
  });
  const modern = s.year >= 1930;
  const [ca, cb] = turn(v.x, v.y, v.rot);
  const rowK = v.zoom * DEPTH * 1.4;
  const riseK = v.zoom * RISE;
  const dStep = 0.42 / rowK;
  const midY = r.h / 2 + 2;
  const dNear = (r.h - midY + 8 * riseK) / rowK + 1;
  // On the far view the buildings are drawn larger than life, so towns can be read.
  const big = v.zoom < 1.5 ? 1.55 : v.zoom < 3 ? 1.2 : 1;
  const dFar = -(midY + 1) / rowK - 1;
  for (let sx = 0; sx < r.w; sx++) {
    const u = (sx + 0.5 - r.w / 2) / v.zoom;
    let top = r.h;
    let lastH = 0;
    let started = false;
    for (let d = dNear; d > dFar && top > 0; d -= dStep) {
      const a = (d + u) * SQ + ca;
      const b = (d - u) * SQ + cb;
      const [x, y] = unturn(a, b, v.rot);
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const g = heightAt(w, x, y);
      const ground = Math.max(0, g);
      let lot: Lot | undefined;
      let extra = 0;
      const ni = near[Math.floor(y) * N + Math.floor(x)]!;
      if (ni >= 0 && g > 0) {
        const n = w.nodes[ni]!;
        lot = n.type === 'city' ? cityLot((x - n.x) / big, (y - n.y) / big, s.cities[ni]!.pop, ni, modern) : siteLot((x - n.x) / big, (y - n.y) / big, n.kind);
        if (lot) extra = lot.h * (0.5 + big / 2);
      }
      const wood = lot || g <= 0.05 || g > 3.4 ? 0 : woodAt(w, x, y);
      const tq = 0.55;
      const tree = wood > 0 && hash3(Math.floor(x / tq), Math.floor(y / tq), 4) < wood * 0.85;
      if (tree) extra = 0.34 + 0.2 * hash3(Math.floor(x / tq), Math.floor(y / tq), 8);
      const h = ground + extra;
      const sy = midY + d * rowK - h * riseK;
      const row = Math.max(0, Math.floor(sy));
      if (row >= top) {
        lastH = h;
        started = true;
        continue;
      }
      // Slope light from the upper left of the world.
      const e = 0.5;
      const gx = Math.max(0, heightAt(w, x + e, y)) - Math.max(0, heightAt(w, x - e, y));
      const gy = Math.max(0, heightAt(w, x, y + e)) - Math.max(0, heightAt(w, x, y - e));
      const light = Math.max(0.42, Math.min(1.45, 0.96 - gx * 0.3 - gy * 0.2));
      const cliff = !started;
      if (cliff) top = Math.min(top, Math.max(row + 1, Math.floor(midY + d * rowK + SLAB * riseK)));
      for (let y2 = top - 1; y2 >= row; y2--) {
        const i = y2 * r.w + sx;
        const isTop = y2 === row;
        c.depth[i] = d;
        if (cliff && !isTop) {
          // The cut edge of the map: layers of earth.
          c.glyph[i] = (sx * 7 + y2 * 3) % 5 === 0 ? 46 : 58;
          c.bg[i] = rgb(54, 40, 30);
          c.fg[i] = rgb(84, 64, 46);
          continue;
        }
        if (lot && lot.h > 0.06 && (!isTop || h - lastH > 0.5)) {
          paintWall(c, i, lot, sx, y2);
          continue;
        }
        paintGround(c, i, s, x, y, g, light, lot, tree, wood, v.zoom, Math.abs(gx) + Math.abs(gy), gx - gy);
        if (s.tint !== 'none' && g > 0) tintCell(c, i, s, x, y, !!lot);
      }
      top = row;
      lastH = h;
      started = true;
    }
  }
  return c;
}

function paintWall(c: MapCache, i: number, lot: Lot, sx: number, sy: number): void {
  // Light comes from the left: alternate faces read as lit and shaded.
  const k = 0.78 + 0.22 * hash3(sx >> 1, 0, 3);
  c.bg[i] = lit(lot.wall, k * 0.8);
  if (lot.style === 1) {
    const on = hash3(sx, sy, 12) < 0.4;
    c.glyph[i] = 58;
    c.fg[i] = on ? rgb(255, 226, 130) : lit(lot.wall, 0.45);
  } else if (lot.style === 2) {
    c.glyph[i] = 124;
    c.fg[i] = lit(lot.wall, 0.52);
  } else {
    c.glyph[i] = 32;
    c.fg[i] = lot.wall;
  }
}

function paintGround(c: MapCache, i: number, s: Scene, x: number, y: number, g: number, light: number, lot: Lot | undefined, tree: boolean, wood: number, zoom: number, steep: number, side: number): void {
  const r = hash3(Math.floor(x * zoom * 1.3), Math.floor(y * zoom * 1.3), 1);
  if (g <= 0) {
    const deep = Math.min(1, -g * 0.9);
    c.bg[i] = mix(SEA, SEA_DEEP, deep);
    c.fg[i] = mix(rgb(120, 176, 214), SEA_DEEP, deep * 0.55);
    c.glyph[i] = r < 0.16 ? 126 : 32;
    c.water.push(i);
    return;
  }
  if (lot) {
    c.bg[i] = lit(lot.roof, light);
    c.fg[i] = lit(lot.roof, light * 0.7);
    c.glyph[i] = lot.h > 0.5 ? (r < 0.3 ? 61 : 32) : 32;
    return;
  }
  if (tree) {
    const pine = s.winter ? mix(WOOD, SNOW, 0.35) : WOOD;
    c.bg[i] = lit(pine, light * 0.8);
    c.fg[i] = lit(pine, light * 1.25 + r * 0.2);
    c.glyph[i] = r < 0.45 ? 94 : r < 0.8 ? 38 : 42;
    return;
  }
  const fields = hash3(Math.floor(x / 2.2), Math.floor(y / 1.8), 6);
  let col = mix(GRASS, GRASS2, hash3(Math.floor(x), Math.floor(y), 2));
  let glyph = r < 0.1 ? 34 : r < 0.22 ? 44 : r < 0.34 ? 46 : 32;
  if (g < 0.17) {
    col = SAND;
    glyph = r < 0.25 ? 46 : 32;
  } else if (g < 1.1 && wood < 0.05 && fields < 0.3 && steep < 0.5) {
    col = fields < 0.16 ? WHEAT : rgb(136, 116, 66);
    glyph = r < 0.45 ? (fields < 0.16 ? 34 : 61) : 32;
  }
  const rock = Math.max(0, Math.min(1, (g - 2.4) / 1.1 + (steep - 1.7) * 0.6));
  if (rock > 0) {
    col = mix(col, ROCK, rock);
    if (rock > 0.4) glyph = steep > 0.5 ? (side > 0 ? 47 : 92) : r < 0.35 ? 94 : 32;
  }
  const snow = Math.max(0, Math.min(1, (g - 4.1) / 0.9), s.winter ? 0.62 : 0);
  if (snow > 0) col = mix(col, SNOW, snow);
  c.bg[i] = lit(col, light);
  c.fg[i] = lit(col, light * (r < 0.5 ? 0.68 : 1.28));
  c.glyph[i] = glyph;
}

function tintCell(c: MapCache, i: number, s: Scene, x: number, y: number, built: boolean): void {
  if (built) return;
  let best = -1;
  let bd = 13;
  for (let k = 0; k < s.world.nCities; k++) {
    const n = s.world.nodes[k]!;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  const t = best >= 0 ? s.cities[best]!.tint : undefined;
  const k = t === undefined ? 0 : 0.72 * (1 - bd / 14);
  const base = mix(c.bg[i]!, rgb(60, 56, 50), 0.45);
  c.bg[i] = t === undefined ? base : mix(base, t, k);
  c.fg[i] = lit(c.bg[i]!, 0.8);
}

/** Copy a drawn map to the screen, with moving water. Clipped, for a screen smaller than the map. */
export function blitMap(buf: CellBuffer, c: MapCache, r: Rect, time: number): void {
  const w = Math.min(r.w, buf.cols - r.x);
  const h = Math.min(r.h, buf.rows - r.y);
  for (let y = 0; y < h; y++) {
    const from = y * r.w;
    const to = (y + r.y) * buf.cols + r.x;
    buf.glyph.set(c.glyph.subarray(from, from + w), to);
    buf.fg.set(c.fg.subarray(from, from + w), to);
    buf.bg.set(c.bg.subarray(from, from + w), to);
  }
  const t = Math.floor(time * 1.4);
  for (const i of c.water) {
    const x = i % r.w;
    const y = (i / r.w) | 0;
    if (x < w && y < h && hash3(x, y, t >> 1) < 0.045) buf.glyph[(y + r.y) * buf.cols + x + r.x] = 45;
  }
}

/** Visit the visible cells of a line strung over the ground between two points. */
export function traceWire(w: World, v: View, r: Rect, c: MapCache, ax: number, ay: number, bx: number, by: number, visit: (sx: number, sy: number, t: number) => void, lift = 0.35): void {
  const len = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(len * v.zoom * 1.6));
  let lx = -1;
  let ly = -1;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const p = project(v, r, x, y, Math.max(0, heightAt(w, x, y)) + lift);
    const sx = Math.floor(p.sx);
    const sy = Math.floor(p.sy);
    if ((sx === lx && sy === ly) || sx < r.x || sy < r.y || sx >= r.x + r.w || sy >= r.y + r.h) continue;
    lx = sx;
    ly = sy;
    if (c.depth[(sy - r.y) * r.w + sx - r.x]! > p.d + 2.2) continue;
    visit(sx, sy, t);
  }
}
