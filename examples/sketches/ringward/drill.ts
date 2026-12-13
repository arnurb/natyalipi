import { datan2, dcos, dsin, Random } from '../../../src';
import {
  angDiff,
  FOES,
  type FoeKind,
  newRingward,
  PADDLE_MAX,
  PADDLE_MIN,
  type RingControls,
  type RingEvent,
  type RingState,
  type Spawn,
  stepRingward,
  STRIKE_COOLDOWN,
  TAU,
} from './rules';

/**
 * Ringward drill: the research mode behind the "adaptive waves" project.
 *
 * A drill is one wave, paddle only (no towers, no shards), against a core
 * that never falls: every bite is counted instead, so a wave always plays out
 * and gives a clean skill measure, the hold rate (share of the wave's bite
 * the player kept off the core).
 *
 * Waves come from a parameterised generator with seven difficulty dials
 * (count, spread, pace, tempo, heft, swift, ranged), each a level from 0 (easy)
 * to 1 (hard). A director picks the dials for the next wave from how the last
 * ones went. Four directors are compared in the experiments:
 *
 *   fixed      always the target level (plain practice at the goal)
 *   random     every dial uniform in [0, 1] (the random baseline)
 *   staircase  one scalar difficulty, up after a hold, down after a slip
 *              (classic dynamic difficulty adjustment)
 *   focus      per-dial levels; each wave probes one dial a step above its
 *              level, mostly the weakest, and only a held probe raises it
 *
 * The idea of a modular difficulty interface driven by a training subsystem
 * comes from ProcDefense (Thorne, Nelakkutti, Reinhart and Jhala, AIIDE 2017
 * EXAG workshop). The game, generator and directors here are our own.
 *
 * Everything is plain data and pure functions, deterministic for a seed, so
 * the RL runner, the tests and the browser drill all share it.
 */

export const DIALS = ['count', 'spread', 'pace', 'tempo', 'heft', 'swift', 'ranged'] as const;
export type Dial = (typeof DIALS)[number];
/** Difficulty level per dial, each in [0, 1]. */
export type Levels = Record<Dial, number>;

export const DIAL_INFO: Record<Dial, { label: string; easy: string; hard: string }> = {
  count: { label: 'size', easy: '8 foes', hard: '44 foes' },
  spread: { label: 'spread', easy: 'one narrow front', hard: 'four wide fronts' },
  pace: { label: 'speed', easy: '0.7x walking speed', hard: '1.5x' },
  tempo: { label: 'tempo', easy: '1.5 s between foes', hard: '0.25 s' },
  heft: { label: 'heft', easy: 'no brutes or splitters', hard: '35% brutes and splitters' },
  swift: { label: 'swift', easy: 'no darts', hard: '40% darts' },
  ranged: { label: 'ranged', easy: 'no spitters', hard: '15% spitters' },
};

