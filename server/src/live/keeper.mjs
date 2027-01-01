// Holds the MUD window in a program of its own, so that the window and unsaved work stay when a Claude session ends. Sessions talk to it through a private socket.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { LiveError } from './link.mjs';

export const SPEAKS = 2, HOME = path.join(os.homedir(), '.mud-tools');
/** A socket file in the owner's own folder; on Windows a named pipe. Long paths do not fit a socket, so they get a short name in the temporary folder. */
export function address(dir) { const h = createHash('sha256').update(path.resolve(dir)).digest('hex').slice(0, 16); if (process.platform === 'win32') return `\\\\.\\pipe\\mud-tools-${h}`; const f = path.join(dir, 'window.sock'); return Buffer.byteLength(f) < 100 ? f : path.join(os.tmpdir(), `mud-${h}.sock`); }
/** Each side shows that it knows the key without ever sending it, so a stranger who took the address first learns nothing and is not believed. */
export const proof = (key, side, a, b) => createHmac('sha256', String(key)).update(`${side}|${a}|${b}`).digest('hex'), equal = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
/** Calls "heard" for each line of JSON. A line over 200 MB ends the talk. */
export function lines(sock, heard) { let parts = [], size = 0; sock.on('data', b => { for (let i; (i = b.indexOf(10)) >= 0; b = b.subarray(i + 1)) { parts.push(b.subarray(0, i)); const t = Buffer.concat(parts).toString('utf8'); parts = []; size = 0; let m; try { m = JSON.parse(t); } catch { sock.destroy(); return; } heard(m); } if (b.length) { parts.push(b); size += b.length; if (size > 2e8) sock.destroy(); } }); }

/** One session has the window at a time. It is free for another when that session ends, or has been quiet for ten minutes. */
export async function serve(win, { dir = HOME, quiet = 600000, idle = 60000, end = () => process.exit(0) } = {}) {
  const at = address(dir), file = path.join(dir, 'window.json'), key = randomBytes(32).toString('hex'), all = new Map(); let holder = null, timer;
  await mkdir(dir, { recursive: true, mode: 0o700 }); const server = createServer(sock => {
    sock.on('error', () => {}); let me = null, theirs = null; const mine = randomBytes(16).toString('hex'), late = setTimeout(() => sock.destroy(), 5000), say = m => { if (!sock.destroyed) sock.write(`${JSON.stringify(m)}\n`); };
    sock.on('close', () => { clearTimeout(late); all.delete(sock); if (holder === me) holder = null; rest(); });
    lines(sock, async m => {
      if (!me) { if (!theirs) { if (!/^[0-9a-f]{32}$/.test(m?.nonce)) return sock.destroy(); theirs = m.nonce; return say({ speaks: SPEAKS, nonce: mine, proof: proof(key, 'window', theirs, mine) }); } if (!equal(m?.proof, proof(key, 'session', theirs, mine))) return sock.destroy(); clearTimeout(late); me = { name: String(m.name ?? 'Claude').slice(0, 60), busy: 0, heard: 0 }; all.set(sock, say); rest(); return say({ welcome: true }); }
      try {
        if (m.do !== 'state') { if (holder && holder !== me && (holder.busy || Date.now() - holder.heard < quiet)) throw new LiveError(`Another Claude session, "${holder.name}", is working in the MUD window. Two at once would mix up their changes. End that session, or wait until it has been quiet for ten minutes.`); holder = me; me.heard = Date.now(); me.busy++; }
        try { const r = m.do === 'state' ? await win.state() : m.do === 'show' ? await win.show(m.link) : m.do === 'picture' ? await win.picture() : m.do === 'ask' ? await win.ask(m.op, m.args, m.ms) : null; say({ id: m.id, ok: r ?? null }); } finally { if (m.do !== 'state') { me.busy--; me.heard = Date.now(); } }
      } catch (e) { say({ id: m.id, error: e instanceof LiveError ? e.message : `Unexpected problem with the MUD window: ${String(e?.message ?? e).slice(0, 300)}` }); } finally { rest(); }
    });
  });
  const stop = async () => { clearTimeout(timer); server.close(); for (const s of all.keys()) s.end(); await rm(file, { force: true }).catch(() => {}); setTimeout(end, 300); }, rest = () => { clearTimeout(timer); if (!win.open && ![...all].length) timer = setTimeout(() => { if (!win.open && !all.size) stop(); }, idle); };
  win.onclose = e => { for (const say of all.values()) say({ closed: e }); stop(); }; // the person closed it
  if (await new Promise(yes => { const c = connect(at); c.on('connect', () => { c.destroy(); yes(true); }); c.on('error', () => yes(false)); })) throw new LiveError('The MUD window is already held by another program.');
  const listen = () => new Promise((yes, no) => { server.once('error', no); server.listen(at, () => { server.off('error', no); yes(); }); }); if (process.platform !== 'win32') await rm(at, { force: true }); await listen(); server.on('error', () => {}); if (process.platform !== 'win32') await chmod(at, 0o600);
  const tmp = `${file}.${process.pid}`; await writeFile(tmp, JSON.stringify({ about: 'How Claude sessions on this computer reach the open MUD window. Made new each time.', key }), { mode: 0o600 }); await rename(tmp, file); rest(); return { stop, server };
}
