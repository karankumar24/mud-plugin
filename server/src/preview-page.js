// Runs in the hidden browser. Draws one project file with three.js. It can only fetch what preview.mjs hands it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FONT = 'Helvetica, Arial, "Noto Sans", sans-serif', FOV = 80, EYE = 1.6, GROUND = 4000;
const part = (e, n) => e.components.find(c => c.name === n)?.props, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, ...o });

const GEOMETRY = {
  Box: g => new THREE.BoxGeometry(g.width, g.height, g.depth),
  Sphere: g => new THREE.SphereGeometry(g.radius, g.widthSegments ?? 32, g.heightSegments ?? 16, g.phiStart, g.phiLength, g.thetaStart, g.thetaLength),
  Cylinder: g => new THREE.CylinderGeometry(g.radiusTop, g.radiusBottom, g.height, g.radialSegments, g.heightSegments, g.openEnded, g.thetaStart, g.thetaLength),
  Cone: g => new THREE.ConeGeometry(g.radius, g.height, g.radialSegments, g.heightSegments, g.openEnded, g.thetaStart, g.thetaLength),
  Plane: g => new THREE.PlaneGeometry(g.width, g.height),
  Octahedron: g => new THREE.OctahedronGeometry(g.radius, g.detail),
  Ring: g => new THREE.RingGeometry(g.innerRadius, g.outerRadius, g.thetaSegments, g.phiSegments, g.thetaStart, g.thetaLength),
  Torus: g => new THREE.TorusGeometry(g.radius, g.tube, g.radialSegments, g.tubularSegments, g.arc),
  TorusKnot: g => new THREE.TorusKnotGeometry(g.radius, g.tube, g.tubularSegments, g.radialSegments, g.p, g.q),
};

/** A striped, labelled stand-in: nobody should take it for the real thing. */
function placeholder(kind, name, why, flat) {
  const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#ffe9f4'; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = '#ff9fcb'; x.lineWidth = 22; for (let i = -512; i < 512; i += 64) { x.beginPath(); x.moveTo(i, 512); x.lineTo(i + 512, 0); x.stroke(); }
  x.strokeStyle = '#d6006c'; x.lineWidth = 16; x.strokeRect(8, 8, 496, 496); x.fillStyle = '#ffffff'; x.fillRect(30, 130, 452, 252); x.fillStyle = '#7a003d'; x.textAlign = 'center';
  const fit = (s, y, size) => { x.font = `bold ${size}px ${FONT}`; while (x.measureText(s).width > 430 && size > 20) x.font = `bold ${size -= 2}px ${FONT}`; while (x.measureText(s).width > 430) s = s.slice(0, -2); x.fillText(s, 256, y); };
  fit(kind.toUpperCase(), 190, 56); fit(name, 265, 48); fit(why, 340, 38);
  const m = new THREE.MeshBasicMaterial({ map: texture(c), side: THREE.DoubleSide, fog: false });
  return new THREE.Mesh(flat ? new THREE.PlaneGeometry(1, 1) : new THREE.BoxGeometry(1, 1, 1), m);
}

/** Text as a flat picture in a system font. Anchors, wrapping and line height follow MUD's settings; letter widths differ a little. */
function text(p) {
  const size = p.fontSize || 1, px = 96, x = canvas(1, 1).getContext('2d'), font = `${px}px ${FONT}`; x.font = font; x.letterSpacing = `${(p.letterSpacing || 0) * px}px`;
  // Like MUD's text: "auto" goes by the first letter that has a direction.
  const dir = p.direction === 'rtl' || p.direction === 'ltr' ? p.direction : RTL.test(String(p.text).match(/\p{L}/u)?.[0] ?? '') ? 'rtl' : 'ltr';
  const max = p.maxWidth > 0 && p.maxWidth < 9999 && p.whiteSpace !== 'nowrap' ? p.maxWidth / size * px : Infinity, lines = [];
  for (const para of String(p.text).slice(0, 5000).split('\n')) { let line = ''; for (const w of para.split(/(?<=\s)/)) { if (line && x.measureText((line + w).trimEnd()).width > max) { lines.push(line.trimEnd()); line = w; } else line += w; } lines.push(line); }
  const lh = (+p.lineHeight || 1.15) * px, wide = Math.max(1, ...lines.map(l => x.measureText(l).width)), W = max < Infinity ? max : wide, H = lh * lines.length, pad = px * 0.3;
  const k = Math.min(1, 4096 / (W + 2 * pad), 4096 / (H + 2 * pad)), c = canvas((W + 2 * pad) * k, (H + 2 * pad) * k), y = c.getContext('2d'); y.scale(k, k); y.font = font; y.letterSpacing = x.letterSpacing; y.textBaseline = 'middle'; y.direction = dir; y.textAlign = 'left'; y.fillStyle = p.color;
  const a = p.textAlign === 'center' ? 0.5 : p.textAlign === 'right' ? 1 : 0, ow = (typeof p.outlineWidth === 'string' ? parseFloat(p.outlineWidth) / 100 : (p.outlineWidth || 0) / size) * px;
  lines.forEach((l, i) => { const lx = pad + a * (W - y.measureText(l).width), ly = pad + lh * (i + 0.5); if (ow) { y.strokeStyle = p.outlineColor; y.lineWidth = ow * 2; y.lineJoin = 'round'; y.strokeText(l, lx, ly); } y.globalAlpha = p.fillOpacity ?? 1; y.fillText(l, lx, ly); y.globalAlpha = 1; });
  const u = size / px, w = (W + 2 * pad) * u, h = (H + 2 * pad) * u, g = new THREE.PlaneGeometry(w, h);
  const ax = { left: 0, center: 0.5, right: 1 }[p.anchorX] ?? 0.5, ay = { top: 0, 'top-baseline': 0, middle: 0.5, bottom: 1, 'bottom-baseline': 1 }[p.anchorY] ?? 0.5;
  g.translate((0.5 - ax) * W * u, (ay - 0.5) * H * u, 0);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
}

