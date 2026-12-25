import { type Color, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth, clamp, datan2, dcos, dhypot, dsin } from '../../../src';

/**
 * Manifest (id farhaul): space trading and dogfights, rebuilt from the Ascii Sector genre
 * (itself after the privateer and trader games). Fly a ship that is still on
 * loan through a map of sectors: dock at stations to buy low and sell high,
 * take delivery contracts, refit lasers, shields, hull and hold, and fight off
 * pirates in real-time, top-down combat. Pay off the 20,000 credit loan to win.
 *
 * Space is measured in columns; a row counts as two, so speeds look the same
 * in every direction.
 */

export const GOAL = 20000;
/** Fuel is sold by the jump. */
const FUEL_PRICE = 40;
const TANK = 8;
/** A tow's price per sector, or whatever you have left. */
export const TOW_PRICE = 150;
export const COLS = 6;
export const ROWS = 4;
const SECTOR_R = 70; // half-size of a sector, in columns
const DIRS8: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const SHIP_GLYPH = ['>', '\\', 'v', '/', '<', '\\', '^', '/'];
const SHOT_GLYPH = ['-', '\\', '|', '/', '-', '\\', '|', '/'];

export type Good = 'food' | 'ore' | 'machines' | 'medicine' | 'luxuries';
export const GOODS: Good[] = ['food', 'ore', 'machines', 'medicine', 'luxuries'];
export const BASE_PRICE: Record<Good, number> = { food: 40, ore: 70, machines: 220, medicine: 300, luxuries: 520 };

export type StationKind = 'farm' | 'mine' | 'factory' | 'lab' | 'port';
/** What each kind of station sells cheap (< 1) and pays well for (> 1). */
export const PRICE_BIAS: Record<StationKind, Record<Good, number>> = {
  farm: { food: 0.55, ore: 1.2, machines: 1.25, medicine: 1.1, luxuries: 1.1 },
  mine: { food: 1.35, ore: 0.5, machines: 1.2, medicine: 1.2, luxuries: 1.0 },
  factory: { food: 1.15, ore: 1.45, machines: 0.6, medicine: 1.0, luxuries: 0.95 },
  lab: { food: 1.1, ore: 1.0, machines: 1.3, medicine: 0.55, luxuries: 1.2 },
  port: { food: 1.05, ore: 0.95, machines: 1.05, medicine: 1.15, luxuries: 0.7 },
};

export interface Sector {
  name: string;
  station: StationKind | undefined;
  /** 0 safe .. 3 deadly: how many pirates and how tough. */
  danger: number;
  prices: Record<Good, number>;
}

export interface Contract { to: number; reward: number; jumps: number; cargo: string }

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
  hull: number;
  shield: number;
  cooldown: number;
}

export interface Pirate extends Ship { hpMax: number; think: number }
export interface Shot { x: number; y: number; vx: number; vy: number; dir: number; life: number; mine: boolean; dmg: number }
export interface Pod { x: number; y: number; credits: number; good?: Good }
export interface Spark { x: number; y: number; vx: number; vy: number; life: number; ch: string }

export type View = 'space' | 'map' | 'dock';
export type Mode = 'attract' | 'play';

export interface HaulState {
  mode: Mode;
  view: View;
  random: Random;
  sectors: Sector[];
  at: number;
  ship: Ship;
  pirates: Pirate[];
  shots: Shot[];
  pods: Pod[];
  sparks: Spark[];
  credits: number;
  fuel: number;
  cargo: Record<Good, number>;
  hold: number;
  laser: number;
  shieldMax: number;
  hullMax: number;
  contract: Contract | undefined;
  offers: Contract[];
  /** Map cursor and dock menu cursor. */
  cursor: number;
  tab: 0 | 1 | 2;
  row: number;
  log: string[];
  over: 'won' | 'lost' | undefined;
  time: number;
  kills: number;
}

const NAMES = ['Harrow', 'Cinder Reach', 'Lumen', 'Oxbow', 'Tessel', 'Drift', 'Meridian', 'Halfmoon', 'Quarry', 'Saltgate', 'Vesper', 'Kettle', 'Gannet', 'Ironmouth', 'Wicker', 'Pale Shore', 'Anvil', 'Lantern', 'Rook', 'Thistle', 'Ember Deep', 'Nadir', 'Copperfield', 'Far Hollow'];

