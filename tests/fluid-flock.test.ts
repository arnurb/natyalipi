import { describe, expect, it } from 'vitest';
import { CellBuffer, Flock, Fluid, Trail, drawFlock, drawFluid, flowGlyph, headingGlyph, rgb } from '../src';
import { PRESETS as TANKS, newTank, runTank } from '../examples/sketches/fluid-tank';
import { PRESETS as SKIES, canyon, newSky } from '../examples/sketches/flocking';

const DT = 1 / 60;

/** Mean |divergence| over the grid, measured the way the solver does. */
function meanDivergence(f: Fluid): number {
  f.maxDivergence(); // refreshes the divergence field
  const div = (f as unknown as { div: Float64Array }).div;
  let s = 0;
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) s += Math.abs(div[f.idx(x, y)]!);
  return s / (f.width * f.height);
}

function stir(f: Fluid, steps: number): void {
  for (let i = 0; i < steps; i++) {
    f.setVelocity(6, f.height - 6, 3, 25, -25);
    f.addDye(6, f.height - 6, 3, rgb(255, 120, 40), 0.5);
    f.step(DT);
  }
}

describe('fluid', () => {
  it('the pressure solve keeps the flow nearly incompressible', () => {
    const loose = new Fluid({ width: 40, height: 60, iterations: 0 });
    const tight = new Fluid({ width: 40, height: 60, iterations: 24 });
    stir(loose, 60);
    stir(tight, 60);
    expect(meanDivergence(tight)).toBeLessThan(meanDivergence(loose) / 3);
  });

  it('dye is carried by the flow, mostly conserved in a closed tank without fade', () => {
    const f = new Fluid({ width: 40, height: 40 });
    f.addDye(20, 20, 8, rgb(255, 255, 255), 1);
    const before = f.totalDye();
    for (let i = 0; i < 120; i++) {
      f.addForce(10 + (i % 20), 20, 4, 30, 10);
      f.step(DT);
    }
    const after = f.totalDye();
    expect(after).toBeGreaterThan(before * 0.6);
    expect(after).toBeLessThanOrEqual(before * 1.05);
  });

  it('fade removes dye over time', () => {
    const f = new Fluid({ width: 20, height: 20, fade: 0.5 });
    f.addDye(10, 10, 5, rgb(255, 0, 0));
    const before = f.totalDye();
    for (let i = 0; i < 60; i++) f.step(DT);
    expect(f.totalDye()).toBeLessThan(before * 0.65);
  });

  it('solids hold still and never take dye', () => {
    const f = new Fluid({ width: 40, height: 60, vorticity: 4 });
    f.solidCircle(20, 30, 5);
    expect(f.isSolid(20, 30)).toBe(true);
    expect(f.isSolid(2, 2)).toBe(false);
    expect(f.isSolid(-1, 5)).toBe(true); // a wall edge
    for (let i = 0; i < 120; i++) {
      f.setVelocity(20, 55, 3, 0, -40);
      f.addDye(20, 55, 3, rgb(0, 255, 0), 0.5);
      f.step(DT);
    }
    expect(f.speed(20, 30)).toBe(0);
    expect(f.density(20, 30)).toBe(0);
    // The jet split round the post: there is dye on both sides of it.
    let left = 0;
    let right = 0;
    for (let x = 5; x < 14; x++) left += f.density(x, 31);
    for (let x = 27; x < 36; x++) right += f.density(x, 31);
    expect(left).toBeGreaterThan(0.5);
    expect(right).toBeGreaterThan(0.5);
  });

  it('open edges let a wind blow through and dye leave', () => {
    const f = new Fluid({ width: 50, height: 30, edges: { left: 'open', right: 'open' } });
    for (let i = 0; i < 200; i++) {
      for (let y = 0; y < f.height; y++) f.setVelocity(0.5, y + 0.5, 1.5, 30, 0);
      f.addDye(1, 15, 2, rgb(255, 255, 255), 0.5);
      f.step(DT);
    }
    expect(f.velocity(40, 15).x).toBeGreaterThan(15);
    expect(f.density(45, 15)).toBeGreaterThan(0.05);
    // A closed tank would fill up; this one reaches a steady state.
    const a = f.totalDye();
    for (let i = 0; i < 120; i++) {
      for (let y = 0; y < f.height; y++) f.setVelocity(0.5, y + 0.5, 1.5, 30, 0);
      f.addDye(1, 15, 2, rgb(255, 255, 255), 0.5);
      f.step(DT);
    }
    expect(f.totalDye()).toBeLessThan(a * 1.3);
  });

  it('buoyant dye rises', () => {
    const f = new Fluid({ width: 30, height: 60, buoyancy: 15 });
    f.addDye(15, 50, 5, rgb(255, 255, 255), 1);
    const centroid = () => {
      let m = 0;
      let my = 0;
      for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) (m += f.density(x, y)), (my += f.density(x, y) * y);
      return my / m;
    };
    const y0 = centroid();
    for (let i = 0; i < 180; i++) f.step(DT);
    expect(centroid()).toBeLessThan(y0 - 6);
  });

  it('vorticity confinement keeps more swirl', () => {
    const run = (vorticity: number) => {
      const f = new Fluid({ width: 40, height: 60, vorticity });
      stir(f, 90);
      for (let i = 0; i < 60; i++) f.step(DT);
      f.computeCurl();
      let s = 0;
      for (const c of f.curlField) s += c * c;
      return s;
    };
    expect(run(8)).toBeGreaterThan(run(0) * 1.2);
  });

  it('replays bit for bit', () => {
    const a = new Fluid({ width: 30, height: 40, vorticity: 5, buoyancy: 3, viscosity: 0.2 });
    const b = new Fluid({ width: 30, height: 40, vorticity: 5, buoyancy: 3, viscosity: 0.2 });
    stir(a, 50);
    stir(b, 50);
    expect(Buffer.from(a.u.buffer).equals(Buffer.from(b.u.buffer))).toBe(true);
    expect(Buffer.from(a.r.buffer).equals(Buffer.from(b.r.buffer))).toBe(true);
  });

  it('advect carries a tracer downstream and never into a solid', () => {
    const f = new Fluid({ width: 50, height: 30, edges: { left: 'open', right: 'open' } });
    f.solidCircle(25, 15, 4);
    const leaf = { x: 3, y: 15.2 };
    for (let i = 0; i < 240; i++) {
      for (let y = 0; y < f.height; y++) f.setVelocity(0.5, y + 0.5, 1.5, 25, 0);
      f.step(DT);
      f.advect(leaf, DT);
      expect(f.isSolid(leaf.x, leaf.y)).toBe(false);
    }
    expect(leaf.x).toBeGreaterThan(30);
  });

  it('draws dye through the ramp, flow as - | \\ /, and solids as walls', () => {
    expect(flowGlyph(1, 0)).toBe('-');
    expect(flowGlyph(0, -1)).toBe('|');
    expect(flowGlyph(1, 1)).toBe('\\');
    expect(flowGlyph(1, -1)).toBe('/');
    const f = new Fluid({ width: 20, height: 20 });
    f.solidRect(0, 0, 4, 4);
    f.addDye(12, 12, 4, rgb(255, 0, 0), 2);
    f.addForce(12, 12, 4, 40, 0);
    const buf = new CellBuffer(20, 10);
    drawFluid(buf, f);
    expect(buf.getGlyph(0, 0)).toBe('#');
    expect(' .'.includes(buf.getGlyph(12, 6))).toBe(false);
    expect(buf.getGlyph(18, 1)).toBe(' ');
    drawFluid(buf, f, { view: 'velocity' });
    expect(buf.getGlyph(12, 6)).toBe('-');
  });
});

