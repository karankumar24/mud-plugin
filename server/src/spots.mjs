// What a visitor would see go wrong from where people stand: signs turned away, things in the air or in the ground, surfaces that flicker.
// Silent when unsure. Every rule that a model could overturn needs that model's local copy.
import { readFile } from 'node:fs/promises';
import { at, inverse, placed, solids } from './place.mjs';
import { SHAPES } from './shapes.mjs';
import { eachTriangle } from './walls.mjs';
import { area, distToSegment, grow, inRing, minus, openRing, shrink, union } from './geometry.mjs';
import { intersection } from './clip.mjs';
import { clusters, misplaced, things as readyMade } from './things.mjs';

const EYE = 1.6, sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, along = (p, n, d) => p.map((v, k) => v + n[k] * d);
const axis = (m, k) => [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]], size = (m, k) => Math.hypot(...axis(m, k)), m1 = v => `${v.toFixed(v < 1 ? 2 : 1)} m`;
const boxOf = pts => pts.reduce((b, p) => { for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], p[k]); b.hi[k] = Math.max(b.hi[k], p[k]); } return b; }, { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }), corners = (lo, hi) => Array.from({ length: 8 }, (_, i) => [0, 1, 2].map(k => (i >> k & 1 ? hi : lo)[k])), meet = (a, b, gap) => [0, 1, 2].every(k => a.lo[k] - gap < b.hi[k] && b.lo[k] - gap < a.hi[k]), ground2 = b => (b.hi[0] - b.lo[0]) * (b.hi[2] - b.lo[2]);

/** Highest point of a solid above (x, z), or null. */
function topOf(s, x, z) { if (!inRing([x, z], s.outline)) return null; const n = 200, h = (s.high - s.low) / n; for (let i = 0; i <= n; i++) { let y = s.high - h * i - 1e-6; if (!s.inside([x, y, z])) continue; let up = y + h; for (let k = 0; i && k < 12; k++) { const c = (y + up) / 2; if (s.inside([x, c, z])) y = c; else up = c; } return i ? y : s.high; } return null; }
function crosses([a, b], [p, q, r]) { const d = sub(b, a), e = sub(q, p), f = sub(r, p), h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-12) return false; const s = sub(a, p), u = dot(s, h) / det, w = cross(s, e), v = dot(d, w) / det, t = dot(f, w) / det; return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1; }
/** Height of a triangle above (x, z), or null when it is beside it or steep. */
function under(x, z, [p, q, r]) { const d = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]); if (Math.abs(d) < 1e-9) return null; const u = ((x - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (z - p[2])) / d, v = ((q[0] - p[0]) * (z - p[2]) - (x - p[0]) * (q[2] - p[2])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return null; return Math.abs(unit(cross(sub(q, p), sub(r, p)))[1]) < 0.5 ? null : p[1] + u * (q[1] - p[1]) + v * (r[1] - p[1]); }
const det = m => dot(axis(m, 0), cross(axis(m, 1), axis(m, 2)));
/** Mirrored parts show their faces the other way round, so "facing up" cannot be read from them. */
async function mirrored(f) { const b = await readFile(f), d = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); return d.nodes.some(n => (n.matrix ? det(n.matrix) : (n.scale ?? [1]).reduce((a, v) => a * v, 1)) < 0); }

