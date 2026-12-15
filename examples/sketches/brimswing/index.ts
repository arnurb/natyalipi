import { defaultTheme, drawFrame, HintLadder, LevelProgress, Menu, PauseMenu, rgb, type Sketch, type SketchSetup, type Song, wrapText } from '../../../src';
import { C, drawWorld, pivotScreen, VIEWS, WORLD_BOTTOM } from './draw';
import { LEVELS } from './levels';
import { type BEvent, type BInput, type BState, type LevelDef, newGame, solutionInputs, stepGame, TICK } from './rules';

/**
 * Brimswing: a floating glass cistern seen in three-quarter view. A spring
 * pours heavy, glowing solution that sinks, pools and runs left to right;
 * pendulum cranes swing paddles through it. Catch a crane to hold its
 * paddle as a lid over a drain or a dam across the flow, open the valve,
 * and fill the flasks below before the springs run dry. The title screen
 * replays each level's proven solution.
 */

export interface BrimswingOptions {
  /** Start straight into this level (index), skipping the title and the card. */
  level?: number;
  /** Called with the state every step, for staging screenshots. */
  onState?: (s: BState, mode: string) => void;
  /** Start in this view (0 left, 1 front, 2 right). */
  view?: number;
}

export const brimswing: SketchSetup = makeBrimswing();

export function makeBrimswing(options: BrimswingOptions = {}): SketchSetup {
  return (g) => setup(g, options);
}

const bar = (...s: string[]) => s.join(' ');
export const SONG: Song = {
  bpm: 84,
  stems: [
    { name: 'bass', wave: 'triangle', volume: 0.6, level: 0.55, pattern: bar('D2 . . . A1 . . . F2 . . . C2 . . .', 'G1 . . . D2 . . . A1 . . . A1 . C2 .') },
    { name: 'keys', wave: 'square', volume: 0.14, level: 0.5, envelope: 'pluck', pattern: bar('D4 . F4 A4 . . G4 . F4 . E4 . C4 . . .', 'B3 . D4 G4 . . F4 . E4 . C#4 . A3 . . .') },
    { name: 'chime', wave: 'triangle', volume: 0.24, level: 0, envelope: 'pluck', pattern: bar('A5 - - - F5 - - - D6 - - - A5 - - -', 'G5 - - - D5 - - - E5 - - - C#6 - - -') },
  ],
};

const SOLVED_KEY = 'asciiforge.brimswing.solved';
const SEEN_KEY = 'asciiforge.brimswing.howto';

type Mode = 'attract' | 'levels' | 'howto' | 'play' | 'won' | 'lost';

export const HOW_TO_PLAY = [
  'A spring on the left pours a glowing solution into a glass',
  'cistern. It falls, pools, sloshes and runs left to right,',
  'and drains through holes in the floor. Fill every flask',
  'before the springs run dry; a full flask corks itself.',
  '',
  'Pendulum cranes swing paddles through the flow. Catch one',
  'and it stops at the next notch of its swing (either end or',
  'the bottom) and holds its paddle there: a lid can cork a',
  'drain, a dam can hold the solution back. Let it go and it',
  'swings on from where it stopped.',
  '',
  'Some flasks want a mix of two springs, by color.',
  '',
  'Keys',
  '  Space      open or close the valve',
  '  1 2 3      catch or let go of a crane (or click it)',
  '  Q / E      turn the view',
  '  F (hold)   hurry time along',
  '  H          hint      R  restart      Esc  pause',
];

