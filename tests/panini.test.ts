import { describe, expect, it } from 'vitest';
import { headless, wrapText } from '../src';
import { demos } from '../examples/sketches';
import { PANINI_SCREEN, moveRule, newPlay, panini, pickSquare, pickVarga, run, setCode, toggle } from '../examples/sketches/panini';
import { LEVELS } from '../examples/sketches/panini/levels';
import { derive, isCarried, rule, ruleWeight, sutra, weight } from '../examples/sketches/panini/rules';
import { code, codeLabel, devanagari, expand, half, isciiHex, matras, parse, roman } from '../examples/sketches/panini/sounds';

const sounds = (c: string) => expand(code(c)).join(' ');
const out = (word: string, rules: ReturnType<typeof rule>[], mode: 'open' | 'tape' = 'open') => derive(parse(word), rules, mode).output;

describe('sounds and codes', () => {
  it('reads aspirates and diphthongs as one sound', () => {
    expect(parse('buddha')).toEqual(['b', 'u', 'd', 'dh', 'a']);
    expect(parse('eka+eka')).toEqual(['e', 'k', 'a', '+', 'e', 'k', 'a']);
    expect(parse('ekaika')).toEqual(['e', 'k', 'ai', 'k', 'a']);
  });

  it('expands the codes as the tradition does', () => {
    expect(sounds('iK')).toBe('i u ṛ ḷ');
    expect(sounds('aC')).toBe('a i u ṛ ḷ e o ai au');
    expect(sounds('eC')).toBe('e o ai au');
    expect(sounds('yaṆ')).toBe('y v r l');
    expect(sounds('ñaM')).toBe('ñ m ṅ ṇ n');
    expect(sounds('jhaṢ')).toBe('jh bh gh ḍh dh');
    expect(sounds('jaŚ')).toBe('j b g ḍ d');
    expect(sounds('khaR')).toBe('kh ph ch ṭh th c ṭ t k p ś ṣ s');
    expect(sounds('caR')).toBe('c ṭ t k p ś ṣ s');
    expect(expand(code('haL'))).toHaveLength(33); // every consonant, h counted once
    expect(expand(code('jhaL'))).toHaveLength(24);
    expect(sounds('cU')).toBe('c ch j jh ñ');
    for (const c of ['iK', 'jhaL', 'cU', 'dh', 'guṇa']) expect(codeLabel(code(c))).toBe(c);
  });

  it('counts length in mātrās', () => {
    expect(matras('iK')).toBe(1.5);
    expect(matras('yaṆ')).toBe(2);
    expect(matras('dīrgha')).toBe(4.5);
    expect([half(0), half(0.5), half(5), half(5.5)]).toEqual(['0', '½', '5', '5½']);
  });

  it('spells in Devanagari and ISCII', () => {
    expect(devanagari(parse('dadhyatra'))).toBe('दध्यत्र');
    expect(devanagari(parse('maharṣi'))).toBe('महर्षि');
    expect(devanagari(parse('dadhi+atra'))).toBe('दधि + अत्र');
    expect(isciiHex(parse('dadhi'))).toBe('C4 C5 DB');
    expect(isciiHex(parse('dadhyatra'))).toBe('C4 C5 E8 CD C2 E8 CF');
    expect(isciiHex(parse('ḷ'))).toBe('A6 E9'); // vocalic l is i plus nukta in ISCII-91
  });
});

describe('the machine', () => {
  it('swaps each sound for the nearest, or by position when none is near', () => {
    const yan = rule('iK', 'yaṆ', { before: 'aC' });
    expect(out('madhu+atra', [yan])).toBe('madhvatra');
    expect(out('kartṛ+artha', [yan])).toBe('kartrartha');
    expect(out('yuj-ta', [rule('cU', 'kU', { before: 'jhaL' })])).toBe('yugta');
  });

  it('lets the lower rule win a quarrel', () => {
    const guna = rule('a', 'guṇa', { before: 'aC', fuse: true });
    const vrddhi = rule('a', 'vṛddhi', { before: 'eC', fuse: true });
    expect(out('eka+eka', [guna, vrddhi])).toBe('ekaika');
    expect(out('eka+eka', [vrddhi, guna])).toBe('ekeka');
    expect(derive(parse('eka+eka'), [guna, vrddhi], 'open').steps[0]).toMatchObject({ rule: 1, beaten: [0] });
  });

  it('runs a tape once, in order', () => {
    const l = LEVELS.at(-1)!;
    const [kutva, ...rest] = l.solution;
    expect(out('sat+jana', l.solution, 'tape')).toBe('sajjana');
    expect(out('sat+jana', [...rest.slice(0, 3), kutva!, ...rest.slice(3)], 'tape')).toBe('sagjana');
  });

  it('stops when rules go round for ever', () => {
    const d = derive(parse('iti'), [rule('t', 'd'), rule('d', 't')], 'open');
    expect(d.jammed).toBe(true);
  });

  it('ignores an unfinished rule', () => {
    expect(out('iti+ādi', [{ target: code('i') }])).toBe('itiādi');
    expect(out('deva+indra', [{ target: code('a'), put: code('guṇa'), fuse: true }])).toBe('devaindra');
  });

  it('carries repeated parts down for free', () => {
    const rules = LEVELS[6]!.solution;
    expect(isCarried(rules, 1, 'before')).toBe(true);
    expect(ruleWeight(rules, 0)).toBe(5);
    expect(sutra(rules, 0)).toBe('iK-aḥ yaṆ aC-i');
    expect(sutra(rules, 1)).toContain('(aC-i)');
  });
});

