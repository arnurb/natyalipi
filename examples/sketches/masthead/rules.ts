import {
  adIndex,
  broadcastIncome,
  classifieds,
  digitalAdYield,
  digitalReach,
  ERAS,
  eraAt,
  fairAdRate,
  fairPrice,
  fairSub,
  freshness,
  heatPull,
  HOLDINGS,
  type HoldingId,
  MARKET_ENTRY,
  MARKET_UPKEEP,
  MARKETS,
  paperCost,
  payingShare,
  PLANT_COST,
  PLANT_UPKEEP,
  polarization,
  PRESS_HOUR,
  PRESS_ORDER,
  type PressId,
  PRESSES,
  printReach,
  VEHICLES,
  type VehicleId,
  wage,
  BUREAU_COST,
} from './eras';
import { type Power, type Sector, SOURCE_TRUTH, type Source, STORIES, type StoryDef, type Tone, TONE_FX, LETTERS } from './stories';
import { copyChief, emptyLit, LESSONS, type LitId, type LitRecord } from './literacy';
import { CATS, EDGES, MILES_PER_UNIT, onRail, shortestPath, TOWNS, townDistance, townPop } from './world';

/**
 * Morning Dispatch!'s rules: plain data and functions, no drawing, so tests and the
 * autoplayer can run whole campaigns headless.
 *
 * A turn is one morning edition: the night desk picks the stories and
 * headlines, readers react, then the business runs week by week until the
 * next edition (2.5, 2 or 1 years later, by campaign).
 */

// ---- Seeded random that saves with the game --------------------------------

