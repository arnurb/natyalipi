import { isWide, narrow } from './backends/ansi';

/**
 * How glyphs travel to a terminal as bytes, and how the terminal reads them back.
 *
 * - `utf8`: every glyph as UTF-8, read as UTF-8. What modern terminals do.
 * - `cp437`: the IBM PC character set, one byte a glyph: box drawing, shade
 *   blocks, a little Greek. Glyphs outside it fall back to a near look-alike.
 * - `ascii`: 7-bit ASCII only. Shades, boxes and arrows fall back to `#`, `+`, `>`.
 * - `mojibake`: UTF-8 sent to a terminal that reads Latin-1 (Windows-1252), so
 *   each non-ASCII glyph shows as two or three wrong ones (`█` reads `â–ˆ`)
 *   and the rest of its row is pushed out of line.
 */
export type Charset = 'utf8' | 'cp437' | 'ascii' | 'mojibake';

/** Code page 437 bytes 0x80 to 0xFF. */
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
/**
 * Code page 437 glyphs in bytes 0x01 to 0x1F, as a DOS screen (ANSI.SYS) shows
 * them. Only the bytes no terminal treats as a control are used: BEL, BS, TAB,
 * LF, VT, FF, CR and ESC (0x07 to 0x0D, 0x1B) are left out.
 */
const CP437_LOW = ' ☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼';
const CONTROL_SAFE = (b: number) => b >= 1 && b < 32 && (b < 7 || b > 13) && b !== 27;

/** Byte by code point for every glyph code page 437 can show. */
const CP437_BYTE = new Map<number, number>();
for (let i = 0; i < 128; i++) CP437_BYTE.set(CP437_HIGH.codePointAt(i)!, 0x80 + i);
for (let b = 1; b < 32; b++) if (CONTROL_SAFE(b)) CP437_BYTE.set(CP437_LOW.codePointAt(b)!, b);

/** Windows-1252 bytes 0x80 to 0x9F (the rest of the high half is Latin-1); '?' where it has none. */
const CP1252_C1 = '€?‚ƒ„…†‡ˆ‰Š‹Œ?Ž??‘’“”•–—˜™š›œ?žŸ';

/**
 * Stand-ins for glyphs a narrow charset lacks, best first. The first one the
 * charset has is used; ASCII ones come last so 7-bit always finds one.
 */
const SUBSTITUTES: Record<string, string> = {
  '█': '█#', '▓': '▓%', '▒': '▒*', '░': '░:', '▀': '▀"', '▄': '▄_', '▌': '▌[', '▐': '▐]',
  '▖': '▄.', '▗': '▄.', '▘': "▀'", '▝': "▀'", '▙': '█#', '▛': '█#', '▜': '█#', '▟': '█#', '▚': '▒%', '▞': '▒%',
  '▔': '▀-', '▁': '▄_', '▂': '▄_', '▃': '▄_', '▅': '▄=', '▆': '█#', '▇': '█#', '▉': '█#', '▊': '▌#', '▋': '▌#', '▍': '▌|', '▎': '▌|', '▏': '│|', '▕': '│|',
  '─': '─-', '━': '─-', '│': '│|', '┃': '│|', '┄': '─-', '┅': '─-', '┆': '│:', '┇': '│:', '┈': '─-', '┉': '─-', '┊': '│:', '┋': '│:',
  '┌': '┌+', '┐': '┐+', '└': '└+', '┘': '┘+', '├': '├+', '┤': '┤+', '┬': '┬+', '┴': '┴+', '┼': '┼+',
  '┏': '┌+', '┓': '┐+', '┗': '└+', '┛': '┘+', '┣': '├+', '┫': '┤+', '┳': '┬+', '┻': '┴+', '╋': '┼+',
  '╭': '┌+', '╮': '┐+', '╰': '└+', '╯': '┘+', '╱': '/', '╲': '\\', '╳': 'X',
  '═': '═=', '║': '║|', '╔': '╔+', '╗': '╗+', '╚': '╚+', '╝': '╝+', '╠': '╠+', '╣': '╣+', '╦': '╦+', '╩': '╩+', '╬': '╬+',
  '·': '·.', '∙': '∙.', '•': '•∙*', '●': '■o', '○': '○o', '◦': '∙o', '◘': '◘#', '◙': '◙o', '■': '■#', '□': '■#', '▪': '■#', '▫': '∙.', '◆': '♦*', '◇': '♦*', '♦': '♦*', '◊': '♦*',
  '♥': '♥*', '♣': '♣*', '♠': '♠*', '★': '☼*', '☆': '☼*', '✦': '☼*', '✧': '☼*', '☼': '☼*', '☺': '☺@', '☻': '☻@', '♪': '♫d', '♫': '♫d',
  '←': '←◄<', '→': '→►>', '↑': '↑▲^', '↓': '↓▼v', '↔': '↔-', '↕': '↕|',
  '▲': '▲^', '▼': '▼v', '►': '►>', '◄': '◄<', '▶': '►>', '◀': '◄<', '△': '▲^', '▽': '▼v', '▷': '►>', '◁': '◄<', '▸': '►>', '◂': '◄<', '▴': '▲^', '▾': '▼v',
  '°': '°o', '±': '±+', '×': 'x', '÷': '÷/', '≈': '≈~', '≤': '≤<', '≥': '≥>', '≠': '#', '∞': '∞8', '√': '√v', '²': '²2', '³': '3', '¹': '1', '½': '½', '¼': '¼',
  '…': '.', '—': '-', '–': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '«': '«<', '»': '»>', '¦': '|', '¬': '¬-', '§': '§S', '¶': '¶P',
  'π': 'πp', 'µ': 'µu', 'α': 'αa', 'ß': 'ßB', 'Σ': 'ΣE', 'σ': 'σo', 'τ': 'τt', 'Φ': 'ΦO', 'Θ': 'ΘO', 'Ω': 'ΩO', 'δ': 'δd', 'φ': 'φo', 'ε': 'εe', 'λ': 'L', 'θ': 'ΘO', 'Δ': '^',
  '¢': '¢c', '£': '£L', '¥': '¥Y', '€': 'E', '©': 'c', '®': 'R', '™': 'T', '¤': '*', '¿': '¿?', '¡': '¡!',
  '⌂': '⌂^', '≡': '≡=', '∩': '∩n', '⌐': '⌐-', '⌠': '⌠|', '⌡': '⌡|', 'ƒ': 'ƒf', '₧': 'P',
};

