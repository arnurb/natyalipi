import { dcos, dsin } from '../../../src';

/**
 * Dimple rules: minigolf on a tiled course with heights, ramps, sand, water,
 * posts and spinning sweepers. Pure functions and plain data, so tests can
 * play holes headless and every shot replays the same way.
 *
 * World units: one map tile is 1 x 1. x runs right across the map, z away
 * from the viewer (map row 0 is the far end), y up. Tile (ix, iz) covers
 * [ix, ix+1] x [iz, iz+1]; map row r is iz = rows - 1 - r.
 *
 * Map characters:
 *   .  green          :  sand (slow)        ~  water (penalty)
 *   #  wall           (space) void: the ball falls off the course (penalty)
 *   T  tee            H  cup                o  post (round bumper)
 *   S  sweeper hub (a bar spinning over the green)
 *   ^ v < >  ramp, the arrow points uphill (toward the high end)
 * Heights: an optional second map of digits, each 0.25 units (space or '.' is 0).
 * Ramps take their heights from the tiles at their two ends, and walls stand
 * WALL_H above the highest floor next to them (their digits are ignored).
 */

export const TICK = 1 / 120;
export const BALL_R = 0.16;
export const CUP_R = 0.24;
export const POST_R = 0.24;
export const HUB_R = 0.14;
export const BAR_R = 0.08;
export const WALL_H = 0.3;
/** Height unit of the digits in a heights map. */
export const STEP = 0.25;
/** Bottom of the floating course slab, for drawing. */
export const BASE = -0.9;
/** Fastest shot, units per second. */
export const MAX_SPEED = 10;
/** Gravity along slopes and in the air. */
export const GRAVITY = 7;
/** Rolling friction (deceleration, units/s^2). */
export const ROLL = 1.5;
export const SAND = 6;
/** Slower than this over the cup and the ball drops in; faster and it lips out. */
export const CAPTURE = 2.4;
/** Strokes before the hole is picked up. */
export const MAX_STROKES = 9;
const BOUNCE = 0.72;
const CLIMB = 0.1;
const DROP = 0.12;

export const Tile = { Void: 0, Green: 1, Wall: 2, Sand: 3, Water: 4, Ramp: 5 } as const;
export type Tile = (typeof Tile)[keyof typeof Tile];

export interface SpinnerDef {
  /** Half-length of the bar. */
  length: number;
  /** Turn speed, radians per second (negative turns the other way). */
  speed: number;
  /** Starting angle in radians. */
  phase?: number;
}

export interface HoleDef {
  name: string;
  par: number;
  /** A vague line for the player. */
  motto: string;
  map: string[];
  heights?: string[];
  /** One per 'S' in the map, in reading order. */
  spinners?: SpinnerDef[];
  /** A proven way round: shots of [angle in degrees (0 is +x, 90 is away), power 0..1, seconds to wait first]. */
  solution: Shot[];
}

export type Shot = [angleDeg: number, power: number, wait?: number];

interface RampInfo {
  /** Uphill direction. */
  dx: number;
  dz: number;
  lo: number;
  hi: number;
  /** Tiles in the run, and this tile's place in it from the low end. */
  n: number;
  k: number;
}

export interface Spinner extends SpinnerDef {
  x: number;
  z: number;
}

/** A hole built from its definition: tiles, heights and objects. */
export class Course {
  readonly w: number;
  readonly d: number;
  readonly kind: Uint8Array;
  /** Floor height of each tile (wall: its top). */
  readonly height: Float32Array;
  readonly ramps = new Map<number, RampInfo>();
  readonly tee: { x: number; z: number };
  readonly cup: { x: number; z: number };
  readonly posts: { x: number; z: number }[] = [];
  readonly spinners: Spinner[] = [];
  /** Highest point, for camera fitting. */
  readonly top: number;

