import { ADS, type AdDef, BALANCE, type BalanceDef, COLUMN, LESSON_IDS, LESSONS, type LessonId, copyChief, type PhotoDef, type PhotoKind, PHOTOS } from './cases';
import { type Goal, type Medal, MEDALS, type Metric, OWNERS, SANDBOX_GOALS, type Scenario, SCENARIOS } from './scenarios';
import { STORIES, type StoryDef } from './stories';
import { BEATS, buildWorld, type City, nodeDistance, randomRegion, type Site, SITES, terrainFactor, type World } from './world';

/**
 * The rules of Morning Dispatch! II, with no drawing, so tests and the
 * autoplayer can run whole scenarios headless.
 *
 * News is cargo. Bureaus at news sites file copy; wires carry it, going
 * stale as it travels; papers print it for towns with their own tastes.
 * Independent papers on the line pay to use it. Company 0 is the player and
 * 1..3 are the rival owners, all under the same rules, all listed on the
 * same stock market. Every few months a budget meeting stops the clock.
 */

export interface Paper {
  city: number;
  /** Local reporters. */
  staff: number;
  readers: number;
  /** Years in print, which readers grow used to. */
  age: number;
  /** Lift from a good front page; fades. */
  buzz: number;
  /** Copy that arrived last week per beat, 0..1. */
  fill: number[];
  quality: number;
  profit: number;
}

export interface Wire {
  a: number;
  b: number;
  /** Index into WIRES. */
  kind: number;
  /** Columns carried last week. */
  load: number;
}

export interface Bureau {
  site: number;
  level: number;
}

export interface Company {
  owner: number;
  name: string;
  cash: number;
  debt: number;
  trust: number;
  heat: number;
  price: number;
  papers: Paper[];
  wires: Wire[];
  bureaus: Bureau[];
  clients: number[];
  tech: string[];
  /** Pays a national agency for thin copy on every beat. */
  agency: boolean;
  /** Percent of profit paid out to shareholders. */
  dividend: number;
  /** Shares held by each owner (0..3), out of 100. The rest is public. */
  holders: number[];
  /** Bought back by the company. */
  treasury: number;
  sharePrice: number;
  /** Money each owner has outside the company. */
  personal: number;
  margin: number;
  alive: boolean;
  profitYear: number;
  lastYear: number;
  profitTrend: number;
  week: Ledger;
}

export interface Ledger {
  copies: number;
  ads: number;
  fees: number;
  other: number;
  print: number;
  staff: number;
  bureaus: number;
  wires: number;
  office: number;
  interest: number;
}
export const emptyLedger = (): Ledger => ({ copies: 0, ads: 0, fees: 0, other: 0, print: 0, staff: 0, bureaus: 0, wires: 0, office: 0, interest: 0 });
export const income = (l: Ledger) => l.copies + l.ads + l.fees + l.other;
export const costs = (l: Ledger) => l.print + l.staff + l.bureaus + l.wires + l.office + l.interest;

export interface CityState {
  pop: number;
  /** 0..100: how well the town keeps an eye on itself. */
  civic: number;
  /** The old family paper: its strength (0 when it is gone) and readers. */
  indie: number;
  indieReaders: number;
}

export interface LogEntry {
  year: number;
  kind: 'build' | 'deal' | 'market' | 'desk' | 'town' | 'era' | 'medal' | 'good' | 'slip';
  text: string;
}

export interface Snapshot {
  year: number;
  /** Company with the most readers per city, or -1. */
  owner: number[];
  civic: number[];
  readers: number;
  trust: number;
  value: number;
  wires: [number, number, number][];
  lead: string;
}

export interface StoryItem {
  id: string;
  city: number;
  brief: string;
  heads: [string, string, string];
  /** Filed by our own bureau, or picked up second-hand. */
  own: boolean;
  truth: boolean;
}

export interface PhotoCase {
  kind: 'photo';
  id: string;
  truth: PhotoKind;
  looked: number[];
  looks: number;
}
export interface AdCase {
  kind: 'ad';
  id: string;
  fee: number;
}
export interface BalanceCase {
  kind: 'balance';
  id: string;
  called: number[];
  calls: number;
}
export type DeskCase = PhotoCase | AdCase | BalanceCase;

export interface Meeting {
  stories: StoryItem[];
  special?: DeskCase;
}

export interface Result {
  title: string;
  good: boolean;
  lines: string[];
  trustBefore: number;
  trustAfter: number;
  letters: string[];
}

export interface Popup {
  kind: 'news' | 'lesson' | 'medal' | 'trade' | 'warn' | 'rival';
  title: string;
  text: string;
  owner?: number;
}

export type EndReason = 'time' | 'gold' | 'bankrupt' | 'ousted' | 'retired';

export interface Game {
  version: 1;
  scenario: string;
  sandboxSeed: number;
  difficulty: number;
  rng: number;
  year: number;
  start: number;
  end: number;
  week: number;
  cities: CityState[];
  companies: Company[];
  meeting?: Meeting;
  result?: Result;
  weeksToMeeting: number;
  used: Record<string, number>;
  fired: Record<string, boolean>;
  met: Partial<Record<LessonId, boolean>>;
  lessons: Record<LessonId, { good: number; bad: number; ex?: string }>;
  /** Unlabelled ads not yet found out: advertiser id and when it breaks. */
  hidden: { id: string; at: number }[];
  /** General business climate, 1 is ordinary. */
  boom: number;
  boomUntil: number;
  takeovers: number;
  medal?: Medal;
  log: LogEntry[];
  history: Snapshot[];
  inbox: Popup[];
  lead: string;
  over?: EndReason;
  /** Highest warning already given about someone buying into the player's company. */
  raidWarned: number;
}

// ---- Tables ------------------------------------------------------------------------

export interface WireKind {
  name: string;
  from: number;
  /** Dollars per unit of map. */
  cost: number;
  upkeep: number;
  /** Columns a week before copy starts to queue. */
  cap: number;
  /** How far copy goes before it is stale. */
  reach: number;
}
export const WIRES: WireKind[] = [
  { name: 'Telegraph', from: 1900, cost: 1500, upkeep: 3, cap: 60, reach: 30 },
  { name: 'Teletype', from: 1920, cost: 2300, upkeep: 4, cap: 130, reach: 48 },
  { name: 'Coaxial line', from: 1950, cost: 3400, upkeep: 6, cap: 280, reach: 80 },
  { name: 'Microwave relay', from: 1972, cost: 4600, upkeep: 7, cap: 600, reach: 130 },
  { name: 'Fiber', from: 1992, cost: 6000, upkeep: 8, cap: 2500, reach: 300 },
];

export interface Tech {
  id: string;
  name: string;
  from: number;
  cost: number;
  upkeep: number;
  blurb: string;
}
export const TECHS: Tech[] = [
  { id: 'rotary', name: 'Color rotary presses', from: 1908, cost: 90000, upkeep: 60, blurb: 'Comics on Sunday. Printing costs fall by a sixth.' },
  { id: 'telephoto', name: 'Telephoto desk', from: 1935, cost: 120000, upkeep: 120, blurb: 'Pictures by wire. Papers read better, and you get an extra look on the photo desk.' },
  { id: 'radio', name: 'Radio newscasts', from: 1928, cost: 160000, upkeep: 150, blurb: 'Your headlines on the air: income from every town that reads your copy, until television.' },
  { id: 'offset', name: 'Offset printing', from: 1962, cost: 260000, upkeep: 100, blurb: 'Printing costs fall by a fifth.' },
  { id: 'tv', name: 'Television bureau', from: 1953, cost: 420000, upkeep: 500, blurb: 'Film at six. Good money for forty years.' },
  { id: 'cold', name: 'Computer typesetting', from: 1978, cost: 380000, upkeep: 100, blurb: 'Office costs fall by a third. Some very skilled people lose their trade.' },
  { id: 'web', name: 'Websites', from: 1996, cost: 300000, upkeep: 400, blurb: 'Read anywhere, for very little money per reader. Slows the slide in readers.' },
  { id: 'members', name: 'Reader memberships', from: 2008, cost: 150000, upkeep: 200, blurb: 'Readers who trust you pay you directly. Worth little unless they do.' },
];

type Keys = [number, number][];
function curve(k: Keys, y: number): number {
  if (y <= k[0]![0]) return k[0]![1];
  for (let i = 1; i < k.length; i++) {
    const [y1, v1] = k[i]!;
    if (y <= y1) {
      const [y0, v0] = k[i - 1]!;
      return v0 + ((v1 - v0) * (y - y0)) / (y1 - y0);
    }
  }
  return k[k.length - 1]![1];
}
/** Share of a town that buys some paper. */
export const reach = (y: number) => curve([[1900, 0.3], [1925, 0.4], [1950, 0.4], [1975, 0.33], [1995, 0.26], [2006, 0.2], [2015, 0.13], [2030, 0.08]], y);
/** Weekly advertising per reader. */
export const adYield = (y: number) => curve([[1900, 0.12], [1925, 0.15], [1955, 0.2], [1985, 0.27], [2000, 0.28], [2008, 0.19], [2015, 0.13], [2030, 0.1]], y);
/** Everything else that competes for the morning. */
export const elsewhere = (y: number) => curve([[1900, 0.12], [1925, 0.16], [1945, 0.24], [1960, 0.36], [1990, 0.46], [2005, 0.6], [2015, 0.8], [2030, 0.9]], y);
export const wage = (y: number) => curve([[1900, 90], [1925, 130], [1955, 240], [1985, 420], [2005, 460], [2030, 480]], y);
/** Weekly newsprint and delivery per reader. */
export const paperCost = (y: number) => curve([[1900, 0.12], [1950, 0.13], [1990, 0.16], [2030, 0.22]], y);
/** What a week's papers fairly cost. */
export const fairPrice = (y: number) => curve([[1900, 0.2], [1950, 0.26], [1990, 0.4], [2030, 0.8]], y);
/** Prices of buildings and wires rise with the years. */
export const costK = (y: number) => curve([[1900, 1], [1925, 1.25], [1955, 1.7], [1985, 2.8], [2010, 3], [2030, 3]], y);

