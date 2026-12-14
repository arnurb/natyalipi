import md from '../../docs/education/SHORTS.md?raw';

/**
 * The short video ideas, parsed from docs/education/SHORTS.md so the page and
 * the markdown never drift apart. Each numbered "## N. Title" section is one
 * idea with labelled bullet fields and a numbered list of beats.
 */
export interface Short {
  title: string;
  game: string;
  book: string;
  idea: string;
  hook: string;
  beats: string[];
  exercise: string;
  ask: string;
  /** Demo ids named in the Game line, as `id` in backticks, for play links. */
  demos: string[];
}

export function parseShorts(text: string): Short[] {
  const out: Short[] = [];
  for (const section of text.split(/^## /m).slice(1)) {
    const head = /^\d+\.\s+(.+)$/m.exec(section.split('\n')[0]!);
    if (!head) continue;
    const field = (label: string) => new RegExp(`^- \\*\\*${label}:\\*\\* (.+)$`, 'm').exec(section)?.[1]?.trim() ?? '';
    const game = field('Game');
    out.push({
      title: head[1]!.trim(),
      game,
      book: field('Book'),
      idea: field('Idea'),
      hook: field('Hook'),
      beats: [...section.matchAll(/^\s+\d+\.\s+(.+)$/gm)].map((m) => m[1]!.trim()),
      exercise: field('Exercise'),
      ask: field('Ask viewers'),
      demos: [...game.matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]!),
    });
  }
  return out;
}

export const SHORTS: readonly Short[] = parseShorts(md);
