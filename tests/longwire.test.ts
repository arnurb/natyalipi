import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headless, platform } from '../src';
import { demos } from '../examples/sketches';
import { makeLongwire, type LongwireOptions, COLS, ROWS } from '../examples/sketches/longwire';
import { autoplay } from '../examples/sketches/longwire/ai';
import { ADS, BALANCE, COLUMN, PHOTO_H, PHOTO_W, PHOTOS } from '../examples/sketches/longwire/cases';
import {
  buyShares, canBid, canSign, closeMeeting, type Game, loadGame, lookAt, LOT, me, newGame, openBureau, openMeeting, publicShares, readersOf, runLead, saveGame, sellShares, settleAd, settleBalance, settlePhoto,
  signClient, stepWeek, stringWire, verdict, worldOf,
} from '../examples/sketches/longwire/rules';
import { OWNERS, SCENARIOS } from '../examples/sketches/longwire/scenarios';
import { STORIES } from '../examples/sketches/longwire/stories';
import { heightAt, N } from '../examples/sketches/longwire/world';

const IDS = [...SCENARIOS.map((s) => s.id), 'sandbox'];
const run = (g: Game, weeks: number) => {
  for (let i = 0; i < weeks && !g.over; i++) {
    stepWeek(g, () => {});
    if (g.meeting) closeMeeting(g);
  }
};