/** The concrete wave a set of levels maps to. */
export interface WaveParams {
  count: number;
  /** Number of entry fronts and the half-width of each, radians. */
  fronts: number;
  width: number;
  pace: number;
  /** Mean seconds between spawns. */
  gap: number;
  /** Shares of the wave; mites fill the rest. */
  mix: { brute: number; splitter: number; dart: number; spitter: number };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function levels(v: number | Partial<Levels> = 0): Levels {
  const out = {} as Levels;
  for (const d of DIALS) out[d] = clamp01(typeof v === 'number' ? v : (v[d] ?? 0));
  return out;
}

export function paramsAt(l: Levels): WaveParams {
  const heft = lerp(0, 0.35, l.heft);
  return {
    count: Math.round(lerp(8, 44, l.count)),
    fronts: 1 + Math.round(l.spread * 3),
    width: lerp(0.2, 1, l.spread),
    pace: lerp(0.7, 1.5, l.pace),
    gap: lerp(1.5, 0.25, l.tempo),
    mix: { brute: heft * 0.45, splitter: heft * 0.55, dart: lerp(0, 0.4, l.swift), spitter: lerp(0, 0.15, l.ranged) },
  };
}

/** Foes for one drill wave. Kinds are dealt by largest remainder, so shares are exact, then shuffled. */
export function generateWave(p: WaveParams, random: Random): Spawn[] {
  const { brute, splitter, dart, spitter } = p.mix;
  const shares: [FoeKind, number][] = [
    ['brute', brute],
    ['splitter', splitter],
    ['dart', dart],
    ['spitter', spitter],
    ['mite', Math.max(0, 1 - brute - splitter - dart - spitter)],
  ];
  const counts = shares.map(([k, share]) => ({ k, n: Math.floor(share * p.count), rem: share * p.count - Math.floor(share * p.count) }));
  let left = p.count - counts.reduce((t, c) => t + c.n, 0);
  for (const c of [...counts].sort((a, b) => b.rem - a.rem)) if (left-- > 0) c.n++;
  const kinds: FoeKind[] = [];
  for (const c of counts) for (let i = 0; i < c.n; i++) kinds.push(c.k);
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = random.int(0, i);
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  // Fronts: evenly spaced around a random bearing, jittered so they are not a pattern.
  const base = random.range(0, TAU);
  const fronts = Array.from({ length: p.fronts }, (_, i) => base + (i * TAU) / p.fronts + random.range(-0.3, 0.3));
  const out: Spawn[] = [];
  let t = 0.5;
  for (const kind of kinds) {
    const a = fronts[random.int(0, fronts.length - 1)]! + random.range(-p.width, p.width);
    out.push({ t, kind, a, pace: p.pace });
    t += p.gap * random.range(0.6, 1.4);
  }
  return out;
}

/** Total bite a wave would do if every foe reached the core. */
export function waveBite(spawns: readonly Spawn[]): number {
  return spawns.reduce((t, sp) => t + FOES[sp.kind].bite, 0);
}

// ---------------------------------------------------------------------------
// One drill episode.
// ---------------------------------------------------------------------------

/** The core never falls in a drill; its hp starts here and bites are counted. */
const DRILL_HP = 1e6;

export interface Drill {
  s: RingState;
  levels: Levels;
  params: WaveParams;
  /** Bite of the wave's own foes (the denominator of the hold rate). */
  bite: number;
  /** Bite taken so far, including splits and spit. */
  taken: number;
  kills: number;
  time: number;
  done: boolean;
}

export function newDrill(w: number, h: number, l: Levels, random: Random): Drill {
  const s = newRingward(w, h, 'play');
  const params = paramsAt(l);
  s.phase = 'wave';
  s.timer = 0;
  s.queue = generateWave(params, random);
  s.core.hp = DRILL_HP;
  return { s, levels: l, params, bite: waveBite(s.queue), taken: 0, kills: 0, time: 0, done: false };
}

/** Step a drill. Returns the game's events and the core damage taken this step. */
export function stepDrill(d: Drill, c: RingControls, dt: number, random: Random): { events: RingEvent[]; bitten: number } {
  if (d.done) return { events: [], bitten: 0 };
  const hp = d.s.core.hp;
  const events = stepRingward(d.s, { ...c, build: null, call: false }, dt, random);
  const bitten = hp - d.s.core.hp;
  d.taken += bitten;
  d.time += dt;
  for (const e of events) if (e === 'kill' || e === 'out') d.kills++;
  if (events.includes('cleared')) d.done = true;
  return { events, bitten };
}

/** Share of the wave's bite kept off the core, in [0, 1]. */
export function holdRate(d: Drill): number {
  return d.bite > 0 ? Math.max(0, 1 - d.taken / d.bite) : 1;
}

/** End a drill early (time limit): anything still alive or queued counts as reaching the core. */
export function forfeit(d: Drill): void {
  if (d.done) return;
  for (const f of d.s.foes) d.taken += FOES[f.kind].bite;
  for (const sp of d.s.queue) d.taken += FOES[sp.kind].bite;
  d.done = true;
}

// ---------------------------------------------------------------------------
// Directors.
// ---------------------------------------------------------------------------

/** A held wave: hold rate at or above this raises difficulty. */
export const HOLD = 0.8;
/** A slip: below this lowers it. */
export const SLIP = 0.6;
/** Step size of the adaptive directors. */
export const STEP = 0.1;
/** The goal level: the "exam" a trainee should master, like a level in ProcDefense. */
export const TARGET = 0.6;

export type DirectorKind = 'fixed' | 'random' | 'staircase' | 'focus';
export const DIRECTORS: DirectorKind[] = ['fixed', 'random', 'staircase', 'focus'];

export interface Director {
  kind: DirectorKind;
  /** Dials for the next wave. */
  next(): Levels;
  /** How the wave played with those dials went. */
  report(l: Levels, hold: number): void;
  /** Current state for logs and the HUD. */
  state(): { levels: Levels; focus?: Dial; episodes: number; meanHold: number };
}

abstract class Base implements Director {
  abstract kind: DirectorKind;
  protected episodes = 0;
  protected ema = 0;
  protected focus: Dial | undefined;
  constructor(protected random: Random) {}
  abstract next(): Levels;
  abstract levels(): Levels;
  report(_l: Levels, hold: number): void {
    this.ema = this.episodes === 0 ? hold : this.ema * 0.95 + hold * 0.05;
    this.episodes++;
  }
  state() {
    return { levels: this.levels(), focus: this.focus, episodes: this.episodes, meanHold: this.ema };
  }
}

class Fixed extends Base {
  kind = 'fixed' as const;
  constructor(
    random: Random,
    private l: Levels,
  ) {
    super(random);
  }
  next() {
    return { ...this.l };
  }
  levels() {
    return { ...this.l };
  }
}

class RandomDirector extends Base {
  kind = 'random' as const;
  private last = levels(0.5);
  next() {
    const l = {} as Levels;
    for (const d of DIALS) l[d] = this.random.next();
    this.last = l;
    return { ...l };
  }
  levels() {
    return { ...this.last };
  }
}

const snap = (x: number) => Math.round(clamp01(x) * 1000) / 1000;

class Staircase extends Base {
  kind = 'staircase' as const;
  private d = 0;
  next() {
    return levels(this.d);
  }
  levels() {
    return levels(this.d);
  }
  override report(l: Levels, hold: number) {
    super.report(l, hold);
    if (hold >= HOLD) this.d = snap(this.d + STEP / 2);
    else if (hold < SLIP) this.d = snap(this.d - STEP / 2);
  }
}

/**
 * Per-dial levels. Each wave plays every dial at its level except one, the
 * focus, which is probed a step higher. Holding the probe raises that dial;
 * slipping on it marks the dial as weak, and weak or low dials get the focus
 * more often (targeted practice). Slipping at the base level lowers the
 * focus dial too, so the director never leaves the trainee stuck.
 */
class Focus extends Base {
  kind = 'focus' as const;
  private l = levels(0);
  private misses = Object.fromEntries(DIALS.map((d) => [d, 0])) as Record<Dial, number>;
  next() {
    // Mostly the weakest dial below the top; sometimes any dial, so a dial
    // already at the top is re-checked at its level and eased if it slips.
    const open = DIALS.filter((d) => this.l[d] < 1);
    let pick: Dial;
    if (open.length === 0 || this.random.next() < 0.3) pick = this.random.pick(DIALS);
    else {
      // Weakest: lowest level, with recent misses counting as extra weakness.
      let best = open[0]!;
      let bestScore = Infinity;
      for (const d of open) {
        const score = this.l[d] - 0.05 * this.misses[d] + this.random.next() * 0.01;
        if (score < bestScore) {
          bestScore = score;
          best = d;
        }
      }
      pick = best;
    }
    this.focus = pick;
    const out = { ...this.l };
    out[pick] = snap(out[pick] + STEP);
    return out;
  }
  levels() {
    return { ...this.l };
  }
  override report(l: Levels, hold: number) {
    super.report(l, hold);
    const d = this.focus;
    if (!d) return;
    if (hold >= HOLD) {
      this.l[d] = snap(Math.max(this.l[d], l[d]));
      this.misses[d] = Math.max(0, this.misses[d] - 1);
    } else if (hold < SLIP) {
      this.l[d] = snap(this.l[d] - STEP);
      this.misses[d] = Math.min(4, this.misses[d] + 1);
    } else {
      this.misses[d] = Math.min(4, this.misses[d] + 1);
    }
  }
}

export function makeDirector(kind: DirectorKind, seed = 1, target: Levels = levels(TARGET)): Director {
  const random = new Random(seed);
  switch (kind) {
    case 'fixed':
      return new Fixed(random, target);
    case 'random':
      return new RandomDirector(random);
    case 'staircase':
      return new Staircase(random);
    case 'focus':
      return new Focus(random);
  }
}

// ---------------------------------------------------------------------------
// Evaluation batteries: fixed waves every trainee is measured on.
// ---------------------------------------------------------------------------

/** The exam: waves at the target level. Seeds vary the layout, not the dials. */
export const EXAM: Levels[] = [levels(TARGET)];

/** The hard exam: every dial at full difficulty, beyond the target (final evaluation only). */
export const HARD: Levels[] = [levels(1)];

/** Probes: one dial at full difficulty, the rest easy, to profile skill per dial. */
export const PROBES: { dial: Dial; levels: Levels }[] = DIALS.map((dial) => ({ dial, levels: levels({ ...levels(0.25), [dial]: 1 }) }));

/** Angle of the threat that will reach the paddle ring soonest (for observation sorting and HUDs). */
export function threatOrder(s: RingState): { i: number; t: number }[] {
  const p = s.paddle;
  const out: { i: number; t: number }[] = [];
  s.foes.forEach((f, i) => {
    const dx = f.x - s.cx;
    const dy = f.y - s.cy;
    const r = Math.sqrt(dx * dx + dy * dy) || 1;
    if (f.flung > 0) {
      out.push({ i, t: 1000 + r });
      return;
    }
    const inward = -(f.vx * dx + f.vy * dy) / r;
    const t = Math.max(0, r - p.r) / Math.max(1, inward);
    out.push({ i, t: t + Math.abs(angDiff(datan2(dy, dx), p.a)) * 0.2 });
  });
  return out.sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------------------
// What an agent sees and does (the RL env and the page's agent player share it).
// ---------------------------------------------------------------------------

const OBS_K = 12;
const OBS_FOE = ['present', 'sin_rel', 'cos_rel', 'r', 'v_in', 'v_side', 'mass', 'hp', 'flung', 'ranged'];
const OBS_HEAD = ['paddle_r', 'striking', 'strike_cd', 'paddle_sin', 'paddle_cos', 'foes_alive', 'queued'];
/** Observation names: the paddle, then the 12 most urgent foes relative to it. */
export const DRILL_OBS = [...OBS_HEAD];
for (let k = 0; k < OBS_K; k++) for (const f of OBS_FOE) DRILL_OBS.push(`foe${k}_${f}`);

const TURNS = [0, -1, 1];
const PUSHES = [0, -1, 1];
/** 18 actions: orbit (hold, ccw, cw) x slide (stay, in, out) x strike. */
export const DRILL_ACTIONS: string[] = [];
for (const t of ['hold', 'ccw', 'cw']) for (const p of ['stay', 'in', 'out']) for (const k of ['', '+strike']) DRILL_ACTIONS.push(`${t}/${p}${k}`);

/** Controls for an action index; -1 lets the built-in CPU pilot fly. */
export function drillControls(action: number): RingControls {
  if (action === -1) return { turn: undefined, push: 0, strike: false, build: null, call: false };
  return { turn: TURNS[Math.floor(action / 6)]!, push: PUSHES[Math.floor(action / 2) % 3]!, strike: action % 2 === 1, build: null, call: false };
}

/** Write the agent's observation of s into out[o .. o + DRILL_OBS.length). */
export function observeDrill(s: RingState, out: Float32Array, o: number): void {
  const p = s.paddle;
  out[o] = ((p.r - PADDLE_MIN) / (PADDLE_MAX - PADDLE_MIN)) * 2 - 1;
  out[o + 1] = p.strike > 0 ? 1 : 0;
  out[o + 2] = p.strikeCd / STRIKE_COOLDOWN;
  out[o + 3] = dsin(p.a);
  out[o + 4] = dcos(p.a);
  out[o + 5] = Math.min(2, s.foes.length / 20);
  out[o + 6] = Math.min(2, s.queue.length / 20);
  const order = threatOrder(s);
  let g = o + OBS_HEAD.length;
  out.fill(0, g, g + OBS_K * OBS_FOE.length);
  for (let k = 0; k < OBS_K && k < order.length; k++, g += OBS_FOE.length) {
    const f = s.foes[order[k]!.i]!;
    const dx = f.x - s.cx;
    const dy = f.y - s.cy;
    const r = Math.sqrt(dx * dx + dy * dy) || 1;
    const rel = angDiff(datan2(dy, dx), p.a);
    const nx = dx / r;
    const ny = dy / r;
    out[g] = 1;
    out[g + 1] = dsin(rel);
    out[g + 2] = dcos(rel);
    out[g + 3] = Math.min(2, r / 40);
    out[g + 4] = Math.max(-2, Math.min(2, -(f.vx * nx + f.vy * ny) / 20));
    out[g + 5] = Math.max(-2, Math.min(2, (f.vy * nx - f.vx * ny) / 20));
    out[g + 6] = f.mass / 4;
    out[g + 7] = f.hp / 5;
    out[g + 8] = f.flung > 0 ? 1 : 0;
    out[g + 9] = f.kind === 'spitter' ? 1 : 0;
  }
}
