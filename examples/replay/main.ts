import { type GameReplayFile, parseGameReplay, recordGame, sketch } from '../../src';
import { mountCrtToggle } from '../site/crt-toggle';
import { agentSession } from './agent-session';
import { gameSession } from './game-session';
import { WATCHABLE, findWatchable } from './games';
import { parseReplay } from './player';
import { type Session, byId as $, esc } from './session';

/**
 * Replay viewer. It plays two kinds of recording through the real game rules
 * and the real game drawing: games played by the bots in ./games, recorded
 * here on the spot or opened from a file, and trained agents' episodes from
 * the RL package. URL parameters:
 *   ?game=<id>&seed=<n>&bot=<id>   record this bot's game and show it
 *   ?src=<url>                     or open a replay file
 *   &step=<n>                      start at this step
 *   &speed=<x>                     playback speed
 *   &autoplay=1                    start playing
 *   &clean=1                       game only, for slides and screen recording
 */

const BASE = import.meta.env.BASE_URL;
const params = new URLSearchParams(location.search);
if (params.get('clean') === '1') document.body.classList.add('clean');

const info = $<HTMLParagraphElement>('info');
const playBtn = $<HTMLButtonElement>('play');
const speedSel = $<HTMLSelectElement>('speed');
const recordBtn = $<HTMLButtonElement>('record');
const saveBtn = $<HTMLButtonElement>('save');
const timeline = $<HTMLCanvasElement>('timeline');
const gameSel = $<HTMLSelectElement>('game');
const botSel = $<HTMLSelectElement>('bot');
const seedIn = $<HTMLInputElement>('seed');
const sampleSel = $<HTMLSelectElement>('sample');

const handle = sketch({ cols: 80, rows: 45, fontSize: 14, interactive: false, splash: false, crt: 'saved' }, () => {}, $('stage'));
mountCrtToggle();
const g = handle.g;
const canvas = $('stage').querySelector('canvas')!;

let session: Session | undefined;
/** What the link button and the save button need to know about the open replay. */
let source: { link: Record<string, string>; file?: GameReplayFile } = { link: {} };
let playing = false;
let speed = Number(params.get('speed') ?? 1) || 1;

function setSpeed(x: number) {
  speed = x;
  const opt = [...speedSel.options].find((o) => Number(o.value) === x);
  if (opt) speedSel.value = opt.value;
}
setSpeed(speed);

function setPlaying(on: boolean) {
  playing = on && !!session && !session.done;
  playBtn.textContent = playing ? 'pause' : 'play';
  if (!playing && recorder) stopRecording();
}

/** Opening parameters apply to the first replay only. */
let first = true;

function show(next: Session, from: typeof source, kind: 'game' | 'agent') {
  setPlaying(false);
  session = next;
  source = from;
  document.body.dataset.kind = kind;
  saveBtn.hidden = !from.file;
  info.innerHTML = next.info;
  timeline.style.height = `${Math.max(2, next.track.rows.length) * ROW_H + TICKS_H}px`;
  const autoplay = first ? params.get('autoplay') === '1' : kind === 'game';
  if (first) next.seek(Number(params.get('step') ?? 0) || 0);
  first = false;
  setPlaying(autoplay);
  panel(true);
}

function openGame(file: GameReplayFile, link: Record<string, string>) {
  // The pickers follow the open game, so that "next seed" goes on from here.
  if (gameSel.value !== file.game) {
    gameSel.value = file.game;
    fillBots();
  }
  seedIn.value = String(file.seed);
  show(gameSession(g, file, (k) => seek(k)), { link, file }, 'game');
}

/** Open a replay file of either kind. */
function open(text: string, link: Record<string, string>) {
  let version: unknown;
  try {
    version = (JSON.parse(text) as { version?: unknown } | null)?.version;
  } catch {
    throw new Error('not a JSON file');
  }
  if (version === 2) openGame(parseGameReplay(text), link);
  else {
    show(agentSession(g, parseReplay(text)), { link }, 'agent');
    gameSel.value = '';
  }
}

// --- drawing ---------------------------------------------------------------

g.update = (dt) => {
  if (session && playing && !session.frame(dt, speed)) setPlaying(false);
};

g.draw = () => {
  if (session) return session.draw(speed);
  g.clear();
  g.text(2, 2, 'No replay loaded.', g.color('white'));
};

let lastPanel = 0;
function panel(force = false) {
  const now = performance.now();
  if (!session || (!force && now - lastPanel < 80)) return;
  lastPanel = now;
  session.panel();
  drawTimeline();
}

const ROW_H = 34;
const TICKS_H = 10;
/** Width of the names column, left of the lines. */
const GUTTER = 104;

