import { type Color, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth, clamp } from '../../../src';

/**
 * Sea of Rains (id craterline): a moon-buggy side scroller, rebuilt from the AsciiPatrol /
 * arcade moon-patrol genre. The buggy rolls right on its own; the player
 * sets its speed, jumps craters and rocks, and one fire button shoots both
 * forward (rocks) and straight up (saucers). A lettered course A to Z, a
 * time bonus at each checkpoint, three parallax layers.
 *
 * Rules are plain functions on a plain state object, so tests drive whole
 * runs without a screen. World x is in columns; heights are in rows.
 */

export const LEG = 220;
export const LEGS = 25; // A..Z: 25 legs between 26 letters
export const COURSE = LEG * LEGS;
export const GROUND = 37; // surface row
export const BUGGY_W = 10;
const BUGGY_X0 = 10; // screen column of the buggy at the slowest speed
const SPEEDS = { min: 10, cruise: 17, max: 28 };
const ACCEL = 18;
const JUMP = 15; // rows per second
const GRAVITY = 30;
const SHELL_RANGE = 30;
const SHELL_SPEED = 55;
const UP_SPEED = 40;
const WHEELS = [2, 5, 8];
const PAR = 16; // seconds per leg for the full time bonus

export type RockSize = 1 | 2;
export interface Rock { x: number; size: RockSize; hp: number }
export interface Crater { x: number; w: number; scored: boolean }
export interface Saucer { x: number; y: number; t: number; phase: number; bombIn: number; leaveAt: number; dead: boolean }
export interface Shot { x: number; y: number; vx: number; vy: number; born: number }
export interface Bomb { x: number; y: number }
export interface Debris { x: number; y: number; vx: number; vy: number; ch: string; life: number }
export interface Wave { x: number; count: number; bombs: boolean; fired: boolean }

export type Mode = 'attract' | 'play';
export type Phase = 'run' | 'crashed' | 'over' | 'done';

export interface CraterState {
  mode: Mode;
  phase: Phase;
  random: Random;
  /** 1 where the surface is a crater. */
  hole: Uint8Array;
  craters: Crater[];
  rocks: Rock[];
  waves: Wave[];
  saucers: Saucer[];
  shots: Shot[];
  bombs: Bomb[];
  debris: Debris[];
  /** Buggy: left edge in world columns, height above ground in rows. */
  x: number;
  y: number;
  vy: number;
  speed: number;
  target: number;
  leg: number;
  legTime: number;
  time: number;
  score: number;
  lives: number;
  nextLife: number;
  timer: number;
  /** Banner text after a checkpoint and how long it stays. */
  note: string;
  noteTime: number;
  wheel: number;
}

export interface Controls {
  /** -1 slow down, 0 cruise, 1 speed up. */
  throttle: number;
  jump: boolean;
  fire: boolean;
}

/** The fixed course: same craters and rocks every run, harder each leg. */
export function newCraterline(mode: Mode, seed = 7): CraterState {
  const random = new Random(seed);
  const hole = new Uint8Array(COURSE + 200);
  const s: CraterState = {
    mode, phase: 'run', random, hole, craters: [], rocks: [], waves: [], saucers: [], shots: [], bombs: [], debris: [],
    x: 4, y: 0, vy: 0, speed: SPEEDS.cruise, target: SPEEDS.cruise, leg: 0, legTime: 0, time: 0,
    score: 0, lives: 3, nextLife: 10000, timer: 0, note: 'POINT A', noteTime: 2, wheel: 0,
  };
  for (let leg = 0; leg < LEGS; leg++) {
    const start = leg * LEG + 34;
    const end = (leg + 1) * LEG - 12;
    let x = start;
    const tight = Math.min(leg, 12);
    while (x < end) {
      const roll = random.next();
      if (leg >= 4 && roll < 0.15) {
        // Two craters close together: land and jump again.
        addCrater(s, x, random.int(2, 3));
        addCrater(s, x + random.int(15, 18), random.int(2, 3));
        x += 20;
      } else if (roll < 0.5) {
        addCrater(s, x, random.int(2, 3 + Math.floor(tight / 4)));
      } else if (leg >= 2 && roll < 0.7) {
        s.rocks.push({ x, size: 2, hp: 2 });
      } else {
        s.rocks.push({ x, size: 1, hp: 1 });
      }
      x += random.int(30, 44) - tight;
    }
    if (leg >= 3) {
      const count = 1 + Math.floor(leg / 7);
      for (let i = 0; i < count; i++) s.waves.push({ x: leg * LEG + 40 + i * Math.floor(LEG / (count + 1)), count: 2 + Math.min(2, Math.floor(leg / 6)), bombs: leg >= 5, fired: false });
    }
  }
  return s;
}