/** Flat faces of the basic shapes: outline in the object's own axes, and whether it shows on both sides. */
function faces(type, given) {
  const g = { ...SHAPES[type], ...given }, disc = (r, y, n = 24) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * Math.PI) * r, y, Math.sin(i / n * 2 * Math.PI) * r]), quad = (k, s, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const v = []; v[k] = s * h[k]; v[(k + 1) % 3] = a * h[(k + 1) % 3]; v[(k + 2) % 3] = b * h[(k + 2) % 3]; return v; });
  if (type === 'Box') { const h = [g.width / 2, g.height / 2, g.depth / 2]; return [0, 1, 2].flatMap(k => [1, -1].map(s => ({ pts: quad(k, s, h) }))); }
  if (type === 'Plane') return [{ pts: quad(2, 0, [g.width / 2, g.height / 2, 0]), two: true }];
  if (type === 'Ring' && g.thetaLength > 6.28) return Array.from({ length: 16 }, (_, i) => { const p = (r, j) => [Math.cos(j * Math.PI / 8) * r, Math.sin(j * Math.PI / 8) * r, 0]; return { pts: [p(g.innerRadius, i), p(g.outerRadius, i), p(g.outerRadius, i + 1), p(g.innerRadius, i + 1)], two: true }; });
  if ((type === 'Cylinder' || type === 'Cone') && !g.openEnded && g.thetaLength > 6.28) return [[type === 'Cone' ? 0 : g.radiusTop, g.height / 2], [type === 'Cone' ? g.radius : g.radiusBottom, -g.height / 2]].filter(([r]) => r > 0).map(([r, y]) => ({ pts: disc(r, y) }));
  return [];
}
const area2 = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** The part two convex outlines share. */
function shared(a, b) { if (area2(b) < 0) b = [...b].reverse(); let out = a; for (let i = 0; i < b.length && out.length; i++) { const p = b[i], q = b[(i + 1) % b.length], side = v => (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]), cut = []; out.forEach((v, k) => { const w = out[(k + 1) % out.length], s = side(v), t = side(w); if (s >= 0) cut.push(v); if (s * t < 0) cut.push(v.map((c, j) => c + (w[j] - c) * s / (s - t))); }); out = cut; } return out; }

/** Two surfaces in one plane, facing the same way, in different colours, where somebody can see them. */
function flicker(things, solid, grounds, start, add, skip) {
  const list = [], colour = o => (o.part('primitive-shape') ?? o.part('ground-plane'))?.color?.toLowerCase();
  for (const o of things) {
    const p = o.part('primitive-shape'), raw = p ? faces(p.geometryType, p.geometryParameters) : skip.has(o.id) ? [] : o.patch ? [{ two: true, patch: true, pts: o.patch }] : [], mid = at(o.m, [0, 0, 0]);
    for (const f of raw) { const pts = f.pts.map(v => at(o.m, v)); let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (!f.two && dot(n, sub(pts[0], mid)) < 0) n = n.map(v => -v); if (n.every(Number.isFinite)) list.push({ o, pts, n, two: f.two, patch: f.patch, d: Math.abs(dot(n, pts[0])), c: colour(o), box: boxOf(pts) }); }
  }
  const told = new Set(), tell = (a, b, c, n) => { const k = [a.id, b.id].sort().join(); if (told.has(k)) return; told.add(k); const near = !n || dot(sub([start[0], start[1] + EYE, start[2]], c), n) > 0; add(near ? 'notice' : 'look', near ? 62 : 43, 'flicker', [a.e.name, b.e.name], `"${a.e.name}" and "${b.e.name}" have surfaces in exactly the same place, so they will flicker${near ? '' : ', on the side away from the start'}. Move one by 1 cm.`); };
  const seen = (c, n, two) => (two ? [n, n.map(v => -v)] : [n]).some(d => !(d[1] > 0.7 && c[1] > start[1] + 2) && !(d[1] < -0.7 && c[1] < start[1] + 0.5) && !grounds.some(g => c[1] + d[1] * 0.01 < g.y - 0.001) && !solid.some(s => s.inside(along(c, d, 0.01))));
  for (const f of list) for (const g of grounds) if (Math.abs(f.n[1]) > 0.9999 && Math.abs(f.pts[0][1] - g.y) < 0.002 && (f.two || f.n[1] > 0) && f.c !== g.c) { const c = [0, 1, 2].map(k => f.pts.reduce((s, p) => s + p[k], 0) / f.pts.length); if (Math.abs(area2(f.pts.map(p => [p[0], p[2]]))) > 0.02 && seen(c, [0, 1, 0])) tell(f.o, g.o); }
  list.sort((a, b) => a.d - b.d);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < 0.004; j++) {
    const [a, b] = list[i].patch ? [list[i], list[j]] : [list[j], list[i]]; if (a.o === b.o || (a.c && a.c === b.c) || !meet(a.box, b.box, 0.002)) continue;
    const s = dot(a.n, b.n); if (Math.abs(s) < 0.9999 || (s < 0 && !a.two && !b.two) || Math.abs(dot(a.n, sub(b.pts[0], a.pts[0]))) > 0.002) continue;
    const u = unit(sub(a.pts[1], a.pts[0])), v = cross(a.n, u), flat = q => q.map(p => { const r = sub(p, a.pts[0]); return [dot(r, u), dot(r, v)]; }), both = shared(flat(a.pts), flat(b.pts)), size = Math.abs(area2(both)), need = a.patch || b.patch ? 0.5 * Math.min(...[a, b].filter(x => x.patch).map(x => Math.abs(area2(flat(x.pts))))) : 0.02; if (both.length < 3 || size < need) continue;
    const c2 = [0, 1].map(k => both.reduce((t, p) => t + p[k], 0) / both.length), c = along(along(a.pts[0], u, c2[0]), v, c2[1]); const n = a.two && !b.two ? b.n : a.n, two = a.two && b.two; if (seen(c, n, two)) tell(a.o, b.o, c, two ? null : n);
  }
}

