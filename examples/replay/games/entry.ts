import type { ReplayBot, ReplayGame, Sketch } from '../../../src';

/** Draws a game's state for the viewer, and runs any effects that are only for show. */
export interface GameView<S> {
  draw(s: S): void;
  /** Called around each step that is played (not while seeking). */
  before?(s: S): void;
  after?(s: S, moments: readonly string[], dt: number): void;
  /** Move effects on by dt. Return true to hold the next step until they finish. */
  animate?(s: S, dt: number): boolean;
  /** Forget running effects, after a jump to another step. */
  reset?(): void;
}

/** A game the replay page can record and show, with its bots. The first bot is the default. */
export interface Watchable<S, A, N = A> {
  game: ReplayGame<S, A, N>;
  bots: ReplayBot<S, N>[];
  /** Longest game to record, in steps. */
  maxSteps: number;
  /** The seed the page opens with. */
  seed: number;
  /** What the seed changes, when it is less than the whole game. */
  seedNote?: string;
  view(g: Sketch): GameView<S>;
}

/** The registry holds games of every type, so their state and action types are hidden here, and only here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyWatchable = Watchable<any, any, any>;

/** Marks for a number that went up, down, or fell under a limit in this step. */
export const rose = (before: number, after: number) => after > before;
export const fellBelow = (limit: number, before: number, after: number) => before >= limit && after < limit;
