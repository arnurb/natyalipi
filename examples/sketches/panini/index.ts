import {
  type Color, HintLadder, LevelProgress, Menu, PauseMenu, type Sketch, type SketchSetup, aksharaText, aksharaWidth, bannerWidth, defaultTheme, drawFrame, drawWrapped, hex,
  pointerIn, shade,
} from '../../../src';
import { CHAPTERS, LEVELS, type Level } from './levels';
import { type CodeField, type Derivation, type Rule, derive, english, isCarried, isComplete, ruleWeight, sutra, weight } from './rules';
import { type Code, type NamedCode, SHIVA, VARGAS, codeLabel, covers, devanagari, expand, half, isVowel, isciiHex, isJoint, letter, parse, roman } from './sounds';

/**
 * Pāṇini's Machine: a COUNTERFACTUAL puzzle game for an Indian-script
 * terminal of the later 1980s.
 *
 * What is real: Pāṇini's grammar, its rules and codes; the ISCII code page
 * and Devanagari terminals; and the interest AI researchers took in Sanskrit
 * grammar from 1985. What is imagined: this program. (The AI papers were about
 * the grammarians' analysis of meaning, not about the sound rules played with
 * here; the about screen says so.)
 *
 * The player writes sound rules on a tape. Groups of sounds are named with
 * Pāṇini's codes, picked on the board of the fourteen Śivasūtras: a first
 * sound, then a marker, and the code means everything between. Words are
 * rederived after every change.
 *
 * sounds.ts has the sounds and codes, rules.ts the machine, levels.ts the
 * puzzles; this file is the screen.
 */

export const PANINI_SCREEN = { cols: 104, rows: 44, fontSize: 15 };