describe('puzzles', () => {
  for (const [i, l] of LEVELS.entries()) {
    it(`${i + 1}. ${l.name}: the reference rules make every word`, () => {
      expect(l.solution).toHaveLength(l.slots);
      for (const w of l.words) {
        const d = derive(parse(w.from), l.solution, l.mode);
        expect(d.output, w.from).toBe(w.to);
        expect(roman(parse(w.to))).toBe(w.to);
      }
      // Doing nothing is never enough, and neither is dropping any one rule.
      for (let k = 0; k < l.slots; k++) {
        const fewer = l.solution.filter((_, j) => j !== k);
        expect(l.words.some((w) => out(w.from, fewer, l.mode) !== w.to), `without rule ${k + 1}`).toBe(true);
      }
      expect(wrapText(l.brief, PANINI_SCREEN.cols - 4).length).toBeLessThanOrEqual(3);
      expect(wrapText(l.note, 72).length).toBeLessThanOrEqual(5);
      for (const h of l.hints) expect(wrapText(`hint 1/3: ${h}`, 42).length, h).toBeLessThanOrEqual(3);
    });
  }

  it('can be beaten: e o and ai au are shorter than the names', () => {
    const l = LEVELS[4]!;
    const rules = [rule('a', 'eṄ', { before: 'aC', fuse: true }), rule('a', 'aiC', { before: 'eC', fuse: true })];
    for (const w of l.words) expect(out(w.from, rules)).toBe(w.to);
    expect(weight(rules)).toBeLessThan(weight(l.solution));
  });
});

describe('playing', () => {
  it('solves the first puzzle by picking squares', () => {
    const p = newPlay(0);
    const i = { row: 0, col: 1 };
    expect(pickSquare(p, i)).toBe('start');
    expect(pickSquare(p, i)).toBe('set');
    expect(p.field).toBe('before');
    pickSquare(p, { row: 0, col: 0 });
    expect(pickSquare(p, { row: 3, col: 2 })).toBe('set');
    expect(codeLabel(p.rules[0]!.before!)).toBe('aC');
    expect(p.field).toBe('put');
    pickSquare(p, { row: 4, col: 1 });
    expect(pickSquare(p, { row: 4, col: 1 })).toBe('solved');
  });

  it('refuses a marker with no sound, or one above it', () => {
    const p = newPlay(0);
    expect(pickSquare(p, { row: 3, col: 2 })).toBe('no');
    pickSquare(p, { row: 4, col: 0 });
    expect(pickSquare(p, { row: 0, col: 3 })).toBe('no');
  });

  it('names a row of stops only where the puzzle allows it', () => {
    const early = newPlay(0);
    pickSquare(early, { row: 11, col: 0 });
    expect(pickVarga(early)).toBe('no');
    const late = newPlay(8);
    pickSquare(late, { row: 9, col: 4 }); // d
    expect(pickVarga(late)).toBe('set');
    expect(codeLabel(late.rules[0]!.target!)).toBe('tU');
  });

  it('switches, clears and reorders', () => {
    const p = newPlay(4);
    p.rules = [...LEVELS[4]!.solution].reverse().map((r) => ({ ...r }));
    expect(run(p)).toBe(false);
    p.row = 1;
    expect(moveRule(p, -1)).toBe(true);
    p.field = 'fuse';
    toggle(p);
    expect(p.solved).toBe(false);
    p.field = 'put';
    setCode(p, code('guṇa'));
    p.field = 'fuse';
    expect(toggle(p)).toBe(true);
  });

  it('plays from the keyboard', () => {
    const { g, loop } = headless(PANINI_SCREEN, panini);
    const press = (key: string, ch?: string) => {
      g.input.keyDown(key, ch);
      loop.step(1);
      g.input.keyUp(key);
      loop.step(1);
    };
    loop.step(2);
    press('Enter'); // play
    for (const k of ['Enter', 'ArrowRight', 'Enter', 'Enter']) press(k); // target: i
    for (const k of ['Enter', 'Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter']) press(k); // before: a to C
    for (const k of ['Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter', 'Enter']) press(k); // put: y
    expect(g.buffer.toText()).toContain('Every word comes out right');
    press('Enter');
    expect(g.buffer.toText()).toContain('Four at once');
  });
});

describe('listing', () => {
  it('is an ISCII game, labelled counterfactual, in the browser only', () => {
    const d = demos.find((x) => x.id === 'panini-machine')!;
    expect(d.section).toBe('iscii');
    expect(d.browserOnly).toBe(true);
    expect(d.blurb).toMatch(/^Counterfactual/);
  });
});
