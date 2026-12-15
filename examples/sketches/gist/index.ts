import { type Color, PauseMenu, Random, type Sketch, type SketchSetup, aksharaText, aksharaWidth, hex, shade } from '../../../src';
import { decode, encode, hex2, isciiChar } from './iscii';
import { CHART_ROWS, baseKey, inscriptBytes, inscriptChar, keyForByte, shiftOf } from './inscript';
import { LEVELS, type Word, isRoman } from './words';

/**
 * Akshar Varsha (अक्षर वर्षा, "rain of letters"): a COUNTERFACTUAL game for
 * the GIST Devanagari terminal of the mid 1980s.
 *
 * The platform is real: the Integrated Devanagari Computer terminal, GIST
 * (Graphics and Intelligence-based Script Technology), the INSCRIPT keyboard
 * and the ISCII code page. No game written for it is known, so this is not a
 * rational reconstruction: it is speculative design, a guess at what an
 * engineer might have written to show the terminal off at a trade fair.
 *
 * Its mechanics are the platform's constraints:
 * - words fall and the operator keys them on INSCRIPT, byte by byte;
 * - bytes go in spoken order but the display draws ि before its letter, so
 *   what you see is not the order you type (the byte strip shows both);
 * - a virama byte folds two consonants into one akshara (क + ् + ष = क्ष);
 * - Roman words need TAB, the terminal's script switch, as on a real
 *   bilingual keyboard where one key types k or क depending on the mode.
 *
 * Game rules live in plain functions on a plain state object so tests can
 * play without a screen.
 */

export type Script = 'dev' | 'rom';

export interface Falling {
  word: Word;
  bytes: number[];
  x: number;
  y: number;
  roman: boolean;
}

export interface Burst {
  text: string;
  x: number;
  y: number;
  age: number;
}

export interface VarshaState {
  w: number;
  /** Row the words land on. */
  ground: number;
  level: number;
  falling: Falling[];
  /** Bytes keyed so far toward the current word. */
  typed: number[];
  script: Script;
  score: number;
  lamps: number;
  cleared: number;
  mistakes: number;
  spawnIn: number;
  /** Seconds since the last useful key, for the delayed key hint. */
  idle: number;
  message: string;
  messageAge: number;
  /** Seconds left of the red flash after a wrong key. */
  wrong: number;
  bursts: Burst[];
  over: boolean;
  random: Random;
}

export const LAMPS = 3;
/** Words cleared per level. */
export const PER_LEVEL = 8;
const FIELD_TOP = 3;

/**
 * Keys the page must not act on (Tab moves focus, Backspace and quote or slash
 * open find in some browsers), so the sketch claims them.
 */
