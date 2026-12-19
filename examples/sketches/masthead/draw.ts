import { type CellBuffer, type Color, drawFrame, wrapText } from '../../../src';
import { VEHICLES } from './eras';
import { EGA, PAPER, ROUTE_COLORS } from './palette';
import { canUseVehicle, type Game, routePlan, type Snapshot } from './rules';
import type { Tone } from './stories';
import { EDGES, type Ground, groundAt, TOWNS, townPop, WORLD_H, WORLD_W } from './world';

/**
 * Drawing for Morning Dispatch!: the state map at two zooms (terrain, roads, rails,
 * highways, towns, routes and moving delivery vehicles), the minimap, and
 * newspaper pages (the desk's front page preview and news popups).
 */

export const MAP_X = 0;
export const MAP_Y = 1;
export const MAP_W = 90;
export const MAP_H = 47;

export interface View {
  zoom: 1 | 2;
  /** World coordinates of the view's top-left corner. */
  ox: number;
  oy: number;
}

export type Overlay = 'routes' | 'share' | 'lean' | 'fresh';

const GROUND: Record<Ground, { ch: string; fg: Color; bg: Color }> = {
  sea: { ch: '~', fg: EGA.lblue, bg: EGA.blue },
  lake: { ch: '~', fg: EGA.lcyan, bg: EGA.blue },
  river: { ch: '~', fg: EGA.lcyan, bg: EGA.blue },
  plain: { ch: ' ', fg: EGA.lgreen, bg: EGA.green },
  field: { ch: ',', fg: EGA.yellow, bg: EGA.green },
  forest: { ch: '&', fg: EGA.black, bg: EGA.green },
  hill: { ch: 'n', fg: EGA.brown, bg: EGA.green },
  mountain: { ch: '^', fg: EGA.white, bg: EGA.brown },
  marsh: { ch: '"', fg: EGA.cyan, bg: EGA.green },
};

interface TerrainCache {
  w: number;
  h: number;
  ground: Ground[];
}

const terrain: Partial<Record<1 | 2, TerrainCache>> = {};

function terrainFor(zoom: 1 | 2): TerrainCache {
  const c = terrain[zoom];
  if (c) return c;
  const w = WORLD_W * zoom;
  const h = WORLD_H * zoom;
  const ground: Ground[] = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ground[y * w + x] = groundAt((x + 0.5) / zoom, (y + 0.5) / zoom);
  // A lone plain cell inside water reads as noise; and sprinkle some plains with grass dots.
  const t = { w, h, ground };
  terrain[zoom] = t;
  return t;
}

/** Screen cell of a world point in a view. */
export function toScreen(v: View, wx: number, wy: number): [number, number] {
  return [Math.floor((wx - v.ox) * v.zoom) + MAP_X, Math.floor((wy - v.oy) * v.zoom) + MAP_Y];
}

/** World point at the center of a screen cell. */
export function toWorld(v: View, sx: number, sy: number): [number, number] {
  return [(sx - MAP_X + 0.5) / v.zoom + v.ox, (sy - MAP_Y + 0.5) / v.zoom + v.oy];
}

export function clampView(v: View): void {
  const maxX = WORLD_W - MAP_W / v.zoom;
  const maxY = WORLD_H - MAP_H / v.zoom;
  v.ox = Math.max(0, Math.min(maxX, v.ox));
  v.oy = Math.max(0, Math.min(maxY, v.oy));
}

function lineGlyph(dx: number, dy: number, kind: 'road' | 'rail' | 'highway'): string {
  // Cells are about twice as tall as wide.
  const ax = Math.abs(dx);
  const ay = Math.abs(dy) * 2;
  if (kind === 'highway') return ay > ax * 2.2 ? 'H' : '=';
  if (kind === 'rail') return ay > ax * 2.2 ? '#' : ax > ay * 2.2 ? '=' : dx * dy > 0 ? '\\' : '/';
  if (ay > ax * 2.2) return '|';
  if (ax > ay * 2.2) return '-';
  return dx * dy > 0 ? '\\' : '/';
}

const EDGE_STYLE = {
  road: EGA.brown,
  rail: EGA.black,
  highway: EGA.yellow,
};

