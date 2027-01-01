import { line } from './say.mjs';
import { PlanError, toPolygon, inRing, union, minus, grow, shrink, inMulti, inPoly, distTo, area, worstJump, tile, triangulate, openRing, distToSegment, carefully, REACH } from './geometry.mjs';
import { readWalls } from './walls.mjs';

const fmt = p => `(${p[0]}, ${p[1]})`, cm = multi => union(multi.map(poly => poly.map(r => r.map(p => p.map(v => Math.round(v * 100) / 100))))); // MUD rounds floor corners to 1 cm
const shapes = (list = [], name) => { if (list.length > 5000) throw new PlanError(`${name} holds ${list.length} shapes; 5000 is the most. Merge them, or let the tool read them from a model.`); return list.map((s, i) => toPolygon(s.shape ?? s, `${name}[${i}]${s.name ? ` "${s.name}"` : ''}`)); };
const MARGIN = 0.05; // always kept between floor and a never zone, so that rounding can never make them touch
const rings = multi => multi.flatMap(poly => poly.map(openRing));
/** The nearest point of a part, or null when a straight step there would leave the floor, that is, go through a wall. */
function stepTo(p, part, floorRings) {
  let best = null; for (const r of rings([part])) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), q = [a[0] + t * dx, a[1] + t * dz], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!best || d < best.d) best = { d, q }; }
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  if (best) for (const r of floorRings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (side(p, best.q, a) * side(p, best.q, b) < 0 && side(a, b, p) * side(a, b, best.q) < 0) return null; }
  // Walking from a tight spot into the open, the room around you only grows. If it shrinks on the way, the step goes through a slit.
  if (best) { const room = q => { let m = Infinity; for (const r of floorRings) for (let i = 0; i < r.length; i++) m = Math.min(m, distToSegment(q, r[i], r[(i + 1) % r.length])); return m; }; let most = 0; for (let i = 0; i <= 24; i++) { const t = i / 24, c = room([p[0] + (best.q[0] - p[0]) * t, p[1] + (best.q[1] - p[1]) * t]); if (c < most - 0.008) return null; most = Math.max(most, c); } }
  return best;
}

/** Ways in that put people inside a closed zone without using the floor: starts, and waypoints, which anyone can click or reach with #name in the link. */
export const waysIn = (ways, zone) => ways.filter(w => !w.snaps && inMulti(w.at, grow(zone, MARGIN)));
export const wayText = (hits, name) => `${hits.slice(0, 5).map(w => `The ${w.kind} "${line(w.name, 60)}" at ${fmt(w.at.map(v => +v.toFixed(2)))}`).join(', ')} put${hits.length > 1 ? '' : 's'} people straight into "${name}", whatever the floor looks like. Move ${hits.length > 1 ? 'them' : 'it'} out or remove ${hits.length > 1 ? 'them' : 'it'}${hits.some(w => w.kind === 'waypoint') ? '; a waypoint can also be reached by adding # and its name to the link' : ''}.`;

