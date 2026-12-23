import { encode, hex2 } from '../gist/iscii';

/**
 * The sounds of Sanskrit as Pāṇini's grammar handles them: tokens in IAST
 * (the scholars' roman spelling), the fourteen Śivasūtras that list them, and
 * the codes (pratyāhāras) built on that list.
 *
 * A word is a list of tokens: sounds ('dh', 'ai'), '+' where two words meet
 * and '-' where a word takes a suffix.
 */
export type Token = string;

/** The fourteen Śivasūtras: the sounds of each line, then its marker letter. */
export const SHIVA: readonly { sounds: readonly string[]; marker: string }[] = [
  { sounds: ['a', 'i', 'u'], marker: 'Ṇ' },
  { sounds: ['ṛ', 'ḷ'], marker: 'K' },
  { sounds: ['e', 'o'], marker: 'Ṅ' },
  { sounds: ['ai', 'au'], marker: 'C' },
  { sounds: ['h', 'y', 'v', 'r'], marker: 'Ṭ' },
  { sounds: ['l'], marker: 'Ṇ' },
  { sounds: ['ñ', 'm', 'ṅ', 'ṇ', 'n'], marker: 'M' },
  { sounds: ['jh', 'bh'], marker: 'Ñ' },
  { sounds: ['gh', 'ḍh', 'dh'], marker: 'Ṣ' },
  { sounds: ['j', 'b', 'g', 'ḍ', 'd'], marker: 'Ś' },
  { sounds: ['kh', 'ph', 'ch', 'ṭh', 'th', 'c', 'ṭ', 't'], marker: 'V' },
  { sounds: ['k', 'p'], marker: 'Y' },
  { sounds: ['ś', 'ṣ', 's'], marker: 'R' },
  { sounds: ['h'], marker: 'L' },
];

/** The five rows of stops (vargas), in ISCII and dictionary order: by place in the mouth. */
export const VARGAS: readonly (readonly string[])[] = [
  ['k', 'kh', 'g', 'gh', 'ṅ'],
  ['c', 'ch', 'j', 'jh', 'ñ'],
  ['ṭ', 'ṭh', 'ḍ', 'ḍh', 'ṇ'],
  ['t', 'th', 'd', 'dh', 'n'],
  ['p', 'ph', 'b', 'bh', 'm'],
];

const LONG: Record<string, string> = { a: 'ā', i: 'ī', u: 'ū', ṛ: 'ṝ' };
const SHORT: Record<string, string> = Object.fromEntries(Object.entries(LONG).map(([s, l]) => [l, s]));
const VOWELS = new Set(['a', 'ā', 'i', 'ī', 'u', 'ū', 'ṛ', 'ṝ', 'ḷ', 'e', 'o', 'ai', 'au']);

export const isVowel = (s: Token) => VOWELS.has(s);
export const isJoint = (s: Token) => s === '+' || s === '-';
/** The long form of a simple vowel, or undefined for a sound that has none. */
export const longOf = (s: Token): Token | undefined => LONG[s] ?? (SHORT[s] ? s : undefined);
/** A long simple vowel's short form; anything else as it is. */
export const shortOf = (s: Token): Token => SHORT[s] ?? s;

/** Split IAST into sounds: aspirates (dh) and diphthongs (ai) are one sound each. */
export function parse(text: string): Token[] {
  const out: Token[] = [];
  const s = text.normalize('NFC');
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (/^[kgcjṭḍtdpb]h$/.test(two) || two === 'ai' || two === 'au') {
      out.push(two);
      i++;
    } else out.push(s[i]!);
  }
  return out;
}

/** Join tokens back into IAST; joints are kept when asked for. */
export const roman = (t: readonly Token[], joints = false): string => (joints ? t : t.filter((x) => !isJoint(x))).join('');

