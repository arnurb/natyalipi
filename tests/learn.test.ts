import { describe, expect, it } from 'vitest';
import { LearnerError, compile, protectLoops, runCheck } from '../examples/learn/run';
import { TUTORIALS, findTutorial } from '../examples/learn/tutorials';


import { headless } from '../src';
import { SHORTS } from '../examples/learn/shorts';
import { demos as DEMOS } from '../examples/sketches';

describe('tutorials', () => {
  it('have unique ids and point their choices at real tutorials or pages', () => {
    const ids = TUTORIALS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TUTORIALS) {
      expect(t.steps.length, t.id).toBeGreaterThanOrEqual(3);
      expect(t.next.length, t.id).toBeGreaterThanOrEqual(2);
      for (const c of t.next) expect(c.to.startsWith('./') || !!findTutorial(c.to), `${t.id} -> ${c.to}`).toBe(true);
    }
  });

  for (const t of TUTORIALS) {
    describe(t.title, () => {
      t.steps.forEach((s, i) => {
        it(`step ${i + 1} (${s.title}): the solution passes and the starter does not`, () => {
          expect(s.starter, 'starter differs from solution').not.toBe(s.solution);
          const good = runCheck(s.solution, s.check);
          expect(good, 'solution').toEqual({ ok: true });
          const bad = runCheck(s.starter, s.check);
          expect(bad.ok, 'starter').toBe(false);
          // The starter runs without errors: it only falls short of the goal.
          expect(bad.ok === false && bad.error, `starter error: ${bad.ok ? '' : bad.message}`).toBeFalsy();
        });
      });
    });
  }
});

describe('running learner code', () => {
  it('reports syntax errors', () => {
    const r = runCheck('g.draw = () => {', () => true);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.error).toBeInstanceOf(LearnerError);
  });

  it('reports runtime errors with the line in the learner code', () => {
    const r = runCheck('const a = 1;\n\ng.draw = () => {\n  nope();\n};\n', () => true);
    expect(r).toMatchObject({ ok: false, error: { line: 4 } });
    expect(r.ok === false && r.message).toContain('nope');
  });

  it('lets learner code shadow engine names', () => {
    expect(runCheck("const rect = 3;\ng.draw = () => { g.clear(); g.text(0, 0, 'r' + rect); };", (p) => p.has('r3') || 'no')).toEqual({ ok: true });
  });

  it('stops a runaway loop instead of hanging', () => {
    const r = runCheck('g.draw = () => { let i = 0; while (i < 10) { g.clear(); } };', () => true);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.message).toMatch(/loop/);
  });

  it('guards loops without moving lines', () => {
    const src = "for (let i = 0; i < 3; i++) {\n  x();\n}\nwhile (a(')')) {}\n// for (;;) {\nconst s = 'while (1) {';\ndo { y(); } while (0);\n";
    const out = protectLoops(src);
    expect(out.split('\n').length).toBe(src.split('\n').length);
    expect(out.match(/__loop\(\)/g)).toHaveLength(3);
    expect(out).toContain("const s = 'while (1) {';");
  });

  it('keeps guarding update and draw after they are reassigned', () => {
    const errors: string[] = [];
    const setup = compile("g.update = () => { g.draw = () => { throw new Error('late'); }; };", (e) => errors.push(e.message));
    const { loop } = headless({ cols: 10, rows: 4 }, setup);
    loop.step(2);
    loop.step(2);
    expect(errors).toEqual(['late']);
  });
});


describe('short video ideas', () => {
  it('parse from the markdown, each tied to a playable game and a book', () => {
    expect(SHORTS.length).toBeGreaterThanOrEqual(12);
    const ids = new Set(DEMOS.map((d) => d.id));
    for (const s of SHORTS) {
      expect(s.book, `${s.title} book`).toBeTruthy();
      expect(s.idea && s.hook && s.exercise && s.ask, `${s.title} fields`).toBeTruthy();
      expect(s.beats.length, `${s.title} beats`).toBeGreaterThanOrEqual(3);
      expect(s.demos.length + (/tutorial/i.test(s.game) ? 1 : 0), `${s.title} game`).toBeGreaterThan(0);
      for (const d of s.demos) expect(ids.has(d), `${s.title}: ${d}`).toBe(true);
    }
  });

  it('name only tutorials that exist', () => {
    const titles = TUTORIALS.map((t) => t.title.toLowerCase());
    for (const s of SHORTS) {
      for (const m of s.game.matchAll(/(?:the )?([A-Z][\w ,']+?) tutorial/g)) expect(titles, s.title).toContain(m[1]!.toLowerCase());
    }
  });
});