function addCrater(s: CraterState, x: number, w: number): void {
  for (let i = 0; i < w; i++) s.hole[x + i] = 1;
  s.craters.push({ x, w, scored: false });
}

export type CraterEvent = 'jump' | 'shoot' | 'rock' | 'saucer' | 'crash' | 'checkpoint' | 'bomb' | 'life' | 'over' | 'done';

/** Advance one fixed step. */
export function stepCraterline(s: CraterState, c: Controls, dt: number): CraterEvent[] {
  const ev: CraterEvent[] = [];
  s.time += dt;
  s.noteTime = Math.max(0, s.noteTime - dt);
  stepDebris(s, dt);
  if (s.phase === 'over' || s.phase === 'done') return ev;
  if (s.phase === 'crashed') {
    s.timer -= dt;
    if (s.timer <= 0) respawn(s);
    return ev;
  }

  // Speed and movement.
  s.target = c.throttle < 0 ? SPEEDS.min : c.throttle > 0 ? SPEEDS.max : SPEEDS.cruise;
  s.speed += clamp(s.target - s.speed, -ACCEL * dt, ACCEL * dt);
  s.x += s.speed * dt;
  s.wheel += s.speed * dt;
  s.legTime += dt;
  if (s.y > 0 || s.vy !== 0) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
    }
  } else if (c.jump) {
    s.vy = JUMP;
    s.y = 0.001;
    ev.push('jump');
  }

  // Fire: one shell forward and one up, like the arcade buggies.
  if (c.fire) {
    const forward = s.shots.filter((o) => o.vy === 0).length;
    const up = s.shots.filter((o) => o.vy < 0).length;
    if (forward === 0) s.shots.push({ x: s.x + BUGGY_W, y: GROUND - 1 - s.y, vx: s.speed + SHELL_SPEED, vy: 0, born: s.x + BUGGY_W });
    if (up < 2) s.shots.push({ x: s.x + 5, y: GROUND - 3 - s.y, vx: s.speed, vy: -UP_SPEED, born: 0 });
    if (forward === 0 || up < 2) ev.push('shoot');
  }

  stepShots(s, dt, ev);
  stepSaucers(s, dt, ev);

  // Craters cleared earn points once the rear wheel is past them.
  for (const cr of s.craters) {
    if (!cr.scored && cr.x + cr.w < s.x + WHEELS[0]! && cr.x + cr.w > s.x - 4) {
      cr.scored = true;
      addScore(s, 50, ev);
    }
  }

  // Collisions: a wheel on a crater floor, or a rock under the body.
  if (s.y === 0 && WHEELS.some((w) => s.hole[Math.floor(s.x + w)] === 1)) return crash(s, ev);
  for (const r of s.rocks) {
    if (r.hp <= 0) continue;
    const rw = r.size === 1 ? 2 : 4;
    if (r.x < s.x + BUGGY_W - 1 && r.x + rw > s.x + 1 && s.y < r.size - 0.4) return crash(s, ev);
  }

  // Checkpoints.
  const leg = Math.floor(s.x / LEG);
  if (leg > s.leg) {
    const bonus = Math.max(0, Math.round((PAR - s.legTime) * 50)) + 500;
    addScore(s, bonus, ev);
    s.leg = leg;
    s.note = `POINT ${String.fromCharCode(65 + leg)}   TIME ${s.legTime.toFixed(1)}s   BONUS ${bonus}`;
    s.noteTime = 3;
    s.legTime = 0;
    ev.push('checkpoint');
    if (leg >= LEGS) {
      s.phase = 'done';
      s.note = 'COURSE COMPLETE';
      s.noteTime = 999;
      ev.push('done');
    }
  }
  return ev;
}

