import { type Color, HintLadder, PauseMenu, type Sketch, type SketchSetup, aksharaText, aksharaWidth, hex, shade } from '../../../src';
import { hex2, isciiChar } from '../gist/iscii';
import { type WireState, canReport, check, choices, choose, file, flip, flipUnknown, hold, matches, meaning, newNight, reading, sendReport, strip, sum, tidyReport } from './rules';
import { ENDING, NOTES, REPORT } from './story';

/**
 * The Eighth Bit (आठवाँ बिट): a COUNTERFACTUAL mystery for an ISCII terminal.
 *
 * ISCII keeps Indian letters in the upper half of an 8-bit page, so a
 * seven-bit line turns क (B3) into "3" (33). The player is a night operator
 * who raises the lost bit again, word by word. One bit per letter is all that
 * is missing, but it cannot be computed back: छत "roof" and the label 9B are
 * the same seven bits, and the checksum is blind to words of two letters.
 *
 * ISCII and the lost bit are real. The office, its line, the check and the
 * story are invented, and no game like this is known from the time.
 *
 * Rules are in rules.ts and the wires in story.ts; this file is the screen.
 */

export const EIGHTH_BIT_BINDINGS = {
  pause: ['Escape'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  ok: ['Enter', 'Space'],
  fire: ['Enter', 'Space'],
  tab: ['Tab'],
  typing: ['Slash', 'Backspace'],
};

const TEXT = hex('#d8cba8');
const DIM = shade(TEXT, 0.62);
const FAINT = shade(TEXT, 0.42);
const BRIGHT = hex('#fff6da');
const BAR = hex('#2b2417');
const PAPER = hex('#e6d8b2');
const INK = hex('#2f2417');
const PALE = hex('#85744f');
const RED = hex('#a3200f');
const PICK = hex('#f7c04a');
const GOOD = hex('#7fd48a');
const BAD = hex('#ff8a6a');
const GREEN_INK = hex('#1f6b34');

/** The telegram form on screen. */
const FORM = { x: 2, y: 3, w: 76, h: 21 };
const BODY_Y = FORM.y + 6;
const LETTERS_PER_SECOND = 28;

export interface Spot {
  x: number;
  y: number;
  w: number;
}

/** Cells a word needs whichever way it is read, so the form does not move when a bit is raised. */
function wordWidth(s: WireState, i: number): number {
  const word = s.wire.words[i]!;
  return Math.max(...[true, false].map((up) => Math.max(aksharaWidth(reading(word, up)), (meaning(word, up) ?? '?').length)));
}

/** Where each word sits on the form. */
export function layout(s: WireState): Spot[] {
  const left = FORM.x + 3;
  const right = FORM.x + FORM.w - 3;
  let x = left;
  let y = BODY_Y;
  return s.wire.words.map((_, i) => {
    const w = wordWidth(s, i);
    if (x + w > right) {
      x = left;
      y += 3;
    }
    const spot = { x, y, w };
    x += w + 2;
    return spot;
  });
}

/** Break text into lines, counting a Devanagari akshara as two cells. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const part of text.split(' ')) {
    if (line && aksharaWidth(line) + 1 + aksharaWidth(part) > width) {
      lines.push(line);
      line = part;
    } else line = line ? `${line} ${part}` : part;
  }
  return line ? [...lines, line] : lines;
}

type Screen = 'title' | 'about' | 'notes' | 'chart' | 'desk' | 'report' | 'end';

export const eighthBit: SketchSetup = (g: Sketch) => {
  let screen: Screen = 'title';
  let menu = 0;
  let n = newNight();
  let at = 0; // wire on the desk
  let cursor = 0;
  let field = 0;
  let message = '';
  let tone: 'plain' | 'good' | 'bad' = 'plain';
  /** Seconds since the wire on the desk began to print. */
  let printed = 0;
  let clock = 0;
  const seen = new Set<string>();
  const ladders = new Map<string, HintLadder>();
  const pause = new PauseMenu({ cols: g.cols, rows: g.rows, credits: g.credits });

  const keys = (...codes: string[]) => codes.some((c) => g.input.pressed(c));
  const wire = () => n.wires[at]!;
  const ladder = (s: WireState) => {
    let l = ladders.get(s.wire.id);
    if (!l) ladders.set(s.wire.id, (l = new HintLadder(s.wire.hints)));
    return l;
  };
  const say = (text: string, t: typeof tone = 'plain') => {
    message = text;
    tone = t;
  };
  const letters = (s: WireState) => s.wire.words.reduce((a, w) => a + strip(w.text).length + 1, 0);
  const printing = () => printed * LETTERS_PER_SECOND < letters(wire());

  function show(i: number): void {
    at = i;
    cursor = 0;
    const s = wire();
    if (!seen.has(s.wire.id)) {
      seen.add(s.wire.id);
      printed = 0;
      say(s.wire.arrive);
    } else {
      printed = 1e6;
      say(s.status === 'open' ? s.wire.arrive : s.status === 'held' ? 'On hold. The check fits with every bit down: it was typed as symbols.' : 'Filed. You can still change a word and file it again.');
    }
  }

  function restart(): void {
    n = newNight();
    seen.clear();
    ladders.clear();
    field = 0;
    show(0);
    screen = 'notes';
  }

  /** After filing or holding: say what it meant. The next wire waits for the player to turn to it. */
  function settle(ok: boolean, text: string): void {
    if (ok) {
      say(text, 'good');
      g.jingle([523, 784], { step: 0.08, volume: 0.2 });
    } else {
      say(text, 'bad');
      ladder(wire()).fail();
      g.beep({ freq: 130, duration: 0.15, wave: 'square', volume: 0.15 });
    }
  }

  function toggle(i: number): void {
    const s = wire();
    if (s.status === 'held') return say('This one is on hold. It stays as it was typed.');
    if (s.status === 'filed') say('You are reading this one again. Press ENTER to file it when you are done.');
    flip(s, i);
    tidyReport(n);
    g.beep({ freq: s.up[i] ? 880 : 440, duration: 0.04, volume: 0.15 });
  }

  /** Move to the nearest word on the next or previous line. */
  function moveLine(dir: number): void {
    const spots = layout(wire());
    const here = spots[cursor]!;
    let best = -1;
    spots.forEach((p, i) => {
      if (p.y !== here.y + dir * 3) return;
      if (best < 0 || Math.abs(p.x - here.x) < Math.abs(spots[best]!.x - here.x)) best = i;
    });
    if (best >= 0) cursor = best;
  }

  function updateDesk(dt: number): void {
    const s = wire();
    const typed = g.input.typed.toLowerCase();
    if (printing()) {
      const before = Math.floor(printed * LETTERS_PER_SECOND);
      printed += dt;
      if (Math.floor(printed * LETTERS_PER_SECOND) !== before && before % 3 === 0) g.beep({ freq: 1500, duration: 0.012, volume: 0.05 });
      if (keys('Enter', 'Space') || g.pointer.pressed) printed = 1e6;
      return;
    }
    ladder(s).tick(dt);
    const count = s.wire.words.length;
    if (keys('ArrowLeft')) cursor = (cursor + count - 1) % count;
    if (keys('ArrowRight')) cursor = (cursor + 1) % count;
    if (keys('ArrowUp')) moveLine(-1);
    if (keys('ArrowDown')) moveLine(1);
    if (g.pointer.pressed) {
      const px = Math.floor(g.pointer.x);
      const py = Math.floor(g.pointer.y);
      const hit = layout(s).findIndex((p) => px >= p.x && px < p.x + p.w && py >= p.y && py <= p.y + 1);
      if (hit >= 0) {
        if (hit === cursor) toggle(hit);
        cursor = hit;
      } else if (py === 1) {
        const tab = Math.floor((px - 2) / 6);
        if (tab >= 0 && tab < n.wires.length) return show(tab);
      }
    }
    if (keys('Space')) toggle(cursor);
    else if (keys('Enter')) {
      const r = file(n, s);
      settle(r.ok, r.message);
      if (n.done) screen = 'end';
    } else if (keys('Tab')) show((at + 1) % n.wires.length);
    else if (typed.includes('a') && s.status !== 'held') {
      flipUnknown(s);
      tidyReport(n);
      g.beep({ freq: 660, duration: 0.06, volume: 0.15 });
    } else if (typed.includes('x')) {
      const r = hold(n, s);
      settle(r.ok, r.message);
    } else if (typed.includes('h') || typed.includes('?')) {
      const l = ladder(s);
      l.reveal();
      say(`${l.label}: ${l.current ?? 'nothing more to add.'}`);
    } else if (typed.includes('n')) screen = 'notes';
    else if (typed.includes('c')) screen = 'chart';
    else if (typed.includes('r')) {
      if (canReport(n)) {
        tidyReport(n);
        screen = 'report';
        say('Up and down pick a line, left and right change it. ENTER sends the report.');
      } else say(n.solved ? 'The report has gone.' : 'You do not have enough to report yet. Deal with every wire first.');
    } else {
      const d = Number(typed[0]);
      if (d >= 1 && d <= n.wires.length) show(d - 1);
    }
  }

  function updateReport(): void {
    if (keys('Escape')) {
      screen = 'desk';
      show(at);
      return;
    }
    if (keys('ArrowUp')) field = (field + REPORT.length - 1) % REPORT.length;
    if (keys('ArrowDown')) field = (field + 1) % REPORT.length;
    const step = keys('ArrowRight', 'Space') ? 1 : keys('ArrowLeft') ? -1 : 0;
    if (step) {
      choose(n, field, step);
      g.beep({ freq: 600, duration: 0.03, volume: 0.12 });
    }
    if (keys('Enter')) {
      const r = sendReport(n);
      settle(r.ok, r.message);
      if (r.ok) {
        screen = 'desk';
        show(n.wires.length - 1);
      }
    }
  }

  g.update = (dt) => {
    clock += dt;
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') restart();
      else if (a === 'title') screen = 'title';
      return;
    }
    if (screen === 'title') {
      if (keys('ArrowUp', 'ArrowDown')) menu = 1 - menu;
      const typed = g.input.typed;
      const pick = typed.includes('1') ? 0 : typed.includes('2') ? 1 : keys('Enter', 'Space') ? menu : -1;
      if (pick === 0) {
        restart();
        g.jingle([330, 330, 494], { step: 0.09, volume: 0.2 });
      } else if (pick === 1) screen = 'about';
      return;
    }
    if (screen === 'about' || screen === 'end') {
      if (keys('Enter', 'Space', 'Escape')) screen = 'title';
      return;
    }
    if (screen === 'notes' || screen === 'chart') {
      if (keys('Enter', 'Space', 'Escape') || g.pointer.pressed || /[nc]/i.test(g.input.typed)) screen = 'desk';
      return;
    }
    if (screen === 'report') return updateReport();
    if (keys('Escape')) return pause.show();
    updateDesk(dt);
  };

  // -------------------------------------------------------------- drawing

  const put = (x: number, y: number, str: string, fg: Color, bg?: Color) => aksharaText(g.buffer, x, y, str, fg, bg);
  const center = (y: number, str: string, fg: Color) => put(Math.floor((g.cols - aksharaWidth(str)) / 2), y, str, fg);

  g.draw = () => {
    g.clear(' ', TEXT);
    if (screen === 'title') drawTitle();
    else if (screen === 'about') drawAbout();
    else if (screen === 'notes') drawNotes();
    else if (screen === 'chart') drawChart();
    else if (screen === 'report') drawReport();
    else if (screen === 'end') drawEnd();
    else drawDesk();
    if (pause.open) pause.draw(g.buffer);
    const label = ' COUNTERFACTUAL · ISCII is real, this office and its wires are imagined ';
    g.text(Math.floor((g.cols - label.length) / 2), g.rows - 1, label, hex('#17130b'), DIM);
  };

  function bar(title: string, right: string): void {
    g.rect(0, 0, g.cols, 1, ' ', TEXT, BAR);
    put(1, 0, title, BRIGHT, BAR);
    put(g.cols - aksharaWidth(right) - 1, 0, right, DIM, BAR);
  }

  function drawTitle(): void {
    bar('CHANDANGHAT TELEGRAPH OFFICE', '9 August 1992');
    g.banner(Math.floor((g.cols - 27) / 2), 4, 'EIGHTH', BRIGHT);
    g.banner(Math.floor((g.cols - 15) / 2), 10, 'BIT', BRIGHT);
    center(17, 'आठवाँ बिट', PICK);
    // The whole game in one word: छत loses its top bit and arrives as 9B.
    const phase = clock % 6;
    const up = phase < 3;
    const x = 22;
    g.rect(x, 20, 36, 8, ' ', INK, PAPER);
    [0xb9, 0xc2].forEach((b, i) => {
      const y = 21 + i * 2;
      const shown = up ? b : b & 0x7f;
      put(x + 3, y, isciiChar(shown) ?? '', up ? RED : INK, PAPER);
      g.text(x + 9, y, up ? '1' : '0', up ? PAPER : INK, up ? RED : PICK);
      g.text(x + 11, y, (b & 0x7f).toString(2).padStart(7, '0'), INK, PAPER);
      g.text(x + 21, y, `= ${hex2(shown)}`, PALE, PAPER);
    });
    put(x + 3, 26, up ? 'sent:     छत  roof' : 'received: 9B  ...bay 9B?', up ? RED : INK, PAPER);
    ['1  START THE NIGHT SHIFT', '2  WHAT IS REAL, WHAT IS NOT'].forEach((item, i) => {
      g.text(25, 31 + i * 2, `${menu === i ? '>' : ' '} ${item}`, menu === i ? BRIGHT : DIM);
    });
    center(37, 'A mystery in seven telegrams. No Hindi needed: every word has a gloss.', DIM);
    center(40, 'arrows and ENTER', FAINT);
  }

  function drawDesk(): void {
    const s = wire();
    bar('NIGHT DESK', `${n.wires.filter((x) => x.status !== 'open').length} of ${n.wires.length} wires dealt with`);
    n.wires.forEach((x, i) => {
      const on = i === at;
      const mark = x.status === 'filed' ? '+' : x.status === 'held' ? 'x' : seen.has(x.wire.id) ? ' ' : '!';
      const fresh = mark === '!' && clock % 1 < 0.6;
      g.text(2 + i * 6, 1, ` ${i + 1} ${mark} `, on ? INK : fresh ? PICK : DIM, on ? PAPER : BAR);
    });
    if (canReport(n)) g.text(g.cols - 21, 1, ' R  WRITE THE REPORT', clock % 1 < 0.6 ? PICK : DIM);
    drawForm(s);
    drawBits(s);
    wrap(message, 76).slice(0, 3).forEach((l, i) => put(2, 37 + i, l, tone === 'good' ? GOOD : tone === 'bad' ? BAD : TEXT));
    g.text(2, 42, 'SPACE raise or drop   A turn over every ?   ENTER file   X hold   TAB next', DIM);
    g.text(2, 43, 'ARROWS move   N notes   C code chart   H hint   ESC pause', ladder(s).stuck && clock % 1 < 0.5 ? BRIGHT : FAINT);
  }

  function drawForm(s: WireState): void {
    const { x, y, w, h } = FORM;
    g.rect(x, y, w, h, ' ', INK, PAPER);
    g.text(x + 3, y + 1, 'TELEGRAM', INK, PAPER);
    put(x + 13, y + 1, 'तार', PALE, PAPER);
    g.text(x + w - 16, y + 1, `HANDED IN ${s.wire.time}`.padStart(13), PALE, PAPER);
    g.text(x + 3, y + 2, `FROM  ${s.wire.from}`, PALE, PAPER);
    g.text(x + 3, y + 3, `TO    ${s.wire.to}`, PALE, PAPER);
    g.rect(x + 2, y + 4, w - 4, 1, '-', PALE, PAPER);
    let left = Math.floor(printed * LETTERS_PER_SECOND);
    const busy = printing();
    layout(s).forEach((p, i) => {
      if (left <= 0) return;
      const word = s.wire.words[i]!;
      const up = s.up[i]!;
      const shown = reading(word, up);
      const on = i === cursor && !busy;
      const bg = on ? PICK : PAPER;
      if (on) g.rect(p.x, p.y, p.w, 2, ' ', INK, PICK);
      put(p.x, p.y, busy ? shown.slice(0, left) : shown, up ? RED : INK, bg);
      if (!busy) g.text(p.x, p.y + 1, meaning(word, up) ?? '?', meaning(word, up) ? (on ? INK : PALE) : RED, bg);
      left -= shown.length + 1;
    });
    if (busy) return;
    const fy = y + h - 2;
    g.rect(x + 2, fy - 1, w - 4, 1, '-', PALE, PAPER);
    g.text(x + 3, fy, `CHECK ${hex2(check(s.wire))}`, INK, PAPER);
    const ok = matches(s);
    g.text(x + 15, fy, `SUM AS YOU READ IT ${hex2(sum(s))}`, INK, PAPER);
    g.text(x + 39, fy, ok ? 'match' : 'no match', ok ? GREEN_INK : RED, PAPER);
    if (s.status !== 'open') g.text(x + w - 13, fy, s.status === 'filed' ? '[ FILED ]' : '[ ON HOLD ]', s.status === 'filed' ? GREEN_INK : RED, PAPER);
  }

  /** The word under the cursor, letter by letter, with its eighth bit. */
  function drawBits(s: WireState): void {
    if (printing()) return;
    const y0 = 26;
    const word = s.wire.words[cursor]!;
    const up = s.up[cursor]!;
    g.text(4, y0, 'received', FAINT);
    g.text(20, y0, 'eighth bit + seven', FAINT);
    g.text(45, y0, 'bit down', up ? FAINT : BRIGHT);
    g.text(58, y0, 'bit up', up ? BRIGHT : FAINT);
    strip(word.text).slice(0, 8).forEach((b, i) => {
      const y = y0 + 1 + i;
      const high = isciiChar(b | 0x80) ?? '□';
      g.char(7, y, String.fromCharCode(b), TEXT);
      g.text(23, y, up ? ' 1 ' : ' 0 ', up ? BRIGHT : INK, up ? RED : PICK);
      g.text(28, y, b.toString(2).padStart(7, '0'), TEXT);
      g.text(45, y, `${hex2(b)}  ${String.fromCharCode(b)}`, up ? FAINT : BRIGHT);
      g.text(58, y, hex2(b | 0x80), up ? BRIGHT : FAINT);
      put(62, y, high, up ? BRIGHT : FAINT);
    });
  }

  function drawNotes(): void {
    bar("SAVITA'S NOTES", 'ENTER to the desk');
    g.rect(1, 3, 78, 31, ' ', INK, PAPER);
    NOTES.forEach((l, i) => put(4, 5 + i, l, INK, PAPER));
    center(37, 'Press N at the desk to read these again.', DIM);
  }

  function drawChart(): void {
    bar('CODE CHART', 'ENTER to the desk');
    center(2, 'What arrives, and what it was if the eighth bit was up', DIM);
    const list: number[] = [];
    for (let b = 0x21; b < 0x7f; b++) if (isciiChar(b | 0x80)) list.push(b);
    const rows = 16;
    list.forEach((b, i) => {
      const x = 5 + Math.floor(i / rows) * 12;
      const y = 5 + (i % rows) * 2;
      g.char(x, y, String.fromCharCode(b), BRIGHT);
      g.text(x + 2, y, '>', FAINT);
      put(x + 4, y, isciiChar(b | 0x80)!, PICK);
    });
    center(39, 'Spaces have no upper half, so the gaps between words always survive.', DIM);
  }

  function drawReport(): void {
    bar('REPORT TO INSPECTOR JOSHI', 'ESC back to the wires');
    g.rect(2, 4, 76, 24, ' ', INK, PAPER);
    g.text(5, 6, 'TO    BARKHEDA POLICE, INSPECTOR JOSHI', PALE, PAPER);
    g.rect(4, 8, 72, 1, '-', PALE, PAPER);
    REPORT.forEach((f, i) => {
      const y = 10 + i * 3;
      const on = i === field;
      const v = n.report[i];
      g.text(5, y, f.label, INK, PAPER);
      g.rect(38, y, 37, 1, ' ', INK, on ? PICK : PAPER);
      g.text(39, y, on ? '<' : ' ', RED, on ? PICK : PAPER);
      g.text(41, y, v || '. . . . . . . . .', v ? RED : PALE, on ? PICK : PAPER);
      g.text(73, y, on ? '>' : ' ', RED, on ? PICK : PAPER);
    });
    wrap(message, 72).slice(0, 4).forEach((l, i) => put(4, 31 + i, l, tone === 'bad' ? BAD : TEXT));
    g.text(4, 38, 'Some of these choices come from how you read the wires.', FAINT);
    g.text(4, 42, 'UP DOWN line   LEFT RIGHT choose   ENTER send   ESC back to the wires', DIM);
  }

  function drawEnd(): void {
    bar('CHANDANGHAT TELEGRAPH OFFICE', '10 August 1992');
    center(6, 'कल घर आ रहा हूँ । कमल', PICK);
    center(8, '"I am coming home tomorrow. Kamal."', TEXT);
    let y = 12;
    for (const part of ENDING) {
      for (const l of wrap(part, 70)) put(5, y++, l, TEXT);
      y++;
    }
    const hints = [...ladders.values()].reduce((a, l) => a + l.shown, 0);
    center(29, `reports sent: ${n.reportsSent}   hints taken: ${hints}`, DIM);
    center(33, 'ENTER for the title', BRIGHT);
  }

  function drawAbout(): void {
    bar('WHAT IS REAL, WHAT IS NOT', 'ENTER back');
    const lines: [string, Color][] = [
      ['REAL', BRIGHT],
      ['  ISCII, Indian Standard IS 13194 of 1991, keeps ASCII in the lower half', TEXT],
      ['  of an 8-bit page and Indian letters in the upper half. Clear the eighth', TEXT],
      ['  bit of क (B3) and you get 33, the character 3. Every garbled word in', TEXT],
      ['  this game is what the real code gives, including छत, roof, as 9B.', TEXT],
      ['', TEXT],
      ['  Lines and mail systems that passed only seven bits were common. The', TEXT],
      ['  standard had an answer: a control code, SI, to switch a seven-bit line', TEXT],
      ['  into Indian script. The line in this story ignores it.', TEXT],
      ['', TEXT],
      ['  Russia\'s KOI8 placed its letters so that text stayed roughly readable', TEXT],
      ['  after losing the bit. ISCII is in the order of the Indian alphabet, so', TEXT],
      ['  its text does not.', TEXT],
      ['', TEXT],
      ['NOT REAL', BRIGHT],
      ['  The offices, the people, the crime, this line and its check are made', TEXT],
      ['  up. We know of no game like this from the time.', TEXT],
      ['', TEXT],
      ['  Telex did not garble Hindi this way. The standard says that Hindustan', TEXT],
      ['  Teleprinters brought out a Roman and Devanagari telex machine in 1987,', TEXT],
      ['  and that it sent each 8-bit letter as two 5-bit ones. It used ISSCII-83,', TEXT],
      ['  the code that came before ISCII. The computer link in this office is', TEXT],
      ['  our invention.', TEXT],
      ['', TEXT],
      ['  India sent its last public telegrams in July 2013.', TEXT],
      ['', TEXT],
      ['SOURCES', BRIGHT],
      ['  IS 13194:1991, foreword, clauses 1 and 5, annex H. Wikipedia on KOI8-R.', DIM],
      ['  Open magazine, "The Last Days of the Telegram".', DIM],
    ];
    lines.forEach(([l, c], i) => put(3, 3 + i, l, c));
  }
};
