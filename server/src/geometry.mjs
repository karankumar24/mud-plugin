// Plan-view geometry. A shape is a polygon [[x,z],...] or a box {x:[x0,x1], z:[z0,z1]}. Units are metres.
import * as pc from './clip.mjs';
import earcut from 'earcut';

export class PlanError extends Error {}
let stopAt = Infinity;
/** Runs work that may be heavy under a time limit. */
export function carefully(work, seconds = 25) { stopAt = Date.now() + seconds * 1000; try { return work(); } finally { stopAt = Infinity; } }
const tick = () => { if (Date.now() > stopAt) throw new PlanError('This plan is too detailed to prove in time. Use fewer corners: draw never zones as simple boxes, and merge small obstacles.'); };
/** Furthest a teleport can go, in metres: 12 x sqrt(avatar size). Sizes run up to 12.5 times normal with /grow. */
export const REACH = { normal_size: 12, any_size: 42.5 };
const round = v => Math.round(v * 1e4) / 1e4;
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const ringArea = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** The corner before an edge that clearly crosses another one (by more than 1 mm), or null. Touching is fine. Very long outlines are not looked at. */
function crossing(r) {
  const n = r.length, side = (a, b, p) => { const d = cross(a, b, p) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); return Math.abs(d) < 1e-3 ? 0 : Math.sign(d); }; if (n < 4 || n > 1500) return null;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { const [a, b, c, d] = [r[i], r[i + 1], r[j], r[(j + 1) % n]]; if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0])) continue; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return a; }
  return null;
}
export function toPolygon(shape, where) {
  let ring;
  if (Array.isArray(shape)) ring = shape.map(p => [round(p[0]), round(p[1])]);
  else {
    const { x, z } = shape;
    if (!(x[0] < x[1] && z[0] < z[1])) throw new PlanError(`${where}: a box needs x:[small, large] and z:[small, large], got ${JSON.stringify(shape)}`);
    ring = [[x[0], z[0]], [x[1], z[0]], [x[1], z[1]], [x[0], z[1]]].map(p => p.map(round));
  }
  if (ring.length > 3 && Math.abs(ringArea(ring)) < 1e-6 && ring.some((p, i) => Math.abs(cross(ring[0], ring[1], p)) > 1e-6 && i > 1)) throw new PlanError(`${where}: the outline crosses itself. List the corners in order round the edge`);
  if (crossing(ring)) throw new PlanError(`${where}: the outline crosses itself near (${crossing(ring)}). List the corners in order round the edge`);
  if (ring.length < 3 || Math.abs(ringArea(ring)) < 1e-6) throw new PlanError(`${where}: the shape has no area. Give at least 3 corners that are not on one line`);
  return [ring];
}

export const union = polys => { const list = polys.filter(p => p.length); return list.length ? pc.unionAll(list) : []; };
export const minus = (a, b) => (a.length && b.length ? pc.difference(a, b) : a);
export const openRing = r => (r.length > 1 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? r.slice(0, -1) : r);

export const grow = (multi, d) => (d > 0 && multi.length ? pc.offset(multi, d) : multi);
export const shrink = (multi, d) => (d > 0 && multi.length ? pc.offset(multi, -d) : multi);

export function inRing(p, ring) {
  let inside = false; const r = openRing(ring);
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  }
  return inside;
}
export const inPoly = (p, poly) => inRing(p, poly[0]) && !poly.slice(1).some(h => inRing(p, h));
export const inMulti = (p, multi) => multi.some(poly => inPoly(p, poly));
export function distToSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
export function distTo(p, multi) {
  if (inMulti(p, multi)) return 0;
  let m = Infinity;
  for (const poly of multi) for (const ring of poly) { const r = openRing(ring); for (let i = 0; i < r.length; i++) m = Math.min(m, distToSegment(p, r[i], r[(i + 1) % r.length])); }
  return m;
}
export const area = multi => multi.reduce((s, poly) => s + poly.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(ringArea(openRing(r))), 0), 0);

export function hull(points) {
  const s = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = ps => { const h = []; for (const p of ps) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(s), ...half(s.reverse())];
}

