import { line } from './say.mjs';
import { copyFile, constants, link, open, readFile, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

/** Writes a new file whole or not at all: first under another name beside it, then moved into place. Never replaces a file. */
export async function saveNew(file, data) {
  const part = `${file}.${randomUUID().slice(0, 8)}.part`;
  try {
    const h = await open(part, 'wx'); try { await h.writeFile(data); await h.sync().catch(() => {}); } finally { await h.close(); }
    try { await link(part, file); } catch (e) { // some disks, such as USB sticks, know no links
      if (e.code === 'EEXIST') throw e; try { await copyFile(part, file, constants.COPYFILE_EXCL); } catch (x) { if (x.code !== 'EEXIST') await rm(file, { force: true }); throw x; }
    }
  } finally { await rm(part, { force: true }).catch(() => {}); }
}

export async function writeFloorGlb(file, { verts, index }, height) {
  const pos = Buffer.alloc(verts.length * 12), nor = Buffer.alloc(verts.length * 12), idx = Buffer.alloc(index.length * 4);
  verts.forEach((p, i) => { [p[0], height, p[1]].forEach((v, k) => pos.writeFloatLE(v, i * 12 + k * 4)); nor.writeFloatLE(1, i * 12 + 4); });
  index.forEach((v, i) => idx.writeUInt32LE(v, i * 4));
  const bin = Buffer.concat([pos, nor, idx]), col = k => verts.map(p => Math.fround([p[0], height, p[1]][k]));
  const lo = [0, 1, 2].map(k => col(k).reduce((a, b) => Math.min(a, b))), hi = [0, 1, 2].map(k => col(k).reduce((a, b) => Math.max(a, b)));
  const doc = {
    asset: { version: '2.0', generator: 'mud-tools' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'WalkFloor' }],
    materials: [{ name: 'floor', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1], metallicFactor: 0 } }],
    meshes: [{ name: 'WalkFloor', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: verts.length, type: 'VEC3', min: lo, max: hi }, { bufferView: 1, componentType: 5126, count: verts.length, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: index.length, type: 'SCALAR' }],
    bufferViews: [[0, pos.length, 34962], [pos.length, nor.length, 34962], [pos.length + nor.length, idx.length, 34963]].map(([byteOffset, byteLength, target]) => ({ buffer: 0, byteOffset, byteLength, target })),
    buffers: [{ byteLength: bin.length }],
  };
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32LE(n, i * 4)); return b; };
  await saveNew(file, Buffer.concat([u32(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, u32(bin.length, 0x004e4942), bin]));
}

const MB = 1048576, COMPRESSED = { KHR_draco_mesh_compression: 'Draco compression', EXT_meshopt_compression: 'Meshopt compression (likely to fail)', KHR_texture_basisu: 'KTX2 textures' };
export function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += m === 0xff ? 1 : 2 + (m >= 0xd0 && m <= 0xd9 ? 0 : b.readUInt16BE(i + 2)); }
  if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') { const k = b.toString('latin1', 12, 16); if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + (v >>> 14 & 0x3fff)]; } }
  if (b.length > 28 && b.readUInt32BE(0) === 0xab4b5458) return [b.readUInt32LE(20), b.readUInt32LE(24)];
  return null;
}
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1];
}
export class GlbError extends Error {}

