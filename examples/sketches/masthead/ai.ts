import { HOLDING_ORDER, HOLDINGS, MARKET_ENTRY, MARKETS, PRESS_ORDER, PRESSES, type VehicleId, fairPrice } from './eras';
import {
  addRoute,
  buildPlant,
  buyHolding,
  canEnterMarkets,
  canUseVehicle,
  checkItem,
  nextCheck,
  type Choice,
  type DeskItem,
  enterMarket,
  type Game,
  marketSize,
  openBureau,
  reportersNeeded,
  routeCost,
  routePlan,
  storyOf,
  upgradeCost,
  upgradePress,
  publish,
  stepWeek,
  nextEdition,
  answerOffer,
  answerBoard,
} from './rules';
import { TOWNS, townDistance } from './world';

/**
 * A plain, honest publisher for tests, balance runs and the title screen's
 * attract mode: runs verified stories with sober or punchy headlines, holds
 * shaky ones, keeps fair prices and grows routes toward the biggest towns
 * it can reach by breakfast.
 */

export interface AiStyle {
  /** Prefer sensational headlines. */
  sensational?: boolean;
  /** Never expand (for tests of a paper that stands still). */
  passive?: boolean;
}

export function aiDesk(g: Game, style: AiStyle = {}): Choice {
  // A careful desk spends its checks on the shakiest big stories first.
  if (!style.sensational) {
    const shaky = g.desk
      .filter((i) => i.src === 'single' || i.src === 'rumor' || i.src === 'release' || storyOf(i).astro)
      .sort((a, b) => storyOf(b).weight - storyOf(a).weight);
    for (const i of shaky) while (g.checksLeft > 0 && nextCheck(i)) checkItem(g, i.key);
  }
  const score = (i: DeskItem) => {
    const d = storyOf(i);
    const sure = i.src === 'verified' || i.src === 'wire' ? 1 : i.src === 'release' ? 0.8 : i.src === 'single' ? 0.45 : 0.1;
    return d.weight * (style.sensational ? 0.7 + sure * 0.3 : sure) - (i.scooped ? 1 : 0) - (d.pay && !style.sensational ? 2 : 0);
  };
  const items = [...g.desk].sort((a, b) => score(b) - score(a));
  const headFor = (i: DeskItem) => {
    const order = style.sensational ? ['L', 'P', 'S'] : ['S', 'P'];
    for (const t of order) {
      const k = i.heads.findIndex((h) => h.tone === t);
      if (k >= 0) return k;
    }
    return 0;
  };
  const hold = style.sensational ? [] : items.filter((i) => (i.src === 'single' || i.src === 'rumor') && storyOf(i).weight >= 4 && !i.note?.startsWith('Held')).map((i) => i.key);
  const runnable = items.filter((i) => !hold.includes(i.key));
  const lead = runnable[0];
  return {
    lead: lead ? { key: lead.key, head: headFor(lead) } : undefined,
    folds: runnable.slice(1, 3).map((i) => ({ key: i.key, head: headFor(i) })),
    hold,
  };
}

