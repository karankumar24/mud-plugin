import { line } from './say.mjs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { install } from './page.mjs';
import { driver } from './driver.mjs';
import { priv } from './links.mjs';
import { waysIn, wayText } from './floor.mjs';
import { hide } from './world.mjs';
import { toPolygon, union, segmentCrosses, distTo, worstJump, area, minus, inMulti, REACH } from './geometry.mjs';

export class VisitError extends Error {}
const own = h => HOSTS().includes(h) || /^[a-z0-9-]+\.verse\.mud\.foundation$/.test(h);
const HOSTS = () => ['verse.mud.foundation', ...(process.env.MUD_HOSTS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)];
export function worldUrl(input) {
  const s = input.trim(); if (/^[A-Za-z0-9]{5,12}$/.test(s)) return `https://${HOSTS()[0]}/${s}`;
  let u; try { u = new URL(s); } catch { throw new VisitError(`"${s.slice(0, 80)}" is not a world link. Use one like https://verse.mud.foundation/AbC1234, or only its last part.`); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !own(u.hostname)) throw new VisitError(`Only published worlds on ${HOSTS().join(', ')} can be visited. For a MUD site on its own address, set MUD_HOSTS to that host name and restart.`);
  const id = u.pathname.match(/^\/([A-Za-z0-9]{5,12})(?:\/[\w-]*)?\/?$/)?.[1];
  if (!id) throw new VisitError('That address is not a published world. Open the world and copy the link that ends in its short code.');
  return `https://${u.hostname}/${id}`;
}
/** Text from a page, safe to show: no keys, and web addresses without what follows ? or #. */
export const tidy = s => hide(String(s).slice(0, 2000)).replace(/(https?:\/\/)[^\s/?#@]*@/g, '$1').replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1').replace(/\b(authorization|cookie|password|passwd|secret|token|api[-_ ]?key)((?:\s+is)?\W{1,4})(?:(?:bearer|basic)\s+)?[^\s,;"'}]+/gi, '$1$2(hidden)').replace(/\b(bearer|basic)\s+(?!\(hidden\))[\w.~+/=-]{4,}/gi, '$1 (hidden)').replace(/\s+/g, ' ').slice(0, 200);
let busy = false;

const draws = async b => { const p = await b.newPage(); try { return await p.evaluate(() => !!document.createElement('canvas').getContext('webgl2')); } finally { await p.close(); } };
let soft = process.env.MUD_SOFTWARE_3D === '1'; // true once this computer's graphics card turned out not to draw WebGL: then the processor does it, slower
export async function launch() {
  let pw; try { pw = await driver(); } catch { throw new VisitError('A part of this plugin is missing (the browser driver, in server/vendor). Fix: install the plugin again from a complete download.'); }
  const args = () => [`--use-angle=${soft ? 'swiftshader' : process.platform === 'darwin' ? 'metal' : 'default'}`, '--enable-unsafe-swiftshader', '--mute-audio'], tries = [{ channel: 'chrome' }, { channel: 'msedge' }, {}]; let first;
  for (const t of tries) { try { const go = () => pw.chromium.launch({ ...t, headless: true, args: args() }); let b = await go(); if (!soft && !(await draws(b))) { soft = true; await b.close().catch(() => {}); b = await go(); } return b; } catch (e) { first ??= String(e?.message ?? e).split('\n')[0]; } }
  throw new VisitError(`No browser could be started, so there are no pictures and no test visit. Fix: install Google Chrome from https://www.google.com/chrome/ (or Microsoft Edge), then ask again; no restart is needed. The tools that do not draw work without it. If Chrome is already installed, update it. What Chrome said: ${tidy(first)}`);
}
/** The published floor as polygons, one list per separate piece. */
export const pieces = f => f.pieces.map(tris => { const polys = tris.map(t => [t.map(i => f.verts[i])]).filter(([r]) => Math.abs((r[1][0] - r[0][0]) * (r[2][1] - r[0][1]) - (r[1][1] - r[0][1]) * (r[2][0] - r[0][0])) > 1e-6); return union(polys); }).filter(m => m.length);
/** The same in a thread of its own, which can be stopped: a floor made to be hard could otherwise hold up everything. */
const HARD = 'The floor of this world is too complicated to check. Regenerate it in MUD, or make a simpler one with make_floor.', JOB = 'mud-floor-pieces';
export async function piecesOf(f, ms = 20000) {
  const count = f.pieces.reduce((n, p) => n + p.length, 0); if (count > 100000) throw new VisitError(HARD);
  const w = new Worker(new URL(import.meta.url), { workerData: { job: JOB, f }, resourceLimits: { maxOldGenerationSizeMb: 768 }, stdin: true }); let t;
  try {
    const parts = await new Promise((yes, no) => { t = setTimeout(() => no(new VisitError(HARD)), ms); w.once('message', yes); w.once('error', () => no(new VisitError(HARD))); w.once('exit', () => no(new VisitError(HARD))); });
    const edges = parts.flat(2).reduce((n, r) => n + r.length, 0); if (count * edges > 2e8) throw new VisitError(HARD); return parts; // the checks after this compare each triangle with each edge
  } finally { clearTimeout(t); await w.terminate(); }
}
if (!isMainThread && workerData?.job === JOB) parentPort.postMessage(pieces(workerData.f));
/** Starts and waypoints as the page told them. The page belongs to a stranger, so only the shape we know gets through. */
export const knownWays = l => (Array.isArray(l) ? l.slice(0, 2000).filter(w => Array.isArray(w?.at) && w.at.length === 2 && w.at.every(Number.isFinite)).map(w => ({ name: line(w.name, 60), kind: w.kind === 'start' ? 'start' : 'waypoint', at: w.at, snaps: !!w.snaps })) : null);
/** Places along an edge: at least four, and on long ones one about each metre, or a zone beside a big triangle would be missed. */
const along = (a, b, few) => { const n = few ? Math.max(4, Math.min(300, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1])))) : 4; return Array.from({ length: n }, (_, i) => i / n); };
/** Where to aim from a spot: just inside the nearest edge of the zone. The middle of an L or a U lies outside it. */
export function aimAt(p, zone) { let best = [0, 0], d = Infinity; for (const poly of zone) { const r = poly[0]; for (let i = 0; i + 1 < r.length; i++) { const [a, b] = [r[i], r[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz; if (!l) continue; const t = Math.max(0.05, Math.min(0.95, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)), q = [a[0] + t * dx, a[1] + t * dz], e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; const k = 0.05 / Math.sqrt(l); best = [[q[0] - dz * k, q[1] + dx * k], [q[0] + dz * k, q[1] - dx * k]].find(x => inMulti(x, zone)) ?? q; } } } return best; }
/** Spots on the floor nearest to a zone, spread round it, a little inside the floor's edge. */
export function attackSpots(f, zone, n, reach = 12) {
  const spots = [], len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), few = f.pieces.reduce((n, p) => n + p.reduce((m, t) => m + [0, 1, 2].reduce((k, i) => k + Math.max(4, len(f.verts[t[i]], f.verts[t[(i + 1) % 3]])), 0), 0), 0) < 60000;
  for (const tris of f.pieces) for (const t of tris) {
    const p = t.map(i => f.verts[i]), c = [0, 1].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3);
    for (let i = 0; i < 3; i++) for (const s of along(p[i], p[(i + 1) % 3], few)) { const e = [0, 1].map(k => p[i][k] * (1 - s) + p[(i + 1) % 3][k] * s), l = Math.hypot(c[0] - e[0], c[1] - e[1]) || 1, w = Math.min(0.5, 0.15 / l); const q = [0, 1].map(k => e[k] + (c[k] - e[k]) * w); spots.push({ q, d: distTo(q, zone) }); }
  }
  spots.sort((a, b) => a.d - b.d); const out = [];
  for (const gap of [2, 0.8]) for (const s of spots) { if (out.length >= n || s.d > reach) break; if (!out.some(o => Math.hypot(o.q[0] - s.q[0], o.q[1] - s.q[1]) < gap)) out.push(s); }
  return out;
}