export const DIFFICULTIES = [
  { name: 'Cub', cash: 1.35, rivals: 0.7 },
  { name: 'Publisher', cash: 1, rivals: 1 },
  { name: 'Baron', cash: 0.8, rivals: 1.35 },
];

export const MEETING_WEEKS = 34;
export const DESERT = 30;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function rand(g: { rng: number }): number {
  let t = (g.rng = (g.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(g: Game, list: readonly T[]): T => list[Math.floor(rand(g) * list.length)]!;

// ---- Look-ups ------------------------------------------------------------------------

export function scenarioOf(g: { scenario: string; sandboxSeed: number }): Scenario {
  const s = SCENARIOS.find((x) => x.id === g.scenario);
  if (s) return s;
  return {
    id: 'sandbox', name: 'Open Country', start: 1910, end: 1950, region: randomRegion(g.sandboxSeed), cash: 260000, own: 55, rivals: [0, 1, 2, 3], rivalK: 0.8, papers: [2],
    brief: 'A region nobody has wired yet, forty years, and three other people with the same idea.', theme: 'Build whatever you like.', goals: SANDBOX_GOALS,
  };
}
export const worldOf = (g: Game): World => buildWorld(scenarioOf(g).region);
export const cityDef = (g: Game, i: number): City => worldOf(g).nodes[i] as City;
export const nodeName = (g: Game, i: number): string => worldOf(g).nodes[i]!.name;
export const isCity = (g: Game, i: number): boolean => i < g.cities.length;
export const me = (g: Game): Company => g.companies[0]!;
export const paperIn = (c: Company, city: number): Paper | undefined => c.papers.find((p) => p.city === city);
export const paperName = (g: Game, k: number, city: number): string => `The ${nodeName(g, city)} ${k === 0 ? 'Dispatch' : OWNERS[g.companies[k]!.owner]!.title}`;
export const hasTech = (c: Company, id: string): boolean => c.tech.includes(id);
export const readersOf = (c: Company): number => c.papers.reduce((a, p) => a + p.readers, 0);
export const publicShares = (c: Company): number => 100 - c.treasury - c.holders.reduce((a, b) => a + b, 0);
export function bestWire(year: number): number {
  let k = 0;
  WIRES.forEach((w, i) => {
    if (year >= w.from) k = i;
  });
  return k;
}

/** Nodes a company can already send copy between (papers, bureaus, clients and anything on its wires). */
export function network(c: Company): Set<number> {
  const s = new Set<number>();
  for (const p of c.papers) s.add(p.city);
  for (const b of c.bureaus) s.add(b.site);
  for (const w of c.wires) {
    s.add(w.a);
    s.add(w.b);
  }
  return s;
}

interface Paths {
  /** Travel time from the source to each node, Infinity when not joined. */
  time: number[];
  via: number[];
}
/** Fastest copy paths from one node over a company's wires. */
export function pathsFrom(g: Game, c: Company, from: number): Paths {
  const w = worldOf(g);
  const n = w.nodes.length;
  const time = new Array<number>(n).fill(Infinity);
  const via = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  time[from] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && time[i]! < Infinity && (u < 0 || time[i]! < time[u]!)) u = i;
    if (u < 0) break;
    done[u] = true;
    c.wires.forEach((e, k) => {
      const v = e.a === u ? e.b : e.b === u ? e.a : -1;
      if (v < 0) return;
      const kind = WIRES[e.kind]!;
      const jam = Math.max(1, e.load / kind.cap);
      const t = time[u]! + (nodeDistance(w, u, v) / kind.reach) * jam;
      if (t < time[v]!) {
        time[v] = t;
        via[v] = k;
      }
    });
  }
  return { time, via };
}

/** Is any wire carrying more than it can? */
export const jammed = (c: Company): Wire | undefined => c.wires.find((w) => w.load > WIRES[w.kind]!.cap);

// ---- New game ------------------------------------------------------------------------

export interface NewGame {
  scenario?: string;
  difficulty?: number;
  seed?: number;
}

export function newGame(o: NewGame = {}): Game {
  const seed = (o.seed ?? 1) >>> 0;
  const base = { scenario: o.scenario ?? 'firstwire', sandboxSeed: seed % 9973 };
  const sc = scenarioOf(base);
  const diff = DIFFICULTIES[o.difficulty ?? 1]!;
  const world = buildWorld(sc.region);
  const g: Game = {
    version: 1, ...base, difficulty: o.difficulty ?? 1, rng: seed, year: sc.start, start: sc.start, end: sc.end, week: 0,
    cities: [], companies: [], weeksToMeeting: 12, used: {}, fired: {}, met: {},
    lessons: Object.fromEntries(LESSON_IDS.map((id) => [id, { good: 0, bad: 0 }])) as Game['lessons'],
    hidden: [], boom: 1, boomUntil: 0, takeovers: 0, log: [], history: [], inbox: [], lead: '', raidWarned: 0,
  };
  for (let i = 0; i < world.nCities; i++) {
    const c = world.nodes[i] as City;
    const late = sc.start >= 2000;
    g.cities.push({ pop: c.pop, civic: late ? 48 : 55, indie: (0.3 + rand(g) * 0.16) * (late ? 0.8 : 1), indieReaders: 0 });
  }
  const mk = (owner: number, name: string, cash: number, own: number): Company => ({
    owner, name, cash, debt: 0, trust: 55, heat: 0, price: Math.round(fairPrice(sc.start) * 100) / 100, papers: [], wires: [], bureaus: [], clients: [], tech: [], agency: false, dividend: 20,
    holders: [0, 0, 0, 0], treasury: 0, sharePrice: 1000, personal: Math.round(cash * (owner === 3 ? 0.55 : 0.12)), margin: 0, alive: true, profitYear: 0, lastYear: 0, profitTrend: 0, week: emptyLedger(),
  });
  g.companies.push(mk(-1, 'Morning Dispatch Company', sc.cash * diff.cash, sc.own));
  g.companies[0]!.holders[0] = sc.own;
  for (const t of TECHS) if (t.from < sc.start - 12 && t.id !== 'radio') g.companies[0]!.tech.push(t.id);
  // Rivals open with papers in the towns you do not hold.
  const free = [...g.cities.keys()].filter((i) => !sc.papers.includes(i)).sort((a, b) => g.cities[b]!.pop - g.cities[a]!.pop);
  sc.rivals.slice(0, 3).forEach((o2, n) => {
    const def = OWNERS[o2]!;
    const c = mk(o2, def.company, sc.cash * def.cash * sc.rivalK * diff.rivals, 0);
    c.holders[n + 1] = o2 === 3 ? 50 : 42;
    c.trust = 55 - def.heat * 20 + (def.staff - 2) * 3;
    c.heat = def.heat;
    c.tech = [...g.companies[0]!.tech];
    const count = sc.start < 1910 ? 1 : 2;
    for (let j = 0; j < count; j++) {
      const at = free[(n + j * sc.rivals.length) % free.length]!;
      if (!paperIn(c, at)) c.papers.push(newPaper(at, def.staff, 6));
    }
    g.companies.push(c);
  });
  for (const p of sc.papers) me(g).papers.push(newPaper(p, 2, 8));
  // Later scenarios begin with your papers already joined up.
  const k = bestWire(sc.start - 8);
  for (const c of g.companies) {
    for (let i = 1; i < c.papers.length; i++) c.wires.push({ a: c.papers[0]!.city, b: c.papers[i]!.city, kind: k, load: 0 });
    if (c !== g.companies[0] || sc.start > 1910) {
      const s = nearestSite(g, c);
      if (s !== undefined) {
        c.bureaus.push({ site: s, level: 1 });
        c.wires.push({ a: nearestIn(g, c, s), b: s, kind: k, load: 0 });
      }
    }
  }
  for (let i = 0; i < 90; i++) simulate(g, true);
  for (const c of g.companies) {
    c.lastYear = c.profitTrend * 52;
    c.sharePrice = Math.max(5, companyValue(c) / 100);
  }
  g.year = sc.start;
  g.log.push({ year: g.year, kind: 'era', text: `${me(g).name} sets out to wire the region.` });
  snapshot(g);
  return g;
}

export const newPaper = (city: number, staff: number, age = 0): Paper => ({ city, staff, readers: 0, age, buzz: 0, fill: BEATS.map(() => 0), quality: 0, profit: 0 });

function nearestIn(g: Game, c: Company, node: number): number {
  const w = worldOf(g);
  let best = c.papers[0]?.city ?? 0;
  for (const p of network(c)) if (p !== node && nodeDistance(w, p, node) < nodeDistance(w, best, node)) best = p;
  return best;
}
function nearestSite(g: Game, c: Company): number | undefined {
  const w = worldOf(g);
  let best: number | undefined;
  let bd = Infinity;
  for (let s = g.cities.length; s < w.nodes.length; s++) {
    if (c.bureaus.some((b) => b.site === s)) continue;
    const d = nodeDistance(w, nearestIn(g, c, s), s);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

// ---- The weekly business ----------------------------------------------------------------

/** What a company's papers get over the wires, and how loaded the wires are. */
function runWires(g: Game, c: Company): Map<number, number[]> {
  const out = new Map<number, number[]>();
  const w = worldOf(g);
  const loads = c.wires.map(() => 0);
  const ends = [...c.papers.map((p) => p.city), ...c.clients];
  const copy = new Map<number, number[]>(ends.map((e) => [e, BEATS.map(() => 0)]));
  const agency = c.agency ? 2.2 : 0;
  for (const b of c.bureaus) {
    const p = pathsFrom(g, c, b.site);
    const site = w.nodes[b.site] as Site;
    // Two companies at one site share the stories.
    const rivals = g.companies.filter((o) => o !== c && o.alive && o.bureaus.some((x) => x.site === b.site)).length;
    const yieldK = b.level * (rivals ? 0.8 : 1);
    for (const e of ends) {
      const t = p.time[e]!;
      if (!Number.isFinite(t)) continue;
      const fresh = Math.exp(-t * 0.8);
      const into = copy.get(e)!;
      SITES[site.kind].supply.forEach((v, i) => {
        into[i] = into[i]! + v * yieldK * fresh;
      });
      // Every wire on the way carries it.
      let at = e;
      for (let guard = 0; at !== b.site && guard < 40; guard++) {
        const k = p.via[at]!;
        if (k < 0) break;
        loads[k] = loads[k]! + 7 * b.level;
        at = c.wires[k]!.a === at ? c.wires[k]!.b : c.wires[k]!.a;
      }
    }
  }
  c.wires.forEach((e, i) => {
    e.load += (loads[i]! - e.load) * 0.5;
  });
  for (const e of ends) out.set(e, copy.get(e)!.map((v) => 1 - Math.exp(-(v + agency) / 5.5)));
  return out;
}

/** How good a paper is for its town, 0 to about 1.2. */
export function paperQuality(taste: number[], fill: number[], staff: number, pop: number, photo: boolean): number {
  const copy = taste.reduce((a, t, i) => a + t * fill[i]!, 0);
  const local = 1 - Math.exp(-(staff * 1.15) / (1 + Math.sqrt(pop) * 0.13));
  return 0.14 + copy * 0.52 + local * 0.42 + (photo ? 0.05 : 0);
}

function appealOf(g: Game, c: Company, p: Paper): number {
  const y = g.year;
  const priceK = clamp((fairPrice(y) / c.price) ** 1.1, 0.25, 1.7);
  const loud = 1 + c.heat * curve([[1900, 0.28], [1930, 0.2], [1960, 0.06], [1995, 0.14], [2015, 0.32]], y);
  return p.quality * (0.45 + c.trust / 95) * priceK * loud * (0.65 + 0.35 * Math.min(1, p.age / 4)) * (1 + p.buzz);
}

export function simulate(g: Game, warmup = false): void {
  const y = g.year;
  const w = worldOf(g);
  const nC = g.cities.length;
  const fills = g.companies.map((c) => (c.alive ? runWires(g, c) : undefined));
  const clientOf = new Array<number>(nC).fill(-1);
  g.companies.forEach((c, k) => {
    if (c.alive) for (const t of c.clients) clientOf[t] = k;
  });
  // Papers: quality, then a share of each town's readers.
  const byCity: { c: Company; p: Paper; a: number }[][] = g.cities.map(() => []);
  g.companies.forEach((c, k) => {
    if (!c.alive) return;
    for (const p of c.papers) {
      p.fill = fills[k]!.get(p.city)!;
      p.quality = paperQuality((w.nodes[p.city] as City).taste, p.fill, p.staff, g.cities[p.city]!.pop, hasTech(c, 'telephoto'));
      byCity[p.city]!.push({ c, p, a: appealOf(g, c, p) });
      c.week = c.week ?? emptyLedger();
    }
  });
  const fee = new Array<number>(g.companies.length).fill(0);
  for (let i = 0; i < nC; i++) {
    const town = g.cities[i]!;
    const def = w.nodes[i] as City;
    const k = clientOf[i]!;
    const cf = k >= 0 ? fills[k]!.get(i)! : undefined;
    const help = cf ? def.taste.reduce((a, t, b) => a + t * cf[b]!, 0) : 0;
    const indieA = town.indie > 0 ? town.indie * (1 + help * 0.85) * 0.95 : 0;
    const market = town.pop * 1000 * reach(y) * (0.82 + 0.36 * (town.civic / 100));
    const total = byCity[i]!.reduce((a, x) => a + x.a, 0) + indieA + elsewhere(y);
    for (const x of byCity[i]!) {
      const web = hasTech(x.c, 'web') ? 1.12 : 1;
      x.p.readers += (market * (x.a / total) * web - x.p.readers) * 0.05;
      x.p.age += 1 / 52;
      x.p.buzz *= 0.965;
    }
    const indieT = market * (indieA / total);
    town.indieReaders += (indieT - town.indieReaders) * 0.05;
    // Family papers wither when a chain has the town, and faster as advertising moves away.
    if (town.indie > 0 && !warmup) {
      const need = town.pop * 1000 * reach(y) * 0.12;
      const strain = town.indieReaders < need ? 0.0011 : 0;
      const age = curve([[1900, 0], [1975, 0.0001], [1995, 0.0003], [2006, 0.0009], [2030, 0.0012]], y);
      town.indie -= (strain + age) * (k >= 0 ? 0.3 : 1);
      if (town.indie < 0.12) {
        town.indie = 0;
        town.indieReaders = 0;
        for (const c of g.companies) c.clients = c.clients.filter((t) => t !== i);
        note(g, 'town', `The family paper in ${def.name} prints its last edition.`);
        if (!g.fired[`indie${i}`]) {
          g.fired[`indie${i}`] = true;
          g.inbox.push({ kind: 'news', title: `A paper closes in ${def.name}`, text: `The old family paper in ${def.name} has printed its last edition. ${byCity[i]!.length ? 'The chains have the town to themselves now.' : 'Nobody covers the town now. Watch what happens to it.'}` });
        }
      }
    }
    if (k >= 0) fee[k] = fee[k]! + town.indieReaders * 0.16 * (0.25 + help) * Math.sqrt(costK(y));
    // Civic health follows how many reporters are watching.
    const eyes = byCity[i]!.reduce((a, x) => a + x.p.staff * (0.6 + x.c.trust / 125), 0) + town.indie * 5 + (cf ? 0.6 : 0);
    const target = 100 * (1 - Math.exp(-(0.25 + eyes) / (3.6 + Math.sqrt(town.pop) * 0.42)));
    town.civic += (target - town.civic) * 0.012;
    town.pop *= 1 + ((town.civic - 45) / 45) * 0.0002 + (y < 1970 ? 0.0002 : 0.00005);
  }
  // Money.
  g.companies.forEach((c, k) => {
    if (!c.alive) return;
    const L = emptyLedger();
    const ck = costK(y);
    const goodwill = 0.62 + 0.52 * (c.trust / 100);
    const inkK = (hasTech(c, 'rotary') ? 0.84 : 1) * (hasTech(c, 'offset') ? 0.8 : 1);
    for (const p of c.papers) {
      const copies = p.readers * c.price * 0.78;
      const ads = p.readers * adYield(y) * goodwill * g.boom;
      const print = p.readers * paperCost(y) * inkK;
      const staff = p.staff * wage(y);
      const office = (95 + 0.02 * p.readers) * ck * (hasTech(c, 'cold') ? 0.67 : 1);
      L.copies += copies;
      L.ads += ads;
      L.print += print;
      L.staff += staff;
      L.office += office;
      p.profit += (copies + ads - print - staff - office - p.profit) * 0.2;
    }
    L.fees = fee[k]!;
    const served = c.papers.length + c.clients.length;
    const total = readersOf(c);
    if (hasTech(c, 'radio')) L.other += served * curve([[1928, 60], [1940, 150], [1955, 90], [1990, 50], [2030, 40]], y) * Math.sqrt(ck);
    if (hasTech(c, 'tv')) L.other += served * curve([[1953, 130], [1970, 330], [1990, 420], [2010, 260], [2030, 120]], y) * Math.sqrt(ck) * 0.8;
    if (hasTech(c, 'web')) L.other += total * 0.03;
    if (hasTech(c, 'members')) L.other += total * 0.42 * clamp((c.trust - 45) / 40, 0, 1.2);
    L.bureaus = c.bureaus.reduce((a, b) => a + b.level * wage(y) * 1.1, 0) + (c.agency ? 35 * served * ck : 0);
    L.wires = c.wires.reduce((a, e) => a + nodeDistance(w, e.a, e.b) * WIRES[e.kind]!.upkeep * 0.7, 0);
    // Management costs more the bigger the chain.
    L.office += 90 * ck + total * 0.03 * Math.min(2, total / 90000) + TECHS.reduce((a, t) => a + (hasTech(c, t.id) ? t.upkeep : 0), 0);
    L.interest = (c.debt * rate(c)) / 52;
    const net = income(L) - costs(L);
    c.week = L;
    c.profitTrend += (net - c.profitTrend) * 0.08;
    if (warmup) return;
    c.cash += net;
    c.profitYear += net;
    if (net > 0 && c.dividend > 0) {
      const out = (net * c.dividend) / 100;
      c.cash -= out;
      c.holders.forEach((h, o) => {
        if (g.companies[o]) g.companies[o]!.personal += (out * h) / 100;
      });
    }
    // Trust drifts toward what the paper is: reporters lift it, noise wears it down.
    const perPaper = c.papers.length ? c.papers.reduce((a, p) => a + p.staff / (1 + Math.sqrt(g.cities[p.city]!.pop) * 0.13), 0) / c.papers.length : 0;
    const home = clamp(38 + perPaper * 22 - c.heat * 26, 10, 82);
    c.trust += (home - c.trust) * 0.0035;
    c.heat *= k === 0 ? 0.985 : 1;
    // Shares follow the books, with moods.
    const fair = Math.max(3, companyValue(c) / 100);
    c.sharePrice = Math.max(2, c.sharePrice + (fair * (0.9 + 0.2 * rand(g)) * (0.75 + 0.25 * g.boom) - c.sharePrice) * 0.04);
  });
}

export const rate = (c: Company): number => clamp(0.05 + (c.debt / Math.max(80000, companyValue(c) + c.debt)) * 0.09, 0.05, 0.13);
export function creditLimit(c: Company): number {
  return Math.round(Math.max(30000, companyValue(c) * 0.55) / 10000) * 10000;
}
/** Assets plus several years of profit, less debt. */
export function companyValue(c: Company): number {
  const assets = c.papers.reduce((a, p) => a + 9000 + p.readers * 2.4, 0) + c.bureaus.length * 5000 + c.wires.length * 5000 + c.tech.length * 15000;
  return Math.max(0, assets + c.cash - c.debt + Math.max(-c.cash * 0.3, c.profitTrend * 52 * 6));
}
/** An owner's fortune: money in hand plus shares, less what is owed on margin. */
export function fortune(g: Game, o: number): number {
  let v = g.companies[o]!.personal - g.companies[o]!.margin;
  for (const c of g.companies) if (c.alive) v += c.holders[o]! * c.sharePrice;
  return v;
}

function note(g: Game, kind: LogEntry['kind'], text: string): void {
  g.log.push({ year: g.year, kind, text });
}

// ---- Building ---------------------------------------------------------------------------------

export function paperCostIn(g: Game, city: number): number {
  return Math.round(((16000 + Math.sqrt(g.cities[city]!.pop) * 3600) * costK(g.year)) / 1000) * 1000;
}
export function buyoutCost(g: Game, city: number): number {
  const t = g.cities[city]!;
  return Math.round(((12000 + t.indieReaders * 5) * costK(g.year)) / 1000) * 1000;
}
export function wireCost(g: Game, a: number, b: number, kind = bestWire(g.year)): number {
  const w = worldOf(g);
  return Math.round((nodeDistance(w, a, b) * WIRES[kind]!.cost * terrainFactor(w, a, b) * 0.8) / 500) * 500;
}
export const bureauCost = (g: Game, level = 1): number => Math.round((9000 * level * costK(g.year)) / 500) * 500;
export const techCost = (t: Tech): number => t.cost;

const pay = (c: Company, n: number): boolean => {
  if (c.cash < n) return false;
  c.cash -= n;
  return true;
};
const whoIs = (g: Game, c: Company) => (c === g.companies[0] ? 'You' : c.name);

export function foundPaper(g: Game, k: number, city: number): boolean {
  const c = g.companies[k]!;
  if (paperIn(c, city) || !pay(c, paperCostIn(g, city))) return false;
  c.clients = c.clients.filter((t) => t !== city);
  c.papers.push(newPaper(city, 1));
  note(g, 'build', `${whoIs(g, c)} found${k ? 's' : ''} ${paperName(g, k, city)}.`);
  return true;
}
/** Buy the town's family paper and turn it into one of yours. */
export function buyIndie(g: Game, k: number, city: number): boolean {
  const c = g.companies[k]!;
  const t = g.cities[city]!;
  if (t.indie <= 0 || paperIn(c, city) || !pay(c, buyoutCost(g, city))) return false;
  const p = newPaper(city, 2, 3);
  p.readers = t.indieReaders * 0.85;
  t.indie = 0;
  t.indieReaders = 0;
  for (const o of g.companies) o.clients = o.clients.filter((x) => x !== city);
  c.papers.push(p);
  note(g, 'deal', `${whoIs(g, c)} buy${k ? 's' : ''} the family paper in ${nodeName(g, city)}.`);
  return true;
}
export function canSign(g: Game, k: number, city: number): boolean {
  const c = g.companies[k]!;
  if (g.cities[city]!.indie <= 0 || c.clients.includes(city) || paperIn(c, city)) return false;
  if (g.companies.some((o) => o.alive && o.clients.includes(city))) return false;
  const p = pathsFrom(g, c, city);
  return c.bureaus.some((b) => Number.isFinite(p.time[b.site]!));
}
export function signClient(g: Game, k: number, city: number): boolean {
  if (!canSign(g, k, city)) return false;
  g.companies[k]!.clients.push(city);
  note(g, 'deal', `The family paper in ${nodeName(g, city)} signs up for ${k ? `${g.companies[k]!.name}'s` : 'your'} wire.`);
  return true;
}
export function dropClient(g: Game, k: number, city: number): void {
  g.companies[k]!.clients = g.companies[k]!.clients.filter((t) => t !== city);
}
export function closePaper(g: Game, k: number, city: number): boolean {
  const c = g.companies[k]!;
  if (c.papers.length <= 1 || !paperIn(c, city)) return false;
  c.papers = c.papers.filter((p) => p.city !== city);
  c.cash += paperCostIn(g, city) * 0.2;
  note(g, 'town', `${paperName(g, k, city)} closes.`);
  return true;
}
export function openBureau(g: Game, k: number, site: number): boolean {
  const c = g.companies[k]!;
  const b = c.bureaus.find((x) => x.site === site);
  if (b && b.level >= 3) return false;
  if (!pay(c, bureauCost(g, (b?.level ?? 0) + 1))) return false;
  if (b) b.level++;
  else c.bureaus.push({ site, level: 1 });
  note(g, 'build', `${whoIs(g, c)} ${b ? `add${k ? 's' : ''} a reporter at` : `open${k ? 's' : ''} a bureau at`} ${nodeName(g, site)}.`);
  return true;
}
export function closeBureau(g: Game, k: number, site: number): void {
  g.companies[k]!.bureaus = g.companies[k]!.bureaus.filter((b) => b.site !== site);
}
export function stringWire(g: Game, k: number, a: number, b: number): boolean {
  const c = g.companies[k]!;
  if (a === b) return false;
  const kind = bestWire(g.year);
  const old = c.wires.find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
  if (old && old.kind >= kind) return false;
  if (!pay(c, wireCost(g, a, b, kind))) return false;
  if (old) old.kind = kind;
  else c.wires.push({ a, b, kind, load: 0 });
  note(g, 'build', `${whoIs(g, c)} string${k ? 's' : ''} ${WIRES[kind]!.name.toLowerCase()} between ${nodeName(g, a)} and ${nodeName(g, b)}.`);
  return true;
}
export function cutWire(g: Game, k: number, i: number): void {
  g.companies[k]!.wires.splice(i, 1);
}
export const upgradeAllCost = (g: Game, c: Company): number => c.wires.filter((w) => w.kind < bestWire(g.year)).reduce((a, w) => a + wireCost(g, w.a, w.b), 0);
export function upgradeAll(g: Game, k: number): boolean {
  const c = g.companies[k]!;
  const cost = upgradeAllCost(g, c);
  if (!cost || !pay(c, cost)) return false;
  for (const w of c.wires) w.kind = bestWire(g.year);
  note(g, 'build', `${whoIs(g, c)} upgrade${k ? 's' : ''} every line to ${WIRES[bestWire(g.year)]!.name.toLowerCase()}.`);
  return true;
}
export function buyTech(g: Game, k: number, id: string): boolean {
  const c = g.companies[k]!;
  const t = TECHS.find((x) => x.id === id);
  if (!t || g.year < t.from || hasTech(c, id) || !pay(c, techCost(t))) return false;
  c.tech.push(id);
  note(g, 'build', `${whoIs(g, c)} buy${k ? 's' : ''} ${t.name.toLowerCase()}.`);
  return true;
}
export function borrow(c: Company, n: number): boolean {
  if (c.debt + n > creditLimit(c)) return false;
  c.debt += n;
  c.cash += n;
  return true;
}
export function repay(c: Company, n: number): boolean {
  const a = Math.min(n, c.debt, Math.max(0, c.cash));
  if (a <= 0) return false;
  c.debt -= a;
  c.cash -= a;
  return true;
}

// ---- The stock market -----------------------------------------------------------------------------

export const LOT = 5;
/** What a lot costs to buy: the public wants a little more than the last price. */
export const lotPrice = (c: Company, n = LOT): number => Math.round(c.sharePrice * n * 1.03);
/** How much an owner may owe against shares: two fifths of what they hold. */
export function marginRoom(g: Game, o: number): number {
  let hold = 0;
  for (const c of g.companies) if (c.alive) hold += c.holders[o]! * c.sharePrice;
  return Math.max(0, hold * 0.4 - g.companies[o]!.margin);
}
export function buyShares(g: Game, o: number, k: number, n = LOT): boolean {
  const c = g.companies[k]!;
  const me2 = g.companies[o]!;
  if (!c.alive || publicShares(c) < n) return false;
  const cost = lotPrice(c, n);
  if (me2.personal + marginRoom(g, o) < cost) return false;
  const cash = Math.min(me2.personal, cost);
  me2.personal -= cash;
  me2.margin += cost - cash;
  c.holders[o] = c.holders[o]! + n;
  c.sharePrice *= 1 + 0.006 * n;
  return true;
}
export function sellShares(g: Game, o: number, k: number, n = LOT): boolean {
  const c = g.companies[k]!;
  if (c.holders[o]! < n) return false;
  let got = c.sharePrice * n * 0.97;
  c.holders[o] = c.holders[o]! - n;
  c.sharePrice *= 1 - 0.006 * n;
  const m = g.companies[o]!;
  const back = Math.min(m.margin, got);
  m.margin -= back;
  got -= back;
  m.personal += got;
  return true;
}
/** The company buys its own shares off the market. Fewer for raiders to buy. */
export function buyBack(g: Game, k: number, n = LOT): boolean {
  const c = g.companies[k]!;
  if (publicShares(c) < n || !pay(c, lotPrice(c, n))) return false;
  c.treasury += n;
  c.sharePrice *= 1 + 0.004 * n;
  return true;
}
/** The company sells new shares to the public for cash. */
export function issueShares(g: Game, k: number, n = LOT): boolean {
  const c = g.companies[k]!;
  if (c.treasury < n) return false;
  c.treasury -= n;
  c.cash += c.sharePrice * n * 0.95;
  return true;
}
/** An owner with a fifth of a rival can have their company bid for the rest, unless someone else holds over half. */
export const canBid = (g: Game, o: number, k: number): boolean => o !== k && g.companies[k]!.alive && g.companies[k]!.holders[o]! >= 20 && !g.companies[k]!.holders.some((h, i) => i !== o && h > 50);
/** Holders of more than half the voting shares run the company. */
export const controls = (g: Game, o: number, k: number): boolean => g.companies[k]!.holders[o]! > 50;
/** What it costs your company to buy out everyone else and merge: a tenth over the price with control, a third over without. */
export function mergeCost(g: Game, o: number, k: number): number {
  const c = g.companies[k]!;
  return Math.round(c.sharePrice * (100 - c.treasury - c.holders[o]!) * (controls(g, o, k) ? 1.1 : 1.35));
}
export function merge(g: Game, o: number, k: number): boolean {
  const c = g.companies[k]!;
  const into = g.companies[o]!;
  if (!canBid(g, o, k) || into.cash + c.cash < mergeCost(g, o, k)) return false;
  into.cash += c.cash - mergeCost(g, o, k);
  into.debt += c.debt;
  // The other holders are paid out; your own shares become part of the company.
  c.holders.forEach((h, i) => {
    if (i !== o && g.companies[i]) g.companies[i]!.personal += h * c.sharePrice * 1.2;
  });
  into.personal += c.holders[o]! * c.sharePrice * 0.25;
  for (const p of c.papers) {
    const mine = paperIn(into, p.city);
    if (mine) {
      mine.readers += p.readers * 0.6;
      mine.staff = Math.min(8, mine.staff + 1);
    } else into.papers.push(p);
  }
  for (const w of c.wires) if (!into.wires.some((x) => (x.a === w.a && x.b === w.b) || (x.a === w.b && x.b === w.a))) into.wires.push(w);
  for (const b of c.bureaus) if (!into.bureaus.some((x) => x.site === b.site)) into.bureaus.push(b);
  for (const t of c.clients) if (!into.clients.includes(t) && !paperIn(into, t)) into.clients.push(t);
  into.trust = into.trust * 0.8 + c.trust * 0.2;
  Object.assign(c, { alive: false, papers: [], wires: [], bureaus: [], clients: [], cash: 0, debt: 0, holders: [0, 0, 0, 0] });
  // The beaten owner sells up and leaves the market.
  for (const x of g.companies) x.holders[k] = 0;
  c.personal = 0;
  c.margin = 0;
  if (o === 0) g.takeovers++;
  note(g, 'market', `${whoIs(g, into)} take${o ? 's' : ''} over ${c.name}.`);
  g.inbox.push({ kind: 'rival', owner: c.owner, title: `${c.name} is no more`, text: o === 0 ? `You have taken over ${c.name}. Its papers, wires and bureaus are yours, and so are its debts.` : `${into.name} has swallowed ${c.name}.` });
  return true;
}

// ---- Goals -------------------------------------------------------------------------------------------

export function metric(g: Game, m: Metric): number {
  const c = me(g);
  switch (m) {
    case 'papers': return c.papers.length;
    case 'clients': return c.clients.length;
    case 'readers': return Math.round(readersOf(c));
    case 'value': return Math.round(companyValue(c));
    case 'fortune': return Math.round(fortune(g, 0));
    case 'trust': return Math.round(c.trust);
    case 'civic': return Math.round(g.cities.reduce((a, t) => a + t.civic, 0) / g.cities.length);
    case 'deserts': return g.cities.filter((t) => t.civic < DESERT).length;
    case 'beats': return BEATS.filter((_, i) => bestFill(c, i) > 0.35).length;
    case 'takeovers': return g.takeovers;
    case 'control': return c.holders[0]!;
    case 'served': return new Set([...c.papers.map((p) => p.city), ...c.clients]).size;
  }
}
/** The best supply of a beat at any of the company's papers. */
export const bestFill = (c: Company, beat: number): number => c.papers.reduce((a, p) => Math.max(a, p.fill[beat] ?? 0), 0);
export const holds = (g: Game, q: Goal): boolean => (q.op === 'min' ? metric(g, q.m) >= q.v : metric(g, q.m) <= q.v);
export const goalsOf = (g: Game): Record<Medal, Goal[]> => scenarioOf(g).goals;

/** Goals that ask for "no worse than" are judged late, once there has been time to fail. */
function checkMedals(g: Game): void {
  const goals = goalsOf(g);
  const have = g.medal ? MEDALS.indexOf(g.medal) : -1;
  for (let i = MEDALS.length - 1; i > have; i--) {
    const m = MEDALS[i]!;
    const late = goals[m].some((q) => q.op === 'max' || q.m === 'control' || q.m === 'civic');
    if (late && g.year < g.start + (g.end - g.start) * 0.6) continue;
    if (!goals[m].every((q) => holds(g, q))) continue;
    g.medal = m;
    note(g, 'medal', `${m[0]!.toUpperCase()}${m.slice(1)} medal won.`);
    if (m === 'gold') endGame(g, 'gold');
    else g.inbox.push({ kind: 'medal', title: `${m} medal`, text: `You have done enough for ${m}. ${MEDALS[i + 1]![0]!.toUpperCase()}${MEDALS[i + 1]!.slice(1)} is still open until ${g.end}.` });
    return;
  }
}

// ---- The budget meeting ---------------------------------------------------------------------------------

export const storyDef = (id: string): StoryDef => STORIES.find((s) => s.id === id)!;
export const photoDef = (id: string): PhotoDef => PHOTOS.find((s) => s.id === id)!;
export const adDef = (id: string): AdDef => ADS.find((s) => s.id === id)!;
export const balanceDef = (id: string): BalanceDef => BALANCE.find((s) => s.id === id)!;

function meet(g: Game, id: LessonId): void {
  if (g.met[id]) return;
  g.met[id] = true;
  g.inbox.push({ kind: 'lesson', title: LESSONS[id].name, text: `${LESSONS[id].intro}  -- ${copyChief(g.year)}` });
}
function learn(g: Game, id: LessonId, good: boolean, ex: string): void {
  const l = g.lessons[id];
  if (good) l.good++;
  else l.bad++;
  if (!l.ex || !good) l.ex = `${good ? '+' : '-'} ${Math.floor(g.year)}: ${ex}`;
  note(g, good ? 'good' : 'slip', ex);
}

export function openMeeting(g: Game): void {
  const c = me(g);
  const y = Math.floor(g.year);
  const cities = c.papers.map((p) => p.city);
  // Stories passed over wait a while; stories printed are done with, unless a long game runs dry.
  const open = STORIES.filter((s) => s.from <= y && y <= s.to);
  const rest = (s: StoryDef) => g.used[s.id] ?? -99;
  let pool = open.filter((s) => g.year > rest(s));
  if (new Set(pool.map((s) => s.beat)).size < 3) pool = [...open].sort((a, b) => rest(a) - rest(b)).slice(0, 12);
  const scored = pool.map((s) => ({ s, w: (0.3 + bestFill(c, s.beat)) * (s.to - s.from < 35 ? 1.6 : 1) * (0.4 + rand(g)) })).sort((a, b) => b.w - a.w);
  const stories: StoryItem[] = [];
  const beats = new Set<number>();
  for (const { s } of scored) {
    if (stories.length >= 3 || beats.has(s.beat)) continue;
    beats.add(s.beat);
    const city = pick(g, cities);
    const own = bestFill(c, s.beat) > 0.35;
    const name = nodeName(g, city);
    const fill = (t: string, loud = false) => t.replace(/\{city\}/g, loud ? name.toUpperCase() : name);
    stories.push({ id: s.id, city, brief: fill(s.brief), heads: [fill(s.heads[0]), fill(s.heads[1]), fill(s.heads[2], true)], own, truth: rand(g) < (own ? 0.95 : 0.68) });
    g.used[s.id] = g.year + 2.4;
  }
  g.meeting = { stories, special: dealCase(g) };
  if (stories.some((s) => !s.own)) meet(g, 'secondhand');
}

function dealCase(g: Game): DeskCase | undefined {
  const y = Math.floor(g.year);
  const ok = <T extends { id: string; from: number; to: number }>(list: T[]) => list.filter((x) => x.from <= y && y <= x.to && g.used[x.id] === undefined);
  const turn = Object.keys(g.used).filter((k) => k.startsWith('case')).length;
  const order: DeskCase['kind'][] = turn % 3 === 0 ? ['ad', 'photo', 'balance'] : turn % 3 === 1 ? ['photo', 'balance', 'ad'] : ['balance', 'ad', 'photo'];
  for (const kind of order) {
    const list: { id: string; from: number; to: number }[] = kind === 'photo' ? ok(PHOTOS) : kind === 'ad' ? ok(ADS) : ok(BALANCE);
    if (!list.length) continue;
    const d = pick(g, list);
    g.used[d.id] = y;
    g.used[`case${turn}`] = y;
    meet(g, kind);
    if (kind === 'photo') {
      const def = photoDef(d.id);
      return { kind, id: d.id, truth: rand(g) < 0.36 ? 'real' : def.trick, looked: [], looks: hasTech(me(g), 'telephoto') ? 3 : 2 };
    }
    if (kind === 'ad') return { kind, id: d.id, fee: Math.round((3500 + readersOf(me(g)) * 0.28) * Math.sqrt(costK(y)) / 500) * 500 };
    return { kind: 'balance', id: d.id, called: [], calls: 2 };
  }
  return undefined;
}

export interface LeadChoice {
  story: number;
  /** 0 plain, 1 sharp, 2 loud. */
  head: 0 | 1 | 2;
  mustRun: boolean;
}

const LETTERS = {
  plain: ['Thank you for telling me what happened and letting me decide how to feel about it. -- A reader in {town}', 'I read the whole thing standing up. My coffee went cold. -- {town}'],
  loud: ['Your headline woke my husband, and he is deaf. -- {town}', 'I bought it for the headline. I was sorry by the second paragraph. -- {town}', 'More of this, please, and bigger. -- {town}'],
  must: ['My cousin two towns over read me your front page by telephone, word for word, before mine arrived. -- {town}', 'Does anyone in {town} still choose what goes in the {town} paper?'],
  local: ['Good to see our own editor\'s name on that decision. -- {town}'],
  wrong: ['You were wrong about it on the front page and sorry about it on page eleven. -- {town}'],
};

/** Choose the chain's lead story and its headline, and who decides whether it runs. */
export function runLead(g: Game, c: LeadChoice): Result {
  const co = me(g);
  const it = g.meeting!.stories[c.story]!;
  const def = storyDef(it.id);
  const before = co.trust;
  const lines: string[] = [];
  const letters: string[] = [];
  const letter = (k: keyof typeof LETTERS) => letters.push(pick(g, LETTERS[k]).replace(/\{town\}/g, nodeName(g, pick(g, co.papers).city)));
  const tone = [0, 0.4, 1][c.head]!;
  const y = g.year;
  const loudSells = curve([[1900, 0.1], [1930, 0.07], [1960, 0.02], [1995, 0.05], [2015, 0.12]], y);
  let ran = 0;
  let extra = 0;
  for (const p of co.papers) {
    const taste = cityDef(g, p.city).taste[def.beat]! * 6;
    // Left to choose, an editor runs it where the town cares.
    const runs = c.mustRun || taste > 0.72 || p.city === it.city;
    if (!runs) continue;
    ran++;
    const lift = 0.05 * def.weight * (0.35 + 0.65 * taste) * (0.8 + tone * loudSells * 6) * (p.city === it.city ? 1.4 : 1);
    p.buzz += lift * (c.mustRun ? 1.05 : 1.15);
    extra += p.readers * lift;
  }
  lines.push(`${ran} of your ${co.papers.length} papers led with it, and sold about ${Math.round(extra).toLocaleString('en-US')} extra copies a day.`);
  let dt = [1.5, 0.7, -2.2][c.head]!;
  co.heat = clamp(co.heat * 0.6 + tone * 0.4, 0, 1);
  if (c.mustRun && co.papers.length > 2) {
    dt -= 1;
    letter('must');
    meet(g, 'mustrun');
    for (const p of co.papers) g.cities[p.city]!.civic = Math.max(0, g.cities[p.city]!.civic - 0.8);
    learn(g, 'mustrun', false, `One front page for ${co.papers.length} towns: "${it.heads[c.head]}".`);
  } else if (co.papers.length > 2) {
    dt += 0.6;
    if (rand(g) < 0.5) letter('local');
    learn(g, 'mustrun', true, `Let local editors decide on "${it.heads[c.head]}".`);
  }
  if (!it.truth) {
    const hit = [2.5, 5.5, 9][c.head]!;
    dt -= hit;
    lines.push(`It was wrong. ${def.wrong}`);
    letter('wrong');
    if (!it.own) learn(g, 'secondhand', false, `Repeated a rival's error: "${it.heads[c.head]}".`);
    else note(g, 'slip', `Wrong: "${it.heads[c.head]}".`);
  } else {
    lines.push(it.own ? 'Your own bureau had it first, and had it right.' : 'It held up, luckily: it was somebody else\'s reporting.');
    if (!it.own && c.head === 0) learn(g, 'secondhand', true, `Second-hand copy, plainly told: "${it.heads[0]}".`);
  }
  if (c.head === 0) letter('plain');
  if (c.head === 2) letter('loud');
  moveTrust(co, dt);
  g.used[it.id] = g.year + 25;
  g.lead = it.heads[c.head]!;
  note(g, 'desk', g.lead);
  return (g.result = { title: g.lead, good: it.truth && c.head < 2, lines, trustBefore: before, trustAfter: co.trust, letters: letters.slice(0, 3) });
}

/** Trust is slow to earn near the top, and quick to lose from there. */
function moveTrust(c: Company, d: number): void {
  c.trust = clamp(c.trust + (d > 0 ? (d * (100 - c.trust)) / 48 : d * (0.55 + c.trust / 110)), 0, 100);
}

/** Take the loupe to one part of a picture. Returns what it shows. */
export function lookAt(c: PhotoCase, spot: number): string | undefined {
  const def = photoDef(c.id);
  if (c.looked.includes(spot)) return seen(def.spots[spot]!, c.truth);
  if (c.looks <= 0) return undefined;
  c.looks--;
  c.looked.push(spot);
  return seen(def.spots[spot]!, c.truth);
}
const seen = (s: { ok: string; tell: string }, t: PhotoKind) => (t === 'real' ? s.ok : s.tell);

/** 0 run it as sent, 1 run it with an honest caption, 2 leave it out. */
export function settlePhoto(g: Game, c: PhotoCase, choice: 0 | 1 | 2): Result {
  const co = me(g);
  const def = photoDef(c.id);
  const before = co.trust;
  const lines: string[] = [];
  let good = false;
  const lift = (k: number) => {
    for (const p of co.papers) p.buzz += k;
  };
  if (c.truth === 'real') {
    if (choice === 0) {
      lift(0.12);
      moveTrust(co, 1.6);
      lines.push(def.outReal, 'The picture was genuine, and everybody bought a copy.');
      good = true;
    } else {
      lines.push(def.outReal, choice === 1 ? 'The picture was genuine. Your cautious caption puzzled people.' : 'The picture was genuine. A rival ran it.');
      moveTrust(co, choice === 1 ? -0.8 : -0.3);
    }
  } else if (choice === 0) {
    lift(0.1);
    moveTrust(co, -8);
    lines.push(def.outFake, 'You printed it as the truth. The correction runs on page two.');
  } else if (choice === 1) {
    good = true;
    if (c.truth === 'old') {
      lift(0.05);
      moveTrust(co, 2.4);
      lines.push('An old picture, honestly labelled, is still a good picture.', `A rival ran it as news. ${def.outFake}`);
    } else {
      moveTrust(co, 1.2);
      lines.push('You ran it beside a note on how it was faked. Readers cut it out and kept it.');
    }
  } else {
    good = true;
    moveTrust(co, 1.8);
    lines.push(`A rival ran it. ${def.outFake}`, 'Yours was the paper that did not.');
  }
  learn(g, 'photo', good, good ? `Judged "${def.title}" correctly.` : c.truth === 'real' ? `Doubted a genuine picture: "${def.title}".` : `Printed a false picture: "${def.title}".`);
  return (g.result = { title: def.title, good, lines, trustBefore: before, trustAfter: co.trust, letters: [] });
}

/** 0 run it as news, 1 run it labelled as an advertisement for half the fee, 2 turn it down. */
export function settleAd(g: Game, c: AdCase, choice: 0 | 1 | 2): Result {
  const co = me(g);
  const def = adDef(c.id);
  const before = co.trust;
  const lines: string[] = [];
  let good = true;
  if (choice === 0) {
    co.cash += c.fee;
    good = false;
    g.hidden.push({ id: c.id, at: g.year + 0.3 + rand(g) * 1.6 });
    lines.push(`${def.who} pays $${c.fee.toLocaleString('en-US')}. Nobody has noticed.`, 'Yet.');
  } else if (choice === 1) {
    co.cash += c.fee / 2;
    lines.push(`It runs under the word ADVERTISEMENT, for $${(c.fee / 2).toLocaleString('en-US')}.`);
    if (def.harm) {
      moveTrust(co, -1.4);
      lines.push('Readers knew it was paid for. Some believed it anyway, and it was not true.');
    } else {
      moveTrust(co, 0.6);
      lines.push('An honest label on a harmless claim. That is how the bills get paid.');
    }
  } else {
    moveTrust(co, def.harm ? 1.8 : 0.3);
    lines.push(def.harm ? 'You turn it down. A rival prints it by Thursday, and is sorry by spring.' : 'You turn it down. It was a harmless one, and the money would have come in useful.');
  }
  learn(g, 'ad', good, choice === 0 ? `Ran a paid story as news for ${def.who}.` : choice === 1 ? `Labelled the ${def.who} advertisement.` : `Turned ${def.who} away.`);
  return (g.result = { title: def.head, good, lines, trustBefore: before, trustAfter: co.trust, letters: [] });
}

export function callVoice(c: BalanceCase, i: number): boolean {
  if (c.called.includes(i) || c.calls <= 0) return false;
  c.calls--;
  c.called.push(i);
  return true;
}

/** Print the column with `inches` of the twelve given to side A. */
export function settleBalance(g: Game, c: BalanceCase, inches: number): Result {
  const co = me(g);
  const def = balanceDef(c.id);
  const before = co.trust;
  const off = Math.abs(inches - def.fair);
  const settled = def.fair >= 9;
  const good = off <= 2;
  const lines: string[] = [];
  if (good) {
    moveTrust(co, 2.6 - off * 0.4);
    lines.push(settled ? 'You gave the evidence its due, and the doubters their inch.' : 'It really was an open question, and you left it open.');
  } else if (settled) {
    moveTrust(co, -1.2 - off * 0.75);
    lines.push(inches >= 5 && inches <= 7 ? 'Half each. Readers came away thinking that nobody knows. People did know.' : 'You gave most of the column to the side with the least to show.');
    for (const p of co.papers) g.cities[p.city]!.civic = Math.max(0, g.cities[p.city]!.civic - 1.5);
  } else {
    moveTrust(co, -0.8 - off * 0.4);
    lines.push('You picked a winner before the evidence did.');
  }
  lines.push(def.out);
  learn(g, 'balance', good, good ? `Weighed the evidence: ${def.question}` : settled ? `False balance: ${def.question}` : `Took a side too soon: ${def.question}`);
  return (g.result = { title: def.question, good, lines, trustBefore: before, trustAfter: co.trust, letters: [] });
}
export { COLUMN };

export function closeMeeting(g: Game): void {
  g.meeting = undefined;
  g.result = undefined;
  g.weeksToMeeting = MEETING_WEEKS;
  snapshot(g);
}

export function snapshot(g: Game): void {
  const wires: [number, number, number][] = [];
  g.companies.forEach((c, k) => {
    for (const w of c.wires) wires.push([w.a, w.b, k]);
  });
  g.history.push({
    year: g.year,
    owner: g.cities.map((_, i) => {
      let best = -1;
      let r = g.cities[i]!.indieReaders;
      g.companies.forEach((c, k) => {
        const p = paperIn(c, i);
        if (p && p.readers > r) {
          r = p.readers;
          best = k;
        }
      });
      return best;
    }),
    civic: g.cities.map((t) => Math.round(t.civic)),
    readers: Math.round(readersOf(me(g))),
    trust: Math.round(me(g).trust),
    value: Math.round(companyValue(me(g))),
    wires,
    lead: g.lead,
  });
}

// ---- Time ------------------------------------------------------------------------------------------------

interface EventDef {
  id: string;
  year: number;
  title: string;
  text: string;
  apply?: (g: Game) => void;
}
const slump = (k: number, years: number) => (g: Game) => {
  g.boom = k;
  g.boomUntil = g.year + years;
};
const EVENTS: EventDef[] = [
  { id: 'panic07', year: 1907.8, title: 'Panic at the trust companies', text: 'Money is tight and shopkeepers are cutting their advertising. Shares are cheap, too.', apply: slump(0.75, 1.2) },
  { id: 'boom25', year: 1925, title: 'Good times', text: 'Everyone is selling something, and advertising it. Shares only go up, everyone says.', apply: slump(1.25, 4.6) },
  { id: 'crash29', year: 1929.8, title: 'The crash', text: 'Shares fall faster than the ticker can print them. Advertisers cancel by telegram. Owners who bought on margin are being called.', apply: (g) => { slump(0.6, 4)(g); for (const c of g.companies) c.sharePrice *= 0.55; } },
  { id: 'war17', year: 1917.3, title: 'War abroad', text: 'Every household wants the news, twice a day.', apply: slump(1.12, 1.8) },
  { id: 'war42', year: 1942, title: 'Rationed paper', text: 'Newsprint is rationed, and every copy is read by six people.', apply: slump(1.08, 3) },
  { id: 'tv54', year: 1954, title: 'A set in every parlor', text: 'Families watch the news over supper. Afternoon papers feel it first.', apply: slump(0.95, 2) },
  { id: 'crash87', year: 1987.8, title: 'Black Monday', text: 'Shares lose a quarter in one day. Raiders with borrowed money look less brave this morning.', apply: (g) => { slump(0.9, 1)(g); for (const c of g.companies) c.sharePrice *= 0.72; } },
  { id: 'reces90', year: 1990.6, title: 'Recession', text: 'Department stores merge, and then stop advertising.', apply: slump(0.85, 1.6) },
  { id: 'crisis08', year: 2008.7, title: 'The crisis', text: 'Car dealers, builders and banks stop advertising in the same month.', apply: (g) => { slump(0.7, 2.2)(g); for (const c of g.companies) c.sharePrice *= 0.6; } },
  { id: 'feed13', year: 2013, title: 'The feed', text: 'Most people now meet the news in a feed, between a cousin and a cat. Loud headlines travel. Names do not.' },
  { id: 'virus20', year: 2020.2, title: 'The virus', text: 'Readers want to know what is open, and what is true. Advertisers have closed.', apply: slump(0.72, 1.1) },
];

/** One week of business. Returns true when the clock should stop for a meeting. */
export function stepWeek(g: Game, rivalMoves: (g: Game, k: number) => void = () => {}): boolean {
  if (g.over || g.meeting) return true;
  simulate(g);
  g.week++;
  const last = Math.floor(g.year);
  g.year = g.start + g.week / 52;
  if (g.boomUntil && g.year > g.boomUntil) {
    g.boom = 1;
    g.boomUntil = 0;
  }
  for (const e of EVENTS) {
    if (g.fired[e.id] || g.year < e.year || e.year < g.start) continue;
    g.fired[e.id] = true;
    e.apply?.(g);
    note(g, 'era', `${e.title}.`);
    g.inbox.push({ kind: 'news', title: e.title, text: e.text });
  }
  for (const t of [...WIRES.map((w) => ({ ...w, id: w.name, blurb: `New lines carry ${w.cap} columns a week and keep copy fresh for longer. Upgrade from the Company menu.` })), ...TECHS]) {
    if (g.fired[`t-${t.id}`] || g.year < t.from) continue;
    g.fired[`t-${t.id}`] = true;
    if (t.from > g.start) g.inbox.push({ kind: 'trade', title: `New: ${t.name}`, text: t.blurb });
  }
  exposeAds(g);
  if (Math.floor(g.year) > last) {
    for (const c of g.companies) {
      c.lastYear = c.profitYear;
      c.profitYear = 0;
      c.margin *= 1.06;
    }
  }
  if (g.week % 4 === 0) for (let k = 1; k < g.companies.length; k++) if (g.companies[k]!.alive) rivalMoves(g, k);
  if (g.week % 4 === 2) market(g);
  bankroll(g);
  if (g.over) return true;
  checkMedals(g);
  if (g.over) return true;
  if (g.year >= g.end) {
    endGame(g, 'time');
    return true;
  }
  if (--g.weeksToMeeting <= 0) {
    openMeeting(g);
    return true;
  }
  return false;
}

function exposeAds(g: Game): void {
  for (const h of g.hidden.filter((x) => x.at <= g.year)) {
    const def = adDef(h.id);
    moveTrust(me(g), def.harm ? -9 : -5.5);
    note(g, 'slip', `Found out: the ${def.who} story was paid for.`);
    g.inbox.push({ kind: 'warn', title: 'Found out', text: `${def.out} Everyone now knows that "${def.head}" was an advertisement, and that you were paid not to say so.` });
  }
  g.hidden = g.hidden.filter((x) => x.at > g.year);
}

function bankroll(g: Game): void {
  g.companies.forEach((c, k) => {
    if (!c.alive || c.cash >= 0) return;
    const need = Math.ceil((-c.cash + 5000) / 10000) * 10000;
    if (borrow(c, need)) {
      if (k === 0) g.inbox.push({ kind: 'warn', title: 'The bank steps in', text: `The till was empty. The bank has lent you $${need.toLocaleString('en-US')} at ${(rate(c) * 100).toFixed(1)} percent, and would like a word about costs.` });
      return;
    }
    if (k === 0) endGame(g, 'bankrupt');
    else if (c.cash < -60000 * costK(g.year)) {
      note(g, 'market', `${c.name} goes bankrupt.`);
      g.inbox.push({ kind: 'rival', owner: c.owner, title: `${c.name} fails`, text: `${c.name} could not pay its bills. Its papers have closed, in ${c.papers.map((p) => nodeName(g, p.city)).join(' and ') || 'every town'}.` });
      Object.assign(c, { alive: false, papers: [], wires: [], bureaus: [], clients: [], cash: 0, debt: 0, holders: [0, 0, 0, 0] });
      for (const x of g.companies) x.holders[k] = 0;
    }
  });
}

/** Margin calls, warnings about raiders, and losing your company to one. */
function market(g: Game): void {
  g.companies.forEach((o, i) => {
    let guard = 0;
    const hold = () => g.companies.reduce((a, c) => a + (c.alive ? c.holders[i]! * c.sharePrice : 0), 0);
    while (o.margin > hold() * 0.62 && guard++ < 25) {
      const k = g.companies.reduce((best, c, j) => (c.holders[i]! >= 1 && (best < 0 || (j !== i && c.holders[i]! > g.companies[best]!.holders[i]!) || best === i) ? j : best), -1);
      if (k < 0) break;
      sellShares(g, i, k, Math.min(LOT, g.companies[k]!.holders[i]!));
      if (i === 0 && guard === 1) g.inbox.push({ kind: 'warn', title: 'Margin call', text: 'Your shares are worth too little to cover what you borrowed to buy them. The broker is selling some for you, at whatever price there is.' });
    }
  });
  const mine = me(g);
  for (let o = 1; o < g.companies.length; o++) {
    const h = mine.holders[o]!;
    if (h > 50) {
      note(g, 'market', `${g.companies[o]!.name} takes control of your company.`);
      endGame(g, 'ousted');
      return;
    }
    const step = h >= 40 ? 40 : h >= 25 ? 25 : h >= 10 ? 10 : 0;
    if (step > g.raidWarned) {
      g.raidWarned = step;
      const who = OWNERS[g.companies[o]!.owner]!;
      g.inbox.push({ kind: 'rival', owner: g.companies[o]!.owner, title: `${who.name} is buying`, text: `${who.name} now holds ${h} percent of your company. ${step >= 40 ? 'At 51 you are out. Buy shares, or have the company buy them back, now.' : 'More than half, and it is not your company any more. Open the Exchange (E) to buy shares yourself, or to have the company buy them back.'}` });
    }
  }
}

export function endGame(g: Game, why: EndReason): void {
  if (g.over) return;
  g.over = why;
  g.meeting = undefined;
  snapshot(g);
}

// ---- The verdict ------------------------------------------------------------------------------------------

export const RANKS = ['Lost Property', 'Newsstand Clerk', 'Telegraph Boy', 'Stringer', 'Bureau Hand', 'Wire Editor', 'Local Publisher', 'Syndicator', 'Newspaper Magnate', 'Press Lord', 'Steward of the Free Press'];

export interface Verdict {
  score: number;
  rank: string;
  character: string;
  parts: [string, number][];
  covered: number;
  deserts: string[];
}
export function verdict(g: Game): Verdict {
  const c = me(g);
  const start = g.history[0]!;
  const medal = g.medal ? (MEDALS.indexOf(g.medal) + 1) * 100 / 3 : 0;
  const growth = clamp((Math.log2(Math.max(1, companyValue(c)) / Math.max(1, start.value)) / 3.5) * 100, 0, 100);
  const civic = clamp(((metric(g, 'civic') - 25) / 50) * 100, 0, 100);
  const trust = c.trust;
  let score = 0.34 * medal + 0.2 * growth + 0.23 * trust + 0.23 * civic;
  if (g.over === 'bankrupt') score *= 0.4;
  if (g.over === 'ousted') score *= 0.6;
  score = clamp(score * [0.9, 1, 1.12][g.difficulty]!, 0, 100);
  const deserts = g.cities.map((t, i) => ({ t, i })).filter((x) => x.t.civic < DESERT).map((x) => nodeName(g, x.i));
  const staff = c.papers.length ? c.papers.reduce((a, p) => a + p.staff, 0) / c.papers.length : 0;
  const alone = g.cities.filter((t, i) => t.indie <= 0 && paperIn(c, i) && !g.companies.some((o, k) => k && o.alive && paperIn(o, i))).length;
  const character = g.over === 'ousted' ? 'the publisher who was not watching the ticker'
    : g.over === 'bankrupt' ? 'a warning, taught in the second week of business school'
    : alone >= 4 && staff < 2 ? 'the octopus: one voice, many towns'
    : c.trust >= 72 && staff >= 3 ? 'a good neighbor in every town on the line'
    : c.clients.length >= 4 ? 'the friend of every small paper that could not afford a correspondent'
    : c.trust < 38 ? 'the loudest thing in the region, and the least believed'
    : g.takeovers >= 2 ? 'a collector of other people\'s newspapers'
    : 'a steady hand, with ink on it';
  return { score: Math.round(score), rank: RANKS[Math.min(RANKS.length - 1, Math.floor((score / 100) * RANKS.length))]!, character, parts: [['Goals', medal], ['Growth', growth], ['Trust', trust], ['Civic health', civic]], covered: metric(g, 'served'), deserts };
}

/** One piece of advice for the side panel: the most useful next step. */
export function advice(g: Game): string {
  const c = me(g);
  const reach = c.bureaus.map((b) => pathsFrom(g, c, b.site).time);
  const onLine = (city: number) => reach.some((t) => Number.isFinite(t[city]!));
  const linked = c.papers.filter((p) => onLine(p.city)).length;
  if (mine50(c)) return `A rival is close to control of your company. Open the Exchange (E).`;
  if (c.cash < 0 || (c.profitTrend < 0 && c.cash < 20000 * costK(g.year))) return 'You are losing money. Trim reporters, or raise the price (C).';
  if (!c.bureaus.length) return 'Click a news site (marked with a diamond) and open a bureau there.';
  if (!c.wires.length || linked === 0) return 'Your bureau has no wire. Click it, press W, then click your paper\'s town.';
  if (linked < c.papers.length) {
    const p = c.papers.find((x) => !onLine(x.city))!;
    return `${nodeName(g, p.city)} gets no copy. Run a wire to it (W).`;
  }
  if (c.papers.every((p) => p.fill.every((f) => f < 0.1))) return 'The line is open. Press Space to let time run, and watch the copy travel.';
  const j = jammed(c);
  if (j) return `The wire from ${nodeName(g, j.a)} to ${nodeName(g, j.b)} is jammed. Add a second path, or upgrade it.`;
  const t = g.cities.findIndex((_, i) => canSign(g, 0, i));
  if (t >= 0) return `${nodeName(g, t)}'s family paper is on your line. Sign it as a client (S).`;
  if (c.bureaus.length < 3) return 'Papers are only as good as their copy. Cover another beat.';
  if (c.cash > 80000 * costK(g.year)) return 'You have cash to spare. Extend the wire to another town.';
  return 'Press G to see your goals, or Space to let time run.';
}
const mine50 = (c: Company) => c.holders.some((h, o) => o > 0 && h >= 35);

// ---- Saving -------------------------------------------------------------------------------------------------

export const SAVE_KEY = 'natyalipi.longwire.save';
export const MEDAL_KEY = 'natyalipi.longwire.medals';
export const saveGame = (g: Game): string => JSON.stringify(g);
export function loadGame(json: string): Game | undefined {
  try {
    const g = JSON.parse(json) as Game;
    return g && g.version === 1 && Array.isArray(g.companies) && Array.isArray(g.cities) ? g : undefined;
  } catch {
    return undefined;
  }
}
