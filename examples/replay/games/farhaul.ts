import { type BotPolicy, clamp, datan2, dhypot } from '../../../src';
import {
  BASE_PRICE, COLS, type Controls, GOODS, type Good, type HaulState, PRICE_BIAS, UPGRADES,
  autopilot, buy, canDock, cargoUsed, dock, haulView, jump, neighbors, newFarhaul, pirateNear, say, sell, stepSpace, stranded, takeContract, tow, upgrade,
} from '../../sketches/classic/farhaul';
import { type Watchable, fellBelow } from './entry';

const DT = 1 / 60;

/** Everything a player can do in Manifest. 'fly' and 'wait' take one frame; the rest take no time. */
type HaulAction =
  | ({ do: 'fly' } & Controls)
  | { do: 'wait' | 'dock' | 'undock' }
  | { do: 'map' | 'jump'; to: number }
  | { do: 'buy'; good: Good; n: number }
  | { do: 'sell'; good: Good; n: number }
  | { do: 'tow' }
  | { do: 'upgrade' | 'contract'; pick: number; n?: number };

function step(s: HaulState, a: HaulAction): void {
  switch (a.do) {
    case 'fly':
      return void stepSpace(s, a, DT);
    case 'wait':
      return void stepSpace(s, { turn: 0, thrust: 0, fire: false }, DT);
    case 'dock':
      return dock(s);
    case 'tow':
      return void tow(s);
    case 'undock':
      if (s.view !== 'dock') return;
      s.view = 'space';
      s.ship.y = 8;
      return say(s, 'Undocked.');
    case 'map':
      if (s.view !== 'space' || pirateNear(s)) return;
      s.view = 'map';
      s.cursor = a.to;
      return;
    case 'jump':
      if (s.view === 'map' && !jump(s, a.to)) s.view = 'space';
      return;
  }
  // The rest happens at a station, with the menu showing the row in use.
  if (s.view !== 'dock') return;
  if (a.do === 'buy' || a.do === 'sell') {
    s.tab = 0;
    s.row = GOODS.indexOf(a.good);
    for (let i = 0; i < a.n; i++) (a.do === 'buy' ? buy : sell)(s, a.good);
  } else {
    s.tab = a.do === 'upgrade' ? 1 : 2;
    s.row = a.pick;
    for (let i = 0; i < (a.n ?? 1); i++) (a.do === 'upgrade' ? upgrade : takeContract)(s, a.pick);
  }
}

// ---- a trader --------------------------------------------------------------------

/** Frames to pause after each thing done at a station or on the map, so it can be followed. */
const PAUSE = 24;
/** Just inside the edge of a sector. */
const EDGE = 68;
const hops = (a: number, b: number) => Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));

/** What a station of this kind pays for a good, going by its kind and the usual prices. */
function expected(s: HaulState, at: number, good: Good): number {
  const kind = s.sectors[at]!.station;
  return kind ? BASE_PRICE[good] * PRICE_BIAS[kind][good] : 0;
}

/** The best good to carry from here to there, and what the trip should earn per unit. */
function bestGood(s: HaulState, to: number): { good: Good; margin: number } {
  const here = s.sectors[s.at]!.prices;
  return GOODS.map((good) => ({ good, margin: expected(s, to, good) - here[good] })).sort((a, b) => b.margin - a.margin)[0]!;
}

/** The next sector on the way: always one hop nearer, by the less dangerous side. */
function nextHop(s: HaulState, to: number): number {
  return neighbors(s.at)
    .filter((n) => hops(n, to) < hops(s.at, to))
    .sort((a, b) => s.sectors[a]!.danger - s.sectors[b]!.danger)[0]!;
}

