import {
  balanceDef, bureauCost, buyBack, buyIndie, buyoutCost, buyShares, buyTech, callVoice, canBid, canSign, closeMeeting, type Company, companyValue, controls, costK, fairPrice, foundPaper, type Game, hasTech, isCity, jammed, lookAt, LOT,
  lotPrice, me, merge, mergeCost, network, openBureau, paperCostIn, paperIn, photoDef, publicShares, runLead, settleAd, settleBalance, settlePhoto, signClient, stepWeek, stringWire, TECHS, upgradeAll, upgradeAllCost, wage, wireCost, worldOf,
} from './rules';
import { OWNERS } from './scenarios';
import { nodeDistance } from './world';

/**
 * The rival owners, and an autoplayer for tests and the title screen. Both
 * use the same moves as the player: once a month an owner looks at what it
 * can afford and does at most one thing, by temperament.
 */

function nearest(g: Game, c: Company, node: number): number | undefined {
  const w = worldOf(g);
  let best: number | undefined;
  for (const n of network(c)) if (n !== node && (best === undefined || nodeDistance(w, n, node) < nodeDistance(w, best, node))) best = n;
  return best;
}

/** Grow the network by one step if there is money for it. Keeps `reserve` in the bank. */
export function expand(g: Game, k: number, reserve: number, chain: boolean): boolean {
  const c = g.companies[k]!;
  const w = worldOf(g);
  const have = c.cash - reserve;
  const j = jammed(c);
  if (j) {
    const cost = upgradeAllCost(g, c);
    if (cost > 0 && cost < have) return upgradeAll(g, k);
  }
  for (let i = 0; i < g.cities.length; i++) if (canSign(g, k, i)) return signClient(g, k, i);
  let best: { score: number; run: () => boolean } | undefined;
  const offer = (score: number, cost: number, run: () => boolean) => {
    if (cost < have && (!best || score > best.score)) best = { score, run };
  };
  const wiresAt = (n: number) => c.wires.some((e) => e.a === n || e.b === n);
  for (let n = 0; n < w.nodes.length; n++) {
    const from = nearest(g, c, n);
    if (from === undefined) continue;
    const link = wiresAt(n) ? 0 : wireCost(g, from, n);
    if (!isCity(g, n)) {
      if (c.bureaus.some((b) => b.site === n)) {
        if (!wiresAt(n)) offer(9, link, () => stringWire(g, k, from, n));
        continue;
      }
      const cost = bureauCost(g) + link;
      offer((c.papers.length + c.clients.length + 1.5) * 1.1 - c.bureaus.length * 1.5 - cost / (40000 * costK(g.year)), cost, () => openBureau(g, k, n) && (link === 0 || stringWire(g, k, from, n)));
      continue;
    }
    if (k === 0 && !chain && !paperIn(c, n) && g.cities[n]!.indie > 0 && c.clients.length < (c.clients.includes(n) ? 4 : 3) && (c.clients.includes(n) || !g.companies.some((o) => o.clients.includes(n)))) {
      if (link > 0) offer(4, link, () => stringWire(g, k, from, n));
      continue;
    }
    if (paperIn(c, n)) {
      if (!wiresAt(n) && c.bureaus.length) offer(8, link, () => stringWire(g, k, from, n));
      continue;
    }
    const town = g.cities[n]!;
    const crowd = g.companies.filter((o) => o.alive && paperIn(o, n)).length;
    const buy = town.indie > 0 && (chain || town.pop > 60);
    const cost = (buy ? buyoutCost(g, n) : paperCostIn(g, n)) + link;
    offer(Math.sqrt(town.pop) * 0.75 - crowd * 1.6 - cost / (70000 * costK(g.year)) + (buy ? 1 : 0), cost, () => (buy ? buyIndie(g, k, n) : foundPaper(g, k, n)) && (link === 0 || stringWire(g, k, from, n)));
    // Or only run the wire there and sell the family paper copy.
    if (!chain && town.indie > 0 && link > 0 && !g.companies.some((o) => o.clients.includes(n))) offer(3 + Math.sqrt(town.pop) * 0.2 - link / (30000 * costK(g.year)), link, () => stringWire(g, k, from, n));
  }
  const b = best as { score: number; run: () => boolean } | undefined;
  return b && b.score > 0.5 ? b.run() : false;
}

function staffing(g: Game, c: Company, want: number): void {
  for (const p of c.papers) {
    const goal = Math.max(1, Math.round(want * (0.6 + Math.sqrt(g.cities[p.city]!.pop) * 0.07)));
    if (p.staff < goal && c.profitTrend > wage(g.year) * 2) p.staff++;
    else if (p.staff > 1 && (p.staff > goal || p.profit < -wage(g.year) * 0.8)) p.staff--;
  }
}

