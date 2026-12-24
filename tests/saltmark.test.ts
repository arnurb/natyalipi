import { describe, expect, it } from 'vitest';
import { FictionWorld } from '../src';
import { saltmarkStory } from '../examples/sketches/classic/saltmark/story';

describe('fiction kit + Fresnel (saltmark)', () => {
  it('the walkthrough wins with full score', () => {
    const w = new FictionWorld(saltmarkStory);
    w.opening();
    const log: string[] = [];
    for (const c of saltmarkStory.walkthrough!) log.push(`>${c}\n${w.command(c)}`);
    if (process.env.SHOW) console.log(log.join('\n\n'));
    expect(w.over).toBe('won');
    expect(w.score).toBe(saltmarkStory.maxScore);
  });

  it('parser replies like a classic interpreter', () => {
    const w = new FictionWorld(saltmarkStory);
    expect(w.command('frobnicate the mat')).toBe('I don\'t know the word "frobnicate".');
    expect(w.command('take lantern')).toBe("You can't see any such thing.");
    expect(w.command('s')).toMatch(/tide has the road/);
    expect(w.command('n')).toMatch(/^Lighthouse Yard/);
    expect(w.command('e')).toBe('The cottage door is closed.');
    expect(w.command('open door')).toBe("It's locked.");
    expect(w.command('look under mat. take key')).toMatch(/brass key[\s\S]*Taken\./);
    expect(w.command('i')).toMatch(/brass key/);
  });

  it('"put oil in lamp" fills the lamp, as "pour oil into lamp" does', () => {
    const w = new FictionWorld(saltmarkStory);
    const steps = saltmarkStory.walkthrough!;
    for (const c of steps) w.command(c === 'pour oil into lamp' ? 'put oil in lamp' : c);
    expect(steps).toContain('pour oil into lamp');
    expect(w.over).toBe('won');
    expect(w.score).toBe(saltmarkStory.maxScore);
  });

  it('asks which book is meant, and takes a noun, an adjective or a full name', () => {
    const cottage = ['n', 'look under mat', 'take key', 'unlock door with key', 'open door', 'e'];
    for (const [reply, text] of [['logbook', /Nov 3/], ['tide', /small figures/], ['the tide one', /small figures/], ['tide almanac', /small figures/]] as const) {
      const w = new FictionWorld(saltmarkStory);
      for (const c of cottage) w.command(c);
      expect(w.command('read book')).toBe('Which do you mean, the logbook or the tide almanac?');
      expect(w.command(reply)).toMatch(text);
    }
  });

  it('a new command, or an answer that fits both, drops the question', () => {
    const w = new FictionWorld(saltmarkStory);
    for (const c of ['n', 'look under mat', 'take key', 'unlock door with key', 'open door', 'e', 'read book']) w.command(c);
    expect(w.command('take lantern')).toBe('Taken.');
    w.command('read book');
    expect(w.command('book')).not.toMatch(/Nov 3|small figures/);
  });

  it('undo, save and restore round-trip the world', () => {
    const w = new FictionWorld(saltmarkStory);
    w.command('n');
    w.command('save');
    w.command('look under mat');
    expect(w.thing('key').location).toBe('yard');
    w.command('undo');
    expect(w.thing('key').location).toBeUndefined();
    w.command('look under mat');
    w.command('restore');
    expect(w.thing('key').location).toBeUndefined();
    expect(w.score).toBe(0);
  });

  it('dark rooms need a light', () => {
    const w = new FictionWorld(saltmarkStory);
    for (const c of ['n', 'look under mat', 'take key', 'unlock door with key', 'open door', 'e', 'open trapdoor', 'd']) w.command(c);
    expect(w.isDark()).toBe(true);
    expect(w.command('take can')).toBe("It's too dark to see.");
  });

  it('the ship wrecks if the light stays dark', () => {
    const w = new FictionWorld(saltmarkStory);
    for (let i = 0; i < 200 && !w.over; i++) w.command('wait');
    expect(w.over).toBe('lost');
  });
});
