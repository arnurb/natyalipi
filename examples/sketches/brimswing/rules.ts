import { dcos, dsin, Liquid } from '../../../src';

/**
 * Brimswing rules, headless: a glass cistern of clear water seen from the
 * side, a spring of heavy luminous solution on the left that pours in when
 * its valve is open, and pendulum cranes that swing paddles through the
 * flow. The solution is a real liquid (a FLIP particle liquid on the fluid
 * module's MAC grid): it falls, pools, sloshes, runs left to right with the
 * current and drains through holes in the floor into flasks below. Fill the
 * marked flasks before the springs run dry.
 *
 * A crane can be caught: it locks at the next notch of its swing (either
 * end, or the bottom), holding its paddle there as a lid or a dam, and when
 * let go it swings on from where it stopped. Time is fixed steps of TICK,
 * and the fluid replays bit for bit, so every level has a scripted solution
 * that the tests play.
 */

/** Fluid cells per map unit (one map character, one voxel). */
export const CELL = 4;
/** Map size in units. */
export const MAP_W = 18;
export const MAP_H = 10;
/** One rules step, in seconds. */
export const TICK = 1 / 30;
/** Pendulum gravity in units per second squared: a 6 unit arm swings in about 4.9 s. */
export const GRAVITY = 10;
/** Particles a spring pours per second while its valve is open. */
export const SPRING_RATE = 90;

/** Liquid tuning (kept together so levels can be retuned by simulation). */
export const TUNE = { gravity: 70, current: 6, spout: 16, flip: 0.9 };

export type Dye = 'cobalt' | 'saffron';
export type PaddleKind = 'lid' | 'dam';

export interface CraneDef {
  /** Pivot, in map units from the tank's top-left corner. */
  x: number;
  y: number;
  /** Arm length in units: longer arms swing slower. */
  length: number;
  /** Half swing in radians. */
  amp: number;
  /** Where in its swing it starts, 0..1 of a period (0 is the bottom, moving right). */
  phase?: number;
  paddle: PaddleKind;
  /** No clutch: it swings forever and cannot be caught. */
  wild?: boolean;
}

export interface FlaskDef {
  /** Particles of solution it holds when full. Waste drains have none. */
  need?: number;
  /** For a mixing flask: allowed share of saffron when it fills, [lo, hi]. */
  mix?: [number, number];
  /** A drain to the dusk: takes solution and never fills. */
  waste?: boolean;
}

export interface LevelDef {
  name: string;
  /** One vague line: the player finds the rest. */
  motto: string;
  hints: string[];
  /**
   * MAP_H rows of MAP_W characters: '#' stone, ' ' water, 'S' a cobalt
   * spring, 'T' a saffron spring (springs sit in the left column and pour
   * right), and in the bottom row a letter for a flask under a hole or '~'
   * for a drain to the dusk. A right column of water spills over the brim.
   */
  map: string[];
  cranes: CraneDef[];
  /** Seconds of flow in each spring, in map order (top to bottom). */
  springs: number[];
  flasks: Record<string, FlaskDef>;
  /** Proven solution: [seconds, action] with action 'v' (valve) or a crane number '1'..'3'. */
  solution: [number, string][];
}

export interface CraneState {
  def: CraneDef;
  /** Swing clock: phase angle psi, theta = amp * sin(psi). */
  psi: number;
  /** Radians per second of psi. */
  rate: number;
  locked: boolean;
  /** Will lock at the next notch. */
  catching: boolean;
  theta: number;
  /** Paddle rectangle in fluid cells (x, y, w, h), and its velocity in cells per second. */
  rect: [number, number, number, number];
  vx: number;
  vy: number;
}

export interface SpringState {
  dye: Dye;
  /** Spout cell in fluid cells. */
  x: number;
  y: number;
  /** Seconds of flow left. */
  left: number;
  total: number;
  /** Fraction of a particle carried to the next tick. */
  carry: number;
}

export interface FlaskState {
  id: string;
  def: FlaskDef;
  /** Hole columns in fluid cells: x0 .. x0 + w - 1. */
  x0: number;
  w: number;
  cobalt: number;
  saffron: number;
  full: boolean;
  /** Seconds since solution last fell in (for sounds). */
  lastIn: number;
}

export interface Drip {
  x: number;
  y: number;
  vy: number;
  /** 0 cobalt, 1 saffron. */
  dye: number;
}

export type BEvent = 'valve' | 'lock' | 'unlock' | 'catch' | 'fill' | 'full' | 'spoiled' | 'stalled' | 'win';

