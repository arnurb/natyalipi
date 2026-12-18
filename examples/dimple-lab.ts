import { crtFromParam, sketch } from '../src';
import { mountCrtToggle } from './site/crt-toggle';
import { gameCredits } from './sketches/credits';
import { makeDimple } from './sketches/dimple';

/**
 * Unlisted page for Dimple, the 3D minigolf prototype. It is in no demo list
 * (landing, gallery, terminal picker) and asks search engines not to index
 * it; anyone with the URL can open it. ?hole=N starts on hole N (1-based),
 * ?course=winding picks the winding prototypes.
 */
const params = new URLSearchParams(location.search);
const crt = crtFromParam(params.get('crt')) ?? 'saved';
const hole = Number(params.get('hole'));
const course = params.get('course') === 'winding' ? 'winding' : 'classic';

const handle = sketch(
  { cols: 80, rows: 45, credits: gameCredits(), splash: params.get('splash') !== '0', crt },
  makeDimple(hole >= 1 ? { course, hole: hole - 1 } : { course }),
  document.getElementById('stage')!,
);
mountCrtToggle();
(window as unknown as { forge: typeof handle }).forge = handle;
handle.g.onExit = () => {
  handle.stop();
  location.href = new URL('../', location.href).href;
};
