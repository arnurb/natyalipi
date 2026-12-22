import { fbm2, noise2 } from '../../../src';

/**
 * The regions of Morning Dispatch! II. Each scenario has its own square of
 * country with hills, coast and rivers, grown from a seed: a height field
 * that the map screen draws in 3D, plus cities (where papers are sold) and
 * news sites (where stories come from).
 */

export const N = 64;

export const BEATS = ['politics', 'business', 'crime', 'sports', 'science', 'culture'] as const;
export type Beat = (typeof BEATS)[number];
export const BEAT_NAME = ['Politics', 'Business', 'Crime', 'Sports', 'Science', 'Culture'];

export type CityKind = 'capital' | 'port' | 'mill' | 'farm' | 'college' | 'mining' | 'resort' | 'suburb';
export type SiteKind = 'capitol' | 'exchange' | 'courthouse' | 'ballpark' | 'university' | 'theater' | 'harbor' | 'mine' | 'airfield' | 'resort';

/** Reader tastes per beat for each kind of city (BEATS order). */
export const TASTE: Record<CityKind, number[]> = {
  capital: [7, 4, 3, 3, 2, 3],
  port: [3, 6, 5, 3, 1, 3],
  mill: [4, 4, 4, 5, 1, 2],
  farm: [4, 5, 2, 4, 3, 2],
  college: [4, 2, 2, 3, 7, 5],
  mining: [4, 4, 5, 5, 2, 1],
  resort: [2, 3, 3, 4, 2, 7],
  suburb: [4, 5, 3, 5, 3, 4],
};
export const KIND_NAME: Record<CityKind, string> = {
  capital: 'Capital city', port: 'Port city', mill: 'Mill town', farm: 'Farm town', college: 'College town', mining: 'Mining town', resort: 'Resort town', suburb: 'Suburb',
};

/** Columns of copy a week a level-one bureau files from each kind of site. */
export const SITES: Record<SiteKind, { name: string; supply: number[]; note: string }> = {
  capitol: { name: 'Statehouse', supply: [10, 1, 1, 0, 0, 0], note: 'Bills, budgets and back rooms' },
  exchange: { name: 'Exchange', supply: [1, 10, 1, 0, 0, 0], note: 'Prices, mergers and panics' },
  courthouse: { name: 'High Court', supply: [3, 1, 9, 0, 0, 0], note: 'Trials, warrants and verdicts' },
  ballpark: { name: 'Ballpark', supply: [0, 1, 0, 10, 0, 1], note: 'Box scores and pennant races' },
  university: { name: 'University', supply: [1, 0, 0, 1, 9, 2], note: 'Laboratories and lecture halls' },
  theater: { name: 'Theater Row', supply: [0, 1, 1, 0, 0, 10], note: 'Openings, stars and scandals' },
  harbor: { name: 'Docks', supply: [0, 6, 5, 0, 0, 0], note: 'Cargo, smugglers and strikes' },
  mine: { name: 'Mine Works', supply: [3, 5, 3, 0, 1, 0], note: 'Payrolls, cave-ins and unions' },
  airfield: { name: 'Proving Field', supply: [2, 2, 0, 0, 7, 0], note: 'Test flights and new machines' },
  resort: { name: 'Fairground', supply: [0, 1, 1, 5, 0, 5], note: 'Races, shows and prize pies' },
};

export interface City {
  type: 'city';
  name: string;
  x: number;
  y: number;
  /** Thousands of people at the scenario's start. */
  pop: number;
  kind: CityKind;
  taste: number[];
}
export interface Site {
  type: 'site';
  name: string;
  x: number;
  y: number;
  kind: SiteKind;
}
export type Node = City | Site;

export interface RegionDef {
  seed: number;
  coast: 'east' | 'west' | 'south' | 'none';
  /** 0 gentle to 1 alpine. */
  rugged: number;
  river: boolean;
  cities: [string, CityKind, number][];
  sites: [SiteKind, string?][];
}

export interface World {
  def: RegionDef;
  /** (N + 1) squared corner heights; below 0 is water. */
  height: Float32Array;
  /** Woodland density per corner, 0..1. */
  wood: Float32Array;
  nodes: Node[];
  nCities: number;
}

/** Ground height at a point: at or below 0 is water. */
export function heightAt(w: World, x: number, y: number): number {
  const cx = Math.max(0, Math.min(N - 0.001, x));
  const cy = Math.max(0, Math.min(N - 0.001, y));
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const fx = cx - ix;
  const fy = cy - iy;
  const s = N + 1;
  const i = iy * s + ix;
  const h = w.height;
  return (h[i]! * (1 - fx) + h[i + 1]! * fx) * (1 - fy) + (h[i + s]! * (1 - fx) + h[i + s + 1]! * fx) * fy;
}

