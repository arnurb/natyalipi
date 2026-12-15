import { type SketchHandle, creditsSummary, formatCredits, hex, sketch } from '../../src';
import { demos } from '../sketches';
import { likes, startAnalytics } from '../site/analytics';
import { likeButton } from '../site/likes';
import { mountCrtToggle } from '../site/crt-toggle';
import { BANNER_COLS, BANNER_ROWS, lipiBanner } from './banner';

startAnalytics('/');
mountCrtToggle();
const likeStore = likes();
void likeStore.load();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Mount a non-interactive sketch, warm it up so the first frame has something on it, and size it to its box. */
function mount(
  parent: HTMLElement,
  cols: number,
  rows: number,
  fontSize: number,
  setup: Parameters<typeof sketch>[1],
  warmup: number,
  clearColor = hex('#000000'),
): SketchHandle {
  const handle = sketch({ cols, rows, fontSize, clearColor, interactive: false, autostart: false, crtMode: 'css' }, setup, parent);
  const canvas = handle.renderer.canvas;
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.setAttribute('aria-hidden', 'true');
  // Thumbnails take the site's CRT look in CSS: one WebGL context per tile would run out.
  handle.crt.followSaved();
  handle.loop.step(warmup);
  return handle;
}

// Header: the logo's stylus and palm leaf beside the NATYALIPI banner, live. Warmed up to just after a beat.
const header = mount(document.getElementById('banner')!, BANNER_COLS, BANNER_ROWS, 16, lipiBanner, 100, hex('#0b0d10'));

// Tiles: each game runs its own attract mode as a live thumbnail, in its section.
const lists = { games: document.getElementById('games-list')!, atari: document.getElementById('atari-list')!, tech: document.getElementById('tech-list')!, classic: document.getElementById('classic-list')!, calculator: document.getElementById('calculator-list')! };
const previews = new Map<Element, SketchHandle>();
for (const d of demos) {
  const list = lists[d.section];
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = `./examples/play.html?demo=${d.id}`;
  const screen = document.createElement('div');
  screen.className = 'screen';
  const title = document.createElement('h2');
  title.textContent = d.title;
  const blurb = document.createElement('p');
  blurb.textContent = d.blurb;
  a.append(screen, title, blurb);
  li.append(a);
  const actions = document.createElement('div');
  actions.className = 'tile-actions';
  actions.append(d.origin ? tileOrigin(d.origin) : tileCredits(d.credits));
  const like = likeButton(likeStore, d.id, d.title);
  if (like) actions.append(like);
  li.append(actions);
  list.append(li);
  // Finer games shrink their font so every tile is the same width.
  const size = d.screen ?? { cols: 80, rows: 45 };
  previews.set(screen, mount(screen, size.cols, size.rows, (8 * 80) / size.cols, d.setup, 240));
}

/** A classic's tile says what it rebuilds, with the original's license, and links the notes. */
function tileOrigin(o: NonNullable<(typeof demos)[number]['origin']>): HTMLElement {
  const el = document.createElement('p');
  el.className = 'tile-credits';
  const orig = document.createElement('a');
  orig.href = o.url;
  orig.rel = 'noopener';
  orig.textContent = o.after;
  const notes = document.createElement('a');
  notes.href = `https://github.com/arnurb/Natyalipi/blob/main/docs/${o.doc ?? 'classic'}/README.md#${o.notes}`;
  notes.textContent = 'notes';
  el.append(...(o.platform ? [`${o.platform} · `] : []), 'after ', orig, ` (${o.license}) · `, notes);
  el.title = `Rebuilt by Arnav and Claude from ${o.after} by ${o.by}. No code, art or text from the original is used.`;
  return el;
}

/** The first credit line for a tile ("made by Arnav and Claude"); the full list is in the tooltip, the pause menu and under the game. */
function tileCredits(credits: (typeof demos)[number]['credits']): HTMLElement {
  const el = document.createElement('p');
  el.className = 'tile-credits';
  const shown = credits.slice(0, 1);
  el.textContent = creditsSummary(shown.map((c) => ({ ...c, role: c.role.toLowerCase() })));
  el.title = formatCredits(credits).join('\n');
  return el;
}

// Only animate what is on screen, and nothing at all for reduced motion.
if (!reducedMotion) {
  header.loop.start();
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const loop = previews.get(e.target)?.loop;
      if (e.isIntersecting) loop?.start();
      else loop?.stop();
    }
  });
  for (const el of previews.keys()) seen.observe(el);
}
