import { type Color, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth, fieldOfView } from '../../../src';

/**
 * Floor Eight (id gatecrawl): a turn-based shooter roguelike, rebuilt from the DRL genre (a
 * fast action shooter retold as a classic top-down roguelike). Eight floors of
 * a breached research base, guns with magazines and three kinds of ammo,
 * monsters that shoot back, traits on each level-up, a warden at the bottom.
 *
 * Rules are plain functions on a plain state object; the sketch only reads
 * keys and draws. Turn order uses energy: everyone gains their speed each
 * tick and acts at 100, so a brute (speed 140) gets seven moves to your five.
 */

export const MAP_W = 80;
export const MAP_H = 34;
const MAP_Y = 1; // screen row of map row 0
export const FLOORS = 8;
const SIGHT = 16;

export type Tile = '#' | '.' | '+' | '/' | '>';
export type AmmoKind = 'bullets' | 'shells' | 'rockets';

export interface Weapon {
  id: string;
  name: string;
  ammo: AmmoKind;
  mag: number;
  dice: [number, number];
  /** Shots per trigger pull. */
  shots: number;
  /** Damage lost per cell of distance (spread falls off). */
  falloff: number;
  /** Explosion radius; 0 for none. */
  blast: number;
  accuracy: number;
}

export const WEAPONS: Record<string, Weapon> = {
  pistol: { id: 'pistol', name: 'service pistol', ammo: 'bullets', mag: 6, dice: [2, 4], shots: 1, falloff: 0, blast: 0, accuracy: 0.8 },
  shotgun: { id: 'shotgun', name: 'pump shotgun', ammo: 'shells', mag: 4, dice: [6, 3], shots: 1, falloff: 1, blast: 0, accuracy: 0.95 },
  chaingun: { id: 'chaingun', name: 'rotary gun', ammo: 'bullets', mag: 32, dice: [1, 6], shots: 4, falloff: 0, blast: 0, accuracy: 0.6 },
  launcher: { id: 'launcher', name: 'rocket tube', ammo: 'rockets', mag: 1, dice: [6, 6], shots: 1, falloff: 0, blast: 2, accuracy: 0.9 },
};
const WEAPON_ORDER = ['pistol', 'shotgun', 'chaingun', 'launcher'];

interface Kind {
  ch: string;
  name: string;
  hp: number;
  speed: number;
  melee: [number, number];
  ranged?: { dice: [number, number]; range: number; chance: number; bolt: string; blast?: number };
  xp: number;
  minFloor: number;
  color: string;
}

export const KINDS: Record<string, Kind> = {
  husk: { ch: 'h', name: 'husk trooper', hp: 7, speed: 100, melee: [1, 4], ranged: { dice: [1, 5], range: 8, chance: 0.45, bolt: '-' }, xp: 4, minFloor: 1, color: '#c8b48c' },
  gunner: { ch: 'g', name: 'husk gunner', hp: 10, speed: 100, melee: [1, 4], ranged: { dice: [3, 3], range: 5, chance: 0.5, bolt: '=' }, xp: 8, minFloor: 2, color: '#8cc864' },
  cinder: { ch: 'c', name: 'cinderling', hp: 11, speed: 110, melee: [1, 6], ranged: { dice: [2, 4], range: 7, chance: 0.35, bolt: '*' }, xp: 10, minFloor: 2, color: '#ff8c3c' },
  wisp: { ch: 'w', name: 'skull wisp', hp: 6, speed: 150, melee: [1, 8], xp: 8, minFloor: 3, color: '#ffe68c' },
  brute: { ch: 'B', name: 'brute', hp: 22, speed: 140, melee: [2, 6], xp: 16, minFloor: 3, color: '#ff78a0' },
  carapace: { ch: 'C', name: 'carapace', hp: 42, speed: 100, melee: [3, 6], ranged: { dice: [3, 4], range: 8, chance: 0.4, bolt: 'o' }, xp: 40, minFloor: 6, color: '#78ff96' },
  warden: { ch: 'W', name: 'gate warden', hp: 130, speed: 100, melee: [4, 6], ranged: { dice: [4, 6], range: 12, chance: 0.5, bolt: '!', blast: 1 }, xp: 200, minFloor: 99, color: '#ff4040' },
};

export interface Monster {
  kind: Kind;
  x: number;
  y: number;
  hp: number;
  energy: number;
  /** Where it last saw you, so it chases round corners. */
  tx: number;
  ty: number;
  alert: boolean;
}

export type ItemType = 'med' | 'armor' | 'weapon' | 'ammo';
export interface Item {
  type: ItemType;
  x: number;
  y: number;
  /** weapon id, ammo kind, armor value */
  what: string;
  amount: number;
}

export interface Trait {
  id: string;
  name: string;
  text: string;
}
export const TRAITS: Trait[] = [
  { id: 'tough', name: 'Tough as nails', text: '+10 max health, heal 10' },
  { id: 'steady', name: 'Steady hands', text: '+8% to hit with every gun' },
  { id: 'quick', name: 'Quick loader', text: 'reloading takes no time' },
  { id: 'slinger', name: 'Pistolero', text: 'pistol rolls one more die' },
  { id: 'hide', name: 'Thick hide', text: '+1 armor against every hit' },
  { id: 'dodge', name: 'Light feet', text: '15% chance to dodge each hit' },
  { id: 'fists', name: 'Bare knuckles', text: 'melee hits twice as hard' },
];

