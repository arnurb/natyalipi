import { fbm2, noise2 } from '../../../src';

/**
 * The State of Verdance: a made-up state of 22 towns between western hills
 * and an eastern coast, cut by the Tamber River. Terrain is a function of
 * continuous map coordinates, so it can be drawn at any zoom; towns and the
 * road, rail and highway network are hand placed.
 *
 * Map units: the whole state is 90 x 47 units (one cell each in the region
 * view). One unit is three miles.
 */

export const WORLD_W = 90;
export const WORLD_H = 47;
export const MILES_PER_UNIT = 3;

/** Interest categories that stories belong to and towns care about. */
export const CATS = ['civic', 'crime', 'business', 'labor', 'sports', 'culture', 'science', 'human'] as const;
export type Cat = (typeof CATS)[number];
export const CAT_LABEL: Record<Cat, string> = {
  civic: 'Civic',
  crime: 'Crime',
  business: 'Business',
  labor: 'Labor',
  sports: 'Sports',
  culture: 'Culture',
  science: 'Science',
  human: 'Human',
};

export type TownKind = 'city' | 'capital' | 'mill' | 'port' | 'college' | 'farm' | 'mining' | 'resort' | 'suburb' | 'town';

export interface TownDef {
  name: string;
  x: number;
  y: number;
  /** Population in 1890. */
  pop: number;
  kind: TownKind;
  /** Politics, from -1 (Reform) to +1 (Order). */
  lean: number;
  /** Weight per category, CATS order. */
  likes: number[];
  /** What the town is known for, for the town panel. */
  note: string;
}

export const TOWNS: TownDef[] = [
  { name: 'Port Ashby', x: 79, y: 27, pop: 48000, kind: 'city', lean: 0.25, likes: [3, 5, 5, 3, 4, 3, 2, 3], note: 'Harbor city: shipping, banks, ward bosses' },
  { name: 'Kingsferry', x: 46, y: 22, pop: 22000, kind: 'capital', lean: 0, likes: [7, 3, 4, 2, 3, 3, 2, 3], note: 'State capital on the Tamber' },
  { name: 'Harrow Falls', x: 30, y: 14, pop: 9000, kind: 'mill', lean: -0.5, likes: [3, 3, 4, 7, 3, 2, 2, 4], note: 'Woolen mills under the falls' },
  { name: 'Brackwater', x: 60, y: 30, pop: 13000, kind: 'port', lean: 0.1, likes: [3, 4, 5, 4, 3, 2, 2, 3], note: 'River port and rail yards' },
  { name: 'Oriel', x: 38, y: 37, pop: 5000, kind: 'college', lean: -0.45, likes: [3, 2, 2, 2, 3, 6, 7, 3], note: 'Oriel College and its observatory' },
  { name: 'Wheaton Cross', x: 18, y: 30, pop: 4500, kind: 'farm', lean: 0.55, likes: [3, 2, 4, 2, 4, 2, 3, 6], note: 'Grain elevators and county fair' },
  { name: 'Ostend', x: 83, y: 11, pop: 6000, kind: 'resort', lean: 0.2, likes: [2, 3, 3, 4, 3, 3, 2, 6], note: 'Fishing harbor, later a beach resort' },
  { name: 'Millbrook', x: 15, y: 19, pop: 3000, kind: 'mill', lean: -0.3, likes: [3, 2, 3, 6, 3, 2, 2, 4], note: 'Sawmills on the Brook' },
  { name: 'Coldspring', x: 22, y: 4, pop: 4000, kind: 'mining', lean: -0.6, likes: [3, 3, 3, 7, 3, 1, 2, 4], note: 'Coal seams in the north hills' },
  { name: 'Fennick', x: 66, y: 17, pop: 4500, kind: 'town', lean: 0, likes: [4, 3, 4, 3, 4, 3, 2, 4], note: 'Market town on the coast line' },
  { name: 'Tallis', x: 73, y: 40, pop: 5500, kind: 'town', lean: 0.3, likes: [4, 3, 4, 3, 5, 3, 2, 4], note: 'Courthouse town, ballpark' },
  { name: 'New Lyme', x: 55, y: 41, pop: 2500, kind: 'farm', lean: 0.4, likes: [3, 2, 3, 2, 4, 2, 3, 6], note: 'Orchards and creameries' },
  { name: 'Garrow', x: 7, y: 38, pop: 1800, kind: 'farm', lean: 0.7, likes: [3, 2, 3, 2, 3, 1, 2, 7], note: 'Ranch country' },
  { name: 'Saint Brandt', x: 29, y: 43, pop: 2800, kind: 'farm', lean: 0.35, likes: [4, 2, 3, 2, 3, 3, 2, 6], note: 'Mission church and tobacco barns' },
  { name: 'Pellham', x: 78, y: 4, pop: 2600, kind: 'port', lean: 0.1, likes: [3, 3, 4, 4, 3, 2, 2, 5], note: 'Lighthouse and cannery' },
  { name: 'Rookhaven', x: 40, y: 4, pop: 2200, kind: 'farm', lean: 0.2, likes: [3, 2, 3, 2, 3, 2, 3, 6], note: 'Dairy valley' },
  { name: 'Dunmere', x: 17, y: 10, pop: 2800, kind: 'resort', lean: 0.1, likes: [3, 2, 3, 2, 4, 4, 2, 5], note: 'Lake hotels and boathouses' },
  { name: 'Ashgrove', x: 59, y: 9, pop: 2000, kind: 'farm', lean: 0.3, likes: [3, 2, 3, 2, 3, 2, 3, 6], note: 'Apple country' },
  { name: 'Quarry Hill', x: 34, y: 25, pop: 2600, kind: 'mining', lean: -0.2, likes: [3, 3, 3, 6, 3, 2, 2, 4], note: 'Granite quarries' },
  { name: 'Linden', x: 49, y: 31, pop: 2200, kind: 'suburb', lean: 0.15, likes: [5, 3, 4, 2, 5, 3, 3, 4], note: 'Streetcar village outside the capital' },
  { name: 'Bellmoor', x: 72, y: 22, pop: 1600, kind: 'suburb', lean: 0.2, likes: [4, 3, 4, 2, 5, 3, 3, 4], note: 'Hills above Port Ashby' },
  { name: 'Silverton', x: 21, y: 39, pop: 1900, kind: 'town', lean: 0.1, likes: [4, 3, 3, 3, 4, 2, 2, 5], note: 'Crossroads town with a silver past' },
];