function addScore(s: CraterState, n: number, ev: CraterEvent[]): void {
  s.score += n;
  if (s.score >= s.nextLife) {
    s.nextLife += 10000;
    s.lives++;
    ev.push('life');
  }
}

function stepShots(s: CraterState, dt: number, ev: CraterEvent[]): void {
  for (const o of s.shots) {
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  for (const o of s.shots) {
    if (o.vx > s.speed) {
      for (const r of s.rocks) {
        const rw = r.size === 1 ? 2 : 4;
        if (r.hp > 0 && o.x >= r.x && o.x <= r.x + rw) {
          o.y = -99;
          r.hp--;
          burst(s, r.x + rw / 2, GROUND - 1, r.hp > 0 ? 3 : 8, r.hp > 0 ? ['.', "'"] : ['#', '%', '.', '*']);
          if (r.hp <= 0) {
            addScore(s, r.size === 1 ? 100 : 200, ev);
            ev.push('rock');
          }
          break;
        }
      }
    } else {
      for (const u of s.saucers) {
        if (!u.dead && Math.abs(o.x - (u.x + 2)) < 3 && Math.abs(o.y - u.y) < 1) {
          u.dead = true;
          o.y = -99;
          burst(s, u.x + 2, u.y, 10, ['*', '+', '-', "'", '.']);
          addScore(s, 300, ev);
          ev.push('saucer');
        }
      }
    }
  }
  s.shots = s.shots.filter((o) => o.y > 2 && (o.vx <= s.speed || o.x - o.born < SHELL_RANGE));
}

function stepSaucers(s: CraterState, dt: number, ev: CraterEvent[]): void {
  for (const w of s.waves) {
    if (w.fired || s.x < w.x) continue;
    w.fired = true;
    for (let i = 0; i < w.count; i++) {
      s.saucers.push({ x: s.x - 30 - i * 8, y: 8 + i * 3, t: 0, phase: s.random.range(0, 6.28), bombIn: s.random.range(1, 2.5) + i * 0.6, leaveAt: 14 + i, dead: false });
    }
    if (!w.bombs) for (const u of s.saucers.slice(-w.count)) u.bombIn = Infinity;
  }
  for (const u of s.saucers) {
    if (u.dead) continue;
    u.t += dt;
    // Sweep in from behind, weave over the buggy, then pull away ahead.
    const leaving = u.t > u.leaveAt;
    const home = s.x + 6 + Math.sin(u.t * 0.8 + u.phase) * 22;
    u.x += s.speed * dt + (leaving ? 30 * dt : clamp(home - u.x, -25 * dt, 25 * dt));
    u.y = 9 + Math.sin(u.t * 1.7 + u.phase) * 4 + (u.phase % 1) * 3;
    u.bombIn -= dt;
    if (u.bombIn <= 0 && u.t <= u.leaveAt) {
      u.bombIn = s.random.range(1.4, 2.6);
      s.bombs.push({ x: u.x + 2, y: u.y + 1 });
    }
  }
  s.saucers = s.saucers.filter((u) => !u.dead && u.x < s.x + 110 && u.t < 40);
  for (const b of s.bombs) b.y += 16 * dt;
  for (const b of s.bombs) {
    const buggyTop = GROUND - 2 - s.y;
    if (b.x >= s.x && b.x < s.x + BUGGY_W && b.y >= buggyTop && b.y <= GROUND - s.y) {
      b.y = 999;
      crash(s, ev);
      return;
    }
    if (b.y >= GROUND) {
      // A new crater where it lands, if the ground there is clear.
      const x = Math.floor(b.x);
      const clear = !s.craters.some((c) => c.x < x + 18 && c.x + c.w > x - 16) && !s.rocks.some((r) => r.hp > 0 && Math.abs(r.x - x) < 14);
      if (clear && x > s.x + BUGGY_W) addCrater(s, x, 2);
      burst(s, b.x, GROUND - 1, 6, ['*', '.', ':']);
      b.y = 999;
      ev.push('bomb');
    }
  }
  s.bombs = s.bombs.filter((b) => b.y < 999);
}

function crash(s: CraterState, ev: CraterEvent[]): CraterEvent[] {
  s.phase = 'crashed';
  s.timer = 2.2;
  burst(s, s.x + BUGGY_W / 2, GROUND - 2 - s.y, 26, ['#', '%', '*', '=', 'o', '/', '\\', '.']);
  ev.push('crash');
  if (s.mode === 'play') {
    s.lives--;
    if (s.lives <= 0) {
      s.phase = 'over';
      ev.push('over');
    }
  }
  return ev;
}

function respawn(s: CraterState): void {
  s.phase = 'run';
  s.x = s.leg * LEG + 4;
  s.y = 0;
  s.vy = 0;
  s.speed = SPEEDS.cruise;
  s.legTime = 0;
  s.saucers = [];
  s.bombs = [];
  s.shots = [];
  for (const w of s.waves) if (w.x > s.x) w.fired = false;
  // Clear bomb craters near the restart so the buggy does not respawn in one.
  for (let x = Math.floor(s.x); x < s.x + BUGGY_W + 2; x++) s.hole[x] = 0;
  s.note = `POINT ${String.fromCharCode(65 + s.leg)}`;
  s.noteTime = 1.5;
}

function burst(s: CraterState, x: number, y: number, n: number, chars: string[]): void {
  for (let i = 0; i < n; i++) {
    const a = s.random.range(Math.PI, Math.PI * 2);
    const v = s.random.range(6, 22);
    s.debris.push({ x, y, vx: Math.cos(a) * v + s.speed * 0.5, vy: Math.sin(a) * v * 0.6, ch: s.random.pick(chars), life: s.random.range(0.5, 1.2) });
  }
}

function stepDebris(s: CraterState, dt: number): void {
  for (const d of s.debris) {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 20 * dt;
    d.life -= dt;
  }
  s.debris = s.debris.filter((d) => d.life > 0 && d.y < GROUND + 1);
}

/** The attract-mode driver: jumps what it sees coming and keeps firing. */
export function autopilot(s: CraterState): Controls {
  const front = s.x + BUGGY_W;
  // Take off a couple of columns before the gap, so the rear wheel clears it on landing.
  const lead = Math.max(1, Math.round((s.speed * (2 * JUMP) / GRAVITY - BUGGY_W - 3) / 2));
  let jump = false;
  for (let d = -2; d < lead; d++) if (s.hole[Math.floor(front + d)]) jump = true;
  const near = s.rocks.find((r) => r.hp > 0 && r.x >= front - 2 && r.x < front + 26);
  if (near && near.x < front + lead + 1 && near.x >= front - 2) jump = true;
  return { throttle: 0, jump: jump && s.y === 0, fire: Boolean(near) || s.saucers.length > 0 || s.time % 0.5 < 0.02 };
}

// ---- drawing --------------------------------------------------------------

/** Smooth ridge height from sines: deterministic, no table. */
function ridge(x: number, a: number, b: number): number {
  return Math.sin(x * a) * 1.6 + Math.sin(x * b + 1.3) * 1.1 + Math.sin(x * (a + b) * 1.7 + 2.1) * 0.6;
}

const BODY = ['   _n_    ', ' _/___\\_=-', '          '];

export function craterView(g: Sketch): (s: CraterState, prompts: boolean) => void {
  const sky = g.rgb(8, 10, 22);
  const star = [g.rgb(80, 80, 110), g.rgb(140, 140, 170), g.rgb(220, 220, 255)];
  const far = g.rgb(70, 60, 110);
  const farFill = g.rgb(38, 32, 64);
  const near = g.rgb(70, 120, 110);
  const nearFill = g.rgb(30, 60, 56);
  const dust = [g.rgb(150, 120, 80), g.rgb(110, 85, 55), g.rgb(80, 62, 42), g.rgb(60, 46, 32)];
  const surface = g.rgb(210, 170, 110);
  const white = g.color('white');
  const hud = g.rgb(255, 200, 90);
  const dim = g.rgb(110, 110, 130);
  const buggy = g.rgb(120, 220, 255);
  const rock = g.rgb(190, 150, 120);
  const saucer = g.rgb(255, 110, 200);
  const shell = g.rgb(255, 255, 160);
  const debris = g.rgb(255, 160, 80);
  const W = g.cols;
  const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 977) % 400, y: 3 + ((i * 131) % 14), b: i % 3 }));

  function layer(cam: number, k: number, base: number, amp: number, a: number, b: number, edge: Color, fill: Color, fillCh: string): void {
    const hs: number[] = [];
    for (let x = -1; x <= W; x++) hs.push(Math.round(base - amp * (1.6 + ridge(cam * k + x, a, b)) / 3.3));
    for (let x = 0; x < W; x++) {
      const h = hs[x + 1]!;
      const l = hs[x]!;
      const r = hs[x + 2]!;
      const ch = l > h && r > h ? '^' : r < h ? '/' : l < h ? '\\' : '_';
      g.char(x, h, ch, edge);
      for (let y = h + 1; y < base + 2; y++) if ((x + Math.floor(cam * k) + y * 3) % 7 === 0) g.char(x, y, fillCh, fill);
    }
  }

  return (s, prompts) => {
    g.clear(' ', white, sky);
    const cam = s.x - BUGGY_X0 - (s.speed - SPEEDS.min) * 0.6;
    // Stars barely move; far range and near hills scroll slower than the ground.
    for (const st of stars) {
      const x = Math.floor(((st.x - cam * 0.03) % 400 + 400) % 400);
      if (x < W) g.char(x, st.y, st.b === 2 ? '*' : '.', star[st.b]!);
    }
    layer(cam, 0.12, 27, 8, 0.07, 0.023, far, farFill, '.');
    layer(cam, 0.35, 33, 5, 0.11, 0.047, near, nearFill, ':');

    // Ground: surface row, craters cut into it, layered dust below.
    for (let sx = 0; sx < W; sx++) {
      const wx = Math.floor(cam + sx);
      const holeHere = s.hole[wx] === 1;
      const holeL = s.hole[wx - 1] === 1;
      const holeR = s.hole[wx + 1] === 1;
      if (holeHere) {
        g.char(sx, GROUND, ' ', surface);
        g.char(sx, GROUND + 1, !holeL ? '\\' : !holeR ? '/' : '_', dust[0]!);
      } else {
        g.char(sx, GROUND, wx % 4 === 0 ? '-' : '=', surface);
        g.char(sx, GROUND + 1, wx % 5 === 0 ? '.' : ':', dust[0]!);
      }
      for (let y = GROUND + 2; y < g.rows - 1; y++) {
        const k = y - GROUND - 2;
        const n = (wx * 7 + y * 13) % 11;
        g.char(sx, y, n < 2 ? '%' : n < 5 ? '#' : n < 8 ? ':' : '.', dust[Math.min(3, k >> 1)]!);
      }
    }
    for (const r of s.rocks) {
      if (r.hp <= 0) continue;
      const x = Math.floor(r.x - cam);
      if (x < -4 || x > W) continue;
      if (r.size === 1) g.text(x, GROUND - 1, '/\\', rock);
      else {
        g.text(x, GROUND - 2, ' __ ', rock);
        g.text(x, GROUND - 1, r.hp === 2 ? '/##\\' : '/%%\\', rock);
      }
    }

    // Buggy, with spinning spoked wheels.
    if (s.phase !== 'crashed' && s.phase !== 'over') {
      const bx = Math.floor(s.x - cam);
      const top = GROUND - 3 - Math.round(s.y);
      BODY.forEach((row, i) => {
        for (let k = 0; k < row.length; k++) if (row[k] !== ' ') g.char(bx + k, top + i, row[k]!, buggy);
      });
      const spoke = '|/-\\'[Math.floor(s.wheel * 1.2) % 4]!;
      WHEELS.forEach((w) => {
        g.char(bx + w - 1, top + 2, '(', buggy);
        g.char(bx + w, top + 2, spoke, white);
        g.char(bx + w + 1, top + 2, ')', buggy);
      });
    }
    for (const u of s.saucers) if (!u.dead) g.text(Math.floor(u.x - cam), Math.round(u.y), '<=o=>', saucer);
    for (const b of s.bombs) g.char(Math.floor(b.x - cam), Math.floor(b.y), '*', saucer);
    for (const o of s.shots) g.char(Math.floor(o.x - cam), Math.round(o.y), o.vy < 0 ? '|' : '-', shell);
    for (const d of s.debris) g.char(Math.floor(d.x - cam), Math.round(d.y), d.ch, debris);

    // HUD: score line and the lettered course.
    const letter = String.fromCharCode(65 + Math.min(25, s.leg));
    g.text(1, 0, `SCORE ${String(s.score).padStart(6, '0')}`, hud);
    g.text(18, 0, `POINT ${letter}`, white);
    g.text(29, 0, `TIME ${s.legTime.toFixed(0).padStart(2)}s`, dim);
    g.text(W - 1 - s.lives * 4, 0, Array.from({ length: s.lives }, () => '=o= ').join(''), buggy);
    for (let i = 0; i < 26; i++) {
      const x = 2 + i * 3;
      g.char(x, 1, String.fromCharCode(65 + i), i <= s.leg ? hud : dim);
      if (i < 25) g.text(x + 1, 1, '..', dim);
    }
    const p = clamp(s.x / LEG, 0, 25);
    g.char(2 + Math.floor(p * 3), 2, '^', buggy);

    if (s.noteTime > 0 && s.mode === 'play') {
      const t = s.note;
      g.text(Math.floor((W - t.length) / 2), 5, t, hud, sky);
    }
    if (s.mode === 'attract') {
      const title = 'SEA OF RAINS';
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((W - bannerWidth(title, opts)) / 2), 6, title, hud, opts);
      if (prompts) {
        const lines = ['[Space] or [Enter]  start', '', 'Left / Right  slow down, speed up', 'Up or W  jump      Space or J  fire forward and up'];
        lines.forEach((l, i) => g.text(Math.floor((W - l.length) / 2), 13 + i, l, i === 0 ? white : g.rgb(170, 170, 190), sky));
      }
    } else if (s.phase === 'over' || s.phase === 'done') {
      const t = s.phase === 'over' ? 'GAME OVER' : 'COURSE COMPLETE';
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((W - bannerWidth(t, opts)) / 2), 8, t, hud, opts);
      if (prompts) g.text(Math.floor((W - 26) / 2), 15, '[Space] or [Enter]  again', white, sky);
    }
    g.text(1, g.rows - 1, 'arrows speed  Up jump  Space fire  Esc menu', dim);
  };
}