export function rand(g: { rng: number }): number {
  let t = (g.rng = (g.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(g: { rng: number }, list: readonly T[]): T => list[Math.floor(rand(g) * list.length)]!;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---- Campaigns and difficulty ---------------------------------------------

export interface Campaign {
  id: string;
  name: string;
  start: number;
  end: number;
  /** Years between editions. */
  step: number;
  blurb: string;
}

export const CAMPAIGNS: Campaign[] = [
  { id: 'full', name: 'Penny Press to Present', start: 1890, end: 2030, step: 2.5, blurb: 'The whole story, 1890 to 2030: newsboys to feeds. 56 editions.' },
  { id: 'broadcast', name: 'The Broadcast Squeeze', start: 1950, end: 2030, step: 2, blurb: 'Start in the golden age of print and survive TV, cable, the web and the feed. 40 editions.' },
  { id: 'disruption', name: 'Disruption', start: 1990, end: 2030, step: 1, blurb: 'Start fat and happy in 1990; the internet is coming for your classifieds. 40 editions.' },
  { id: 'quick', name: 'Quick Edition', start: 1905, end: 1945, step: 2.5, blurb: 'A short run through the penny press and the wire years. 16 editions.' },
];

export interface Difficulty {
  id: string;
  name: string;
  cash: number;
  /** Multiplies rival strength. */
  rivals: number;
  /** Multiplies how much readers punish errors. */
  scrutiny: number;
  /** Multiplies the final score. */
  score: number;
}

export const DIFFICULTIES: Difficulty[] = [
  { id: 'cub', name: 'Cub Reporter', cash: 1.6, rivals: 0.75, scrutiny: 0.7, score: 0.7 },
  { id: 'editor', name: 'City Editor', cash: 1.2, rivals: 0.95, scrutiny: 0.9, score: 0.85 },
  { id: 'publisher', name: 'Publisher', cash: 1, rivals: 1.1, scrutiny: 1, score: 1 },
  { id: 'baron', name: 'Press Baron', cash: 0.75, rivals: 1.3, scrutiny: 1.2, score: 1.25 },
];

// ---- State -----------------------------------------------------------------

export interface Plant {
  town: number;
  press: PressId;
}

export interface Route {
  id: number;
  plant: number;
  vehicle: VehicleId;
  count: number;
  stops: number[];
  color: number;
}

export interface Rival {
  name: string;
  home: number;
  /** How far its delivery reaches, in map units. */
  reach: number;
  quality: number;
  alive: boolean;
  /** Bought by you. */
  owned: boolean;
  readers: number;
}

export interface TownState {
  readers: number;
  digital: number;
  /** Years served without a break. */
  tenure: number;
  bureau: boolean;
  /** Extra appeal from recent front pages about the town. */
  buzz: number;
  /** Arrival hour of the paper last week, Infinity if not delivered. */
  hour: number;
  /** Copies the routes could bring last week. */
  cap: number;
  /** Market share last week, 0..1. */
  share: number;
}

export interface Advertiser {
  sector: Sector;
  share: number;
  /** Year until which they boycott the paper. */
  pulledUntil: number;
  /** Year until which they buy extra space. */
  happyUntil: number;
}

export interface DeskItem {
  key: number;
  id: string;
  town: number;
  src: Source;
  brief: string;
  heads: { text: string; tone: Tone }[];
  /** Decided when the tip arrives; the player only sees the source. */
  truth: boolean;
  held: boolean;
  /** Fact-check desk's note, if any. */
  note?: string;
  /** A rival ran it while it was held. */
  scooped?: boolean;
  /** What the desk's checks found, one line per step (Investigate, Find, Trace). */
  checks?: string[];
}

export interface Pick {
  key: number;
  head: number;
}

export interface Choice {
  lead?: Pick;
  folds: Pick[];
  hold: number[];
}

export interface LogEntry {
  year: number;
  kind: 'edition' | 'event' | 'build' | 'money' | 'award' | 'error' | 'era' | 'scale' | 'lesson' | 'slip';
  text: string;
}

export interface Snapshot {
  year: number;
  /** Your market share per town, 0..100. */
  share: number[];
  /** Towns joined by your routes, as pairs. */
  links: [number, number][];
  print: number;
  digital: number;
  national: number;
  cash: number;
  worth: number;
  trust: number;
  lead: string;
  tone: Tone | '';
  scale: number;
}

export interface Ledger {
  cover: number;
  ads: number;
  classified: number;
  digitalAds: number;
  subs: number;
  broadcast: number;
  paid: number;
  newsprint: number;
  carriers: number;
  wages: number;
  plants: number;
  routes: number;
  holdings: number;
  interest: number;
  other: number;
}

export const emptyLedger = (): Ledger => ({
  cover: 0, ads: 0, classified: 0, digitalAds: 0, subs: 0, broadcast: 0, paid: 0,
  newsprint: 0, carriers: 0, wages: 0, plants: 0, routes: 0, holdings: 0, interest: 0, other: 0,
});
export const income = (l: Ledger) => l.cover + l.ads + l.classified + l.digitalAds + l.subs + l.broadcast + l.paid;
export const expenses = (l: Ledger) => l.newsprint + l.carriers + l.wages + l.plants + l.routes + l.holdings + l.interest + l.other;

export interface Modifier {
  kind: 'demand' | 'newsprint' | 'ads' | 'referral' | 'access';
  k: number;
  until: number;
}

export interface Reaction {
  year: number;
  sold: number;
  usual: number;
  shares: number;
  trustBefore: number;
  trustAfter: number;
  letters: string[];
  notes: string[];
  outcomes: string[];
}

export type EndReason = 'retired' | 'end' | 'bankrupt' | 'ousted' | 'sold';

export interface Game {
  version: 1;
  rng: number;
  campaign: string;
  difficulty: string;
  start: number;
  end: number;
  step: number;
  year: number;
  turn: number;
  paper: string;
  home: number;
  cash: number;
  debt: number;
  /** Your share of the company, 0..1. */
  ownership: number;
  trust: number;
  heat: number;
  lean: number;
  /** What the paper has been covering, per category, sums to 1. */
  mix: number[];
  price: number;
  adRate: number;
  subPrice: number;
  reporters: number;
  factCheck: number;
  plants: Plant[];
  routes: Route[];
  nextRoute: number;
  towns: TownState[];
  rivals: Rival[];
  advertisers: Advertiser[];
  holdings: Partial<Record<HoldingId, boolean>>;
  markets: boolean[];
  national: number;
  nationalDigital: number;
  modifiers: Modifier[];
  /** Year until which each official is hostile. */
  angry: Partial<Record<Power, number>>;
  /** Edition-wide sales lift that fades over the period. */
  buzz: number;
  quills: number;
  errors: number;
  desk: DeskItem[];
  nextKey: number;
  used: Record<string, number>;
  fired: Record<string, boolean>;
  week: Ledger;
  period: Ledger;
  lastYear: Ledger;
  yearLedger: Ledger;
  ledgerYear: number;
  weeksLeft: number;
  periodWeeks: number;
  log: LogEntry[];
  history: Snapshot[];
  reaction?: Reaction;
  lastLead: string;
  lastTone: Tone | '';
  scale: number;
  peakAudience: number;
  /** Best share of the state's news readers, 0..1. */
  peakShare: number;
  heatSum: number;
  leanSum: number;
  editions: number;
  over?: EndReason;
  /** A buyout offer waiting for an answer. */
  offer?: { buyer: string; price: number };
  /** The board's demand waiting for an answer. */
  board?: { cut: number };
  /** Popups for the interface to show, oldest first. */
  inbox: { title: string; text: string; kind: 'news' | 'era' | 'trade' | 'warn' | 'scale' | 'award' | 'lesson' }[];
  /** Checks the desk can still make tonight. */
  checksLeft: number;
  /** How the paper handled each media literacy trap. */
  lit: Record<LitId, LitRecord>;
  /** Traps the copy desk has already explained. */
  met: Partial<Record<LitId, boolean>>;
}

// ---- Names -----------------------------------------------------------------

const SURNAMES = ['Pell', 'Harrow', 'Odell', 'Kessler', 'Marsh', 'Whitcombe', 'Abara', 'Lindqvist', 'Moreau', 'Calloway', 'Brandt', 'Okafor', 'Tran', 'Silva', 'Novak', 'Reyes', 'Haddad', 'Quill', 'Fairbanks', 'Ostrowski', 'Delacroix', 'Mbeki', 'Yamada', 'Castellan'];

function nameFor(townIndex: number, year: number, salt: number): string {
  const term = Math.floor((year - 1890) / 12);
  const h = (townIndex * 131 + term * 31 + salt * 977) % SURNAMES.length;
  return SURNAMES[h]!;
}

export const mayorOf = (town: number, year: number) => nameFor(town, year, 1);
export const chiefOf = (town: number, year: number) => nameFor(town, year, 2);
export const governorAt = (year: number) => nameFor(1, year + 6, 3);

const ADVERTISER_NAMES: Record<Sector, [number, string][]> = {
  store: [[1890, "Odell's Dry Goods"], [1946, "Odell's Department Store"], [1995, 'Odell Outlet']],
  bank: [[1890, 'First Verdance Bank'], [1985, 'First Verdance Savings'], [2005, 'FirstVerd']],
  mill: [[1890, 'Harrow Woolen Mills'], [1960, 'Harrow Textiles'], [1990, 'Tamber Chemical']],
  rail: [[1890, 'the Verdance & Western']],
  tonic: [[1890, "Dr. Fairweather's Tonic"]],
  auto: [[1912, 'Kessler Motors']],
  realty: [[1948, 'Sunvale Homes']],
  grocer: [[1925, 'Pennywise Grocers']],
  tech: [[2005, 'Glimmer']],
};
const SECTOR_YEARS: Record<Sector, [number, number, number]> = {
  store: [1890, 2035, 0.24],
  bank: [1890, 2035, 0.12],
  mill: [1890, 2035, 0.14],
  rail: [1890, 1960, 0.1],
  tonic: [1890, 1916, 0.14],
  auto: [1912, 2035, 0.15],
  realty: [1948, 2035, 0.16],
  grocer: [1925, 2035, 0.12],
  tech: [2005, 2035, 0.2],
};

export function advertiserName(s: Sector, year: number): string {
  let n = ADVERTISER_NAMES[s][0]![1];
  for (const [y, v] of ADVERTISER_NAMES[s]) if (year >= y) n = v;
  return n;
}

export function activeSectors(year: number): Sector[] {
  return (Object.keys(SECTOR_YEARS) as Sector[]).filter((s) => year >= SECTOR_YEARS[s][0] && year < SECTOR_YEARS[s][1]);
}

/** Share of print ad money still coming in, after boycotts and with happy advertisers. */
export function adGoodwill(g: Game): number {
  const act = activeSectors(g.year);
  let total = 0;
  let got = 0;
  for (const s of act) {
    const w = SECTOR_YEARS[s][2];
    total += w;
    const a = g.advertisers.find((x) => x.sector === s);
    if (!a || a.pulledUntil <= g.year) got += w * (a && a.happyUntil > g.year ? 1.25 : 1);
  }
  return total ? got / total : 1;
}

// ---- New game --------------------------------------------------------------

export interface NewGameOptions {
  campaign?: string;
  difficulty?: string;
  home?: number;
  paper?: string;
  seed?: number;
}

export function defaultPaperName(home: number): string {
  const n = TOWNS[home]!.name;
  return `The ${n} ${home === 4 ? 'Lantern' : home === 5 ? 'Plainsman' : home === 6 ? 'Tide' : 'Courier'}`;
}

export function newGame(o: NewGameOptions = {}): Game {
  const c = CAMPAIGNS.find((x) => x.id === o.campaign) ?? CAMPAIGNS[0]!;
  const d = DIFFICULTIES.find((x) => x.id === o.difficulty) ?? DIFFICULTIES[2]!;
  const home = o.home ?? 2;
  const y = c.start;
  const g: Game = {
    version: 1,
    rng: (o.seed ?? 1) >>> 0,
    campaign: c.id,
    difficulty: d.id,
    start: c.start,
    end: c.end,
    step: c.step,
    year: y,
    turn: 0,
    paper: (o.paper ?? '').trim() || defaultPaperName(home),
    home,
    cash: Math.round(startCash(y) * d.cash),
    debt: 0,
    ownership: 1,
    trust: 50,
    heat: 0.2,
    lean: 0,
    mix: CATS.map(() => 1 / CATS.length),
    price: round2(fairPrice(y)),
    adRate: Math.round(fairAdRate(y) / 50) * 50,
    subPrice: Math.round(fairSub(y)),
    reporters: 2,
    factCheck: 0,
    plants: [{ town: home, press: y >= 1958 ? 'offset' : 'flatbed' }],
    routes: [],
    nextRoute: 0,
    towns: TOWNS.map(() => ({ readers: 0, digital: 0, tenure: 0, bureau: false, buzz: 0, hour: Infinity, cap: 0, share: 0 })),
    rivals: makeRivals(home, y, d.rivals),
    advertisers: [],
    holdings: {},
    markets: MARKETS.map(() => false),
    national: 0,
    nationalDigital: 0,
    modifiers: [],
    angry: {},
    buzz: 0,
    quills: 0,
    errors: 0,
    desk: [],
    nextKey: 1,
    used: {},
    fired: {},
    week: emptyLedger(),
    period: emptyLedger(),
    lastYear: emptyLedger(),
    yearLedger: emptyLedger(),
    ledgerYear: Math.floor(y),
    weeksLeft: 0,
    periodWeeks: 0,
    log: [],
    history: [],
    lastLead: '',
    lastTone: '',
    scale: 0,
    peakAudience: 0,
    peakShare: 0,
    heatSum: 0,
    leanSum: 0,
    editions: 0,
    inbox: [],
    checksLeft: 0,
    lit: emptyLit(),
    met: {},
  };
  // Later starts begin as an established paper with a route or two.
  if (y >= 1940) {
    const big = y >= 1985;
    g.reporters = big ? 7 : 4;
    g.plants[0]!.press = big ? 'offset' : 'rotary';
    const vehicle: VehicleId = y >= 1952 ? 'van' : 'truck';
    const near = nearestTowns(home, 8).filter((t) => routePlan({ plant: home, vehicle, stops: [t] }, y).arrive[0]! < 6.5).slice(0, big ? 5 : 3);
    for (const t of near) {
      addRoute(g, home, vehicle, [t], true);
      g.towns[t]!.tenure = big ? 8 : 4;
    }
    g.towns[home]!.tenure = 10;
  }
  g.towns[home]!.tenure = Math.max(g.towns[home]!.tenure, 2);
  // Readers start where the market would put them.
  for (let i = 0; i < 80; i++) simulateWeek(g, true);
  g.cash = Math.round(startCash(y) * d.cash);
  g.week = emptyLedger();
  g.period = emptyLedger();
  g.yearLedger = emptyLedger();
  g.log.push({ year: y, kind: 'era', text: `${g.paper} prints its first edition under your name in ${TOWNS[home]!.name}.` });
  const era = eraAt(y);
  g.inbox.push({ title: era.name, text: era.blurb, kind: 'era' });
  g.fired[`era-${era.id}`] = true;
  for (const id of Object.keys(VEHICLES) as VehicleId[]) if (VEHICLES[id].from <= y) g.fired[`tech-${id}`] = true;
  for (const id of PRESS_ORDER) if (PRESSES[id].from <= y) g.fired[`tech-${id}`] = true;
  for (const id of Object.keys(HOLDINGS) as HoldingId[]) if (HOLDINGS[id].from <= y) g.fired[`tech-${id}`] = true;
  g.scale = scaleOf(g);
  snapshot(g);
  dealDesk(g);
  return g;
}

function round2(v: number): number {
  return Math.round(v * 20) / 20;
}

function startCash(y: number): number {
  return y < 1940 ? 45000 : y < 1985 ? 150000 : 450000;
}

function makeRivals(home: number, y: number, k: number): Rival[] {
  const r: Rival[] = [
    { name: 'The Port Ashby Clarion', home: 0, reach: 34, quality: 1.25, alive: true, owned: false, readers: 0 },
    { name: 'The Kingsferry Statesman', home: 1, reach: 26, quality: 1.1, alive: true, owned: false, readers: 0 },
    { name: 'The Brackwater Packet', home: 3, reach: 16, quality: 0.9, alive: true, owned: false, readers: 0 },
    { name: `The ${TOWNS[home]!.name} Bugle`, home, reach: 9, quality: 0.75, alive: true, owned: false, readers: 0 },
  ];
  if (home !== 2) r.push({ name: 'The Harrow Falls Millworker', home: 2, reach: 12, quality: 0.8, alive: true, owned: false, readers: 0 });
  if (home !== 4) r.push({ name: 'The Oriel Observer', home: 4, reach: 10, quality: 0.8, alive: true, owned: false, readers: 0 });
  for (const x of r) x.quality *= k * (y >= 1950 ? 1.1 : 1);
  return r;
}

export function nearestTowns(from: number, n: number): number[] {
  return TOWNS.map((_, i) => i)
    .filter((i) => i !== from)
    .sort((a, b) => townDistance(from, a) - townDistance(from, b))
    .slice(0, n);
}

// ---- Delivery ----------------------------------------------------------------

export interface Leg {
  towns: number[];
  /** Hours after the presses start. */
  hours: number;
  miles: number;
}

/** The full path of a route from its plant through its stops, with arrival hours per stop. */
const planCache = new Map<string, { path: number[]; arrive: number[]; ok: boolean; miles: number }>();

export function routePlan(r: { plant: number; vehicle: VehicleId; stops: number[] }, year: number): { path: number[]; arrive: number[]; ok: boolean; miles: number } {
  // Networks only change in whole years (rails open, highways arrive), so plans are cached by year.
  const key = `${r.plant}|${r.vehicle}|${r.stops.join(',')}|${Math.floor(year)}`;
  let hit = planCache.get(key);
  if (!hit) {
    if (planCache.size > 4000) planCache.clear();
    hit = computePlan(r, Math.floor(year));
    planCache.set(key, hit);
  }
  return hit;
}

function computePlan(r: { plant: number; vehicle: VehicleId; stops: number[] }, year: number): { path: number[]; arrive: number[]; ok: boolean; miles: number } {
  const v = VEHICLES[r.vehicle];
  let at = r.plant;
  let hours = PRESS_HOUR + 0.25;
  let miles = 0;
  const path = [at];
  const arrive: number[] = [];
  let ok = true;
  for (const s of r.stops) {
    const p = shortestPath(at, s, v.edges, year);
    if (!p) {
      ok = false;
      arrive.push(Infinity);
      continue;
    }
    for (let i = 1; i < p.towns.length; i++) {
      const a = p.towns[i - 1]!;
      const b = p.towns[i]!;
      const d = townDistance(a, b) * MILES_PER_UNIT;
      const hw = EDGES.some((e) => e.kind === 'highway' && e.from <= year && ((e.a === a && e.b === b) || (e.a === b && e.b === a)));
      hours += d / (v.mph * (hw ? v.highway : 1));
      miles += d;
      path.push(b);
    }
    arrive.push(hours);
    at = s;
  }
  return { path, arrive, ok, miles };
}

export function canUseVehicle(id: VehicleId, year: number): boolean {
  const v = VEHICLES[id];
  return year >= v.from && year < v.until;
}

/** Towns a vehicle from `plant` can reach at all in `year`. */
export function reachable(plant: number, id: VehicleId, year: number): number[] {
  const v = VEHICLES[id];
  return TOWNS.map((_, i) => i).filter((i) => i !== plant && shortestPath(plant, i, v.edges, year) !== undefined && (id !== 'rail' || onRail(i, year)));
}

export function routeCost(vehicle: VehicleId, count: number): number {
  return VEHICLES[vehicle].cost * count;
}

export function addRoute(g: Game, plant: number, vehicle: VehicleId, stops: number[], free = false): Route | undefined {
  if (!stops.length) return undefined;
  const cost = routeCost(vehicle, 1);
  if (!free && g.cash < cost) return undefined;
  if (!free) spend(g, cost, 'other');
  const r: Route = { id: g.nextRoute++, plant, vehicle, count: 1, stops: [...stops], color: g.routes.length };
  g.routes.push(r);
  g.log.push({ year: g.year, kind: 'build', text: `New ${VEHICLES[vehicle].name.toLowerCase()} route from ${TOWNS[plant]!.name} to ${stops.map((s) => TOWNS[s]!.name).join(', ')}.` });
  return r;
}

function spend(g: Game, amount: number, _what: keyof Ledger): void {
  g.cash -= amount;
}

/** Per-town arrival hour and the most copies the routes and presses can bring. */
export function deliveryPlan(g: Game, want: number[]): { hour: number[]; cap: number[] } {
  const n = TOWNS.length;
  const hour = new Array<number>(n).fill(Infinity);
  const cap = new Array<number>(n).fill(0);
  for (const pl of g.plants) {
    const press = PRESSES[pl.press];
    const give = new Array<number>(n).fill(0);
    // The plant's own town: carriers on foot, right after the presses.
    hour[pl.town] = Math.min(hour[pl.town]!, PRESS_HOUR + 0.75);
    give[pl.town] = want[pl.town]!;
    for (const r of g.routes) {
      if (r.plant !== pl.town || !canUseVehicle(r.vehicle, g.year)) continue;
      const plan = routePlan(r, g.year);
      let left = VEHICLES[r.vehicle].capacity * r.count;
      r.stops.forEach((s, i) => {
        const h = plan.arrive[i]!;
        if (!Number.isFinite(h)) return;
        // Local carriers take half an hour to get copies from the drop to doorsteps.
        hour[s] = Math.min(hour[s]!, h + 0.5);
        const take = Math.max(0, Math.min(left, want[s]! - give[s]! - cap[s]!));
        give[s] = give[s]! + take;
        left -= take;
      });
    }
    let total = 0;
    for (let i = 0; i < n; i++) total += give[i]!;
    const k = total > press.capacity ? press.capacity / total : 1;
    for (let i = 0; i < n; i++) cap[i] = cap[i]! + give[i]! * k;
  }
  return { hour, cap };
}

// ---- Appeal and the weekly business ----------------------------------------

const likesNorm = TOWNS.map((t) => {
  const s = t.likes.reduce((a, b) => a + b, 0);
  return t.likes.map((v) => v / s);
});

/** How many reporters the paper needs to cover what it covers. */
export function reportersNeeded(g: Game): number {
  const served = g.towns.filter((t) => t.readers > 50 || t.digital > 200).length;
  return Math.round(1 + served * 0.6 + g.markets.filter(Boolean).length * 2 + (g.holdings.tv ? 2 : 0));
}

export function staffing(g: Game): number {
  return clamp(g.reporters / Math.max(1, reportersNeeded(g)), 0, 1.3);
}

function mixFit(g: Game, t: number): number {
  let dot = 0;
  for (let i = 0; i < CATS.length; i++) dot += g.mix[i]! * likesNorm[t]![i]!;
  return clamp(0.7 + 0.3 * dot * CATS.length, 0.7, 1.35);
}

function modK(g: Game, kind: Modifier['kind']): number {
  let k = 1;
  for (const m of g.modifiers) if (m.kind === kind && m.until > g.year) k *= m.k;
  return k;
}

/** Reader appeal of the paper in a town, before freshness. */
export function appeal(g: Game, t: number, digital = false): number {
  const town = g.towns[t]!;
  const def = TOWNS[t]!;
  const y = g.year;
  const priceK = digital ? 1 : clamp((fairPrice(y) / g.price) ** 1.3, 0.15, 2.5);
  const trustK = 0.5 + (digital ? 1.1 : 0.9) * (g.trust / 100);
  const heatK = 1 + g.heat * heatPull(y) * (digital ? 1.6 : 1);
  const leanK = 1 - polarization(y) * 0.45 * Math.abs(g.lean - def.lean);
  const localK = (town.bureau ? 1.22 : 1) * (t === g.home ? 1.3 : 1);
  const brandK = 0.6 + 0.4 * Math.min(1, town.tenure / 6);
  const staffK = 0.7 + 0.35 * Math.min(1.15, staffing(g));
  const buzzK = 1 + town.buzz + g.buzz;
  return priceK * trustK * heatK * leanK * mixFit(g, t) * localK * brandK * staffK * buzzK;
}

/** Strength of rival papers in a town. */
export function rivalAppeal(g: Game, t: number): number {
  let s = 0;
  for (const r of g.rivals) {
    if (!r.alive || r.owned) continue;
    const d = townDistance(r.home, t);
    if (d > r.reach) continue;
    s += r.quality * Math.sqrt(1 - d / r.reach) * (r.home === t ? 1.4 : 1);
  }
  return s;
}

export function marketSize(g: Game, t: number): number {
  return townPop(TOWNS[t]!, g.year) * printReach(g.year) * modK(g, 'demand');
}

export function statePop(year: number): number {
  return TOWNS.reduce((a, t) => a + townPop(t, year), 0);
}

export const printTotal = (g: Game) => g.towns.reduce((a, t) => a + t.readers, 0);
export const digitalTotal = (g: Game) => g.towns.reduce((a, t) => a + t.digital, 0) + g.nationalDigital;
export const audience = (g: Game) => printTotal(g) + digitalTotal(g) + g.national;

/** Share of the state's news readers (print and online) who read this paper. */
export function homeShare(g: Game): number {
  let market = 0;
  let got = 0;
  for (let i = 0; i < TOWNS.length; i++) {
    market += marketSize(g, i) + townPop(TOWNS[i]!, g.year) * digitalReach(g.year);
    got += g.towns[i]!.readers + g.towns[i]!.digital;
  }
  return market > 0 ? got / market : 0;
}

/** Run one week of business. `warmup` skips money, events and logs. */
export function simulateWeek(g: Game, warmup = false): void {
  const y = g.year;
  const n = TOWNS.length;
  const want = new Array<number>(n).fill(0);
  const shareOf = new Array<number>(n).fill(0);
  // What readers would buy if the paper reached them, with freshness from last week's plan.
  const pre = deliveryPlan(g, g.towns.map((t) => t.readers * 1.3 + 400));
  for (let t = 0; t < n; t++) {
    const fresh = Number.isFinite(pre.hour[t]!) ? freshness(pre.hour[t]!) : 0;
    const a = appeal(g, t) * fresh;
    const share = a / (a + rivalAppeal(g, t) + 0.3);
    shareOf[t] = share;
    want[t] = fresh > 0 ? marketSize(g, t) * share : 0;
  }
  const plan = deliveryPlan(g, want);
  let printed = 0;
  for (let t = 0; t < n; t++) {
    const town = g.towns[t]!;
    const target = Math.min(want[t]!, plan.cap[t]!);
    town.readers += (target - town.readers) * 0.12;
    if (town.readers < 1) town.readers = 0;
    town.hour = plan.hour[t]!;
    town.cap = plan.cap[t]!;
    town.share = shareOf[t]!;
    if (town.readers > 20) town.tenure += 1 / 52;
    else town.tenure = Math.max(0, town.tenure - 2 / 52);
    town.buzz *= 0.97;
    printed += town.readers;
  }
  g.buzz *= 0.95;

  // Online readers: everywhere, no trucks needed, but up against the whole internet.
  if (g.holdings.website) {
    const reach = digitalReach(y);
    const ref = g.year >= 2008 ? (1 + g.heat * 0.8) * modK(g, 'referral') : 1;
    const app = g.holdings.app ? 1.18 : 1;
    const wall = g.holdings.paywall ? 0.75 : 1;
    for (let t = 0; t < n; t++) {
      const a = appeal(g, t, true) * ref * app;
      const target = townPop(TOWNS[t]!, y) * reach * (a / (a + rivalAppeal(g, t) * 0.6 + 1.4)) * wall;
      g.towns[t]!.digital += (target - g.towns[t]!.digital) * 0.1;
    }
    let nat = 0;
    MARKETS.forEach((m, i) => {
      const a = appeal(g, g.home, true) * ref * app * (g.markets[i] ? 1 : 0.12) * 0.5;
      nat += m.people * 1000 * reach * (a / (a + m.rivals * 2 + 25)) * wall;
    });
    g.nationalDigital += (nat - g.nationalDigital) * 0.08;
  } else {
    for (const t of g.towns) t.digital *= 0.9;
    g.nationalDigital *= 0.9;
  }

  // National print edition, in the markets entered.
  let natPrint = 0;
  MARKETS.forEach((m, i) => {
    if (!g.markets[i]) return;
    const a = appeal(g, g.home) * (g.holdings.satellite ? 1 : 0.35) * 0.2;
    natPrint += m.people * 1000 * printReach(y) * (a / (a + m.rivals * 1.5 + 6));
  });
  g.national += (natPrint - g.national) * 0.1;

  for (const r of g.rivals) {
    r.readers = 0;
    if (!r.alive || r.owned) continue;
    for (let t = 0; t < n; t++) {
      const d = townDistance(r.home, t);
      if (d > r.reach) continue;
      const a = appeal(g, t) * (Number.isFinite(g.towns[t]!.hour) ? freshness(g.towns[t]!.hour) : 0);
      const ra = r.quality * Math.sqrt(1 - d / r.reach) * (r.home === t ? 1.4 : 1);
      r.readers += marketSize(g, t) * (ra / (a + rivalAppeal(g, t) + 0.3));
    }
  }

  if (warmup) return;

  // ---- Money ----
  const L = emptyLedger();
  const circ = printed + g.national;
  const fairAd = fairAdRate(y);
  const adFill = clamp((fairAd / g.adRate) ** 1.4, 0, 1.4);
  L.cover = circ * 6 * g.price;
  L.carriers = L.cover * 0.25;
  // Advertisers shy away from a paper nobody believes.
  const repute = 0.55 + 0.6 * (g.trust / 100);
  L.ads = (circ / 1000) * g.adRate * adFill * adIndex(y) * adGoodwill(g) * modK(g, 'ads') * repute;
  L.classified = (circ / 1000) * fairAd * classifieds(y) * adIndex(y);
  const online = digitalTotal(g);
  L.digitalAds = online * digitalAdYield(y) * adGoodwill(g) * repute;
  if (g.holdings.paywall) {
    const pay = online * payingShare(y) * clamp((g.trust / 70) ** 2, 0.05, 1.4) * clamp((fairSub(y) / g.subPrice) ** 1.2, 0.2, 2.5) * (g.holdings.newsletter ? 1.25 : 1);
    L.subs = (pay * g.subPrice) / 4.33;
  } else if (g.holdings.newsletter) {
    L.subs = (online * payingShare(y) * 0.3 * clamp((g.trust / 70) ** 2, 0.05, 1.4) * fairSub(y)) / 4.33;
  }
  const reach = clamp(audience(g) / (statePop(y) * 0.45), 0, 1);
  for (const id of ['radio', 'tv', 'podcast'] as HoldingId[]) if (g.holdings[id]) L.broadcast += broadcastIncome(id, y, reach);
  // Owned rivals keep printing under their old name.
  for (const r of g.rivals) if (r.owned && r.alive) L.cover += r.readers * 6 * fairPrice(y) * 0.5;

  const ink = g.plants.reduce((a, p) => a + PRESSES[p.press].inkK, 0) / Math.max(1, g.plants.length);
  L.newsprint = circ * 6 * paperCost(y) * ink * modK(g, 'newsprint');
  L.wages = g.reporters * wage(y) + g.factCheck * wage(y) * 1.2 + g.towns.filter((t) => t.bureau).length * wage(y) * 0.6;
  L.plants = g.plants.reduce((a, p) => a + PLANT_UPKEEP + PRESSES[p.press].upkeep, 0);
  L.routes = g.routes.reduce((a, r) => a + VEHICLES[r.vehicle].upkeep * r.count, 0);
  L.holdings = (Object.keys(g.holdings) as HoldingId[]).reduce((a, h) => a + (g.holdings[h] ? HOLDINGS[h].upkeep : 0), 0) + g.markets.filter(Boolean).length * MARKET_UPKEEP;
  L.interest = (g.debt * interestRate(g)) / 52;
  // Pressmen, circulation clerks and ad sales grow with the press run, and
  // management overhead grows faster than the paper does.
  L.other = 100 + circ * 6 * (0.03 + 0.07 * clamp(circ / 30000, 0, 1)) + 0.005 * circ ** 1.5;
  const net = income(L) - expenses(L);
  g.cash += net;
  g.week = L;
  addLedger(g.period, L);
  addLedger(g.yearLedger, L);
  g.peakAudience = Math.max(g.peakAudience, audience(g));
  g.peakShare = Math.max(g.peakShare, homeShare(g));
}

function addLedger(a: Ledger, b: Ledger): void {
  for (const k of Object.keys(a) as (keyof Ledger)[]) a[k] += b[k];
}

export function interestRate(g: Game): number {
  const v = Math.max(1, valuation(g));
  return 0.05 + clamp(g.debt / v, 0, 1) * 0.06;
}

/** What the business is worth: a multiple of yearly profit plus what it owns. */
export function valuation(g: Game): number {
  const yearly = (income(g.lastYear) - expenses(g.lastYear)) || (income(g.week) - expenses(g.week)) * 52;
  const assets =
    g.plants.reduce((a, p) => a + PLANT_COST * 0.5 + PRESSES[p.press].cost * 0.4, 0) +
    g.routes.reduce((a, r) => a + VEHICLES[r.vehicle].cost * r.count * 0.3, 0) +
    (Object.keys(g.holdings) as HoldingId[]).reduce((a, h) => a + (g.holdings[h] ? HOLDINGS[h].cost * 0.5 : 0), 0);
  return Math.max(0, yearly * 7) + assets + audience(g) * 4;
}

/** Your stake: your share of the company, plus cash, less debt. */
export function netWorth(g: Game): number {
  return valuation(g) * g.ownership + (g.cash - g.debt) * g.ownership;
}

export function creditLimit(g: Game): number {
  return Math.max(25000, valuation(g) * 0.5);
}

// ---- Scale ------------------------------------------------------------------

export const SCALES = ['Local', 'Regional', 'Statewide', 'National'];

export function servedTowns(g: Game): number[] {
  return g.towns.map((t, i) => (t.readers > 50 ? i : -1)).filter((i) => i >= 0);
}

export function scaleOf(g: Game): number {
  if (g.markets.filter(Boolean).length >= 2 && audience(g) > 0) return 3;
  const served = servedTowns(g);
  const pop = statePop(g.year);
  const servedPop = served.reduce((a, t) => a + townPop(TOWNS[t]!, g.year), 0);
  const onlineWide = g.holdings.website && digitalTotal(g) > pop * digitalReach(g.year) * 0.15;
  if (served.length >= 11 || servedPop >= pop * 0.6 || onlineWide) return 2;
  if (served.length >= 4) return 1;
  return 0;
}

// ---- The turn: desk, reactions, the weeks between --------------------------

/** The date of an edition, early in the period: "Tuesday, March 4, 1924". */
export function editionDate(year: number): string {
  const y = Math.floor(year);
  const doy = Math.floor((year - y) * 365);
  const months = [31, y % 4 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let m = 0;
  let d = doy;
  while (m < 11 && d >= months[m]!) d -= months[m++]!;
  const day = d + 1;
  // Zeller's congruence.
  const mm = m + 1 < 3 ? m + 13 : m + 1;
  const yy = m + 1 < 3 ? y - 1 : y;
  const h = (day + Math.floor((13 * (mm + 1)) / 5) + yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400)) % 7;
  const wd = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][h]!;
  return `${wd}, ${names[m]} ${day}, ${y}`;
}

/** The night desk's date: a day early in the period, so editions do not all fall on New Year's Day. */
export function deskDate(g: { year: number; turn: number }): string {
  return editionDate(Math.floor(g.year) + (((g.turn * 97) % 300) + 15) / 365 + (g.year % 1));
}

export function shortDate(year: number): string {
  const y = Math.floor(year);
  const m = Math.min(11, Math.floor((year - y) * 12));
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m]} ${y}`;
}

function fill(g: Game, s: string, town: number): string {
  const strongest = g.rivals.filter((r) => r.alive && !r.owned).sort((a, b) => b.readers - a.readers)[0];
  const y = Math.floor(g.year);
  const map: Record<string, string> = {
    town: TOWNS[town]!.name,
    TOWN: TOWNS[town]!.name.toUpperCase(),
    mayor: mayorOf(town, y),
    chief: chiefOf(town, y),
    governor: governorAt(y),
    rival: strongest?.name ?? 'The Clarion',
    capital: 'Kingsferry',
    city: 'Port Ashby',
    college: 'Oriel College',
  };
  for (const sec of ['store', 'bank', 'mill', 'rail', 'tonic', 'auto', 'realty', 'grocer', 'tech'] as Sector[]) map[sec] = advertiserName(sec, y);
  return s.replace(/\{(\w+)\}/g, (m, k: string) => map[k] ?? m);
}

function storyTown(g: Game, s: StoryDef): number | undefined {
  if (s.town !== undefined) {
    const t = g.towns[s.town]!;
    const near = servedTowns(g).some((u) => townDistance(u, s.town!) < 16);
    return t.readers > 50 || near || g.scale >= 2 ? s.town : undefined;
  }
  if (s.scope !== 'local') return g.home;
  const served = servedTowns(g);
  if (!served.length) return g.home;
  // Weighted by readers, so bigger towns make more news.
  const total = served.reduce((a, t) => a + Math.sqrt(g.towns[t]!.readers), 0);
  let r = rand(g) * total;
  for (const t of served) {
    r -= Math.sqrt(g.towns[t]!.readers);
    if (r <= 0) return t;
  }
  return served[served.length - 1];
}

function checkerNote(g: Game, truth: boolean, src: Source): string | undefined {
  if (g.factCheck <= 0 || src === 'verified' || src === 'wire') return undefined;
  const right = rand(g) < (g.factCheck >= 2 ? 0.9 : 0.72);
  const says = right ? truth : !truth;
  return says
    ? pick(g, ['Checker: the paper trail looks real.', 'Checker: a second source confirms it, off the record.', 'Checker: dates and names all check out.'])
    : pick(g, ['Checker: the source has an axe to grind.', 'Checker: cannot confirm a single detail.', 'Checker: the documents look doctored.']);
}

/** Desk items per edition: more reporters, more news. */
export function deskSize(g: Game): number {
  const access = g.modifiers.some((m) => m.kind === 'access' && m.until > g.year) ? 1 : 0;
  return clamp(4 + Math.floor(g.reporters / 3) + (g.year >= 1920 ? 1 : 0) - access, 4, 8);
}

/** Fill the night desk with this edition's items: held ones first, then fresh tips. */
export function dealDesk(g: Game): void {
  const y = Math.floor(g.year);
  const held = g.desk.filter((d) => d.held);
  const items: DeskItem[] = [];
  for (const h of held) {
    h.held = false;
    // Holding a story a night teaches the desk more about it.
    if (h.truth) h.src = h.src === 'rumor' ? 'single' : 'verified';
    else h.src = h.src === 'single' ? 'rumor' : h.src;
    h.note = h.truth ? 'Held a night: the story firmed up.' : 'Held a night: the sources went quiet.';
    // A rival may have run it in the meantime.
    const def = STORIES.find((s) => s.id === h.id)!;
    if (h.truth && rand(g) < 0.18 + def.weight * 0.05) {
      h.scooped = true;
      h.note = `Scooped: ${fill(g, '{rival}', h.town)} ran it first.`;
    }
    items.push(h);
  }
  const want = deskSize(g);
  const pool = STORIES.filter((s) => s.from <= y && y <= s.to && !items.some((i) => i.id === s.id) && (s.repeat ? (g.used[s.id] ?? -99) < g.turn - 1 : g.used[s.id] === undefined));
  const scored = pool.map((s) => ({ s, w: s.weight * (s.repeat ? 1 : 2.2) * (s.to - s.from < 12 ? 2 : 1) * (0.5 + rand(g)) })).sort((a, b) => b.w - a.w);
  // At most two stories of a kind per night, unless the wire runs dry.
  const perCat = (c: string) => items.filter((i) => storyOf(i).cat === c).length;
  const deferred: typeof scored = [];
  for (const entry of scored) {
    if (perCat(entry.s.cat) >= 2) deferred.push(entry);
    else tryAdd(entry.s);
  }
  for (const entry of deferred) tryAdd(entry.s);
  g.desk = items;
  g.checksLeft = checksPerNight(g);
  meet(g, 'check');
  for (const it of items) {
    const def = storyOf(it);
    if (def.src === 'release') meet(g, 'release');
    if (def.base) meet(g, 'numbers');
    if (def.astro) meet(g, 'feed');
  }

  function tryAdd(s: StoryDef): void {
    if (items.length >= want || items.some((i) => i.id === s.id)) return;
    const town = storyTown(g, s);
    if (town === undefined) return;
    const truth = rand(g) < (s.truth ?? SOURCE_TRUTH[s.src]);
    items.push({
      key: g.nextKey++,
      id: s.id,
      town,
      src: s.src,
      brief: fill(g, s.brief, town),
      heads: s.heads.map((h) => ({ tone: h[0] as Tone, text: fill(g, h.slice(2), town) })),
      truth,
      held: false,
      note: checkerNote(g, truth, s.src),
    });
    g.used[s.id] = g.turn;
  }
}

// ---- Media literacy ---------------------------------------------------------

/** Checks a night: a couple, more with reporters and a fact-check desk. */
export function checksPerNight(g: Game): number {
  return 2 + Math.floor(g.reporters / 4) + g.factCheck;
}

/** The copy desk explains a trap the first time it shows up. */
export function meet(g: Game, id: LitId): void {
  if (g.met[id]) return;
  g.met[id] = true;
  const l = LESSONS[id];
  g.inbox.push({ title: l.name, text: `${l.intro}  -- ${copyChief(g.year)}`, kind: 'lesson' });
}

function record(g: Game, id: LitId, good: boolean, ex: string): void {
  const r = g.lit[id];
  if (good) {
    r.good++;
    r.goodEx ??= `${Math.floor(g.year)}: ${ex}`;
  } else {
    r.bad++;
    r.badEx ??= `${Math.floor(g.year)}: ${ex}`;
  }
  g.log.push({ year: g.year, kind: good ? 'lesson' : 'slip', text: ex });
}

/** A headline that claims more than its evidence: lurid, or loud on a weak source. */
export function overclaims(item: DeskItem, head: number): boolean {
  const tone = item.heads[head]!.tone;
  if (item.src === 'release') return false;
  return tone === 'L' || (tone !== 'S' && (item.src === 'single' || item.src === 'rumor'));
}

/** True if the headline uses a striking number without its base. */
export function rawNumber(item: DeskItem, head: number): boolean {
  return storyOf(item).raw?.includes(head) ?? false;
}

const CHECK_STEPS = ['Investigate', 'Find', 'Trace'];

/** The next SIFT step a check on this item would take, or undefined when done. */
export function nextCheck(item: DeskItem): string | undefined {
  return CHECK_STEPS[item.checks?.length ?? 0];
}

/**
 * Spend a check on a desk item. Steps go in order: who the source is, whether
 * anyone else has it, and where the claim starts. Returns the finding.
 */
export function checkItem(g: Game, key: number): string | undefined {
  const it = g.desk.find((d) => d.key === key);
  if (!it || g.checksLeft <= 0) return undefined;
  const step = it.checks?.length ?? 0;
  if (step >= CHECK_STEPS.length) return undefined;
  const def = storyOf(it);
  const t = it.truth;
  const sure = (p: number) => (rand(g) < p ? t : !t);
  let line: string;
  if (step === 0) {
    if (def.src === 'release') line = `Who benefits? Sent by ${def.who ?? releaseSender(g, def)}.`;
    else if (def.astro) line = sure(0.75) ? 'Source: real people, with real histories, are posting it.' : 'Source: most posts come from accounts with no history.';
    else if (it.src === 'verified') line = 'Source: your own reporter saw it.';
    else if (it.src === 'wire') line = 'Source: the State Wire, a careful service.';
    else line = sure(0.7) ? pick(g, ['Source: the tipster saw it firsthand.', 'Source: the tipster has been right before.']) : pick(g, ['Source: the tipster has a grudge against them.', 'Source: the tipster heard it secondhand.']);
  } else if (step === 1) {
    const others = sure(0.8);
    line = others ? 'Find: other papers are chasing it too.' : 'Find: no one else has anything on it.';
    if (others && it.src === 'rumor') it.src = 'single';
  } else {
    if (def.base) line = `Trace: the number is ${def.base}.`;
    else if (sure(0.9)) {
      line = def.src === 'release' ? 'Trace: the claims match the public record.' : 'Trace: it goes back to a record you can see.';
      if (it.src !== 'release') it.src = 'verified';
    } else {
      line = def.astro ? 'Trace: the trend was started by a few hundred new accounts.' : def.src === 'release' ? 'Trace: the figures appear nowhere but the release.' : 'Trace: it goes back to nothing anyone can show.';
      if (it.src !== 'release') it.src = 'rumor';
    }
  }
  it.checks = [...(it.checks ?? []), line];
  g.checksLeft--;
  return line;
}

function releaseSender(g: Game, def: StoryDef): string {
  if (def.adv) return `${advertiserName(def.adv, Math.floor(g.year))}, which gains if you print it`;
  if (def.power === 'governor') return `the governor's office, which gains if you print it`;
  if (def.power) return `city hall, which gains if you print it`;
  return 'its publicity office, which gains if you print it';
}