export function newFarhaul(mode: Mode, seed = 31): HaulState {
  const r = new Random(seed);
  const kinds: StationKind[] = ['farm', 'mine', 'factory', 'lab', 'port'];
  const sectors: Sector[] = NAMES.map((name, i) => {
    const station = r.next() < 0.7 || i === 0 ? kinds[(i * 3 + r.int(0, 4)) % 5] : undefined;
    const danger = i === 0 ? 0 : Math.min(3, Math.floor(r.next() * 2 + (i % COLS) / 2));
    const s: Sector = { name, station, danger, prices: { food: 0, ore: 0, machines: 0, medicine: 0, luxuries: 0 } };
    reprice(s, r);
    return s;
  });
  const s: HaulState = {
    mode, view: 'space', random: r, sectors, at: 0, ship: newShip(0, 20), pirates: [], shots: [], pods: [], sparks: [],
    credits: 1500, fuel: 8, cargo: { food: 0, ore: 0, machines: 0, medicine: 0, luxuries: 0 }, hold: 20, laser: 1, shieldMax: 40, hullMax: 100,
    contract: undefined, offers: [], cursor: 0, tab: 0, row: 0, log: [], over: undefined, time: 0, kills: 0,
  };
  s.ship.shield = s.shieldMax;
  if (mode === 'attract') spawnPirates(s, 3);
  say(s, 'The yard lent you this hauler for 20,000 credits. Pay it off.');
  return s;
}

function newShip(x: number, y: number): Ship {
  return { x, y, vx: 0, vy: 0, dir: 0, hull: 100, shield: 0, cooldown: 0 };
}

function reprice(sec: Sector, r: Random): void {
  for (const g of GOODS) {
    const bias = sec.station ? PRICE_BIAS[sec.station][g] : 1;
    sec.prices[g] = Math.round(BASE_PRICE[g] * bias * r.range(0.9, 1.1));
  }
}

export function say(s: HaulState, msg: string): void {
  s.log.push(msg);
  if (s.log.length > 30) s.log.shift();
}

export const cargoUsed = (s: HaulState) => GOODS.reduce((n, g) => n + s.cargo[g], 0) + (s.contract ? 2 : 0);
export const neighbors = (i: number) => {
  const x = i % COLS;
  const y = Math.floor(i / COLS);
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx!, y + dy!]).filter(([a, b]) => a! >= 0 && b! >= 0 && a! < COLS && b! < ROWS).map(([a, b]) => b! * COLS + a!);
};

function spawnPirates(s: HaulState, n: number): void {
  const d = s.sectors[s.at]!.danger;
  for (let i = 0; i < n; i++) {
    const a = s.random.range(0, Math.PI * 2);
    const hp = 24 + d * 14;
    s.pirates.push({ ...newShip(s.ship.x + dcos(a) * 55, s.ship.y + dsin(a) * 55), hull: hp, hpMax: hp, shield: 0, think: 0, dir: 4 });
  }
}

// ---- flight -------------------------------------------------------------------

export interface Controls { turn: number; thrust: number; fire: boolean }

export type HaulEvent = 'shoot' | 'hit' | 'boom' | 'pickup' | 'hurt' | 'dead';

function fly(sh: Ship, c: Controls, dt: number, accel: number, maxSpeed: number): void {
  if (c.turn) sh.dir = (sh.dir + c.turn + 8) % 8;
  const [dx, dy] = DIRS8[sh.dir]!;
  const len = dhypot(dx, dy * 1);
  if (c.thrust > 0) {
    sh.vx += (dx / len) * accel * dt;
    sh.vy += ((dy / len) * accel * dt);
  } else if (c.thrust < 0) {
    sh.vx *= 1 - 2.5 * dt;
    sh.vy *= 1 - 2.5 * dt;
  }
  const sp = dhypot(sh.vx, sh.vy);
  if (sp > maxSpeed) {
    sh.vx *= maxSpeed / sp;
    sh.vy *= maxSpeed / sp;
  }
  sh.vx *= 1 - 0.15 * dt;
  sh.vy *= 1 - 0.15 * dt;
  sh.x += sh.vx * dt;
  sh.y += sh.vy * dt;
  sh.cooldown = Math.max(0, sh.cooldown - dt);
}

function shoot(s: HaulState, sh: Ship, mine: boolean, dmg: number): void {
  const [dx, dy] = DIRS8[sh.dir]!;
  const len = dhypot(dx, dy);
  s.shots.push({ x: sh.x + (dx / len) * 2, y: sh.y + (dy / len) * 2, vx: sh.vx + (dx / len) * 70, vy: sh.vy + (dy / len) * 70, dir: sh.dir, life: 0.9, mine, dmg });
}

/** Turning a ship one step at a time: is target dir clockwise from dir. */
function steerTo(dir: number, want: number): number {
  const d = (want - dir + 8) % 8;
  return d === 0 ? 0 : d <= 4 ? 1 : -1;
}

