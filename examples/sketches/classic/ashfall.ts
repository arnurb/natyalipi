import { type Color, Inventory, PauseMenu, Random, type Sketch, type SketchSetup, bannerWidth, dhypot, fieldOfView } from '../../../src';

/**
 * Ashfall: a survival roguelike slice, rebuilt from the Cataclysm: Dark Days
 * Ahead genre. One small town after the end: search furniture for food, water
 * and parts, craft weapons, bandages, torches and barricades, keep hunger and
 * thirst down, and live through three nights of the dead. Injuries land on a
 * body part: a broken arm halves your blows, a broken leg halves your pace.
 *
 * One turn is five minutes. Day runs 06:00 to 20:00; at night you see five
 * cells unless a torch is burning, and more of the dead come in from the edges.
 */

export const MAP_W = 80;
export const MAP_H = 33;
const MAP_Y = 1;
export const TURN_MINUTES = 5;
export const WIN_DAY = 4; // survive until the morning of day 4
const DAY_SIGHT = 15;
const NIGHT_SIGHT = 5;
/** Hit points a barricade adds to a door or window. */
const BOARDS = 25;

export type Tile = '.' | ',' | '#' | '+' | "'" | '"' | 'T' | '=' | 'c' | 'F' | 'd' | 'b' | 'k' | 'X';
/** Furniture you search by walking into it. */
const SEARCHABLE: Partial<Record<Tile, string>> = { c: 'cupboard', F: 'fridge', d: 'dresser', k: 'toolbox', b: 'bed' };
const SOLID = new Set<Tile>(['#', '"', 'T', 'c', 'F', 'd', 'k', '+', 'X']);
const OPAQUE = new Set<Tile>(['#', 'T', '+', 'X']);

export type Item = 'can' | 'chips' | 'water' | 'rag' | 'plank' | 'nail' | 'pipe' | 'knife' | 'hammer' | 'stick' | 'bandage' | 'torch' | 'spear' | 'nailboard';
export const ITEM_NAMES: Record<Item, string> = {
  can: 'canned beans', chips: 'bag of chips', water: 'bottle of water', rag: 'rag', plank: 'plank', nail: 'nail', pipe: 'steel pipe',
  knife: 'kitchen knife', hammer: 'hammer', stick: 'stick', bandage: 'bandage', torch: 'torch', spear: 'spear', nailboard: 'nail board',
};
const LOOT: Record<string, [Item, number][]> = {
  cupboard: [['can', 3], ['chips', 3], ['water', 3], ['knife', 1], ['rag', 2]],
  fridge: [['water', 4], ['can', 2]],
  dresser: [['rag', 4], ['bandage', 1], ['chips', 1]],
  toolbox: [['nail', 4], ['hammer', 2], ['pipe', 2], ['plank', 1]],
  bed: [['rag', 2]],
};

export interface Weapon { id: Item | 'fists'; name: string; dice: [number, number]; bonus: number }
export const WEAPONS: Weapon[] = [
  { id: 'fists', name: 'fists', dice: [1, 3], bonus: 0 },
  { id: 'knife', name: 'kitchen knife', dice: [1, 6], bonus: 0 },
  { id: 'pipe', name: 'steel pipe', dice: [1, 8], bonus: 1 },
  { id: 'nailboard', name: 'nail board', dice: [2, 5], bonus: 0 },
  { id: 'spear', name: 'spear', dice: [2, 6], bonus: 1 },
];

export interface Recipe { id: string; name: string; makes?: Item; needs: Partial<Record<Item, number>>; tool?: Item; turns: number }
export const RECIPES: Recipe[] = [
  { id: 'bandage', name: 'bandage', makes: 'bandage', needs: { rag: 2 }, turns: 2 },
  { id: 'torch', name: 'torch', makes: 'torch', needs: { stick: 1, rag: 1 }, turns: 2 },
  { id: 'spear', name: 'spear', makes: 'spear', needs: { stick: 1, knife: 1 }, turns: 6 },
  { id: 'nailboard', name: 'nail board', makes: 'nailboard', needs: { plank: 1, nail: 3 }, tool: 'hammer', turns: 6 },
  { id: 'barricade', name: 'barricade (next to a door or window)', needs: { plank: 2, nail: 4 }, tool: 'hammer', turns: 8 },
];

export type Part = 'head' | 'torso' | 'larm' | 'rarm' | 'lleg' | 'rleg';
export const PARTS: Part[] = ['head', 'torso', 'larm', 'rarm', 'lleg', 'rleg'];
export const PART_NAMES: Record<Part, string> = { head: 'head', torso: 'torso', larm: 'left arm', rarm: 'right arm', lleg: 'left leg', rleg: 'right leg' };
const PART_MAX: Record<Part, number> = { head: 18, torso: 30, larm: 20, rarm: 20, lleg: 20, rleg: 20 };

