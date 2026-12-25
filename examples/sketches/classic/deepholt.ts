import { type Color, Inventory, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth, clamp, dsin } from '../../../src';

/**
 * Delve (id deepholt): a small colony sim, rebuilt from the Dwarf Fortress genre. You
 * never steer a dwarf. You mark rock to dig, trees to fell and ground to farm,
 * place workshops and queue orders, and seven dwarves pick the jobs up
 * themselves, walking there, working, eating and drinking from the stocks.
 * Keep them fed and watered, turn stone and ore into wealth, and be ready
 * when raiders come down the hill on day 8.
 *
 * Real time with pause. One tick is a tenth of a second; a day is 900 ticks.
 */

export const MAP_W = 80;
export const MAP_H = 32;
const MAP_Y = 1;
export const SURFACE = 6; // rows 0..5 are the hillside; rock below
export const DAY = 900;
export const RAID_DAY = 8;

export type Tile = ',' | 'T' | '~' | '#' | '*' | '.' | ':' | '"' | 'W';
export type Stock = 'stone' | 'ore' | 'log' | 'food' | 'drink' | 'crop' | 'block' | 'bar' | 'bed' | 'barrel' | 'craft';
export const STOCKS: Stock[] = ['food', 'drink', 'crop', 'log', 'stone', 'ore', 'block', 'bar', 'bed', 'barrel', 'craft'];
const WEALTH: Partial<Record<Stock, number>> = { block: 4, bar: 25, bed: 10, barrel: 8, craft: 18 };

export type ShopKind = 'carpenter' | 'mason' | 'smelter' | 'still';
interface ShopDef { ch: string; name: string; cost: Partial<Record<Stock, number>>; orders: { name: string; needs: Partial<Record<Stock, number>>; makes: Partial<Record<Stock, number>>; work: number }[] }
export const SHOPS: Record<ShopKind, ShopDef> = {
  carpenter: { ch: 'C', name: 'carpenter', cost: { log: 3 }, orders: [
    { name: 'bed', needs: { log: 1 }, makes: { bed: 1 }, work: 60 },
    { name: 'barrel', needs: { log: 1 }, makes: { barrel: 1 }, work: 50 },
  ] },
  mason: { ch: 'M', name: 'mason', cost: { stone: 3 }, orders: [
    { name: 'blocks', needs: { stone: 1 }, makes: { block: 2 }, work: 40 },
    { name: 'stone craft', needs: { stone: 1 }, makes: { craft: 1 }, work: 70 },
  ] },
  smelter: { ch: 'S', name: 'smelter', cost: { stone: 4 }, orders: [
    { name: 'smelt ore', needs: { ore: 1, log: 1 }, makes: { bar: 1 }, work: 80 },
  ] },
  still: { ch: 'B', name: 'still', cost: { log: 2, stone: 1 }, orders: [
    { name: 'brew', needs: { crop: 1, barrel: 0 }, makes: { drink: 4 }, work: 50 },
  ] },
};
export const SHOP_ORDER: ShopKind[] = ['carpenter', 'mason', 'smelter', 'still'];

export interface Shop { kind: ShopKind; x: number; y: number; queue: number[]; progress: number }

export type JobKind = 'dig' | 'chop' | 'farm' | 'shop' | 'eat' | 'drink' | 'fight';
export interface Job { kind: JobKind; x: number; y: number; shop?: Shop; order?: number }

export interface Dwarf {
  name: string;
  x: number;
  y: number;
  hp: number;
  hunger: number;
  thirst: number;
  job: Job | undefined;
  path: number[];
  work: number;
  alive: boolean;
}

export interface Raider { x: number; y: number; hp: number; cooldown: number }

export type Mode = 'attract' | 'play';
export type Tool = 'none' | 'dig' | 'chop' | 'farm' | 'build' | 'orders';

export interface HoltState {
  mode: Mode;
  random: Random;
  map: Tile[];
  /** Cells marked for digging, chopping. */
  marked: Set<number>;
  /** Farm plots: growth 0..1 per cell. */
  plots: Map<number, number>;
  shops: Shop[];
  dwarves: Dwarf[];
  raiders: Raider[];
  stock: Inventory<Stock>;
  tick: number;
  paused: boolean;
  log: string[];
  over: boolean;
  /** UI: cursor, the active tool and the first corner of a rectangle. */
  cx: number;
  cy: number;
  tool: Tool;
  corner: [number, number] | undefined;
  shopPick: number;
  migrated: boolean;
  raided: boolean;
  broke: boolean;
}

