import { describe, expect, it } from 'vitest';
import { headless, Liquid } from '../src';
import { makeBrimswing } from '../examples/sketches/brimswing';
import { LEVELS } from '../examples/sketches/brimswing/levels';
import { MAP_H, MAP_W, newGame, playSolution, solutionInputs, stepGame, TICK } from '../examples/sketches/brimswing/rules';

const SLOW = 60_000;

describe('fluid: Liquid (FLIP with a free surface)', () => {
  it('falls, comes to rest in a flat pool and keeps its particles', () => {
    const liq = new Liquid({ width: 24, height: 20 });
    // A block of liquid in the top left corner.
    for (let y = 2; y < 10; y++) for (let x = 1; x < 8; x++) for (let k = 0; k < 3; k++) liq.add(x + 0.2 + k * 0.3, y + 0.3 + k * 0.2);
    const n = liq.count;
    for (let i = 0; i < 240; i++) liq.step(1 / 30);
    expect(liq.count).toBe(n);
    // It spread along the floor: the surface is level to within a cell or two.
    const height = (x: number) => {
      let h = 0;
      for (let y = 0; y < 20; y++) if (liq.particlesIn(x, y) > 0) h++;
      return h;
    };
    const heights = [2, 6, 12, 17, 21].map(height);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
    expect(Math.min(...heights)).toBeGreaterThan(0);
    // And nothing is left floating above the pool.
    let top = 20;
    for (let i = 0; i < liq.count; i++) top = Math.min(top, liq.y[i]!);
    expect(top).toBeGreaterThan(20 - 6);
  });

  it('drains through a hole in a wall floor and reports what left, by tag', () => {
    const liq = new Liquid({ width: 16, height: 12, edges: { bottom: 'open' } });
    for (let x = 0; x < 16; x++) if (x < 7 || x > 8) liq.grid.setSolid(x, 11);
    for (let y = 1; y < 6; y++) for (let x = 2; x < 14; x++) liq.add(x + 0.5, y + 0.5, 0, 0, x < 8 ? 0 : 1);
    const n = liq.count;
    let gone = 0;
    let tagged = 0;
    for (let i = 0; i < 400; i++) {
      for (const e of liq.step(1 / 30)) {
        expect(e.side).toBe('bottom');
        expect(e.x).toBeGreaterThanOrEqual(7);
        expect(e.x).toBeLessThan(9);
        gone++;
        tagged += e.tag;
      }
    }
    expect(gone + liq.count).toBe(n);
    expect(gone).toBeGreaterThan(n * 0.7);
    expect(tagged).toBeGreaterThan(0);
    expect(tagged).toBeLessThan(gone);
  });

  it('replays bit for bit', () => {
    const run = () => {
      const liq = new Liquid({ width: 20, height: 14, edges: { right: 'open' } });
      for (let i = 0; i < 200; i++) {
        liq.add(1 + (i % 5) * 0.3, 2 + (i % 7) * 0.4, 12, 0);
        liq.step(1 / 30);
      }
      return [liq.count, liq.x[0], liq.y[liq.count - 1], liq.u[3]];
    };
    expect(run()).toEqual(run());
  });
});

describe('brimswing', () => {
  it('has well formed levels', () => {
    for (const l of LEVELS) {
      expect(l.map.length, l.name).toBe(MAP_H);
      for (const row of l.map) expect(row.length, l.name).toBe(MAP_W);
      expect(l.hints.length, l.name).toBe(3);
      const s = newGame(l);
      expect(s.flasks.some((f) => !f.def.waste), l.name).toBe(true);
      expect(s.springs.length, l.name).toBe(l.springs.length);
    }
  });

  it('catches a crane at its next notch and lets it swing on from there', () => {
    const s = newGame(LEVELS[0]!);
    const c = s.cranes[0]!;
    stepGame(s, { crane: 0 });
    expect(c.catching).toBe(true);
    for (let i = 0; i < 60 && !c.locked; i++) stepGame(s);
    expect(c.locked).toBe(true);
    // Stopped at the right end: psi is a quarter turn, the paddle at full swing.
    expect(c.psi).toBeCloseTo(Math.PI / 2, 9);
    expect(c.theta).toBeCloseTo(c.def.amp, 9);
    const rect = [...c.rect];
    for (let i = 0; i < 30; i++) stepGame(s);
    expect(c.rect).toEqual(rect);
    stepGame(s, { crane: 0 });
    expect(c.locked).toBe(false);
    stepGame(s);
    expect(c.theta).toBeLessThan(c.def.amp);
  });

  for (const l of LEVELS) {
    it(`${l.name}: the solution fills every flask`, () => {
      const s = playSolution(l);
      expect(s.lost).toBeUndefined();
      expect(s.won).toBe(true);
    }, SLOW);

    it(`${l.name}: just opening the valve does not`, () => {
      const s = playSolution(l, [[0, 'v']], 45);
      expect(s.won).toBe(false);
    }, SLOW);
  }

  it('never wins on its own with the valve shut', () => {
    for (const l of LEVELS.slice(0, 2)) {
      const s = newGame(l);
      for (let i = 0; i < 20 / TICK; i++) stepGame(s);
      expect(s.won).toBe(false);
      expect(s.liquid.count).toBe(0);
    }
  });

  it('A pinch of saffron: too much saffron spoils the flask', () => {
    const l = LEVELS.find((x) => x.name === 'A pinch of saffron')!;
    // Corking the saffron drain on the first pass lets too much through.
    const s = playSolution(l, [[0, 'v'], [1.6, '1']]);
    expect(s.lost).toBe('spoiled');
  }, SLOW);

  it('Relay: holding the dam forever starves the second flask', () => {
    const l = LEVELS.find((x) => x.name === 'Relay')!;
    const script = l.solution.filter(([t]) => t < 10);
    const s = playSolution(l, script, 40);
    expect(s.won).toBe(false);
    expect(s.flasks.find((f) => f.id === 'a')!.full).toBe(true);
    expect(s.stalled).toBe(true);
  }, SLOW);

  it('solution scripts turn into one input per tick', () => {
    const inputs = [...solutionInputs([[0, 'v'], [0, '1'], [0, '2']], 0.1)];
    expect(inputs[0]).toEqual({ valve: true, crane: 0 });
    expect(inputs[1]).toEqual({ crane: 1 });
  });

  it('shows the how to play card first, then plays', () => {
    const { g, loop } = headless({ cols: 80, rows: 45 }, makeBrimswing());
    loop.step(30);
    expect(g.buffer.toText()).toContain('press Enter to play');
    const tap = (k: string) => {
      g.input.keyDown(k);
      loop.step(1);
      g.input.keyUp(k);
      loop.step(1);
    };
    tap('Enter');
    tap('Enter');
    expect(g.buffer.toText()).toContain('How to play');
    expect(g.buffer.toText()).toContain('catch or let go of a crane');
    tap('Enter');
    loop.step(5);
    expect(g.buffer.toText()).toContain(LEVELS[0]!.motto);
    tap('KeyH');
    expect(g.buffer.toText()).toContain('hint 1/3');
    tap('Space');
    loop.step(60);
    expect(g.buffer.toText()).toContain('valve OPEN');
  });
});
