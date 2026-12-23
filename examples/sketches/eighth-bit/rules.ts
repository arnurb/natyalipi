import { encode, isciiChar } from '../gist/iscii';
import { EVIDENCE, REPORT, WIRES, type Wire, type WireWord } from './story';

/**
 * Rules of The Eighth Bit, with no screen: words lose their top bit on a
 * seven-bit line, the player raises it again word by word, and a checksum
 * taken before the line says only whether an odd or even number of letters is
 * still wrong.
 */

export type WireStatus = 'open' | 'filed' | 'held';

export interface WireState {
  wire: Wire;
  /** Per word: the reader has raised the eighth bit of its letters. */
  up: boolean[];
  status: WireStatus;
}

export interface NightState {
  /** Wires that have arrived, in order. */
  wires: WireState[];
  /** Chosen option per report field, or '' for none. */
  report: string[];
  reportsSent: number;
  solved: boolean;
  done: boolean;
}

export const newWire = (wire: Wire): WireState => ({ wire, up: wire.words.map(() => false), status: 'open' });

export const newNight = (): NightState => ({ wires: [newWire(WIRES[0]!)], report: REPORT.map(() => ''), reportsSent: 0, solved: false, done: false });

/** What the seven-bit line leaves of a word. */
export const strip = (text: string): number[] => encode(text).map((b) => b & 0x7f);

/** True if the word was sent in Hindi, so its letters had an eighth bit to lose. */
export const isHindi = (word: WireWord): boolean => encode(word.text).some((b) => b >= 0x80);

/** A word as it reads with its bits up or down. Codes with no character show as a box. */
export function reading(word: WireWord, up: boolean): string {
  return strip(word.text).map((b) => isciiChar(up ? b | 0x80 : b) ?? '□').join('');
}

/** The glossary's meaning for a reading, or undefined when it makes no sense. */
export const meaning = (word: WireWord, up: boolean): string | undefined => (up === isHindi(word) ? word.gloss : word.other);

/** The words a wire has with no meaning as currently read. */
export const unreadable = (s: WireState): number => s.wire.words.filter((word, i) => meaning(word, s.up[i]!) === undefined).length;

const total = (words: number[][]): number => (words.reduce((n, bytes) => n + bytes.reduce((a, b) => a + b, 0), 0) + 0x20 * (words.length - 1)) & 0xff;

/** The check printed on the wire: summed by the sender's machine, before the line. */
export function check(wire: Wire): number {
  return total(wire.words.map((word) => (wire.typedAsJunk ? strip(word.text) : encode(word.text))));
}

/** The same sum over the wire as currently read. */
export function sum(s: WireState): number {
  return total(s.wire.words.map((word, i) => strip(word.text).map((b) => (s.up[i] ? b | 0x80 : b))));
}

export const matches = (s: WireState): boolean => sum(s) === check(s.wire);

/** Raise or drop one word's bits. A filed wire has to be filed again after a change. */
export function flip(s: WireState, i: number): void {
  if (i < 0 || i >= s.up.length) return;
  s.up[i] = !s.up[i];
  if (s.status === 'filed') s.status = 'open';
}

/**
 * Turn over every word that makes no sense as it stands. This does the plain
 * work and leaves the puzzle: a word that already means something, right or
 * wrong, stays as it is.
 */
export function flipUnknown(s: WireState): void {
  s.wire.words.forEach((word, i) => {
    if (meaning(word, s.up[i]!) === undefined) flip(s, i);
  });
}

const isUp = (s: WireState | undefined, text: string): boolean => !!s && s.wire.words.some((word, i) => word.text === text && s.up[i]!) && s.wire.words.every((word, i) => word.text !== text || s.up[i]!);

export interface Outcome {
  ok: boolean;
  message: string;
}

/** Bring in the next wire when the ones here are dealt with. The last waits for the report. */
function advance(n: NightState): void {
  const limit = n.solved ? WIRES.length : EVIDENCE;
  if (n.wires.length < limit && n.wires.every((s) => s.status !== 'open')) n.wires.push(newWire(WIRES[n.wires.length]!));
  if (n.solved && n.wires.length === WIRES.length && n.wires[WIRES.length - 1]!.status === 'filed') n.done = true;
}

export function file(n: NightState, s: WireState): Outcome {
  if (s.status === 'held') return { ok: false, message: 'This one is on hold. It stays there.' };
  if (s.status === 'filed') return { ok: false, message: 'Already filed. Change a word if you want to read it again.' };
  const bad = unreadable(s);
  if (bad > 0) return { ok: false, message: `${bad} ${bad === 1 ? 'word still makes' : 'words still make'} no sense. Look for the ? marks.` };
  if (!matches(s)) {
    return {
      ok: false,
      message: s.wire.typedAsJunk
        ? 'Every word reads, and the sum is still wrong. The line cannot do that: the check was added up before the wire left.'
        : 'Every word reads, but the sum does not match the check. An odd number of letters is wrong, so look for a word that reads both ways.',
    };
  }
  s.status = 'filed';
  const message = s.wire.filed((text) => isUp(s, text));
  advance(n);
  return { ok: true, message };
}

export function hold(n: NightState, s: WireState): Outcome {
  if (s.status === 'held') return { ok: false, message: 'Already on hold.' };
  if (s.status === 'filed') return { ok: false, message: 'This one is filed. Its sum matched and you could read it.' };
  if (unreadable(s) > 0) return { ok: false, message: 'Read all of it before you decide not to believe it.' };
  if (!s.wire.typedAsJunk) return { ok: false, message: 'Not yet. This sum can still be made to match the check.' };
  s.status = 'held';
  // Drop the bits: the sum now agrees, which is the proof.
  s.up = s.up.map(() => false);
  const message = s.wire.filed(() => true);
  advance(n);
  return { ok: true, message };
}

/** The report opens once all the evidence is in and nothing is left open. */
export const canReport = (n: NightState): boolean => !n.solved && n.wires.length >= EVIDENCE && n.wires.every((s) => s.status !== 'open');

/** The choices for a report field, given how the wires are read now. */
export function choices(n: NightState, field: number): readonly string[] {
  return REPORT[field]!.options((id, text) => isUp(n.wires.find((s) => s.wire.id === id), text));
}

export function choose(n: NightState, field: number, step: number): void {
  const list = choices(n, field);
  const at = list.indexOf(n.report[field]!);
  n.report[field] = list[at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length]!;
}

/** Forget choices that are no longer offered because a wire was read again. */
export function tidyReport(n: NightState): void {
  n.report = n.report.map((v, i) => (choices(n, i).includes(v) ? v : ''));
}

export function sendReport(n: NightState): Outcome {
  if (!canReport(n)) return { ok: false, message: 'There are wires still open.' };
  if (n.report.some((v) => !v)) return { ok: false, message: 'Fill in every line before you send it.' };
  n.reportsSent++;
  const wrong = REPORT.filter((f, i) => n.report[i] !== f.answer).length;
  if (wrong === 0) {
    n.solved = true;
    advance(n);
    return { ok: true, message: '' };
  }
  const misread = REPORT.some((f, i) => !choices(n, i).includes(f.answer));
  const count = `Joshi wires back: ${wrong} of ${REPORT.length} ${wrong === 1 ? 'line does' : 'lines do'} not fit the facts.`;
  return { ok: false, message: misread ? `${count} And one right answer is not on your lists. Read Kamal's 20:40 wire again, the two-letter words above all.` : count };
}
