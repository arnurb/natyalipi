import { hashDigest, unpackActions } from './file';
import type { GameReplayFile, ReplayGame } from './types';

/** A point on the timeline: the step it happened in, and what it was. */
export interface ReplayMark {
  step: number;
  text: string;
}

/** Facts about a whole replay, from one silent pass. */
export interface ReplayTrace {
  /** Steps that can be played: fewer than the file's when the game ends or fails early. */
  length: number;
  /** Each stat after every step; index 0 is the start of the game. */
  stats: Record<string, Float32Array>;
  marks: ReplayMark[];
  /** The game matched every check in the file and ran to its end. */
  verified: boolean;
  /** When it did not match: a step by which it had already gone wrong, and the reason. */
  mismatch?: { step: number; reason: string };
}

/** Play a replay without drawing it, checking it against the hashes in the file. */
export function traceReplay<S, A, N>(game: ReplayGame<S, A, N>, file: GameReplayFile, actions: readonly A[] = unpackActions<A>(file)): ReplayTrace {
  const s = game.create(file.seed);
  const first = game.stats(s);
  const keys = Object.keys(first);
  const stats = Object.fromEntries(keys.map((k) => [k, new Float32Array(actions.length + 1)]));
  for (const k of keys) stats[k]![0] = first[k]!;
  const marks: ReplayMark[] = [];
  const { every, hashes } = file.checks;
  let mismatch: ReplayTrace['mismatch'];
  let n = 0;
  for (; n < actions.length; n++) {
    if (game.ending(s) !== undefined) {
      mismatch ??= { step: n, reason: 'the game ended early' };
      break;
    }
    let moments: readonly string[] | void;
    try {
      moments = game.step(s, actions[n]!);
    } catch (e) {
      mismatch ??= { step: n, reason: `the action could not be played (${(e as Error).message})` };
      break;
    }
    const now = game.stats(s);
    for (const k of keys) stats[k]![n + 1] = now[k]!;
    if (moments) for (const text of moments) marks.push({ step: n + 1, text });
    const done = n + 1;
    if (!mismatch && (done % every === 0 || done === actions.length) && hashDigest(game.digest(s)) !== hashes[Math.ceil(done / every) - 1]) {
      mismatch = { step: done, reason: 'the game state differs from the recording' };
    }
  }
  if (!mismatch && game.ending(s) !== file.ending) mismatch = { step: n, reason: 'the game ended differently' };
  for (const k of keys) stats[k] = stats[k]!.subarray(0, n + 1);
  return { length: n, stats, marks, verified: !mismatch, ...(mismatch ? { mismatch } : {}) };
}

/** Steps between the copies kept for going back, in games that can be copied. */
const COPY_EVERY = 500;

/** Steps through a replay, forwards or to any step. Going back plays again from the last copy, or from the start. */
export class GameReplayPlayer<S, A, N = A> {
  readonly trace: ReplayTrace;
  private readonly actions: A[];
  private readonly reasons: Map<number, string>;
  /** State copies at steps COPY_EVERY, 2 * COPY_EVERY... */
  private readonly copies: S[] = [];
  state: S;
  /** Actions played so far. */
  step = 0;
  /** The moments of the last action played. */
  moments: readonly string[] = [];

  constructor(
    readonly game: ReplayGame<S, A, N>,
    readonly file: GameReplayFile,
  ) {
    this.actions = unpackActions<A>(file);
    this.reasons = new Map(file.notes);
    this.trace = traceReplay(game, file, this.actions);
    this.state = game.create(file.seed);
  }

  get length(): number {
    return this.trace.length;
  }

  get done(): boolean {
    return this.step >= this.length;
  }

  /** The action about to be played, in words. Undefined at the end. */
  get nextAction(): string | undefined {
    if (this.done) return undefined;
    const a = this.actions[this.step]!;
    return this.game.describe ? this.game.describe(this.state, a) : JSON.stringify(a);
  }

  /** The bot's reason for the action about to be played, if it gave one. */
  get note(): string | undefined {
    return this.reasons.get(this.step);
  }

  /** Play one action. Returns false once the replay has ended. */
  advance(): boolean {
    if (this.done) return false;
    this.moments = this.game.step(this.state, this.actions[this.step]!) ?? [];
    this.step++;
    if (this.game.copy && this.step === (this.copies.length + 1) * COPY_EVERY) this.copies.push(this.game.copy(this.state));
    return !this.done;
  }

  seek(k: number): void {
    const to = Math.max(0, Math.min(Math.round(k), this.length));
    if (to < this.step) {
      const n = Math.min(this.copies.length, Math.floor(to / COPY_EVERY));
      this.state = n > 0 ? this.game.copy!(this.copies[n - 1]!) : this.game.create(this.file.seed);
      this.step = n * COPY_EVERY;
    }
    while (this.step < to) this.advance();
  }
}
