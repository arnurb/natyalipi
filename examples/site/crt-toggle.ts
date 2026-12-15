import {
  CRT_AMOUNTS,
  CRT_PHOSPHORS,
  CRT_PREFERENCE_KEY,
  CRT_PRESETS,
  type CrtAmount,
  type CrtPhosphor,
  type CrtPreference,
  crtToParam,
  loadCrtPreference,
  platform,
  saveCrtPreference,
} from '../../src';

/**
 * The site-wide CRT switch, top right on every page, like a dark/light theme
 * toggle: the button turns the look on and off, the panel beside it picks a
 * phosphor and tunes it. The choice is saved in localStorage and every
 * sketch made with crt: 'saved' follows it at once, in every open tab.
 */

const LABEL: Record<CrtPhosphor, string> = { green: 'green P1', amber: 'amber P3', white: 'white P4', color: 'color TV' };
const AMOUNT_LABEL: Record<CrtAmount, string> = {
  curvature: 'curvature',
  scanlines: 'scanlines',
  bloom: 'bloom',
  persistence: 'afterglow',
  mask: 'grille',
  flicker: 'hum',
  vignette: 'vignette',
};

/** The switch's text: "[ crt: off ]" or "[ crt: amber ]". */
export function crtButtonLabel(pref: CrtPreference): string {
  return `[ crt: ${pref.on ? pref.settings.phosphor : 'off'} ]`;
}

/** The current choice as a URL parameter for sandboxed frames that cannot read storage; empty when off. */
export function crtParam(): string {
  const p = loadCrtPreference(platform.defaultStore());
  return p.on ? crtToParam(p.settings) : '';
}

function save(pref: CrtPreference): void {
  saveCrtPreference(platform.defaultStore(), pref);
  platform.announcePreference(CRT_PREFERENCE_KEY);
}

/** Add the switch to the page (once). */
export function mountCrtToggle(parent: HTMLElement = document.body): HTMLElement {
  const existing = document.querySelector<HTMLElement>('.crt-toggle');
  if (existing) return existing;
  const root = document.createElement('div');
  root.className = 'crt-toggle';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'crt-button';
  button.title = 'CRT display: a phosphor screen look for every game on the site';

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'crt-more';
  more.textContent = '▾';
  more.setAttribute('aria-label', 'CRT settings');
  more.setAttribute('aria-expanded', 'false');

  const panel = document.createElement('div');
  panel.className = 'crt-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'CRT settings');

  const phosphors = document.createElement('div');
  phosphors.className = 'crt-phosphors';
  const phosphorButtons = new Map<CrtPhosphor | 'off', HTMLButtonElement>();
  for (const id of ['off', ...CRT_PHOSPHORS] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = id === 'off' ? 'off' : LABEL[id];
    b.addEventListener('click', () => {
      const pref = loadCrtPreference(platform.defaultStore());
      if (id === 'off') save({ ...pref, on: false });
      // Picking a phosphor starts from its preset, the way a different monitor would look.
      else save({ on: true, settings: pref.settings.phosphor === id ? pref.settings : { ...CRT_PRESETS[id] } });
    });
    phosphorButtons.set(id, b);
    phosphors.append(b);
  }
  panel.append(phosphors);

  const sliders = new Map<CrtAmount, { input: HTMLInputElement; value: HTMLElement; row: HTMLElement }>();
  for (const k of CRT_AMOUNTS) {
    const row = document.createElement('label');
    row.className = 'crt-row';
    const name = document.createElement('span');
    name.textContent = AMOUNT_LABEL[k];
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1';
    input.step = '0.05';
    const value = document.createElement('span');
    value.className = 'crt-value';
    input.addEventListener('input', () => {
      const pref = loadCrtPreference(platform.defaultStore());
      save({ on: true, settings: { ...pref.settings, [k]: Number(input.value) } });
    });
    row.append(name, input, value);
    sliders.set(k, { input, value, row });
    panel.append(row);
  }

  const foot = document.createElement('div');
  foot.className = 'crt-foot';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'reset';
  reset.addEventListener('click', () => {
    const pref = loadCrtPreference(platform.defaultStore());
    save({ on: true, settings: { ...CRT_PRESETS[pref.settings.phosphor] } });
  });
  const note = document.createElement('span');
  note.textContent = platform.prefersReducedMotion() ? 'reduced motion: hum is off' : 'saved for every page';
  foot.append(reset, note);
  panel.append(foot);

  const render = () => {
    const pref = loadCrtPreference(platform.defaultStore());
    button.textContent = crtButtonLabel(pref);
    button.setAttribute('aria-pressed', String(pref.on));
    root.classList.toggle('on', pref.on);
    for (const [id, b] of phosphorButtons) b.classList.toggle('active', pref.on ? id === pref.settings.phosphor : id === 'off');
    for (const [k, s] of sliders) {
      s.input.value = String(pref.settings[k]);
      s.value.textContent = pref.settings[k].toFixed(2);
      // Monochrome tubes had no shadow mask.
      s.row.hidden = k === 'mask' && pref.settings.phosphor !== 'color';
    }
  };

  button.addEventListener('click', () => {
    const pref = loadCrtPreference(platform.defaultStore());
    save({ ...pref, on: !pref.on });
  });
  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
  };
  more.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(panel.hidden);
  });
  document.addEventListener('click', (e) => {
    if (!root.contains(e.target as Node)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) setOpen(false);
  });
  // Buttons keep focus after a click; give it back so the game gets Space and arrows.
  for (const b of [button, ...phosphorButtons.values(), reset]) b.addEventListener('click', () => b.blur());

  platform.watchPreference(CRT_PREFERENCE_KEY, render);
  render();
  root.append(button, more, panel);
  parent.append(root);
  return root;
}
