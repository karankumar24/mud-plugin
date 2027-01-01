// The nine basic shapes of a primitive, with the measures MUD's editor shows for each (read in the editor, January 2027). Box has MUD's own defaults; the other sizes are this tool's.
const T = 6.28318;
export const SHAPES = {
  Box: { width: 2, height: 2, depth: 2, widthSegments: 1, heightSegments: 1, depthSegments: 1 },
  Sphere: { radius: 0.5, widthSegments: 32, heightSegments: 16, phiStart: 0, phiLength: T, thetaStart: 0, thetaLength: 3.14159 },
  Cylinder: { radiusTop: 0.5, radiusBottom: 0.5, height: 1, radialSegments: 32, heightSegments: 1, openEnded: false, thetaStart: 0, thetaLength: T },
  Cone: { radius: 0.5, height: 1, radialSegments: 32, heightSegments: 1, openEnded: false, thetaStart: 0, thetaLength: T },
  Plane: { width: 1, height: 1, widthSegments: 1, heightSegments: 1 },
  Octahedron: { radius: 0.5, detail: 0 },
  Ring: { innerRadius: 0.25, outerRadius: 0.5, thetaSegments: 32, phiSegments: 1, thetaStart: 0, thetaLength: T },
  Torus: { radius: 0.4, tube: 0.1, radialSegments: 12, tubularSegments: 48, arc: T },
  TorusKnot: { radius: 0.3, tube: 0.08, tubularSegments: 64, radialSegments: 8, p: 2, q: 3 },
};
const circle = (r, y, n = 24) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * T) * r, y, Math.sin(i / n * T) * r]), block = (x, y, z) => [-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(c => [a * x, b * y, c * z])));
/** A shape as outer points and a test for "is this point inside", both in its own axes. Flat and ring shapes count as their bounding block. */
export function solidOf(type, given) {
  const g = { ...SHAPES[type], ...given }, wide = 1 / Math.cos(Math.PI / 24), box = (x, y, z) => ({ points: block(x, y, z), inside: v => Math.abs(v[0]) < x && Math.abs(v[1]) < y && Math.abs(v[2]) < z });
  switch (type) {
    case 'Box': return box(g.width / 2, g.height / 2, g.depth / 2);
    case 'Plane': return box(g.width / 2, g.height / 2, 0.005);
    case 'Ring': { const r = Math.max(g.innerRadius, g.outerRadius); return box(r, r, 0.005); }
    case 'Torus': return box(g.radius + g.tube, g.radius + g.tube, g.tube);
    case 'TorusKnot': return box(g.radius * 1.5 + g.tube, g.radius * 1.5 + g.tube, g.radius * 0.5 + g.tube);
    case 'Octahedron': { const r = g.radius; return g.detail > 0 ? solidOf('Sphere', { radius: r }) : { points: [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]], inside: v => Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) < r }; }
    case 'Sphere': { const r = g.radius, k = r * wide * wide; /* grown until the flat faces between the points lie outside the ball */ return { points: [[0, k, 0], [0, -k, 0], ...[-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75].flatMap(a => circle(k * Math.cos(a * Math.PI / 180), k * Math.sin(a * Math.PI / 180)))], inside: v => Math.hypot(...v) < r }; }
    case 'Cylinder': case 'Cone': { const top = type === 'Cone' ? 0 : g.radiusTop, low = type === 'Cone' ? g.radius : g.radiusBottom, h = g.height / 2; return { points: [...circle(top * wide, h), ...circle(low * wide, -h)], inside: v => Math.abs(v[1]) < h && Math.hypot(v[0], v[2]) < low + (top - low) * (v[1] + h) / (2 * h) }; }
    default: return null;
  }
}

const even = (n, low, high) => Math.min(high, Math.max(low, 2 * Math.round(n / 2)));
/** The measures given, with fewer corners on round parts too small for anyone to see them. Corners that were asked for stay. */
export function slim(type, given = {}, scale = 1) {
  const k = Math.max(...[scale].flat().map(Math.abs)), g = { ...SHAPES[type], ...given }, fine = r => 32 * Math.sqrt(Math.min(1, r * k / 0.5));
  const want = { Sphere: () => { const n = even(fine(g.radius), 8, 32); return { widthSegments: n, heightSegments: Math.max(6, n / 2) }; }, Cylinder: () => ({ radialSegments: even(fine(Math.max(g.radiusTop, g.radiusBottom)), 6, 32) }), Cone: () => ({ radialSegments: even(fine(g.radius), 6, 32) }), Torus: () => ({ radialSegments: even(12 * Math.sqrt(Math.min(1, g.tube * k / 0.1)), 6, 12), tubularSegments: even(48 * Math.sqrt(Math.min(1, g.radius * k / 0.4)), 12, 48) }) }[type];
  return want ? { ...want(), ...given } : { ...given };
}
/** Triangles of a shape, counted as three.js builds it. */
export function triangles(type, given) {
  const g = { ...SHAPES[type], ...given }, n = Math.round, rings = g.radialSegments;
  switch (type) {
    case 'Box': return 4 * (g.widthSegments * g.heightSegments + g.widthSegments * g.depthSegments + g.heightSegments * g.depthSegments);
    case 'Sphere': { const w = Math.max(3, n(g.widthSegments)), h = Math.max(2, n(g.heightSegments)); return 2 * w * h - (g.thetaStart > 0 ? 0 : w) - (g.thetaStart + g.thetaLength < Math.PI ? 0 : w); }
    case 'Cylinder': case 'Cone': { const top = type === 'Cone' ? 0 : g.radiusTop, low = type === 'Cone' ? g.radius : g.radiusBottom, h = g.heightSegments; return rings * (2 * h - (top > 0 ? 0 : 1) - (low > 0 ? 0 : 1)) + (g.openEnded ? 0 : (top > 0 ? rings : 0) + (low > 0 ? rings : 0)); }
    case 'Plane': return 2 * g.widthSegments * g.heightSegments;
    case 'Octahedron': return 8 * (g.detail + 1) ** 2;
    case 'Ring': return 2 * g.thetaSegments * g.phiSegments;
    case 'Torus': case 'TorusKnot': return 2 * g.radialSegments * g.tubularSegments;
    default: return 0;
  }
}