export const VARSHA_BINDINGS = {
  pause: ['Escape'],
  script: ['Tab'],
  erase: ['Backspace'],
  ok: ['Enter', 'Space'],
  fire: ['Enter', 'Space'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  typing: ['Quote', 'Slash', 'Backquote', 'BracketLeft', 'BracketRight', 'Backslash'],
};

export function newVarsha(seed = 1, w = 80, ground = 27): VarshaState {
  return {
    w, ground, level: 0, falling: [], typed: [], script: 'dev', score: 0, lamps: LAMPS, cleared: 0, mistakes: 0,
    spawnIn: 0.5, idle: 0, message: 'शुरू करें  ·  start typing', messageAge: 0, wrong: 0, bursts: [], over: false, random: new Random(seed),
  };
}

/** Fall speed in rows per second, and seconds between new words, for a level. */
export function pace(level: number): { speed: number; gap: number } {
  return { speed: 1.1 + level * 0.25, gap: Math.max(2.2, 5 - level * 0.7) };
}

export function spawn(s: VarshaState): Falling {
  const pool = LEVELS[s.level]!;
  // Level 4 mixes in earlier words so Roman words land among Devanagari ones.
  const words = s.level === 3 ? [...pool, ...LEVELS[2]!.slice(0, 6), ...LEVELS[1]!.slice(0, 6)] : pool;
  let word = words[s.random.int(0, words.length - 1)]!;
  for (let tries = 0; tries < 6 && s.falling.some((f) => f.word.text === word.text); tries++) word = words[s.random.int(0, words.length - 1)]!;
  const width = Math.max(aksharaWidth(word.text), word.gloss.length);
  const f: Falling = { word, bytes: encode(word.text), x: s.random.int(2, s.w - width - 2), y: FIELD_TOP, roman: isRoman(word) };
  s.falling.push(f);
  return f;
}

/** The word the keyed bytes are heading for: the lowest one they start. */
export function target(s: VarshaState, bytes: readonly number[] = s.typed): Falling | undefined {
  let best: Falling | undefined;
  for (const f of s.falling) {
    if (bytes.length > f.bytes.length) continue;
    if (!bytes.every((b, i) => f.bytes[i] === b)) continue;
    if (!best || f.y > best.y) best = f;
  }
  return best;
}

export type KeyResult = 'ok' | 'cleared' | 'wrong' | 'ignored';

/** Key one character as the US keyboard sends it. */
export function typeKey(s: VarshaState, ch: string): KeyResult {
  if (s.over || ch === ' ') return 'ignored';
  const bytes = s.script === 'dev' ? inscriptBytes(ch) : /^[A-Za-z-]$/.test(ch) ? [ch.toUpperCase().charCodeAt(0)] : undefined;
  if (!bytes) return 'ignored';
  const next = [...s.typed, ...bytes];
  const t = target(s, next);
  if (!t) {
    s.mistakes++;
    s.wrong = 0.35;
    const want = target(s);
    const otherScript = s.script === 'dev' ? /^[A-Za-z]$/.test(ch) && s.falling.some((f) => f.roman) : s.falling.some((f) => !f.roman);
    s.message = s.typed.length === 0 && otherScript && (s.script === 'dev' ? !s.falling.every((f) => f.roman) : true)
      ? `${decode(bytes)} : no word starts so  ·  TAB switches script`
      : `${decode(bytes)} : not next${want ? `  ·  ${want.word.text} wants ${decode([want.bytes[s.typed.length]!])}` : ''}`;
    if (s.typed.length === 0 && s.falling.length > 0 && s.falling.every((f) => f.roman !== (s.script === 'rom'))) s.message = 'wrong script  ·  TAB switches  ·  लिपि बदलें';
    s.messageAge = 0;
    return 'wrong';
  }
  s.typed = next;
  s.idle = 0;
  if (next.length === t.bytes.length) {
    clearWord(s, t);
    return 'cleared';
  }
  return 'ok';
}

function clearWord(s: VarshaState, f: Falling): void {
  s.falling.splice(s.falling.indexOf(f), 1);
  s.typed = [];
  s.cleared++;
  s.score += f.bytes.length * 10 * (s.level + 1);
  // The word breaks into the bytes it was stored as.
  f.bytes.forEach((b, i) => s.bursts.push({ text: hex2(b), x: f.x + i * 3, y: f.y, age: 0 }));
  s.message = `${f.word.text} = ${f.bytes.map(hex2).join(' ')}`;
  s.messageAge = 0;
  if (s.cleared % PER_LEVEL === 0 && s.level < LEVELS.length - 1) {
    s.level++;
    s.message = ['', 'स्तर २ · vowel signs drawn before their letter', 'स्तर ३ · conjuncts: virama joins letters', 'स्तर ४ · Roman words: TAB to switch script'][s.level]!;
  }
}

export function backspace(s: VarshaState): void {
  s.typed.pop();
}

export function toggleScript(s: VarshaState): void {
  s.script = s.script === 'dev' ? 'rom' : 'dev';
  s.typed = [];
  s.message = s.script === 'dev' ? 'लिपि: देवनागरी  ·  INSCRIPT keys' : 'SCRIPT: ROMAN  ·  plain ASCII';
  s.messageAge = 0;
}

export function stepVarsha(s: VarshaState, dt: number): void {
  if (s.over) return;
  const { speed, gap } = pace(s.level);
  s.idle += dt;
  s.messageAge += dt;
  s.wrong = Math.max(0, s.wrong - dt);
  s.spawnIn -= dt;
  if (s.spawnIn <= 0 || s.falling.length === 0) {
    if (s.falling.length < 5) spawn(s);
    s.spawnIn = gap;
  }
  for (const f of [...s.falling]) {
    f.y += speed * dt;
    if (f.y >= s.ground - 1) {
      s.falling.splice(s.falling.indexOf(f), 1);
      if (target(s) === undefined) s.typed = [];
      s.lamps--;
      s.message = `${f.word.text} (${f.word.gloss}) hit the ground`;
      s.messageAge = 0;
      if (s.lamps <= 0) s.over = true;
    }
  }
  if (s.typed.length && !target(s)) s.typed = [];
  for (const b of s.bursts) {
    b.age += dt;
    b.y -= dt * 3;
  }
  s.bursts = s.bursts.filter((b) => b.age < 1.2);
}

/** The next byte the operator needs, and the word it is for. */
export function nextByte(s: VarshaState): { byte: number; word: Falling } | undefined {
  const t = target(s) ?? s.falling.reduce<Falling | undefined>((a, f) => (!a || f.y > a.y ? f : a), undefined);
  if (!t) return undefined;
  const byte = t.bytes[s.typed.length];
  return byte === undefined ? undefined : { byte, word: t };
}

// ---------------------------------------------------------------- drawing

const AMBER = hex('#ffb000');
const DIM = shade(AMBER, 0.45);
const FAINT = shade(AMBER, 0.22);
const BRIGHT = hex('#fff2c0');
const RED = hex('#ff5a3c');
const GREEN = hex('#8cff9a');
const KEYBG = hex('#2a1a00');

type Screen = 'title' | 'play' | 'chart' | 'about';

export const akshar: SketchSetup = (g: Sketch) => {
  let screen: Screen = 'title';
  let menu = 0;
  let s = newVarsha(Date.now() % 100000);
  // The code chart has its own keyed bytes, to try the page out.
  let chartBytes: number[] = [];
  let chartScript: Script = 'dev';
  let blink = 0;
  const pause = new PauseMenu({ cols: g.cols, rows: g.rows, credits: g.credits });

  const keys = (codes: string[]) => codes.some((c) => g.input.pressed(c));

  g.update = (dt) => {
    blink += dt;
    if (screen === 'title') {
      if (keys(['ArrowUp'])) menu = (menu + 2) % 3;
      if (keys(['ArrowDown'])) menu = (menu + 1) % 3;
      const typed = g.input.typed;
      const pick = typed.includes('1') ? 0 : typed.includes('2') ? 1 : typed.includes('3') ? 2 : keys(['Enter', 'Space']) ? menu : -1;
      if (pick === 0) {
        s = newVarsha(Math.floor(Math.random() * 1e6));
        screen = 'play';
        g.jingle([392, 523, 659], { step: 0.07 });
      } else if (pick === 1) screen = 'chart';
      else if (pick === 2) screen = 'about';
      return;
    }
    if (screen === 'play') {
      if (pause.open) {
        const a = pause.update(g);
        if (a === 'restart') s = newVarsha(Math.floor(Math.random() * 1e6));
        else if (a === 'title') screen = 'title';
        return;
      }
      if (keys(['Escape'])) return pause.show();
    } else if (keys(['Escape'])) {
      screen = 'title';
      return;
    }
    if (screen === 'about') {
      if (keys(['Enter', 'Space'])) screen = 'title';
      return;
    }
    if (screen === 'chart') {
      if (keys(['Tab'])) chartScript = chartScript === 'dev' ? 'rom' : 'dev';
      if (keys(['Backspace'])) chartBytes.pop();
      for (const ch of g.input.typed) {
        const b = ch === ' ' ? [0x20] : chartScript === 'dev' ? inscriptBytes(ch) : ch.charCodeAt(0) < 0x7f ? [ch.charCodeAt(0)] : undefined;
        if (b) chartBytes = [...chartBytes, ...b].slice(-22);
      }
      return;
    }
    // play
    if (s.over) {
      if (keys(['Enter'])) s = newVarsha(Math.floor(Math.random() * 1e6));
      return;
    }
    if (keys(['Tab'])) {
      toggleScript(s);
      g.beep({ freq: s.script === 'dev' ? 660 : 440, duration: 0.05 });
    }
    if (keys(['Backspace'])) backspace(s);
    for (const ch of g.input.typed) {
      const r = typeKey(s, ch);
      if (r === 'ok') g.beep({ freq: 880, duration: 0.02, volume: 0.15 });
      else if (r === 'wrong') g.beep({ freq: 110, duration: 0.12, wave: 'square', volume: 0.2 });
      else if (r === 'cleared') g.jingle([660, 880, 1320], { step: 0.05, volume: 0.2 });
    }
    const lamps = s.lamps;
    stepVarsha(s, dt);
    if (s.lamps < lamps) g.beep({ freq: 90, duration: 0.3, wave: 'sawtooth', volume: 0.25 });
  };

  g.draw = () => {
    g.clear(' ', AMBER);
    if (screen === 'title') drawTitle();
    else if (screen === 'about') drawAbout();
    else if (screen === 'chart') drawChart();
    else {
      drawPlay();
      if (pause.open) pause.draw(g.buffer);
    }
    // Always say what this is.
    const label = ' COUNTERFACTUAL PROTOTYPE · imagined, not reconstructed · no GIST game known ';
    g.text(Math.floor((g.cols - label.length) / 2), g.rows - 1, label, hex('#1a0e00'), DIM);
  };

  function header(title: string, right = ''): void {
    g.rect(0, 0, g.cols, 1, ' ', AMBER, KEYBG);
    g.text(1, 0, 'GIST-86', BRIGHT, KEYBG);
    aksharaText(g.buffer, 10, 0, title, AMBER, KEYBG);
    aksharaText(g.buffer, g.cols - aksharaWidth(right) - 1, 0, right, AMBER, KEYBG);
  }

  function center(y: number, str: string, fg: Color): void {
    aksharaText(g.buffer, Math.floor((g.cols - aksharaWidth(str)) / 2), y, str, fg);
  }

  function drawTitle(): void {
    header('अक्षर वर्षा', 'C-DAC style terminal');
    g.banner(Math.floor((g.cols - 49) / 2), 4, 'AKSHAR VARSHA', AMBER);
    center(11, 'अक्षर वर्षा', BRIGHT);
    center(13, 'rain of letters  ·  a typing game for the Devanagari terminal', DIM);
    const items: [string, string][] = [['१ खेलें', 'PLAY'], ['२ कोड चार्ट', 'ISCII CODE CHART'], ['३ परिचय', 'ABOUT THIS PROTOTYPE']];
    items.forEach(([dev, rom], i) => {
      const y = 17 + i * 2;
      const on = i === menu;
      const x = 26;
      g.text(x - 3, y, on ? '>>' : '  ', BRIGHT);
      const w = aksharaText(g.buffer, x, y, dev, on ? BRIGHT : AMBER);
      g.text(x + Math.max(w, 14) + 2, y, rom, on ? BRIGHT : DIM);
    });
    const lines = [
      'A game that might have shipped with a GIST card around 1986, to show off',
      'Devanagari on an ordinary terminal. The terminal, keyboard and code page',
      'are real. No game for them is known: this one is imagined.',
    ];
    lines.forEach((l, i) => g.text(Math.floor((g.cols - l.length) / 2), 26 + i, l, DIM));
    g.text(Math.floor((g.cols - 44) / 2), 31, '1 2 3 or arrows + ENTER  ·  ESC back to this menu', FAINT);
    drawKeyboard(36, undefined, 'dev');
  }

  function drawPlay(): void {
    header('अक्षर वर्षा', `स्तर ${'१२३४'[s.level]}  SCORE ${String(s.score).padStart(5, '0')}`);
    // Lamps (lives) as diyas.
    aksharaText(g.buffer, 1, 1, 'दीप', DIM);
    for (let i = 0; i < LAMPS; i++) g.text(6 + i * 2, 1, i < s.lamps ? '*' : '.', i < s.lamps ? BRIGHT : FAINT);
    const modeLabel = s.script === 'dev' ? 'लिपि देव' : 'SCRIPT ROM';
    g.rect(g.cols - 14, 1, 13, 1, ' ', AMBER, s.script === 'dev' ? KEYBG : hex('#002a10'));
    aksharaText(g.buffer, g.cols - 13, 1, modeLabel, s.script === 'dev' ? AMBER : GREEN, s.script === 'dev' ? KEYBG : hex('#002a10'));
    g.text(18, 1, `cleared ${s.cleared}  ·  wrong keys ${s.mistakes}`, FAINT);

    const t = target(s);
    for (const f of s.falling) {
      const y = Math.floor(f.y);
      const isT = f === t && s.typed.length > 0;
      const color = f.roman ? GREEN : AMBER;
      aksharaText(g.buffer, f.x, y, f.word.text, isT ? BRIGHT : color);
      if (isT) {
        // Underline the keyed part with its bytes.
        const done = aksharaWidth(decode(s.typed));
        g.rect(f.x, y - 1, Math.min(done, aksharaWidth(f.word.text)), 1, '_', BRIGHT);
      }
      if (!f.roman) g.text(f.x, y + 1, f.word.gloss, FAINT);
    }
    for (const b of s.bursts) g.text(Math.round(b.x), Math.floor(b.y), b.text, b.age < 0.6 ? BRIGHT : DIM);
    g.rect(0, s.ground, g.cols, 1, '=', s.wrong > 0 ? RED : DIM);

    // Input line: what the display shapes, and the bytes underneath.
    const y = s.ground + 2;
    g.text(1, y, '>', BRIGHT);
    const shown = decode(s.typed);
    const w = aksharaText(g.buffer, 3, y, shown, s.wrong > 0 ? RED : BRIGHT);
    if (blink % 1 < 0.6) g.char(3 + w, y, '_', BRIGHT);
    g.text(30, y, 'bytes', FAINT);
    g.text(36, y, s.typed.length ? s.typed.map(hex2).join(' ') : '--', AMBER);
    if (s.messageAge < 4) aksharaText(g.buffer, 1, y + 1, s.message, s.wrong > 0 ? RED : DIM);

    // Key hint: always on the first two levels, after a pause later.
    const nb = nextByte(s);
    const hint = nb && (s.level < 2 || s.idle > 2) ? nb : undefined;
    let hintKey: { key: string; shift: boolean } | undefined;
    if (hint) {
      if (hint.word.roman !== (s.script === 'rom')) g.text(g.cols - 26, y + 1, 'press TAB to switch script', BRIGHT);
      else if (hint.word.roman) hintKey = { key: String.fromCharCode(hint.byte).toLowerCase(), shift: false };
      else hintKey = keyForByte(hint.byte);
      if (hintKey && !hint.word.roman) {
        const c = isciiChar(hint.byte) ?? '';
        g.text(g.cols - 26, y, 'next', FAINT);
        aksharaText(g.buffer, g.cols - 21, y, c, BRIGHT);
        g.text(g.cols - 18, y, `${hex2(hint.byte)} = ${hintKey.shift ? 'SHIFT+' : ''}${hintKey.key.toUpperCase()}`, AMBER);
      }
    }
    drawKeyboard(s.ground + 5, hintKey, s.script);
    g.text(1, g.rows - 2, 'TAB script  ·  BACKSPACE un-key  ·  ESC pause', FAINT);

    if (s.over) {
      const bx = 20;
      const by = 9;
      g.rect(bx, by, 40, 9, ' ', AMBER, KEYBG);
      center(by + 1, 'खेल समाप्त', BRIGHT);
      center(by + 3, `GAME OVER  ·  score ${s.score}`, AMBER);
      center(by + 4, `${s.cleared} words  ·  ${s.mistakes} wrong keys`, DIM);
      center(by + 6, 'ENTER again  ·  ESC menu', BRIGHT);
    }
  }

  /** INSCRIPT chart: each key shows its US letter and what it types in the current script. */
  function drawKeyboard(top: number, hint: { key: string; shift: boolean } | undefined, script: Script): void {
    CHART_ROWS.forEach((row, r) => {
      const x0 = 4 + r * 2;
      [...row].forEach((k, i) => {
        const x = x0 + i * 6;
        const y = top + r * 3;
        const on = hint?.key === k;
        const bg = on ? (hint!.shift ? hex('#5a3000') : hex('#704000')) : KEYBG;
        g.rect(x, y, 5, 2, ' ', AMBER, bg);
        g.char(x, y + 1, k, on ? BRIGHT : DIM, bg);
        if (script === 'dev') {
          const sh = inscriptChar(shiftOf(k));
          const un = inscriptChar(k);
          if (sh) aksharaText(g.buffer, x + 2, y, sh, on && hint!.shift ? BRIGHT : DIM, bg);
          if (un) aksharaText(g.buffer, x + 2, y + 1, un, on && !hint!.shift ? BRIGHT : AMBER, bg);
        } else {
          g.char(x + 3, y + 1, baseKey(k).toUpperCase(), on ? BRIGHT : GREEN, bg);
        }
      });
    });
  }

  function drawChart(): void {
    header('कोड चार्ट', 'ISCII-91 · 8-bit page');
    g.text(2, 2, 'Lower half ASCII, upper half Devanagari in spoken order. Type to light bytes.', DIM);
    const x0 = 8;
    const y0 = 4;
    for (let c = 0; c < 16; c++) g.text(x0 + c * 4 + 1, y0, c.toString(16).toUpperCase(), FAINT);
    const rows = [2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15];
    const lit = new Set(chartBytes);
    const last = chartBytes[chartBytes.length - 1];
    rows.forEach((r, i) => {
      const y = y0 + 1 + i * 2 + (r >= 10 ? 3 : 0);
      g.text(x0 - 4, y, `${r.toString(16).toUpperCase()}x`, FAINT);
      for (let c = 0; c < 16; c++) {
        const b = r * 16 + c;
        const ch = isciiChar(b);
        const x = x0 + c * 4;
        const bg = b === last ? hex('#704000') : lit.has(b) ? hex('#3a2400') : undefined;
        if (bg !== undefined) g.rect(x, y, 3, 1, ' ', AMBER, bg);
        if (!ch) g.char(x + 1, y, '.', FAINT, bg);
        else if (b >= 0x80) aksharaText(g.buffer, x, y, ch, b === last ? BRIGHT : AMBER, bg);
        else g.char(x + 1, y, ch, b === last ? BRIGHT : r >= 4 ? GREEN : DIM, bg);
      }
    });
    g.text(x0, y0 + 13, '. . .  0x-1x, 8x-9x: control codes  ·  D9 INV, EF ATR, F0 EXT not drawn  . . .', FAINT);
    const y = y0 + 28;
    g.text(2, y, 'mode', FAINT);
    aksharaText(g.buffer, 7, y, chartScript === 'dev' ? 'देवनागरी (TAB)' : 'ROMAN (TAB)', chartScript === 'dev' ? AMBER : GREEN);
    g.text(2, y + 1, 'bytes', FAINT);
    g.text(8, y + 1, chartBytes.map(hex2).join(' ') || '--', AMBER);
    g.text(2, y + 2, 'shown', FAINT);
    aksharaText(g.buffer, 8, y + 2, decode(chartBytes), BRIGHT);
    aksharaText(g.buffer, 2, y + 4, 'Try  o f v : bytes द ि न in spoken order, drawn as दिन with ि first.', DIM);
    aksharaText(g.buffer, 2, y + 5, 'Try  & : one key, three bytes क ् ष, one akshara क्ष.  BACKSPACE un-keys.', DIM);
    drawKeyboard(y + 7, undefined, chartScript);
  }

  function drawAbout(): void {
    header('परिचय', 'about this prototype');
    const lines: [string, Color][] = [
      ['WHAT IS REAL', BRIGHT],
      ['  IIT Kanpur built an Integrated Devanagari Computer terminal in the early', AMBER],
      ['  1980s. GIST (Graphics and Intelligence-based Script Technology) followed,', AMBER],
      ['  carried forward by C-DAC: a card that let ordinary PCs and terminals show', AMBER],
      ['  Indian scripts. INSCRIPT (1986) put every Indic script on one keyboard', AMBER],
      ['  layout and ISCII (1988, 1991) put them in the top half of an 8-bit page.', AMBER],
      ['', AMBER],
      ['WHAT IS IMAGINED', BRIGHT],
      ['  No game written for these machines has been found. GIST went into word', AMBER],
      ['  processing, banks and government offices; home gaming in India ran on', AMBER],
      ['  imported English machines. Akshar Varsha, its name, its rules and the', AMBER],
      ['  idea that it shipped as a demo are all invented. It borrows its shape', AMBER],
      ['  from the falling-word typing tutors of the period.', AMBER],
      ['', AMBER],
      ['WHAT THE PLATFORM GIVES THE GAME', BRIGHT],
      ['  - one akshara drawn across two cells of the character grid', AMBER],
      ['  - bytes in spoken order, shapes in reading order: ि is keyed after द', AMBER],
      ['    but drawn before it', AMBER],
      ['  - the virama byte that folds two letters into one conjunct (क्ष, ज्ञ)', AMBER],
      ['  - two alphabets on one keyboard: TAB is the script switch', AMBER],
      ['', AMBER],
      ['STATUS', BRIGHT],
      ['  Unlisted prototype for discussion. Sources are thin; checking with', AMBER],
      ['  C-DAC archives and early IIT Kanpur people may yet turn up a real game,', AMBER],
      ['  which would then be reconstructed instead.', AMBER],
    ];
    lines.forEach(([l, c], i) => aksharaText(g.buffer, 4, 3 + i, l, c));
    g.text(4, 3 + lines.length + 2, 'ENTER or ESC back', FAINT);
  }
};
