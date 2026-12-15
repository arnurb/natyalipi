import { crtFromParam, sketch } from '../src';
import { mountCrtToggle } from './site/crt-toggle';
import { gameCredits } from './sketches/credits';
import { VARSHA_BINDINGS, akshar } from './sketches/gist';

/**
 * Unlisted page for the counterfactual GIST prototype, Akshar Varsha. It is in
 * no demo list (landing, gallery, terminal picker) and the page asks search
 * engines not to index it; anyone with the URL can open it.
 */
const params = new URLSearchParams(location.search);
const pinned = params.get('crt');
// Amber phosphor by default, like the monochrome terminals GIST cards drove; ?crt=off turns it off.
const crt = pinned === 'off' ? null : (crtFromParam(pinned ?? 'amber') ?? 'saved');

// The Devanagari web font must be ready before the canvas measures aksharas.
const family = '"Noto Sans Devanagari"';
await Promise.race([document.fonts.load(`20px ${family}`, 'अक्षर'), new Promise((r) => setTimeout(r, 3000))]);

const handle = sketch(
  { cols: 80, rows: 45, fontSize: 18, bindings: VARSHA_BINDINGS, scriptFontFamily: family, credits: gameCredits(), splash: params.get('splash') !== '0', crt },
  akshar,
  document.getElementById('stage')!,
);
mountCrtToggle();
if (crt !== 'saved') handle.crt.followSavedLater();
(window as unknown as { forge: typeof handle }).forge = handle;
handle.g.onExit = () => {
  handle.stop();
  location.href = new URL('../', location.href).href;
};
