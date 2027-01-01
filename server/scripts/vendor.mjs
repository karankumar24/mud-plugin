// Puts the browser driver into server/vendor, so that nobody has to run npm to use the plugin.
// Run after changing the playwright-core version: npm ci && node scripts/vendor.mjs
import { cp, rm, readdir } from 'node:fs/promises'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
const at = p => fileURLToPath(new URL(p, import.meta.url)), from = at('../node_modules/playwright-core'), to = at('../vendor/playwright-core');
// Left out: the recorder and trace viewer pages, the command line and the type files. Nothing here uses them. Licences stay.
const out = ['bin', 'types', 'lib/vite', 'lib/tools'].map(p => path.join(from, p));
await rm(to, { recursive: true, force: true }); await cp(from, to, { recursive: true, filter: f => !out.includes(f) && !f.endsWith('.d.ts') });
console.log(`Copied to ${to}: ${(await readdir(to)).join(', ')}`);