interface Kind { ch: string; name: string; hp: number; speed: number; dice: [number, number]; bash: number; color: string; minDay: number }
export const KINDS: Record<string, Kind> = {
  shambler: { ch: 'Z', name: 'shambler', hp: 12, speed: 70, dice: [1, 4], bash: 2, color: '#8fbf6a', minDay: 1 },
  runner: { ch: 'z', name: 'runner', hp: 8, speed: 125, dice: [1, 4], bash: 1, color: '#c6e07a', minDay: 1 },
  brute: { ch: 'M', name: 'bloated brute', hp: 34, speed: 80, dice: [2, 6], bash: 5, color: '#6fa070', minDay: 2 },
};

export interface Zombie { kind: Kind; x: number; y: number; hp: number; energy: number; tx: number; ty: number }

export type Mode = 'attract' | 'play';
export type Phase = 'play' | 'craft' | 'dead' | 'won';

export interface AshState {
  mode: Mode;
  phase: Phase;
  random: Random;
  map: Tile[];
  /** Hit points left on each door, window and barricade cell. */
  hp: Map<number, number>;
  barricaded: Set<number>;
  searched: Set<number>;
  /** A barricade bumped last action: bump it again to take it down. */
  pry: number | undefined;
  seen: Uint8Array<ArrayBuffer>;
  vis: Uint8Array<ArrayBuffer>;
  zombies: Zombie[];
  x: number;
  y: number;
  body: Record<Part, number>;
  hunger: number;
  thirst: number;
  inv: Inventory<Item>;
  wield: Weapon['id'];
  torch: number;
  turn: number;
  kills: number;
  log: string[];
  killer: string;
}

export const tileAt = (s: AshState, x: number, y: number): Tile => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? 'X' : s.map[y * MAP_W + x]!);

export function say(s: AshState, msg: string): void {
  s.log.push(msg);
  if (s.log.length > 40) s.log.shift();
}

/** Minutes since midnight of day 1. */
export const clock = (s: AshState) => 8 * 60 + s.turn * TURN_MINUTES;
export const day = (s: AshState) => 1 + Math.floor(clock(s) / 1440);
export const hour = (s: AshState) => Math.floor((clock(s) % 1440) / 60);
export const isNight = (s: AshState) => hour(s) >= 20 || hour(s) < 6;

// ---- the town ---------------------------------------------------------------

export function newAshfall(mode: Mode, seed = 21): AshState {
  const r = new Random(seed);
  const s: AshState = {
    mode, phase: 'play', random: r, map: new Array<Tile>(MAP_W * MAP_H).fill(','), hp: new Map(), barricaded: new Set(), searched: new Set(), pry: undefined,
    seen: new Uint8Array(MAP_W * MAP_H), vis: new Uint8Array(MAP_W * MAP_H), zombies: [], x: 0, y: 0,
    body: { ...PART_MAX }, hunger: 20, thirst: 20, inv: new Inventory<Item>({ water: 1 }), wield: 'fists', torch: 0, turn: 0, kills: 0, log: [], killer: '',
  };
  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) s.map[y * MAP_W + x] = t;
  };
  // Woods all round, a road cross through the middle.
  for (let i = 0; i < 260; i++) set(r.int(0, MAP_W - 1), r.int(0, MAP_H - 1), 'T');
  for (let x = 0; x < MAP_W; x++) for (let y = 15; y <= 17; y++) set(x, y, '=');
  for (let y = 0; y < MAP_H; y++) for (let x = 38; x <= 41; x++) set(x, y, '=');
  // Houses on lots either side of the roads.
  const lots: [number, number][] = [];
  for (const y0 of [2, 20]) for (let x0 = 2; x0 < MAP_W - 12; x0 += 13) if (x0 + 12 < 37 || x0 > 42) lots.push([x0, y0]);
  for (const [lx, ly] of lots) {
    if (r.next() < 0.15) continue;
    const w = r.int(9, 11);
    const h = r.int(7, 10);
    for (let y = ly - 1; y <= ly + h; y++) for (let x = lx - 1; x <= lx + w; x++) set(x, y, ',');
    for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) set(x, y, x === lx || y === ly || x === lx + w - 1 || y === ly + h - 1 ? '#' : '.');
    // An inner wall splits rooms, with a gap.
    const split = lx + r.int(3, w - 4);
    for (let y = ly + 1; y < ly + h - 1; y++) set(split, y, '#');
    set(split, ly + r.int(1, h - 2), '.');
    // Front door toward the road, windows elsewhere.
    const doorX = lx + r.int(1, w - 2);
    const doorY = ly < 15 ? ly + h - 1 : ly;
    set(doorX, doorY, '+');
    s.hp.set(doorY * MAP_W + doorX, 12);
    for (let k = 0; k < 3; k++) {
      const side = r.int(0, 1);
      const wx = side ? lx + r.int(1, w - 2) : r.pick([lx, lx + w - 1]);
      const wy = side ? r.pick([ly, ly + h - 1]) : ly + r.int(1, h - 2);
      if (tileAt(s, wx, wy) === '#' && !(wx === doorX && wy === doorY)) {
        set(wx, wy, '"');
        s.hp.set(wy * MAP_W + wx, 5);
      }
    }
    // Furniture against the walls.
    const kit: Tile[] = ['c', 'c', 'F', 'd', 'b', r.next() < 0.6 ? 'k' : 'd'];
    for (const f of kit) {
      for (let t = 0; t < 30; t++) {
        const fx = r.int(lx + 1, lx + w - 2);
        const fy = r.int(ly + 1, ly + h - 2);
        const nearWall = ['#', '"'].includes(tileAt(s, fx - 1, fy)) || ['#', '"'].includes(tileAt(s, fx + 1, fy)) || tileAt(s, fx, fy - 1) === '#' || tileAt(s, fx, fy + 1) === '#';
        if (tileAt(s, fx, fy) === '.' && nearWall && fx !== split && Math.abs(fy - doorY) > 1) {
          set(fx, fy, f);
          break;
        }
      }
    }
  }
  s.x = 40;
  s.y = 16;
  for (let i = 0; i < 8; i++) spawnZombie(s, 'edge');
  for (let i = 0; i < 3; i++) spawnZombie(s, 'anywhere');
  updateVision(s);
  say(s, 'Day 1, 08:00. The radio said: hold out three nights, evac at dawn on the fourth.');
  return s;
}