/** Keys the page must not act on. */
export const PANINI_BINDINGS = {
  pause: ['Escape'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  fire: ['Enter', 'Space'],
  word: ['Tab'],
  clear: ['Backspace', 'Delete'],
};

const C = {
  ink: hex('#e8dcc0'),
  dim: hex('#a89b80'),
  faint: hex('#7a705c'),
  bright: hex('#fff6dc'),
  marker: hex('#ff6a4a'),
  gold: hex('#ffc65a'),
  good: hex('#93e08c'),
  bad: hex('#ff8a70'),
  panel: hex('#1b1610'),
  cell: hex('#2a2219'),
  sel: hex('#5c3c14'),
  range: hex('#4a3512'),
  bar: hex('#241c12'),
  label: hex('#d8b878'),
};

export type Field = CodeField | 'end' | 'fuse';
const FIELD_LABEL: Record<Field, string> = { after: 'AFTER', target: 'IN PLACE OF', end: 'WORD END', before: 'BEFORE', put: 'PUT', fuse: 'FOR BOTH' };
const FIELD_HELP: Record<Field, string> = {
  after: 'the sound just before it',
  target: 'the sound that changes',
  end: 'only at the end of a word',
  before: 'the sound just after it',
  put: 'what it turns into',
  fuse: 'swallow the next sound too',
};

/** The parts of a rule a level offers, in reading order. */
export function fieldsOf(l: Level): Field[] {
  const all: Field[] = ['after', 'target', 'end', 'before', 'put', 'fuse'];
  return all.filter((f) => f === 'target' || f === 'before' || f === 'put' || l.fields.includes(f));
}

/** Named codes that make sense in a part of the rule. */
export function namesFor(l: Level, f: Field): NamedCode[] {
  if (f === 'before') return l.names.filter((n) => n === 'savarṇa');
  if (f === 'put') return l.names.filter((n) => n !== 'savarṇa');
  return [];
}

/** A square on the board: a sound, or the marker when col is past the last sound. */
export interface Square {
  row: number;
  col: number;
}

/** One puzzle being played: the rules on the tape, the selection and the running results. */
export interface Play {
  index: number;
  level: Level;
  rules: Rule[];
  /** Selected rule and part. */
  row: number;
  field: Field;
  /** Word whose derivation is shown. */
  word: number;
  /** Picking a code on the board: where the cursor is, and the first sound once chosen. */
  pick?: { at: Square; start?: Square };
  results: Derivation[];
  solved: boolean;
}

export function newPlay(index: number): Play {
  const level = LEVELS[index]!;
  const p: Play = { index, level, rules: Array.from({ length: level.slots }, () => ({})), row: 0, field: fieldsOf(level)[0]!, word: 0, results: [], solved: false };
  if (!level.fields.includes('after')) p.field = 'target';
  run(p);
  return p;
}

/** Rederive every word. Returns true if this change solved the level. */
export function run(p: Play): boolean {
  p.results = p.level.words.map((w) => derive(parse(w.from), p.rules, p.level.mode));
  const was = p.solved;
  const right = p.results.map((r, i) => !r.jammed && r.output === p.level.words[i]!.to);
  p.solved = right.every(Boolean);
  // Show the derivation of a word that still needs work.
  if (right[p.word] && !p.solved) p.word = right.indexOf(false);
  return p.solved && !was;
}

/** Put a code in the selected part and move on to the next part. */
export function setCode(p: Play, c: Code): boolean {
  if (p.field === 'end' || p.field === 'fuse') return false;
  p.rules[p.row]![p.field] = c;
  p.pick = undefined;
  const next: Partial<Record<Field, Field>> = { after: 'target', target: 'before', before: 'put' };
  p.field = next[p.field] ?? p.field;
  return run(p);
}

/** Pick a square on the board. A sound starts a code, or picked twice is a code of its own; a marker after it closes the code. */
export function pickSquare(p: Play, q: Square): 'start' | 'set' | 'solved' | 'no' {
  if (p.field === 'end' || p.field === 'fuse') return 'no';
  const line = SHIVA[q.row]!;
  const isMarker = q.col >= line.sounds.length;
  const start = p.pick?.start;
  if (!isMarker) {
    if (start && start.row === q.row && start.col === q.col) return setCode(p, { kind: 'one', sound: line.sounds[q.col]! }) ? 'solved' : 'set';
    p.pick = { at: q, start: q };
    return 'start';
  }
  if (!start || start.row > q.row) return 'no';
  return setCode(p, { kind: 'span', row: start.row, col: start.col, end: q.row }) ? 'solved' : 'set';
}

/** The U key: the whole row of stops the chosen (or pointed at) sound belongs to. */
export function pickVarga(p: Play): 'set' | 'solved' | 'no' {
  const q = p.pick?.start ?? p.pick?.at;
  const s = q && SHIVA[q.row]!.sounds[q.col];
  const row = s && VARGAS.find((v) => v.includes(s));
  if (!p.level.varga || !row) return 'no';
  return setCode(p, { kind: 'varga', sound: row[0]! }) ? 'solved' : 'set';
}

export function toggle(p: Play): boolean {
  const r = p.rules[p.row]!;
  if (p.field === 'end') r.end = !r.end;
  else if (p.field === 'fuse') r.fuse = !r.fuse;
  return run(p);
}

export function clearPart(p: Play): boolean {
  delete p.rules[p.row]![p.field];
  return run(p);
}

/** Swap the selected rule with its neighbour. */
export function moveRule(p: Play, dir: 1 | -1): boolean {
  const j = p.row + dir;
  if (j < 0 || j >= p.rules.length) return false;
  [p.rules[p.row], p.rules[j]] = [p.rules[j]!, p.rules[p.row]!];
  p.row = j;
  return run(p);
}

/** Move the board cursor, wrapping within a line and clamping to shorter lines. */
export function moveSquare(q: Square, dx: number, dy: number): Square {
  const row = (q.row + dy + SHIVA.length) % SHIVA.length;
  const len = SHIVA[row]!.sounds.length + 1;
  return { row, col: dy ? Math.min(q.col, len - 1) : (q.col + dx + len) % len };
}

/** The code the board would make if this square were picked now. */
function pending(p: Play, q: Square | undefined): Code | undefined {
  const start = p.pick?.start;
  if (!start) return undefined;
  if (q && q.col >= SHIVA[q.row]!.sounds.length && q.row >= start.row) return { kind: 'span', row: start.row, col: start.col, end: q.row };
  return { kind: 'one', sound: SHIVA[start.row]!.sounds[start.col]! };
}

const LABEL = ' COUNTERFACTUAL · the grammar is real, this 1980s program is imagined ';
const BOARD = { x: 2, y: 27, step: 6 };
const SIDE = { x: 61, w: 42 };
const TAPE_Y = 18;
const WORDS_Y = 6;

type Act = () => void;
type Screen = 'title' | 'levels' | 'play' | 'about';

export const panini: SketchSetup = (g: Sketch) => {
  const theme = { ...defaultTheme, fg: C.ink, dim: C.dim, accent: C.gold, bg: C.panel, hoverBg: C.sel, border: C.faint };
  const progress = new LevelProgress('natyalipi.panini.solved');
  const hints = new HintLadder();
  const pause = new PauseMenu({ cols: g.cols, rows: g.rows, theme, credits: g.credits, restart: false, extra: [{ label: 'Clear the tape', action: 'clear' }, { label: 'Puzzles', action: 'levels' }] });
  let screen: Screen = 'title';
  let play = newPlay(0);
  /** The "it works" card is up. */
  let card = false;
  let clock = 0;
  /** Clickable places, from the last draw. */
  let hits: { x: number; y: number; w: number; h: number; act: Act }[] = [];

  const main = new Menu<string>({
    x: 0, y: 0, w: 30, theme, frame: false,
    items: [
      { label: 'Play', action: 'play', hint: () => (progress.count ? `${progress.count}/${LEVELS.length} solved` : '') },
      { label: 'Puzzles', action: 'levels' },
      { label: 'What is real here', action: 'about' },
    ],
  }).centerOn(g.cols / 2, 14);
  const list = new Menu<number>({
    x: 0, y: 0, w: 50, title: 'Puzzles', theme,
    items: LEVELS.map((l, i) => ({ label: `${String(i + 1).padStart(2)}  ${l.name}`, action: i, hint: () => `${progress.has(i) ? 'solved  ' : ''}${CHAPTERS[l.chapter]}` })),
  }).centerOn(g.cols / 2, g.rows / 2);

  const open = (i: number) => {
    play = newPlay(i);
    hints.reset(play.level.hints);
    card = false;
    screen = 'play';
  };
  const next = () => {
    if (play.index + 1 < LEVELS.length) open(play.index + 1);
    else screen = 'levels';
  };

  const settled = (solvedNow: boolean) => {
    if (!solvedNow) return;
    card = true;
    progress.mark(play.index);
    g.jingle([392, 494, 587, 784], { step: 0.09, wave: 'triangle', volume: 0.35 });
  };
  const click = (freq = 520) => g.beep({ freq, duration: 0.03, wave: 'triangle', volume: 0.2 });
  const deny = () => g.beep({ freq: 120, duration: 0.1, wave: 'square', volume: 0.15 });

  const choose = (q: Square) => {
    const r = pickSquare(play, q);
    if (r === 'no') deny();
    else click(r === 'start' ? 520 : 780);
    settled(r === 'solved');
  };
  const varga = () => {
    const r = pickVarga(play);
    if (r === 'no') deny();
    else click(780);
    settled(r === 'solved');
  };
  const name = (i: number) => {
    const n = namesFor(play.level, play.field)[i];
    if (!n) return;
    click(780);
    settled(setCode(play, { kind: 'name', name: n }));
  };
  const flip = () => {
    click(640);
    settled(toggle(play));
  };
  const firstSquare = (): Square => {
    const c = play.field === 'end' || play.field === 'fuse' ? undefined : play.rules[play.row]![play.field];
    return c?.kind === 'span' ? { row: c.row, col: c.col } : { row: 0, col: 0 };
  };

  const pressed = (...codes: string[]) => codes.some((c) => g.input.pressed(c));

  g.update = (dt) => {
    clock += dt;
    if (screen === 'title') {
      const a = main.update(g);
      if (a === 'play') open(progress.firstUnsolved(LEVELS.length));
      else if (a === 'levels') screen = 'levels';
      else if (a === 'about') screen = 'about';
      return;
    }
    if (screen === 'levels') {
      if (pressed('Escape')) screen = 'title';
      else {
        const i = list.update(g);
        if (i !== undefined) open(i);
      }
      return;
    }
    if (screen === 'about') {
      if (pressed('Escape', 'Enter', 'Space') || g.pointer.pressed) screen = 'title';
      return;
    }
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'clear') open(play.index);
      else if (a === 'levels') screen = 'levels';
      else if (a === 'title') screen = 'title';
      return;
    }
    updatePlay(dt);
  };

  function updatePlay(dt: number): void {
    if (g.pointer.pressed) {
      const hit = hits.filter((h) => pointerIn(g.pointer, h.x, h.y, h.w, h.h)).pop();
      if (hit) return hit.act();
    }
    if (card) {
      if (pressed('Enter', 'Space', 'KeyN')) next();
      else if (pressed('Escape', 'Backspace')) card = false;
      return;
    }
    if (!play.solved) hints.tick(dt);
    const fields = fieldsOf(play.level);
    const dx = (pressed('ArrowRight') ? 1 : 0) - (pressed('ArrowLeft') ? 1 : 0);
    const dy = (pressed('ArrowDown') ? 1 : 0) - (pressed('ArrowUp') ? 1 : 0);
    const typed = g.input.typed;
    if (pressed('Tab')) play.word = (play.word + (g.input.key('ShiftLeft') || g.input.key('ShiftRight') ? play.level.words.length - 1 : 1)) % play.level.words.length;
    if (/[hH?]/.test(typed)) hints.reveal();
    if (/[nN]/.test(typed) && play.solved) return next();
    const digit = /[1-9]/.exec(typed)?.[0];
    if (digit) return name(Number(digit) - 1);
    if (play.pick) {
      if (pressed('Escape')) play.pick = undefined;
      else if (pressed('Backspace', 'Delete')) play.pick = play.pick.start ? { at: play.pick.start } : undefined;
      else if (/[uU]/.test(typed)) varga();
      else if (dx || dy) play.pick.at = moveSquare(play.pick.at, dx, dy);
      else if (pressed('Enter', 'Space')) choose(play.pick.at);
      return;
    }
    if (pressed('Escape')) return pause.show();
    if (typed.includes('[') || typed.includes(']')) {
      click(400);
      return settled(moveRule(play, typed.includes('[') ? -1 : 1));
    }
    if (pressed('Backspace', 'Delete')) return settled(clearPart(play));
    if (dy) play.row = (play.row + dy + play.rules.length) % play.rules.length;
    if (dx) play.field = fields[(fields.indexOf(play.field) + dx + fields.length) % fields.length]!;
    if (pressed('Enter', 'Space')) {
      if (play.field === 'end' || play.field === 'fuse') flip();
      else play.pick = { at: firstSquare() };
    }
  }

  g.draw = () => {
    hits = [];
    g.clear(' ', C.ink);
    if (screen === 'title') drawTitle();
    else if (screen === 'levels') {
      header('Puzzles', '');
      list.draw(g.buffer);
      center(g.rows - 3, 'arrows and ENTER, or click  ·  ESC back', C.dim);
    } else if (screen === 'about') drawAbout();
    else {
      drawPlay();
      if (card) drawCard();
      if (pause.open) pause.draw(g.buffer);
    }
    g.text(Math.floor((g.cols - LABEL.length) / 2), g.rows - 1, LABEL, hex('#1a1208'), C.dim);
  };

  const put = (x: number, y: number, s: string, fg: Color, bg?: Color) => aksharaText(g.buffer, x, y, s, fg, bg);
  const center = (y: number, s: string, fg: Color) => put(Math.floor((g.cols - aksharaWidth(s)) / 2), y, s, fg);

  function header(left: string, right: string): void {
    g.rect(0, 0, g.cols, 1, ' ', C.ink, C.bar);
    g.text(1, 0, "PĀṆINI'S MACHINE", C.gold, C.bar);
    g.text(20, 0, left, C.bright, C.bar);
    g.text(g.cols - right.length - 1, 0, right, C.ink, C.bar);
  }

  // -------------------------------------------------------------- title

  function drawTitle(): void {
    const t = "PANINI'S MACHINE";
    g.banner(Math.floor((g.cols - bannerWidth(t)) / 2), 2, t, C.gold);
    center(8, 'पाणिनि का यंत्र', C.bright);
    center(10, 'Write the shortest rules that turn these words into those.', C.dim);
    main.draw(g.buffer);
    // The machine works by itself underneath: a tape being filled in, words coming right.
    const shows = [1, 5, 8];
    const span = 9;
    const l = LEVELS[shows[Math.floor(clock / span) % shows.length]!]!;
    const parts: [number, Field][] = l.solution.flatMap((r, i) => fieldsOf(l).filter((f) => r[f]).map((f): [number, Field] => [i, f]));
    const count = Math.min(parts.length, Math.floor(((clock % span) / span) * 1.5 * (parts.length + 1)));
    const rules: Rule[] = l.solution.map(() => ({}));
    for (const [i, f] of parts.slice(0, count)) Object.assign(rules[i]!, { [f]: l.solution[i]![f] });
    const y = 20;
    g.text(4, y, 'THE TAPE', C.faint);
    rules.forEach((r, i) => {
      const some = Object.keys(r).length > 0;
      g.text(4, y + 1 + i, `${i + 1}`, C.marker);
      g.text(7, y + 1 + i, some ? sutra(rules, i) : '...', some ? C.bright : C.faint);
      if (some) g.text(54, y + 1 + i, english(r).slice(0, g.cols - 56), C.dim);
    });
    drawWords(y + 6, l, l.words.slice(0, 8).map((w) => derive(parse(w.from), rules, l.mode)), -1);
    center(g.rows - 3, 'arrows and ENTER, or the mouse', C.faint);
  }

  // -------------------------------------------------------------- play

  function drawWords(y: number, l: Level, results: Derivation[], selected: number): void {
    g.text(4, y, 'WORDS', C.faint);
    g.text(42, y, 'YOUR MACHINE SAYS', C.faint);
    g.text(80, y, 'PEOPLE SAY', C.faint);
    results.forEach((r, i) => {
      const w = l.words[i]!;
      const ok = !r.jammed && r.output === w.to;
      const yy = y + 1 + i;
      const on = i === selected;
      const bg = on ? C.cell : undefined;
      if (on) g.rect(0, yy, g.cols, 1, ' ', C.ink, C.cell);
      g.text(1, yy, on ? '>' : ' ', C.gold, bg);
      const from = parse(w.from);
      put(4, yy, devanagari(from), C.ink, bg);
      g.text(24, yy, w.from.replace(/[+-]/, ' $& '), C.dim, bg);
      g.text(39, yy, ok ? '=' : '·', ok ? C.good : C.faint, bg);
      g.text(42, yy, r.jammed ? 'jammed: rules go round' : r.output, ok ? C.good : C.bad, bg);
      if (!r.jammed) put(58, yy, devanagari(parse(r.output)), ok ? C.good : C.bad, bg);
      g.text(77, yy, ok ? '✓' : ' ', C.good, bg);
      g.text(80, yy, w.to, ok ? C.dim : C.bright, bg);
      if (selected >= 0) hits.push({ x: 0, y: yy, w: g.cols, h: 1, act: () => void (play.word = i) });
    });
  }

  /** The square under the pointer, if any. */
  function hovered(): Square | undefined {
    const { x, y } = g.pointer;
    const row = Math.floor(y - BOARD.y);
    const col = Math.floor((x - BOARD.x - 3) / BOARD.step);
    return g.pointer.inside && row >= 0 && row < SHIVA.length && col >= 0 && col <= SHIVA[row]!.sounds.length ? { row, col } : undefined;
  }

  function drawPlay(): void {
    const l = play.level;
    const mine = weight(play.rules);
    header(`${play.index + 1}. ${l.name}  ·  ${CHAPTERS[l.chapter]}`, `weight ${half(mine)}  ·  reference ${half(weight(l.solution))}`);
    drawWrapped(g.buffer, 2, 2, g.cols - 4, l.brief, C.ink, 3);
    drawWords(WORDS_Y, l, play.results, play.word);
    drawTape();
    drawBoard();
    drawSide();
    const help = play.pick
      ? play.pick.start
        ? 'pick a red marker to close the code  ·  same sound again: just that sound  ·  ESC cancel'
        : 'arrows and ENTER: pick the first sound  ·  ESC cancel'
      : play.solved
        ? 'arrows, ENTER edit  ·  BACKSPACE erase  ·  [ ] move rule  ·  TAB word  ·  ESC menu'
        : 'arrows, ENTER edit  ·  BACKSPACE erase  ·  [ ] move rule  ·  TAB word  ·  H hint  ·  ESC menu';
    g.text(2, g.rows - 2, help, C.faint);
    if (play.solved) {
      g.text(g.cols - 14, g.rows - 2, '[ N: next ]', C.good);
      hits.push({ x: g.cols - 14, y: g.rows - 2, w: 11, h: 1, act: next });
    }
  }

  function drawTape(): void {
    const l = play.level;
    const fields = fieldsOf(l);
    const width = 13;
    g.text(2, TAPE_Y, l.mode === 'tape' ? 'EACH LINE RUNS ONCE, IN ORDER' : l.slots > 1 ? 'LOWER LINE WINS' : 'THE TAPE', C.faint);
    const x0 = 6;
    fields.forEach((f, k) => g.text(x0 + k * (width + 2), TAPE_Y + 1, FIELD_LABEL[f], C.label));
    const xe = x0 + fields.length * (width + 2);
    play.rules.forEach((r, i) => {
      const y = TAPE_Y + 2 + i;
      g.text(2, y, String(i + 1), C.marker);
      fields.forEach((f, k) => {
        const x = x0 + k * (width + 2);
        const on = i === play.row && f === play.field;
        const bg = on ? C.sel : C.cell;
        g.rect(x, y, width, 1, ' ', C.ink, bg);
        if (f === 'end' || f === 'fuse') g.text(x + 1, y, r[f] ? '[x]' : '[ ]', r[f] ? C.bright : C.dim, bg);
        else {
          const c = r[f];
          // A part carried down from the line above is dimmed: it need not be said again.
          if (c) codeText(x + 1, y, c, bg, isCarried(play.rules, i, f));
          else g.text(x + 1, y, on && play.pick ? '?' : f === 'before' || f === 'after' ? 'any' : '...', C.faint, bg);
        }
        if (on) g.char(x + width - 1, y, '<', C.gold, bg);
        hits.push({
          x, y, w: width, h: 1,
          act: () => {
            play.row = i;
            play.field = f;
            play.pick = undefined;
            if (f === 'end' || f === 'fuse') flip();
          },
        });
      });
      if (r.target || r.put) g.text(xe, y, isComplete(r) ? half(ruleWeight(play.rules, i)).padStart(4) : r.fuse && !r.before ? 'BEFORE?' : ' ...', C.dim);
    });
  }

  /** A code with its marker letter in red, as on the board. */
  function codeText(x: number, y: number, c: Code, bg?: Color, faded = false): number {
    const s = codeLabel(c);
    const marked = c.kind === 'span' || c.kind === 'varga';
    const ink = faded ? C.dim : C.bright;
    g.text(x, y, marked ? s.slice(0, -1) : s, ink, bg);
    if (marked) g.text(x + s.length - 1, y, s.slice(-1), faded ? shade(C.marker, 0.6) : C.marker, bg);
    return s.length;
  }

  function shownCode(): Code | undefined {
    const hover = hovered();
    const live = pending(play, hover ?? play.pick?.at);
    if (live) return live;
    if (play.field === 'end' || play.field === 'fuse') return undefined;
    return play.rules[play.row]![play.field];
  }

  function drawBoard(): void {
    g.text(BOARD.x, BOARD.y - 1, 'THE BOARD: sounds, and red markers that close a code', C.faint);
    const shown = shownCode();
    const cursor = play.pick?.at;
    SHIVA.forEach((line, row) => {
      const y = BOARD.y + row;
      g.text(BOARD.x, y, String(row + 1).padStart(2), C.faint);
      for (let col = 0; col <= line.sounds.length; col++) {
        const x = BOARD.x + 3 + col * BOARD.step;
        const marker = col === line.sounds.length;
        const s = line.sounds[col];
        const inRange = !!shown && !marker && inCode(shown, row, col);
        const closes = shown?.kind === 'span' && marker && row === shown.end;
        const at = cursor?.row === row && cursor.col === col;
        const bg = at ? C.sel : inRange || closes ? C.range : undefined;
        if (bg !== undefined) g.rect(x, y, BOARD.step - 1, 1, ' ', C.ink, bg);
        if (marker) {
          const usable = !!play.pick?.start && play.pick.start.row <= row;
          g.text(x + 1, y, line.marker, usable || closes ? C.marker : shade(C.marker, 0.62), bg);
        } else {
          put(x, y, letter(s!), inRange ? C.bright : C.ink, bg);
          g.text(x + 3, y, s!, inRange ? C.gold : C.dim, bg);
        }
        hits.push({ x, y, w: BOARD.step, h: 1, act: () => choose({ row, col }) });
      }
    });
  }

  function inCode(c: Code, row: number, col: number): boolean {
    if (c.kind === 'span') return row >= c.row && row <= c.end && (row > c.row || col >= c.col);
    return covers(c, SHIVA[row]!.sounds[col]!);
  }

  function drawSide(): void {
    const { x, w } = SIDE;
    const l = play.level;
    let y = BOARD.y - 1;
    g.text(x, y++, `${FIELD_LABEL[play.field]}: ${FIELD_HELP[play.field]}`, C.label);
    const c = shownCode();
    if (c) {
      const n = codeText(x, y, c);
      const set = expand(c);
      if (set.length) drawWrapped(g.buffer, x + n + 1, y, w - n - 1, `= ${set.join(' ')}${set.some((s) => 'aiuṛ'.includes(s) && isVowel(s)) && play.field !== 'put' ? ' (and long)' : ''}`, C.dim, 2);
    } else g.text(x, y, play.field === 'end' || play.field === 'fuse' ? 'ENTER or click to switch' : 'ENTER, or click a sound on the board', C.faint);
    y += 2;
    // Extra keys for this part.
    let kx = x;
    const key = (label: string, act: Act) => {
      if (kx + label.length > x + w) {
        kx = x;
        y++;
      }
      g.text(kx, y, label, C.gold, C.cell);
      hits.push({ x: kx, y, w: label.length, h: 1, act });
      kx += label.length + 1;
    };
    namesFor(l, play.field).forEach((n, i) => key(` ${i + 1} ${n} `, () => name(i)));
    if (l.varga && play.field !== 'end' && play.field !== 'fuse') key(' U whole row of stops ', varga);
    y += kx > x ? 2 : 0;

    // The rule as a sūtra.
    const r = play.rules[play.row]!;
    if (r.target || r.put) {
      g.text(x, y++, sutra(play.rules, play.row).slice(0, w), C.bright);
      y += drawWrapped(g.buffer, x, y, w, english(r), C.dim, 2) + 1;
    }

    // How the chosen word came out, and its bytes.
    const d = play.results[play.word]!;
    const word = l.words[play.word]!;
    const bottom = g.rows - 3;
    g.text(x, y++, `${word.to}: ${word.gloss}`.slice(0, w), C.label);
    const hint = hints.current ?? (hints.stuck ? 'Stuck? H gives a hint.' : undefined);
    const room = bottom - y - (hint ? 3 : 0) - 1;
    const steps = [{ rule: -1, tokens: d.input, beaten: [] as number[] }, ...d.steps];
    // A jammed word shows only as many steps as fit.
    for (const s of steps.slice(0, Math.max(1, room))) {
      g.text(x, y, s.rule < 0 ? '  ' : `${s.rule + 1} `, C.marker);
      g.text(x + 2, y, roman(s.tokens, true).replace(/[+-]/, ' $& '), C.ink);
      put(x + 20, y, devanagari(s.tokens), C.ink);
      if (s.beaten.length) g.text(x + 36, y, `beat ${s.beaten.map((b) => b + 1).join(' ')}`, C.dim);
      y++;
    }
    const sounds = parse(d.output).filter((s) => !isJoint(s));
    if (!d.jammed && y < bottom) {
      const bytes = isciiHex(sounds);
      g.text(x, y++, `ISCII ${bytes}`.slice(0, w), C.faint);
    }
    if (hint) drawWrapped(g.buffer, x, bottom - 2, w, hints.current ? `${hints.label}: ${hint}` : hint, C.gold, 3);
  }

  // -------------------------------------------------------------- solved card

  function drawCard(): void {
    const l = play.level;
    const w = 78;
    const x = Math.floor((g.cols - w) / 2);
    const h = 13 + l.sources.length;
    const y = g.rows - 2 - h;
    drawFrame(g.buffer, x, y, w, h, { fg: C.gold, fill: C.panel, title: 'Every word comes out right', titleFg: C.gold });
    let yy = y + 2;
    g.text(x + 3, yy++, l.sources.length > 1 ? "Pāṇini's own rules, by chapter, quarter and number:" : "Pāṇini's own rule, by chapter, quarter and number:", C.dim, C.panel);
    for (const s of l.sources) {
      g.text(x + 3, yy, s.ref, C.marker, C.panel);
      put(x + 12, yy, s.text, C.bright, C.panel);
      g.text(x + 42, yy, s.iast, C.ink, C.panel);
      yy++;
    }
    yy++;
    drawWrapped(g.buffer, x + 3, yy, w - 6, l.note, C.ink, 5);
    const mine = weight(play.rules);
    const his = weight(l.solution);
    const verdict = mine < his ? 'You found something shorter.' : mine === his ? 'Just as short.' : 'ESC to go back and shorten them.';
    yy = y + h - 4;
    g.text(x + 3, yy, `Your rules weigh ${half(mine)}, the reference ${half(his)}. ${verdict}`, mine <= his ? C.good : C.label, C.panel);
    const last = play.index + 1 >= LEVELS.length;
    const go = last ? '[ ENTER: all puzzles ]' : '[ ENTER: next puzzle ]';
    g.text(x + 3, yy + 2, go, C.gold, C.panel);
    g.text(x + 29, yy + 2, '[ ESC: keep tinkering ]', C.dim, C.panel);
    // The card covers everything beneath it.
    hits = [
      { x: x + 3, y: yy + 2, w: go.length, h: 1, act: next },
      { x: x + 29, y: yy + 2, w: 23, h: 1, act: () => void (card = false) },
    ];
  }

  // -------------------------------------------------------------- about

  function drawAbout(): void {
    header('What is real here', '');
    const parts: [string, string][] = [
      ['REAL: THE GRAMMAR', "Pāṇini's Aṣṭādhyāyī, about 4,000 short rules, is usually dated to the fifth or fourth century BCE. The fourteen lines on the board, the codes made from them, the case endings that say what each part of a rule does, and the numbered rules on the cards all belong to it. The words are real Sanskrit."],
      ['REAL: THE 1980s', 'In spring 1985 Rick Briggs, at a research institute at NASA Ames, wrote in AI Magazine that Sanskrit grammarians had paraphrased sentences much as AI programs represent knowledge. A conference on the subject met in Bangalore in December 1986. That work was about meaning, mostly in grammarians long after Pāṇini, and not about the sound rules in this game. The link from sound rules to computing is older: in 1967 P. Z. Ingerman proposed the name "Pāṇini-Backus Form" for the notation used to define programming languages.'],
      ['REAL: THE MACHINE UNDERNEATH', 'ISCII gave Indian letters the upper half of an 8-bit page. It stores letters, not sounds: a short a after a consonant has no byte at all, and other vowels have two codes, one for standing alone and one for following a consonant. So one changed sound can rewrite several bytes, as the ISCII line shows.'],
      ['IMAGINED', 'The program. No such game is known from the 1980s.'],
      ['SIMPLIFIED', 'Weight counts mātrās, a short vowel as 1 and a consonant as ½, but skips the case endings. A later saying has it that grammarians rejoice over saving half a short vowel as over the birth of a son. "Lower line wins" stands in for a much finer set of tie-breakers. Several rules are trimmed; the cards say where.'],
      ['SOURCES', "Consulted: the Kāśikā and other commentaries at sanskritdocuments.org; learnsanskrit.org; P. Kiparsky's papers on the Śivasūtras and on rule conflict; Cambridge University's 2022 article on R. Rajpopat. Known through catalogue records, reposts or quotation, not the originals: R. Briggs in AI Magazine, 1985 and 1987; P. Z. Ingerman in CACM 10(3), 1967; the half-vowel saying."],
    ];
    let y = 2;
    for (const [head, body] of parts) {
      g.text(3, y++, head, C.gold);
      y += drawWrapped(g.buffer, 3, y, g.cols - 6, body, C.ink) + 1;
    }
    g.text(3, g.rows - 2, 'ESC or click to go back', C.faint);
  }
};
