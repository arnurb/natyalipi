import { renderMarkdown } from '../docs/markdown';
import { startAnalytics } from '../site/analytics';
import { crtParam, mountCrtToggle } from '../site/crt-toggle';
import { highlight } from './highlight';
import { Progress, browserStore } from './progress';
import { type FromFrame, type ToFrame, readFromFrame } from './protocol';
import { TUTORIALS, type Tutorial, findTutorial } from './tutorials';

/**
 * The tutorial page: the lesson on the left, the stage and the code on the
 * right. The code runs in a sandboxed frame (learn-frame.html); this page only
 * sends it text and shows what comes back. Edits run as you type, and each run
 * is judged against the step's goal.
 */

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const tutorial: Tutorial = findTutorial(params.get('t')) ?? TUTORIALS[0]!;
const progress = new Progress(browserStore());

document.title = `${tutorial.title} · Learn Natyalipi`;
$('title').textContent = `/ ${tutorial.title}`;
startAnalytics(`/learn/${tutorial.id}`, `Tutorial: ${tutorial.title}`);

const frame = $<HTMLIFrameElement>('stage');
const editor = $<HTMLTextAreaElement>('code');
const hl = $('highlight');
const gutter = $('gutter');
const status = $('status');
const errorLine = $('error');
const solutionBtn = $<HTMLButtonElement>('solution');

const asked = Number(params.get('step'));
let stepIndex = Number.isInteger(asked) && asked >= 1 ? Math.min(tutorial.steps.length, asked) - 1 : firstOpenStep();
let runId = 0;
let ready = false;
let pending: ToFrame | undefined;
let errorAt: number | undefined;
/** While the solution is shown: the learner's own code, to go back to. */
let mine: string | undefined;

function firstOpenStep(): number {
  const i = tutorial.steps.findIndex((_, k) => !progress.isDone(tutorial.id, k));
  return i < 0 ? 0 : i;
}

// ------------------------------------------------------------------ stage frame

// Scripts only, with an opaque origin. The dev server needs same-origin to serve modules.
frame.setAttribute('sandbox', import.meta.env.DEV ? 'allow-scripts allow-same-origin' : 'allow-scripts');
frame.setAttribute('referrerpolicy', 'no-referrer');
frame.setAttribute('allow', 'autoplay');
const crt = crtParam();
frame.src = crt ? `./learn-frame.html?crt=${encodeURIComponent(crt)}` : './learn-frame.html';
mountCrtToggle();

function run() {
  runId++;
  setError(undefined);
  status.className = 'goal-status';
  status.textContent = 'running...';
  const msg: ToFrame = { type: 'learn:run', tutorial: tutorial.id, step: stepIndex, code: editor.value, runId };
  if (ready) frame.contentWindow?.postMessage(msg, '*');
  else pending = msg;
}

addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow) return;
  const m = readFromFrame(e.data);
  if (!m) return;
  if (m.type === 'learn:ready') {
    ready = true;
    if (pending) frame.contentWindow?.postMessage(pending, '*');
    pending = undefined;
    return;
  }
  if (m.runId !== runId) return; // an older run
  onResult(m);
});

function onResult(m: Exclude<FromFrame, { type: 'learn:ready' }>) {
  if (m.type === 'learn:error') {
    setError(m.line ? `line ${m.line}: ${m.message}` : m.message, m.line);
    status.className = 'goal-status bad';
    status.textContent = 'The code stopped with an error (the red line over the code). Fix it and the stage runs again.';
    return;
  }
  if (m.ok) {
    status.className = 'goal-status good';
    status.textContent = mine === undefined ? '✓ goal met. Nicely done.' : '✓ the solution meets the goal. Go back to your code and try it yourself.';
    if (mine === undefined) {
      progress.markDone(tutorial.id, stepIndex);
      renderSteps();
      renderNav();
    }
  } else {
    status.className = 'goal-status';
    status.textContent = `not yet: ${m.message}`;
  }
}

function setError(text: string | undefined, line?: number) {
  errorLine.textContent = text ?? '';
  errorLine.hidden = !text;
  errorAt = line;
  renderGutter();
}

// ------------------------------------------------------------------ editor

function renderGutter() {
  const n = editor.value.split('\n').length;
  let html = '';
  for (let i = 1; i <= n; i++) html += i === errorAt ? `<span class="err">${i}</span>\n` : `${i}\n`;
  gutter.innerHTML = html;
}

function renderCode() {
  hl.innerHTML = highlight(editor.value);
  renderGutter();
  syncScroll();
}

function syncScroll() {
  hl.scrollTop = editor.scrollTop;
  hl.scrollLeft = editor.scrollLeft;
  gutter.scrollTop = editor.scrollTop;
}

