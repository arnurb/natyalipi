import { CITATIONS, type Citation, type Era, findCitation } from '../../data/citations';
import { startAnalytics } from '../site/analytics';
import { citationByline, defineCitationChip, safeUrl } from '../site/citation-chip';
import { ESSAYS, PAPERS, type HistoryEntry } from './entries';
import { ERA_LABELS, MILESTONES, type Milestone, linkHref } from './timeline';

/**
 * The History page: an era-filtered timeline of milestones, each with citation
 * chips and links to the demos that rebuild it; the sources behind them; and
 * the essays and papers lists from entries.ts.
 */

startAnalytics('/history', 'History');
defineCitationChip();

export function fillList(list: HTMLElement, entries: HistoryEntry[]): void {
  list.replaceChildren();
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'history-empty';
    li.textContent = list.dataset.empty ?? 'Nothing here yet.';
    list.append(li);
    return;
  }
  for (const entry of entries) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = entry.href;
    a.textContent = entry.title;
    li.append(a);
    if (entry.venue) li.append(` (${entry.venue})`);
    if (entry.note) li.append(`: ${entry.note}`);
    list.append(li);
  }
}

function chip(ref: string): HTMLElement {
  const el = document.createElement('citation-chip');
  el.setAttribute('ref', ref);
  return el;
}

function milestoneItem(m: Milestone): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'milestone';
  li.dataset.era = m.era;
  const year = document.createElement('span');
  year.className = 'milestone-year';
  year.textContent = String(m.year);
  const body = document.createElement('div');
  body.className = 'milestone-body';
  const head = document.createElement('div');
  const label = document.createElement('strong');
  label.textContent = m.label;
  const era = document.createElement('span');
  era.className = 'milestone-era';
  era.textContent = ERA_LABELS[m.era];
  head.append(label, ' ', era, ...m.cites.flatMap((ref) => [' ', chip(ref)]));
  body.append(head);
  if (m.links.length) {
    const links = document.createElement('div');
    links.className = 'milestone-links';
    links.append('play: ');
    m.links.forEach((link, i) => {
      const a = document.createElement('a');
      a.href = linkHref(link);
      a.textContent = link.label;
      links.append(...(i ? [' · '] : []), a);
    });
    body.append(links);
  }
  li.append(year, body);
  return li;
}

function sourceItem(c: Citation): HTMLLIElement {
  const li = document.createElement('li');
  li.id = `source-${c.id}`;
  li.dataset.eras = c.eras.join(' ');
  const url = safeUrl(c.url);
  const title = document.createElement(url ? 'a' : 'span');
  if (url && title instanceof HTMLAnchorElement) {
    title.href = url;
    title.rel = 'noopener';
  }
  title.textContent = c.title;
  const by = document.createElement('span');
  by.className = 'cite-by';
  by.textContent = ` (${citationByline(c)})`;
  const takeaway = document.createElement('div');
  takeaway.className = 'source-takeaway';
  takeaway.textContent = c.takeaway;
  li.append(title, by, takeaway);
  if (c.verification?.status === 'needs-source') {
    const flag = document.createElement('div');
    flag.className = 'cite-nosource';
    flag.textContent = 'source still being checked';
    li.append(flag);
  }
  return li;
}

const ERAS: Era[] = ['atari', 'terminal', 'calculator'];

function showEra(era: Era | 'all'): void {
  for (const li of document.querySelectorAll<HTMLElement>('#timeline-list .milestone')) li.hidden = era !== 'all' && li.dataset.era !== era;
  for (const li of document.querySelectorAll<HTMLElement>('#sources-list li'))
    li.hidden = era !== 'all' && !(li.dataset.eras ?? '').split(' ').includes(era);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#era-filter button')) b.setAttribute('aria-pressed', String(b.dataset.era === era));
  const url = new URL(location.href);
  if (era === 'all') url.searchParams.delete('era');
  else url.searchParams.set('era', era);
  history.replaceState(null, '', url);
}

const timeline = document.getElementById('timeline-list');
const filter = document.getElementById('era-filter');
const sources = document.getElementById('sources-list');
if (timeline && filter && sources) {
  timeline.append(...MILESTONES.map(milestoneItem));
  // Sources cited on the timeline first (in timeline order), then the rest of the reading list.
  const cited = [...new Set(MILESTONES.flatMap((m) => m.cites))].map((id) => findCitation(id)).filter((c): c is Citation => !!c);
  const rest = CITATIONS.filter((c) => !cited.includes(c));
  sources.append(...[...cited, ...rest].map(sourceItem));
  for (const era of ['all', ...ERAS] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool-button';
    b.dataset.era = era;
    b.textContent = `[ ${era === 'all' ? 'all' : ERA_LABELS[era]} ]`;
    b.addEventListener('click', () => showEra(era));
    filter.append(b);
  }
  const asked = new URLSearchParams(location.search).get('era');
  showEra(ERAS.find((e) => e === asked) ?? 'all');
}

const essays = document.getElementById('essays-list');
const papers = document.getElementById('papers-list');
if (essays) fillList(essays, ESSAYS);
if (papers) fillList(papers, PAPERS);
