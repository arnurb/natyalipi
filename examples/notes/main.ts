import classicNotes from '../../docs/classic/README.md?raw';
import calculatorNotes from '../../docs/calculator/README.md?raw';
import { renderMarkdown } from '../docs/markdown';
import { startAnalytics } from '../site/analytics';
import { defineCitationChip } from '../site/citation-chip';

/**
 * Reconstruction notes on the site: docs/classic/README.md (?doc=classic, the
 * default) or docs/calculator/README.md (?doc=calculator), rendered like the
 * engine docs, with <citation-chip> tags turned into citation badges.
 */
export const NOTES = {
  classic: { title: 'terminal games', source: classicNotes, dir: 'docs/classic/' },
  calculator: { title: 'calculator basic', source: calculatorNotes, dir: 'docs/calculator/' },
} as const;
export type NotesId = keyof typeof NOTES;

const REPO = 'https://github.com/arnurb/Natyalipi/blob/main/';
const asked = new URLSearchParams(location.search).get('doc');
const id: NotesId = asked === 'calculator' ? 'calculator' : 'classic';
const notes = NOTES[id];

startAnalytics(`/notes/${id}`, `Reconstruction notes: ${notes.title}`);
defineCitationChip();
document.title = `Reconstruction notes: ${notes.title} · Natyalipi`;
document.getElementById('crumb')!.textContent = `/ reconstruction notes / ${notes.title}`;

function resolve(url: string): string {
  if (/^(https?:|#|mailto:)/.test(url)) return url;
  // The two notes link to each other; keep those on the site.
  if (url === '../classic/README.md') return '?doc=classic';
  if (url === '../calculator/README.md') return '?doc=calculator';
  return new URL(url, REPO + notes.dir).href;
}

const { html, headings } = renderMarkdown(notes.source, resolve);
document.getElementById('doc')!.innerHTML = html;

const toc = document.getElementById('toc')!;
for (const a of toc.querySelectorAll<HTMLAnchorElement>('a[data-doc]')) a.classList.toggle('active', a.dataset.doc === id);
for (const h of headings) {
  if (h.level !== 2) continue;
  const a = document.createElement('a');
  a.href = `#${h.id}`;
  a.textContent = `  ${h.text}`;
  a.className = 'toc-h3';
  toc.append(a);
}
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