  constructor(def: HoleDef) {
    const rows = def.map.length;
    const w = Math.max(...def.map.map((r) => r.length));
    this.w = w;
    this.d = rows;
    this.kind = new Uint8Array(w * rows);
    this.height = new Float32Array(w * rows);
    let tee: { x: number; z: number } | undefined;
    let cup: { x: number; z: number } | undefined;
    const arrows: Record<string, [number, number]> = { '^': [0, 1], v: [0, -1], '>': [1, 0], '<': [-1, 0] };
    const sp = def.spinners ?? [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < w; c++) {
        const ch = def.map[r]![c] ?? ' ';
        const iz = rows - 1 - r;
        const i = iz * w + c;
        const hc = def.heights?.[r]?.[c] ?? '0';
        const h = hc >= '0' && hc <= '9' ? (hc.charCodeAt(0) - 48) * STEP : 0;
        const at = { x: c + 0.5, z: iz + 0.5 };
        let k: Tile = Tile.Green;
        if (ch === ' ') k = Tile.Void;
        else if (ch === '#') k = Tile.Wall;
        else if (ch === ':') k = Tile.Sand;
        else if (ch === '~') k = Tile.Water;
        else if (ch in arrows) k = Tile.Ramp;
        else if (ch === 'T') tee = at;
        else if (ch === 'H') cup = at;
        else if (ch === 'o') this.posts.push(at);
        else if (ch === 'S') {
          const s = sp[this.spinners.length];
          if (!s) throw new Error(`${def.name}: an S without a spinner`);
          this.spinners.push({ ...s, ...at });
        }
        this.kind[i] = k;
        this.height[i] = k === Tile.Wall ? h + WALL_H : h;
      }
    }
    if (!tee || !cup) throw new Error(`${def.name}: needs a T and an H`);
    this.tee = tee;
    this.cup = cup;
    // Ramps: find each run along its arrow and take heights from its two ends.
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < w; c++) {
        const ch = def.map[r]![c] ?? ' ';
        const dir = arrows[ch];
        if (!dir) continue;
        const [dx, dz] = dir;
        const iz = rows - 1 - r;
        const same = (x: number, z: number) => this.inside(x, z) && (def.map[rows - 1 - z]![x] ?? ' ') === ch;
        let k = 0;
        while (same(c - dx * (k + 1), iz - dz * (k + 1))) k++;
        let up = 0;
        while (same(c + dx * (up + 1), iz + dz * (up + 1))) up++;
        const end = (x: number, z: number) => {
          const j = this.index(x, z);
          return j >= 0 && this.kind[j] !== Tile.Void && this.kind[j] !== Tile.Ramp && this.kind[j] !== Tile.Wall ? this.height[j]! : this.height[iz * w + c]!;
        };
        const lo = end(c - dx * (k + 1), iz - dz * (k + 1));
        const hi = end(c + dx * (up + 1), iz + dz * (up + 1));
        this.ramps.set(iz * w + c, { dx, dz, lo, hi, n: k + up + 1, k });
      }
    }
    // Walls stand a rail's height above the highest floor they touch.
    for (let iz = 0; iz < rows; iz++) {
      for (let ix = 0; ix < w; ix++) {
        const i = iz * w + ix;
        if (this.kind[i] !== Tile.Wall) continue;
        let floor = -Infinity;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const j = this.index(ix + dx, iz + dz);
            if (j < 0 || this.kind[j] === Tile.Wall || this.kind[j] === Tile.Void) continue;
            const ramp = this.ramps.get(j);
            floor = Math.max(floor, ramp ? Math.max(ramp.lo, ramp.lo + ((ramp.hi - ramp.lo) * (ramp.k + 1)) / ramp.n) : this.height[j]!);
          }
        }
        if (floor > -Infinity) this.height[i] = floor + WALL_H;
      }
    }
    let top = 0;
    for (let i = 0; i < this.height.length; i++) if (this.kind[i] !== Tile.Void) top = Math.max(top, this.height[i]!);
    this.top = top;
  }

  inside(ix: number, iz: number): boolean {
    return ix >= 0 && iz >= 0 && ix < this.w && iz < this.d;
  }

  index(ix: number, iz: number): number {
    return this.inside(ix, iz) ? iz * this.w + ix : -1;
  }

  kindAt(ix: number, iz: number): Tile {
    const i = this.index(ix, iz);
    return i < 0 ? Tile.Void : (this.kind[i] as Tile);
  }

  /** Surface height of tile (ix, iz) at a point (clamped into the tile). -Infinity for void. */
  tileHeight(ix: number, iz: number, x: number, z: number): number {
    const i = this.index(ix, iz);
    if (i < 0 || this.kind[i] === Tile.Void) return -Infinity;
    const ramp = this.ramps.get(i);
    if (!ramp) return this.height[i]!;
    const fx = Math.min(1, Math.max(0, x - ix));
    const fz = Math.min(1, Math.max(0, z - iz));
    // How far along the uphill direction, 0..1 across this tile.
    const u = ramp.dx > 0 ? fx : ramp.dx < 0 ? 1 - fx : ramp.dz > 0 ? fz : 1 - fz;
    return ramp.lo + ((ramp.hi - ramp.lo) * (ramp.k + u)) / ramp.n;
  }

  /** Surface height under a point. */
  heightAt(x: number, z: number): number {
    return this.tileHeight(Math.floor(x), Math.floor(z), x, z);
  }

  /** Downhill pull: the surface gradient under a point (0 off ramps). */
  slopeAt(x: number, z: number): [number, number] {
    const ramp = this.ramps.get(this.index(Math.floor(x), Math.floor(z)));
    if (!ramp) return [0, 0];
    const g = (ramp.hi - ramp.lo) / ramp.n;
    return [ramp.dx * g, ramp.dz * g];
  }
}

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  air: boolean;
}