/** Fly to a point and arrive slowly. Turns at most eight times a second, as a held key does. */
function flyTo(s: HaulState, x: number, y: number): HaulAction {
  const { ship } = s;
  const dx = x - ship.x;
  const dy = y - ship.y;
  const d = dhypot(dx, dy);
  const speed = clamp(d * 0.9, 6, 30);
  // Aim the thrust at the difference between the speed we want and the one we have.
  const wx = (dx / (d || 1)) * speed - ship.vx;
  const wy = (dy / (d || 1)) * speed - ship.vy;
  const want = ((Math.round(datan2(wy, wx) / (Math.PI / 4)) % 8) + 8) % 8;
  const off = (want - ship.dir + 8) % 8;
  const turn = Math.floor(s.time * 8) !== Math.floor((s.time - DT) * 8) && off ? (off <= 4 ? 1 : -1) : 0;
  const fast = dhypot(ship.vx, ship.vy) > speed + 6;
  return { do: 'fly', turn, thrust: off === 0 && dhypot(wx, wy) > 2 ? 1 : fast ? -1 : 0, fire: false };
}

function trader(): BotPolicy<HaulState, HaulAction> {
  /** Things to do next, each followed by a pause. */
  const plan: HaulAction[] = [];
  let pause = 0;
  let goal: number | undefined;
  let traded = false;

  const atStation = (s: HaulState, note: (text: string) => void) => {
    // Sell first: the money pays for everything else.
    for (const good of GOODS) if (s.cargo[good] && s.sectors[s.at]!.prices[good] > BASE_PRICE[good] * 0.9) plan.push({ do: 'sell', good, n: s.cargo[good] });
    const income = plan.reduce((sum, a) => sum + (a.do === 'sell' ? a.n * s.sectors[s.at]!.prices[a.good] : 0), 0);
    let money = s.credits + income;
    const spend = (pick: number, keep: number) => {
      const u = UPGRADES[pick]!;
      if (!u.ok(s) || money - u.cost(s) < keep) return;
      money -= u.cost(s);
      plan.push({ do: 'upgrade', pick });
    };
    // Fuel is sold by the jump: fill the tank, or as much of it as the money covers.
    const jumps = Math.min(8 - s.fuel, Math.floor(money / Math.max(1, UPGRADES[0]!.cost(s))));
    if (jumps > 0) {
      money -= jumps * UPGRADES[0]!.cost(s);
      plan.push({ do: 'upgrade', pick: 0, n: jumps });
    }
    if (s.ship.hull < s.hullMax * 0.7) spend(1, 200);
    for (const pick of [5, 2, 3]) spend(pick, 2500);

    // A contract worth its distance decides where to go; otherwise the best trade does.
    const offer = s.offers.map((c, pick) => ({ pick, to: c.to, pay: c.reward / hops(s.at, c.to) })).sort((a, b) => b.pay - a.pay)[0];
    if (!s.contract && offer) plan.push({ do: 'contract', pick: offer.pick });
    goal = s.contract?.to ?? offer?.to;
    if (goal === undefined) {
      const near = s.sectors.map((x, i) => ({ i, far: hops(s.at, i), ok: x.station })).filter((x) => x.ok && x.far > 0 && x.far <= 5);
      goal = near.sort((a, b) => bestGood(s, b.i).margin / b.far - bestGood(s, a.i).margin / a.far)[0]!.i;
    }
    const { good, margin } = bestGood(s, goal);
    const selling = plan.reduce((n, a) => n + (a.do === 'sell' ? a.n : 0), 0);
    const room = s.hold - cargoUsed(s) + selling - (s.contract ? 0 : 2);
    const n = Math.min(room, Math.floor(Math.max(0, money - 200) / s.sectors[s.at]!.prices[good]));
    if (margin > 0 && n > 0) plan.push({ do: 'buy', good, n });
    plan.push({ do: 'undock' });
    note(`next stop ${s.sectors[goal]!.name}${margin > 0 && n > 0 ? `, carrying ${n} ${good}` : ''}`);
  };

  // The built-in pilot fires along eight directions and can sit just off the line
  // for good. When nothing has been hit for a while, swing round for another pass.
  let enemy = 0;
  let quiet = 0;
  const fight = (s: HaulState): HaulAction => {
    const hull = s.pirates.reduce((sum, p) => sum + p.hull, 0);
    quiet = hull === enemy ? quiet + 1 : 0;
    enemy = hull;
    if (quiet % 300 < 200) return { do: 'fly', ...autopilot(s) };
    const { ship } = s;
    const p = s.pirates[0]!;
    const side = Math.floor(quiet / 300) % 2 ? 1 : -1;
    return flyTo(s, clamp(ship.x - (p.y - ship.y) * side, -EDGE, EDGE), clamp(ship.y + (p.x - ship.x) * side, -EDGE, EDGE));
  };

  return (s, note) => {
    if (pause > 0) {
      pause--;
      return { do: 'wait' };
    }
    const next = plan.shift();
    if (next) {
      pause = PAUSE;
      return next;
    }
    if (s.view === 'dock') {
      traded = true;
      atStation(s, note);
      pause = PAUSE;
      return { do: 'wait' };
    }
    if (s.pirates.length) return fight(s);
    // Ships are held inside the sector's edge, but salvage can drift down beyond it.
    const pod = s.pods.find((p) => Math.abs(p.x) < EDGE && Math.abs(p.y) < EDGE);
    if (pod) return flyTo(s, pod.x, pod.y);
    if (stranded(s)) {
      traded = false;
      pause = PAUSE;
      return { do: 'tow' };
    }
    // Dock where there is business, or when the tank is low.
    const station = s.sectors[s.at]!.station;
    if (station && !traded && (goal === undefined || goal === s.at || s.fuel <= 2)) return canDock(s) ? { do: 'dock' } : flyTo(s, 0, 0);
    if (goal === undefined || goal === s.at || s.fuel <= 0) return { do: 'wait' };
    const to = nextHop(s, goal);
    traded = false;
    plan.push({ do: 'jump', to });
    pause = PAUSE;
    return { do: 'map', to };
  };
}