export interface Player {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  armor: number;
  weapons: string[];
  current: string;
  loaded: Record<string, number>;
  ammo: Record<AmmoKind, number>;
  meds: number;
  xp: number;
  level: number;
  traits: Record<string, number>;
  kills: number;
}

export interface Tracer {
  path: [number, number][];
  ch: string;
  color: string;
  /** Cells drawn so far (animated). */
  t: number;
  boom: number;
}

export type Mode = 'attract' | 'play';
export type Phase = 'play' | 'aim' | 'levelup' | 'dead' | 'won';

export interface CrawlState {
  mode: Mode;
  phase: Phase;
  random: Random;
  floor: number;
  map: Tile[];
  seen: Uint8Array<ArrayBuffer>;
  vis: Uint8Array<ArrayBuffer>;
  monsters: Monster[];
  items: Item[];
  player: Player;
  log: string[];
  /** Index into visible monsters while aiming. */
  aimAt: number;
  choices: Trait[];
  tracers: Tracer[];
  turns: number;
  killer: string;
}

export const tileAt = (s: CrawlState, x: number, y: number): Tile => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? '#' : s.map[y * MAP_W + x]!);
const walkable = (t: Tile) => t !== '#' && t !== '+';
const opaque = (t: Tile) => t === '#' || t === '+';

export function newGatecrawl(mode: Mode, seed = 11): CrawlState {
  const s: CrawlState = {
    mode, phase: 'play', random: new Random(seed), floor: 0, map: [], seen: new Uint8Array(MAP_W * MAP_H), vis: new Uint8Array(MAP_W * MAP_H),
    monsters: [], items: [], tracers: [], turns: 0, killer: '', aimAt: 0, choices: [],
    player: {
      x: 0, y: 0, hp: 50, maxHp: 50, armor: 0, weapons: ['pistol'], current: 'pistol', loaded: { pistol: 6 },
      ammo: { bullets: 24, shells: 0, rockets: 0 }, meds: 1, xp: 0, level: 1, traits: {}, kills: 0,
    },
    log: [],
  };
  descend(s);
  say(s, 'The gate breached at 03:12. You go down to close it.');
  return s;
}

export function say(s: CrawlState, msg: string): void {
  s.log.push(msg);
  if (s.log.length > 40) s.log.shift();
}

// ---- level generation -----------------------------------------------------

interface RoomRect { x: number; y: number; w: number; h: number }