function spawnZombie(s: AshState, where: 'edge' | 'anywhere'): void {
  const r = s.random;
  const pool = Object.values(KINDS).filter((k) => k.minDay <= day(s));
  const kind = r.pick(pool);
  for (let t = 0; t < 60; t++) {
    const edge = r.int(0, 3);
    const x = where === 'edge' ? (edge === 0 ? 0 : edge === 1 ? MAP_W - 1 : r.int(0, MAP_W - 1)) : r.int(0, MAP_W - 1);
    const y = where === 'edge' ? (edge === 2 ? 0 : edge === 3 ? MAP_H - 1 : r.int(0, MAP_H - 1)) : r.int(0, MAP_H - 1);
    if (SOLID.has(tileAt(s, x, y)) || Math.abs(x - s.x) + Math.abs(y - s.y) < 14 || s.zombies.some((z) => z.x === x && z.y === y)) continue;
    s.zombies.push({ kind, x, y, hp: kind.hp, energy: r.int(0, 99), tx: x, ty: y });
    return;
  }
}

export function updateVision(s: AshState): void {
  const radius = isNight(s) ? (s.torch > 0 ? NIGHT_SIGHT + 5 : NIGHT_SIGHT) : DAY_SIGHT;
  fieldOfView((x, y) => OPAQUE.has(tileAt(s, x, y)), s.x + 0.5, s.y + 0.5, radius, MAP_W, MAP_H, 2, s.vis);
  for (let i = 0; i < s.vis.length; i++) if (s.vis[i]) s.seen[i] = 1;
}

export const visible = (s: AshState, x: number, y: number) => s.vis[y * MAP_W + x] === 1;

function roll(r: Random, [n, d]: [number, number]): number {
  let t = 0;
  for (let i = 0; i < n; i++) t += r.int(1, d);
  return t;
}

export const broken = (s: AshState, p: Part) => s.body[p] <= 0;
export const weapon = (s: AshState): Weapon => WEAPONS.find((w) => w.id === s.wield) ?? WEAPONS[0]!;

// ---- actions ----------------------------------------------------------------

export type Act =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'wait' }
  | { type: 'eat' }
  | { type: 'drink' }
  | { type: 'bandage' }
  | { type: 'wield' }
  | { type: 'torch' }
  | { type: 'craft'; recipe: number };

/** Run one action; time passes for the world by however many turns it took. */
export function act(s: AshState, a: Act): void {
  if (s.phase !== 'play' && s.phase !== 'craft') return;
  s.phase = 'play';
  const turns = doAct(s, a);
  for (let i = 0; i < turns && s.phase === 'play'; i++) tick(s);
  updateVision(s);
}

