// Reads solid things out of .glb models: everything a standing person would bump into, seen from above.
// Works on a fine grid, so any number of triangles, joined meshes and overlaps are fine. Errs on the side of too solid.
import { readFile } from 'node:fs/promises';
import { readGlb } from './glb.mjs';
import * as pc from './clip.mjs';
import { inMulti } from './geometry.mjs';

export class WallsError extends Error {}
const TYPES = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] };
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const local = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1]; };

const MOST = 2e7; // a small file can use one big shape thousands of times
/** Calls back with the three world corners of every triangle. */
export async function eachTriangle(file, ignore, fn, each = () => {}) {
  const b = await readFile(file); let d, bin;
  try { ({ doc: d, bin } = readGlb(b)); if (!d.nodes) throw new Error('It holds no objects.'); } catch (e) { throw new WallsError(`${file} cannot be read as a .glb file. ${e.message}`); }
  const packed = (d.extensionsRequired ?? []).filter(e => /draco|meshopt|quantiz/i.test(e)); if (packed.some(e => !/quantiz/i.test(e))) throw new WallsError(`${file} is compressed (${packed.join(', ')}), so its walls cannot be read. Export it once without compression for this step.`);
  if ((d.buffers ?? []).some(x => x.uri)) throw new WallsError(`${file} keeps its shapes in another file. Export one self-contained .glb.`);
  const cannot = (name, what) => { throw new WallsError(`"${name}" in ${file} ${what}, so its solid shape cannot be read. Apply or bake it in Blender, or put its name in ignore_objects and list it as an obstacle.`); };
  const read = i => { const a = d.accessors[i], v = d.bufferViews[a.bufferView], [w, f, max] = TYPES[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], s = v.byteStride ?? w * n, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return { n: a.count, at: (k, c = 0) => { const r = bin[f](o + k * s + c * w); return a.normalized ? r / max : r; } }; };
  const names = new Set(), met = new Set(); let count = 0, asked = 0;
  const walk = (i, m, skip, depth) => {
    const n = d.nodes?.[i]; if (!n || met.has(i)) return; if (depth > 2000) throw new WallsError(`${file} nests objects too deeply. Export it again with fewer parents.`); met.add(i); const w = mul(m, local(n)), name = String(n.name ?? d.meshes?.[n.mesh]?.name ?? ''), off = skip || ignore.some(t => name.toLowerCase().includes(t.toLowerCase()));
    if (off && !skip) names.add(name);
    if (!off && n.mesh !== undefined) { if (n.extensions?.EXT_mesh_gpu_instancing) cannot(name, 'is copied by instancing'); if (n.skin !== undefined) cannot(name, 'is bent by a skeleton'); if ((n.weights ?? d.meshes[n.mesh].weights ?? []).some(Boolean)) cannot(name, 'is changed by shape keys'); }
    if (!off && n.mesh !== undefined) for (const p of d.meshes[n.mesh].primitives) {
      const mode = p.mode ?? 4; if (mode < 4 || p.attributes?.POSITION === undefined) continue; if (d.accessors[p.attributes.POSITION].sparse || d.accessors[p.indices]?.sparse) cannot(name, 'uses sparse data');
      const pos = read(p.attributes.POSITION), idx = p.indices === undefined ? null : read(p.indices), total = idx ? idx.n : pos.n; if ((asked += mode === 4 ? total / 3 : total) > MOST) throw new WallsError(`${file} draws over ${MOST / 1e6} million triangles, which is too many to read walls from. Export a simpler copy for this step.`);
      const V = k => { const j = idx ? idx.at(k) : k, x = pos.at(j, 0), y = pos.at(j, 1), z = pos.at(j, 2); return [w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]]; };
      for (let k = 0; k + 2 < total; k += mode === 4 ? 3 : 1) { fn(V(mode === 6 ? 0 : k), V(k + 1), V(k + 2)); count++; }
    }
    if (!off && n.mesh !== undefined) each(w);
    for (const c of n.children ?? []) walk(c, w, off, depth + 1);
  };
  const inner = new Set(d.nodes.flatMap(n => n.children ?? [])); for (const r of d.scenes?.[d.scene ?? 0]?.nodes ?? d.nodes.map((_, i) => i).filter(i => !inner.has(i))) walk(r, I, false, 0);
  return { triangles: count, ignored: [...names] };
}
/** The closed pieces of one object, put together by where their corners are. A piece with an open edge has no inside, so it is left out. */
function closedParts(tris) {
  const ids = new Map(), id = p => { const k = p.map(v => Math.round(v * 2000)).join(); let i = ids.get(k); if (i === undefined) ids.set(k, i = ids.size); return i; }, up = [], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const c = tris.map(t => t.map(id)); for (let i = 0; i < ids.size; i++) up.push(i); const N = ids.size, edges = new Map();
  for (const [a, b, d] of c) { if (a === b || b === d || d === a) continue; up[root(a)] = root(b); up[root(b)] = root(d); for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = Math.min(p, q) * N + Math.max(p, q); edges.set(k, (edges.get(k) ?? 0) + (p < q ? 1 : -1)); } }
  const open = new Set(); for (const [k, v] of edges) if (v) open.add(root(Math.floor(k / N))); return tris.filter((_, i) => new Set(c[i]).size === 3 && !open.has(root(c[i][0])));
}
function clip(poly, y, keepAbove) {
  const out = [], s = keepAbove ? 1 : -1;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = s * (a[1] - y), db = s * (b[1] - y); if (da >= 0) out.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push(a.map((v, k) => v + (b[k] - v) * t)); } }
  return out;
}