export type Phase = 'aim' | 'roll' | 'penalty' | 'sunk' | 'picked';

export type GEvent = 'hit' | 'wall' | 'post' | 'sweep' | 'lip' | 'sink' | 'splash' | 'out' | 'sand' | 'rest' | 'land';

export interface GState {
  def: HoleDef;
  course: Course;
  ball: Ball;
  /** Where the ball last came to rest (penalties put it back here). */
  rest: { x: number; z: number };
  phase: Phase;
  strokes: number;
  /** Seconds since the hole began: spinners turn with it. */
  t: number;
  /** Time left in the current penalty pause. */
  wait: number;
  /** What the last penalty was, for the message. */
  penalty?: 'splash' | 'out';
  lipped: boolean;
}

export function newHole(def: HoleDef): GState {
  const course = new Course(def);
  const { x, z } = course.tee;
  return {
    def,
    course,
    ball: { x, y: course.heightAt(x, z), z, vx: 0, vy: 0, vz: 0, air: false },
    rest: { x, z },
    phase: 'aim',
    strokes: 0,
    t: 0,
    wait: 0,
    lipped: false,
  };
}

/** Angle of the spinner's bar at time t. */
export function spinnerAngle(s: Spinner, t: number): number {
  return (s.phase ?? 0) + s.speed * t;
}

/** Aim straight at the cup from where the ball sits (radians). */
export function aimAtCup(s: GState): number {
  return Math.atan2(s.course.cup.z - s.ball.z, s.course.cup.x - s.ball.x);
}

/** Strike the ball: angle in radians (0 is +x, pi/2 away), power 0..1. */
export function shoot(s: GState, angle: number, power: number): boolean {
  if (s.phase !== 'aim') return false;
  const p = Math.min(1, Math.max(0.02, power));
  s.ball.vx = dcos(angle) * p * MAX_SPEED;
  s.ball.vz = dsin(angle) * p * MAX_SPEED;
  s.phase = 'roll';
  s.strokes++;
  s.lipped = false;
  return true;
}

