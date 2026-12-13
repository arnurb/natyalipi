// Adds explicit file extensions to relative imports in the package's .d.ts files
// (lib/), so the types resolve under every TypeScript moduleResolution, including
// node16 and nodenext, which reject extensionless paths. The source uses Bundler
// resolution, where './core' and '../render/cell-buffer' are fine.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'lib');
const spec = /((?:from|import)\s*\(?\s*)(['"])(\.{1,2}\/[^'"]*)\2/g;

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.d.ts') ? [p] : [];
  });
}

let fixed = 0;
for (const file of walk(root)) {
  const src = readFileSync(file, 'utf8');
  const out = src.replace(spec, (all, lead, q, path) => {
    if (/\.(m?js|json)$/.test(path)) return all;
    const base = resolve(dirname(file), path);
    if (existsSync(`${base}.d.ts`)) return `${lead}${q}${path}.js${q}`;
    if (existsSync(join(base, 'index.d.ts'))) return `${lead}${q}${path}/index.js${q}`;
    throw new Error(`${file}: cannot resolve '${path}'`);
  });
  if (out !== src) {
    writeFileSync(file, out);
    fixed++;
  }
}
console.log(`lib: added extensions in ${fixed} declaration files`);