function segHitsSeg(a, b, c, d) {
  const o = (p, q, r) => Math.sign(cross(p, q, r));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
export function segmentCrosses(a, b, multi) {
  if (inMulti(a, multi) || inMulti(b, multi)) return true;
  for (const poly of multi) for (const ring of poly) { const r = openRing(ring); for (let i = 0; i < r.length; i++) if (segHitsSeg(a, b, r[i], r[(i + 1) % r.length])) return true; }
  return false;
}

/** Points along the floor's edge, but only where the zone is within range, so that the spacing stays fine however long the floor is. */
function edgeSamples(multi, near, range, maxPoints = 1200) {
  const q = near.flat(2), lo = [0, 1].map(k => q.reduce((m, p) => Math.min(m, p[k]), Infinity) - range - 1), hi = [0, 1].map(k => q.reduce((m, p) => Math.max(m, p[k]), -Infinity) + range + 1), edges = [];
  for (const poly of multi) for (const ring of poly) { const r = openRing(ring); for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length]; let t0 = 0, t1 = 1;
    for (const k of [0, 1]) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-12) { if (a[k] < lo[k] || a[k] > hi[k]) t1 = -1; continue; } const u = (lo[k] - a[k]) / d, v = (hi[k] - a[k]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    if (t1 >= t0) { const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; edges.push([at(t0), at(t1)]); }
  } }
  const len = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]), step = Math.max(0.1, edges.reduce((s, e) => s + len(e), 0) / maxPoints), pts = [];
  for (const e of edges) { const n = Math.max(1, Math.ceil(len(e) / step)); for (let i = 0; i <= n; i++) { const p = [e[0][0] + (e[1][0] - e[0][0]) * i / n, e[0][1] + (e[1][1] - e[0][1]) * i / n]; if (distTo(p, near) <= range + step) pts.push(p); } }
  return { pts, step };
}

/**
 * The shortest jump (at most `range` metres) between two places on the floor that passes over `zone`, or null.
 * 1. If the zone is clear of the floor's convex hull, no straight line between floor points can touch it: done, exact.
 * 2. Otherwise a shortest offending jump starts and ends on the floor's edge, so pairs of edge points are searched,
 *    with the zone widened by the sampling step so that rounding can only make the answer stricter.
 */
export function worstJump(floor, zone, range) {
  if (!floor.length) return null;
  const inside = pc.intersection(floor, zone); if (area(inside) > 1e-9) { const p = inside[0][0][0].map(v => +v.toFixed(2)); return { from: p, to: p, length: 0, margin: 0 }; }
  const h = hull(floor.flatMap(poly => openRing(poly[0])));
  if (!pc.intersection([[h]], grow(zone, 0.01)).length) return null;
  const { pts, step } = edgeSamples(floor, zone, range), wide = grow(zone, step * 0.75);
  let best = null;
  const zx = wide.flat(2).map(p => p[0]), zz = wide.flat(2).map(p => p[1]), box = [zx.reduce((a, b) => Math.min(a, b)), zx.reduce((a, b) => Math.max(a, b)), zz.reduce((a, b) => Math.min(a, b)), zz.reduce((a, b) => Math.max(a, b))], misses = (a, b) => Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[1] || Math.max(a[1], b[1]) < box[2] || Math.min(a[1], b[1]) > box[3];
  for (let i = 0; i < pts.length; i++) { tick(); for (let j = i + 1; j < pts.length; j++) {
    if (misses(pts[i], pts[j])) continue;
    const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    if (d <= range + step && (!best || d < best.length) && segmentCrosses(pts[i], pts[j], wide)) best = { from: pts[i].map(v => +v.toFixed(2)), to: pts[j].map(v => +v.toFixed(2)), length: d, margin: step * 0.75 };
  } }
  return best;
}

/**
 * Cuts the floor into tiles before making triangles. One big outline gives needle-thin triangles, and MUD's walking looks
 * only a few triangles ahead, so visitors snag on them. Tiles keep triangles short and near-square.
 */
