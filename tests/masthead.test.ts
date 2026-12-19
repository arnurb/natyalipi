import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headless, platform } from '../src';
import { demos } from '../examples/sketches';
import { aiDesk, autoplay } from '../examples/sketches/masthead/ai';
import { makeMasthead } from '../examples/sketches/masthead';
import { addRoute, CAMPAIGNS, checkItem, nextCheck, overclaims, rawNumber, RANKS, deskSize, loadGame, newGame, nextEdition, publish, routePlan, saveGame, stepWeek, storyOf, verdict } from '../examples/sketches/masthead/rules';
import { STORIES } from '../examples/sketches/masthead/stories';
import { EDGES, shortestPath, TOWNS } from '../examples/sketches/masthead/world';

describe('masthead world', () => {
  it('connects every town by road', () => {
    for (let t = 1; t < TOWNS.length; t++) expect(shortestPath(0, t, ['road'], 1890), TOWNS[t]!.name).toBeDefined();
    for (const e of EDGES) expect(e.a !== e.b && !!TOWNS[e.a] && !!TOWNS[e.b]).toBe(true);
  });

  it('gets bundles to town faster by rail than by horse wagon', () => {
    const wagon = routePlan({ plant: 2, vehicle: 'wagon', stops: [1] }, 1890);
    const rail = routePlan({ plant: 2, vehicle: 'rail', stops: [1] }, 1890);
    expect(rail.ok && wagon.ok).toBe(true);
    expect(rail.arrive[0]!).toBeLessThan(wagon.arrive[0]!);
  });

  it('gives every story unique ids and three or more toned headlines', () => {
    const ids = new Set<string>();
    for (const s of STORIES) {
      expect(ids.has(s.id), s.id).toBe(false);
      ids.add(s.id);
      expect(s.heads.length, s.id).toBeGreaterThanOrEqual(3);
      for (const h of s.heads) expect(h, s.id).toMatch(/^[SPLRO]\|/);
      expect(s.from).toBeLessThanOrEqual(s.to);
    }
  });
});

describe('masthead rules', () => {
  it('plays every campaign to its last year with the autoplayer', () => {
    for (const c of CAMPAIGNS) {
      const g = autoplay(newGame({ campaign: c.id, home: 4, seed: 5 }));
      expect(g.over, c.id).toBe('end');
      expect(g.history.length).toBeGreaterThan(10);
      expect(Number.isFinite(g.cash)).toBe(true);
    }
  }, 60_000);

  it('is deterministic for a seed, and survives a save and load', () => {
    const a = newGame({ campaign: 'quick', home: 5, seed: 42 });
    const b = loadGame(saveGame(newGame({ campaign: 'quick', home: 5, seed: 42 })))!;
    autoplay(a);
    autoplay(b);
    expect(Math.round(a.cash)).toBe(Math.round(b.cash));
    expect(a.log.map((l) => l.text)).toEqual(b.log.map((l) => l.text));
  });

  it('deals a full desk with no more than two stories of a kind', () => {
    const g = newGame({ campaign: 'disruption', home: 2, seed: 3 });
    for (let turn = 0; turn < 10 && !g.over; turn++) {
      expect(g.desk.length).toBe(deskSize(g));
      const cats = new Map<string, number>();
      for (const i of g.desk) cats.set(storyOf(i).cat, (cats.get(storyOf(i).cat) ?? 0) + 1);
      expect(Math.max(...cats.values())).toBeLessThanOrEqual(2);
      publish(g, aiDesk(g));
      while (!stepWeek(g));
      nextEdition(g);
    }
  });

  it('ranks an honest paper above a sensational one', () => {
    const honest = verdict(autoplay(newGame({ campaign: 'broadcast', home: 2, seed: 8 })));
    const hot = verdict(autoplay(newGame({ campaign: 'broadcast', home: 2, seed: 8 }), { sensational: true }));
    expect(honest.rank).toBeGreaterThan(hot.rank);
    expect(honest.trust).toBeGreaterThan(hot.trust);
  }, 30_000);

  it('pays for a rail route and brings readers in a new town by breakfast', () => {
    const g = newGame({ campaign: 'full', home: 2, seed: 1 });
    const cash = g.cash;
    expect(addRoute(g, 2, 'rail', [18, 1])).toBeDefined();
    expect(g.cash).toBeLessThan(cash);
    publish(g, aiDesk(g, { passive: true }));
    for (let i = 0; i < 30; i++) stepWeek(g);
    expect(g.towns[1]!.hour).toBeLessThan(7);
    expect(g.towns[1]!.readers).toBeGreaterThan(0);
  });
});

