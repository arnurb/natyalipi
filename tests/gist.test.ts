import { describe, expect, it } from 'vitest';
import { CellBuffer, aksharaText, aksharaWidth, aksharas, wideGlyph, widePart } from '../src';
import { decode, encode } from '../examples/sketches/gist/iscii';
import { inscriptBytes, keyForByte, shiftOf } from '../examples/sketches/gist/inscript';
import { LEVELS } from '../examples/sketches/gist/words';
import { newVarsha, stepVarsha, toggleScript, typeKey, type VarshaState } from '../examples/sketches/gist';
import { readFileSync } from 'node:fs';
import { demos } from '../examples/sketches';

describe('aksharas', () => {
  it('keeps conjuncts, vowel signs and nasal signs with their letter', () => {
    expect(aksharas('दिन')).toEqual(['दि', 'न']);
    expect(aksharas('क्षमा')).toEqual(['क्ष', 'मा']);
    expect(aksharas('प्रश्न')).toEqual(['प्र', 'श्न']);
    expect(aksharas('हिंदी')).toEqual(['हिं', 'दी']);
    expect(aksharas('राष्ट्र')).toEqual(['रा', 'ष्ट्र']);
    expect(aksharas('अक्षर GIST')).toEqual(['अ', 'क्ष', 'र', ' ', 'G', 'I', 'S', 'T']);
    expect(aksharas('क्')).toEqual(['क्']);
  });

  it('draws each akshara across two cells and reads back as text', () => {
    const b = new CellBuffer(12, 1);
    const w = aksharaText(b, 0, 0, 'दिन ok');
    expect(w).toBe(aksharaWidth('दिन ok'));
    expect(w).toBe(7);
    const [l, r] = wideGlyph('दि');
    expect(b.glyph[0]).toBe(l);
    expect(b.glyph[1]).toBe(r);
    expect(widePart(r)).toEqual({ text: 'दि', half: 1 });
    expect(b.toText().trimEnd()).toBe('दिन ok');
  });
});

describe('ISCII and INSCRIPT', () => {
  it('stores bytes in spoken order', () => {
    expect(encode('दिन')).toEqual([0xc4, 0xdb, 0xc6]);
    expect(encode('क्ष')).toEqual([0xb3, 0xe8, 0xd6]);
    expect(decode(encode('विद्या'))).toBe('विद्या');
  });

  it('encodes every game word', () => {
    for (const level of LEVELS) for (const w of level) expect(decode(encode(w.text))).toBe(w.text.normalize('NFD'));
  });

  it('types a conjunct key as several bytes', () => {
    expect(inscriptBytes('k')).toEqual([0xb3]);
    expect(inscriptBytes('&')).toEqual([0xb3, 0xe8, 0xd6]);
    expect(keyForByte(0xdb)).toEqual({ key: 'f', shift: false });
    expect(keyForByte(0xb4)).toEqual({ key: 'k', shift: true });
  });

  it('can type every Devanagari game word from single keys', () => {
    for (const level of LEVELS) for (const w of level) {
      if (/^[A-Z]+$/.test(w.text)) continue;
      for (const b of encode(w.text)) expect(keyForByte(b), `${w.text} ${b.toString(16)}`).toBeDefined();
    }
  });
});

function keyWord(s: VarshaState, text: string): void {
  for (const b of encode(text)) {
    const k = keyForByte(b)!;
    typeKey(s, k.shift ? shiftOf(k.key) : k.key);
  }
}

describe('Akshar Varsha', () => {
  it('clears a word keyed in spoken order and rejects visual order', () => {
    const s = newVarsha(3);
    s.falling = [{ word: { text: 'दिन', gloss: 'day' }, bytes: encode('दिन'), x: 5, y: 5, roman: false }];
    expect(typeKey(s, 'f')).toBe('wrong'); // ि first, as it is drawn: wrong
    expect(typeKey(s, 'o')).toBe('ok');
    expect(typeKey(s, 'f')).toBe('ok');
    expect(typeKey(s, 'v')).toBe('cleared');
    expect(s.falling).toHaveLength(0);
    expect(s.score).toBeGreaterThan(0);
  });

  it('needs the script switch for Roman words', () => {
    const s = newVarsha(3);
    s.falling = [{ word: { text: 'GIST', gloss: 'roman' }, bytes: encode('GIST'), x: 5, y: 5, roman: true }];
    expect(typeKey(s, 'g')).toBe('wrong');
    toggleScript(s);
    for (const ch of 'gis') expect(typeKey(s, ch)).toBe('ok');
    expect(typeKey(s, 't')).toBe('cleared');
  });

  it('loses a lamp when a word lands, and ends after three', () => {
    const s = newVarsha(5);
    for (let i = 0; i < 60 * 200 && !s.over; i++) stepVarsha(s, 1 / 60);
    expect(s.over).toBe(true);
    expect(s.lamps).toBe(0);
  });

  it('levels up as words are cleared', () => {
    const s = newVarsha(9);
    for (let n = 0; n < 40 && s.level < 3; n++) {
      stepVarsha(s, 0.01);
      const t = s.falling[0]!;
      if (t.roman) {
        toggleScript(s);
        for (const ch of t.word.text) typeKey(s, ch.toLowerCase());
        toggleScript(s);
      } else keyWord(s, t.word.text);
    }
    expect(s.level).toBe(3);
  });
});

describe('listing', () => {
  it('is an original game in the browser, kept out of the terminal', () => {
    const d = demos.find((x) => x.id === 'akshar-varsha')!;
    expect(d.section).toBe('games');
    expect(d.browserOnly).toBe(true);
    expect(d.blurb).toMatch(/^Counterfactual/);
  });

  it('sends the old prototype URL to the game', () => {
    expect(readFileSync('examples/gist-lab.html', 'utf8')).toContain('play.html?demo=akshar-varsha');
  });
});
