import type { Color } from '../core/color';
import type { CellBuffer } from '../render/cell-buffer';
import type { ReplayGame } from '../replay';
import { Sketch, type SketchOptions, type SketchSetup } from './sketch';

/** A whole sketch being played by key presses. `state` is whatever the sketch last reported. */
export interface TapeState<T> {
  g: Sketch;
  state: T | undefined;
}

export interface TapeOptions<T> {
  id: string;
  title: string;
  /** The sketch to play. Call `report` with the game's state on every step (the games' onState option). */
  setup(report: (state: T) => void): SketchSetup;
  sketch?: Pick<SketchOptions, 'cols' | 'rows' | 'stepRate' | 'bindings'>;
  stats(state: T | undefined): Record<string, number>;
  ending(state: T): string | undefined;
  /** Moments between two sets of stats, for the timeline. */
  moments?(before: Record<string, number>, after: Record<string, number>): string[];
}

/**
 * Replays for a sketch whose drawing and rules are not split apart: the
 * recording is the keys held on each step, played into a sketch that has no
 * screen. The sketch must take its randomness from g.random and must not read
 * saved data, or runs will differ.
 */
export function sketchTape<T>(o: TapeOptions<T>): ReplayGame<TapeState<T>, string[]> {
  const stats = (s: TapeState<T>) => o.stats(s.state);
  return {
    id: o.id,
    title: o.title,
    stepsPerSecond: o.sketch?.stepRate ?? 60,
    create(seed) {
      const s: TapeState<T> = { g: new Sketch({ ...o.sketch, seed }), state: undefined };
      o.setup((state) => (s.state = state))(s.g);
      return s;
    },
    step(s, held) {
      const before = o.moments && stats(s);
      s.g.input.hold(held);
      s.g._step(s.g.dt);
      return before && o.moments!(before, stats(s));
    },
    ending: (s) => (s.state === undefined ? undefined : o.ending(s.state)),
    stats,
    digest: (s) => [s.g.random.state, ...Object.values(stats(s))],
    describe: (_s, held) => (held.length ? held.join(' + ') : 'no keys'),
  };
}

/** Draw a tape's sketch into another buffer of the same size. */
export function drawTape<T>(s: TapeState<T>, to: CellBuffer, clear: Color): void {
  s.g._draw();
  to.clear(32, undefined, clear);
  const from = s.g.buffer;
  to.glyph.set(from.glyph);
  to.fg.set(from.fg);
  to.bg.set(from.bg);
}