/** Push the ball out of a circle (or capsule end) and bounce it. Returns true on a hit. */
function bounceOff(b: Ball, px: number, pz: number, reach: number, e: number, mvx = 0, mvz = 0): boolean {
  let nx = b.x - px;
  let nz = b.z - pz;
  const dist = Math.hypot(nx, nz);
  if (dist >= reach) return false;
  if (dist < 1e-9) {
    nx = 1;
    nz = 0;
  } else {
    nx /= dist;
    nz /= dist;
  }
  b.x = px + nx * reach;
  b.z = pz + nz * reach;
  const rvx = b.vx - mvx;
  const rvz = b.vz - mvz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    b.vx -= (1 + e) * vn * nx;
    b.vz -= (1 + e) * vn * nz;
  }
  return true;
}

/** Walls, raised edges, posts and spinners. */
function collide(s: GState, ev: GEvent[]): void {
  const b = s.ball;
  const c = s.course;
  const bx = Math.floor(b.x);
  const bz = Math.floor(b.z);
  let hitWall = false;
  for (let iz = bz - 1; iz <= bz + 1; iz++) {
    for (let ix = bx - 1; ix <= bx + 1; ix++) {
      if (ix === bx && iz === bz) continue;
      const k = c.kindAt(ix, iz);
      if (k === Tile.Void) continue;
      const px = Math.min(ix + 1, Math.max(ix, b.x));
      const pz = Math.min(iz + 1, Math.max(iz, b.z));
      const blocks = k === Tile.Wall || c.tileHeight(ix, iz, px, pz) > b.y + CLIMB;
      if (!blocks) continue;
      if (bounceOff(b, px, pz, BALL_R, BOUNCE)) hitWall = true;
    }
  }
  if (hitWall && Math.hypot(b.vx, b.vz) > 0.4) ev.push('wall');
  for (const p of c.posts) {
    if (bounceOff(b, p.x, p.z, BALL_R + POST_R, BOUNCE) && Math.hypot(b.vx, b.vz) > 0.4) ev.push('post');
  }
  for (const sp of c.spinners) {
    if (bounceOff(b, sp.x, sp.z, BALL_R + HUB_R, BOUNCE)) ev.push('post');
    if (b.y > c.heightAt(sp.x, sp.z) + 0.5) continue;
    const a = spinnerAngle(sp, s.t);
    const ux = dcos(a);
    const uz = dsin(a);
    // Closest point on the bar (both arms) to the ball.
    const along = Math.max(-sp.length, Math.min(sp.length, (b.x - sp.x) * ux + (b.z - sp.z) * uz));
    const px = sp.x + ux * along;
    const pz = sp.z + uz * along;
    // The bar's own velocity there: it sweeps the ball along.
    const mvx = -sp.speed * (pz - sp.z);
    const mvz = sp.speed * (px - sp.x);
    if (bounceOff(b, px, pz, BALL_R + BAR_R, 0.5, mvx, mvz)) ev.push('sweep');
  }
}

