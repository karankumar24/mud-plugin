// Writes skills/mud/references/kits.md from the recipes in src/kits.mjs.
import { writeFile } from 'node:fs/promises'; import { page } from '../src/kits-page.mjs';
await writeFile(new URL('../../skills/mud/references/kits.md', import.meta.url), page());
