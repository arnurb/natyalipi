import { describe, expect, it } from 'vitest';
import { type GameReplayFile, GameReplayPlayer, Random, type ReplayBot, type ReplayGame, Sketch, copyState, packActions, parseGameReplay, recordGame, traceReplay, unpackActions } from '../src';
import { WATCHABLE, findWatchable } from '../examples/replay/games';
import { choose } from '../scripts/replay-cli';

/** A dice race to 100: small, but with chance, stats and an ending. */
interface Race { random: Random; at: number; turns: number }
const race: ReplayGame<Race, { dice: number }> = {
  id: 'race',
  title: 'Race',
  stepsPerSecond: 4,
  create: (seed) => ({ random: new Random(seed), at: 0, turns: 0 }),
  step(s, a) {
    const was = s.at;
    for (let i = 0; i < a.dice; i++) s.at += s.random.int(1, 6);
    s.turns++;
    if (was < 50 && s.at >= 50) return ['half way'];
  },
  ending: (s) => (s.at >= 100 ? 'home' : undefined),
  stats: (s) => ({ at: s.at }),
  digest: (s) => [s.random.state, s.at],
};
const steady: ReplayBot<Race, { dice: number }> = {
  id: 'steady',
  name: 'Steady',
  start: () => (s, note) => {
    if (s.turns === 3) note('time to hurry');
    return { dice: s.turns < 3 ? 1 : 2 };
  },
};

describe('replay module', () => {
  const file = recordGame(race, steady, { seed: 5, checkEvery: 4 });

  it('stores runs of equal actions once', () => {
    const actions = [{ a: 1 }, { a: 1 }, null, { a: 1 }];
    const packed = packActions(actions);
    expect(packed).toEqual({ table: [{ a: 1 }, null], runs: [0, 2, 1, 1, 0, 1] });
    expect(unpackActions(packed)).toEqual(actions);
    expect(file.runs).toEqual([0, 3, 1, file.length - 3]);
  });

  it('records a game that plays back the same after a trip through JSON', () => {
    const p = new GameReplayPlayer(race, parseGameReplay(JSON.stringify(file)));
    expect(p.trace.verified).toBe(true);
    expect(p.trace.marks.map((m) => m.text)).toEqual(['half way']);
    expect(file.ending).toBe('home');
    p.seek(3);
    expect(p.note).toBe('time to hurry');
    while (p.advance());
    expect(p.step).toBe(file.length);
    expect(p.state.at).toBe(file.stats.at);
    expect(p.trace.stats.at!.at(-1)).toBe(file.stats.at);
  });

  it('seeks backwards, with and without copies, to the state of a straight run', () => {
    const long: ReplayGame<Race, { dice: number }> = { ...race, ending: () => undefined, copy: copyState };
    const rep = recordGame(long, steady, { seed: 2, maxSteps: 1800 });
    for (const game of [long, { ...long, copy: undefined }]) {
      const p = new GameReplayPlayer(game, rep);
      p.seek(1800);
      for (const k of [1700, 1000, 999, 1600, 3, 0]) {
        p.seek(k);
        const straight = new GameReplayPlayer(game, rep);
        while (straight.step < k) straight.advance();
        expect(p.state).toEqual(straight.state);
        expect(p.step).toBe(k);
      }
    }
  });

  it('says where a replay stops matching when the rules change', () => {
    const loaded: typeof race = { ...race, step: (s, a) => (s.turns === 5 && s.random.next(), race.step(s, a)) };
    const t = traceReplay(loaded, file);
    expect(t.verified).toBe(false);
    expect(t.mismatch!.step).toBe(8);
    const fussy: typeof race = { ...race, step: (s, a) => { if (s.turns === 2) throw new Error('no dice'); return race.step(s, a); } };
    expect(traceReplay(fussy, file)).toMatchObject({ length: 2, mismatch: { step: 2 } });
    expect(traceReplay({ ...race, ending: (s) => (s.at >= 40 ? 'home' : undefined) }, file).mismatch!.reason).toMatch(/early/);
    expect(traceReplay(race, { ...file, ending: 'lost' }).verified).toBe(false);
  });

  it('rejects malformed files', () => {
    const bad = (change: Partial<Record<keyof GameReplayFile, unknown>>) => () => parseGameReplay(JSON.stringify({ ...file, ...change }));
    expect(() => parseGameReplay('{')).toThrow(/JSON/);
    expect(bad({ format: 'x' })).toThrow(/natyalipi-replay/);
    expect(bad({ version: 1 })).toThrow(/version/);
    expect(bad({ length: file.length + 1 })).toThrow(/steps/);
    expect(bad({ length: 1e9, runs: [0, 1e9] })).toThrow(/length/);
    expect(bad({ runs: [9, file.length] })).toThrow(/action/);
    expect(bad({ checks: { every: 0, hashes: [] } })).toThrow(/checks/);
    expect(bad({ notes: ['x'] })).toThrow(/notes/);
    expect(bad({})).not.toThrow();
  });

  it('copies classes, collections and shared links', () => {
    const shared = { n: 1 };
    const s = { random: new Random(9), map: new Map([['a', shared]]), set: new Set([shared]), cells: new Uint8Array([1, 2]), shared };
    const c = copyState(s);
    expect(c).toEqual(s);
    expect(c.shared).not.toBe(shared);
    expect(c.map.get('a')).toBe(c.shared);
    expect(c.set.has(c.shared)).toBe(true);
    c.random.next();
    c.cells[0] = 7;
    expect(s.cells[0]).toBe(1);
    expect(s.random.state).toBe(new Random(9).state);
  });

  it('keeps the games asked for', () => {
    const all = [1, 2, 3, 4].map((seed) => recordGame(race, steady, { seed }));
    expect(choose(all, 'all')).toHaveLength(4);
    expect(choose(all, 'most:at')[0]!.stats.at).toBe(Math.max(...all.map((r) => r.stats.at!)));
    expect(choose(all, 'shortest')[0]!.length).toBe(Math.min(...all.map((r) => r.length)));
    expect(() => choose(all, 'most:luck')).toThrow(/at/);
    expect(() => choose(all, 'best')).toThrow(/keep/);
  });
});