function descend(s: CrawlState): void {
  s.floor++;
  const r = s.random;
  s.map = new Array<Tile>(MAP_W * MAP_H).fill('#');
  s.seen.fill(0);
  s.monsters = [];
  s.items = [];
  const rooms: RoomRect[] = [];
  for (let tries = 0; tries < 300 && rooms.length < 11; tries++) {
    const w = r.int(6, 14);
    const h = r.int(4, 8);
    const x = r.int(1, MAP_W - w - 2);
    const y = r.int(1, MAP_H - h - 2);
    if (rooms.some((o) => x < o.x + o.w + 2 && x + w + 2 > o.x && y < o.y + o.h + 2 && y + h + 2 > o.y)) continue;
    rooms.push({ x, y, w, h });
  }
  // Order rooms left to right so corridors make a sensible chain, plus a few loops.
  rooms.sort((a, b) => a.x - b.x);
  const set = (x: number, y: number, t: Tile) => (s.map[y * MAP_W + x] = t);
  for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) set(x, y, '.');
  const center = (o: RoomRect): [number, number] => [o.x + (o.w >> 1), o.y + (o.h >> 1)];
  const dig = (a: RoomRect, b: RoomRect) => {
    let [x, y] = center(a);
    const [tx, ty] = center(b);
    const horizontalFirst = r.next() < 0.5;
    const carve = (cx: number, cy: number) => {
      if (tileAt(s, cx, cy) === '#') {
        // A door where a corridor breaks into a room wall.
        const inRoom = (px: number, py: number) => rooms.some((o) => px >= o.x && px < o.x + o.w && py >= o.y && py < o.y + o.h);
        const nextToRoom = inRoom(cx + 1, cy) || inRoom(cx - 1, cy) || inRoom(cx, cy + 1) || inRoom(cx, cy - 1);
        set(cx, cy, nextToRoom && r.next() < 0.5 ? '+' : '.');
      }
    };
    const stepX = () => { while (x !== tx) { x += Math.sign(tx - x); carve(x, y); } };
    const stepY = () => { while (y !== ty) { y += Math.sign(ty - y); carve(x, y); } };
    if (horizontalFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  };
  for (let i = 1; i < rooms.length; i++) dig(rooms[i - 1]!, rooms[i]!);
  for (let i = 0; i < 2; i++) dig(r.pick(rooms), r.pick(rooms));
  // Doors only make sense between two walls.
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    if (tileAt(s, x, y) !== '+') continue;
    const ew = tileAt(s, x - 1, y) === '#' && tileAt(s, x + 1, y) === '#';
    const ns = tileAt(s, x, y - 1) === '#' && tileAt(s, x, y + 1) === '#';
    if (!ew && !ns) set(x, y, '.');
  }

  const first = rooms[0]!;
  const last = rooms[rooms.length - 1]!;
  [s.player.x, s.player.y] = center(first);
  const free = (o: RoomRect): [number, number] => {
    for (let t = 0; t < 50; t++) {
      const x = r.int(o.x, o.x + o.w - 1);
      const y = r.int(o.y, o.y + o.h - 1);
      if (tileAt(s, x, y) === '.' && !(x === s.player.x && y === s.player.y) && !s.monsters.some((m) => m.x === x && m.y === y) && !s.items.some((i) => i.x === x && i.y === y)) return [x, y];
    }
    return center(o);
  };
  if (s.floor < FLOORS) {
    const [sx, sy] = free(last);
    set(sx, sy, '>');
  }

  const pool = Object.values(KINDS).filter((k) => k.minFloor <= s.floor);
  const count = 4 + Math.floor(s.floor * 1.3);
  for (let i = 0; i < count; i++) {
    const room = rooms[1 + r.int(0, rooms.length - 2)]!;
    const kind = r.pick(pool.slice(Math.max(0, pool.length - 4)));
    const [x, y] = free(room);
    s.monsters.push({ kind, x, y, hp: kind.hp, energy: r.int(0, 99), tx: x, ty: y, alert: false });
  }
  if (s.floor === FLOORS) {
    const [x, y] = free(last);
    const kind = KINDS.warden!;
    s.monsters.push({ kind, x, y, hp: kind.hp, energy: 0, tx: x, ty: y, alert: false });
  }
  const loot = 4 + r.int(0, 3);
  for (let i = 0; i < loot; i++) {
    const room = rooms[r.int(0, rooms.length - 1)]!;
    const [x, y] = free(room);
    const roll = r.next();
    if (roll < 0.3) s.items.push({ type: 'med', x, y, what: 'med', amount: 1 });
    else if (roll < 0.42) s.items.push({ type: 'armor', x, y, what: String(Math.min(3, 1 + Math.floor(s.floor / 3))), amount: 1 });
    else if (roll < 0.58) {
      const options = WEAPON_ORDER.slice(1, Math.min(4, 1 + Math.ceil(s.floor / 2)));
      s.items.push({ type: 'weapon', x, y, what: r.pick(options), amount: 1 });
    } else {
      const kinds: AmmoKind[] = s.floor >= 4 ? ['bullets', 'shells', 'rockets'] : ['bullets', 'shells'];
      const what = r.pick(kinds);
      s.items.push({ type: 'ammo', x, y, what, amount: what === 'rockets' ? 2 : what === 'shells' ? 6 : 16 });
    }
  }
  updateVision(s);
  say(s, s.floor === FLOORS ? 'Floor 8. The gate hums somewhere close. So does something large.' : `You reach floor ${s.floor}.`);
}

export function updateVision(s: CrawlState): void {
  fieldOfView((x, y) => opaque(tileAt(s, x, y)), s.player.x + 0.5, s.player.y + 0.5, SIGHT, MAP_W, MAP_H, 2, s.vis);
  for (let i = 0; i < s.vis.length; i++) if (s.vis[i]) s.seen[i] = 1;
}

export const visible = (s: CrawlState, x: number, y: number) => s.vis[y * MAP_W + x] === 1;

export function visibleMonsters(s: CrawlState): Monster[] {
  const p = s.player;
  return s.monsters.filter((m) => visible(s, m.x, m.y)).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

function roll(r: Random, [n, d]: [number, number]): number {
  let t = 0;
  for (let i = 0; i < n; i++) t += r.int(1, d);
  return t;
}

/** Cells from a to b (Bresenham), not including a. */
export function lineCells(ax: number, ay: number, bx: number, by: number): [number, number][] {
  const out: [number, number][] = [];
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  while (!(x === bx && y === by)) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    out.push([x, y]);
  }
  return out;
}

// ---- player actions -------------------------------------------------------

export type Act =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'fire'; target: Monster }
  | { type: 'reload' }
  | { type: 'wield'; slot: number }
  | { type: 'heal' }
  | { type: 'wait' }
  | { type: 'descend' };

/** Do one player action; if it took time, the monsters get their turns. */
export function act(s: CrawlState, a: Act): void {
  if (s.phase !== 'play' && s.phase !== 'aim') return;
  s.phase = 'play';
  const took = doAct(s, a);
  if (!took) return;
  s.turns++;
  monstersAct(s);
  updateVision(s);
}