/** Where in the mouth a sound is made: 0 throat, 1 palate, 2 roof, 3 teeth, 4 lips. */
export function place(s: Token): number {
  const v = VARGAS.findIndex((row) => row.includes(s));
  if (v >= 0) return v;
  if (s === 'a' || s === 'ā' || s === 'h') return 0;
  if (['i', 'ī', 'e', 'ai', 'y', 'ś'].includes(s)) return 1;
  if (['ṛ', 'ṝ', 'r', 'ṣ'].includes(s)) return 2;
  if (['ḷ', 'l', 's'].includes(s)) return 3;
  return ['u', 'ū', 'o', 'au', 'v'].includes(s) ? 4 : -1; // -1: ṃ and ḥ, which no code names
}

/** How a sound is made: column in its varga for a stop or nasal, 5 semivowel, 6 sibilant and h, 7 vowel. */
function manner(s: Token): number {
  for (const row of VARGAS) if (row.includes(s)) return row.indexOf(s);
  if (isVowel(s)) return 7;
  return 'yrlv'.includes(s) ? 5 : 6;
}

/** How unlike two sounds of the same place are: stops differ by breath (1) and voice (2), other kinds by more. */
export function mannerGap(a: Token, b: Token): number {
  const [m, n] = [manner(a), manner(b)];
  if (m === n) return 0;
  if (m < 4 && n < 4) return (m % 2 !== n % 2 ? 1 : 0) + (m >> 1 !== n >> 1 ? 2 : 0);
  return 8;
}

/** Savarṇa, "of like colour": the same vowel whatever its length, or stops of one varga. */
export function savarna(a: Token, b: Token): boolean {
  if (isVowel(a) || isVowel(b)) return shortOf(a) === shortOf(b);
  return VARGAS.some((row) => row.includes(a) && row.includes(b));
}

// ---------------------------------------------------------------- codes

export type NamedCode = 'guṇa' | 'vṛddhi' | 'dīrgha' | 'savarṇa' | 'ay av āy āv';

/** A code naming a group of sounds. Rows index SHIVA. */
export type Code =
  /** A pratyāhāra: from a sound up to a marker. */
  | { kind: 'span'; row: number; col: number; end: number }
  /** One sound (a short vowel also stands for its long form, 1.1.69). */
  | { kind: 'one'; sound: string }
  /** A varga by its first stop and the marker U: cU is c ch j jh ñ (1.1.69). */
  | { kind: 'varga'; sound: string }
  | { kind: 'name'; name: NamedCode };

const NAMES: readonly string[] = ['guṇa', 'vṛddhi', 'dīrgha', 'savarṇa', 'ay av āy āv'];

/** Read a code as scholars write it: 'iK', 'jhaL', 'cU', 'dh', 'guṇa'. A repeated letter means its first use. */
export function code(text: string): Code {
  const t = text.normalize('NFC');
  if (NAMES.includes(t)) return { kind: 'name', name: t as NamedCode };
  const marker = t.at(-1)!;
  if (marker === marker.toLowerCase()) return { kind: 'one', sound: t };
  const body = t.slice(0, -1);
  if (marker === 'U') return { kind: 'varga', sound: body };
  for (let row = 0; row < SHIVA.length; row++) {
    const col = SHIVA[row]!.sounds.findIndex((s) => s === body || `${s}a` === body);
    if (col < 0) continue;
    const end = SHIVA.findIndex((l, i) => i >= row && l.marker === marker);
    if (end >= 0) return { kind: 'span', row, col, end };
  }
  throw new Error(`Not a code: ${text}`);
}

export function codeLabel(c: Code): string {
  if (c.kind === 'name') return c.name;
  if (c.kind === 'one') return c.sound;
  if (c.kind === 'varga') return `${c.sound}U`;
  const s = SHIVA[c.row]!.sounds[c.col]!;
  return `${s}${isVowel(s) ? '' : 'a'}${SHIVA[c.end]!.marker}`;
}

/** The sounds a code names, in list order. Empty for named codes, which depend on what they meet. */
export function expand(c: Code): string[] {
  if (c.kind === 'one') return [c.sound];
  if (c.kind === 'varga') return [...(VARGAS.find((r) => r.includes(c.sound)) ?? [])];
  if (c.kind === 'name') return [];
  const out: string[] = [];
  for (let r = c.row; r <= c.end; r++) out.push(...SHIVA[r]!.sounds.slice(r === c.row ? c.col : 0));
  return [...new Set(out)];
}

