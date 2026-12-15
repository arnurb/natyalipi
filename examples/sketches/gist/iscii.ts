/**
 * ISCII-91 (IS 13194:1991), the Indian Script Code for Information
 * Interchange, as far as this prototype needs it: the 8-bit page whose lower
 * half is ASCII and whose upper half (0xA1 to 0xFA) holds Devanagari in
 * phonetic order. Bytes are stored in the order a word is spoken and typed
 * (consonant, virama, consonant, vowel sign), and the terminal's display
 * logic shapes them into what a reader sees, so the bytes of दि are द then ि
 * although ि is drawn first.
 *
 * Unicode's Devanagari block was laid out from ISCII-88, so the mapping is
 * close to an offset. Nukta forms, the INV and EXT codes and ATR attribute
 * sequences are left out.
 */

/** [byte, Unicode] for the Devanagari half of the page. */
export const ISCII_DEVANAGARI: ReadonlyArray<readonly [number, string]> = [
  [0xa1, 'ँ'], [0xa2, 'ं'], [0xa3, 'ः'],
  [0xa4, 'अ'], [0xa5, 'आ'], [0xa6, 'इ'], [0xa7, 'ई'], [0xa8, 'उ'], [0xa9, 'ऊ'], [0xaa, 'ऋ'],
  [0xab, 'ऎ'], [0xac, 'ए'], [0xad, 'ऐ'], [0xae, 'ऍ'], [0xaf, 'ऒ'], [0xb0, 'ओ'], [0xb1, 'औ'], [0xb2, 'ऑ'],
  [0xb3, 'क'], [0xb4, 'ख'], [0xb5, 'ग'], [0xb6, 'घ'], [0xb7, 'ङ'],
  [0xb8, 'च'], [0xb9, 'छ'], [0xba, 'ज'], [0xbb, 'झ'], [0xbc, 'ञ'],
  [0xbd, 'ट'], [0xbe, 'ठ'], [0xbf, 'ड'], [0xc0, 'ढ'], [0xc1, 'ण'],
  [0xc2, 'त'], [0xc3, 'थ'], [0xc4, 'द'], [0xc5, 'ध'], [0xc6, 'न'], [0xc7, 'ऩ'],
  [0xc8, 'प'], [0xc9, 'फ'], [0xca, 'ब'], [0xcb, 'भ'], [0xcc, 'म'],
  [0xcd, 'य'], [0xce, '\u095f'], [0xcf, 'र'], [0xd0, 'ऱ'], [0xd1, 'ल'], [0xd2, 'ळ'], [0xd3, 'ऴ'], [0xd4, 'व'],
  [0xd5, 'श'], [0xd6, 'ष'], [0xd7, 'स'], [0xd8, 'ह'],
  [0xda, 'ा'], [0xdb, 'ि'], [0xdc, 'ी'], [0xdd, 'ु'], [0xde, 'ू'], [0xdf, 'ृ'],
  [0xe0, 'ॆ'], [0xe1, 'े'], [0xe2, 'ै'], [0xe3, 'ॅ'], [0xe4, 'ॊ'], [0xe5, 'ो'], [0xe6, 'ौ'], [0xe7, 'ॉ'],
  [0xe8, '्'], [0xe9, '़'], [0xea, '।'],
  [0xf1, '०'], [0xf2, '१'], [0xf3, '२'], [0xf4, '३'], [0xf5, '४'], [0xf6, '५'], [0xf7, '६'], [0xf8, '७'], [0xf9, '८'], [0xfa, '९'],
];

const toUni = new Map<number, string>(ISCII_DEVANAGARI.map(([b, u]) => [b, u]));
const toByte = new Map<string, number>(ISCII_DEVANAGARI.map(([b, u]) => [u, b]));

/** The character a byte stands for, or undefined for an unassigned byte. */
export function isciiChar(byte: number): string | undefined {
  if (byte >= 0x20 && byte < 0x7f) return String.fromCharCode(byte);
  return toUni.get(byte);
}

/** Decode bytes to Unicode text (unassigned bytes are dropped). */
export function decode(bytes: readonly number[]): string {
  let s = '';
  for (const b of bytes) s += isciiChar(b) ?? '';
  return s;
}

/** Encode Unicode text to ISCII bytes. Throws on a character the page lacks. */
export function encode(text: string): number[] {
  const out: number[] = [];
  // Nukta letters (फ़) are stored as the letter then the nukta byte, as typed.
  for (const ch of text.normalize('NFD')) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x20 && c < 0x7f) out.push(c);
    else {
      const b = toByte.get(ch);
      if (b === undefined) throw new Error(`No ISCII byte for ${ch} (U+${c.toString(16)})`);
      out.push(b);
    }
  }
  return out;
}

/** Two-digit uppercase hex, as on a code chart. */
export const hex2 = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
