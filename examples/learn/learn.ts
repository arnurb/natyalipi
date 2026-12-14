import { banner, CellBuffer, headless, named } from '../../src';
import { startAnalytics } from '../site/analytics';
import { Progress, browserStore } from './progress';
import { compile } from './run';
import { SHORTS } from './shorts';
import { TUTORIALS } from './tutorials';

/**
 * The learn hub: the tutorials as cards (each with a text snapshot of what
 * its last step builds, made by running the solution headless), a note for
 * teachers, and the short video ideas from docs/education/SHORTS.md.
 */

startAnalytics('/learn', 'Learn');
const progress = new Progress(browserStore());
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

// Title in the engine's own banner font.
const title = new CellBuffer(40, 5);
banner(title, 0, 0, 'LEARN', named.white);
document.querySelector('.learn-title')!.textContent = title.toText().replace(/ +$/gm, '');

/** What a tutorial's last step looks like after a few seconds, as plain text. */
function snapshot(code: string, seconds: number): string {
  try {
    const { loop, g } = headless({ cols: 64, rows: 32, seed: 7 }, compile(code, () => {}));
    loop.step(Math.round(seconds * 60));
    return g.buffer.toText();
  } catch {
    return '';
  }
}

const SNAP_SECONDS: Record<string, number> = { 'curtain-call': 0.5, rally: 4, 'depth-of-field': 2 };

const list = document.getElementById('tutorial-list')!;
TUTORIALS.forEach((t, i) => {
  const li = el('li', 'lesson-card');
  const a = el('a', 'lesson-link');
  a.href = `./tutorial.html?t=${t.id}`;
  const pre = el('pre', 'lesson-snap', snapshot(t.steps[t.steps.length - 1]!.solution, SNAP_SECONDS[t.id] ?? 1));
  pre.setAttribute('aria-hidden', 'true');
  const head = el('p', 'lesson-head');
  head.append(el('span', 'lesson-num', `${i + 1}`), el('strong', undefined, t.title), el('span', 'lesson-min', `${t.minutes} min`));
  const done = progress.count(t.id, t.steps.length);
  const meter = el('p', 'lesson-progress', `${'#'.repeat(done)}${'.'.repeat(t.steps.length - done)}  ${done === t.steps.length ? 'done' : done ? `${done} of ${t.steps.length} steps` : `${t.steps.length} steps`}`);
  const topics = el('p', 'lesson-topics', t.topics.join(' · '));
  a.append(pre, head, el('p', 'lesson-blurb', t.blurb), topics, meter);
  li.append(a);
  list.append(li);
});

const shorts = document.getElementById('shorts-list')!;
SHORTS.forEach((s, i) => {
  const li = el('li', 'short-card');
  const head = el('p', 'short-head');
  head.append(el('span', 'lesson-num', `${i + 1}`), el('strong', undefined, s.title));
  const hook = el('p', 'short-hook', s.hook);
  const idea = el('p', 'short-idea', s.idea);
  const beats = el('ol', 'short-beats');
  for (const b of s.beats) beats.append(el('li', undefined, b));
  const exercise = el('p', 'short-exercise');
  exercise.append(el('span', 'short-label', 'try it: '), s.exercise);
  const book = el('p', 'short-book');
  book.append(el('span', 'short-label', 'book: '), s.book.replace(/\*/g, ''));
  const play = el('p', 'short-play');
  play.append(el('span', 'short-label', 'game: '));
  s.demos.forEach((d, k) => {
    if (k) play.append(', ');
    const a = el('a', undefined, d);
    a.href = `./play.html?demo=${d}`;
    play.append(a);
  });
  if (/tutorial/i.test(s.game)) {
    const t = TUTORIALS.find((x) => s.game.toLowerCase().includes(`${x.title.toLowerCase()} tutorial`));
    if (t) {
      if (s.demos.length) play.append(', ');
      const a = el('a', undefined, `${t.title} tutorial`);
      a.href = `./tutorial.html?t=${t.id}`;
      play.append(a);
    }
  }
  li.append(head, hook, idea, beats, exercise, book, play);
  shorts.append(li);
});