describe('flock', () => {
  it('finds the same neighbours as a brute force search', () => {
    for (const edges of ['wrap', 'bounce'] as const) {
      const f = new Flock({ width: 53, height: 77, edges, perception: 9, viewAngle: 7, seed: 5 });
      f.spawn(200);
      for (const b of f.boids.slice(0, 40)) {
        const fast = f.neighborsOf(b).map((o) => o.id).sort((x, y) => x - y);
        const slow = f.boids
          .filter((o) => {
            if (o === b) return false;
            const [dx, dy] = f.delta(b.x, b.y, o.x, o.y);
            return dx * dx + dy * dy <= 81;
          })
          .map((o) => o.id)
          .sort((x, y) => x - y);
        expect(fast).toEqual(slow);
      }
    }
  });

  it('the field of view hides boids behind', () => {
    const f = new Flock({ width: 100, height: 100, edges: 'bounce', viewAngle: Math.PI });
    const b = f.add(50, 50, 10, 0);
    const ahead = f.add(55, 50);
    f.add(45, 50);
    expect(f.neighborsOf(b)).toEqual([ahead]);
  });

  it('a scattered flock lines up', () => {
    const f = new Flock({ width: 55, height: 90, seed: 3 });
    f.spawn(120);
    expect(f.polarization()).toBeLessThan(0.3);
    for (let i = 0; i < 600; i++) f.step(DT);
    expect(f.polarization()).toBeGreaterThan(0.7);
  });

  it('separation keeps boids apart', () => {
    const f = new Flock({ width: 60, height: 60, edges: 'bounce', jitter: 0, cohesion: 0, alignment: 0 });
    const a = f.add(30, 30, 10, 0);
    const b = f.add(31, 30.5, 10, 0);
    for (let i = 0; i < 60; i++) f.step(DT);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(f.separationDistance * 0.8);
  });

  it('boids flee a predator and the predator catches some', () => {
    const f = new Flock({ width: 55, height: 90, edges: 'steer', seed: 4 });
    f.spawn(120);
    f.addPredator(10, 10);
    f.addPredator(40, 70);
    let caught = 0;
    for (let i = 0; i < 1800; i++) {
      f.step(DT);
      caught += f.caught.length;
    }
    expect(caught).toBeGreaterThan(0);
    expect(f.boids.length).toBe(120 - caught);
    expect(f.predators.reduce((n, p) => n + p.caught, 0)).toBe(caught);
  });

  it('nobody ends a step inside a rock or a solid wall', () => {
    const f = new Flock({ width: 55, height: 90, edges: 'steer', seed: 2 });
    f.obstacles.push({ x: 27, y: 45, r: 7 }, { x: 12, y: 20, r: 4 });
    f.spawn(100);
    for (let i = 0; i < 600; i++) {
      f.step(DT);
      for (const b of f.boids) expect(f.obstacles.some((o) => (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < o.r * o.r - 1e-6)).toBe(false);
    }
    const solid = canyon(55, 90);
    const c = new Flock({ width: 55, height: 90, edges: 'wrap', seed: 9, solid });
    c.spawn(60);
    for (let i = 0; i < 600; i++) c.step(DT);
    const inside = c.boids.filter((b) => solid(b.x, b.y)).length;
    expect(inside).toBeLessThanOrEqual(2);
  });

  it('goals pull boids in', () => {
    const f = new Flock({ width: 100, height: 100, edges: 'steer', seed: 1 });
    f.spawn(40, { x: 5, y: 5, w: 20, h: 20 });
    f.goals.push({ x: 80, y: 80, strength: 2 });
    for (let i = 0; i < 600; i++) f.step(DT);
    const near = f.boids.filter((b) => Math.hypot(b.x - 80, b.y - 80) < 25).length;
    expect(near).toBeGreaterThan(30);
  });

  it('stays in bounds and replays exactly', () => {
    const run = () => {
      const f = new Flock({ width: 55, height: 90, seed: 11 });
      f.spawn(80);
      f.addPredator(20, 20);
      for (let i = 0; i < 300; i++) f.step(DT);
      return f.boids.map((b) => [b.x, b.y, b.vx, b.vy]);
    };
    const a = run();
    expect(a).toEqual(run());
    for (const [x, y] of a) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(55);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(90);
    }
  });

  it('draws heading glyphs, obstacles and fading trails', () => {
    expect(headingGlyph(1, 0)).toBe('>');
    expect(headingGlyph(-1, 0)).toBe('<');
    expect(headingGlyph(0, -1)).toBe('^');
    expect(headingGlyph(0, 1)).toBe('v');
    expect(headingGlyph(1, -1)).toBe('/');
    expect(headingGlyph(1, 1)).toBe('\\');
    const f = new Flock({ width: 20, height: 20 });
    f.add(5, 5, 10, 0);
    f.addPredator(15, 15);
    f.obstacles.push({ x: 10, y: 2, r: 1.5 });
    const buf = new CellBuffer(20, 10);
    drawFlock(buf, f, { obstacle: { glyph: '#', fg: rgb(100, 100, 100) } });
    expect(buf.getGlyph(5, 2)).toBe('>');
    expect(buf.getGlyph(15, 7)).toBe('@');
    expect(buf.getGlyph(10, 1)).toBe('#');
    const t = new Trail(20, 10);
    t.markFlock(f);
    t.fade(0.9);
    buf.clear();
    t.draw(buf);
    expect(buf.getGlyph(5, 2)).not.toBe(' ');
    for (let i = 0; i < 60; i++) t.fade(0.8);
    buf.clear();
    t.draw(buf);
    expect(buf.getGlyph(5, 2)).toBe(' ');
  });
});