function doAct(s: CrawlState, a: Act): boolean {
  const p = s.player;
  switch (a.type) {
    case 'move': {
      const nx = p.x + a.dx;
      const ny = p.y + a.dy;
      const m = s.monsters.find((o) => o.x === nx && o.y === ny);
      if (m) {
        const dmg = roll(s.random, [1, 6]) * (1 + (p.traits.fists ?? 0));
        say(s, `You punch the ${m.kind.name} for ${dmg}.`);
        hurtMonster(s, m, dmg);
        return true;
      }
      const t = tileAt(s, nx, ny);
      if (t === '+') {
        s.map[ny * MAP_W + nx] = '/';
        say(s, 'The door grinds open.');
        return true;
      }
      if (!walkable(t)) return false;
      p.x = nx;
      p.y = ny;
      pickUp(s);
      if (t === '>') say(s, 'Stairs down. [Enter] to descend.');
      return true;
    }
    case 'wait':
      return true;
    case 'descend':
      if (tileAt(s, p.x, p.y) !== '>') {
        say(s, 'There are no stairs here.');
        return false;
      }
      descend(s);
      return false;
    case 'heal':
      if (p.meds <= 0) {
        say(s, 'You have no medkits.');
        return false;
      }
      if (p.hp >= p.maxHp) {
        say(s, 'You are not hurt.');
        return false;
      }
      p.meds--;
      p.hp = Math.min(p.maxHp, p.hp + 20);
      say(s, 'You patch yourself up. (+20)');
      return true;
    case 'wield': {
      const id = WEAPON_ORDER[a.slot];
      if (!id || !p.weapons.includes(id)) {
        say(s, 'You have nothing in that slot.');
        return false;
      }
      if (p.current === id) return false;
      p.current = id;
      say(s, `You ready the ${WEAPONS[id]!.name}.`);
      return true;
    }
    case 'reload': {
      const w = WEAPONS[p.current]!;
      const need = w.mag - (p.loaded[w.id] ?? 0);
      if (need <= 0) {
        say(s, 'Already loaded.');
        return false;
      }
      if (p.ammo[w.ammo] <= 0) {
        say(s, `No ${w.ammo} left.`);
        return false;
      }
      const take = Math.min(need, p.ammo[w.ammo]);
      p.ammo[w.ammo] -= take;
      p.loaded[w.id] = (p.loaded[w.id] ?? 0) + take;
      say(s, `You reload the ${w.name}.`);
      return !(p.traits.quick ?? 0);
    }
    case 'fire':
      return fire(s, a.target);
  }
}

function fire(s: CrawlState, target: Monster): boolean {
  const p = s.player;
  const w = WEAPONS[p.current]!;
  let loaded = p.loaded[w.id] ?? 0;
  if (loaded <= 0) {
    say(s, 'Click. Empty. [R] reloads.');
    return false;
  }
  const shots = Math.min(w.shots, loaded);
  for (let i = 0; i < shots; i++) {
    loaded--;
    const path = lineCells(p.x, p.y, target.x, target.y);
    // The shot stops at the first wall or body in the way.
    let end = path.length;
    let victim: Monster | undefined;
    for (let k = 0; k < path.length; k++) {
      const [x, y] = path[k]!;
      if (opaque(tileAt(s, x, y))) {
        end = k;
        break;
      }
      const m = s.monsters.find((o) => o.x === x && o.y === y && o.hp > 0);
      if (m) {
        victim = m;
        end = k + 1;
        break;
      }
    }
    const d = dist(p.x, p.y, target.x, target.y);
    const chance = Math.min(0.97, w.accuracy - d * 0.025 + 0.08 * (p.traits.steady ?? 0));
    const hit = victim !== undefined && s.random.next() < chance;
    // A miss flies on past the target.
    const shown = hit || !victim ? path.slice(0, end) : extend(s, p.x, p.y, target.x, target.y);
    s.tracers.push({ path: shown, ch: w.blast ? '*' : w.ammo === 'shells' ? ':' : '-', color: w.blast ? '#ff9040' : '#fff08c', t: -i * 3, boom: 0 });
    if (w.blast) {
      const [bx, by] = shown.at(-1) ?? [p.x, p.y];
      explode(s, bx, by, w.blast, roll(s.random, w.dice), 'your own rocket');
      continue;
    }
    if (hit && victim) {
      const dice: [number, number] = [w.dice[0] + (w.id === 'pistol' ? p.traits.slinger ?? 0 : 0), w.dice[1]];
      const dmg = Math.max(1, roll(s.random, dice) - w.falloff * Math.max(0, d - 1));
      say(s, `You hit the ${victim.kind.name} for ${dmg}.`);
      hurtMonster(s, victim, dmg);
    } else say(s, 'You miss.');
  }
  p.loaded[w.id] = loaded;
  return true;
}

/** A missed shot keeps flying until it hits a wall. */
function extend(s: CrawlState, ax: number, ay: number, bx: number, by: number): [number, number][] {
  const dx = bx - ax;
  const dy = by - ay;
  const far = lineCells(ax, ay, ax + dx * 6, ay + dy * 6);
  const out: [number, number][] = [];
  for (const c of far) {
    if (opaque(tileAt(s, c[0], c[1]))) break;
    out.push(c);
    if (out.length > 30) break;
  }
  return out;
}

function explode(s: CrawlState, x: number, y: number, radius: number, dmg: number, source: string): void {
  s.tracers.push({ path: [[x, y]], ch: '#', color: '#ff6020', t: 0, boom: radius });
  for (const m of [...s.monsters]) {
    if (dist(m.x, m.y, x, y) <= radius) {
      const d = Math.max(1, dmg - dist(m.x, m.y, x, y) * 4);
      say(s, `The blast catches the ${m.kind.name} (${d}).`);
      hurtMonster(s, m, d);
    }
  }
  const p = s.player;
  if (dist(p.x, p.y, x, y) <= radius) hurtPlayer(s, Math.max(1, Math.floor(dmg / 2) - dist(p.x, p.y, x, y) * 4), source);
}

