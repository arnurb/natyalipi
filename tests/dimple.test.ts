import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headless } from '../src';
import { makeDimple } from '../examples/sketches/dimple';
import { HOLES } from '../examples/sketches/dimple/holes';
import { routeField, solve } from '../examples/sketches/dimple/solver';
import { WINDING } from '../examples/sketches/dimple/winding';
import { Course, newHole, playShots, shoot, stepHole, Tile, TICK } from '../examples/sketches/dimple/rules';
import { demos } from '../examples/sketches';

const deg = (d: number) => (d * Math.PI) / 180;
const ALL = [...HOLES, ...WINDING];
/** Shoot and step until the ball settles (or a time limit). */
const settle = (s: ReturnType<typeof newHole>, seconds = 40) => {
  for (let t = 0; t < seconds && (s.phase === 'roll' || s.phase === 'penalty'); t += TICK) stepHole(s);
};

describe('dimple course', () => {
  it('has well formed holes', () => {
    for (const h of ALL) {
      const c = new Course(h);
      expect(h.par, h.name).toBeGreaterThanOrEqual(2);
      expect(h.motto.length, h.name).toBeGreaterThan(0);
      expect(c.spinners.length, h.name).toBe((h.spinners ?? []).length);
      expect(c.kindAt(Math.floor(c.tee.x), Math.floor(c.tee.z)), h.name).toBe(Tile.Green);
      if (h.heights) {
        expect(h.heights.length, h.name).toBe(h.map.length);
        h.heights.forEach((row, i) => expect(row.length, `${h.name} row ${i}`).toBe(h.map[i]!.length));
      }
    }
  });

  it('builds ramps from the heights at their two ends', () => {
    const c = new Course(HOLES.find((h) => h.name === 'Shelf')!);
    // The low end meets the floor (0), the high end the shelf (1).
    expect(c.heightAt(3.5, 4.001)).toBeCloseTo(0, 2);
    expect(c.heightAt(3.5, 5.999)).toBeCloseTo(1, 2);
    expect(c.heightAt(3.5, 5)).toBeCloseTo(0.5, 5);
    expect(c.slopeAt(3.5, 5)[1]).toBeCloseTo(0.5, 5);
    // Walls stand above the highest floor they touch.
    expect(c.heightAt(0.5, 7.5)).toBeGreaterThan(1);
    expect(c.heightAt(0.5, 1.5)).toBeLessThan(0.5);
  });

  it('sinks every hole at or under par with its solution', () => {
    for (const h of ALL) {
      expect(h.solution.length, h.name).toBeGreaterThan(0);
      const s = playShots(h);
      expect(s.phase, h.name).toBe('sunk');
      expect(s.strokes, h.name).toBeLessThanOrEqual(h.par);
    }
  });

  it('does not give the hole away to a straight putt at the cup', () => {
    for (const name of ['Opener', 'Elbow', 'Moat', 'Terrace']) {
      const h = HOLES.find((x) => x.name === name)!;
      for (let p = 0.1; p <= 1; p += 0.05) {
        const s = newHole(h);
        shoot(s, Math.atan2(s.course.cup.z - s.ball.z, s.course.cup.x - s.ball.x), p);
        settle(s);
        expect(s.phase === 'sunk' && s.strokes === 1, `${name} at ${p.toFixed(2)}`).toBe(false);
      }
    }
  });

  it('always comes to rest on the green, never inside a wall', () => {
    for (const h of ALL) {
      for (let a = 0; a < 360; a += 30) {
        for (const p of [0.3, 0.7, 1]) {
          const s = newHole(h);
          shoot(s, deg(a), p);
          settle(s);
          expect(['aim', 'sunk'], `${h.name} ${a} ${p}`).toContain(s.phase);
          const b = s.ball;
          expect(Number.isFinite(b.x) && Number.isFinite(b.z), h.name).toBe(true);
          const k = s.course.kindAt(Math.floor(b.x), Math.floor(b.z));
          expect([Tile.Green, Tile.Sand, Tile.Ramp], `${h.name} ${a} ${p}`).toContain(k);
        }
      }
    }
  });

  it('rolls a soft putt back down the ramp', () => {
    const h = HOLES.find((x) => x.name === 'Shelf')!;
    const s = newHole(h);
    shoot(s, deg(90), 0.35);
    let top = 0;
    for (let t = 0; t < 20 && s.phase === 'roll'; t += TICK) {
      stepHole(s);
      top = Math.max(top, s.ball.z);
    }
    expect(top).toBeGreaterThan(4.2);
    expect(s.ball.z).toBeLessThan(4);
    expect(s.phase).toBe('aim');
  });

  it('costs a stroke and puts the ball back after water', () => {
    const h = HOLES.find((x) => x.name === 'Moat')!;
    const s = newHole(h);
    const tee = { ...s.ball };
    // Straight up the middle runs into the moat.
    shoot(s, deg(90), 0.5);
    const seen: string[] = [];
    for (let t = 0; t < 20 && s.phase !== 'aim'; t += TICK) seen.push(...stepHole(s));
    expect(seen).toContain('splash');
    expect(s.strokes).toBe(2);
    expect(s.ball.x).toBeCloseTo(tee.x, 5);
    expect(s.ball.z).toBeCloseTo(tee.z, 5);
  });

  it('lips out when the ball is too fast over the cup', () => {
    const h = HOLES.find((x) => x.name === 'Opener')!;
    const s = newHole(h);
    // Put the ball just short of the cup and hit it hard straight over.
    Object.assign(s.ball, { x: s.course.cup.x, z: s.course.cup.z - 1.2 });
    shoot(s, deg(90), 0.9);
    const seen: string[] = [];
    for (let t = 0; t < 0.5; t += TICK) seen.push(...stepHole(s));
    expect(seen).toContain('lip');
    expect(seen).not.toContain('sink');
  });

  it('replays the same way every time', () => {
    for (const h of ALL) {
      const a = playShots(h, [[37, 0.61], [200, 0.4]]);
      const b = playShots(h, [[37, 0.61], [200, 0.4]]);
      expect([a.ball.x, a.ball.z, a.strokes]).toEqual([b.ball.x, b.ball.z, b.strokes]);
    }
  });
});

