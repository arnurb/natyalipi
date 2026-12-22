import { crtFromParam, sketch } from '../src';
import { mountCrtToggle } from './site/crt-toggle';
import { gameCredits } from './sketches/credits';
import { COLS, makeLongwire, ROWS } from './sketches/longwire';

/**
 * Unlisted page for Morning Dispatch! II. It is in no demo list (landing,
 * gallery, terminal picker) and asks search engines not to index it; anyone
 * with the URL can open it.
 *
 * ?splash=0 skips the intro. ?scenario=firstwire|circulation|smoke|merger|
 * deserts|sandbox jumps into a game (?seed=N, ?difficulty=0|1|2), and
 * ?auto=N lets the autoplayer run N weeks first, for testing later years.
 * ?desk=photo|ad|balance opens a budget meeting with that second case.
 */
const params = new URLSearchParams(location.search);
const crt = crtFromParam(params.get('crt')) ?? 'saved';
const start = params.has('scenario')
  ? { scenario: params.get('scenario')!, seed: Number(params.get('seed') ?? 1), difficulty: Number(params.get('difficulty') ?? 1) }
  : undefined;

const handle = sketch(
  { cols: COLS, rows: ROWS, fontSize: 11, credits: gameCredits(), splash: params.get('splash') !== '0', crt },
  makeLongwire({ start, desk: (params.get('desk') ?? undefined) as 'photo' | 'ad' | 'balance' | undefined, autoWeeks: Number(params.get('auto') ?? 0) }),
  document.getElementById('stage')!,
);
mountCrtToggle();
(window as unknown as { forge: typeof handle }).forge = handle;
handle.g.onExit = () => {
  handle.stop();
  location.href = new URL('../', location.href).href;
};
