import { crtFromParam, sketch } from '../src';
import { mountCrtToggle } from './site/crt-toggle';
import { gameCredits } from './sketches/credits';
import { makeMasthead } from './sketches/masthead';

/**
 * Unlisted page for Morning Dispatch!, the newspaper tycoon prototype. It is in no
 * demo list (landing, gallery, terminal picker) and asks search engines not
 * to index it; anyone with the URL can open it.
 *
 * ?splash=0 skips the intro. ?start=1 jumps into a new game (?campaign=full|
 * broadcast|disruption|quick, ?home=2|4|5|6), and ?auto=N plays N editions
 * with the autoplayer first, for screenshots and testing late eras.
 */
const params = new URLSearchParams(location.search);
const crt = crtFromParam(params.get('crt')) ?? 'saved';
const start = params.get('start') === '1' || params.has('auto')
  ? { campaign: params.get('campaign') ?? 'full', home: Number(params.get('home') ?? 2), seed: Number(params.get('seed') ?? 1) }
  : undefined;

const handle = sketch(
  { cols: 120, rows: 50, fontSize: 12, credits: gameCredits(), splash: params.get('splash') !== '0', crt },
  makeMasthead({ start, autoTurns: Number(params.get('auto') ?? 0) }),
  document.getElementById('stage')!,
);
mountCrtToggle();
(window as unknown as { forge: typeof handle }).forge = handle;
handle.g.onExit = () => {
  handle.stop();
  location.href = new URL('../', location.href).href;
};
