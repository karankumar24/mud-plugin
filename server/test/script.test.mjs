import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../src/script-api.json' with { type: 'json' };
import { behaviours, checkScript, registerCheckScript, searchApi } from '../src/script.mjs';
import { buildWorld, pack } from '../src/world.mjs';

const whole = (startup = '', update = '', dispose = '', top = '') => `#pragma lifecycle(startup, update, dispose)\n${top}\nfunction startup() {\n${startup}\n}\nfunction update(delta, time) {\n${update}\n}\nfunction dispose() {\n${dispose}\n}\n`;
const found = (code, severity) => checkScript(code).filter(f => !severity || f.severity === severity).map(f => `${f.line} ${f.message}`).join('\n');
const clean = code => assert.deepEqual(checkScript(code), [], code);
const says = (code, severity, pattern) => assert.match(found(code, severity), pattern, code);

test('a good script gets nothing', () => {
  clean(whole('Input.keyboard.start();\nconst store = Persistable.use("p"); store.get("score", 0);\nconst t = new TextElement(); t.text = "a"; t.position.set(0, 1, 0); scene.add(t);', 'if (Input.keyboard.isKeyPressed("Space")) { spawn(self); }\nself.rotation.y += delta;', 'Input.keyboard.stop();'));
  clean('#pragma lifecycle(startup=start, update=tick)\nfunction start() {}\nfunction tick(delta) {}');
  clean('#pragma lifecycle(startup=start, update=updateLoop, dispose=cleanup)');
  clean('#pragma lifecycle(startup)\n#define FAST\n#ifdef FAST\nconst speed = 2;\n#else\nconst speed = 1;\n#endif\nfunction startup() { console.log(speed); }');
  clean('#pragma lifecycle(startup)\nconst shader = `\n#include <common>\n#if 1\n#endif\nvoid main() {}`;\nfunction startup() { shader.trim(); }');
  clean('#pragma import(moment = "https://example.test/m.js")\n#pragma lifecycle(startup)\nfunction startup() { moment().format("x"); }');
});

