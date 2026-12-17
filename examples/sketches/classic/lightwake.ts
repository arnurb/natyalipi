import { type Color, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth } from '../../../src';

/**
 * Trace (id lightwake): a light-cycle arena for up to four riders, rebuilt from the
 * multiplayer SSH game SSHTron and the light-cycle genre. Every rider leaves a
 * solid wall behind; touching any wall ends that run. A wrecked rider's wall
 * crumbles away and it drops back in after a moment, as in a server that
 * people join and leave. Points: one per second alive, ten for every rider
 * that hits your wall. Highest score when the clock runs out wins.
 *
 * Cells are about twice as tall as wide, so riders cross a row in twice the
 * time they cross a column: the same speed on screen both ways.
 */

export const ARENA = { x0: 1, y0: 2, x1: 78, y1: 42 }; // inclusive play cells
const H_SPEED = 15; // columns per second
const MATCH = 120;
const RESPAWN = 1.6;
const CRUMBLE = 0.7;

export type Dir = 0 | 1 | 2 | 3; // right, down, left, up
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

export interface Rider {
  name: string;
  /** 0 or 1 for a person at the keyboard, undefined for a bot. */
  player: 0 | 1 | undefined;
  x: number;
  y: number;
  dir: Dir;
  /** Turns waiting to happen at the next cell, so quick double taps both count. */
  queue: Dir[];
  alive: boolean;
  progress: number;
  score: number;
  kills: number;
  aliveTime: number;
  respawnIn: number;
  crumble: number;
  best: number;
}

export type Mode = 'attract' | 'one' | 'two';

export interface WakeState {
  mode: Mode;
  random: Random;
  w: number;
  h: number;
  /** Owner of each cell's wall (rider index), or -1. */
  owner: Int8Array;
  /** Wall glyph per cell. */
  glyph: string[];
  riders: Rider[];
  clock: number;
  over: boolean;
  flashes: { x: number; y: number; t: number }[];
}

export type WakeEvent = 'turn' | 'crash' | 'kill' | 'spawn' | 'over';

const NAMES = ['CYAN', 'ORANGE', 'VIOLET', 'LIME'];

export function newLightwake(mode: Mode, seed = 3): WakeState {
  const w = 80;
  const h = 45;
  const s: WakeState = {
    mode, random: new Random(seed), w, h, owner: new Int8Array(w * h).fill(-1), glyph: new Array<string>(w * h).fill(''),
    riders: [], clock: MATCH, over: false, flashes: [],
  };
  const humans = mode === 'one' ? 1 : mode === 'two' ? 2 : 0;
  const starts: [number, number, Dir][] = [
    [ARENA.x0 + 8, ARENA.y0 + 6, 0],
    [ARENA.x1 - 8, ARENA.y1 - 6, 2],
    [ARENA.x1 - 8, ARENA.y0 + 6, 1],
    [ARENA.x0 + 8, ARENA.y1 - 6, 3],
  ];
  for (let i = 0; i < 4; i++) {
    const [x, y, dir] = starts[i]!;
    s.riders.push({
      name: i < humans ? (humans === 1 ? 'YOU' : `P${i + 1}`) : NAMES[i]!, player: i < humans ? (i as 0 | 1) : undefined,
      x, y, dir, queue: [], alive: true, progress: 0, score: 0, kills: 0, aliveTime: 0, respawnIn: 0, crumble: 0, best: 0,
    });
  }
  return s;
}

const idx = (s: WakeState, x: number, y: number) => y * s.w + x;

export function blocked(s: WakeState, x: number, y: number): boolean {
  if (x < ARENA.x0 || x > ARENA.x1 || y < ARENA.y0 || y > ARENA.y1) return true;
  return s.owner[idx(s, x, y)]! >= 0;
}

/** Queue a turn for a rider; reversing straight back is ignored. */
export function steer(r: Rider, dir: Dir): void {
  const last = r.queue.at(-1) ?? r.dir;
  if (dir === last || (dir + 2) % 4 === last || r.queue.length >= 2) return;
  r.queue.push(dir);
}

/** Box-drawing corner for a wall cell entered going `from` and left going `to`. */
function wallGlyph(from: Dir, to: Dir): string {
  if (from === to) return from % 2 === 0 ? '─' : '│';
  const key = `${from}${to}`;
  const corners: Record<string, string> = { '01': '┐', '32': '┐', '03': '┘', '12': '┘', '21': '┌', '30': '┌', '23': '└', '10': '└' };
  return corners[key] ?? '+';
}

