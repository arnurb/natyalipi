import { copyState } from '../../../src';
import { type Act as AshAct, type AshState, PARTS, act as ashAct, ashView, botAct as ashBot, broken, day, isNight, newAshfall } from '../../sketches/classic/ashfall';
import { type Controls, type CraterState, LEGS, autopilot, craterView, newCraterline, stepCraterline } from '../../sketches/classic/craterline';
import { type Command, DAY, type HoltState, OPENING, command, day as holtDay, decisions, holtView, newDeepholt, step as holtStep, wealth } from '../../sketches/classic/deepholt';
import { type Act as CrawlAct, type CrawlState, WEAPONS, act as crawlAct, botAct as crawlBot, chooseTrait, crawlView, newGatecrawl } from '../../sketches/classic/gatecrawl';
import { type MenuState, type MereState, WALKTHROUGH, act as mereAct, keysFor, menuKey, mereView, newMenu, newMere, pack, room } from '../../sketches/classic/hollowmere';
import { type WakeState, lightwakeView, newLightwake, stepLightwake } from '../../sketches/classic/lightwake';
import { type Watchable, fellBelow, rose } from './entry';

const DT = 1 / 60;
const TEN_MINUTES = 60 * 60 * 10;
const WAYS: Record<string, string> = { '0,-1': 'north', '0,1': 'south', '1,0': 'east', '-1,0': 'west', '1,-1': 'north-east', '-1,-1': 'north-west', '1,1': 'south-east', '-1,1': 'south-west' };
const way = (dx: number, dy: number) => WAYS[`${dx},${dy}`] ?? 'nowhere';

// ---- Sea of Rains ----------------------------------------------------------------

export const craterline: Watchable<CraterState, Controls> = {
  seed: 7,
  maxSteps: TEN_MINUTES,
  game: {
    id: 'craterline',
    title: 'Sea of Rains',
    stepsPerSecond: 60,
    create: (seed) => newCraterline('play', seed),
    step(s, c) {
      const out: string[] = [];
      for (const e of stepCraterline(s, c, DT)) {
        if (e === 'crash') out.push('crash');
        else if (e === 'checkpoint') out.push(`point ${String.fromCharCode(65 + s.leg)}`);
        else if (e === 'life') out.push('extra life');
      }
      return out;
    },
    ending: (s) => (s.phase === 'done' ? 'course complete' : s.phase === 'over' ? `out of buggies at point ${String.fromCharCode(65 + s.leg)}` : undefined),
    stats: (s) => ({ score: s.score, lives: s.lives, leg: Math.min(s.leg, LEGS) }),
    digest: (s) => [s.random.state, s.score, s.x, s.y, s.saucers.length, s.bombs.length],
    describe: (_s, c) => [c.throttle < 0 ? 'slow' : c.throttle > 0 ? 'fast' : 'cruise', c.jump && 'jump', c.fire && 'fire'].filter(Boolean).join(' + '),
  },
  bots: [{ id: 'driver', name: 'Built-in driver', start: () => autopilot }],
  view(g) {
    const draw = craterView(g);
    return { draw: (s) => draw(s, false) };
  },
};

// ---- Trace -------------------------------------------------------------------------

