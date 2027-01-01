// What a world asks of a visitor's device, next to the advice in MUD's publish check.
import { slim, triangles } from './shapes.mjs';
import { stateOf } from './place.mjs';
export const ADVICE = { triangles: 50000, materials: 25, lights: 3 };
const part = (e, n) => e.components.find(c => c.name === n)?.props, say = n => Math.round(n).toLocaleString('en');

/** Shapes and triangles of a project, and the cheapest way to fewer when MUD's advice is passed. Models are not counted: their files are elsewhere. */
export function costOf(doc) {
  const E = doc.entities, state = stateOf(doc), top = id => { let k = id, n = 0; while (E[k].parent && E[k].parent !== doc.root && n++ < 99) k = E[k].parent; return E[k].name; }, by = new Map(), plain = []; let shapes = 0, total = 0, models = 0, texts = 0;
  for (const [id, e] of Object.entries(E)) {
    if (id === doc.root || state(id) < 2) continue; if (part(e, 'gltf-model') || part(e, 'spawner')) models++; if (part(e, 'text')) texts++; const p = part(e, 'primitive-shape'); if (!p?.geometryParameters) continue;
    const n = triangles(p.geometryType, p.geometryParameters), s = part(e, 'transform')?.scale, { widthSegments, heightSegments, radialSegments, tubularSegments, ...size } = p.geometryParameters, less = /Sphere|Cylinder|Cone|^Torus$/.test(p.geometryType) ? n - triangles(p.geometryType, { ...p.geometryParameters, ...slim(p.geometryType, size, s ? [s.x, s.y, s.z] : 1) }) : 0;
    shapes++; total += n; const t = top(id), b = by.get(t) ?? { shapes: 0, triangles: 0 }; b.shapes++; b.triangles += n; by.set(t, b); if (less > 0) plain.push([e.name, less]);
  }
  const big = [...by].sort((a, b) => b[1].triangles - a[1].triangles), many = [...by].sort((a, b) => b[1].shapes - a[1].shapes), warnings = [], notes = [`Cost: ${say(shapes)} shapes, ${say(total)} triangles (MUD advises at most ${say(ADVICE.triangles)}).${texts ? ` ${texts} texts` : ''}${texts && models ? ' and' : ''}${models ? ` ${models} model${models > 1 ? 's' : ''}` : ''}${texts || models ? ' come on top.' : ''}`];
  if (total > ADVICE.triangles) {
    const save = plain.reduce((s, p) => s + p[1], 0), fix = total - save <= ADVICE.triangles || save > total * 0.3 ? `Cheapest fix: leave widthSegments, heightSegments and radialSegments out for ${plain.length > 1 ? `${plain.length} round shapes` : `"${plain[0][0]}"`} (${plain.sort((a, b) => b[1] - a[1]).slice(0, 3).map(p => p[0]).join(', ')}${plain.length > 3 ? ', ...' : ''}); that saves ${say(save)}.` : `Cheapest fix: fewer copies or fewer parts in "${big[0][0]}", which holds ${say(big[0][1].triangles)}.`;
    warnings.push(`${say(total)} triangles; MUD advises at most ${say(ADVICE.triangles)} in a scene. ${fix}`);
  }
  if (shapes) notes.push(`Colours of basic shapes are no worry: MUD's own check counted 3 materials in a whole world of ready-made things. Models bring their own; MUD advises at most ${ADVICE.materials}.`);
  if (shapes > 600) notes.push(`MUD gives no limit for the number of shapes; over about 600 is this tool's own sign to try it on a phone.${many[0][1].shapes > shapes / 10 ? ` The most are in "${many[0][0]}" (${say(many[0][1].shapes)}).` : ''}`);
  return { shapes, triangles: total, warnings, notes };
}