function hurtMonster(s: CrawlState, m: Monster, dmg: number): void {
  m.hp -= dmg;
  m.alert = true;
  m.tx = s.player.x;
  m.ty = s.player.y;
  if (m.hp > 0) return;
  s.monsters = s.monsters.filter((o) => o !== m);
  const p = s.player;
  p.kills++;
  p.xp += m.kind.xp;
  say(s, `The ${m.kind.name} goes down.`);
  // Bodies drop what they carried.
  if (s.random.next() < 0.35 && !s.items.some((i) => i.x === m.x && i.y === m.y)) {
    const what: AmmoKind = m.kind.ranged?.bolt === '=' ? 'shells' : 'bullets';
    s.items.push({ type: 'ammo', x: m.x, y: m.y, what, amount: what === 'shells' ? 4 : 10 });
  }
  if (m.kind === KINDS.warden) {
    s.phase = 'won';
    say(s, 'The warden falls across the gate and the hum stops.');
    return;
  }
  if (p.xp >= xpFor(p.level + 1)) {
    p.level++;
    s.choices = pickTraits(s);
    s.phase = 'levelup';
  }
}

export const xpFor = (level: number) => 12 * (level - 1) * level;

function pickTraits(s: CrawlState): Trait[] {
  const pool = TRAITS.filter((t) => (s.player.traits[t.id] ?? 0) < (t.id === 'quick' ? 1 : 3));
  const out: Trait[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(s.random.int(0, pool.length - 1), 1)[0]!);
  return out;
}

export function chooseTrait(s: CrawlState, i: number): void {
  const t = s.choices[i];
  if (!t || s.phase !== 'levelup') return;
  const p = s.player;
  p.traits[t.id] = (p.traits[t.id] ?? 0) + 1;
  if (t.id === 'tough') {
    p.maxHp += 10;
    p.hp = Math.min(p.maxHp, p.hp + 10);
  }
  say(s, `Level ${p.level}: ${t.name}.`);
  s.phase = 'play';
}

function hurtPlayer(s: CrawlState, dmg: number, source: string): void {
  const p = s.player;
  if (s.random.next() < 0.15 * (p.traits.dodge ?? 0)) {
    say(s, `You dodge the ${source}.`);
    return;
  }
  const taken = Math.max(1, dmg - p.armor - (p.traits.hide ?? 0));
  p.hp -= taken;
  if (p.hp <= 0 && s.phase !== 'dead') {
    p.hp = 0;
    s.phase = 'dead';
    s.killer = source;
    say(s, `You die. Killed by ${source} on floor ${s.floor}.`);
  }
}

function pickUp(s: CrawlState): void {
  const p = s.player;
  for (const it of s.items.filter((i) => i.x === p.x && i.y === p.y)) {
    let taken = true;
    if (it.type === 'med') {
      if (p.meds >= 4) {
        say(s, 'A medkit. Your pack is full.');
        taken = false;
      } else {
        p.meds++;
        say(s, `You pick up a medkit. (${p.meds})`);
      }
    } else if (it.type === 'armor') {
      const v = Number(it.what);
      if (v > p.armor) {
        p.armor = v;
        say(s, `You strap on armor plating (armor ${v}).`);
      } else {
        say(s, 'Armor plating, no better than yours.');
        taken = false;
      }
    } else if (it.type === 'weapon') {
      const w = WEAPONS[it.what]!;
      if (!p.weapons.includes(w.id)) {
        p.weapons.push(w.id);
        p.weapons.sort((a, b) => WEAPON_ORDER.indexOf(a) - WEAPON_ORDER.indexOf(b));
        p.loaded[w.id] = w.mag;
        say(s, `You find a ${w.name}! [${WEAPON_ORDER.indexOf(w.id) + 1}] to ready it.`);
      } else {
        p.ammo[w.ammo] += w.mag;
        say(s, `Another ${w.name}: you strip it for ${w.ammo}.`);
      }
    } else {
      p.ammo[it.what as AmmoKind] += it.amount;
      say(s, `You pick up ${it.amount} ${it.what}.`);
    }
    if (taken) s.items = s.items.filter((i) => i !== it);
  }
}

// ---- monsters -------------------------------------------------------------

/** Distances from the player over walkable cells (doors count), for chasing. */
function chaseMap(s: CrawlState): Int16Array {
  const d = new Int16Array(MAP_W * MAP_H).fill(-1);
  const p = s.player;
  const q = [p.y * MAP_W + p.x];
  d[q[0]!] = 0;
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    const x = k % MAP_W;
    const y = (k / MAP_W) | 0;
    if (d[k]! > 40) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nk = (y + dy) * MAP_W + x + dx;
      if (d[nk] !== -1 || tileAt(s, x + dx, y + dy) === '#') continue;
      d[nk] = d[k]! + 1;
      q.push(nk);
    }
  }
  return d;
}