/** Starting towns offered on the new game screen, with what makes each different. */
export const STARTS: { town: number; pitch: string }[] = [
  { town: 2, pitch: 'Mill town. Labor news sells; the mill owners buy the ads.' },
  { town: 4, pitch: 'College town. Readers want science and culture, and lean Reform.' },
  { town: 5, pitch: 'Farm town. Human stories, prices and weather; leans Order.' },
  { town: 6, pitch: 'Fishing harbor on the coast, close to the big city.' },
];

/** Population multipliers by kind at 1890, 1920, 1950, 1980, 2005, 2030. */
const GROWTH_YEARS = [1890, 1920, 1950, 1980, 2005, 2030];
const GROWTH: Record<TownKind, number[]> = {
  city: [1, 1.7, 2.3, 2.2, 2.4, 2.7],
  capital: [1, 1.5, 2.1, 2.6, 3.0, 3.3],
  mill: [1, 1.5, 1.6, 1.1, 0.9, 0.9],
  port: [1, 1.4, 1.7, 1.6, 1.6, 1.7],
  college: [1, 1.3, 1.9, 2.8, 3.6, 4.2],
  farm: [1, 1.1, 1.1, 1.0, 1.0, 1.0],
  mining: [1, 1.6, 1.4, 0.8, 0.6, 0.55],
  resort: [1, 1.2, 1.6, 2.0, 2.3, 2.4],
  suburb: [1, 1.6, 4.5, 9, 11, 12],
  town: [1, 1.3, 1.6, 1.8, 2.0, 2.2],
};

export function townPop(t: TownDef, year: number): number {
  const g = GROWTH[t.kind];
  if (year <= GROWTH_YEARS[0]!) return t.pop;
  for (let i = 1; i < GROWTH_YEARS.length; i++) {
    const y1 = GROWTH_YEARS[i]!;
    if (year <= y1) {
      const y0 = GROWTH_YEARS[i - 1]!;
      const k = (year - y0) / (y1 - y0);
      return t.pop * (g[i - 1]! + (g[i]! - g[i - 1]!) * k);
    }
  }
  return t.pop * g[g.length - 1]!;
}

export type EdgeKind = 'road' | 'rail' | 'highway';

export interface Edge {
  a: number;
  b: number;
  kind: EdgeKind;
  /** Year it opens. */
  from: number;
}

const ROADS: [number, number][] = [
  [0, 3], [0, 20], [0, 10], [20, 6], [20, 9], [3, 19], [3, 11], [3, 10], [19, 1], [1, 18], [1, 9], [1, 17], [1, 15],
  [19, 4], [18, 2], [2, 7], [2, 8], [2, 16], [7, 16], [7, 5], [5, 21], [5, 12], [21, 13], [13, 4], [4, 11], [15, 8],
  [15, 17], [17, 9], [9, 6], [6, 14], [14, 17], [18, 5], [12, 21], [11, 10],
];
const RAILS: [number, number, number][] = [
  [0, 3, 1890], [3, 19, 1890], [19, 1, 1890], [1, 18, 1890], [18, 2, 1890], [2, 7, 1890], [1, 9, 1890], [9, 6, 1890],
  [3, 10, 1890], [2, 8, 1895], [7, 5, 1902], [6, 14, 1905], [19, 4, 1910],
];
const HIGHWAYS: [number, number][] = [[0, 3], [3, 19], [19, 1], [1, 18], [18, 2], [0, 20], [20, 9], [9, 6], [19, 4], [3, 10], [2, 7], [7, 5]];

