/**
 * Media literacy in Morning Dispatch!: the five habits the game teaches
 * through play (see docs/ideas/media-literacy.md). Each is met as a trap
 * first; a veteran on the copy desk names it the first time it shows up,
 * and the ending looks back at how the player handled it.
 */

export type LitId = 'check' | 'headline' | 'release' | 'numbers' | 'feed';

export const LIT_IDS: LitId[] = ['check', 'headline', 'release', 'numbers', 'feed'];

export interface LitRecord {
  good: number;
  bad: number;
  /** One example from the player's own run, for the ending. */
  goodEx?: string;
  badEx?: string;
}

export const LESSONS: Record<LitId, { name: string; skill: string; intro: string }> = {
  check: {
    name: 'Check before you print',
    skill: 'Lateral reading: Stop, Investigate the source, Find better coverage, Trace the claim.',
    intro:
      'Don\'t trust a tip because it reads well. Press C on a story to check it: first who the source is, then whether anyone else has it, then where the claim really starts. Each check costs a reporter\'s night, so spend them on the shaky ones.',
  },
  headline: {
    name: 'Headline versus story',
    skill: 'A headline can claim more than its story shows. Read past it, and write it no bigger than the facts.',
    intro:
      'Readers saw your headline, then read the story under it, and the story was not as sure as the headline. Even when the story is true, they remember being shouted at. Match the headline to the evidence: one source is a "says", not a fact.',
  },
  release: {
    name: 'Who benefits?',
    skill: 'A press release is accurate about what its sender wants you to know. Ask who gains if you print it.',
    intro:
      'That tidy item on your desk came from someone with a stake in it. Printing it with a cheerful headline is copying, not reporting. Check it to see who sent it, and write it plainly, or not at all.',
  },
  numbers: {
    name: 'Numbers need a base',
    skill: 'A figure means little without its base rate. "Doubled" from what?',
    intro:
      'Statistics are on every wire now. "Doubled" sells papers, but three to six is not a crime wave. Check a story with a number and the Trace step tells you the base. Put it in the headline, and the careful readers stay.',
  },
  feed: {
    name: 'Trends can be faked',
    skill: 'A trend can be made by fake accounts, and outrage is built for clicks, not for understanding.',
    intro:
      'The feeds reward anger, and anyone can buy a crowd. A story that is "trending" may be a few people with ten thousand accounts. Trace it before you run it. Outrage headlines get clicks, and paying readers quietly cancel.',
  },
};

/** The veteran on the copy desk, by era. */
export function copyChief(year: number): string {
  if (year < 1935) return 'Mabel Odell, copy chief since the Panic of 1873';
  if (year < 1975) return 'Walt Kessler, copy chief, thirty years on the rim';
  if (year < 2010) return 'Ruth Abara, standards editor';
  return 'Dev Haddad, standards editor';
}

export function emptyLit(): Record<LitId, LitRecord> {
  return { check: { good: 0, bad: 0 }, headline: { good: 0, bad: 0 }, release: { good: 0, bad: 0 }, numbers: { good: 0, bad: 0 }, feed: { good: 0, bad: 0 } };
}