function monstersAct(s: CrawlState): void {
  const p = s.player;
  const chase = chaseMap(s);
  for (const m of [...s.monsters]) {
    if (s.phase === 'dead') return;
    // Asleep, a monster saves up no turns; else a fast one wakes with dozens of moves in hand.
    if (!m.alert && !(visible(s, m.x, m.y) && dist(m.x, m.y, p.x, p.y) <= SIGHT)) continue;
    m.energy += m.kind.speed;
    while (m.energy >= 100 && s.monsters.includes(m) && (s.phase as Phase) !== 'dead') {
      m.energy -= 100;
      const sees = visible(s, m.x, m.y) && dist(m.x, m.y, p.x, p.y) <= SIGHT;
      if (sees) {
        if (!m.alert) m.alert = true;
        m.tx = p.x;
        m.ty = p.y;
      }
      const d = dist(m.x, m.y, p.x, p.y);
      if (d === 1) {
        const dmg = roll(s.random, m.kind.melee);
        say(s, `The ${m.kind.name} hits you for ${dmg}.`);
        hurtPlayer(s, dmg, `a ${m.kind.name}`);
        continue;
      }
      const r = m.kind.ranged;
      if (r && sees && d <= r.range && s.random.next() < r.chance && clearShot(s, m)) {
        const path = lineCells(m.x, m.y, p.x, p.y);
        s.tracers.push({ path, ch: r.bolt, color: m.kind.color, t: 0, boom: 0 });
        if (r.blast) explode(s, p.x, p.y, r.blast, roll(s.random, r.dice), `a ${m.kind.name}`);
        else if (s.random.next() < 0.75 - d * 0.03) {
          const dmg = roll(s.random, r.dice);
          say(s, `The ${m.kind.name} shoots you for ${dmg}.`);
          hurtPlayer(s, dmg, `a ${m.kind.name}`);
        } else say(s, `The ${m.kind.name} misses.`);
        continue;
      }
      stepToward(s, m, chase, sees);
    }
  }
}

function clearShot(s: CrawlState, m: Monster): boolean {
  const path = lineCells(m.x, m.y, s.player.x, s.player.y);
  return path.slice(0, -1).every(([x, y]) => !opaque(tileAt(s, x, y)) && !s.monsters.some((o) => o !== m && o.x === x && o.y === y));
}

function stepToward(s: CrawlState, m: Monster, chase: Int16Array, sees: boolean): void {
  let best: [number, number] | undefined;
  let bestD = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const x = m.x + dx;
    const y = m.y + dy;
    const t = tileAt(s, x, y);
    if (t === '#' || s.monsters.some((o) => o.x === x && o.y === y) || (x === s.player.x && y === s.player.y)) continue;
    const d = sees || chase[y * MAP_W + x]! >= 0 ? chase[y * MAP_W + x]! : dist(x, y, m.tx, m.ty);
    if (d >= 0 && d < bestD) {
      bestD = d;
      best = [x, y];
    }
  }
  if (!best) return;
  const k = best[1] * MAP_W + best[0];
  if (s.map[k] === '+') s.map[k] = '/';
  else [m.x, m.y] = best;
}

// ---- attract-mode player --------------------------------------------------

/** Would stepping on it pick it up. */
function wanted(s: CrawlState, i: Item): boolean {
  if (i.type === 'med') return s.player.meds < 4;
  if (i.type === 'armor') return Number(i.what) > s.player.armor;
  return true;
}

/** A simple bot: shoot what it sees, heal when low, explore, take the stairs. */
export function botAct(s: CrawlState): Act {
  const p = s.player;
  const w = WEAPONS[p.current]!;
  const foes = visibleMonsters(s);
  if (p.hp < p.maxHp * 0.5 && p.meds > 0) return { type: 'heal' };
  const better = [...p.weapons].reverse().find((id) => (p.loaded[id] ?? 0) > 0 || p.ammo[WEAPONS[id]!.ammo] > 0);
  if (better && better !== p.current && foes.length === 0) return { type: 'wield', slot: WEAPON_ORDER.indexOf(better) };
  if (foes.length) {
    if ((p.loaded[w.id] ?? 0) > 0) return { type: 'fire', target: foes[0]! };
    if (p.ammo[w.ammo] > 0) return { type: 'reload' };
    if (better && better !== p.current) return { type: 'wield', slot: WEAPON_ORDER.indexOf(better) };
  }
  if ((p.loaded[w.id] ?? 0) < w.mag && p.ammo[w.ammo] > 0) return { type: 'reload' };
  if (tileAt(s, p.x, p.y) === '>') return { type: 'descend' };
  // Walk toward the nearest item, unexplored floor or the stairs.
  const goal = (x: number, y: number) => {
    const k = y * MAP_W + x;
    if (s.items.some((i) => i.x === x && i.y === y && wanted(s, i))) return true;
    if (s.map[k] === '>' && s.seen[k]) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (y + dy!) * MAP_W + x + dx!;
      if (s.seen[k] && !s.seen[n] && tileAt(s, x + dx!, y + dy!) !== '#') return true;
    }
    return false;
  };
  const from = new Int32Array(MAP_W * MAP_H).fill(-1);
  const start = p.y * MAP_W + p.x;
  from[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    const x = k % MAP_W;
    const y = (k / MAP_W) | 0;
    if (k !== start && goal(x, y)) {
      let c = k;
      while (from[c] !== start) c = from[c]!;
      return { type: 'move', dx: (c % MAP_W) - p.x, dy: ((c / MAP_W) | 0) - p.y };
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nk = (y + dy) * MAP_W + x + dx;
      if ((!dx && !dy) || from[nk] !== -1 || tileAt(s, x + dx, y + dy) === '#' || !s.seen[nk]) continue;
      from[nk] = k;
      q.push(nk);
    }
  }
  return { type: 'wait' };
}

