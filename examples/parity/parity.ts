import { type SketchHandle, sketch } from '../../src';
import { startAnalytics } from '../site/analytics';
import { mountCrtToggle } from '../site/crt-toggle';
import { demos } from '../sketches';
import { techCredits } from '../sketches/credits';
import { type ParityState, mountParityInspector } from './inspector';
import { parityTorus } from './scene';

startAnalytics('/parity', 'Terminal parity');
mountCrtToggle();

const COLS = 80;
const ROWS = 45;
const FONT = 10;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

// Scenes: the parity torus, then any built-in game or demo on the usual 80 x 45 grid that a terminal can run.
const scenes = [
  { id: 'torus', title: 'Parity torus', setup: parityTorus, credits: techCredits(), bindings: undefined },
  ...demos.filter((d) => !d.browserOnly && !d.scriptFont && !d.screen),
];
const sceneSelect = $<HTMLSelectElement>('scene');
for (const d of scenes) sceneSelect.append(new Option(d.title, d.id));
let sceneId = scenes.some((d) => d.id === params.get('scene')) ? params.get('scene')! : 'torus';
sceneSelect.value = sceneId;

let source: SketchHandle | undefined;
let modes: ParityState = { colors: 'truecolor', charset: 'utf8', baud: 0 };
const inspector = mountParityInspector({
  source: () => source?.g.buffer,
  cols: COLS,
  rows: ROWS,
  fontSize: FONT,
  controls: $('controls'),
  screen: $('screens'),
  inspector: $('inspector'),
  initial: { colors: params.get('colors') as ParityState['colors'], charset: params.get('charset') as ParityState['charset'], baud: Number(params.get('baud') ?? 0) },
  name: () => sceneId,
  onChange: (state) => {
    modes = state;
    syncUrl();
  },
});

function startScene(id: string): void {
  source?.stop();
  const demo = scenes.find((d) => d.id === id) ?? scenes[0]!;
  sceneId = demo.id;
  source = sketch({ cols: COLS, rows: ROWS, fontSize: FONT, credits: demo.credits, bindings: demo.bindings, splash: false }, demo.setup, $('browser'));
  inspector.restart();
}

function syncUrl(): void {
  const url = new URL(location.href);
  url.searchParams.set('scene', sceneId);
  url.searchParams.set('colors', modes.colors);
  url.searchParams.set('charset', modes.charset);
  url.searchParams.set('baud', String(modes.baud));
  history.replaceState(null, '', url);
}

sceneSelect.addEventListener('change', () => {
  startScene(sceneSelect.value);
  sceneSelect.blur();
  syncUrl();
});

startScene(sceneId);
syncUrl();
// For smoke tests and debugging from the console.
(window as unknown as { parity: unknown }).parity = { inspector, source: () => source };
