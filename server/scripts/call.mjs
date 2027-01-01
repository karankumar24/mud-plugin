// Call one tool of the built server from the command line: node scripts/call.mjs visit_world args.json
import { readFile } from 'node:fs/promises'; import { Client } from '@modelcontextprotocol/client'; import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'; import { fileURLToPath } from 'node:url';
const c = new Client({ name: 'cli', version: '1' }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../dist/server.mjs', import.meta.url))], env: process.env, stderr: 'inherit' }));
const r = await c.callTool({ name: process.argv[2], arguments: JSON.parse(await readFile(process.argv[3])) }, { timeout: 300000 }); console.log(r.content.map(x => x.text).join('\n')); await c.close(); process.exit(r.isError ? 1 : 0);