const WIDTH = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
/** Opens a .glb and makes sure that everything it promises is really in the file. */
export function readGlb(b) {
  const broken = why => { throw new GlbError(`The .glb file is damaged: ${why}. It was probably cut off while it was copied or downloaded. Export or download it again.`); };
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67) throw new GlbError('This is not a .glb file. MUD takes binary glTF only; export as .glb.');
  const whole = b.readUInt32LE(8), n = b.readUInt32LE(12); if (whole > b.length) broken(`it should be ${whole} bytes long and is ${b.length}`); if (20 + n > b.length) broken('its description is cut off');
  let doc; try { doc = JSON.parse(b.subarray(20, 20 + n).toString('utf8')); if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw 0; } catch { throw new GlbError('The .glb file is damaged: its contents cannot be read. Export it again.'); }
  let bin = null; for (let o = 20 + n; o + 8 <= b.length;) { const l = b.readUInt32LE(o); if (o + 8 + l > b.length) broken('its shapes are cut off'); if (b.readUInt32LE(o + 4) === 0x004e4942) { bin = b.subarray(o + 8, o + 8 + l); break; } o += 8 + l; }
  const bufs = doc.buffers ?? [], views = doc.bufferViews ?? [], num = v => Number.isSafeInteger(v) && v >= 0;
  bufs.forEach((u, i) => { if (!u || !num(u.byteLength)) broken(`buffer ${i} has no size`); if (i === 0 && u.uri === undefined && !u.extensions && u.byteLength > (bin?.length ?? 0)) broken(bin ? 'part of its shapes is missing' : 'its shapes are missing'); });
  views.forEach((v, i) => { const u = bufs[v?.buffer]; if (!u || !num(v.byteLength) || !num(v.byteOffset ?? 0) || (v.byteOffset ?? 0) + v.byteLength > u.byteLength) broken(`data block ${i} lies outside the file`); });
  (doc.accessors ?? []).forEach((a, i) => { if (!a || !num(a.count)) broken(`list ${i} has no length`); if (a.bufferView === undefined) return; const v = views[a.bufferView], w = WIDTH[a.componentType] * PARTS[a.type]; if (!v || !w) broken(`list ${i} cannot be read`); if (a.count && (a.byteOffset ?? 0) + (v.byteStride ?? w) * (a.count - 1) + w > v.byteLength) broken(`list ${i} is longer than its data`); });
  return { doc, bin: bin ?? Buffer.alloc(0) };
}
const MOST = 500000, KNOWN = /^KHR_(materials_\w+|texture_transform|mesh_quantization|lights_punctual|texture_basisu|animation_pointer|xmp\w*)$|^EXT_(texture_webp|texture_avif|mesh_gpu_instancing)$/;
/** What the file points to inside itself but does not hold. */
function broken(doc, bin) {
  const mats = doc.materials?.length ?? 0, seen = new Set(); let left = 2e7;
  for (const m of doc.meshes ?? []) for (const p of m?.primitives ?? []) {
    if (p.material !== undefined && !(p.material < mats)) return 'a material is missing'; const a = doc.accessors?.[p.indices], n = doc.accessors?.[p.attributes?.POSITION]?.count, k = `${p.indices} ${n}`, v = doc.bufferViews?.[a?.bufferView];
    if (!a || !v || n === undefined || seen.has(k) || a.sparse || v.extensions || (v.buffer ?? 0) !== 0 || doc.buffers?.[0]?.uri !== undefined) continue; seen.add(k); const w = WIDTH[a.componentType], s = v.byteStride ?? w, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); if ((left -= a.count) < 0) break;
    for (let i = 0; i < a.count; i++) if (bin.readUIntLE(o + i * s, w) >= n) return 'its faces use corners that do not exist';
  }
  const tex = doc.textures?.length ?? 0, find = o => { for (const [k, v] of Object.entries(o ?? {})) if (v && typeof v === 'object') { if (/Texture$/.test(k) && Number.isInteger(v.index) && v.index >= tex) return true; if (find(v)) return true; } return false; };
  return (doc.materials ?? []).some(find) ? 'a texture is missing' : '';
}
/** The matrix of each copy a model draws with EXT_mesh_gpu_instancing; null when the places cannot be read, with how many there are. */
function copies(n, doc, bin) {
  const at = n.extensions?.EXT_mesh_gpu_instancing?.attributes; if (!at) return null; const acc = Object.values(at).map(i => doc.accessors?.[i]).filter(Boolean); if (!acc.length) return null; const count = Math.min(...acc.map(a => a.count));
  const read = name => { if (at[name] === undefined) return () => undefined; const a = doc.accessors?.[at[name]], v = doc.bufferViews?.[a?.bufferView]; if (!v || a.sparse || v.extensions || v.buffer !== 0 || doc.buffers?.[0]?.uri !== undefined) return null; const w = WIDTH[a.componentType], k = PARTS[a.type], s = v.byteStride ?? w * k, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), get = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType], most = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] ?? 1 : 1; return i => Array.from({ length: k }, (_, c) => bin[get](o + i * s + c * w) / most); };
  const t = read('TRANSLATION'), r = read('ROTATION'), s = read('SCALE'); if (!t || !r || !s || count > 200000) return { count, place: null }; return { count, place: i => local({ translation: t(i), rotation: r(i), scale: s(i) }) };
}