/**
 * Solid things that a custom floor runs through, so it was made for another layout: { through, thin }, names.
 * Doorways cut with "openings" leave most of a wall standing, so they are no fault. A curtain that was ignored on purpose looks like a thin wall, so thin things are kept apart.
 * Only level parts of the floor are looked at: on a slope nobody can say from above what is in the way.
 */
export async function oldFloor(view, floorFile) {
  const tris = []; await eachTriangle(floorFile, [], (...t) => { const y = t.map(p => p[1]), pts = t.map(p => [p[0], p[2]]); if (Math.max(...y) - Math.min(...y) < 0.02 && Math.abs(area2(pts)) > 1e-6) tris.push({ y: y[0], pts, x: [0, 1].map(k => [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))]) }); });
  const through = [], thin = [];
  for (const s of solids(view)) {
    if (s.outline.length < 3) continue; const lim = [0, 1].map(k => [Math.min(...s.outline.map(p => p[k])), Math.max(...s.outline.map(p => p[k]))]), on = tris.filter(t => s.high > t.y + 0.3 && s.low < t.y + 1.9 && [0, 1].every(k => t.x[k][0] < lim[k][1] && t.x[k][1] > lim[k][0])); if (!on.length) continue;
    const whole = [[s.outline]], size = area(whole), floor = intersection(grow(union(on.map(t => [t.pts])), 0.002), whole), part = area(floor), most = part > size / 2, sides = openRing(s.outline), width = Math.min(...sides.map((a, i) => { const b = sides[(i + 1) % sides.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 1e-6 ? Infinity : Math.max(...sides.map(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l)); })), long = size / width;
    if (width < 0.3) { if (most && long > 1.5) thin.push(s.name); continue; }
    if (!most && ((width < 0.8 && long > 3 * width) || minus(whole, floor).filter(p => area([p]) > 0.02).length > 1)) continue; // a doorway through it
    if (shrink(floor, 0.145).length || (part > 0.25 && shrink(floor, 0.05).length)) through.push(s.name);
  }
  return { through, thin };
}

/**
 * view: the project without what is hidden. models: Map id -> { file, bounds, objects } for models with a readable local copy.
 * unknown: names of models without one. floorFile: local copy of the custom floor, pictures: Map id -> [width, height] in pixels.
 */