// ---- drawing --------------------------------------------------------------

const ITEM_GLYPH: Record<ItemType, string> = { med: '!', armor: '[', weapon: '}', ammo: '=' };
const AMMO_COLOR: Record<AmmoKind, string> = { bullets: '#f0d070', shells: '#ff9a50', rockets: '#ff5050' };

export function crawlView(g: Sketch): (s: CrawlState, prompts: boolean) => void {
  const wallLit = g.rgb(150, 140, 125);
  const wallSeen = g.rgb(60, 56, 52);
  const floorLit = g.rgb(95, 90, 80);
  const floorSeen = g.rgb(38, 36, 34);
  const door = g.rgb(190, 130, 70);
  const stairs = g.rgb(255, 255, 255);
  const white = g.color('white');
  const dim = g.rgb(120, 120, 130);
  const hp = g.rgb(255, 90, 90);
  const accent = g.rgb(255, 200, 90);
  const bg = g.rgb(8, 7, 7);
  const cache = new Map<string, Color>();
  const col = (hex: string) => cache.get(hex) ?? (cache.set(hex, g.color(hex as `#${string}`)), cache.get(hex)!);

  return (s, prompts) => {
    g.clear(' ', white, bg);
    const p = s.player;
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const k = y * MAP_W + x;
      if (!s.seen[k]) continue;
      const lit = s.vis[k] === 1;
      const t = s.map[k]!;
      const fg = t === '#' ? (lit ? wallLit : wallSeen) : t === '+' || t === '/' ? (lit ? door : wallSeen) : t === '>' ? (lit ? stairs : dim) : lit ? floorLit : floorSeen;
      g.char(x, y + MAP_Y, t === '.' && !lit ? '.' : t, fg);
    }
    for (const it of s.items) {
      if (!s.seen[it.y * MAP_W + it.x]) continue;
      const c = it.type === 'ammo' ? AMMO_COLOR[it.what as AmmoKind] : it.type === 'med' ? '#ff6060' : it.type === 'armor' ? '#60a0ff' : '#c0c0ff';
      g.char(it.x, it.y + MAP_Y, ITEM_GLYPH[it.type], visible(s, it.x, it.y) ? col(c) : dim);
    }
    const foes = visibleMonsters(s);
    for (const m of foes) g.char(m.x, m.y + MAP_Y, m.kind.ch, col(m.kind.color));
    g.char(p.x, p.y + MAP_Y, '@', s.phase === 'dead' ? hp : white);
    for (const t of s.tracers) {
      if (t.boom) {
        const r = Math.min(t.boom, Math.floor(t.t / 2));
        const [cx, cy] = t.path[0]!;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) g.char(cx + dx, cy + dy + MAP_Y, '#%*'[(dx + dy + 3) % 3]!, col(t.color));
        continue;
      }
      const i = Math.floor(t.t);
      if (i >= 0 && i < t.path.length) {
        const [x, y] = t.path[i]!;
        g.char(x, y + MAP_Y, t.ch, col(t.color));
      }
    }
    if (s.phase === 'aim' && foes.length) {
      const m = foes[s.aimAt % foes.length]!;
      for (const [x, y] of lineCells(p.x, p.y, m.x, m.y).slice(0, -1)) g.char(x, y + MAP_Y, '.', accent);
      g.char(m.x - 1, m.y + MAP_Y, '[', accent);
      g.char(m.x + 1, m.y + MAP_Y, ']', accent);
    }

    // Header and status.
    g.text(1, 0, `FLOOR EIGHT   floor ${s.floor}/${FLOORS}   turn ${s.turns}   kills ${p.kills}`, dim);
    const y0 = MAP_Y + MAP_H + 1;
    g.text(0, y0 - 1, '-'.repeat(g.cols), g.rgb(40, 40, 46));
    const bar = Math.round((p.hp / p.maxHp) * 10);
    g.text(1, y0, `HP ${String(p.hp).padStart(3)}/${p.maxHp} `, hp);
    g.text(13, y0, `[${'|'.repeat(bar)}${' '.repeat(10 - bar)}]`, hp);
    g.text(27, y0, `armor ${p.armor}  medkits ${p.meds}  level ${p.level} (${p.xp}/${xpFor(p.level + 1)} xp)`, white);
    let x = 1;
    WEAPON_ORDER.forEach((id, i) => {
      if (!p.weapons.includes(id)) return;
      const w = WEAPONS[id]!;
      const label = `${i + 1} ${w.name} ${p.loaded[id] ?? 0}/${w.mag}`;
      g.text(x, y0 + 1, label, id === p.current ? accent : dim);
      x += label.length + 3;
    });
    g.text(1, y0 + 2, `bullets ${p.ammo.bullets}   shells ${p.ammo.shells}   rockets ${p.ammo.rockets}`, dim);
    const logs = s.log.slice(-4);
    logs.forEach((l, i) => g.text(1, y0 + 3 + i, l.slice(0, g.cols - 2), i === logs.length - 1 ? white : g.rgb(150, 150, 160)));
    g.text(1, g.rows - 1, 'arrows/hjkl/yubn move  F fire  Tab target  R reload  1-4 guns  Q medkit  Enter down', dim);

    const center = (yy: number, str: string, fg = white) => g.text(Math.floor((g.cols - str.length) / 2), yy, str, fg, bg);
    if (s.phase === 'levelup') {
      center(10, `  LEVEL ${p.level}: choose a trait  `, accent);
      s.choices.forEach((t, i) => center(12 + i * 2, `  [${i + 1}] ${t.name.padEnd(16)} ${t.text.padEnd(30)}  `));
    }
    if (s.mode === 'attract') {
      const title = 'FLOOR EIGHT';
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((g.cols - bannerWidth(title, opts)) / 2), 8, title, hp, opts);
      if (prompts) {
        center(15, '  [Space] or [Enter]  descend  ');
        center(17, '  eight floors, four guns, one gate  ', dim);
      }
    } else if (s.phase === 'dead' || s.phase === 'won') {
      const t = s.phase === 'dead' ? 'YOU DIED' : 'GATE SEALED';
      const opts = { ink: 'self', scaleX: 1 };
      g.banner(Math.floor((g.cols - bannerWidth(t, opts)) / 2), 8, t, s.phase === 'dead' ? hp : accent, opts);
      center(15, s.phase === 'dead' ? `  killed by ${s.killer} on floor ${s.floor}, level ${p.level}, ${p.kills} kills  ` : `  ${p.kills} kills in ${s.turns} turns, level ${p.level}  `);
      if (prompts) center(17, '  [Space] or [Enter]  try again  ');
    }
  };
}

