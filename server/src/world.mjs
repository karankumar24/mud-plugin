// Reads and writes MUD project files (.xrproj): JSON in an LZ4 frame. Layout and defaults were taken from MUD's own export (version 9).
import { line, meant, renamed } from './say.mjs';
import { randomUUID } from 'node:crypto';
import { hugeGround, movedSolids, newCuts, sightProblems, walkThrough } from './place.mjs';
import { offWalls } from './things.mjs';
import { SHAPES, slim } from './shapes.mjs';
import { expand } from './arrange.mjs';
import { choices, names } from './kits.mjs';
import { costOf } from './cost.mjs';
import { checkScript } from './script.mjs';
import schema from './schema.json' with { type: 'json' };

export class WorldError extends Error {}
const MAX = 20 * 1048576, clone = v => JSON.parse(JSON.stringify(v)), BASIC = new Set(['transform', 'visible', 'editor-settings']);
export const TYPES = Object.keys(schema.types);

export function unpack(b) {
  if (b.length > MAX) throw new WorldError('The project file is over 20 MB, too big for this tool. Long scripts or texts are the usual cause.'); if (b.length < 11 || b.readUInt32LE(0) !== 0x184d2204) { if (b[0] === 0x7b) return parse(b); throw new WorldError('This is not a MUD project file. Export one in XR Creator Studio with Project > Export project.'); }
  const flag = b[4], out = Buffer.alloc(MAX); let p = 7 + (flag & 8 ? 8 : 0) + (flag & 1 ? 4 : 0), o = 0;
  try {
    for (;;) {
      const size = b.readUInt32LE(p); p += 4; if (!size) break; const n = size & 0x7fffffff; if (p + n > b.length) throw 0;
      if (size >>> 31) { b.copy(out, o, p, p + n); o += n; p += n + (flag & 16 ? 4 : 0); continue; }
      let i = p; const end = p + n; p = end + (flag & 16 ? 4 : 0);
      while (i < end) {
        const t = b[i++]; let l = t >> 4; if (l === 15) { let x; do { x = b[i++]; l += x; } while (x === 255); } if (i + l > end || o + l > MAX) throw 0; b.copy(out, o, i, i + l); i += l; o += l; if (i >= end) break;
        const back = b[i] | b[i + 1] << 8; i += 2; let m = (t & 15) + 4; if ((t & 15) === 15) { let x; do { x = b[i++]; m += x; } while (x === 255); } if (!back || back > o || o + m > MAX) throw 0; for (let k = 0; k < m; k++, o++) out[o] = out[o - back];
      }
    }
  } catch { throw new WorldError('The project file is damaged or too large. Export it again.'); }
  return parse(out.subarray(0, o));
}
function parse(b) { let d; try { d = JSON.parse(b.toString('utf8')); } catch { throw new WorldError('The project file is damaged. Export it again.'); } return sound(d); }
/** A project must be a tree of named objects with parts; anything else would be guessed at, so it is refused. */
function sound(d) {
  const no = why => { throw new WorldError(`This project file has a layout this tool does not know: ${why}.`); }, E = d?.entities; if (!E || typeof E !== 'object' || !Object.hasOwn(E, d.root)) no('it has no root object');
  for (const [id, e] of Object.entries(E)) { if (!Array.isArray(e?.components) || e.components.some(c => typeof c?.name !== 'string')) no(`object ${id} has no parts`); if (id === d.root) continue; if (typeof e.name !== 'string') no(`object ${id} has no name`); if (!Object.hasOwn(E, e.parent)) no(`"${e.name}" sits in an object that does not exist`); }
  const fine = new Set([d.root]); for (let id of Object.keys(E)) { const path = new Set(); while (!fine.has(id)) { if (path.has(id)) no(`"${line(E[id].name)}" sits inside itself`); path.add(id); id = E[id].parent; } path.forEach(p => fine.add(p)); }
  return d;
}
/** An LZ4 frame with stored (uncompressed) blocks. Every LZ4 reader accepts them. */
export function pack(doc) {
  const j = Buffer.from(JSON.stringify(doc)); if (j.length > MAX - 1e5) throw new WorldError('The world would be over 20 MB as a file. Shorten the scripts or texts.'); const parts = [Buffer.from([0x04, 0x22, 0x4d, 0x18, 0x40, 0x70, 0xdf])];
  for (let i = 0; i < j.length; i += 4194304) { const c = j.subarray(i, i + 4194304), h = Buffer.alloc(4); h.writeUInt32LE((c.length | 0x80000000) >>> 0); parts.push(h, c); } parts.push(Buffer.alloc(4)); return Buffer.concat(parts);
}

