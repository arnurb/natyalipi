import { encode } from './iscii';

/**
 * The INSCRIPT keyboard (the Indian government standard of 1986, revised
 * with ISCII in 1991) on a US keyboard: vowel signs and the virama on the
 * left hand, consonants on the right, the aspirated consonant on the shifted
 * key. Every Indic script shares this layout, which is what let one terminal
 * serve them all.
 *
 * Keys are named by the character a US keyboard types, which is what a
 * terminal of the time received before its Indic mode translated it.
 * A few shifted keys type a whole conjunct as several bytes.
 */
const LAYOUT: Record<string, string> = {
  // Unshifted.
  '`': 'ॊ', '=': 'ृ', '\\': 'ॉ',
  q: 'ौ', w: 'ै', e: 'ा', r: 'ी', t: 'ू', y: 'ब', u: 'ह', i: 'ग', o: 'द', p: 'ज', '[': 'ड', ']': '़',
  a: 'ो', s: 'े', d: '्', f: 'ि', g: 'ु', h: 'प', j: 'र', k: 'क', l: 'त', ';': 'च', "'": 'ट',
  z: 'ॆ', x: 'ं', c: 'म', v: 'न', b: 'व', n: 'ल', m: 'स', '/': 'य',
  // Shifted.
  '~': 'ऒ', '+': 'ऋ', '|': 'ऑ', '_': 'ः',
  '!': 'ऍ', '@': 'ॅ', '#': '्र', $: 'र्', '%': 'ज्ञ', '^': 'त्र', '&': 'क्ष', '*': 'श्र',
  Q: 'औ', W: 'ऐ', E: 'आ', R: 'ई', T: 'ऊ', Y: 'भ', U: 'ङ', I: 'घ', O: 'ध', P: 'झ', '{': 'ढ', '}': 'ञ',
  A: 'ओ', S: 'ए', D: 'अ', F: 'इ', G: 'उ', H: 'फ', J: 'ऱ', K: 'ख', L: 'थ', ':': 'छ', '"': 'ठ',
  Z: 'ऎ', X: 'ँ', C: 'ण', V: 'ऩ', B: 'ऴ', N: 'ळ', M: 'श', '<': 'ष', '>': '।', '?': 'य़',
};

/** Bytes a key types in Indic mode, or undefined for a key with no Indic meaning. */
export function inscriptBytes(key: string): number[] | undefined {
  const t = LAYOUT[key];
  return t === undefined ? undefined : encode(t);
}

/** What a key types in Indic mode, as text. */
export const inscriptChar = (key: string): string | undefined => LAYOUT[key];

/** The key (and whether Shift is needed) that types one byte on its own. */
export function keyForByte(byte: number): { key: string; shift: boolean } | undefined {
  for (const [key, text] of Object.entries(LAYOUT)) {
    const b = encode(text);
    if (b.length === 1 && b[0] === byte) {
      const shifted = SHIFTED.indexOf(key);
      return shifted >= 0 ? { key: BASE[shifted]!, shift: true } : { key, shift: false };
    }
  }
  return undefined;
}

/** US keyboard: each shifted character over its base key. */
const SHIFTED = '~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?';
const BASE = "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./";

/** Base key for a shifted character, or the key itself. */
export function baseKey(key: string): string {
  const i = SHIFTED.indexOf(key);
  return i >= 0 ? BASE[i]! : key;
}

/** The three letter rows of the keyboard chart, as base keys. */
export const CHART_ROWS: readonly string[] = ['qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,./'];

/** Shifted character for a base key. */
export function shiftOf(key: string): string {
  const i = BASE.indexOf(key);
  return i >= 0 ? SHIFTED[i]! : key.toUpperCase();
}