/** Turn a plan into a proven floor. Pure: reads and writes nothing. `blocked` holds obstacles already widened by the clearance. */
export const planFloor = (plan, blocked = []) => carefully(() => solve(plan, blocked));
function solve(plan, blocked) {
  const { clearance = 0.2, min_width: minWidth = 0.4, visitors = 'any_size' } = plan, height = Math.round((plan.height ?? 0.02) * 100) / 100, range = REACH[visitors];
  const walls = union(shapes(plan.obstacles, 'obstacles')), doors = union(shapes(plan.openings, 'openings'));
  const never = (plan.never ?? []).map((n, i) => ({ name: n.name, rule: n.rule ?? 'no_crossing', zone: union([toPolygon(n.shape, `never[${i}] "${n.name}"`)]) }));
  let floor = union(shapes(plan.walk, 'walk'));
  floor = minus(minus(floor, grow(minus(walls, doors), clearance)), blocked);
  for (const n of never) floor = minus(floor, grow(n.zone, Math.max(clearance, MARGIN)));
  floor = cm(floor);
  const checks = [], notes = [], add = (name, ok, detail) => checks.push({ name, ok, ...(detail ? { detail } : {}) });
  const edge = 0.006, home = floor.find(poly => inPoly(plan.start, poly)) ?? floor.find(poly => distTo(plan.start, [poly]) < edge); // a place right on the edge counts, whichever side
  add('start is on the floor', !!home, home ? undefined : `${fmt(plan.start)} is ${floor.length ? distTo(plan.start, floor).toFixed(2) + ' m from the nearest floor' : 'not near any floor; nothing walkable is left'}. Move the start, or make obstacles or clearance smaller there.`);
  const dropped = floor.filter(p => p !== home), { tiles, outline: kept } = tile(home ? [home] : []); // from here on, exactly what gets written
  // A place counts as reached when the part wide enough to walk in, nearest to it, is the same part that is nearest to the start.
  const core = shrink(kept, Math.max(0, minWidth / 2 - 0.001)), walls2 = rings(kept), part = p => { let b = -1, d = Infinity; core.forEach((c, i) => { const s = inPoly(p, c) ? { d: 0 } : stepTo(p, c, walls2); if (s && s.d < d) { d = s.d; b = i; } }); return d <= minWidth * 0.75 + 0.02 ? b : -1; }, homePart = kept.length ? part(plan.start) : -1;
  if (home) add('start has room to walk away', homePart >= 0, homePart >= 0 ? undefined : `${fmt(plan.start)} sits in a spot narrower than ${minWidth} m. Move it into the open.`);
  for (const r of plan.reach ?? []) {
    const on = inMulti(r.at, kept) || distTo(r.at, kept) < edge, ok = on && homePart >= 0 && part(r.at) === homePart;
    const why = !on ? (inMulti(r.at, dropped) ? 'it is in a part that is cut off from the start. Add an opening in the wall between them, or make the clearance smaller if there is a narrow door.' : `it is ${kept.length ? distTo(r.at, kept).toFixed(2) : '?'} m from the floor: inside an obstacle, its clearance or a never zone.`) : `every way there is narrower than ${minWidth} m once ${clearance.toFixed(2)} m is kept free on each side. Widen the opening or lower the clearance.`;
    add(`can walk to ${r.name ?? fmt(r.at)}`, ok, ok ? undefined : `${fmt(r.at)}: ${why}`);
  }
  for (const w of (plan.ways ?? []).filter(w => w.kind === 'start' && !w.snaps)) { const d = kept.length ? distTo(w.at, kept) : Infinity, ok = d < 0.3; add(`visitors who arrive at "${line(w.name, 60)}" stand on this floor`, ok, ok ? undefined : `The world puts people at ${fmt(w.at.map(v => +v.toFixed(2)))}, ${Number.isFinite(d) ? `${d.toFixed(1)} m from the floor made here` : 'and there is no floor'}. Move that start onto the floor, or give its place as "start".`); }
  for (const n of never) {
    if (plan.ways) { const hits = waysIn(plan.ways, n.zone); add(`no start or waypoint puts people in "${n.name}"`, !hits.length, hits.length ? wayText(hits, n.name) : undefined); }
    if (n.rule === 'no_standing') { add(`nobody can stand in "${n.name}"`, !kept.some(p => area(minus([p], n.zone)) < area([p]) - 1e-9), undefined); continue; }
    const jump = worstJump(kept, n.zone, range);
    if (!jump && visitors === 'normal_size' && worstJump(kept, n.zone, REACH.any_size)) notes.push(`"${n.name}" holds for normal-size visitors only. Someone who types /grow in the chat jumps further and can pass over it.`);
    add(`nobody can stand in or jump over "${n.name}"`, !jump, jump ? `A ${jump.length.toFixed(1)} m jump from ${fmt(jump.from)} to ${fmt(jump.to)} passes over it or within ${Math.max(0.1, jump.margin).toFixed(1)} m. Ways out: if people may walk round it, such as an exhibit, use rule "no_standing"; remove the floor on one side, so that one straight line separates all floor from the zone; move what people want to see to the near side; or let visitors enter at a Way Point (marked as spawn) with Disable Teleporting on.${visitors === 'any_size' && jump.length > REACH.normal_size ? ' Only enlarged visitors (/grow) can jump this far; set visitors to "normal_size" to accept that.' : ''}` : undefined);
  }
  const mesh = triangulate(tiles);
  return { ok: checks.every(c => c.ok), checks, notes, mesh, height, floor: kept, removed: dropped.map(p => ({ area_m2: +area([p]).toFixed(1), near: p[0][0] })).filter(d => d.area_m2 >= 0.1).sort((a, b) => b.area_m2 - a.area_m2), stats: { area_m2: +area(kept).toFixed(1), triangles: mesh.index.length / 3, points: mesh.verts.length } };
}

