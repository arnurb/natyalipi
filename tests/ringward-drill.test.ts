import { describe, expect, it } from 'vitest';
import { Random } from '../src';
import { cpuControls, FOES } from '../examples/sketches/ringward';
import {
  DIALS,
  EXAM,
  forfeit,
  generateWave,
  holdRate,
  levels,
  makeDirector,
  newDrill,
  paramsAt,
  PROBES,
  stepDrill,
  TARGET,
  waveBite,
} from '../examples/sketches/ringward/drill';
import { GAMES, RingwardDrill } from '../rl/js/games';

const DT = 1 / 60;

function playOut(lv: number, seed: number, pilot = true) {
  const random = new Random(seed);
  const d = newDrill(80, 88, levels(lv), random);
  const still = { turn: 0, push: 0, strike: false, build: null, call: false };
  for (let i = 0; i < 60 * 240 && !d.done; i++) stepDrill(d, pilot ? cpuControls(d.s) : still, DT, random);
  if (!d.done) forfeit(d);
  return d;
}

describe('ringward drill: wave generator', () => {
  it('maps the dials to concrete waves, easy at 0 and hard at 1', () => {
    const easy = paramsAt(levels(0));
    const hard = paramsAt(levels(1));
    expect(easy.count).toBe(8);
    expect(hard.count).toBe(44);
    expect(easy.fronts).toBe(1);
    expect(hard.fronts).toBe(4);
    expect(hard.pace).toBeGreaterThan(easy.pace);
    expect(hard.gap).toBeLessThan(easy.gap);
    expect(easy.mix).toEqual({ brute: 0, splitter: 0, dart: 0, spitter: 0 });
  });

  it('deals exactly count foes in the requested shares, at the wave pace', () => {
    for (const lv of [0, 0.3, 0.6, 1]) {
      const p = paramsAt(levels(lv));
      const wave = generateWave(p, new Random(7));
      expect(wave).toHaveLength(p.count);
      const n = (k: string) => wave.filter((w) => w.kind === k).length;
      expect(Math.abs(n('dart') - p.mix.dart * p.count)).toBeLessThan(1);
      expect(Math.abs(n('spitter') - p.mix.spitter * p.count)).toBeLessThan(1);
      expect(wave.every((w) => w.pace === p.pace)).toBe(true);
      for (let i = 1; i < wave.length; i++) expect(wave[i]!.t).toBeGreaterThan(wave[i - 1]!.t);
    }
  });

  it('keeps a one-front wave on one side, and spreads a full-spread wave around', () => {
    const narrow = generateWave(paramsAt(levels({ spread: 0, count: 1 })), new Random(3));
    const a0 = narrow[0]!.a;
    for (const w of narrow) expect(Math.abs(Math.atan2(Math.sin(w.a - a0), Math.cos(w.a - a0)))).toBeLessThan(0.41);
    const wide = generateWave(paramsAt(levels({ spread: 1, count: 1 })), new Random(3));
    const quadrants = new Set(wide.map((w) => Math.floor((((w.a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2))));
    expect(quadrants.size).toBe(4);
  });

  it('is deterministic for a seed', () => {
    const a = generateWave(paramsAt(levels(0.6)), new Random(11));
    const b = generateWave(paramsAt(levels(0.6)), new Random(11));
    expect(a).toEqual(b);
    expect(waveBite(a)).toBe(a.reduce((t, s) => t + FOES[s.kind].bite, 0));
  });
});

describe('ringward drill: episodes', () => {
  it('the CPU pilot holds easy waves and finds the target level hard', () => {
    const easy = [1, 2, 3, 4].map((s) => holdRate(playOut(0, s)));
    const target = [1, 2, 3, 4].map((s) => holdRate(playOut(TARGET, s)));
    const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
    expect(mean(easy)).toBeGreaterThan(0.95);
    expect(mean(target)).toBeLessThan(0.9);
    expect(mean(target)).toBeGreaterThan(0.4);
  });

  it('a paddle that never moves leaks almost everything, and the core never falls', () => {
    const d = playOut(0.3, 5, false);
    expect(holdRate(d)).toBeLessThan(0.4);
    expect(d.s.phase).not.toBe('over');
  });

  it('forfeit counts what is still alive or queued as reaching the core', () => {
    const random = new Random(1);
    const d = newDrill(80, 88, levels(0.5), random);
    forfeit(d);
    expect(d.done).toBe(true);
    expect(holdRate(d)).toBe(0);
  });
});

describe('ringward drill: directors', () => {
  it('fixed always plays the target, random spans the dials', () => {
    const fixed = makeDirector('fixed');
    expect(fixed.next()).toEqual(levels(TARGET));
    const random = makeDirector('random', 3);
    const seen = Array.from({ length: 200 }, () => random.next());
    for (const d of DIALS) {
      expect(Math.min(...seen.map((l) => l[d]))).toBeLessThan(0.1);
      expect(Math.max(...seen.map((l) => l[d]))).toBeGreaterThan(0.9);
    }
  });

  it('staircase climbs on held waves and steps down on slips', () => {
    const st = makeDirector('staircase');
    for (let i = 0; i < 6; i++) st.report(st.next(), 0.9);
    expect(st.next().count).toBeCloseTo(0.3);
    st.report(st.next(), 0.2);
    expect(st.next().count).toBeCloseTo(0.25);
  });

  it('focus probes one dial a step above its level and raises it only when held', () => {
    const f = makeDirector('focus', 2);
    const probe = f.next();
    const focus = f.state().focus!;
    expect(probe[focus]).toBeCloseTo(0.1);
    expect(DIALS.filter((d) => d !== focus).every((d) => probe[d] === 0)).toBe(true);
    f.report(probe, 0.95);
    expect(f.state().levels[focus]).toBeCloseTo(0.1);
    // A held trainee climbs every dial; it keeps probing the weakest ones.
    for (let i = 0; i < 400; i++) f.report(f.next(), 0.95);
    for (const d of DIALS) expect(f.state().levels[d]).toBe(1);
    // A struggling one is eased back down.
    for (let i = 0; i < 400; i++) f.report(f.next(), 0.1);
    for (const d of DIALS) expect(f.state().levels[d]).toBe(0);
  });

  it('batteries: the exam is the target level, probes max one dial each', () => {
    expect(EXAM).toEqual([levels(TARGET)]);
    expect(PROBES.map((p) => p.dial)).toEqual([...DIALS]);
    for (const p of PROBES) for (const d of DIALS) expect(p.levels[d]).toBe(d === p.dial ? 1 : 0.25);
  });
});

describe('ringward drill: RL adapter', () => {
  it('has 18 actions and a fixed-size observation, and replays exactly for a seed', () => {
    const spec = GAMES['ringward-drill']!;
    expect(spec.actions).toHaveLength(18);
    const run = () => {
      const { envs } = spec.createAll!(1, { director: 'fixed' });
      const env = envs[0]!;
      env.reset(42);
      const out = new Float32Array(spec.obsSize);
      let ret = 0;
      for (let i = 0; i < 3000 && !env.done(); i++) {
        env.observe(out, 0);
        ret += env.tick(i % 18);
      }
      return { ret, score: env.score(), obs: Array.from(out) };
    };
    const a = run();
    expect(a).toEqual(run());
    expect(a.obs.every(Number.isFinite)).toBe(true);
  });

  it('reports each finished wave to the shared director', () => {
    const { envs, query } = GAMES['ringward-drill']!.createAll!(2, { director: 'staircase' });
    const env = envs[0] as RingwardDrill;
    env.reset(1);
    for (let i = 0; i < 60 * 300 && !env.done(); i++) env.tick(-1);
    env.reset(2);
    expect((query!() as { episodes: number }).episodes).toBe(1);
  });
});

describe('research page: exported agent', () => {
  it('runs a tanh MLP and picks the arg-max action', async () => {
    const { mlpPolicy } = await import('../examples/research/policy');
    const pol = mlpPolicy({
      format: 'natyalipi-mlp',
      activation: 'tanh',
      layers: [
        { w: [[1, 0], [0, 1]], b: [0, 0] },
        { w: [[1, 0], [0, 1], [-1, -1]], b: [0, 0, 0.1] },
      ],
    });
    expect(pol(Float32Array.from([2, -1]))).toBe(0);
    expect(pol(Float32Array.from([-1, 2]))).toBe(1);
    expect(pol(Float32Array.from([-3, -3]))).toBe(2);
  });
});