const NAMES = ['Brakka', 'Ulma', 'Dorrin', 'Kestil', 'Morga', 'Tobun', 'Silvet', 'Garret', 'Hilde', 'Ombo', 'Rusk', 'Velka'];

export const tileAt = (s: HoltState, x: number, y: number): Tile => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? '#' : s.map[y * MAP_W + x]!);
const walkable = (t: Tile) => t === ',' || t === '.' || t === ':' || t === '"' || t === 'W';
export const day = (s: HoltState) => 1 + Math.floor(s.tick / DAY);

export function say(s: HoltState, msg: string): void {
  s.log.push(msg);
  if (s.log.length > 30) s.log.shift();
}

export function newDeepholt(mode: Mode, seed = 41): HoltState {
  const r = new Random(seed);
  const map = new Array<Tile>(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    let t: Tile = y < SURFACE ? ',' : '#';
    if (y < SURFACE && r.next() < 0.18) t = 'T';
    map[y * MAP_W + x] = t;
  }
  // A stream across the hillside, ore veins and a few gem-free pockets in the rock.
  for (let x = 0; x < MAP_W; x++) {
    const y = 2 + Math.round(dsin(x * 0.15) * 1.2);
    if (x < 30 || x > 36) map[y * MAP_W + x] = '~';
  }
  for (let v = 0; v < 9; v++) {
    let x = r.int(4, MAP_W - 5);
    let y = r.int(SURFACE + 3, MAP_H - 3);
    for (let k = 0; k < 10; k++) {
      if (y > SURFACE && y < MAP_H - 1) map[y * MAP_W + x] = '*';
      x = clamp(x + r.int(-1, 1), 1, MAP_W - 2);
      y = clamp(y + r.int(-1, 1), SURFACE + 1, MAP_H - 2);
    }
  }
  const s: HoltState = {
    mode, random: r, map, marked: new Set(), plots: new Map(), shops: [], dwarves: [], raiders: [],
    stock: new Inventory<Stock>({ food: 30, drink: 30, log: 6, crop: 4, barrel: 2 }),
    tick: 0, paused: false, log: [], over: false, cx: 34, cy: 8, tool: 'none', corner: undefined, shopPick: 0, migrated: false, raided: false, broke: false,
  };
  // The way in: a short tunnel and a first hall under the hill.
  for (let y = SURFACE; y <= SURFACE + 2; y++) map[y * MAP_W + 33] = '.';
  for (let y = SURFACE + 3; y <= SURFACE + 6; y++) for (let x = 30; x <= 37; x++) map[y * MAP_W + x] = '.';
  for (let i = 0; i < 7; i++) {
    s.dwarves.push({ name: NAMES[i]!, x: 30 + i, y: SURFACE - 1, hp: 20, hunger: r.int(0, 20), thirst: r.int(0, 20), job: undefined, path: [], work: 0, alive: true });
  }
  if (mode === 'attract') for (const c of OPENING) command(s, c);
  say(s, 'Seven dwarves and a wagon reach the hill. Strike the earth.');
  return s;
}

/** Mark a rectangle for a job. Dig takes rock and ore, chop takes trees, farm takes open ground. */
export function mark(s: HoltState, tool: 'dig' | 'chop' | 'farm', x0: number, y0: number, x1: number, y1: number): number {
  let n = 0;
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    const t = tileAt(s, x, y);
    const k = y * MAP_W + x;
    if (tool === 'dig' && (t === '#' || t === '*') && y >= SURFACE) s.marked.add(k), n++;
    if (tool === 'chop' && t === 'T') s.marked.add(k), n++;
    if (tool === 'farm' && (t === ',' || t === '.') && !s.plots.has(k) && !shopAt(s, x, y)) {
      s.map[k] = ':';
      s.plots.set(k, 0);
      n++;
    }
  }
  return n;
}

export function shopAt(s: HoltState, x: number, y: number): Shop | undefined {
  return s.shops.find((w) => x >= w.x && x < w.x + 3 && y >= w.y && y < w.y + 3);
}

/** Place a 3x3 workshop with its top-left at (x, y) on open floor. */
export function build(s: HoltState, kind: ShopKind, x: number, y: number): string | undefined {
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    const t = tileAt(s, x + dx, y + dy);
    if (!(t === '.' || t === ',') || shopAt(s, x + dx, y + dy)) return 'A workshop needs 3x3 clear floor.';
  }
  const def = SHOPS[kind];
  if (!s.stock.spend(def.cost)) return `A ${def.name} needs ${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' and ')}.`;
  s.shops.push({ kind, x, y, queue: [], progress: 0 });
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) s.map[(y + dy) * MAP_W + x + dx] = 'W';
  say(s, `A ${def.name}'s workshop goes up.`);
  return undefined;
}