describe('masthead media literacy', () => {
  it('checks a story in three steps: the source, other coverage, then the claim', () => {
    const g = newGame({ campaign: 'quick', home: 2, seed: 4 });
    g.checksLeft = 9;
    const it = g.desk[0]!;
    expect(nextCheck(it)).toBe('Investigate');
    expect(checkItem(g, it.key)).toMatch(/^(Source|Who benefits)/);
    expect(checkItem(g, it.key)).toMatch(/^Find/);
    expect(checkItem(g, it.key)).toMatch(/^Trace/);
    expect(nextCheck(it)).toBeUndefined();
    expect(checkItem(g, it.key)).toBeUndefined();
    expect(g.checksLeft).toBe(6);
  });

  it('flags headlines that claim more than their evidence and numbers without a base', () => {
    const g = newGame({ campaign: 'disruption', home: 2, seed: 4 });
    const it = { ...g.desk[0]!, src: 'rumor' as const, heads: [{ text: 'a', tone: 'S' as const }, { text: 'b', tone: 'P' as const }, { text: 'c', tone: 'L' as const }] };
    expect(overclaims(it, 0)).toBe(false);
    expect(overclaims(it, 1)).toBe(true);
    expect(overclaims({ ...it, src: 'verified' }, 1)).toBe(false);
    expect(overclaims({ ...it, src: 'verified' }, 2)).toBe(true);
    for (const s of STORIES.filter((x) => x.base)) {
      expect(s.raw?.length, s.id).toBeGreaterThan(0);
      expect(s.raw, s.id).not.toContain(0);
    }
    expect(rawNumber({ ...it, id: 'burglaries' }, 1)).toBe(true);
  });

  it('introduces every trap once, and a careful desk beats a sensational one at all of them', () => {
    const careful = autoplay(newGame({ campaign: 'full', home: 2, seed: 8 }));
    const hot = autoplay(newGame({ campaign: 'full', home: 2, seed: 8 }), { sensational: true });
    expect(Object.keys(hot.met).sort()).toEqual(['check', 'feed', 'headline', 'numbers', 'release']);
    for (const id of ['check', 'headline', 'numbers', 'feed'] as const) expect(careful.lit[id].bad, id).toBeLessThan(hot.lit[id].bad);
    expect(careful.lit.check.good).toBeGreaterThan(10);
    expect(hot.log.some((l) => l.kind === 'slip')).toBe(true);
  }, 30_000);
});

describe('masthead game', () => {
  const tap = (run: ReturnType<typeof headless>, code: string) => {
    run.g.input.keyDown(code);
    run.loop.step(1);
    run.g.input.keyUp(code);
    run.loop.step(20);
  };

  it('shows the title, then the desk, the morning after and the map', () => {
    const store = new platform.MemoryStore();
    const title = headless({ cols: 120, rows: 50 }, makeMasthead({ store }));
    title.loop.step(60);
    expect(title.g.buffer.toText()).toContain('A NEWSPAPER TYCOON GAME');

    const run = headless({ cols: 120, rows: 50 }, makeMasthead({ store, start: { campaign: 'quick', home: 2, seed: 1 } }));
    run.loop.step(5);
    expect(run.g.buffer.toText()).toContain('NIGHT DESK');
    // The copy desk explains checking first.
    expect(run.g.buffer.toText()).toContain('FROM THE COPY DESK');
    tap(run, 'Enter');
    while (run.g.buffer.toText().includes('FROM THE COPY DESK')) tap(run, 'Enter');
    tap(run, 'KeyC');
    expect(run.g.buffer.toText()).toMatch(/Source:|Who benefits\?/);
    tap(run, 'KeyL');
    tap(run, 'Enter');
    expect(run.g.buffer.toText()).toContain('THE MORNING AFTER');
    for (let i = 0; i < 4 && !run.g.buffer.toText().includes('Reports'); i++) tap(run, 'Enter');
    expect(run.g.buffer.toText()).toContain('Reports');
    expect(run.g.buffer.toText()).toContain('Actions');
  });

  it('opens on the final verdict after an autoplayed campaign', () => {
    const run = headless({ cols: 120, rows: 50 }, makeMasthead({ store: new platform.MemoryStore(), start: { campaign: 'quick', home: 2, seed: 1 }, autoTurns: 99 }));
    run.loop.step(5);
    expect(RANKS.some((r) => run.g.buffer.toText().includes(r))).toBe(true);
  });

  it('is listed with the original games, and the old lab URL redirects', () => {
    const d = demos.find((x) => x.id === 'masthead')!;
    expect(d.section).toBe('games');
    expect(d.title).toBe('Morning Dispatch!');
    expect(d.screen).toEqual({ cols: 120, rows: 50, fontSize: 12 });
    expect(readFileSync('examples/masthead-lab.html', 'utf8')).toContain('play.html?demo=masthead');
  });
});
