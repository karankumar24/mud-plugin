// Draws a MUD project file in a hidden local browser, so Claude can look before the person imports it. Nothing goes over the network.
import { mkdir, open, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { inspectGlb } from './glb.mjs';
import { inGroup } from './things.mjs';

export class PreviewError extends Error {}
export const LIMITS = { objects: 5000, texts: 500, fileMB: 128, totalMB: 256, triangles: 3e6, seconds: 60 };
const MB = 1048576, HOME = 'http://preview.invalid/', part = (e, n) => e.components.find(c => c.name === n)?.props, IMG = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
let busy = false;

/** What is drawn, without what is not needed: no keys, scripts or addresses ever reach the page. */
function strip(doc) { const keep = new Set(['code', 'apiKey', 'src', 'href', 'navMeshSrc', 'attribution']); return { root: doc.root, entities: Object.fromEntries(Object.entries(doc.entities).map(([id, e]) => [id, { name: e.name, parent: e.parent, components: e.components.map(c => ({ name: c.name, props: c.props && typeof c.props === 'object' ? Object.fromEntries(Object.entries(c.props).filter(([k]) => !keep.has(k))) : c.props })) }])) }; }

/** files: { "object name or its web address": "local file" }. Local paths must already have been checked by the caller. */
export async function preview(doc, { files = {}, views = ['spawn', 'above', 'camera'], cut, size = [960, 600], outDir, label = 'preview', launch, script, signal }) {
  if (busy) throw new PreviewError('Another preview is still running. Try again when it is done.');
  const E = Object.entries(doc.entities), texts = E.filter(([, e]) => part(e, 'text')).length; if (E.length > LIMITS.objects || texts > LIMITS.texts) throw new PreviewError(`This world has ${E.length} objects and ${texts} texts. The preview stops at ${LIMITS.objects} and ${LIMITS.texts}.`);
  files = { ...files }; const many = new Map(); for (const k of Object.keys(files)) if (!E.some(([, e]) => e.name === k && (part(e, 'gltf-model') || part(e, 'spawner') || part(e, 'image')))) { const l = inGroup(doc, k); if (l.length === 1 && !Object.hasOwn(files, l[0])) { files[l[0]] = files[k]; delete files[k]; } else if (l.length > 1) many.set(k, l); }
  busy = true; const t0 = Date.now(), served = new Map(), give = {}, used = new Set(), notes = []; let browser, timer, total = 0, tris = 0; const stop = () => browser?.close().catch(() => {});
  try {
    for (const [id, e] of E) {
      const model = part(e, 'gltf-model') ?? part(e, 'spawner'), p = model ?? part(e, 'image'); if (!p) continue;
      const key = [e.name, p.src].find(k => typeof k === 'string' && Object.hasOwn(files, k)) ?? null; if (!key) { give[id] = { why: p.src ? 'web file, not fetched' : 'no file yet' }; continue; }
      used.add(key); const f = files[key], ext = path.extname(f).toLowerCase(), no = why => { give[id] = { why }; notes.push(`${e.name}: ${why} (${path.basename(f)}).`); };
      if (model ? ext !== '.glb' : !IMG[ext]) { no(model ? 'not a .glb file' : 'not a png, jpg or webp picture'); continue; }
      try {
        let s = [...served.values()].find(x => x.f === f); if (!s) { const n = (await stat(f)).size; if (n > LIMITS.fileMB * MB || total + n > LIMITS.totalMB * MB) { no('too big for the preview'); continue; } s = { f, url: `file/${served.size}`, type: model ? 'model/gltf-binary' : IMG[ext], tris: model ? (await inspectGlb(f)).triangles ?? 0 : 0 }; total += n; served.set(s.url, s); }
        if (tris + s.tris > LIMITS.triangles) { no('too many triangles for the preview'); continue; } tris += s.tris; give[id] = { url: HOME + s.url };
      } catch (x) { no(x?.code === 'ENOENT' ? 'file not found' : 'could not be read'); }
    }
    for (const k of Object.keys(files)) if (!used.has(k)) notes.push(many.has(k) ? `"${k}" holds ${many.get(k).length} pictures or models, so that file was not used. Name the one it belongs to: ${many.get(k).slice(0, 8).map(n => `"${n}"`).join(', ')}${many.get(k).length > 8 ? ', ...' : ''}.` : `No model or image is called "${k}", so that file was not used.`);
    const code = await readFile(script), late = new Promise((_, no) => { timer = setTimeout(() => { no(new PreviewError(`The preview took over ${LIMITS.seconds} seconds and was stopped. Ask for fewer views or smaller files.`)); stop(); }, LIMITS.seconds * 1000); });
    signal?.addEventListener('abort', stop); browser = await launch(); if (signal?.aborted) throw new PreviewError('The preview was cancelled.');
    const draw = (async () => {
      const ctx = await browser.newContext({ viewport: { width: 400, height: 300 }, acceptDownloads: false, serviceWorkers: 'block' }), refused = new Set();
      await ctx.route('**/*', async r => { const u = r.request().url(); if (u === HOME) return r.fulfill({ contentType: 'text/html', headers: { 'content-security-policy': `default-src 'none'; script-src ${HOME}page.js; connect-src ${HOME} blob: data:; img-src ${HOME} blob: data:` }, body: '<!doctype html><meta charset=utf-8><script src=page.js></script>' }); if (u === `${HOME}page.js`) return r.fulfill({ contentType: 'text/javascript', body: code }); const s = u.startsWith(HOME) && served.get(u.slice(HOME.length)); if (s) return r.fulfill({ contentType: s.type, body: await readFile(s.f) }); refused.add(u); return r.abort(); });
      const page = await ctx.newPage(); await page.goto(HOME);
      if (!(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')))) throw new PreviewError('This computer\'s browser cannot draw 3D (no WebGL), so there is no preview. The project file is fine; look at it in XR Creator Studio.');
      const r = await page.evaluate(j => window.preview(j), { doc: strip(doc), files: give, views, cut, size }); if (refused.size) notes.push(`${refused.size} request(s) from inside the files were refused.`); return r;
    })(); draw.catch(() => {});
    const r = await Promise.race([draw, late]), pictures = [];
    if (outDir) await mkdir(outDir, { recursive: true });
    for (const [i, p] of r.pictures.entries()) { let file = null; if (outDir) { file = path.join(outDir, `${label}-${new Date(t0).toISOString().replace(/[:.]/g, '-')}-${i + 1}-${p.name}.png`); const h = await open(file, 'wx'); try { await h.writeFile(Buffer.from(p.png, 'base64')); } finally { await h.close(); } } pictures.push({ view: p.name, file, data: p.png, draws: p.draws, triangles: p.triangles }); }
    return { pictures, placeholders: r.placeholders, not_drawn: r.not_drawn, approximate: r.approximate, warnings: [...r.warnings, ...(tris > 50000 ? [`The models have ${tris.toLocaleString('en')} triangles together. MUD suggests at most 50,000 in a whole scene for phones. It draws here, but may stutter or not load there. Fewer or simpler models help; inspect_model shows which parts are heavy.`] : [])], notes, gpu: r.gpu, seconds: +((Date.now() - t0) / 1000).toFixed(1) };
  } catch (x) { if (signal?.aborted) throw new PreviewError('The preview was cancelled.'); if (x instanceof PreviewError) throw x; if (/closed|crash/i.test(String(x?.message))) throw new PreviewError('The browser stopped while drawing. The world may be too heavy; give fewer or smaller files.'); throw x; }
  finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); await browser?.close().catch(() => {}); busy = false; }
}
