import { type CellBuffer, type Color, drawBar, drawFrame, Menu, type MenuItem, MenuBar, PauseMenu, platform, type Sketch, type SketchSetup, TextField, wrapText } from '../../../src';
import { aiManage, aiTurn } from './ai';
import { bigLetters, clampView, drawClipping, drawFrontPage, drawMap, drawMinimap, drawReplayMap, MAP_H, MAP_W, MAP_X, MAP_Y, type Overlay, toWorld, type View } from './draw';
import {
  eraAt,
  fairAdRate,
  fairPrice,
  fairSub,
  freshness,
  HOLDING_ORDER,
  HOLDINGS,
  MARKET_ENTRY,
  MARKETS,
  PLANT_COST,
  PRESS_ORDER,
  PRESSES,
  VEHICLES,
  type VehicleId,
  BUREAU_COST,
  ERAS,
} from './eras';
import { EGA, MENU_THEME, PAPER, ROUTE_COLORS } from './palette';
import {
  addRoute,
  answerBoard,
  answerOffer,
  audience,
  borrow,
  buildPlant,
  buyHolding,
  buyRival,
  buyShares,
  CAMPAIGNS,
  canEnterMarkets,
  canUseVehicle,
  type Choice,
  creditLimit,
  defaultPaperName,
  DIFFICULTIES,
  digitalTotal,
  deskDate,
  editionDate,
  endGame,
  enterMarket,
  expenses,
  type Game,
  headHint,
  income,
  interestRate,
  type Ledger,
  loadGame,
  netWorth,
  newGame,
  nextEdition,
  openBureau,
  printTotal,
  publish,
  RANKS,
  reachable,
  repay,
  reportersNeeded,
  rivalPrice,
  routeCost,
  routePlan,
  SAVE_KEY,
  saveGame,
  SCALES,
  sellHolding,
  sellShares,
  shareBlockPrice,
  shortDate,
  simulateWeek,
  stepWeek,
  storyOf,
  upgradeCost,
  upgradePress,
  valuation,
  verdict,
  type Verdict,
  closePlant,
  checkItem,
  nextCheck,
  overclaims,
  rawNumber,
} from './rules';
import { LESSONS, LIT_IDS } from './literacy';
import { SOURCE_NAME, TONE_NAME, type Tone } from './stories';
import { CAT_LABEL, CATS, STARTS, TOWNS, townPop } from './world';

/**
 * Morning Dispatch! (code name masthead): a newspaper tycoon game in the style of the first PC railroad
 * tycoon games. Grow a small-town daily into a statewide and national paper
 * from 1890 to 2030: lay delivery routes on the map, build printing plants,
 * and every edition pick the stories and their exact headlines at the night
 * desk, then read how the town took it and set your prices. At the end the
 * press world offers you a job worthy of your record, and a replay shows
 * your paper's whole life.
 */

const W = 120;
const H = 50;
const PANEL_X = 90;
const PANEL_W = 30;

type Mode = 'title' | 'setup' | 'desk' | 'report' | 'map' | 'over' | 'replay' | 'archive' | 'howto' | 'lessons';
type Slot = 'lead' | 'fold' | 'hold' | 'spike';

const SPEEDS = [
  { name: 'Slow', weeks: 3 },
  { name: 'Normal', weeks: 6 },
  { name: 'Fast', weeks: 14 },
];