function setup(g: Sketch, options: BrimswingOptions): void {
  const levels: LevelDef[] = LEVELS;
  g.input.bind('valve', ['Space']);
  g.input.bind('crane1', ['Digit1', 'Numpad1']);
  g.input.bind('crane2', ['Digit2', 'Numpad2']);
  g.input.bind('crane3', ['Digit3', 'Numpad3']);
  g.input.bind('viewL', ['KeyQ']);
  g.input.bind('viewR', ['KeyE']);
  g.input.bind('fast', ['KeyF']);
  g.input.bind('start', ['Enter']);
  g.input.bind('restart', ['KeyR']);
  g.input.bind('hint', ['KeyH']);
  g.input.bind('help', ['Slash']);
  g.input.bind('mute', ['KeyM']);
  g.input.bind('pause', ['Escape', 'KeyP']);

  const W = g.cols;
  const H = g.rows;
  const theme = { ...defaultTheme, accent: C.title, hoverBg: rgb(80, 50, 70), border: rgb(200, 150, 170), bg: rgb(36, 26, 48) };
  const pause = new PauseMenu({
    credits: g.credits,
    cols: W,
    rows: H,
    theme,
    extra: [
      { label: 'Hint', action: 'hint', hint: 'H' },
      { label: 'How to play', action: 'howto', hint: '?' },
      { label: 'Levels', action: 'levels' },
    ],
  });
  const solved = new LevelProgress(SOLVED_KEY);
  const storage = typeof globalThis.localStorage === 'object' ? globalThis.localStorage : undefined;
  let seenHowTo = storage?.getItem(SEEN_KEY) === '1';

  let mode: Mode = options.level !== undefined ? 'play' : 'attract';
  let level = options.level ?? 0;
  let s = newGame(levels[level]!);
  let modeTime = 0;
  let acc = 0;
  let pending: BInput = {};
  let viewIndex = options.view ?? 2;
  const view = { ...VIEWS[viewIndex]! };
  let hover: number | undefined;
  let afterHowTo: Mode = 'play';
  const hints = new HintLadder(levels[level]!.hints);
  let demo: Generator<BInput> | undefined;
  let demoLevel = 0;
  let demoWait = 0;

  const levelMenu = new Menu<number>({
    x: 0,
    y: 0,
    w: 34,
    title: 'Levels',
    theme,
    items: levels.map((l, i) => ({ label: `${i + 1}  ${l.name}`, action: i, hint: () => (solved.has(i) ? 'full' : '') })),
  }).centerOn(W / 2, H / 2 + 6);

  const load = (i: number) => {
    if (i !== level || mode === 'attract') hints.reset(levels[i]!.hints);
    level = i;
    s = newGame(levels[i]!);
    modeTime = 0;
    acc = 0;
    pending = {};
  };

  const startDemo = () => {
    mode = 'attract';
    demoLevel = 0;
    load(0);
    demo = solutionInputs(levels[0]!.solution, 6);
    demoWait = 0;
    g.music.setLevel('chime', 0, 0.5);
  };

  const play = (i: number) => {
    load(i);
    g.music.setLevel('chime', 0, 0.5);
    if (!seenHowTo) {
      mode = 'howto';
      afterHowTo = 'play';
      seenHowTo = true;
      storage?.setItem(SEEN_KEY, '1');
    } else mode = 'play';
  };

  const showHint = () => {
    if (hints.reveal()) g.jingle([784, 988], { step: 0.07, wave: 'triangle', volume: 0.2 });
  };

  const sounds = (ev: BEvent[]) => {
    if (mode === 'attract') return;
    for (const e of ev) {
      if (e === 'valve') g.beep({ freq: s.valve ? 330 : 220, to: s.valve ? 440 : 160, duration: 0.18, volume: 0.18, wave: 'triangle' });
      else if (e === 'catch') g.beep({ freq: 520, duration: 0.05, volume: 0.14, wave: 'square' });
      else if (e === 'lock') g.jingle([392, 523], { step: 0.05, wave: 'square', volume: 0.18 });
      else if (e === 'unlock') g.beep({ freq: 523, to: 392, duration: 0.12, volume: 0.15, wave: 'square' });
      else if (e === 'fill') g.beep({ freq: 900 + Math.random() * 300, to: 600, duration: 0.08, volume: 0.1, wave: 'triangle' });
      else if (e === 'full') g.jingle([523, 659, 784, 1047], { step: 0.07, wave: 'triangle', volume: 0.3 });
      else if (e === 'stalled') g.beep({ freq: 260, to: 200, duration: 0.3, volume: 0.15, wave: 'triangle' });
      else if (e === 'spoiled') g.beep({ freq: 330, to: 90, duration: 0.6, volume: 0.25, wave: 'triangle' });
      else if (e === 'win') g.jingle([587, 698, 880, 1175, 880, 1175, 1397], { step: 0.09, wave: 'triangle', volume: 0.4 });
    }
  };

  /** Crane under the mouse: near its hub or its paddle. */
  const pick = (): number | undefined => {
    const px = g.pointer.x;
    const py = g.pointer.y;
    if (!Number.isFinite(px) || !Number.isFinite(py)) return undefined;
    const cam = lastCam;
    if (!cam) return undefined;
    let best: number | undefined;
    let bestD = 3.5;
    s.cranes.forEach((c, i) => {
      const hub = pivotScreen(c, cam);
      const [x, y, w, h] = c.rect;
      const mid = cam.project([(x + w / 2) / 4 + 1, 13 - (y + h / 2) / 4, 1.5]);
      for (const p of [hub, mid]) {
        const d = Math.hypot(p[0] - px, (p[1] - py) * 2);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    });
    return best;
  };
  let lastCam: ReturnType<typeof drawWorld> | undefined;

  if (mode === 'attract') startDemo();
  g.music.play(SONG);

  /** Advance the rules by real time (faster while F is held). */
  const advance = (dt: number, scale: number, next: () => BInput) => {
    acc += dt * scale;
    let ev: BEvent[] = [];
    while (acc >= TICK - 1e-9) {
      acc -= TICK;
      ev = ev.concat(stepGame(s, next()));
    }
    return ev;
  };

  const turnView = () => {
    if (g.pressed('viewL')) viewIndex = Math.max(0, viewIndex - 1);
    if (g.pressed('viewR')) viewIndex = Math.min(VIEWS.length - 1, viewIndex + 1);
    const want = VIEWS[viewIndex]!;
    const k = Math.min(1, g.dt * 6);
    view.yaw += (want.yaw - view.yaw) * k;
    view.pitch += (want.pitch - view.pitch) * k;
  };

  g.update = (dt) => {
    modeTime += dt;
    if (g.pressed('mute')) g.sound.muted = !g.sound.muted;
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') load(level);
      else if (a === 'hint') showHint();
      else if (a === 'title') startDemo();
      else if (a === 'howto') {
        afterHowTo = mode === 'won' || mode === 'lost' ? mode : 'play';
        mode = 'howto';
      } else if (a === 'levels') {
        mode = 'levels';
        levelMenu.index = level;
      }
      return;
    }
    turnView();

    if (mode === 'attract') {
      if (g.pressed('start')) {
        mode = 'levels';
        levelMenu.index = solved.firstUnsolved(levels.length);
        return;
      }
      let ended = false;
      advance(dt, 1.5, () => {
        const n = demo?.next();
        if (!n || n.done) {
          ended = true;
          return {};
        }
        return n.value;
      });
      if (s.won || s.lost || ended) demoWait += dt;
      if (demoWait > 3) {
        demoLevel = (demoLevel + 1) % levels.length;
        load(demoLevel);
        demo = solutionInputs(levels[demoLevel]!.solution, 6);
        demoWait = 0;
      }
      options.onState?.(s, mode);
      return;
    }
    if (mode === 'levels') {
      const pickLevel = levelMenu.update(g);
      if (pickLevel !== undefined) play(pickLevel);
      else if (g.pressed('pause')) startDemo();
      return;
    }
    if (mode === 'howto') {
      if (g.pressed('start') || g.pressed('pause') || g.pressed('help') || g.pressed('valve') || g.pointer.pressed) {
        mode = afterHowTo;
        modeTime = 0;
      }
      return;
    }
    if (g.pressed('pause')) return pause.show();
    if (g.pressed('help')) {
      afterHowTo = mode;
      mode = 'howto';
      return;
    }
    if (mode === 'won' || mode === 'lost') {
      advance(dt, 1, () => ({}));
      if (modeTime > 0.6 && g.pressed('start')) {
        if (mode === 'lost') play(level);
        else if (level + 1 < levels.length) play(level + 1);
        else {
          mode = 'levels';
          levelMenu.index = 0;
        }
      } else if (g.pressed('restart')) play(level);
      options.onState?.(s, mode);
      return;
    }
    if (g.pressed('restart')) {
      load(level);
      return;
    }
    if (g.pressed('hint')) showHint();
    hints.tick(dt);
    if (g.pressed('valve')) pending.valve = !pending.valve;
    for (let i = 0; i < 3; i++) if (g.pressed(`crane${i + 1}`)) pending.crane = i;
    hover = pick();
    if (g.pointer.pressed && hover !== undefined) pending.crane = hover;
    const ev = advance(dt, g.down('fast') ? 4 : 1, () => {
      const p = pending;
      pending = {};
      return p;
    });
    sounds(ev);
    if (ev.includes('win')) {
      mode = 'won';
      modeTime = 0;
      solved.mark(level);
      g.music.setLevel('chime', 1, 0.4);
    } else if (ev.includes('spoiled')) {
      mode = 'lost';
      modeTime = 0;
      hints.fail();
    }
    options.onState?.(s, mode);
  };

  // ---------------------------------------------------------------------------
  // Drawing

  const hud = (y: number) => g.rect(0, y, W, 1, ' ', C.hud, C.hudBg);
  const center = (y: number, text: string, fg = C.hud, bg = C.hudBg) => g.text(Math.floor((W - text.length) / 2), y, text, fg, bg);

  const gauges = (y: number) => {
    let x = 2;
    for (const sp of s.springs) {
      const n = 10;
      const k = Math.round((sp.left / sp.total) * n);
      const color = sp.dye === 'cobalt' ? C.cobalt : C.saffron;
      const label = `${sp.dye} `;
      g.text(x, y, label, color, C.hudBg);
      g.text(x + label.length, y, `[${'#'.repeat(k)}${'.'.repeat(n - k)}]`, k > 0 ? color : C.dim, C.hudBg);
      x += label.length + n + 4;
    }
    const valve = s.valve ? 'valve OPEN' : 'valve shut';
    g.text(x, y, valve, s.valve ? C.accent : C.dim, C.hudBg);
  };

  g.draw = () => {
    g.clear(' ', C.hud, C.hudBg);
    lastCam = drawWorld(g.buffer, s, { view, hover, time: g.time });
    const lv = levels[level]!;
    const viewName = VIEWS[viewIndex]!.name;

    if (mode === 'attract' || mode === 'levels') {
      const title = 'BRIMSWING';
      const bw = title.length * 4 - 1;
      for (let y = 2; y < 9; y++) g.rect(0, y, W, 1, ' ', C.hud, rgb(40, 28, 60));
      g.banner(Math.floor((W - bw) / 2), 3, title, C.title);
      center(8, 'a spring, a cistern, and cranes that swing through the flow', C.dim, rgb(40, 28, 60));
      hud(0);
      g.text(1, 0, `replay: ${lv.name}`, C.dim, C.hudBg);
      if (mode === 'levels') levelMenu.draw(g.buffer);
      else {
        hud(H - 2);
        hud(H - 1);
        if (Math.floor(g.time * 2) % 2 === 0) center(H - 2, 'press Enter to play', C.title);
        center(H - 1, '[Space] valve   [1 2 3] cranes   [Q/E] view   [?] how to play', C.dim);
      }
    } else {
      hud(0);
      g.text(1, 0, `BRIMSWING  ${level + 1}. ${lv.name}`, C.title, C.hudBg);
      const v = `view: ${viewName}`;
      g.text(W - 1 - v.length, 0, v, C.accent, C.hudBg);
      for (let y = WORLD_BOTTOM + 1; y < H; y++) hud(y);
      gauges(H - 4);
      if (mode === 'won') {
        center(H - 3, 'Every flask is full.', C.gold);
        center(H - 2, level + 1 < levels.length ? 'Enter: next level    R: play again' : 'Every cistern is done. Enter: levels', C.title);
      } else if (mode === 'lost') {
        center(H - 3, 'The mix is wrong: that flask is spoiled.', C.bad);
        center(H - 2, 'Enter or R: try again    H: hint', C.title);
      } else if (s.stalled) {
        center(H - 3, 'The springs are dry and nothing is flowing.', C.bad);
        center(H - 2, 'Let a crane go, or press R to try again.', C.title);
      } else {
        let lines = 1;
        if (hints.current !== undefined) {
          const label = `${hints.label}: `;
          g.text(2, H - 3, label, C.title, C.hudBg);
          const text = wrapText(hints.current, W - 4 - label.length).slice(0, 2);
          text.forEach((line, i) => g.text(2 + label.length, H - 3 + i, line, C.hud, C.hudBg));
          lines = text.length;
        } else g.text(2, H - 3, lv.motto, C.dim, C.hudBg);
        if (lines < 2 && hints.stuck && Math.floor(g.time * 1.5) % 2 === 0) {
          const msg = 'stuck? press H for a hint';
          g.text(W - 2 - msg.length, H - 2, msg, C.title, C.hudBg);
        }
      }
      const keys = '[Space] valve [1-3] cranes [Q/E] view [F] hurry [?] help [Esc] pause';
      g.text(W - 1 - keys.length, H - 1, keys, C.dim, C.hudBg);
    }
    if (mode === 'howto') drawHowTo();
    pause.draw(g.buffer);
  };

  function drawHowTo(): void {
    const w = 64;
    const h = HOW_TO_PLAY.length + 6;
    const x = Math.floor((W - w) / 2);
    const y = Math.floor((H - h) / 2);
    drawFrame(g.buffer, x, y, w, h, { style: 'ascii', fg: theme.border, fill: theme.bg, title: ' How to play ' });
    HOW_TO_PLAY.forEach((l, i) => {
      const key = l.startsWith('  ');
      if (key) {
        const m = /^(\s+\S+(?: \S+)*?)(\s{2,})(.*)$/.exec(l);
        if (m) {
          g.text(x + 3, y + 2 + i, m[1]!, C.title, theme.bg);
          g.text(x + 3 + m[1]!.length + m[2]!.length, y + 2 + i, m[3]!, C.hud, theme.bg);
          return;
        }
      }
      g.text(x + 3, y + 2 + i, l, l === 'Keys' ? C.accent : C.hud, theme.bg);
    });
    const msg = 'Enter: got it';
    g.text(x + Math.floor((w - msg.length) / 2), y + h - 2, msg, Math.floor(g.time * 2) % 2 ? C.title : C.dim, theme.bg);
  }
}
