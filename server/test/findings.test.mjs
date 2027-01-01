// One test for each confirmed finding of the people who attacked the tools.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { buildWorld, describe } from '../src/world.mjs'; import { arrivals } from '../src/place.mjs'; import { planFloor, floorFrom } from '../src/floor.mjs'; import { inspectGlb, saveNew } from '../src/glb.mjs'; import { install } from '../src/page.mjs';
const dir = await mkdtemp(path.join(os.tmpdir(), 'found-')); test.after(() => rm(dir, { recursive: true, force: true }));

const hall = { walk: [{ x: [-7, 7], z: [-3.5, 7] }], start: [0, 6], never: [{ name: 'stage', shape: { x: [-3, 3], z: [-7, -4] }, rule: 'no_standing' }] }, failed = r => r.checks.filter(c => !c.ok).map(c => `${c.name} ${c.detail}`).join('\n');
const ways = (...objects) => arrivals(buildWorld({ objects }).doc);
test('a start or waypoint in a closed place fails the floor, also inside a turned group', () => {
  assert.equal(failed(planFloor({ ...hall, ways: ways({ name: 'In', type: 'spawn_point', at: [0, 0, 6] }, { name: 'Seat', type: 'waypoint', at: [2, 0, 0] }) })), '');
  assert.match(failed(planFloor({ ...hall, ways: ways({ name: 'Mic', type: 'waypoint', at: [0, 0.5, -5] }) })), /waypoint puts people in "stage".*"Mic" at \(0, -5\).*adding # and its name/);
  assert.match(failed(planFloor({ ...hall, ways: ways({ name: 'In', type: 'spawn_point', at: [0, 0, -5] }) })), /The start "In"/);
  assert.match(failed(planFloor({ ...hall, ways: ways({ name: 'G', type: 'group', at: [0, 0, -5], turn: [0, 90, 0] }, { name: 'Mic', type: 'waypoint', parent: 'G', at: [0, 0, 1] }) })), /"Mic" at \(1, -5\)/);
});
test('a waypoint that snaps to the floor, or is switched off, puts nobody in', () => {
  assert.equal(failed(planFloor({ ...hall, ways: ways({ name: 'Mic', type: 'waypoint', at: [0, 0, -5], settings: { snapToNavMesh: true } }) })), '');
  const { doc } = buildWorld({ objects: [{ name: 'Mic', type: 'waypoint', at: [0, 0, -5] }] }), e = Object.values(doc.entities).find(x => x.name === 'Mic'), c = e.components.find(x => x.name === 'editor-settings'); if (c) c.props.enabled = false; else e.components.push({ name: 'editor-settings', props: { enabled: false } }); assert.ok(!arrivals(doc).some(w => w.name === 'Mic'));
});
test('the visited page tells where its waypoints are, or that it cannot', () => {
  const page = found => { const V = class { }, o = { object3D: {}, components: {} }, document = { querySelector: () => ({ ...o, systems: { 'hubs-systems': { characterController: {} }, nav: {} } }), querySelectorAll: () => found }, window = { THREE: { Vector3: V } }; vm.runInNewContext(`(${install})()`, { document, window, Math, Array, String }); return JSON.parse(JSON.stringify(window.__visit.ways())); };
  const el = (name, at, data) => ({ object3D: { name, getWorldPosition: () => ({ x: at[0], y: 0, z: at[1] }) }, components: { waypoint: { data } } });
  assert.equal(page([]), null); assert.deepEqual(page([el('Mic', [1, -5], {}), el('In', [0, 6], { canBeSpawnPoint: true, snapToNavMesh: true })]), [{ name: 'Mic', kind: 'waypoint', at: [1, -5], snaps: false }, { name: 'In', kind: 'start', at: [0, 6], snaps: true }]);
});

test('a passage must really be as wide as asked', () => { const door = w => planFloor({ walk: [{ x: [-4, 4], z: [-3, 3] }], start: [-2, 0], reach: [{ name: 'stage', at: [2, 0] }], obstacles: [{ x: [-0.5, 0.5], z: [-3, 3] }], openings: [{ x: [-1, 1], z: [0, w] }], clearance: 0 }).ok; for (let w = 10; w <= 110; w++) assert.equal(door(w / 100), w >= 40, `${w} cm`); });

test('a failed write leaves nothing behind, and a retry works', async () => {
  const f = path.join(dir, 'w.glb'), broken = async function* () { yield Buffer.alloc(5000); throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); }; await assert.rejects(saveNew(f, broken()), /disk full/); assert.deepEqual(await readdir(dir), []);
  await saveNew(f, 'good'); await assert.rejects(saveNew(f, 'other'), { code: 'EEXIST' }); assert.equal(await readFile(f, 'utf8'), 'good'); assert.deepEqual(await readdir(dir), ['w.glb']);
  const race = await Promise.allSettled([1, 2, 3].map(i => saveNew(path.join(dir, 'r'), String(i)))); assert.equal(race.filter(r => r.status === 'fulfilled').length, 1); await rm(f); await rm(path.join(dir, 'r'));
});