/** Does a code name this sound? Short vowels in a code cover the long ones (1.1.69). */
export function covers(c: Code, s: Token): boolean {
  const set = expand(c);
  return set.includes(s) || set.includes(shortOf(s));
}

/** Length of a spelling in mātrās, the grammarians' beat: short vowel 1, long vowel or diphthong 2, consonant ½. */
export function matras(text: string): number {
  let n = 0;
  for (const s of parse(text.replace(/[\s-]/g, '').toLowerCase())) n += !isVowel(s) ? 0.5 : ['a', 'i', 'u', 'ṛ', 'ḷ'].includes(s) ? 1 : 2;
  return n;
}

/** 5.5 as "5½". */
export const half = (n: number): string => `${Math.floor(n) || (n % 1 ? '' : 0)}${n % 1 ? '½' : ''}`;

// ---------------------------------------------------------------- Devanagari and ISCII

const LETTER: Record<string, string> = {
  a: 'अ', ā: 'आ', i: 'इ', ī: 'ई', u: 'उ', ū: 'ऊ', ṛ: 'ऋ', ṝ: 'ॠ', ḷ: 'ऌ', e: 'ए', ai: 'ऐ', o: 'ओ', au: 'औ',
  k: 'क', kh: 'ख', g: 'ग', gh: 'घ', ṅ: 'ङ', c: 'च', ch: 'छ', j: 'ज', jh: 'झ', ñ: 'ञ',
  ṭ: 'ट', ṭh: 'ठ', ḍ: 'ड', ḍh: 'ढ', ṇ: 'ण', t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न',
  p: 'प', ph: 'फ', b: 'ब', bh: 'भ', m: 'म', y: 'य', r: 'र', l: 'ल', v: 'व', ś: 'श', ṣ: 'ष', s: 'स', h: 'ह', ṃ: 'ं', ḥ: 'ः',
};
const SIGN: Record<string, string> = { a: '', ā: 'ा', i: 'ि', ī: 'ी', u: 'ु', ū: 'ू', ṛ: 'ृ', ṝ: 'ॄ', ḷ: 'ॢ', e: 'े', ai: 'ै', o: 'ो', au: 'ौ' };

/** A sound on its own as a Devanagari letter. */
export const letter = (s: Token): string => LETTER[s] ?? s;

/** Write tokens in Devanagari. Joints are written as they are, and the parts beside them spelled separately. */
export function devanagari(t: readonly Token[]): string {
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const s = t[i]!;
    if (isJoint(s)) out += ` ${s} `;
    else if (isVowel(s)) out += i > 0 && isConsonant(t[i - 1]!) ? SIGN[s]! : LETTER[s]!;
    else {
      out += LETTER[s] ?? s;
      if (isConsonant(s) && !(i + 1 < t.length && isVowel(t[i + 1]!))) out += '्';
    }
  }
  return out;
}

const isConsonant = (s: Token) => !isVowel(s) && !isJoint(s) && s !== 'ṃ' && s !== 'ḥ';

/** Rare letters ISCII-91 stores as a common letter then the nukta byte (0xE9). */
const NUKTA_FORMS: Record<string, string> = { 'ऌ': 'इ़', 'ॠ': 'ऋ़', 'ॄ': 'ृ़', 'ॢ': 'ि़' };

/** The word as ISCII bytes in hex. The inherent a has no byte, and a dead consonant has the virama E8 instead. */
export function isciiHex(t: readonly Token[]): string {
  const text = devanagari(t.filter((s) => !isJoint(s) || s === '+')).replaceAll(' + ', '+');
  return text
    .split('+')
    .map((part) => encode([...part].map((ch) => NUKTA_FORMS[ch] ?? ch).join('')).map(hex2).join(' '))
    .join(' + ');
}