let timer: ReturnType<typeof setTimeout> | undefined;
editor.addEventListener('input', () => {
  renderCode();
  if (mine === undefined) progress.saveCode(tutorial.id, stepIndex, editor.value);
  clearTimeout(timer);
  if ($<HTMLInputElement>('auto').checked) timer = setTimeout(run, 700);
});
editor.addEventListener('scroll', syncScroll);
editor.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    clearTimeout(timer);
    run();
    return;
  }
  const { selectionStart: a, selectionEnd: b, value } = editor;
  const insert = (text: string) => {
    // execCommand keeps the browser's undo history; fall back to setRangeText.
    if (!document.execCommand('insertText', false, text)) editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  };
  if (e.key === '}' && a === b) {
    // A closing brace on a line of only spaces steps back one indent level.
    const lineStart = value.lastIndexOf('\n', a - 1) + 1;
    const before = value.slice(lineStart, a);
    if (before.length >= 2 && /^ +$/.test(before)) {
      e.preventDefault();
      editor.setSelectionRange(a - 2, a);
      insert('}');
    }
  } else if (e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault();
    insert('  ');
  } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
    // Keep the indent of the line above, one level more after an opening brace.
    e.preventDefault();
    const lineStart = value.lastIndexOf('\n', a - 1) + 1;
    const indent = /^ */.exec(value.slice(lineStart, a))![0];
    insert(`\n${indent}${/[{([]\s*$/.test(value.slice(lineStart, a)) ? '  ' : ''}`);
  }
});

$('run').addEventListener('click', () => {
  clearTimeout(timer);
  run();
});
$('reset').addEventListener('click', () => {
  mine = undefined;
  progress.saveCode(tutorial.id, stepIndex, undefined);
  load(tutorial.steps[stepIndex]!.starter);
});
solutionBtn.addEventListener('click', () => {
  if (mine === undefined) {
    mine = editor.value;
    load(tutorial.steps[stepIndex]!.solution);
    solutionBtn.textContent = 'back to my code';
    editor.readOnly = true;
  } else {
    const code = mine;
    mine = undefined;
    load(code);
  }
});

function load(code: string) {
  if (mine === undefined) {
    solutionBtn.textContent = 'show solution';
    editor.readOnly = false;
  }
  editor.value = code;
  editor.scrollTop = 0;
  renderCode();
  run();
}

// ------------------------------------------------------------------ lesson

function lessonLink(url: string): string {
  return url;
}

function renderSteps() {
  const list = $('steps');
  list.replaceChildren(
    ...tutorial.steps.map((s, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `step-link${i === stepIndex ? ' current' : ''}`;
      const done = progress.isDone(tutorial.id, i);
      b.textContent = `${done ? '✓' : i === stepIndex ? '>' : ' '} ${i + 1}. ${s.title}`;
      if (done) b.classList.add('done');
      b.addEventListener('click', () => goTo(i));
      li.append(b);
      return li;
    }),
  );
}

function renderNav() {
  const last = stepIndex === tutorial.steps.length - 1;
  $<HTMLButtonElement>('prev').disabled = stepIndex === 0;
  const next = $<HTMLButtonElement>('next');
  next.hidden = last;
  next.classList.toggle('ready', progress.isDone(tutorial.id, stepIndex));
  const allDone = progress.count(tutorial.id, tutorial.steps.length) === tutorial.steps.length;
  $('finale').hidden = !(last && allDone);
}

function renderChoices() {
  $('choices').replaceChildren(
    ...tutorial.next.map((c, i) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      const t = findTutorial(c.to);
      a.href = t ? `./tutorial.html?t=${t.id}` : c.to;
      a.textContent = `> ${i + 1}. ${c.label}`;
      li.append(a);
      if (t) {
        const tag = document.createElement('span');
        tag.className = 'choice-tag';
        tag.textContent = ` (${t.title}, ${t.minutes} min)`;
        li.append(tag);
      }
      return li;
    }),
  );
}

function goTo(i: number) {
  stepIndex = i;
  mine = undefined;
  const url = new URL(location.href);
  url.searchParams.set('t', tutorial.id);
  url.searchParams.set('step', String(i + 1));
  history.replaceState(null, '', url);
  const step = tutorial.steps[i]!;
  $('lesson').innerHTML = `<h2>${i + 1}. ${escape(step.title)}</h2>${renderMarkdown(step.body.trim(), lessonLink).html}`;
  $('goal').textContent = step.goal;
  renderSteps();
  renderNav();
  load(progress.code(tutorial.id, i) ?? step.starter);
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

$('scene').textContent = tutorial.scene;
$('prev').addEventListener('click', () => goTo(Math.max(0, stepIndex - 1)));
$('next').addEventListener('click', () => goTo(Math.min(tutorial.steps.length - 1, stepIndex + 1)));
renderChoices();
goTo(stepIndex);
