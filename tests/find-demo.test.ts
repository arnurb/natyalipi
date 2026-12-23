import { describe, expect, it } from 'vitest';
import { findDemo } from '../examples/site/find-demo';
import { demos } from '../examples/sketches';

describe('play links', () => {
  it('open the game they name', () => {
    for (const d of demos) expect(findDemo(d.id)).toBe(d);
  });

  it('follow a renamed game, and show the cube with no id', () => {
    expect(findDemo('glyphotype')?.id).toBe('shutterbyte');
    expect(findDemo(null)?.id).toBe('cube');
  });

  it('find nothing for an unknown id, rather than another game', () => {
    for (const id of ['no-such-game', '', 'constructor']) expect(findDemo(id)).toBeUndefined();
  });
});