describe('fluid tank and flocking demos', () => {
  it('every tank preset runs, moves and stays finite', () => {
    TANKS.forEach((_, i) => {
      const t = runTank(i, 120);
      const f = t.fluid;
      expect(Number.isFinite(f.kineticEnergy())).toBe(true);
      expect(Number.isFinite(f.totalDye())).toBe(true);
      // Paint starts still; the others are driven.
      if (i !== 3) expect(f.kineticEnergy()).toBeGreaterThan(100);
    });
    expect(newTank(2).fluid.edges.left).toBe('open');
  });

  it('every sky preset flies without NaNs and keeps birds out of rocks', () => {
    SKIES.forEach((pr, i) => {
      const s = newSky(i);
      for (let k = 0; k < 300; k++) {
        pr.drive?.(s);
        s.flock.step(DT);
      }
      for (const b of s.flock.boids) {
        expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
        expect(s.flock.obstacles.some((o) => (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < o.r * o.r - 1e-6)).toBe(false);
      }
      if (i === 1) expect(s.flock.boids.length).toBe(pr.count); // caught birds are replaced
    });
  });

  it('migration moves on to the next waypoint', () => {
    const s = newSky(3);
    for (let k = 0; k < 1200 && s.waypoint === 0; k++) {
      SKIES[3]!.drive!(s);
      s.flock.step(DT);
    }
    expect(s.waypoint).toBeGreaterThan(0);
  });
});