/** One triangle; with `inst`, copies of it at x = 0, 10, 20... */
function glb({ inst = 0, tweak } = {}) {
  const tri = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer), at = Buffer.from(new Float32Array(Array.from({ length: inst }, (_, i) => [i * 10, 0, 0]).flat()).buffer), bin = Buffer.concat([tri, at]);
  const d = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...(inst ? { extensions: { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: 1 } } } } : {}) }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteLength: 36 }, ...(inst ? [{ buffer: 0, byteOffset: 36, byteLength: at.length }] : [])], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }, ...(inst ? [{ bufferView: 1, componentType: 5126, count: inst, type: 'VEC3' }] : [])] };
  tweak?.(d); let j = Buffer.from(JSON.stringify(d)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const u = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32LE(n, i * 4)); return b; }; return Buffer.concat([u(0x46546c67, 2, 28 + j.length + bin.length, j.length, 0x4e4f534a), j, u(bin.length, 0x4e4942), bin]);
}
const put = async (n, b) => { const f = path.join(dir, n); await writeFile(f, b); return f; };
test('a model that was cut off anywhere is refused, also as walls', async () => {
  const whole = glb(); assert.equal((await inspectGlb(await put('ok.glb', whole))).triangles, 1);
  for (const cut of [1, 20, 36, 40, 44, 48, 200]) await assert.rejects(inspectGlb(await put('cut.glb', whole.subarray(0, whole.length - cut))), /damaged/, `${cut} bytes`);
  const lie = Buffer.from(whole.subarray(0, whole.length - 44)); lie.writeUInt32LE(lie.length, 8); await assert.rejects(inspectGlb(await put('lie.glb', lie)), /shapes are missing/); // the length was put right, the shapes are still gone
  for (const tweak of [d => { d.accessors[0].count = 4; }, d => { d.bufferViews[0].byteLength = 99; }, d => { d.bufferViews[0].buffer = 3; }]) await assert.rejects(inspectGlb(await put('odd.glb', glb({ tweak }))), /damaged/);
  await assert.rejects(floorFrom({ walk: [{ x: [-4, 4], z: [-4, 4] }], start: [0, 0], models: [await put('cut.glb', whole.subarray(0, whole.length - 20))] }), /cannot be read.*damaged/);
});
test('copies made by instancing are counted and placed', async () => {
  const r = await inspectGlb(await put('i.glb', glb({ inst: 2 }))); assert.equal(r.triangles, 2); assert.deepEqual(r.bounds, { min: [0, 0, 0], max: [11, 1, 0] }); assert.match(r.warnings.join(), /draws 2 copies/);
  assert.match((await inspectGlb(await put('m.glb', glb({ inst: 60000 })))).warnings.join(), /60,000 triangles/);
});

