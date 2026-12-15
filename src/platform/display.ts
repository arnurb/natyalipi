/**
 * Display preferences and screen dressing: the user's reduced-motion setting,
 * notice of a saved preference changing (in this tab or another), and the
 * elements a CRT look is drawn with. Outside a browser these are no-ops.
 */

/** True when the user asked the system for less motion (no flicker, no rolling bars). */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Call `fn` when the reduced-motion setting changes. Returns a function that stops listening. */
export function watchReducedMotion(fn: (reduced: boolean) => void): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  const q = matchMedia('(prefers-reduced-motion: reduce)');
  const on = () => fn(q.matches);
  q.addEventListener('change', on);
  return () => q.removeEventListener('change', on);
}

const PREF_EVENT = 'natyalipi:preference';

/**
 * Call `fn` when the stored value under `key` changes: in another tab (the
 * storage event) or in this one (announcePreference). Returns a function that stops listening.
 */
export function watchPreference(key: string, fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) fn();
  };
  const onLocal = (e: Event) => {
    if ((e as CustomEvent<string>).detail === key) fn();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(PREF_EVENT, onLocal);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(PREF_EVENT, onLocal);
  };
}

/** Tell this tab's watchers that the preference under `key` changed (the storage event only reaches other tabs). */
export function announcePreference(key: string): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREF_EVENT, { detail: key }));
}

/**
 * Wrap `canvas` in a positioned box (in its place in the page) so layers can
 * be stacked over it. The box takes the canvas's CSS size, so a canvas sized
 * to 100% keeps filling its parent. Wrapping twice returns the same box.
 */
export function wrapCanvas(canvas: HTMLCanvasElement): HTMLElement {
  const parent = canvas.parentElement;
  if (parent?.dataset.natyalipiScreen === '1') return parent;
  const box = document.createElement('div');
  box.dataset.natyalipiScreen = '1';
  box.className = 'natyalipi-screen';
  box.style.position = 'relative';
  box.style.lineHeight = '0';
  box.style.width = canvas.style.width.endsWith('%') ? canvas.style.width : 'fit-content';
  box.style.margin = getComputedStyle(canvas).margin;
  canvas.style.margin = '0';
  canvas.replaceWith(box);
  box.append(canvas);
  return box;
}

/** A canvas stacked exactly over the others in `box`, letting clicks through to the canvas below. */
export function createLayerCanvas(box: HTMLElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  layer(c);
  c.style.display = 'block';
  c.style.width = '100%';
  c.style.height = '100%';
  box.append(c);
  return c;
}

/** An empty element stacked over the others in `box`, letting clicks through, for CSS-only effects. */
export function createLayerElement(box: HTMLElement): HTMLElement {
  const d = document.createElement('div');
  layer(d);
  box.append(d);
  return d;
}

function layer(el: HTMLElement): void {
  el.setAttribute('aria-hidden', 'true');
  el.style.position = 'absolute';
  el.style.inset = '0';
  el.style.pointerEvents = 'none';
}
