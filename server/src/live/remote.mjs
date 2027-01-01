// A Claude session's end of the MUD window. It finds the program that holds the window, or starts it.
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import { connect } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LiveError } from './link.mjs';
import { address, equal, HOME, lines, proof, serve, SPEAKS } from './keeper.mjs';
import { Window } from './window.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms)), script = fileURLToPath(new URL('./window-main.mjs', import.meta.url)); // beside this file in src, and beside server.mjs when built
export class Remote {
  #sock = null; #joining = null; #wait = new Map(); gone = null; inside = false;
  constructor({ name = 'Claude', dir = HOME, program = script, wait = 15000 } = {}) { Object.assign(this, { name, dir, program, patience: wait }); }

  #join() { return this.#sock ? Promise.resolve(true) : (this.#joining ??= this.#connect().finally(() => { this.#joining = null; })); }
  async #connect() {
    let key; try { key = JSON.parse(await readFile(path.join(this.dir, 'window.json'), 'utf8')).key; } catch { return false; }
    return new Promise((yes, no) => {
      const nonce = randomBytes(16).toString('hex'); let known = false; const s = connect(address(this.dir)), t = setTimeout(() => { s.destroy(); yes(false); }, 4000); s.unref(); s.on('error', () => {});
      s.on('close', () => { clearTimeout(t); yes(false); if (this.#sock !== s) return; this.#sock = null; for (const w of this.#wait.values()) w.fail(new LiveError('The MUD window was closed while this was running. What was not saved is lost. Use editor_status with "open": true.')); this.#wait.clear(); });
      s.on('connect', () => s.write(`${JSON.stringify({ nonce })}\n`));
      lines(s, m => {
        if (!known) { if (m?.speaks && m.speaks !== SPEAKS) { clearTimeout(t); s.destroy(); return no(new LiveError('The MUD window was opened by another version of this plugin. Save there, close the window, and try again.')); } if (!m?.speaks || !equal(m.proof, proof(key, 'window', nonce, m.nonce))) return s.destroy(); known = true; s.write(`${JSON.stringify({ proof: proof(key, 'session', nonce, m.nonce), name: this.name })}\n`); return; }
        if (m.welcome) { clearTimeout(t); this.#sock = s; return yes(true); }
        if (m.closed) { this.gone = m.closed; return; } const w = this.#wait.get(m.id); if (!w) return; this.#wait.delete(m.id); if (typeof m.error === 'string') w.fail(new LiveError(m.error)); else w.done(m.ok);
      });
    });
  }
  /** Starts the program that holds the window. Two sessions at the same moment start it only once. */
  async #start() {
    await mkdir(this.dir, { recursive: true, mode: 0o700 }); const lock = path.join(this.dir, 'window.lock'), end = Date.now() + this.patience; let mine = false, failed = false;
    try {
      while (Date.now() < end) {
        if (await this.#join()) return;
        if (!mine) { const old = await stat(lock).catch(() => null); if (old && Date.now() - old.mtimeMs > 20000) await rm(lock, { force: true }); mine = await open(lock, 'wx', 0o600).then(h => h.close().then(() => true), () => false); if (mine && !(await this.#join())) { const c = spawn(process.execPath, [this.program], { detached: true, stdio: 'ignore', windowsHide: true, cwd: this.dir, env: { ...process.env, ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}) } }); c.on('error', () => { failed = true; }); c.on('exit', (n, signal) => { if (n || signal) failed = true; }); c.unref(); } }
        if (failed && mine) { failed = false; await this.#inside(); }
        await sleep(150);
      }
    } finally { if (mine) await rm(lock, { force: true }); }
    throw new LiveError('The program that holds the MUD window did not start. If a MUD window is open already, save there and close it. Then try again. If it keeps failing, restart the computer, or use the add-on: editor_status with "setup": true.');
  }
  /** Some apps do not let a program of its own start. Then the window lives in this one, and closes when Claude does. */
  async #inside() {
    if (this.inside || await this.#join()) return; const w = this.window?.() ?? new Window();
    try { this.keeper = await serve(w, { dir: this.dir, end: () => { this.inside = false; } }); this.keeper.server.unref(); this.inside = true; if (!this.window) process.stdin.once('end', () => w.close()); /* Claude has ended: the window closes as if by hand, and the browser asks about unsaved work */ } catch { /* somebody else holds it by now, and the next round finds it */ }
  }
  #send(m, ms) { return new Promise((done, fail) => { const id = randomUUID(), t = setTimeout(() => { this.#wait.delete(id); fail(new LiveError('The MUD window does not answer. MUD may be asking something there. Look at it, and try again.')); }, ms), end = f => v => { clearTimeout(t); f(v); }; this.#wait.set(id, { done: end(done), fail: end(fail) }); this.#sock.write(`${JSON.stringify({ ...m, id })}\n`); }); }
  /** What happened since the last time, told once: the window was closed. */
  #told() { const g = this.gone; this.gone = null; return g; }

  async there() { return this.#join(); }
  async state() { const gone = this.#told(); return (await this.#join()) ? { ...await this.#send({ do: 'state' }, 15000), gone } : { open: false, where: 'closed', news: [], gone }; }
  async show(link) { const gone = this.#told(); if (!(await this.#join())) await this.#start(); const s = await this.#send({ do: 'show', link }, 130000); return { ...s, gone, news: [...(s.news ?? []), ...(this.inside ? ['On this computer the MUD window closes when Claude is closed. Tell the person to save in MUD before they quit Claude.'] : [])] }; }
  async ask(op, args = {}, ms = 30000) { if (!(await this.#join())) throw new LiveError(`The MUD window is closed.${this.#told()?.unsaved ? ' It had unsaved changes when Claude last looked; what was not saved is lost.' : ''} Use editor_status with "open": true.`); return this.#send({ do: 'ask', op, args, ms }, ms + 60000); }
  async picture() { return (await this.#join()) ? this.#send({ do: 'picture' }, 20000).catch(() => null) : null; }
  close() { this.#sock?.destroy(); }
}