/** The way out when a place lies on something raised. */
const front = s => `People can only stand in front of it: take this place out of "reach", or put it at the edge in front.${area([[s.outline]]) >= 2 ? ' A performer can only stand "in" it, at floor height.' : ''}`;
/** The same, with solid things read from .glb models first. */
export async function floorFrom({ models = [], ignore_objects: ignore = [], solids = [], ...plan }) {
  const h0 = Math.round((plan.height ?? 0.02) * 100) / 100, tall = solids.filter(s => s.high > h0 + 0.3 && s.low < h0 + 1.9), skip = s => ignore.some(t => s.name.toLowerCase().includes(t.toLowerCase())), used = tall.filter(s => !skip(s)), left = tall.filter(skip);
  if (solids.length) { const r = await floorFrom({ ...plan, models, ignore_objects: ignore, obstacles: [...(plan.obstacles ?? []), ...used.map(s => s.outline)] }); r.notes.push(`Took ${used.length} box${used.length === 1 ? '' : 'es'} from the project file as solid.`);
    if (plan.openings?.length) { const cut = union(shapes(plan.openings, 'openings')), hit = used.filter(s => { const o = [[s.outline]]; return area(o) - area(minus(o, cut)) > 0.01; }); if (hit.length) r.notes.push(`The openings cut through ${hit.slice(0, 10).map(s => `"${line(s.name, 60)}"`).join(', ')}${hit.length > 10 ? ` and ${hit.length - 10} more` : ''}. Make them smaller if that is not meant.`); }
    if (left.length) { r.notes = r.notes.filter(n => !/so nothing was ignored/.test(n)); r.notes.push(`Ignored in the project file: ${left.slice(0, 10).map(s => s.name).join(', ')}${left.length > 10 ? ` and ${left.length - 10} more` : ''}.`); } else if (ignore.length && !models.length) r.notes.push(`No object name contains ${ignore.map(i => `"${i}"`).join(' or ')}, so nothing was ignored.`);
    // This floor is one flat level. That people stand on top of something raised is never proved by it.
    for (const p of plan.reach ?? []) { const c = r.checks.find(x => x.ok && x.name === `can walk to ${p.name ?? fmt(p.at)}`), on = c && tall.filter(s => inRing(p.at, s.outline) && shrink([[s.outline]], 0.15).length /* nobody stands on a curtain */).sort((a, b) => b.high - a.high)[0]; if (on) Object.assign(c, { ok: false, detail: `People get to ${fmt(p.at)} at floor height only, not on top of "${on.name}", which is ${(on.high - h0).toFixed(2)} m higher. This floor is flat and proves no way up. ${front(on)}` }); }
    for (const p of plan.reach ?? []) {
      const c = r.checks.find(x => x.name === `can walk to ${p.name ?? fmt(p.at)}`), here = solids.filter(s => inRing(p.at, s.outline) && shrink([[s.outline]], 0.15).length).sort((a, b) => b.high - a.high); if (!c) continue;
      const on = !c.ok && !/on top of/.test(c.detail) && here.find(s => used.includes(s)); if (on && on.high < h0 + 2.1) c.detail = `${fmt(p.at)} is on "${on.name}", ${(on.high - h0).toFixed(2)} m higher than this flat floor, and nobody can climb up. ${front(on)}`;
      const low = here.find(s => s.high <= h0 + 0.3); if (c.ok && low && low.high >= h0 + 0.05) r.notes.push(`At ${p.name ?? fmt(p.at)} feet sink ${(low.high - h0).toFixed(2)} m into "${low.name}", because it is that much higher than this flat floor. Make it lower if that shows.`);
    }
    r.ok = r.checks.every(c => c.ok); return r; }
  if (!models.length) return planFloor(plan);
  const clearance = plan.clearance ?? 0.2, height = Math.round((plan.height ?? 0.02) * 100) / 100, pts = shapes(plan.walk, 'walk').flat(2), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), pad = clearance + 1, lim = (a, f) => a.reduce((m, v) => f(m, v));
  const bounds = [lim(xs, Math.min) - pad, lim(xs, Math.max) + pad, lim(zs, Math.min) - pad, lim(zs, Math.max) + pad];
  if (Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2]) > 600) throw new PlanError('The walk area is over 600 m wide, too big to read walls from a model precisely. Split the world, or list the obstacles yourself.');
  const openings = union(shapes(plan.openings, 'openings')), w = c => readWalls(models, { bounds, low: height + 0.3, high: height + 1.9, ignore, openings, grow: c }), walls = await w(clearance), r = planFloor(plan, walls.blocked);
  const skipped = walls.info.flatMap(i => i.ignored);
  r.notes.push(`Read ${walls.info.reduce((s, i) => s + i.triangles, 0).toLocaleString('en')} triangles from ${models.length} model${models.length > 1 ? 's' : ''}; everything between ${(height + 0.3).toFixed(1)} and ${(height + 1.9).toFixed(1)} m high counts as solid (${walls.area_m2} m2).${skipped.length ? ` Ignored: ${skipped.slice(0, 10).join(', ')}.` : ''} The models are taken to stand at 0, 0, 0, unturned and at scale 1 in MUD.`);
  if (walls.opened_m2 > 0.02) r.notes.push(`The openings cut ${walls.opened_m2} m2 out of what the models hold.`); if (walls.huge) r.notes.push(`${walls.huge} object${walls.huge > 1 ? 's are' : ' is'} too detailed to see whether ${walls.huge > 1 ? 'they are' : 'it is'} solid inside. Keep openings no deeper than the wall there.`);
  if (walls.cell <= 0.021 && r.checks.some(c => !c.ok && /narrower than/.test(c.detail))) r.notes.push('Walls read from a model make a door count as up to 8 cm narrower than it is. A door that just fits needs a smaller clearance, or the walls given as obstacles.');
  if (walls.cell > 0.021) r.notes.push(`The area is large, so walls were read in steps of ${Math.round(walls.cell * 100)} cm and doors count as up to ${Math.round(walls.cell * 400)} cm narrower. For exact doors, work on a smaller walk area.`);
  if (ignore.length && !skipped.length) r.notes.push(`No object name contains ${ignore.map(i => `"${i}"`).join(' or ')}, so nothing was ignored. inspect_model lists the names.`);
  if (!r.ok && clearance > 0.06 && r.checks.some(c => !c.ok && /walk to/.test(c.name))) for (const c of [0.1, 0.05]) { if (c < clearance && planFloor({ ...plan, clearance: c }, (await w(c)).blocked).ok) { r.notes.push(`Every check passes with clearance ${c}.`); break; } }
  return r;
}
export { PlanError };