export function order(s: HoltState, shop: Shop, i: number): void {
  if (shop.queue.length < 9) shop.queue.push(i);
}

// ---- simulation -----------------------------------------------------------

/** Breadth-first path from a dwarf to any cell next to a goal, or onto it when standable. */
function pathTo(s: HoltState, from: [number, number], goal: (x: number, y: number) => boolean, onto: boolean, limit = 4000): number[] | undefined {
  const start = from[1] * MAP_W + from[0];
  const prev = new Map<number, number>([[start, start]]);
  const q = [start];
  for (let h = 0; h < q.length && h < limit; h++) {
    const k = q[h]!;
    const x = k % MAP_W;
    const y = (k / MAP_W) | 0;
    let done = onto ? goal(x, y) : false;
    if (!onto) for (let dy = -1; dy <= 1 && !done; dy++) for (let dx = -1; dx <= 1 && !done; dx++) if ((dx || dy) && goal(x + dx, y + dy)) done = true;
    if (done) {
      const path: number[] = [];
      for (let c = k; c !== start; c = prev.get(c)!) path.push(c);
      return path.reverse();
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      const nk = ny * MAP_W + nx;
      if ((!dx && !dy) || prev.has(nk) || !walkable(tileAt(s, nx, ny))) continue;
      prev.set(nk, k);
      q.push(nk);
    }
  }
  return undefined;
}

const claimed = (s: HoltState, x: number, y: number) => s.dwarves.some((d) => d.alive && d.job && d.job.x === x && d.job.y === y && d.job.kind !== 'shop');

function findJob(s: HoltState, d: Dwarf): void {
  if (s.raiders.length) {
    const r = s.raiders.slice().sort((a, b) => Math.abs(a.x - d.x) + Math.abs(a.y - d.y) - (Math.abs(b.x - d.x) + Math.abs(b.y - d.y)))[0]!;
    const path = pathTo(s, [d.x, d.y], (x, y) => x === r.x && y === r.y, false);
    if (path) {
      d.job = { kind: 'fight', x: r.x, y: r.y };
      d.path = path;
      return;
    }
    // No way to the raider: keep eating, drinking and working.
  }
  if (d.thirst > 60 && s.stock.has('drink')) return void (d.job = { kind: 'drink', x: d.x, y: d.y }, (d.work = 0));
  if (d.thirst > 90) {
    // No drink in the stocks: walk to the stream and drink from it.
    const path = pathTo(s, [d.x, d.y], (x, y) => tileAt(s, x, y) === '~', false);
    if (path) {
      d.job = { kind: 'drink', x: -1, y: -1 };
      d.path = path;
      d.work = 0;
      return;
    }
  }
  if (d.hunger > 60 && s.stock.has('food')) return void (d.job = { kind: 'eat', x: d.x, y: d.y }, (d.work = 0));
  // Workshops with orders first (one dwarf each), then the nearest marked cell, then ripe or bare plots.
  for (const w of s.shops) {
    if (!w.queue.length || s.dwarves.some((o) => o.job?.shop === w)) continue;
    const ord = SHOPS[w.kind].orders[w.queue[0]!]!;
    if (!s.stock.canAfford(ord.needs)) continue;
    const path = pathTo(s, [d.x, d.y], (x, y) => x === w.x + 1 && y === w.y + 1, true);
    if (!path) continue;
    d.job = { kind: 'shop', x: w.x + 1, y: w.y + 1, shop: w, order: w.queue[0] };
    d.path = path;
    d.work = 0;
    return;
  }
  const wanted = (x: number, y: number) => {
    const k = y * MAP_W + x;
    if (s.marked.has(k)) return !claimed(s, x, y);
    const p = s.plots.get(k);
    return p !== undefined && (p >= 1 || (p === 0 && s.stock.has('crop'))) && !claimed(s, x, y);
  };
  const path = pathTo(s, [d.x, d.y], wanted, false, 2500);
  if (!path) return;
  const end = path.length ? path[path.length - 1]! : d.y * MAP_W + d.x;
  const ex = end % MAP_W;
  const ey = (end / MAP_W) | 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!(dx || dy) || !wanted(ex + dx, ey + dy)) continue;
    const k = (ey + dy) * MAP_W + ex + dx;
    const kind: JobKind = s.plots.has(k) ? 'farm' : tileAt(s, ex + dx, ey + dy) === 'T' ? 'chop' : 'dig';
    d.job = { kind, x: ex + dx, y: ey + dy };
    d.path = path;
    d.work = 0;
    return;
  }
}