async function picture(url, p) {
  const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const r = t.image.height / t.image.width;
  const o = { map: t, side: THREE.DoubleSide, transparent: p.alphaMode === 'blend', alphaTest: p.alphaMode === 'mask' ? p.alphaCutoff : 0 };
  if (/360|equirect/i.test(p.projection ?? '')) return new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40).scale(-1, 1, 1), new THREE.MeshBasicMaterial({ ...o, side: THREE.FrontSide }));
  return new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1, 1 / r), Math.min(1, r)), new THREE.MeshBasicMaterial(o));
}

async function build(job) {
  const E = job.doc.entities, scene = new THREE.Scene(), nodes = new Map(), left = { placeholders: [], not_drawn: {}, approximate: new Set(), warnings: [] };
  const vague = s => left.approximate.add(s), skip = t => { left.not_drawn[t] = (left.not_drawn[t] ?? 0) + 1; }, loader = new GLTFLoader(), cache = new Map();
  const root = E[job.doc.root], fog = part(root, 'fog'); scene.background = new THREE.Color(part(root, 'background')?.color ?? '#aaaaaa');
  if (fog?.type === 'linear') scene.fog = new THREE.Fog(fog.color, fog.near, fog.far); if (fog?.type === 'exponential') scene.fog = new THREE.FogExp2(fog.color, fog.density);
  for (const [id, e] of Object.entries(E)) {
    if (id === job.doc.root) continue; const g = new THREE.Group(), t = part(e, 'transform'); g.name = e.name; nodes.set(id, g);
    if (t) { g.position.set(t.position.x, t.position.y, t.position.z); g.rotation.set(t.rotation.x, t.rotation.y, t.rotation.z, 'XYZ'); g.scale.set(t.scale.x, t.scale.y, t.scale.z); }
    g.visible = part(e, 'visible')?.visible !== false && part(e, 'editor-settings')?.enabled !== false;
  }
  for (const [id, g] of nodes) (nodes.get(E[id].parent) ?? scene).add(g);
  const seen = g => { for (let o = g; o; o = o.parent) if (!o.visible) return false; return true; };
  for (const [id, g] of nodes) {
    const e = E[id], P = n => part(e, n), sh = P('shadow'); let p, m; if (!seen(g)) { skip('hidden or disabled'); continue; }
    const missing = (kind, why, flat) => { left.placeholders.push({ name: e.name, kind, why }); return placeholder(kind, e.name, why, flat); };
    const light = (l, p) => { l.color.set(p.color); l.intensity = p.intensity; l.castShadow = !!p.castShadow; if (l.shadow) { l.shadow.mapSize.set(...p.shadowMapResolution.map(v => clamp(v, 64, 2048))); l.shadow.bias = p.shadowBias; l.shadow.radius = p.shadowRadius; } return l; };
    const aim = l => { l.target.position.set(0, 0, 1); l.add(l.target); l.position.set(0, 0, 0); return l; };
    if ((p = P('primitive-shape'))) { try { m = new THREE.Mesh(GEOMETRY[p.geometryType](p.geometryParameters ?? {}), mat(p.color, ['Plane', 'Ring'].includes(p.geometryType) ? { side: THREE.DoubleSide } : {})); } catch { m = missing(p.geometryType ?? 'shape', 'unknown shape'); } }
    else if ((p = P('ground-plane'))) { m = new THREE.Mesh(new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2), mat(p.color)); m.userData.endless = true; }
    else if ((p = P('text'))) { m = text(p); vague('Text uses a system font, so letter shapes and widths differ a little.'); if (RTL.test(p.text)) vague('Right-to-left writing is drawn with this computer\'s font. Nobody has tested how MUD\'s own font shows it: look at it in MUD, or use a picture of the sign.'); if (p.curveRadius) vague('Curved text is drawn flat.'); }
    else if ((p = P('gltf-model') ?? P('spawner'))) {
      const f = job.files[id];
      if (f?.url) try { if (!cache.has(f.url)) cache.set(f.url, loader.loadAsync(f.url)); const first = await cache.get(f.url); m = first.scene.clone(true); m.traverse(o => { if (o.isLight) o.visible = false; if (o.isSkinnedMesh) vague('Animated figures are shown in their rest pose.'); }); if (first.animations.length) vague('Animations are not played.'); const c = P('materialColor'); if (c?.enableMaterialColor) m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color?.set(c.materialColor); } }); } catch (x) { m = missing('model', /DRACO|meshopt|KTX2|basis/i.test(String(x?.message)) ? 'compressed, not readable here' : 'could not be read'); }
      else m = missing('model', f?.why ?? 'no local file given');
    }
    else if ((p = P('image'))) { const f = job.files[id]; if (f?.url) try { m = await picture(f.url, p); } catch { m = missing('image', 'could not be read', true); } else m = missing('image', f?.why ?? 'no local file given', true); }
    else if (P('video')) m = missing('video', 'not played here', true); else if (P('pdf')) m = missing('pdf', 'not shown here', true); else if (P('link')) m = missing('link', 'looks different in MUD', true); else if (P('ai-agent')) m = missing('AI agent', 'looks different in MUD', true); else if (P('particle-emitter')) m = missing('particles', 'not played here', true); else if (P('mirror')) m = missing('mirror', 'no reflection here', true);
    else if ((p = P('simple-water'))) { m = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), mat(p.color, { transparent: true, opacity: Math.min(0.8, p.opacity), roughness: 0.2 })); vague('Water is a flat still sheet, 10 m wide at scale 1; its real size has not been measured.'); }
    else if (P('skybox')) { const c = canvas(4, 256), x = c.getContext('2d'), s = x.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#4f8fd0'); s.addColorStop(0.5, '#dbe9f5'); s.addColorStop(1, '#dbe9f5'); x.fillStyle = s; x.fillRect(0, 0, 4, 256); scene.background = texture(c); scene.background.mapping = THREE.EquirectangularReflectionMapping; vague('The sky is a plain blue stand-in; MUD\'s sky settings are not worked out.'); }
    else if ((p = P('ambient-light'))) g.add(light(new THREE.AmbientLight(), p));
    else if ((p = P('hemisphere-light'))) g.add(new THREE.HemisphereLight(p.skyColor, p.groundColor, p.intensity));
    else if ((p = P('directional-light'))) g.add(aim(light(new THREE.DirectionalLight(), p)));
    else if ((p = P('point-light'))) { const l = light(new THREE.PointLight(), p); l.distance = p.range; g.add(l); }
    else if ((p = P('spot-light'))) { const l = aim(light(new THREE.SpotLight(), p)); l.distance = p.range; l.angle = clamp(p.outerConeAngle, 0.01, Math.PI / 2); l.penumbra = clamp(1 - p.innerConeAngle / l.angle, 0, 1); g.add(l); }
    else { const t = e.components.map(c => c.name).find(n => !['transform', 'visible', 'editor-settings', 'group', 'collidable', 'walkable'].includes(n)); if (t) skip(t); }
    if (m) { m.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.castShadow = !!sh?.cast; o.receiveShadow = !!sh?.receive; } }); g.add(m); }
  }
  scene.updateMatrixWorld(true);
  for (const [id, g] of nodes) if (part(E[id], 'directional-light') && seen(g)) { const up = new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld).y; if (up > 0.02) left.warnings.push(`"${E[id].name}" shines upwards, from below the floor, so floors and other tops get no light from it. Flip the sign of its x turn.`); }
  return { scene, nodes, left };
}