function doAct(s: AshState, a: Act): number {
  const pry = s.pry;
  s.pry = undefined;
  switch (a.type) {
    case 'wait':
      return 1;
    case 'move': {
      const nx = s.x + a.dx;
      const ny = s.y + a.dy;
      const z = s.zombies.find((o) => o.x === nx && o.y === ny);
      if (z) return attack(s, z);
      const t = tileAt(s, nx, ny);
      const k = ny * MAP_W + nx;
      const furniture = SEARCHABLE[t];
      if (furniture && !(s.searched.has(k) && !SOLID.has(t))) return search(s, k, furniture);
      if (t === 'T') {
        if (s.searched.has(k)) return say(s, 'A tree. You took its good branches already.'), 0;
        s.searched.add(k);
        s.inv.add('stick', 1);
        say(s, 'You snap a straight branch off the tree. (stick)');
        return 1;
      }
      if (s.barricaded.has(k)) return unboard(s, k, t === '+' ? 'door' : 'window', pry);
      if (t === '+') {
        s.map[k] = "'";
        say(s, 'You open the door.');
        return 1;
      }
      if (t === '"') return say(s, 'A window. Better to use the door.'), 0;
      if (SOLID.has(t)) return 0;
      s.x = nx;
      s.y = ny;
      return broken(s, 'lleg') || broken(s, 'rleg') ? 2 : 1;
    }
    case 'eat': {
      const food = s.inv.has('can') ? 'can' : s.inv.has('chips') ? 'chips' : undefined;
      if (!food) return say(s, 'You have nothing to eat.'), 0;
      if (s.hunger < 10) return say(s, "You aren't hungry."), 0;
      s.inv.add(food, -1);
      s.hunger = Math.max(0, s.hunger - (food === 'can' ? 45 : 20));
      say(s, `You eat the ${ITEM_NAMES[food]}.`);
      return 2;
    }
    case 'drink':
      if (!s.inv.has('water')) return say(s, 'You have nothing to drink.'), 0;
      if (s.thirst < 10) return say(s, "You aren't thirsty."), 0;
      s.inv.add('water', -1);
      s.thirst = Math.max(0, s.thirst - 50);
      say(s, 'You drink the bottle of water.');
      return 1;
    case 'bandage': {
      if (!s.inv.has('bandage')) return say(s, 'You have no bandages. Craft one from two rags.'), 0;
      const worst = [...PARTS].sort((a, b) => s.body[a] / PART_MAX[a] - s.body[b] / PART_MAX[b])[0]!;
      if (s.body[worst] >= PART_MAX[worst]) return say(s, 'You are not hurt.'), 0;
      s.inv.add('bandage', -1);
      const was = s.body[worst];
      s.body[worst] = Math.min(PART_MAX[worst], Math.max(1, s.body[worst]) + 8);
      say(s, `You bandage your ${PART_NAMES[worst]}${was <= 0 ? ' and splint it' : ''}.`);
      return 3;
    }
    case 'wield': {
      const owned = WEAPONS.filter((w) => w.id === 'fists' || s.inv.has(w.id as Item));
      const i = owned.findIndex((w) => w.id === s.wield);
      s.wield = owned[(i + 1) % owned.length]!.id;
      say(s, `You wield ${s.wield === 'fists' ? 'your fists' : `the ${weapon(s).name}`}.`);
      return 1;
    }
    case 'torch':
      if (s.torch > 0) return say(s, 'Your torch is already burning.'), 0;
      if (!s.inv.has('torch')) return say(s, 'You have no torch. Craft one from a stick and a rag.'), 0;
      s.inv.add('torch', -1);
      s.torch = 36;
      say(s, 'You light a torch. It will burn for three hours.');
      return 1;
    case 'craft':
      return craft(s, a.recipe);
  }
}

function search(s: AshState, k: number, furniture: string): number {
  if (s.searched.has(k)) return say(s, `The ${furniture} is empty.`), 0;
  s.searched.add(k);
  const found: string[] = [];
  for (const [item, odds] of LOOT[furniture]!) {
    if (s.random.int(1, 6) <= odds) {
      const n = item === 'nail' ? s.random.int(3, 8) : 1;
      s.inv.add(item, n);
      found.push(n > 1 ? `${n} ${ITEM_NAMES[item]}s` : ITEM_NAMES[item]);
    }
  }
  if (furniture === 'bed' && s.random.next() < 0.4) {
    s.inv.add('plank', 2);
    found.push('2 planks (from the bed frame)');
  }
  say(s, found.length ? `You search the ${furniture}: ${found.join(', ')}.` : `You search the ${furniture}. Nothing useful.`);
  return 2;
}

export function canCraft(s: AshState, r: Recipe): boolean {
  if (r.tool && !s.inv.has(r.tool)) return false;
  if (!s.inv.canAfford(r.needs)) return false;
  return r.id !== 'barricade' || barricadeSpot(s) !== undefined;
}

function barricadeSpot(s: AshState): number | undefined {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const t = tileAt(s, s.x + dx, s.y + dy);
    const k = (s.y + dy) * MAP_W + s.x + dx;
    // Not a doorway someone is standing in: you, or one of the dead.
    if ((!dx && !dy) || s.zombies.some((z) => z.x === s.x + dx && z.y === s.y + dy)) continue;
    if ((t === '+' || t === '"' || t === "'") && !s.barricaded.has(k)) return k;
  }
  return undefined;
}