export const EDGES: Edge[] = [
  ...ROADS.map(([a, b]) => ({ a, b, kind: 'road' as const, from: 0 })),
  ...RAILS.map(([a, b, from]) => ({ a, b, kind: 'rail' as const, from })),
  ...HIGHWAYS.map(([a, b]) => ({ a, b, kind: 'highway' as const, from: 1956 })),
];

export function edgeLength(e: Edge): number {
  const A = TOWNS[e.a]!;
  const B = TOWNS[e.b]!;
  return Math.hypot(A.x - B.x, A.y - B.y);
}

export function townDistance(a: number, b: number): number {
  const A = TOWNS[a]!;
  const B = TOWNS[b]!;
  return Math.hypot(A.x - B.x, A.y - B.y);
}

/**
 * Shortest path between two towns over the edges a vehicle may use (and that
 * are open in `year`). Returns the towns passed through, start and end
 * included, and the length in map units, or undefined when unreachable.
 */
export function shortestPath(from: number, to: number, kinds: readonly EdgeKind[], year: number): { towns: number[]; length: number } | undefined {
  if (from === to) return { towns: [from], length: 0 };
  const n = TOWNS.length;
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i]! < Infinity && (u < 0 || dist[i]! < dist[u]!)) u = i;
    if (u < 0) return undefined;
    if (u === to) break;
    done[u] = true;
    for (const e of EDGES) {
      if (!kinds.includes(e.kind) || e.from > year) continue;
      const v = e.a === u ? e.b : e.b === u ? e.a : -1;
      if (v < 0 || done[v]) continue;
      // Highways are faster: count them shorter so vans prefer them.
      const w = edgeLength(e) * (e.kind === 'highway' ? 0.7 : 1);
      if (dist[u]! + w < dist[v]!) {
        dist[v] = dist[u]! + w;
        prev[v] = u;
      }
    }
  }
  const towns: number[] = [];
  for (let v = to; v >= 0; v = prev[v]!) towns.unshift(v);
  let length = 0;
  for (let i = 1; i < towns.length; i++) length += townDistance(towns[i - 1]!, towns[i]!);
  return { towns, length };
}

/** Is a town on the rail network in `year`? */
export function onRail(town: number, year: number): boolean {
  return EDGES.some((e) => e.kind === 'rail' && e.from <= year && (e.a === town || e.b === town));
}

// ---- Terrain ---------------------------------------------------------------

export type Ground = 'sea' | 'lake' | 'river' | 'plain' | 'field' | 'forest' | 'hill' | 'mountain' | 'marsh';

const RIVER: [number, number][] = [
  [22, -1], [25, 7], [30, 14], [37, 18], [46, 22], [53, 27], [60, 30], [68, 31], [75, 28], [79, 27], [90, 27],
];
const CREEK: [number, number][] = [[35, 48], [38, 38], [43, 30], [46, 23]];

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function polyDist(px: number, py: number, pts: [number, number][]): number {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(px, py, pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1]));
  return d;
}

/** Where the coast is, as the x at which the sea starts on row y. */
export function coastX(y: number): number {
  return 84.5 + 3 * Math.sin(y * 0.21) + 1.5 * noise2(y * 0.3, 0, 7) - (Math.abs(y - 27) < 3 ? 3 - Math.abs(y - 27) : 0);
}

/** The ground at a map point. Deterministic: the same point is always the same ground. */
export function groundAt(x: number, y: number): Ground {
  // Wobble the river line a little so it does not look ruled.
  const w = 0.6 * (noise2(x * 0.35, y * 0.35, 3) - 0.5);
  if (x > coastX(y)) return 'sea';
  const lake = ((x - 10.5) / 5.2) ** 2 + ((y - 9.5) / 3.2) ** 2 + 0.25 * noise2(x * 0.5, y * 0.5, 11);
  if (lake < 1) return 'lake';
  if (polyDist(x, y + w, RIVER) < 0.55) return 'river';
  if (polyDist(x, y + w, CREEK) < 0.4) return 'river';
  const h = fbm2(x * 0.09, y * 0.12, 5, 4) + (x < 10 ? 0.16 * (1 - x / 10) : 0) + (y < 6 ? 0.12 * (1 - y / 6) : 0);
  if (h > 0.8) return 'mountain';
  if (h > 0.68) return 'hill';
  const f = fbm2(x * 0.14 + 40, y * 0.18, 9, 3);
  if (f > 0.62) return 'forest';
  if (x > coastX(y) - 2.2 && noise2(x, y, 5) > 0.6) return 'marsh';
  return noise2(x * 0.7, y * 0.9, 13) > 0.55 ? 'field' : 'plain';
}
