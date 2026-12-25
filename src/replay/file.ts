import { GAME_REPLAY_FORMAT, GAME_REPLAY_VERSION, type GameReplayFile } from './types';

/** Longest replay a file may claim: over 9 hours at 60 steps a second. */
const MAX_LENGTH = 2_000_000;

/** Store a list of actions as its distinct values and runs of them. */
export function packActions(actions: readonly unknown[]): Pick<GameReplayFile, 'table' | 'runs'> {
  const table: unknown[] = [];
  const runs: number[] = [];
  const known = new Map<string, number>();
  for (const a of actions) {
    const key = JSON.stringify(a);
    let i = known.get(key);
    if (i === undefined) {
      i = table.length;
      known.set(key, i);
      table.push(JSON.parse(key));
    }
    if (runs.length && runs[runs.length - 2] === i) runs[runs.length - 1]!++;
    else runs.push(i, 1);
  }
  return { table, runs };
}

export function unpackActions<A>(file: Pick<GameReplayFile, 'table' | 'runs'>): A[] {
  const out: A[] = [];
  for (let i = 0; i < file.runs.length; i += 2) {
    const a = file.table[file.runs[i]!] as A;
    for (let n = file.runs[i + 1]!; n > 0; n--) out.push(a);
  }
  return out;
}

/** 32-bit FNV-1a hash of digest values, as 8 hex digits. */
export function hashDigest(values: readonly (number | string)[]): string {
  let h = 0x811c9dc5;
  const text = values.join('|');
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Read a replay file, checking its shape. Throws an Error that says what is wrong. */
export function parseGameReplay(text: string): GameReplayFile {
  let r: GameReplayFile;
  try {
    r = JSON.parse(text) as GameReplayFile;
  } catch {
    throw new Error('not a JSON file');
  }
  if (r?.format !== GAME_REPLAY_FORMAT) throw new Error(`not a ${GAME_REPLAY_FORMAT} file`);
  if (r.version !== GAME_REPLAY_VERSION) throw new Error(`replay version ${String(r.version)} is not ${GAME_REPLAY_VERSION}`);
  if (typeof r.game !== 'string' || typeof r.bot !== 'string' || !Number.isInteger(r.seed)) throw new Error('missing game, bot or seed');
  if (!count(r.length) || r.length > MAX_LENGTH) throw new Error('bad length');
  if (!Array.isArray(r.table) || !Array.isArray(r.runs) || r.runs.length % 2) throw new Error('bad action list');
  let n = 0;
  for (let i = 0; i < r.runs.length; i += 2) {
    if (!count(r.runs[i]) || r.runs[i]! >= r.table.length || !count(r.runs[i + 1])) throw new Error('bad action list');
    n += r.runs[i + 1]!;
  }
  if (n !== r.length) throw new Error(`replay says ${r.length} steps but has ${n} actions`);
  if (!count(r.checks?.every) || r.checks.every < 1 || !Array.isArray(r.checks.hashes)) throw new Error('bad checks');
  if (typeof r.stats !== 'object' || r.stats === null) throw new Error('missing stats');
  if (r.notes !== undefined && !(Array.isArray(r.notes) && r.notes.every((x) => Array.isArray(x) && count(x[0]) && typeof x[1] === 'string'))) throw new Error('bad notes');
  return r;
}
