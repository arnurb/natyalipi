import type { Era } from '../../data/citations';

/**
 * Milestones on the History page's timeline. Each one is a short factual label
 * (no essay prose: Arnav writes that), the era it belongs to, the citations
 * that back it (ids in data/citations.json, shown as chips) and the playable
 * demos or tech showcase features that rebuild or use it.
 *
 * Demo links are by demo id (play.html?demo=<id>); tests/citations.test.ts
 * checks every id against the demo list, every cite against the citations and
 * that years run in order.
 */
export interface TimelineLink {
  /** Shown text: the game or feature's name on the site. */
  label: string;
  /** A demo id (opens play.html?demo=<id>) ... */
  demo?: string;
  /** ... or a page or landing anchor, relative to examples/. */
  href?: string;
}

export interface Milestone {
  year: number;
  /** Short label: what happened, not why it matters. */
  label: string;
  era: Era;
  cites: string[];
  links: TimelineLink[];
}

export const ERA_LABELS: Record<Era, string> = {
  atari: 'atari era',
  terminal: 'terminals',
  calculator: 'calculators',
  original: 'original',
};

const TERMINAL_MODE: TimelineLink = { label: 'terminal mode', href: './docs.html#running-in-a-terminal' };
const TECH: TimelineLink = { label: 'tech showcase', href: '../#tech' };