/** Pixels per step is the same for every row, so a dip in one lines up with its tick. */
function drawTimeline() {
  if (!session) return;
  const dpr = window.devicePixelRatio || 1;
  const w = timeline.clientWidth;
  const h = timeline.clientHeight;
  if (timeline.width !== Math.round(w * dpr) || timeline.height !== Math.round(h * dpr)) {
    timeline.width = Math.round(w * dpr);
    timeline.height = Math.round(h * dpr);
  }
  const c = timeline.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const { rows, ticks, from } = session.track;
  const n = Math.max(1, session.length);
  const x = (k: number) => GUTTER + (k / n) * (w - GUTTER - 4);
  c.font = '11px ui-monospace, Menlo, Consolas, monospace';
  c.textBaseline = 'top';
  rows.forEach(({ name, color, values }, r) => {
    const top = r * ROW_H;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < values.length; i++) {
      lo = Math.min(lo, values[i]!);
      hi = Math.max(hi, values[i]!);
    }
    if (hi - lo < 1e-9) hi = lo + 1;
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.beginPath();
    // Two points a pixel is all that shows.
    const skip = Math.max(1, Math.floor(values.length / (w * 2)));
    for (let i = 0; i < values.length; i += skip) c.lineTo(x(i + from), top + ROW_H - 4 - ((values[i]! - lo) / (hi - lo)) * (ROW_H - 9));
    c.stroke();
    c.fillStyle = '#8b95a1';
    c.fillText(name, 6, top + 12);
  });
  for (const t of ticks) {
    c.fillStyle = t.color;
    c.fillRect(x(t.step) - 0.75, h - 7, 1.5, 7);
  }
  c.fillStyle = '#ecce8c';
  c.fillRect(x(session.step) - 1, 0, 2, h);
}

// --- loading -------------------------------------------------------------------

function fillBots() {
  const w = findWatchable(gameSel.value);
  if (!w) return;
  botSel.innerHTML = w.bots.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
  seedIn.value = String(w.seed);
}

/** Let the chosen bot play the chosen game, then show it. */
function recordBot() {
  const w = findWatchable(gameSel.value);
  if (!w) return;
  const bot = w.bots.find((b) => b.id === botSel.value) ?? w.bots[0]!;
  const seed = Math.max(0, Math.floor(Number(seedIn.value)) || 0) >>> 0;
  seedIn.value = String(seed);
  sampleSel.value = '';
  setPlaying(false);
  info.textContent = `${bot.name} is playing ${w.game.title}…`;
  // Let the message show before the work starts.
  setTimeout(() => {
    try {
      openGame(recordGame(w.game, bot, { seed, maxSteps: w.maxSteps }), { game: w.game.id, bot: bot.id, seed: String(seed) });
    } catch (e) {
      info.textContent = `Could not record ${w.game.title}: ${(e as Error).message}`;
    }
  }, 30);
}

async function fetchReplay(url: string) {
  info.textContent = `Loading ${url}…`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    open(await res.text(), { src: url });
  } catch (e) {
    info.textContent = `Could not load ${url}: ${(e as Error).message}`;
  }
}

async function loadFile(file: File) {
  try {
    open(await file.text(), {});
    sampleSel.value = '';
  } catch (e) {
    info.textContent = `Could not read ${file.name}: ${(e as Error).message}`;
  }
}

interface Sample {
  file: string;
  title: string;
}

async function init() {
  gameSel.innerHTML = '<option value="">bot games…</option>' + WATCHABLE.map((w) => `<option value="${w.game.id}">${esc(w.game.title)}</option>`).join('');
  const src = params.get('src');
  const wanted = params.get('game');
  gameSel.value = findWatchable(wanted ?? '') ? wanted! : WATCHABLE[0]!.game.id;
  fillBots();
  const bot = params.get('bot');
  if (bot && [...botSel.options].some((o) => o.value === bot)) botSel.value = bot;
  if (params.get('seed')) seedIn.value = params.get('seed')!;
  if (!src) recordBot();

  let samples: Sample[] = [];
  try {
    samples = (await (await fetch(`${BASE}replays/index.json`)).json()) as Sample[];
  } catch {
    // No samples shipped: the bots and the file picker still work.
  }
  sampleSel.innerHTML =
    '<option value="">trained agents…</option>' + samples.map((s) => `<option value="${BASE}replays/${esc(s.file)}">${esc(s.title)}</option>`).join('');
  if (src) {
    sampleSel.value = src;
    await fetchReplay(src);
  }
}
// --- controls --------------------------------------------------------------------

function seek(k: number) {
  if (!session) return;
  session.seek(k);
  panel(true);
}

