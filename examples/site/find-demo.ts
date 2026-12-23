import { type Demo, demos } from '../sketches';

/** Old ids that games were renamed from, so shared links keep working. */
const RENAMED: Record<string, string> = { glyphotype: 'shutterbyte' };

/** The game a play.html?demo=<id> link asks for: the lit cube with no id, undefined for an id no game has. */
export function findDemo(asked: string | null): Demo | undefined {
  const id = asked === null ? 'cube' : (RENAMED[asked] ?? asked);
  return demos.find((d) => d.id === id);
}
