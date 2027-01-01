// Ready-made things as one thing each, and what is plainly wrong with where they stand. Silent when unsure.
import { kindOf } from './arrange.mjs';
import { intersection } from './clip.mjs';
import { area, distTo, hull, inMulti } from './geometry.mjs';
import { at, placed, solids, stateOf } from './place.mjs';
import { renamed } from './say.mjs';

const m1 = v => `${v.toFixed(v < 1 ? 2 : 1)} m`, list = (l, n = 6) => `${l.slice(0, n).map(x => `"${x}"`).join(', ')}${l.length > n ? ` and ${l.length - n} more` : ''}`;
/** Every group that is a ready-made thing by the names of its parts: { id, kit, name, top, ids, parts: Map part name -> solid }. */
export function things(doc, solid = solids(doc)) {
  const E = doc.entities, kids = new Map(), by = new Map(solid.map(s => [s.id, s])), out = []; for (const [id, e] of Object.entries(E)) if (id !== doc.root) (kids.get(e.parent) ?? kids.set(e.parent, []).get(e.parent)).push(id);
  const under = id => (kids.get(id) ?? []).flatMap(k => [k, ...under(k)]), type = e => (e.components.some(c => c.name === 'primitive-shape') ? 'primitive' : e.components.some(c => c.name === 'text') ? 'text' : e.components.some(c => c.name === 'image') ? 'image' : e.components.some(c => c.name === 'point-light') ? 'point_light' : 'group');
  const walk = (id, top) => { for (const k of kids.get(id) ?? []) { const e = E[k], first = top ?? k; if (!kids.has(k)) continue; const own = under(k).filter(x => E[x].name.startsWith(e.name) && /^[ _]/.test(E[x].name.slice(e.name.length))), parts = own.map(x => ({ id: x, name: renamed(E[x].name.slice(e.name.length + 1)), type: type(E[x]) })), kit = own.length && kindOf(parts, renamed); if (kit) out.push({ id: k, kit, name: e.name, top: first, ids: new Set([k, ...own]), names: new Set(parts.map(p => p.name)), parts: new Map(parts.filter(p => by.has(p.id)).map(p => [p.name, by.get(p.id)])) }); else walk(k, first); } };
  walk(doc.root, null); return out.filter(t => t.parts.size);
}
const outline = l => [[hull(l.flatMap(s => s.outline))]], range = l => [Math.min(...l.map(s => s.low)), Math.max(...l.map(s => s.high))];
/** Hangs on a wall, from a ceiling or in the air by nature. */
const hangs = t => ['string_lights', 'balloons'].includes(t.kit) || (t.kit === 'lamp' && (t.names.has('cord') || t.names.has('bar_1'))) || (t.kit === 'sign' && !t.names.has('post_left')) || (t.kit === 'photo_frame' && !t.names.has('easel_left'));
const apart = (a, b) => (area(intersection(a, b)) > 1e-6 ? 0 : Math.min(...a[0][0].map(p => distTo(p, b)), ...b[0][0].map(p => distTo(p, a))));

/** What hung on or stood against the walls of a room that was made again with another size, and does not any more. */
export function offWalls(before, after, names) {
  if (!names?.size) return []; const read = doc => { const solid = solids(doc), all = things(doc, solid); return { solid, all, doc, state: stateOf(doc), at: new Map(placed(doc).map(o => [o.id, o])) }; }, A = read(before), notes = [];
  const walls = t => { const o = new Map(); for (const [n, s] of t.parts) { const m = /^(front|back|left|right)_wall_\d+$/.exec(n); if (m) o.set(m[1], [...(o.get(m[1]) ?? []), s]); } return o; }, print = w => JSON.stringify([...w].map(([k, l]) => [k, l.map(s => [s.outline.map(p => p.map(v => v.toFixed(3))), s.low.toFixed(3)])]));
  const rooms = A.all.filter(t => t.kit === 'room' && names.has(t.name) && after.entities[t.id]); if (!rooms.length) return []; const B = read(after);
  const items = D => { const used = new Set(D.all.flatMap(t => [...t.ids])), out = new Map(); for (const t of D.all) if (!['room', 'rug', 'path'].includes(t.kit)) { const l = [...t.parts.values()]; out.set(t.id, { name: t.name, top: t.top, poly: outline(l), y: range(l), near: hangs(t) ? 0.15 : 0.45 }); } for (const s of D.solid) if (!used.has(s.id) && s.high - s.low > 0.05) out.set(s.id, { name: s.name, top: s.id, poly: [[s.outline]], y: [s.low, s.high], near: 0.15 }); for (const [id, o] of D.at) if (!used.has(id) && D.state(id) === 2 && ['text', 'image', 'video', 'pdf', 'gltf-model'].some(n => o.part(n))) { const [x, y, z] = at(o.m, [0, 0, 0]), d = 0.005; out.set(id, { name: o.e.name, top: id, poly: [[[[x - d, z - d], [x + d, z - d], [x + d, z + d], [x - d, z + d]]]], y: [y, y + 0.1], near: o.part('gltf-model') ? 0.45 : 0.15 }); } return out; };
  const a = items(A), b = items(B), here = x => JSON.stringify([x.poly, x.y].flat(4).map(v => +v.toFixed(2)));
  for (const r of rooms) {
    const now = B.all.find(t => t.id === r.id); if (!now) continue; const w0 = walls(r), w1 = walls(now); if (print(w0) === print(w1)) continue; const off = new Map();
    const far = (x, l) => Math.min(...(l ?? []).filter(s => s.low < x.y[1] && s.high > x.y[0]).map(s => apart(x.poly, [[s.outline]])), 99);
    for (const [id, x] of a) { const y = b.get(id); if (!y || here(x) !== here(y)) continue; for (const [side, l] of w0) { const d0 = far(x, l), d1 = far(y, w1.get(side)); if (d0 < x.near && (d1 > d0 + 0.1 || (d1 === 0 && d0 > 0.005))) { const k = y.top !== id ? y.top : id; off.set(k, [...(off.get(k) ?? []), y.name]); break; } } }
    const said = [...off].flatMap(([k, l]) => (l.length > 2 ? [after.entities[k].name] : l)); if (said.length) notes.push(`The walls of "${now.name}" are in another place now. What hung on them or stood against them did not move along: ${list(said, 12)}. Move ${said.length > 1 ? 'them' : 'it'} with "at".`);
  }
  return notes;
}