export function storyOf(item: DeskItem): StoryDef {
  return STORIES.find((s) => s.id === item.id)!;
}

/** Rough effect hints for the desk: sales, trust and lean arrows. */
export function headHint(g: Game, item: DeskItem, head: number): { sales: number; trust: number; slant: number; angers: boolean; pays: number } {
  const def = storyOf(item);
  const tone = item.heads[head]!.tone;
  const fx = TONE_FX[tone];
  const p = SOURCE_TRUTH[item.src];
  const angers = (def.adv !== undefined || def.power !== undefined) && (!def.angers || def.angers.includes(tone));
  return {
    sales: def.weight * 0.04 + fx.heat * heatPull(g.year) * 0.6 + (item.scooped ? -0.08 : 0),
    trust: (tone === 'S' ? 0.8 : tone === 'P' ? 0.3 : tone === 'L' ? -1.5 : -0.8) - (1 - p) * (4 + 6 * fx.heat) - (overclaims(item, head) ? 0.7 : 0) - (rawNumber(item, head) ? 0.9 : 0),
    slant: fx.slant,
    angers,
    pays: def.pay && !angers ? def.pay : 0,
  };
}

/** Send the edition to press: apply the night desk's choices and write the reaction report. */
export function publish(g: Game, c: Choice): Reaction {
  const d = DIFFICULTIES.find((x) => x.id === g.difficulty) ?? DIFFICULTIES[2]!;
  const y = g.year;
  const before = g.trust;
  const usual = printTotal(g) + g.national;
  const letters: string[] = [];
  const notes: string[] = [];
  const outcomes: string[] = [];
  const served = servedTowns(g);
  const anyTown = () => (served.length ? pick(g, served) : g.home);
  const letter = (kind: string, town = anyTown()) => {
    const l = LETTERS[kind];
    if (l) letters.push(pick(g, l).replace(/\{town\}/g, TOWNS[town]!.name));
  };
  let salesK = 0;
  let editionHeat = 0;
  let editionSlant = 0;
  let wsum = 0;
  const run: { item: DeskItem; head: number; w: number }[] = [];
  if (c.lead) run.push({ item: g.desk.find((i) => i.key === c.lead!.key)!, head: c.lead.head, w: 1 });
  for (const f of c.folds) run.push({ item: g.desk.find((i) => i.key === f.key)!, head: f.head, w: 0.4 });

  for (const { item, head, w } of run) {
    if (!item) continue;
    const def = storyOf(item);
    const tone = item.heads[head]!.tone;
    const fx = TONE_FX[tone];
    const lead = w === 1;
    editionHeat += fx.heat * w;
    editionSlant += fx.slant * w;
    wsum += w;
    salesK += (def.weight * 0.04 + fx.heat * heatPull(y) * 0.6) * w * (item.scooped ? 0.4 : 1);
    // Coverage mix and local interest.
    const ci = CATS.indexOf(def.cat);
    for (let i = 0; i < CATS.length; i++) g.mix[i] = g.mix[i]! * (1 - 0.12 * w) + (i === ci ? 0.12 * w : 0);
    if (def.scope === 'local') g.towns[item.town]!.buzz += 0.12 * w * (def.weight / 3) * (1 + fx.heat * 0.5);
    // Tone itself.
    let dt = tone === 'S' ? 0.8 : tone === 'P' ? 0.3 : tone === 'L' ? -1.5 : -0.8;
    dt *= w;
    const headText = item.heads[head]!.text;
    const checked = (item.checks?.length ?? 0) > 0;
    // Headline versus story: claiming more than the evidence costs trust even when true.
    if (overclaims(item, head)) {
      dt -= 0.7 * w;
      letter('overclaim', item.town);
      meet(g, 'headline');
      record(g, 'headline', false, `"${headText}" claimed more than its story.`);
    } else if (tone === 'S' && (item.src === 'single' || item.src === 'rumor')) record(g, 'headline', true, `"${headText}" kept to what was known.`);
    // Press releases: a flattering headline on an unchecked release is copying, not reporting.
    if (def.src === 'release') {
      if (tone !== 'S' && !checked) {
        dt -= 0.6 * w;
        letter('release', item.town);
        notes.push('Readers recognize the press release behind your story.');
        record(g, 'release', false, `Ran a release as news: "${headText}".`);
      } else record(g, 'release', true, `Asked who benefits before "${headText}".`);
    }
    // Numbers without a base.
    if (def.base) {
      if (rawNumber(item, head)) {
        dt -= 0.9 * w;
        salesK += 0.02 * w;
        letter('numbers', item.town);
        notes.push(`The statistics office points out the base: ${def.base}.`);
        record(g, 'numbers', false, `"${headText}" left out the base.`);
      } else record(g, 'numbers', true, `"${headText}" gave the base.`);
    }
    // The feed: fake trends and outrage bait.
    if (def.astro && !item.truth) record(g, 'feed', false, `Fell for a fake trend: "${headText}".`);
    if (y >= 2008 && tone === 'L') {
      g.modifiers.push({ kind: 'referral', k: 1 + 0.15 * w, until: y + 0.5 });
      let lost = 0;
      for (const t of g.towns) {
        const n = Math.round(t.digital * 0.03 * w);
        t.digital -= n;
        lost += n;
      }
      dt -= 0.4 * w;
      letter('bait');
      notes.push(`Outrage travels: ${shareCount(g, w)} shares, but ${lost.toLocaleString('en-US')} paying readers cancel.`);
      meet(g, 'feed');
      record(g, 'feed', false, `Outrage bait: "${headText}".`);
    }
    if (item.truth) {
      if (def.ifTrue && (item.src === 'single' || item.src === 'rumor' || def.truth !== undefined)) outcomes.push(fill(g, def.ifTrue, item.town));
      if (def.quill && lead && (tone === 'S' || tone === 'P') && item.src !== 'release') {
        dt += 2.5;
        notes.push('Readers credit the paper for digging.');
        if (rand(g) < 0.45) {
          g.quills++;
          g.inbox.push({ title: 'Golden Quill', text: `The State Press Club gives ${g.paper} its Golden Quill for "${item.heads[head]!.text}".`, kind: 'award' });
          g.log.push({ year: y, kind: 'award', text: `Golden Quill for "${item.heads[head]!.text}".` });
          for (const t of g.towns) t.tenure += 0.5;
        }
        letter('right', item.town);
      }
    } else {
      // Wrong. How wrong depends on how hard the headline leaned on it.
      const hit = (tone === 'S' ? 2.5 : 6 + 5 * fx.heat) * w * d.scrutiny;
      dt -= hit;
      g.errors++;
      outcomes.push(fill(g, def.ifFalse ?? 'The story falls apart within the week; the paper prints a correction.', item.town));
      g.log.push({ year: y, kind: 'error', text: `Wrong: "${item.heads[head]!.text}".` });
      letter('wrong', item.town);
      if (def.power && (!def.angers || def.angers.includes(tone)) && tone !== 'S') {
        const suit = Math.round((8000 + usual * 3) * (lead ? 1 : 0.5) / 500) * 500;
        g.cash -= suit;
        notes.push(`Libel settlement: $${suit.toLocaleString('en-US')}.`);
        g.log.push({ year: y, kind: 'money', text: `Paid a $${suit.toLocaleString('en-US')} libel settlement.` });
      }
    }
    // Trust is slow to build near the top and quick to lose from a height.
    g.trust = clamp(g.trust + (dt > 0 ? dt * ((100 - g.trust) / 60) : dt * (0.5 + g.trust / 100)), 0, 100);
    // Who gets angry.
    const angers = !def.angers || def.angers.includes(tone);
    if (def.adv) {
      const a = adv(g, def.adv);
      if (angers) {
        const years = 1 + def.weight * 0.3 + fx.heat;
        a.pulledUntil = Math.max(a.pulledUntil, y + years);
        notes.push(`${advertiserName(def.adv, y)} pulls its advertising for ${years < 1.6 ? 'a year' : `${Math.round(years)} years`}.`);
      } else {
        a.happyUntil = Math.max(a.happyUntil, y + 1.5);
        notes.push(`${advertiserName(def.adv, y)} likes the coverage and buys more space.`);
      }
      if (def.pay && !angers) {
        g.cash += def.pay;
        notes.push(`Paid placement: +$${def.pay.toLocaleString('en-US')}.`);
      }
    }
    if (def.power && angers) {
      g.angry[def.power] = y + 2;
      g.modifiers.push({ kind: 'access', k: 1, until: y + Math.min(2, g.step * 0.9) });
      const who = def.power === 'mayor' ? `Mayor ${mayorOf(item.town, Math.floor(y))}` : def.power === 'chief' ? `Chief ${chiefOf(item.town, Math.floor(y))}` : `Governor ${governorAt(Math.floor(y))}`;
      notes.push(`${who} shuts your reporters out (one fewer tip a night for a while).`);
    }
    if (fx.slant < 0) letter('reformFan', served.find((t) => TOWNS[t]!.lean < -0.2) ?? anyTown());
    if (fx.slant < 0) letter('reformFoe', served.find((t) => TOWNS[t]!.lean > 0.2) ?? anyTown());
    if (fx.slant > 0) letter('orderFan', served.find((t) => TOWNS[t]!.lean > 0.2) ?? anyTown());
    if (fx.slant > 0) letter('orderFoe', served.find((t) => TOWNS[t]!.lean < -0.2) ?? anyTown());
    if (lead && def.scope === 'local' && item.town !== g.home) letter('local', item.town);
  }

  // Checks that kept a false story off the front page, or a fake trend out of the paper.
  for (const item of g.desk) {
    if (run.some((r) => r.item === item) || c.hold.includes(item.key)) continue;
    const def = storyOf(item);
    if (!item.truth && (item.checks?.length ?? 0) >= 2) {
      record(g, def.astro ? 'feed' : 'check', true, `Checked and spiked: "${item.heads[0]!.text}".`);
      if (def.weight >= 3) {
        notes.push(`${fill(g, '{rival}', item.town)} runs the story you checked and spiked. It falls apart by noon.`);
        g.trust = clamp(g.trust + 1.2, 0, 100);
        letter('checked', item.town);
      }
    }
  }
  for (const { item } of run) if (item && !item.truth && !(item.checks?.length) && item.src !== 'verified' && item.src !== 'wire') record(g, 'check', false, `Ran unchecked: "${item.heads[0]!.text}".`);

  // Big true stories that were spiked can turn up in a rival's paper.
  for (const item of g.desk) {
    if (run.some((r) => r.item === item) || c.hold.includes(item.key)) continue;
    const def = storyOf(item);
    if (item.truth && def.weight >= 4 && rand(g) < 0.5) {
      notes.push(`${fill(g, '{rival}', item.town)} runs the ${def.cat} story you spiked.`);
      g.trust = clamp(g.trust - 0.6, 0, 100);
      for (const r of g.rivals) if (r.alive && !r.owned) r.quality *= 1.01;
    }
  }
  for (const item of g.desk) item.held = c.hold.includes(item.key);
  g.desk = g.desk.filter((i) => i.held);

  const lead = c.lead ? run[0] : undefined;
  if (wsum > 0) {
    g.heat = g.heat * 0.82 + 0.18 * (editionHeat / wsum);
    g.lean = clamp(g.lean * 0.88 + 0.12 * (editionSlant / wsum), -1, 1);
  }
  const leadTone = lead ? lead.item.heads[lead.head]!.tone : '';
  if (!lead || (storyOf(lead.item).weight <= 2 && leadTone === 'S')) {
    letter('dull');
    salesK -= 0.03;
  } else if (leadTone === 'S') letter('sober');
  else if (leadTone === 'P') letter('punchy');
  else if (leadTone === 'L') letter('lurid');
  g.buzz += salesK * 0.6;
  const sold = Math.round(usual * (1 + salesK));
  const shares = g.year >= 2008 ? Math.round(digitalTotal(g) * (0.02 + editionHeat * 0.08) * (1 + g.heat)) : 0;
  g.heatSum += g.heat;
  g.leanSum += g.lean;
  g.editions++;
  g.lastLead = lead ? lead.item.heads[lead.head]!.text : '(no front-page story)';
  g.lastTone = leadTone;
  g.log.push({ year: y, kind: 'edition', text: g.lastLead });
  const r: Reaction = { year: y, sold, usual: Math.round(usual), shares, trustBefore: before, trustAfter: g.trust, letters: letters.slice(0, 4), notes, outcomes };
  g.reaction = r;
  g.weeksLeft = Math.max(1, Math.round(g.step * 52));
  g.periodWeeks = g.weeksLeft;
  g.period = emptyLedger();
  return r;
}

