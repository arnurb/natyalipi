/**
 * The Platform Studies companion's references, typed. The data lives in
 * citations.json (Arnav's schema, schemaVersion 1.1: 1.0 plus `verification`);
 * this module types it and gives lookups for the citation chips, the
 * reconstruction notes page and the History timeline.
 *
 * Add a reference by adding an object to citations.json. tests/citations.test.ts
 * checks ids, tags and links.
 */
import data from './citations.json';

/** Site sections an entry belongs to: the play row's platforms. */
export type Era = 'atari' | 'terminal' | 'calculator' | 'original';
/** Places on the site that cite the entry. */
export type Feature = 'history' | 'reconstruction-notes' | 'tech-showcase' | 'editor' | 'replays';
export type ReadingStatus = 'unread' | 'reading' | 'read';

export interface Verification {
  /** verified: the link and details were checked. needs-source: no trustworthy link yet. */
  status: 'verified' | 'needs-source';
  /** ISO date of the check. */
  checked: string;
  /** What was checked or changed. */
  note: string;
}

export interface Citation {
  /** Stable key that chips and notes cite: <citation-chip ref="id">. */
  id: string;
  /** Chip text, shown as [shortLabel]. */
  shortLabel: string;
  title: string;
  authors: string[];
  /** null for archives and undated pages. */
  year: number | null;
  type: string;
  publication: string;
  /** Empty while the source has no trustworthy link (verification says why). */
  url: string;
  /** One sentence: what the source says that matters here. */
  takeaway: string;
  eras: Era[];
  features: Feature[];
  readingStatus: ReadingStatus;
  personalNotes: string;
  quotes: string[];
  verification?: Verification;
}

export interface CitationDataset {
  schemaVersion: string;
  datasetVersion: string;
  lastUpdated: string;
  project: string;
  changelog: { version: string; date: string; summary: string }[];
  citations: Citation[];
}

export const DATASET = data as CitationDataset;
export const CITATIONS: readonly Citation[] = DATASET.citations;

const byId = new Map(CITATIONS.map((c) => [c.id, c]));

/** The citation with this id, or undefined. */
export function findCitation(id: string): Citation | undefined {
  return byId.get(id);
}

/** The citation with this id; throws so a typo fails its test. */
export function citation(id: string): Citation {
  const c = byId.get(id);
  if (!c) throw new Error(`unknown citation: ${id}`);
  return c;
}

/** Citations for one era, oldest first (undated last). */
export function citationsForEra(era: Era): Citation[] {
  return CITATIONS.filter((c) => c.eras.includes(era)).sort((a, b) => (a.year ?? 1e4) - (b.year ?? 1e4));
}

/** Authors as a short line: "Montfort & Bogost", "Montfort et al.". */
export function authorLine(c: Citation): string {
  const [a = '', b] = c.authors;
  if (c.authors.length > 2) return `${a} et al.`;
  return b ? `${a} & ${b}` : a;
}