function drawSegment(buf: CellBuffer, v: View, ax: number, ay: number, bx: number, by: number, ch: string, fg: Color, bg?: Color, skip = 0.9): void {
  const len = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(len * v.zoom * 2.5));
  let lx = -999;
  let ly = -999;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Leave the town cells themselves alone.
    if (t * len < skip || (1 - t) * len < skip) continue;
    const [sx, sy] = toScreen(v, ax + (bx - ax) * t, ay + (by - ay) * t);
    if (sx === lx && sy === ly) continue;
    lx = sx;
    ly = sy;
    if (sx < MAP_X || sy < MAP_Y || sx >= MAP_X + MAP_W || sy >= MAP_Y + MAP_H) continue;
    const i0 = buf.index(sx, sy);
    buf.glyph[i0] = ch.codePointAt(0)!;
    buf.fg[i0] = fg;
    if (bg !== undefined) buf.bg[i0] = bg;
  }
}

/** Pairs of towns joined by each route's path, with the route's color. */
function routeLinks(g: Game): { a: number; b: number; color: Color; route: number }[] {
  const out: { a: number; b: number; color: Color; route: number }[] = [];
  for (const r of g.routes) {
    if (!canUseVehicle(r.vehicle, g.year)) continue;
    const p = routePlan(r, g.year).path;
    for (let i = 1; i < p.length; i++) out.push({ a: p[i - 1]!, b: p[i]!, color: ROUTE_COLORS[r.color % ROUTE_COLORS.length]!, route: r.id });
  }
  return out;
}

export interface MapOptions {
  overlay: Overlay;
  time: number;
  selectedTown: number;
  selectedRoute: number;
  /** Towns to mark while a route is being built. */
  marks?: number[];
  /** Towns that can be added to the route being built. */
  candidates?: number[];
}

export function drawMap(buf: CellBuffer, g: Game, v: View, o: MapOptions): void {
  const t = terrainFor(v.zoom);
  const ox = Math.round(v.ox * v.zoom);
  const oy = Math.round(v.oy * v.zoom);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const gx = x + ox;
      const gy = y + oy;
      const gr = gx < t.w && gy < t.h ? t.ground[gy * t.w + gx]! : 'sea';
      const s = GROUND[gr];
      let ch = s.ch;
      if (gr === 'sea' && ((gx * 7 + gy * 13 + Math.floor(o.time * 1.5)) % 11 === 0)) ch = '-';
      if (gr === 'plain' && (gx * 31 + gy * 17) % 9 === 0) ch = '.';
      buf.set(MAP_X + x, MAP_Y + y, ch, s.fg, s.bg);
    }
  }
  // Roads, then rails, then highways on top.
  for (const kind of ['road', 'rail', 'highway'] as const) {
    for (const e of EDGES) {
      if (e.kind !== kind || e.from > g.year) continue;
      const A = TOWNS[e.a]!;
      const B = TOWNS[e.b]!;
      drawSegment(buf, v, A.x, A.y, B.x, B.y, lineGlyph(B.x - A.x, B.y - A.y, kind), EDGE_STYLE[kind]);
    }
  }
  // Routes: the roads they use, in the route's color.
  if (o.overlay === 'routes') {
    for (const l of routeLinks(g)) {
      const A = TOWNS[l.a]!;
      const B = TOWNS[l.b]!;
      const sel = l.route === o.selectedRoute;
      drawSegment(buf, v, A.x, A.y, B.x, B.y, sel ? '*' : lineGlyph(B.x - A.x, B.y - A.y, 'road'), l.color, sel ? EGA.black : undefined);
    }
    drawVehicles(buf, g, v, o.time);
  }
  drawTowns(buf, g, v, o);
}