function shareCount(g: Game, w: number): string {
  return Math.round(digitalTotal(g) * (0.05 + 0.1 * w) * (1 + g.heat)).toLocaleString('en-US');
}

function adv(g: Game, s: Sector): Advertiser {
  let a = g.advertisers.find((x) => x.sector === s);
  if (!a) {
    a = { sector: s, share: SECTOR_YEARS[s][2], pulledUntil: 0, happyUntil: 0 };
    g.advertisers.push(a);
  }
  return a;
}

/** One week between editions: business, events, year-end books. Returns true when the next edition is due. */
export function stepWeek(g: Game): boolean {
  if (g.over || g.weeksLeft <= 0) return true;
  simulateWeek(g);
  g.year += 1 / 52;
  g.weeksLeft--;
  if (Math.floor(g.year) > g.ledgerYear) {
    g.lastYear = g.yearLedger;
    g.yearLedger = emptyLedger();
    g.ledgerYear = Math.floor(g.year);
  }
  g.modifiers = g.modifiers.filter((m) => m.until > g.year);
  events(g);
  // Out of money: the bank covers it while it will, then it is over.
  if (g.cash < 0) {
    const room = creditLimit(g) - g.debt;
    if (room > -g.cash) {
      const loan = Math.ceil((-g.cash + 5000) / 5000) * 5000;
      g.debt += loan;
      g.cash += loan;
      g.inbox.push({ title: 'The bank covers you', text: `Cash ran out. The bank lends $${loan.toLocaleString('en-US')} at ${(interestRate(g) * 100).toFixed(1)}%.`, kind: 'warn' });
      g.log.push({ year: g.year, kind: 'money', text: `Emergency loan of $${loan.toLocaleString('en-US')}.` });
    } else {
      endGame(g, 'bankrupt');
      return true;
    }
  }
  const sc = scaleOf(g);
  if (sc > g.scale) {
    g.scale = sc;
    g.inbox.push({ title: `${SCALES[sc]} paper`, text: scaleText(g, sc), kind: 'scale' });
    g.log.push({ year: g.year, kind: 'scale', text: `${g.paper} becomes a ${SCALES[sc]!.toLowerCase()} paper.` });
  }
  if (g.year >= g.end) {
    endGame(g, 'end');
    return true;
  }
  return g.weeksLeft <= 0;
}

