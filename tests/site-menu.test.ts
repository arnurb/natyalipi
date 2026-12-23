import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (page: string) => readFileSync(resolve(__dirname, '..', page), 'utf8');

describe('landing menu', () => {
  const html = read('index.html');
  const nav = html.match(/<nav class="tool-links menu-rows"[\s\S]*?<\/nav>/)?.[0] ?? '';
  const rows = [...nav.matchAll(/<span id="menu-(\w+)" class="menu-label">(\w+)<\/span>([\s\S]*?)<\/div>\s*<\/div>/g)];
  const buttons = (row: string | undefined) => [...(row ?? '').matchAll(/>\[ ([^\]]+) \]</g)].map((m) => m[1]);

  it('has three labeled rows: play, make, engage', () => {
    expect(rows.map((r) => r[2])).toEqual(['play', 'make', 'engage']);
    expect(buttons(rows[0]?.[3])).toEqual(['original', 'atari', 'terminal', 'calculator', 'iscii']);
    expect(buttons(rows[1]?.[3])).toEqual(['learn', 'docs', 'editor', 'tech showcase', 'replays']);
    expect(buttons(rows[2]?.[3])).toEqual(['community', 'history']);
  });

  it('every link points at a section or page that exists', () => {
    for (const [, href = ''] of nav.matchAll(/href="([^"]+)"/g)) {
      if (href.startsWith('#')) expect(html, href).toContain(`id="${href.slice(1)}"`);
      else expect(() => read(href), href).not.toThrow();
    }
  });
});

describe('history page', () => {
  it('links back to the landing sections it describes', () => {
    const page = read('examples/history.html');
    for (const id of ['atari', 'classic', 'calculator', 'iscii', 'games']) expect(page).toContain(`href="../#${id}"`);
    expect(page).toContain('id="essays-list"');
    expect(page).toContain('id="papers-list"');
  });
});