export function woodAt(w: World, x: number, y: number): number {
  const ix = Math.max(0, Math.min(N, Math.round(x)));
  const iy = Math.max(0, Math.min(N, Math.round(y)));
  return w.wood[iy * (N + 1) + ix]!;
}

function lcg(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map<string, World>();

export function buildWorld(def: RegionDef): World {
  const key = JSON.stringify(def);
  const hit = cache.get(key);
  if (hit) return hit;
  const s = N + 1;
  const height = new Float32Array(s * s);
  const wood = new Float32Array(s * s);
  const sd = def.seed;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const base = fbm2(x * 0.055, y * 0.055, sd, 5);
      const ridge = 1 - Math.abs(2 * fbm2(x * 0.045 + 30, y * 0.045 + 9, sd + 5, 4) - 1);
      let h = Math.max(0.24, 0.5 + (base - 0.4) * 3.6) + Math.max(0, ridge - 0.7) * 21 * def.rugged * Math.max(0, base - 0.32) * 2.4;
      if (h > 3.6) h = 3.6 + (h - 3.6) * 0.5;
      const edge = def.coast === 'east' ? N - x : def.coast === 'west' ? x : def.coast === 'south' ? N - y : 99;
      const along = def.coast === 'south' ? x : y;
      const shore = edge - 6 - 7 * (fbm2(along * 0.09, 3, sd + 11, 3) - 0.35) * 2;
      if (shore < 6) h = h * Math.max(0, shore / 6) + Math.min(0, shore) * 0.35 + (shore > 0 ? 0.12 : -0.15);
      height[y * s + x] = shore > 0 ? Math.max(0.12, h) : Math.min(-0.15, h);
      wood[y * s + x] = Math.max(0, Math.min(1, (fbm2(x * 0.11 + 50, y * 0.11, sd + 21, 4) - 0.53) * 7));
    }
  }
  const world: World = { def, height, wood, nodes: [], nCities: 0 };
  if (def.river) carveRiver(world, lcg(sd + 77));
  placeNodes(world, lcg(sd + 3));
  cache.set(key, world);
  return world;
}

/** A river wanders from the far side to the coast (or off the map), cutting its bed as it goes. */
function carveRiver(w: World, rnd: () => number): void {
  const c = w.def.coast;
  let x = c === 'east' ? 0 : c === 'west' ? N : 18 + rnd() * 28;
  let y = c === 'south' || c === 'none' ? 0 : 18 + rnd() * 28;
  let a = c === 'east' ? 0 : c === 'west' ? Math.PI : Math.PI / 2;
  const home = a;
  const s = N + 1;
  for (let i = 0; i < 400; i++) {
    a += (rnd() - 0.5) * 0.5 + (home - a) * 0.06;
    x += Math.cos(a) * 0.5;
    y += Math.sin(a) * 0.5;
    if (x < 0 || y < 0 || x > N || y > N) break;
    if (i > 40 && heightAt(w, x, y) < -0.3) break;
    for (let j = -3; j <= 3; j++) {
      for (let k = -3; k <= 3; k++) {
        const gx = Math.round(x) + k;
        const gy = Math.round(y) + j;
        if (gx < 0 || gy < 0 || gx > N || gy > N) continue;
        const d = Math.hypot(gx - x, gy - y);
        const at = gy * s + gx;
        const bank = d < 0.8 ? -0.12 : 0.14 + (d - 0.8) * 0.6;
        if (w.height[at]! > bank) w.height[at] = bank;
      }
    }
  }
}

