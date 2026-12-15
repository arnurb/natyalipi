import { type SketchHandle, crtFromParam, sketch } from '../../src';
import { isSandboxed } from '../community/protocol';
import { type FromFrame, readToFrame } from './protocol';
import { LEARN_COLS, LEARN_ROWS, type LearnerError, compile, runCheck } from './run';
import { findTutorial } from './tutorials';

/**
 * The tutorial stage: runs the learner's code inside a sandboxed iframe (an
 * opaque origin, like community games), so whatever they type cannot reach
 * the site's storage or the page around it. Each run replaces the sketch on
 * the canvas and then judges the step's goal headless with scripted keys.
 */

const stage = document.getElementById('stage')!;
const send = (m: FromFrame) => parent.postMessage(m, '*');
let handle: SketchHandle | undefined;

function fit() {
  const c = handle?.renderer.canvas;
  if (!c) return;
  const scale = Math.min(innerWidth / c.width, innerHeight / c.height);
  c.style.width = `${Math.floor(c.width * scale)}px`;
  c.style.height = `${Math.floor(c.height * scale)}px`;
}

function report(runId: number, e: LearnerError) {
  send({ type: 'learn:error', runId, message: e.message, line: e.line });
}

function run(code: string, tutorialId: string, stepIndex: number, runId: number) {
  handle?.stop();
  handle = undefined;
  let setup;
  try {
    setup = compile(code, (e) => report(runId, e));
  } catch (e) {
    report(runId, e as LearnerError);
    return;
  }
  handle = sketch({ cols: LEARN_COLS, rows: LEARN_ROWS, fontSize: 16, splash: false, crt: crtFromParam(new URLSearchParams(location.search).get('crt')) }, setup, stage);
  fit();
  const step = findTutorial(tutorialId)?.steps[stepIndex];
  if (step) {
    // Judge after the frame has painted, so a slow check never delays the first picture.
    setTimeout(() => {
      const r = runCheck(code, step.check);
      if (r.ok) send({ type: 'learn:check', runId, ok: true, message: 'Goal met.' });
      else if (r.error) report(runId, r.error); // e.g. a typo in a branch only the check's key presses reach
      else send({ type: 'learn:check', runId, ok: false, message: r.message });
    }, 50);
  }
}

if (!isSandboxed(self.origin, window !== parent, import.meta.env.DEV)) {
  stage.textContent = 'The tutorial stage only runs inside the tutorial page.';
} else {
  addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const m = readToFrame(e.data);
    if (m) run(m.code, m.tutorial, m.step, m.runId);
  });
  addEventListener('resize', fit);
  addEventListener('pointerdown', () => window.focus());
  send({ type: 'learn:ready' });
}
