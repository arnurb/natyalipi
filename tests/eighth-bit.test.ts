import { describe, expect, it } from 'vitest';
import { demos } from '../examples/sketches';
import { layout } from '../examples/sketches/eighth-bit';
import {
  canReport, check, choices, file, flip, flipUnknown, hold, isHindi, matches, meaning, newNight, newWire, reading, sendReport, sum, unreadable, type NightState, type WireState,
} from '../examples/sketches/eighth-bit/rules';
import { NOTES, REPORT, WIRES } from '../examples/sketches/eighth-bit/story';
import { aksharaWidth } from '../src';

const byId = (id: string) => WIRES.find((x) => x.id === id)!;
const word = (id: string, text: string) => byId(id).words.find((x) => x.text === text)!;
/** Read every word as it was sent. */
const readRight = (s: WireState) => {
  s.up = s.wire.words.map(isHindi);
};
const flipWord = (s: WireState, text: string) => s.wire.words.forEach((x, i) => x.text === text && flip(s, i));

describe('the lost bit', () => {
  it('turns Hindi into the ASCII below it and leaves Roman alone', () => {
    expect(reading(word('mother', 'कल'), false)).toBe('3Q');
    expect(reading(word('kamal', 'छत'), false)).toBe('9B');
    expect(reading(word('kamal', 'पर'), false)).toBe('HO');
    expect(reading(word('kamal', 'खत'), false)).toBe('4B');
    expect(reading(word('kamal', 'मत'), false)).toBe('LB');
    expect(reading(word('inspector', 'तरह'), false)).toBe('BOX');
    for (const x of WIRES) for (const t of x.words) expect(reading(t, isHindi(t))).toBe(t.text.normalize('NFD'));
  });

  it('leaves printable characters only, so every wire can be shown', () => {
    for (const x of WIRES) for (const t of x.words) expect(reading(t, false)).toMatch(/^[\x21-\x7e]+$/);
  });

  it('gives a second meaning only to words that read both ways', () => {
    const both = new Set(WIRES.flatMap((x) => x.words.filter((t) => t.other).map((t) => t.text)));
    expect([...both].sort()).toEqual(['तरह', 'खत', 'छत', 'पर', 'मत'].sort());
  });
});

describe('the check', () => {
  it('fits every honest wire read as it was sent', () => {
    for (const x of WIRES.filter((x) => !x.typedAsJunk)) {
      const s = newWire(x);
      readRight(s);
      expect(matches(s), x.id).toBe(true);
      expect(unreadable(s), x.id).toBe(0);
    }
  });

  it('catches one three-letter word but not a two-letter one', () => {
    const a = newWire(byId('inspector'));
    readRight(a);
    flipWord(a, 'तरह');
    expect(unreadable(a)).toBe(0);
    expect(Math.abs(sum(a) - check(a.wire))).toBe(0x80);
    const b = newWire(byId('kamal'));
    readRight(b);
    for (const t of ['छत', 'पर', 'खत', 'मत']) flipWord(b, t);
    expect(unreadable(b)).toBe(0);
    expect(matches(b)).toBe(true);
  });

  it('never fits the forged wire while it can be read, and fits it as typed', () => {
    const x = byId('confession');
    const dont = x.words.findIndex((t) => t.other);
    for (const alt of [false, true]) {
      const s = newWire(x);
      readRight(s);
      if (alt) flip(s, dont);
      expect(unreadable(s)).toBe(0);
      expect(matches(s)).toBe(false);
    }
    expect(matches(newWire(x))).toBe(true);
  });

  it('refuses an untouched wire', () => {
    for (const x of WIRES) {
      const n = newNight();
      n.wires = [newWire(x)];
      expect(file(n, n.wires[0]!).ok, x.id).toBe(false);
    }
  });
});

