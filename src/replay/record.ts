import { hashDigest, packActions } from './file';
import { GAME_REPLAY_FORMAT, GAME_REPLAY_VERSION, type GameReplayFile, type ReplayBot, type ReplayGame } from './types';

export interface RecordOptions {
  seed: number;
  /** Stop here if the game has not ended. Default 40,000. */
  maxSteps?: number;
  /** Steps between checks. Default 60. */
  checkEvery?: number;
  meta?: Record<string, unknown>;
}

/** Let a bot play one game and return it as a replay. */
export function recordGame<S, A, N = A>(game: ReplayGame<S, A, N>, bot: ReplayBot<S, N>, options: RecordOptions): GameReplayFile {
  const { seed, maxSteps = 40_000, checkEvery = 60, meta } = options;
  const s = game.create(seed);
  const policy = bot.start(seed);
  const actions: A[] = [];
  const hashes: string[] = [];
  const notes: [number, string][] = [];
  while (actions.length < maxSteps && game.ending(s) === undefined) {
    const k = actions.length;
    const native = policy(s, (text) => notes.push([k, text]));
    const a = game.encode ? game.encode(s, native) : (native as unknown as A);
    actions.push(a);
    game.step(s, a);
    if (actions.length % checkEvery === 0) hashes.push(hashDigest(game.digest(s)));
  }
  if (actions.length % checkEvery !== 0) hashes.push(hashDigest(game.digest(s)));
  const ending = game.ending(s);
  return {
    format: GAME_REPLAY_FORMAT,
    version: GAME_REPLAY_VERSION,
    game: game.id,
    seed,
    bot: bot.name,
    length: actions.length,
    ...packActions(actions),
    checks: { every: checkEvery, hashes },
    ...(ending === undefined ? {} : { ending }),
    stats: game.stats(s),
    ...(notes.length ? { notes } : {}),
    ...(meta ? { meta } : {}),
  };
}