/** Groups of shapes that hold together, each with its lowest shape: one ready-made thing, or shapes that touch. */
export function clusters(solid, all) {
  const up = solid.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { up[root(a)] = root(b); }, index = new Map(solid.map((s, i) => [s.id, i]));
  for (const t of all) { const l = [...t.parts.values()].map(s => index.get(s.id)); for (const i of l.slice(1)) join(l[0], i); }
  const row = solid.map((s, i) => ({ i, b: s.box })).sort((a, b) => a.b.lo[0] - b.b.lo[0]); for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length && row[j].b.lo[0] < row[i].b.hi[0] + 0.05; j++) if (root(row[i].i) !== root(row[j].i) && [1, 2].every(k => row[i].b.lo[k] - 0.05 < row[j].b.hi[k] && row[j].b.lo[k] - 0.05 < row[i].b.hi[k])) join(row[i].i, row[j].i);
  const out = new Map(); solid.forEach((s, i) => { const k = root(i); (out.get(k) ?? out.set(k, []).get(k)).push(s); }); const of = new Map(all.flatMap(t => [...t.ids].map(id => [id, t])));
  return [...out.values()].map(l => { const low = l.reduce((a, b) => (b.low < a.low ? b : a)); return { solids: l, ids: new Set(l.map(s => s.id)), things: [...new Set(l.map(s => of.get(s.id)).filter(Boolean))], low, x: (low.box.lo[0] + low.box.hi[0]) / 2, z: (low.box.lo[2] + low.box.hi[2]) / 2 }; });
}
/** Whether a cluster may hang in the air for a good reason that cannot be seen here. `gap` is the way down. */
function mayFloat(c, gap, shape) {
  if (c.things.length) return c.things.some(hangs); const lo = [0, 1, 2].map(k => Math.min(...c.solids.map(s => s.box.lo[k]))), hi = [0, 1, 2].map(k => Math.max(...c.solids.map(s => s.box.hi[k]))), [w, h, d] = hi.map((v, k) => v - lo[k]);
  if (gap > 3 || !c.solids.some(s => ['Box', 'Cylinder', 'Cone'].includes(shape(s.id)))) return true; // a moon, a cloud, a bird
  return (Math.min(w, d) < 0.12 && h > 3 * Math.min(w, d)) || (gap > 1.8 && h < 0.4); // curtains, banners and screens; beams, canopies and ceilings
}

const SOLID = ['chair', 'sofa', 'bench', 'shelf', 'stone', 'counter', 'tree'], THROUGH = ['tree', 'bush', 'plant', 'chair', 'sofa', 'bench', 'shelf', 'stone', 'plinth'], ALONE = ['rug', 'path', 'fence', 'hedge', 'string_lights', 'balloons'];
/**
 * all: things of the view, groups: clusters with the surface under each as `under(c)`, starts: [{ name, p, feet }], waters: placed water, shape: id -> kind of basic shape.
 */