/** Play the evidence through, misreading the given words of Kamal's wire. */
function playEvidence(misread: string[] = []): NightState {
  const n = newNight();
  for (let i = 0; i < 6; i++) {
    const s = n.wires[i]!;
    expect(s.wire).toBe(WIRES[i]);
    readRight(s);
    if (s.wire.id === 'kamal') for (const t of misread) flipWord(s, t);
    if (s.wire.typedAsJunk) {
      expect(file(n, s).ok).toBe(false);
      expect(hold(n, s).ok).toBe(true);
      expect(matches(s)).toBe(true);
    } else {
      expect(hold(n, s).ok).toBe(false);
      expect(file(n, s).ok).toBe(true);
    }
  }
  return n;
}

describe('turning over every ?', () => {
  it('does the plain work but falls for the words that read both ways', () => {
    const wrong = (id: string) => {
      const s = newWire(byId(id));
      flipUnknown(s);
      expect(unreadable(s), id).toBe(0);
      return s.wire.words.filter((t, i) => s.up[i] !== isHindi(t)).map((t) => t.text);
    };
    expect(wrong('mother')).toEqual([]);
    expect(wrong('inspector')).toEqual(['तरह']);
    expect(wrong('kamal')).toEqual(['छत', 'पर', 'खत', 'मत']);
    expect(wrong('master')).toEqual(['छत', 'पर', 'खत']);
    expect(wrong('linelog')).toEqual([]);
  });
});

describe('the night', () => {
  it('can be solved, and ends with the wire home', () => {
    const n = playEvidence();
    expect(canReport(n)).toBe(true);
    n.report = REPORT.map((f) => f.answer);
    REPORT.forEach((f, i) => expect(choices(n, i)).toContain(f.answer));
    expect(sendReport(n).ok).toBe(true);
    const last = n.wires[6]!;
    expect(last.wire.id).toBe('home');
    flipUnknown(last);
    expect(file(n, last).ok).toBe(true);
    expect(n.done).toBe(true);
  });

  it('keeps the right answers off the report until the wire is read right', () => {
    const n = playEvidence(['छत', 'पर', 'खत', 'मत']);
    expect(choices(n, 0)).toContain('in goods bay 9B');
    expect(choices(n, 0)).not.toContain(REPORT[0]!.answer);
    n.report = REPORT.map((f, i) => (choices(n, i).includes(f.answer) ? f.answer : choices(n, i)[0]!));
    const r = sendReport(n);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('3 of 5');
    expect(r.message).toContain('20:40');
    // Reading it again opens the wire, and the right answer appears.
    flipWord(n.wires[2]!, 'खत');
    expect(canReport(n)).toBe(false);
    expect(file(n, n.wires[2]!).ok).toBe(true);
    expect(choices(n, 1)).toContain(REPORT[1]!.answer);
    expect(n.wires).toHaveLength(6);
  });

  it('will not send an unfinished or early report', () => {
    expect(sendReport(newNight()).ok).toBe(false);
    expect(sendReport(playEvidence()).message).toMatch(/every line/);
  });
});

describe('the screen', () => {
  it('fits every wire on its form', () => {
    for (const x of WIRES) {
      const spots = layout(newWire(x));
      expect(Math.max(...spots.map((p) => p.y + 1)), x.id).toBeLessThan(21);
      for (const p of spots) expect(p.x + p.w).toBeLessThanOrEqual(75);
    }
  });

  it('fits the notes, and has a gloss for each word as sent', () => {
    for (const l of NOTES) expect(aksharaWidth(l)).toBeLessThanOrEqual(74);
    for (const x of WIRES) for (const t of x.words) expect(meaning(t, isHindi(t))).toBeTruthy();
  });

  it('is listed with the ISCII games and says it is counterfactual', () => {
    const d = demos.find((x) => x.id === 'eighth-bit')!;
    expect(d.section).toBe('iscii');
    expect(d.browserOnly).toBe(true);
    expect(d.blurb).toMatch(/^Counterfactual/);
  });
});