function craft(s: AshState, i: number): number {
  const r = RECIPES[i];
  if (!r) return 0;
  if (!canCraft(s, r)) {
    const need = Object.entries(r.needs).map(([k, v]) => `${v} ${ITEM_NAMES[k as Item]}`).join(', ');
    say(s, `To make a ${r.name} you need ${need}${r.tool ? ` and a ${ITEM_NAMES[r.tool]}` : ''}.`);
    return 0;
  }
  s.inv.spend(r.needs);
  if (r.makes) {
    s.inv.add(r.makes, 1);
    if (WEAPONS.some((w) => w.id === r.makes)) s.wield = r.makes;
    say(s, `You make a ${r.name}.`);
  } else {
    const k = barricadeSpot(s)!;
    s.map[k] = s.map[k] === "'" ? '+' : s.map[k]!;
    s.barricaded.add(k);
    s.hp.set(k, (s.hp.get(k) ?? 5) + BOARDS);
    say(s, 'You nail planks across it. That should hold for a while.');
  }
  return r.turns;
}

/** Take a barricade down with a hammer. The first bump only asks, so a slip costs nothing. */
function unboard(s: AshState, k: number, what: string, pry: number | undefined): number {
  if (!s.inv.has('hammer')) return say(s, `The ${what} is boarded up. A hammer would get the planks off.`), 0;
  if (pry !== k) {
    s.pry = k;
    return say(s, `The ${what} is boarded up. Bump it again to pull the planks off.`), 0;
  }
  s.barricaded.delete(k);
  s.hp.set(k, Math.max(1, (s.hp.get(k) ?? 0) - BOARDS));
  s.inv.add('plank', 1);
  say(s, `You pull the planks off the ${what}. One is still good.`);
  return 4;
}

function attack(s: AshState, z: Zombie): number {
  const w = weapon(s);
  let dmg = roll(s.random, w.dice) + w.bonus;
  if (broken(s, 'larm') || broken(s, 'rarm')) dmg = Math.ceil(dmg / 2);
  if (s.random.next() < 0.2) {
    say(s, `You swing at the ${z.kind.name} and miss.`);
    return 1;
  }
  z.hp -= dmg;
  if (z.hp <= 0) {
    s.zombies = s.zombies.filter((o) => o !== z);
    s.kills++;
    say(s, `You put the ${z.kind.name} down.`);
  } else say(s, `You hit the ${z.kind.name} with ${w.id === 'fists' ? 'your fists' : `the ${w.name}`} (${dmg}).`);
  return 1;
}

function hurt(s: AshState, dmg: number, by: string): void {
  // Blows land mostly on arms and torso, sometimes the legs, rarely the head.
  const roll100 = s.random.int(1, 100);
  const part: Part = roll100 <= 8 ? 'head' : roll100 <= 40 ? 'torso' : roll100 <= 55 ? 'larm' : roll100 <= 70 ? 'rarm' : roll100 <= 85 ? 'lleg' : 'rleg';
  const before = s.body[part];
  s.body[part] = Math.max(part === 'head' || part === 'torso' ? 0 : -5, s.body[part] - dmg);
  say(s, `The ${by} hits your ${PART_NAMES[part]} (${dmg}).`);
  if (before > 0 && s.body[part] <= 0 && part !== 'head' && part !== 'torso') say(s, `Your ${PART_NAMES[part]} is broken!`);
  if (s.body.head <= 0 || s.body.torso <= 0) die(s, `a ${by}`);
}

function die(s: AshState, killer: string): void {
  if (s.phase === 'dead') return;
  s.phase = 'dead';
  s.killer = killer;
  say(s, `You die on day ${day(s)}, killed by ${killer}.`);
}

// ---- the world turns --------------------------------------------------------

function tick(s: AshState): void {
  const wasNight = isNight(s);
  s.turn++;
  if (s.turn % 4 === 0) s.hunger++;
  if (s.turn % 3 === 0) s.thirst++;
  if (s.torch > 0 && --s.torch === 0) say(s, 'Your torch gutters out.');
  if ((s.hunger >= 100 || s.thirst >= 100) && s.turn % 6 === 0) {
    s.body.torso -= 2;
    say(s, s.thirst >= 100 ? 'You are dying of thirst.' : 'You are starving.');
    if (s.body.torso <= 0) return die(s, s.thirst >= 100 ? 'thirst' : 'hunger');
  }
  if (s.hunger === 75 && s.turn % 4 === 0) say(s, 'You are hungry. [E] eats.');
  if (s.thirst === 75 && s.turn % 3 === 0) say(s, 'You are thirsty. [Q] drinks.');
  if (!wasNight && isNight(s)) {
    say(s, `Dusk on day ${day(s)}. Shapes move at the edge of town.`);
    for (let i = 0; i < 6 + day(s) * 4; i++) spawnZombie(s, 'edge');
  }
  if (wasNight && !isNight(s)) say(s, `Dawn, day ${day(s)}.`);
  if (day(s) >= WIN_DAY && hour(s) >= 6) {
    s.phase = 'won';
    say(s, 'Rotor noise over the trees at dawn. The evac flight found you.');
    return;
  }
  // Night wanderers trickle in.
  if (isNight(s) && s.random.next() < 0.03) spawnZombie(s, 'edge');
  for (const z of [...s.zombies]) {
    z.energy += z.kind.speed;
    while (z.energy >= 100 && s.phase === 'play') {
      z.energy -= 100;
      zombieTurn(s, z);
    }
  }
}