/** One month in the life of a rival. */
export function rivalTurn(g: Game, k: number): void {
  const c = g.companies[k]!;
  const o = OWNERS[c.owner]!;
  const m = Math.floor(g.week / 4);
  staffing(g, c, o.staff);
  c.price = Math.round(fairPrice(g.year) * (o.heat > 0.5 ? 0.9 : 1.02) * 100) / 100;
  if ((m + k) % Math.max(2, Math.round(5 / o.grow)) === 0) expand(g, k, 25000 * costK(g.year) * (2 - o.grow), o.staff === 1);
  if (m % 9 === k) for (const t of TECHS) if (g.year >= t.from + 1.5 && !hasTech(c, t.id) && c.cash > t.cost * 2.2) {
    buyTech(g, k, t.id);
    break;
  }
  if (c.debt > 0 && c.cash > c.debt * 2) {
    c.cash -= c.debt;
    c.debt = 0;
  }
  trade(g, k, o.raid);
}

/** Buy control of whichever company is cheapest for its size, starting with the easiest to take. */
function trade(g: Game, k: number, raid: number): void {
  const c = g.companies[k]!;
  // Hold on to your own company first.
  const threat = Math.max(...c.holders.map((h, i) => (i === k ? 0 : h)));
  if (threat > 25 && c.holders[k]! <= 50) {
    if (!buyShares(g, k, k) && c.cash > lotPrice(c) * 2) buyBack(g, k);
    return;
  }
  const m = Math.floor(g.week / 4);
  if (raid < 0.3 || g.week < 80 || m % Math.round(2 / raid) !== 0) return;
  let best = -1;
  let score = 0;
  g.companies.forEach((t, i) => {
    if (i === k || !t.alive) return;
    // The player is never bought out by a bid, only by losing control of the shares.
    if (i > 0 && canBid(g, k, i) && c.cash + t.cash > mergeCost(g, k, i) * 1.3) {
      merge(g, k, i);
      return;
    }
    if (controls(g, k, i)) return;
    const open = publicShares(t) + t.holders[k]!;
    if (open <= 50 && raid < 0.9) return;
    if (publicShares(t) < LOT) return;
    const s = (companyValue(t) / 100 / t.sharePrice) * (0.7 + t.holders[k]! / 50) * (open > 50 ? 1.3 : 0.6) * (i === 0 ? 1 + raid * 0.6 : 1);
    if (s > score) {
      score = s;
      best = i;
    }
  });
  if (best >= 0 && c.personal > lotPrice(g.companies[best]!) * 0.75) buyShares(g, k, best);
}

export interface AutoOptions {
  /** Loud headlines, paid stories, half and half. */
  careless?: boolean;
  /** Shop for rivals as soon as there is money. */
  raider?: boolean;
  /** Never build anything. */
  idle?: boolean;
}

/** The autoplayer's month. */
export function autoMonth(g: Game, o: AutoOptions = {}): void {
  if (o.idle) return;
  const c = me(g);
  staffing(g, c, o.careless ? 1 : 3.4);
  c.price = Math.round(fairPrice(g.year) * 100) / 100;
  expand(g, 0, 15000 * costK(g.year), !!o.careless);
  if (g.week % 24 === 0) for (const t of TECHS) if (g.year >= t.from && !hasTech(c, t.id) && c.cash > t.cost * 1.5) {
    buyTech(g, 0, t.id);
    break;
  }
  if (c.holders.some((h, i) => i > 0 && h >= 10) && c.holders[0]! + c.treasury <= 60) {
    if (!buyShares(g, 0, 0) && c.cash > lotPrice(c) * 1.2) buyBack(g, 0);
  }
  // With the network built, go shopping for a rival.
  if (o.raider) {
    c.dividend = 60;
    if (c.holders[0]! <= 50) {
      buyShares(g, 0, 0);
      return;
    }
  }
  if (!o.raider && c.cash < 200000 * costK(g.year) && c.personal < 50000) return;
  const target = g.companies.map((t, i) => ({ t, i })).filter((x) => x.i > 0 && x.t.alive).sort((a, b) => b.t.holders[0]! - a.t.holders[0]! || a.t.sharePrice - b.t.sharePrice)[0];
  if (!target) return;
  if (canBid(g, 0, target.i)) merge(g, 0, target.i);
  else buyShares(g, 0, target.i);
}

export function autoMeeting(g: Game, o: AutoOptions = {}): void {
  const m = g.meeting!;
  const best = Math.max(0, m.stories.findIndex((s) => s.own));
  runLead(g, { story: best, head: o.careless ? 2 : 0, mustRun: !!o.careless });
  const s = m.special;
  if (s?.kind === 'photo') {
    if (o.careless) settlePhoto(g, s, 0);
    else {
      photoDef(s.id).spots.forEach((_, i) => lookAt(s, i));
      settlePhoto(g, s, s.truth === 'real' ? 0 : s.truth === 'old' ? 1 : 2);
    }
  } else if (s?.kind === 'ad') settleAd(g, s, o.careless ? 0 : 2);
  else if (s?.kind === 'balance') {
    callVoice(s, 1);
    settleBalance(g, s, o.careless ? 6 : balanceDef(s.id).fair);
  }
  closeMeeting(g);
}

/** Play to the end, or for a number of weeks. */
export function autoplay(g: Game, o: AutoOptions = {}, weeks = Infinity): Game {
  for (let i = 0; i < weeks && !g.over; i++) {
    if (stepWeek(g, rivalTurn) && g.meeting) autoMeeting(g, o);
    if (g.week % 4 === 1) autoMonth(g, o);
    g.inbox.length = 0;
  }
  return g;
}
