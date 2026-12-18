/**
 * Solve Dimple holes with the route-aware beam search and print each hole's
 * shots, strokes against par and how forgiving the round is. Paste a result
 * into the hole's `solution` field.
 *
 *   npx vite-node scripts/dimple-solve.ts                 every hole, both courses
 *   npx vite-node scripts/dimple-solve.ts winding Spiral  one course, one hole
 *   npx vite-node scripts/dimple-solve.ts winding -- --strokes 6 --beam 10
 */
import { HOLES } from '../examples/sketches/dimple/holes';
import { solve } from '../examples/sketches/dimple/solver';
import { WINDING } from '../examples/sketches/dimple/winding';

const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = Number(args[i + 1]);
  args.splice(i, 2);
  return v;
};
const strokes = flag('strokes');
const beam = flag('beam');
const [courseName, holeName] = args;
const courses = { classic: HOLES, winding: WINDING };
for (const [name, holes] of Object.entries(courses)) {
  if (courseName && courseName !== name) continue;
  for (const h of holes) {
    if (holeName && h.name !== holeName) continue;
    const t0 = Date.now();
    const r = solve(h, { maxStrokes: strokes ?? h.par + 1, beam });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    const line = r.shots
      ? `${r.shots.length} strokes (par ${h.par}), forgiveness ${(r.forgiveness * 100).toFixed(0)}%: solution: ${JSON.stringify(r.shots).replace(/,/g, ', ')},`
      : `no round found within ${strokes ?? h.par + 1} strokes`;
    console.log(`${name} / ${h.name}: ${line}  [${r.tried} shots, ${secs}s]`);
  }
}