/** One fixed step of TICK seconds. */
export function stepHole(s: GState): GEvent[] {
  const ev: GEvent[] = [];
  s.t += TICK;
  if (s.phase === 'penalty') {
    s.wait -= TICK;
    if (s.wait <= 0) {
      const { x, z } = s.rest;
      Object.assign(s.ball, { x, z, y: s.course.heightAt(x, z), vx: 0, vy: 0, vz: 0, air: false });
      s.phase = s.strokes >= MAX_STROKES ? 'picked' : 'aim';
    }
    return ev;
  }
  const b = s.ball;
  const c = s.course;
  if (s.phase === 'aim') {
    // A sweeper can still knock a resting ball.
    const before = ev.length;
    collide(s, ev);
    if (ev.length > before && ev.includes('sweep')) s.phase = 'roll';
    return ev;
  }
  if (s.phase !== 'roll') return ev;

  const tile = c.kindAt(Math.floor(b.x), Math.floor(b.z));
  if (!b.air) {
    const [gx, gz] = c.slopeAt(b.x, b.z);
    b.vx -= GRAVITY * gx * TICK;
    b.vz -= GRAVITY * gz * TICK;
    // Near the cup the green dips a little toward it.
    const cx = c.cup.x - b.x;
    const cz = c.cup.z - b.z;
    const cd = Math.hypot(cx, cz);
    if (cd < 0.5 && cd > 1e-6) {
      b.vx += (cx / cd) * 1.2 * TICK;
      b.vz += (cz / cd) * 1.2 * TICK;
    }
    const sp = Math.hypot(b.vx, b.vz);
    const drag = (tile === Tile.Sand ? SAND : ROLL) * TICK;
    if (sp <= drag) {
      b.vx = 0;
      b.vz = 0;
    } else {
      b.vx *= (sp - drag) / sp;
      b.vz *= (sp - drag) / sp;
    }
  }
  b.x += b.vx * TICK;
  b.z += b.vz * TICK;
  collide(s, ev);

  const surf = c.heightAt(b.x, b.z);
  if (b.air) {
    b.vy -= GRAVITY * TICK;
    b.y += b.vy * TICK;
    if (b.y <= surf) {
      b.y = surf;
      b.vy = 0;
      b.air = false;
      ev.push('land');
    }
  } else if (surf < b.y - DROP) {
    b.air = true;
    b.vy = 0;
  } else b.y = surf;

  if (b.y < BASE - 2) return penalize(s, 'out', ev);
  const under = c.kindAt(Math.floor(b.x), Math.floor(b.z));
  if (!b.air && under === Tile.Water) return penalize(s, 'splash', ev);
  if (!b.air && under === Tile.Sand && tile !== Tile.Sand) ev.push('sand');

  // The cup.
  const speed = Math.hypot(b.vx, b.vz);
  if (!b.air && Math.hypot(c.cup.x - b.x, c.cup.z - b.z) < CUP_R) {
    if (speed < CAPTURE) {
      s.phase = 'sunk';
      b.x = c.cup.x;
      b.z = c.cup.z;
      b.vx = b.vz = 0;
      ev.push('sink');
      return ev;
    }
    if (!s.lipped) ev.push('lip');
    s.lipped = true;
  } else s.lipped = false;

  // Come to rest on the flat (a slope keeps it rolling).
  const [gx, gz] = c.slopeAt(b.x, b.z);
  if (!b.air && speed < 0.05 && Math.hypot(gx, gz) < 0.02) {
    b.vx = b.vz = 0;
    s.rest = { x: b.x, z: b.z };
    s.phase = s.strokes >= MAX_STROKES ? 'picked' : 'aim';
    ev.push('rest');
  }
  return ev;
}

function penalize(s: GState, why: 'splash' | 'out', ev: GEvent[]): GEvent[] {
  s.strokes++;
  s.penalty = why;
  s.phase = 'penalty';
  s.wait = 1.2;
  ev.push(why);
  return ev;
}

/** Strokes on a hole as a golfer says it. */
export function scoreName(strokes: number, par: number): string {
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  const names: Record<number, string> = { [-3]: 'Albatross!', [-2]: 'Eagle!', [-1]: 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
  return names[d] ?? (d < 0 ? 'Under par!' : `${d} over par`);
}

/** Play a list of shots, waiting for the ball to settle after each. Returns the final state. */
export function playShots(def: HoleDef, shots: readonly Shot[] = def.solution, limit = 40): GState {
  const s = newHole(def);
  for (const [deg, power, wait = 0] of shots) {
    if (s.phase === 'sunk' || s.phase === 'picked') break;
    for (let n = Math.round(wait / TICK); n > 0; n--) stepHole(s);
    shoot(s, (deg * Math.PI) / 180, power);
    let n = 0;
    while ((s.phase === 'roll' || s.phase === 'penalty') && n++ < limit / TICK) stepHole(s);
  }
  return s;
}