function drawVehicles(buf: CellBuffer, g: Game, v: View, time: number): void {
  for (const r of g.routes) {
    if (!canUseVehicle(r.vehicle, g.year)) continue;
    const plan = routePlan(r, g.year);
    const pts = plan.path.map((i) => [TOWNS[i]!.x, TOWNS[i]!.y] as const);
    if (pts.length < 2) continue;
    let total = 0;
    const seg: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      seg.push(d);
      total += d;
    }
    const veh = VEHICLES[r.vehicle];
    for (let k = 0; k < Math.min(3, r.count); k++) {
      // Out and back along the route; faster vehicles move faster on the map.
      const speed = 1.2 + veh.mph / 8;
      let s = (time * speed + k * (total / r.count) + r.id * 7.3) % (2 * total);
      if (s > total) s = 2 * total - s;
      let i = 0;
      while (i < seg.length - 1 && s > seg[i]!) s -= seg[i++]!;
      const f = seg[i]! > 0 ? s / seg[i]! : 0;
      const wx = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * f;
      const wy = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * f;
      const [sx, sy] = toScreen(v, wx, wy);
      if (sx < MAP_X || sy < MAP_Y || sx >= MAP_X + MAP_W || sy >= MAP_Y + MAP_H) continue;
      buf.set(sx, sy, veh.glyph, EGA.white, ROUTE_COLORS[r.color % ROUTE_COLORS.length]!);
    }
  }
}

function townGlyph(pop: number): string {
  return pop < 4000 ? 'o' : pop < 15000 ? 'O' : pop < 60000 ? '@' : '#';
}

function shareColor(share: number): Color {
  return share > 0.6 ? EGA.white : share > 0.4 ? EGA.yellow : share > 0.2 ? EGA.lcyan : share > 0.02 ? EGA.cyan : EGA.dgray;
}

function townColors(g: Game, i: number, o: MapOptions): { fg: Color; bg: Color } {
  const t = g.towns[i]!;
  const served = t.readers > 50;
  if (o.overlay === 'share') return { fg: EGA.black, bg: shareColor(t.readers > 0 ? t.share : 0) };
  if (o.overlay === 'lean') {
    const l = TOWNS[i]!.lean;
    return { fg: EGA.white, bg: l < -0.35 ? EGA.red : l < -0.1 ? EGA.magenta : l > 0.35 ? EGA.blue : l > 0.1 ? EGA.lblue : EGA.dgray };
  }
  if (o.overlay === 'fresh') {
    const h = t.hour;
    return { fg: EGA.black, bg: !Number.isFinite(h) ? EGA.dgray : h <= 7 ? EGA.lgreen : h <= 9 ? EGA.yellow : EGA.lred };
  }
  if (g.plants.some((p) => p.town === i)) return { fg: EGA.white, bg: EGA.red };
  return served ? { fg: EGA.black, bg: EGA.white } : { fg: EGA.black, bg: EGA.lgray };
}

function drawTowns(buf: CellBuffer, g: Game, v: View, o: MapOptions): void {
  const blink = Math.floor(o.time * 3) % 2 === 0;
  TOWNS.forEach((def, i) => {
    const pop = townPop(def, g.year);
    const [sx, sy] = toScreen(v, def.x, def.y);
    const c = townColors(g, i, o);
    const big = v.zoom === 2;
    const cells: [number, number][] = big ? [[sx - 1, sy], [sx, sy], [sx + 1, sy]] : [[sx, sy]];
    const glyph = townGlyph(pop);
    for (const [x, y] of cells) {
      if (x < MAP_X || y < MAP_Y || x >= MAP_X + MAP_W || y >= MAP_Y + MAP_H) continue;
      buf.set(x, y, big ? (x === sx ? glyph : g.towns[i]!.bureau ? 'b' : '#') : glyph, c.fg, c.bg);
    }
    if (big && pop > 15000 && sy - 1 >= MAP_Y) for (const [x] of cells) buf.set(x, sy - 1, x === sx ? '^' : '#', c.fg, c.bg);
    const sel = i === o.selectedTown;
    const mark = o.marks?.includes(i);
    const cand = o.candidates?.includes(i);
    // Labels: every town when zoomed in; bigger, served or selected ones when not.
    const show = big || sel || mark || cand || pop > 7000 || g.towns[i]!.readers > 50;
    if (!show) return;
    let label = def.name;
    if (mark) label = `${(o.marks!.indexOf(i) + 1).toString()}.${label}`;
    const lx = big ? sx - Math.floor(label.length / 2) : sx + label.length + 2 > MAP_X + MAP_W ? sx - label.length - 1 : sx + 2;
    const ly = big ? sy + 1 : sy;
    if (ly >= MAP_Y + MAP_H) return;
    const fg = sel ? (blink ? EGA.yellow : EGA.white) : cand ? EGA.lgreen : mark ? EGA.yellow : EGA.white;
    buf.text(Math.max(MAP_X, Math.min(MAP_X + MAP_W - label.length, lx)), ly, label, fg, EGA.black);
  });
}

