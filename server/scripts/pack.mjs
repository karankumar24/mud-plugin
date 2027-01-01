// Makes the Claude Desktop extension (a .mcpb is a zip with a manifest) in ../out. Run: npm run pack
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'; import { createHash } from 'node:crypto'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { deflateRawSync, crc32 } from 'node:zlib';
import { Client } from '@modelcontextprotocol/client'; import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
const root = fileURLToPath(new URL('../../', import.meta.url)), at = f => path.join(root, f), json = async f => JSON.parse(await readFile(at(f), 'utf8'));
// The version lives in package.json only: plugin.json has none, so Claude Code takes every push as an update.
const plugin = { ...await json('.claude-plugin/plugin.json'), version: (await json('server/package.json')).version };

// The tool list in the manifest is asked from the built server, so it cannot go stale.
const home = await mkdtemp(path.join(os.tmpdir(), 'mud-pack-')), client = new Client({ name: 'pack', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [at('server/dist/server.mjs')], env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH } }));
const tools = (await client.listTools()).tools.map(t => ({ name: t.name, description: t.title ?? t.name })); await client.close(); await rm(home, { recursive: true, force: true });

const manifest = {
  manifest_version: '0.3', name: 'mud-tools', display_name: 'MUD XR tools', version: plugin.version, description: 'Build, check and test 3D and VR worlds on the MUD XR platform.',
  long_description: 'Not made by or connected with MUD Foundation. The MUD window, pictures and test visits need Google Chrome or Microsoft Edge. You sign in to MUD yourself, in a window Claude opens. Saving, uploading and test links happen only when you ask.',
  author: { name: 'MUD plugin authors' }, license: plugin.license,
  server: { type: 'node', entry_point: 'server/dist/server.mjs', mcp_config: { command: 'node', args: ['${__dirname}/server/dist/server.mjs'], env: { MUD_OUTPUT_DIR: '${user_config.output_dir}', MUD_GUIDE: '1' } } },
  user_config: { output_dir: { type: 'directory', title: 'Folder for results', description: 'Where worlds, floors and pictures are written. Files to check should be in it too, or give their full path.', required: false, default: '${HOME}/Downloads/mud-tools' } },
  tools, compatibility: { platforms: ['darwin', 'win32'], runtimes: { node: '>=20' } },
};

async function walk(dir) { const out = []; for (const e of await readdir(at(dir), { withFileTypes: true })) { if (e.name === '.DS_Store') continue; const f = `${dir}/${e.name}`; out.push(...(e.isDirectory() ? await walk(f) : [f])); } return out; }
const names = ['LICENSE', ...await walk('server/dist'), ...await walk('server/vendor'), ...await walk('extension')].sort();
const files = [['manifest.json', Buffer.from(JSON.stringify(manifest, null, 2))], ...await Promise.all(names.map(async n => [n, await readFile(at(n))]))];

// A plain zip: one record per file, then the directory. Fixed dates, so the same files give the same bundle.
const parts = [], central = []; let offset = 0;
for (const [name, data] of files) {
  const n = Buffer.from(name), z = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE((0o100644 << 16) >>> 0, 38); c.writeUInt32LE(offset, 42);
  parts.push(h, n, z); central.push(c, n); offset += 30 + n.length + z.length;
}
const dir = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...parts, dir, end]), out = at(`out/mud-tools-${plugin.version}.mcpb`);
await mkdir(path.dirname(out), { recursive: true }); await writeFile(out, zip);
console.log(`${out}: ${files.length} files, ${tools.length} tools, ${(zip.length / 1048576).toFixed(1)} MB, sha256 ${createHash('sha256').update(zip).digest('hex').slice(0, 16)}`);