/** Shade for a braille cell by how many of its eight dots are raised. */
const BRAILLE_SHADES = ' ░░▒▒▓▓██';

/**
 * The glyph a terminal using `charset` is sent for code point `cp`, after any
 * fallback: the same glyph where the charset has it, else a near look-alike,
 * else '?'. Double-width glyphs become a one-cell stand-in. For `mojibake` the
 * glyph is what the sender meant, not what the terminal will show.
 */
export function glyphFor(cp: number, charset: Charset): number {
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 32;
  if (cp < 0x7f) return cp;
  if (charset === 'utf8' || charset === 'mojibake') return isWide(cp) ? narrow(cp).codePointAt(0)! : cp;
  const has = charset === 'cp437' ? (c: number) => c < 0x7f || CP437_BYTE.has(c) : (c: number) => c >= 32 && c < 0x7f;
  if (has(cp)) return cp;
  const ch = String.fromCodePoint(cp);
  let options = SUBSTITUTES[ch];
  if (options === undefined && cp >= 0x2800 && cp <= 0x28ff) {
    // Braille: shade by dot count.
    let dots = 0;
    for (let bits = cp - 0x2800; bits; bits >>= 1) dots += bits & 1;
    options = BRAILLE_SHADES[dots]! + ' .:*#'[Math.min(4, Math.ceil(dots / 2))]!;
  }
  if (options === undefined && isWide(cp)) options = narrow(cp);
  if (options === undefined) {
    // Accented letters keep their base letter: é -> e, Ö -> O.
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (base !== ch && base.length === 1) return glyphFor(base.codePointAt(0)!, charset);
  }
  for (const o of options ?? '') {
    const c = o.codePointAt(0)!;
    if (has(c)) return c;
  }
  return 63; // '?'
}

/** Append the bytes that send glyph `cp` (already through glyphFor) in `charset`. */
export function encodeGlyph(cp: number, charset: Charset, out: { push(...b: number[]): void }): void {
  if (cp < 0x80) {
    out.push(cp);
    return;
  }
  if (charset === 'cp437') {
    out.push(CP437_BYTE.get(cp) ?? 63);
    return;
  }
  if (charset === 'ascii') {
    out.push(63);
    return;
  }
  // UTF-8 (also for mojibake: the sender is right, the terminal is not).
  if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
  else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
}

/** Number of bytes encodeGlyph sends for `cp`. */
export function glyphBytes(cp: number, charset: Charset): number {
  if (cp < 0x80 || charset === 'cp437' || charset === 'ascii') return 1;
  return cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

/**
 * Reads glyph bytes the way a terminal set to `charset` does, one byte at a
 * time, so a frame can arrive in pieces (at 300 baud, a UTF-8 glyph can be
 * split across two deliveries). `mojibake` reads Windows-1252.
 */
export class CharsetDecoder {
  private need = 0;
  private cp = 0;

  constructor(public charset: Charset) {}

  reset(): void {
    this.need = 0;
  }

  /** The code point `byte` completes, or -1 while a UTF-8 sequence is unfinished. Bytes below 0x80 other than CP437 glyphs are not passed here. */
  push(byte: number): number {
    switch (this.charset) {
      case 'cp437':
        return byte >= 0x80 ? CP437_HIGH.codePointAt(byte - 0x80)! : byte < 32 ? CP437_LOW.codePointAt(byte)! : byte;
      case 'ascii':
        return byte >= 0x80 ? 63 : byte;
      case 'mojibake':
        return byte >= 0x80 && byte < 0xa0 ? CP1252_C1.codePointAt(byte - 0x80)! : byte;
      default:
        return this.utf8(byte);
    }
  }

  /** Whether this byte below 0x20 is a glyph rather than a control (CP437's ☺, ♥, ►...). */
  glyphControl(byte: number): boolean {
    return this.charset === 'cp437' && CONTROL_SAFE(byte);
  }

  private utf8(byte: number): number {
    if (this.need > 0 && (byte & 0xc0) === 0x80) {
      this.cp = (this.cp << 6) | (byte & 63);
      return --this.need === 0 ? this.cp : -1;
    }
    // A new lead byte; an unfinished sequence before it is lost, as a terminal shows it.
    this.need = 0;
    if (byte < 0x80) return byte;
    if (byte >= 0xc2 && byte < 0xe0) [this.need, this.cp] = [1, byte & 31];
    else if (byte >= 0xe0 && byte < 0xf0) [this.need, this.cp] = [2, byte & 15];
    else if (byte >= 0xf0 && byte < 0xf5) [this.need, this.cp] = [3, byte & 7];
    else return 0xfffd;
    return -1;
  }
}