gameSel.onchange = () => {
  fillBots();
  recordBot();
};
botSel.onchange = recordBot;
seedIn.onchange = recordBot;
$('next-seed').onclick = () => {
  seedIn.value = String((Number(seedIn.value) || 0) + 1);
  recordBot();
};
saveBtn.onclick = () => {
  if (!source.file || !session) return;
  download(new Blob([JSON.stringify(source.file)], { type: 'application/json' }), `${session.fileName}.json`);
};

playBtn.onclick = () => {
  if (session?.done) seek(0);
  setPlaying(!playing);
};
$('back').onclick = () => session && seek(session.step - 1);
$('fwd').onclick = () => session && seek(session.step + 1);
$('restart').onclick = () => seek(0);
speedSel.onchange = () => setSpeed(Number(speedSel.value));
sampleSel.onchange = () => sampleSel.value && void fetchReplay(sampleSel.value);
$<HTMLInputElement>('file').onchange = (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) void loadFile(f);
};
$('link').onclick = () => {
  if (!session) return;
  const u = new URL(location.pathname, location.href);
  for (const [k, v] of Object.entries(source.link)) u.searchParams.set(k, v);
  u.searchParams.set('step', String(session.step));
  void navigator.clipboard?.writeText(u.href);
  // A replay opened from this computer has no address to share.
  $('link').textContent = Object.keys(source.link).length ? 'copied' : 'save the file instead';
  setTimeout(() => ($('link').textContent = 'copy link'), 1200);
};

let dragging = false;
/** Where the pointer wants to be. Seeks run once a frame, however fast it moves. */
let wantStep: number | undefined;
const seekAt = (ev: PointerEvent) => {
  if (!session) return;
  const r = timeline.getBoundingClientRect();
  wantStep = ((ev.clientX - r.left - GUTTER) / (r.width - GUTTER - 4)) * session.length;
};
timeline.onpointerdown = (ev) => {
  dragging = true;
  timeline.setPointerCapture(ev.pointerId);
  seekAt(ev);
};
timeline.onpointermove = (ev) => dragging && seekAt(ev);
timeline.onpointerup = () => (dragging = false);

const speeds = [...speedSel.options].map((o) => Number(o.value));
window.addEventListener('keydown', (e) => {
  if (!session || ['SELECT', 'INPUT'].includes((e.target as HTMLElement).tagName)) return;
  const n = e.shiftKey ? 10 : 1;
  if (e.code === 'Space') playBtn.click();
  else if (e.code === 'ArrowRight') seek(session.step + n);
  else if (e.code === 'ArrowLeft') seek(session.step - n);
  else if (e.code === 'Home') seek(0);
  else if (e.code === 'BracketRight') setSpeed(speeds[Math.min(speeds.length - 1, speeds.indexOf(speed) + 1)] ?? speed);
  else if (e.code === 'BracketLeft') setSpeed(speeds[Math.max(0, speeds.indexOf(speed) - 1)] ?? speed);
  else return;
  e.preventDefault();
});

document.addEventListener('dragover', (e) => {
  e.preventDefault();
  document.body.classList.add('dragging');
});
document.addEventListener('dragleave', () => document.body.classList.remove('dragging'));
document.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragging');
  const f = e.dataTransfer?.files[0];
  if (f) void loadFile(f);
});

// --- saving ------------------------------------------------------------------------

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

let recorder: MediaRecorder | undefined;
let chunks: Blob[] = [];
let recordFrom = 0;

function startRecording() {
  if (!session || typeof MediaRecorder === 'undefined') {
    info.insertAdjacentHTML('beforeend', '<br><span class="badge bad">This browser cannot record video</span>');
    return;
  }
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(canvas.captureStream(60), type ? { mimeType: type, videoBitsPerSecond: 8_000_000 } : undefined);
  chunks = [];
  recordFrom = session.step;
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: recorder?.mimeType || 'video/webm' });
    download(blob, `${session!.fileName}-steps${recordFrom}-${session!.step}.webm`);
    recorder = undefined;
    recordBtn.setAttribute('aria-pressed', 'false');
    recordBtn.textContent = 'record video';
  };
  recorder.start(250);
  recordBtn.setAttribute('aria-pressed', 'true');
  recordBtn.textContent = 'stop recording';
  if (session.done) seek(0);
  setPlaying(true);
}

function stopRecording() {
  if (recorder?.state === 'recording') recorder.stop();
}

recordBtn.onclick = () => (recorder ? setPlaying(false) : startRecording());

// Keep the panel in step with playback.
const tick = () => {
  if (wantStep !== undefined) {
    seek(wantStep);
    wantStep = undefined;
  } else if (playing) panel();
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
window.addEventListener('resize', () => panel(true));

// For smoke tests and debugging from the console.
(window as unknown as { replayViewer: unknown }).replayViewer = {
  get player() {
    return session;
  },
  seek,
  setPlaying,
};

void init();