export const craterline: SketchSetup = (g) => {
  g.input.bind('jump', ['ArrowUp', 'KeyW', 'KeyK']);
  g.input.bind('fire', ['Space', 'KeyJ', 'ControlLeft']);
  g.input.bind('start', ['Space', 'Enter']);
  g.input.bind('pause', ['Escape', 'KeyP']);
  let s = newCraterline('attract');
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = craterView(g);
  const sounds: Partial<Record<CraterEvent, () => void>> = {
    jump: () => g.beep({ freq: 300, to: 620, duration: 0.12, volume: 0.5 }),
    shoot: () => g.beep({ freq: 900, to: 500, duration: 0.05, volume: 0.35 }),
    rock: () => g.beep({ freq: 160, to: 60, duration: 0.2 }),
    saucer: () => g.beep({ freq: 1200, to: 200, duration: 0.25 }),
    crash: () => g.beep({ freq: 120, to: 30, duration: 0.7 }),
    checkpoint: () => g.jingle([523, 659, 784], { duration: 0.08 }),
    life: () => g.jingle([784, 988, 1175], { duration: 0.08 }),
    bomb: () => g.beep({ freq: 90, to: 50, duration: 0.15, volume: 0.5 }),
  };

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = newCraterline('play');
      else if (a === 'title') s = newCraterline('attract');
      return;
    }
    if (s.mode === 'attract' || s.phase === 'over' || s.phase === 'done') {
      if (g.pressed('start')) {
        s = newCraterline('play');
        return;
      }
    } else if (g.pressed('pause')) return pause.show();
    const c: Controls = s.mode === 'attract' ? autopilot(s) : { throttle: g.input.axis('left', 'right'), jump: g.down('jump'), fire: g.pressed('fire') };
    const events = stepCraterline(s, c, dt);
    if (s.mode === 'play') for (const e of events) sounds[e]?.();
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