function scaleText(g: Game, sc: number): string {
  if (sc === 1) return `${g.paper} now reaches four towns. The county reads you over breakfast.`;
  if (sc === 2) return `${g.paper} is read across the State of Verdance. Governors return your calls.`;
  return `${g.paper} is a national name, read on both coasts.`;
}

/** After the last week of a period: snapshot for the replay, then deal the next desk. */
export function nextEdition(g: Game): void {
  if (g.over) return;
  g.turn++;
  snapshot(g);
  dealDesk(g);
}

export function snapshot(g: Game): void {
  const links: [number, number][] = [];
  for (const r of g.routes) {
    const p = routePlan(r, g.year).path;
    for (let i = 1; i < p.length; i++) {
      const a = Math.min(p[i - 1]!, p[i]!);
      const b = Math.max(p[i - 1]!, p[i]!);
      if (a !== b && !links.some(([x, y]) => x === a && y === b)) links.push([a, b]);
    }
  }
  g.history.push({
    year: g.year,
    share: g.towns.map((t, i) => {
      const m = marketSize(g, i) + townPop(TOWNS[i]!, g.year) * digitalReach(g.year);
      return Math.round(clamp((t.readers + t.digital) / Math.max(1, m), 0, 1) * 100);
    }),
    links,
    print: Math.round(printTotal(g)),
    digital: Math.round(digitalTotal(g)),
    national: Math.round(g.national),
    cash: Math.round(g.cash),
    worth: Math.round(netWorth(g)),
    trust: Math.round(g.trust),
    lead: g.lastLead,
    tone: g.lastTone,
    scale: g.scale,
  });
}