export const MILESTONES: Milestone[] = [
  {
    year: 1963,
    label: 'ASCII is published as a standard',
    era: 'terminal',
    cites: ['mackenzie-1980', 'chm-bemer-papers', 'heilmann-2015'],
    links: [{ label: 'Glyph rain', demo: 'rain' }, { label: 'Plasma', demo: 'plasma' }],
  },
  {
    year: 1969,
    label: 'Lunar Lander, Jim Storer',
    era: 'calculator',
    cites: [],
    links: [{ label: 'Six or Slower', demo: 'softfall' }],
  },
  { year: 1972, label: 'Pong in the arcades', era: 'atari', cites: [], links: [{ label: 'PongNL', demo: 'pong' }] },
  {
    year: 1974,
    label: 'The UNIX time-sharing system, Ritchie and Thompson',
    era: 'terminal',
    cites: ['ritchie-thompson-1974'],
    links: [TERMINAL_MODE],
  },
  { year: 1976, label: 'Breakout in the arcades', era: 'atari', cites: [], links: [{ label: 'Bricksmith', demo: 'bricksmith' }] },
  {
    year: 1977,
    label: 'Atari Video Computer System',
    era: 'atari',
    cites: ['montfort-bogost-2009'],
    links: [
      { label: 'PongNL', demo: 'pong' },
      { label: 'Bricksmith', demo: 'bricksmith' },
      { label: 'Glyph Raid', demo: 'glyph-raid' },
    ],
  },
  {
    year: 1977,
    label: 'Commodore PET and PETSCII',
    era: 'atari',
    cites: ['retrogamecoders-2024-pet'],
    links: [{ label: 'Lit cube', demo: 'cube' }, TECH],
  },
  { year: 1978, label: 'Space Invaders in the arcades', era: 'atari', cites: [], links: [{ label: 'Glyph Raid', demo: 'glyph-raid' }] },
  {
    year: 1980,
    label: 'Rogue and curses ship with BSD Unix',
    era: 'terminal',
    cites: ['toy-arnold-1980-rogue', 'arnold-1980-curses', 'craddock-2016-rogue'],
    links: [{ label: 'Floor Eight', demo: 'gatecrawl' }, { label: 'Ashfall', demo: 'ashfall' }, TERMINAL_MODE],
  },
  {
    year: 1980,
    label: 'Casio MG-880 game calculator',
    era: 'calculator',
    cites: [],
    links: [{ label: 'Digit Siege', demo: 'digit-siege' }],
  },
  {
    year: 1981,
    label: 'Casio FX-702P pocket computer runs BASIC',
    era: 'calculator',
    cites: [],
    links: [{ label: 'Cipherlock', demo: 'cipherlock' }, { label: 'Six or Slower', demo: 'softfall' }],
  },
  {
    year: 1982,
    label: 'Commodore 64 and type-in BASIC',
    era: 'calculator',
    cites: ['montfort-2012'],
    links: [{ label: 'Cipherlock', demo: 'cipherlock' }],
  },
  { year: 1985, label: 'Casio fx-7000G graphing calculator', era: 'calculator', cites: [], links: [{ label: 'Backroad', demo: 'backroad' }] },
  {
    year: 1988,
    label: 'Unicode 88 proposal, Joseph Becker',
    era: 'terminal',
    cites: ['becker-1988-unicode', 'unicode-history', 'kappenberg-2014'],
    links: [{ label: 'Akshar Varsha', demo: 'akshar-varsha' }, { label: 'Hollowmere', demo: 'hollowmere' }],
  },
  { year: 1989, label: 'Belegost, Czech text adventure', era: 'terminal', cites: [], links: [{ label: 'Hollowmere', demo: 'hollowmere' }] },
  {
    year: 1991,
    label: 'ISCII, Indian Standard IS 13194',
    era: 'terminal',
    cites: [],
    links: [{ label: 'Akshar Varsha', demo: 'akshar-varsha' }, { label: 'The Eighth Bit', demo: 'eighth-bit' }],
  },
  { year: 1995, label: 'Frotz interpreter', era: 'terminal', cites: [], links: [{ label: 'Fresnel', demo: 'saltmark' }] },
  {
    year: 1999,
    label: 'Roguelike Review on the ASCII interface',
    era: 'terminal',
    cites: ['roguelike-review-1999'],
    links: [{ label: 'Floor Eight', demo: 'gatecrawl' }, { label: 'replays', href: './replay.html' }],
  },
  { year: 2002, label: 'DRL (DoomRL)', era: 'terminal', cites: [], links: [{ label: 'Floor Eight', demo: 'gatecrawl' }] },
  {
    year: 2006,
    label: 'Dwarf Fortress',
    era: 'terminal',
    cites: ['adams-2021-df'],
    links: [{ label: 'Delve', demo: 'deepholt' }],
  },
  { year: 2007, label: 'Ascii Sector', era: 'terminal', cites: [], links: [{ label: 'Manifest', demo: 'farhaul' }] },
  { year: 2010, label: 'Cataclysm', era: 'terminal', cites: [], links: [{ label: 'Ashfall', demo: 'ashfall' }] },
  {
    year: 2013,
    label: 'NetHack 4 drops $TERM lookups',
    era: 'terminal',
    cites: ['nethack4-2013-term'],
    links: [TERMINAL_MODE, { label: 'Trace', demo: 'lightwake' }],
  },
  {
    year: 2014,
    label: 'Cogmind development blog on fonts and ASCII art',
    era: 'terminal',
    cites: ['kyzrati-2014-fonts', 'kyzrati-2014-art'],
    links: [{ label: 'Torch cellar', demo: 'torch-cellar' }, { label: 'editor', href: './editor.html' }],
  },
  {
    year: 2015,
    label: 'Johnson on ASCII graphics in roguelikes',
    era: 'terminal',
    cites: ['johnson-2017-ascii'],
    links: [{ label: 'Floor Eight', demo: 'gatecrawl' }, { label: 'Ashfall', demo: 'ashfall' }],
  },
  { year: 2017, label: 'AsciiPatrol', era: 'terminal', cites: [], links: [{ label: 'Sea of Rains', demo: 'craterline' }] },
];

/** Where a timeline link goes, from examples/history.html. */
export function linkHref(link: TimelineLink): string {
  return link.demo ? `./play.html?demo=${link.demo}` : (link.href ?? '#');
}