/**
 * Where a raider comes in: its place at the east edge, or if trees and water
 * cut that off from the dwarves, the nearest hillside cell with a way to them.
 */
function raiderEntry(s: HoltState, x: number, y: number): [number, number] {
  const reach = new Set<number>();
  for (const d of s.dwarves) {
    if (!d.alive || reach.has(d.y * MAP_W + d.x)) continue;
    const q = [d.y * MAP_W + d.x];
    reach.add(q[0]!);
    for (let h = 0; h < q.length; h++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = (q[h]! % MAP_W) + dx;
      const ny = ((q[h]! / MAP_W) | 0) + dy;
      const nk = ny * MAP_W + nx;
      if (reach.has(nk) || !walkable(tileAt(s, nx, ny))) continue;
      reach.add(nk);
      q.push(nk);
    }
  }
  let best: [number, number] = [x, y];
  let bestD = Infinity;
  for (const k of reach) {
    const cx = k % MAP_W;
    const cy = (k / MAP_W) | 0;
    const d = Math.max(Math.abs(cx - x), Math.abs(cy - y));
    if (d <= 1) return [x, y]; // it can step from its own place onto a way in
    if (cy < SURFACE && d < bestD) {
      bestD = d;
      best = [cx, cy];
    }
  }
  return best;
}

function doWork(s: HoltState, d: Dwarf): void {
  const j = d.job!;
  d.work++;
  const k = j.y * MAP_W + j.x;
  switch (j.kind) {
    case 'eat':
    case 'drink':
      if (d.work < 15) return;
      if (j.x < 0) d.thirst = 0; // from the stream
      else if (s.stock.add(j.kind === 'eat' ? 'food' : 'drink', -1) !== 0) {
        if (j.kind === 'eat') d.hunger = 0;
        else d.thirst = 0;
      }
      break;
    case 'dig': {
      if (d.work < 25) return;
      const ore = s.map[k] === '*';
      s.map[k] = '.';
      s.marked.delete(k);
      if (s.random.next() < 0.5 || ore) s.stock.add(ore ? 'ore' : 'stone', 1);
      break;
    }
    case 'chop':
      if (d.work < 30) return;
      s.map[k] = ',';
      s.marked.delete(k);
      s.stock.add('log', 1);
      break;
    case 'farm': {
      if (d.work < 15) return;
      const p = s.plots.get(k) ?? 0;
      if (p >= 1) {
        s.stock.add('food', 3);
        s.stock.add('crop', 2);
        s.plots.set(k, 0);
      } else if (p === 0 && s.stock.add('crop', -1) !== 0) {
        s.plots.set(k, 0.001);
        s.map[k] = '"';
      }
      break;
    }
    case 'shop': {
      const w = j.shop!;
      const ord = SHOPS[w.kind].orders[j.order!]!;
      if (d.work < ord.work) return;
      if (w.queue[0] === j.order && s.stock.spend(ord.needs)) {
        for (const [st, n] of Object.entries(ord.makes)) s.stock.add(st as Stock, n);
        w.queue.shift();
        if (d.name === s.dwarves[0]!.name || s.random.next() < 0.3) say(s, `${d.name} finishes ${ord.name} at the ${SHOPS[w.kind].name}.`);
      }
      break;
    }
    case 'fight':
      return;
  }
  d.job = undefined;
}