/** Free cells reachable from (x, y), up to a limit: how much room a move leaves. */
function room(s: WakeState, x: number, y: number, limit: number): number {
  if (blocked(s, x, y)) return 0;
  const seen = new Set<number>([idx(s, x, y)]);
  const todo = [[x, y]];
  while (todo.length && seen.size < limit) {
    const [cx, cy] = todo.pop()!;
    for (let d = 0; d < 4; d++) {
      const nx = cx! + DX[d]!;
      const ny = cy! + DY[d]!;
      const k = idx(s, nx, ny);
      if (!seen.has(k) && !blocked(s, nx, ny)) {
        seen.add(k);
        todo.push([nx, ny]);
      }
    }
  }
  return seen.size;
}

/**
 * Bot: keep going unless the way ahead closes; now and then wander, or cut
 * across the nearest rider's path. Every choice is checked against the room
 * it leaves (a flood fill), so bots rarely box themselves in.
 */
function think(s: WakeState, r: Rider): void {
  if (r.queue.length) return;
  const options: Dir[] = [r.dir, ((r.dir + 1) % 4) as Dir, ((r.dir + 3) % 4) as Dir];
  const reach = 2 + Math.floor(s.random.next() * 4);
  let ahead = false;
  for (let k = 1; k <= reach; k++) if (blocked(s, r.x + DX[r.dir]! * k, r.y + DY[r.dir]! * k)) ahead = true;
  const roll = s.random.next();
  if (!ahead && roll > 0.07) return;
  // Cutting off: aim at a point ahead of the nearest rider.
  const foe = s.riders.filter((o) => o !== r && o.alive).sort((a, b) => Math.abs(a.x - r.x) + Math.abs(a.y - r.y) - (Math.abs(b.x - r.x) + Math.abs(b.y - r.y)))[0];
  const hunt = !ahead && foe && roll < 0.035;
  let best = r.dir;
  let bestScore = -Infinity;
  for (const d of options) {
    const space = room(s, r.x + DX[d]!, r.y + DY[d]!, 200);
    if (space < 30 && !ahead) continue;
    let score = space + (d === r.dir ? 3 : s.random.next() * 40);
    if (hunt && foe) {
      const tx = foe.x + DX[foe.dir]! * 8;
      const ty = foe.y + DY[foe.dir]! * 4;
      score = space >= 120 ? 1000 - (Math.abs(r.x + DX[d]! * 6 - tx) + 2 * Math.abs(r.y + DY[d]! * 3 - ty)) : space;
    }
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  if (best !== r.dir) steer(r, best);
}

function spawn(s: WakeState, r: Rider): void {
  // A free spot with a long clear run ahead, facing the most room.
  for (let tries = 0; tries < 200; tries++) {
    const x = s.random.int(ARENA.x0 + 4, ARENA.x1 - 4);
    const y = s.random.int(ARENA.y0 + 3, ARENA.y1 - 3);
    if (blocked(s, x, y)) continue;
    const dir = s.random.int(0, 3) as Dir;
    let clear = true;
    for (let k = 1; k <= 10 && clear; k++) if (blocked(s, x + DX[dir]! * k, y + DY[dir]! * k)) clear = false;
    if (!clear || s.riders.some((o) => o !== r && o.alive && Math.abs(o.x - x) + Math.abs(o.y - y) < 10)) continue;
    Object.assign(r, { x, y, dir, queue: [], alive: true, progress: 0, aliveTime: 0 });
    return;
  }
  r.respawnIn = 0.5; // arena full: try again shortly
}

function wreck(s: WakeState, r: Rider, ri: number, hitOwner: number, ev: WakeEvent[]): void {
  r.alive = false;
  r.respawnIn = RESPAWN;
  r.crumble = CRUMBLE;
  r.best = Math.max(r.best, r.aliveTime);
  s.flashes.push({ x: r.x, y: r.y, t: 0.6 });
  ev.push('crash');
  if (hitOwner >= 0 && hitOwner !== ri) {
    s.riders[hitOwner]!.kills++;
    s.riders[hitOwner]!.score += 10;
    ev.push('kill');
  }
}

/** Advance one fixed step. Human turns are queued with steer() before. */
export function stepLightwake(s: WakeState, dt: number): WakeEvent[] {
  const ev: WakeEvent[] = [];
  for (const f of s.flashes) f.t -= dt;
  s.flashes = s.flashes.filter((f) => f.t > 0);
  if (s.over) return ev;
  if (s.mode !== 'attract') {
    s.clock -= dt;
    if (s.clock <= 0) {
      s.clock = 0;
      s.over = true;
      ev.push('over');
      return ev;
    }
  }
  s.riders.forEach((r, ri) => {
    if (r.crumble > 0) {
      r.crumble -= dt;
      if (r.crumble <= 0) {
        for (let k = 0; k < s.owner.length; k++) if (s.owner[k] === ri) {
          s.owner[k] = -1;
          s.glyph[k] = '';
        }
      }
    }
    if (!r.alive) {
      r.respawnIn -= dt;
      if (r.respawnIn <= 0 && r.crumble <= 0) {
        spawn(s, r);
        if (r.alive) ev.push('spawn');
      }
      return;
    }
    const before = Math.floor(r.aliveTime);
    r.aliveTime += dt;
    if (Math.floor(r.aliveTime) > before) r.score++;
    r.progress += H_SPEED * dt * (r.dir % 2 === 0 ? 1 : 0.5);
    while (r.progress >= 1 && r.alive) {
      r.progress -= 1;
      if (r.player === undefined) think(s, r);
      const from = r.dir;
      const next = r.queue.shift();
      if (next !== undefined) {
        r.dir = next;
        // Keep the on-screen speed when switching between rows and columns.
        r.progress *= r.dir % 2 === from % 2 ? 1 : r.dir % 2 === 0 ? 2 : 0.5;
        ev.push('turn');
      }
      const k = idx(s, r.x, r.y);
      s.owner[k] = ri;
      s.glyph[k] = wallGlyph(from, r.dir);
      const nx = r.x + DX[r.dir]!;
      const ny = r.y + DY[r.dir]!;
      if (blocked(s, nx, ny)) {
        const inside = nx >= ARENA.x0 && nx <= ARENA.x1 && ny >= ARENA.y0 && ny <= ARENA.y1;
        wreck(s, r, ri, inside ? s.owner[idx(s, nx, ny)]! : -1, ev);
        break;
      }
      // Two heads meeting in one cell: both go.
      const other = s.riders.findIndex((o, oi) => oi !== ri && o.alive && o.x === nx && o.y === ny);
      r.x = nx;
      r.y = ny;
      if (other >= 0) {
        wreck(s, r, ri, other, ev);
        wreck(s, s.riders[other]!, other, ri, ev);
      }
    }
  });
  return ev;
}

export function lightwakeView(g: Sketch): (s: WakeState, prompts: boolean) => void {
  const colors: Color[] = [g.rgb(80, 230, 255), g.rgb(255, 160, 60), g.rgb(200, 120, 255), g.rgb(150, 255, 110)];
  const heads: Color[] = [g.rgb(210, 250, 255), g.rgb(255, 225, 180), g.rgb(240, 210, 255), g.rgb(220, 255, 200)];
  const floor = g.rgb(28, 34, 48);
  const border = g.rgb(90, 110, 150);
  const white = g.color('white');
  const dim = g.rgb(120, 130, 150);
  const bg = g.rgb(6, 8, 14);
  const W = g.cols;
  return (s, prompts) => {
    g.clear(' ', white, bg);
    // Floor grid, faint, so speed reads even on an empty arena.
    for (let y = ARENA.y0; y <= ARENA.y1; y += 4) for (let x = ARENA.x0; x <= ARENA.x1; x += 6) g.char(x, y, '+', floor);
    g.text(ARENA.x0 - 1, ARENA.y0 - 1, `+${'-'.repeat(ARENA.x1 - ARENA.x0 + 1)}+`, border);
    g.text(ARENA.x0 - 1, ARENA.y1 + 1, `+${'-'.repeat(ARENA.x1 - ARENA.x0 + 1)}+`, border);
    for (let y = ARENA.y0; y <= ARENA.y1; y++) {
      g.char(ARENA.x0 - 1, y, '|', border);
      g.char(ARENA.x1 + 1, y, '|', border);
    }
    for (let y = ARENA.y0; y <= ARENA.y1; y++) {
      for (let x = ARENA.x0; x <= ARENA.x1; x++) {
        const k = y * s.w + x;
        const o = s.owner[k]!;
        if (o < 0) continue;
        const r = s.riders[o]!;
        const crumbling = !r.alive && r.crumble > 0;
        const ch = crumbling ? ((x * 7 + y * 3) % 4 === 0 ? ' ' : r.crumble < CRUMBLE / 2 ? '.' : ':') : s.glyph[k]!;
        g.char(x, y, ch, crumbling ? dim : colors[o]!);
      }
    }
    s.riders.forEach((r, i) => {
      if (!r.alive) return;
      g.char(r.x, r.y, '>v<^'[r.dir]!, heads[i]!);
    });
    for (const f of s.flashes) {
      const rr = Math.round((0.6 - f.t) * 8);
      for (const [dx, dy, ch] of [[rr, 0, '-'], [-rr, 0, '-'], [0, Math.ceil(rr / 2), '|'], [0, -Math.ceil(rr / 2), '|'], [0, 0, '*']] as const) {
        const x = f.x + dx;
        const y = f.y + dy;
        if (x >= ARENA.x0 && x <= ARENA.x1 && y >= ARENA.y0 && y <= ARENA.y1) g.char(x, y, ch, white);
      }
    }

    // Scoreboard.
    let x = 1;
    s.riders.forEach((r, i) => {
      const label = `${r.name} ${r.score}`;
      g.text(x, 0, label, r.alive ? colors[i]! : dim);
      x += label.length + 3;
    });
    if (s.mode !== 'attract') {
      const t = `${Math.floor(s.clock / 60)}:${String(Math.floor(s.clock % 60)).padStart(2, '0')}`;
      g.text(W - t.length - 1, 0, t, white);
    }

    const center = (y: number, str: string, fg = white) => g.text(Math.floor((W - str.length) / 2), y, str, fg, bg);
    if (s.mode === 'attract') {
      const title = 'TRACE';
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((W - bannerWidth(title, opts)) / 2), 12, title, colors[0]!, opts);
      if (prompts) {
        center(20, '[1] or [Space]  you vs three bots');
        center(22, '[2]  two players vs two bots');
        center(25, 'P1: W A S D (or H J K L)    P2: arrow keys', dim);
        center(26, 'every rider leaves a wall; touching any wall ends the run', dim);
      }
    } else if (s.over) {
      const ranked = [...s.riders].sort((a, b) => b.score - a.score);
      const top = ranked[0]!;
      const t = top.name === 'YOU' ? 'YOU WIN' : `${top.name} WINS`;
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((W - bannerWidth(t, opts)) / 2), 10, t, colors[s.riders.indexOf(top)]!, opts);
      ranked.forEach((r, i) => center(18 + i, `${i + 1}. ${r.name.padEnd(7)} ${String(r.score).padStart(4)} pts  ${r.kills} walls hit  best run ${Math.max(r.best, r.aliveTime).toFixed(0)}s`, colors[s.riders.indexOf(r)]!));
      if (prompts) center(24, '[1] one player   [2] two players');
    }
    g.text(1, g.rows - 1, 'one point a second alive, ten for each rider who hits your wall   Esc menu', dim);
  };
}