const money = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const kmoney = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e4 ? `${Math.round(a / 1000)}k` : Math.round(a).toLocaleString('en-US');
  return `${v < 0 ? '-' : ''}$${s}`;
};
const num = (v: number) => Math.round(v).toLocaleString('en-US');
const cents = (v: number) => (v < 1 ? `${Math.round(v * 100)}c` : `$${v.toFixed(2)}`);
const hourText = (h: number) => {
  if (!Number.isFinite(h)) return '--:--';
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}:${mm.toString().padStart(2, '0')} AM`;
};

const HOWTO = [
  'MORNING DISPATCH! is a newspaper tycoon game. You run a small-town daily and try to grow it into a statewide, then a national paper, from the penny press to the feed.',
  '',
  'EACH TURN IS ONE EDITION.',
  '1. THE NIGHT DESK, 2 AM. Tips and wire items come in. Pick one LEAD for the top of the front page and up to two stories BELOW THE FOLD, and choose the exact headline for each. Sober headlines build trust; lurid ones sell copies and cost trust; slanted ones please one side of town and anger the other. Shaky stories (one source, rumor) can be HELD a night: they firm up or fall apart, but a rival may scoop you. Some stories anger an advertiser or an official; some come with money attached.',
  'CHECK BEFORE YOU PRINT. Press C on a story to spend a check: first who the source is (and who benefits), then whether anyone else has it, then where the claim really starts. A few checks a night; more with reporters and a fact-check desk. The copy desk explains each trap the first time you meet it: headlines bigger than their story, press releases, numbers without a base, and fake trends.',
  '2. THE MORNING AFTER. See what the edition sold, letters from readers, who pulled their ads, and whether the story held up. Set your cover price and ad rate.',
  '3. THE MAP. The business runs week by week until the next edition (years pass between editions). Build delivery routes from your printing plants: papers must reach doorsteps by 7 AM or they lose readers. Open plants, bureaus, radio and TV stations, websites and paywalls as the eras bring them.',
  '',
  'MENUS: G Game, D Display, R Reports, B Build, A Actions (or click the bar). Space: run to the next edition. Tab: zoom. Click a town for its numbers.',
  '',
  'Trust is your moat: it brings readers, advertisers and, in the end, the only readers who pay. Outside investors give you cash but can take your paper. At the end you are offered a job worthy of your record, and a replay shows your paper\'s life.',
  '',
  'Money is in constant dollars, so prices compare across eras.',
];

export interface MastheadOptions {
  /** Start straight in a game (for screenshots and tests). */
  start?: { campaign?: string; difficulty?: string; home?: number; paper?: string; seed?: number };
  /** Play this many editions with the autoplayer first. */
  autoTurns?: number;
  store?: platform.KeyValueStore;
}

export const masthead: SketchSetup = makeMasthead();

export function makeMasthead(o: MastheadOptions = {}): SketchSetup {
  return (g: Sketch) => setupGame(g, o);
}

interface DeskPick {
  slot: Slot;
  head: number;
}

interface Dialog {
  title: string;
  body: string[];
  menu?: Menu<string>;
  onPick?: (a: string) => void;
  /** Custom drawing and input, for pricing and staff panels. */
  custom?: { update: () => boolean | void; draw: (buf: CellBuffer, x: number, y: number, w: number) => void; h: number };
  w: number;
}

function setupGame(g: Sketch, o: MastheadOptions): void {
  const bind = (a: string, keys: string[]) => g.input.bind(a, keys);
  bind('up', ['ArrowUp']);
  bind('down', ['ArrowDown']);
  bind('left', ['ArrowLeft']);
  bind('right', ['ArrowRight']);
  bind('fire', ['Enter', 'NumpadEnter']);
  bind('pause', ['Escape']);
  bind('space', ['Space']);
  bind('tab', ['Tab']);
  bind('Backspace', ['Backspace']);
  bind('plus', ['Equal', 'NumpadAdd']);
  bind('minus', ['Minus', 'NumpadSubtract']);
  bind('help', ['Slash']);
  // Claim the letter and digit keys so menus and the desk get them, not the page.
  bind('letters', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `Key${c}`));
  bind('digits', [...'12345678'].map((c) => `Digit${c}`));

  const store = o.store ?? platform.defaultStore();
  const buf = g.buffer;
  let mode: Mode = 'title';
  let game: Game | undefined;
  let modeTime = 0;
  let speed = 1;
  let rushing = false;
  let weekClock = 0;
  const view: View = { zoom: 1, ox: 0, oy: 0 };
  let overlay: Overlay = 'routes';
  let selTown = -1;
  let selRoute = -1;
  let dialog: Dialog | undefined;
  const dialogs: Dialog[] = [];
  let popup: Game['inbox'][number] | undefined;
  let status = '';
  let statusTime = 0;
  let building: { plant: number; vehicle: VehicleId; stops: number[] } | undefined;
  let picks = new Map<number, DeskPick>();
  let deskSel = 0;
  let reportProj: { readers: number; profit: number } | undefined;
  let verdictCache: Verdict | undefined;
  let replayAt = 0;
  let replayPlay = true;
  let archiveScroll = 0;
  let howtoBack: Mode = 'title';
  let titleGame: Game | undefined;
  let titleClock = 0;

  const say = (s: string) => {
    status = s;
    statusTime = 6;
  };
  const click = () => g.beep({ freq: 900, duration: 0.015, volume: 0.08, wave: 'square' });
  const ka = () => g.beep({ freq: 320, to: 180, duration: 0.07, volume: 0.15, wave: 'square' });
  const typewriter = () => g.beep({ freq: 1400 + Math.random() * 300, duration: 0.01, volume: 0.06, wave: 'square' });

  // ---- Saving ----
  const save = () => {
    if (!game) return;
    try {
      store.setItem(SAVE_KEY, saveGame(game));
    } catch {
      /* storage full or blocked */
    }
  };
  const hasSave = () => {
    try {
      return !!store.getItem(SAVE_KEY);
    } catch {
      return false;
    }
  };

  // ---- Title and setup ----
  const titleMenu = () =>
    new Menu<string>({
      x: 0,
      y: 0,
      w: 30,
      theme: MENU_THEME,
      items: [
        { label: 'New paper', action: 'new' },
        { label: 'Continue', action: 'continue', enabled: hasSave },
        { label: 'How to play', action: 'howto' },
        { label: 'Exit', action: 'exit' },
      ],
    }).centerOn(W / 2, 37);
  let tMenu = titleMenu();

  const setup = { campaign: 0, difficulty: 2, start: 0, row: 0 };
  const nameField = new TextField({ x: 0, y: 0, w: 36, value: '', maxLength: 32, theme: { ...MENU_THEME, hoverBg: EGA.white, fg: EGA.black, accent: EGA.red, dim: EGA.dgray } });

  function startGame(opts: NonNullable<MastheadOptions['start']>): void {
    game = newGame(opts);
    mode = 'desk';
    modeTime = 0;
    picks = new Map();
    deskSel = 0;
    view.zoom = 1;
    clampView(view);
    save();
  }

  // ---- Pause menu ----
  const pause = new PauseMenu({
    cols: W,
    rows: H,
    theme: MENU_THEME,
    credits: g.credits,
    restart: false,
    titleLabel: 'Title screen',
    extra: [
      { label: 'How to play', action: 'howto', hint: '?' },
      { label: 'Save game', action: 'save' },
    ],
  });

  // ---- Menu bar ----
  const check = (on: boolean) => (on ? '*' : ' ');
  const bar = new MenuBar<string>({
    cols: W,
    theme: MENU_THEME,
    barFg: EGA.black,
    barBg: EGA.lgray,
    hotFg: EGA.red,
    openFg: EGA.white,
    openBg: EGA.blue,
    keys: { left: 'left', right: 'right', close: 'Escape' },
    right: () => (game ? `${game.paper}  ${shortDate(game.year)}` : ''),
    menus: [
      {
        title: 'Game',
        items: () => [
          { label: 'Save game', action: 'save' },
          { label: `${check(speed === 0)} Slow`, action: 'speed0' },
          { label: `${check(speed === 1)} Normal speed`, action: 'speed1' },
          { label: `${check(speed === 2)} Fast`, action: 'speed2' },
          { label: `Sound ${g.sound.muted ? 'off' : 'on'}`, action: 'mute' },
          { label: 'How to play', action: 'howto' },
          { label: 'Retire...', action: 'retire' },
          { label: 'Title screen', action: 'title' },
        ],
      },
      {
        title: 'Display',
        items: () => [
          { label: `${check(view.zoom === 1)} Region map`, action: 'zoom1', hint: 'Tab' },
          { label: `${check(view.zoom === 2)} Area map`, action: 'zoom2' },
          { label: `${check(overlay === 'routes')} Routes`, action: 'ov-routes' },
          { label: `${check(overlay === 'share')} Market share`, action: 'ov-share' },
          { label: `${check(overlay === 'lean')} Politics`, action: 'ov-lean' },
          { label: `${check(overlay === 'fresh')} Delivery times`, action: 'ov-fresh' },
          { label: 'National map', action: 'national' },
        ],
      },
      {
        title: 'Reports',
        items: () => [
          { label: 'Income statement', action: 'r-income' },
          { label: 'Balance sheet', action: 'r-balance' },
          { label: 'Circulation by town', action: 'r-towns' },
          { label: 'Routes', action: 'r-routes' },
          { label: 'Rivals', action: 'r-rivals' },
          { label: 'Advertisers', action: 'r-ads' },
          { label: 'Front page archive', action: 'archive' },
        ],
      },
      {
        title: 'Build',
        items: () => [
          { label: 'New delivery route', action: 'b-route' },
          { label: 'Printing plant', action: 'b-plant' },
          { label: 'Upgrade a press', action: 'b-press' },
          { label: 'Bureau', action: 'b-bureau' },
          { label: 'Broadcast and digital', action: 'b-hold' },
          { label: 'National edition', action: 'b-national', enabled: () => !!game && canEnterMarkets(game) },
        ],
      },
      {
        title: 'Actions',
        items: () => [
          { label: 'Prices', action: 'a-price' },
          { label: 'Newsroom', action: 'a-staff' },
          { label: 'Borrow and repay', action: 'a-loan' },
          { label: 'Shares', action: 'a-shares' },
          { label: 'Buy a rival', action: 'a-rival' },
          { label: 'Go to the next edition', action: 'a-next', hint: 'Space' },
        ],
      },
    ],
  });

  // ---- Dialogs ----
  function openDialog(d: Dialog): void {
    if (dialog) dialogs.push(dialog);
    dialog = d;
    if (d.menu) d.menu.keyboard = true;
  }
  function closeDialog(): void {
    dialog = dialogs.pop();
  }
  function listDialog(title: string, body: string[], items: MenuItem<string>[], onPick: (a: string) => void, w = 64): void {
    const all = [...items, { label: 'Close', action: '__close' }];
    const menu = new Menu<string>({ x: 0, y: 0, w: w - 4, items: all, theme: MENU_THEME, frame: false, cursor: '>' });
    openDialog({ title, body, menu, onPick, w });
  }
  function infoDialog(title: string, body: string[], w = 64): void {
    listDialog(title, body, [], () => {}, w);
  }

  function dialogBox(d: Dialog): { x: number; y: number; w: number; h: number; bodyLines: string[] } {
    const bodyLines = d.body.flatMap((l) => (l === '' ? [''] : wrapText(l, d.w - 4)));
    const h = 2 + bodyLines.length + (d.menu ? d.menu.items.length + 1 : 0) + (d.custom ? d.custom.h + 1 : 0) + 1;
    const x = Math.floor((W - d.w) / 2);
    const y = Math.max(1, Math.floor((H - h) / 2));
    return { x, y, w: d.w, h, bodyLines };
  }

  function updateDialog(): void {
    const d = dialog!;
    const box = dialogBox(d);
    if (d.menu) {
      d.menu.x = box.x + 1;
      d.menu.y = box.y + 1 + box.bodyLines.length + (d.custom ? d.custom.h + 1 : 0) + 1;
    }
    if (d.custom && d.custom.update() === true) {
      closeDialog();
      return;
    }
    if (g.pressed('pause')) {
      closeDialog();
      return;
    }
    const a = d.menu?.update(g);
    if (a !== undefined) {
      click();
      if (a === '__close') closeDialog();
      else d.onPick?.(a);
    }
  }

  function drawDialog(d: Dialog): void {
    const box = dialogBox(d);
    buf.rect(box.x + 1, box.y + 1, box.w, box.h, ' ', EGA.black, EGA.black);
    drawFrame(buf, box.x, box.y, box.w, box.h, { style: 'double', fg: EGA.black, fill: EGA.lgray });
    buf.rect(box.x + 1, box.y, box.w - 2, 1, ' ', EGA.white, EGA.blue);
    buf.text(box.x + Math.floor((box.w - d.title.length) / 2), box.y, d.title, EGA.white, EGA.blue);
    box.bodyLines.forEach((l, i) => buf.text(box.x + 2, box.y + 1 + i, l, l.startsWith('!') ? EGA.red : EGA.black, EGA.lgray));
    let y = box.y + 1 + box.bodyLines.length;
    if (d.custom) {
      d.custom.draw(buf, box.x + 2, y, box.w - 4);
      y += d.custom.h + 1;
    }
    d.menu?.draw(buf);
  }

  // ---- Map actions ----
  function doAction(a: string): void {
    if (!game) return;
    const G = game;
    switch (a) {
      case 'save':
        save();
        say('Game saved.');
        break;
      case 'speed0':
      case 'speed1':
      case 'speed2':
        speed = Number(a.slice(5));
        break;
      case 'mute':
        g.sound.muted = !g.sound.muted;
        break;
      case 'howto':
        howtoBack = mode;
        mode = 'howto';
        break;
      case 'retire':
        listDialog('Retire', [`Hand over ${G.paper} now and see what the press world makes of your career?`], [{ label: 'Retire now', action: 'yes' }], () => {
          closeDialog();
          endGame(G, 'retired');
          enterOver();
        });
        break;
      case 'title':
        save();
        toTitle();
        break;
      case 'zoom1':
        view.zoom = 1;
        clampView(view);
        break;
      case 'zoom2':
        zoomTo(selTown >= 0 ? selTown : G.home);
        break;
      case 'ov-routes':
      case 'ov-share':
      case 'ov-lean':
      case 'ov-fresh':
        overlay = a.slice(3) as Overlay;
        break;
      case 'national':
        nationalDialog();
        break;
      case 'r-income':
        incomeDialog();
        break;
      case 'r-balance':
        balanceDialog();
        break;
      case 'r-towns':
        townsDialog();
        break;
      case 'r-routes':
        routesDialog();
        break;
      case 'r-rivals':
        rivalsDialog();
        break;
      case 'r-ads':
        adsDialog();
        break;
      case 'archive':
        archiveScroll = 0;
        mode = 'archive';
        break;
      case 'b-route':
        routeStart();
        break;
      case 'b-plant':
        plantDialog();
        break;
      case 'b-press':
        pressDialog();
        break;
      case 'b-bureau':
        bureauDialog();
        break;
      case 'b-hold':
        holdingsDialog();
        break;
      case 'b-national':
        nationalDialog();
        break;
      case 'a-price':
        priceDialog();
        break;
      case 'a-staff':
        staffDialog();
        break;
      case 'a-loan':
        loanDialog();
        break;
      case 'a-shares':
        sharesDialog();
        break;
      case 'a-rival':
        buyRivalDialog();
        break;
      case 'a-next':
        rushing = true;
        break;
    }
  }

  function zoomTo(town: number): void {
    view.zoom = 2;
    view.ox = TOWNS[town]!.x - MAP_W / 4;
    view.oy = TOWNS[town]!.y - MAP_H / 4;
    clampView(view);
  }

  function ledgerLines(l: Ledger, weeks: number): string[] {
    const per = (v: number) => kmoney(v).padStart(10);
    const rows: [string, number][] = [
      ['Copy sales', l.cover],
      ['Display ads', l.ads],
      ['Classified ads', l.classified],
      ['Online ads', l.digitalAds],
      ['Subscriptions', l.subs],
      ['Broadcast', l.broadcast],
    ];
    const costs: [string, number][] = [
      ['Newsprint and ink', l.newsprint],
      ['Carriers', l.carriers],
      ['Newsroom wages', l.wages],
      ['Plants and presses', l.plants],
      ['Delivery routes', l.routes],
      ['Stations, web, markets', l.holdings],
      ['Interest', l.interest],
      ['Press crews, office', l.other],
    ];
    const out = [`Over ${weeks} weeks:`, ''];
    for (const [k, v] of rows) if (v) out.push(`  ${k.padEnd(26)}${per(v)}`);
    out.push(`  ${'INCOME'.padEnd(26)}${per(income(l))}`, '');
    for (const [k, v] of costs) if (v) out.push(`  ${k.padEnd(26)}${per(-v)}`);
    out.push(`  ${'EXPENSES'.padEnd(26)}${per(-expenses(l))}`, '', `  ${'PROFIT'.padEnd(26)}${per(income(l) - expenses(l))}`);
    return out;
  }

  function incomeDialog(): void {
    const G = game!;
    const thisYear = Math.round((G.year - Math.floor(G.year)) * 52);
    const useLast = thisYear < 8 && income(G.lastYear) > 0;
    infoDialog(`Income statement, ${useLast ? Math.floor(G.year) - 1 : `${Math.floor(G.year)} so far`}`, ledgerLines(useLast ? G.lastYear : G.yearLedger, useLast ? 52 : Math.max(1, thisYear)), 56);
  }

  function balanceDialog(): void {
    const G = game!;
    const v = valuation(G);
    infoDialog('Balance sheet', [
      `Cash                      ${money(G.cash).padStart(14)}`,
      `Debt                      ${money(-G.debt).padStart(14)}`,
      `Interest rate             ${`${(interestRate(G) * 100).toFixed(1)}%`.padStart(14)}`,
      `Credit limit              ${money(creditLimit(G)).padStart(14)}`,
      '',
      `Company value             ${money(v).padStart(14)}`,
      `You own                   ${`${Math.round(G.ownership * 100)}%`.padStart(14)}`,
      `Your net worth            ${money(netWorth(G)).padStart(14)}`,
      '',
      `Trust ${Math.round(G.trust)}   Golden Quills ${G.quills}   Errors ${G.errors}`,
    ], 52);
  }

  function townsDialog(): void {
    const G = game!;
    const rows = TOWNS.map((t, i) => ({ i, t, s: G.towns[i]! }))
      .sort((a, b) => b.s.readers + b.s.digital - (a.s.readers + a.s.digital))
      .map(({ i, t, s }) => `${t.name.padEnd(14)} ${num(townPop(t, G.year)).padStart(8)} ${num(s.readers).padStart(8)} ${num(s.digital).padStart(8)} ${`${Math.round(s.share * 100)}%`.padStart(5)} ${hourText(s.hour).padStart(9)}${s.bureau ? ' B' : ''}${G.plants.some((p) => p.town === i) ? ' P' : ''}`);
    infoDialog('Circulation by town', [`${'Town'.padEnd(14)} ${'People'.padStart(8)} ${'Print'.padStart(8)} ${'Online'.padStart(8)} ${'Share'.padStart(5)} ${'Arrives'.padStart(9)}`, ...rows, '', `National print ${num(G.national)}   National online ${num(G.nationalDigital)}`, 'B bureau, P printing plant'], 70);
  }

  function routesDialog(): void {
    const G = game!;
    if (!G.routes.length) {
      infoDialog('Routes', ['You have no delivery routes yet. Build one from Build > New delivery route.']);
      return;
    }
    listDialog(
      'Routes',
      ['Pick a route to add or remove vehicles, or close it.'],
      G.routes.map((r) => ({
        label: `${VEHICLES[r.vehicle].name} x${r.count}: ${TOWNS[r.plant]!.name} > ${r.stops.map((s) => TOWNS[s]!.name).join(', ')}`.slice(0, 58),
        action: String(r.id),
        hint: canUseVehicle(r.vehicle, G.year) ? '' : 'retired',
      })),
      (a) => routeDialog(Number(a)),
      72,
    );
  }

  function routeDialog(id: number): void {
    const G = game!;
    const r = G.routes.find((x) => x.id === id);
    if (!r) return;
    selRoute = id;
    const v = VEHICLES[r.vehicle];
    const plan = routePlan(r, G.year);
    const body = [
      `${v.name} x${r.count} from ${TOWNS[r.plant]!.name}. Carries ${num(v.capacity * r.count)} copies a morning; costs ${money(v.upkeep * r.count)} a week.`,
      '',
      ...r.stops.map((s, i) => `  ${TOWNS[s]!.name.padEnd(16)} arrives ${hourText(plan.arrive[i]! + 0.5)}   ${num(G.towns[s]!.readers)} readers`),
    ];
    closeDialog();
    listDialog(`Route ${id + 1}`, body, [
      { label: `Add a ${v.name.toLowerCase()}`, action: 'add', hint: money(v.cost), enabled: () => G.cash >= v.cost && canUseVehicle(r.vehicle, G.year) },
      { label: 'Remove one', action: 'remove', enabled: () => r.count > 1 },
      { label: 'Close this route', action: 'close' },
    ], (a) => {
      if (a === 'add') {
        G.cash -= v.cost;
        r.count++;
        ka();
      } else if (a === 'remove') {
        r.count--;
        G.cash += v.cost * 0.3;
      } else if (a === 'close') {
        G.routes = G.routes.filter((x) => x !== r);
        G.log.push({ year: G.year, kind: 'build', text: `Closed a route to ${r.stops.map((s) => TOWNS[s]!.name).join(', ')}.` });
        selRoute = -1;
        closeDialog();
        return;
      }
      closeDialog();
      routeDialog(id);
    }, 66);
  }

  function rivalsDialog(): void {
    const G = game!;
    infoDialog('Rival papers', [
      `${'Paper'.padEnd(30)} ${'Home'.padEnd(13)} ${'Readers'.padStart(8)}`,
      ...G.rivals.map((r) => `${r.name.slice(0, 30).padEnd(30)} ${TOWNS[r.home]!.name.padEnd(13)} ${(r.owned ? 'yours' : r.alive ? num(r.readers) : 'closed').padStart(8)}`),
      '',
      'Radio, TV, cable and the web compete for readers too; you see them in how many people still buy any paper.',
    ], 64);
  }

  function adsDialog(): void {
    const G = game!;
    const sectors = ['store', 'bank', 'mill', 'rail', 'tonic', 'auto', 'realty', 'grocer', 'tech'] as const;
    const y = G.year;
    const lines: string[] = [];
    for (const s of sectors) {
      const a = G.advertisers.find((x) => x.sector === s);
      const status2 = a && a.pulledUntil > y ? `boycott until ${Math.ceil(a.pulledUntil)}` : a && a.happyUntil > y ? 'buying extra space' : 'advertising';
      lines.push(`  ${advName(s, y).padEnd(28)} ${status2}`);
    }
    infoDialog('Advertisers', ['Big advertisers and how they feel about you:', '', ...lines], 62);
  }

  function advName(s: string, y: number): string {
    const map: Record<string, [number, string][]> = {
      store: [[1890, "Odell's Dry Goods"], [1946, "Odell's Department Store"], [1995, 'Odell Outlet']],
      bank: [[1890, 'First Verdance Bank'], [1985, 'First Verdance Savings'], [2005, 'FirstVerd']],
      mill: [[1890, 'Harrow Woolen Mills'], [1960, 'Harrow Textiles'], [1990, 'Tamber Chemical']],
      rail: [[1890, 'Verdance & Western']],
      tonic: [[1890, "Dr. Fairweather's Tonic"]],
      auto: [[1912, 'Kessler Motors']],
      realty: [[1948, 'Sunvale Homes']],
      grocer: [[1925, 'Pennywise Grocers']],
      tech: [[2005, 'Glimmer']],
    };
    let n = map[s]![0]![1];
    for (const [yy, v] of map[s]!) if (y >= yy) n = v;
    return y < map[s]![0]![0] ? `(${n}, from ${map[s]![0]![0]})` : n;
  }

  function routeStart(): void {
    const G = game!;
    const go = (plant: number) => {
      const vs = (Object.keys(VEHICLES) as VehicleId[]).filter((v) => canUseVehicle(v, G.year));
      listDialog(
        'New delivery route',
        [`From the plant in ${TOWNS[plant]!.name}. Papers leave at 3 AM and should be on doorsteps by 7. Pick a vehicle, then click towns on the map in order.`],
        vs.map((v) => {
          const d = VEHICLES[v];
          return { label: `${d.name.padEnd(16)} ${String(d.mph).padStart(2)} mph  ${num(d.capacity).padStart(6)} copies`, action: v, hint: money(d.cost), enabled: () => G.cash >= d.cost };
        }),
        (a) => {
          dialogs.length = 0;
          dialog = undefined;
          building = { plant, vehicle: a as VehicleId, stops: [] };
          say('Click towns to add stops in order. Enter builds, Backspace removes the last stop, Esc cancels.');
        },
        66,
      );
    };
    if (G.plants.length === 1) go(G.plants[0]!.town);
    else listDialog('New delivery route', ['Which printing plant does the route start from?'], G.plants.map((p) => ({ label: TOWNS[p.town]!.name, action: String(p.town), hint: PRESSES[p.press].name })), (a) => go(Number(a)));
  }

  function buildCandidates(): number[] {
    if (!building || !game) return [];
    const reach = reachable(building.plant, building.vehicle, game.year);
    return reach.filter((t) => !building!.stops.includes(t));
  }

  function finishRoute(): void {
    const G = game!;
    if (!building) return;
    if (!building.stops.length) {
      building = undefined;
      return;
    }
    const r = addRoute(G, building.plant, building.vehicle, building.stops);
    if (r) {
      ka();
      say(`Route ${r.id + 1} is running.`);
      selRoute = r.id;
    } else say('Not enough cash for the vehicle.');
    building = undefined;
  }

  function plantDialog(): void {
    const G = game!;
    const press = PRESS_ORDER.filter((p) => PRESSES[p].from <= G.year)[0] ?? 'flatbed';
    const cost = PLANT_COST + PRESSES[press].cost;
    const towns = TOWNS.map((_, i) => i).filter((i) => !G.plants.some((p) => p.town === i)).sort((a, b) => townPop(TOWNS[b]!, G.year) - townPop(TOWNS[a]!, G.year));
    listDialog(
      'Build a printing plant',
      [`A plant with a ${PRESSES[press].name.toLowerCase()} costs ${money(cost)}. Its town gets papers by carrier at dawn, and routes can start from it.`, ...G.plants.map((p) => `  Plant: ${TOWNS[p.town]!.name}, ${PRESSES[p.press].name}`)],
      [
        ...towns.slice(0, 12).map((t) => ({ label: `${TOWNS[t]!.name.padEnd(16)} ${num(townPop(TOWNS[t]!, G.year)).padStart(8)} people`, action: String(t), enabled: () => G.cash >= cost })),
        ...(G.plants.length > 1 ? [{ label: 'Close a plant...', action: 'close' }] : []),
      ],
      (a) => {
        if (a === 'close') {
          closeDialog();
          listDialog('Close a plant', ['Its routes close too. You get a quarter of the press back.'], G.plants.map((p) => ({ label: TOWNS[p.town]!.name, action: String(p.town), enabled: () => p.town !== G.home })), (b) => {
            closePlant(G, Number(b));
            closeDialog();
          });
          return;
        }
        if (buildPlant(G, Number(a), press)) {
          ka();
          say(`Plant opens in ${TOWNS[Number(a)]!.name}.`);
          closeDialog();
        }
      },
      60,
    );
  }

  function pressDialog(): void {
    const G = game!;
    const items: MenuItem<string>[] = [];
    for (const p of G.plants) {
      const next = PRESS_ORDER.slice(PRESS_ORDER.indexOf(p.press) + 1).filter((x) => PRESSES[x].from <= G.year);
      for (const n of next) {
        const c = upgradeCost(G, p.town, n);
        items.push({ label: `${TOWNS[p.town]!.name}: ${PRESSES[n].name} (${num(PRESSES[n].capacity)} copies)`, action: `${p.town}|${n}`, hint: money(c), enabled: () => G.cash >= c });
      }
    }
    listDialog('Upgrade a press', [...G.plants.map((p) => `${TOWNS[p.town]!.name}: ${PRESSES[p.press].name}, ${num(PRESSES[p.press].capacity)} copies a morning`), '', ...(items.length ? [] : ['No better press is available yet.'])], items, (a) => {
      const [t, n] = a.split('|');
      if (upgradePress(G, Number(t), n as never)) {
        ka();
        closeDialog();
      }
    }, 64);
  }

  function bureauDialog(): void {
    const G = game!;
    const towns = TOWNS.map((_, i) => i).filter((i) => i !== G.home && !G.towns[i]!.bureau).sort((a, b) => G.towns[b]!.readers - G.towns[a]!.readers);
    listDialog('Open a bureau', [`A reporter living in town: local stories, local readers (+22% appeal there). ${money(BUREAU_COST)} to open, then a wage.`], towns.slice(0, 12).map((t) => ({ label: `${TOWNS[t]!.name.padEnd(16)} ${num(G.towns[t]!.readers).padStart(7)} readers`, action: String(t), enabled: () => G.cash >= BUREAU_COST })), (a) => {
      if (openBureau(G, Number(a))) {
        ka();
        closeDialog();
      }
    }, 60);
  }

  function holdingsDialog(): void {
    const G = game!;
    listDialog(
      'Broadcast and digital',
      ['Stations and products. Each costs money up front and every week.'],
      HOLDING_ORDER.map((id) => {
        const h = HOLDINGS[id];
        const have = !!G.holdings[id];
        const soon = G.year < h.from;
        return {
          label: `${have ? '*' : ' '} ${h.name}${soon ? ` (from ${h.from})` : ''}`,
          action: id,
          hint: have ? 'sell' : money(h.cost),
          enabled: () => have || (!soon && G.cash >= h.cost && (!h.needs || !!G.holdings[h.needs])),
        };
      }),
      (a) => {
        const id = a as keyof typeof HOLDINGS;
        const h = HOLDINGS[id];
        closeDialog();
        if (G.holdings[id]) {
          listDialog(`Sell ${h.name}?`, [`You get ${money(h.cost * 0.5)} back.`], [{ label: 'Sell', action: 'y' }], () => {
            sellHolding(G, id);
            closeDialog();
            holdingsDialog();
          });
        } else {
          listDialog(h.name, [h.blurb, '', `Costs ${money(h.cost)}, then ${money(h.upkeep)} a week.`], [{ label: 'Buy it', action: 'y', enabled: () => G.cash >= h.cost }], () => {
            if (buyHolding(G, id)) ka();
            closeDialog();
            holdingsDialog();
          });
        }
      },
      60,
    );
  }

  function nationalDialog(): void {
    const G = game!;
    const can = canEnterMarkets(G);
    openDialog({
      title: 'The nation',
      body: [
        can ? `A national edition: ${money(MARKET_ENTRY)} to enter a market, then a bureau and distribution each week. ${G.holdings.satellite ? 'Satellite printing makes your pages fresh everywhere.' : 'Without satellite printing (from 1982) the edition arrives late and sells poorly.'}` : 'Become a statewide paper (from 1925) to launch a national edition.',
      ],
      w: 76,
      custom: {
        h: 34,
        update: () => false,
        draw: (b, x, y) => drawNational(b, x, y),
      },
      menu: new Menu<string>({
        x: 0,
        y: 0,
        w: 70,
        frame: false,
        theme: MENU_THEME,
        items: [
          ...MARKETS.map((m, i) => ({ label: `${G.markets[i] ? '*' : ' '} ${m.name}`, action: String(i), hint: G.markets[i] ? 'entered' : money(MARKET_ENTRY), enabled: () => can && !G.markets[i] && G.cash >= MARKET_ENTRY })),
          { label: 'Close', action: '__close' },
        ],
      }),
      onPick: (a) => {
        if (enterMarket(G, Number(a))) ka();
      },
    });
  }

  const NATION = [
    '            ___________________________________________________',
    '        ___/                                                   \\__',
    '   ____/                                                          |',
    '  /                                                               /',
    ' |                                                               |',
    ' |                                                               \\_',
    ' /                                                                 |',
    '|                                                                 /',
    '|                                                                |',
    ' \\                                                               |',
    '  |                                                              /',
    '  |                                                    ____     |',
    '   \\                                                  /    \\___/',
    '    \\_____                           ______         _/',
    '          \\_________________________/      \\_______/',
  ];

  function drawNational(b: CellBuffer, x: number, y: number): void {
    const G = game!;
    for (let r = 0; r < 30; r++) b.rect(x, y + r, 70, 1, ' ', EGA.blue, EGA.blue);
    NATION.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) {
        const c = row[i]!;
        b.set(x + 2 + i, y + 2 + r * 2, c === ' ' ? ' ' : c, EGA.black, EGA.green);
        b.set(x + 2 + i, y + 3 + r * 2, ' ', EGA.black, EGA.green);
      }
    });
    // Fill the land between the coast lines.
    for (let r = 2; r < 31; r++) {
      let inside = false;
      for (let i = 0; i < 70; i++) {
        const idx = b.index(x + i, y + r);
        if (idx < 0) continue;
        const ch = String.fromCodePoint(b.glyph[idx]!);
        if (ch === '|' || ch === '/' || ch === '\\') inside = !inside;
        if (!inside && ch === ' ' && b.bg[idx] === EGA.green) b.bg[idx] = EGA.blue;
      }
    }
    MARKETS.forEach((m, i) => {
      const on = G.markets[i];
      b.text(x + m.x + 2, y + m.y + 2, `[${on ? '*' : ' '}] ${m.name}`, on ? EGA.yellow : EGA.white, on ? EGA.red : EGA.black);
    });
    b.text(x + 50, y + 22, '[H] Verdance', EGA.white, EGA.red);
    b.text(x + 2, y + 32, `National readers: print ${num(G.national)}, online ${num(G.nationalDigital)}`, EGA.black, EGA.lgray);
  }

  function priceDialog(): void {
    const G = game!;
    let row = 0;
    const rows = () => [
      { label: 'Cover price', get: () => cents(G.price), fair: cents(fairPrice(G.year)), dec: () => (G.price = Math.max(0.05, Math.round((G.price - 0.05) * 100) / 100)), inc: () => (G.price = Math.round((G.price + 0.05) * 100) / 100) },
      { label: 'Ad rate per 1000', get: () => money(G.adRate), fair: money(fairAdRate(G.year)), dec: () => (G.adRate = Math.max(100, G.adRate - 100)), inc: () => (G.adRate += 100) },
      ...(G.holdings.paywall ? [{ label: 'Online, per month', get: () => `$${G.subPrice}`, fair: `$${Math.round(fairSub(G.year))}`, dec: () => (G.subPrice = Math.max(1, G.subPrice - 1)), inc: () => (G.subPrice += 1) }] : []),
    ];
    let proj = project(G);
    openDialog({
      title: 'Prices',
      body: ['Left and right change a price; up and down pick a line. Enter when done.'],
      w: 60,
      custom: {
        h: 8,
        update: () => {
          const rs = rows();
          if (g.pressed('up')) row = (row + rs.length - 1) % rs.length;
          if (g.pressed('down')) row = (row + 1) % rs.length;
          let changed = false;
          if (g.pressed('left')) {
            rs[row]!.dec();
            changed = true;
          }
          if (g.pressed('right')) {
            rs[row]!.inc();
            changed = true;
          }
          if (changed) {
            click();
            proj = project(G);
          }
          return g.pressed('fire');
        },
        draw: (b, x, y) => {
          rows().forEach((r, i) => {
            const sel = i === row;
            b.text(x, y + i, `${sel ? '>' : ' '} ${r.label.padEnd(20)} < ${r.get().padStart(8)} >   fair ${r.fair}`, sel ? EGA.blue : EGA.black, EGA.lgray);
          });
          b.text(x, y + 5, `Readers in a few months: ${num(proj.readers)}`, EGA.black, EGA.lgray);
          b.text(x, y + 6, `Weekly profit then:      ${money(proj.profit)}`, proj.profit < 0 ? EGA.red : EGA.black, EGA.lgray);
        },
      },
    });
  }

  /** Simulate a copy of the game a few months ahead with the current prices. */
  function project(G: Game): { readers: number; profit: number } {
    const c = loadGame(saveGame(G))!;
    c.inbox = [];
    for (let i = 0; i < 10; i++) simulateWeek(c);
    return { readers: printTotal(c) + digitalTotal(c) + c.national, profit: income(c.week) - expenses(c.week) };
  }

  function staffDialog(): void {
    const G = game!;
    let row = 0;
    openDialog({
      title: 'Newsroom',
      body: ['More reporters: more tips on the desk, stronger coverage everywhere. A fact-check desk warns you about shaky stories.'],
      w: 62,
      custom: {
        h: 6,
        update: () => {
          if (g.pressed('up') || g.pressed('down')) row = 1 - row;
          if (g.pressed('left')) {
            if (row === 0) G.reporters = Math.max(1, G.reporters - 1);
            else G.factCheck = Math.max(0, G.factCheck - 1);
            click();
          }
          if (g.pressed('right')) {
            if (row === 0) G.reporters = Math.min(60, G.reporters + 1);
            else G.factCheck = Math.min(2, G.factCheck + 1);
            click();
          }
          return g.pressed('fire');
        },
        draw: (b, x, y) => {
          b.text(x, y, `${row === 0 ? '>' : ' '} Reporters        < ${String(G.reporters).padStart(3)} >   needed ${reportersNeeded(G)}`, row === 0 ? EGA.blue : EGA.black, EGA.lgray);
          b.text(x, y + 1, `${row === 1 ? '>' : ' '} Fact-check desk  < ${['none', 'one checker', 'full desk'][G.factCheck]!.padStart(11)} >`, row === 1 ? EGA.blue : EGA.black, EGA.lgray);
          b.text(x, y + 3, `Weekly wages: ${money(G.reporters * wageOf(G) + G.factCheck * wageOf(G) * 1.2)}`, EGA.black, EGA.lgray);
          b.text(x, y + 4, 'Enter when done.', EGA.dgray, EGA.lgray);
        },
      },
    });
  }

  function wageOf(G: Game): number {
    return G.week.wages > 0 ? (G.week.wages - G.factCheck * 0) / Math.max(1, G.reporters + G.factCheck * 1.2 + G.towns.filter((t) => t.bureau).length * 0.6) : 500;
  }

  function loanDialog(): void {
    const G = game!;
    const step = Math.max(10000, Math.round(creditLimit(G) / 10 / 10000) * 10000);
    listDialog('Borrow and repay', [`Debt ${money(G.debt)} at ${(interestRate(G) * 100).toFixed(1)}%. Credit limit ${money(creditLimit(G))}.`], [
      { label: `Borrow ${money(step)}`, action: 'b', enabled: () => G.debt + step <= creditLimit(G) },
      { label: `Repay ${money(Math.min(step, G.debt))}`, action: 'r', enabled: () => G.debt > 0 && G.cash > 0 },
    ], (a) => {
      if (a === 'b') borrow(G, step);
      else repay(G, step);
      click();
      closeDialog();
      loanDialog();
    }, 56);
  }

  function sharesDialog(): void {
    const G = game!;
    const p = shareBlockPrice(G);
    listDialog('Shares', [`You own ${Math.round(G.ownership * 100)}% of the company. Investors pay about ${money(p * 0.9)} for a tenth of it. Below half, the board can demand cuts; below a third, it can remove you.`], [
      { label: 'Sell 10% to investors', action: 's', hint: money(p * 0.9), enabled: () => G.ownership > 0.15 },
      { label: 'Buy back 10%', action: 'b', hint: money(p * 1.1), enabled: () => G.ownership < 1 && G.cash >= p * 1.1 },
    ], (a) => {
      if (a === 's') sellShares(G);
      else buyShares(G);
      ka();
      closeDialog();
      sharesDialog();
    }, 60);
  }

  function buyRivalDialog(): void {
    const G = game!;
    const alive = G.rivals.map((r, i) => ({ r, i })).filter(({ r }) => r.alive && !r.owned);
    listDialog('Buy a rival', ['Its readers become yours; its old name keeps printing. Some readers mind a one-paper town.'], alive.map(({ r, i }) => ({ label: `${r.name.slice(0, 34).padEnd(34)} ${num(r.readers).padStart(7)}`, action: String(i), hint: money(rivalPrice(G, r)), enabled: () => G.cash >= rivalPrice(G, r) })), (a) => {
      if (buyRival(G, Number(a))) {
        ka();
        closeDialog();
      }
    }, 66);
  }

  // ---- Flow between screens ----
  function toTitle(): void {
    mode = 'title';
    modeTime = 0;
    game = undefined;
    dialog = undefined;
    dialogs.length = 0;
    building = undefined;
    tMenu = titleMenu();
  }

  function enterOver(): void {
    if (!game) return;
    verdictCache = verdict(game);
    mode = 'over';
    modeTime = 0;
    try {
      store.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    g.jingle([392, 523, 659, 784, 659, 784, 1047], { step: 0.14, wave: 'triangle', volume: 0.25 });
  }

  function sendToPress(): void {
    const G = game!;
    const c: Choice = { folds: [], hold: [] };
    for (const [key, p] of picks) {
      if (p.slot === 'lead') c.lead = { key, head: p.head };
      else if (p.slot === 'fold') c.folds.push({ key, head: p.head });
      else if (p.slot === 'hold') c.hold.push(key);
    }
    publish(G, c);
    g.jingle([196, 0, 196, 0, 196, 247], { step: 0.07, wave: 'square', volume: 0.15 });
    mode = 'report';
    modeTime = 0;
    reportProj = project(G);
  }

  // ---- Desk ----
  const deskItems = () => game?.desk ?? [];
  const pickOf = (key: number): DeskPick => picks.get(key) ?? { slot: 'spike', head: 0 };
  function setSlot(key: number, slot: Slot): void {
    const p = { ...pickOf(key) };
    if (slot === 'lead') {
      for (const [k, q] of picks) if (q.slot === 'lead' && k !== key) picks.set(k, { ...q, slot: foldCount(key) < 2 ? 'fold' : 'spike' });
    }
    if (slot === 'fold' && foldCount(key) >= 2) {
      // Bump the oldest fold to make room.
      for (const [k, q] of picks) if (q.slot === 'fold' && k !== key) {
        picks.set(k, { ...q, slot: 'spike' });
        break;
      }
    }
    p.slot = slot;
    picks.set(key, p);
    typewriter();
  }
  function foldCount(except: number): number {
    let n = 0;
    for (const [k, q] of picks) if (q.slot === 'fold' && k !== except) n++;
    return n;
  }
  /** Rows of each desk item on screen, for mouse picks. */
  let deskRows: { key: number; y0: number; y1: number }[] = [];

  function updateDesk(): void {
    const G = game!;
    if (popup) {
      if ((g.pressed('fire') || g.pressed('space') || g.pressed('pause') || g.pointer.pressed) && modeTime > 0.25) {
        popup = undefined;
        modeTime = 0;
      }
      return;
    }
    const li = G.inbox.findIndex((m) => m.kind === 'lesson');
    if (li >= 0) {
      popup = G.inbox.splice(li, 1)[0];
      modeTime = 0;
      return;
    }
    const items = deskItems();
    if (!items.length) return;
    if (g.pressed('up')) {
      deskSel = (deskSel + items.length - 1) % items.length;
      typewriter();
    }
    if (g.pressed('down') || g.pressed('tab')) {
      deskSel = (deskSel + 1) % items.length;
      typewriter();
    }
    for (let i = 0; i < Math.min(8, items.length); i++) if (g.pressed(`Digit${i + 1}`)) deskSel = i;
    const it = items[deskSel]!;
    const p = pickOf(it.key);
    if (g.pressed('left')) {
      picks.set(it.key, { ...p, head: (p.head + it.heads.length - 1) % it.heads.length });
      if (p.slot === 'spike') setSlot(it.key, 'fold');
      typewriter();
    }
    if (g.pressed('right')) {
      picks.set(it.key, { ...p, head: (p.head + 1) % it.heads.length });
      if (p.slot === 'spike') setSlot(it.key, 'fold');
      typewriter();
    }
    if (g.pressed('KeyL')) setSlot(it.key, 'lead');
    if (g.pressed('KeyF')) setSlot(it.key, 'fold');
    if (g.pressed('KeyH')) setSlot(it.key, it.held ? 'spike' : 'hold');
    if (g.pressed('KeyX')) setSlot(it.key, 'spike');
    if (g.pressed('KeyC')) checkSelected(it.key);
    // Mouse: click an item to select it; click its tag to cycle its slot; click a headline to use it.
    const pt = g.pointer;
    if (pt.pressed) {
      for (let i = 0; i < deskRows.length; i++) {
        const r = deskRows[i]!;
        if (pt.y >= r.y0 && pt.y < r.y1 && pt.x < 60) {
          deskSel = i;
          if (pt.x < 7) {
            const order: Slot[] = ['spike', 'lead', 'fold', 'hold'];
            setSlot(r.key, order[(order.indexOf(pickOf(r.key).slot) + 1) % order.length]!);
          }
        }
      }
      const hy = 36;
      if (pt.x >= 61 && pt.y >= hy && pt.y < hy + it.heads.length) {
        const k = Math.floor(pt.y - hy);
        picks.set(it.key, { ...pickOf(it.key), head: k });
        if (pickOf(it.key).slot === 'spike') setSlot(it.key, 'fold');
      }
      if (pt.y >= H - 3 && pt.y < H - 2 && pt.x >= W - 26) sendToPress();
      if (pt.y >= H - 3 && pt.y < H - 2 && pt.x >= W - 46 && pt.x < W - 28) checkSelected(it.key);
    }
    if (g.pressed('fire')) {
      if (![...picks.values()].some((q) => q.slot === 'lead')) say('Choose a lead story first (L).');
      else sendToPress();
    }
  }

  function checkSelected(key: number): void {
    const G = game!;
    const it = G.desk.find((d) => d.key === key);
    if (!it) return;
    if (!nextCheck(it)) say('Checked all the way down: nothing more to find.');
    else if (G.checksLeft <= 0) say('No checks left tonight. Hold it, run it carefully, or spike it.');
    else {
      checkItem(G, key);
      typewriter();
    }
  }

  function drawDesk(): void {
    const G = game!;
    g.clear(' ', EGA.lgray, EGA.black);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    const era = eraAt(G.year);
    buf.text(1, 0, `NIGHT DESK  ${deskDate(G)}  2:${(10 + Math.floor(modeTime / 4) % 50).toString().padStart(2, '0')} AM`, EGA.black, EGA.lgray);
    buf.text(W - G.paper.length - 2, 0, G.paper, EGA.red, EGA.lgray);
    buf.text(1, 1, `THE WIRE: ${era.desk}`.toUpperCase().slice(0, 58), EGA.yellow, EGA.black);
    const items = deskItems();
    let y = 3;
    deskRows = [];
    items.forEach((it, i) => {
      const def = storyOf(it);
      const p = pickOf(it.key);
      const sel = i === deskSel;
      let lines = wrapText(it.brief, 51);
      if (!sel && lines.length > 2) lines = [lines[0]!, `${lines[1]!.slice(0, 48)}...`];
      let extra: { text: string; fg: Color }[] = [];
      if (it.note) extra.push({ text: it.note, fg: it.note.startsWith('Scooped') ? EGA.lred : EGA.lcyan });
      for (const c of it.checks ?? []) extra.push({ text: c, fg: EGA.lgreen });
      const hint = headHint(G, it, p.head);
      if (def.adv || def.power) extra.push({ text: `Touches: ${def.adv ? advName(def.adv, G.year) : ''}${def.adv && def.power ? ', ' : ''}${def.power ? (def.power === 'mayor' ? 'the mayor' : def.power === 'chief' ? 'the police chief' : 'the governor') : ''}`, fg: EGA.lred });
      if (def.pay) extra.push({ text: `Paid placement: $${def.pay.toLocaleString('en-US')} if run favorably`, fg: EGA.yellow });
      if (!sel && extra.length > 1) extra = [{ text: extra.map((e) => e.text.replace(/^Touches: /, 'Touches ').replace(/^Paid placement: /, 'Pays ')).join(' / '), fg: extra[0]!.fg }];
      const h = 1 + lines.length + extra.length;
      if (y + h > H - 4) return;
      const bg = sel ? EGA.blue : EGA.black;
      buf.rect(0, y, 60, h, ' ', EGA.white, bg);
      const tag = { lead: ['LEAD ', EGA.white, EGA.red], fold: ['FOLD ', EGA.black, EGA.yellow], hold: ['HOLD ', EGA.black, EGA.lcyan], spike: [' --  ', EGA.dgray, EGA.black] }[p.slot] as [string, Color, Color];
      buf.text(1, y, tag[0], tag[1], tag[2]);
      const stars = '*'.repeat(def.weight);
      const srcCol = it.src === 'verified' || it.src === 'wire' ? EGA.lgreen : it.src === 'release' ? EGA.lgray : it.src === 'single' ? EGA.yellow : EGA.lred;
      buf.text(7, y, `${i + 1}. ${CAT_LABEL[def.cat]}`, EGA.white, bg);
      buf.text(22, y, SOURCE_NAME[it.src], srcCol, bg);
      buf.text(37, y, stars, EGA.yellow, bg);
      buf.text(43, y, TOWNS[it.town]!.name.slice(0, 16), EGA.lgray, bg);
      lines.forEach((l, k) => buf.text(7, y + 1 + k, l, sel ? EGA.white : EGA.lgray, bg));
      extra.forEach((e, k) => buf.text(7, y + 1 + lines.length + k, e.text.slice(0, 52), e.fg, bg));
      deskRows.push({ key: it.key, y0: y, y1: y + h });
      void hint;
      y += h + 1;
    });

    // Front page preview.
    const lead = [...picks.entries()].find(([, p]) => p.slot === 'lead');
    const folds = [...picks.entries()].filter(([, p]) => p.slot === 'fold');
    const head = (key: number, p: DeskPick) => items.find((x) => x.key === key)?.heads[p.head];
    drawFrontPage(buf, 61, 2, 58, 31, {
      paper: G.paper,
      dateline: `${TOWNS[G.home]!.name.toUpperCase()}, ${deskDate(G).toUpperCase()} - ${cents(G.price)}`,
      lead: lead ? head(lead[0], lead[1]) : undefined,
      folds: folds.map(([k, p]) => head(k, p)!).filter(Boolean),
      seed: G.turn * 7 + 3,
    });

    // Headline chooser for the selected item.
    const it = items[deskSel];
    if (it) {
      const p = pickOf(it.key);
      buf.text(61, 34, 'HEADLINE  (left/right or click)', EGA.yellow, EGA.black);
      it.heads.forEach((h, k) => {
        const on = k === p.head;
        buf.rect(61, 36 + k, 58, 1, ' ', EGA.white, on ? EGA.blue : EGA.black);
        buf.text(61, 36 + k, `${on ? '>' : ' '}${h.tone}`, toneColor(h.tone), on ? EGA.blue : EGA.black);
        buf.text(64, 36 + k, h.text.slice(0, 55), on ? EGA.white : EGA.lgray, on ? EGA.blue : EGA.black);
      });
      const hint = headHint(G, it, p.head);
      const arrows = (v: number, s: number) => (v > s * 2 ? '+++' : v > s ? '++' : v > 0.004 ? '+' : v < -s * 2 ? '---' : v < -s ? '--' : v < -0.004 ? '-' : '=');
      const hy = 37 + it.heads.length;
      buf.text(61, hy, `${TONE_NAME[it.heads[p.head]!.tone]}:`, toneColor(it.heads[p.head]!.tone), EGA.black);
      buf.text(76, hy, `Sales ${arrows(hint.sales, 0.1).padEnd(4)} Trust ${arrows(hint.trust, 1.5).padEnd(4)} Lean ${hint.slant < 0 ? '<< Reform' : hint.slant > 0 ? 'Order >>' : 'none'}`, EGA.lgray, EGA.black);
      if (hint.angers) buf.text(61, hy + 1, 'This headline will anger someone named above.', EGA.lred, EGA.black);
      else if (storyOf(it).adv) buf.text(61, hy + 1, 'This wording keeps the advertiser happy.', EGA.lgreen, EGA.black);
      if (hint.pays) buf.text(61, hy + 2, `Pays $${hint.pays.toLocaleString('en-US')}.`, EGA.yellow, EGA.black);
      let wy = hy + (hint.pays ? 3 : 2);
      const warn = (t: string) => buf.text(61, wy++, t.slice(0, 58), EGA.lmagenta, EGA.black);
      const met = G.met;
      if (met.headline && overclaims(it, p.head)) warn('Copy desk: this headline claims more than the story.');
      if (met.numbers && rawNumber(it, p.head)) warn('Copy desk: the number has no base.');
      if (storyOf(it).src === 'release' && !(it.checks?.length) && it.heads[p.head]!.tone !== 'S') warn('Copy desk: whose words are these? Check it.');
      const next = nextCheck(it);
      buf.text(61, wy + 1, next ? `C  check: ${next === 'Investigate' ? 'investigate the source' : next === 'Find' ? 'find other coverage' : 'trace the claim'}` : 'Checked all the way down.', next ? EGA.lgreen : EGA.dgray, EGA.black);
    }
    buf.rect(0, H - 2, W, 2, ' ', EGA.black, EGA.lgray);
    buf.text(1, H - 2, 'Up/Down story   Left/Right headline   L lead   F below the fold   H hold a night   X spike   C check', EGA.black, EGA.lgray);
    buf.text(1, H - 1, `Enter: send to press   Checks left ${G.checksLeft}   Trust ${Math.round(G.trust)}   Readers ${num(audience(G))}   Cash ${kmoney(G.cash)}`, EGA.black, EGA.lgray);
    const ready = [...picks.values()].some((q) => q.slot === 'lead');
    buf.text(W - 26, H - 3, '[ SEND TO PRESS  Enter ]', ready ? EGA.white : EGA.dgray, ready ? EGA.red : EGA.black);
    buf.text(W - 46, H - 3, `[ CHECK  C  (${G.checksLeft}) ]`, G.checksLeft > 0 ? EGA.black : EGA.dgray, G.checksLeft > 0 ? EGA.lgreen : EGA.black);
    if (popup) drawClipping(buf, W / 2, H / 2, 64, 'FROM THE COPY DESK', popup.title, popup.text, 'Enter');
  }

  function toneColor(t: Tone): Color {
    return t === 'S' ? EGA.lgreen : t === 'P' ? EGA.yellow : t === 'L' ? EGA.lred : t === 'R' ? EGA.lmagenta : EGA.lblue;
  }

  // ---- Report ----
  let priceRow = 0;
  function updateReport(): void {
    const G = game!;
    const rows = G.holdings.paywall ? 3 : 2;
    if (g.pressed('up')) priceRow = (priceRow + rows - 1) % rows;
    if (g.pressed('down')) priceRow = (priceRow + 1) % rows;
    let changed = 0;
    if (g.pressed('left')) changed = -1;
    if (g.pressed('right')) changed = 1;
    if (changed) {
      if (priceRow === 0) G.price = Math.max(0.05, Math.round((G.price + 0.05 * changed) * 100) / 100);
      else if (priceRow === 1) G.adRate = Math.max(100, G.adRate + 100 * changed);
      else G.subPrice = Math.max(1, G.subPrice + changed);
      click();
      reportProj = project(G);
    }
    if ((g.pressed('fire') || (g.pointer.pressed && g.pointer.y >= H - 3)) && modeTime > 0.3) {
      mode = 'map';
      modeTime = 0;
      if (!G.inbox.length) say('The presses roll. Space runs to the next edition.');
    }
  }

  function drawReport(): void {
    const G = game!;
    const r = G.reaction!;
    g.clear(' ', EGA.black, EGA.black);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, `THE MORNING AFTER   ${deskDate({ year: r.year, turn: G.turn })}`, EGA.black, EGA.lgray);
    buf.text(W - G.paper.length - 2, 0, G.paper, EGA.red, EGA.lgray);
    // Street sales.
    drawFrame(buf, 1, 2, 58, 12, { style: 'double', fg: EGA.lgray, title: 'ON THE STREET', titleFg: EGA.yellow });
    const diff = r.usual > 0 ? (r.sold - r.usual) / r.usual : 0;
    buf.text(4, 4, 'Copies sold', EGA.lgray);
    bigLetters(buf, 4, 5, num(r.sold), diff >= 0 ? EGA.lgreen : EGA.lred);
    buf.text(4, 11, `A usual morning: ${num(r.usual)}   (${diff >= 0 ? '+' : ''}${Math.round(diff * 100)}%)`, EGA.white);
    if (r.shares) buf.text(4, 12, `Shared ${num(r.shares)} times in the feeds.`, EGA.lcyan);
    // Trust.
    buf.text(4, 15, 'TRUST', EGA.yellow);
    drawBar(buf, 11, 15, 30, r.trustAfter / 100, { fill: '#', empty: '.', fg: r.trustAfter >= r.trustBefore ? EGA.lgreen : EGA.lred, emptyFg: EGA.dgray });
    buf.text(43, 15, `${Math.round(r.trustBefore)} -> ${Math.round(r.trustAfter)}`, EGA.white);
    buf.text(4, 16, `Lean ${G.lean < -0.15 ? 'Reform' : G.lean > 0.15 ? 'Order' : 'center'} (${G.lean.toFixed(2)})   Sensation ${Math.round(G.heat * 100)}%`, EGA.lgray);
    let y = 18;
    if (r.outcomes.length) {
      buf.text(4, y++, 'HOW IT TURNED OUT', EGA.yellow);
      for (const o2 of r.outcomes) for (const l of wrapText(o2, 54)) buf.text(4, y++, l, EGA.white);
      y++;
    }
    if (r.notes.length) {
      buf.text(4, y++, 'AROUND TOWN', EGA.yellow);
      for (const n of r.notes) for (const l of wrapText(n, 54)) if (y < 33) buf.text(4, y++, l, EGA.lgray);
    }
    // Letters to the editor, on paper.
    buf.rect(62, 2, 56, 30, ' ', PAPER.ink, PAPER.bg);
    buf.text(64, 3, 'LETTERS TO THE EDITOR', PAPER.ink, PAPER.bg);
    buf.rect(64, 4, 52, 1, '=', PAPER.ink, PAPER.bg);
    let ly = 6;
    for (const l of r.letters) {
      for (const w2 of wrapText(l, 50)) {
        if (ly < 31) buf.text(65, ly++, w2, PAPER.ink, PAPER.bg);
      }
      ly++;
    }
    if (!r.letters.length) buf.text(65, ly, 'The mailbag is quiet.', PAPER.faint, PAPER.bg);
    // Prices.
    drawFrame(buf, 1, 34, 117, 12, { style: 'double', fg: EGA.lgray, title: 'SET YOUR PRICES', titleFg: EGA.yellow });
    const rows: [string, string, string][] = [
      ['Cover price', cents(G.price), cents(fairPrice(G.year))],
      ['Ad rate per 1000 copies', money(G.adRate), money(fairAdRate(G.year))],
    ];
    if (G.holdings.paywall) rows.push(['Online subscription', `$${G.subPrice}/mo`, `$${Math.round(fairSub(G.year))}/mo`]);
    rows.forEach(([k, v, f], i) => {
      const sel = i === priceRow;
      buf.text(4, 36 + i * 2, `${sel ? '>' : ' '} ${k.padEnd(26)} <  ${v.padStart(9)}  >     the going rate: ${f}`, sel ? EGA.yellow : EGA.white);
    });
    if (reportProj) {
      buf.text(4, 43, `In a few months: ${num(reportProj.readers)} readers, ${money(reportProj.profit)} a week.`, reportProj.profit < 0 ? EGA.lred : EGA.lgreen);
    }
    buf.text(70, 43, 'Higher cover prices lose readers; higher ad rates lose advertisers.', EGA.dgray);
    buf.rect(0, H - 2, W, 2, ' ', EGA.black, EGA.lgray);
    buf.text(1, H - 2, 'Up/Down pick a price   Left/Right change it', EGA.black, EGA.lgray);
    buf.text(1, H - 1, 'Enter: run the business until the next edition', EGA.black, EGA.lgray);
  }

  // ---- Map ----
  function updateMap(dt: number): void {
    const G = game!;
    if (popup) {
      if ((g.pressed('fire') || g.pressed('space') || g.pressed('pause') || g.pointer.pressed) && modeTime > 0.25) {
        popup = undefined;
        modeTime = 0;
      }
      return;
    }
    if (G.offer && !dialog) {
      const off = G.offer;
      listDialog('A buyout offer', [`${off.buyer} offers ${money(off.price)} for ${G.paper}. Your share would be ${money(off.price * G.ownership)}. Selling ends your career here.`], [{ label: 'Sell the paper', action: 'y' }, { label: 'Turn it down', action: 'n' }], (a) => {
        closeDialog();
        answerOffer(G, a === 'y');
        if (G.over) enterOver();
      });
    }
    if (G.board && !dialog) {
      const b = G.board;
      listDialog('The board', [`Your outside investors demand you cut ${b.cut} reporters to lift profits.`, G.ownership < 0.35 ? '!They own enough to remove you if you refuse.' : 'You still own enough to refuse.'], [{ label: 'Make the cuts', action: 'y' }, { label: 'Refuse', action: 'n' }], (a) => {
        closeDialog();
        answerBoard(G, a === 'y');
        if (G.over) enterOver();
      });
    }
    if (dialog) {
      updateDialog();
      return;
    }
    const a = bar.update(g);
    if (a) {
      click();
      doAction(a);
      return;
    }
    if (bar.isOpen) return;
    if (G.inbox.length) {
      popup = G.inbox.shift();
      modeTime = 0;
      g.beep({ freq: 660, to: 880, duration: 0.08, volume: 0.15, wave: 'triangle' });
      return;
    }
    if (building) {
      updateBuilding();
    } else {
      if (g.pressed('pause')) {
        pause.show();
        return;
      }
      if (g.pressed('space')) rushing = !rushing;
      if (g.pressed('tab')) doAction(view.zoom === 1 ? 'zoom2' : 'zoom1');
      if (g.pressed('plus')) speed = Math.min(2, speed + 1);
      if (g.pressed('minus')) speed = Math.max(0, speed - 1);
      if (g.pressed('help')) doAction('howto');
      if (view.zoom === 2) {
        const sx = (g.down('right') ? 1 : 0) - (g.down('left') ? 1 : 0);
        const sy = (g.down('down') ? 1 : 0) - (g.down('up') ? 1 : 0);
        view.ox += sx * dt * 20;
        view.oy += sy * dt * 12;
        clampView(view);
      }
      const p = g.pointer;
      if (p.pressed && p.y >= MAP_Y && p.y < MAP_Y + MAP_H && p.x < MAP_X + MAP_W) {
        const t = townAt(p.x, p.y);
        selTown = t;
        selRoute = -1;
        if (t >= 0) click();
      }
      if (p.pressed && p.x >= PANEL_X && p.y >= 1 && p.y < 15) {
        // Click the minimap to look there.
        const wx = ((p.x - PANEL_X - 1) / 28) * 90;
        const wy = ((p.y - 1) / 14) * 47;
        view.zoom = 2;
        view.ox = wx - MAP_W / 4;
        view.oy = wy - MAP_H / 4;
        clampView(view);
      }
      if (selTown >= 0) {
        if (g.pressed('KeyZ')) zoomTo(selTown);
      }
    }
    // Time.
    const rate = rushing ? 60 : SPEEDS[speed]!.weeks;
    weekClock += dt * rate;
    let steps = 0;
    while (weekClock >= 1 && steps < 8) {
      weekClock -= 1;
      steps++;
      const due = stepWeek(G);
      if (G.over) {
        enterOver();
        return;
      }
      if (G.inbox.length) rushing = false;
      if (due) {
        weekClock = 0;
        rushing = false;
        nextEdition(G);
        picks = new Map();
        deskSel = 0;
        building = undefined;
        mode = 'desk';
        modeTime = 0;
        save();
        g.jingle([523, 0, 523, 659], { step: 0.08, wave: 'square', volume: 0.12 });
        return;
      }
    }
  }

  function townAt(x: number, y: number): number {
    const [wx, wy] = toWorld(view, x, y);
    let best = -1;
    let bd = 2.2 / view.zoom + 0.6;
    TOWNS.forEach((t, i) => {
      const d = Math.hypot((t.x - wx) * 1, (t.y - wy) * 1.6);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  function updateBuilding(): void {
    const b = building!;
    if (g.pressed('pause')) {
      building = undefined;
      say('Route cancelled.');
      return;
    }
    if (g.pressed('Backspace')) b.stops.pop();
    if (g.pressed('fire')) {
      finishRoute();
      return;
    }
    const p = g.pointer;
    if (p.pressed) {
      if (p.x >= PANEL_X && p.y >= H - 6 && p.y < H - 4) {
        finishRoute();
        return;
      }
      const t = townAt(p.x, p.y);
      if (t >= 0 && buildCandidates().includes(t)) {
        b.stops.push(t);
        typewriter();
      } else if (t >= 0 && b.stops.includes(t)) {
        b.stops = b.stops.filter((s) => s !== t);
      } else if (t >= 0) say(`${VEHICLES[b.vehicle].name}s cannot reach ${TOWNS[t]!.name} from ${TOWNS[b.plant]!.name}.`);
    }
  }

  function drawMapScreen(): void {
    const G = game!;
    g.clear(' ', EGA.white, EGA.black);
    drawMap(buf, G, view, {
      overlay,
      time: g.time,
      selectedTown: selTown,
      selectedRoute: selRoute,
      marks: building ? [building.plant, ...building.stops] : undefined,
      candidates: building ? buildCandidates() : undefined,
    });
    drawPanel();
    // Status line.
    buf.rect(0, H - 2, PANEL_X, 2, ' ', EGA.black, EGA.lgray);
    const msg = statusTime > 0 ? status : G.log.length ? G.log[G.log.length - 1]!.text : '';
    buf.text(1, H - 2, msg.slice(0, PANEL_X - 2), EGA.black, EGA.lgray);
    buf.text(1, H - 1, building ? 'Click towns to add stops   Enter build   Backspace undo   Esc cancel' : `Space ${rushing ? 'stop' : 'next edition'}   Tab zoom   +/- speed (${SPEEDS[speed]!.name})   Esc pause   G D R B A menus`, EGA.dgray, EGA.lgray);
    bar.draw(buf);
    if (popup) drawPopup(popup);
    if (dialog) drawDialog(dialog);
  }

  function drawPanel(): void {
    const G = game!;
    const x = PANEL_X;
    buf.rect(x, 1, PANEL_W, H - 1, ' ', EGA.black, EGA.lgray);
    for (let r = 1; r < H; r++) buf.set(x, r, '|', EGA.dgray, EGA.lgray);
    drawMinimap(buf, G, x + 1, 1, 28, 14, view);
    let y = 16;
    const line = (s: string, fg: Color = EGA.black) => {
      buf.text(x + 2, y++, s.slice(0, PANEL_W - 3), fg, EGA.lgray);
    };
    const era = eraAt(G.year);
    line(`${shortDate(G.year)}   ${era.name}`.slice(0, 27), EGA.blue);
    line(`Cash   ${kmoney(G.cash).padStart(12)}`, G.cash < 0 ? EGA.red : EGA.black);
    if (G.debt) line(`Debt   ${kmoney(-G.debt).padStart(12)}`, EGA.red);
    const wk = income(G.week) - expenses(G.week);
    line(`Week   ${kmoney(wk).padStart(12)}`, wk < 0 ? EGA.red : EGA.black);
    line(`Print  ${num(printTotal(G) + G.national).padStart(12)}`);
    if (G.holdings.website) line(`Online ${num(digitalTotal(G)).padStart(12)}`);
    buf.text(x + 2, y, 'Trust', EGA.black, EGA.lgray);
    drawBar(buf, x + 9, y, 14, G.trust / 100, { fill: '#', empty: '.', fg: G.trust > 60 ? EGA.green : G.trust > 35 ? EGA.brown : EGA.red, emptyFg: EGA.dgray, bg: EGA.lgray });
    buf.text(x + 24, y++, String(Math.round(G.trust)).padStart(3), EGA.black, EGA.lgray);
    line(`${SCALES[G.scale]}, ${G.reporters} reporters`);
    line(`Next edition: ${G.weeksLeft} weeks`, rushing ? EGA.red : EGA.dgray);
    y++;
    buf.rect(x + 1, y++, PANEL_W - 2, 1, '-', EGA.dgray, EGA.lgray);
    if (building) {
      const b = building;
      line(`NEW ${VEHICLES[b.vehicle].name.toUpperCase()} ROUTE`, EGA.blue);
      line(`From ${TOWNS[b.plant]!.name}`);
      const plan = routePlan({ plant: b.plant, vehicle: b.vehicle, stops: b.stops }, G.year);
      b.stops.forEach((s, i) => {
        const h = plan.arrive[i]! + 0.5;
        line(`${i + 1}. ${TOWNS[s]!.name.padEnd(14)} ${hourText(h)}`, freshness(h) >= 1 ? EGA.black : freshness(h) > 0.6 ? EGA.brown : EGA.red);
      });
      if (!b.stops.length) line('Click a green town.', EGA.dgray);
      y = Math.max(y + 1, H - 9);
      line(`Vehicle ${money(routeCost(b.vehicle, 1))}`);
      line(`Upkeep ${money(VEHICLES[b.vehicle].upkeep)}/week`);
      buf.text(x + 2, H - 6, '[ BUILD ROUTE  Enter ]', EGA.white, b.stops.length ? EGA.red : EGA.dgray);
      return;
    }
    if (selTown >= 0) {
      const t = TOWNS[selTown]!;
      const s = G.towns[selTown]!;
      line(t.name.toUpperCase(), EGA.blue);
      line(t.note.slice(0, 27), EGA.dgray);
      line(`People    ${num(townPop(t, G.year)).padStart(10)}`);
      line(`Print     ${num(s.readers).padStart(10)}`);
      if (G.holdings.website) line(`Online    ${num(s.digital).padStart(10)}`);
      line(`Share     ${`${Math.round(s.share * 100)}%`.padStart(10)}`);
      line(`Arrives   ${hourText(s.hour).padStart(10)}`, Number.isFinite(s.hour) && s.hour > 7 ? EGA.red : EGA.black);
      line(`Leans     ${(t.lean < -0.2 ? 'Reform' : t.lean > 0.2 ? 'Order' : 'center').padStart(10)}`);
      const top = CATS.map((c, i) => ({ c, v: t.likes[i]! })).sort((a, b) => b.v - a.v).slice(0, 3).map((x2) => CAT_LABEL[x2.c]);
      line(`Likes ${top.join(', ')}`);
      const rivals = G.rivals.filter((r) => r.alive && !r.owned && Math.hypot(TOWNS[r.home]!.x - t.x, TOWNS[r.home]!.y - t.y) < r.reach);
      if (rivals.length) line(`Rivals: ${rivals.map((r) => r.name.replace(/^The /, '')).join(', ')}`.slice(0, 27), EGA.red);
      if (s.bureau) line('Your bureau is here.', EGA.green);
      if (G.plants.some((p) => p.town === selTown)) line(`Plant: ${PRESSES[G.plants.find((p) => p.town === selTown)!.press].name}`, EGA.green);
      y++;
      line('Z zoom in', EGA.dgray);
      return;
    }
    line('YOUR ROUTES', EGA.blue);
    if (!G.routes.length) line('None yet: Build > New route.', EGA.dgray);
    for (const r of G.routes.slice(0, 12)) {
      const col = ROUTE_COLORS[r.color % ROUTE_COLORS.length]!;
      buf.set(x + 2, y, VEHICLES[r.vehicle].glyph, EGA.white, col);
      buf.text(x + 4, y++, `${r.stops.map((s) => TOWNS[s]!.name.slice(0, 6)).join(',')}`.slice(0, 25), canUseVehicle(r.vehicle, G.year) ? EGA.black : EGA.red, EGA.lgray);
    }
    y++;
    line('Click a town for details.', EGA.dgray);
  }

  function drawPopup(p: NonNullable<typeof popup>): void {
    const G = game!;
    const mast = p.kind === 'lesson' ? 'FROM THE COPY DESK' : p.kind === 'era' ? 'A NEW ERA' : p.kind === 'trade' ? 'THE PRESS & PRINT TRADE GAZETTE' : p.kind === 'award' ? 'STATE PRESS CLUB' : p.kind === 'scale' ? G.paper.toUpperCase() : p.kind === 'warn' ? 'FROM YOUR ACCOUNTANT' : 'THE VERDANCE WIRE';
    drawClipping(buf, MAP_W / 2, H / 2, 64, mast, p.title, p.text, `${shortDate(G.year)}   Enter`);
  }

  // ---- The end ----
  function drawOver(): void {
    const G = game!;
    const v = verdictCache!;
    g.clear(' ', EGA.white, EGA.black);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, `THE FINAL EDITION   ${editionDate(G.year)}`, EGA.black, EGA.lgray);
    const head = G.over === 'bankrupt' ? `${G.paper} closes its doors` : G.over === 'sold' ? `${G.paper} sold; publisher steps down` : G.over === 'ousted' ? 'Board ousts publisher' : `Publisher retires after ${Math.round(G.year - G.start)} years`;
    drawFrontPage(buf, 2, 2, 62, 30, { paper: G.paper, dateline: `${TOWNS[G.home]!.name.toUpperCase()}, ${editionDate(G.year).toUpperCase()} - FINAL EDITION`, lead: { text: head, tone: 'S' }, folds: [{ text: `History calls it ${v.character}`, tone: 'S' }, { text: `Next stop: ${v.title}`, tone: 'P' }], seed: 99 });
    let y = 34;
    for (const l of v.lines) buf.text(3, y++, l, EGA.white);
    y++;
    const stat = (k: string, val: number) => {
      buf.text(3, y, k.padEnd(14), EGA.lgray);
      drawBar(buf, 17, y, 30, val / 100, { fill: '#', empty: '.', fg: EGA.yellow, emptyFg: EGA.dgray });
      buf.text(49, y++, String(val).padStart(3), EGA.white);
    };
    stat('Fortune', v.wealth);
    stat('Reach', v.reach);
    stat('Trust', v.trust);
    stat('Independence', v.independence);
    buf.text(3, y + 1, `Net worth ${money(v.worth)}   Golden Quills ${G.quills}   Errors ${G.errors}   Score ${v.score}`, EGA.lcyan);
    // The ladder of jobs.
    drawFrame(buf, 70, 2, 46, RANKS.length + 4, { style: 'double', fg: EGA.lgray, title: 'THE PRESS WORLD OFFERS YOU', titleFg: EGA.yellow });
    for (let i = RANKS.length - 1; i >= 0; i--) {
      const yy = 3 + (RANKS.length - 1 - i);
      const on = i === v.rank;
      const blink = on && Math.floor(modeTime * 2.5) % 2 === 0;
      buf.text(72, yy + 1, `${on ? '>> ' : '   '}${RANKS[i]}`.padEnd(42), on ? (blink ? EGA.yellow : EGA.white) : EGA.dgray, on ? EGA.red : EGA.black);
    }
    buf.text(70, 24, 'R  watch the replay', EGA.white);
    buf.text(70, 25, 'F  front page archive', EGA.white);
    buf.text(70, 26, 'L  lessons from the desk', EGA.white);
    buf.text(70, 27, 'Enter  title screen', EGA.white);
  }

  function updateOver(): void {
    if (modeTime < 0.8) return;
    if (g.pressed('KeyR')) {
      mode = 'replay';
      replayAt = 0;
      replayPlay = true;
      modeTime = 0;
    } else if (g.pressed('KeyF')) {
      archiveScroll = 0;
      mode = 'archive';
    } else if (g.pressed('KeyL')) {
      mode = 'lessons';
      modeTime = 0;
    } else if (g.pressed('fire')) toTitle();
  }

  function updateReplay(dt: number): void {
    const G = game!;
    const n = G.history.length;
    if (g.pressed('space')) replayPlay = !replayPlay;
    if (g.pressed('left')) replayAt = Math.max(0, Math.floor(replayAt) - 1);
    if (g.pressed('right')) replayAt = Math.min(n - 1, Math.floor(replayAt) + 1);
    if (replayPlay) replayAt = Math.min(n - 1, replayAt + dt * 1.6);
    if (g.pressed('pause') || g.pressed('fire')) mode = G.over ? 'over' : 'map';
  }

  function drawReplay(): void {
    const G = game!;
    const n = G.history.length;
    const i = Math.min(n - 1, Math.floor(replayAt));
    const s = G.history[i]!;
    g.clear(' ', EGA.white, EGA.black);
    drawReplayMap(buf, s, { zoom: 1, ox: 0, oy: 0 }, g.time);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, `THE LIFE OF ${G.paper.toUpperCase()}`, EGA.black, EGA.lgray);
    buf.text(W - 30, 0, 'Space pause  Left/Right step  Esc', EGA.black, EGA.lgray);
    // Year banner over the map.
    buf.rect(1, 1, 18, 9, ' ', EGA.white, EGA.black);
    bigLetters(buf, 2, 2, String(Math.floor(s.year)), EGA.white, EGA.black);
    buf.text(2, 8, eraAt(s.year).name.slice(0, 17), EGA.yellow, EGA.black);
    // Side panel: the edition's front page and the numbers.
    buf.rect(PANEL_X, 1, PANEL_W, H - 1, ' ', EGA.black, EGA.lgray);
    buf.rect(PANEL_X + 1, 2, PANEL_W - 2, 10, ' ', PAPER.ink, PAPER.bg);
    const pn = G.paper.toUpperCase();
    buf.text(PANEL_X + 1 + Math.max(0, Math.floor((PANEL_W - 2 - pn.length) / 2)), 2, pn.slice(0, PANEL_W - 2), PAPER.ink, PAPER.bg);
    buf.rect(PANEL_X + 2, 3, PANEL_W - 4, 1, '=', PAPER.ink, PAPER.bg);
    wrapText(s.lead.toUpperCase(), PANEL_W - 4).slice(0, 5).forEach((l, k) => buf.text(PANEL_X + 2, 4 + k, l, s.tone === 'L' ? EGA.red : PAPER.ink, PAPER.bg));
    buf.text(PANEL_X + 2, 11, s.tone ? TONE_NAME[s.tone as Tone] : '', PAPER.faint, PAPER.bg);
    let y = 13;
    const line = (t: string, fg: Color = EGA.black) => buf.text(PANEL_X + 2, y++, t.slice(0, PANEL_W - 3), fg, EGA.lgray);
    line(`Print    ${num(s.print + s.national).padStart(12)}`);
    line(`Online   ${num(s.digital).padStart(12)}`);
    line(`Cash     ${kmoney(s.cash).padStart(12)}`);
    line(`Worth    ${kmoney(s.worth).padStart(12)}`);
    line(`Trust    ${String(s.trust).padStart(12)}`);
    line(`${SCALES[s.scale]} paper`);
    y++;
    // Readers over time, as a bar chart.
    const maxA = Math.max(1, ...G.history.slice(0, i + 1).map((h) => h.print + h.digital + h.national));
    const chartH = 10;
    const cw = PANEL_W - 4;
    line('READERS', EGA.blue);
    for (let c = 0; c < cw; c++) {
      const k = Math.floor((c / cw) * n);
      const h = G.history[k]!;
      if (k > i) continue;
      const pr = ((h.print + h.national) / maxA) * chartH;
      const tot = ((h.print + h.national + h.digital) / maxA) * chartH;
      for (let r = 0; r < chartH; r++) {
        const ch = r < pr ? '#' : r < tot ? ':' : ' ';
        if (ch !== ' ') buf.set(PANEL_X + 2 + c, y + chartH - 1 - r, ch, ch === '#' ? EGA.black : EGA.blue, EGA.lgray);
      }
    }
    y += chartH;
    line('# print   : online', EGA.dgray);
    y++;
    line('TRUST', EGA.blue);
    for (let c = 0; c < cw; c++) {
      const k = Math.floor((c / cw) * n);
      if (k > i) continue;
      const t = G.history[k]!.trust;
      const r = Math.round((t / 100) * 4);
      buf.set(PANEL_X + 2 + c, y + 4 - r, '*', t > 60 ? EGA.green : t > 35 ? EGA.brown : EGA.red, EGA.lgray);
    }
    y += 6;
    // Moments the desk got right (+) or was fooled (-).
    line('DESK  + careful  - fooled', EGA.blue);
    const marks = G.log.filter((l) => l.kind === 'lesson' || l.kind === 'slip');
    for (let c = 0; c < cw; c++) {
      const k = Math.floor((c / cw) * n);
      if (k > i) continue;
      const a = G.history[k]!.year;
      const b = G.history[k + 1]?.year ?? G.year + 0.01;
      const here = marks.filter((m) => m.year >= a - 0.001 && m.year < b);
      const good = here.filter((m) => m.kind === 'lesson').length;
      const bad = here.length - good;
      if (bad) buf.set(PANEL_X + 2 + c, y, '-', EGA.red, EGA.lgray);
      if (good) buf.set(PANEL_X + 2 + c, y + (bad ? 1 : 0), '+', EGA.green, EGA.lgray);
    }
    y += 2;
    // Ticker of what happened in this stretch.
    const y0 = s.year;
    const y1 = G.history[i + 1]?.year ?? G.year + 0.01;
    const span = G.log.filter((l) => l.year >= y0 - 0.001 && l.year < y1 && l.kind !== 'edition');
    const desk = span.filter((l) => l.kind === 'lesson' || l.kind === 'slip');
    const evs = [...span.filter((l) => l.kind !== 'lesson' && l.kind !== 'slip').slice(-3), ...desk.slice(-1)].slice(-4);
    buf.rect(0, H - 5, PANEL_X, 5, ' ', EGA.white, EGA.black);
    evs.forEach((e, k) => buf.text(1, H - 5 + k, `${Math.floor(e.year)}  ${e.text}`.slice(0, PANEL_X - 2), e.kind === 'error' || e.kind === 'slip' ? EGA.lred : e.kind === 'award' ? EGA.yellow : e.kind === 'era' ? EGA.lcyan : e.kind === 'lesson' ? EGA.lgreen : EGA.lgray, EGA.black));
    buf.text(1, H - 1, `Edition ${i + 1} of ${n}`, EGA.dgray, EGA.black);
  }

  function drawLessons(): void {
    const G = game!;
    g.clear(' ', PAPER.ink, PAPER.bg);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, `LESSONS FROM THE DESK   ${G.paper}`, EGA.black, EGA.lgray);
    buf.text(W - 10, 0, 'Esc back', EGA.black, EGA.lgray);
    let y = 2;
    for (const id of LIT_IDS) {
      const l = LESSONS[id];
      const r = G.lit[id];
      const seen = G.met[id] || r.good + r.bad > 0;
      buf.text(3, y, l.name.toUpperCase(), seen ? PAPER.ink : PAPER.faint, PAPER.bg);
      if (!seen) {
        buf.text(40, y, 'never came up in your years', PAPER.faint, PAPER.bg);
        y += 2;
        continue;
      }
      const total = r.good + r.bad;
      const verdictText = !total ? 'no test yet' : r.bad === 0 ? 'never fooled' : r.good >= r.bad * 3 ? 'mostly careful' : r.good >= r.bad ? 'uneven' : 'often fooled';
      buf.text(40, y, `${r.good} right, ${r.bad} wrong`.padEnd(22), PAPER.ink, PAPER.bg);
      buf.text(64, y, verdictText, r.bad === 0 ? EGA.green : r.good >= r.bad ? EGA.brown : EGA.red, PAPER.bg);
      y++;
      for (const line of wrapText(l.skill, 110)) buf.text(5, y++, line, PAPER.faint, PAPER.bg);
      if (r.goodEx) buf.text(5, y++, `+ ${r.goodEx}`.slice(0, 112), EGA.green, PAPER.bg);
      if (r.badEx) buf.text(5, y++, `- ${r.badEx}`.slice(0, 112), EGA.red, PAPER.bg);
      y++;
    }
    const foot = 'Every trap here is real. Newsrooms meet them every night, and so do readers.';
    buf.text(3, H - 2, foot, PAPER.faint, PAPER.bg);
  }

  function drawArchive(): void {
    const G = game!;
    g.clear(' ', PAPER.ink, PAPER.bg);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, `FRONT PAGE ARCHIVE   ${G.paper}`, EGA.black, EGA.lgray);
    buf.text(W - 26, 0, 'Up/Down scroll   Esc back', EGA.black, EGA.lgray);
    const eds = G.log.filter((l) => l.kind === 'edition' || l.kind === 'error' || l.kind === 'award');
    const rows = H - 3;
    archiveScroll = Math.max(0, Math.min(Math.max(0, eds.length - rows), archiveScroll));
    eds.slice(archiveScroll, archiveScroll + rows).forEach((e, k) => {
      const fg = e.kind === 'error' ? EGA.red : e.kind === 'award' ? EGA.brown : PAPER.ink;
      buf.text(2, 2 + k, `${editionDate(e.year).replace(/^\w+, /, '').padEnd(20)} ${e.kind === 'edition' ? e.text.toUpperCase() : `   ${e.text}`}`.slice(0, W - 4), fg, PAPER.bg);
    });
    if (!eds.length) buf.text(2, 2, 'No editions yet.', PAPER.faint, PAPER.bg);
  }

  // ---- Title ----
  function drawTitle(): void {
    // The autoplayer runs a paper behind the title.
    if (titleGame) {
      drawMap(buf, titleGame, { zoom: 1, ox: 0, oy: 0 }, { overlay: 'routes', time: g.time, selectedTown: -1, selectedRoute: -1 });
      buf.rect(PANEL_X, 0, PANEL_W, H, ' ', EGA.black, EGA.black);
      for (let i = 0; i < buf.size; i++) {
        if (i % W >= PANEL_X) continue;
        buf.fg[i] = dim(buf.fg[i]!);
        buf.bg[i] = dim(buf.bg[i]!);
      }
    } else g.clear(' ', EGA.white, EGA.black);
    const bx = 16;
    const by = 6;
    buf.rect(bx + 1, by + 1, 88, 36, ' ', EGA.black, EGA.black);
    buf.rect(bx, by, 88, 36, ' ', PAPER.ink, PAPER.bg);
    drawFrame(buf, bx, by, 88, 36, { style: 'double', fg: PAPER.ink, fill: PAPER.bg });
    buf.text(bx + 30, by + 2, 'ESTABLISHED 1890 * STATE OF VERDANCE', PAPER.faint, PAPER.bg);
    bigLetters(buf, bx + 10, by + 4, 'MORNING DISPATCH!', PAPER.ink, PAPER.bg);
    buf.rect(bx + 3, by + 10, 82, 1, '=', PAPER.ink, PAPER.bg);
    const sub = 'A NEWSPAPER TYCOON GAME  *  FROM THE PENNY PRESS TO THE FEED';
    buf.text(bx + Math.floor((88 - sub.length) / 2), by + 11, sub, PAPER.ink, PAPER.bg);
    buf.rect(bx + 3, by + 12, 82, 1, '-', PAPER.rule, PAPER.bg);
    const blurb = 'Start with one press and a few newsboys. Lay delivery routes across the state, choose every front page and its exact headline at the night desk, and keep the paper alive through radio, television, cable, the web and the feed. Readers, advertisers and the powerful all have opinions.';
    wrapText(blurb, 78).forEach((l, i) => buf.text(bx + 5, by + 14 + i, l, PAPER.ink, PAPER.bg));
    tMenu.draw(buf);
    buf.text(bx + 3, by + 34, 'Made by Arnav and Claude   *   An homage to the 1990 railroad tycoon games', PAPER.faint, PAPER.bg);
  }

  function dim(c: number): number {
    const r = (c >>> 24) & 255;
    const gg = (c >>> 16) & 255;
    const b = (c >>> 8) & 255;
    const a = c & 255;
    return (((r * 0.35) << 24) | ((gg * 0.35) << 16) | ((b * 0.35) << 8) | a) >>> 0;
  }

  function updateTitle(dt: number): void {
    if (!titleGame) {
      titleGame = newGame({ campaign: 'full', home: 2, seed: 4 });
      for (let i = 0; i < 6; i++) aiTurn(titleGame);
    }
    titleClock += dt * 8;
    while (titleClock >= 1) {
      titleClock--;
      if (stepWeek(titleGame)) {
        if (titleGame.over || titleGame.year > 1990) {
          titleGame = undefined;
          return;
        }
        aiManage(titleGame);
        nextEdition(titleGame);
        titleGame.inbox.length = 0;
        aiTurnPublishOnly(titleGame);
      }
      titleGame.inbox.length = 0;
    }
    const a = tMenu.update(g);
    if (a === 'new') {
      mode = 'setup';
      setup.row = 0;
      nameField.value = '';
    } else if (a === 'continue') {
      const s = store.getItem(SAVE_KEY);
      const loaded = s ? loadGame(s) : undefined;
      if (loaded) {
        game = loaded;
        mode = loaded.reaction && loaded.weeksLeft > 0 ? 'map' : 'desk';
        picks = new Map();
        deskSel = 0;
      }
    } else if (a === 'howto') {
      howtoBack = 'title';
      mode = 'howto';
    } else if (a === 'exit') g.exit();
  }

  function aiTurnPublishOnly(G: Game): void {
    const items = G.desk;
    if (!items.length) return;
    publish(G, { lead: { key: items[0]!.key, head: 0 }, folds: items.slice(1, 3).map((i) => ({ key: i.key, head: 0 })), hold: [] });
    G.inbox.length = 0;
  }

  // ---- Setup ----
  function updateSetup(): void {
    const rows = 5;
    const typing = setup.row === 3;
    if (g.pressed('up')) setup.row = (setup.row + rows - 1) % rows;
    if (g.pressed('down') || g.pressed('tab')) setup.row = (setup.row + 1) % rows;
    const d = (g.pressed('right') ? 1 : 0) - (g.pressed('left') ? 1 : 0);
    if (d) {
      click();
      if (setup.row === 0) setup.campaign = (setup.campaign + d + CAMPAIGNS.length) % CAMPAIGNS.length;
      if (setup.row === 1) setup.difficulty = (setup.difficulty + d + DIFFICULTIES.length) % DIFFICULTIES.length;
      if (setup.row === 2) setup.start = (setup.start + d + STARTS.length) % STARTS.length;
    }
    if (typing) {
      const r = nameField.update(g);
      if (r === 'submit') setup.row = 4;
      if (r === 'cancel') setup.row = 2;
    } else if (g.pressed('pause')) {
      toTitle();
      return;
    }
    // Mouse: click a row to focus it, arrows at its ends to change it.
    const p = g.pointer;
    if (p.pressed) {
      for (let r = 0; r < rows; r++) {
        const yy = 12 + r * 6;
        if (p.y >= yy && p.y < yy + 5) {
          setup.row = r;
          if (r < 3 && p.x > 90) {
            if (r === 0) setup.campaign = (setup.campaign + 1) % CAMPAIGNS.length;
            if (r === 1) setup.difficulty = (setup.difficulty + 1) % DIFFICULTIES.length;
            if (r === 2) setup.start = (setup.start + 1) % STARTS.length;
          }
          if (r === 4) beginSetup();
        }
      }
    }
    if (g.pressed('fire') && setup.row === 4) beginSetup();
    else if (g.pressed('fire') && setup.row < 3) setup.row++;
  }

  function beginSetup(): void {
    const home = STARTS[setup.start]!.town;
    startGame({ campaign: CAMPAIGNS[setup.campaign]!.id, difficulty: DIFFICULTIES[setup.difficulty]!.id, home, paper: nameField.value.trim() || defaultPaperName(home), seed: (Math.random() * 1e9) >>> 0 });
  }

  function drawSetup(): void {
    g.clear(' ', EGA.white, EGA.blue);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, 'MORNING DISPATCH!   A new paper', EGA.black, EGA.lgray);
    bigLetters(buf, 6, 3, 'NEW PAPER', EGA.yellow, EGA.blue);
    const home = STARTS[setup.start]!.town;
    const c = CAMPAIGNS[setup.campaign]!;
    const d = DIFFICULTIES[setup.difficulty]!;
    const rows: [string, string, string][] = [
      ['Campaign', c.name, c.blurb],
      ['Difficulty', d.name, `Start with ${money(d.cash * (c.start < 1940 ? 45000 : c.start < 1985 ? 150000 : 450000))}. Rivals ${d.rivals < 1 ? 'weaker' : d.rivals > 1.05 ? 'stronger' : 'as usual'}; readers ${d.scrutiny < 1 ? 'forgive more' : d.scrutiny > 1.05 ? 'punish errors hard' : 'remember errors'}. Score x${d.score}.`],
      ['Home town', TOWNS[home]!.name, `${STARTS[setup.start]!.pitch} ${num(townPop(TOWNS[home]!, c.start))} people in ${c.start}.`],
      ['Paper name', '', 'Type a name, or keep the one on the masthead.'],
      ['', 'START THE PRESSES', ''],
    ];
    rows.forEach(([k, v, note], r) => {
      const y = 12 + r * 6;
      const sel = r === setup.row;
      buf.rect(4, y, 112, 5, ' ', EGA.black, sel ? EGA.lgray : EGA.blue);
      drawFrame(buf, 4, y, 112, 5, { style: sel ? 'double' : 'single', fg: sel ? EGA.black : EGA.lcyan });
      if (r === 4) {
        buf.text(60 - Math.floor(v.length / 2), y + 2, v, sel ? EGA.white : EGA.yellow, sel ? EGA.red : EGA.blue);
        return;
      }
      buf.text(7, y + 1, k.toUpperCase(), sel ? EGA.blue : EGA.lcyan, sel ? EGA.lgray : EGA.blue);
      if (r === 3) {
        nameField.x = 26;
        nameField.y = y + 1;
        if (!nameField.value && !sel) buf.text(27, y + 1, defaultPaperName(home), EGA.yellow, EGA.blue);
        else if (sel) nameField.draw(buf);
        else buf.text(27, y + 1, nameField.value, EGA.yellow, EGA.blue);
        if (sel && !nameField.value) buf.text(27, y + 2, `(${defaultPaperName(home)})`, EGA.dgray, EGA.lgray);
      } else {
        buf.text(26, y + 1, `<  ${v}  >`, sel ? EGA.black : EGA.white, sel ? EGA.lgray : EGA.blue);
      }
      wrapText(note, 104).slice(0, 2).forEach((l, i) => buf.text(7, y + 2 + i, l, sel ? EGA.black : EGA.lgray, sel ? EGA.lgray : EGA.blue));
    });
    buf.text(4, H - 2, 'Up/Down choose a line   Left/Right change it   Enter next   Esc back', EGA.lgray, EGA.blue);
  }

  // ---- How to play ----
  function drawHowto(): void {
    g.clear(' ', PAPER.ink, PAPER.bg);
    buf.rect(0, 0, W, 1, ' ', EGA.black, EGA.lgray);
    buf.text(1, 0, 'HOW TO PLAY MORNING DISPATCH!', EGA.black, EGA.lgray);
    let y = 2;
    for (const p of HOWTO) {
      if (p === '') {
        y++;
        continue;
      }
      for (const l of wrapText(p, 110)) buf.text(4, y++, l, /^[A-Z0-9 .:,']+$/.test(p) ? EGA.red : PAPER.ink, PAPER.bg);
    }
    buf.text(4, H - 2, 'Esc or Enter: back', PAPER.faint, PAPER.bg);
  }

  // ---- Start ----
  if (o.start) {
    startGame(o.start);
    if (o.autoTurns && game) {
      for (let i = 0; i < o.autoTurns && !game.over; i++) aiTurn(game);
      game.inbox.length = 0;
      if (game.over) enterOver();
    }
  }

  g.update = (dt) => {
    modeTime += dt;
    statusTime -= dt;
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'title') {
        save();
        toTitle();
      } else if (a === 'howto') {
        howtoBack = mode;
        mode = 'howto';
      } else if (a === 'save') {
        save();
        say('Game saved.');
      }
      return;
    }
    switch (mode) {
      case 'title':
        updateTitle(dt);
        break;
      case 'setup':
        updateSetup();
        break;
      case 'desk':
        if (g.pressed('pause')) pause.show();
        else if (g.pressed('help')) {
          howtoBack = 'desk';
          mode = 'howto';
        } else updateDesk();
        break;
      case 'report':
        if (g.pressed('pause')) pause.show();
        else updateReport();
        break;
      case 'map':
        updateMap(dt);
        break;
      case 'over':
        updateOver();
        break;
      case 'replay':
        updateReplay(dt);
        break;
      case 'archive':
        if (g.pressed('up')) archiveScroll--;
        if (g.pressed('down')) archiveScroll++;
        archiveScroll += Math.sign(g.pointer.wheel) * 3;
        if (g.pressed('pause') || g.pressed('fire')) mode = game?.over ? 'over' : 'map';
        break;
      case 'howto':
        if (g.pressed('pause') || g.pressed('fire')) mode = howtoBack;
        break;
      case 'lessons':
        if ((g.pressed('pause') || g.pressed('fire')) && modeTime > 0.2) mode = 'over';
        break;
    }
  };

  g.draw = () => {
    switch (mode) {
      case 'title':
        drawTitle();
        break;
      case 'setup':
        drawSetup();
        break;
      case 'desk':
        drawDesk();
        break;
      case 'report':
        drawReport();
        break;
      case 'map':
        drawMapScreen();
        break;
      case 'over':
        drawOver();
        break;
      case 'replay':
        drawReplay();
        break;
      case 'archive':
        drawArchive();
        break;
      case 'howto':
        drawHowto();
        break;
      case 'lessons':
        drawLessons();
        break;
    }
    if ((mode === 'desk' || mode === 'report') && statusTime > 0) buf.text(1, H - 3, status, EGA.yellow, EGA.black);
    if (pause.open) pause.draw(buf);
  };

  void ERAS;
}