function zombieTurn(s: AshState, z: Zombie): void {
  const d = Math.max(Math.abs(z.x - s.x), Math.abs(z.y - s.y));
  if (d === 1) {
    // Clumsy grabs: about half of them connect.
    if (s.random.next() < 0.55) return hurt(s, roll(s.random, z.kind.dice), z.kind.name);
    if (visible(s, z.x, z.y) && s.random.next() < 0.5) say(s, `The ${z.kind.name} grabs at you and misses.`);
    return;
  }
  // They see you if you see them, and hear you close by.
  const senses = (visible(s, z.x, z.y) && d < 20) || d <= 4;
  if (senses) {
    z.tx = s.x;
    z.ty = s.y;
  } else if (z.tx === z.x && z.ty === z.y) {
    z.tx = Math.max(0, Math.min(MAP_W - 1, z.x + s.random.int(-6, 6)));
    z.ty = Math.max(0, Math.min(MAP_H - 1, z.y + s.random.int(-3, 3)));
  }
  let best: [number, number] | undefined;
  let bestD = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const x = z.x + dx;
    const y = z.y + dy;
    if (s.zombies.some((o) => o.x === x && o.y === y)) continue;
    const dd = dhypot(x - z.tx, (y - z.ty) * 1.5);
    if (dd < bestD) {
      bestD = dd;
      best = [x, y];
    }
  }
  if (!best) return;
  const [x, y] = best;
  const t = tileAt(s, x, y);
  const k = y * MAP_W + x;
  if (t === '+' || t === '"') {
    // Bash at doors and windows, harder if it can smell you inside.
    const hp = (s.hp.get(k) ?? 5) - z.kind.bash;
    s.hp.set(k, hp);
    if (visible(s, x, y) && s.random.next() < 0.3) say(s, `Something bashes at the ${t === '+' ? 'door' : 'window'}.`);
    if (hp <= 0) {
      s.map[k] = t === '+' ? "'" : '.';
      s.barricaded.delete(k);
      if (visible(s, x, y)) say(s, `The ${t === '+' ? 'door' : 'window'} gives way!`);
    }
    return;
  }
  if (SOLID.has(t) || (x === s.x && y === s.y)) {
    z.tx = z.x;
    z.ty = z.y;
    return;
  }
  z.x = x;
  z.y = y;
}

// ---- attract-mode survivor ---------------------------------------------------

/** Search houses, fight what comes, eat and drink, craft a spear when it can. */
export function botAct(s: AshState): Act {
  const near = s.zombies.find((z) => Math.max(Math.abs(z.x - s.x), Math.abs(z.y - s.y)) === 1);
  if (near) return { type: 'move', dx: near.x - s.x, dy: near.y - s.y };
  if (s.thirst > 60 && s.inv.has('water')) return { type: 'drink' };
  if (s.hunger > 60 && (s.inv.has('can') || s.inv.has('chips'))) return { type: 'eat' };
  if (PARTS.some((p) => s.body[p] < PART_MAX[p] / 2) && s.inv.has('bandage')) return { type: 'bandage' };
  for (let i = 0; i < RECIPES.length - 1; i++) {
    const r = RECIPES[i]!;
    if (r.makes && !s.inv.has(r.makes) && canCraft(s, r) && (r.id !== 'spear' || weapon(s).id !== 'nailboard')) return { type: 'craft', recipe: i };
  }
  const best = [...WEAPONS].reverse().find((w) => w.id === 'fists' || s.inv.has(w.id as Item))!;
  if (best.id !== s.wield) return { type: 'wield' };
  // Walk to the nearest unsearched furniture or tree it has seen, else explore.
  const from = new Int32Array(MAP_W * MAP_H).fill(-1);
  const start = s.y * MAP_W + s.x;
  from[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const k = q[h]!;
    const x = k % MAP_W;
    const y = (k / MAP_W) | 0;
    const t = s.map[k]!;
    const target = k !== start && ((SEARCHABLE[t] && !s.searched.has(k)) || (t === 'T' && !s.searched.has(k) && !s.inv.has('stick')));
    if (target || (k !== start && !s.seen[k] && !SOLID.has(t))) {
      let c = k;
      while (from[c] !== start) c = from[c]!;
      return { type: 'move', dx: (c % MAP_W) - s.x, dy: ((c / MAP_W) | 0) - s.y };
    }
    if (k !== start && (SOLID.has(t) && t !== '+')) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const nk = ny * MAP_W + nx;
      if ((!dx && !dy) || from[nk] !== -1) continue;
      from[nk] = k;
      q.push(nk);
    }
  }
  return { type: 'wait' };
}

