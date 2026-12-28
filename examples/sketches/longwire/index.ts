import { type CellBuffer, type Color, dimBuffer, drawBar, drawFrame, PauseMenu, platform, rgb, type Sketch, type SketchSetup, wrapText } from '../../../src';
import { bodyLines } from '../masthead/draw';
import { posterText, posterWidth } from './poster';
import { autoplay, rivalTurn } from './ai';
import { COLUMN, copyChief, LESSON_IDS, LESSONS, PHOTO_H, PHOTO_W } from './cases';
import { blitMap, type MapCache, project, type Rect, renderMap, type Scene, traceWire, type Tint, type View, ZOOMS } from './iso';
import { BEAT_COLOR, BRASS_THEME, COMPANY, INK, lit, mix } from './palette';
import {
  adDef, advice, type BalanceCase, balanceDef, bestWire, borrow, buyBack, buyIndie, buyoutCost, buyShares, buyTech, bureauCost, callVoice, canBid, canSign, cityDef, closeBureau, closeMeeting, closePaper, type Company, companyValue, costs, creditLimit,
  cutWire, DESERT, DIFFICULTIES, dropClient, endGame, fairPrice, fortune, foundPaper, type Game, goalsOf, hasTech, holds, income, isCity, issueShares, jammed, type LeadChoice, type Ledger, loadGame, lookAt, LOT, lotPrice, marginRoom, me, MEDAL_KEY,
  merge, mergeCost, metric, newGame, nodeName, openBureau, openMeeting, paperCostIn, paperIn, paperName, pathsFrom, photoDef, type Popup, publicShares, RANKS, rate, readersOf, repay, runLead, SAVE_KEY, saveGame, scenarioOf, sellShares, settleAd, settleBalance,
  settlePhoto, signClient, stepWeek, storyDef, stringWire, TECHS, upgradeAll, upgradeAllCost, verdict, type Verdict, wage, wireCost, WIRES, worldOf,
} from './rules';
import { type Goal, type Medal, MEDALS, METRIC_NAME, OWNERS, PLAYER_ART, SCENARIOS } from './scenarios';
import { BEAT_NAME, BEATS, KIND_NAME, N, type Site, SITES } from './world';

/**
 * Morning Dispatch! II, "The Long Wire" (code name longwire): the sequel to
 * the newspaper tycoon game, in the spirit of the second wave of railroad
 * tycoons. A turnable 3D map, news carried like cargo from bureaus to papers
 * over a wire network, rival owners on a stock market, scenarios with
 * medals, and three desks that teach the harder parts of reading the news.
 *
 * The screens are immediate mode: drawing a button also registers where it
 * is and which key presses it, and the next update runs the one that was hit.
 */

export const COLS = 150;
export const ROWS = 56;
const MAP: Rect = { x: 0, y: 1, w: 112, h: 49 };
const PX = 112;
const PW = 38;

type Mode = 'title' | 'select' | 'brief' | 'map' | 'desk' | 'over' | 'reel' | 'howto' | 'lessons';
type Dialog = 'exchange' | 'papers' | 'company' | 'goals' | 'workshop';
type Stage = 'lead' | 'special' | 'result';

const SPEEDS = [2, 5, 14];

const money = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const kmoney = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e4 ? `${Math.round(a / 1000)}k` : Math.round(a).toLocaleString('en-US');
  return `${v < 0 ? '-' : ''}$${s}`;
};
const num = (v: number) => Math.round(v).toLocaleString('en-US');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateText = (y: number) => `${MONTHS[Math.min(11, Math.floor((y % 1) * 12))]} ${Math.floor(y)}`;
const medalColor = (m: Medal): Color => (m === 'gold' ? INK.gold : m === 'silver' ? INK.silver : INK.bronze);
const metricText = (m: Goal['m'], v: number) => (m === 'value' || m === 'fortune' ? kmoney(v) : m === 'control' ? `${v}%` : num(v));

const HOWTO: string[] = [
  '!YOU OWN NEWSPAPERS. PAPERS NEED NEWS.',
  'News is gathered at news sites (the statehouse, the docks, the ballpark). Open a BUREAU at one and your reporter there files copy every week.',
  'A WIRE carries that copy to your papers. Copy goes stale on a long line, and a crowded line jams, so mind the distance and upgrade the wire as better ones are invented.',
  'Each town has its own tastes. A port wants business and crime; a college town wants science. Covering more beats makes every paper on the line better.',
  '',
  '!A TOWN CAN READ YOU IN THREE WAYS',
  'FOUND a paper of your own. BUY the old family paper. Or SIGN the family paper as a client: it pays a fee for your copy and stays independent.',
  '',
  '!CIVIC HEALTH',
  'Local reporters, yours or anyone\'s, keep a town honest. A town with nobody watching becomes a NEWS DESERT, shrinks, and stops buying papers. Local staff cost money and are worth it. Press M for the civic map.',
  '',
  '!THE BUDGET MEETING',
  'Every few months the editors meet. Pick the lead story and its headline, and decide whether every paper must run it or local editors may choose. Then one harder case: a photograph to examine, a paid story to refuse or label, or two sides who both want half the column.',
  '',
  '!THE EXCHANGE',
  'Every company is on the stock market, including yours. Buy shares with your own money (dividends fill your pocket). With a fifth of a rival, your company can bid for the rest. If a rival gets more than half of yours, you are out.',
  '',
  '!KEYS',
  'Space run or pause   1 2 3 speed   Arrows or right-drag move   Z X zoom   R turn the map   Tab next place   M map colors',
  'E exchange   P papers   C company   T workshop   G goals   Esc menu. Everything can be clicked as well.',
];

export interface LongwireOptions {
  store?: platform.KeyValueStore;
  /** Start straight in a scenario, for tests and screenshots. */
  start?: { scenario?: string; difficulty?: number; seed?: number };
  /** Open a budget meeting whose second case is of this kind. */
  desk?: 'photo' | 'ad' | 'balance';
  /** Let the autoplayer run this many weeks first. */
  autoWeeks?: number;
}

export const longwire: SketchSetup = makeLongwire();
export function makeLongwire(o: LongwireOptions = {}): SketchSetup {
  return (g) => setup(g, o);
}

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
  key?: string;
  fn: () => void;
}