describe('watchable games', () => {
  it('have unique ids', () => {
    expect(new Set(WATCHABLE.map((w) => w.game.id)).size).toBe(WATCHABLE.length);
  });

  for (const w of WATCHABLE) {
    for (const bot of w.bots) {
      it(`${w.game.title}: ${bot.name} records, reproduces and draws without changing the game`, () => {
        // Long enough to matter, short enough for CI; Wickrun's planner is the slow one.
        const maxSteps = Math.min(w.maxSteps, w.game.id === 'wickrun' ? 400 : 4000);
        const file = recordGame(w.game, bot, { seed: w.seed, maxSteps });
        const p = new GameReplayPlayer(w.game, parseGameReplay(JSON.stringify(file)));
        expect(p.trace.mismatch).toBeUndefined();
        expect(file.length).toBeGreaterThan(100);

        const g = new Sketch({ cols: 80, rows: 45 });
        const view = w.view(g);
        const frames = new Set<string>();
        const every = Math.ceil(file.length / 40);
        while (!p.done) {
          view.before?.(p.state);
          p.advance();
          view.after?.(p.state, p.moments, 1 / 60);
          view.animate?.(p.state, 1 / 60);
          if (p.step % every === 0) {
            view.draw(p.state);
            frames.add(g.buffer.hash());
            expect(p.nextAction ?? 'end').not.toBe('');
          }
        }
        expect(frames.size).toBeGreaterThan(10);
        expect(w.game.digest(p.state)).toEqual(w.game.digest(straightRun(file)));
      });
    }
  }

  /** The end of the game played with no drawing at all. */
  function straightRun(file: GameReplayFile): unknown {
    const { game } = findWatchable(file.game)!;
    const s = game.create(file.seed);
    for (const a of unpackActions(file)) game.step(s, a);
    return s;
  }

  it('the Manifest trader usually pays off the loan', () => {
    const w = findWatchable('farhaul')!;
    let won = 0;
    for (let seed = 1; seed <= 20; seed++) if (recordGame(w.game, w.bots[0]!, { seed, maxSteps: w.maxSteps }).ending === 'loan paid off') won++;
    expect(won).toBeGreaterThanOrEqual(12);
  });
});
