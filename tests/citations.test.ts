import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CITATIONS, DATASET, authorLine, citation, findCitation } from '../data/citations';
import { inline, renderMarkdown } from '../examples/docs/markdown';
import { MILESTONES, linkHref } from '../examples/history/timeline';
import { chipLabel, citationByline, safeUrl } from '../examples/site/citation-chip';
import { demos } from '../examples/sketches';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const ERAS = ['atari', 'terminal', 'calculator', 'original'];
/** Works whose own site is the citation (10 PRINT's book site). */
const WHOLE_SITE_WORKS = ['10print.org'];
const FEATURES = ['history', 'reconstruction-notes', 'tech-showcase', 'editor', 'replays'];

describe('citations data', () => {
  it('has unique kebab-case ids and the fields the chips need', () => {
    const ids = CITATIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CITATIONS) {
      expect(c.id, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(c.shortLabel, c.id).not.toBe('');
      expect(c.title, c.id).not.toBe('');
      expect(c.authors.length, c.id).toBeGreaterThan(0);
      expect(c.takeaway, c.id).toMatch(/\.$/);
      if (c.year !== null) expect(c.year, c.id).toBeGreaterThan(1900);
      for (const e of c.eras) expect(ERAS, c.id).toContain(e);
      for (const f of c.features) expect(FEATURES, c.id).toContain(f);
    }
  });

  it('links only to real pages: http(s), not a bare home page, or empty with a reason', () => {
    for (const c of CITATIONS) {
      if (c.url === '') {
        expect(c.verification?.status, c.id).toBe('needs-source');
        continue;
      }
      expect(safeUrl(c.url), c.id).toBe(c.url);
      // A bare home page (oup.com, nih.gov) is a placeholder, unless the site is the work itself.
      const u = new URL(c.url);
      if (u.pathname === '/') expect(WHOLE_SITE_WORKS, `${c.id} links a home page`).toContain(u.hostname);
    }
  });

  it('includes the references the companion was asked for', () => {
    for (const id of [
      'montfort-2012',
      'montfort-bogost-2009',
      'toy-arnold-1980-rogue',
      'arnold-1980-curses',
      'nethack4-2013-term',
      'kyzrati-2014-fonts',
      'kyzrati-2014-art',
      'retrogamecoders-2024-pet',
      'adams-2021-df',
    ])
      expect(findCitation(id), id).toBeDefined();
    expect(DATASET.schemaVersion).toMatch(/^1\./);
  });

  it('formats chips and bylines', () => {
    expect(chipLabel('toy-arnold-1980-rogue')).toBe('[Rogue, 1980]');
    expect(chipLabel('nope')).toBe('[? nope]');
    expect(authorLine(citation('montfort-bogost-2009'))).toBe('Nick Montfort & Ian Bogost');
    expect(authorLine(citation('montfort-2012'))).toBe('Nick Montfort et al.');
    expect(citationByline(citation('chm-bemer-papers'))).toContain('n.d.');
    expect(() => citation('nope')).toThrow();
  });
});

describe('citation chips in the reconstruction notes', () => {
  const notes = ['docs/classic/README.md', 'docs/calculator/README.md'].map((f) => [f, read(f)] as const);

  it('cite known ids, with the chip label as the GitHub fallback text', () => {
    let count = 0;
    for (const [file, md] of notes) {
      for (const m of md.matchAll(/<citation-chip ref="([^"]+)">([^<]*)<\/citation-chip>/g)) {
        count++;
        expect(findCitation(m[1]!), `${file}: ${m[1]}`).toBeDefined();
        expect(m[2], `${file}: ${m[1]}`).toBe(chipLabel(m[1]!));
      }
    }
    expect(count).toBeGreaterThanOrEqual(10);
  });

  it('render as chips while other tags stay escaped', () => {
    expect(inline('a <citation-chip ref="montfort-2012">[10 PRINT, 2012]</citation-chip> b')).toBe(
      'a <citation-chip ref="montfort-2012">[10 PRINT, 2012]</citation-chip> b',
    );
    expect(inline('<citation-chip ref="x" onclick="y">z</citation-chip>')).toContain('&lt;citation-chip');
    expect(inline('<citation-chip ref="a">"<b>"</citation-chip>')).toContain('&lt;citation-chip');
    const { html } = renderMarkdown(read('docs/classic/README.md'));
    expect(html).toContain('<a id="craterline"></a>');
    expect(html).toContain('<citation-chip ref="adams-2021-df">');
  });
});

describe('history timeline', () => {
  it('runs in year order and cites known sources', () => {
    for (let i = 1; i < MILESTONES.length; i++) expect(MILESTONES[i]!.year).toBeGreaterThanOrEqual(MILESTONES[i - 1]!.year);
    for (const m of MILESTONES) for (const ref of m.cites) expect(findCitation(ref), `${m.label}: ${ref}`).toBeDefined();
  });

  it('links every milestone to a demo or page that exists', () => {
    const ids = new Set(demos.map((d) => d.id));
    for (const m of MILESTONES) {
      expect(m.links.length, m.label).toBeGreaterThan(0);
      for (const link of m.links) {
        if (link.demo) expect(ids, `${m.label}: ${link.demo}`).toContain(link.demo);
        else {
          const href = linkHref(link);
          if (href.startsWith('../#')) expect(read('index.html')).toContain(`id="${href.slice(4)}"`);
          else expect(() => read(`examples/${href.replace(/^\.\//, '').replace(/[#?].*$/, '')}`), href).not.toThrow();
        }
      }
    }
  });

  it('page has the timeline, filter and sources, and links notes on the site', () => {
    const page = read('examples/history.html');
    for (const id of ['timeline-list', 'era-filter', 'sources-list']) expect(page).toContain(`id="${id}"`);
    expect(page).toContain('./notes.html?doc=classic');
    expect(page).toContain('./notes.html?doc=calculator');
    expect(read('index.html')).toContain('./examples/notes.html?doc=classic');
    // Essays come first, right under the intro, so they are not buried below the timeline (Arnav, 2026-12-22).
    expect(page.indexOf('id="essays"')).toBeLessThan(page.indexOf('id="platforms"'));
  });
});