function placeNodes(w: World, rnd: () => number): void {
  const taken: { x: number; y: number; r: number }[] = [];
  const nearWater = (x: number, y: number, r: number) => {
    for (let a = 0; a < 12; a++) if (heightAt(w, x + Math.cos(a * 0.52) * r, y + Math.sin(a * 0.52) * r) < 0) return true;
    return false;
  };
  const place = (kind: string, r: number): { x: number; y: number } => {
    let best = { x: N / 2, y: N / 2 };
    let bestScore = -Infinity;
    for (let t = 0; t < 220; t++) {
      const x = 5 + rnd() * (N - 10);
      const y = 5 + rnd() * (N - 10);
      const h = heightAt(w, x, y);
      if (h < 0.05 || nearWater(x, y, 1.6)) continue;
      let gap = 99;
      for (const o of taken) gap = Math.min(gap, Math.hypot(o.x - x, o.y - y) - o.r - r);
      if (gap < 3) continue;
      let score = Math.min(gap, 9) * 0.35 + rnd() * 1.5 - Math.abs(h - 0.7) * 0.7;
      const water = nearWater(x, y, 4.2);
      if (kind === 'port' || kind === 'harbor' || kind === 'resort') score += water ? 4 : -2;
      if (kind === 'mining' || kind === 'mine') score += Math.min(3, h) * 1.2;
      if (kind === 'farm') score += h < 1 ? 1.2 : -1;
      if (kind === 'capital' || kind === 'capitol' || kind === 'exchange') score -= Math.hypot(x - N / 2, y - N / 2) * 0.06;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    taken.push({ ...best, r });
    // Level the ground so buildings stand on it.
    const s = N + 1;
    const lvl = Math.max(0.3, heightAt(w, best.x, best.y));
    for (let j = -4; j <= 4; j++) {
      for (let k = -4; k <= 4; k++) {
        const gx = Math.round(best.x) + k;
        const gy = Math.round(best.y) + j;
        if (gx < 0 || gy < 0 || gx > N || gy > N) continue;
        const d = Math.hypot(gx - best.x, gy - best.y);
        const at = gy * s + gx;
        if (d > r + 1.8 || (w.height[at]! < 0 && d > 1.5)) continue;
        const t = Math.max(0, Math.min(1, (r + 1.8 - d) / 1.6));
        w.height[at] = w.height[at]! * (1 - t) + lvl * t;
        w.wood[at] = w.wood[at]! * (1 - t);
      }
    }
    return best;
  };
  for (const [name, kind, pop] of w.def.cities) {
    const p = place(kind, 1.6);
    const wobble = TASTE[kind].map((v) => v * (0.85 + rnd() * 0.3));
    const sum = wobble.reduce((a, b) => a + b, 0);
    w.nodes.push({ type: 'city', name, x: p.x, y: p.y, pop, kind, taste: wobble.map((v) => v / sum) });
  }
  w.nCities = w.nodes.length;
  for (const [kind, name] of w.def.sites) {
    const p = place(kind, 1.1);
    w.nodes.push({ type: 'site', name: name ?? SITES[kind].name, x: p.x, y: p.y, kind });
  }
}

/** Wire cost multiplier between two nodes: hills and water cost more. */
export function terrainFactor(w: World, a: number, b: number): number {
  const A = w.nodes[a]!;
  const B = w.nodes[b]!;
  let f = 0;
  let prev = heightAt(w, A.x, A.y);
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const h = heightAt(w, A.x + ((B.x - A.x) * i) / steps, A.y + ((B.y - A.y) * i) / steps);
    f += Math.abs(Math.max(0, h) - Math.max(0, prev)) * 0.9 + (h < 0 ? 0.12 : 0);
    prev = h;
  }
  return 1 + Math.min(2.5, f * 0.35);
}

export function nodeDistance(w: World, a: number, b: number): number {
  const A = w.nodes[a]!;
  const B = w.nodes[b]!;
  return Math.hypot(A.x - B.x, A.y - B.y);
}

/** A region for the sandbox: names and tastes drawn from a seed. */
export function randomRegion(seed: number): RegionDef {
  const r = lcg(seed * 7919 + 13);
  const first = ['Alder', 'Barrow', 'Cinder', 'Dover', 'Elm', 'Fairfax', 'Gannet', 'Hollis', 'Iron', 'Juniper', 'Kestrel', 'Larch', 'Marlow', 'North', 'Otter', 'Pine', 'Quill', 'Red', 'Sable', 'Thorn', 'Umber', 'Vesper', 'Willow', 'Yarrow'];
  const last = ['ton', ' Bend', ' Falls', 'ford', ' Junction', 'port', ' Ridge', 'mouth', ' Landing', 'bury', ' Crossing', 'field'];
  const names: string[] = [];
  while (names.length < 10) {
    const n = first.splice(Math.floor(r() * first.length), 1)[0]! + last[Math.floor(r() * last.length)]!;
    names.push(n);
  }
  const coast = (['east', 'west', 'south', 'none'] as const)[Math.floor(r() * 4)]!;
  const kinds: CityKind[] = ['capital', 'port', 'mill', 'college', 'farm', 'mining', 'resort', 'suburb', 'farm', 'mill'];
  const pops = [90, 130, 48, 30, 18, 24, 22, 40, 14, 36];
  const all: SiteKind[] = ['capitol', 'exchange', 'courthouse', 'ballpark', 'university', 'theater'];
  if (coast !== 'none') all.push('harbor');
  all.push(r() < 0.5 ? 'mine' : 'resort');
  return { seed, coast, rugged: 0.3 + r() * 0.7, river: r() < 0.8, cities: names.map((n, i) => [n, kinds[i]!, Math.round(pops[i]! * (0.8 + r() * 0.5))]), sites: all.map((k) => [k]) };
}