export const lightwake: SketchSetup = (g) => {
  g.input.bind('p1right', ['KeyD', 'KeyL']);
  g.input.bind('p1down', ['KeyS', 'KeyJ']);
  g.input.bind('p1left', ['KeyA', 'KeyH']);
  g.input.bind('p1up', ['KeyW', 'KeyK']);
  g.input.bind('p2right', ['ArrowRight']);
  g.input.bind('p2down', ['ArrowDown']);
  g.input.bind('p2left', ['ArrowLeft']);
  g.input.bind('p2up', ['ArrowUp']);
  g.input.bind('one', ['Digit1', 'Space', 'Enter']);
  g.input.bind('two', ['Digit2']);
  g.input.bind('pause', ['Escape', 'KeyP']);
  let s = newLightwake('attract');
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = lightwakeView(g);

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = newLightwake(s.mode);
      else if (a === 'title') s = newLightwake('attract');
      return;
    }
    if (s.mode === 'attract' || s.over) {
      if (g.pressed('one')) return void (s = newLightwake('one'));
      if (g.pressed('two')) return void (s = newLightwake('two'));
    } else if (g.pressed('pause')) return pause.show();
    for (const r of s.riders) {
      if (r.player === undefined || !r.alive) continue;
      // In one-player mode the arrows steer too.
      const sets = r.player === 0 ? (s.mode === 'one' ? ['p1', 'p2'] : ['p1']) : ['p2'];
      for (const p of sets) {
        (['right', 'down', 'left', 'up'] as const).forEach((d, i) => {
          if (g.pressed(`${p}${d}`)) steer(r, i as Dir);
        });
      }
    }
    for (const e of stepLightwake(s, dt)) {
      if (s.mode === 'attract') continue;
      if (e === 'crash') g.beep({ freq: 220, to: 40, duration: 0.4 });
      else if (e === 'kill') g.beep({ freq: 660, to: 990, duration: 0.12, delay: 0.05 });
      else if (e === 'spawn') g.beep({ freq: 440, to: 880, duration: 0.15, volume: 0.4 });
      else if (e === 'over') g.jingle([523, 659, 784, 1047], { duration: 0.1 });
    }
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
