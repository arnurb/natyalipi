/**
 * Writing listed on the History page. Add an entry to show it; an empty list
 * shows the placeholder line from the page's data-empty attribute.
 *
 * Essays can live anywhere (a docs/history/*.md file in this repo, a blog);
 * papers and talks link to the published version once it is public.
 */
export interface HistoryEntry {
  /** Title as published. */
  title: string;
  /** Link to the text, slides or recording. */
  href: string;
  /** Where and when: "FDG 2027, Melbourne" or "essay, January 2027". */
  venue?: string;
  /** One line on what it covers. */
  note?: string;
}

export const ESSAYS: HistoryEntry[] = [];

export const PAPERS: HistoryEntry[] = [];