describe('dimple solver', () => {
  it('finds a route from every tee to its cup, the long way round', () => {
    for (const h of ALL) {
      const c = new Course(h);
      const f = routeField(c);
      const d = f[c.index(Math.floor(c.tee.x), Math.floor(c.tee.z))]!;
      expect(Number.isFinite(d), h.name).toBe(true);
      // Never shorter than the straight line.
      expect(d, h.name).toBeGreaterThanOrEqual(Math.hypot(c.tee.x - c.cup.x, c.tee.z - c.cup.z) - 1);
    }
    // The spiral's way in is far longer than the gap between tee and cup.
    const spiral = new Course(WINDING.find((h) => h.name === 'Spiral')!);
    const d = routeField(spiral)[spiral.index(Math.floor(spiral.tee.x), Math.floor(spiral.tee.z))]!;
    expect(d).toBeGreaterThan(3 * Math.hypot(spiral.tee.x - spiral.cup.x, spiral.tee.z - spiral.cup.z));
  });

  it('treats ledges as one way: no route climbs up a drop', () => {
    const t = new Course(WINDING.find((h) => h.name === 'Terraces')!);
    const f = routeField(t);
    // The cup is on the bottom terrace; the middle terrace reaches it over the ledge.
    expect(Number.isFinite(f[t.index(2, 13)]!)).toBe(true);
  });

  it('solves the opener within par', () => {
    const r = solve(HOLES[0]!, { maxStrokes: 2, angleStep: 4, powerStep: 0.08 });
    expect(r.shots).toBeDefined();
    expect(r.shots!.length).toBeLessThanOrEqual(2);
  }, 60_000);
});

describe('dimple game', () => {
  it('runs the title replay and a hole headless', () => {
    const { g, renderer } = headless({ cols: 80, rows: 45 }, makeDimple());
    for (let i = 0; i < 600; i++) g._step(1 / 60);
    g._draw();
    renderer.present();
    expect(renderer.text).toContain('press Enter to play');

    let mode = '';
    const run = headless({ cols: 80, rows: 45 }, makeDimple({ hole: 0, onState: (_, m) => (mode = m) }));
    run.g._step(1 / 60);
    run.g._draw();
    expect(mode).toBe('play');
  });

  it('replays the solver rounds in the game exactly, sweepers and all', () => {
    // The title screen plays each hole's solution through the game's own timing.
    const sunk = new Set<string>();
    const { g } = headless({ cols: 80, rows: 45 }, makeDimple({ course: 'winding', onState: (s) => s.phase === 'sunk' && sunk.add(s.def.name) }));
    for (let i = 0; i < 60 * 150 && sunk.size < WINDING.length; i++) g._step(1 / 60);
    expect([...sunk].sort()).toEqual(WINDING.map((h) => h.name).sort());
  }, 60_000);

  it('stays unlisted: on its own page, in no demo list and not indexed', () => {
    expect(demos.some((d) => /dimple/i.test(d.id) || /dimple/i.test(d.title))).toBe(false);
    const html = readFileSync('examples/dimple-lab.html', 'utf8');
    expect(html).toContain('noindex');
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/dimple/i);
  });
});