export function misplaced({ all, groups, under, starts, waters, shape, solid, touchesModel, add }) {
  for (const c of groups) {
    if (touchesModel(c)) continue; const h = c.things.length === 1 && ['sign', 'photo_frame'].includes(c.things[0].kit) && hangs(c.things[0]) && !c.things[0].names.has('cord_left') && c.solids.every(s => c.things[0].ids.has(s.id)) && c.things[0], home = h && all.find(r => r.kit === 'room' && inMulti([c.x, c.z], outline([...r.parts.values()]))); if (home) { add('look', 37, 'off the wall', [h.name], `"${h.name}" hangs in the air inside "${home.name}", with no wall behind it. If that is not meant, move it to a wall.`); continue; }
    const f = under(c), gap = f && c.low.low - f.y; if (!f || gap < 0.08 || (!c.things.length && c.solids.length === 1 && gap <= 0.5) || mayFloat(c, gap, shape)) continue; // one single shape just above the floor is told elsewhere
    const t = c.things[0], name = t?.name ?? c.low.name; add(t ? 'notice' : 'look', t ? 70 : 41, 'in the air', [name], `"${name}"${!t && c.solids.length > 1 ? ' and what touches it float' : ' floats'} ${m1(gap)} above "${f.name}". ${t ? 'Lower it' : 'If that is not meant, lower it'} by ${m1(gap)}.`);
  }
  // A start in the middle of something. Basic shapes stop nobody, so people can walk out, but all they see is its inside.
  const of = new Map(all.flatMap(t => [...t.ids].map(id => [id, t])));
  for (const s of starts) {
    const eye = y => [s.p[0], s.p[1] + y, s.p[2]]; if (solid.some(b => b.inside(eye(1)) || b.inside(eye(1.6)))) continue; // told as "would stand inside"
    const hit = solid.find(b => { const t = of.get(b.id); return t?.kit !== 'room' && (t || ['Box', 'Cylinder', 'Cone'].includes(shape(b.id))) && b.low < s.feet + 1.5 && b.high > s.feet + 0.25 && distTo([s.p[0], s.p[2]], [[b.outline]]) < 0.15; }), t = hit && of.get(hit.id);
    if (hit) add('notice', 85, 'start', [s.name, t?.name ?? hit.name], `Visitors arrive at "${s.name}" in the middle of "${t?.name ?? hit.name}". Move the start to a free place.`);
    for (const w of waters) { const q = w.local([s.p[0], w.y, s.p[2]]); if (q && Math.abs(q[0]) < 4.5 && Math.abs(q[2]) < 4.5 && w.y > s.feet + 0.02 && w.y < s.feet + 30) add('notice', 81, 'start', [s.name, w.name], `The water "${w.name}" lies over the start "${s.name}", so visitors arrive ${w.y > s.feet + 1.5 ? 'under' : 'in the'} water. Move it until its edge is in front of the start. Water is about 10 m wide at scale 1 (not measured in MUD).`); }
  }
  // Two things in one place.
  const twice = new Set(), core = t => { const l = [...t.parts].filter(([n]) => t.kit !== 'tree' || /^trunk/.test(n)).map(x => x[1]); return l.length ? l : [...t.parts.values()]; }, shapes = all.filter(t => !ALONE.includes(t.kit)).map(t => { const l = core(t), poly = outline(l); return { t, poly, size: area(poly), y: range(l), xs: [0, 1].map(k => [Math.min(...poly[0][0].map(p => p[k])), Math.max(...poly[0][0].map(p => p[k]))]), ...(t.kit === 'sign' || t.kit === 'photo_frame' ? { way: t.way } : {}) }; }).sort((a, b) => a.xs[0][0] - b.xs[0][0]);
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length && shapes[j].xs[0][0] < shapes[i].xs[0][1]; j++) {
    const [a, b] = [shapes[i], shapes[j]], twins = a.t.kit === b.t.kit; if (!twins && !(SOLID.includes(a.t.kit) && SOLID.includes(b.t.kit))) continue; if (Math.min(a.xs[1][1], b.xs[1][1]) <= Math.max(a.xs[1][0], b.xs[1][0])) continue;
    const high = Math.min(a.y[1], b.y[1]) - Math.max(a.y[0], b.y[0]); if (high < 0.5 * Math.min(a.y[1] - a.y[0], b.y[1] - b.y[0]) || (a.way && b.way && a.way[0] * b.way[0] + a.way[1] * b.way[1] < 0.5)) continue;
    const both = area(intersection(a.poly, b.poly)); if (twins ? both < 0.5 * (a.size + b.size - both) : both < 0.5 * Math.min(a.size, b.size)) continue; add('notice', 69, 'same place', [a.t.name, b.t.name], `"${a.t.name}" and "${b.t.name}" stand in the same place. Move or remove one.`); twice.add(a.t).add(b.t);
  }
  for (const r of all.filter(t => t.kit === 'room')) {
    // Through a wall: seen on both sides of it. What only touches a wall, or looks over it, is fine.
    const walls = [...r.parts].filter(([n]) => /_wall_\d+$/.test(n) || n === 'roof').map(x => x[1]), told = new Set();
    for (const t of all) if (THROUGH.includes(t.kit)) for (const s of t.parts.values()) { if (told.has(t)) break; if (shape(s.id) === 'Torus') continue; const w = walls.find(w => [0, 1, 2].every(k => Math.min(w.box.hi[k], s.box.hi[k]) - Math.max(w.box.lo[k], s.box.lo[k]) > 0.02) && pierced(w, s)); if (w) { told.add(t); const roof = w === r.parts.get('roof'); add('notice', 67, 'through a wall', [t.name, r.name], `"${t.name}" goes through ${roof ? 'the roof' : 'a wall'} of "${r.name}". Move it${roof ? ' out or make it smaller' : ' away from the wall'}.`); } }
    // The only way in.
    const doors = new Map(); for (const [n, s] of r.parts) { const m = /^((?:front|back|left|right)_door_\d+)_(left|right)$/.exec(n); if (m) doors.set(m[1], { ...doors.get(m[1]), [m[2]]: s }); } if (doors.size !== 1) continue; const { left: a, right: b } = [...doors.values()][0]; if (!a || !b) continue;
    const mid = s => [(s.box.lo[0] + s.box.hi[0]) / 2, (s.box.lo[2] + s.box.hi[2]) / 2], [p, q] = [mid(a), mid(b)], wide = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / wide, (q[1] - p[1]) / wide], floor = a.low, cover = [], names = [];
    for (const s of solid) { if (r.ids.has(s.id) || (twice.has(r) && of.get(s.id)?.kit === 'room') || s.low > floor + 1.4 || s.high < floor + 0.32) continue; const k = s.outline.map(c => [(c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1], (c[1] - p[1]) * u[0] - (c[0] - p[0]) * u[1]]), x = [Math.min(...k.map(c => c[0])), Math.max(...k.map(c => c[0]))], z = [Math.min(...k.map(c => c[1])), Math.max(...k.map(c => c[1]))]; if (x[1] < 0 || x[0] > wide || z[1] < -0.35 || z[0] > 0.35 || z[1] - z[0] < 0.12) continue; /* a door leaf or a curtain */ cover.push(x); const n = of.get(s.id)?.name ?? s.name; if (!names.includes(n)) names.push(n); }
    let free = 0, from = 0; for (const [x0, x1] of cover.sort((m, n) => m[0] - n[0])) { free = Math.max(free, x0 - from); from = Math.max(from, x1); } if (cover.length && Math.max(free, wide - from) < 0.45) add('notice', 79, 'door', [...names.slice(0, 3), r.name], `${list(names, 3)} ${names.length > 1 ? 'stand' : 'stands'} in the only door of "${r.name}". Keep about 1 m free in front of it, on both sides.`);
  }
}
/** Whether a shape shows on both faces of a flat wall, or is hidden in it altogether. */
function pierced(w, s) {
  const k = [0, 1, 2].reduce((a, b) => (w.size[b] < w.size[a] ? b : a)), lo = [], hi = [], pts = []; for (let i = 0; i < 8; i++) pts.push(w.local([0, 1, 2].map(n => (i >> n & 1 ? s.box.hi : s.box.lo)[n]))); for (const n of [0, 1, 2]) { lo[n] = Math.max(-w.size[n] / 2, Math.min(...pts.map(p => p[n]))); hi[n] = Math.min(w.size[n] / 2, Math.max(...pts.map(p => p[n]))); }
  const [a, b] = [0, 1, 2].filter(n => n !== k), N = 14, sides = [false, false]; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (const f of [0, 1]) { if (sides[f]) continue; const v = []; v[a] = lo[a] + (hi[a] - lo[a]) * i / N; v[b] = lo[b] + (hi[b] - lo[b]) * j / N; v[k] = (f ? 1 : -1) * (w.size[k] / 2 + 0.01); if (s.inside(w.world(v))) sides[f] = true; } return sides[0] && sides[1];
}
/** Names of what shows a file inside a group: with just one, the group's own name is clear enough. */
export function inGroup(doc, name, kinds = ['gltf-model', 'image', 'spawner']) { const E = doc.entities, g = Object.keys(E).filter(id => id !== doc.root && (E[id].name === name || E[id].name === renamed(name))); if (g.length !== 1) return []; return Object.values(E).filter(e => { if (!e.components.some(c => kinds.includes(c.name))) return false; let up = e.parent; for (let n = 0; up && up !== g[0] && n < 1e4; n++) up = E[up]?.parent; return up === g[0]; }).map(e => e.name); }
