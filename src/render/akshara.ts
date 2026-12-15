import type { Color } from '../core/color';
import type { CellBuffer } from './cell-buffer';

/**
 * Wide script clusters on the character grid: Devanagari aksharas (and any
 * other cluster of code points that must be shaped together) drawn across two
 * cells.
 *
 * A cell holds one code point, but an akshara such as क्ष or दि is several code
 * points that the font shapes into one picture, often wider than a Latin cell.
 * `wideGlyph(text)` gives the cluster two private-use code points, a left half
 * and a right half. Each half is an ordinary cell, so dirty-cell redraw, depth
 * and copying all keep working; the canvas backend draws the whole cluster
 * clipped to each half. Headless text shows the cluster in the left half and
 * nothing in the right.
 *
 * The registry is shared by every buffer on the page and only grows: a game
 * uses a few hundred clusters at most.
 */

/** First code point of the registry, in Supplementary Private Use Area-A. */
export const WIDE_BASE = 0xf0000;
const LIMIT = 0xffffd;

const byText = new Map<string, number>();
const texts: string[] = [];

/** The pair of cells for a cluster: [left, right]. Registers it the first time. */
export function wideGlyph(text: string): [number, number] {
  let id = byText.get(text);
  if (id === undefined) {
    id = texts.length;
    if (WIDE_BASE + id * 2 + 1 > LIMIT) throw new Error('Too many wide clusters');
    texts.push(text);
    byText.set(text, id);
  }
  return [WIDE_BASE + id * 2, WIDE_BASE + id * 2 + 1];
}

/** For a cell's code point: the cluster it is half of, and which half (0 left, 1 right). */
export function widePart(code: number): { text: string; half: 0 | 1 } | undefined {
  if (code < WIDE_BASE) return undefined;
  const n = code - WIDE_BASE;
  const text = texts[n >> 1];
  return text === undefined ? undefined : { text, half: (n & 1) as 0 | 1 };
}

const isConsonant = (c: number) => (c >= 0x915 && c <= 0x939) || (c >= 0x958 && c <= 0x95f) || (c >= 0x978 && c <= 0x97f);
const isIndependentVowel = (c: number) => (c >= 0x904 && c <= 0x914) || c === 0x960 || c === 0x961 || (c >= 0x972 && c <= 0x977);
const isMatra = (c: number) => (c >= 0x93a && c <= 0x94c && c !== 0x93c && c !== 0x93d) || c === 0x94e || c === 0x94f || c === 0x962 || c === 0x963 || (c >= 0x955 && c <= 0x957);
const VIRAMA = 0x94d;
const NUKTA = 0x93c;
const isSign = (c: number) => c === 0x900 || c === 0x901 || c === 0x902 || c === 0x903;
const ZWJ = 0x200d;
const ZWNJ = 0x200c;

/** True for a Devanagari code point that would join a cluster (so is drawn wide). */
export function isDevanagari(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return c >= 0x900 && c <= 0x97f;
}

/**
 * Split text into aksharas, the units a Devanagari reader sees: a consonant
 * with any half consonants joined to it by virama, then a vowel sign or a
 * final virama, then nasal and visarga signs; or an independent vowel with its
 * signs. Anything else (Latin, digits, punctuation) is one unit per code point.
 *
 * Unlike a grapheme splitter it never depends on the runtime's Unicode
 * version, so a word splits the same way in every browser and in tests.
 */
export function aksharas(str: string): string[] {
  const cps = [...str].map((ch) => ch.codePointAt(0)!);
  const out: string[] = [];
  let i = 0;
  const take = (from: number, to: number) => out.push(String.fromCodePoint(...cps.slice(from, to)));
  while (i < cps.length) {
    const start = i;
    const c = cps[i]!;
    if (isConsonant(c)) {
      i++;
      if (cps[i] === NUKTA) i++;
      // Conjuncts: virama (and an optional joiner) then another consonant.
      while (cps[i] === VIRAMA) {
        let j = i + 1;
        if (cps[j] === ZWJ || cps[j] === ZWNJ) j++;
        if (j < cps.length && isConsonant(cps[j]!)) {
          i = j + 1;
          if (cps[i] === NUKTA) i++;
        } else {
          i = j; // a dead consonant: the word ends in half form
          break;
        }
      }
      if (i < cps.length && isMatra(cps[i]!)) i++;
      while (i < cps.length && isSign(cps[i]!)) i++;
    } else if (isIndependentVowel(c)) {
      i++;
      while (i < cps.length && isSign(cps[i]!)) i++;
    } else {
      // A lone vowel sign, virama or sign (as on a keyboard chart) stands on its own, with any signs after it.
      i++;
      if (isMatra(c) || c === VIRAMA || c === NUKTA) while (i < cps.length && isSign(cps[i]!)) i++;
    }
    take(start, i);
  }
  return out;
}

/** Cells a string takes when drawn with aksharaText: two per Devanagari akshara, one per other character. */
export function aksharaWidth(str: string): number {
  let w = 0;
  for (const a of aksharas(str)) w += isDevanagari(a) ? 2 : 1;
  return w;
}

/**
 * Draw text with every Devanagari akshara as a two-cell wide glyph and every
 * other character in one cell. Returns the width in cells.
 */
export function aksharaText(buffer: CellBuffer, x: number, y: number, str: string, fg?: Color, bg?: Color): number {
  let cx = Math.floor(x);
  for (const a of aksharas(str)) {
    if (isDevanagari(a)) {
      const [l, r] = wideGlyph(a);
      buffer.set(cx, y, l, fg, bg);
      buffer.set(cx + 1, y, r, fg, bg);
      cx += 2;
    } else {
      buffer.set(cx++, y, a, fg, bg);
    }
  }
  return cx - Math.floor(x);
}