const R = Math.PI / 180, vec = (a, f = v => v) => ({ x: f(a[0]), y: f(a[1]), z: f(a[2]) }), unvec = (v, f = x => x) => [v.x, v.y, v.z].map(n => +f(n).toFixed(3));
const main = type => schema.types[type].components[0].name, comp = (e, n) => e.components.find(c => c.name === n);
export const typeOf = e => TYPES.find(t => comp(e, main(t))) ?? null;
const kind = v => (v === null ? 'anything' : Array.isArray(v) ? 'list' : typeof v);
const FLAGS = { walkable: 'walkable', collidable: 'collidable' };
/** Whether MUD lets a kind of object keep a flag (SEEN in the editor: a basic shape keeps neither). */
const holds = (type, flag) => schema.types[type].components.some(c => c.name === flag) || (type === 'box_collider' && flag === 'walkable');

/** Every setting a type accepts: its own properties, then those of its helper parts. */
export function settingsOf(type) { const o = {}; for (const c of schema.types[type].components) if (!['shadow', ...Object.keys(FLAGS), 'disposeAnimation', 'combine', 'behaviourComponents', 'linkedModel'].includes(c.name)) for (const [k, v] of Object.entries(c.props)) if (!(k in o)) o[k] = { part: c.name, value: v }; if (type === 'nav_mesh') o.navMeshSrc = { part: 'floor-plan', value: '' }; return o; }
/** Same kind of value all the way down, and only real numbers. */
function alike(want, v, path) {
  if (typeof v === 'number' && !Number.isFinite(v)) throw new WorldError(`${path} is not a usable number.`); if (want === null || want === undefined || kind(want) !== kind(v)) return;
  const each = (w, y, p) => { if (w === undefined || w === null) return alike(undefined, y, p); if (kind(y) !== kind(w)) throw new WorldError(`${p} must be a ${kind(w)}, such as ${JSON.stringify(w)}.`); alike(w, y, p); };
  if (Array.isArray(v)) v.forEach((y, i) => each(want[0], y, `${path}[${i}]`)); else if (kind(v) === 'object') for (const [n, y] of Object.entries(v)) each(want[n], y, `${path}.${n}`);
}
const SECRET = /\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,})|(?<=\bBearer\s{1,8})[\w.~+/-]{20,}|(?<=[?&](?:token|access_token|api_?key|secret|sig|signature)=)[^&\s"'`]{6,}|(?<=:\/\/)[^/\s:@]+:[^/\s@]+(?=@)/gi;
export const hide = v => (typeof v === 'string' ? v.replace(SECRET, '(hidden)') : v && typeof v === 'object' ? JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'string' ? x.replace(SECRET, '(hidden)') : x))) : v), secret = v => hide(v) !== v && JSON.stringify(hide(v)) !== JSON.stringify(v);
function web(v, where) { let u; try { u = new URL(v); } catch { /* below */ } if (!u || u.protocol !== 'https:' || /\s/.test(v)) return `${where} must be a web address starting with https://. Upload the file in MUD under Assets, then right-click it and choose Copy URL.`; if (u.username || u.password) return `${where} holds a user name or password. Use an address without one.`; return ''; }
function apply(entity, type, settings, where) {
  const ok = settingsOf(type);
  for (const [k, v] of Object.entries(settings)) {
    if (!Object.hasOwn(ok, k)) throw new WorldError(`${where}: "${k}" is not a setting of ${type}. It has: ${Object.keys(ok).join(', ') || 'none'}.`);
    const want = ok[k].value, a = kind(want), b = kind(v); alike(want, v, `${where}: "${k}"`); if (a !== 'anything' && b !== a) throw new WorldError(`${where}: "${k}" must be ${a === 'object' ? `an object like ${JSON.stringify(want)}` : `a ${a}`}, such as ${JSON.stringify(want)}.`);
    if (/color/i.test(k) && typeof want === 'string' && want.startsWith('#') && !/^#[0-9a-f]{6}$/i.test(v)) throw new WorldError(`${where}: "${k}" must be a colour like #ffaa00.`);
    if (/^(apiKey|key|token|secret)$/i.test(k) && v) throw new WorldError(`${where}: keys and passwords are never written into a file. Leave "${k}" out; the person types it into MUD.`);
    if (typeof v === 'string' && v && ['src', 'href', 'navMeshSrc'].includes(k)) { const why = web(v, `${where}: "${k}"`); if (why) throw new WorldError(why); }
    else if (secret(v)) throw new WorldError(`${where}: "${k}" holds something that looks like a key or password. Keys are never written into a file that gets shared.`);
    if (k === 'geometryType' || k === 'geometryParameters') { if (k === 'geometryType' && !Object.hasOwn(SHAPES, v)) throw new WorldError(`${where}: "geometryType" is one of ${Object.keys(SHAPES).join(', ')}.`); continue; }
    let part = comp(entity, ok[k].part); if (!part) entity.components.push(part = clone(schema.types[type].components.find(c => c.name === ok[k].part))); const now = part.props[k];
    part.props[k] = a === 'object' ? { ...(kind(now) === 'object' ? now : want), ...clone(v) } : clone(v);
  }
  if (type === 'primitive' && (settings.geometryType !== undefined || settings.geometryParameters !== undefined)) { // each shape has its own measures
    const p = comp(entity, 'primitive-shape').props, shape = settings.geometryType ?? p.geometryType, given = settings.geometryParameters ?? {}, std = SHAPES[shape]; if (!std) throw new WorldError(`${where} has the shape "${shape}", which this tool does not know. Set "geometryType" too.`);
    for (const [n, v] of Object.entries(given)) { if (!Object.hasOwn(std, n)) throw new WorldError(`${where}: a ${shape} has no "${n}". It has: ${Object.keys(std).join(', ')}.`); if (kind(v) !== kind(std[n])) throw new WorldError(`${where}: "${n}" must be a ${kind(std[n])}, such as ${std[n]}.`); if (v < 0 && !/Start$/.test(n)) throw new WorldError(`${where}: "${n}" cannot be negative.`); }
    const next = { ...std, ...(p.geometryType === shape ? p.geometryParameters : {}), ...given }; if (shape === 'Ring' && next.innerRadius >= next.outerRadius) throw new WorldError(`${where}: the inner radius must be smaller than the outer radius.`);
    p.geometryParameters = { ...std, ...corners(shape, p.geometryType === shape ? p.geometryParameters : null, given, Object.values(comp(entity, 'transform')?.props.scale ?? { x: 1 })), ...clone(given) }; p.geometryType = shape;
  }
}
/** Fewer corners on small round shapes, unless someone chose the corners. */
function corners(shape, now, given, scale) { if (!now) return slim(shape, given, scale); const size = Object.fromEntries(Object.entries(now).filter(([k]) => !/Segments$/.test(k))), own = slim(shape, size, scale); return Object.entries(own).every(([k, v]) => now[k] === v) ? { ...now, ...slim(shape, { ...size, ...given }, scale) } : now; }
function script(code, where) {
  if (!/^[ \t]*#pragma[ \t]+lifecycle[ \t]*\(/m.test(code.replace(/\/\*[\s\S]*?\*\//g, ''))) throw new WorldError(`${where}: a script needs a line such as #pragma lifecycle(startup, update, dispose).`);
  // Read to find mistakes, never run, by the same judge as check_script.
  const wrong = checkScript(code).find(f => f.severity === 'error'); if (wrong) throw new WorldError(`${where}: the script has a mistake in line ${wrong.line}: ${wrong.message}`);
}
/** Gives objects new names, and the parts of a group that are named after it too. Scripts and links are not touched. */
function rename(doc, anew, notes, again, seen) {
  const E = doc.entities, all = new Map(anew); for (const [id, to] of anew) { const from = E[id].name; for (const [k, e] of Object.entries(E)) { if (all.has(k) || !e.name?.startsWith(from) || !/^[ _]/.test(e.name.slice(from.length))) continue; let up = e.parent; for (let n = 0; up && up !== id && n < 1e4; n++) up = E[up]?.parent; if (up === id) all.set(k, to + e.name.slice(from.length)); } }
  const names = new Map(); for (const [k, e] of Object.entries(E)) if (k !== doc.root) { const n = renamed(all.get(k) ?? e.name) || (all.get(k) ?? e.name); names.set(n, [...(names.get(n) ?? []), k]); }
  for (const [k, to] of all) if (names.get(renamed(to) || to).length > 1) throw new WorldError(`"${E[k].name}" cannot be called "${to}": something else has that name already. Nothing was changed.`);
  const code = Object.values(E).filter(e => comp(e, 'behaviour')?.props.code), told = []; for (const [id, to] of anew) { const from = E[id].name; if (from !== to && code.some(e => [from, renamed(from)].some(n => comp(e, 'behaviour').props.code.includes(n)))) told.push(`"${from}"`); } if (told.length) notes.push(`A script mentions ${told.join(', ')}. If it finds the object by name, change the name there too.`);
  for (const [k, to] of all) { if (again?.has(E[k].name)) again.add(to); if (seen.has(E[k].name)) seen.add(to); E[k].name = to; }
}
function blank(type) { const t = schema.types[type]; return { name: t.label, components: [{ name: 'transform', props: t.transform ? clone(t.transform) : { position: vec([0, 0, 0]), rotation: vec([0, 0, 0]), scale: vec([1, 1, 1]) } }, { name: 'visible', props: { visible: true } }, { name: 'editor-settings', props: { locked: false, enabled: true, modifiedProperties: {}, enabledProperties: {}, prefabSourceId: null, isPrefabInstance: false } }, ...clone(t.components)] }; }

// What people write for an object or a world, and where it belongs.
const PLACE = { position: 'the place is called "at"', pos: 'the place is called "at"', rotation: 'turning is called "turn", in degrees', rotate: 'turning is called "turn", in degrees', size: 'use "scale", or the thing\'s own measures in "settings"', kind: 'the kind is "type" or "make"; a style of a ready-made thing goes in "settings"', options: 'options go in "settings"', props: 'options go in "settings"', hidden: 'use "visible": false', group: 'the group it sits in is called "parent"', copies: 'copies are made with "repeat"', count: 'copies are made with "repeat"', new_name: 'a new name is given with "rename"', shadow: 'use "cast_shadow" and "receive_shadow"', id: 'things are found by "name"' }, WORLD = { title: 'the title is called "name"', color: 'the colour of the sky is called "background"', colour: 'the colour of the sky is called "background"', sky: 'the colour of the sky is called "background"', file: 'the world to change is "base", the new file "output"', lights: 'lights go in "objects"', world: 'the world to change is "base"' };
const INNER = new Set([...Object.values(schema.types).flatMap(t => t.components.flatMap(c => Object.keys(c.props ?? {}))), ...names.flatMap(k => Object.keys(choices(k))), 'colour', 'width', 'height', 'depth', 'radius']);
/** The answer to keys that do not exist, which would otherwise be dropped without a word. For a strict zod object. */
export const strange = (keys, whole) => issue => (issue.code !== 'unrecognized_keys' ? undefined : issue.keys.map(k => { const own = whole ? WORLD : PLACE, say = Object.hasOwn(own, k) ? own[k] : !whole && INNER.has(k) ? `"${k === 'colour' ? 'color' : line(k)}" goes in "settings"` : meant(k, keys).trim() || `it takes ${keys.join(', ')}`; return `"${line(k)}" is not known here: ${say}`; }).join('; '));

/** A short, readable list of what a project holds, in the same words make_world takes. */
export function describe(doc, { full = true } = {}) {
  sound(doc);
  const name = id => doc.entities[id]?.name, out = [];
  for (const [id, e] of Object.entries(doc.entities)) {
    if (id === doc.root) continue; const type = typeOf(e), t = comp(e, 'transform')?.props, o = { name: e.name, type: type ?? `unknown (${e.components.map(c => c.name).filter(n => !BASIC.has(n)).join(', ')})` };
    if (t) { o.at = unvec(t.position); const turn = unvec(t.rotation, v => v / R), sc = unvec(t.scale); if (turn.some(Boolean)) o.turn = turn; if (sc.some(v => v !== 1)) o.scale = sc; }
    if (e.parent !== doc.root) o.parent = name(e.parent); if (comp(e, 'visible')?.props.visible === false) o.visible = false;
    if (type) { const s = {}; for (const [k, d] of Object.entries(settingsOf(type))) { const v = comp(e, d.part)?.props[k]; if (v !== undefined && JSON.stringify(v) !== JSON.stringify(d.value)) s[k] = /^apiKey$/i.test(k) && v ? '(hidden)' : hide(v); } if (!full) for (const k of Object.keys(s)) if (typeof s[k] === 'string' && s[k].length > 300) { (o.left_out ??= []).push(`${k} (${s[k].length} characters)`); delete s[k]; } if (Object.keys(s).length) o.settings = s; for (const f of ['walkable', 'collidable']) if (schema.types[type].components.some(c => c.name === f) !== !!comp(e, f)) o[f] = !!comp(e, f); const sh = comp(e, 'shadow')?.props; if (sh?.cast) o.cast_shadow = true; if (sh?.receive) o.receive_shadow = true; }
    if (comp(e, 'editor-settings')?.props.enabled === false) o.enabled = false; const plain = new Set(type ? schema.types[type].components.map(c => c.name) : []), also = e.components.map(c => c.name).filter(n => type && !BASIC.has(n) && !plain.has(n) && !(n in FLAGS)); if (also.length) o.also_has = also;
    out.push([e.parent, e.index, o]);
  }
  return out.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] === doc.root ? -1 : 1)).map(x => x[2]);
}