window.preview = async job => {
  const { scene, nodes, left } = await build(job), E = job.doc.entities, [W, H] = job.size, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
  const box = new THREE.Box3(); scene.traverseVisible(o => { if (o.isMesh && !o.userData.endless) { const b = new THREE.Box3().setFromObject(o); if (b.getSize(new THREE.Vector3()).length() < 1000) box.union(b); } }); 
  const first = n => { for (const [id, g] of nodes) if (part(E[id], n) && g.visible && (n !== 'waypoint' || part(E[id], n).canBeSpawnPoint)) return [E[id].name, g]; }, spawn = first('spawn-point') ?? first('waypoint'), from = spawn ? spawn[1].getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(), ahead = spawn ? new THREE.Vector3(0, 0, 1).transformDirection(spawn[1].matrixWorld) : new THREE.Vector3(0, 0, 1);
  box.expandByPoint(from);
  const see = (angle = FOV) => new THREE.PerspectiveCamera(angle, W / H, 0.05, 5000), out = [];
  const take = (name, title, cam, extra, under) => {
    if (extra) scene.add(extra); const fog = scene.fog, bg = scene.background; if (under) { scene.fog = null; scene.background = new THREE.Color('#aaaaaa'); } cam.updateMatrixWorld(true); r.render(scene, cam); scene.fog = fog; scene.background = bg; if (extra) scene.remove(extra);
    const c = canvas(W, H + 26), x = c.getContext('2d'); x.drawImage(r.domElement, 0, 0); x.fillStyle = '#1d1d1f'; x.fillRect(0, H, W, 26); x.fillStyle = '#fff'; x.font = `14px ${FONT}`; x.fillText(`Claude's local preview, not MUD   |   ${title}`.slice(0, 150), 10, H + 18);
    under?.(x); out.push({ name, png: c.toDataURL('image/png').split(',')[1], triangles: r.info.render.triangles, draws: r.info.render.calls });
  };
  for (const v of job.views) {
    if (v === 'spawn' || v === 'spawn_narrow') { const near = v !== 'spawn', c = see(near ? 50 : FOV), eye = from.clone().setY(from.y + EYE); c.position.copy(eye); ahead.y = 0; if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, 1); c.lookAt(eye.add(ahead)); take(near ? 'spawn-narrow' : 'spawn', `From "${spawn?.[0] ?? '0, 0, 0 (no start)'}", eyes at 1.6 m${near ? ', narrower than MUD shows it' : '. Wide like MUD: round things look stretched near the edge'}`, c); }
    else if (v === 'camera') { const g = first('scene-preview-camera'); if (!g) { left.warnings.push('There is no preview camera, so that view was left out.'); continue; } const c = see(); g[1].getWorldPosition(c.position); g[1].getWorldQuaternion(c.quaternion); take('camera', `From "${g[0]}"`, c); }
    else if (v === 'above' || v.above) {
      const s = box.getSize(new THREE.Vector3()), m = box.getCenter(new THREE.Vector3()), half = v.above ? v.width / 2 * H / W : Math.max(s.z / 2, s.x / 2 * H / W, 2) * 1.12; if (v.above) { m.x = v.above[0]; m.z = v.above[1]; }
      const cut = job.cut ?? box.max.y + 1, c = new THREE.OrthographicCamera(-half * W / H, half * W / H, half, -half, 0.01, cut - box.min.y + 50);
      c.position.set(m.x, cut, m.z); c.up.set(0, 0, -1); c.lookAt(m.x, cut - 1, m.z); const k = H / (2 * half), at = p => [W / 2 + (p.x - m.x) * k, H / 2 + (p.z - m.z) * k];
      take('above', `From straight above${job.cut === undefined ? '' : `, cut at ${job.cut} m`}. Up is -z, right is +x`, c, null, x => {
        const [a, b] = at(from), t = Math.atan2(ahead.z, ahead.x); x.save(); x.translate(a, b); x.rotate(t); x.fillStyle = '#ff0a8a'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(20, 0); x.lineTo(-10, 11); x.lineTo(-4, 0); x.lineTo(-10, -11); x.closePath(); x.fill(); x.stroke(); x.restore();
        const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(n => n * k > 70) ?? 500; x.fillStyle = '#fff'; x.fillRect(12, H - 46, step * k + 16, 34); x.fillStyle = '#111'; x.fillRect(20, H - 20, step * k, 4); x.fillText(`${step} m`, 20, H - 27);
      });
    } else { const c = see(v.angle), to = new THREE.Vector3(...v.look_at); c.position.set(...v.from); if (Math.hypot(v.from[0] - v.look_at[0], v.from[2] - v.look_at[2]) < 1e-4) c.up.set(0, 0, -1); c.lookAt(to); take('custom', `From ${v.from.join(', ')} towards ${v.look_at.join(', ')}`, c); }
  }
  const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'); return { pictures: out, ...left, approximate: [...left.approximate], gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '' };
};