// ---- Events --------------------------------------------------------------------

interface EventDef {
  id: string;
  from: number;
  to: number;
  /** Chance per week while in the window (fixed-year events use 1). */
  p: number;
  title: string;
  text: (g: Game) => string;
  apply?: (g: Game) => void;
  when?: (g: Game) => boolean;
}

const EVENTS: EventDef[] = [
  { id: 'linotype', from: 1893, to: 1900, p: 0.02, title: 'Linotype machines arrive', text: () => 'Hot-metal typesetting comes to Verdance. Composing costs fall; every desk can set more news.', apply: (g) => g.modifiers.push({ kind: 'newsprint', k: 0.9, until: g.year + 20 }) },
  { id: 'paperpanic', from: 1893, to: 1897, p: 0.01, title: 'Panic on the exchange', text: () => 'Banks fail back east. Merchants cut their advertising.', apply: (g) => g.modifiers.push({ kind: 'ads', k: 0.75, until: g.year + 2 }) },
  { id: 'yellow', from: 1895, to: 1905, p: 0.01, title: 'Circulation war', text: (g) => `${rivalName(g)} slashes its price and prints a screaming front page every day.`, apply: (g) => boostRival(g, 1.12) },
  { id: 'warboom1917', from: 1917, to: 1918.5, p: 0.05, title: 'War news sells', text: () => 'Families want news from the front. Every edition sells out.', apply: (g) => g.modifiers.push({ kind: 'demand', k: 1.15, until: g.year + 1.5 }) },
  { id: 'newsprint1920', from: 1919, to: 1922, p: 0.03, title: 'Newsprint shortage', text: () => 'Paper mills cannot keep up. The price of newsprint doubles.', apply: (g) => g.modifiers.push({ kind: 'newsprint', k: 1.7, until: g.year + 1.5 }) },
  { id: 'radiofad', from: 1924, to: 1928, p: 0.02, title: 'Radio sets in every parlor', text: () => 'Families hear the news before your paper lands. Some stop buying.', apply: (g) => g.modifiers.push({ kind: 'demand', k: 0.95, until: g.year + 6 }) },
  { id: 'depression', from: 1930, to: 1931, p: 0.08, title: 'Hard times', text: () => 'The Depression bites. Stores fail and advertising dries up.', apply: (g) => g.modifiers.push({ kind: 'ads', k: 0.65, until: g.year + 4 }) },
  { id: 'warboom1942', from: 1942, to: 1943, p: 0.06, title: 'Wartime newsprint rationing', text: () => 'Pages are cut to save paper. Readers want every word.', apply: (g) => { g.modifiers.push({ kind: 'newsprint', k: 1.4, until: g.year + 3 }); g.modifiers.push({ kind: 'demand', k: 1.1, until: g.year + 3 }); } },
  { id: 'eveningdeath', from: 1955, to: 1965, p: 0.02, title: 'Afternoon papers dying', text: () => 'TV news at six kills the evening edition. Morning papers that adapt survive.', apply: (g) => killWeakestRival(g) },
  { id: 'strike1963', from: 1960, to: 1978, p: 0.006, title: 'Pressmen strike', text: () => 'The pressmen walk out for three weeks. Readers drift to TV.', apply: (g) => { g.cash -= 3 * (income(g.week) - expenses(g.week) > 0 ? income(g.week) * 0.6 : 5000); for (const t of g.towns) t.readers *= 0.92; } },
  { id: 'oil1973', from: 1973.8, to: 1975, p: 0.05, title: 'Oil shock', text: () => 'Fuel prices soar. Every delivery truck costs more to run.', apply: (g) => g.modifiers.push({ kind: 'newsprint', k: 1.25, until: g.year + 2 }) },
  { id: 'chain', from: 1981, to: 1995, p: 0.012, title: 'A chain buys a rival', text: (g) => `Meridian Media buys ${rivalName(g)} and cuts its newsroom in half.`, apply: (g) => { const r = strongestRival(g); if (r) r.quality *= 0.8; } },
  { id: 'offer1', from: 1984, to: 2025, p: 0.006, title: 'A buyout offer', text: (g) => `Meridian Media wants to buy ${g.paper}.`, when: (g) => !g.offer && netWorth(g) > 500000, apply: (g) => { g.offer = { buyer: g.year < 2010 ? 'Meridian Media' : 'Alder Capital', price: Math.round((valuation(g) * 1.3) / 10000) * 10000 }; } },
  { id: 'craigs', from: 2000, to: 2003, p: 0.04, title: 'Free classifieds take the want ads', text: () => 'A free website now lists every job, car and apartment. Classified pages empty out.' },
  { id: 'dotbust', from: 2001, to: 2002, p: 0.06, title: 'The dot-com bubble bursts', text: () => 'Startups fold and online ad prices crash.', apply: (g) => g.modifiers.push({ kind: 'ads', k: 0.85, until: g.year + 2 }) },
  { id: 'recession2008', from: 2008.7, to: 2009.5, p: 0.08, title: 'The Great Recession', text: () => 'Car dealers and realtors stop advertising almost overnight.', apply: (g) => g.modifiers.push({ kind: 'ads', k: 0.7, until: g.year + 3 }) },
  { id: 'feedboost', from: 2011, to: 2013, p: 0.04, title: 'The feed loves news', text: () => 'Social feeds send floods of readers to news sites. Heat travels fastest.', apply: (g) => g.modifiers.push({ kind: 'referral', k: 1.6, until: g.year + 4 }) },
  { id: 'pivot', from: 2016, to: 2019, p: 0.04, title: 'The algorithm changes', text: () => 'The big feed decides to show "friends and family" first. Referral traffic to news sites falls by half overnight.', apply: (g) => g.modifiers.push({ kind: 'referral', k: 0.5, until: g.year + 6 }) },
  { id: 'pandemic', from: 2020.2, to: 2020.6, p: 0.2, title: 'Pandemic', text: () => 'Readers flock to local news; advertisers vanish.', apply: (g) => { g.modifiers.push({ kind: 'ads', k: 0.6, until: g.year + 1.2 }); g.modifiers.push({ kind: 'demand', k: 1.1, until: g.year + 1 }); } },
  { id: 'slop', from: 2023, to: 2026, p: 0.04, title: 'Machine-written news floods the feeds', text: () => 'Endless synthetic articles bury real reporting. Readers start looking for names they trust.', apply: (g) => g.modifiers.push({ kind: 'referral', k: 0.7, until: g.year + 8 }) },
  { id: 'desert', from: 2012, to: 2030, p: 0.01, title: 'A paper closes', text: (g) => `${rivalName(g, true)} prints its last edition. Its town becomes a news desert.`, apply: (g) => killWeakestRival(g) },
];