/** Business moves, made once per edition (after the reaction report). */
export function aiManage(g: Game, style: AiStyle = {}): void {
  g.price = Math.round(fairPrice(g.year) * 20) / 20;
  if (style.passive) return;
  // Staff to need, if it can afford it.
  const need = reportersNeeded(g);
  if (g.reporters < need && g.cash > 20000) g.reporters++;
  if (g.reporters > need + 2) g.reporters--;
  if (g.factCheck === 0 && g.cash > 150000) g.factCheck = 1;
  // Replace dead routes.
  g.routes = g.routes.filter((r) => canUseVehicle(r.vehicle, g.year));
  // Grow presses that are close to full.
  for (const p of g.plants) {
    const served = g.towns.reduce((a, t, i) => a + (g.routes.some((r) => r.plant === p.town && r.stops.includes(i)) || i === p.town ? t.readers : 0), 0);
    if (served > PRESSES[p.press].capacity * 0.8) {
      const next = PRESS_ORDER[PRESS_ORDER.indexOf(p.press) + 1];
      if (next && PRESSES[next].from <= g.year && g.cash > upgradeCost(g, p.town, next) * 1.3) upgradePress(g, p.town, next);
    }
  }
  // Digital products as they come.
  for (const h of HOLDING_ORDER) {
    if (h === 'tv' || h === 'satellite') continue;
    const def = HOLDINGS[h];
    if (!g.holdings[h] && g.year >= def.from && g.cash > def.cost * 2.5) buyHolding(g, h);
  }
  if (!g.holdings.tv && g.year >= 1955 && g.cash > 900000) buyHolding(g, 'tv');
  // National markets once statewide.
  if (canEnterMarkets(g) && g.cash > MARKET_ENTRY * 3) {
    const i = g.markets.findIndex((m) => !m);
    if (i >= 0 && i < MARKETS.length) enterMarket(g, i);
  }
  // Expand: the best unserved town each turn, within reach by breakfast.
  for (let tries = 0; tries < 2; tries++) {
    if (!expand(g)) break;
  }
  // Bureaus in big towns.
  const big = g.towns.map((t, i) => ({ t, i })).filter(({ t }) => t.readers > 3000 && !t.bureau).sort((a, b) => b.t.readers - a.t.readers)[0];
  if (big && g.cash > 60000) openBureau(g, big.i);
}

function bestVehicle(g: Game): VehicleId[] {
  return (['van', 'truck', 'rail', 'wagon'] as VehicleId[]).filter((v) => canUseVehicle(v, g.year));
}

function expand(g: Game): boolean {
  const served = new Set<number>();
  for (const p of g.plants) served.add(p.town);
  for (const r of g.routes) for (const s of r.stops) served.add(s);
  let best: { plant: number; v: VehicleId; town: number; value: number } | undefined;
  for (const p of g.plants) {
    for (const v of bestVehicle(g)) {
      if (g.cash < routeCost(v, 1) * 3 + 8000) continue;
      for (let t = 0; t < TOWNS.length; t++) {
        if (served.has(t)) continue;
        const plan = routePlan({ plant: p.town, vehicle: v, stops: [t] }, g.year);
        if (!plan.ok || plan.arrive[0]! > 8) continue;
        const value = marketSize(g, t) / (1 + townDistance(p.town, t) * 0.02);
        if (!best || value > best.value) best = { plant: p.town, v, town: t, value };
      }
    }
  }
  if (best && best.value > 200) {
    addRoute(g, best.plant, best.v, [best.town]);
    return true;
  }
  // Nothing reachable: open a plant in the biggest unserved town if rich.
  const far = TOWNS.map((_, i) => i).filter((i) => !served.has(i)).sort((a, b) => marketSize(g, b) - marketSize(g, a))[0];
  const press = PRESS_ORDER.filter((p) => PRESSES[p].from <= g.year)[1] ?? 'flatbed';
  if (far !== undefined && marketSize(g, far) > 2500 && g.cash > 18000 + PRESSES[press].cost * 2) {
    return buildPlant(g, far, press);
  }
  return false;
}

/** Play a whole campaign. Returns the finished game. */
export function autoplay(g: Game, style: AiStyle = {}, maxTurns = 200): Game {
  for (let i = 0; i < maxTurns && !g.over; i++) aiTurn(g, style);
  return g;
}

export function aiTurn(g: Game, style: AiStyle = {}): void {
  publish(g, aiDesk(g, style));
  aiManage(g, style);
  g.inbox.length = 0;
  while (!stepWeek(g)) {
    if (g.offer) answerOffer(g, false);
    if (g.board) answerBoard(g, false);
  }
  if (g.offer) answerOffer(g, false);
  nextEdition(g);
}
