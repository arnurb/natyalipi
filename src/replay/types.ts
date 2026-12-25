/** One game as the replay system sees it: pure rules, no drawing. */
export interface ReplayGame<S, A, N = A> {
  /** Stable name stored in replay files. */
  readonly id: string;
  readonly title: string;
  /** Steps played per second at 1x: 60 for real-time games, fewer for turn-based ones. */
  readonly stepsPerSecond: number;
  create(seed: number): S;
  /**
   * Play one action. It must depend only on the state and the action: no clock,
   * no Math.random, and dsin/dcos/datan2/dhypot in place of Math's trig.
   * Returns the moments worth a mark on the timeline ("floor 3").
   */
  step(s: S, a: A): readonly string[] | void;
  /** How the game ended ("won", "killed by an imp"), or undefined while it runs. */
  ending(s: S): string | undefined;
  /** Numbers to follow over the game (hp, score). Always the same keys. */
  stats(s: S): Record<string, number>;
  /**
   * The values that must match for a replay to count as the same game. Include
   * the random generator's state, which catches nearly any difference in the rules.
   */
  digest(s: S): readonly (number | string)[];
  /** Turn a bot's action into the plain JSON that is stored, when the game's own type holds object references. */
  encode?(s: S, a: N): A;
  /** Copy a state, so that going back in a slow game need not start over. `copyState` suits states made only of data. */
  copy?(s: S): S;
  /** A few words for an action, given the state it is about to act on. */
  describe?(s: S, a: A): string;
}

/** Picks the next action. `note` attaches a short reason to this step, shown in the viewer. Must not change the state. */
export type BotPolicy<S, N> = (s: S, note: (text: string) => void) => N;

/** A player that can be recorded. `start` makes a fresh policy, so a bot may keep memory during one game. */
export interface ReplayBot<S, N> {
  readonly id: string;
  readonly name: string;
  start(seed: number): BotPolicy<S, N>;
}

export const GAME_REPLAY_FORMAT = 'natyalipi-replay';
/** Version 1 files are the RL package's agent replays (see rl/README.md). */
export const GAME_REPLAY_VERSION = 2;

/** A recorded game: the seed and every action, plus enough to prove it played back the same. Plain JSON. */
export interface GameReplayFile {
  format: typeof GAME_REPLAY_FORMAT;
  version: typeof GAME_REPLAY_VERSION;
  game: string;
  seed: number;
  bot: string;
  /** Number of actions. */
  length: number;
  /** The distinct actions, and [index, count, index, count...] runs over them. */
  table: unknown[];
  runs: number[];
  /** Digest hashes after every `every` steps, and after the last step. */
  checks: { every: number; hashes: string[] };
  /** How it ended; absent when the recording stopped at its step limit. */
  ending?: string;
  stats: Record<string, number>;
  /** [step, reason] pairs from the bot. */
  notes?: [number, string][];
  meta?: Record<string, unknown>;
}
