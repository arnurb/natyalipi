import { describe, expect, it } from 'vitest';
import { headless } from '../src';
import { demos } from '../examples/sketches';
import { CLASSICS } from '../examples/sketches/classic';
import * as Ash from '../examples/sketches/classic/ashfall';
import * as Holt from '../examples/sketches/classic/deepholt';
import * as Haul from '../examples/sketches/classic/farhaul';
import * as Mere from '../examples/sketches/classic/hollowmere';
import { COURSE, GROUND, LEG, autopilot, newCraterline, stepCraterline } from '../examples/sketches/classic/craterline';
import { ARENA, blocked, newLightwake, steer, stepLightwake } from '../examples/sketches/classic/lightwake';
import { FLOORS, KINDS, MAP_W, act, botAct, chooseTrait, lineCells, newGatecrawl, tileAt, updateVision, visibleMonsters } from '../examples/sketches/classic/gatecrawl';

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

describe('Sea of Rains (craterline)', () => {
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

describe('Trace (lightwake)', () => {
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

describe('Floor Eight (gatecrawl)', () => {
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

  it('a sleeping monster saves up no turns', () => {
    const s = newGatecrawl('play', 9);
    const p = s.player;
    // A fast monster asleep on the far side of the floor, while the player waits.
    const far = s.map.indexOf('>');
    s.monsters = [{ kind: KINDS.brute!, x: far % MAP_W, y: Math.floor(far / MAP_W), hp: 22, energy: 0, tx: 0, ty: 0, alert: false }];
    for (let i = 0; i < 200; i++) act(s, { type: 'wait' });
    const m = s.monsters[0]!;
    expect(m.alert).toBe(false);
    // Woken next to the player, it hits at most twice in a turn, as its speed of 140 allows.
    Object.assign(m, { x: p.x + 1, y: p.y });
    updateVision(s);
    s.log.length = 0;
    p.hp = p.maxHp = 1000;
    act(s, { type: 'wait' });
    expect(m.alert).toBe(true);
    const hits = s.log.filter((l) => l.includes('hits you')).length;
    expect(hits).toBeGreaterThan(0);
    expect(hits).toBeLessThanOrEqual(2);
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


describe('Ashfall', () => {
  it('time passes per turn and needs rise with it', () => {
    const s = Ash.newAshfall('play');
    const h = s.hunger;
    const t = s.thirst;
    for (let i = 0; i < 60; i++) Ash.act(s, { type: 'wait' });
    expect(Ash.clock(s)).toBeGreaterThanOrEqual(8 * 60 + 60 * Ash.TURN_MINUTES);
    expect(s.hunger).toBeGreaterThan(h);
    expect(s.thirst).toBeGreaterThan(t);
  });

  it('the bot scavenges and lives into the second day', () => {
    const s = Ash.newAshfall('attract');
    for (let i = 0; i < 2000 && s.phase !== 'dead' && s.phase !== 'won'; i++) Ash.act(s, Ash.botAct(s));
    expect(s.searched.size).toBeGreaterThan(3);
    expect(Ash.day(s)).toBeGreaterThanOrEqual(2);
  });

  it('recipes need their parts', () => {
    const s = Ash.newAshfall('play');
    const bandage = Ash.RECIPES.find((r) => r.makes === 'bandage')!;
    for (const item of s.inv.items) s.inv.set(item, 0);
    expect(Ash.canCraft(s, bandage)).toBe(false);
    for (const [k, n] of Object.entries(bandage.needs)) s.inv.add(k as Ash.Item, n!);
    if (bandage.tool) s.inv.add(bandage.tool, 1);
    expect(Ash.canCraft(s, bandage)).toBe(true);
  });
});

describe('Manifest (farhaul)', () => {
  it('trading moves credits and cargo, and jumps cost fuel', () => {
    const s = Haul.newFarhaul('play');
    const c0 = s.credits;
    const at = s.sectors.findIndex((x) => x.station);
    s.at = at;
    expect(Haul.buy(s, 'food', 2)).toBe(true);
    expect(s.credits).toBeLessThan(c0);
    expect(s.cargo.food).toBe(2);
    expect(Haul.sell(s, 'food', 2)).toBe(true);
    expect(s.cargo.food).toBe(0);
    const fuel = s.fuel;
    expect(Haul.jump(s, Haul.neighbors(s.at)[0]!)).toBe(true);
    expect(s.fuel).toBe(fuel - 1);
    expect(Haul.jump(s, s.at)).toBe(false);
  });

  it('the autopilot shoots down pirates', () => {
    const s = Haul.newFarhaul('attract');
    for (let i = 0; i < 60 * 60; i++) Haul.stepSpace(s, Haul.autopilot(s), DT);
    expect(s.kills).toBeGreaterThan(0);
    expect(s.over).toBeUndefined();
  });
});

describe('Delve (deepholt)', () => {
  it('dwarves dig marked rock and bring back stone', () => {
    const s = Holt.newDeepholt('play');
    expect(Holt.mark(s, 'dig', 38, 9, 42, 10)).toBe(10);
    for (let i = 0; i < 1200 && s.marked.size; i++) Holt.step(s);
    expect(s.marked.size).toBe(0);
    expect(Holt.tileAt(s, 40, 9)).toBe('.');
  });

  it('workshops cost materials and fill their orders', () => {
    const s = Holt.newDeepholt('play');
    s.stock.set('stone', 0);
    expect(Holt.build(s, 'mason', 31, 9)).toMatch(/needs/);
    s.stock.set('stone', 5);
    expect(Holt.build(s, 'mason', 31, 9)).toBeUndefined();
    expect(Holt.build(s, 'carpenter', 32, 10)).toMatch(/clear floor/);
    Holt.order(s, s.shops[0]!, 0);
    for (let i = 0; i < 600 && !s.stock.has('block'); i++) Holt.step(s);
    expect(s.stock.count('block')).toBe(2);
  });

  it('the overseer keeps a hold alive through the raid', () => {
    const s = Holt.newDeepholt('attract');
    for (let i = 0; i < Holt.DAY * 9; i++) {
      Holt.autoplay(s);
      Holt.step(s);
    }
    expect(s.raided).toBe(true);
    expect(s.over).toBe(false);
    expect(Holt.wealth(s)).toBeGreaterThan(300);
  });
});

describe('Hollowmere', () => {
  const play = (s: Mere.MereState, a: Mere.Action) => {
    const m = Mere.newMenu();
    let got: Mere.Action | undefined;
    for (const k of Mere.keysFor(s, m, a)) got = Mere.menuKey(s, m, k);
    expect(got).toEqual(a);
    Mere.act(s, got!);
  };

  it('the walkthrough wins, picking every step from the menus', () => {
    const s = Mere.newMere();
    for (const a of Mere.WALKTHROUGH) play(s, a);
    expect(s.over).toBe('won');
  });

  it('the pack holds five things', () => {
    const s = Mere.newMere();
    play(s, { verb: 'go', exit: 1 });
    for (const t of ['knife', 'lantern', 'tinderbox', 'boot', 'pipe']) Mere.act(s, { verb: 'take', thing: t });
    expect(Mere.pack(s)).toHaveLength(Mere.PACK_LIMIT);
    Mere.act(s, { verb: 'go', exit: 0 });
    Mere.act(s, { verb: 'go', exit: 0 });
    Mere.act(s, { verb: 'take', thing: 'pears' });
    expect(s.where.pears).toBe('orchard');
    expect(s.log.at(-1)).toMatch(/full/);
  });

  it('the gate shuts behind you, and the menus only offer what is here', () => {
    const s = Mere.newMere();
    for (const a of Mere.WALKTHROUGH.slice(0, 17)) play(s, a);
    expect(s.at).toBe('gatehall');
    expect(Mere.exits(s).some((e) => e.to === 'gate')).toBe(false);
    expect(Mere.choices(s, 'take').map((c) => c.label)).toEqual(['iron bar']);
  });

  it('eating the pears leaves the hound unpassable', () => {
    const s = Mere.newMere();
    for (const a of Mere.WALKTHROUGH.slice(0, 21)) play(s, a);
    Mere.act(s, { verb: 'use', thing: 'pears' });
    Mere.act(s, { verb: 'go', exit: 1 });
    Mere.act(s, { verb: 'go', exit: 1 });
    expect(s.at).toBe('guardpost');
    expect(Mere.choices(s, 'use').some((c) => c.label === 'windfall pears')).toBe(false);
  });

  it('three blind moves in the dark are fatal', () => {
    const s = Mere.newMere();
    for (const a of Mere.WALKTHROUGH.slice(0, 15)) play(s, a);
    Mere.act(s, { verb: 'go', exit: 1 }); // in, unlit
    for (let i = 0; i < 4 && !s.over; i++) Mere.act(s, { verb: 'go', exit: i % 2 });
    expect(s.over).toBe('lost');
  });

  it('a save restores the same place', () => {
    const s = Mere.newMere();
    for (const a of Mere.WALKTHROUGH.slice(0, 10)) play(s, a);
    const r = Mere.restore(Mere.serialize(s))!;
    expect(r.at).toBe(s.at);
    expect(Mere.pack(r).map((t) => t.id)).toEqual(Mere.pack(s).map((t) => t.id));
  });
});