export function step(s: HoltState): void {
  if (s.over) return;
  s.tick++;
  // Crops grow on planted plots.
  for (const [k, p] of s.plots) if (p > 0 && p < 1) {
    const next = Math.min(1, p + 1 / (DAY * 1.2));
    s.plots.set(k, next);
    if (next >= 1) s.map[k] = '"';
  }
  // Standing orders: brew when drink runs low and there are crops.
  const still = s.shops.find((w) => w.kind === 'still');
  if (still && s.stock.count('drink') < 15 && s.stock.has('crop') && still.queue.length === 0) order(s, still, 0);
  if (s.tick % DAY === 0) {
    say(s, `Day ${day(s)} begins. Wealth ${wealth(s)}.`);
    if (day(s) === 5 && !s.migrated && wealth(s) > 60) {
      s.migrated = true;
      for (let i = 0; i < 2; i++) s.dwarves.push({ name: NAMES[7 + i]!, x: 2 + i, y: 1, hp: 20, hunger: 0, thirst: 0, job: undefined, path: [], work: 0, alive: true });
      say(s, 'Two migrants arrive, drawn by the stories of your wealth.');
    }
    if (day(s) === RAID_DAY) {
      s.raided = true;
      for (let i = 0; i < 3 + Math.floor(wealth(s) / 200); i++) {
        const [x, y] = raiderEntry(s, MAP_W - 1 - i, 1 + (i % 4));
        s.raiders.push({ x, y, hp: 10, cooldown: 0 });
      }
      for (const d of s.dwarves) {
        d.job = undefined;
        d.path = [];
      }
      say(s, 'Raiders come down the hill! Every dwarf drops tools and grabs a pick.');
    }
  }
  for (const d of s.dwarves) {
    if (!d.alive) continue;
    if (s.tick % 20 === 0) d.hunger++;
    if (s.tick % 15 === 0) d.thirst++;
    if ((d.hunger > 140 || d.thirst > 140) && s.tick % 30 === 0) {
      d.hp--;
      if (d.hp <= 0) kill(s, d, d.thirst > 140 ? 'thirst' : 'hunger');
    }
    if (s.tick % 3 !== 0) continue; // dwarves act every 0.3 s
    if (!d.job) findJob(s, d);
    if (!d.job) continue;
    if (d.job.kind === 'fight') {
      const r = s.raiders.find((o) => Math.max(Math.abs(o.x - d.x), Math.abs(o.y - d.y)) <= 1);
      if (r) {
        r.hp -= s.random.int(1, 6) + (s.stock.has('bar') ? 2 : 0); // forged picks hit harder
        if (r.hp <= 0) say(s, `${d.name} fells a raider.`);
        s.raiders = s.raiders.filter((o) => o.hp > 0);
        d.job = undefined;
        continue;
      }
      if (s.tick % 30 === 0) d.job = undefined; // re-aim at a moving target
    }
    if (!d.job) continue;
    if (d.path.length) {
      const next = d.path[0]!;
      if (!walkable(s.map[next]!)) {
        d.job = undefined;
        d.path = [];
        continue;
      }
      d.path.shift();
      d.x = next % MAP_W;
      d.y = (next / MAP_W) | 0;
      continue;
    }
    if (d.job.kind === 'fight') {
      d.job = undefined;
      continue;
    }
    // A marked cell may have been taken by someone else.
    const k = d.job.y * MAP_W + d.job.x;
    if ((d.job.kind === 'dig' || d.job.kind === 'chop') && !s.marked.has(k)) {
      d.job = undefined;
      continue;
    }
    doWork(s, d);
  }
  for (const r of s.raiders) {
    if (s.tick % 5 !== 0) continue;
    const target = s.dwarves.filter((d) => d.alive).sort((a, b) => Math.abs(a.x - r.x) + Math.abs(a.y - r.y) - (Math.abs(b.x - r.x) + Math.abs(b.y - r.y)))[0];
    if (!target) break;
    if (Math.max(Math.abs(target.x - r.x), Math.abs(target.y - r.y)) <= 1) {
      target.hp -= s.random.int(1, 4);
      if (target.hp <= 0) kill(s, target, 'raiders');
      continue;
    }
    const p = pathTo(s, [r.x, r.y], (x, y) => x === target.x && y === target.y, false, 3000);
    if (p?.length) {
      r.x = p[0]! % MAP_W;
      r.y = (p[0]! / MAP_W) | 0;
    }
  }
  if (s.raided && !s.raiders.length && !s.broke) {
    s.broke = true;
    say(s, 'The raid is broken. The hold endures; delve deeper.');
  }
  if (s.dwarves.every((d) => !d.alive)) {
    s.over = true;
    say(s, 'The hall falls silent. The hold is lost.');
  }
}

function kill(s: HoltState, d: Dwarf, cause: string): void {
  d.alive = false;
  d.job = undefined;
  say(s, `${d.name} has died of ${cause}.`);
}

export function wealth(s: HoltState): number {
  let w = s.shops.length * 15;
  for (const [k, v] of Object.entries(WEALTH)) w += s.stock.count(k as Stock) * v!;
  return w;
}