/** The piece of floor nearest to a place; an empty one when nothing of the floor can be used. */
export const homeOf = (parts, at) => parts.reduce((b, p) => (distTo(at, p) < distTo(at, b ?? []) ? p : b), null) ?? parts[0] ?? [];
/** Whether a start or waypoint puts people in a closed zone. `ways` is null when the page did not tell. */
export const wayChecks = (ways, zones) => zones.map(z => { const name = `no start or waypoint puts people in "${z.name}"`; if (!ways) return [name, 'not tested', 'The starts and waypoints of this world could not be read from the page. Check the project file with make_floor and "world".']; const hits = waysIn(ways, z.zone); return [name, hits.length ? 'fail' : 'pass', hits.length ? wayText(hits, z.name) : undefined]; });

/** One visit at a time, with a hard end even if the page stops answering. */
export async function visit(args, opts = {}) {
  const ms = (args.seconds ?? 120) * 1000 + 20000; let timer;
  const over = new Promise((_, no) => { timer = setTimeout(() => no(new VisitError(`The visit ran past ${args.seconds ?? 120} seconds and was stopped. Raise "seconds" or ask for fewer checks.`)), ms); });
  const run = { browser: null }, work = go(args, opts, run); work.catch(() => {});
  try { return await Promise.race([work, over]); } finally { clearTimeout(timer); await Promise.race([run.browser?.close().catch(() => {}), new Promise(r => setTimeout(r, 5000).unref())]); }
}
async function go({ world, reach = [], never = [], floor: candidate, attacks = 6, visitors = 'any_size', shots = 1, seconds = 120, outDir }, { signal, progress = () => {} }, run) {
  const url = worldUrl(world); if (busy) throw new VisitError('Another visit is still running. Wait for it to finish, then try again.');
  busy = true; const t0 = Date.now(), left = () => seconds * 1000 - (Date.now() - t0); let browser;
  const checks = [], notes = [], files = [], add = (name, result, detail) => checks.push({ name, result, ...(detail ? { detail: line(detail, 1500) } : {}) });
  const guard = setTimeout(() => browser?.close().catch(() => {}), seconds * 1000 + 15000), stop = () => browser?.close().catch(() => {}); signal?.addEventListener('abort', stop);
  try {
    browser = run.browser = await launch(); if (signal?.aborted || left() < 0) throw new VisitError('The visit was stopped before it began.'); const ctx = await browser.newContext({ viewport: { width: 1100, height: 680 }, acceptDownloads: false, serviceWorkers: 'block' }); const page = await ctx.newPage();
    ctx.on('page', p => { if (p !== page) p.close().catch(() => {}); });
    await ctx.route('**/*', r => { const q = r.request(), u = new URL(q.url()); if (/^https?:$/.test(u.protocol) && priv(u.hostname)) return r.abort(); if (q.isNavigationRequest() && q.frame() === page.mainFrame() && !own(u.hostname)) return r.abort(); return r.continue(); });
    const lost = new Map(), others = new Map(), errors = new Map(), asset = u => /(^|\.)persistence\.mud\.foundation$/.test(new URL(u).hostname);
    page.on('response', r => { if (r.status() >= 400 && /^https?:/.test(r.url())) (asset(r.url()) ? lost : others).set(tidy(r.url()), `error ${r.status()}`); }); page.on('requestfailed', r => { const t = r.failure()?.errorText ?? ''; if (!/ABORTED|BLOCKED_BY_CLIENT/.test(t) && /^https?:/.test(r.url())) (asset(r.url()) ? lost : others).set(tidy(r.url()), t); });
    const err = s => { if (/microphone permission|Permissions policy violation|cloudflareinsights|google-analytics|googletagmanager/i.test(s)) return; /* seen in every world: this visitor has no microphone and MUD counts visits */ const t = tidy(s); if (errors.size < 50 || errors.has(t)) errors.set(t, (errors.get(t) ?? 0) + 1); }; page.on('pageerror', e => err(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) err(m.text()); });
    await progress(`Opening ${url}`);
    try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }); } catch { throw new VisitError(`${url} did not open. Check the link and that the world is published.`); }
    const entered = await enter(page, Math.max(15000, Math.min(90000, left() - 5000)));
    if (!entered.ok) {
      const file = await shot(page, outDir, 'could-not-enter'); if (file) files.push(file);
      throw new VisitError(`The world opened but a signed-out visitor could not get in. ${entered.why}${file ? ` See the picture: ${file}` : ''}`);
    }
    if (!(await page.waitForFunction(() => window.THREE && document.querySelector('a-scene').systems.nav?.pathfinder?.zones?.character, null, { timeout: 15000 }).then(() => true, () => false))) {
      const file = await shot(page, outDir, 'no-floor'); if (file) files.push(file);
      return { url, verdict: 'fail', tried_floor: false, spawn: [], floor: { pieces: 0, area_m2: 0, triangles: 0 }, checks: [{ name: 'the world has a walking floor', result: 'fail', detail: 'A visitor gets in, but there is no walking floor (nav mesh), so teleporting does nothing and nobody is kept in or out. Mark a model Walkable and press Regenerate on Nav_Mesh, or make one with make_floor, then publish again.' }], notes, errors: [], pictures: files, seconds: Math.round((Date.now() - t0) / 1000) };
    }
    const here = new URL(page.url()).hostname; if (!own(here)) throw new VisitError(`The link led away from MUD, to ${here}. The visit was stopped.`);
    await page.waitForTimeout(2500); await page.getByRole('button', { name: /^skip$/i }).first().click({ timeout: 2500 }).catch(() => {}); // the welcome tour would cover the pictures
    await page.evaluate(`(${install.toString()})()`); const V = (f, ...a) => page.evaluate(([f, a]) => window.__visit[f](...a), [f, a]);
    const spawn = await V('pos'); if (shots > 0) { const f = await shot(page, outDir, 'spawn'); if (f) files.push(f); }
    const load = await page.evaluate(() => { const r = document.querySelector('a-scene')?.renderer?.info; return r ? { calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures } : null; }).catch(() => null); if (load?.calls) notes.push(`From the start the browser draws ${Number(load.triangles)} triangles in ${Number(load.calls)} draw calls, with ${Number(load.textures)} textures loaded.`);
    if (candidate) { await V('tryFloor', candidate.verts, candidate.index); await V('put', spawn[0], spawn[2]); notes.push('A floor file was tried in this visitor\'s own view. The published world was not changed.'); }
    const f = await V('floor'), { parts, hard } = await piecesOf(f, Math.max(1000, left() / 2)).then(parts => ({ parts }), e => { if (e instanceof VisitError) return { parts: [], hard: e.message }; throw e; }), at = [spawn[0], spawn[2]], home = homeOf(parts, at);
    const zones = never.map((n, i) => ({ name: n.name, rule: n.rule ?? 'no_crossing', zone: union([toPolygon(n.shape, `never[${i}] "${n.name}"`)]) }));
    if (hard) add('the shape of the floor', 'not tested', hard); // the rest of the visit still tells a lot
    else if (!parts.length) add('the world has a walking floor', 'fail', 'Its floor has no usable surface. Regenerate it, or make one with make_floor.');
    if (parts.length) { const d = distTo(at, parts.flat()), caught = zones.find(k => inMulti(at, k.zone)); add('visitors arrive on the floor, outside every closed zone', caught || d > 0.6 ? 'fail' : 'pass', caught ? `They arrive inside "${caught.name}", at (${at}).` : d > 0.6 ? `They arrive at (${at}), ${d.toFixed(1)} m from the nearest floor. Move the spawn.` : undefined); }
    if (zones.length) for (const c of wayChecks(knownWays(await V('ways')), zones)) add(...c);
    for (const r of reach) {
      if (left() < 8000) { add(`walk to ${r.name}`, 'not tested', 'Ran out of time. Raise "seconds" or ask for fewer checks.'); continue; }
      const off = hard ? 0 : distTo(r.at, parts.flat()); if (off > 0.3) { add(`walk to ${r.name}`, 'fail', `(${r.at}) is not on the floor: the nearest floor is ${off.toFixed(1)} m away, so nobody can stand there.`); continue; }
      await progress(`Walking to ${r.name}`); await V('put', spawn[0], spawn[2]); const w = await V('walkTo', r.at[0], r.at[1], Math.min(45000, left() - 3000));
      add(`walk to ${r.name}`, w.arrived ? 'pass' : w.why === 'out of time' ? 'not tested' : 'fail', w.arrived ? undefined : `Stopped at (${w.at[0]}, ${w.at[2]}): ${w.why}.`);
      if (files.length <= shots && shots > 1) { const s = await shot(page, outDir, r.name); if (s) files.push(s); }
    }
    if (hard) for (const z of zones) add(`floor and teleports at "${z.name}"`, 'not tested', hard);
    const shaped = hard ? [] : zones; // without the floor's shape there is nothing to aim from
    for (const z of shaped) {
      if (z.rule === 'no_standing') { const on = parts.flat().some(p => area(minus([p], z.zone)) < area([p]) - 1e-4); add(`no floor inside "${z.name}"`, on ? 'fail' : 'pass', on ? 'There is floor inside it, so people can stand there.' : undefined); continue; }
      const jump = worstJump(parts.flat(), z.zone, REACH[visitors]);
      add(`floor shape keeps everyone out of and off "${z.name}"`, jump ? 'fail' : 'pass', jump ? `There is floor inside it, or a ${jump.length.toFixed(1)} m jump from (${jump.from}) to (${jump.to}) passes over it.` : undefined);
    }
    const hold = 1800; let control = null;
    if (shaped.length && attacks > 0) {
      await progress('Checking that teleporting works at all');
      // Somewhere in the open: a spot from which a level jump lands on floor.
      const open = [at, ...attackSpots(f, home, 40).map(s => s.q)];
      for (const o of open.slice(0, 5)) { for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const to = [o[0] + x * 6.8, o[1] + z * 6.8]; if (distTo(to, home) > 0 || zones.some(k => segmentCrosses(o, to, k.zone)) || left() < 10000) continue; await V('put', ...o); await V('face', x, z, 0); const j = await V('jump', hold); if (j.moved) { control = j; break; } } if (control) break; }
      // A small room has no 6.8 m in one line. There a jump that looks down lands nearer.
      // Looking down lands nearer: measured in MUD on 2 January 2027 at normal size.
      if (!control) for (const [pitch, far] of [[-0.3, 3.6], [-0.6, 2.05], [-0.8, 1.45]]) for (const o of open.slice(0, 6)) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const to = [o[0] + x * far, o[1] + z * far]; if (control || left() < 10000 || distTo(to, home) > 0 || zones.some(k => segmentCrosses(o, to, k.zone))) continue; await V('put', ...o); await V('face', x, z, pitch); const j = await V('jump', hold); if (j.moved) control = j; }
      if (!control) notes.push('No teleport in the open could be made to work, so the teleport attacks below prove nothing. Trust the floor shape check, and try by hand.');
    }
    for (const z of shaped) {
      if (!attacks) { add(`teleport attacks on "${z.name}"`, 'not tested', 'None were asked for.'); continue; } const spots = attackSpots(f, z.zone, Math.ceil(attacks / 2), REACH[visitors]); let tried = 0, large = 0, broke = null;
      const sizes = visitors === 'any_size' ? [1, 5] : [1];
      for (const s of spots) for (const [scale, pitch] of [[1, 0], sizes.at(-1) > 1 ? [5, -0.13] : [1, 0.25]]) {
        if (broke || tried >= attacks || left() < 6000) break; const c = aimAt(s.q, z.zone); await progress(`Attacking ${z.name}: try ${tried + 1}`); await V('put', ...s.q); await V('size', scale); await V('face', c[0] - s.q[0], c[1] - s.q[1], pitch); const j = await V('jump', hold); await V('size', 1); tried++; if (scale > 1) large++;
        if (j.moved && (z.rule === 'no_standing' ? inMulti([j.to[0], j.to[2]], z.zone) : segmentCrosses([j.from[0], j.from[2]], [j.to[0], j.to[2]], z.zone))) { broke = j; if (shots > 0) { const k = await shot(page, outDir, `broke ${z.name}`); if (k) files.push(k); } }
      }
      const say = `${tried} real teleports from the nearest spots${large ? `, ${large} of them enlarged 5 times` : ''}`;
      const planned = Math.min(attacks, spots.length * 2);
      if (!spots.length) { notes.push(`No floor lies within ${REACH[visitors]} m of "${z.name}", so there was nowhere to attack it from.`); continue; }
      add(`teleport attacks on "${z.name}"`, broke ? 'fail' : !control || tried < planned ? 'not tested' : 'pass', broke ? `A teleport from (${broke.from[0]}, ${broke.from[2]}) landed at (${broke.to[0]}, ${broke.to[2]}).` : tried < planned ? `Only ${tried} of ${planned} tries fitted in the time. Raise "seconds".` : say);
    }
    if (zones.length) { const big = await V('resize', '/grow'); await V('size', 1); notes.push(big > 1 ? `Visitors can enlarge themselves with /grow (reached ${big} times), which makes them jump further.` : 'The /grow command did not change this visitor\'s size.'); notes.push('Not tested: a headset. In VR someone can lean or physically step past the edge of any floor. Waypoints placed off the floor also ignore it.'); }
    const already = await V('flying'); if (!already) await V('press', 'g', 150); const flying = await V('flying'); if (flying) await V('press', 'g', 150);
    const may = (await V('rights'))?.fly; if (zones.length) add('a visitor cannot fly through walls', flying ? 'fail' : may === false ? 'pass' : 'not tested', flying ? 'Pressing G turns on flying, which goes through everything. Turn flying off in the world\'s permissions.' : undefined); else if (flying) notes.push('Visitors can fly (G), which goes through everything.');
    if (others.size) notes.push(`${others.size} other address${others.size === 1 ? '' : 'es'} did not answer properly, which may or may not matter: ${[...others].slice(0, 5).map(([u, w]) => `${u} (${w})`).join('; ')}.`);
    add('every file uploaded to MUD loads', lost.size ? 'fail' : 'pass', lost.size ? `${lost.size} did not: ${[...lost].slice(0, 5).map(([u, w]) => `${u} (${w})`).join('; ')}. Upload it again in MUD and set the new address.` : undefined);
    const problems = [...errors].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => (n > 1 ? `${t} (${n} times)` : t));
    const bad = checks.some(c => c.result === 'fail'), open = checks.some(c => c.result === 'not tested');
    return { url, verdict: bad ? 'fail' : open ? 'incomplete' : 'pass', tried_floor: !!candidate, spawn: [spawn[0], spawn[2]], floor: { pieces: parts.length, area_m2: +area(parts.flat()).toFixed(1), triangles: f.pieces.reduce((s, p) => s + p.length, 0) }, checks, notes, errors: problems, pictures: files, seconds: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    if (signal?.aborted) throw new VisitError('The visit was cancelled.');
    if (e instanceof VisitError) throw e;
    if (/closed|Target|crash/i.test(String(e.message))) throw new VisitError(`The browser closed early, most likely because the visit ran past ${seconds} seconds. Raise "seconds" or ask for fewer checks.`);
    throw e;
  } finally { clearTimeout(guard); signal?.removeEventListener('abort', stop); await browser?.close().catch(() => {}); busy = false; }
}
/** Gets past whatever windows a first-time guest meets, in any order. Refuses optional cookies, gives no name, camera or microphone. */
async function enter(page, ms) {
  const end = Date.now() + ms, button = re => page.getByRole('button', { name: re }).first(), pressed = new Map();
  while (Date.now() < end) {
    const here = new URL(page.url()).hostname; if (!own(here)) return { ok: false, why: `The link led away from MUD, to ${here}.` };
    if (await page.evaluate(() => !!document.querySelector('a-scene')?.is('entered')).catch(() => false)) return { ok: true };
    // A guest meets, in some order: cookies (Decline), Join Verse, a random avatar (Accept), then audio (Enter).
    // "Accept" is pressed only in the avatar window, never on the cookie window.
    const avatar = await button(/^change avatar$/i).isVisible().catch(() => false), cookies = await button(/^decline$/i).isVisible().catch(() => false);
    for (const re of [/^decline$/i, /^join verse$/i, ...(avatar && !cookies ? [/^accept$/i] : []), /^enter$/i]) {
      const b = button(re); if (!(await b.isVisible().catch(() => false)) || !(await b.isEnabled().catch(() => false)) || Date.now() - (pressed.get(re.source) ?? 0) < 4000) continue;
      await b.click({ timeout: 3000 }).then(() => pressed.set(re.source, Date.now()), () => {}); break;
    }
    await page.waitForTimeout(500);
  }
  const text = (await page.locator('body').innerText({ timeout: 3000 }).catch(() => '')).replace(/\s+/g, ' ');
  const why = /sign in to|log ?in to|invit|not allowed|permission/i.test(text) ? 'It seems to need a sign-in or an invitation.' : /full|capacity/i.test(text) ? 'It seems to be full.' : /loading/i.test(text) ? 'It was still loading when the time ran out. Raise "seconds".' : pressed.size ? 'It stopped on a window this tool does not know; MUD may have changed its page.' : 'No Join button appeared.';
  return { ok: false, why };
}
async function shot(page, dir, label) {
  if (!dir) return null; try { await mkdir(dir, { recursive: true }); const f = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${label.replace(/[^\w-]+/g, '-').slice(0, 40)}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 15000 }); return f; } catch { return null; }
}