function rivalName(g: Game, weakest = false): string {
  const alive = g.rivals.filter((r) => r.alive && !r.owned).sort((a, b) => (weakest ? a.readers - b.readers : b.readers - a.readers));
  return alive[0]?.name ?? 'A rival';
}
function strongestRival(g: Game): Rival | undefined {
  return g.rivals.filter((r) => r.alive && !r.owned).sort((a, b) => b.readers - a.readers)[0];
}
function boostRival(g: Game, k: number): void {
  const r = strongestRival(g);
  if (r) r.quality *= k;
}
function killWeakestRival(g: Game): void {
  const r = g.rivals.filter((x) => x.alive && !x.owned).sort((a, b) => a.readers - b.readers)[0];
  if (r) {
    r.alive = false;
    g.log.push({ year: g.year, kind: 'event', text: `${r.name} closes.` });
  }
}

function events(g: Game): void {
  const y = g.year;
  // Eras and new technology.
  for (const e of ERAS) {
    if (y >= e.from && !g.fired[`era-${e.id}`]) {
      g.fired[`era-${e.id}`] = true;
      g.inbox.push({ title: e.name, text: e.blurb, kind: 'era' });
      g.log.push({ year: y, kind: 'era', text: `A new era: ${e.name}.` });
    }
  }
  for (const id of Object.keys(VEHICLES) as VehicleId[]) {
    const v = VEHICLES[id];
    if (y >= v.from && !g.fired[`tech-${id}`]) {
      g.fired[`tech-${id}`] = true;
      g.inbox.push({ title: `New: ${v.name}`, text: `${v.name}s can now carry ${v.capacity.toLocaleString('en-US')} copies at ${v.mph} mph. Build a route from the Build menu.`, kind: 'trade' });
    }
    if (y >= v.until && !g.fired[`retire-${id}`] && v.until < 9999) {
      g.fired[`retire-${id}`] = true;
      const n = g.routes.filter((r) => r.vehicle === id).length;
      if (n) g.inbox.push({ title: `${v.name}s retired`, text: `${v.name} service has ended. ${n} of your routes stopped running: rebuild them with newer vehicles.`, kind: 'warn' });
    }
  }
  for (const id of PRESS_ORDER) {
    const p = PRESSES[id];
    if (y >= p.from && !g.fired[`tech-${id}`]) {
      g.fired[`tech-${id}`] = true;
      g.inbox.push({ title: `New: ${p.name}`, text: `${p.name}s print ${p.capacity.toLocaleString('en-US')} copies a morning, cheaper per copy. Upgrade a plant from the Build menu.`, kind: 'trade' });
    }
  }
  for (const id of Object.keys(HOLDINGS) as HoldingId[]) {
    const h = HOLDINGS[id];
    if (y >= h.from && !g.fired[`tech-${id}`]) {
      g.fired[`tech-${id}`] = true;
      g.inbox.push({ title: `New: ${h.name}`, text: h.blurb, kind: 'trade' });
    }
  }
  for (const e of EVENTS) {
    if (g.fired[e.id] || y < e.from || y > e.to) continue;
    if (e.when && !e.when(g)) continue;
    if (rand(g) < e.p || y + 1 / 52 > e.to) {
      g.fired[e.id] = true;
      const text = e.text(g);
      e.apply?.(g);
      if (e.id !== 'offer1') g.inbox.push({ title: e.title, text, kind: 'news' });
      g.log.push({ year: y, kind: 'event', text: `${e.title}: ${text}` });
    }
  }
  // The board, once outsiders own most of the company.
  if (g.ownership < 0.5 && !g.board && rand(g) < 0.004) {
    const cut = Math.max(1, Math.round(g.reporters * 0.2));
    g.board = { cut };
  }
}

// ---- Player actions -----------------------------------------------------------

export function buildPlant(g: Game, town: number, press: PressId = 'flatbed'): boolean {
  if (g.plants.some((p) => p.town === town)) return false;
  const cost = PLANT_COST + PRESSES[press].cost;
  if (g.cash < cost || PRESSES[press].from > g.year) return false;
  g.cash -= cost;
  g.plants.push({ town, press });
  g.log.push({ year: g.year, kind: 'build', text: `Printing plant opens in ${TOWNS[town]!.name}.` });
  return true;
}

export function upgradePress(g: Game, town: number, press: PressId): boolean {
  const p = g.plants.find((x) => x.town === town);
  if (!p || PRESS_ORDER.indexOf(press) <= PRESS_ORDER.indexOf(p.press) || PRESSES[press].from > g.year) return false;
  const cost = PRESSES[press].cost - PRESSES[p.press].cost * 0.3;
  if (g.cash < cost) return false;
  g.cash -= cost;
  p.press = press;
  g.log.push({ year: g.year, kind: 'build', text: `${PRESSES[press].name} installed in ${TOWNS[town]!.name}.` });
  return true;
}

export function upgradeCost(g: Game, town: number, press: PressId): number {
  const p = g.plants.find((x) => x.town === town);
  return p ? Math.round(PRESSES[press].cost - PRESSES[p.press].cost * 0.3) : PRESSES[press].cost;
}