/** Settings of the whole scene that differ from a new project. */
export const scene = doc => { const out = {}; for (const c of schema.root) { const v = comp(doc.entities[doc.root], c.name)?.props; if (v === undefined || c.name === 'editor-settings') continue; if (kind(v) !== 'object') { if (v !== c.props) out[c.name] = v; continue; } const d = Object.fromEntries(Object.entries(v).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(c.props[k]))); if (Object.keys(d).length) out[c.name] = d; } return hide(out); };

const SHOWS = new Set(['model', 'text', 'ground_plane', 'primitive', 'spawner', 'ai_agent', 'image', 'link', 'pdf', 'video', 'mirror', 'particles', 'skybox', 'water']), short = v => (v === undefined ? 'standard' : JSON.stringify(v).replace(/["{}]/g, '').slice(0, 80));
/** Texts in Arabic script, which MUD's font shows as empty boxes (SEEN). */
export const emptyBoxes = (doc, mine = () => true) => { const l = Object.values(doc.entities).filter(e => /[\u0600-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/.test(comp(e, 'text')?.props.text ?? '') && mine(e)).map(e => `"${e.name}"`); return l.length ? `MUD's font has no Arabic letters, so visitors see empty boxes in ${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}. Use a picture of the words instead.` : ''; };

/** Builds a new project, or changes an existing one: objects are matched by name, known ones change, new ones are added. */
/** What visitors may do and see, in plain words: where MUD keeps it, and whether its switch means the opposite. */
export const VISITORS = { text_chat: ['textChat'], voice_chat: ['voiceChat'], see_others: ['avatarNetworking'], show_avatars: ['invisibleAvatar', 'not'], emoji: ['spawnEmoji'], take_photos: ['spawnCamera'], place_objects: ['spawnAndMoveMedia'], share_camera: ['mediaSharing.camera'], share_screen: ['mediaSharing.screenShare'], inspect_objects: ['canInspectObjects'], shortcuts: ['shortcuts'], notifications: ['notifications'], look_around_first: ['roomEntryDialog.lookAround'], enter_vr: ['roomEntryDialog.enterOnVR'], enter_ar: ['roomEntryDialog.enterOnAR'], joysticks: ['joystick'], toolbar: ['UI'] };
function visitorRules(props, rules) {
  for (const [k, v] of Object.entries(rules)) {
    const to = Object.hasOwn(VISITORS, k) && VISITORS[k]; if (!to) throw new WorldError(`"${line(k)}" is not something that can be set for visitors. There are: ${Object.keys(VISITORS).join(', ')}.`); if (typeof v !== 'boolean') throw new WorldError(`visitor_settings: ${k} must be true or false.`);
    let at = props; for (const p of to[0].split('.')) at = at[p] ??= {}; at.enabled = to[1] ? !v : v;
  }
}
export function buildWorld({ name, description, base, objects = [], remove = [], background, fog, visitor_settings: rules }) {
  let doc; const notes = []; if (base) sound(base); const look = base ? scene(base) : {}; for (const o of objects) if (typeof o?.name !== 'string' || !o.name.trim()) throw new WorldError('Every object needs a name.');
  // What every world needs. Someone may name one of these without a type, to move or change it.
  const NEED = [['Spawn_Point', 'spawn_point'], ['Scene_Preview_Camera', 'preview_camera'], ['Ambient_Light', 'ambient_light'], ['Nav_Mesh', 'nav_mesh']]; if (!base) objects = objects.map(o => { const d = !o.type && !o.make && NEED.find(([n]) => n === o.name); return d ? { ...o, type: d[1] } : o; });
  const kits = expand({ objects, remove, list: base ? describe(base).map(o => (TYPES.includes(o.type) ? { ...o, settings: { ...Object.fromEntries(Object.entries(settingsOf(o.type)).map(([k, d]) => [k, d.value])), ...o.settings } } : o)) : [], fail: m => new WorldError(m), renamed }); ({ objects, remove } = kits); notes.push(...kits.notes);
  if (base) { doc = clone(base); if (doc.version !== schema.version) notes.push(`The project file is version ${doc.version}; this tool was written for version ${schema.version}. Check the result in the editor.`); } else {
    const root = randomUUID(); doc = { version: schema.version, root, metadata: { name: name ?? 'New world', description: '', category: '', tags: [], author: '' }, entities: { [root]: { components: clone(schema.root) } } };
    const has = t => objects.some(o => o.type === t), other = { spawn_point: () => objects.some(o => o.type === 'waypoint' && o.settings?.canBeSpawnPoint), ambient_light: () => has('hemisphere_light') };
    objects = [...NEED.filter(([, t]) => !has(t) && !other[t]?.()).map(([n, type]) => { let name = n; for (let i = 2; objects.some(o => o.name === name); i++) name = `${n}_${i}`; return { name, type }; }), ...objects];
  }
  const before = base ? clone(base.entities) : {};
  doc.metadata ??= { name: 'World', description: '', category: '', tags: [], author: '' }; if (name) doc.metadata.name = name; if (description !== undefined) doc.metadata.description = description;
  const E = doc.entities, rootPart = n => { const r = E[doc.root]; let c = comp(r, n); if (!c) r.components.push(c = clone(schema.root.find(x => x.name === n))); return c; }, find = n => { let hits = Object.keys(E).filter(id => id !== doc.root && E[id].name === n); if (!hits.length && base && renamed(n) && renamed(n) !== n && !Object.values(before).some(e => e.name === n)) hits = Object.keys(before).filter(id => E[id] && id !== doc.root && before[id].name === renamed(n)); if (hits.length > 1) throw new WorldError(`${hits.length} objects are called "${n}". Rename them in the editor first, so that it is clear which one is meant.`); return hits[0]; };
  // Moves come first, so that something taken out of a group is not removed with it.
  const last = p => Object.values(E).reduce((m, x) => (x.parent === p ? Math.max(m, (x.index ?? 0) + 1) : m), 0), move = (id, to) => { if (E[id].parent !== to) { E[id].index = last(to); E[id].parent = to; } };
  for (const o of objects) if (o.parent !== undefined && !remove.includes(o.name)) { const id = find(o.name), to = o.parent === null ? doc.root : find(o.parent); if (id) move(id, to ?? doc.root); /* a group made further down takes it in later */ }
  const was = new Set(Object.values(E).map(e => e.name)), emptied = []; let within = 0; for (const n of new Set(remove)) { const id = find(n); if (!id) { if (was.has(n)) continue; throw new WorldError(`There is no object called "${n}" to remove.${meant(n, was)}`); } const gone = new Set([id]); for (let more = true; more;) { more = false; for (const [k, e] of Object.entries(E)) if (!gone.has(k) && gone.has(e.parent)) { gone.add(k); more = true; } } for (const k of gone) delete E[k]; if (gone.size > 1) { emptied.push(n); within += gone.size - 1; } }
  if (emptied.length) notes.push(`Removing ${emptied.slice(0, 3).map(n => `"${n}"`).join(', ')}${emptied.length > 3 ? ` and ${emptied.length - 3} more` : ''} also removed the ${within} object(s) inside ${emptied.length > 1 ? 'them' : 'it'}.`);
  const seen = new Set(), used = new Map(), todo = [], anew = new Map();
  for (const o of objects) {
    if (seen.has(o.name)) throw new WorldError(`Two objects are called "${o.name}". Give each its own name.`); seen.add(o.name);
    let id = find(o.name), e = id && E[id]; const where = `"${o.name}"`;
    if (id) { if (used.has(id)) throw new WorldError(`${where} and "${used.get(id)}" both mean the object "${e.name}", because MUD renames objects on import. Use its name as it stands in the project.`); used.set(id, o.name); }
    if (!e) { if (!TYPES.includes(o.type)) { const near = meant(o.name, Object.values(E).map(x => x.name).filter(Boolean)); throw new WorldError(o.type ? `${where}: there is no type "${o.type}". Types: ${TYPES.join(', ')}.` : `${near ? `${where} is not there.${near} A new object` : `${where} is new, so it`} needs a type: ${TYPES.join(', ')}.`); } id = randomUUID(); used.set(id, o.name); e = E[id] = { ...blank(o.type), name: o.name, parent: doc.root, index: last(doc.root) }; if (o.type === 'directional_light') comp(e, 'transform').props.rotation = vec([-50, 135, 0], v => v * R); if (o.type === 'model') comp(e, 'gltf-model').props.attribution = { title: o.name }; }
    const type = typeOf(e); if (o.type && type !== o.type) throw new WorldError(`${where} is a ${type ?? 'kind this tool does not know'}, not a ${o.type}. Remove it and add a new one instead.`);
    const t = comp(e, 'transform')?.props; if (t) { if (o.at) t.position = vec(o.at); if (o.turn) t.rotation = vec(o.turn, v => v * R); if (o.scale) t.scale = vec(Array.isArray(o.scale) ? o.scale : [o.scale, o.scale, o.scale]); }
    if (o.visible !== undefined) { const c = comp(e, 'visible'); if (c) c.props.visible = o.visible; else e.components.push({ name: 'visible', props: { visible: o.visible } }); }
    if (o.settings) { if (!type) throw new WorldError(`${where} is a kind this tool does not know; its settings are left alone.`); if (type === 'behaviour' && o.settings.code) script(o.settings.code, where); apply(e, type, o.settings, where); if (type === 'nav_mesh' && o.settings.navMeshSrc && !o.settings.navMeshMode) comp(e, 'floor-plan').props.navMeshMode = 'custom'; }
    for (const f of Object.keys(FLAGS)) if (o[f] !== undefined) { const c = comp(e, f); if (o[f] && !c) { if (type && !holds(type, f)) throw new WorldError(`${where}: a ${type} cannot be ${f}; MUD drops that. Only ${f === 'walkable' ? 'a ground_plane, a model or a box_collider' : 'a model'} can. To keep people out of solid things, run make_floor with this file as "world".`); e.components.push({ name: f, props: {} }); } if (!o[f] && c) e.components.splice(e.components.indexOf(c), 1); }
    for (const [f, k] of [['cast_shadow', 'cast'], ['receive_shadow', 'receive']]) if (o[f] !== undefined) { const c = comp(e, 'shadow') ?? (k === 'cast' && Object.values(e.components).find(x => 'castShadow' in (x.props ?? {}))); if (!c) throw new WorldError(`${where}: a ${type} has no shadow setting.`); if (c.name === 'shadow') c.props[k] = o[f]; else c.props.castShadow = o[f]; }
    if (o.parent !== undefined) todo.push([id, o.parent, where]); if (o.rename !== undefined) { if (!before[id]) throw new WorldError(`${where} is new, so give it the right "name" at once. "rename" is for what is there already.`); if (typeof o.rename !== 'string' || !o.rename.trim()) throw new WorldError(`${where}: "rename" is the new name, in quotes.`); anew.set(id, o.rename.trim()); }
  }
  for (const [id, p, where] of todo) { const to = p === null ? doc.root : find(p); if (!to) throw new WorldError(`${where}: there is no object called "${p}" to put it in.${meant(p, Object.values(E).map(x => x.name))}`); move(id, to); }
  for (const [id, , where] of todo) { const path = new Set([id]); for (let k = E[id].parent; k && k !== doc.root; k = E[k]?.parent) { if (path.has(k)) throw new WorldError(`${where} cannot sit inside itself.`); path.add(k); } }
  if (anew.size) rename(doc, anew, notes, kits.again, seen);
  if (background) { if (!/^#[0-9a-f]{6}$/i.test(background)) throw new WorldError('background must be a colour like #aaccee.'); rootPart('background').props.color = background; }
  if (fog) Object.assign(rootPart('fog').props, fog);
  if (rules && Object.keys(rules).length) visitorRules(rootPart('runtime-settings').props, rules);
  // What would go wrong for a visitor.
  const all = Object.values(E).filter(e => e.parent), of = t => all.filter(e => typeOf(e) === t), warn = [], spawns = [...of('spawn_point'), ...of('waypoint').filter(e => comp(e, 'waypoint').props.canBeSpawnPoint)];
  if (!all.some(e => SHOWS.has(typeOf(e)) && comp(e, 'visible')?.props.visible !== false)) warn.push('There is nothing to see in this world: visitors get an empty grey space. Add a ground_plane, a directional_light and what the world is about.');
  const boxes = emptyBoxes(doc, e => !base || seen.has(e.name)), wrongFloor = all.filter(e => /^https:\/\/persistence\.mud\.foundation\/assets\//i.test(comp(e, 'floor-plan')?.props.navMeshSrc ?? '')); if (boxes) warn.push(boxes);
  if (wrongFloor.length) warn.push(`The floor address of "${wrongFloor[0].name}" has /assets/ in it, and MUD cannot load a custom floor from there. Use the address that Copy URL gives: https://persistence.mud.foundation/files/<id>.glb.`);
  if (!spawns.length) warn.push('There is no spawn point, so visitors start at 0, 0, 0.'); if (of('nav_mesh').length > 1) warn.push('There are several Nav_Mesh objects; MUD loads only one.');
  if (!all.some(e => comp(e, 'walkable') && (!typeOf(e) || holds(typeOf(e), 'walkable'))) && !of('nav_mesh').some(e => comp(e, 'floor-plan').props.navMeshSrc)) warn.push('Nothing is walkable and there is no custom floor, so visitors cannot teleport.');
  const lights = ['directional_light', 'point_light', 'spot_light'].flatMap(of); if (!lights.length && !of('hemisphere_light').length) warn.push('There is only ambient light, which looks flat and dark. Add a directional_light with intensity about 3.'); if (lights.length > 3) warn.push(`${lights.length} lights. MUD advises at most 3, besides ambient and hemisphere; phones switch them off.`);
  const mine = e => !base || seen.has(e.name), none = all.filter(e => ['model', 'image', 'video', 'audio', 'pdf', 'spawner'].includes(typeOf(e)) && !e.components.some(c => c.props?.src)), empty = none.filter(mine).map(e => e.name), old = none.length - empty.length; if (old) notes.push(`${old} object${old > 1 ? 's' : ''} already in the base ${old > 1 ? 'have' : 'has'} no file either.`); if (empty.length) warn.push(`No file yet for ${empty.join(', ')}. Upload it in MUD under Assets, right-click it, choose Copy URL, and set it as "src".`);
  const loose = of('waypoint').filter(e => { const p = comp(e, 'waypoint').props; return p.canBeSpawnPoint && !p.snapToNavMesh; }).map(e => e.name); if (loose.length) warn.push(`${loose.join(', ')} can place people off the floor. Set snapToNavMesh to true.`);
  const keys = all.filter(e => e.components.some(c => c.props?.apiKey)).map(e => e.name); if (keys.length) notes.push(`The base holds an API key in ${keys.join(', ')}, and so does the new file. Do not share it.`);
  const sight = sightProblems(doc), known = new Set(base ? sightProblems(base) : []); warn.push(...sight.filter(s => !known.has(s))); const still = sight.filter(s => known.has(s)); if (still.length) notes.push(`Already so in the base: ${still.slice(0, 5).join(' ')}`);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), ids = Object.keys(E).filter(id => id !== doc.root), change = base ? { added: ids.filter(id => !before[id]).map(id => E[id].name), changed: ids.filter(id => before[id] && !same(before[id], E[id])).map(id => E[id].name), removed: Object.keys(before).filter(id => !E[id]).map(id => before[id].name) } : null;
  if (change) notes.push(`Compared with the base: ${Object.entries(change).map(([k, v]) => `${v.length} ${k}${v.length ? ` (${v.slice(0, 15).join(', ')}${v.length > 15 ? ', ...' : ''})` : ''}`).join(', ')}. Every other object is identical.`);
  if (change) { const now = scene(doc), diff = [...new Set([...Object.keys(look), ...Object.keys(now)])].filter(k => !same(look[k], now[k])); if (diff.length) notes.push(`Changed for the whole scene: ${diff.map(k => `${k} (${short(look[k])} to ${short(now[k])})`).join(', ')}.`); if (name && name !== base.metadata?.name) notes.push(`The world's name changed from "${base.metadata?.name ?? ''}" to "${name}".`); }
  if (kits.again?.size) { const cuts = new Map(); for (const [a, b] of newCuts(base, doc, kits.again)) cuts.set(a, [...(cuts.get(a) ?? []), `"${b}"`]); for (const [a, l] of cuts) warn.push(`"${a}" now cuts into ${l.slice(0, 4).join(', ')}${l.length > 4 ? ` and ${l.length - 4} more` : ''}, which it did not touch before. Move it or make it smaller.`); }
  notes.push(...offWalls(base, doc, kits.again));
  const floorOf = d => Object.values(d.entities).map(e => comp(e, 'floor-plan')?.props).find(Boolean), floor = floorOf(doc);
  if (base && floor?.navMeshMode === 'custom' && floor.navMeshSrc && floor.navMeshSrc === floorOf(base)?.navMeshSrc) { const l = movedSolids(base, doc); if (l.length) notes.push(`The custom floor does not know about this change (${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}). Make it again with make_floor if people should be kept out there, or if a gap is left where something stood.`); }
  const huge = hugeGround(doc, mine); if (huge) notes.push(huge);
  const cost = costOf(doc); warn.push(...cost.warnings); notes.push(...cost.notes);
  const through = walkThrough(doc); if (through) notes.push(through);
  for (const e of of('waypoint')) if (seen.has(e.name) && comp(e, 'waypoint').props.sitAnimation !== 'none') notes.push(`"${e.name}": MUD does not document the values of sitAnimation. Only "none" has been seen; choose the others in the editor.`);
  return { doc, notes: notes.map(n => line(n, 4000)), warnings: warn.map(w => line(w, 4000)), change, cost: { shapes: cost.shapes, triangles: cost.triangles } };
}