export async function readWalls(files, { bounds, low, high, ignore = [], openings = [], grow = 0, cell: wanted = 0.02 }) {
  const [x0, x1, z0, z1] = bounds, cell = Math.max(wanted, Math.max(x1 - x0, z1 - z0) / 5000), W = Math.ceil((x1 - x0) / cell) + 1, H = Math.ceil((z1 - z0) / cell) + 1, g = new Uint8Array(W * H);
  const mark = poly => {
    let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity; for (const p of poly) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[2]); e = Math.max(e, p[2]); }
    const j0 = Math.max(0, Math.floor((c - z0) / cell - 1e-4)), j1 = Math.min(H - 1, Math.floor((e - z0) / cell + 1e-4)); // a hair wider, or a paper-thin wall on a grid line falls between two rows if (b < x0 || a > x1) return;
    for (let j = j0; j <= j1; j++) { // the x-range of the polygon inside this row of cells
      const s = clipZ(poly, z0 + (j - 2e-4) * cell, z0 + (j + 1 + 2e-4) * cell); if (!s) continue;
      const i0 = Math.max(0, Math.floor((s[0] - x0) / cell - 1e-4)), i1 = Math.min(W - 1, Math.floor((s[1] - x0) / cell + 1e-4)); for (let i = i0; i <= i1; i++) g[j * W + i] = 1;
    }
  };
  // Triangles are only the skin of a thing. What lies inside a closed one is solid too, or floor would appear in a thick wall once an opening cuts its skin.
  // One cut at mid height is enough: a thing that ends within the height of a person has a top or a bottom there, and that is marked already.
  const level = (low + high) / 2 + 0.00037; let own = [], huge = 0;
  const fill = w => {
    const tris = own; own = []; if (!tris.some(t => t.some(p => p[1] < level) && t.some(p => p[1] > level))) return; if (tris.length > 400000) { huge++; return; }
    const flip = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]) < 0 ? -1 : 1, rows = new Map();
    for (const [p, q, r] of closedParts(tris)) {
      const side = ((q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1])) * flip; if (!side) continue; const cut = []; for (const [a, b] of [[p, q], [q, r], [r, p]]) if ((a[1] < level) !== (b[1] < level)) { const t = (level - a[1]) / (b[1] - a[1]); cut.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]); } if (cut.length !== 2) continue;
      const [a, b] = cut[0][1] < cut[1][1] ? cut : [cut[1], cut[0]]; for (let j = Math.max(0, Math.ceil((a[1] - z0) / cell - 0.5137)); j < H; j++) { const z = z0 + (j + 0.5137) * cell; if (z >= b[1]) break; if (z < a[1]) continue; (rows.get(j) ?? rows.set(j, []).get(j)).push([a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]), side < 0 ? 1 : -1]); }
    }
    for (const [j, l] of rows) { l.sort((a, b) => a[0] - b[0]); let n = 0; for (let k = 0; k + 1 < l.length; k++) { n += l[k][1]; if (n > 0) for (let i = Math.max(0, Math.ceil((l[k][0] - x0) / cell - 0.5)); i < W && x0 + (i + 0.5) * cell < l[k + 1][0]; i++) g[j * W + i] = 1; } }
  };
  const info = []; for (const f of files) info.push({ file: f, ...(await eachTriangle(f, ignore, (p, q, r) => {
    if (own.length <= 400000) own.push([p, q, r]);
    const lo = Math.min(p[1], q[1], r[1]), hi = Math.max(p[1], q[1], r[1]); if (hi < low || lo > high) return;
    let t = [p, q, r]; if (lo < low) t = clip(t, low, true); if (hi > high) t = clip(t, high, false); if (t.length) mark(t);
  }, fill)) });
  let opened = 0;
  if (openings.length) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (g[j * W + i] && inMulti([x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell], openings)) { g[j * W + i] = 0; opened++; }
  const solid = g.reduce((s, v) => s + v, 0) * cell * cell, wide = dilate(g, W, H, grow / cell + 1);
  return { area_m2: +solid.toFixed(1), opened_m2: +(opened * cell * cell).toFixed(2), huge, cell, info, blocked: combine(outlines(wide, W, H).map(r => ({ hole: r.hole, ring: r.map(([i, j]) => [x0 + i * cell, z0 + j * cell].map(v => Math.round(v * 1e4) / 1e4)) }))) };
  function clipZ(poly, a, b) { let lo = Infinity, hi = -Infinity; const see = x => { lo = Math.min(lo, x); hi = Math.max(hi, x); }; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; if (p[2] >= a && p[2] <= b) see(p[0]); for (const z of [a, b]) if ((p[2] - z) * (q[2] - z) < 0) see(p[0] + (q[0] - p[0]) * (z - p[2]) / (q[2] - p[2])); } return hi >= lo ? [lo, hi] : null; }
}
/** Exact round widening by r cells (two passes of the squared distance transform). */
function dilate(g, W, H, r) {
  const R = Math.ceil(r), far = R + 1, d = new Int32Array(W * H).fill(far), out = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) { let l = far; for (let i = 0; i < W; i++) { l = g[j * W + i] ? 0 : Math.min(far, l + 1); d[j * W + i] = l; } l = far; for (let i = W - 1; i >= 0; i--) { l = g[j * W + i] ? 0 : Math.min(far, l + 1); d[j * W + i] = Math.min(d[j * W + i], l); } }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let k = Math.max(0, j - R); k <= Math.min(H - 1, j + R); k++) { const v = d[k * W + i]; if (v <= R && v * v + (k - j) * (k - j) <= r * r) { out[j * W + i] = 1; break; } }
  return out;
}
/** Closed outlines of the marked cells, straightened by at most 0.9 of a cell, biggest first. Solid outlines run one way, holes the other. */
function outlines(g, W, H) {
  const on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && g[j * W + i], next = new Map(), key = (i, j) => j * (W + 1) + i, add = (a, b) => { const k = key(...a); (next.get(k) ?? next.set(k, []).get(k)).push(b); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (on(i, j)) { if (!on(i, j - 1)) add([i, j], [i + 1, j]); if (!on(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); if (!on(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!on(i - 1, j)) add([i, j + 1], [i, j]); }
  const loops = [];
  for (const [k0] of next) while (next.get(k0)?.length) {
    const start = [k0 % (W + 1), Math.floor(k0 / (W + 1))], loop = [start]; let cur = start, came = null;
    for (;;) { const list = next.get(key(...cur)); if (!list?.length) break; let pick = 0; if (list.length > 1 && came) { const turn = n => (cur[0] - came[0]) * (n[1] - cur[1]) - (cur[1] - came[1]) * (n[0] - cur[0]); pick = turn(list[0]) >= turn(list[1]) ? 0 : 1; } const n = list.splice(pick, 1)[0]; came = cur; cur = n; if (cur[0] === start[0] && cur[1] === start[1]) break; loop.push(cur); }
    const s = straighten(loop, 0.9); if (s.length >= 3) loops.push(s);
  }
  const A = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  return loops.map(r => [r, A(r)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([r, a]) => Object.assign(r, { hole: a < 0 }));
}
/** Nested outlines, biggest first: solids add, holes cut, solids inside holes add again. */
function combine(loops) {
  let m = [];
  for (let i = 0; i < loops.length;) { const hole = loops[i].hole, run = []; while (i < loops.length && loops[i].hole === hole) run.push([loops[i++].ring]); m = hole ? (m.length ? pc.difference(m, ...run) : m) : pc.union(m, ...run); }
  return m;
}
function straighten(loop, tol) {
  let far = 0, best = 0; loop.forEach((p, i) => { const d = Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]); if (d > best) { best = d; far = i; } });
  const dp = pts => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = tol, k = -1; const [p, q] = [pts[a], pts[b]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((q[0] - p[0]) * (p[1] - pts[i][1]) - (p[0] - pts[i][0]) * (q[1] - p[1])) / l; if (d > m + 1e-9) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } } return pts.filter((_, i) => keep[i]); };
  return [...dp(loop.slice(0, far + 1)).slice(0, -1), ...dp([...loop.slice(far), loop[0]]).slice(0, -1)];
}
