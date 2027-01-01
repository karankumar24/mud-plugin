// Polygon arithmetic on whole numbers (Clipper), so that touching and nearly touching shapes cannot break it.
// A "multi" is [[outer, hole, ...], ...]; every ring is closed (first corner repeated at the end). 1 unit = 1 m, kept to 0.1 mm.
import C from 'clipper-lib';
const K = 1e4, into = ring => ring.map(p => ({ X: Math.round(p[0] * K), Y: Math.round(p[1] * K) })), back = path => { const r = path.map(p => [p.X / K, p.Y / K]); r.push([...r[0]]); return r; };
const paths = m => m.flatMap(poly => C.Clipper.SimplifyPolygons(poly.map(into), C.PolyFillType.pftEvenOdd)); // outlines one way round, holes the other
function run(type, a, b) {
  if (!a.length) return [];
  const c = new C.Clipper(), tree = new C.PolyTree(); c.StrictlySimple = true;
  c.AddPaths(a, C.PolyType.ptSubject, true); if (b) c.AddPaths(b, C.PolyType.ptClip, true);
  if (!c.Execute(type, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero)) throw new Error('clipping failed');
  return C.JS.PolyTreeToExPolygons(tree).map(e => [e.outer, ...e.holes].filter(r => r.length > 2).map(back)).filter(p => p.length);
}
const norm = m => (m.length && typeof m[0][0]?.[0] === 'number' ? [m] : m); // one polygon or many
export const unionAll = list => run(C.ClipType.ctUnion, list.flatMap(m => paths(norm(m))));
export const union = (...list) => unionAll(list);
export const difference = (a, ...b) => run(C.ClipType.ctDifference, paths(norm(a)), b.flatMap(m => paths(norm(m))));
export const intersection = (a, b) => run(C.ClipType.ctIntersection, paths(norm(a)), paths(norm(b)));
/** Widens (d > 0) or narrows (d < 0) by d metres, with square corners: never less than asked. */
export function offset(multi, d) {
  const o = new C.ClipperOffset(3, 0.001 * K), out = []; o.AddPaths(paths(multi), C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(out, d * K);
  return out.length ? run(C.ClipType.ctUnion, out) : [];
}