test('the things every world has can be named without a type', () => {
  const list = o => describe(buildWorld({ objects: o }).doc), s = list([{ name: 'Spawn_Point', at: [0, 0, 6] }, { name: 'Ambient_Light', settings: { intensity: 0.2 } }]); assert.deepEqual(s.filter(o => o.type === 'spawn_point').map(o => o.at), [[0, 0, 6]]); assert.equal(s.filter(o => o.type === 'ambient_light').length, 1);
  assert.equal(list([{ name: 'Spawn_Point', type: 'waypoint' }]).filter(o => o.type === 'spawn_point')[0].name, 'Spawn_Point_2'); assert.throws(() => buildWorld({ objects: [{ name: 'Other' }] }), /needs a type/);
});
test('an empty world is called empty', () => { assert.match(buildWorld({}).warnings.join(), /nothing to see/); assert.doesNotMatch(buildWorld({ objects: [{ name: 'G', type: 'ground_plane' }] }).warnings.join(), /nothing to see/); });
test('a changed background is named', () => { const base = buildWorld({ name: 'A', objects: [{ name: 'G', type: 'ground_plane' }] }).doc, notes = a => buildWorld({ base, ...a }).notes.join('\n'); assert.match(notes({ background: '#112233' }), /whole scene: background \(.*112233/); assert.match(notes({ name: 'B' }), /from "A" to "B"/); assert.doesNotMatch(notes({ objects: [{ name: 'G', at: [0, 0, 1] }] }), /whole scene|name changed/); });
test('Arabic script is warned about: the font of MUD shows empty boxes', async () => { const t = (text, more) => buildWorld({ objects: [{ name: 'S', type: 'text', settings: { text } }], ...more }), a = t('خوش آمدید!'); assert.match(a.warnings.join(), /empty boxes in "S".*picture/); assert.doesNotMatch(t('Welcome!').warnings.join(), /empty boxes/); const { checkWorld } = await import('../src/check.mjs'); assert.match(JSON.stringify((await checkWorld(a.doc)).problems), /empty boxes/); });
test('a custom floor at /assets/ is warned about, because MUD cannot load it', async () => { const go = src => buildWorld({ objects: [{ name: 'Nav_Mesh', settings: { navMeshSrc: src } }] }), bad = go('https://persistence.mud.foundation/assets/ab-1'); assert.match(bad.warnings.join(), /cannot load.*persistence\.mud\.foundation\/files\/<id>\.glb/); assert.doesNotMatch(go('https://persistence.mud.foundation/files/ab-1.glb').warnings.join(), /cannot load/); const { checkWorld } = await import('../src/check.mjs'); assert.equal((await checkWorld(bad.doc)).problems.find(p => /assets/.test(p.message)).level, 'stop'); });
test('a world without a start: people arrive at 0, 0, 0, and that counts', () => { const { doc } = buildWorld({ base: buildWorld({ objects: [{ name: 'G', type: 'ground_plane' }] }).doc, remove: ['Spawn_Point'] }), plan = { walk: [{ x: [-5, 5], z: [-5, 5] }], start: [3, 0], never: [{ name: 'N', shape: { x: [-1, 1], z: [-1, 1] }, rule: 'no_standing' }] }; assert.match(failed(planFloor({ ...plan, ways: arrivals(doc) })), /none set, so people arrive at 0, 0, 0/); assert.equal(failed(planFloor({ ...plan, never: [], ways: arrivals(doc) })), ''); });
test('the height is rounded once, and ignored things are ignored everywhere', async () => { const box = (name, high, d = 0.5) => ({ name, outline: [[-0.5, -d], [0.5, -d], [0.5, d], [-0.5, d]], low: 0, high, inside: () => false }), go = (more) => floorFrom({ walk: [{ x: [-5, 5], z: [-5, 5] }], start: [3, 0], reach: [{ name: 'T', at: [0, 0] }], ...more }); for (const height of [0.02, 0.024]) assert.equal((await go({ height, solids: [box('P', 0.322)] })).ok, false, String(height)); assert.equal((await go({ solids: [box('Curtain', 1, 0.05)], ignore_objects: ['curtain'] })).ok, true); });