export const lightwake: Watchable<WakeState, null> = {
  seed: 3,
  maxSteps: TEN_MINUTES,
  game: {
    id: 'lightwake',
    title: 'Trace',
    stepsPerSecond: 60,
    create(seed) {
      // A timed match with the person's seat given to a fourth bot.
      const s = newLightwake('one', seed);
      Object.assign(s.riders[0]!, { player: undefined, name: 'CYAN' });
      return s;
    },
    step(s) {
      const alive = s.riders.map((r) => r.alive);
      const kills = s.riders.map((r) => r.kills);
      stepLightwake(s, DT);
      const down = s.riders.filter((r, i) => alive[i] && !r.alive).map((r) => r.name);
      if (!down.length) return;
      const by = s.riders.filter((r, i) => r.kills > kills[i]!).map((r) => r.name);
      if (down.length > 1 && by.length > 1) return [`${down.join(' and ')} hit each other`];
      return [`${down.join(' and ')} down${by.length ? `, on ${by.join(' and ')}'s wall` : ''}`];
    },
    ending: (s) => (s.over ? `${[...s.riders].sort((a, b) => b.score - a.score)[0]!.name} wins` : undefined),
    stats: (s) => Object.fromEntries(s.riders.map((r) => [r.name.toLowerCase(), r.score])),
    digest: (s) => [s.random.state, ...s.riders.flatMap((r) => [r.x, r.y, r.score])],
    describe: () => 'every rider steers itself',
  },
  bots: [{ id: 'riders', name: 'Four built-in riders', start: () => () => null }],
  view(g) {
    const draw = lightwakeView(g);
    return { draw: (s) => draw(s, false) };
  },
};

// ---- Floor Eight ---------------------------------------------------------------------

/** What a Floor Eight bot returns: the game's own Act, or a trait pick on level-up. */
export type CrawlMove = CrawlAct | { type: 'trait'; pick: number };
/** The same, with the target named by its place in the monster list. */
type CrawlRecord = Exclude<CrawlMove, { type: 'fire' }> | { type: 'fire'; target: number };

export const gatecrawl: Watchable<CrawlState, CrawlRecord, CrawlMove> = {
  seed: 11,
  maxSteps: 20_000,
  game: {
    id: 'gatecrawl',
    title: 'Floor Eight',
    stepsPerSecond: 8,
    create: (seed) => newGatecrawl('play', seed),
    encode: (s, a) => (a.type === 'fire' ? { type: 'fire', target: s.monsters.indexOf(a.target) } : a),
    step(s, a) {
      const { floor } = s;
      const { hp, level, maxHp, weapons } = s.player;
      const guns = weapons.length;
      s.tracers.length = 0;
      if (a.type === 'trait') chooseTrait(s, a.pick);
      else if (a.type === 'fire') {
        const target = s.monsters[a.target];
        if (!target) throw new Error('no such monster');
        crawlAct(s, { type: 'fire', target });
      } else crawlAct(s, a);
      const p = s.player;
      const out: string[] = [];
      if (s.floor > floor) out.push(`floor ${s.floor}`);
      if (p.level > level) out.push(`level ${p.level}`);
      if (p.weapons.length > guns) out.push('new gun');
      if (fellBelow(0.3, hp / maxHp, p.hp / p.maxHp) && p.hp > 0) out.push('health under 30%');
      return out;
    },
    ending: (s) => (s.phase === 'won' ? 'gate sealed' : s.phase === 'dead' ? `killed by ${s.killer} on floor ${s.floor}` : undefined),
    stats: (s) => ({ hp: s.player.hp, floor: s.floor, kills: s.player.kills, level: s.player.level }),
    digest: (s) => [s.random.state, s.floor, s.turns, s.player.x, s.player.y, s.player.hp, s.monsters.length],
    describe(s, a) {
      switch (a.type) {
        case 'move':
          return `go ${way(a.dx, a.dy)}`;
        case 'fire':
          return `fire at the ${s.monsters[a.target]?.kind.name ?? 'dark'}`;
        case 'wield':
          return `ready the ${Object.values(WEAPONS)[a.slot]?.name ?? 'gun'}`;
        case 'trait':
          return `take ${s.choices[a.pick]?.name ?? 'a trait'}`;
        default:
          return { reload: 'reload', heal: 'use a medkit', wait: 'wait', descend: 'take the stairs' }[a.type];
      }
    },
  },
  bots: [{ id: 'attract', name: 'Title-screen bot', start: () => (s) => (s.phase === 'levelup' ? { type: 'trait', pick: 0 } : crawlBot(s)) }],
  view(g) {
    const draw = crawlView(g);
    return {
      draw: (s) => draw(s, false),
      animate(s, dt) {
        for (const t of s.tracers) t.t += dt * 60;
        s.tracers = s.tracers.filter((t) => (t.boom ? t.t < t.boom * 2 + 8 : t.t < t.path.length));
        return s.tracers.length > 0;
      },
    };
  },
};

// ---- Ashfall ---------------------------------------------------------------------------

export const ashfall: Watchable<AshState, AshAct> = {
  seed: 21,
  maxSteps: 10_000,
  game: {
    id: 'ashfall',
    title: 'Ashfall',
    stepsPerSecond: 8,
    create: (seed) => newAshfall('play', seed),
    step(s, a) {
      const night = isNight(s);
      const { kills } = s;
      const hurt = PARTS.filter((p) => broken(s, p));
      ashAct(s, a);
      const out: string[] = [];
      if (isNight(s) !== night) out.push(night ? `dawn, day ${day(s)}` : `dusk, day ${day(s)}`);
      if (rose(kills, s.kills) && s.kills % 5 === 0) out.push(`${s.kills} put down`);
      if (PARTS.some((p) => broken(s, p) && !hurt.includes(p)) && s.phase !== 'dead') out.push('a limb is broken');
      return out;
    },
    ending: (s) => (s.phase === 'won' ? 'evacuated' : s.phase === 'dead' ? `killed by ${s.killer} on day ${day(s)}` : undefined),
    stats: (s) => ({ torso: s.body.torso, head: s.body.head, hunger: s.hunger, thirst: s.thirst, kills: s.kills }),
    digest: (s) => [s.random.state, s.turn, s.x, s.y, s.kills, s.hunger, s.thirst, ...PARTS.map((p) => s.body[p])],
    describe: (_s, a) => (a.type === 'move' ? `go ${way(a.dx, a.dy)}` : a.type === 'craft' ? `craft recipe ${a.recipe + 1}` : a.type),
  },
  bots: [{ id: 'attract', name: 'Title-screen survivor', start: () => ashBot }],
  view(g) {
    const draw = ashView(g);
    return { draw: (s) => draw(s, false) };
  },
};

// ---- Delve -------------------------------------------------------------------------------

/** A command takes no game time; 'tick' lets a tenth of a second pass. */
type HoltAction = Command | { do: 'tick' };
const TICK: HoltAction = { do: 'tick' };

export const deepholt: Watchable<HoltState, HoltAction> = {
  seed: 41,
  maxSteps: DAY * 12,
  game: {
    id: 'deepholt',
    title: 'Delve',
    stepsPerSecond: 10,
    create: (seed) => newDeepholt('play', seed),
    copy: copyState,
    step(s, a) {
      const alive = s.dwarves.filter((d) => d.alive).length;
      const raiders = s.raiders.length;
      const today = holtDay(s);
      if (a.do === 'tick') holtStep(s);
      else {
        const shops = s.shops.length;
        command(s, a);
        return s.shops.length > shops ? [`${s.shops.at(-1)!.kind} built`] : undefined;
      }
      const out: string[] = [];
      if (holtDay(s) !== today) out.push(`day ${holtDay(s)}`);
      if (!raiders && s.raiders.length) out.push('raid');
      const now = s.dwarves.filter((d) => d.alive).length;
      if (now < alive) out.push('a dwarf dies');
      if (now > alive) out.push('migrants arrive');
      return out;
    },
    ending: (s) => (s.over ? `lost on day ${holtDay(s)}` : undefined),
    stats: (s) => ({ dwarves: s.dwarves.filter((d) => d.alive).length, wealth: wealth(s), food: s.stock.count('food'), drink: s.stock.count('drink') }),
    digest: (s) => [s.random.state, s.tick, wealth(s), s.marked.size, ...s.dwarves.flatMap((d) => [d.x, d.y, d.hp])],
    describe: (_s, a) => (a.do === 'tick' ? 'let the dwarves work' : a.do === 'mark' ? `mark to ${a.job}` : a.do === 'build' ? `build the ${a.kind}` : `queue order ${a.order + 1} at shop ${a.shop + 1}`),
  },
  bots: [
    {
      id: 'overseer',
      name: 'Title-screen overseer',
      start() {
        const opening = [...OPENING];
        let orders: Generator<Command, void> | undefined;
        return (s) => {
          const first = opening.shift();
          if (first) return first;
          orders ??= decisions(s);
          const next = orders.next();
          if (!next.done) return next.value;
          orders = undefined;
          return TICK;
        };
      },
    },
  ],
  view(g) {
    const draw = holtView(g);
    // The cursor belongs to a person at the keyboard, and a replay has none.
    return { draw: (s) => draw({ ...s, cx: -9, cy: -9 }, false) };
  },
};

// ---- Hollowmere -----------------------------------------------------------------------------

interface Mere { s: MereState; m: MenuState }
type MenuKey = Parameters<typeof menuKey>[2];

export const hollowmere: Watchable<Mere, MenuKey> = {
  seed: 1,
  seedNote: 'This game has no chance in it, so every seed plays alike.',
  maxSteps: 2_000,
  game: {
    id: 'hollowmere',
    title: 'Hollowmere',
    stepsPerSecond: 2.5,
    create: () => ({ s: newMere(), m: newMenu() }),
    step({ s, m }, key) {
      const { at } = s;
      const a = menuKey(s, m, key);
      if (a) mereAct(s, a);
      if (s.at !== at) return [room(s).name];
    },
    ending: ({ s }) => s.over,
    stats: ({ s }) => ({ moves: s.moves, lamp: s.lamp, carried: pack(s).length }),
    digest: ({ s, m }) => [s.at, s.moves, s.lamp, [...s.flags].join(), m.icon, m.row, m.using ?? ''],
    describe: (_s, key) => (key === 'pick' ? 'Enter' : key),
  },
  bots: [
    {
      id: 'walkthrough',
      name: 'Walkthrough',
      start() {
        const plan = [...WALKTHROUGH];
        const keys: MenuKey[] = [];
        return ({ s, m }) => {
          if (!keys.length && plan.length) keys.push(...keysFor(s, m, plan.shift()!));
          return keys.shift() ?? 'back';
        };
      },
    },
  ],
  view(g) {
    const draw = mereView(g);
    return { draw: ({ s, m }) => draw(s, m, false) };
  },
};