/** The whole state shrunk into a box, with the area view's frame on it. */
export function drawMinimap(buf: CellBuffer, g: Game, x: number, y: number, w: number, h: number, v: View): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const gr = groundAt(((i + 0.5) / w) * WORLD_W, ((j + 0.5) / h) * WORLD_H);
      const s = GROUND[gr];
      buf.set(x + i, y + j, gr === 'sea' || gr === 'lake' || gr === 'river' ? '~' : gr === 'mountain' ? '^' : ' ', s.fg, s.bg);
    }
  }
  TOWNS.forEach((def, i) => {
    const sx = x + Math.floor((def.x / WORLD_W) * w);
    const sy = y + Math.floor((def.y / WORLD_H) * h);
    const t = g.towns[i]!;
    buf.set(sx, sy, t.readers > 50 ? '*' : '.', t.readers > 50 ? EGA.white : EGA.black, t.readers > 50 ? EGA.red : EGA.green);
  });
  if (v.zoom === 2) {
    const fx = x + Math.floor((v.ox / WORLD_W) * w);
    const fy = y + Math.floor((v.oy / WORLD_H) * h);
    const fw = Math.max(2, Math.round((MAP_W / 2 / WORLD_W) * w));
    const fh = Math.max(2, Math.round((MAP_H / 2 / WORLD_H) * h));
    drawFrame(buf, fx, fy, Math.min(fw, x + w - fx), Math.min(fh, y + h - fy), { style: 'ascii', fg: EGA.yellow });
  }
}

/** Shares and links of a replay snapshot drawn on the region map. */
export function drawReplayMap(buf: CellBuffer, snap: Snapshot, v: View, time: number): void {
  const t = terrainFor(1);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const gr = t.ground[y * t.w + x]!;
      const s = GROUND[gr];
      buf.set(MAP_X + x, MAP_Y + y, s.ch === ' ' ? ' ' : s.ch, s.fg, s.bg);
    }
  }
  for (const e of EDGES) {
    if (e.kind !== 'road' || e.from > snap.year) continue;
    const A = TOWNS[e.a]!;
    const B = TOWNS[e.b]!;
    drawSegment(buf, v, A.x, A.y, B.x, B.y, lineGlyph(B.x - A.x, B.y - A.y, 'road'), EGA.brown);
  }
  for (const [a, b] of snap.links) {
    const A = TOWNS[a]!;
    const B = TOWNS[b]!;
    drawSegment(buf, v, A.x, A.y, B.x, B.y, '*', EGA.lred, EGA.black);
  }
  TOWNS.forEach((def, i) => {
    const [sx, sy] = toScreen(v, def.x, def.y);
    const sh = (snap.share[i] ?? 0) / 100;
    const pulse = sh > 0.02 && Math.floor(time * 2 + i) % 7 === 0;
    buf.set(sx, sy, townGlyph(townPop(def, snap.year)), EGA.black, pulse ? EGA.white : shareColor(sh));
    if (sh > 0.02 || townPop(def, snap.year) > 12000) buf.text(sx + 2, sy, def.name, sh > 0.02 ? EGA.white : EGA.lgray, EGA.black);
  });
}

// ---- Paper -----------------------------------------------------------------

/** Fake body text: lines of word-like dashes, seeded so they stay put. */
export function bodyLines(buf: CellBuffer, x: number, y: number, w: number, rows: number, seed: number, ink: Color = PAPER.faint, bg: Color = PAPER.bg): void {
  for (let r = 0; r < rows; r++) {
    let s = '';
    let k = seed * 17 + r * 31;
    while (s.length < w) {
      k = (k * 1103515245 + 12345) & 0x7fffffff;
      const word = 2 + (k % 7);
      s += `${'~'.repeat(word)} `;
    }
    const last = r === rows - 1 ? Math.floor(w * 0.6) : w;
    buf.text(x, y + r, s.slice(0, last), ink, bg);
  }
}