/** An overseer's order: what a player does with the cursor, as data. */
export type Command =
  | { do: 'mark'; job: 'dig' | 'chop' | 'farm'; x0: number; y0: number; x1: number; y1: number }
  | { do: 'build'; kind: ShopKind; x: number; y: number }
  | { do: 'order'; shop: number; order: number };

export function command(s: HoltState, c: Command): void {
  if (c.do === 'mark') mark(s, c.job, c.x0, c.y0, c.x1, c.y1);
  else if (c.do === 'build') build(s, c.kind, c.x, c.y);
  else if (s.shops[c.shop]) order(s, s.shops[c.shop]!, c.order);
}

const digging = (x0: number, y0: number, x1: number, y1: number): Command => ({ do: 'mark', job: 'dig', x0, y0, x1, y1 });

/** What the attract-mode overseer marks before the first tick. */
export const OPENING: Command[] = [
  digging(20, 9, 29, 12),
  digging(38, 10, 52, 11),
  digging(44, 12, 52, 16),
  { do: 'mark', job: 'chop', x0: 0, y0: 0, x1: 79, y1: 5 },
  { do: 'mark', job: 'farm', x0: 10, y0: 0, x1: 20, y1: 1 },
];

/**
 * The attract-mode overseer: a few fixed decisions at fixed times, then
 * standing orders whenever the stocks allow. It plays the same way every run.
 */
const PLAN: { kind: ShopKind; x: number; y: number; at: number }[] = [
  { kind: 'carpenter', x: 30, y: 9, at: 400 },
  { kind: 'mason', x: 34, y: 9, at: 900 },
  { kind: 'still', x: 22, y: 9, at: 1800 },
  { kind: 'smelter', x: 45, y: 13, at: 2600 },
];

/** The overseer's commands for this tick. Carry out each one before asking for the next: later ones look at the result. */
export function* decisions(s: HoltState): Generator<Command, void> {
  if (s.tick % 100 === 0) {
    const next = PLAN.find((p) => !s.shops.some((w) => w.kind === p.kind));
    if (next && s.tick >= next.at) yield { do: 'build', kind: next.kind, x: next.x, y: next.y };
  }
  if (s.tick % 150 === 0) {
    for (const [i, w] of s.shops.entries()) {
      if (w.queue.length) continue;
      const orders = SHOPS[w.kind].orders;
      const pick = (s.tick / 150) % orders.length;
      if (s.stock.canAfford(orders[pick]!.needs) && (w.kind !== 'carpenter' || s.stock.count('log') > 4)) yield { do: 'order', shop: i, order: pick };
    }
  }
  if (s.tick % 900 === 450 && s.marked.size < 20) {
    const y = SURFACE + 6 + ((s.tick / 900) | 0) * 2;
    if (y < MAP_H - 2) {
      yield digging(33, SURFACE + 7, 33, y);
      yield digging(12, y, 66, y);
    }
  }
}

export function autoplay(s: HoltState): void {
  for (const c of decisions(s)) command(s, c);
}

// ---- drawing ------------------------------------------------------------------

const COLORS: Record<Tile, string> = { ',': '#4a8a3a', T: '#2f8f3f', '~': '#4a7fd0', '#': '#6e6a64', '*': '#d4a640', '.': '#8a8070', ':': '#7a5a3a', '"': '#9acd50', W: '#b08050' };