export async function inspectGlb(file, options) { try { return await inspect(file, options); } catch (e) { if (e instanceof GlbError || e?.code) throw e; throw new GlbError(`The .glb file does not follow the format (${String(e?.message ?? e).slice(0, 120)}). Export it again.`); } }
async function inspect(file, { objects = 25 } = {}) {
  const size = (await stat(file)).size;
  if (size > 512 * MB) throw new GlbError(`The file is ${(size / MB).toFixed(0)} MB, which is too big to read here (512 MB) and for MUD (128 MB).`);
  const b = await readFile(file);
  const { doc, bin } = readGlb(b);
  const acc = doc.accessors ?? [], tri = p => { const n = acc[p.indices ?? p.attributes?.POSITION]?.count ?? 0, m = p.mode ?? 4; return m === 4 ? Math.floor(n / 3) : m === 5 || m === 6 ? Math.max(0, n - 2) : 0; };
  const list = [], all = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]; let triangles = 0, bare = 0, draws = 0, copied = 0, unplaced = false;
  let work = 0; // parts times copies over the whole file: a small file can ask for billions
  const met = new Set(); // in a valid file every node has one parent
  const visit = top => { for (const todo = [[top, I, 0]]; todo.length;) {
    const [i, m, depth] = todo.pop(), n = doc.nodes?.[i]; if (!n || met.has(i)) continue; if (depth > 2000) throw new GlbError('The file nests objects over 2000 deep. Export it again with fewer parents.'); met.add(i); const w = mul(m, local(n));
    if (n.mesh !== undefined) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; let t = 0; const inst = copies(n, doc, bin), parts = Math.max(1, doc.meshes?.[n.mesh]?.primitives?.length ?? 0); if (inst?.place && work + inst.count * parts > MOST) inst.place = null; work += inst?.place ? inst.count * parts : parts; if (work > 4 * MOST) throw new GlbError('The file draws its parts far too many times to be read here. Export it again with fewer objects.'); const times = inst ? inst.count : 1, where = inst?.place ? Array.from({ length: times }, (_, i) => mul(w, inst.place(i))) : [w]; if (inst) { copied += times; if (!inst.place) unplaced = true; }
      for (const p of doc.meshes?.[n.mesh]?.primitives ?? []) {
        t += tri(p) * times; draws++; if (p.material === undefined) bare++; const a = acc[p.attributes?.POSITION]; if (!a?.min || !a?.max) continue;
        for (const w of where) for (let c = 0; c < 8; c++) { const v = [0, 1, 2].map(k => (c >> k & 1 ? a.max : a.min)[k]); for (let k = 0; k < 3; k++) { const q = w[k] * v[0] + w[4 + k] * v[1] + w[8 + k] * v[2] + w[12 + k]; lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); } }
      }
      triangles += t; for (let k = 0; k < 3; k++) { all[0][k] = Math.min(all[0][k], lo[k]); all[1][k] = Math.max(all[1][k], hi[k]); }
      const r = v => v.map(x => (Number.isFinite(x) ? +x.toFixed(2) : null)); list.push({ name: line(n.name ?? doc.meshes?.[n.mesh]?.name ?? `node ${i}`), triangles: t, min: r(lo), max: r(hi) });
    }
    for (const c of [...n.children ?? []].reverse()) todo.push([c, w, depth + 1]);
  } };
  const inner = new Set((doc.nodes ?? []).flatMap(n => n.children ?? [])); for (const r of doc.scenes?.[doc.scene ?? 0]?.nodes ?? (doc.nodes ?? []).map((_, i) => i).filter(i => !inner.has(i))) visit(r);
  const textures = (doc.images ?? []).map(im => { const v = doc.bufferViews?.[im.bufferView]; const s = v && imageSize(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); return { name: line(im.name ?? 'image', 60), ...(s ? { px: s } : {}), external: !!im.uri && !im.uri.startsWith('data:') }; });
  const used = doc.extensionsUsed ?? [], need = doc.extensionsRequired ?? [], problems = [], warnings = [];
  if (size > 128 * MB) problems.push(`The file is ${(size / MB).toFixed(1)} MB. A whole MUD project must stay under 128 MB.`);
  if (textures.some(t => t.external) || (doc.buffers ?? []).some(x => x.uri && !x.uri.startsWith('data:'))) problems.push('It points to files outside itself, which will be missing in MUD. Export one self-contained .glb.');
  if (!list.length) problems.push('There are no visible meshes in the scene.'); else if (!triangles) problems.push('There is nothing to see in it: its objects hold no surfaces, only points, lines or nothing. Export it again with faces.');
  const lost = broken(doc, bin); if (lost) problems.push(`The file is damaged: ${lost}. Export it again.`);
  const odd = need.filter(k => !COMPRESSED[k] && !KNOWN.test(k)); if (odd.length) warnings.push(`It needs ${odd.slice(0, 3).map(k => line(k, 40)).join(', ')}, which web viewers often do not know. It may not load: test it in Development first.`);
  if (triangles > 50000) warnings.push(`${triangles.toLocaleString('en')} triangles. MUD suggests at most 50,000 in a whole scene for phones.`);
  const vram = textures.reduce((v, t) => v + (t.px ? t.px[0] * t.px[1] * 4 * 4 / 3 : 0), 0) / MB, lights = (doc.extensions?.KHR_lights_punctual?.lights ?? []).length;
  if (size > 16 * MB && size <= 128 * MB) warnings.push(`The file is ${(size / MB).toFixed(1)} MB. MUD suggests at most 16 MB in a scene for slow connections.`);
  if (vram > 256) warnings.push(`Textures need about ${Math.round(vram)} MB of graphics memory. MUD suggests at most 256 MB for phones.`);
  if (lights) warnings.push(`It holds ${lights} light${lights > 1 ? 's' : ''}. Add lights in MUD instead; at most 3, besides ambient and hemisphere.`);
  const mats = (doc.materials ?? []).length; if (mats > 25) warnings.push(`${mats} materials. MUD suggests at most 25 in a scene.`);
  const big = textures.filter(t => t.px && Math.max(...t.px) > 2048); if (big.length) warnings.push(`${big.length} texture${big.length > 1 ? 's are' : ' is'} over 2048 pixels (${big.slice(0, 3).map(t => `"${t.name}" ${t.px.join(' x ')}`).join(', ')}${big.length > 3 ? ', ...' : ''}). MUD advises at most 2048 x 2048.`);
  const blind = textures.filter(t => !t.px).length; if (blind) warnings.push(`The size of ${blind} texture${blind > 1 ? 's' : ''} could not be read, so the real texture memory is higher than shown.`);
  const look = (doc.materials ?? []).map(m => { const p = m.pbrMetallicRoughness ?? {}, c = p.baseColorFactor ?? [1, 1, 1, 1], glow = m.emissiveTexture || (m.emissiveFactor ?? [0, 0, 0]).some(v => v > 0.05), flat = m.extensions?.KHR_materials_unlit; return { name: line(m.name ?? 'unnamed', 40), gone: c[3] < 0.02 && (m.alphaMode === 'BLEND' || m.alphaMode === 'MASK'), black: !glow && Math.max(c[0], c[1], c[2]) < 0.02, metal: !glow && !flat && !p.metallicRoughnessTexture && (p.metallicFactor ?? 1) > 0.8 }; });
  const say = (list, text) => { if (list.length) warnings.push(`${list.length} of ${mats} materials ${text}: ${list.slice(0, 5).map(m => m.name).join(', ')}${list.length > 5 ? ', ...' : ''}.`); };
  say(look.filter(m => m.gone), 'are fully see-through, so nobody sees what wears them'); if (bare) warnings.push(`${bare} part${bare > 1 ? 's have' : ' has'} no material. Viewers then draw ${bare > 1 ? 'them' : 'it'} as one-sided metal, which looks dark. Give ${bare > 1 ? 'them' : 'it'} a material.`);
  say(look.filter(m => m.black), 'are black and will look black in any light'); say(look.filter(m => m.metal && !m.black), 'are fully metallic. Metal shows mostly reflections, so it looks dark where there is little to reflect');
  for (const [k, v] of Object.entries(COMPRESSED)) if (need.includes(k)) warnings.push(`It needs ${v}. MUD's docs do not say this works: test it in Development first.`);
  if (copied) warnings.push(`It draws ${copied.toLocaleString('en')} copies with GPU instancing. They are counted here, but MUD's docs do not say that they show up: test it in Development first, or export them as ordinary objects.${unplaced ? ' Where the copies stand could not be read, so the size shown is that of one.' : ''}`);
  const span = all[1].map((v, k) => v - all[0][k]);
  if (triangles && Math.max(...span) < 0.05) warnings.push('The whole model is under 5 cm. Check the units: 1 unit is 1 metre.');
  if (triangles && Math.max(...span) > 50 && Math.max(...span) <= 2000) warnings.push(`It is ${Math.round(Math.max(...span))} m long. If it is not a building or a landscape, it was probably made in centimetres: 1 unit is 1 metre.`);
  if (list.length && Math.max(...span) > 2000) warnings.push('The model is over 2 km across. Check the units: 1 unit is 1 metre.');
  if (list.length && Math.hypot(all[0][0] + span[0] / 2, all[0][2] + span[2] / 2) > 500) warnings.push('The model sits far from the origin. Place parts that belong together round 0,0,0.');
  const single = (doc.materials ?? []).filter(m => !m.doubleSided).length; if (single) warnings.push(`${single} of ${mats} materials are one-sided: thin walls and cloth vanish when seen from behind.`);
  return { size_mb: +(size / MB).toFixed(2), triangles, draw_calls: draws, materials: mats, texture_memory_mb: Math.round(vram), textures, animations: (doc.animations ?? []).length, extensions: used, bounds: all.flat().every(Number.isFinite) ? { min: all[0].map(v => +v.toFixed(2)), max: all[1].map(v => +v.toFixed(2)) } : null, objects: list.sort((a, c) => c.triangles - a.triangles).slice(0, objects), objects_total: list.length, problems, warnings };
}
