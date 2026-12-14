import { describe, expect, it } from 'vitest';
import { headless } from '../src';
import { demos } from '../examples/sketches';
import { CLASSICS } from '../examples/sketches/classic';
import { COURSE, GROUND, LEG, autopilot, newCraterline, stepCraterline } from '../examples/sketches/classic/craterline';
import { ARENA, blocked, newLightwake, steer, stepLightwake } from '../examples/sketches/classic/lightwake';
import { FLOORS, KINDS, MAP_W, act, botAct, chooseTrait, lineCells, newGatecrawl, tileAt, visibleMonsters } from '../examples/sketches/classic/gatecrawl';

const DT = 1 / 60;

describe('classic terminal games', () => {
  it('every classic is listed with its origin, license and notes anchor', async () => {
    const { readFileSync } = await import('node:fs');
    const notes = readFileSync('docs/classic/README.md', 'utf8');
    for (const c of CLASSICS) {
      expect(demos).toContain(c);
      expect(c.origin?.license).toBeTruthy();
      expect(notes).toContain(`<a id="${c.origin!.notes}"></a>`);
    }
  });

  it('every classic runs headless in 80 x 45', () => {
    for (const c of CLASSICS) {
      const { g, loop } = headless({ cols: 80, rows: 45, seed: 1 }, c.setup);
      loop.step(600);
      expect(g.buffer.toText().trim().length).toBeGreaterThan(100);
    }
  });
});

describe('Craterline', () => {
  it('a buggy that never jumps drives into the first crater', () => {
    const s = newCraterline('play');
    const first = s.craters[0]!;
    let crashed = false;
    for (let i = 0; i < 60 * 30 && !crashed; i++) crashed = stepCraterline(s, { throttle: 0, jump: false, fire: false }, DT).includes('crash');
    expect(crashed).toBe(true);
    expect(s.x).toBeGreaterThan(first.x - 12);
    expect(s.lives).toBe(2);
  });

  it('the autopilot clears legs and passes checkpoints', () => {
    const s = newCraterline('attract');
    for (let i = 0; i < 60 * 90; i++) stepCraterline(s, autopilot(s), DT);
    expect(s.leg).toBeGreaterThanOrEqual(3);
    expect(s.score).toBeGreaterThan(1000);
  });

  it('a forward shell breaks a rock', () => {
    const s = newCraterline('play');
    s.rocks = [{ x: s.x + 20, size: 1, hp: 1 }];
    s.hole.fill(0);
    stepCraterline(s, { throttle: 0, jump: false, fire: true }, DT);
    for (let i = 0; i < 30; i++) stepCraterline(s, { throttle: 0, jump: false, fire: false }, DT);
    expect(s.rocks[0]!.hp).toBe(0);
    expect(s.score).toBeGreaterThanOrEqual(100);
  });

  it('the course is long and lettered', () => {
    expect(COURSE).toBe(LEG * 25);
    expect(GROUND).toBeLessThan(45);
  });
});

describe('Lightwake', () => {
  it('riders leave walls and the arena edge is solid', () => {
    const s = newLightwake('two');
    for (let i = 0; i < 30; i++) stepLightwake(s, DT);
    const r = s.riders[0]!;
    expect(blocked(s, r.x - 1, r.y)).toBe(true);
    expect(blocked(s, ARENA.x0 - 1, 10)).toBe(true);
  });

  it('a rider cannot reverse into its own wall', () => {
    const s = newLightwake('two');
    const r = s.riders[0]!;
    steer(r, 2);
    expect(r.queue).toEqual([]);
  });

  it('steering into a wall wrecks the rider and it respawns', () => {
    const s = newLightwake('two');
    const r = s.riders[0]!;
    steer(r, 3); // up, toward the top edge
    let crashed = false;
    for (let i = 0; i < 60 * 3 && !crashed; i++) crashed = stepLightwake(s, DT).includes('crash') && !r.alive;
    expect(crashed).toBe(true);
    let back = false;
    for (let i = 0; i < 60 * 3 && !back; i++) back = stepLightwake(s, DT).includes('spawn') && r.alive;
    expect(back).toBe(true);
  });

  it('a match ends when the clock runs out', () => {
    const s = newLightwake('one');
    let over = false;
    for (let i = 0; i < 60 * 125 && !over; i++) over = stepLightwake(s, DT).includes('over');
    expect(over).toBe(true);
  });
});

describe('Gatecrawl', () => {
  it('floors have a way down and are connected', () => {
    const s = newGatecrawl('play', 5);
    const stairs = s.map.indexOf('>');
    expect(stairs).toBeGreaterThan(0);
    // Flood from the player through anything that is not rock.
    const seen = new Set([s.player.y * MAP_W + s.player.x]);
    const q = [...seen];
    while (q.length) {
      const k = q.pop()!;
      for (const d of [1, -1, MAP_W, -MAP_W]) {
        const n = k + d;
        if (!seen.has(n) && s.map[n] && s.map[n] !== '#') {
          seen.add(n);
          q.push(n);
        }
      }
    }
    expect(seen.has(stairs)).toBe(true);
  });

  it('shots stop at walls; lines are Bresenham', () => {
    expect(lineCells(0, 0, 3, 0)).toEqual([[1, 0], [2, 0], [3, 0]]);
    expect(lineCells(0, 0, 2, 2)).toEqual([[1, 1], [2, 2]]);
  });

  it('the bot fights, levels up and goes down stairs', () => {
    const s = newGatecrawl('attract', 13);
    for (let i = 0; i < 800 && s.phase !== 'dead'; i++) {
      if (s.phase === 'levelup') chooseTrait(s, 0);
      else act(s, botAct(s));
    }
    expect(s.player.kills).toBeGreaterThan(3);
    expect(s.floor).toBeGreaterThan(1);
  });

  it('the bottom floor has the warden and no stairs', () => {
    const s = newGatecrawl('play', 3);
    while (s.floor < FLOORS) {
      const k = s.map.indexOf('>');
      s.player.x = k % MAP_W;
      s.player.y = Math.floor(k / MAP_W);
      act(s, { type: 'descend' });
    }
    expect(s.map.includes('>')).toBe(false);
    expect(s.monsters.some((m) => m.kind === KINDS.warden)).toBe(true);
    expect(tileAt(s, s.player.x, s.player.y)).not.toBe('#');
  });

  it('firing with an empty gun takes no turn', () => {
    const s = newGatecrawl('play', 9);
    s.player.loaded.pistol = 0;
    const m = s.monsters[0]!;
    const turns = s.turns;
    act(s, { type: 'fire', target: m });
    expect(s.turns).toBe(turns);
    expect(visibleMonsters(s).length).toBeGreaterThanOrEqual(0);
  });
});
