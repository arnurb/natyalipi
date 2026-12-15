import { startAnalytics } from '../site/analytics';
import { ESSAYS, PAPERS, type HistoryEntry } from './entries';

/** The History page: fills the essays and papers lists from entries.ts. */

startAnalytics('/history', 'History');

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

const essays = document.getElementById('essays-list');
const papers = document.getElementById('papers-list');
if (essays) fillList(essays, ESSAYS);
if (papers) fillList(papers, PAPERS);
