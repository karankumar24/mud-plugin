import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
const json = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'));
test('the shipped browser driver is the pinned one and loads without node_modules', async () => {
  assert.equal((await json('../vendor/playwright-core/package.json')).version, (await json('../package.json')).dependencies['playwright-core']);
  assert.equal(typeof (await import('../vendor/playwright-core/index.mjs')).chromium.launch, 'function');
});
test('the short guide for apps without skills covers the whole way, from the window to the tested link', async () => { const { GUIDE } = await import('../src/guide.mjs'); for (const t of ['editor_status', 'editor_change', 'editor_look', 'editor_upload', 'editor_publish', 'visit_world', 'make_world', 'make_floor', '"make"']) assert.ok(GUIDE.includes(t), t); assert.ok(GUIDE.length < 6000, `${GUIDE.length} characters`); });
test('the plugin has no fixed version, or people who installed it would never get a push', async () => {
  assert.equal((await json('../../.claude-plugin/plugin.json')).version, undefined);
  assert.equal((await json('../../.claude-plugin/marketplace.json')).plugins[0].version, undefined);
  assert.match((await json('../package.json')).version, /^\d+\.\d+\.\d+$/);
});