// ---- drawing ------------------------------------------------------------------

const TILE_COLOR: Record<Tile, string> = {
  '.': '#8a8070', ',': '#4f7a3a', '#': '#b0a898', '+': '#b07a40', "'": '#b07a40', '"': '#80b0d0', T: '#3f8f3f', '=': '#5a5a5e',
  c: '#c09060', F: '#d0d8e0', d: '#a07850', b: '#a06080', k: '#d0a040', X: '#000000',
};

export function ashView(g: Sketch): (s: AshState, prompts: boolean) => void {
  const cache = new Map<string, Color>();
  const col = (hex: string) => cache.get(hex) ?? (cache.set(hex, g.color(hex as `#${string}`)), cache.get(hex)!);
  const white = g.color('white');
  const dim = g.rgb(110, 110, 120);
  const red = g.rgb(255, 90, 80);
  const amber = g.rgb(255, 196, 90);
  const bg = g.rgb(8, 9, 8);
  const shade = (hex: string, k: number) => {
    const n = parseInt(hex.slice(1), 16);
    return g.rgb(((n >> 16) & 255) * k, ((n >> 8) & 255) * k, (n & 255) * k);
  };
  const remembered = new Map<string, Color>();
  const mem = (hex: string) => remembered.get(hex) ?? (remembered.set(hex, shade(hex, 0.3)), remembered.get(hex)!);
  const nightTint = new Map<string, Color>();
  const night = (hex: string) => nightTint.get(hex) ?? (nightTint.set(hex, shade(hex, 0.6)), nightTint.get(hex)!);

  return (s, prompts) => {
    g.clear(' ', white, bg);
    const dark = isNight(s);
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const k = y * MAP_W + x;
      if (!s.seen[k]) continue;
      const t = s.map[k]!;
      const lit = s.vis[k] === 1;
      const hex = TILE_COLOR[t];
      const ch = t === '=' ? (x % 4 === 0 && y === 16 ? '-' : '.') : t === ',' ? ((x * 7 + y * 3) % 5 === 0 ? '"' : ',') : t;
      const fg = !lit ? mem(hex) : dark ? night(hex) : col(hex);
      g.char(x, y + MAP_Y, ch === '"' && t === ',' ? "'" : ch, s.barricaded.has(k) && lit ? amber : fg);
      if (s.barricaded.has(k) && lit) g.char(x, y + MAP_Y, '%', amber);
    }
    for (const z of s.zombies) if (visible(s, z.x, z.y)) g.char(z.x, z.y + MAP_Y, z.kind.ch, col(z.kind.color));
    g.char(s.x, s.y + MAP_Y, '@', s.phase === 'dead' ? red : s.torch > 0 ? amber : white);

    const h = hour(s);
    const m = (clock(s) % 60).toString().padStart(2, '0');
    g.text(1, 0, `ASHFALL   day ${day(s)}  ${String(h).padStart(2, '0')}:${m}  ${dark ? 'night' : 'day'}${s.torch > 0 ? '  torch' : ''}   kills ${s.kills}`, dim);
    const y0 = MAP_Y + MAP_H + 1;
    g.text(0, y0 - 1, '-'.repeat(g.cols), g.rgb(40, 40, 46));
    let x = 1;
    const partLabel = (p: Part) => `${PART_NAMES[p]} ${s.body[p] <= 0 ? (p === 'head' || p === 'torso' ? 'DEAD' : 'BROKEN') : s.body[p]}`;
    // Three broken limbs or more overrun the row: shorten "left arm" to "l arm".
    const long = PARTS.reduce((n, p) => n + partLabel(p).length + 2, 0) > g.cols;
    for (const p of PARTS) {
      const v = s.body[p];
      const label = long ? partLabel(p).replace('left', 'l').replace('right', 'r') : partLabel(p);
      g.text(x, y0, label, v <= 0 ? red : v < PART_MAX[p] / 2 ? amber : g.rgb(150, 210, 150));
      x += label.length + 2;
    }
    const need = (n: number) => (n >= 100 ? red : n >= 75 ? amber : dim);
    g.text(1, y0 + 1, `hunger ${s.hunger}`, need(s.hunger));
    g.text(13, y0 + 1, `thirst ${s.thirst}`, need(s.thirst));
    g.text(25, y0 + 1, `wielding ${weapon(s).name}`, white);
    const inv = s.inv.items.filter((i) => s.inv.count(i) > 0).map((i) => `${ITEM_NAMES[i]}${s.inv.count(i) > 1 ? ` x${s.inv.count(i)}` : ''}`).join(', ');
    g.text(1, y0 + 2, (inv || 'empty-handed').slice(0, g.cols - 2), g.rgb(170, 170, 180));
    const logs = s.log.slice(-4);
    logs.forEach((l, i) => g.text(1, y0 + 3 + i, l.slice(0, g.cols - 2), i === logs.length - 1 ? white : g.rgb(140, 140, 150)));
    g.text(1, g.rows - 1, 'move/bump: search, fight  E eat  Q drink  A bandage  C craft  W wield  T torch  . wait', dim);

    const center = (yy: number, str: string, fg = white) => g.text(Math.floor((g.cols - str.length) / 2), yy, str, fg, bg);
    if (s.phase === 'craft') {
      center(8, '  CRAFT  (number to make, Esc to close)  ', amber);
      RECIPES.forEach((r, i) => {
        const need = Object.entries(r.needs).map(([k, v]) => `${v} ${ITEM_NAMES[k as Item]}`).join(' + ') + (r.tool ? `, with a ${ITEM_NAMES[r.tool]}` : '');
        center(10 + i * 2, `  [${i + 1}] ${r.name.padEnd(36)} ${need.padEnd(30)}  `, canCraft(s, r) ? white : dim);
      });
    }
    const opts = { ink: 'self', scaleX: 1 };
    if (s.mode === 'attract') {
      g.banner(Math.floor((g.cols - bannerWidth('ASHFALL', opts)) / 2), 8, 'ASHFALL', amber, opts);
      if (prompts) {
        center(15, '  [Space] or [Enter]  start  ');
        center(17, '  scavenge, craft, barricade, and live through three nights  ', dim);
      }
    } else if (s.phase === 'dead' || s.phase === 'won') {
      const t = s.phase === 'dead' ? 'YOU DIED' : 'EVACUATED';
      g.banner(Math.floor((g.cols - bannerWidth(t, opts)) / 2), 8, t, s.phase === 'dead' ? red : amber, opts);
      center(15, s.phase === 'dead' ? `  killed by ${s.killer} on day ${day(s)}, ${s.kills} put down  ` : `  three nights survived, ${s.kills} put down  `);
      if (prompts) center(17, '  [Space] or [Enter]  again  ');
    }
  };
}

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyH: [-1, 0], KeyL: [1, 0], KeyK: [0, -1], KeyJ: [0, 1], KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
  Numpad4: [-1, 0], Numpad6: [1, 0], Numpad8: [0, -1], Numpad2: [0, 1], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};