export function holtView(g: Sketch): (s: HoltState, prompts: boolean) => void {
  const cache = new Map<string, Color>();
  const col = (hex: string) => cache.get(hex) ?? (cache.set(hex, g.color(hex as `#${string}`)), cache.get(hex)!);
  const white = g.color('white');
  const dim = g.rgb(110, 110, 120);
  const amber = g.rgb(255, 196, 90);
  const red = g.rgb(255, 90, 80);
  const bg = g.rgb(10, 9, 8);
  const markBg = g.rgb(60, 50, 20);
  const dwarfCols = ['#ffd27a', '#ff9f80', '#a0d8ff', '#c8a0ff', '#90f0a0', '#ffb0d0', '#f0f0a0', '#80e0e0', '#e0c090'].map((h) => g.color(h as `#${string}`));
  return (s, prompts) => {
    g.clear(' ', white, bg);
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const k = y * MAP_W + x;
      const t = s.map[k]!;
      // Solid rock deep inside is drawn dark, so tunnels read.
      const open = (dx: number, dy: number) => walkable(tileAt(s, x + dx, y + dy)) || tileAt(s, x + dx, y + dy) === '~';
      const edge = open(1, 0) || open(-1, 0) || open(0, 1) || open(0, -1) || open(1, 1) || open(-1, -1) || open(1, -1) || open(-1, 1);
      let ch: string = t;
      let fg = col(COLORS[t]);
      if (t === '#' && !edge) { ch = (x * 7 + y * 13) % 9 === 0 ? '.' : ' '; fg = g.rgb(40, 38, 36); }
      if (t === ',' && (x * 5 + y * 3) % 4 === 0) ch = '.';
      if (t === ':' || t === '"') {
        const p = s.plots.get(k) ?? 0;
        ch = p >= 1 ? '"' : p > 0.5 ? ';' : p > 0 ? ',' : ':';
      }
      if (t === 'W') {
        const w = shopAt(s, x, y)!;
        ch = x === w.x + 1 && y === w.y + 1 ? SHOPS[w.kind].ch : x === w.x + 1 || y === w.y + 1 ? '+' : '=';
      }
      g.char(x, y + MAP_Y, ch, fg, s.marked.has(k) ? markBg : undefined);
    }
    s.dwarves.forEach((d, i) => {
      if (d.alive) g.char(d.x, d.y + MAP_Y, '@', dwarfCols[i % dwarfCols.length]!);
    });
    for (const r of s.raiders) g.char(r.x, r.y + MAP_Y, 'g', red);
    // Cursor and the rectangle being marked.
    if (s.mode === 'play') {
      if (s.corner) {
        const [ax, ay] = s.corner;
        for (let y = Math.min(ay, s.cy); y <= Math.max(ay, s.cy); y++) for (let x = Math.min(ax, s.cx); x <= Math.max(ax, s.cx); x++) {
          g.buffer.set(x, y + MAP_Y, g.buffer.getGlyph(x, y + MAP_Y), white, g.rgb(70, 60, 30));
        }
      }
      if (s.tool === 'build') for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) g.buffer.set(s.cx + dx, s.cy + dy + MAP_Y, SHOPS[SHOP_ORDER[s.shopPick]!].ch, amber, g.rgb(50, 40, 20));
      g.buffer.set(s.cx, s.cy + MAP_Y, g.buffer.getGlyph(s.cx, s.cy + MAP_Y), bg, amber);
    }

    g.text(1, 0, `DELVE   day ${day(s)}${s.paused ? '   PAUSED' : ''}   dwarves ${s.dwarves.filter((d) => d.alive).length}   wealth ${wealth(s)}${day(s) < RAID_DAY ? `   raid on day ${RAID_DAY}` : ''}`, s.paused ? amber : dim);
    const y0 = MAP_Y + MAP_H + 1;
    g.text(0, y0 - 1, '-'.repeat(g.cols), g.rgb(40, 38, 36));
    STOCKS.forEach((st, i) => {
      const low = (st === 'food' || st === 'drink') && s.stock.count(st) < 8;
      g.text(1 + (i % 6) * 13, y0 + Math.floor(i / 6), `${st} ${s.stock.count(st)}`, low ? red : g.rgb(190, 180, 160));
    });
    s.dwarves.slice(0, 9).forEach((d, i) => {
      const what = !d.alive ? 'dead' : d.job ? (d.path.length ? `to ${d.job.kind}` : d.job.kind === 'shop' ? SHOPS[d.job.shop!.kind].name : d.job.kind) : 'idle';
      const cx = 1 + (i % 3) * 26;
      const cy = y0 + 2 + Math.floor(i / 3);
      g.text(cx, cy, `${d.name.padEnd(7)} ${what}`.slice(0, 24), d.alive ? dwarfCols[i % dwarfCols.length]! : dim);
    });
    const last = s.log.at(-1);
    if (last) g.text(1, y0 + 6, last.slice(0, g.cols - 2), white);
    const tools: Record<Tool, string> = {
      none: 'arrows cursor  D dig  C chop  F farm  B build  Enter shop orders  Space pause',
      dig: 'DIG: Enter marks a corner, then the other corner  (Esc cancels)',
      chop: 'CHOP: Enter marks a corner, then the other corner  (Esc cancels)',
      farm: 'FARM: Enter marks a corner, then the other corner  (Esc cancels)',
      build: `BUILD ${SHOPS[SHOP_ORDER[s.shopPick]!].name} (${Object.entries(SHOPS[SHOP_ORDER[s.shopPick]!].cost).map(([k, v]) => `${v} ${k}`).join(', ')}): 1-4 pick, Enter place`,
      orders: '',
    };
    const shop = shopAt(s, s.cx, s.cy);
    if (s.tool === 'orders' && shop) {
      const def = SHOPS[shop.kind];
      g.text(1, g.rows - 2, `${def.name.toUpperCase()}: ${def.orders.map((o, i) => `${i + 1} ${o.name}`).join('   ')}   queue ${shop.queue.length}   (Esc done)`, amber);
    }
    g.text(1, g.rows - 1, tools[s.tool] || 'number queues an order', dim);

    const center = (yy: number, str: string, fg = white) => g.text(Math.floor((g.cols - str.length) / 2), yy, str, fg, bg);
    const opts = { ink: 'self', scaleX: 1 };
    if (s.mode === 'attract') {
      g.banner(Math.floor((g.cols - bannerWidth('DELVE', opts)) / 2), 23, 'DELVE', amber, opts);
      if (prompts) {
        center(30, '  [Enter]  found a hold  ');
        center(32, '  mark the rock, place workshops, keep seven dwarves fed  ', dim);
      }
    } else if (s.over) {
      g.banner(Math.floor((g.cols - bannerWidth('LOST', opts)) / 2), 23, 'LOST', red, opts);
      if (prompts) center(30, `  The hold lasted ${day(s)} days, wealth ${wealth(s)}.  [Enter] again  `);
    }
  };
}

