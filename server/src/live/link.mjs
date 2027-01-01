// The local end of the editor link: a WebSocket on this computer only, for our own browser extension and nothing else.
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { WorldError } from '../world.mjs';

export class LiveError extends WorldError {}
/** Ten fixed ports, one per Claude session. Below the range that systems hand out by themselves, and not in the public list of known ports. */
export const PORTS = Array.from({ length: 10 }, (_, i) => 28460 + i);
/** The extension's fixed id, which follows from the "key" in its manifest. */
export const EXTENSION = 'apeddcpjapnjaagbeifpommkkocdjfnc';
export const VERSION = 1;
const MAX = 32 * 1048576, LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', hmac = (secret, ...p) => createHmac('sha256', secret).update(p.join('|')).digest('hex'), same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export class Link {
  #server; #wss; #opening; #queue = Promise.resolve(); #wrong = 0; #guests = 0; #beat;
  port = null; tab = null; lost = 0; pending = null; session = randomUUID(); code = '';
  constructor({ name = 'Claude', ports = PORTS, dir = path.join(os.homedir(), '.mud-tools'), ids = [EXTENSION, ...(process.env.MUD_EXTENSION_ID ?? '').split(',').map(s => s.trim()).filter(s => /^[a-p]{32}$/.test(s))], grace = 25000, beat = 20000, greet = 5000 } = {}) { Object.assign(this, { name: String(name).slice(0, 60), ports, file: path.join(dir, 'pairing.json'), origins: new Set(ids.map(i => `chrome-extension://${i}`)), grace, beat, greet }); }

  /** Opens the port the first time an editor tool is used, so that a session without MUD opens nothing. */
  open() { return this.#opening ??= this.#listen().catch(e => { this.#opening = null; throw e; }); }
  async #listen() {
    this.#wss = new WebSocketServer({ noServer: true, maxPayload: MAX, perMessageDeflate: false });
    for (const [i, port] of this.ports.entries()) {
      const s = createServer((q, r) => { r.writeHead(404); r.end(); }); s.on('upgrade', (q, sock, head) => this.#upgrade(q, sock, head)); s.headersTimeout = 5000;
      const ok = await new Promise((yes, no) => { s.once('error', e => (e.code === 'EADDRINUSE' || e.code === 'EACCES' ? yes(false) : no(e))); s.listen({ port, host: '127.0.0.1', exclusive: true }, () => yes(true)); });
      if (ok) { s.on('error', () => {}); s.unref(); this.#server = s; this.port = s.address().port; this.digit = i; this.#newCode(); this.#beat = setInterval(() => this.#tick(), this.beat); this.#beat.unref(); return; }
    }
    throw new LiveError('All ten places for Claude sessions that control an editor are taken. Close another Claude session and try again.');
  }
  #newCode() { this.#wrong = 0; this.code = `${this.digit}-${Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`; }
  async #secret(make) {
    const read = async () => { try { const s = JSON.parse(await readFile(this.file, 'utf8')).secret; return /^[0-9a-f]{64}$/.test(s) ? s : null; } catch { return null; } }, now = await read(); if (now || !make) return now;
    await mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 }); const tmp = `${this.file}.${process.pid}`; await writeFile(tmp, JSON.stringify({ about: 'Lets the MUD Editor Link extension reconnect without a code. Delete this file to forget every browser.', secret: randomBytes(32).toString('hex') }), { mode: 0o600 }); await rename(tmp, this.file); return read();
  }
  paired() { return this.#secret(false).then(Boolean); }

  #upgrade(req, sock, head) {
    sock.on('error', () => {}); const ok = req.url === '/mud' && this.origins.has(req.headers.origin) && req.headers.host === `127.0.0.1:${this.port}` && this.#guests < 8;
    if (!ok) { sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; } sock.unref(); this.#wss.handleUpgrade(req, sock, head, ws => this.#greet(ws));
  }
  /** Both sides prove who they are before anything else is said. */
  #greet(ws) {
    this.#guests++; let step = 0, mine = randomBytes(16).toString('hex'), theirs = ''; const bye = (code, why) => { try { ws.close(code, why); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); }, late = setTimeout(() => bye(4003, 'too slow'), this.greet); late.unref(); let open = true; const done = () => { if (open) { open = false; this.#guests--; clearTimeout(late); } };
    ws.on('error', () => {}); ws.on('close', done); let chain = Promise.resolve(); ws.on('message', raw => { if (step < 3) chain = chain.then(() => hello(raw)).catch(() => bye(4003, 'not understood')); else this.#heard(ws, raw); });
    const hello = async raw => {
      if (raw.length > 4096 || ws.readyState !== 1) return bye(4003, 'not understood'); const m = JSON.parse(raw);
      if (step === 0) { if (m.v !== VERSION) return bye(4004, 'version'); if (!/^[0-9a-f]{32}$/.test(m.nonce)) return bye(4003, 'not understood'); theirs = m.nonce; const s = await this.#secret(false); step = 1; return ws.send(JSON.stringify({ v: VERSION, nonce: mine, proof: s ? hmac(s, 'server', this.port, theirs, mine) : null })); }
      if (step === 1) {
        let gift; if (typeof m.code === 'string') { const good = same(m.code, this.code.replace('-', '')); if (!good) { if (++this.#wrong >= 5) this.#newCode(); return bye(4003, 'wrong code'); } this.#newCode(); gift = await this.#secret(true); } else { const s = await this.#secret(false); if (!s || !same(m.proof, hmac(s, 'page', this.port, theirs, mine))) return bye(4003, 'not paired'); }
        step = 2; return ws.send(JSON.stringify({ ready: true, session: this.session, name: this.name, busy: !!this.tab, secret: gift }));
      }
      if (!m.attach || typeof m.attach.link !== 'string') return bye(4003, 'not understood'); step = 3; done(); this.#attach(ws, m.attach);
    };
  }
  #attach(ws, { link, version }) {
    const old = this.tab; this.tab = { ws, link: link.slice(0, 64), version: String(version ?? '').slice(0, 20), heard: Date.now() }; this.lost = 0; if (old) { old.ws.close(4001, 'another tab'); if (old.link !== this.tab.link) this.#drop('The person connected another tab while this was running. Look at the world again before going on.'); }
    ws.on('close', () => { if (this.tab?.ws !== ws) return; this.was = this.tab.link; this.tab = null; this.lost = Date.now(); if (this.pending) this.pending.grace = setTimeout(() => this.#drop('The connection to the editor was lost while this was running. It may or may not have been done: read the world again before going on.'), this.grace); });
    ws.send(JSON.stringify({ attached: true })); const p = this.pending; if (p) { clearTimeout(p.grace); if (p.link === this.tab.link) ws.send(JSON.stringify({ id: p.id, do: p.op, args: { ...p.full, again: true } })); // the page does it only if it knows that it was not done yet
      else this.#drop('The person connected another tab while this was running. Look at the world again before going on.'); } this.waiting?.();
  }
  #drop(why) { const p = this.pending; if (!p) return; this.pending = null; clearTimeout(p.timer); clearTimeout(p.grace); p.fail(new LiveError(why)); }
  #heard(ws, raw) {
    if (this.tab?.ws !== ws) return; this.tab.heard = Date.now(); let m; try { m = JSON.parse(raw); } catch { return; } const p = this.pending; if (!p || m.id !== p.id) return;
    this.pending = null; clearTimeout(p.timer); clearTimeout(p.grace); if (typeof m.error === 'string') p.fail(new LiveError(m.error.slice(0, 3000))); else p.done(m.ok);
  }
  #tick() { const t = this.tab; if (!t) return; if (Date.now() - t.heard > this.beat * 2.5) t.ws.terminate(); else t.ws.send('{"beat":1}'); }

  /** One request at a time. A short break is waited out, and the same request is never done twice. */
  ask(op, args = {}, ms = 30000) { const go = this.#queue.then(() => this.#ask(op, args, ms)); this.#queue = go.catch(() => {}); return go; }
  async #ask(op, args, ms) {
    await this.open(); if (!this.tab && this.lost && Date.now() - this.lost < this.grace) await new Promise(r => { const t = setTimeout(r, this.grace - (Date.now() - this.lost)); this.waiting = () => { clearTimeout(t); r(); }; }); this.waiting = null;
    if (!this.tab) throw new LiveError('No MUD editor is connected. Use editor_status: it says how to connect one.'); const id = randomUUID(), full = { ...args, job: id, sent: Date.now() }, text = JSON.stringify({ id, do: op, args: full }); if (Buffer.byteLength(text) > MAX) throw new LiveError('This change is too large to send to the editor in one go.');
    return new Promise((done, fail) => { const timer = setTimeout(() => this.#drop(`The editor did not answer in ${Math.round(ms / 1000)} seconds. Bring its tab to the front, and read the world again before going on.`), ms); this.pending = { id, op, full, link: this.tab.link, done, fail, timer }; this.tab.ws.send(text); });
  }
  close() { clearInterval(this.#beat); this.#drop('The Claude session ended.'); this.tab?.ws.close(4000, 'session ended'); for (const c of this.#wss?.clients ?? []) c.close(4000, 'session ended'); this.#server?.close(); this.#server?.closeAllConnections?.(); }
}
