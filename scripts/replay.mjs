// Runs scripts/replay-cli.ts, which uses the games' TypeScript sources as they are.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(fileURLToPath(new URL('./replay-cli.ts', import.meta.url)), { logLevel: 'error' });
await module.main(process.argv.slice(2), (path) => runnerImport(path, { logLevel: 'error' }).then((r) => r.module));