describe('Morning Dispatch! II regions and cases', () => {
  it('puts every town and news site on dry land, apart from each other', () => {
    for (const scenario of IDS) {
      const w = worldOf(newGame({ scenario, seed: 3 }));
      w.nodes.forEach((n, i) => {
        expect(n.x).toBeGreaterThan(0);
        expect(n.x).toBeLessThan(N);
        expect(heightAt(w, n.x, n.y), `${scenario} ${n.name}`).toBeGreaterThan(0);
        for (const m of w.nodes.slice(i + 1)) expect(Math.hypot(n.x - m.x, n.y - m.y), `${n.name} and ${m.name}`).toBeGreaterThan(3);
      });
    }
  });

  it('keeps photographs, their clues and their patches inside the print', () => {
    for (const p of PHOTOS) {
      expect(p.art.length, p.id).toBe(PHOTO_H);
      for (const l of p.art) expect(l.length, `${p.id}: ${l}`).toBeLessThanOrEqual(PHOTO_W);
      expect(p.spots.length).toBeGreaterThan(1);
      for (const s of p.spots) {
        expect(s.x + s.w).toBeLessThanOrEqual(PHOTO_W);
        expect(s.y + s.h).toBeLessThanOrEqual(PHOTO_H);
        for (const l of s.patch ?? []) expect(s.x + l.length, p.id).toBeLessThanOrEqual(PHOTO_W);
        expect(s.y + (s.patch?.length ?? 0)).toBeLessThanOrEqual(PHOTO_H);
      }
    }
  });

  it('has complete stories, ads, debates and owners, with no repeated ids', () => {
    for (const list of [STORIES, PHOTOS, ADS, BALANCE]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    for (const s of STORIES) {
      expect(s.heads).toHaveLength(3);
      for (const h of s.heads) expect(h.length, h).toBeLessThanOrEqual(68);
      expect(s.wrong).toBeTruthy();
    }
    for (const b of BALANCE) {
      expect(b.fair).toBeGreaterThanOrEqual(0);
      expect(b.fair).toBeLessThanOrEqual(COLUMN);
      expect(b.voices).toHaveLength(4);
    }
    for (const o of OWNERS) for (const l of o.art) expect(l.length).toBeLessThanOrEqual(14);
  });
});

describe('Morning Dispatch! II rules', () => {
  it('carries copy from a bureau only once a wire joins it to a paper', () => {
    const g = newGame({ scenario: 'firstwire', seed: 1 });
    const c = me(g);
    c.cash = 1e6;
    const home = c.papers[0]!;
    const site = worldOf(g).nCities;
    expect(openBureau(g, 0, site)).toBe(true);
    run(g, 6);
    expect(Math.max(...home.fill)).toBeLessThan(0.05);
    expect(stringWire(g, 0, home.city, site)).toBe(true);
    run(g, 6);
    expect(Math.max(...home.fill)).toBeGreaterThan(0.2);
  });

  it('signs a family paper as a client only when copy can reach it', () => {
    const g = newGame({ scenario: 'firstwire', seed: 1 });
    const c = me(g);
    c.cash = 1e6;
    const home = c.papers[0]!.city;
    const town = g.cities.findIndex((t, i) => i !== home && t.indie > 0);
    expect(canSign(g, 0, town)).toBe(false);
    openBureau(g, 0, worldOf(g).nCities);
    stringWire(g, 0, home, worldOf(g).nCities);
    stringWire(g, 0, home, town);
    run(g, 6);
    expect(signClient(g, 0, town)).toBe(true);
    run(g, 6);
    expect(c.week.fees).toBeGreaterThan(0);
  });

  it('sells what it buys on the exchange and never invents shares', () => {
    const g = newGame({ scenario: 'circulation', seed: 1 });
    me(g).personal = 1e7;
    const total = (k: number) => g.companies[k]!.holders.reduce((a, b) => a + b, 0) + g.companies[k]!.treasury + publicShares(g.companies[k]!);
    expect(canBid(g, 0, 1)).toBe(false);
    while (g.companies[1]!.holders[0]! < 20) expect(buyShares(g, 0, 1)).toBe(true);
    expect(canBid(g, 0, 1)).toBe(true);
    expect(sellShares(g, 0, 1)).toBe(true);
    expect(g.companies[1]!.holders[0]).toBe(20 - LOT);
    expect(total(1)).toBe(100);
  });

  it('ousts a publisher once a rival holds more than half the company', () => {
    const g = newGame({ scenario: 'merger', seed: 1 });
    const c = me(g);
    c.holders = [10, 55, 0, 0];
    run(g, 60);
    expect(g.over).toBe('ousted');
  });

  it('rewards the careful call at each desk', () => {
    const fresh = (kind: string) => {
      const g = newGame({ scenario: 'circulation', seed: 5 });
      for (let i = 0; i < 80 && g.meeting?.special?.kind !== kind; i++) openMeeting(g);
      return g;
    };
    const trust = (kind: string, act: (g: Game, s: any) => void) => {
      const g = fresh(kind);
      const before = me(g).trust;
      act(g, g.meeting!.special);
      return me(g).trust - before;
    };
    const fake = (choice: 0 | 1 | 2) => trust('photo', (g, s) => {
      s.truth = PHOTOS.find((p) => p.id === s.id)!.trick;
      s.truth = s.truth === 'real' ? 'faked' : s.truth;
      lookAt(s, 0);
      settlePhoto(g, s, choice);
    });
    expect(fake(0)).toBeLessThan(0);
    expect(fake(1)).toBeGreaterThan(fake(0));
    const fair = (off: number) => trust('balance', (g, s) => {
      const f = BALANCE.find((b) => b.id === s.id)!.fair;
      settleBalance(g, s, f > 6 ? f - off : f + off);
    });
    expect(fair(0)).toBeGreaterThan(0);
    expect(fair(6)).toBeLessThan(fair(0));
    const g = fresh('ad');
    const cash = me(g).cash;
    settleAd(g, g.meeting!.special as any, 1);
    expect(me(g).cash).toBeGreaterThan(cash);
  });

  it('punishes a loud headline and pays for a plain one', () => {
    const after = (head: 0 | 1 | 2) => {
      const g = newGame({ scenario: 'smoke', seed: 2 });
      openMeeting(g);
      runLead(g, { story: 0, head, mustRun: false });
      return me(g).trust;
    };
    expect(after(0)).toBeGreaterThan(after(2));
  });

  it('is deterministic, and a saved game plays on the same', () => {
    const a = autoplay(newGame({ scenario: 'smoke', seed: 9 }), {}, 200);
    const b = autoplay(newGame({ scenario: 'smoke', seed: 9 }), {}, 200);
    expect(saveGame(a)).toBe(saveGame(b));
    const c = loadGame(saveGame(a))!;
    autoplay(a, {}, 100);
    autoplay(c, {}, 100);
    expect(saveGame(c)).toBe(saveGame(a));
    expect(loadGame('{"nonsense":1}')).toBeUndefined();
    expect(loadGame('not json')).toBeUndefined();
  });

  it.each(IDS)('%s plays to an end, and care beats carelessness', (scenario) => {
    const good = autoplay(newGame({ scenario, seed: 1 }));
    const bad = autoplay(newGame({ scenario, seed: 1 }), { careless: true });
    expect(good.over).toBeTruthy();
    expect(bad.over).toBeTruthy();
    expect(['silver', 'gold']).toContain(good.medal);
    expect(verdict(good).score).toBeGreaterThan(verdict(bad).score);
    for (const g of [good, bad]) {
      expect(Number.isFinite(readersOf(me(g)))).toBe(true);
      expect(Number.isFinite(me(g).cash)).toBe(true);
      expect(g.history.length).toBeGreaterThan(3);
    }
  });
});

describe('Morning Dispatch! II on screen', () => {
  function boot(o: LongwireOptions = {}) {
    const run = headless({ cols: COLS, rows: ROWS }, makeLongwire({ store: new platform.MemoryStore(), ...o }));
    const wait = (n = 12) => run.loop.step(n);
    const tap = (...codes: string[]) => {
      for (const code of codes) {
        run.g.input.keyDown(code);
        wait(1);
        run.g.input.keyUp(code);
        wait();
      }
    };
    wait();
    return { text: () => run.g.buffer.toText(), tap, wait };
  }

  it('goes from the title to the map, and opens every board', () => {
    const t = boot();
    expect(t.text()).toContain('PUBLISHER\'S OFFICE');
    t.tap('KeyN');
    expect(t.text()).toContain('CHOOSE A SCENARIO');
    t.tap('Enter');
    expect(t.text()).toContain('THE COMPETITION');
    t.tap('Enter');
    expect(t.text()).toContain('YOUR EDITOR SAYS');
    for (const [k, s] of [['KeyE', 'THE EXCHANGE'], ['KeyP', 'YOUR PAPERS'], ['KeyC', 'THIS WEEK'], ['KeyT', 'THE WORKSHOP'], ['KeyG', 'BRONZE']] as const) {
      t.tap(k);
      expect(t.text(), k).toContain(s);
      t.tap('Escape');
      expect(t.text(), k).not.toContain(s);
    }
  });

  it.each([['photo', 'THE PHOTO DESK', 'KeyC'], ['ad', 'THE AD DESK', 'KeyC'], ['balance', 'BOTH SIDES', 'Enter']] as const)('plays a whole budget meeting with the %s desk', (desk, title, key) => {
    const t = boot({ start: { scenario: 'smoke', seed: 4 }, autoWeeks: 40, desk });
    // Close whatever the copy desk has to say, then print the lead.
    for (let i = 0; i < 8 && !t.text().includes(title); i++) t.tap('Enter');
    expect(t.text()).toContain(title);
    if (t.text().includes('FROM THE COPY DESK') && t.text().includes('Go on')) t.tap('Enter');
    t.wait(30);
    t.tap(key);
    expect(t.text()).toContain('HOW IT CAME OUT');
    t.tap('Enter');
    expect(t.text()).toContain('COPY ON YOUR WIRE');
  });

  it('shows the ending, the lessons and the newsreel', () => {
    const t = boot({ start: { scenario: 'firstwire', seed: 1 }, autoWeeks: 2000 });
    expect(t.text()).toContain('THE LAST EDITION');
    t.tap('KeyL');
    expect(t.text()).toContain('LESSONS FROM THE COPY DESK');
    t.tap('Escape', 'KeyN');
    expect(t.text()).toContain('NEWSREEL');
    t.wait(60);
    t.tap('Escape');
    expect(t.text()).toContain('THE TRADE LIST');
  });

  it('is listed just before the first game, and the old lab URL redirects', () => {
    const i = demos.findIndex((d) => d.id === 'longwire');
    expect(demos[i]!.section).toBe('games');
    expect(demos[i]!.screen).toMatchObject({ cols: COLS, rows: ROWS });
    expect(demos[i + 1]!.id).toBe('masthead');
    expect(readFileSync('examples/longwire-lab.html', 'utf8')).toContain('play.html?demo=longwire');
  });
});