test('syntax mistakes have the right line; TypeScript, GLSL and #define are not errors', () => {
  says(whole('const a = ;'), 'error', /^4 Syntax mistake/);
  says('#pragma lifecycle(startup)\nfunction startup() {\n', 'error', /Syntax/);
  says('const options: RequestOptions = { retry: 3 };', 'note', /TypeScript/);
  says('uniform float t;\nvoid main() { }', 'warning', /GLSL/);
  says('#define F(a) a\nF(1) {{', 'warning', /#define/);
});

test('lifecycle line', () => {
  says('function startup() {}\nfunction update() {}', 'error', /does not run startup, update/);
  says('function startup() {}', 'note', /whole script/);
  says('#pragma lifecycle startup\nfunction startup() {}', 'error', /needs brackets/);
  says(whole().replace('dispose)', 'destroy)'), 'warning', /dispose=destroy[\s\S]*dispose\(\) never runs/);
  says('#pragma lifecycle(startup, update)\nfunction startup() {}', 'warning', /no function update/);
  says('#pragma lifecycle(startup)\nfunction startup() {}\nfunction onClick() {}', 'warning', /onClick\(\) never runs/);
  says('#pragma lifecyle(startup)\nfunction a() {}', 'warning', /Did you mean lifecycle/);
  says('#ifdef A\nlet a;', 'error', /never closed/);
});

test('unknown names are warnings with a suggestion, never errors', () => {
  const code = whole('Input.keyboard.isPressed("a");\nInput.keybord.start();\nconst l = new PointLightElment();\nconst a = new AudioElement(); a.resume(); a.autoplay = true;\nLogger.debug(1);\nPersistable.use("x").push(1);\nconst p = Persistable.use("y"); p.push("k", 1);\nPersistable.get("k");');
  assert.equal(found(code, 'error'), '');
  for (const p of [/isPressed\(\).*Did you mean/, /Input\.keybord.*keyboard/, /PointLightElment.*PointLightElement/, /AudioElement\.resume/, /Did you mean autoPlay/, /Logger\.debug/, /Persistable\.push/, /on an instance, not on Persistable/]) says(code, 'warning', p);
  clean('const Random = { mine() {} };\nRandom.mine();\n#pragma export(Random)');
});

test('cleanup and every-frame work', () => {
  const code = whole('Input.mouse.start(); setInterval(() => 1, 5); self.addEventListener("x", startup); subscribe("s");');
  for (const p of [/Input\.mouse\.start/, /setInterval/, /listener is never removed/, /subscribe/]) says(code, 'warning', p);
  const frame = whole('', 'const m = new ModelElement();\nhelper();\nconsole.log(1);', '', 'function helper() { spawn(self); HttpRequest.get("u"); }');
  for (const p of [/new ModelElement/, /spawn/, /sends a request/, /floods/]) says(frame, 'warning', p);
  clean(whole('', 'if (!self.done) { spawn(self); self.done = true; }\nif (self.done) return;\nspawn(self);'));
  says(whole('', 'self.rotation.y += 0.01;'), 'note', /delta/);
  says(whole('again();', '', '', 'function again() { delayed(again, 100); }'), 'warning', /never cancelled/);
});

test('lookup gives exact names, signatures and links', () => {
  assert.equal(searchApi('keyboard isKeyPressed')[0].name, 'Input.keyboard.isKeyPressed');
  assert.match(searchApi('TextElement color')[0].signature, /^color: THREE\.Color/);
  assert.equal(searchApi('spawn')[0].url, 'https://docs.mud.foundation/xr-creator/scripting-api/functions');
  assert.deepEqual(searchApi('zzzqqq'), []);
  assert.match(api.collected, /^\d{4}-\d\d-\d\d$/);
  for (const c of Object.values(api.classes)) assert.match(c.url, /^https:\/\/docs\.mud\.foundation\//);
});

const project = () => buildWorld({ objects: [{ name: 'Door', type: 'group' }, { name: 'Door script', type: 'behaviour', parent: 'Door', settings: { code: '#pragma lifecycle(startup)\n#pragma import(open, shut)\nfunction startup() { open(); }' } }, { name: 'Lib', type: 'behaviour', settings: { code: '#pragma lifecycle(startup)\nfunction startup() {}\nfunction open() {}\n#pragma export(open)' } }] }).doc;
test('scripts of a project, by script name or by the object holding them', () => {
  const doc = project();
  assert.equal(behaviours(doc).scripts.length, 2);
  assert.deepEqual(behaviours(doc, 'Door').scripts.map(s => s.name), ['Door script']);
  assert.throws(() => behaviours(doc, 'Nothing'), /no object called/);
  const s = behaviours(doc, 'Door script');
  assert.deepEqual(checkScript(s.scripts[0].code, { shared: s.shared }).map(f => f.message), ['No script in this project exports shut.']);
});

test('the tool answers, and never runs the script', async () => {
  let handler; registerCheckScript({ registerTool: (name, config, fn) => { assert.equal(name, 'check_script'); handler = fn; } }, { guard: f => f, reply: (data, lines) => ({ data, text: lines.filter(Boolean).join('\n') }), inFile: async f => f });
  globalThis.ran = false;
  const r = await handler({ script: 'globalThis.ran = true;', search: 'haptics vibrate' });
  assert.equal(globalThis.ran, false); assert.equal(r.data.verdict, 'ok'); assert.match(r.text, /Haptics\.vibrate/);
  const { writeFile, rm, mkdtemp } = await import('node:fs/promises'), dir = await mkdtemp((await import('node:os')).tmpdir() + '/s-'), file = dir + '/w.xrproj';
  await writeFile(file, pack(project())); const p = await handler({ file }); await rm(dir, { recursive: true });
  assert.equal(p.data.scripts.length, 2); assert.equal(p.data.verdict, 'warnings');
});

test('input read but never started', () => {
  says(whole('', 'if (Input.keyboard.isKeyPressed("Space")) self.visible = false;'), 'warning', /^7 .*Input\.keyboard\.isKeyPressed\(\).*start\(\)/);
  says(whole('const { mouse } = Input;\nmouse.start();', 'const kb = Input.keyboard; if (kb.isKeyPressed("a")) self.visible = false;', 'Input.mouse.stop();'), 'warning', /Input\.keyboard\.start/);
  says(whole('', 'self.position.x = Input.xr.axes(0)[0];'), 'warning', /Input\.xr\.start/);
  clean(whole('if (Input.gyroscope.isSupported()) self.visible = true;'));
  assert.deepEqual(checkScript(whole('', 'if (Input.keyboard.isKeyPressed("a")) self.visible = false;'), { started: new Set(['keyboard']) }), []);
});

test('a variable of one function used in another', () => {
  says(whole('const door = scene.getObjectByName("Door");', 'door.rotation.y += delta;'), 'error', /^7 door exists only inside startup\(\), not in update\(\)\. Write "let door;" at the top/);
  says(whole('helper();', '', '', 'function helper() { self.rotation.y += delta; }'), 'warning', /delta exists only inside update\(\), not in helper\(\).*brackets/);
  says(whole('if (EDITOR) { const big = 2; self.scale.setScalar(big); }\nself.position.y = big;'), 'error', /big is declared inside \{ \}/);
  says(whole('const name = "a"; self.userData.a = name;', 'self.userData.b = name;'), 'warning', /name exists only inside startup/);
  clean(whole('door = scene.getObjectByName("Door");', 'if (door) door.rotation.y += delta;', 'door = null;', 'let door;'));
});

test('names that do not exist', () => {
  for (const [code, p] of [['slef.position.y = 1;', /slef.*Did you mean self\?/], ['self.position.copy(player.position);', /player is not declared/], ['openDoor();', /openDoor is not declared.*Write that function/], ['const d = GameObject.Find("Door"); d.visible = false;', /GameObject.*getObjectByName/], ['transform.position.y = 1;', /transform.*self\.position/], ['self.position.copy(new Vector3(1, 2, 3));', /Write THREE\.Vector3/]]) { says(whole(code), 'warning', p); assert.equal(found(whole(code), 'error'), '', code); }
  says('slef.position.y = 1;', 'warning', /Did you mean self/);
  says(whole('scroe = 1;', '', '', 'let score = 0;\nself.userData.score = score;'), 'warning', /Did you mean score/);
  says(whole('score = 1;', 'score += delta;'), 'note', /score is never declared/); assert.equal(found(whole('score = 1;', 'score += delta;'), 'warning'), '');
  assert.deepEqual(checkScript(whole('openDoor();'), { shared: new Set(['openDoor']) }), []);
  clean('#pragma import(gsap = "https://example.test/g.js")\n' + whole('gsap.registerPlugin(ScrollTrigger);'));
  clean(whole('if (typeof confetti !== "undefined") confetti();'));
});

test('a const given a new value', () => {
  says(whole('', 'speed = 2;', '', 'const speed = 1;'), 'error', /^7 speed is declared with const.*let/);
  says(whole('', 'n++;', '', 'const n = 1;'), 'error', /n is declared with const/);
  clean(whole('', 'let speed = 1; speed = delta; self.rotation.y += speed;', '', 'const speed = 1; self.userData.speed = speed;'));
  clean(whole('', 'list.push(delta); state.on = true;', '', 'const list = [], state = {};'));
});

test('spelling of properties, and the ones that cannot be replaced', () => {
  says(whole('self.positon.y = 2;'), 'warning', /self\.positon.*Did you mean position\?/);
  says(whole('self.visble = false;'), 'warning', /Did you mean visible/);
  says(whole('self.lookat(camera.position);'), 'warning', /Did you mean lookAt/); clean(whole('', 'if (self.rotating) self.rotation.y += delta;'));
  for (const p of ['position', 'rotation', 'quaternion', 'scale']) { says(whole(`self.${p} = new THREE.Vector3();`), 'error', new RegExp(`self\\.${p} cannot be replaced.*self\\.${p}\\.set\\(`)); says(whole(`const m = new ModelElement(); m.${p} = self.${p}; scene.add(m);`), 'error', new RegExp(`m\\.${p} cannot be replaced`)); }
  says(whole('const m = new THREE.Mesh(); m.position = self.position; scene.add(m);'), 'error', /cannot be replaced/);
  clean(whole('const from = {}; from.position = self.position.clone(); self.userData.from = from;'));
  for (const [p, want] of [['content', 'text'], ['txet', 'text'], ['size', 'fontSize'], ['fontsize', 'fontSize'], ['colour', 'color']]) says(whole(`const t = new TextElement(); t.${p} = 1; scene.add(t);`), 'warning', new RegExp(`TextElement\\.${p} is not in MUD's public docs.*Did you mean ${want}\\?`));
  says(whole('const m = new ModelElement(); m.url = "a.glb"; scene.add(m);'), 'warning', /Did you mean src/);
  clean(whole('self.scales = [1, 2]; self.postion = 1;', 'self.rotation.y = self.postion * self.scales[0];'));
  clean(whole('const t = new TextElement(); t.size = 3; t.fontSize = t.size * 2; t.something = 1; scene.add(t);'));
});

test('stored data without await', () => {
  const store = 'const store = Persistable.use("a");';
  for (const use of ['const s = store.get("s"); self.visible = s > 3;', 'if (store.get("s") > 3) self.visible = false;', 'self.userData.n = store.get("s", 0) + 1;', 'const t = new TextElement(); t.text = store.get("s"); scene.add(t);', 'let s; s = store.get("s"); console.log(`score ${s}`);', 'const ok = store.lock(500); if (ok) self.visible = false;']) says(whole(use, '', '', store), 'warning', /answers later.*Write await store\.(get|lock)\(/);
  says(whole('const n = Number(Persistable.use("a").get("s")); self.visible = n > 1;'), 'warning', /answers later/);
  for (const use of ['store.get("s").then(s => { self.visible = s > 3; });', 'const p = store.get("s"); p.then(s => { self.visible = s; });', 'const all = Promise.all([store.get("a"), store.get("b")]); all.then(r => { self.visible = r[0]; });', 'store.set("s", 1);']) clean(whole(use, '', '', store));
  clean(`#pragma lifecycle(startup)\n${store}\nasync function startup() { const s = await store.get("s", 0); self.visible = s > 3; const p = store.get("t"); const t = await p; self.userData.t = t + 1; }`);
  clean(`#pragma lifecycle(startup)\n${store}\nconst load = key => store.get(key, 0);\nasync function startup() { self.userData.n = (await load("s")) + 1; }`);
});

test('elements never added', () => {
  says(whole('const t = new TextElement(); t.text = "a"; t.position.set(0, 1, 0);'), 'warning', /t is made but never put into the world\. Write scene\.add\(t\)/);
  says(whole('label = new TextElement(); label.text = "a";', '', 'label.removeFromParent();', 'let label;'), 'warning', /label is made/);
  says(whole('self.label = new TextElement(); self.label.text = "a";'), 'warning', /self\.label is made/);
  says(whole('new PointLightElement();'), 'warning', /This PointLightElement is made/);
  for (const c of ['scene.add(new PointLightElement());', 'const t = new TextElement(); self.add(t);', 'const g = new GroupElement(), t = new TextElement(); g.add(t); scene.add(g);', 'const t = new TextElement(); t.parent = scene;', 'const t = new TextElement(); place(t);', 'const list = []; for (let i = 0; i < 3; i++) { const t = new TextElement(); list.push(t); } scene.add(...list);', 'const t = new TextElement(); spawn(t);', 'self.label = new TextElement(); self.add(self.label);', 'const make = () => new TextElement(); scene.add(make());']) clean(whole(c, '', '', c.includes('place') ? 'const place = o => scene.add(o);' : ''));
});

test('time and function swapped', () => {
  says(whole('delayed(1000, () => { self.visible = false; });'), 'error', /delayed\(\) wants the function first.*delayed\(doThis, 1000\)/);
  says(whole('delayed(1000, hide);', '', '', 'function hide() { self.visible = false; }'), 'error', /delayed\(hide, 1000\)/);
  says(whole('delayed(wait, hide);', '', '', 'const wait = 500;\nfunction hide() { self.visible = false; }'), 'warning', /delayed\(hide, 1000\)/);
  says(whole('setTimeout(1000, () => 1);'), 'error', /setTimeout\(\) wants/);
  clean(whole('delayed(hide, 1000, show);', '', '', 'function hide() { self.visible = false; }\nfunction show() { self.visible = true; }'));
});

test('work in loops of update', () => {
  for (const loop of ['for (let i = 0; i < 5; i++) spawn(self);', 'for (let i = 0; i < 5; i++) { for (const c of self.children) { if (c) break; } spawn(self); }', 'for (const p of points) { spawn(p); }', 'points.forEach(p => spawn(p));', 'for (let i = 0; i < points.length; i++) { const m = new ModelElement(); scene.add(m); }']) says(whole('', loop, '', 'const points = [1, 2];'), 'warning', /update\(\) (calls spawn\(\)|creates a new ModelElement) every frame/);
  for (const loop of ['while (queue.length) spawn(queue.pop());', 'for (const q of queue) spawn(q);\nqueue.length = 0;', 'for (const q of queue) spawn(q);\nqueue = [];', 'for (let i = 0; i < left; i++) spawn(self);\nleft = 0;', 'if (left) { for (let i = 0; i < 3; i++) spawn(self); left = 0; }', 'for (const q of queue) { if (q.ready) spawn(q); }', 'for (const q of points) { if (!q.ready) continue; spawn(q); }']) clean(whole('', loop, '', 'let queue = [], left = 3; const points = [self];'));
});

test('= where === was meant', () => {
  says(whole('', 'if (a = 2) self.visible = false;', '', 'let a = 1;'), 'warning', /^7 A single = gives a the value 2, it does not compare\. Write a === 2\./);
  says(whole('', 'if (delta && (a = true)) self.visible = false;', '', 'let a = false;'), 'warning', /a === true/);
  clean(whole('let m; while ((m = re.exec("a1"))) self.userData.m = m;\nlet n = self; while (n = n.parent) n.visible = true;', '', '', 'const re = /\\d/g;'));
});

test('loops without an end', () => {
  for (const loop of ['while (true) { self.rotation.y += 1; }', 'for (;;) { self.rotation.y += 1; }', 'do { self.rotation.y += 1; } while (1);', 'while (true) { for (const c of self.children) { if (c) break; } }', 'while (true) { self.children.forEach(c => { return c; }); }']) says(whole(loop), 'error', /This loop never ends/);
  for (const loop of ['let i = 0; while (true) { if (i++ > 5) break; }', 'while (true) { if (self.visible) return; self.visible = true; }', 'let i = 0; while (true) { switch (i++) { case 3: return; } }', 'do { self.visible = true; } while (false);']) clean(whole(loop));
  clean('#pragma lifecycle(startup)\nconst wait = ms => new Promise(r => setTimeout(r, ms));\nasync function startup() { while (true) { self.visible = !self.visible; await wait(500); } }');
});

test('# lines in a block comment are only words', () => {
  says('/*\n#pragma lifecycle(startup)\n*/\nfunction startup() {}\nfunction update() {}', 'error', /does not run startup, update/);
  clean('/* How to use it:\n#pragma lifecycle(startup=begin)\n*/\n#pragma lifecycle(startup)\nfunction startup() {}');
  clean('/**\n #if you change this, tell us\n #endif\n*/\n#pragma lifecycle(startup) /* the hooks */\nfunction startup() {}');
  clean('#pragma lifecycle(startup) // it\'s /* fine\nconst a = "/*", b = /[/*]/, c = `${"/*"} /*`;\n#define FAST\nfunction startup() { self.userData.a = a + b + c; }\n#pragma export(a)\n/*\nthe end\n*/');
  says('const s = "/*";\n#pragma lifecyle(startup)', 'warning', /Did you mean lifecycle/);
});

test('delayed() that is stopped is no alarm', () => {
  const again = 'function tick() { self.visible = !self.visible; next = delayed(tick, 1000); }\nlet next;';
  clean(whole('tick();', '', 'next();', again)); clean(whole('tick();', '', 'next?.();', again)); clean(whole('tick();', '', 'if (next) next();', again));
  const dot = whole('tick();', '', 'next.cancel();', again); assert.equal(found(dot, 'warning'), ''); says(dot, 'note', /docs stop delayed\(\) with next\(\)/);
  clean(whole('tick();', '', 'self.next();', 'function tick() { self.next = delayed(tick, 1000); }'));
  clean(whole('tick();', '', 'on = false;', 'let on = true;\nfunction tick() { if (!on) return; delayed(tick, 1000); }'));
  clean(whole('count(3);', '', '', 'function count(n) { if (n > 0) delayed(count, 1000, n - 1); }'));
  for (const body of ['next = delayed(tick, 1000);', 'delayed(tick, 1000);', 'if (EDITOR) return; delayed(tick, 1000);']) says(whole('tick();', '', '', `let next;\nfunction tick() { ${body} }`), 'warning', /never cancelled/);
});

test('made once with ??= or ||= is no alarm', () => {
  for (const op of ['??=', '||=']) { clean(whole('', `m ${op} new ModelElement();\nif (!m.parent) scene.add(m);`, '', 'let m;')); clean(whole('', `m ${op} spawn(self);`, '', 'let m;')); }
  says(whole('', 'm = new ModelElement();\nscene.add(m);', '', 'let m;'), 'warning', /creates a new ModelElement/);
});

test('input stopped through a variable or a loop is no alarm', () => {
  clean(whole('kb.start();', 'if (kb.isKeyPressed("a")) self.visible = false;', 'kb.stop();', 'const kb = Input.keyboard;'));
  clean(whole('Input.keyboard.start(); Input.mouse.start();', '', 'for (const d of [Input.keyboard, Input.mouse]) d.stop();'));
  clean(whole('for (const k of ["keyboard", "mouse"]) Input[k].start();', 'if (Input.mouse.isButtonPressed(MouseButton.Left)) self.visible = false;', 'for (const k of ["keyboard", "mouse"]) Input[k].stop();'));
  clean(whole('devices.forEach(d => d.start());', 'if (Input.touch.count() > 1) self.visible = false;', 'devices.forEach(d => d.stop());', 'const devices = [Input.touch];'));
  says(whole('const kb = Input.keyboard; kb.start();'), 'warning', /never matched/);
});

test('correct scripts stay clean', () => { for (const c of [
  whole('Input.mouse.start();', 'const hit = Input.mouse.raycast(camera);\nif (Input.mouse.isButtonPressed(MouseButton.Left) && hit) self.scale.setScalar(1.2);', 'Input.mouse.stop();'),
  whole('Input.xr.start();', 'for (let i = 0; i < Input.xr.count(); i++) { const grip = Input.xr.controllerGrip(i); if (grip) self.position.copy(grip.position); }', 'Input.xr.stop();'),
  whole('agent = new AIAgentElement(); agent.aiName = "Guide"; agent.memory = Persistable.use("guide"); scene.add(agent);', '', 'destroy(agent);', 'let agent;'),
  '#pragma lifecycle(startup)\nasync function startup() {\n  const model = new ModelElement(); model.src = SURL("a.glb"); scene.add(model);\n  if (await startAnimationSession(model)) model.animationMixer.clipAction(model.animations[1]).play();\n}',
  '#pragma lifecycle(startup=start, update=spin)\nfunction start() { self.rotation.set(0, DEG_TO_RAD(90), 0); }\nfunction spin(dt, t) { self.rotation.y += dt; self.position.y = Math.sin(t) + M_PI; }',
  '#pragma lifecycle(startup)\nasync function startup() {\n  const store = Persistable.use("board"); await store.inc("visits", 1); const n = await store.get("visits", 0);\n  const t = new TextElement(); t.text = `Visits: ${n}`; t.fontSize = 0.3; t.anchorX = "center"; scene.add(t);\n}',
  '#pragma lifecycle(startup)\nasync function startup() { try { const r = await HttpRequest.get("https://a.example/x", { retry: 2, timeout: 500 }); const data = await r.json(); self.userData.data = data; } catch (e) { Logger.error(e); } }',
  whole('pool = new ObjectPool(() => spawn(self), 5);', 'if (Random.integer(0, 99) === 1) { const o = pool.acquire(); o.position.copy(Random.vector3(0, 5)); delayed(() => pool.release(o), 500); }', '', 'let pool;'),
  whole('subscribe("door");', '', 'unsubscribe("door");', 'function observe(event) { if (event) self.visible = false; }'),
  whole('button.addEventListener("click", press);', '', 'button.removeEventListener("click", press);', 'const button = document.createElement("button");\nfunction press() { WebBrowser.navigateToURL("https://a.example"); emit("door", { open: true }); }'),
  whole('const old = self.position.clone(); self.userData.old = old;', 'angle += delta * speed; self.position.set(Math.cos(angle) * 2, 0, Math.sin(angle) * 2); self.lookAt(camera.position);', 'self.position.copy(self.userData.old);', 'let angle = 0; const speed = 0.5;'),
  whole('const c = Canvas.create(256, 256), g = Canvas.get2DContext(c); g.fillText("hi", 9, 9); const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); self.add(m);'),
  whole('const sound = new AudioElement(); sound.src = "a.mp3"; sound.loop = true; sound.volume = 0.5; scene.add(sound); sound.play();'),
  whole('for (const { name, visible } of self.children) if (visible) found.push(name);\nouter: for (const a of found) for (const b of found) { if (a === b) continue outer; }', '', 'found.length = 0;', 'const found = [];'),
  whole('class Door { #open = false; static all = []; toggle() { this.#open = !this.#open; return this.#open; } }\nconst d = new Door(); self.userData.open = d.toggle(); Door.all.push(d);'),
  whole('setUp();', 'for (const s of stars) { s.position.y += delta; if (s.position.y > 5) s.position.y = 0; }', 'stars.forEach(s => destroy(s)); stars = [];', 'let stars = [];\nvar setUp = function () { for (let i = 0; i < 20; i++) { const s = new PrimitiveMeshElement(); s.geometryType = "Sphere"; s.castShadow = true; scene.add(s); stars.push(s); } };'),
  whole('Haptics.isSupported() && Haptics.vibrate([100, 50]);\nDevice.batteryStatus().then(b => { if (b && b.level < 0.2) self.visible = false; });', 'if (time > 5 && !done) { done = true; destroy(self, { delay: 100 }); }', '', 'let done = false;'),
  whole('const sum = (...n) => n.reduce((a, b) => a + b, 0), { a = 1, ...rest } = self.userData; self.userData.t = sum(a, Object.keys(rest).length);\nfunction inner() { return arguments.length; } self.userData.n = inner(1);'),
  '#pragma lifecycle(startup)\n#ifdef PLATFORM_IOS\nconst size = 1;\n#elif PLATFORM_ANDROID\nconst size = 2;\n#else\nconst size = 3;\n#endif\nfunction startup() { self.scale.setScalar(size); }',
  '#pragma lifecycle(startup)\n#define SPEED 3\nfunction startup() { self.userData.speed = SPEED; }',
]) clean(c); });

// Checked once against all 293 examples in MUD's docs on 2027-01-01: no errors and no warnings. Their text is MUD's, so it is not kept here; these are ours, in the same styles.
test('fragments and everyday scripts raise no alarm', () => { for (const c of ['const light = new PointLightElement();\nlight.intensity = 2;\nscene.add(light);', 'self.position.y = Math.sin(time) * 0.2;', 'const wait = (ms: number) => new Promise(r => setTimeout(r, ms));', '#pragma lifecycle(startup)\nasync function startup() { await Promise.resolve(); self.visible = false; }', 'for (const child of self.children) { child.castShadow = true; }']) assert.equal(checkScript(c).filter(f => f.severity !== 'note').length, 0, c + found(c)); });