export const farhaul: Watchable<HaulState, HaulAction> = {
  seed: 32,
  maxSteps: 60 * 60 * 20,
  game: {
    id: 'farhaul',
    title: 'Manifest',
    stepsPerSecond: 60,
    create: (seed) => newFarhaul('play', seed),
    step(s, a) {
      const { kills, view, at } = s;
      const hull = s.ship.hull / s.hullMax;
      step(s, a);
      const out: string[] = [];
      if (s.at !== at) out.push(`jump to ${s.sectors[s.at]!.name}${s.pirates.length ? `, ${s.pirates.length} pirate${s.pirates.length > 1 ? 's' : ''}` : ''}`);
      if (view !== 'dock' && s.view === 'dock') out.push(`dock at ${s.sectors[s.at]!.name}`);
      if (s.kills > kills) out.push('pirate down');
      if (fellBelow(0.3, hull, s.ship.hull / s.hullMax) && !s.over) out.push('hull under 30%');
      return out;
    },
    ending: (s) => (s.over === 'won' ? 'loan paid off' : s.over === 'lost' ? `destroyed at ${s.sectors[s.at]!.name}` : undefined),
    stats: (s) => ({ credits: s.credits, hull: Math.round(s.ship.hull), shield: Math.round(s.ship.shield), fuel: s.fuel, kills: s.kills }),
    digest: (s) => [s.random.state, s.at, s.credits, s.ship.x, s.ship.y, s.ship.hull, s.pirates.length],
    describe(s, a) {
      switch (a.do) {
        case 'fly':
          return [a.turn < 0 ? 'turn left' : a.turn > 0 ? 'turn right' : '', a.thrust > 0 ? 'thrust' : a.thrust < 0 ? 'brake' : '', a.fire ? 'fire' : ''].filter(Boolean).join(' + ') || 'drift';
        case 'map':
        case 'jump':
          return `${a.do === 'map' ? 'plot a jump' : 'jump'} to ${s.sectors[a.to]?.name ?? 'nowhere'}`;
        case 'buy':
        case 'sell':
          return `${a.do} ${a.n} ${a.good}`;
        case 'upgrade':
          return `shipyard: ${UPGRADES[a.pick]?.name.toLowerCase() ?? 'nothing'}`;
        case 'contract':
          return `take contract ${a.pick + 1}`;
        default:
          return a.do;
      }
    },
  },
  bots: [{ id: 'trader', name: 'Trader', start: trader }],
  view(g) {
    const draw = haulView(g);
    return { draw: (s) => draw(s, false) };
  },
};
