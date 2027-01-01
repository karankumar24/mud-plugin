// Runs every test file. The names are listed here because Windows does not fill in test/*.test.mjs by itself.
import { spawnSync } from 'node:child_process'; import { readdirSync } from 'node:fs';
const files = readdirSync('test').filter(f => f.endsWith('.test.mjs')).map(f => `test/${f}`); if (!files.length) throw new Error('No tests found.');
process.exit(spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...files], { stdio: 'inherit' }).status ?? 1);