export interface FrontPage {
  paper: string;
  dateline: string;
  lead?: { text: string; tone: Tone };
  folds: { text: string; tone: Tone }[];
  seed: number;
}

/** A front page: masthead, dateline, the lead headline across the page and two stories below the fold. */
export function drawFrontPage(buf: CellBuffer, x: number, y: number, w: number, h: number, p: FrontPage): void {
  buf.rect(x, y, w, h, ' ', PAPER.ink, PAPER.bg);
  // Masthead: "THE" and the town small, the last word in big letters.
  const words = p.paper.toUpperCase().split(' ');
  const last = words.pop() ?? '';
  const pre = words.join(' ');
  const bigW = last.length * 4 - 1;
  if (bigW <= w - 2) {
    buf.text(x + Math.floor((w - pre.length) / 2), y + 1, pre, PAPER.ink, PAPER.bg);
    bigLetters(buf, x + Math.floor((w - bigW) / 2), y + 2, last, PAPER.ink, PAPER.bg);
  } else {
    buf.text(x + Math.floor((w - p.paper.length) / 2), y + 3, p.paper.toUpperCase(), PAPER.ink, PAPER.bg);
  }
  const ruleY = y + 7;
  buf.rect(x + 1, ruleY, w - 2, 1, '=', PAPER.ink, PAPER.bg);
  const dl = p.dateline.slice(0, w - 2);
  buf.text(x + Math.floor((w - dl.length) / 2), ruleY + 1, dl, PAPER.ink, PAPER.bg);
  buf.rect(x + 1, ruleY + 2, w - 2, 1, '-', PAPER.rule, PAPER.bg);
  let cy = ruleY + 3;
  if (p.lead) {
    const lines = wrapText(p.lead.text.toUpperCase(), w - 4).slice(0, 3);
    for (const l of lines) {
      buf.text(x + Math.floor((w - l.length) / 2), cy, l, p.lead.tone === 'L' ? EGA.red : PAPER.ink, PAPER.bg);
      cy++;
    }
  } else {
    buf.text(x + 2, cy, '(choose a lead story)', PAPER.faint, PAPER.bg);
    cy++;
  }
  cy++;
  const bodyRows = Math.max(2, Math.floor((h - (cy - y) - 3) / 2));
  const colW = Math.floor((w - 5) / 2);
  bodyLines(buf, x + 2, cy, colW, bodyRows, p.seed);
  bodyLines(buf, x + 3 + colW, cy, colW, bodyRows, p.seed + 1);
  cy += bodyRows + 1;
  buf.rect(x + 1, cy - 1, w - 2, 1, '-', PAPER.rule, PAPER.bg);
  for (let k = 0; k < 2; k++) {
    const cx = x + 2 + k * (colW + 1);
    const f = p.folds[k];
    let fy = cy;
    if (f) {
      for (const l of wrapText(f.text, colW).slice(0, 2)) {
        buf.text(cx, fy, l, f.tone === 'L' ? EGA.red : PAPER.ink, PAPER.bg);
        fy++;
      }
    } else {
      buf.text(cx, fy, '(below the fold)', PAPER.faint, PAPER.bg);
      fy++;
    }
    bodyLines(buf, cx, fy, colW, Math.max(1, y + h - fy - 1), p.seed + 5 + k);
  }
  if (colW > 0) for (let r = ruleY + 3 + 1; r < y + h - 1; r++) if (buf.glyph[buf.index(x + 2 + colW, r)] === 32) buf.set(x + 2 + colW, r, '|', PAPER.rule, PAPER.bg);
}