export const ashfall: SketchSetup = (g) => {
  const keys = [...Object.keys(MOVES), 'KeyE', 'KeyQ', 'KeyA', 'KeyC', 'KeyW', 'KeyT', 'Period', 'Numpad5', 'Space', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
  for (const k of keys) g.input.bind(k, [k]);
  g.input.bind('pause', ['Escape']);
  let s = newAshfall('attract');
  let botClock = 0;
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = ashView(g);
  const fresh = () => newAshfall('play', 21 + Math.floor(g.random.next() * 1e6));

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') s = fresh();
      else if (a === 'title') s = newAshfall('attract');
      return;
    }
    const start = g.pressed('Space') || g.pressed('Enter');
    if (s.mode === 'attract') {
      if (start) return void (s = fresh());
      botClock += dt;
      if (botClock < 0.1) return;
      botClock = 0;
      if (s.phase === 'dead' || s.phase === 'won') s = newAshfall('attract', s.turn + 22);
      else act(s, botAct(s));
      return;
    }
    if (s.phase === 'dead' || s.phase === 'won') {
      if (start) s = fresh();
      return;
    }
    if (s.phase === 'craft') {
      if (g.pressed('pause') || g.pressed('KeyC')) s.phase = 'play';
      for (let i = 0; i < RECIPES.length; i++) if (g.pressed(`Digit${i + 1}`)) act(s, { type: 'craft', recipe: i });
      return;
    }
    if (g.pressed('pause')) return pause.show();
    for (const [k, [dx, dy]] of Object.entries(MOVES)) if (g.pressed(k)) return act(s, { type: 'move', dx, dy });
    if (g.pressed('KeyE')) act(s, { type: 'eat' });
    else if (g.pressed('KeyQ')) act(s, { type: 'drink' });
    else if (g.pressed('KeyA')) act(s, { type: 'bandage' });
    else if (g.pressed('KeyW')) act(s, { type: 'wield' });
    else if (g.pressed('KeyT')) act(s, { type: 'torch' });
    else if (g.pressed('KeyC')) s.phase = 'craft';
    else if (g.pressed('Period') || g.pressed('Numpad5')) act(s, { type: 'wait' });
  };
  g.draw = () => {
    draw(s, true);
    pause.draw(g.buffer);
  };
};
