import { Course, type GState, type HoleDef, playShots, type Shot, Tile } from './rules';

/**
 * A minigolf solver for Dimple holes. It plays shots with the real rules
 * and keeps the best few positions after each stroke (a beam search),
 * scoring a position by how far the ball still has to roll *along the
 * course* to the cup: a route distance through hallways, up ramps and
 * down ledges, not a straight line through walls.
 *
 * Used offline to find each hole's `solution` (scripts/dimple-solve.ts)
 * and to report how forgiving a hole is; too slow for the game itself.
 */

/**
 * Route distance from every tile to the cup's tile, in tiles. A ball can
 * cross from one tile to the next if neither is a wall, void or water and
 * the step up at their shared edge is small (ledges are one-way: down only).
 * Unreachable tiles are Infinity.
 */
export function routeField(c: Course): Float32Array {
  const field = new Float32Array(c.w * c.d).fill(Infinity);
  const open = (ix: number, iz: number) => {
    const k = c.kindAt(ix, iz);
    return k !== Tile.Wall && k !== Tile.Void && k !== Tile.Water;
  };
  // Can the ball roll from tile a to its neighbour b? Compare heights at the middle of their shared edge.
  const canStep = (ax: number, az: number, bx: number, bz: number) => {
    const ex = (ax + bx) / 2 + 0.5;
    const ez = (az + bz) / 2 + 0.5;
    return c.tileHeight(bx, bz, ex, ez) <= c.tileHeight(ax, az, ex, ez) + 0.1;
  };
  const start = c.index(Math.floor(c.cup.x), Math.floor(c.cup.z));
  field[start] = 0;
  // Dijkstra on a small grid: a plain array as the queue is plenty.
  const queue: number[] = [start];
  const steps: [number, number, number][] = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  while (queue.length) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (field[queue[i]!]! < field[queue[best]!]!) best = i;
    const cur = queue.splice(best, 1)[0]!;
    const bx = cur % c.w;
    const bz = Math.floor(cur / c.w);
    for (const [dx, dz, cost] of steps) {
      // Walking backwards from the cup: a is the neighbour the ball would roll from.
      const ax = bx + dx;
      const az = bz + dz;
      const a = c.index(ax, az);
      if (a < 0 || !open(ax, az)) continue;
      if (dx && dz && !(open(bx + dx, bz) && open(bx, bz + dz))) continue;
      if (dx && dz ? !(canStep(ax, az, bx + dx, bz) || canStep(ax, az, bx, bz + dz)) : !canStep(ax, az, bx, bz)) continue;
      const d = field[cur]! + cost;
      if (d < field[a]!) {
        if (field[a] === Infinity) queue.push(a);
        field[a] = d;
      }
    }
  }
  return field;
}

/** Route distance from a ball position to the cup. */
export function routeDistance(c: Course, field: Float32Array, x: number, z: number): number {
  const i = c.index(Math.floor(x), Math.floor(z));
  if (i < 0) return Infinity;
  const tileD = field[i]!;
  if (tileD === 0) return Math.hypot(c.cup.x - x, c.cup.z - z);
  return tileD + Math.hypot(Math.floor(x) + 0.5 - x, Math.floor(z) + 0.5 - z) * 0.5;
}

export interface SolveOptions {
  /** Most strokes to try. Default par + 1. */
  maxStrokes?: number;
  /** Positions kept after each stroke. */
  beam?: number;
  /** Angle step in degrees. */
  angleStep?: number;
  /** Power step. */
  powerStep?: number;
  /** Waits to try before each shot (for holes with spinners). */
  waits?: number[];
}

export interface SolveResult {
  shots: Shot[] | undefined;
  /** Shots tried in all. */
  tried: number;
  /** For the solution: of the small nudges to each shot (+-1 degree, +-0.02 power), how many still sink it. */
  forgiveness: number;
}

/** Play shots and score where the ball ends: -1 when sunk, Infinity after a penalty. */
function score(def: HoleDef, field: Float32Array, shots: Shot[]): { d: number; s: GState } {
  const s = playShots(def, shots);
  if (s.phase === 'sunk') return { d: -1, s };
  if (s.strokes !== shots.length) return { d: Infinity, s };
  return { d: routeDistance(s.course, field, s.ball.x, s.ball.z), s };
}

/** How many of the 4 nudges of every shot in a solution still sink it, as a fraction. */
export function forgiveness(def: HoleDef, shots: readonly Shot[]): number {
  let ok = 0;
  let n = 0;
  for (let i = 0; i < shots.length; i++) {
    for (const [da, dp] of [
      [-1, 0],
      [1, 0],
      [0, -0.02],
      [0, 0.02],
    ] as const) {
      const sh = shots.map((x) => [...x] as Shot);
      sh[i]![0] += da;
      sh[i]![1] = Math.min(1, sh[i]![1] + dp);
      n++;
      if (playShots(def, sh).phase === 'sunk') ok++;
    }
  }
  return n ? ok / n : 0;
}

export function solve(def: HoleDef, o: SolveOptions = {}): SolveResult {
  const course = new Course(def);
  const field = routeField(course);
  const maxStrokes = o.maxStrokes ?? def.par + 1;
  const beamSize = o.beam ?? 8;
  const aStep = o.angleStep ?? 3;
  const pStep = o.powerStep ?? 0.05;
  const waits = o.waits ?? (def.spinners?.length ? [0, 0.5, 1, 1.5, 2] : [0]);
  let beam: { shots: Shot[]; d: number; x: number; z: number }[] = [{ shots: [], d: Infinity, x: 0, z: 0 }];
  let tried = 0;
  let best: Shot[] | undefined;
  let bestForgive = -1;
  for (let depth = 0; depth < maxStrokes; depth++) {
    const next: { shots: Shot[]; d: number; x: number; z: number }[] = [];
    for (const b of beam) {
      for (let a = 0; a < 360; a += aStep) {
        for (let p = 0.08; p <= 1.0001; p += pStep) {
          for (const w of waits) {
            const shot: Shot = [a, Math.round(p * 100) / 100];
            if (w) shot.push(w);
            const shots: Shot[] = [...b.shots, shot];
            tried++;
            const r = score(def, field, shots);
            if (r.d < 0) {
              const f = forgiveness(def, shots);
              if (!best || shots.length < best.length || (shots.length === best.length && f > bestForgive)) {
                best = shots;
                bestForgive = f;
              }
            } else if (r.d < Infinity) next.push({ shots, d: r.d, x: r.s.ball.x, z: r.s.ball.z });
          }
        }
      }
    }
    if (best) break;
    // Keep the best positions, but not several copies of the same spot.
    next.sort((p, q) => p.d - q.d);
    beam = [];
    for (const n of next) {
      if (beam.length >= beamSize) break;
      if (beam.every((b) => Math.hypot(b.x - n.x, b.z - n.z) > 0.6)) beam.push(n);
    }
    if (!beam.length) break;
  }
  return { shots: best, tried, forgiveness: Math.max(0, bestForgive) };
}
