import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = dirname(fileURLToPath(import.meta.url));

// Pages kept out of the published site until they are ready. They still work in
// dev (npm run dev); build with VITE_RESEARCH=1 to include them.
const UNPUBLISHED = process.env.VITE_RESEARCH === '1' ? [] : ['research.html'];

// Every examples/*.html page becomes its own entry, so each demo has its own URL.
const examples = Object.fromEntries(
  readdirSync(resolve(root, 'examples'))
    .filter((f) => f.endsWith('.html') && !UNPUBLISHED.includes(f))
    .map((f) => [f.replace(/\.html$/, ''), resolve(root, 'examples', f)]),
);

export default defineConfig({
  // The site is served at the root of https://natyalipi.com (public/CNAME). BASE_PATH can
  // still override it, e.g. /<repo>/ for a fork served on <user>.github.io without a domain.
  base: process.env.BASE_PATH ?? '/',
  // Community games import the engine as 'natyalipi', like a package. 'asciiforge' is the
  // engine's old name, kept so games written before the rename still build.
  resolve: { alias: { natyalipi: resolve(root, 'src/index.ts'), asciiforge: resolve(root, 'src/index.ts') } },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: { index: resolve(root, 'index.html'), ...examples },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