function setup(g: Sketch, o: LongwireOptions): void {
  const bind = (a: string, keys: string[]) => g.input.bind(a, keys);
  bind('up', ['ArrowUp']);
  bind('down', ['ArrowDown']);
  bind('left', ['ArrowLeft']);
  bind('right', ['ArrowRight']);
  bind('fire', ['Enter', 'NumpadEnter']);
  bind('pause', ['Escape']);
  bind('Space', ['Space']);
  bind('Tab', ['Tab']);
  bind('plus', ['Equal', 'NumpadAdd']);
  bind('minus', ['Minus', 'NumpadSubtract']);
  bind('letters', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `Key${c}`));
  bind('digits', [...'123456789'].map((c) => `Digit${c}`));

  const buf = g.buffer;
  const store = o.store ?? platform.defaultStore();
  let mode: Mode = 'title';
  let game: Game | undefined;
  let modeTime = 0;
  let hits: Hit[] = [];
  /** Set while a dialog or popup covers what was drawn before it. */
  let hover = { x: -1, y: -1 };

  // Map state
  const view: View = { x: N / 2, y: N / 2, zoom: ZOOMS[0]!, rot: 0 };
  let zoomAt = 0;
  let sel = -1;
  let overlay: 'plain' | 'owner' | 'civic' = 'plain';
  let wireFrom = -1;
  let running = false;
  let speed = 0;
  let clock = 0;
  let dialog: Dialog | undefined;
  let popup: Popup | undefined;
  let exSel = 0;
  let status = '';
  let statusTime = 0;
  let cache: MapCache | undefined;
  let dragX = 0;
  let dragY = 0;
  const ticks: number[][] = [[], [], [], []];

  // Desk state
  let stage: Stage = 'lead';
  let lead: LeadChoice = { story: 0, head: 0, mustRun: false };
  let resultOf: 'lead' | 'special' = 'lead';
  let inches = 6;
  let loupe = -1;
  let said = '';

  // Menus
  let pickScenario = 0;
  let pickDiff = 1;
  let back: Mode = 'title';
  let last: Verdict | undefined;
  let reelAt = 0;
  let reelPlay = true;
  let demo: Game | undefined;
  let demoClock = 0;

  const say = (s: string) => {
    status = s;
    statusTime = 5;
  };
  const tick = () => g.beep({ freq: 880, duration: 0.015, volume: 0.07, wave: 'square' });
  const thunk = () => g.beep({ freq: 240, to: 130, duration: 0.09, volume: 0.16, wave: 'square' });
  const wrong = () => g.beep({ freq: 160, duration: 0.09, volume: 0.1, wave: 'square' });
  const morse = () => g.jingle([1200, 0, 1200, 1200, 0, 1200], { step: 0.045, wave: 'sine', volume: 0.09 });

  // ---- Saving ----
  const save = () => {
    if (!game) return;
    try {
      store.setItem(SAVE_KEY, saveGame(game));
    } catch {
      /* storage full or blocked */
    }
  };
  const saved = (): string | null => {
    try {
      return store.getItem(SAVE_KEY);
    } catch {
      return null;
    }
  };
  const medals = (): Record<string, Medal> => {
    try {
      return JSON.parse(store.getItem(MEDAL_KEY) ?? '{}') as Record<string, Medal>;
    } catch {
      return {};
    }
  };
  const keepMedal = (G: Game) => {
    if (!G.medal) return;
    const m = medals();
    const old = m[G.scenario];
    if (old && MEDALS.indexOf(old) >= MEDALS.indexOf(G.medal)) return;
    m[G.scenario] = G.medal;
    try {
      store.setItem(MEDAL_KEY, JSON.stringify(m));
    } catch {
      /* ignore */
    }
  };

  // ---- Immediate-mode pieces ----
  const under = (x: number, y: number, w: number, h: number) => hover.x >= x && hover.x < x + w && hover.y >= y && hover.y < y + h;
  function region(x: number, y: number, w: number, h: number, fn: () => void, key?: string): void {
    hits.push({ x, y, w, h, fn, key });
  }
  /** A brass button: "N  Found a paper   $40k". The key letter is drawn brighter. */
  function button(x: number, y: number, w: number, key: string, label: string, fn: () => void, on = true, right = ''): void {
    const hot = on && under(x, y, w, 1);
    const bg = !on ? INK.walnut : hot ? INK.brass : INK.walnutHi;
    const fg = !on ? INK.faint : hot ? INK.walnut : INK.cream;
    buf.rect(x, y, w, 1, ' ', fg, bg);
    const k = key.replace(/^(Key|Digit)/, '').replace('fire', 'Enter').replace('pause', 'Esc').replace('plus', '+').replace('minus', '-').replace('left', '<-').replace('right', '->');
    buf.text(x + 1, y, k, !on ? INK.faint : hot ? INK.walnut : INK.gold, bg);
    buf.text(x + k.length + 2, y, label.slice(0, w - k.length - 2 - (right ? right.length + 1 : 0)), fg, bg);
    if (right) buf.text(x + w - right.length - 1, y, right, fg, bg);
    hits.push({ x, y, w, h: 1, key, fn: on ? fn : wrong });
  }
  /** Cover the screen: nothing drawn before this can be clicked. */
  function shade(k = 0.45): void {
    dimBuffer(buf, k);
    hits = [];
  }
  function board(x: number, y: number, w: number, h: number, title: string): void {
    buf.rect(x + 1, y + 1, w + 1, h, ' ', INK.black, INK.black);
    drawFrame(buf, x, y, w, h, { style: 'double', fg: INK.brass, fill: INK.walnut });
    const t = ` ${title} `;
    buf.text(x + Math.floor((w - t.length) / 2), y, t, INK.walnut, INK.brass);
  }
  function sheet(x: number, y: number, w: number, h: number): void {
    buf.rect(x + 1, y + 1, w, h, ' ', INK.black, INK.black);
    buf.rect(x, y, w, h, ' ', INK.ink, INK.paper);
  }
  function para(x: number, y: number, w: number, s: string, fg: Color, bg: Color, max = 99): number {
    const lines = wrapText(s, w).slice(0, max);
    lines.forEach((l, i) => buf.text(x, y + i, l, fg, bg));
    return y + lines.length;
  }
  function portrait(x: number, y: number, owner: number, tone: Color): void {
    const art = owner < 0 ? PLAYER_ART : OWNERS[owner]!.art;
    const bg = mix(INK.black, tone, 0.28);
    buf.rect(x, y, 16, 11, ' ', tone, bg);
    drawFrame(buf, x, y, 16, 11, { style: 'single', fg: INK.brass, fill: bg });
    art.forEach((l, j) => {
      for (let i = 0; i < Math.min(14, l.length); i++) if (l[i] !== ' ') buf.set(x + 1 + i, y + 1 + j, l[i]!, j > 6 ? tone : INK.cream, bg);
    });
  }

  // ---- Starting and leaving ----
  function start(s: { scenario?: string; difficulty?: number; seed?: number }): void {
    game = newGame(s);
    resetView();
    mode = 'brief';
    modeTime = 0;
    save();
  }
  function resetView(): void {
    const G = game!;
    zoomAt = 0;
    view.zoom = ZOOMS[0]!;
    view.x = N / 2;
    view.y = N / 2;
    view.rot = 0;
    sel = me(G).papers[0]?.city ?? -1;
    wireFrom = -1;
    running = false;
    overlay = 'plain';
    dialog = undefined;
    popup = undefined;
    clock = 0;
    for (const t of ticks) t.length = 0;
  }
  function toTitle(): void {
    if (game && !game.over) save();
    game = undefined;
    dialog = undefined;
    popup = undefined;
    mode = 'title';
    modeTime = 0;
  }
  function finish(): void {
    const G = game!;
    last = verdict(G);
    keepMedal(G);
    try {
      store.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    dialog = undefined;
    popup = undefined;
    mode = 'over';
    modeTime = 0;
    g.jingle(G.medal ? [523, 659, 784, 1047, 784, 1047] : [392, 349, 330, 262], { step: 0.15, wave: 'triangle', volume: 0.22 });
  }
  const pause = new PauseMenu({
    cols: COLS, rows: ROWS, theme: BRASS_THEME, credits: g.credits, restart: false, titleLabel: 'Title screen',
    extra: [{ label: 'How to play', action: 'howto' }, { label: 'Save game', action: 'save' }, { label: 'Retire now', action: 'retire' }],
  });

  // ---- The map ----
  function sceneOf(G: Game): Scene {
    const w = worldOf(G);
    const tint: Tint = overlay === 'plain' ? 'none' : overlay;
    return {
      world: w, tint, year: G.year, winter: G.year > G.start + 0.5 && (G.year % 1 < 0.13 || G.year % 1 > 0.93),
      cities: G.cities.map((t, i) => ({ pop: t.pop, tint: overlay === 'civic' ? civicColor(t.civic) : overlay === 'owner' ? ownerColor(G, i) : undefined })),
    };
  }
  const civicColor = (v: number): Color => (v < DESERT ? rgb(176, 84, 44) : v < 45 ? rgb(200, 158, 62) : v < 60 ? rgb(142, 172, 70) : rgb(58, 158, 92));
  function ownerColor(G: Game, i: number): Color | undefined {
    let best: Color | undefined = G.cities[i]!.indieReaders > 50 ? rgb(150, 146, 132) : undefined;
    let r = G.cities[i]!.indieReaders;
    G.companies.forEach((c, k) => {
      const p = paperIn(c, i);
      if (p && p.readers > r) {
        r = p.readers;
        best = COMPANY[k];
      }
    });
    return best;
  }
  function mapPicture(G: Game, r: Rect): MapCache {
    const s = sceneOf(G);
    const key = [G.scenario, G.sandboxSeed, r.w, r.h, view.x.toFixed(2), view.y.toFixed(2), view.zoom, view.rot, s.winter, overlay, overlay === 'plain' ? Math.floor(G.year / 3) : G.week >> 2].join('|');
    if (!cache || cache.key !== key) {
      cache = renderMap(s, view, r);
      cache.key = key;
    }
    return cache;
  }
  const onScreen = (G: Game, i: number, r: Rect) => {
    const n = worldOf(G).nodes[i]!;
    const p = project(view, r, n.x, n.y, 0.6);
    return { x: Math.round(p.sx), y: Math.round(p.sy) };
  };

  function drawWires(G: Game, r: Rect, c: MapCache, wires: { a: number; b: number; k: number; hot?: boolean; kind?: number }[]): void {
    const w = worldOf(G);
    for (const e of wires) {
      const A = w.nodes[e.a]!;
      const B = w.nodes[e.b]!;
      const pa = project(view, r, A.x, A.y, 0.4);
      const pb = project(view, r, B.x, B.y, 0.4);
      const dx = Math.abs(pb.sx - pa.sx);
      const dy = Math.abs(pb.sy - pa.sy) * 2;
      const ch = dy > dx * 2.4 ? '|' : dx > dy * 2.4 ? '-' : (pb.sx - pa.sx) * (pb.sy - pa.sy) > 0 ? '\\' : '/';
      const col = e.hot ? INK.bad : e.k === 0 ? COMPANY[0]! : mix(COMPANY[e.k]!, INK.black, 0.25);
      let n = 0;
      traceWire(w, view, r, c, A.x, A.y, B.x, B.y, (sx, sy) => {
        if (sx >= buf.cols || sy >= buf.rows) return;
        const i = sy * buf.cols + sx;
        const pole = view.zoom > 1.5 && n % 6 === 3;
        buf.glyph[i] = (pole ? 'T' : ch).charCodeAt(0);
        buf.fg[i] = pole ? INK.cream : col;
        buf.bg[i] = mix(buf.bg[i]!, INK.black, e.k === 0 ? 0.6 : 0.35);
        n++;
      });
    }
  }

  let flows: { week: number; list: { path: number[]; color: Color }[] } = { week: -1, list: [] };
  /** Where the player's copy is running: bureau to paper, along the wires. */
  function copyFlows(G: Game): { path: number[]; color: Color }[] {
    if (flows.week === G.week && flows.list.length) return flows.list;
    const c = me(G);
    const list: { path: number[]; color: Color }[] = [];
    for (const b of c.bureaus) {
      const p = pathsFrom(G, c, b.site);
      const supply = SITES[(worldOf(G).nodes[b.site] as Site).kind].supply;
      const color = BEAT_COLOR[supply.indexOf(Math.max(...supply))]!;
      for (const e of [...c.papers.map((x) => x.city), ...c.clients]) {
        if (!Number.isFinite(p.time[e]!)) continue;
        const path = [e];
        for (let at = e, guard = 0; at !== b.site && guard < 40; guard++) {
          const w = c.wires[p.via[at]!];
          if (!w) break;
          at = w.a === at ? w.b : w.a;
          path.unshift(at);
        }
        if (path.length > 1) list.push({ path, color });
      }
    }
    flows = { week: G.week, list };
    return list;
  }
  function drawCopy(G: Game, r: Rect, c: MapCache): void {
    const w = worldOf(G);
    copyFlows(G).slice(0, 40).forEach((f, i) => {
      const seg: number[] = [];
      let total = 0;
      for (let k = 1; k < f.path.length; k++) {
        const A = w.nodes[f.path[k - 1]!]!;
        const B = w.nodes[f.path[k]!]!;
        const d = Math.hypot(A.x - B.x, A.y - B.y);
        seg.push(d);
        total += d;
      }
      let s = (g.time * 9 + i * 13.7) % (total + 14);
      if (s > total) return;
      let k = 0;
      while (k < seg.length - 1 && s > seg[k]!) s -= seg[k++]!;
      const A = w.nodes[f.path[k]!]!;
      const B = w.nodes[f.path[k + 1]!]!;
      const t = s / Math.max(0.01, seg[k]!);
      traceWire(w, view, r, c, A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, A.x + (B.x - A.x) * t + 0.01, A.y + (B.y - A.y) * t, (sx, sy) => buf.set(sx, sy, '*', INK.black, f.color));
    });
  }

  const INITIAL = ['D', 'V', 'C', 'T', 'M'];
  const initialOf = (c: Company) => INITIAL[c.owner + 1]!;

  function drawLabels(G: Game, r: Rect, pickable: boolean): void {
    const w = worldOf(G);
    const order = w.nodes.map((_, i) => i).sort((a, b) => (a === sel ? 1 : 0) - (b === sel ? 1 : 0));
    const used: { x: number; y: number; w: number }[] = [];
    for (const i of order.reverse()) {
      const n = w.nodes[i]!;
      const p = onScreen(G, i, r);
      if (p.x < r.x || p.x >= r.x + r.w || p.y < r.y || p.y >= r.y + r.h - 1) continue;
      const city = n.type === 'city';
      const mine = city ? !!paperIn(me(G), i) : me(G).bureaus.some((b) => b.site === i);
      const client = me(G).clients.includes(i);
      const name = city ? n.name : `<> ${n.name}`;
      const tags: { ch: string; bg: Color }[] = [];
      G.companies.forEach((c, k) => {
        if (city ? paperIn(c, i) : c.bureaus.some((b) => b.site === i)) tags.push({ ch: initialOf(c), bg: COMPANY[k]! });
      });
      if (city && G.cities[i]!.indie > 0) tags.push({ ch: 'f', bg: client ? mix(COMPANY[0]!, INK.white, 0.55) : rgb(170, 164, 148) });
      const width = name.length + 2 + tags.length;
      let y = p.y + (view.zoom > 3 ? 5 : view.zoom > 1.5 ? 3 : 2);
      let x = Math.max(r.x, Math.min(r.x + r.w - width, p.x - (width >> 1)));
      for (let tries = 0; tries < 4 && used.some((q) => q.y === y && q.x < x + width + 1 && x < q.x + q.w + 1); tries++) y++;
      y = Math.min(r.y + r.h - 1, y);
      used.push({ x, y, w: width });
      const s = i === sel;
      const from = i === wireFrom;
      const bg = from ? INK.gold : s ? INK.cream : INK.walnut;
      const civic = city && G.cities[i]!.civic < DESERT;
      const supply = city ? [] : SITES[n.kind].supply;
      const fg = from || s ? INK.ink : !city ? BEAT_COLOR[supply.indexOf(Math.max(...supply))]! : civic ? INK.bad : mine || client ? COMPANY[0]! : INK.cream;
      buf.text(x, y, ` ${name} `, fg, bg);
      x += name.length + 2;
      for (const t of tags) buf.set(x++, y, t.ch, INK.black, t.bg);
      if (pickable) {
        region(p.x - 4, p.y - 3, 9, 6, () => clickNode(i));
        region(x - width, y, width, 1, () => clickNode(i));
      }
    }
  }

  function clickNode(i: number): void {
    const G = game!;
    if (wireFrom >= 0 && i !== wireFrom) {
      if (stringWire(G, 0, wireFrom, i)) {
        morse();
        say(`${WIRES[bestWire(G.year)]!.name} strung from ${nodeName(G, wireFrom)} to ${nodeName(G, i)}.`);
        flows.week = -1;
        sel = i;
        wireFrom = -1;
      } else {
        wrong();
        say(me(G).cash < wireCost(G, wireFrom, i) ? `That line costs ${money(wireCost(G, wireFrom, i))}. You have ${money(me(G).cash)}.` : 'Those two are already joined by the best wire there is.');
      }
      return;
    }
    sel = i;
    tick();
  }

  function setZoom(k: number): void {
    const n = Math.max(0, Math.min(ZOOMS.length - 1, k));
    if (n > zoomAt && sel >= 0 && game) {
      const p = worldOf(game).nodes[sel]!;
      view.x = p.x;
      view.y = p.y;
    }
    zoomAt = n;
    view.zoom = ZOOMS[n]!;
    if (n === 0) {
      view.x = N / 2;
      view.y = N / 2;
    }
  }
  /** Move the view by screen cells. */
  function pan(dx: number, dy: number): void {
    if (zoomAt === 0) return;
    const u = dx / view.zoom;
    const d = dy / (view.zoom * 0.42);
    const a = (d + u) * Math.SQRT1_2;
    const b = (d - u) * Math.SQRT1_2;
    const [wx, wy] = view.rot === 0 ? [a, b] : view.rot === 1 ? [-b, a] : view.rot === 2 ? [-a, -b] : [b, -a];
    view.x = Math.max(4, Math.min(N - 4, view.x + wx));
    view.y = Math.max(4, Math.min(N - 4, view.y + wy));
  }

  function updateMap(dt: number): void {
    const G = game!;
    if (!popup && !dialog && G.inbox.length) {
      popup = G.inbox.shift();
      modeTime = 0;
      if (popup!.kind === 'medal') g.jingle([523, 659, 784, 1047], { step: 0.11, wave: 'triangle', volume: 0.22 });
      else g.beep({ freq: 620, to: 780, duration: 0.09, volume: 0.13, wave: 'triangle' });
      return;
    }
    if (popup || dialog) return;
    const p = g.pointer;
    pan(((g.down('right') ? 1 : 0) - (g.down('left') ? 1 : 0)) * dt * 46, ((g.down('down') ? 1 : 0) - (g.down('up') ? 1 : 0)) * dt * 24);
    if (p.rightPressed) {
      dragX = p.x;
      dragY = p.y;
    }
    if (p.rightDown && Number.isFinite(dragX)) {
      pan(dragX - p.x, dragY - p.y);
      dragX = p.x;
      dragY = p.y;
    }
    if (p.wheel && p.x < MAP.w) setZoom(zoomAt - Math.sign(p.wheel));
    if (g.pressed('Tab')) {
      sel = (sel + 1) % worldOf(G).nodes.length;
      if (zoomAt > 0) {
        view.x = worldOf(G).nodes[sel]!.x;
        view.y = worldOf(G).nodes[sel]!.y;
      }
      tick();
    }
    if (!running) return;
    clock += dt * SPEEDS[speed]!;
    while (clock >= 1) {
      clock--;
      const due = stepWeek(G, rivalTurn);
      if (G.week % 4 === 0) G.companies.forEach((c, k) => {
        ticks[k]!.push(c.alive ? c.sharePrice : 0);
        if (ticks[k]!.length > 60) ticks[k]!.shift();
      });
      if (G.over) {
        finish();
        return;
      }
      if (due && G.meeting) {
        clock = 0;
        openDesk();
        return;
      }
      if (G.inbox.length) return;
    }
  }

  function drawMapScreen(): void {
    const G = game!;
    const c = mapPicture(G, MAP);
    buf.rect(0, 0, COLS, ROWS, ' ', INK.cream, INK.walnut);
    blitMap(buf, c, MAP, g.time);
    const wires = G.companies.flatMap((x, k) => x.wires.map((w) => ({ a: w.a, b: w.b, k, hot: k === 0 && w.load > WIRES[w.kind]!.cap }))).sort((a, b) => b.k - a.k);
    drawWires(G, MAP, c, wires);
    if (running || wireFrom < 0) drawCopy(G, MAP, c);
    if (wireFrom >= 0) {
      const p = nearestNode(G);
      if (p >= 0 && p !== wireFrom) {
        const w = worldOf(G);
        const A = w.nodes[wireFrom]!;
        const B = w.nodes[p]!;
        traceWire(w, view, MAP, c, A.x, A.y, B.x, B.y, (sx, sy, t) => buf.set(sx, sy, '+', Math.floor(t * 20 - g.time * 6) % 4 === 0 ? INK.white : INK.gold, INK.black));
      }
    }
    drawLabels(G, MAP, true);
    drawTopBar(G);
    drawPanel(G);
    drawBottom(G);
    if (dialog) {
      shade();
      drawDialog(G);
    }
    if (popup) {
      shade();
      drawPopup(G, popup);
    }
  }
  /** The place nearest the pointer, or the selected one when the pointer is away. */
  function nearestNode(G: Game): number {
    let best = -1;
    let bd = 9;
    worldOf(G).nodes.forEach((_, i) => {
      const s = onScreen(G, i, MAP);
      const d = Math.hypot(s.x - hover.x, (s.y - hover.y) * 2);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best >= 0 ? best : sel;
  }

  function drawTopBar(G: Game): void {
    const c = me(G);
    buf.rect(0, 0, COLS, 1, ' ', INK.walnut, INK.brass);
    buf.text(1, 0, `${dateText(G.year)}`, INK.walnut, INK.brass);
    buf.text(18, 0, `${scenarioOf(G).name}, until ${G.end}`, INK.walnut, INK.brass);
    const f = running ? `${'>'.repeat(speed + 1)} running` : '|| paused';
    buf.text(56, 0, f, running ? INK.goodInk : INK.badInk, INK.brass);
    const net = income(c.week) - costs(c.week);
    const right = `Cash ${kmoney(c.cash)}  (${net >= 0 ? '+' : ''}${kmoney(net)} a week)   Readers ${num(readersOf(c))}   Trust ${Math.round(c.trust)}`;
    buf.text(COLS - right.length - 1, 0, right, INK.walnut, INK.brass);
  }

  function heading(y: number, s: string): void {
    buf.rect(PX + 1, y, PW - 2, 1, ' ', INK.gold, INK.walnutHi);
    buf.text(PX + 2, y, s.slice(0, PW - 4), INK.gold, INK.walnutHi);
  }
  function row(y: number, k: string, v: string, fg: Color = INK.cream): void {
    buf.text(PX + 2, y, k, INK.dim, INK.walnut);
    buf.text(PX + PW - 2 - v.length, y, v, fg, INK.walnut);
  }

  function drawPanel(G: Game): void {
    const c = me(G);
    buf.rect(PX, 1, PW, ROWS - 1, ' ', INK.cream, INK.walnut);
    for (let y = 1; y < ROWS; y++) buf.set(PX, y, '|', INK.brassDim, INK.walnut);
    let y = 2;
    heading(y++, 'COPY ON YOUR WIRE');
    BEATS.forEach((_, i) => {
      const v = c.papers.reduce((a, p) => Math.max(a, p.fill[i]!), 0);
      buf.text(PX + 2, y, BEAT_NAME[i]!, BEAT_COLOR[i], INK.walnut);
      drawBar(buf, PX + 12, y++, 23, v, { fill: '=', empty: '.', fg: BEAT_COLOR[i], emptyFg: INK.faint, bg: INK.walnut });
    });
    y++;
    y = sel >= 0 ? (isCity(G, sel) ? cityPanel(G, sel, y) : sitePanel(G, sel, y)) : y;
    // Advice sits at the foot of the panel.
    const tip = wrapText(advice(G), PW - 5);
    const ty = ROWS - 2 - tip.length;
    heading(ty - 1, 'YOUR EDITOR SAYS');
    tip.forEach((l, i) => buf.text(PX + 2, ty + i, l, INK.cream, INK.walnut));
  }

  function tasteBars(y: number, taste: number[], fill: number[] | undefined): number {
    buf.text(PX + 2, y++, 'Wants to read        gets', INK.dim, INK.walnut);
    const order = taste.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
    for (const { v, i } of order) {
      buf.text(PX + 2, y, BEAT_NAME[i]!, BEAT_COLOR[i], INK.walnut);
      drawBar(buf, PX + 12, y, 10, v * 3.2, { fill: '#', empty: ' ', fg: BEAT_COLOR[i], bg: INK.walnut });
      if (fill) drawBar(buf, PX + 23, y, 12, fill[i]!, { fill: '=', empty: '.', fg: fill[i]! > 0.35 ? INK.good : INK.warn, emptyFg: INK.faint, bg: INK.walnut });
      y++;
    }
    return y;
  }

  function cityPanel(G: Game, i: number, y: number): number {
    const c = me(G);
    const def = cityDef(G, i);
    const t = G.cities[i]!;
    const p = paperIn(c, i);
    heading(y++, def.name.toUpperCase());
    row(y++, KIND_NAME[def.kind], `${num(t.pop * 1000)} people`);
    row(y++, 'Civic health', `${Math.round(t.civic)}${t.civic < DESERT ? ' NEWS DESERT' : ''}`, t.civic < DESERT ? INK.bad : t.civic < 45 ? INK.warn : INK.good);
    y = tasteBars(y + 1, def.taste, p?.fill) + 1;
    buf.text(PX + 2, y++, 'Papers in town          readers', INK.dim, INK.walnut);
    G.companies.forEach((x, k) => {
      const q = paperIn(x, i);
      if (!q) return;
      row(y, `  ${paperName(G, k, i).replace(/^The /, '').slice(0, 24)}`, num(q.readers), COMPANY[k]);
      buf.set(PX + 2, y++, initialOf(x), INK.black, COMPANY[k]);
    });
    if (t.indie > 0) {
      const client = G.companies.findIndex((x) => x.clients.includes(i));
      row(y, `  Family paper${client === 0 ? ' (client)' : client > 0 ? ` (${initialOf(G.companies[client]!)} wire)` : ''}`, num(t.indieReaders));
      buf.set(PX + 2, y++, 'f', INK.black, rgb(170, 164, 148));
    } else buf.text(PX + 2, y++, 'The family paper is gone.', INK.faint, INK.walnut);
    y++;
    const x = PX + 2;
    const w = PW - 4;
    if (p) {
      row(y++, 'Local reporters', `${p.staff}`);
      row(y++, 'Quality', `${Math.round(p.quality * 100)}`);
      row(y++, 'Profit a week', money(p.profit), p.profit < 0 ? INK.bad : INK.good);
      button(x, y++, w, 'plus', 'Hire a reporter', () => { p.staff = Math.min(9, p.staff + 1); tick(); }, p.staff < 9, `${money(wage(G.year))}/wk`);
      button(x, y++, w, 'minus', 'Let one go', () => { p.staff--; tick(); }, p.staff > 0);
    } else {
      button(x, y++, w, 'KeyN', 'Found a new paper', () => { if (foundPaper(G, 0, i)) thunk(); }, c.cash >= paperCostIn(G, i), kmoney(paperCostIn(G, i)));
      button(x, y++, w, 'KeyB', 'Buy the family paper', () => { if (buyIndie(G, 0, i)) thunk(); }, t.indie > 0 && c.cash >= buyoutCost(G, i), t.indie > 0 ? kmoney(buyoutCost(G, i)) : '');
      if (c.clients.includes(i)) button(x, y++, w, 'KeyS', 'Drop this client', () => dropClient(G, 0, i));
      else button(x, y++, w, 'KeyS', 'Sign as a client', () => { if (signClient(G, 0, i)) morse(); }, canSign(G, 0, i), canSign(G, 0, i) ? 'free' : t.indie > 0 ? 'needs wire' : '');
    }
    y = wireButtons(G, i, x, y, w);
    if (p && c.papers.length > 1) button(x, y++, w, 'KeyK', 'Close this paper', () => { if (closePaper(G, 0, i)) thunk(); });
    return y;
  }

  function sitePanel(G: Game, i: number, y: number): number {
    const c = me(G);
    const s = worldOf(G).nodes[i] as Site;
    const def = SITES[s.kind];
    const b = c.bureaus.find((x) => x.site === i);
    heading(y++, `<> ${s.name.toUpperCase()}`);
    buf.text(PX + 2, y++, def.note, INK.cream, INK.walnut);
    y++;
    buf.text(PX + 2, y++, 'Files copy on', INK.dim, INK.walnut);
    def.supply.forEach((v, k) => {
      if (!v) return;
      buf.text(PX + 2, y, BEAT_NAME[k]!, BEAT_COLOR[k], INK.walnut);
      drawBar(buf, PX + 12, y++, 20, v / 10, { fill: '#', empty: ' ', fg: BEAT_COLOR[k], bg: INK.walnut });
    });
    y++;
    row(y++, 'Your bureau', b ? `${b.level} reporter${b.level > 1 ? 's' : ''}` : 'none', b ? INK.good : INK.dim);
    const others = G.companies.filter((x, k) => k && x.alive && x.bureaus.some((q) => q.site === i));
    if (others.length) row(y++, 'Also here', others.map((x) => x.name.split(' ')[0]).join(', '), INK.warn);
    y++;
    const x = PX + 2;
    const w = PW - 4;
    const cost = bureauCost(G, (b?.level ?? 0) + 1);
    button(x, y++, w, 'KeyO', b ? 'Add a reporter' : 'Open a bureau', () => {
      if (openBureau(G, 0, i)) {
        thunk();
        flows.week = -1;
      }
    }, (b?.level ?? 0) < 3 && c.cash >= cost, (b?.level ?? 0) < 3 ? kmoney(cost) : 'full');
    y = wireButtons(G, i, x, y, w);
    if (b) button(x, y++, w, 'KeyK', 'Close the bureau', () => { closeBureau(G, 0, i); flows.week = -1; });
    return y;
  }

  function wireButtons(G: Game, i: number, x: number, y: number, w: number): number {
    const c = me(G);
    if (wireFrom >= 0) {
      const to = nearestNode(G);
      const cost = to >= 0 && to !== wireFrom ? wireCost(G, wireFrom, to) : 0;
      button(x, y++, w, 'KeyW', 'Stop stringing wire', () => (wireFrom = -1));
      if (cost) button(x, y++, w, 'fire', `Join ${nodeName(G, to)}`, () => clickNode(to), c.cash >= cost, kmoney(cost));
      return y;
    }
    button(x, y++, w, 'KeyW', 'String wire', () => {
      wireFrom = i;
      say('Click the place to join, or Tab to it and press Enter.');
    }, true, WIRES[bestWire(G.year)]!.name);
    const at = c.wires.findIndex((e) => e.a === i || e.b === i);
    if (at >= 0) {
      const e = c.wires[at]!;
      const other = e.a === i ? e.b : e.a;
      button(x, y++, w, 'KeyU', `Cut the wire to ${nodeName(G, other)}`, () => { cutWire(G, 0, at); flows.week = -1; tick(); });
    }
    return y;
  }

  function drawBottom(G: Game): void {
    const y = MAP.y + MAP.h;
    buf.rect(0, y, PX, ROWS - y, ' ', INK.cream, INK.walnut);
    const l = G.log[G.log.length - 1];
    const text = statusTime > 0 ? status : l ? `${Math.floor(l.year)}: ${l.kind === 'desk' ? `"${l.text}"` : l.text}` : '';
    buf.rect(0, y, PX, 1, ' ', INK.ink, INK.paper);
    buf.text(1, y, text.slice(0, PX - 2), INK.ink, INK.paper);
    const b = (x: number, r: number, w: number, k: string, s: string, fn: () => void, on = true) => button(x, y + 2 + r, w, k, s, fn, on);
    b(1, 0, 17, 'Space', running ? 'Pause' : 'Run', () => { running = !running; tick(); });
    for (let i = 0; i < 3; i++) button(1 + i * 6, y + 3, 6, `Digit${i + 1}`, '>'.repeat(i + 1), () => { speed = i; running = true; }, true);
    b(21, 0, 14, 'KeyZ', 'Zoom in', () => setZoom(zoomAt + 1), zoomAt < 2);
    b(21, 1, 14, 'KeyX', 'Zoom out', () => setZoom(zoomAt - 1), zoomAt > 0);
    b(36, 0, 14, 'KeyR', 'Turn map', () => (view.rot = (view.rot + 1) % 4));
    b(36, 1, 14, 'KeyM', overlay === 'plain' ? 'Plain map' : overlay === 'owner' ? 'Who leads' : 'Civic map', () => (overlay = overlay === 'plain' ? 'owner' : overlay === 'owner' ? 'civic' : 'plain'));
    const dlg = (d: Dialog) => () => { dialog = d; tick(); };
    b(53, 0, 18, 'KeyE', 'Exchange', dlg('exchange'));
    b(53, 1, 18, 'KeyP', 'Papers', dlg('papers'));
    b(72, 0, 18, 'KeyC', 'Company', dlg('company'));
    b(72, 1, 18, 'KeyT', 'Workshop', dlg('workshop'));
    b(91, 0, 19, 'KeyG', 'Goals', dlg('goals'));
    b(91, 1, 19, 'KeyH', 'How to play', () => { back = 'map'; mode = 'howto'; });
    // Legend
    let x = 1;
    const ly = y + 5;
    if (overlay === 'civic') {
      for (const [s, v] of [['News desert', 10], ['Poorly watched', 40], ['Fair', 50], ['Healthy', 80]] as [string, number][]) {
        buf.rect(x, ly, 2, 1, ' ', INK.black, civicColor(v));
        buf.text(x + 3, ly, s, INK.dim, INK.walnut);
        x += s.length + 6;
      }
    } else {
      G.companies.forEach((c, k) => {
        if (!c.alive) return;
        buf.set(x, ly, initialOf(c), INK.black, COMPANY[k]);
        const s = k ? c.name : 'You';
        buf.text(x + 2, ly, s, INK.dim, INK.walnut);
        x += s.length + 5;
      });
      buf.set(x, ly, 'f', INK.black, rgb(170, 164, 148));
      buf.text(x + 2, ly, 'Family paper', INK.dim, INK.walnut);
    }
    const next = `Budget meeting in ${G.weeksToMeeting} weeks`;
    buf.text(PX - next.length - 2, ly, next, INK.warn, INK.walnut);
  }

  // ---- Popups and dialogs ----
  function drawPopup(G: Game, p: Popup): void {
    const w = 66;
    const x = 24;
    const face = p.owner !== undefined && p.owner >= 0;
    const lines = wrapText(p.text, w - 6 - (face ? 19 : 0));
    const h = Math.max(face ? 16 : 0, lines.length + 9);
    const y = Math.floor((ROWS - h) / 2) - 2;
    sheet(x, y, w, h);
    const mast = p.kind === 'lesson' ? 'FROM THE COPY DESK' : p.kind === 'medal' ? 'MEDAL' : p.kind === 'trade' ? 'THE PRINTER\'S TRADE GAZETTE' : p.kind === 'warn' ? 'FROM YOUR ACCOUNTANT' : p.kind === 'rival' ? 'FROM THE EXCHANGE' : 'BY WIRE';
    buf.text(x + Math.floor((w - mast.length) / 2), y + 1, mast, INK.inkDim, INK.paper);
    buf.rect(x + 2, y + 2, w - 4, 1, '=', INK.ink, INK.paper);
    const t = p.title.toUpperCase();
    buf.text(x + Math.floor((w - t.length) / 2), y + 3, t, INK.badInk, INK.paper);
    buf.rect(x + 2, y + 4, w - 4, 1, '-', INK.inkDim, INK.paper);
    if (face) portrait(x + 2, y + 5, p.owner!, COMPANY[Math.max(1, G.companies.findIndex((c) => c.owner === p.owner))]!);
    lines.forEach((l, i) => buf.text(x + (face ? 20 : 3), y + 5 + i, l, INK.ink, INK.paper));
    const close = () => {
      popup = undefined;
      modeTime = 0;
    };
    button(x + w - 15, y + h - 2, 13, 'fire', 'Go on', close);
    region(0, 0, COLS, ROWS, close);
    region(-1, -1, 0, 0, close, 'Space');
    region(-1, -1, 0, 0, close, 'pause');
  }

  const DLG = { x: 6, y: 4, w: 100, h: 47 };
  const known = (G: Game) => TECHS.filter((t) => hasTech(me(G), t.id) || t.from <= G.year + 6);
  function drawDialog(G: Game): void {
    DLG.h = dialog === 'company' ? 31 : dialog === 'goals' ? 30 : dialog === 'workshop' ? Math.min(52, known(G).length * 4 + 6) : 47;
    DLG.y = Math.max(1, 4 + ((47 - DLG.h) >> 2));
    const { x, y, w, h } = DLG;
    const title = dialog === 'exchange' ? 'THE EXCHANGE' : dialog === 'papers' ? 'YOUR PAPERS' : dialog === 'company' ? 'THE COMPANY' : dialog === 'goals' ? 'GOALS' : 'THE WORKSHOP';
    board(x, y, w, h, title);
    button(x + w - 14, y + h - 2, 12, 'pause', 'Close', () => (dialog = undefined));
    if (dialog === 'exchange') exchange(G);
    else if (dialog === 'papers') papersTable(G);
    else if (dialog === 'company') companyBoard(G);
    else if (dialog === 'goals') goalsBoard(G, x + 4, y + 3, w - 8);
    else workshop(G);
  }

  function exchange(G: Game): void {
    const { x, y } = DLG;
    const mine = G.companies[0]!;
    const n = G.companies.length;
    exSel = Math.min(exSel, n - 1);
    region(-1, -1, 0, 0, () => (exSel = (exSel + n - 1) % n), 'up');
    region(-1, -1, 0, 0, () => (exSel = (exSel + 1) % n), 'down');
    G.companies.forEach((c, k) => {
      const yy = y + 1 + k * 9;
      const on = k === exSel;
      const bg = on ? INK.walnutHi : INK.walnut;
      buf.rect(x + 1, yy, 98, 9, ' ', INK.cream, bg);
      // A small portrait: the head only.
      const art = (c.owner < 0 ? PLAYER_ART : OWNERS[c.owner]!.art).slice(0, 8);
      const pb = mix(INK.black, COMPANY[k]!, 0.28);
      buf.rect(x + 2, yy, 16, 8, ' ', INK.cream, pb);
      art.forEach((l, j) => {
        for (let i = 0; i < l.length; i++) if (l[i] !== ' ') buf.set(x + 3 + i, yy + j, l[i]!, c.alive ? (j > 6 ? COMPANY[k]! : INK.cream) : INK.faint, pb);
      });
      region(x + 1, yy, 98, 9, () => { exSel = k; tick(); });
      buf.text(x + 20, yy, c.name, COMPANY[k], bg);
      if (!c.alive) {
        buf.text(x + 20, yy + 2, 'No longer trading.', INK.faint, bg);
        return;
      }
      buf.text(x + 20, yy + 1, k ? `${OWNERS[c.owner]!.name}: "${OWNERS[c.owner]!.creed}"`.slice(0, 78) : 'Yours, for as long as you hold it.', INK.dim, bg);
      buf.text(x + 20, yy + 3, `Share ${money(c.sharePrice)}`, INK.cream, bg);
      buf.text(x + 40, yy + 3, `Value ${kmoney(companyValue(c))}`, INK.cream, bg);
      buf.text(x + 58, yy + 3, `${c.papers.length} papers, ${num(readersOf(c))} readers`, INK.cream, bg);
      // Who holds it, as a hundred shares in fifty cells.
      let at = 0;
      const seg = (v: number, col: Color, ch: string) => {
        const m = Math.round((at + v) / 2) - Math.round(at / 2);
        for (let i = 0; i < m; i++) buf.set(x + 20 + Math.round(at / 2) + i, yy + 5, i === 0 ? ch : ' ', INK.black, col);
        at += v;
      };
      c.holders.forEach((v, j) => v && seg(v, COMPANY[j]!, initialOf(G.companies[j]!)));
      if (c.treasury) seg(c.treasury, INK.dim, 't');
      seg(publicShares(c), INK.paperDim, 'p');
      buf.text(x + 20, yy + 6, `${c.holders.map((v, j) => (v ? `${j ? G.companies[j]!.name.split(' ')[0] : 'You'} ${v}` : '')).filter(Boolean).join('  ')}  Public ${publicShares(c)}${c.treasury ? `  Treasury ${c.treasury}` : ''}`, INK.dim, bg);
      // Price over the last few years.
      const h = ticks[k]!;
      if (h.length > 2) {
        const hi = Math.max(...h);
        const lo = Math.min(...h);
        for (let i = 0; i < 24; i++) {
          const v = h[Math.floor((i / 24) * h.length)]!;
          const r = Math.round(((v - lo) / Math.max(1, hi - lo)) * 3);
          buf.set(x + 74 + i, yy + 7 - r, '*', COMPANY[k], bg);
        }
      }
    });
    const by = y + 38;
    const c = G.companies[exSel]!;
    const me0 = mine;
    buf.rect(x + 1, by - 1, 98, 1, '-', INK.brassDim, INK.walnut);
    buf.text(x + 3, by, `Your own money ${money(me0.personal)}   Owed on margin ${money(me0.margin)}   Can still borrow ${money(marginRoom(G, 0))}   Fortune ${kmoney(fortune(G, 0))}`, INK.cream, INK.walnut);
    const can = me0.personal + marginRoom(G, 0);
    button(x + 3, by + 2, 44, 'KeyB', `Buy ${LOT} shares yourself`, () => { if (buyShares(G, 0, exSel)) thunk(); }, c.alive && publicShares(c) >= LOT && can >= lotPrice(c), c.alive ? kmoney(lotPrice(c)) : '');
    button(x + 3, by + 3, 44, 'KeyV', `Sell ${LOT} of yours`, () => { if (sellShares(G, 0, exSel)) thunk(); }, c.alive && c.holders[0]! >= LOT, c.alive ? kmoney(c.sharePrice * LOT * 0.97) : '');
    if (exSel === 0) {
      button(x + 50, by + 2, 48, 'KeyY', `Company buys back ${LOT} shares`, () => { if (buyBack(G, 0)) thunk(); }, publicShares(c) >= LOT && c.cash >= lotPrice(c), kmoney(lotPrice(c)));
      button(x + 50, by + 3, 48, 'KeyI', `Company sells ${LOT} treasury shares`, () => { if (issueShares(G, 0)) thunk(); }, c.treasury >= LOT, kmoney(c.sharePrice * LOT * 0.95));
    } else if (c.alive) {
      const cost = mergeCost(G, 0, exSel);
      button(x + 50, by + 2, 48, 'KeyM', 'Company bids for the rest', () => {
        if (merge(G, 0, exSel)) {
          thunk();
          dialog = undefined;
          flows.week = -1;
        }
      }, canBid(G, 0, exSel) && mine.cash + c.cash >= cost, kmoney(cost));
      para(x + 50, by + 3, 48, canBid(G, 0, exSel) ? 'Their cash box helps pay. Their debts come too.' : 'Needs 20 shares of theirs in your name first.', INK.dim, INK.walnut, 2);
    }
    buf.text(x + 3, by + 5, 'Up and Down pick a company.', INK.faint, INK.walnut);
  }

  let paperSel = 0;
  function papersTable(G: Game): void {
    const { x, y } = DLG;
    const c = me(G);
    paperSel = Math.min(paperSel, c.papers.length - 1);
    buf.text(x + 3, y + 2, `${'Paper'.padEnd(29)}${'Readers'.padStart(8)}${'Quality'.padStart(9)}${'Profit/wk'.padStart(11)}${'Civic'.padStart(7)}   Reporters`, INK.gold, INK.walnut);
    region(-1, -1, 0, 0, () => (paperSel = (paperSel + c.papers.length - 1) % c.papers.length), 'up');
    region(-1, -1, 0, 0, () => (paperSel = (paperSel + 1) % c.papers.length), 'down');
    c.papers.forEach((p, i) => {
      const yy = y + 4 + i * 2;
      const bg = i === paperSel ? INK.walnutHi : INK.walnut;
      buf.rect(x + 2, yy, 96, 1, ' ', INK.cream, bg);
      region(x + 2, yy, 72, 1, () => (paperSel = i));
      buf.text(x + 3, yy, paperName(G, 0, p.city).slice(0, 28), COMPANY[0], bg);
      buf.text(x + 32, yy, num(p.readers).padStart(8), INK.cream, bg);
      buf.text(x + 41, yy, String(Math.round(p.quality * 100)).padStart(8), INK.cream, bg);
      buf.text(x + 50, yy, money(p.profit).padStart(10), p.profit < 0 ? INK.bad : INK.good, bg);
      const civic = G.cities[p.city]!.civic;
      buf.text(x + 61, yy, String(Math.round(civic)).padStart(6), civic < DESERT ? INK.bad : INK.cream, bg);
      for (let k = 0; k < p.staff; k++) buf.set(x + 71 + k, yy, 'i', INK.gold, bg);
    });
    const p = c.papers[paperSel]!;
    const by = y + 38;
    button(x + 3, by, 30, 'plus', 'Hire a reporter', () => { p.staff = Math.min(9, p.staff + 1); tick(); }, p.staff < 9, `${money(wage(G.year))}/wk`);
    button(x + 3, by + 1, 30, 'minus', 'Let one go', () => { p.staff--; tick(); }, p.staff > 0);
    button(x + 36, by, 40, 'KeyA', 'One more in every town', () => { for (const q of c.papers) q.staff = Math.min(9, q.staff + 1); tick(); }, true, `${money(wage(G.year) * c.papers.length)}/wk`);
    button(x + 36, by + 1, 40, 'KeyL', 'One fewer in every town', () => { for (const q of c.papers) q.staff = Math.max(0, q.staff - 1); tick(); });
    if (c.clients.length) para(x + 3, y + 28, 92, `Client papers on your wire: ${c.clients.map((t) => nodeName(G, t)).join(', ')}. They pay ${money(c.week.fees)} a week between them.`, INK.cream, INK.walnut, 3);
    para(x + 3, y + 32, 92, 'Local reporters lift a paper\'s quality and its town\'s civic health. Copy from the wire is cheaper, and is the same in every town.', INK.dim, INK.walnut, 3);
  }

  function companyBoard(G: Game): void {
    const { x, y } = DLG;
    const c = me(G);
    const L: Ledger = c.week;
    let yy = y + 2;
    buf.text(x + 3, yy++, 'THIS WEEK', INK.gold, INK.walnut);
    const line = (k: string, v: number, fg: Color = INK.cream) => {
      buf.text(x + 4, yy, k, INK.dim, INK.walnut);
      buf.text(x + 40 - money(v).length, yy++, money(v), fg, INK.walnut);
    };
    line('Copies sold', L.copies);
    line('Advertising', L.ads);
    line('Fees from client papers', L.fees);
    line('Radio, television, web, members', L.other);
    line('Income', income(L), INK.good);
    yy++;
    line('Newsprint and delivery', -L.print);
    line('Local reporters', -L.staff);
    line('Bureaus and agency', -L.bureaus);
    line('Wires', -L.wires);
    line('Offices and equipment', -L.office);
    line('Interest', -L.interest);
    line('Costs', -costs(L), INK.bad);
    yy++;
    line('Profit this week', income(L) - costs(L), income(L) >= costs(L) ? INK.good : INK.bad);
    line('Profit so far this year', c.profitYear);
    line('Profit last year', c.lastYear);
    yy++;
    line('Cash', c.cash);
    line('Debt', -c.debt);
    line('Company value', companyValue(c));
    const bx = x + 47;
    const w = 50;
    let r = y + 2;
    const sub = (s: string) => buf.text(bx, r++, s, INK.gold, INK.walnut);
    sub('PRICE OF A WEEK\'S PAPERS');
    buf.text(bx, r++, `Yours $${c.price.toFixed(2)}     The going rate $${fairPrice(G.year).toFixed(2)}`, INK.cream, INK.walnut);
    button(bx, r++, w, 'KeyQ', 'Charge 2 cents more', () => { c.price = Math.round((c.price + 0.02) * 100) / 100; tick(); });
    button(bx, r++, w, 'KeyA', 'Charge 2 cents less', () => { c.price = Math.max(0.04, Math.round((c.price - 0.02) * 100) / 100); tick(); });
    r++;
    sub('DIVIDENDS');
    para(bx, r, w, `${c.dividend}% of profit goes to shareholders, you among them. That is the money you play the market with.`, INK.cream, INK.walnut, 2);
    r += 2;
    button(bx, r++, w, 'KeyD', 'Change it', () => { c.dividend = c.dividend >= 80 ? 0 : c.dividend + 20; tick(); }, true, `to ${c.dividend >= 80 ? 0 : c.dividend + 20}%`);
    r++;
    sub(`THE BANK (${(rate(c) * 100).toFixed(1)}% interest, limit ${kmoney(creditLimit(c))})`);
    const lump = G.year > 1950 ? 100000 : 25000;
    button(bx, r++, w, 'KeyB', 'Borrow', () => { if (borrow(c, lump)) thunk(); }, c.debt + lump <= creditLimit(c), money(lump));
    button(bx, r++, w, 'KeyR', 'Pay back', () => { if (repay(c, lump)) thunk(); }, c.debt > 0 && c.cash > 0, money(Math.min(lump, c.debt)));
    r++;
    sub('THE WIRES');
    const up = upgradeAllCost(G, c);
    const j = jammed(c);
    para(bx, r, w, j ? `Jammed: ${nodeName(G, j.a)} to ${nodeName(G, j.b)}. Copy is arriving late.` : `Best on the market: ${WIRES[bestWire(G.year)]!.name.toLowerCase()}.`, j ? INK.bad : INK.cream, INK.walnut, 2);
    r += 2;
    button(bx, r++, w, 'KeyU', 'Upgrade every line', () => { if (upgradeAll(G, 0)) morse(); }, up > 0 && c.cash >= up, up ? kmoney(up) : 'up to date');
    r++;
    sub('NATIONAL AGENCY COPY');
    para(bx, r, w, 'A thin supply of every beat, the same as everyone else gets.', INK.cream, INK.walnut, 2);
    r += 2;
    button(bx, r++, w, 'KeyN', c.agency ? 'Cancel the agency' : 'Subscribe', () => { c.agency = !c.agency; tick(); });
  }

  function goalLine(G: Game | undefined, x: number, y: number, w: number, q: Goal): void {
    const ok = G ? holds(G, q) : false;
    const now = G ? metricText(q.m, metric(G, q.m)) : '';
    buf.text(x, y, G ? (ok ? '[x]' : '[ ]') : ' - ', ok ? INK.good : INK.dim, INK.walnut);
    buf.text(x + 4, y, `${METRIC_NAME[q.m]}: ${q.op === 'min' ? 'at least' : 'no more than'} ${metricText(q.m, q.v)}`, ok ? INK.good : INK.cream, INK.walnut);
    if (G) buf.text(x + w - now.length - 5, y, `now ${now}`, ok ? INK.good : INK.warn, INK.walnut);
  }
  function goalsBoard(G: Game, x: number, y: number, w: number): void {
    const goals = goalsOf(G);
    let yy = y;
    yy = para(x, yy, w, scenarioOf(G).theme, INK.cream, INK.walnut) + 1;
    MEDALS.forEach((m, i) => {
      const won = G.medal !== undefined && MEDALS.indexOf(G.medal) >= i;
      buf.text(x, yy, `(${won ? '*' : ' '}) ${m.toUpperCase()}${won ? '   won' : ''}`, medalColor(m), INK.walnut);
      yy += 2;
      for (const q of goals[m]) goalLine(G, x + 4, yy++, w - 6, q);
      yy++;
    });
    para(x, yy, w, `The books close in ${G.end}. A medal counts the moment all its goals hold, except that goals about control, civic health and news deserts are judged from ${Math.ceil(G.start + (G.end - G.start) * 0.6)}. Gold ends the scenario.`, INK.dim, INK.walnut, 4);
  }

  function workshop(G: Game): void {
    const { x, y } = DLG;
    const c = me(G);
    let yy = y + 2;
    let key = 1;
    for (const t of known(G)) {
      const own = hasTech(c, t.id);
      const open = G.year >= t.from;
      buf.text(x + 3, yy, t.name, own ? INK.good : open ? INK.gold : INK.faint, INK.walnut);
      if (own) buf.text(x + 40, yy, 'installed', INK.good, INK.walnut);
      else if (!open) buf.text(x + 40, yy, `expected ${t.from}`, INK.faint, INK.walnut);
      else button(x + 40, yy, 34, `Digit${key++}`, 'Buy', () => { if (buyTech(G, 0, t.id)) thunk(); }, c.cash >= t.cost, `${kmoney(t.cost)} + ${money(t.upkeep)}/wk`);
      para(x + 5, yy + 1, 90, t.blurb, INK.dim, INK.walnut, 2);
      yy += 4;
    }
  }

  // ---- The budget meeting ----
  function openDesk(): void {
    mode = 'desk';
    stage = 'lead';
    lead = { story: 0, head: 0, mustRun: false };
    inches = 6;
    loupe = -1;
    said = '';
    modeTime = 0;
    popup = undefined;
    g.jingle([660, 0, 660, 880], { step: 0.08, wave: 'triangle', volume: 0.13 });
  }

  function deskBack(): void {
    g.clear(' ', INK.cream, INK.walnut);
    // Wood grain.
    for (let y = 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ((x * 3 + y * 17 + ((x >> 4) * 7)) % 23 === 0) buf.set(x, y, '-', INK.walnutHi, INK.walnut);
    buf.rect(0, 0, COLS, 1, ' ', INK.walnut, INK.brass);
  }
  function deskBar(G: Game, s: string): void {
    buf.text(1, 0, s, INK.walnut, INK.brass);
    const r = `${dateText(G.year)}   Trust ${Math.round(me(G).trust)}   Cash ${kmoney(me(G).cash)}`;
    buf.text(COLS - r.length - 1, 0, r, INK.walnut, INK.brass);
  }

  function drawDesk(): void {
    const G = game!;
    deskBack();
    if (stage === 'result') drawResult(G);
    else if (stage === 'lead') drawLead(G);
    else {
      const s = G.meeting!.special!;
      if (s.kind === 'photo') drawPhoto(G);
      else if (s.kind === 'ad') drawAd(G);
      else drawBalance(G);
    }
    if (popup) {
      shade();
      drawPopup(G, popup);
    }
  }

  function updateDesk(): void {
    const G = game!;
    if (popup) return;
    // The copy desk speaks up when its subject is on the table.
    const kind = G.meeting?.special?.kind;
    const i = G.inbox.findIndex((p) => p.kind === 'lesson' && (stage === 'result' || (stage === 'special') === (!!kind && p.title === LESSONS[kind].name)));
    if (i >= 0) {
      popup = G.inbox.splice(i, 1)[0];
      modeTime = 0;
    }
  }

  function drawLead(G: Game): void {
    deskBar(G, 'THE BUDGET MEETING: choose the lead story');
    const m = G.meeting!;
    const c = me(G);
    m.stories.forEach((it, i) => {
      const y = 2 + i * 15;
      const on = i === lead.story;
      const def = storyDef(it.id);
      sheet(2, y, 82, 13);
      if (on) drawFrame(buf, 2, y, 82, 13, { style: 'double', fg: INK.badInk, fill: INK.paper });
      region(2, y, 82, 13, () => { lead.story = i; tick(); });
      buf.text(5, y + 1, BEAT_NAME[def.beat]!.toUpperCase(), lit(BEAT_COLOR[def.beat]!, 0.45), INK.paper);
      buf.text(17, y + 1, it.own ? 'Filed by our bureau' : 'Second-hand, off a rival\'s wire', it.own ? INK.goodInk : INK.badInk, INK.paper);
      buf.text(52, y + 1, nodeName(G, it.city), INK.inkDim, INK.paper);
      buf.text(75, y + 1, '*'.repeat(def.weight), INK.badInk, INK.paper);
      para(5, y + 3, 76, it.brief, INK.ink, INK.paper, 3);
      it.heads.forEach((h, k) => {
        const chosen = on && lead.head === k;
        const yy = y + 7 + k * 1 + (k ? 0 : 0);
        buf.rect(4, yy, 78, 1, ' ', INK.ink, chosen ? INK.ink : INK.paper);
        buf.text(5, yy, ['Plain', 'Sharp', 'Loud '][k]!, chosen ? INK.gold : k === 2 ? INK.badInk : INK.inkDim, chosen ? INK.ink : INK.paper);
        buf.text(12, yy, h.slice(0, 68), chosen ? INK.paper : INK.ink, chosen ? INK.ink : INK.paper);
        region(4, yy, 78, 1, () => { lead.story = i; lead.head = k as 0 | 1 | 2; tick(); });
      });
    });
    const it = m.stories[lead.story]!;
    const def = storyDef(it.id);
    // The page as it would look.
    sheet(88, 2, 58, 21);
    const pn = paperName(G, 0, c.papers[0]!.city).toUpperCase();
    buf.text(88 + Math.floor((58 - pn.length) / 2), 3, pn, INK.ink, INK.paper);
    buf.rect(90, 4, 54, 1, '=', INK.ink, INK.paper);
    const head = lead.head === 2 ? it.heads[2].toUpperCase() : it.heads[lead.head]!;
    const hl = wrapText(head, 50).slice(0, 3);
    hl.forEach((l, k) => buf.text(88 + Math.floor((58 - l.length) / 2), 6 + k, l, lead.head === 2 ? INK.badInk : INK.ink, INK.paper));
    for (let k = 0; k < 3; k++) bodyLines(buf, 91 + k * 18, 12, 16, 10, G.week + k + lead.story * 9, INK.inkDim, INK.paper);
    // How each town would take it.
    buf.text(88, 25, 'WHO WANTS TO READ IT', INK.gold, INK.walnut);
    c.papers.slice(0, 11).forEach((p, k) => {
      const taste = cityDef(G, p.city).taste[def.beat]! * 6;
      const runs = lead.mustRun || taste > 0.72 || p.city === it.city;
      buf.text(88, 27 + k, nodeName(G, p.city).slice(0, 15), INK.cream, INK.walnut);
      drawBar(buf, 104, 27 + k, 18, taste / 2.4, { fill: '#', empty: '.', fg: BEAT_COLOR[def.beat], emptyFg: INK.faint, bg: INK.walnut });
      buf.text(124, 27 + k, runs ? (lead.mustRun ? 'must run' : 'editor runs it') : 'editor passes', runs ? INK.good : INK.dim, INK.walnut);
    });
    button(88, 40, 58, 'KeyM', lead.mustRun ? 'Every paper must run it' : 'Local editors decide', () => { lead.mustRun = !lead.mustRun; tick(); }, true, 'switch');
    para(88, 41, 58, lead.mustRun ? 'It sells everywhere, in the same words. Readers and local editors notice.' : 'Papers run it where the town cares. Slower to sell, better for trust.', INK.dim, INK.walnut, 2);
    button(88, 45, 58, 'fire', 'Print it', () => {
      runLead(G, lead);
      resultOf = 'lead';
      stage = 'result';
      modeTime = 0;
      thunk();
    });
    region(-1, -1, 0, 0, () => { lead.story = (lead.story + m.stories.length - 1) % m.stories.length; tick(); }, 'up');
    region(-1, -1, 0, 0, () => { lead.story = (lead.story + 1) % m.stories.length; tick(); }, 'down');
    region(-1, -1, 0, 0, () => { lead.head = ((lead.head + 2) % 3) as 0 | 1 | 2; tick(); }, 'left');
    region(-1, -1, 0, 0, () => { lead.head = ((lead.head + 1) % 3) as 0 | 1 | 2; tick(); }, 'right');
    buf.text(2, ROWS - 2, 'Up and Down pick a story. Left and Right pick its headline. A headline bigger than its story sells today and costs trust.', INK.dim, INK.walnut);
  }

  function drawResult(G: Game): void {
    const r = G.result!;
    deskBar(G, resultOf === 'lead' ? 'THE MORNING AFTER' : 'HOW IT CAME OUT');
    const t = wrapText(r.title, 80);
    const need = t.length + r.lines.reduce((a, l) => a + wrapText(l, 78).length + 1, 0) + (r.letters.length ? 2 : 0) + r.letters.reduce((a, l) => a + wrapText(l, 74).length + 1, 0);
    const foot = Math.min(40, Math.max(24, 14 + need));
    sheet(30, 6, 90, foot - 2);
    buf.text(34, 8, resultOf === 'lead' ? 'YOUR LEAD' : 'YOUR CALL', INK.inkDim, INK.paper);
    t.forEach((l, i) => buf.text(75 - Math.floor(l.length / 2), 10 + i, l, INK.ink, INK.paper));
    buf.rect(33, 11 + t.length, 84, 1, '=', INK.ink, INK.paper);
    let y = 13 + t.length;
    for (const l of r.lines) y = para(36, y, 78, l, INK.ink, INK.paper) + 1;
    if (r.letters.length) {
      buf.text(36, y, 'LETTERS', INK.badInk, INK.paper);
      y += 2;
      for (const l of r.letters) y = para(38, y, 74, l, INK.inkDim, INK.paper) + 1;
    }
    const d = r.trustAfter - r.trustBefore;
    buf.text(36, foot, 'Trust', INK.ink, INK.paper);
    drawBar(buf, 43, foot, 40, r.trustAfter / 100, { fill: '#', empty: '.', fg: d >= 0 ? INK.goodInk : INK.badInk, emptyFg: INK.inkDim, bg: INK.paper });
    buf.text(85, foot, `${Math.round(r.trustBefore)} to ${Math.round(r.trustAfter)}  (${d >= 0 ? '+' : ''}${d.toFixed(1)})`, d >= 0 ? INK.goodInk : INK.badInk, INK.paper);
    const more = resultOf === 'lead' && !!G.meeting!.special;
    button(88, foot + 2, 30, 'fire', more ? 'One more thing...' : 'Back to the map', () => {
      if (more) {
        stage = 'special';
        modeTime = 0;
      } else {
        closeMeeting(G);
        save();
        mode = 'map';
        modeTime = 0;
      }
      tick();
    });
  }

  function decided(): void {
    resultOf = 'special';
    stage = 'result';
    modeTime = 0;
    thunk();
  }

  function drawPhoto(G: Game): void {
    const s = G.meeting!.special!;
    if (s.kind !== 'photo') return;
    const def = photoDef(s.id);
    deskBar(G, 'THE PHOTO DESK: would you print this?');
    const fx = 8;
    const fy = 6;
    const cw = 2;
    // The print: each character of the art is two cells wide, over a gray wash.
    const art = def.art.map((l) => l.padEnd(PHOTO_W).slice(0, PHOTO_W).split(''));
    if (s.truth !== 'real') for (const p of def.spots) p.patch?.forEach((l, j) => [...l].forEach((ch, i) => {
      if (art[p.y + j]?.[p.x + i] !== undefined) art[p.y + j]![p.x + i] = ch;
    }));
    buf.rect(fx - 1, fy, PHOTO_W * cw + 6, PHOTO_H * 2 + 5, ' ', INK.black, INK.black);
    buf.rect(fx - 2, fy - 1, PHOTO_W * cw + 6, PHOTO_H * 2 + 5, ' ', INK.ink, rgb(236, 232, 222));
    const sepia = G.year < 1965 ? rgb(226, 206, 170) : rgb(214, 222, 228);
    for (let j = 0; j < PHOTO_H; j++) {
      for (let i = 0; i < PHOTO_W; i++) {
        const ch = art[j]![i]!;
        const dens = ch === ' ' ? 0 : '.,`\'-_~'.includes(ch) ? 0.35 : 0.8;
        const wash = 0.84 + 0.1 * (1 - j / PHOTO_H) + ((i * 7 + j * 13) % 5) * 0.012;
        for (let k = 0; k < 2; k++) {
          for (let q = 0; q < cw; q++) {
            const x = fx + i * cw + q;
            const y = fy + 1 + j * 2 + k;
            const wide = '-_=~'.includes(ch);
            const bg = lit(sepia, wash - dens * 0.16);
            buf.set(x, y, (k === (ch === '_' ? 1 : 0) || '|/\\[](){}#'.includes(ch) && k === 1) && (q === 0 || wide || ch === '#') ? ch : ' ', lit(sepia, 0.14), bg);
          }
        }
      }
    }
    def.spots.forEach((p, i) => {
      const x = fx + p.x * cw - 1;
      const y = fy + p.y * 2;
      const w = p.w * cw + 2;
      const h = p.h * 2 + 2;
      const on = loupe === i || under(x, y, w, h);
      const col = s.looked.includes(i) ? (s.truth === 'real' ? INK.good : INK.warn) : on ? INK.gold : INK.brass;
      for (const [cx, cy, ch] of [[x, y, '+'], [x + w - 1, y, '+'], [x, y + h - 1, '+'], [x + w - 1, y + h - 1, '+']] as const) buf.set(cx, cy, ch, col, INK.walnut);
      if (on) for (let k = 1; k < w - 1; k++) {
        buf.set(x + k, y, '-', col, INK.walnut);
        buf.set(x + k, y + h - 1, '-', col, INK.walnut);
      }
      buf.text(x + 1, y, String(i + 1), INK.walnut, col);
      const look = () => {
        const r = lookAt(s, i);
        loupe = i;
        said = r ?? 'The edition closes in ten minutes. No time for another look.';
        if (r) tick();
        else wrong();
      };
      region(x, y, w, h, look, `Digit${i + 1}`);
    });
    const bx = 108;
    buf.text(bx, 5, def.title.toUpperCase(), INK.gold, INK.walnut);
    let y = para(bx, 7, 38, def.from_ + '.', INK.dim, INK.walnut) + 1;
    buf.text(bx, y++, 'Caption as sent:', INK.dim, INK.walnut);
    y = para(bx, y, 38, `"${def.caption}"`, INK.cream, INK.walnut) + 2;
    buf.text(bx, y++, `THE LOUPE (${s.looks} look${s.looks === 1 ? '' : 's'} left)`, INK.gold, INK.walnut);
    y = para(bx, y, 38, 'Click a marked part of the picture, or press 1 to 3.', INK.dim, INK.walnut) + 1;
    s.looked.forEach((i) => {
      const spot = def.spots[i]!;
      buf.text(bx, y, `${i + 1}`, INK.gold, INK.walnut);
      y = para(bx + 2, y, 36, s.truth === 'real' ? spot.ok : spot.tell, INK.cream, INK.walnut) + 1;
    });
    if (said.startsWith('The edition')) para(bx, 37, 38, said, INK.bad, INK.walnut);
    button(8, 43, 94, 'KeyA', 'Print it as sent', () => { settlePhoto(G, s, 0); decided(); });
    button(8, 45, 94, 'KeyB', 'Print it with a caption that says only what you know', () => { settlePhoto(G, s, 1); decided(); });
    if (s.truth !== 'real' && s.looked.some((i) => def.spots[i]!.patch)) para(12, 46, 90, `"${def.honest}"`, INK.dim, INK.walnut, 2);
    button(8, 49, 94, 'KeyC', 'Leave it out', () => { settlePhoto(G, s, 2); decided(); });
  }

  function drawAd(G: Game): void {
    const s = G.meeting!.special!;
    if (s.kind !== 'ad') return;
    const def = adDef(s.id);
    deskBar(G, 'THE AD DESK: a story somebody would like to pay for');
    sheet(8, 4, 66, 36);
    const pn = paperName(G, 0, me(G).papers[0]!.city).toUpperCase();
    buf.text(8 + Math.floor((66 - pn.length) / 2), 5, pn, INK.ink, INK.paper);
    buf.rect(10, 6, 62, 1, '=', INK.ink, INK.paper);
    let y = 8;
    for (const l of wrapText(def.head, 58)) buf.text(8 + Math.floor((66 - l.length) / 2), y++, l, INK.ink, INK.paper);
    y = para(12, y + 1, 58, def.body, INK.ink, INK.paper) + 1;
    bodyLines(buf, 12, y, 28, 38 - y, 5, INK.inkDim, INK.paper);
    bodyLines(buf, 42, y, 28, 38 - y, 8, INK.inkDim, INK.paper);
    const bx = 82;
    buf.text(bx, 5, 'FROM THE ADVERTISING MANAGER', INK.gold, INK.walnut);
    y = para(bx, 7, 60, `"${def.who} would like this on page two, set like our own news. They will pay ${money(s.fee)}. I have already spent it in my head."`, INK.cream, INK.walnut) + 2;
    buf.text(bx, y, 'FROM THE COPY DESK', INK.gold, INK.walnut);
    y = para(bx, y + 2, 60, `"${def.note}"`, INK.cream, INK.walnut) + 1;
    buf.text(bx, y, copyChief(G.year), INK.dim, INK.walnut);
    const wk = income(me(G).week) - costs(me(G).week);
    y = para(bx, y + 3, 60, `Your company ${wk >= 0 ? 'makes' : 'loses'} ${money(Math.abs(wk))} a week and has ${money(me(G).cash)}.`, INK.dim, INK.walnut) + 2;
    button(bx, y, 60, 'KeyA', 'Run it as news', () => { settleAd(G, s, 0); decided(); }, true, `+${money(s.fee)}`);
    button(bx, y + 2, 60, 'KeyB', 'Run it, marked ADVERTISEMENT', () => { settleAd(G, s, 1); decided(); }, true, `+${money(s.fee / 2)}`);
    button(bx, y + 4, 60, 'KeyC', 'Turn it down', () => { settleAd(G, s, 2); decided(); });
  }

  function drawBalance(G: Game): void {
    const s = G.meeting!.special as BalanceCase;
    const def = balanceDef(s.id);
    deskBar(G, 'BOTH SIDES: twelve inches of column, and two sides who want them');
    const q = def.question.toUpperCase();
    buf.text(75 - Math.floor(q.length / 2), 3, q, INK.gold, INK.walnut);
    def.voices.forEach((v, i) => {
      const x = v.side === 0 ? 4 : 104;
      const n = def.voices.slice(0, i).filter((u) => u.side === v.side).length;
      const y = 8 + n * 17;
      sheet(x, y, 42, 15);
      buf.text(x + 2, y + 1, v.who.toUpperCase(), v.side === 0 ? lit(COMPANY[0]!, 0.45) : lit(COMPANY[1]!, 0.6), INK.paper);
      let yy = para(x + 2, y + 3, 38, `"${v.says}"`, INK.ink, INK.paper) + 1;
      if (s.called.includes(i)) {
        buf.text(x + 2, yy++, 'You telephone:', INK.badInk, INK.paper);
        yy = para(x + 2, yy, 38, v.call, INK.ink, INK.paper, 6);
      } else button(x + 2, y + 13, 38, `Digit${i + 1}`, 'Telephone and check', () => { if (callVoice(s, i)) tick(); }, s.calls > 0);
    });
    buf.text(4, 6, def.a, COMPANY[0], INK.walnut);
    buf.text(104, 6, def.b, COMPANY[1], INK.walnut);
    // The column itself, in inches.
    sheet(56, 6, 38, 40);
    buf.text(58, 7, 'TODAY\'S COLUMN', INK.ink, INK.paper);
    buf.rect(58, 8, 34, 1, '=', INK.ink, INK.paper);
    for (let i = 0; i < COLUMN; i++) {
      const y = 10 + i * 3;
      const a = i < inches;
      buf.rect(58, y, 34, 2, ' ', INK.ink, a ? mix(INK.paper, COMPANY[0]!, 0.35) : mix(INK.paper, COMPANY[1]!, 0.4));
      bodyLines(buf, 59, y, 32, 2, i + 40, INK.inkDim, a ? mix(INK.paper, COMPANY[0]!, 0.35) : mix(INK.paper, COMPANY[1]!, 0.4));
      region(58, y, 34, 3, () => { inches = i + 1; tick(); });
    }
    const lab = `${inches} inches: ${def.a}`;
    const lab2 = `${COLUMN - inches} inches: ${def.b}`;
    buf.text(75 - Math.floor(lab.length / 2), 47, lab, COMPANY[0], INK.walnut);
    buf.text(75 - Math.floor(lab2.length / 2), 48, lab2, COMPANY[1], INK.walnut);
    button(56, 50, 12, 'left', 'less', () => { inches = Math.max(0, inches - 1); tick(); });
    button(82, 50, 12, 'right', 'more', () => { inches = Math.min(COLUMN, inches + 1); tick(); });
    button(56, 52, 38, 'fire', 'Print the column', () => { settleBalance(G, s, inches); decided(); }, modeTime > 0.4);
    buf.text(4, 44, `Calls left: ${s.calls}`, INK.warn, INK.walnut);
    para(4, 46, 44, 'Give each side the space its evidence has earned. Some questions are settled. Some are not.', INK.dim, INK.walnut);
  }

  // ---- Title, scenario list, briefing ----
  function logo(y: number): void {
    const t = 'MORNING DISPATCH! II';
    const w = posterWidth(t);
    const x = Math.floor((COLS - w) / 2);
    buf.rect(x - 3, y - 2, w + 8, 11, ' ', INK.ink, INK.black);
    buf.rect(x - 4, y - 3, w + 8, 11, ' ', INK.ink, INK.paper);
    posterText(buf, x, y - 2, t, INK.inkDim, INK.ink);
    buf.rect(x - 2, y + 4, w + 4, 1, '=', INK.ink, INK.paper);
    const s = 'T H E   L O N G   W I R E';
    buf.text(Math.floor((COLS - s.length) / 2), y + 6, s, INK.badInk, INK.paper);
  }

  function drawTitle(): void {
    const full: Rect = { x: 0, y: 0, w: COLS, h: ROWS };
    if (demo) {
      const keep = { ...view };
      const n = worldOf(demo).nodes[me(demo).papers[0]!.city]!;
      Object.assign(view, { x: Math.round((n.x + Math.sin(g.time * 0.05) * 9) * 2) / 2, y: Math.round((n.y + Math.cos(g.time * 0.05) * 9) * 2) / 2, zoom: ZOOMS[1]!, rot: Math.floor(g.time / 45) % 4 });
      const c = mapPicture(demo, full);
      blitMap(buf, c, full, g.time);
      drawWires(demo, full, c, demo.companies.flatMap((x, k) => x.wires.map((w) => ({ a: w.a, b: w.b, k }))));
      drawCopy(demo, full, c);
      Object.assign(view, keep);
    } else g.clear(' ', INK.cream, INK.walnut);
    logo(8);
    const w = 44;
    const x = Math.floor((COLS - w) / 2);
    board(x, 24, w, 13, 'THE PUBLISHER\'S OFFICE');
    button(x + 3, 26, w - 6, 'KeyN', 'New game', () => { mode = 'select'; tick(); });
    button(x + 3, 28, w - 6, 'KeyC', 'Continue', () => {
      const s = saved();
      const L = s ? loadGame(s) : undefined;
      if (!L) return;
      game = L;
      resetView();
      if (L.meeting) openDesk();
      else mode = 'map';
      if (L.meeting && L.result) {
        // Saved between the decision and its result: carry on from the map.
        closeMeeting(L);
        mode = 'map';
      }
    }, !!saved());
    button(x + 3, 30, w - 6, 'KeyH', 'How to play', () => { back = 'title'; mode = 'howto'; });
    button(x + 3, 32, w - 6, 'pause', 'Leave', () => g.exit());
    const s = 'Bureaus gather it, wires carry it, papers sell it. Who owns the wire?';
    buf.text(Math.floor((COLS - s.length) / 2), 39, ` ${s} `, INK.cream, INK.walnut);
    buf.text(2, ROWS - 1, ' Made by Arnav and Claude. An homage to the second age of railroad tycoon games. ', INK.dim, INK.walnut);
    region(-1, -1, 0, 0, () => { mode = 'select'; tick(); }, 'fire');
  }

  function updateTitle(dt: number): void {
    demo ??= autoplay(newGame({ scenario: 'circulation', seed: 7 }), {}, 230);
    demoClock += dt;
    if (demoClock > 0.5) {
      demoClock = 0;
      flows.week = -1;
    }
  }

  const LIST = [...SCENARIOS.map((s) => s.id), 'sandbox'];
  let sandboxSeed = 1;
  function drawSelect(): void {
    deskBack();
    buf.text(1, 0, 'CHOOSE A SCENARIO', INK.walnut, INK.brass);
    const won = medals();
    LIST.forEach((id, i) => {
      const s = scenarioOf({ scenario: id, sandboxSeed });
      const y = 3 + i * 6;
      const on = i === pickScenario;
      buf.rect(3, y, 54, 5, ' ', INK.cream, on ? INK.walnutHi : INK.walnut);
      drawFrame(buf, 3, y, 54, 5, { style: on ? 'double' : 'single', fg: on ? INK.gold : INK.brassDim, fill: on ? INK.walnutHi : INK.walnut });
      buf.text(6, y + 1, s.name, on ? INK.gold : INK.cream, on ? INK.walnutHi : INK.walnut);
      buf.text(6, y + 2, `${s.start} to ${s.end}`, INK.dim, on ? INK.walnutHi : INK.walnut);
      buf.text(6, y + 3, s.rivals.map((r) => OWNERS[r]!.name.split(' ').pop()).join(', ').replace(/^/, 'Against '), INK.dim, on ? INK.walnutHi : INK.walnut);
      const m = won[id];
      buf.text(46, y + 1, m ? `(*) ${m}` : '', m ? medalColor(m) : INK.dim, on ? INK.walnutHi : INK.walnut);
      region(3, y, 54, 5, () => { pickScenario = i; tick(); });
    });
    const s = scenarioOf({ scenario: LIST[pickScenario]!, sandboxSeed });
    // The region, seen from the air.
    const r: Rect = { x: 62, y: 2, w: 84, h: 30 };
    const probe = newGameFor(s.id);
    const keep = { ...view };
    Object.assign(view, { x: N / 2, y: N / 2, zoom: 0.82, rot: 0 });
    const c = mapPicture(probe, r);
    blitMap(buf, c, r, g.time);
    Object.assign(view, keep);
    drawFrame(buf, r.x - 1, r.y - 1, r.w + 2, r.h + 2, { style: 'double', fg: INK.brass });
    let y = 34;
    y = para(62, y, 84, s.brief, INK.cream, INK.walnut) + 1;
    MEDALS.forEach((m, i) => {
      buf.text(62 + i * 28, y, m.toUpperCase(), medalColor(m), INK.walnut);
      s.goals[m].forEach((q2, k) => {
        para(62 + i * 28, y + 1 + k * 2, 27, `${METRIC_NAME[q2.m]}: ${q2.op === 'min' ? '' : 'at most '}${metricText(q2.m, q2.v)}`, INK.dim, INK.walnut, 2);
      });
    });
    button(3, 41, 54, 'KeyD', `Difficulty: ${DIFFICULTIES[pickDiff]!.name}`, () => { pickDiff = (pickDiff + 1) % 3; tick(); }, true, 'change');
    if (s.id === 'sandbox') button(3, 43, 54, 'KeyR', `Another region (number ${sandboxSeed})`, () => { sandboxSeed = (sandboxSeed % 9000) + 1; tick(); });
    button(3, 47, 54, 'fire', 'Take the job', () => start({ scenario: s.id, difficulty: pickDiff, seed: s.id === 'sandbox' ? sandboxSeed : (Math.random() * 1e9) >>> 0 }));
    button(3, 49, 54, 'pause', 'Back', () => { mode = 'title'; });
    region(-1, -1, 0, 0, () => { pickScenario = (pickScenario + LIST.length - 1) % LIST.length; tick(); }, 'up');
    region(-1, -1, 0, 0, () => { pickScenario = (pickScenario + 1) % LIST.length; tick(); }, 'down');
  }
  const probes = new Map<string, Game>();
  function newGameFor(id: string): Game {
    const k = `${id}|${sandboxSeed}`;
    let p = probes.get(k);
    if (!p) {
      p = newGame({ scenario: id, seed: sandboxSeed });
      p.year += 0.5;
      probes.set(k, p);
    }
    return p;
  }

  function drawBrief(): void {
    const G = game!;
    const s = scenarioOf(G);
    drawMapScreen();
    shade(0.35);
    sheet(16, 5, 80, 42);
    buf.text(18, 6, String(s.start), INK.inkDim, INK.paper);
    buf.text(56 - Math.floor(s.name.length / 2), 6, s.name.toUpperCase(), INK.badInk, INK.paper);
    buf.rect(18, 7, 76, 1, '=', INK.ink, INK.paper);
    let y = para(20, 9, 72, s.brief, INK.ink, INK.paper) + 1;
    y = para(20, y, 72, s.theme, INK.goodInk, INK.paper) + 1;
    MEDALS.forEach((m) => {
      buf.text(20, y, m.toUpperCase().padEnd(8), mix(medalColor(m), INK.ink, 0.55), INK.paper);
      y = para(29, y, 63, s.goals[m].map((q) => `${METRIC_NAME[q.m].toLowerCase()} ${q.op === 'min' ? '' : 'at most '}${metricText(q.m, q.v)}`).join('; ') + '.', INK.ink, INK.paper);
    });
    y++;
    buf.rect(18, y++, 76, 1, '-', INK.inkDim, INK.paper);
    buf.text(20, y++, 'THE COMPETITION', INK.inkDim, INK.paper);
    G.companies.slice(1).forEach((c, k) => {
      const w = OWNERS[c.owner]!;
      portrait(20 + k * 25, y, c.owner, COMPANY[k + 1]!);
      buf.text(20 + k * 25, y + 11, w.name.slice(0, 24), INK.ink, INK.paper);
      para(20 + k * 25, y + 12, 23, `"${w.creed}"`, INK.inkDim, INK.paper, 3);
    });
    button(76, 45, 18, 'fire', 'Begin', () => { mode = 'map'; modeTime = 0; morse(); });
  }

  // ---- The end ----
  function drawOver(): void {
    const G = game!;
    const v = last!;
    deskBack();
    buf.text(1, 0, `THE LAST EDITION   ${dateText(G.year)}`, INK.walnut, INK.brass);
    sheet(4, 3, 88, 48);
    const why = G.over === 'gold' ? 'Every goal met; the board throws a dinner' : G.over === 'bankrupt' ? 'Morning Dispatch Company closes its doors' : G.over === 'ousted' ? 'Publisher ousted in share raid' : G.over === 'retired' ? 'Publisher hangs up the green eyeshade' : `${Math.round(G.year - G.start)} years on the wire`;
    buf.text(48 - 14, 4, 'MORNING DISPATCH COMPANY', INK.inkDim, INK.paper);
    buf.rect(6, 5, 84, 1, '=', INK.ink, INK.paper);
    buf.text(48 - Math.floor(why.length / 2), 7, why.toUpperCase(), INK.ink, INK.paper);
    const m = G.medal;
    const medalText = m ? `${m.toUpperCase()} MEDAL` : 'NO MEDAL THIS TIME';
    if (m) posterText(buf, 48 - (posterWidth(m) >> 1), 10, m, INK.ink, medalColor(m));
    buf.text(48 - Math.floor(medalText.length / 2), 16, medalText, m ? INK.ink : INK.inkDim, INK.paper);
    let y = para(10, 18, 76, `The region will remember you as ${v.character}. The trade papers list you as: ${v.rank}.`, INK.ink, INK.paper) + 1;
    for (const [k, n] of v.parts) {
      buf.text(10, y, k, INK.ink, INK.paper);
      drawBar(buf, 26, y, 44, n / 100, { fill: '#', empty: '.', fg: n >= 50 ? INK.goodInk : INK.badInk, emptyFg: INK.inkDim, bg: INK.paper });
      buf.text(72, y++, String(Math.round(n)).padStart(3), INK.ink, INK.paper);
    }
    buf.text(10, y + 1, `Score ${v.score}     Towns reading your copy ${v.covered} of ${G.cities.length}     Company worth ${kmoney(companyValue(me(G)))}`, INK.ink, INK.paper);
    y += 3;
    y = para(10, y, 76, v.deserts.length ? `Left without a watchdog: ${v.deserts.join(', ')}.` : 'No town in the region was left without a watchdog.', v.deserts.length ? INK.badInk : INK.goodInk, INK.paper) + 1;
    buf.text(10, y++, 'FROM THE FRONT PAGES', INK.inkDim, INK.paper);
    const heads = G.log.filter((l) => l.kind === 'desk');
    const step = Math.max(1, Math.floor(heads.length / 9));
    for (let i = 0; i < heads.length && y < 49; i += step) buf.text(10, y++, `${Math.floor(heads[i]!.year)}  ${heads[i]!.text}`.slice(0, 78), INK.ink, INK.paper);
    board(98, 3, 48, RANKS.length + 6, 'THE TRADE LIST');
    [...RANKS].reverse().forEach((r, i) => {
      const on = r === v.rank;
      buf.text(102, 6 + i, `${on ? '>' : ' '} ${r}`.padEnd(40), on ? INK.gold : INK.dim, on ? INK.walnutHi : INK.walnut);
    });
    button(98, 24, 48, 'KeyN', 'Watch the newsreel', () => { mode = 'reel'; reelAt = 0; reelPlay = true; });
    button(98, 26, 48, 'KeyL', 'Lessons from the copy desk', () => { mode = 'lessons'; });
    button(98, 28, 48, 'KeyS', 'Choose another scenario', () => { game = undefined; mode = 'select'; });
    button(98, 30, 48, 'fire', 'Title screen', () => { if (modeTime > 0.8) toTitle(); });
  }

  function drawReel(): void {
    const G = game!;
    const n = G.history.length;
    const i = Math.min(n - 1, Math.floor(reelAt));
    const s = G.history[i]!;
    const r: Rect = { x: 0, y: 1, w: 112, h: 49 };
    const w = worldOf(G);
    const keep = { ...view };
    Object.assign(view, { x: N / 2, y: N / 2, zoom: ZOOMS[0]!, rot: 0 });
    const scene: Scene = { world: w, tint: 'owner', year: s.year, winter: false, cities: G.cities.map((t, k) => ({ pop: t.pop, tint: s.owner[k]! >= 0 ? COMPANY[s.owner[k]!] : rgb(150, 146, 132) })) };
    const key = `reel|${i}|${view.rot}`;
    if (!cache || cache.key !== key) {
      cache = renderMap(scene, view, r);
      cache.key = key;
    }
    buf.rect(0, 0, COLS, ROWS, ' ', INK.cream, INK.black);
    blitMap(buf, cache, r, g.time);
    drawWires(G, r, cache, s.wires.map(([a, b, k]) => ({ a, b, k })));
    G.cities.forEach((_, k) => {
      const p = onScreen(G, k, r);
      const nm = nodeName(G, k);
      buf.text(p.x - (nm.length >> 1), p.y + 2, nm, s.civic[k]! < DESERT ? INK.bad : INK.cream, INK.black);
    });
    Object.assign(view, keep);
    buf.rect(0, 0, COLS, 1, ' ', INK.cream, INK.black);
    buf.text(2, 0, 'THE DISPATCH NEWSREEL', INK.gold, INK.black);
    posterText(buf, 3, 3, String(Math.floor(s.year)), INK.dim, INK.cream);
    const px = 114;
    let y = 2;
    buf.text(px, y++, 'THE LEAD', INK.gold, INK.black);
    y = para(px, y, 34, s.lead || 'First edition', INK.cream, INK.black, 4) + 1;
    buf.text(px, y++, `Readers  ${num(s.readers)}`, INK.cream, INK.black);
    buf.text(px, y++, `Trust    ${s.trust}`, INK.cream, INK.black);
    buf.text(px, y++, `Worth    ${kmoney(s.value)}`, INK.cream, INK.black);
    y++;
    const chart = (t: string, f: (h: typeof s) => number, col: Color) => {
      buf.text(px, y++, t, INK.gold, INK.black);
      const top = Math.max(1, ...G.history.map(f));
      for (let x = 0; x < 34; x++) {
        const k = Math.floor((x / 34) * n);
        if (k > i) break;
        const h = Math.round((f(G.history[k]!) / top) * 6);
        for (let q = 0; q < h; q++) buf.set(px + x, y + 5 - q, '#', col, INK.black);
      }
      y += 7;
    };
    chart('READERS', (h) => h.readers, COMPANY[0]!);
    chart('CIVIC HEALTH', (h) => h.civic.reduce((a, b) => a + b, 0) / h.civic.length, INK.good);
    chart('TRUST', (h) => h.trust, INK.warn);
    const y0 = s.year;
    const y1 = G.history[i + 1]?.year ?? 9999;
    const evs = G.log.filter((l) => l.year >= y0 && l.year < y1 && l.kind !== 'desk' && !(l.kind === 'build' && !l.text.startsWith('You'))).slice(-4);
    evs.forEach((e, k) => buf.text(2, 51 + k, `${Math.floor(e.year)}  ${e.text}`.slice(0, 108), e.kind === 'slip' ? INK.bad : e.kind === 'good' ? INK.good : e.kind === 'medal' ? INK.gold : INK.cream, INK.black));
    button(px, 47, 34, 'Space', reelPlay ? 'Pause' : 'Play', () => (reelPlay = !reelPlay));
    button(px, 48, 16, 'left', 'Back', () => { reelPlay = false; reelAt = Math.max(0, i - 1); });
    button(px + 18, 48, 16, 'right', 'On', () => { reelPlay = false; reelAt = Math.min(n - 1, i + 1); });
    button(px, 50, 34, 'pause', 'Leave the theater', () => (mode = 'over'));
  }

  function drawLessons(): void {
    const G = game!;
    deskBack();
    buf.text(1, 0, 'LESSONS FROM THE COPY DESK', INK.walnut, INK.brass);
    sheet(10, 3, 130, 46);
    let y = 5;
    for (const id of LESSON_IDS) {
      const l = LESSONS[id];
      const r = G.lessons[id];
      const seen = r.good + r.bad > 0;
      buf.text(14, y, l.name.toUpperCase(), seen ? INK.ink : INK.inkDim, INK.paper);
      buf.text(70, y++, seen ? `${r.good} right, ${r.bad} wrong` : 'never came up', r.bad > r.good ? INK.badInk : seen ? INK.goodInk : INK.inkDim, INK.paper);
      y = para(16, y, 116, l.skill, INK.inkDim, INK.paper);
      if (r.ex) buf.text(16, y++, r.ex.slice(0, 118), r.ex.startsWith('-') ? INK.badInk : INK.goodInk, INK.paper);
      y += 2;
    }
    para(14, 44, 116, 'Every one of these is real. Newspapers met them; so do you, most mornings, on a phone.', INK.ink, INK.paper);
    button(118, 47, 20, 'pause', 'Back', () => (mode = 'over'));
    region(-1, -1, 0, 0, () => (mode = 'over'), 'fire');
  }

  function drawHowto(): void {
    deskBack();
    buf.text(1, 0, 'HOW TO PLAY', INK.walnut, INK.brass);
    sheet(8, 2, 134, 51);
    let y = 4;
    for (const p of HOWTO) {
      if (!p) y++;
      else if (p[0] === '!') buf.text(12, y++, p.slice(1), INK.badInk, INK.paper);
      else y = para(14, y, 122, p, INK.ink, INK.paper);
    }
    button(120, 51, 20, 'pause', 'Back', () => (mode = back));
    region(-1, -1, 0, 0, () => (mode = back), 'fire');
  }

  // ---- Start ----
  if (o.start) {
    start(o.start);
    if (o.autoWeeks && game) {
      autoplay(game, {}, o.autoWeeks);
      mode = 'map';
      if ((game as Game).over) finish();
    }
    if (o.desk && !game!.over) {
      for (let i = 0; i < 40 && game!.meeting?.special?.kind !== o.desk; i++) openMeeting(game!);
      game!.inbox = game!.inbox.filter((p) => p.kind === 'lesson' && p.title === LESSONS[o.desk!].name);
      openDesk();
    }
  }

  g.update = (dt) => {
    modeTime += dt;
    statusTime -= dt;
    const p = g.pointer;
    hover = { x: p.inside ? Math.floor(p.x) : -1, y: p.inside ? Math.floor(p.y) : -1 };
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'title') toTitle();
      else if (a === 'howto') {
        back = mode;
        mode = 'howto';
      } else if (a === 'save') {
        save();
        say('Saved.');
      } else if (a === 'retire' && game) {
        endGame(game, 'retired');
        finish();
      }
      return;
    }
    // The topmost (last drawn) control under the pointer, or whose key was pressed.
    const before = mode;
    let used = false;
    if (modeTime > 0.12) {
      for (let i = hits.length - 1; i >= 0 && !used; i--) {
        const h = hits[i]!;
        const byKey = h.key !== undefined && g.pressed(h.key);
        const byClick = p.pressed && under(h.x, h.y, h.w, h.h);
        if (byKey || byClick) {
          used = true;
          h.fn();
        }
      }
    }
    if (used) {
      hits = [];
      if (mode !== before) modeTime = 0;
      return;
    }
    if (g.pressed('pause') && (mode === 'map' || mode === 'desk' || mode === 'brief') && !dialog && !popup) {
      if (wireFrom >= 0) wireFrom = -1;
      else pause.show();
      return;
    }
    if (mode === 'title') updateTitle(dt);
    else if (mode === 'map') updateMap(dt);
    else if (mode === 'desk') updateDesk();
    else if (mode === 'reel' && reelPlay && game) reelAt = Math.min(game.history.length - 1, reelAt + dt * 1.5);
  };

  g.draw = () => {
    hits = [];
    if (mode === 'title') drawTitle();
    else if (mode === 'select') drawSelect();
    else if (mode === 'brief') drawBrief();
    else if (mode === 'map') drawMapScreen();
    else if (mode === 'desk') drawDesk();
    else if (mode === 'over') drawOver();
    else if (mode === 'reel') drawReel();
    else if (mode === 'lessons') drawLessons();
    else drawHowto();
    if (mode === 'brief') {
      // Only the briefing's own button works while it covers the map.
      hits = hits.filter((h) => h.y === 45 && h.key === 'fire');
    }
    if (pause.open) pause.draw(buf);
  };
}