export const deepholt: SketchSetup = (g) => {
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Space', 'KeyD', 'KeyC', 'KeyF', 'KeyB', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'ShiftLeft', 'ShiftRight']) g.input.bind(k, [k]);
  g.input.bind('pause', ['Escape']);
  let s = newDeepholt('attract');
  let acc = 0;
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = holtView(g);
  const fresh = () => newDeepholt('play', 41 + Math.floor(g.random.next() * 1e6));

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = fresh();
      else if (a === 'title') s = newDeepholt('attract');
      return;
    }
    if (s.mode === 'attract' || s.over) {
      if (g.pressed('Enter')) return void (s = fresh());
    } else {
      if (g.pressed('pause')) {
        if (s.tool !== 'none' || s.corner) {
          s.tool = 'none';
          s.corner = undefined;
        } else return pause.show();
      }
      const n = g.down('ShiftLeft') || g.down('ShiftRight') ? 5 : 1;
      if (g.pressed('ArrowLeft')) s.cx = clamp(s.cx - n, 0, MAP_W - 1);
      if (g.pressed('ArrowRight')) s.cx = clamp(s.cx + n, 0, MAP_W - 1);
      if (g.pressed('ArrowUp')) s.cy = clamp(s.cy - n, 0, MAP_H - 1);
      if (g.pressed('ArrowDown')) s.cy = clamp(s.cy + n, 0, MAP_H - 1);
      if (g.pressed('Space')) s.paused = !s.paused;
      if (s.tool === 'none') {
        if (g.pressed('KeyD')) s.tool = 'dig';
        else if (g.pressed('KeyC')) s.tool = 'chop';
        else if (g.pressed('KeyF')) s.tool = 'farm';
        else if (g.pressed('KeyB')) s.tool = 'build';
        else if (g.pressed('Enter') && shopAt(s, s.cx, s.cy)) s.tool = 'orders';
      } else if (s.tool === 'build') {
        for (let i = 0; i < 4; i++) if (g.pressed(`Digit${i + 1}`)) s.shopPick = i;
        if (g.pressed('Enter')) {
          const err = build(s, SHOP_ORDER[s.shopPick]!, s.cx, s.cy);
          if (err) say(s, err);
          else s.tool = 'none';
        }
      } else if (s.tool === 'orders') {
        const shop = shopAt(s, s.cx, s.cy);
        if (!shop) s.tool = 'none';
        else for (let i = 0; i < SHOPS[shop.kind].orders.length; i++) if (g.pressed(`Digit${i + 1}`)) order(s, shop, i);
      } else if (g.pressed('Enter')) {
        if (!s.corner) s.corner = [s.cx, s.cy];
        else {
          const got = mark(s, s.tool as 'dig' | 'chop' | 'farm', s.corner[0], s.corner[1], s.cx, s.cy);
          say(s, got ? `${got} cells marked to ${s.tool}.` : `Nothing there to ${s.tool}.`);
          s.corner = undefined;
        }
      }
    }
    if (s.paused && s.mode === 'play') return;
    acc += dt;
    while (acc >= 0.1) {
      acc -= 0.1;
      if (s.mode === 'attract') autoplay(s);
      step(s);
    }
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