export async function spotProblems(view, { models, unknown, floorFile, pictures, hiddenWalk }) {
  const all = placed(view).map(o => ({ ...o, part: n => o.part(n)?.props })), solid = solids(view), out = [], not = [], add = (level, rank, about, objects, message) => out.push({ level, rank, about, objects, message }), by = new Map(all.map(o => [o.id, o]));
  const grounds = all.filter(o => o.part('ground-plane')).map(o => ({ o, y: at(o.m, [0, 0, 0])[1], c: o.part('ground-plane').color?.toLowerCase() })), walks = id => !by.get(id).part('primitive-shape') && by.get(id).e.components.some(c => c.name === 'walkable'), nav = all.find(o => o.part('floor-plan'))?.part('floor-plan'), custom = nav?.navMeshMode === 'custom' && nav.navMeshSrc;
  const downs = [], lines = [], down = (x, z) => { const v = { x, z, hits: [] }; downs.push(v); return v; }, line = (a, b) => { const l = { a, b, hit: null, box: boxOf([a, b]) }; lines.push(l); return l; };

  const starts = all.filter(o => o.part('spawn-point') || o.part('waypoint')?.canBeSpawnPoint).map(o => { const p = at(o.m, [0, 0, 0]); return { o, p, look: unit([o.m[8], 0, o.m[10]]), v: down(p[0], p[2]) }; }), eye = starts.length === 1 ? along(starts[0].p, [0, 1, 0], EYE) : null;
  const made = readyMade(view, solid), part = new Map(made.flatMap(t => [...t.ids].map(id => [id, t])));
  const shown = all.flatMap(o => {
    const kind = ['text', 'image', 'video', 'pdf'].find(k => o.part(k)); if (!kind || o.e.components.some(c => /billboard/i.test(c.name) || c.props?.billboard) || /360|equirect/i.test(o.part(kind).projection ?? '')) return []; if (kind === 'text' ? !String(o.part('text').text ?? '').trim() : !o.part(kind).src) return [];
    const p = at(o.m, [0, 0, 0]), n = unit(axis(o.m, 2)), t = o.part('text'), px = pictures.get(o.id), long = Math.max(size(o.m, 0), size(o.m, 1)), em = t ? (t.fontSize ?? 1) * size(o.m, 1) : 0, half = t ? 0 : px ? Math.min(1, px[1] / px[0]) / 2 * size(o.m, 1) : 0, h = t ? 0.3 * (t.fontSize ?? 1) : 0.1; o.patch = [[-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]];
    const s = { o, id: o.id, name: o.e.name, kind, p, n, em, half, long, upright: Math.abs(n[1]) < 0.5 }; if (s.upright) { const f = unit([n[0], 0, n[2]]); s.v = down(p[0] + f[0] * 0.6, p[2] + f[2] * 0.6); s.front = line(along(p, n, 0.004), along(p, n, 0.3)); s.back = line(along(p, n, -0.004), along(p, n, -0.5)); if (eye) { s.sight = line(eye, along(p, unit(sub(eye, p)), 0.03)); s.sight.but = part.get(o.id)?.ids; } } return [s];
  });
  const things = [...solid.flatMap(s => { const o = by.get(s.id), k = o.part('primitive-shape').geometryType; s.box = { lo: [Math.min(...s.outline.map(p => p[0])), s.low, Math.min(...s.outline.map(p => p[1]))], hi: [Math.max(...s.outline.map(p => p[0])), s.high, Math.max(...s.outline.map(p => p[1]))] }; return ['Box', 'Cylinder', 'Cone'].includes(k) ? [{ id: s.id, name: s.name, box: s.box, parts: [s.box], upright: o.m[5] > 0 && Math.hypot(o.m[4], o.m[6]) < 1e-3 * size(o.m, 1) }] : []; }),
    ...[...models].filter(([, f]) => f.bounds).map(([id, f]) => { const m = by.get(id).m, w = b => boxOf(corners(b.min, b.max).map(v => at(m, v))); return { id, name: by.get(id).e.name, box: w(f.bounds), parts: f.objects.length < f.objects_total || f.objects.some(x => [...x.min, ...x.max].includes(null)) ? [w(f.bounds)] : f.objects.map(w), upright: true, model: true }; })].map(t => ({ ...t, v: down((t.box.lo[0] + t.box.hi[0]) / 2, (t.box.lo[2] + t.box.hi[2]) / 2) }));

  for (const t of made) t.way = (m => unit([m[8], 0, m[10]]))(by.get(t.id).m).filter((_, k) => k !== 1); for (const s of solid) { const g = { ...SHAPES.Box, ...by.get(s.id).part('primitive-shape').geometryParameters }; s.size = [g.width, g.height, g.depth]; } const groups = clusters(solid, made); for (const c of groups) c.v = down(c.x, c.z);

  // One pass over the models answers every question at once.
  const files = new Map(), doubt = new Set(unknown); for (const [id, f] of models) (files.get(f.file) ?? files.set(f.file, []).get(f.file)).push({ id, name: by.get(id).e.name, m: by.get(id).m, walk: walks(id), level: new Map() });
  const work = [...models.values()].reduce((s, f) => s + f.triangles, 0) * (downs.length + lines.length + 1), heavy = work > 1e9;
  for (const [file, uses] of files) {
    const fail = why => uses.forEach(u => { doubt.add(u.name); if (why) not.push(`The shape of "${u.name}" ${why}.`); }); if (heavy) { fail(); continue; }
    try {
      const flip = await mirrored(file);
      await eachTriangle(file, [], (...t) => { for (const u of uses) {
        const w = t.map(v => at(u.m, v)), b = boxOf(w);
        for (const v of downs) if (v.x >= b.lo[0] && v.x <= b.hi[0] && v.z >= b.lo[2] && v.z <= b.hi[2]) { const y = under(v.x, v.z, w); if (y !== null) v.hits.push({ y, id: u.id, walk: u.walk, name: u.name }); }
        for (const l of lines) if (!l.hit && meet(b, l.box, 1e-6) && crosses([l.a, l.b], w)) l.hit = u.name;
        if (!flip && grounds.length && b.hi[1] - b.lo[1] < 0.002) for (const g of grounds) if (Math.abs(b.lo[1] - g.y) < 0.002) { const c = cross(sub(w[1], w[0]), sub(w[2], w[0])); if (c[1] * Math.sign(det(u.m)) > 0) u.level.set(g, (u.level.get(g) ?? 0) + Math.hypot(...c) / 2); }
      } });
      for (const u of uses) for (const [g, a] of u.level) if (a > 0.5) add('notice', 64, 'flicker', [u.name, g.o.e.name], `"${u.name}" has ${a.toFixed(0)} m2 of floor at exactly the height of "${g.o.e.name}", so the two will flicker. Lower "${g.o.e.name}" by 2 cm.`);
    } catch { fail('could not be read (compressed, animated by a skeleton, or unusual)'); }
  }
  if (heavy) not.push('The models are too detailed to test places against them, so that part was left out.');
  const sure = !doubt.size, tops = (v, but) => [...grounds.map(g => ({ y: g.y, walk: true, name: g.o.e.name, ground: true })), ...solid.filter(s => s.id !== but).flatMap(s => { const y = topOf(s, v.x, v.z); return y === null ? [] : [{ y, id: s.id, walk: walks(s.id), name: s.name }]; }), ...v.hits.filter(h => h.id !== but)], best = list => list.reduce((a, b) => (a && a.y >= b.y ? a : b), null), below = (v, y, but) => best(tops(v, but).filter(t => t.y <= y));
  for (const l of lines) if (!l.hit) { const near = solid.filter(s => meet(s.box, l.box, 0.01)), d = sub(l.b, l.a), n = Math.ceil(Math.hypot(...d) / 0.008); for (let i = 0; near.length && i <= n && !l.hit; i++) l.hit = near.find(s => !l.but?.has(s.id) && s.inside(along(l.a, d, i / n)))?.name ?? null; }

  // Starts. With a custom floor only that floor counts.
  const plan = all.find(o => o.part('floor-plan')), still = plan && Math.hypot(plan.m[12], plan.m[14]) < 1e-6 && Math.abs(size(plan.m, 0) - 1) < 1e-6 && Math.hypot(plan.m[1], plan.m[2]) < 1e-6;
  if (custom && floorFile && still) { const near = starts.map(() => Infinity); try { await eachTriangle(floorFile, [], (p, q, r) => starts.forEach((s, i) => { if (near[i] && Math.min(Math.abs(p[1] - s.p[1]), Math.abs(r[1] - s.p[1])) < 1) near[i] = Math.min(near[i], under(s.p[0], s.p[2], [p, q, r]) !== null ? 0 : Math.min(...[[p, q], [q, r], [r, p]].map(e => distToSegment([s.p[0], s.p[2]], ...e.map(v => [v[0], v[2]]))))); })); starts.forEach((s, i) => { if (near[i] > 0.5) add('stop', 92, 'start', [s.o.e.name], `"${s.o.e.name}" is ${Number.isFinite(near[i]) ? `${m1(near[i])} away from the custom floor` : 'not at the height of the custom floor'}, so visitors may not be able to walk. Move the start onto the floor.`); }); } catch { not.push('The custom floor file could not be read.'); } }
  else if (custom) not.push('Whether the start stands on the custom floor: give the floor file as well, under the name of the nav mesh.');
  for (const s of starts) {
    const t = below(s.v, s.p[1] + 0.5), gap = t && s.p[1] - t.y; if (!sure || hiddenWalk) continue;
    if (!t) { const over = tops(s.v).length > 0; add('stop', 90, 'start', [s.o.e.name], over ? `"${s.o.e.name}" is below the ground. Raise it.` : `There is nothing to stand on under "${s.o.e.name}".`); } else if (gap > 0.5) add('notice', 80, 'start', [s.o.e.name], `"${s.o.e.name}" is ${m1(gap)} above "${t.name}", so visitors start in the air. Put it at height ${t.y.toFixed(2)}.`);
    else if (!custom && !tops(s.v).some(x => x.walk && Math.abs(x.y - s.p[1]) <= 0.5)) add('stop', 88, 'start', [s.o.e.name], `Visitors arrive on "${t.name}", which ${by.get(t.id)?.part('primitive-shape') ? 'is a basic shape, and MUD makes no floor on those. Put a ground_plane there, or link a floor from make_floor.' : `is not walkable, so MUD makes no floor there. Set walkable on "${t.name}".`}`);
  }

  const feet = p => { const g = Math.max(...grounds.map(x => x.y).filter(y => y <= p[1] + 0.01)); return !custom && p[1] - g <= 0.5 ? g : p[1]; };
  misplaced({ all: made, solid, groups: sure ? groups : [], under: c => best([...tops(c.v).filter(t => !c.ids.has(t.id) && t.y <= c.low.low + 0.001)]), touchesModel: c => things.some(t => t.model && t.parts.some(q => c.solids.some(s => meet(q, s.box, 0.05)))), starts: starts.map(s => ({ name: s.o.e.name, p: s.p, feet: feet(s.p) })), waters: all.filter(o => o.part('simple-water')).map(o => ({ name: o.e.name, y: at(o.m, [0, 0, 0])[1], local: inverse(o.m) ?? (() => null) })), shape: id => by.get(id).part('primitive-shape').geometryType, add });

  // Signs and pictures.
  const wrong = new Set(), backs = new Set();
  for (const s of shown) {
    const word = s.kind === 'text' ? 'reads backwards' : 'is mirrored', ground = s.v && below(s.v, s.p[1] + 0.05), what = s.kind === 'text' ? 'sign' : s.kind, h = ground ? s.p[1] - ground.y : null;
    const buried = grounds.find(g => s.p[1] < g.y + (s.upright ? 0.02 : -0.02)); if (buried && (s.p[1] > buried.y - 0.05 || (sure && !(s.v && below(s.v, s.p[1]))))) { wrong.add(s.id); add('notice', 72, 'in the ground', [s.name], `The middle of "${s.name}" is ${s.p[1] < buried.y - 0.02 ? 'below' : 'at the height of'} the ground, so half of it or more is hidden. Raise it: eyes are about 1.6 m high.`); continue; }
    if (s.kind === 'text') { const far = Math.max(1.4, h === null || !sure ? 0 : Math.abs(h - EYE)), need = 0.014 * far; if (s.em < need * 0.98) add('notice', 56, 'too small to read', [s.name], `"${s.name}" has a font size of ${(s.em * 100).toFixed(1)} cm${far > 1.4 ? ` and hangs ${m1(h)} up` : ''}, too small to read from ${m1(far)}. Use ${Math.max(0.03, Math.ceil(need * 150) / 100).toFixed(2)} or more.`); }
    if (!s.upright) continue;
    if (s.front.hit && !s.back.hit) { wrong.add(s.id); add('notice', 74, 'faces away', [s.name], `"${s.name}" faces "${s.front.hit}" right in front of it, so people only see its back, where it ${word}. Turn it round by 180 degrees.`); } else if (sure && eye && !s.front.hit && !s.sight.hit) {
      const to = sub(s.p, eye), d = Math.hypot(...to), ahead = dot(unit([to[0], 0, to[2]]), starts[0].look), behind = dot(unit(to), s.n); if (d < 12 && ahead > 0.7 && behind > 0.4 && !shown.some(o => o !== s && dot(o.n, s.n) < -0.7 && Math.hypot(...sub(o.p, s.p)) < 1)) { wrong.add(s.id); const t = part.get(s.id), name = t?.name ?? s.name; if (!backs.has(name)) add('look', 51, 'faces away', [name], `Visitors arriving at "${starts[0].o.e.name}" see "${name}" from behind${t ? '' : `, where it ${word}`}. Unless it is meant for people coming the other way, turn it round by 180 degrees.`); backs.add(name); }
    }
    if (!sure || h === null) continue;
    if (s.kind !== 'text' && s.long <= 1.5 && h > 2.5 + s.long / 2) add('look', 36, 'hangs high', [s.name], `The ${what} "${s.name}" is centred ${m1(h)} above "${ground.name}" and only ${m1(s.long)} in size. Eyes are at about 1.6 m; pictures hang well at 1.5 m.`);
    else if (s.half && s.half > h + 0.02) add('look', 38, 'in the ground', [s.name], `The bottom of the ${what} "${s.name}" is ${m1(s.half - h)} below "${ground.name}". Raise it.`);
    else if (h < (s.kind === 'text' ? 0.2 : 0.35)) add('look', 34, 'hangs low', [s.name], `The ${what} "${s.name}" is centred only ${m1(h)} above "${ground.name}". Eyes are at about 1.6 m.`);
  }

  // Solid things and models, against the floor under their middle.
  for (const t of things) {
    const { lo, hi } = t.box, high = hi[1] - lo[1], mid = (lo[1] + hi[1]) / 2, g = grounds.find(x => hi[1] < x.y - 0.01), known = t.model ? !doubt.has(t.name) : true;
    if (g && known && (sure || !t.model) && !tops(t.v, t.id).some(x => x.y < g.y - 0.01)) { add('look', 44, 'in the ground', [t.name], `"${t.name}" is entirely below the ground, so nobody sees it.`); continue; }
    const half = t.upright && known && high >= 0.5 && tops(t.v, t.id).find(x => Math.abs(x.y - mid) < 0.01 && (x.ground || (x.walk && ground2((things.find(y => y.id === x.id) ?? t).box) > 4 * ground2(t.box))));
    if (half) { add('look', 42, 'in the ground', [t.name], `"${t.name}" is half in "${half.name}": its middle sits at floor height. If it should stand on the floor, raise it by ${m1(high / 2)}.`); continue; }
    if (!sure || !t.upright || part.has(t.id)) continue; const f = below(t.v, lo[1] + 0.001, t.id), gap = f && lo[1] - f.y; if (!f || gap < 0.05 || gap > 0.5) continue;
    if (solid.some(s => s.id !== t.id && t.parts.some(p => meet(p, s.box, 0.05))) || things.some(o => o.model && o.id !== t.id && o.parts.some(q => t.parts.some(p => meet(p, q, 0.05))))) continue;
    add('look', 40, 'in the air', [t.name], `"${t.name}" floats ${m1(gap)} above "${f.name}" and touches nothing. If that is not meant, lower it.`);
  }
  flicker(all, solid, grounds, starts[0]?.p ?? [0, grounds[0]?.y ?? 0, 0], add, wrong);
  const twice = new Map(); for (const o of all) { const src = (o.part('gltf-model') ?? o.part('image') ?? o.part('video'))?.src; if (!src) continue; const k = `${src} ${o.m.map(v => v.toFixed(3))}`, first = twice.get(k); if (first) add('look', 46, 'twice', [o.e.name, first], `"${o.e.name}" and "${first}" are the same file in the same place. Remove one.`); else twice.set(k, o.e.name); }
  if (!sure && (starts.length || shown.length || things.length)) not.push(`Whether things float, hang too high or are seen from behind, and whether the start has ground under it: that needs local copies of ${[...doubt].slice(0, 8).map(n => `"${n}"`).join(', ')}${doubt.size > 8 ? ` and ${doubt.size - 8} more` : ''}.`);
  return { problems: out, not };
}
