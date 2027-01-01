// Where things in a project file really stand, with groups, turns and scales worked out.
import { area, hull, minus } from './geometry.mjs';
import { solidOf } from './shapes.mjs';
import { line } from './say.mjs';
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
/** Turns are applied in x, y, z order, as in three.js. */
function matrix({ position: p, rotation: q, scale: s }) { const [a, b] = [Math.cos(q.x), Math.sin(q.x)], [c, d] = [Math.cos(q.y), Math.sin(q.y)], [e, f] = [Math.cos(q.z), Math.sin(q.z)]; return [c * e * s.x, (a * f + b * e * d) * s.x, (b * f - a * e * d) * s.x, 0, -c * f * s.y, (a * e - b * f * d) * s.y, (b * e + a * f * d) * s.y, 0, d * s.z, -b * c * s.z, a * c * s.z, 0, p.x, p.y, p.z, 1]; }
export const at = (m, [x, y, z]) => [0, 1, 2].map(k => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
export function placed(doc) {
  const memo = new Map(), part = (e, n) => e.components.find(c => c.name === n);
  const world = id => { const chain = []; for (let k = id; k && k !== doc.root && !memo.has(k) && !chain.includes(k); k = doc.entities[k]?.parent) chain.push(k); for (const k of chain.reverse()) { const e = doc.entities[k], t = e && part(e, 'transform')?.props, m = t ? matrix(t) : null, up = e?.parent && e.parent !== doc.root ? memo.get(e.parent) ?? null : null; memo.set(k, m && up ? mul(up, m) : m ?? up); } return memo.get(id) ?? null; };
  return Object.entries(doc.entities).filter(([id]) => id !== doc.root).map(([id, e]) => ({ id, e, m: world(id), part: n => part(e, n) })).filter(o => o.m);
}
/** What of an object reaches a visitor, groups included: 2 all of it, 1 hidden in some group or by itself, 0 switched off in the editor. */
export const stateOf = doc => id => { let s = 2; for (let k = id, n = 0; k && k !== doc.root && n < 1e4; k = doc.entities[k]?.parent, n++) { const c = doc.entities[k]?.components ?? [], p = n => c.find(x => x.name === n)?.props; if (p('editor-settings')?.enabled === false) return 0; if (p('visible')?.visible === false) s = 1; } return s; };
/** World point to the object's own axes, also right under groups that are stretched and turned. */
export function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C, size = Math.hypot(a, d, g) * Math.hypot(b, e, h) * Math.hypot(c, f, i); if (!(Math.abs(det) > size * 1e-9) || !size) return null;
  const r = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / det); return p => { const x = p[0] - m[12], y = p[1] - m[13], z = p[2] - m[14]; return [0, 3, 6].map(k => r[k] * x + r[k + 1] * y + r[k + 2] * z); };
}
/** Basic shapes as solids: outline from above, lowest and highest point, and a test for points inside. */
export function solids(doc) {
  const state = stateOf(doc);
  return placed(doc).flatMap(o => {
    const p = o.part('primitive-shape')?.props; if (!p?.geometryParameters || state(o.id) < 2) return []; const k = solidOf(p.geometryType, p.geometryParameters); if (!k) return [];
    const c = k.points.map(v => at(o.m, v)), local = inverse(o.m); if (!local) return []; // squashed flat by a zero scale
    return [{ id: o.id, name: o.e.name, local, world: v => at(o.m, v), outline: hull(c.map(v => [v[0], v[2]])), low: Math.min(...c.map(v => v[1])), high: Math.max(...c.map(v => v[1])), inside: v => k.inside(local(v).map(n => n * 1.000001)) }];
  });
}
/** Every start and waypoint, seen from above. Snap to Floor Plan moves people to the floor, so those cannot put anyone off it. */
export function arrivals(doc) {
  const all = placed(doc).filter(o => (o.part('spawn-point') || o.part('waypoint')) && stateOf(doc)(o.id)).map(o => { const p = at(o.m, [0, 0, 0]), w = o.part('waypoint')?.props; return { name: o.e.name, kind: w ? 'waypoint' : 'start', at: [p[0], p[2]], snaps: !!w?.snapToNavMesh }; }), entry = placed(doc).some(o => stateOf(doc)(o.id) && (o.part('spawn-point') || o.part('waypoint')?.props.canBeSpawnPoint));
  return entry ? all : [...all, { name: 'none set, so people arrive at 0, 0, 0', kind: 'start', at: [0, 0], snaps: false }];
}
/** Things a visitor would notice at once: starts inside a wall or facing one, signs and pictures buried in a solid. */
export function sightProblems(doc) {
  const solid = solids(doc), out = [], state = stateOf(doc);
  for (const o of placed(doc)) {
    if (!state(o.id)) continue; const seen = state(o.id) === 2;
    // A directional light shines along its own +z (seen live). MUD says nothing when that points up, and the floor just stays dark.
    if (o.part('directional-light') && seen) { const a = at(o.m, [0, 0, 0]), d = at(o.m, [0, 0, 1]).map((v, k) => v - a[k]), up = d[1] / (Math.hypot(...d) || 1); if (up > -0.2) out.push(`"${o.e.name}" shines ${up > 0.02 ? 'from below the ground, so the floor stays dark' : up > -0.02 ? 'level with the ground, so the floor stays dark' : 'almost level with the ground, so the floor is dim'}. ${o.e.parent === doc.root ? 'Turn [-50, 135, 0] gives daylight from above.' : 'Take it out of its group and turn it [-50, 135, 0], because the group turns it too.'}`); }
    if (o.part('spot-light') && seen) { const a = at(o.m, [0, 0, 0]), d = at(o.m, [0, 0, 1]).map((v, k) => v - a[k]); if (d[1] / (Math.hypot(...d) || 1) > 0.35) out.push(`"${o.e.name}" points upwards, away from the floor. If that is not meant, ${o.e.parent === doc.root ? 'turn' : 'take it out of its group and turn'} it [90, 0, 0] to shine straight down.`); }
    const p = at(o.m, [0, 0, 0]), spawn = o.part('spawn-point') || o.part('waypoint')?.props.canBeSpawnPoint, shown = seen && (o.part('text') || o.part('image') || o.part('video') || o.part('pdf'));
    if (spawn) { const eye = [p[0], p[1] + 1.6, p[2]], f = at(o.m, [0, 0, 1]).map((v, k) => v - p[k]), l = Math.hypot(f[0], f[2]) || 1, hit = solid.find(b => b.inside([p[0], p[1] + 1, p[2]]) || b.inside(eye)); if (hit) { out.push(`Visitors arriving at "${o.e.name}" would stand inside "${hit.name}".`); continue; } for (let d = 0.01; d <= 1.5; d += 0.01) { const b = solid.find(s => s.inside([eye[0] + f[0] / l * d, eye[1], eye[2] + f[2] / l * d])); if (b) { out.push(`Visitors arriving at "${o.e.name}" would face "${b.name}", ${d.toFixed(1)} m away. Turn or move the start.`); break; } } }
    if (shown) { const b = solid.find(s => s.inside(p)); if (b) out.push(`"${o.e.name}" sits inside "${b.name}", so nobody can see it.`); }
  }
  return out;
}
const three = (v = 1) => (Array.isArray(v) ? v : [v, v, v]), own1 = o => { const v = a => ({ x: a[0], y: a[1], z: a[2] }); return matrix({ position: v(o.at ?? [0, 0, 0]), rotation: v((o.turn ?? [0, 0, 0]).map(n => n * Math.PI / 180)), scale: v(three(o.scale)) }); };
/** Where an object as make_world takes it really stands, groups included. `own` is where its parents are looked up. */
export function standing(o, own) { let m = own1(o); for (let up = o, n = 0; n < 50 && (up = own.find(x => x.name === up.parent)); n++) m = mul(own1(up), m); return at(m, [0, 0, 0]); }
/** Outlines from above of a list of objects as make_world takes them. `own` is where their parents are looked up. */
export function footprints(parts, { turn = [0, 0, 0], scale = [1, 1, 1] } = {}, own = parts) {
  const one = own1, by = new Map(own.map(o => [o.name, o])), outer = one({ turn, scale });
  const world = (o, n = 0) => { const up = n < 50 && by.get(o.in ?? o.parent); return up ? mul(world(up, n + 1), one(o)) : mul(outer, one(o)); }, outlines = parts.flatMap(o => { const k = o.type === 'primitive' && solidOf(o.settings?.geometryType ?? 'Box', o.settings?.geometryParameters); return k ? [hull(k.points.map(p => at(world(o), p)).map(p => [p[0], p[2]]))] : []; }).filter(l => l.length > 2);
  const all = outlines.flat(), lim = f => [0, 1].map(k => all.reduce((m, p) => f(m, p[k]), all.length ? all[0][k] : 0)); return { outlines, min: lim(Math.min), max: lim(Math.max), reach: all.reduce((m, p) => Math.max(m, Math.hypot(...p)), 0.05) };
}
/** What ready-made things in groups cut into now that they did not touch before: [name of the group, name of the other thing]. `names`: the groups that were made again. */
export function newCuts(before, after, names) {
  const top = doc => id => { let k = id; for (let n = 0; n < 1e4 && doc.entities[k]?.parent && doc.entities[k].parent !== doc.root; n++) k = doc.entities[k].parent; return k; }, box = s => [0, 1].map(k => [Math.min(...s.outline.map(p => p[k])), Math.max(...s.outline.map(p => p[k]))]);
  const cuts = doc => { const up = top(doc), all = solids(doc).map(s => ({ ...s, up: up(s.id), box: box(s) })), out = new Map(); for (const a of all) if (names.has(doc.entities[a.up].name)) for (const b of all) if (b.up !== a.up && Math.min(a.high, b.high) - Math.max(a.low, b.low) > 0.1 && [0, 1].every(k => Math.min(a.box[k][1], b.box[k][1]) - Math.max(a.box[k][0], b.box[k][0]) > 0.02) && !out.has(`${a.up} ${b.id}`)) { const A = [[a.outline]], B = [[b.outline]]; if (area(A) - area(minus(A, B)) > 0.01) out.set(`${a.up} ${b.id}`, [doc.entities[a.up].name, b.name]); } return out; };
  const old = cuts(before); return [...cuts(after)].filter(([k]) => !old.has(k)).map(x => x[1]);
}
/** Names of things that could block the way and that were added, taken away, moved or changed between two states of a project. */
export function movedSolids(before, after) {
  const list = doc => { const state = stateOf(doc), up = id => { const p = doc.entities[id].parent; return p && p !== doc.root ? doc.entities[p]?.name : undefined; }, n = v => (Math.round(v * 100) / 100 || 0).toFixed(2); return [...solids(doc).filter(s => s.high > 0.32 && s.low < 1.9).map(s => [`${s.outline.map(p => p.map(n))} ${n(s.low)} ${n(s.high)}`, s.name, up(s.id)]), ...placed(doc).filter(o => o.part('gltf-model') && state(o.id) === 2).map(o => [`${o.part('gltf-model').props.src} ${o.m.map(n)}`, o.e.name, up(o.id)])]; };
  const a = list(before), b = list(after), had = new Set(a.map(x => x[0])), has = new Set(b.map(x => x[0])), by = new Map();
  for (const [, name, group] of [...b.filter(x => !had.has(x[0])), ...a.filter(x => !has.has(x[0]))]) { const k = group ?? name; (by.get(k) ?? by.set(k, new Set()).get(k)).add(name); } return [...by].flatMap(([k, l]) => (l.size > 1 ? [k] : [...l])); // many parts of one group are told as the group
}
/** Box colliders are not read as solid: what they stop was never measured, so the person is told. */
export const blockers = doc => { const state = stateOf(doc), l = placed(doc).filter(o => o.part('box-collider') && state(o.id)).map(o => `"${line(o.e.name, 60)}"`); return l.length ? `${l.slice(0, 8).join(', ')}${l.length > 8 ? ` and ${l.length - 8} more` : ''}: box colliders are not counted as solid here. Give their place as obstacles if nobody should walk there.` : ''; };
/** Ground planes stretched for nothing. */
export const hugeGround = (doc, mine = () => true) => { const state = stateOf(doc), l = placed(doc).filter(o => o.part('ground-plane') && state(o.id) === 2 && mine(o.e) && Math.max(Math.hypot(...o.m.slice(0, 3)), Math.hypot(...o.m.slice(8, 11))) > 2.001).map(o => `"${o.e.name}"`); return l.length ? `${l.join(', ')} ${l.length > 1 ? 'are' : 'is'} scaled up. A ground_plane is already very large at scale 1, so that is not needed, and it can make surfaces flicker.` : ''; };
/** Whether walls stand there: three or more shapes, each from the floor to over a person's head and 1.5 m long. */
export const walled = doc => solids(doc).filter(s => s.low < 0.5 && s.high > 1.8 && s.outline.some(a => s.outline.some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.5))).length > 2;
/** Basic shapes stop nobody on MUD's own floor (SEEN in the editor: it runs straight through them). Said when something tall enough to bump into stands there and no custom floor is linked. */
export const walkThrough = doc => (!placed(doc).some(o => o.part('floor-plan')?.props.navMeshSrc) && solids(doc).some(s => s.high > 0.32 && s.low < 1.9) ? 'People walk straight through basic shapes, such as walls, tables and trees, on MUD\'s automatic floor. To keep them out of solid things and closed rooms, run make_floor with this file as "world".' : '');