export interface BState {
  level: LevelDef;
  liquid: Liquid;
  /** Static solids from the map (fluid cells), so moving paddles can be put back. */
  stone: Uint8Array;
  cranes: CraneState[];
  springs: SpringState[];
  flasks: FlaskState[];
  valve: boolean;
  time: number;
  ticks: number;
  /** Particles lost over the brim or down drains. */
  spilled: number;
  /** Seconds since the springs ran dry with no flask gaining. */
  idleDry: number;
  /** The springs are dry and nothing has reached a flask for a while: the player may still let something go. */
  stalled: boolean;
  won: boolean;
  lost?: 'spoiled';
  drips: Drip[];
  /** Deterministic jitter for spouts. */
  seed: number;
}

export const FW = MAP_W * CELL;
export const FH = MAP_H * CELL;
const TAG: Record<Dye, number> = { cobalt: 0, saffron: 1 };

export const PADDLE: Record<PaddleKind, { w: number; h: number }> = {
  lid: { w: 7, h: 2 },
  dam: { w: 2, h: 10 },
};

const isFlaskChar = (c: string) => c === '~' || (c >= 'a' && c <= 'z');

export function craneRate(def: CraneDef): number {
  return Math.sqrt(GRAVITY / def.length);
}

export function newGame(level: LevelDef): BState {
  if (level.map.length !== MAP_H || level.map.some((r) => r.length !== MAP_W)) throw new Error(`${level.name}: map must be ${MAP_W} x ${MAP_H}`);
  const rightOpen = level.map.some((r) => r[MAP_W - 1] === ' ');
  const liquid = new Liquid({ width: FW, height: FH, gravity: TUNE.gravity, flip: TUNE.flip, iterations: 40, capacity: 9000, edges: { right: rightOpen ? 'open' : 'wall', bottom: 'open' } });
  const stone = new Uint8Array(FW * FH);
  const springs: SpringState[] = [];
  const flasks: FlaskState[] = [];
  let si = 0;
  for (let r = 0; r < MAP_H; r++) {
    for (let c = 0; c < MAP_W; c++) {
      const ch = level.map[r]![c]!;
      const bottom = r === MAP_H - 1;
      if (ch === '#' || (bottom && !isFlaskChar(ch))) {
        for (let y = r * CELL; y < (r + 1) * CELL; y++) for (let x = c * CELL; x < (c + 1) * CELL; x++) stone[x + y * FW] = 1;
      }
      if (ch === 'S' || ch === 'T') {
        const total = level.springs[si++] ?? 10;
        springs.push({ dye: ch === 'S' ? 'cobalt' : 'saffron', x: c * CELL + 1, y: r * CELL + 2, left: total, total, carry: 0 });
      }
      if (bottom && isFlaskChar(ch)) {
        const prev = flasks.at(-1);
        if (ch === '~' && prev?.def.waste && prev.x0 + prev.w === c * CELL) prev.w += CELL;
        else {
          const def = ch === '~' ? { waste: true } : level.flasks[ch];
          if (!def) throw new Error(`${level.name}: no flask '${ch}'`);
          flasks.push({ id: ch === '~' ? `~${c}` : ch, def, x0: c * CELL, w: CELL, cobalt: 0, saffron: 0, full: false, lastIn: 99 });
        }
      }
    }
  }
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (stone[x + y * FW]) liquid.grid.setSolid(x, y);
  const cranes = level.cranes.map((def): CraneState => {
    const c: CraneState = { def, psi: (def.phase ?? 0) * Math.PI * 2, rate: craneRate(def), locked: false, catching: false, theta: 0, rect: [0, 0, 0, 0], vx: 0, vy: 0 };
    placeCrane(c);
    return c;
  });
  const s: BState = { level, liquid, stone, cranes, springs, flasks, valve: false, time: 0, ticks: 0, spilled: 0, idleDry: 0, stalled: false, won: false, drips: [], seed: 12345 };
  for (const c of cranes) stampPaddle(s, c, undefined);
  return s;
}

/** Arm end (top centre of the paddle) in fluid cells. */
export function armEnd(def: CraneDef, theta: number): { x: number; y: number } {
  return { x: (def.x + def.length * dsin(theta)) * CELL, y: (def.y + def.length * dcos(theta)) * CELL };
}

