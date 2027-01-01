// Runs inside MUD's own editor page. Chrome sends this one function there as text, so it may use nothing from outside itself.
// It uses only the editor's own methods, never the person's account, cookies or storage. It publishes only to Development, and only when asked to.
export async function page(op, args = {}) {
  class No extends Error {}
  const no = m => { throw new No(m); }, E = globalThis.editor, KEY = Symbol.for('mud-editor-link'), HIDDEN = '(hidden)', MAX = 24e6;
  // "done" remembers requests that changed something, much longer than "jobs" remembers questions. Both outlive a change of project in the same page.
  const was = globalThis[KEY]?.v === 2 ? globalThis[KEY] : null; if (!was || was.editor !== E) Object.defineProperty(globalThis, KEY, { configurable: true, value: { v: 2, editor: E, jobs: new Map(), done: was?.done ?? new Map(), old: was?.old ?? new Set(), born: was?.born ?? Date.now(), reads: [], boxes: new Map(), mine: [], playing: false, busy: was?.busy ?? 0 } });
  const S = globalThis[KEY], clone = v => JSON.parse(JSON.stringify(v)), sleep = ms => new Promise(r => setTimeout(r, ms)), plain = s => String(s ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const soon = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(() => r('late'), ms); })]).finally(() => clearTimeout(t)); };

  // ---------- what state is the editor in
  const ownText = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join('').trim();
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  function readOnly() {
    for (let o = E; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const k of Object.getOwnPropertyNames(o)) if (/^(is|in)?_?(read_?only|time_?travel(l?ing)?)$/i.test(k)) { let v; try { v = E[k]; } catch { /* not ours to mend */ } if (v === true) return true; }
    return !!globalThis.document?.querySelectorAll && [...document.querySelectorAll('button,span,div,p')].some(e => /^(read[- ]only( mode)?|view only|time travel(l?ing)?( mode)?|exit time travel)$/i.test(ownText(e)) && shown(e));
  }
  /** Play mode, also when the person started it. */
  const playing = () => S.playing || ['playing', 'isPlaying', 'inPlayMode', 'isPlayMode', 'playMode'].some(k => { try { return E?.[k] === true; } catch { return false; } });
  const spot = () => globalThis.location?.pathname ?? ''; // MUD's project is in the path; what follows the ? may change while it is open;
  function ready(change) {
    if (!E?.scene?.serialize || !E.nodes) no('This tab shows no open MUD world. Open the project in XR Creator Studio and wait until the world is there.');
    if (E.sceneLoading || (E.projectLoaded === false && E.nodes.length < 2)) no('The world is still loading in the editor. Try again in a moment.');
    if (change && playing()) no('Play mode is on. Leave it first with editor_play.');
    if (change && readOnly()) no('The editor shows a read-only or older version of this world, so it cannot be changed. Go back to the current version first.');
  }
  /** Words from MUD or a world, for showing: on one line, short, and without addresses, which can hold keys. */
  const line = (s, n = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, n), bare = (e, n = 200) => line(String(e?.message ?? e).replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s"'<>)]+/gi, '(address)'), n);
  /** Set at the start of every request that changes something: stops when another project is there than the one it was meant for. */
  let hold = () => {};
  const sum = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  /** The project as MUD writes it, with AI keys taken out before anything leaves the page. */
  async function snap() {
    const raw = await E.scene.serialize(), text = JSON.stringify(raw.entities), doc = clone(raw); for (const e of Object.values(doc.entities)) for (const c of e.components ?? []) if (c.props?.apiKey) c.props.apiKey = HIDDEN;
    return { raw, text, doc };
  }
  const project = doc => ({ name: line(doc.metadata?.name || E.scene.name) || 'World', workspace: [E.workspace?.name, E.project?.workspace?.name, E.project?.workspaceName].map(v => (typeof v === 'string' ? line(v) : '')).find(Boolean) ?? null, key: `${doc.root}:${sum(spot())}` });
  const state = () => ({ objects: E.nodes.length - 1, unsaved: !!E.sceneModified, playing: playing(), undoable: S.mine.length });

  // ---------- comparing two projects
  const near = (a, b) => Math.abs(a - b) <= Math.max(1e-5, Math.abs(a) * 1e-12), // the same everywhere: a small move far from the middle is still a move
     HEX = /^#[0-9a-f]{6}$/i;
  /** Where "got" lacks what "want" says. Things only "got" has are not a fault unless "both" is set. */
  function lacks(want, got, at = '', both = false) {
    if (want === null && !both) return []; // left open, so MUD may fill it in, as it does with the category of a picture (seen January 2027)
    if (want === got || (typeof want === 'number' && typeof got === 'number' && near(want, got)) || (HEX.test(want) && HEX.test(got) && want.toLowerCase() === got.toLowerCase())) return [];
    if (want && got && typeof want === 'object' && typeof got === 'object' && Array.isArray(want) === Array.isArray(got)) { if (Array.isArray(want) && want.length !== got.length) return [at]; return [...new Set([...Object.keys(want), ...(both ? Object.keys(got) : [])])].flatMap(k => (want[k] === undefined && got[k] === undefined ? [] : lacks(want[k], got[k], at ? `${at}.${k}` : k, both))); }
    return [at || 'value'];
  }
  const parts = e => Object.fromEntries((e.components ?? []).map(c => [c.name, c.props ?? {}])), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ---------- MUD's own undo history
  const undos = () => E.history?.undos ?? no('This editor has no undo history that can be read, so nothing was changed.');
  const tail = (list, steps) => steps.length <= list.length && steps.every((s, i) => list[list.length - steps.length + i] === s);
  const fresh = last => { const u = undos(); return last ? u.slice(u.lastIndexOf(last) + 1) : u.slice(); }, equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  /** MUD makes an undo step of every click on an object (seen January 2027). Such steps on top change nothing in the world, so they are no reason to stop. */
  const click = s => !!s && Array.isArray(s.oldSelection) && Array.isArray(s.objects) && Object.keys(s).every(k => ['editor', 'id', 'oldSelection', 'objects'].includes(k));
  const noClicks = mine => undos().filter(s => !click(s) || mine.includes(s)), undoOne = async () => { const r = E.undo(); if (typeof r?.then === 'function') await r; };
  /** Takes back exactly these steps, newest first, and stops at anything that is not one of them. */
  async function takeBack(job) {
    const live = job.steps.filter(s => undos().includes(s)); if (!tail(noClicks(live), live)) return false;
    const passClicks = async () => { while (click(undos().at(-1)) && !live.includes(undos().at(-1)) && undos().at(-1) !== job.joined) await undoOne(); };
    while (live.length) { await passClicks(); const s = live.pop(); if (undos().at(-1) !== s) return false; await undoOne(); if (undos().includes(s)) return false; } if (job.back.length) await passClicks();
    for (const f of job.back.slice().reverse()) { const last = undos().at(-1); await f(); S.mine.find(j => j !== job && j.steps.includes(job.joined))?.steps.push(...fresh(last)); } return true;
  }
  /** Objects of this change that are no longer as Claude left them. MUD folds quick repeats into one undo step, so the undo list alone does not show it. */
  const touchedSince = (job, now) => Object.entries(job.after).filter(([id, a]) => { const g = now[id]; if (!a || !g) return !!a !== !!g; const x = parts(a), y = parts(g); delete x['editor-settings']; delete y['editor-settings']; return a.name !== g.name || a.parent !== g.parent || lacks(x, y, '', true).length > 0; }).map(([id, a]) => a?.name ?? now[id]?.name ?? 'the scene');
  const selected = () => (Array.isArray(E.selected) ? E.selected.slice() : E.selected && typeof E.selected === 'object' ? [E.selected] : []);
  /** Selects these again, as far as they still exist, without leaving an undo step. */
  function reselect(list) {
    const want = list.filter(n => n === E.scene || E.nodes.includes(n)), last = undos().at(-1); if (equal(selected(), want)) return true; if (typeof E.setSelection !== 'function') return false;
    try { E.setSelection(want, false); if (fresh(last).length) { E.undo(); return false; } } catch { return false; } return equal(selected(), want);
  }

  // ---------- changing the world
  const ALIAS = { shadow: { cast: 'castShadow', receive: 'receiveShadow' }, fog: { type: 'fogType', color: 'fogColor', near: 'fogNearDistance', far: 'fogFarDistance', density: 'fogDensity' }, background: { color: 'background' } }, FLAGS = ['walkable', 'collidable'], RESERVED = new Set(['parent', 'children', 'uuid', 'name', 'type', 'id', 'position', 'rotation', 'scale', 'quaternion', 'matrix', 'userData', 'layers', 'up']);
  const nameOf = (node, part, prop) => [ALIAS[part]?.[prop], ...(part === 'background' ? ['backgroundColor'] : []), prop].find(k => k && !(RESERVED.has(k)) && k in node && typeof node[k] !== 'function');
  /** A plain value in the form the node holds now: colours and vectors are objects in the editor. */
  function shaped(now, v) { if (now?.isColor && typeof v === 'string') { const c = now.clone(); c.set(v); return c; } if (now && (now.isVector2 || now.isVector3 || now.isVector4 || now.isEuler) && v && typeof v === 'object') { const c = now.clone(); for (const k of ['x', 'y', 'z', 'w']) if (k in v) c[k] = v[k]; return c; } return v && typeof v === 'object' ? clone(v) : v; }

  async function change({ want, base, title, until, kinds = {}, wait = 60000 }) {
    ready(true); undos(); const at = spot(), stage = E.scene, before = await snap(); if (S.reads.find(x => x.stamp === base)?.text !== before.text) no('The world was changed in the editor at the same moment. Nothing was done. Try again.');
    const B = before.doc.entities, W = want.entities, root = before.doc.root; if (want.root !== root) no('That change belongs to another project. Nothing was changed.');
    const live = new Map(E.nodes.map(n => [n.uuid, n])); live.set(root, E.scene); const ids = Object.keys(W).filter(id => id !== root), depth = id => { let d = 0; for (let k = id; k && k !== root && d < 1000; k = W[k]?.parent) d++; return d; }, top = (a, b) => depth(a) - depth(b) || (W[a].index ?? 0) - (W[b].index ?? 0);
    const added = ids.filter(id => !B[id]).sort(top), gone = Object.keys(B).filter(id => !W[id]), edited = [root, ...ids].filter(id => B[id] && !same(B[id], W[id])), moved = edited.filter(id => id !== root && B[id].parent !== W[id].parent).sort(top);
    for (const id of [...edited, ...gone]) if (!live.has(id)) no(`"${B[id].name ?? 'The scene'}" cannot be found in the editor. Nothing was changed.`);
    const notes = [], warnings = [], job = { title, steps: [], back: [], before: before.text, after: {} }, names = new Map();
    let away = false; const still = () => { if (globalThis.editor !== E || E.scene !== stage || spot() !== at) { away = true; no('Another project was opened in that tab in the meantime.'); } ready(true); };

    const kindOf = (id, e) => { const all = [...(E.nodeTypes ?? [])], fits = C => { try { return C.shouldDeserialize?.(e) === true; } catch { return false; } }; return all.find(C => kinds[id] && plain(C.nodeName) === plain(kinds[id])) ?? all.find(fits) ?? no(`This editor has no object of the kind "${kinds[id] ?? e.name}". Nothing was changed.`); };
    /** Builds objects outside the scene, with their files, so that the world itself changes only when all is ready. */
    async function prepare(list) {
      const out = new Map(), waiting = [];
      for (const [id, C] of list) {
        const e = clone(W[id]), key = before.raw.entities[id]?.components.find(c => c.props?.apiKey)?.props.apiKey; if (key) for (const c of e.components) if (c.props?.apiKey === HIDDEN) c.props.apiKey = key; // an AI key stays in the page and returns to its own object
        let n; const bad = x => warnings.push(`A file of "${e.name}" did not load${x?.message ? `: ${bare(x)}` : ''}.`);
        try { n = await soon(Promise.resolve(C.deserialize(E, e, p => { waiting.push(Promise.resolve(p).catch(bad)); }, bad)), wait); } catch (x) { no(`MUD could not build "${e.name}": ${bare(x)}. Nothing was changed.`); } if (n === 'late') no(`"${e.name}" took too long to build. Nothing was changed.`); if (!n || typeof n !== 'object') no(`MUD could not build "${e.name}". Nothing was changed.`); out.set(id, n);
      }
      if (waiting.length && await soon(Promise.all(waiting), wait) === 'late') warnings.push('Some files were still loading after a minute. Look at the result.'); return out;
    }
    const results = []; let foreign = false;
    /** One native step, noted in the list of our own steps. "undo" puts it back when MUD folds it into a step the person made just before. */
    function step(f, undo) {
      if (Date.now() > until) no('This took too long.'); const last = undos().at(-1), r = f(); if (typeof r?.then === 'function') results.push(Promise.resolve(r)); const more = fresh(last); job.steps.push(...more);
      if (!more.length && last && !job.steps.includes(last) && undo) { job.back.push(undo); job.joined = last; }
    }
    const settle = async () => { if (await soon(Promise.all(results.splice(0)), 30000) === 'late') no('MUD did not finish the change in time.'); };
    const clean = () => { if (job.steps.length && !tail(noClicks(job.steps), job.steps)) { foreign = true; no('Something else changed the world at the same moment.'); } };
    function place(node, e) {
      const t = parts(e).transform; if (!t) return; const put = (k, set) => { const v = t[k], now = node[k]; if (v && ['x', 'y', 'z'].some(a => !near(now[a], v[a]))) { const old = now.clone(), c = now.clone(); c.set(v.x, v.y, v.z, ...(k === 'rotation' ? ['XYZ'] : [])); step(() => E[set](node, c), () => E[set](node, old)); } };
      put('position', 'setPosition'); put('rotation', 'setRotation'); put('scale', 'setScale');
    }
    /** What to set on a live object, or null when it cannot be done by setting. */
    function settings(id) {
      const node = live.get(id), a = parts(B[id]), b = parts(W[id]), out = {};
      for (const f of FLAGS) if (!!a[f] !== !!b[f]) { if (typeof node[f] !== 'boolean') return null; out[f] = !!b[f]; }
      for (const k of Object.keys(a)) if (!b[k] && !FLAGS.includes(k)) return null;
      for (const [part, props] of Object.entries(b)) {
        if (part === 'transform' || FLAGS.includes(part)) continue; if (part === 'runtime-settings') { if (same(a[part], props)) continue; if (id !== root || !(node.configManager && typeof node.configManager === 'object')) return null; out.configManager = clone(props); continue; } // MUD keeps what visitors may do in one object if (typeof props !== 'object') { if (!same(a[part], props)) return null; continue; }
        for (const [p, v] of Object.entries(props)) { if (a[part] && same(a[part][p], v)) continue; const k = nameOf(node, part, p); if (!k) return null; out[k] = shaped(node[k], v); }
      }
      return out;
    }
    const kidsOf = n => E.nodes.filter(k => k.parent === n);
    function swap(made) {
      for (const [id, n] of made) {
        const old = live.get(id), kids = kidsOf(old), up = old.parent, row = kidsOf(up), next = row[row.indexOf(old) + 1]; step(() => E.addObject(n, up)); place(n, W[id]);
        for (const k of kids) { step(() => E.reparent(k, n)); place(k, W[k.uuid] ?? B[k.uuid]); } step(() => E.removeObject(old)); n.uuid = id; live.set(id, n); if (n.name !== W[id].name) step(() => E.setProperty(n, 'name', W[id].name)); if (next) { step(() => E.reparent(n, up, next)); place(n, W[id]); } notes.push(`"${W[id].name}" was replaced by a new copy with the new settings, because MUD cannot change them in place.`);
      }
    }
    /** Reads the world again and lists what is not as wanted. */
    async function check() {
      const got = await snap(), G = got.doc.entities, miss = new Map(), put = (id, w) => w.length && miss.set(id, [...(miss.get(id) ?? []), ...w]), side = [], row = (D, p) => Object.keys(D).filter(k => D[k].parent === p && W[k]).sort((a, b) => D[a].index - D[b].index).join();
      for (const id of [root, ...ids]) {
        if (!G[id]) { put(id, ['it is not there']); continue; } const a = parts(W[id]), b = parts(G[id]), touched = !B[id] || edited.includes(id);
        if (id !== root) { if (G[id].parent !== W[id].parent) put(id, ['its group']); if (G[id].name !== W[id].name) { if (!B[id]) names.set(W[id].name, G[id].name); else put(id, ['name']); } }
        if (!touched) { if (lacks(parts(B[id]), b, '', true).length) side.push(G[id].name ?? 'the scene'); continue; }
        for (const [part, props] of Object.entries(a)) if (part !== 'editor-settings') put(id, !(part in b) ? [part] : lacks(props, b[part], part)); for (const f of FLAGS) if (b[f] && !a[f]) put(id, [f]);
      }
      for (const id of gone) if (G[id]) put(id, ['it is still there']); for (const id of Object.keys(G)) if (!W[id] && !B[id]) side.push(`${G[id].name} (new)`);
      return { got, miss, side, order: [root, ...ids].some(p => row(W, p) !== row(G, p)) };
    }

    const sets = new Map(), swaps = []; for (const id of edited) { const s = settings(id); if (s) sets.set(id, s); else if (id === root) no('MUD has no way to change this setting of the whole scene in place. Nothing was changed.'); else swaps.push(id); }
    const made = await prepare([...added.map(id => [id, kindOf(id, W[id])]), ...swaps.map(id => [id, live.get(id).constructor])]);
    if ((await snap()).text !== before.text) no('The world was changed in the editor while new objects were loading. Nothing was done. Try again.');
    const call = `${String(title).slice(0, 80)}`, undo0 = undos().slice(), redo0 = Array.isArray(E.history.redos) ? E.history.redos.slice() : null, chosen = selected(); let left = null; // the world as Claude left it, while nothing of Claude's is under way
    const marks = id => [live.get(id)?.issues].flat().filter(Boolean), known = new Map(edited.map(id => [id, new Set(marks(id))])), newMarks = id => marks(id).filter(m => !known.get(id)?.has(m)).map(i => bare(i?.message ?? i, 160)).filter(Boolean);
    const keep = D => Object.fromEntries([...new Set([...added, ...edited, ...gone])].map(id => [id, D[id] ?? null])); still();
    try {
      // No waiting from here to settle(): the page does nothing else meanwhile, so the person cannot get in between.
      for (const id of added) { const n = made.get(id); n.uuid = id; step(() => E.addObject(n, live.get(W[id].parent))); n.uuid = id; live.set(id, n); place(n, W[id]); }
      for (const id of moved) { const n = live.get(id); step(() => E.reparent(n, live.get(W[id].parent))); if (!swaps.includes(id)) place(n, W[id]); }
      for (const [id, s] of sets) { const n = live.get(id), k = Object.keys(s), old = Object.fromEntries(k.map(p => [p, n[p]?.clone && typeof n[p].clone === 'function' ? n[p].clone() : n[p]])); if (id !== root) place(n, W[id]); if (k.length === 1) step(() => E.setProperty(n, k[0], s[k[0]]), () => E.setProperty(n, k[0], old[k[0]])); else if (k.length) step(() => E.setProperties(n, s), () => E.setProperties(n, old)); }
      const xyz = v => ({ x: v.x, y: v.y, z: v.z }), put = new Map([...sets.keys()].filter(id => id !== root).map(id => { const n = live.get(id); return [id, { position: xyz(n.position), rotation: xyz(n.rotation), scale: xyz(n.scale) }]; })); // as MUD holds it right after setting: only what differs later was moved by somebody
      swap(swaps.map(id => [id, made.get(id)])); for (const id of gone) if (!gone.includes(B[id].parent)) step(() => E.removeObject(live.get(id)));
      await settle(); let r = await check(); left = r.got; still();
      const again = [...r.miss.keys()].filter(id => id !== root && B[id] && W[id] && sets.has(id) && r.got.doc.entities[id]); // settings that did not stick
      if (again.length && again.length === r.miss.size) { const G = r.got.doc.entities, dragged = again.filter(id => { const got = parts(G[id]).transform; return got && put.has(id) && lacks(put.get(id), got).length; }); if (dragged.length) { left = null; foreign = true; no(`${dragged.map(id => `"${line(G[id].name)}"`).join(', ')} was moved by somebody at the same moment.`); }
        clean(); const copies = await prepare(again.map(id => [id, live.get(id).constructor])); if ((await snap()).text !== left.text) { foreign = true; no('Something else changed the world at the same moment.'); } clean(); still(); left = null; swap([...copies]); await settle(); r = await check(); left = r.got; still(); }
      if (r.miss.size) no(`MUD did not take this: ${[...r.miss].slice(0, 8).map(([id, w]) => `${W[id]?.name ?? B[id]?.name ?? 'scene'} (${[...new Set(w)].slice(0, 6).join(', ')})`).join('; ')}.${[...r.miss.values()].flat().some(w => FLAGS.includes(w)) ? ' This kind of object may not be able to hold that. A .glb model can.' : ''}`);
      if (r.side.length) notes.push(`MUD also changed: ${[...new Set(r.side)].slice(0, 10).join(', ')}.`); if (r.order) notes.push('The order in the object list differs a little from the plan. Places are right.');
      const plainly = [...names].filter(([a, b]) => a.replace(/\s/g, '_').replace(/[^\p{L}\p{N}_]/gu, '') === b); for (const [a, b] of names) if (!plainly.some(x => x[0] === a)) notes.push(`MUD named "${a}" "${b}".`); if (plainly.length) notes.push(`MUD writes names without spaces and signs, such as "${plainly[0][1]}". The names used here still work.`);
      // What MUD itself marks in red beside an object. A floor or file set in place loads only now.
      const filed = edited.filter(id => { const a = parts(B[id]), b = parts(W[id]); return Object.keys(b).some(k => ['src', 'navMeshSrc'].some(p => b[k]?.[p] && b[k][p] !== a[k]?.[p])); }); if (filed.length) for (let i = 0; i < 10 && !filed.some(id => newMarks(id).length); i++) await sleep(Math.min(300, wait / 20));
      for (const id of [...added, ...edited]) { const fresh = [...new Set(newMarks(id))]; if (fresh.length) warnings.push(`MUD says about "${W[id].name ?? 'the scene'}": ${fresh.slice(0, 3).join('; ')}`); }
      const G = r.got.doc.entities, called = id => G[id].name ?? 'Scene', really = edited.filter(id => { const a = parts(B[id]), b = parts(G[id]); return B[id].name !== G[id].name || B[id].parent !== G[id].parent || Object.keys({ ...a, ...b }).some(k => !same(a[k], b[k])); }), idle = edited.filter(id => !really.includes(id));
      if (idle.length) notes.push(`Left as it was, because the difference is under a hundredth of a millimetre or MUD already had it: ${idle.slice(0, 10).map(called).join(', ')}.`);
      if (job.steps.length || job.back.length) S.mine.push(Object.assign(job, { title: call, after: keep(G) })); if (S.mine.length > 50) S.mine.shift();
      return { project: project(r.got.doc), added: added.map(called), changed: really.map(called), removed: gone.map(id => B[id].name), steps: job.steps.length, warnings: [...new Set(warnings)], notes, ...state() };
    } catch (e) {
      await Promise.allSettled(results.splice(0)); const why = e instanceof No ? e.message : `MUD stopped with: ${bare(e, 300)}.`; if (away) no(`${why} Claude's change to the first project may be half done. Open that project again and look at it before saving.`);
      if (left && touchedSince({ after: keep(left.doc.entities) }, (await snap()).doc.entities).length) foreign = true; let back = false; if (!foreign) try { back = await takeBack(job); } catch { /* told below */ }
      const end = await snap(), now = end.text, mine = job.steps.filter(s => undos().includes(s)).length;
      if (!back) { if (mine) S.mine.push(Object.assign(job, { title: call, before: null, after: keep((left ?? end).doc.entities) })); no(`${why} ${mine} of Claude's ${job.steps.length} steps are still in the world, mixed with other changes, and were left alone. Look at the world, and use Undo in MUD if needed.`); }
      const lost = [], clean0 = equal(undos(), undo0); // the failed work must not come back with Redo, and what the person could redo before, they still can
      try { const r = E.history.redos; if (!redo0) throw 0; r.splice(0, r.length, ...(clean0 && now === before.text ? redo0 : r.filter(s => !job.steps.includes(s)))); if (!clean0) lost.push(`MUD's undo list has one step more than before${redo0.length ? ', and what could be redone before cannot be redone now' : ''}`); } catch { lost.push('MUD\'s Redo may bring the failed change back, so do not press it'); }
      if (!reselect(chosen)) lost.push('the selection in the editor could not be put back'); const tell = lost.length ? ` But ${lost.join('; and ')}.` : ' So are the selection and the undo and redo lists.';
      if (now === before.text) no(`${why} Every step was undone, and the world was compared: it is exactly as before.${tell}`);
      no(`${why} Claude's steps were undone, but the world is not exactly as it was before. Look at it in the editor, and do not save if something is wrong.`);
    }
  }

  async function undo({ count = 1 }) {
    ready(true); const done = [], after = 'Something was changed in the editor after Claude\'s last change. Claude does not undo that. Undo it in MUD first, or ask for a new change instead.'; let stop = '';
    while (done.length < count && S.mine.length) {
      const job = S.mine.at(-1), live = job.steps.filter(s => undos().includes(s)); if (!live.length && !undos().includes(job.joined)) { S.mine.pop(); continue; } // the person undid it already
      const top = () => tail(noClicks([...live, job.joined]), live) && (live.length || noClicks([job.joined]).at(-1) === job.joined); if (!top()) { stop = after; break; }
      const other = touchedSince(job, (await snap()).doc.entities); ready(true); hold(); if (!top() || S.mine.at(-1) !== job) { stop = after; break; }
      if (other.length) { stop = `${other.slice(0, 5).map(n => `"${n}"`).join(', ')} ${other.length > 1 ? 'are' : 'is'} no longer as Claude left ${other.length > 1 ? 'them' : 'it'}: somebody changed ${other.length > 1 ? 'them' : 'it'} right afterwards, and MUD keeps both changes as one undo step. Nothing was undone there, so that work is kept. Ask for a new change instead.`; break; }
      const ok = await takeBack({ ...job, steps: live }); S.mine.pop(); const now = (await snap()).text; done.push({ title: job.title, steps: live.length, exact: ok && job.before !== null && now === job.before }); if (!ok) { stop = 'The undo stopped half way. Look at the world in the editor.'; break; }
    }
    if (!done.length) no(stop || 'There is no change by Claude left to undo.'); if (selected().some(n => n !== E.scene && !E.nodes.includes(n))) reselect(selected()); return { undone: done, stop, ...state() };
  }

  async function look({ view = 'current', object, from, to, cut, width = 1280, height = 720 }) {
    ready(); const T = globalThis.THREE, c = E.camera; if (!c || !E.takeScreenshot) no('This editor cannot take a picture.'); if ((view !== 'current' || from || to) && !T) no('This editor can only show its current view.');
    const V = (x, y, z) => new T.Vector3(x, y, z), at = n => { n.updateMatrixWorld?.(true); return n.getWorldPosition(V(0, 0, 0)); }, ahead = n => V(0, 0, 1).applyQuaternion(n.getWorldQuaternion(new T.Quaternion()));
    const pick = (test, what) => { const hit = E.nodes.filter(test); if (!hit.length) no(what); if (object && hit.length > 1) no(`${hit.length} objects are called "${object}".`); return hit[0]; }, called = n => n.name === object || n.name === object?.replace(/\s/g, '_').replace(/[^\p{L}\p{N}_]/gu, '');
    const box = list => { const b = new T.Box3(); for (const n of list) { const one = new T.Box3().setFromObject(n), p = at(n); if ([one.min, one.max].every(v => [v.x, v.y, v.z].every(x => Number.isFinite(x) && Math.abs(x) < 5000))) b.union(one); b.expandByPoint(p); } return b; };
    const keep = { p: c.position.clone(), q: c.quaternion.clone(), up: c.up.clone(), near: c.near, far: c.far, aspect: c.aspect }, half = Math.tan((c.fov ?? 50) * Math.PI / 360); let eye, aim;
    if (view === 'spawn') { const s = pick(n => (object ? called(n) : /^spawnpoint$/.test(plain(n.nodeName)) || (/^waypoint$/.test(plain(n.nodeName)) && n.canBeSpawnPoint)), object ? `There is no object called "${object}".` : 'There is no spawn point.'), d = ahead(s); eye = at(s); eye.y += 1.6; d.y = 0; if (!d.length()) d.set(0, 0, 1); aim = eye.clone().add(d.normalize()); }
    if (view === 'object') { if (!object && !to) no('Give the name of the object to look at.'); if (object) { const n = pick(called, `There is no object called "${object}".`), b = box([n]), r = Math.max(b.getSize(V(0, 0, 0)).length() / 2, 0.3); aim = b.getCenter(V(0, 0, 0)); const d = ahead(n); d.y = 0; if (d.length() < 0.01) d.set(0, 0, 1); d.normalize(); d.y = 0.35; eye = aim.clone().add(d.normalize().multiplyScalar(r / half * 1.1 + 0.2)); } else { aim = V(...to); eye = aim.clone().add(V(0, 1.5, 4)); } }
    if (view === 'above') { const seen = E.nodes.filter(n => /^(model|primitivemesh|primitive|text|image|video|pdf|spawnpoint|waypoint|boxcollider|mediaframe)$/.test(plain(n.nodeName))), b = box(seen.length ? seen : [E.scene]), m = b.getCenter(V(0, 0, 0)), s = b.getSize(V(0, 0, 0)), roof = Math.min(b.max.y, cut ?? Infinity), d = Math.max(s.z / 2 / half, s.x / 2 / half / (width / height), 2) * 1.1 + 0.5; eye = V(m.x, roof + d, m.z); aim = V(m.x, roof, m.z); c.up.set(0, 0, -1); c.far = Math.max(c.far, d + s.y + 50); if (cut !== undefined) c.near = d; }
    if (view === 'current' && (from || to)) { eye = from ? V(...from) : c.position.clone(); aim = eye.clone().add(V(0, 0, -1).applyQuaternion(c.quaternion)); } if (from) eye = V(...from); if (to) aim = V(...to);
    // MUD takes its pictures through the Scene Preview Camera, wherever the person looks from (seen January 2027). So that one is lent for a moment: no undo step, and its own place, turn and lens come back exactly.
    const lens = E.nodes.find(n => /^(scene)?previewcamera$/.test(plain(n.nodeName))), own = lens && { p: lens.position.clone(), r: lens.rotation.clone(), fov: lens.fov, near: lens.near, far: lens.far };
    const lend = () => { const up = lens.parent; if (up && up !== E.scene && up.worldToLocal && T) { lens.position.copy(up.worldToLocal(c.position.clone())); lens.quaternion.copy(up.getWorldQuaternion(new T.Quaternion()).invert().multiply(c.quaternion)); } else { lens.position.copy(c.position); lens.quaternion.copy(c.quaternion); } Object.assign(lens, { fov: view === 'spawn' ? 80 : c.fov ?? 50, near: c.near, far: c.far }); lens.updateMatrixWorld?.(true); own.lent = [lens.position.clone(), lens.rotation.clone()]; }, still = (a, b) => ['x', 'y', 'z'].every(k => a[k] === b[k]);
    let blob; try { if (eye) { if (eye.distanceTo(aim) < 0.001) no('The camera cannot look at the place it stands on.'); c.position.copy(eye); c.lookAt(aim); c.updateProjectionMatrix(); c.updateMatrixWorld(true); } if (lens) lend(); blob = await soon(Promise.resolve(E.takeScreenshot(width, height)), args.limit ?? 20000); } finally { if (lens) { /* not when the person moved it meanwhile */ if (own.lent && still(lens.position, own.lent[0]) && still(lens.rotation, own.lent[1])) { lens.position.copy(own.p); lens.rotation.copy(own.r); } for (const k of ['fov', 'near', 'far']) if (own[k] !== undefined) lens[k] = own[k]; else delete lens[k]; lens.updateMatrixWorld?.(true); } c.position.copy(keep.p); c.quaternion.copy(keep.q); c.up.copy(keep.up); Object.assign(c, { near: keep.near, far: keep.far, aspect: keep.aspect }); c.updateProjectionMatrix(); c.updateMatrixWorld(true); }
    if (blob === 'late') no('MUD took too long over the picture. Bring the tab to the front and try again.'); if (!blob?.size) no('MUD gave no picture. Bring the tab to the front and try again.'); const b = new Uint8Array(await blob.arrayBuffer()); if (b.length > 3.5e6) no('The picture is too large. Ask for a smaller one.'); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return { image: btoa(s), type: b[0] === 0x89 ? 'image/png' : 'image/jpeg', from: eye ? [eye.x, eye.y, eye.z].map(n => +n.toFixed(2)) : keep.p.toArray().map(n => +n.toFixed(2)) };
  }

  const press = e => { for (const [K, t] of [[globalThis.PointerEvent ?? MouseEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [globalThis.PointerEvent ?? MouseEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']]) e.dispatchEvent(new K(t, { bubbles: true, cancelable: true, view: window, button: 0, detail: 1, pointerType: 'mouse', isPrimary: true })); };
  async function save() {
    ready(true); if (!E.sceneModified) return { saved: true, pressed: false }; const stage = E.scene, gone = () => { if (globalThis.editor !== E || E.scene !== stage) no('Another project was opened in that tab while MUD was saving. Whether the first one was saved is not known. Open it again and look.'); };
    const find = re => [...document.querySelectorAll('button,a,li,div,span,p,[role=menuitem]')].filter(e => re.test(ownText(e)) && shown(e)), item = () => find(/^save project$/i)[0]; let hit = item();
    if (!hit) for (const m of find(/^project$/i).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).slice(0, 4)) { press(m); for (let i = 0; i < 10 && !hit; i++) { await sleep(100); hit = item(); } if (hit) break; }
    if (!hit) no('The menu item Project > Save Project was not found, so nothing was saved. The person can press Ctrl+S or Cmd+S in the editor.'); hold(); press(hit);
    for (let i = 0; i < 90 && E.sceneModified; i++) { await sleep(500); gone(); } gone(); if (E.sceneModified) no('Save Project was pressed, but MUD still says there are unsaved changes. MUD may be asking something in the tab, so look there.'); return { saved: true, pressed: true };
  }

  // ---------- files into the project's Assets
  /** The address that MUD's own Copy URL gives. The shorter one, /assets/ with the number alone, is a description of the file: models and pictures cope with it, a custom floor does not (seen January 2027). */
  const ENDS = /\.(glb|png|jpe?g|gif|webp|mp3|wav|ogg|m4a|mp4|webm|mov|pdf)$/i, BY = [[/gltf|model/i, '.glb'], [/png/i, '.png'], [/jpe?g/i, '.jpg'], [/gif/i, '.gif'], [/webp/i, '.webp'], [/audio\/mpeg|mp3/i, '.mp3'], [/mp4/i, '.mp4'], [/pdf/i, '.pdf']];
  const address = (id, name, type) => { const end = ENDS.exec(String(name ?? ''))?.[0].toLowerCase() ?? BY.find(([re]) => re.test(String(type ?? '')))?.[1]; return end ? `https://persistence.mud.foundation/files/${id}${end}` : `https://persistence.mud.foundation/assets/${id}`; }, sound = id => typeof id === 'string' && /^[\w-]{6,100}$/.test(id);
  function shelf() { const s = [...(E.sources ?? [])].find(x => x?.id === 'my-media'); if (typeof s?.upload !== 'function') no('This editor has no Assets that can be reached from here. The person can upload the file by hand under Assets.'); return s; }
  /** What is in Assets, newest first: name, type, size and address, and nothing else that MUD sends along. */
  async function assets() {
    ready(); const s = shelf(); if (typeof s.search !== 'function') no('This editor cannot list its Assets.'); const c = new AbortController(), r = await soon(Promise.resolve(s.search('', {}, null, c.signal)), 20000); if (r === 'late') { c.abort(); no('MUD did not list the Assets in time.'); }
    return { assets: (r?.results ?? []).filter(x => sound(x?.id)).slice(0, 200).map(x => ({ name: String(x.title ?? x.name ?? '').slice(0, 200), type: String(x.type ?? '').slice(0, 80), size: Number(x.size) || null, src: address(x.id, ENDS.test(x.title ?? '') ? x.title : x.name ?? x.title, x.type) })) };
  }
  /** One part of a file. The same part twice does no harm. */
  function piece({ box, at, data }) { for (const [k, b] of S.boxes) if (Date.now() - b.time > 600000) S.boxes.delete(k); const b = S.boxes.get(box) ?? { parts: [] }; b.time = Date.now(); const t = atob(data), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); b.parts[at] = u; S.boxes.set(box, b); return { got: u.length }; }
  async function upload({ box, name, type, size, limit = 120000 }) {
    const b = S.boxes.get(box); S.boxes.delete(box); ready(true); const s = shelf(); if (!b) no('The file did not arrive in the editor. Try again.'); const file = new File(Array.from(b.parts, x => x ?? new Uint8Array()), name, { type }); if (file.size !== size) no('The file arrived incomplete. Nothing was uploaded. Try again.');
    const ok = [s.acceptFileTypes].flat(3).flatMap(x => (typeof x === 'string' ? x.split(',') : [])).map(x => x.trim().toLowerCase()).filter(Boolean), end = name.slice(name.lastIndexOf('.')).toLowerCase(), fits = x => x === type || x === end || `.${x}` === end || x === '*' || x === '*/*' || (x.endsWith('/*') && type.startsWith(x.slice(0, -1)));
    if (ok.length && !ok.some(fits)) no(`MUD does not take ${end} files here. It takes: ${ok.slice(0, 20).join(', ')}.`); hold(); const c = new AbortController(); let r;
    try { r = await soon(Promise.resolve(s.upload([file], () => {}, c.signal)), limit); } catch (e) { no(`MUD did not take "${name}": ${bare(e)}. It may still have arrived: look in Assets before trying again.`); }
    if (r === 'late') { c.abort(); no(`Uploading "${name}" took over ${Math.round(limit / 1000)} seconds and was stopped. It may still have arrived: look in Assets before trying again.`); }
    const id = [r].flat()[0]?.assetId; if (!sound(id)) no(`MUD took "${name}" but gave no address for it. Look in Assets: Copy URL there gives it.`); return { src: address(id, name, type), ...state() };
  }

  // ---------- publishing, to Development only. The whole way was gone once on the real site, in January 2027.
  async function publish({ name, called, author, limit = 180000 }) {
    ready(true); const end = Date.now() + limit, at = spot(), stage = E.scene; let final = false; const quit = m => no(`${m} ${final ? 'Publish was pressed, so the project may or may not be published now. Look at the editor.' : 'Nothing was published.'} MUD's windows were left as they are.`);
    const word = e => (e.innerText ?? e.textContent ?? '').trim().replace(/\s+/g, ' ') || e.getAttribute('aria-label')?.trim() || '', usable = e => !e.disabled && e.getAttribute('aria-disabled') !== 'true', buttons = (re, within = document) => [...within.querySelectorAll('button,[role=button],input[type=submit]')].filter(e => (re.test(word(e)) || re.test(e.value ?? '')) && shown(e));
    const wait = async (f, ms) => { for (const stop = Math.min(end, Date.now() + ms); ;) { if (globalThis.editor !== E || E.scene !== stage || spot() !== at) quit('The editor went to another page.'); const v = f(); if (v) return v; if (Date.now() > stop) return null; await sleep(150); } };
    /** Which of the two is chosen. Anything that is not plainly Development counts as not Development. */
    function mode(within) {
      const hits = re => [...within.querySelectorAll('*')].filter(e => re.test(ownText(e)) && shown(e)), dev = hits(/^development( mode)?$/i), live = hits(/^production( mode)?$/i);
      const on = e => { for (let x = e, i = 0; x && within.contains(x) && i < 3; x = x.parentElement, i++) { const radio = x.matches('label,li,[role=radio]') && x.querySelector('input[type=radio],input[type=checkbox]'); if (radio) return radio.checked; const turn = x.querySelectorAll('[role=switch],input[type=checkbox]'); if (turn.length === 1 && !x.querySelector('button:not([role=switch])')) return turn[0].checked ?? turn[0].getAttribute('aria-checked') === 'true'; for (const a of ['aria-selected', 'aria-checked', 'aria-pressed', 'data-state', 'data-selected']) { const v = x.getAttribute(a); if (/^(true|active|checked|on|selected)$/i.test(v)) return true; if (/^(false|inactive|unchecked|off)$/i.test(v)) return false; } } return null; };
      if (live.some(e => on(e) === true) || (live.length && !dev.length)) return 'production'; if (dev.some(e => on(e) === true) || (dev.length && !live.length && !dev.every(e => on(e) === false))) return 'development'; return dev.length || live.length ? 'unclear' : 'none';
    }
    const mustBeDev = (within, where) => { const m = mode(within); if (m === 'production') quit(`MUD is set to Production ${where}. This tool publishes only to Development. The person can switch it to Development.`); if (m === 'unclear') quit(`It is not clear ${where} whether Development or Production is chosen.`); return m; };
    /** The smallest box round a button that also says Development or Production, or holds the given field. */
    const around = (b, test) => { for (let x = b.parentElement; x && x !== document.body && x !== document.documentElement; x = x.parentElement) if (test(x)) return x; return null; }, panel = () => { for (const b of buttons(/^publish$/i)) { const p = around(b, x => mode(x) !== 'none'); if (p) return { b, p }; } return null; };
    let first = panel(); if (!first) { const l = buttons(/^launch$/i); if (!l.length) quit('The Launch button was not found.'); if (l.length > 1) quit('There is more than one Launch button.'); press(l[0]); first = await wait(panel, 4000); if (!first && l[0].isConnected && usable(l[0])) { if (l[0].getAttribute('aria-expanded') !== 'true') press(l[0]); first = await wait(panel, 6000); } /* the first press closes the panel when it stood open unseen */ } if (!first) quit('Launch was pressed, but no panel with Development and Publish appeared.');
    mustBeDev(first.p, 'in the Launch panel'); if (!usable(first.b)) quit('The Publish button in the Launch panel cannot be pressed.'); press(first.b);
    const title = () => [...document.querySelectorAll('h1,h2,h3,h4,div,span,p,strong')].find(e => /^(project )?health check/i.test(ownText(e)) && shown(e)), fieldOf = e => [...(e.labels ?? [])].map(word).concat(e.getAttribute('aria-label') ?? '', e.placeholder ?? '', e.name ?? '', e.id ?? '', ownText(e.parentElement ?? e), e.previousElementSibling ? word(e.previousElementSibling) : '').join(' ');
    const fields = () => [...document.querySelectorAll('input:not([type]),input[type=text],textarea')].filter(shown), nameField = () => fields().find(e => /\bname\b/i.test(fieldOf(e)) && !/author|creator/i.test(fieldOf(e)) && around(e, x => buttons(/^publish$/i, x).length));
    if (!(await wait(title, 30000))) quit('The Health Check did not appear after Publish.'); const go = await wait(() => buttons(/^continue$/i).find(usable), 90000), box = title() && around(title(), x => buttons(/^continue$/i, x).length), health = box ? word(box).slice(0, 600) : ''; if (!go) quit(`The Health Check does not let it go on.${health ? ` It says: ${health}` : ''}`); if (box) mustBeDev(box, 'in the Health Check'); press(go);
    const field = await wait(nameField, 20000); if (!field) quit('After the Health Check, no window with a Name and a Publish button appeared.'); const form = around(field, x => buttons(/^publish$/i, x).length);
    const fill = (e, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }; if (name || !field.value.trim()) fill(field, name || called || 'World'); const who = fields().find(e => form.contains(e) && /author|creator/i.test(fieldOf(e))); if (who && author) fill(who, author);
    const last = await wait(() => buttons(/^publish$/i, form).find(usable), 5000); if (!last) quit(`The last Publish button cannot be pressed.${who && !who.value.trim() ? ' MUD may want an author: ask the person for the name to show.' : ''}`); if (!form.isConnected) quit('The last window changed.'); mustBeDev(form, 'in the last window');
    const links = () => new Set([...[...document.querySelectorAll('a[href]')].filter(shown).map(e => e.href), ...[...document.querySelectorAll('input')].filter(shown).map(e => e.value), ...[...document.querySelectorAll('p,span,div,code')].filter(shown).map(ownText)].map(t => String(t).trim().match(/^https:\/\/(?:[a-z0-9-]+\.)?verse\.mud\.foundation\/(?=\w*[A-Z\d])[A-Za-z0-9]{5,12}(?:\/[\w-]*)?\/?$/)?.[0]).filter(Boolean)), title0 = plain(called ?? name), said = re => [...document.querySelectorAll('h1,h2,h3,h4,p,span,div,strong,li,[role=alert],[role=status]')].filter(e => { const t = ownText(e); return t.length < 300 && re.test(t) && shown(e) && !(title0 && plain(t).includes(title0)) && !(name && plain(t).includes(plain(name))); }).map(e => bare(ownText(e), 200));
    // Seen in January 2027: "Your Verse has been published and is now available." with the link. Without such words nothing is called done: an older link may stand on the page.
    const GOOD = /\b(published|now available|now live)\b/i, BAD = /\b(publish\w* (has )?failed|failed to publish|(could ?n[o']t|cannot|unable to) (be )?publish\w*|upload failed|limit reached|something went wrong)\b/i, old = new Set([...said(BAD), ...said(GOOD)]), before = links();
    hold(); final = true; press(last); let fresh1 = null, since = 0, failed = null, good = false, bad = 0; await wait(() => { const gone = !form.isConnected || !shown(form) || !buttons(/^publish$/i, form).length, now = [...links()]; good ||= said(GOOD).some(t => !old.has(t)); fresh1 = good ? now.find(l => !before.has(l)) ?? now[0] ?? null : null; if (good && fresh1) return true; if (!good) { const t = said(BAD).find(t => !old.has(t)); if (t) { failed ??= t; bad ||= Date.now(); if (Date.now() - bad > 1500) return true; } } if (gone) since ||= Date.now(); return gone && Date.now() - since > 20000; }, 120000); // the link may come a little after the window goes
    if (!fresh1 && failed) quit(`MUD says: "${failed}".`); if (!fresh1) quit(links().size ? 'The window closed, but MUD did not say that it worked. The link on the page was there before.' : 'MUD showed no link afterwards.'); const done = buttons(/^keep editing$/i)[0]; if (done) press(done); return { link: fresh1, health, ...state() }; // the way through was seen in January 2027: Publish, Health Check, Continue, Name, Publish, then a window with the link
  }

  const OPS = {
    status: async () => { ready(); const d = await snap(); return { project: project(d.doc), read_only: readOnly(), ...state() }; },
    read: async () => { ready(); const d = await snap(); if (d.text.length > MAX) no('This world is too large to read this way (over 24 MB).'); const stamp = Math.random().toString(36).slice(2) + Date.now().toString(36); S.reads.push({ stamp, text: S.reads.find(x => x.text === d.text)?.text ?? d.text }); if (S.reads.length > 6) S.reads.shift(); return { doc: d.doc, stamp, project: project(d.doc), ...state() }; },
    change, undo, look, save, assets, piece, upload, publish,
    play: async ({ on }) => { ready(); if (on === playing()) return state(); hold(); if (on && readOnly()) no('The editor shows a read-only or older version of this world.'); await (on ? E.enterPlayMode() : E.leavePlayMode()); S.playing = on; return state(); },
  };
  const WRITES = ['change', 'undo', 'play', 'save', 'upload', 'publish'], run = async () => {
    if (S.busy > Date.now()) return { error: 'The editor is still busy with the last request. Try again in a moment.' }; S.busy = Date.now() + 240000 + (args.limit ?? 0);
    try {
      if (WRITES.includes(op) && args.key !== undefined) { ready(); const stage = E.scene, at = spot(), p = project((await snap()).doc); if (p.key !== args.key) no(`Another project is open there now: "${p.name}". This was meant for a different one, so nothing was done. Use editor_status, and ask the person which one they mean.`); hold = () => { if (globalThis.editor !== E || E.scene !== stage || spot() !== at) no('Another project was opened in that tab in the meantime, so this was not done there.'); }; hold(); }
      return { ok: await (Object.hasOwn(OPS, op) ? OPS[op](args) : no('This extension is older than the plugin and does not know that request. Update the extension.')) }; } catch (e) { return { error: e instanceof No ? e.message : `MUD's editor stopped with: ${bare(e, 300)}` }; } finally { S.busy = 0; }
  };
  // The same request can come twice after a lost connection. It is done once, and the answer is kept. What changes something is remembered far longer than questions are.
  const id = args.job; if (!id) return run(); const writes = WRITES.includes(op), memory = writes ? S.done : S.jobs; if (memory.has(id)) return memory.get(id);
  if (writes && (S.old.has(id) || (args.again && !(S.born < args.sent)))) return { error: 'This request came a second time, and the page no longer knows whether it was done the first time. Nothing was done now. Read the world again before going on.' };
  memory.set(id, run()); if (memory.size > (writes ? 200 : 5)) { const k = memory.keys().next().value; memory.delete(k); if (writes) { S.old.add(k); if (S.old.size > 5000) S.old.delete(S.old.values().next().value); } } return memory.get(id);
}