export function closePlant(g: Game, town: number): boolean {
  if (g.plants.length <= 1) return false;
  const i = g.plants.findIndex((p) => p.town === town);
  if (i < 0) return false;
  g.cash += PRESSES[g.plants[i]!.press].cost * 0.25;
  g.plants.splice(i, 1);
  g.routes = g.routes.filter((r) => r.plant !== town);
  g.log.push({ year: g.year, kind: 'build', text: `Plant in ${TOWNS[town]!.name} closed.` });
  return true;
}

export function openBureau(g: Game, town: number): boolean {
  const t = g.towns[town]!;
  if (t.bureau || g.cash < BUREAU_COST) return false;
  g.cash -= BUREAU_COST;
  t.bureau = true;
  g.log.push({ year: g.year, kind: 'build', text: `Bureau opens in ${TOWNS[town]!.name}.` });
  return true;
}

export function closeBureau(g: Game, town: number): void {
  g.towns[town]!.bureau = false;
}

export function buyHolding(g: Game, id: HoldingId): boolean {
  const h = HOLDINGS[id];
  if (g.holdings[id] || g.year < h.from || g.cash < h.cost || (h.needs && !g.holdings[h.needs])) return false;
  g.cash -= h.cost;
  g.holdings[id] = true;
  g.log.push({ year: g.year, kind: 'build', text: `Launched: ${h.name}.` });
  return true;
}

export function sellHolding(g: Game, id: HoldingId): void {
  if (!g.holdings[id]) return;
  g.holdings[id] = false;
  g.cash += HOLDINGS[id].cost * 0.5;
  for (const k of Object.keys(HOLDINGS) as HoldingId[]) if (HOLDINGS[k].needs === id) g.holdings[k] = false;
  g.log.push({ year: g.year, kind: 'build', text: `Sold: ${HOLDINGS[id].name}.` });
}

export function canEnterMarkets(g: Game): boolean {
  return g.scale >= 2 && g.year >= 1925;
}

export function enterMarket(g: Game, i: number): boolean {
  if (g.markets[i] || !canEnterMarkets(g) || g.cash < MARKET_ENTRY) return false;
  g.cash -= MARKET_ENTRY;
  g.markets[i] = true;
  g.log.push({ year: g.year, kind: 'build', text: `National edition enters ${MARKETS[i]!.name}.` });
  return true;
}

export function rivalPrice(g: Game, r: Rival): number {
  return Math.round((30000 + r.readers * 40 * (0.6 + r.quality * 0.5)) / 1000) * 1000;
}

export function buyRival(g: Game, i: number): boolean {
  const r = g.rivals[i];
  if (!r || !r.alive || r.owned) return false;
  const price = rivalPrice(g, r);
  if (g.cash < price) return false;
  g.cash -= price;
  r.owned = true;
  g.log.push({ year: g.year, kind: 'build', text: `Bought ${r.name}.` });
  // Some readers in a one-paper town feel less served.
  g.trust = clamp(g.trust - 1.5, 0, 100);
  return true;
}

export function borrow(g: Game, amount: number): boolean {
  if (g.debt + amount > creditLimit(g)) return false;
  g.debt += amount;
  g.cash += amount;
  g.log.push({ year: g.year, kind: 'money', text: `Borrowed $${amount.toLocaleString('en-US')}.` });
  return true;
}

export function repay(g: Game, amount: number): boolean {
  const a = Math.min(amount, g.debt, Math.max(0, g.cash));
  if (a <= 0) return false;
  g.debt -= a;
  g.cash -= a;
  return true;
}

/** Sell or buy back a tenth of the company. */
export function shareBlockPrice(g: Game): number {
  return Math.round((Math.max(20000, valuation(g)) * 0.1) / 1000) * 1000;
}

export function sellShares(g: Game): boolean {
  if (g.ownership <= 0.15) return false;
  const p = Math.round(shareBlockPrice(g) * 0.9);
  g.cash += p;
  g.ownership = Math.round((g.ownership - 0.1) * 100) / 100;
  g.log.push({ year: g.year, kind: 'money', text: `Sold 10% of the company to investors for $${p.toLocaleString('en-US')}.` });
  if (g.ownership < 0.5) g.inbox.push({ title: 'Outside control', text: 'Investors now own most of the company. The board can make demands, and can remove you.', kind: 'warn' });
  return true;
}

export function buyShares(g: Game): boolean {
  const p = Math.round(shareBlockPrice(g) * 1.1);
  if (g.ownership >= 1 || g.cash < p) return false;
  g.cash -= p;
  g.ownership = Math.min(1, Math.round((g.ownership + 0.1) * 100) / 100);
  g.log.push({ year: g.year, kind: 'money', text: `Bought back 10% of the company for $${p.toLocaleString('en-US')}.` });
  return true;
}

export function answerBoard(g: Game, accept: boolean): void {
  if (!g.board) return;
  if (accept) {
    g.reporters = Math.max(1, g.reporters - g.board.cut);
    g.log.push({ year: g.year, kind: 'money', text: `The board cuts ${g.board.cut} reporters.` });
  } else if (g.ownership < 0.35) {
    g.board = undefined;
    endGame(g, 'ousted');
    return;
  } else {
    g.trust = clamp(g.trust + 1, 0, 100);
    g.log.push({ year: g.year, kind: 'money', text: 'You refuse the board\'s cuts.' });
  }
  g.board = undefined;
}

export function answerOffer(g: Game, accept: boolean): void {
  if (!g.offer) return;
  if (accept) {
    g.cash += g.offer.price * g.ownership;
    g.log.push({ year: g.year, kind: 'money', text: `Sold ${g.paper} to ${g.offer.buyer} for $${g.offer.price.toLocaleString('en-US')}.` });
    g.offer = undefined;
    endGame(g, 'sold');
    return;
  }
  g.log.push({ year: g.year, kind: 'money', text: `Turned down ${g.offer.buyer}'s offer of $${g.offer.price.toLocaleString('en-US')}.` });
  g.offer = undefined;
}

// ---- The end -------------------------------------------------------------------

export function endGame(g: Game, reason: EndReason): void {
  if (g.over) return;
  g.over = reason;
  snapshot(g);
  g.log.push({ year: g.year, kind: 'era', text: endLine(reason, g) });
}

function endLine(reason: EndReason, g: Game): string {
  switch (reason) {
    case 'retired': return `You retire from ${g.paper}.`;
    case 'end': return `${g.paper} reaches ${Math.floor(g.year)} under your hand.`;
    case 'bankrupt': return `${g.paper} goes bankrupt.`;
    case 'ousted': return 'The board removes you as publisher.';
    case 'sold': return `You sell ${g.paper}.`;
  }
}

/** The sixteen jobs a retiring publisher can be offered, worst to best. */
export const RANKS = [
  'Newsstand Sweeper',
  'Fish-wrap Hawker',
  'Paperboy',
  'Copy Runner',
  'Proofreader',
  'Stringer',
  'Obituary Writer',
  'Beat Reporter',
  'Columnist',
  'City Editor',
  'Managing Editor',
  'Editor-in-Chief',
  'Publisher of Record',
  'Press Baron',
  'Dean of the Fourth Estate',
  'Conscience of the Nation',
];

export interface Verdict {
  score: number;
  rank: number;
  title: string;
  character: string;
  wealth: number;
  reach: number;
  trust: number;
  independence: number;
  worth: number;
  lines: string[];
}

export function verdict(g: Game): Verdict {
  const d = DIFFICULTIES.find((x) => x.id === g.difficulty) ?? DIFFICULTIES[2]!;
  const worth = g.over === 'bankrupt' ? 0 : g.over === 'sold' ? Math.max(0, g.cash - g.debt) : Math.max(0, netWorth(g));
  const wealth = clamp(((Math.log10(Math.max(1, worth)) - 4.7) / (10 - 4.7)) * 100, 0, 100);
  // Reach: the best share of the state's news readers the paper ever had, plus national readers.
  const reach = clamp((g.peakShare / 0.6) * 100 + Math.min(15, g.markets.filter(Boolean).length * 2.5), 0, 100);
  const trust = g.trust;
  const independence = g.over === 'sold' ? 0 : g.ownership * 100;
  const quill = Math.min(8, g.quills * 2);
  let score = 0.32 * wealth + 0.26 * reach + 0.26 * trust + 0.16 * independence + quill;
  if (g.over === 'bankrupt') score *= 0.35;
  if (g.over === 'ousted') score *= 0.6;
  // A short career counts for less.
  const years = Math.max(1, g.year - g.start);
  score *= clamp(0.55 + years / 60, 0.55, 1);
  score = clamp(score * d.score, 0, 100);
  // The top posts go only to papers people believed.
  const cap = g.trust >= 75 ? 15 : g.trust >= 65 ? 14 : g.trust >= 50 ? 13 : g.trust >= 35 ? 11 : 9;
  const rank = clamp(Math.floor((score / 100) * RANKS.length), 0, cap);
  const heat = g.editions ? g.heatSum / g.editions : g.heat;
  const lean = g.editions ? g.leanSum / g.editions : g.lean;
  let character = 'a steady local daily';
  if (g.trust >= 68 && heat < 0.3) character = 'a paper of record';
  else if (g.quills >= 2 && g.trust >= 55) character = 'a muckraking paper';
  else if (heat >= 0.55 && g.trust < 40) character = 'a gutter rag';
  else if (heat >= 0.5) character = 'a yellow paper';
  else if (lean <= -0.4) character = 'a Reform party organ';
  else if (lean >= 0.4) character = 'an Order party organ';
  else if (g.trust < 35) character = 'a paper nobody believed';
  else if (heat < 0.15 && g.trust < 60) character = 'a dull but harmless sheet';
  const yrs = Math.round(years);
  const lines = [
    g.over === 'bankrupt' ? `After ${yrs} years, ${g.paper} went under.` : g.over === 'sold' ? `After ${yrs} years you sold ${g.paper}.` : g.over === 'ousted' ? `After ${yrs} years, the board showed you the door.` : `After ${yrs} years at the helm of ${g.paper},`,
    `history remembers it as ${character}.`,
    `The press world offers you the post of ${RANKS[rank]}.`,
  ];
  return { score: Math.round(score), rank, title: RANKS[rank]!, character, wealth: Math.round(wealth), reach: Math.round(reach), trust: Math.round(trust), independence: Math.round(independence), worth, lines };
}

// ---- Save and load -------------------------------------------------------------

export const SAVE_KEY = 'natyalipi.masthead.save';

export function saveGame(g: Game): string {
  return JSON.stringify(g, (_k, v) => (v === Infinity ? '__inf' : v));
}

export function loadGame(json: string): Game | undefined {
  try {
    const g = JSON.parse(json, (_k, v) => (v === '__inf' ? Infinity : v)) as Game;
    if (!(g && g.version === 1 && Array.isArray(g.towns))) return undefined;
    // Saves from before the copy desk.
    g.lit ??= emptyLit();
    g.met ??= {};
    g.checksLeft ??= 0;
    return g;
  } catch {
    return undefined;
  }
}