function placeCrane(c: CraneState): void {
  const { def } = c;
  c.theta = def.amp * dsin(c.psi);
  const end = armEnd(def, c.theta);
  const p = PADDLE[def.paddle];
  c.rect = [end.x - p.w / 2, end.y, p.w, p.h];
  const w = c.locked ? 0 : def.amp * dcos(c.psi) * c.rate;
  // d(end)/dt = L * (cos theta, -sin theta) * dtheta/dt, in cells.
  c.vx = def.length * CELL * dcos(c.theta) * w;
  c.vy = -def.length * CELL * dsin(c.theta) * w;
}

/** Cells a paddle covers: centres inside its rectangle. */
function paddleCells(rect: readonly number[], fn: (x: number, y: number) => void): void {
  const [x, y, w, h] = rect as [number, number, number, number];
  for (let cy = Math.ceil(y - 0.5); cy + 0.5 < y + h; cy++) for (let cx = Math.ceil(x - 0.5); cx + 0.5 < x + w; cx++) if (cx >= 0 && cy >= 0 && cx < FW && cy < FH) fn(cx, cy);
}

/** Move a paddle's solid cells from its old rectangle to its new one. */
function stampPaddle(s: BState, c: CraneState, old: readonly number[] | undefined): void {
  const grid = s.liquid.grid;
  const now = new Set<number>();
  paddleCells(c.rect, (x, y) => now.add(x + y * FW));
  if (old) paddleCells(old, (x, y) => {
    const k = x + y * FW;
    if (!now.has(k) && !s.stone[k] && !otherPaddle(s, c, x, y)) grid.setSolid(x, y, false);
  });
  for (const k of now) grid.setSolid(k % FW, Math.floor(k / FW), true);
}

function otherPaddle(s: BState, c: CraneState, x: number, y: number): boolean {
  for (const o of s.cranes) {
    if (o === c) continue;
    const [rx, ry, rw, rh] = o.rect;
    if (x + 0.5 > rx && x + 0.5 < rx + rw && y + 0.5 > ry && y + 0.5 < ry + rh) return true;
  }
  return false;
}

export interface BInput {
  /** Toggle the valves. */
  valve?: boolean;
  /** Toggle catching / letting go of this crane (0-based). */
  crane?: number;
}

const QUARTER = Math.PI / 2;

/** Next value of a small deterministic generator, 0..1. */
function rand(s: BState): number {
  s.seed = (Math.imul(s.seed, 1103515245) + 12345) >>> 0;
  return (s.seed >>> 8) / 16777216;
}

