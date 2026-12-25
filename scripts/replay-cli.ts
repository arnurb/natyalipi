import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { type AnyWatchable, WATCHABLE, findWatchable } from '../examples/replay/games';
import { type GameReplayFile, type ReplayBot, parseGameReplay, recordGame, traceReplay } from '../src';

const HELP = `Record bots playing Natyalipi games, and check replay files.

  npm run replay -- list
  npm run replay -- record <game> [options]
  npm run replay -- verify <file...>

Options for record:
  --seed=<n>        first seed (default: the game's own)
  --games=<n>       play this many seeds in a row (default 1)
  --bot=<id|file>   a bot from the list, or a file whose default export is a bot
  --keep=<which>    save all, longest, shortest, or most:<stat>, least:<stat> (default all)
  --out=<folder>    where to save (default replays/)

Open the files at https://natyalipi.com/examples/replay.html.`;

/** Pick the games to save. */
export function choose(all: GameReplayFile[], keep: string): GameReplayFile[] {
  if (keep === 'all') return all;
  const [rule, stat = ''] = keep.split(':');
  const by: Record<string, (r: GameReplayFile) => number> = {
    longest: (r) => r.length,
    shortest: (r) => -r.length,
    most: (r) => r.stats[stat]!,
    least: (r) => -r.stats[stat]!,
  };
  const score = by[rule!];
  if (!score) throw new Error(`--keep cannot be '${keep}'`);
  if ((rule === 'most' || rule === 'least') && !(stat in all[0]!.stats)) throw new Error(`no stat '${stat}': this game has ${Object.keys(all[0]!.stats).join(', ')}`);
  return [all.reduce((best, r) => (score(r) > score(best) ? r : best))];
}

function check(w: AnyWatchable, r: GameReplayFile): string {
  const { mismatch } = traceReplay(w.game, r);
  return mismatch ? `DOES NOT REPRODUCE: by step ${mismatch.step}, ${mismatch.reason}` : 'reproduces';
}

const whole = (text: string, name: string) => {
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a whole number`);
  return n;
};

async function run(args: string[], load: (path: string) => Promise<{ default?: unknown }>): Promise<number> {
  const [what, ...rest] = args;
  const names = rest.filter((a) => !a.startsWith('--'));
  const opt = (name: string) => rest.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (what === 'list') {
    for (const w of WATCHABLE) console.log(`${w.game.id.padEnd(12)} ${w.game.title.padEnd(14)} bots: ${w.bots.map((b) => b.id).join(', ')}`);
    return 0;
  }
  if (what === 'verify' && names.length) {
    let bad = 0;
    for (const f of names) {
      const r = parseGameReplay(readFileSync(f, 'utf8'));
      const w = findWatchable(r.game);
      if (!w) throw new Error(`${f}: unknown game '${r.game}'`);
      const result = check(w, r);
      if (result !== 'reproduces') bad++;
      console.log(`${f}: ${result}`);
    }
    return bad ? 1 : 0;
  }
  if (what !== 'record' || names.length !== 1) {
    console.log(HELP);
    return what === undefined || what === '--help' ? 0 : 2;
  }

  const w = findWatchable(names[0]!);
  if (!w) throw new Error(`no game '${names[0]}': try ${WATCHABLE.map((x) => x.game.id).join(', ')}`);
  const botName = opt('bot');
  let bot = botName === undefined ? w.bots[0] : w.bots.find((b) => b.id === botName);
  if (!bot) {
    if (!/[./\\]/.test(botName!)) throw new Error(`no bot '${botName}': ${w.game.title} has ${w.bots.map((b) => b.id).join(', ')}`);
    bot = (await load(resolve(botName!))).default as ReplayBot<unknown, unknown> | undefined;
    if (typeof bot?.start !== 'function') throw new Error(`${botName} must export a bot by default: { id, name, start(seed) }`);
  }
  const from = whole(opt('seed') ?? String(w.seed), 'seed');
  const games = Math.max(1, whole(opt('games') ?? '1', 'games'));
  const all: GameReplayFile[] = [];
  for (let seed = from; seed < from + games; seed++) {
    const r = recordGame(w.game, bot, { seed, maxSteps: w.maxSteps });
    all.push(r);
    console.log(`seed ${seed}: ${r.ending ?? 'stopped at the time limit'} after ${r.length} steps  ${Object.entries(r.stats).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
  const out = opt('out') ?? 'replays';
  let bad = 0;
  for (const r of choose(all, opt('keep') ?? 'all')) {
    const file = resolve(out, `${r.game}-${bot.id}-seed${r.seed}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(r));
    const result = check(w, r);
    if (result !== 'reproduces') bad++;
    console.log(`saved ${file} (${result})`);
  }
  return bad ? 1 : 0;
}

export async function main(args: string[], load: (path: string) => Promise<{ default?: unknown }>): Promise<void> {
  try {
    process.exitCode = await run(args, load);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 2;
  }
}