/** Returns the rounded outline and the tiles that cover exactly that outline. */
export function tile(multi) {
  if (!multi.length) return { outline: [], tiles: [] };
  const size = Math.max(2, Math.ceil(Math.sqrt(area(multi) / 1500))), cm = v => Math.round(v * 100) / 100, lim = (a, f) => a.reduce((m, v) => f(m, v));
  // First put a corner wherever the outline crosses a tile line, and round to 1 cm. After that no edge leaves its tile,
  // so cutting makes no new corners on the outline and neighbouring tiles match exactly.
  const ready = multi.map(poly => poly.map(ring => { const r = openRing(ring), out = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], at = [[0, a]]; for (const k of [0, 1]) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) continue; for (let g = Math.ceil(Math.min(a[k], b[k]) / size) * size; g <= Math.max(a[k], b[k]); g += size) { const t = (g - a[k]) / d; if (t > 1e-9 && t < 1 - 1e-9) { const q = [0, 0]; q[k] = g; q[1 - k] = a[1 - k] + (b[1 - k] - a[1 - k]) * t; at.push([t, q]); } } } at.sort((p, q) => p[0] - q[0]).forEach(([, q]) => { const c = q.map(cm); if (!out.length || out.at(-1).join() !== c.join()) out.push(c); }); }); return out; }).filter(r => r.length > 2)).filter(p => p.length);
  const p = ready.flat(2), xs = p.map(q => q[0]), out = [];
  for (let x = Math.floor(lim(xs, Math.min) / size) * size; x < lim(xs, Math.max); x += size) {
    const strip = pc.intersection(ready, [[[x, -1e5], [x + size, -1e5], [x + size, 1e5], [x, 1e5]]]); if (!strip.length) continue;
    const zz = strip.flat(2).map(q => q[1]);
    for (let z = Math.floor(lim(zz, Math.min) / size) * size; z < lim(zz, Math.max); z += size) for (const poly of pc.intersection(strip, [[[x, z], [x + size, z], [x + size, z + size], [x, z + size]]])) {
      const clean = poly.map(r => openRing(r).map(q => q.map(cm)).filter((q, i, a) => q.join() !== a[(i + 1) % a.length].join())).filter(r => r.length > 2 && Math.abs(ringArea(r)) > 1e-5); if (clean.length) out.push(clean);
    }
  }
  return { outline: ready.map(poly => poly.map(r => [...r, r[0]])), tiles: out };
}

export function triangulate(multi) {
  const verts = [], ids = new Map(); let tris = [];
  const id = p => { const k = p.join(); if (!ids.has(k)) { ids.set(k, verts.length); verts.push(p); } return ids.get(k); };
  for (const poly of multi) {
    const rings = poly.map(openRing), flat = [], holes = [], pts = [];
    rings.forEach((r, i) => { if (i) holes.push(pts.length); for (const p of r) { pts.push(p); flat.push(p[0], p[1]); } });
    pts.forEach(id); const t = earcut(flat, holes);
    for (let i = 0; i < t.length; i += 3) if (Math.abs(cross(pts[t[i]], pts[t[i + 1]], pts[t[i + 2]])) > 1e-9) tris.push([id(pts[t[i]]), id(pts[t[i + 1]]), id(pts[t[i + 2]])]);
  }
  // A corner lying on another triangle's edge would split two neighbours apart, and visitors would stick there. Cut such edges at the corner.
  const size = 2, cells = new Map(); verts.forEach((p, i) => { const k = `${Math.floor(p[0] / size)},${Math.floor(p[1] / size)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(i); });
  const onEdge = (a, b) => {
    const [p, q] = [verts[a], verts[b]], len = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.ceil(len / size), seen = new Set();
    for (let s = 0; s <= steps; s++) { const x = Math.floor((p[0] + (q[0] - p[0]) * s / (steps || 1)) / size), z = Math.floor((p[1] + (q[1] - p[1]) * s / (steps || 1)) / size); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = `${x + dx},${z + dz}`; if (seen.has(k)) continue; seen.add(k); for (const i of cells.get(k) ?? []) { if (i === a || i === b) continue; const v = verts[i], t = ((v[0] - p[0]) * (q[0] - p[0]) + (v[1] - p[1]) * (q[1] - p[1])) / (len * len); if (t > 1e-9 && t < 1 - 1e-9 && Math.abs(cross(p, q, v)) / len < 1e-6) return i; } } }
    return -1;
  };
  const done = []; while (tris.length) { const t = tris.pop(); let cut = false; for (let k = 0; k < 3 && !cut; k++) { const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = onEdge(a, b); if (m >= 0) { tris.push([a, m, c], [m, b, c]); cut = true; } } if (!cut) done.push(t); }
  // In a y-up world a triangle faces up when it runs clockwise in the x/z plan.
  return { verts, index: done.flatMap(([a, b, c]) => (cross(verts[a], verts[b], verts[c]) < 0 ? [a, b, c] : [a, c, b])) };
}