/** Advance one TICK. */
export function stepGame(s: BState, input: BInput = {}): BEvent[] {
  const ev: BEvent[] = [];
  const dt = TICK;
  const liq = s.liquid;
  const grid = liq.grid;
  const over = s.won || s.lost !== undefined;
  if (!over && input.valve) {
    s.valve = !s.valve;
    ev.push('valve');
  }
  if (!over && input.crane !== undefined) {
    const c = s.cranes[input.crane];
    if (c && !c.def.wild) {
      if (c.locked) {
        c.locked = false;
        ev.push('unlock');
      } else {
        c.catching = !c.catching;
        if (c.catching) ev.push('catch');
      }
    }
  }

  // Cranes swing; a catching crane stops dead on the next notch.
  for (const c of s.cranes) {
    const old = [...c.rect];
    if (!c.locked) {
      const next = c.psi + c.rate * dt;
      if (c.catching) {
        const notch = Math.floor(c.psi / QUARTER + 1e-9) + 1;
        if (next >= notch * QUARTER - 1e-9) {
          c.psi = notch * QUARTER;
          c.locked = true;
          c.catching = false;
          ev.push('lock');
        } else c.psi = next;
      } else c.psi = next;
      if (c.psi > Math.PI * 8) c.psi -= Math.PI * 8;
    }
    placeCrane(c);
    stampPaddle(s, c, old);
  }
  // Water a paddle moved into is shoved out ahead of it; water beside a moving paddle is dragged along.
  for (let i = liq.count - 1; i >= 0; i--) {
    const x = liq.x[i]!;
    const y = liq.y[i]!;
    for (const c of s.cranes) {
      const [rx, ry, rw, rh] = c.rect;
      if (x < rx - 1 || x > rx + rw + 1 || y < ry - 1 || y > ry + rh + 1) continue;
      if (grid.isSolid(x, y)) liq.eject(i, c.vx, c.vy);
      else if (!c.locked) {
        liq.u[i] = liq.u[i]! + (c.vx - liq.u[i]!) * 0.5;
        liq.v[i] = liq.v[i]! + (c.vy - liq.v[i]!) * 0.5;
      }
      break;
    }
  }

  // Springs pour while the valve is open.
  let pouring = false;
  for (const sp of s.springs) {
    if (!s.valve || sp.left <= 0) continue;
    pouring = true;
    sp.left = Math.max(0, sp.left - dt);
    sp.carry += SPRING_RATE * dt;
    while (sp.carry >= 1) {
      sp.carry -= 1;
      liq.add(sp.x + rand(s) * 1.5, sp.y - 1.4 + rand(s) * 2.8, TUNE.spout + rand(s) * 2, 0, TAG[sp.dye]);
    }
  }

  // The current: the cistern leans a little, so the solution runs left to right.
  const push = TUNE.current * dt;
  for (let i = 0; i < liq.count; i++) liq.u[i] = liq.u[i]! + push;

  const exits = liq.step(dt);

  let gained = 0;
  for (const fl of s.flasks) fl.lastIn += dt;
  for (const e of exits) {
    if (e.side !== 'bottom') {
      s.spilled++;
      continue;
    }
    const fl = s.flasks.find((f) => e.x >= f.x0 && e.x < f.x0 + f.w);
    if (!fl || fl.full) {
      s.spilled++;
      continue;
    }
    if (e.tag === 1) fl.saffron++;
    else fl.cobalt++;
    if (fl.lastIn > 0.4) ev.push('fill');
    fl.lastIn = 0;
    if (s.drips.length < 50) s.drips.push({ x: e.x, y: FH, vy: Math.max(4, e.v * 0.5), dye: e.tag });
    if (fl.def.waste) {
      s.spilled++;
      continue;
    }
    gained++;
    if (fl.def.need !== undefined && fl.cobalt + fl.saffron >= fl.def.need) {
      fl.full = true;
      // A full flask corks itself: its hole turns to stone.
      for (let y = FH - CELL; y < FH; y++) for (let x = fl.x0; x < fl.x0 + fl.w; x++) {
        s.stone[x + y * FW] = 1;
        grid.setSolid(x, y, true);
      }
      for (let i = liq.count - 1; i >= 0; i--) if (grid.isSolid(liq.x[i]!, liq.y[i]!)) liq.eject(i);
      const share = fl.saffron / (fl.cobalt + fl.saffron);
      if (fl.def.mix && (share < fl.def.mix[0] || share > fl.def.mix[1])) {
        s.lost = 'spoiled';
        ev.push('spoiled');
      } else ev.push('full');
    }
  }

  for (const d of s.drips) {
    d.vy += 40 * dt;
    d.y += d.vy * dt;
  }
  s.drips = s.drips.filter((d) => d.y < FH + 14);

  s.time += dt;
  s.ticks++;
  if (!over && s.lost === undefined) {
    const targets = s.flasks.filter((fl) => !fl.def.waste);
    if (targets.length > 0 && targets.every((fl) => fl.full)) {
      s.won = true;
      ev.push('win');
    } else if (!pouring && s.springs.every((sp) => sp.left <= 0)) {
      // Dry springs: once nothing has arrived for a while, say so (solution held
      // behind a dam can still be let go, so it is not over).
      s.idleDry = gained > 0 ? 0 : s.idleDry + dt;
      const stalled = s.idleDry > 5;
      if (stalled && !s.stalled) ev.push('stalled');
      s.stalled = stalled;
    }
  }
  return ev;
}

/** Solution in the cistern right now (cobalt, saffron). */
export function inTank(s: BState): { cobalt: number; saffron: number } {
  const saffron = s.liquid.countTag(1);
  return { cobalt: s.liquid.count - saffron, saffron };
}

/** Inputs for a solution script, one per tick, ending `tail` seconds after the last action. */
export function* solutionInputs(script: readonly [number, string][], tail = 30): Generator<BInput> {
  const sorted = [...script].sort((a, b) => a[0] - b[0]);
  const end = (sorted.at(-1)?.[0] ?? 0) + tail;
  let i = 0;
  for (let t = 0; t * TICK < end; t++) {
    const input: BInput = {};
    while (i < sorted.length && sorted[i]![0] <= t * TICK + 1e-9) {
      const a = sorted[i]![1];
      if (a === 'v') {
        if (input.valve) break;
        input.valve = true;
      } else {
        if (input.crane !== undefined) break;
        input.crane = Number(a) - 1;
      }
      i++;
    }
    yield input;
  }
}

/** Play a script until it wins, loses or runs out. */
export function playSolution(level: LevelDef, script = level.solution, tail = 30): BState {
  const s = newGame(level);
  for (const input of solutionInputs(script, tail)) {
    stepGame(s, input);
    if (s.won || s.lost) break;
  }
  return s;
}
