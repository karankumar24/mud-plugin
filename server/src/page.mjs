// Runs inside the visited page. Self-contained: it is sent as text. Changes only this visitor's own view.
export function install() {
  const q = s => document.querySelector(s), S = q('a-scene').systems, C = S['hubs-systems'].characterController, nav = S.nav;
  const rig = q('#avatar-rig').object3D, pov = q('#avatar-pov-node').object3D, V3 = window.THREE.Vector3;
  const wait = ms => new Promise(r => setTimeout(r, ms)), r2 = a => a.map(n => +n.toFixed(2));
  const pos = () => r2(rig.getWorldPosition(new V3()).toArray());
  const yaw = () => { const v = pov.getWorldDirection(new V3()); return Math.atan2(-v.z, -v.x); };
  const turn = (x, z, pitch = 0) => { const want = Math.atan2(z, x); let e = want - yaw(); e = Math.atan2(Math.sin(e), Math.cos(e)); pov.rotation.set(pitch, pov.rotation.y - e, 0); pov.matrixNeedsUpdate = true; return Math.abs(e); };
  const face = async (x, z, pitch) => { pov.rotation.set(0, pov.rotation.y, 0); pov.matrixNeedsUpdate = true; await wait(60); for (let i = 0; i < 20 && turn(x, z, 0) > 0.03; i++) await wait(50); turn(x, z, pitch); await wait(80); };
  const send = (n, k) => document.body.dispatchEvent(new KeyboardEvent(n, { key: k, code: 'Key' + k.toUpperCase(), bubbles: true }));
  const press = async (k, ms) => { send('keydown', k); await wait(ms); send('keyup', k); await wait(120); return pos(); };
  const put = async (x, z) => { C.teleportTo(new V3(x, 0.05, z)); await wait(450); return pos(); };
  const zone = () => nav.pathfinder.zones.character;
  const tele = () => q('#gaze-teleport').components.teleporter;
  const jump = async hold => {
    const c = q('canvas.a-canvas') || q('canvas'), m = (n, b) => c.dispatchEvent(new MouseEvent(n, { clientX: innerWidth / 2, clientY: innerHeight / 2, button: 2, buttons: b, bubbles: true, cancelable: true }));
    const from = pos(); m('mousedown', 2); await wait(hold); const hit = !!tele().hit; m('mouseup', 0); await wait(450); const to = pos();
    return { from, to, hit, moved: Math.hypot(to[0] - from[0], to[2] - from[2]) > 0.3 };
  };
  const floor = () => { const z = zone(); if (!z) return null; return { verts: z.vertices.map(v => [+v.x.toFixed(4), +v.z.toFixed(4)]), heights: [Math.min(...z.vertices.map(v => v.y)), Math.max(...z.vertices.map(v => v.y))], pieces: z.groups.map(g => g.map(n => n.vertexIds)) }; };
  const walkTo = async (x, z, limit) => {
    const P = nav.pathfinder, a = rig.getWorldPosition(new V3()), goal = new V3(x, a.y, z), g = P.getGroup('character', a);
    const path = P.findPath(a, goal, 'character', g) || [goal], t0 = performance.now(); let last = pos(), since = t0, points = 0;
    send('keydown', 'w');
    try {
      for (const w of path) {
        points++;
        for (;;) {
          const p = pos(), d = Math.hypot(w.x - p[0], w.z - p[2]); if (d < 0.35) break;
          turn(w.x - p[0], w.z - p[2]); await wait(40); const now = performance.now();
          if (Math.hypot(p[0] - last[0], p[2] - last[2]) > 0.15) { last = p; since = now; }
          if (now - since > 2500) return { arrived: false, why: 'blocked', at: p };
          if (now - t0 > limit) return { arrived: false, why: 'out of time', at: p };
        }
      }
    } finally { send('keyup', 'w'); await wait(200); }
    const p = pos(); return { arrived: Math.hypot(x - p[0], z - p[2]) < 0.5, why: 'no path on the floor leads there', at: p, points };
  };
  const tryFloor = (verts, index) => {
    const T = window.THREE, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(verts.flat()), 3)); g.setIndex(index); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); m.visible = false; if (nav.mesh && nav.mesh.parent) nav.mesh.parent.remove(nav.mesh); nav.loadMesh(m, 'character'); C.navGroup = null; C.navNode = null;
  };
  const resize = async cmd => { const d = q('#avatar-rig').messageDispatch; if (!d) return null; for (let i = 0; i < 10; i++) { d.dispatch(cmd); await wait(40); } await wait(300); return +rig.scale.x.toFixed(4); };
  const size = async s => { rig.scale.setScalar(s); rig.matrixNeedsUpdate = true; await wait(200); };
  // Starts and waypoints of the running world. Null when this page keeps them somewhere else.
  const ways = () => { const all = [...document.querySelectorAll('[waypoint]')].filter(e => e.object3D && e.components?.waypoint); if (!all.length) return null; return all.map(e => { const d = e.components.waypoint.data ?? {}, p = e.object3D.getWorldPosition(new V3()); return { name: String(e.object3D.name || e.className || e.id || 'without a name').slice(0, 60), kind: d.canBeSpawnPoint ? 'start' : 'waypoint', at: r2([p.x, p.z]), snaps: !!d.snapToNavMesh }; }); };
  const rights = () => { const h = (window.APP || {}).hub; return h && h.member_permissions ? { ...h.member_permissions } : null; };
  window.__visit = { pos, face, press, put, jump, floor, walkTo, tryFloor, resize, size, ways, rights, flying: () => !!C.fly };
}