// ---- the sketch -----------------------------------------------------------

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyH: [-1, 0], KeyL: [1, 0], KeyK: [0, -1], KeyJ: [0, 1], KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
  Numpad4: [-1, 0], Numpad6: [1, 0], Numpad8: [0, -1], Numpad2: [0, 1], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};

export const gatecrawl: SketchSetup = (g) => {
  const keys = [...Object.keys(MOVES), 'KeyF', 'Space', 'Tab', 'KeyR', 'KeyQ', 'Enter', 'Period', 'Numpad5', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Escape'];
  for (const k of keys) g.input.bind(k, [k]);
  g.input.bind('pause', ['Escape']);
  let s = newGatecrawl('attract');
  let botClock = 0;
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = crawlView(g);

  g.update = (dt) => {
    for (const t of s.tracers) t.t += dt * 60;
    s.tracers = s.tracers.filter((t) => (t.boom ? t.t < t.boom * 2 + 8 : t.t < t.path.length));
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = newGatecrawl('play', 11 + Math.floor(g.random.next() * 1e6));
      else if (a === 'title') s = newGatecrawl('attract');
      return;
    }
    const start = g.pressed('Space') || g.pressed('Enter');
    if (s.mode === 'attract') {
      if (start) return void (s = newGatecrawl('play', 11 + Math.floor(g.random.next() * 1e6)));
      botClock += dt;
      if (s.tracers.length || botClock < 0.12) return;
      botClock = 0;
      if (s.phase === 'levelup') chooseTrait(s, 0);
      else if (s.phase === 'dead' || s.phase === 'won') s = newGatecrawl('attract', s.turns + 12);
      else act(s, botAct(s));
      return;
    }
    if (s.phase === 'dead' || s.phase === 'won') {
      if (start) s = newGatecrawl('play', 11 + Math.floor(g.random.next() * 1e6));
      return;
    }
    if (s.tracers.length) return; // let shots fly before the next turn
    if (s.phase === 'levelup') {
      for (let i = 0; i < 3; i++) if (g.pressed(`Digit${i + 1}`)) chooseTrait(s, i);
      return;
    }
    if (s.phase === 'aim') {
      const foes = visibleMonsters(s);
      if (g.pressed('Escape')) s.phase = 'play';
      else if (g.pressed('Tab') || g.pressed('KeyN')) s.aimAt = (s.aimAt + 1) % Math.max(1, foes.length);
      else if ((g.pressed('KeyF') || g.pressed('Space') || g.pressed('Enter')) && foes.length) act(s, { type: 'fire', target: foes[s.aimAt % foes.length]! });
      return;
    }
    if (g.pressed('pause')) return pause.show();
    for (const [k, [dx, dy]] of Object.entries(MOVES)) if (g.pressed(k)) return act(s, { type: 'move', dx, dy });
    if (g.pressed('KeyF') || g.pressed('Space') || g.pressed('Tab')) {
      if (visibleMonsters(s).length === 0) say(s, 'Nothing in sight to shoot.');
      else {
        s.phase = 'aim';
        s.aimAt = 0;
      }
      return;
    }
    if (g.pressed('KeyR')) return act(s, { type: 'reload' });
    if (g.pressed('KeyQ')) return act(s, { type: 'heal' });
    for (let i = 0; i < 4; i++) if (g.pressed(`Digit${i + 1}`)) return act(s, { type: 'wield', slot: i });
    if (g.pressed('Period') || g.pressed('Numpad5')) {
      if (g.input.typed === '>') return act(s, { type: 'descend' });
      return act(s, { type: 'wait' });
    }
    if (g.pressed('Enter')) return act(s, { type: 'descend' });
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