function dirTo(dx: number, dy: number): number {
  return ((Math.round(datan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
}

/** Advance real-time flight; only in the space view. */
export function stepSpace(s: HaulState, c: Controls, dt: number): HaulEvent[] {
  const ev: HaulEvent[] = [];
  s.time += dt;
  for (const p of s.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  s.sparks = s.sparks.filter((p) => p.life > 0);
  if (s.over || s.view !== 'space') return ev;
  const sh = s.ship;
  fly(sh, c, dt, 32, 34);
  sh.x = clamp(sh.x, -SECTOR_R, SECTOR_R);
  sh.y = clamp(sh.y, -SECTOR_R, SECTOR_R);
  sh.shield = Math.min(s.shieldMax, sh.shield + 3 * dt);
  if (c.fire && sh.cooldown <= 0) {
    shoot(s, sh, true, 6 + s.laser * 4);
    sh.cooldown = 0.28;
    ev.push('shoot');
  }
  for (const p of s.pirates) {
    // Pirates: turn toward you, close in, fire when lined up.
    p.think -= dt;
    const dx = sh.x - p.x;
    const dy = sh.y - p.y;
    const dist = dhypot(dx, dy);
    const want = dirTo(dx, dy);
    const turn = p.think <= 0 ? steerTo(p.dir, want) : 0;
    if (p.think <= 0) p.think = 0.22;
    fly(p, { turn, thrust: dist > 14 ? 1 : -1, fire: false }, dt, 22, 24 + s.sectors[s.at]!.danger * 2);
    if (p.dir === want && dist < 40 && p.cooldown <= 0) {
      shoot(s, p, false, 5 + s.sectors[s.at]!.danger * 2);
      p.cooldown = 0.8 + s.random.next() * 0.6;
    }
  }
  for (const o of s.shots) {
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.life -= dt;
    if (o.mine) {
      for (const p of s.pirates) {
        if (p.hull > 0 && dhypot(o.x - p.x, (o.y - p.y)) < 2.2) {
          o.life = 0;
          p.hull -= o.dmg;
          sparks(s, o.x, o.y, 4, ['.', '*']);
          ev.push('hit');
          if (p.hull <= 0) {
            s.kills++;
            sparks(s, p.x, p.y, 20, ['*', '#', '+', '.', '\'']);
            // Pirates can stray past the sector edge, where you can't follow: keep the pod inside.
            s.pods.push({ x: clamp(p.x, -SECTOR_R, SECTOR_R), y: clamp(p.y, -SECTOR_R, SECTOR_R), credits: 120 + s.random.int(0, 200) * (1 + s.sectors[s.at]!.danger), good: s.random.next() < 0.5 ? s.random.pick(GOODS) : undefined });
            ev.push('boom');
          }
        }
      }
    } else if (!s.over && dhypot(o.x - sh.x, o.y - sh.y) < 2) {
      o.life = 0;
      const soak = Math.min(sh.shield, o.dmg);
      sh.shield -= soak;
      sh.hull -= o.dmg - soak;
      sparks(s, o.x, o.y, 3, ['.', ':']);
      ev.push('hurt');
      if (sh.hull <= 0) {
        sh.hull = 0;
        sparks(s, sh.x, sh.y, 30, ['*', '#', '%', '.', '\'', '+']);
        if (s.mode === 'play') {
          s.over = 'lost';
          say(s, `Your hauler breaks up over ${s.sectors[s.at]!.name}.`);
        } else {
          sh.hull = s.hullMax;
          sh.x = 0;
          sh.y = 20;
        }
        ev.push('dead');
      }
    }
  }
  s.pirates = s.pirates.filter((p) => p.hull > 0);
  s.shots = s.shots.filter((o) => o.life > 0);
  for (const pod of s.pods) {
    if (dhypot(pod.x - sh.x, pod.y - sh.y) < 3) {
      pod.credits = -pod.credits;
      s.credits += -pod.credits;
      let got = `${-pod.credits} credits`;
      if (pod.good && cargoUsed(s) < s.hold) {
        s.cargo[pod.good]++;
        got += ` and a crate of ${pod.good}`;
      }
      say(s, `Salvage: ${got}.`);
      ev.push('pickup');
    }
  }
  s.pods = s.pods.filter((p) => p.credits > 0);
  if (s.mode === 'attract' && s.pirates.length === 0) spawnPirates(s, 2 + s.random.int(0, 2));
  checkWin(s);
  return ev;
}

function sparks(s: HaulState, x: number, y: number, n: number, chars: string[]): void {
  for (let i = 0; i < n; i++) {
    const a = s.random.range(0, Math.PI * 2);
    const v = s.random.range(4, 18);
    s.sparks.push({ x, y, vx: dcos(a) * v, vy: dsin(a) * v, life: s.random.range(0.3, 0.9), ch: s.random.pick(chars) });
  }
}

function checkWin(s: HaulState): void {
  if (s.mode === 'play' && !s.over && s.credits >= GOAL) {
    s.over = 'won';
    say(s, 'You wire 20,000 credits to the yard. The hauler is yours.');
  }
}

// ---- stations, jumps, market ---------------------------------------------------

/** Close enough and slow enough to dock. */
export function canDock(s: HaulState): boolean {
  const sec = s.sectors[s.at]!;
  return Boolean(sec.station) && dhypot(s.ship.x, s.ship.y) < 6 && dhypot(s.ship.vx, s.ship.vy) < 12 && s.pirates.every((p) => dhypot(p.x - s.ship.x, p.y - s.ship.y) > 25);
}

export function dock(s: HaulState): void {
  if (!canDock(s)) return;
  s.view = 'dock';
  s.tab = 0;
  s.row = 0;
  s.ship.vx = s.ship.vy = 0;
  const sec = s.sectors[s.at]!;
  say(s, `Docked at ${sec.name} ${sec.station}.`);
  if (s.contract && s.contract.to === s.at) {
    s.credits += s.contract.reward;
    say(s, `Contract delivered: ${s.contract.reward} credits.`);
    s.contract = undefined;
  }
  // Fresh contracts to stations two to four jumps away.
  s.offers = [];
  const stations = s.sectors.map((x, i) => (x.station && i !== s.at ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < 3; k++) {
    const to = s.random.pick(stations);
    const jumps = hops(s.at, to);
    s.offers.push({ to, jumps: jumps + 2, reward: 250 + jumps * 220 + s.sectors[to]!.danger * 200, cargo: s.random.pick(['sealed crates', 'a courier pouch', 'cold samples', 'a crated engine', 'mail']) });
  }
  checkWin(s);
}

function hops(a: number, b: number): number {
  return Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));
}

export interface Upgrade { name: string; cost: (s: HaulState) => number; ok: (s: HaulState) => boolean; apply: (s: HaulState) => void }
export const UPGRADES: Upgrade[] = [
  // With an empty tank, no money and nothing to sell, the pad stands you a jump: no one is stuck at a station.
  { name: 'Refuel 1 jump (Shift: 5)', cost: (s) => (s.fuel === 0 && s.credits < FUEL_PRICE && GOODS.every((g) => !s.cargo[g]) ? 0 : FUEL_PRICE), ok: (s) => s.fuel < TANK, apply: (s) => s.fuel++ },
  { name: 'Repair hull', cost: (s) => Math.ceil(s.hullMax - s.ship.hull) * 6, ok: (s) => s.ship.hull < s.hullMax, apply: (s) => (s.ship.hull = s.hullMax) },
  { name: 'Laser upgrade', cost: (s) => 900 * s.laser, ok: (s) => s.laser < 4, apply: (s) => s.laser++ },
  { name: 'Shield generator +20', cost: (s) => 700 + (s.shieldMax - 40) * 30, ok: (s) => s.shieldMax < 120, apply: (s) => (s.shieldMax += 20) },
  { name: 'Hull plating +25', cost: (s) => 600 + (s.hullMax - 100) * 24, ok: (s) => s.hullMax < 200, apply: (s) => ((s.hullMax += 25), (s.ship.hull += 25)) },
  { name: 'Cargo pod +10', cost: (s) => 500 + (s.hold - 20) * 40, ok: (s) => s.hold < 60, apply: (s) => (s.hold += 10) },
];

export function buy(s: HaulState, g: Good, n = 1): boolean {
  const price = s.sectors[s.at]!.prices[g];
  if (s.credits < price * n || cargoUsed(s) + n > s.hold) return false;
  s.credits -= price * n;
  s.cargo[g] += n;
  return true;
}

export function sell(s: HaulState, g: Good, n = 1): boolean {
  if (s.cargo[g] < n) return false;
  s.credits += s.sectors[s.at]!.prices[g] * n;
  s.cargo[g] -= n;
  checkWin(s);
  return true;
}

export function upgrade(s: HaulState, i: number): boolean {
  const u = UPGRADES[i]!;
  if (!u.ok(s) || s.credits < u.cost(s)) return false;
  s.credits -= u.cost(s);
  u.apply(s);
  say(s, `Shipyard: ${u.name.toLowerCase()}.`);
  return true;
}

export function takeContract(s: HaulState, i: number): boolean {
  const c = s.offers[i];
  if (!c || s.contract || cargoUsed(s) + 2 > s.hold) return false;
  s.contract = c;
  s.offers.splice(i, 1);
  say(s, `Contract: carry ${c.cargo} to ${s.sectors[c.to]!.name} within ${c.jumps} jumps.`);
  return true;
}

/** Jump to a neighbouring sector: one fuel, a new arrival point at its edge. */
export function jump(s: HaulState, to: number): boolean {
  if (!neighbors(s.at).includes(to) || s.fuel <= 0) return false;
  const dx = (to % COLS) - (s.at % COLS);
  const dy = Math.floor(to / COLS) - Math.floor(s.at / COLS);
  s.fuel--;
  s.at = to;
  s.view = 'space';
  s.ship = { ...s.ship, x: -dx * (SECTOR_R - 6), y: -dy * (SECTOR_R - 6), vx: 0, vy: 0, dir: dirTo(dx, dy) };
  s.pirates = [];
  s.shots = [];
  s.pods = [];
  const sec = s.sectors[to]!;
  reprice(sec, s.random);
  spendContractJumps(s, 1);
  const n = sec.danger === 0 ? 0 : s.random.int(sec.danger - 1, sec.danger + 1);
  spawnPirates(s, n);
  say(s, `Jumped to ${sec.name}${sec.station ? ` (${sec.station} station)` : ' (empty space)'}${n ? `. ${n} pirate${n > 1 ? 's' : ''} on scope!` : '.'}`);
  if (stranded(s)) say(s, `Out of fuel, and no station here. [T] calls a tow (${towFee(s)} credits).`);
  return true;
}

function spendContractJumps(s: HaulState, n: number): void {
  if (!s.contract) return;
  s.contract.jumps -= n;
  if (s.contract.jumps >= 0) return;
  say(s, `The contract to ${s.sectors[s.contract.to]!.name} lapsed.`);
  s.contract = undefined;
}

/** Out of fuel where none is sold: only a tow gets you out. */
export const stranded = (s: HaulState) => s.fuel <= 0 && !s.sectors[s.at]!.station;

function nearestStation(s: HaulState): number {
  let best = 0; // the first sector always has a station
  s.sectors.forEach((sec, i) => {
    if (sec.station && hops(s.at, i) < hops(s.at, best)) best = i;
  });
  return best;
}

/** What a tow costs from here: never more than you have. */
export const towFee = (s: HaulState) => Math.min(s.credits, TOW_PRICE * hops(s.at, nearestStation(s)));

/** Call a tow to the nearest station. Its sectors count against a contract's jumps, like your own. */
export function tow(s: HaulState): boolean {
  if (s.over || s.view !== 'space' || !stranded(s) || pirateNear(s)) return false;
  const to = nearestStation(s);
  const fee = towFee(s);
  s.credits -= fee;
  const far = hops(s.at, to);
  s.at = to;
  s.ship = { ...s.ship, x: 0, y: 8, vx: 0, vy: 0 };
  s.pirates = [];
  s.shots = [];
  s.pods = [];
  reprice(s.sectors[to]!, s.random);
  spendContractJumps(s, far);
  say(s, `A tug drops you at ${s.sectors[to]!.name} for ${fee} credits.`);
  return true;
}

export const pirateNear = (s: HaulState) => s.pirates.some((p) => dhypot(p.x - s.ship.x, p.y - s.ship.y) < 30);

// ---- attract pilot ------------------------------------------------------------

export function autopilot(s: HaulState): Controls {
  const sh = s.ship;
  const t = s.pirates.slice().sort((a, b) => dhypot(a.x - sh.x, a.y - sh.y) - dhypot(b.x - sh.x, b.y - sh.y))[0];
  if (!t) return { turn: steerTo(sh.dir, dirTo(-sh.x, -sh.y)), thrust: dhypot(sh.x, sh.y) > 10 ? 1 : -1, fire: false };
  const want = dirTo(t.x + t.vx * 0.3 - sh.x, t.y + t.vy * 0.3 - sh.y);
  const dist = dhypot(t.x - sh.x, t.y - sh.y);
  // With eight headings, two ships parked close by can fire past each other for
  // good. So break off toward the middle of the sector for a while, then turn back in.
  if (dist < 18 && s.time % 8 > 5.5) return { turn: Math.floor(s.time * 8) % 2 === 0 ? steerTo(sh.dir, dirTo(-sh.x, -sh.y)) : 0, thrust: 1, fire: sh.dir === want };
  return { turn: Math.floor(s.time * 8) % 2 === 0 ? steerTo(sh.dir, want) : 0, thrust: dist > 18 ? 1 : dist < 10 ? -1 : 0, fire: sh.dir === want && dist < 45 };
}

// ---- drawing ------------------------------------------------------------------

export function haulView(g: Sketch): (s: HaulState, prompts: boolean) => void {
  const white = g.color('white');
  const dim = g.rgb(110, 115, 135);
  const amber = g.rgb(255, 196, 90);
  const cyan = g.rgb(110, 220, 255);
  const red = g.rgb(255, 90, 90);
  const green = g.rgb(140, 230, 140);
  const bg = g.rgb(4, 5, 12);
  const starCols = [g.rgb(60, 60, 90), g.rgb(110, 110, 150), g.rgb(200, 200, 240)];
  const W = g.cols;
  const VIEW_H = 38;
  const stars = Array.from({ length: 120 }, (_, i) => ({ x: (i * 7919) % 300, y: (i * 104729) % 160, b: i % 3 }));

  const space = (s: HaulState) => {
    const sh = s.ship;
    const cx = sh.x - W / 2;
    const cy = sh.y - VIEW_H; // rows are two units tall
    const sx = (x: number) => Math.floor(x - cx);
    const sy = (y: number) => 1 + Math.floor((y - cy) / 2);
    /** Draw only inside the flight view, never over the header or panel. */
    const put = (x: number, y: number, ch: string, fg: Color) => {
      if (y >= 1 && y <= VIEW_H) g.char(x, y, ch, fg);
    };
    for (const st of stars) {
      const k = 0.2 + st.b * 0.25;
      const x = Math.floor(((st.x - cx * k) % 300 + 300) % 300);
      const y = Math.floor(((st.y - cy * k * 0.5) % 160 + 160) % 160);
      if (x < W && y >= 1 && y <= VIEW_H) g.char(x, y, st.b === 2 ? '+' : '.', starCols[st.b]!);
    }
    // Sector edge.
    for (let x = 0; x < W; x++) for (const edge of [-SECTOR_R, SECTOR_R]) {
      const y = sy(edge);
      if (y >= 1 && y <= VIEW_H && (x + Math.floor(cx)) % 3 === 0) g.char(x, y, '.', dim);
    }
    for (let y = 1; y <= VIEW_H; y++) for (const edge of [-SECTOR_R, SECTOR_R]) {
      const x = sx(edge);
      if (x >= 0 && x < W && y % 2 === 0) g.char(x, y, ':', dim);
    }
    const sec = s.sectors[s.at]!;
    if (sec.station) {
      const x = sx(0) - 4;
      const y = sy(0) - 1;
      const art = ['  _|_  ', '[=(O)=]', '  ~|~  '];
      art.forEach((row, i) => {
        if (y + i >= 1 && y + i <= VIEW_H) g.text(x, y + i, row, i === 1 ? amber : g.rgb(180, 160, 120));
      });
      if (canDock(s) && y + 4 <= VIEW_H) g.text(x - 3, y + 4, '[D] dock', green);
    }
    for (const p of s.pods) put(sx(p.x), sy(p.y), 'o', green);
    for (const p of s.pirates) {
      put(sx(p.x), sy(p.y), SHIP_GLYPH[p.dir]!, red);
      if (p.hull < p.hpMax) g.text(sx(p.x) - 1, sy(p.y) - 1, '-'.repeat(Math.max(1, Math.round((p.hull / p.hpMax) * 3))), red);
    }
    for (const o of s.shots) put(sx(o.x), sy(o.y), SHOT_GLYPH[o.dir]!, o.mine ? cyan : red);
    for (const p of s.sparks) put(sx(p.x), sy(p.y), p.ch, amber);
    if (sh.hull > 0) {
      const [dx, dy] = DIRS8[sh.dir]!;
      put(sx(sh.x), sy(sh.y), SHIP_GLYPH[sh.dir]!, white);
      if (Math.hypot(sh.vx, sh.vy) > 4 && Math.floor(s.time * 10) % 2 === 0) put(sx(sh.x - dx * 1.5), sy(sh.y - dy * 2), '.', amber);
    }
    // Radar arrows toward off-screen pirates.
    for (const p of s.pirates) {
      const x = sx(p.x);
      const y = sy(p.y);
      if (x >= 0 && x < W && y >= 1 && y <= VIEW_H) continue;
      g.char(clamp(x, 0, W - 1), clamp(y, 1, VIEW_H), '!', red);
    }
  };

  const map = (s: HaulState) => {
    g.text(2, 2, 'SECTOR MAP   arrows choose a neighbour   Enter jumps (1 fuel)   M or Esc closes', dim);
    const cw = 13;
    const ch = 8;
    s.sectors.forEach((sec, i) => {
      const x = 2 + (i % COLS) * cw;
      const y = 4 + Math.floor(i / COLS) * ch;
      const here = i === s.at;
      const sel = i === s.cursor;
      const near = neighbors(s.at).includes(i);
      const fg = here ? cyan : sel ? amber : near ? white : dim;
      g.text(x, y, sel ? `[${'-'.repeat(cw - 3)}]` : `+${'-'.repeat(cw - 3)}+`, fg);
      g.text(x, y + ch - 2, sel ? `[${'-'.repeat(cw - 3)}]` : `+${'-'.repeat(cw - 3)}+`, fg);
      g.text(x + 1, y + 1, sec.name.slice(0, cw - 3), fg);
      g.text(x + 1, y + 2, sec.station ?? 'empty', sec.station ? amber : dim);
      g.text(x + 1, y + 3, '!'.repeat(sec.danger) || 'safe', sec.danger >= 2 ? red : dim);
      if (here) g.text(x + 1, y + 4, '@ you', cyan);
      if (s.contract?.to === i) g.text(x + 7, y + 4, 'job', green);
    });
  };

  const dockView = (s: HaulState) => {
    const sec = s.sectors[s.at]!;
    g.text(2, 2, `${sec.name.toUpperCase()} ${sec.station!.toUpperCase()} STATION`, amber);
    const tabs = ['[1] market', '[2] shipyard', '[3] contracts'];
    tabs.forEach((t, i) => g.text(2 + i * 16, 4, t, i === s.tab ? white : dim, i === s.tab ? g.rgb(40, 50, 70) : undefined));
    if (s.tab === 0) {
      g.text(4, 6, 'good          price   hold    Left sells, Right buys (Shift: 5)', dim);
      GOODS.forEach((gd, i) => {
        const p = sec.prices[gd];
        const cheap = p < BASE_PRICE[gd] * 0.8;
        const dear = p > BASE_PRICE[gd] * 1.2;
        g.text(2, 8 + i * 2, i === s.row ? '>' : ' ', amber);
        g.text(4, 8 + i * 2, gd.padEnd(12), white);
        g.text(18, 8 + i * 2, String(p).padStart(5), cheap ? green : dear ? amber : white);
        g.text(26, 8 + i * 2, String(s.cargo[gd]).padStart(3), white);
        g.text(32, 8 + i * 2, cheap ? 'cheap here' : dear ? 'pays well here' : '', cheap ? green : amber);
      });
    } else if (s.tab === 1) {
      UPGRADES.forEach((u, i) => {
        const ok = u.ok(s);
        g.text(2, 7 + i * 2, i === s.row ? '>' : ' ', amber);
        g.text(4, 7 + i * 2, u.name.padEnd(26), ok ? white : dim);
        g.text(32, 7 + i * 2, ok ? `${u.cost(s)} cr` : 'maxed', ok ? (s.credits >= u.cost(s) ? green : red) : dim);
      });
      g.text(4, 21, 'Enter buys', dim);
    } else {
      if (s.contract) g.text(4, 7, `Carrying ${s.contract.cargo} to ${s.sectors[s.contract.to]!.name}: ${s.contract.jumps} jumps left, ${s.contract.reward} cr.`, green);
      s.offers.forEach((c, i) => {
        g.text(2, 10 + i * 2, i === s.row ? '>' : ' ', amber);
        g.text(4, 10 + i * 2, `${c.cargo} to ${s.sectors[c.to]!.name}`.padEnd(34), white);
        g.text(40, 10 + i * 2, `${c.reward} cr, ${c.jumps} jumps`, amber);
      });
      g.text(4, 18, s.contract ? 'One contract at a time.' : 'Enter takes a contract (uses 2 hold).', dim);
    }
    g.text(2, 30, 'Up/Down choose   1 2 3 tabs   Esc undocks', dim);
  };

  return (s, prompts) => {
    g.clear(' ', white, bg);
    if (s.view === 'space') space(s);
    else if (s.view === 'map') map(s);
    else dockView(s);
    const sec = s.sectors[s.at]!;
    g.text(1, 0, `MANIFEST   ${sec.name}${sec.station ? ` (${sec.station})` : ''}`, dim);
    const debt = `${s.credits} / ${GOAL} cr`;
    g.text(W - debt.length - 1, 0, debt, s.credits >= GOAL ? green : amber);
    const y0 = 40;
    g.text(0, y0 - 1, '-'.repeat(W), g.rgb(30, 34, 50));
    const bar = (v: number, max: number, n = 10) => `[${'|'.repeat(Math.max(0, Math.round((v / max) * n))).padEnd(n)}]`;
    g.text(1, y0, `hull ${bar(s.ship.hull, s.hullMax)}`, s.ship.hull < s.hullMax * 0.3 ? red : white);
    g.text(19, y0, `shield ${bar(s.ship.shield, s.shieldMax)}`, cyan);
    g.text(39, y0, `fuel ${s.fuel}  laser ${s.laser}  hold ${cargoUsed(s)}/${s.hold}`, white);
    const logs = s.log.slice(-3);
    logs.forEach((l, i) => g.text(1, y0 + 1 + i, l.slice(0, W - 2), i === logs.length - 1 ? white : dim));
    if (s.view === 'space') g.text(1, g.rows - 1, `Left/Right turn  Up thrust  Down brake  Space fire  ${stranded(s) ? `T tow (${towFee(s)} cr)` : 'D dock  M map'}`, dim);

    const center = (y: number, str: string, fg = white) => g.text(Math.floor((W - str.length) / 2), y, str, fg, bg);
    const opts = { ink: 'self', scaleX: 1 };
    if (s.mode === 'attract') {
      g.banner(Math.floor((W - bannerWidth('MANIFEST', opts)) / 2), 8, 'MANIFEST', amber, opts);
      if (prompts) {
        center(15, '  [Enter]  launch  ');
        center(17, '  trade, take contracts, fight pirates, pay off the 20,000 credit loan  ', dim);
      }
    } else if (s.over) {
      const t = s.over === 'won' ? 'PAID OFF' : 'LOST';
      g.banner(Math.floor((W - bannerWidth(t, opts)) / 2), 10, t, s.over === 'won' ? green : red, opts);
      if (prompts) center(18, '  [Enter]  fly again  ');
    }
  };
}

export const farhaul: SketchSetup = (g) => {
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyD', 'KeyM', 'KeyT', 'Digit1', 'Digit2', 'Digit3', 'ShiftLeft', 'ShiftRight']) g.input.bind(k, [k]);
  g.input.bind('pause', ['Escape']);
  let s = newFarhaul('attract');
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = haulView(g);
  const fresh = () => newFarhaul('play', 31 + Math.floor(g.random.next() * 1e6));
  let turnHeld = 0;
  let turnRepeat = 0;

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = fresh();
      else if (a === 'title') s = newFarhaul('attract');
      return;
    }
    if (s.mode === 'attract') {
      if (g.pressed('Enter') || g.pressed('Space')) return void (s = fresh());
      stepSpace(s, autopilot(s), dt);
      return;
    }
    if (s.over) {
      stepSpace(s, { turn: 0, thrust: 0, fire: false }, dt);
      if (g.pressed('Enter')) s = fresh();
      return;
    }
    if (s.view === 'map') {
      const x = s.cursor % COLS;
      const y = Math.floor(s.cursor / COLS);
      const move = (dx: number, dy: number) => {
        const nx = clamp(x + dx, 0, COLS - 1);
        const ny = clamp(y + dy, 0, ROWS - 1);
        s.cursor = ny * COLS + nx;
      };
      if (g.pressed('ArrowLeft')) move(-1, 0);
      if (g.pressed('ArrowRight')) move(1, 0);
      if (g.pressed('ArrowUp')) move(0, -1);
      if (g.pressed('ArrowDown')) move(0, 1);
      if (g.pressed('Enter') && !jump(s, s.cursor)) say(s, s.fuel <= 0 ? 'No fuel.' : 'Jumps go to a neighbouring sector.');
      if (g.pressed('KeyM') || g.pressed('pause')) s.view = 'space';
      return;
    }
    if (s.view === 'dock') {
      if (g.pressed('pause')) {
        s.view = 'space';
        s.ship.y = 8;
        say(s, 'Undocked.');
        return;
      }
      for (const t of [0, 1, 2] as const) if (g.pressed(`Digit${t + 1}`)) {
        s.tab = t;
        s.row = 0;
      }
      const rows = s.tab === 0 ? GOODS.length : s.tab === 1 ? UPGRADES.length : s.offers.length;
      if (g.pressed('ArrowUp')) s.row = (s.row - 1 + rows) % Math.max(1, rows);
      if (g.pressed('ArrowDown')) s.row = (s.row + 1) % Math.max(1, rows);
      const n = g.down('ShiftLeft') || g.down('ShiftRight') ? 5 : 1;
      if (s.tab === 0) {
        const gd = GOODS[s.row]!;
        if (g.pressed('ArrowRight')) for (let i = 0; i < n; i++) buy(s, gd);
        if (g.pressed('ArrowLeft')) for (let i = 0; i < n; i++) sell(s, gd);
      } else if (g.pressed('Enter')) {
        if (s.tab === 1) {
          if (!upgrade(s, s.row)) say(s, 'Not enough credits, or already maxed.');
          else if (s.row === 0) for (let i = 1; i < n; i++) upgrade(s, 0);
        }
        if (s.tab === 2 && !takeContract(s, s.row)) say(s, 'You already have a contract, or no room in the hold.');
      }
      return;
    }
    if (g.pressed('pause')) return pause.show();
    if (g.pressed('KeyM')) {
      if (pirateNear(s)) say(s, 'Pirates too close to plot a jump.');
      else {
        s.view = 'map';
        s.cursor = s.at;
      }
      return;
    }
    if (g.pressed('KeyT') && !tow(s)) say(s, stranded(s) ? 'No tug will come with pirates this close.' : 'Tugs only come for ships out of fuel, away from a station.');
    if (g.pressed('KeyD')) {
      if (canDock(s)) dock(s);
      else say(s, s.sectors[s.at]!.station ? 'Come in slow and close to dock, with no pirates near.' : 'No station in this sector.');
    }
    // Turning steps once per tap, and repeats while held.
    const held = g.down('ArrowLeft') ? -1 : g.down('ArrowRight') ? 1 : 0;
    turnHeld = held ? turnHeld + dt : 0;
    let turn = g.pressed('ArrowLeft') ? -1 : g.pressed('ArrowRight') ? 1 : 0;
    if (!turn && held && turnHeld > 0.2) {
      turnRepeat -= dt;
      if (turnRepeat <= 0) {
        turn = held;
        turnRepeat = 0.09;
      }
    }
    const c: Controls = {
      turn,
      thrust: g.down('ArrowUp') ? 1 : g.down('ArrowDown') ? -1 : 0,
      fire: g.down('Space'),
    };
    for (const e of stepSpace(s, c, dt)) {
      if (e === 'shoot') g.beep({ freq: 1400, to: 700, duration: 0.05, volume: 0.25 });
      else if (e === 'boom') g.beep({ freq: 140, to: 40, duration: 0.4 });
      else if (e === 'hurt') g.beep({ freq: 200, to: 120, duration: 0.08, volume: 0.5 });
      else if (e === 'pickup') g.jingle([660, 880], { duration: 0.06 });
      else if (e === 'dead') g.beep({ freq: 100, to: 25, duration: 1 });
    }
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