/** Big letters for mastheads: a 3x5 font in the letters themselves, a heavy look on paper. */
const FONT: Record<string, string[]> = {
  A: ['###', '# #', '###', '# #', '# #'], B: ['## ', '# #', '## ', '# #', '## '], C: ['###', '#  ', '#  ', '#  ', '###'],
  D: ['## ', '# #', '# #', '# #', '## '], E: ['###', '#  ', '## ', '#  ', '###'], F: ['###', '#  ', '## ', '#  ', '#  '],
  G: ['###', '#  ', '# #', '# #', '###'], H: ['# #', '# #', '###', '# #', '# #'], I: ['###', ' # ', ' # ', ' # ', '###'],
  J: ['  #', '  #', '  #', '# #', '###'], K: ['# #', '# #', '## ', '# #', '# #'], L: ['#  ', '#  ', '#  ', '#  ', '###'],
  M: ['# #', '###', '###', '# #', '# #'], N: ['###', '# #', '# #', '# #', '# #'], O: ['###', '# #', '# #', '# #', '###'],
  P: ['###', '# #', '###', '#  ', '#  '], Q: ['###', '# #', '# #', '###', '  #'], R: ['###', '# #', '## ', '# #', '# #'],
  S: ['###', '#  ', '###', '  #', '###'], T: ['###', ' # ', ' # ', ' # ', ' # '], U: ['# #', '# #', '# #', '# #', '###'],
  V: ['# #', '# #', '# #', '# #', ' # '], W: ['# #', '# #', '###', '###', '# #'], X: ['# #', '# #', ' # ', '# #', '# #'],
  Y: ['# #', '# #', ' # ', ' # ', ' # '], Z: ['###', '  #', ' # ', '#  ', '###'], "'": [' # ', ' # ', '   ', '   ', '   '],
  '0': ['###', '# #', '# #', '# #', '###'], '1': [' # ', '## ', ' # ', ' # ', '###'], '2': ['###', '  #', '###', '#  ', '###'],
  '3': ['###', '  #', ' ##', '  #', '###'], '4': ['# #', '# #', '###', '  #', '  #'], '5': ['###', '#  ', '###', '  #', '###'],
  '6': ['###', '#  ', '###', '# #', '###'], '7': ['###', '  #', ' # ', ' # ', ' # '], '8': ['###', '# #', '###', '# #', '###'],
  '9': ['###', '# #', '###', '  #', '###'], ',': ['   ', '   ', '   ', ' # ', '#  '],
  '-': ['   ', '   ', '###', '   ', '   '], '.': ['   ', '   ', '   ', '   ', ' # '], ' ': ['   ', '   ', '   ', '   ', '   '],
  '!': [' # ', ' # ', ' # ', '   ', ' # '],
};

export function bigLetters(buf: CellBuffer, x: number, y: number, text: string, fg: Color, bg?: Color): void {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const rows = FONT[ch] ?? FONT[' ']!;
    rows.forEach((row, r) => {
      for (let i = 0; i < 3; i++) if (row[i] === '#') buf.set(cx + i, y + r, /[A-Z!]/.test(ch) ? ch : '#', fg, bg);
    });
    cx += 4;
  }
}

/** A news popup in the style of a newspaper clipping. */
export function drawClipping(buf: CellBuffer, cx: number, cy: number, w: number, masthead: string, title: string, text: string, footer: string): { x: number; y: number; h: number } {
  const lines = wrapText(text, w - 6);
  const titleLines = wrapText(title.toUpperCase(), w - 6);
  const h = 8 + titleLines.length + lines.length;
  const x = Math.floor(cx - w / 2);
  const y = Math.floor(cy - h / 2);
  buf.rect(x + 1, y + 1, w, h, ' ', EGA.black, EGA.black);
  buf.rect(x, y, w, h, ' ', PAPER.ink, PAPER.bg);
  drawFrame(buf, x, y, w, h, { style: 'double', fg: PAPER.ink, fill: PAPER.bg });
  buf.text(x + Math.floor((w - masthead.length) / 2), y + 1, masthead, PAPER.ink, PAPER.bg);
  buf.rect(x + 2, y + 2, w - 4, 1, '=', PAPER.ink, PAPER.bg);
  let ly = y + 3;
  for (const l of titleLines) {
    buf.text(x + Math.floor((w - l.length) / 2), ly, l, EGA.red, PAPER.bg);
    ly++;
  }
  buf.rect(x + 2, ly, w - 4, 1, '-', PAPER.rule, PAPER.bg);
  ly++;
  for (const l of lines) {
    buf.text(x + 3, ly, l, PAPER.ink, PAPER.bg);
    ly++;
  }
  buf.text(x + w - footer.length - 3, y + h - 2, footer, PAPER.faint, PAPER.bg);
  return { x, y, h };
}
