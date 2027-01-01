/** Checks MUD Behaviour scripts against the public docs. Scripts are parsed, never run. */
import { CONTENT, line } from './say.mjs';
import * as acorn from 'acorn';
import * as z from 'zod';
import { readFile } from 'node:fs/promises';
import api from './script-api.json' with { type: 'json' };
import { unpack, WorldError } from './world.mjs';

const HOOKS = ['startup', 'update', 'dispose'], OLD = { start: 'startup', destroy: 'dispose' }, classes = api.classes;
const DIRECTIVE = /^[ \t]*#[ \t]*(pragma|ifdef|ifndef|if|elif|else|endif|define|undef|include|import|export)\b.*$/;
// Elements are placed in a three.js scene, so three.js members are left alone. This list is not from MUD's docs.
const THREE_MEMBERS = new Set('add remove clear clone copy lookAt rotateX rotateY rotateZ rotateOnAxis rotateOnWorldAxis translateX translateY translateZ translateOnAxis traverse traverseVisible traverseAncestors getObjectById getObjectByName getObjectByProperty getObjectsByProperty getWorldPosition getWorldQuaternion getWorldScale getWorldDirection localToWorld worldToLocal updateMatrix updateMatrixWorld updateWorldMatrix applyMatrix4 applyQuaternion setRotationFromAxisAngle setRotationFromEuler setRotationFromMatrix setRotationFromQuaternion attach raycast toJSON addEventListener removeEventListener hasEventListener dispatchEvent removeFromParent updateMorphTargets getVertexPosition computeBoundingBox computeBoundingSphere dispose toString valueOf hasOwnProperty call apply bind'.split(' '));
const THREE_PROPS = 'position rotation quaternion scale visible children parent name userData matrix matrixWorld castShadow receiveShadow layers renderOrder frustumCulled up id uuid type animations'.split(' ');
const SOLID = /^THREE\.(Object3D|Group|Mesh|SkinnedMesh|InstancedMesh|Sprite|Line|LineSegments|LineLoop|Points|\w*Light|\w*Camera)$/;
// Everything a browser offers by itself, from TypeScript's list of it. Node's own extras are left out: a world runs in a browser.
const BROWSER = new Set([...Object.getOwnPropertyNames(globalThis).filter(n => !['process', 'global', 'Buffer', 'setImmediate', 'clearImmediate', 'require', 'module', 'exports'].includes(n)), ...`window document self THREE alert blur cancelAnimationFrame cancelIdleCallback captureEvents chrome clientInformation close closed confirm cookieStore createImageBitmap crossOriginIsolated customElements devicePixelRatio dispatchEvent documentPictureInPicture event external find focus frameElement frames getComputedStyle getScreenDetails getSelection history indexedDB innerHeight innerWidth isSecureContext launchQueue length localStorage location locationbar matchMedia menubar moveBy moveTo name navigation navigator open opener orientation origin originAgentCluster outerHeight outerWidth pageXOffset pageYOffset parent personalbar postMessage print prompt queryLocalFonts releaseEvents reportError requestAnimationFrame requestIdleCallback resizeBy resizeTo scheduler screen screenLeft screenTop screenX screenY scroll scrollBy scrollTo scrollX scrollY scrollbars sessionStorage showDirectoryPicker showOpenFilePicker showSaveFilePicker speechSynthesis status statusbar stop toolbar top trustedTypes visualViewport addEventListener removeEventListener caches crypto importScripts
AbsoluteOrientationSensor AbstractRange Accelerometer AmbientLightSensor Animation AnimationEffect AnimationTimeline Attr Audio AudioBuffer AudioContext AudioData AudioDecoder AudioEncoder AudioListener AudioParam AudioParamMap AudioWorklet AuthenticatorAssertionResponse AuthenticatorAttestationResponse AuthenticatorResponse BarProp BarcodeDetector BaseAudioContext CDATASection CSPViolationReportBody Cache CacheStorage CanvasGradient CanvasPattern CanvasRenderingContext2D CaretPosition CharacterData Clipboard ClipboardItem CloseWatcher Comment CookieStore CookieStoreManager Credential CredentialsContainer CustomElementRegistry CustomStateSet DataTransfer DataTransferItem DataTransferItemList Document DocumentFragment DocumentTimeline DocumentType Element ElementInternals EncodedAudioChunk EncodedVideoChunk EventCounts EventSource External EyeDropper FaceDetector FileList FileReader FontFace FontFaceSet FragmentDirective Gamepad GamepadButton GamepadHapticActuator Geolocation GeolocationCoordinates GeolocationPosition GeolocationPositionError Gyroscope Highlight HighlightRegistry History IdleDeadline Image ImageBitmap ImageBitmapRenderingContext ImageCapture ImageData ImageDecoder ImageTrack ImageTrackList InputDeviceInfo KeyframeEffect LargestContentfulPaint LinearAccelerationSensor Location Lock LockManager Magnetometer MathMLElement MediaCapabilities MediaDeviceInfo MediaDevices MediaError MediaKeySession MediaKeyStatusMap MediaKeySystemAccess MediaKeys MediaList MediaMetadata MediaQueryList MediaRecorder MediaSession MediaSource MediaSourceHandle MediaStream CanvasCaptureMediaStreamTrack MediaStreamTrack MediaStreamTrackGenerator MediaStreamTrackProcessor MimeType MimeTypeArray MutationRecord NDEFReader NamedNodeMap NavigationActivation NavigationHistoryEntry NavigationPreloadManager NavigatorLogin NodeFilter NodeIterator NodeList Notification OffscreenCanvas OffscreenCanvasRenderingContext2D OfflineAudioContext Option OverconstrainedError Path2D PaymentAddress PaymentRequest PaymentResponse PerformanceEventTiming PerformanceNavigation PerformanceNavigationTiming PerformancePaintTiming PerformanceServerTiming PerformanceTiming PeriodicWave PermissionStatus Permissions PictureInPictureWindow Plugin PluginArray ProcessingInstruction PublicKeyCredential PushManager PushSubscription PushSubscriptionOptions RadioNodeList Range RelativeOrientationSensor RemotePlayback Report ReportBody IntersectionObserverEntry ResizeObserverEntry ResizeObserverSize Sanitizer Screen ScreenOrientation Selection ServiceWorker ServiceWorkerContainer ServiceWorkerRegistration ShadowRoot SharedWorker SourceBuffer SourceBufferList SpeechGrammar SpeechGrammarList SpeechRecognition SpeechRecognitionAlternative SpeechRecognitionResult SpeechRecognitionResultList SpeechSynthesis SpeechSynthesisUtterance SpeechSynthesisVoice StaticRange Storage StorageManager StylePropertyMap StylePropertyMapReadOnly StyleSheet StyleSheetList Text TextMetrics TextTrack TextTrackCue TextTrackCueList TextTrackList TimeRanges Touch TouchList TreeWalker UserActivation ValidityState VideoColorSpace VideoDecoder VideoEncoder VideoFrame VideoPlaybackQuality ViewTransition ViewTransitionTypeSet VisualViewport VTTCue VTTRegion WakeLock WakeLockSentinel Window Worker Worklet`.split(/\s+/)]);
const BROWSER_FAMILY = /^(HTML|SVG|CSS|IDB|RTC|MIDI|WebGL|WebTransport|GPU|XR[A-Z]|USB|HID|DOM|XML|XPath|XSLT|FileSystem|webkit|moz)\w*$|^[A-Z]\w*(Event|Node|Observer)$|^Node$|^on[a-z]{3,}$/;
const MUD_NAMES = new Set([...Object.keys(classes).filter(c => !['Functions', 'Globals', 'Lifecycle', 'Preprocessor'].includes(c)), ...classes.Functions.members.map(m => m[0]), ...classes.Globals.members.map(m => m[0]), 'Input']);
// Names used only inside signatures, such as MouseButton: the docs use them without a page of their own.
const MUD_TYPES = new Set(Object.values(classes).flatMap(c => c.members.flatMap(m => m[1].match(/(?<!THREE\.)\b[A-Z]\w{2,}\b/g) ?? [])));
const ELSEWHERE = { GameObject: 'MUD has no GameObject. Use self, or scene.getObjectByName("its name").', transform: 'MUD has no transform. Use self.position, self.rotation or self.scale.', player: 'MUD documents no player. camera is where the visitor looks from.', Mathf: 'Use Math.', Time: 'update(delta, time) is given the time.', Instantiate: 'Use spawn().' };
for (const n of 'Vector2 Vector3 Vector4 Quaternion Euler Matrix3 Matrix4 Color Raycaster Mesh Group Object3D Box3 Sphere Plane Clock MathUtils BoxGeometry SphereGeometry PlaneGeometry CylinderGeometry MeshBasicMaterial MeshStandardMaterial TextureLoader AnimationMixer'.split(' ')) ELSEWHERE[n] = `Write THREE.${n}.`;
// What people call a thing in other tools, and its name here.
const ALSO_CALLED = { text: 'content textContent innerText innerHTML string txt caption', src: 'url source file', fontSize: 'size textSize', color: 'colour', intensity: 'brightness strength' };
const members = name => classes[name]?.members ?? [], isStatic = m => m[1].startsWith('static ');
const names = (cls, only) => new Set(members(cls).filter(m => !only || only(m)).map(m => m[0]));
const unknown = what => `${what} is not in MUD's public docs as of ${api.collected}`;

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
function near(word, list) {
  if (word.length > 60) return null; const w = word.toLowerCase(); let best = null, score = Math.min(3, Math.ceil(word.length / 3));
  for (const c of list) { const l = c.toLowerCase(), d = l === w ? 0 : w.length > 3 && (l.startsWith(w) || w.startsWith(l)) && l.length > 3 ? 1 : distance(w, l); if (d < score) { score = d; best = c; } }
  if (best) return best; const parts = words(word);
  return parts.length > 1 ? [...list].find(c => { const has = words(c); return parts.every(p => has.includes(p)); }) ?? null : null;
}
const hint = (word, list) => { const n = near(word, list); return n ? `. Did you mean ${n}?` : ''; };

/** One letter off, two swapped, or two off in a long word. An added s or d is another word, not a slip. */
function slip(word, list, far = true) {
  if (word.length > 60) return null; const w = word.toLowerCase();
  for (const c of list) {
    const l = c.toLowerCase(); if (Math.abs(l.length - w.length) > 2 || c === word) continue; if (l === w) return c;
    if ([l + 's', l + 'd'].includes(w) || w + 's' === l) continue;
    const i = [...w].findIndex((x, k) => x !== l[k]); if (w.length === l.length && w[i] === l[i + 1] && w[i + 1] === l[i] && w.slice(i + 2) === l.slice(i + 2)) return c;
    if (Math.min(w.length, l.length) >= 4 && l.length >= 5 && distance(w, l) <= (far && l.length >= 8 && w[0] === l[0] ? 2 : 1)) return c;
  }
  return null;
}

/** Lines that begin inside a block comment. Read by hand, because it has to work in scripts with mistakes and # lines. */
function commented(text) {
  const inside = new Set(), templates = []; let line = 0, state = 'code', last = '', i = 0, fresh = true;
  while (i < text.length) {
    const c = text[i], two = text.slice(i, i + 2);
    if (c === '\n') { line++; i++; fresh = true; if (state === 'comment') inside.add(line); continue; }
    if (state === 'comment') { if (two === '*/') { state = 'code'; i += 2; } else i++; continue; }
    if (state === 'template') { if (c === '\\') i += text[i + 1] === '\n' ? 1 : 2; else if (c === '`') { state = 'code'; last = 'x'; i++; } else if (two === '${') { templates.push(0); state = 'code'; last = '{'; i += 2; } else i++; continue; }
    if (fresh) { fresh = false; const end = text.indexOf('\n', i), all = text.slice(i, end < 0 ? text.length : end); if (DIRECTIVE.test(all)) { const open = all.replace(/\/\*.*?\*\//g, x => ' '.repeat(x.length)).replace(/\/\/.*$/, '').indexOf('/*'); if (open < 0) { i += all.length; continue; } i += open; continue; } }
    if (two === '//') { const end = text.indexOf('\n', i); i = end < 0 ? text.length : end; continue; }
    if (two === '/*') { state = 'comment'; i += 2; continue; }
    if (c === '`') { state = 'template'; i++; continue; }
    if (c === '"' || c === "'" || (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(last) || !last || /\b(return|typeof|case|in|of)$/.test(text.slice(Math.max(0, i - 12), i).trimEnd())))) { let j = i + 1, set = false; while (j < text.length && text[j] !== '\n' && (text[j] !== c || set)) { if (text[j] === '\\' && text[j + 1] !== '\n') j++; else if (c === '/' && text[j] === '[') set = true; else if (text[j] === ']') set = false; j++; } i = text[j] === c ? j + 1 : j; last = 'x'; continue; }
    if (templates.length) { if (c === '{') templates[templates.length - 1]++; else if (c === '}' && !templates[templates.length - 1]--) { templates.pop(); state = 'template'; i++; continue; } }
    if (!/\s/.test(c)) last = c; i++;
  }
  return inside;
}

/** Blanks the # lines (MUD's own, not JavaScript) without moving anything, and picks conditional branches. */
function prepare(lines, mode, keep) {
  const stack = []; let more = false;
  return lines.map((line, i) => {
    const d = !keep.has(i) && (more || DIRECTIVE.exec(line));
    const live = stack.every(s => mode === 'all' || (mode === 'first' ? s.branch === 0 : s.branch === s.count));
    if (d) {
      more = line.trimEnd().endsWith('\\'); const k = d[1];
      if (k === 'if' || k === 'ifdef' || k === 'ifndef') { let count = 0, depth = 0; for (let j = i + 1; j < lines.length; j++) { const n = DIRECTIVE.exec(lines[j])?.[1]; if (/^if/.test(n ?? '')) depth++; else if (n === 'endif') { if (!depth--) break; } else if (!depth && (n === 'elif' || n === 'else')) count++; } stack.push({ branch: 0, count }); }
      else if (k === 'elif' || k === 'else') { if (stack.length) stack.at(-1).branch++; } else if (k === 'endif') stack.pop();
    }
    return d || !live ? ' '.repeat(line.length) : line;
  }).join('\n');
}
const parse = text => acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowHashBang: true });

/** Rough removal of TypeScript types, used only to tell them apart from real mistakes. */
const untyped = t => {
  const type = String.raw`[A-Za-z_][\w.]*(?:<[^<>()]*>)?(?:\[\])*(?:\s*\|\s*[A-Za-z_][\w.]*(?:\[\])*)*`;
  return t.replace(new RegExp(String.raw`\b(const|let|var)(\s+\w+)\s*:\s*${type}(?=\s*[=;\n])`, 'g'), '$1$2')
    .replace(new RegExp(String.raw`([(,]\s*(?:\.\.\.)?\w+)\??\s*:\s*${type}(?=\s*[,)=])`, 'g'), '$1')
    .replace(new RegExp(String.raw`\)\s*:\s*${type}(?=\s*(?:\{|=>))`, 'g'), ')')
    .replace(/\b(\w+)<[A-Z][\w.]*>(?=\()/g, '$1').replace(/\s+as\s+[A-Z][\w.]*/g, '');
};

/** Calls visit(node, parent) for every node. */
function walk(node, visit, parent = null) {
  visit(node, parent);
  for (const key in node) { const v = node[key]; if (key === 'loc') continue; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c, visit, node); } else if (v && typeof v.type === 'string') walk(v, visit, node); }
}
const isFn = n => /Function/.test(n?.type ?? '');
/** "Input.keyboard.start" for a plain chain of names, else null. */
const chain = n => (n?.type === 'Identifier' ? n.name : n?.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier' ? (c => (c ? `${c}.${n.property.name}` : null))(chain(n.object)) : null);
const patternIds = p => (!p ? [] : p.type === 'Identifier' ? [p] : p.type === 'ObjectPattern' ? p.properties.flatMap(x => patternIds(x.value ?? x.argument)) : p.type === 'ArrayPattern' ? p.elements.flatMap(patternIds) : p.type === 'RestElement' ? patternIds(p.argument) : p.type === 'AssignmentPattern' ? patternIds(p.left) : []);
const patternNames = p => patternIds(p).map(n => n.name);

/** Who declares each name: `refs` are the uses, each with its binding, or null when the script declares no such name there. */
function resolve(ast) {
  const parents = new Map(), scopes = new Map(), bindOf = new Map(), refOf = new Map(), written = new Set(), refs = [], byName = new Map();
  const bind = (scope, id, kind) => { let b = scope.names.get(id.name); if (!b) { b = { name: id.name, kind, fn: scope.fn, top: !scope.up, uses: [] }; scope.names.set(id.name, b); if (!byName.has(id.name)) byName.set(id.name, []); byName.get(id.name).push(b); } bindOf.set(id, b); };
  const enter = (n, parent, scope) => {
    parents.set(n, parent);
    if (n.type === 'FunctionDeclaration') { bind(scope, n.id, 'function'); if (scope.host !== scope) bind(scope.host, n.id, 'function'); }
    if (n.type === 'ClassDeclaration') bind(scope, n.id, 'class');
    if (isFn(n) || /^(Program|BlockStatement|StaticBlock|For\w*|SwitchStatement|CatchClause|Class(Declaration|Expression))$/.test(n.type)) { const s = { names: new Map(), up: scope, fn: isFn(n) ? n : scope?.fn ?? null }; s.host = isFn(n) || !scope || n.type === 'StaticBlock' ? s : scope.host; scopes.set(n, s); scope = s; }
    if (/^(Function|Class)Expression$/.test(n.type) && n.id) bind(scope, n.id, 'function');
    if (isFn(n)) n.params.flatMap(patternIds).forEach(id => bind(scope, id, 'param'));
    if (n.type === 'CatchClause') patternIds(n.param).forEach(id => bind(scope, id, 'let'));
    if (n.type === 'VariableDeclaration') for (const d of n.declarations) patternIds(d.id).forEach(id => bind(n.kind === 'var' ? scope.host : scope, id, n.kind));
    const target = n.type === 'AssignmentExpression' || (/^For(In|Of)Statement$/.test(n.type) && n.left.type !== 'VariableDeclaration') ? n.left : n.type === 'UpdateExpression' ? n.argument : null; patternIds(target).forEach(id => written.add(id));
    for (const key in n) { const v = n[key]; if (key === 'loc') continue; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') enter(c, n, scope); } else if (v && typeof v.type === 'string') enter(v, n, scope); }
  };
  enter(ast, null, null);
  const look = (n, parent, scope) => {
    scope = scopes.get(n) ?? scope;
    if (n.type === 'Identifier') {
      if (bindOf.has(n) || (!parent.computed && ((parent.type === 'MemberExpression' && parent.property === n) || (/^(Property|MethodDefinition|PropertyDefinition)$/.test(parent.type) && parent.key === n && parent.value !== n))) || /^(LabeledStatement|BreakStatement|ContinueStatement|MetaProperty)$/.test(parent.type)) return;
      let s = scope; while (s && !s.names.has(n.name)) s = s.up; const b = s?.names.get(n.name) ?? null, ref = { node: n, name: n.name, binding: b, fn: scope.fn, write: written.has(n) }; refs.push(ref); refOf.set(n, ref); b?.uses.push(ref); return;
    }
    for (const key in n) { const v = n[key]; if (key === 'loc') continue; if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') look(c, n, scope); } else if (v && typeof v.type === 'string') look(v, n, scope); }
  };
  look(ast, null, null);
  return { parents, bindOf, refOf, refs, byName };
}

/** Whether a statement can leave the block it stands in. With `loop`, only ways out of an endless loop count, and waiting is one. */
function exits(n, loop = false, inner = 0) {
  if (isFn(n)) return false;
  if (n.type === 'ReturnStatement' || n.type === 'ThrowStatement') return true;
  if (n.type === 'BreakStatement') return !!n.label || !inner;
  if (n.type === 'ContinueStatement') return !loop && (!!n.label || inner < 2);
  if (loop && (n.type === 'AwaitExpression' || n.type === 'YieldExpression' || n.await)) return true;
  const deep = /^(For\w*|While|DoWhile)Statement$/.test(n.type) ? 2 : n.type === 'SwitchStatement' ? Math.max(inner, 1) : inner;
  for (const key in n) { const v = n[key]; if (key === 'loc') continue; if (Array.isArray(v) ? v.some(c => c && typeof c.type === 'string' && exits(c, loop, deep)) : v && typeof v.type === 'string' && exits(v, loop, deep)) return true; }
  return false;
}

/** Visits what runs every time a function runs: nothing behind a condition or an early return, no callbacks, and only loops that `steady` says go round every time. */
function always(node, functions, visit, seen, steady) {
  if (!node || typeof node.type !== 'string' || isFn(node)) return;
  const go = n => always(n, functions, visit, seen, steady);
  switch (node.type) {
    case 'IfStatement': case 'ConditionalExpression': return go(node.test);
    case 'LogicalExpression': return go(node.left);
    case 'SwitchStatement': return go(node.discriminant);
    case 'AssignmentExpression': if (/^(\?\?|\|\||&&)=$/.test(node.operator)) return go(node.left); break;
    case 'DoWhileStatement': return go(node.body);
    case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': if (steady(node)) go(node.body); return;
    case 'WhileStatement': return;
    case 'ChainExpression': return;
    case 'TryStatement': go(node.block); return go(node.finalizer);
    case 'BlockStatement': for (const s of node.body) { go(s); if (exits(s)) break; } return;
  }
  visit(node);
  if (node.type === 'CallExpression') {
    if (isFn(node.callee)) always(node.callee.body, functions, visit, seen, steady);
    if (node.callee.type === 'MemberExpression' && ['forEach', 'map'].includes(node.callee.property.name) && isFn(node.arguments[0]) && steady(node.callee.object)) always(node.arguments[0].body, functions, visit, seen, steady);
    const f = node.callee.type === 'Identifier' && functions.get(node.callee.name); if (f && !seen.has(f)) { seen.add(f); always(f.body, functions, visit, seen, steady); }
  }
  for (const key in node) { const v = node[key]; if (key === 'loc') continue; if (Array.isArray(v)) v.forEach(go); else if (v && typeof v.type === 'string') go(v); }
}

/** Mistakes that need to know which name is which. Also fills `names` with what analyse() asks afterwards. */
function mistakes(ast, pragma, add, env, scope, { instances, solid, functions, assigned, own, calls, news, declared }) {
  const { parents, refOf, bindOf, refs, byName } = scope, whole = !!pragma.lifecycle, up = n => parents.get(n), free = n => refOf.get(n)?.binding === null, exported = new Set(pragma.exports.map(e => e.name));
  // Every place a chain such as self.label stands.
  const fields = new Map(); walk(ast, n => { if (n.type !== 'MemberExpression') return; const c = chain(n); if (!c) return; if (!fields.has(c)) fields.set(c, []); const p = up(n); fields.get(c).push({ node: n, write: (p.type === 'AssignmentExpression' && p.left === n) || p.type === 'UpdateExpression' }); });
  /** All uses of the variable or self.field a value is put in, or null when it goes somewhere else. */
  const holds = scope.holds = v => { let p = up(v); if (p?.type === 'AwaitExpression') p = up(p); const t = p?.type === 'VariableDeclarator' ? p.id : p?.type === 'AssignmentExpression' && p.right === v && up(p).type === 'ExpressionStatement' ? p.left : null; return t?.type === 'Identifier' ? (bindOf.get(t) ?? refOf.get(t)?.binding)?.uses ?? null : t && chain(t) ? fields.get(chain(t)) : null; };
  const MUTATE = /^(pop|push|shift|unshift|splice|clear|delete|add|set|fill)$/;
  const changed = scope.changed = b => (b.moves ??= b.uses.some(u => { if (u.write) return true; let n = u.node, p = up(n); if (p.type === 'CallExpression' && p.callee !== n) return true; while (p.type === 'MemberExpression' && p.object === n) { n = p; p = up(n); } return n !== u.node && ((p.type === 'AssignmentExpression' && p.left === n) || p.type === 'UpdateExpression' || p.operator === 'delete' || (p.type === 'CallExpression' && p.callee === n && MUTATE.test(n.property.name))); }));
  /** A loop, or a list, that is as long in every frame. Anything that may have been emptied is not. */
  const steady = scope.steady = x => { const e = x.type === 'ForStatement' ? x.test : /^For/.test(x.type) ? x.right : x, mine = new Set(x.init?.type === 'VariableDeclaration' ? x.init.declarations.flatMap(d => patternIds(d.id)).map(id => bindOf.get(id)) : []); if (!e) return false; let ok = true; walk(e, n => { const r = refOf.get(n); if (/^(Call|New|This|Await|Assignment|Update)Expression$/.test(n.type) || (r && !mine.has(r.binding) && (!r.binding || !r.binding.top || !/^(const|let|var)$/.test(r.binding.kind) || changed(r.binding)))) ok = false; }); return ok; };

  // Input devices, also behind another name. A device handed on (a list, a loop, a function) is trusted.
  const alias = new Map(), loose = scope.loose = new Set(), methods = scope.methods = new Map(), all = () => Object.keys(api.inputs).forEach(d => loose.add(d)), isInput = n => n?.type === 'Identifier' && n.name === 'Input' && free(n);
  if (!own('Input')) {
    const plain = n => (n?.type === 'MemberExpression' && isInput(n.object) && !n.computed && api.inputs[n.property.name] ? n.property.name : null);
    walk(ast, n => { if (n.type !== 'VariableDeclarator') return; if (n.id.type === 'Identifier' && plain(n.init)) alias.set(bindOf.get(n.id), plain(n.init)); if (n.id.type === 'ObjectPattern' && isInput(n.init)) for (const p of n.id.properties) if (api.inputs[p.key?.name] && p.value.type === 'Identifier') alias.set(bindOf.get(p.value), p.key.name); });
    walk(ast, (n, p) => {
      if (isInput(n)) { if (p.type === 'MemberExpression' ? p.computed : !(p.type === 'VariableDeclarator' && p.id.type === 'ObjectPattern')) all(); return; }
      const d = plain(n) ?? alias.get(refOf.get(n)?.binding); if (!d) return;
      if (p.type !== 'MemberExpression' || p.object !== n) { if (!(p.type === 'VariableDeclarator' && alias.has(bindOf.get(p.id)))) loose.add(d); return; }
      const m = p.computed ? p.property.value : p.property.name; if (typeof m !== 'string') return loose.add(d);
      if (!methods.has(d)) methods.set(d, new Map()); if (!methods.get(d).has(m)) methods.get(d).set(m, p);
    });
  }

  // Names nobody declares.
  const guarded = new Set(refs.filter(r => up(r.node).operator === 'typeof').map(r => r.name)), made = new Set(refs.filter(r => r.write && !r.binding).map(r => r.name)), told = new Set(), library = pragma.imports.some(i => i.url), tops = [...byName].filter(([, b]) => b.some(x => x.top)).map(([n]) => n), fnName = f => [...functions].find(([, g]) => g === f)?.[0];
  for (const r of refs) {
    if (r.write && r.binding?.kind === 'const') add(r.node, 'error', `${r.name} is declared with const, so it cannot change. Declare it with let.`);
    if (r.binding || told.has(r.name) || told.size > 50 || guarded.has(r.name) || (r.name === 'arguments' && r.fn) || ['window', 'globalThis'].some(w => assigned.has(`${w}.${r.name}`))) continue;
    const others = byName.get(r.name) ?? [], from = others.find(b => b.kind !== 'param') ?? others[0], known = env.known(r.name);
    if (from && whole && (!known || ['name', 'status', 'length', 'event', 'parent'].includes(r.name))) {
      told.add(r.name); let inside = false; for (let f = r.node; f; f = up(f)) if (f === from.fn) inside = true; const a = fnName(from.fn), b = fnName(r.fn);
      // delta and time stay a warning: MUD may offer them in a way its docs do not say.
      add(r.node, known || made.has(r.name) || from.kind === 'param' ? 'warning' : 'error', inside ? `${r.name} is declared inside { }, so it does not exist here. Declare it before the { }.` : `${r.name} exists only inside ${a ? `${a}()` : 'another function'}${b ? `, not in ${b}()` : ''}. ${from.kind === 'param' ? 'Hand it over in the brackets of the call.' : `Write "let ${r.name};" at the top of the script, and leave out let or const where you give it a value.`}`); continue;
    }
    if (known || r.name === 'object' || (library && /^[A-Z]/.test(r.name))) continue;
    if (/Element$/.test(r.name) && ['NewExpression', 'CallExpression'].includes(up(r.node).type)) continue;
    const call = up(r.node).type === 'CallExpression' && up(r.node).callee === r.node, like = slip(r.name, [...MUD_NAMES, 'THREE', 'console', 'document', 'window', ...(whole ? tops : [])]);
    if (!whole && (!like || like.toLowerCase() === r.name.toLowerCase())) continue; told.add(r.name);
    if (made.has(r.name) && !like) { add(r.node, 'note', `${r.name} is never declared. Write "let ${r.name};" at the top of the script.`); continue; }
    if (up(r.node).type === 'NewExpression' && like && classes[like]) continue;
    add(r.node, 'warning', `${r.name} is not declared in this script and not in MUD's docs. ${like ? `Did you mean ${like}?` : Object.hasOwn(ELSEWHERE, r.name) ? ELSEWHERE[r.name] : call ? 'Write that function, or check the spelling.' : 'Declare it, or check the spelling.'}`);
  }

  // Properties. One that the script itself both fills and reads is its own, whatever it is called.
  const merged = calls.some(c => chain(c.callee) === 'Object.assign' && solid.has(chain(c.arguments[0]))), own_ = (c, n) => { for (let p = up(n); p && !/Statement$/.test(p.type); p = up(p)) if (p.type === 'AssignmentExpression' && chain(p.left) === c) return true; return false; };
  for (const [c, uses] of fields) {
    const [, root, p] = /^(.+)\.(\w+)$/.exec(c) ?? [], cls = instances.get(root), element = cls?.endsWith('Element'); if (!p || !(solid.has(root) || element)) continue;
    if (solid.has(root) && ['position', 'rotation', 'quaternion', 'scale'].includes(p)) for (const u of uses) if (u.write) add(u.node, 'error', `${c} cannot be replaced, only changed. Write ${c}.set(${p === 'quaternion' ? 'x, y, z, w' : 'x, y, z'}) or ${c}.copy(other).`);
    if (element ? names(cls).has(p) : !['self', 'scene', 'camera'].includes(root)) continue; if (THREE_PROPS.includes(p) || THREE_MEMBERS.has(p) || merged) continue;
    const reads = uses.filter(u => !u.write && !own_(c, u.node)); if (reads.length && reads.length < uses.length) continue; if (element && up(uses[0].node).type === 'CallExpression' && up(uses[0].node).callee === uses[0].node) continue;
    const meant = Object.entries(ALSO_CALLED).find(([k, list]) => element && names(cls).has(k) && list.split(' ').includes(p))?.[0] ?? slip(p, [...(element ? names(cls) : ['executionIndex']), ...THREE_PROPS, ...[...THREE_MEMBERS].filter(m => m.length > 6 || m.toLowerCase() === p.toLowerCase())], uses.some(u => up(u.node).type === 'MemberExpression'));
    if (meant) add(uses[0].node, 'warning', `${unknown(`${element ? cls : root}.${p}`)}. Did you mean ${meant}?`);
  }

  // Elements nobody puts into the world.
  if (whole && !env.macro) for (const n of news) {
    const cls = n.callee.name; if (!cls?.endsWith('Element') || !classes[cls] || own(cls)) continue; const p = up(n), uses = p.type === 'ExpressionStatement' ? [] : holds(n); if (!uses) continue;
    const t = p.type === 'VariableDeclarator' ? p.id.name : p.type === 'AssignmentExpression' ? chain(p.left) : null; if (t && exported.has(t)) continue;
    const used = u => { if (u.write) return false; const q = up(u.node), g = up(q); if (q.type === 'MemberExpression' && q.object === u.node) return g.type === 'CallExpression' && g.callee === q ? q.computed || q.property.name === 'clone' || !(names(cls).has(q.property.name) || THREE_MEMBERS.has(q.property.name)) : g.type === 'AssignmentExpression' && g.left === q && q.property.name === 'parent'; if (q.type === 'CallExpression') return !/^(destroy|startAnimationSession|(console|Logger)\.\w+)$/.test(chain(q.callee) ?? ''); return !(/^(Unary|Binary)Expression$/.test(q.type) || q.type === 'ExpressionStatement' || (q.type === 'LogicalExpression' && q.left === u.node) || q.test === u.node); };
    const loner = t?.startsWith('self.') && refs.some(r => r.name === 'self' && !r.binding && up(r.node).type !== 'MemberExpression' && !(up(r.node).type === 'CallExpression' && ['spawn', 'destroy'].includes(up(r.node).callee.name)));
    if (!loner && !uses.some(used)) add(n, 'warning', t ? `${t} is made but never put into the world. Write scene.add(${t}).` : `This ${cls} is made but never put into the world. Give it a name and write scene.add(name).`);
  }

  // Answers that come later, used as if they were there.
  const later = c => { const m = c.callee.type === 'MemberExpression' && !c.callee.computed && c.callee.property.name, o = m && c.callee.object, cls = m && (instances.get(chain(o)) ?? (o.type === 'CallExpression' && chain(o.callee) === 'Persistable.use' && !own('Persistable') ? 'Persistable' : o.type === 'Identifier' && free(o) && classes[o.name] ? o.name : null)); return cls ? /: Promise</.test(members(cls).find(x => x[0] === m)?.[1] ?? '') && (chain(c.callee) ?? `store.${m}`) : c.callee.name === 'startAnimationSession' && free(c.callee) && c.callee.name; };
  const waits = n => { const p = up(n); return p.type === 'AwaitExpression' || (p.type === 'MemberExpression' && p.object === n && ['then', 'catch', 'finally'].includes(p.property.name)) || (p.type === 'ChainExpression' && waits(p)); };
  const asValue = (n, test) => { const p = up(n); if (waits(n)) return false; if (p.type === 'MemberExpression') return p.object === n; if (p.type === 'CallExpression') return p.callee !== n && /^(Number|String|Boolean|parseInt|parseFloat|isNaN|Math\.\w+|console\.\w+|Logger\.\w+|JSON\.stringify)$/.test(chain(p.callee) ?? ''); if (p.type === 'AssignmentExpression') return p.right === n && (p.operator !== '=' || (p.left.type === 'MemberExpression' && !!instances.get(chain(p.left.object))?.endsWith('Element'))); return p.type === 'TemplateLiteral' || (p.type === 'BinaryExpression' && !['in', 'instanceof'].includes(p.operator) && ![p.left, p.right].some(x => x.type === 'Literal' && x.value === null)) || p.type === 'UpdateExpression' || (p.type === 'UnaryExpression' && p.operator !== 'typeof' && (test || !['!', 'void'].includes(p.operator))) || (test && (p.test === n || (p.type === 'LogicalExpression' && p.left === n))) || (p.type === 'VariableDeclarator' && /Pattern$/.test(p.id.type)); };
  for (const c of calls) { const what = later(c); if (!what || waits(c)) continue; const uses = holds(c); if (uses ? uses.some(u => waits(u.node)) || !uses.some(u => asValue(u.node, up(c).type === 'VariableDeclarator')) && !asValue(c, true) : !asValue(c, true)) continue; add(c, 'warning', `${what}() answers later, so this is not the value yet. Write await ${what}(...), in an async function.`); }

  // Slips in calls, questions and loops.
  for (const c of calls) {
    const f = c.callee.type === 'Identifier' && free(c.callee) && ['delayed', 'throttled', 'setTimeout', 'setInterval'].includes(c.callee.name) && c.callee.name, [a, b] = c.arguments; if (!f || !a) continue;
    const fn = n => isFn(n) || (n?.type === 'Identifier' && functions.has(n.name) && declared.get(n.name) === 1), number = a.type === 'Literal' && typeof a.value === 'number';
    if (number || (fn(b) && !fn(a))) add(c, number ? 'error' : 'warning', `${f}() wants the function first and the time second: ${f}(${b?.type === 'Identifier' ? b.name : 'doThis'}, ${number ? a.raw : '1000'}).`);
  }
  for (const c of calls) { const kept = c.callee.name === 'delayed' && free(c.callee) && holds(c); if (kept) for (const u of kept) { const p = up(u.node); if (p.type === 'MemberExpression' && p.object === u.node && p.property.name === 'cancel') add(p, 'note', `MUD's docs stop delayed() with ${chain(u.node)}(), and show no .cancel().`); } }
  const question = t => { if (t?.type === 'LogicalExpression') { question(t.left); question(t.right); } else if (t?.type === 'UnaryExpression') question(t.argument); else if (t?.type === 'AssignmentExpression' && t.operator === '=' && ['Literal', 'Identifier', 'UnaryExpression', 'TemplateLiteral'].includes(t.right.type)) { const l = chain(t.left) ?? 'it', r = t.right.raw ?? t.right.name ?? '...'; add(t, 'warning', `A single = gives ${l} the value ${r}, it does not compare. Write ${l} === ${r}.`); } };
  walk(ast, n => {
    const loop = /^(While|DoWhile|For)Statement$/.test(n.type); if (loop || n.type === 'IfStatement' || n.type === 'ConditionalExpression') question(n.test);
    if (loop && (n.test ? n.test.type === 'Literal' && n.test.value : true) && !exits(n.body, true) && !(n.update && exits(n.update, true))) add(n, 'error', 'This loop never ends, so the world freezes. Add a way out (break), or let update() do one step each frame.');
  });
}

function analyse(ast, pragma, add, env) {
  const declared = new Map(), functions = new Map(), top = new Map(), used = new Set(), instances = new Map(), assigned = new Set(), calls = [], news = [], reads = [];
  const declare = n => declared.set(n, (declared.get(n) ?? 0) + 1);
  for (const n of pragma.imports) declare(n.name);
  walk(ast, (n, parent) => {
    if (n.type === 'VariableDeclarator') patternNames(n.id).forEach(declare);
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) declare(n.id.name);
    if (isFn(n)) n.params.flatMap(patternNames).forEach(declare);
    if (n.type === 'CatchClause') patternNames(n.param).forEach(declare);
    if (n.type === 'FunctionDeclaration') functions.set(n.id.name, n);
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isFn(n.init)) functions.set(n.id.name, n.init);
    if (n.type === 'Identifier' && !(parent && ((/^(Function|Class)/.test(parent.type) && parent.id === n) || (parent.type === 'VariableDeclarator' && parent.id === n) || (parent.type === 'MemberExpression' && parent.property === n && !parent.computed) || (parent.type === 'Property' && parent.key === n && parent.value !== n)))) used.add(n.name);
    if (n.type === 'CallExpression') calls.push(n);
    if (n.type === 'NewExpression') news.push(n);
    if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression') { const c = chain(n.left); if (c) assigned.add(c); }
    if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && n.object.name === 'object') reads.push(n);
  });
  for (const s of ast.body) {
    if (s.type === 'FunctionDeclaration') top.set(s.id.name, s);
    if (s.type === 'VariableDeclaration') for (const d of s.declarations) patternNames(d.id).forEach(n => top.set(n, d));
    if (s.type === 'ClassDeclaration') top.set(s.id.name, s);
  }
  // Which names hold which documented thing. A name declared twice or given two kinds is left alone.
  const kinds = new Map(), kindOf = v => { const e = v?.type === 'AwaitExpression' ? v.argument : v; if (e?.type === 'NewExpression' && e.callee.type === 'Identifier' && classes[e.callee.name]) return e.callee.name; if (e?.type === 'CallExpression') { if (chain(e.callee) === 'Persistable.use') return 'Persistable'; if (e.callee.name === 'cast' && classes[e.arguments[1]?.name]) return e.arguments[1].name; if (e.callee.name === 'spawn') return 'THREE.Object3D'; } return e?.type === 'NewExpression' && SOLID.test(chain(e.callee) ?? '') ? 'THREE.Object3D' : null; };
  walk(ast, n => { const [t, v] = n.type === 'VariableDeclarator' ? [n.id, n.init] : n.type === 'AssignmentExpression' && /^(\?\?|\|\|)?=$/.test(n.operator) ? [n.left, n.right] : [], c = chain(t); if (!c || !v || v.type === 'Literal' || v.name === 'undefined') return; if (!kinds.has(c)) kinds.set(c, new Set()); kinds.get(c).add(kindOf(v)); });
  const solid = new Set(['self', 'scene', 'camera'].filter(n => !declared.has(n)));
  for (const [n, k] of kinds) { const kind = k.size === 1 && [...k][0]; if (!kind || (n.includes('.') ? !/^self\.\w+$/.test(n) || declared.has('self') : declared.get(n) !== 1)) continue; if (classes[kind]) instances.set(n, kind); if (!classes[kind] || kind.endsWith('Element')) solid.add(n); }
  const own = n => declared.has(n);

  for (const n of news) { const c = n.callee.type === 'Identifier' && n.callee.name; if (c && !classes[c] && !own(c) && (c.endsWith('Element') || (c.length > 6 && distance(c, near(c, Object.keys(classes)) ?? '') === 1))) add(n, 'warning', unknown(`The class ${c}`) + hint(c, Object.keys(classes))); }
  for (const c of calls) {
    if (c.callee.name === 'cast' && c.arguments[1]?.type === 'Identifier') { const k = c.arguments[1].name; if (k.endsWith('Element') && !classes[k] && !own(k)) add(c, 'warning', unknown(`The class ${k}`) + hint(k, Object.keys(classes).filter(x => x.endsWith('Element')))); }
    const path = chain(c.callee)?.split('.'); if (!path || path.length < 2) continue; const [root, second, third] = path;
    if (root === 'Input' && !own('Input')) {
      const cls = api.inputs[second]; if (!cls) add(c, 'warning', unknown(`Input.${second}`) + hint(second, Object.keys(api.inputs)));
      else if (path.length === 3 && !names(cls).has(third) && !assigned.has(path.join('.'))) add(c, 'warning', unknown(`Input.${second}.${third}()`) + hint(third, names(cls)));
    } else if (path.length === 2 && classes[root] && !own(root)) {
      const statics = names(root, isStatic); if (statics.size && !statics.has(second) && !THREE_MEMBERS.has(second) && !assigned.has(path.join('.'))) add(c, 'warning', (names(root).has(second) ? `${root}.${second}() is documented on an instance, not on ${root} itself${root === 'Singleton' ? ': use Singleton.shared' : ''}` : unknown(`${root}.${second}()`) + hint(second, statics)));
    } else if (path.length === 2 && instances.has(root)) {
      const cls = instances.get(root), all = names(cls), element = cls.endsWith('Element');
      if (!all.has(second) && !(element && THREE_MEMBERS.has(second)) && !assigned.has(path.join('.')) && !(element && classes[cls].url && second === 'set')) add(c, 'warning', unknown(`${cls}.${second}()`) + hint(second, [...all].filter(m => members(cls).find(x => x[0] === m)[1].includes('('))));
    }
  }
  const scope = resolve(ast); mistakes(ast, pragma, add, env, scope, { instances, solid, functions, assigned, own, calls, news, declared }); const { parents, refOf, bindOf, holds, changed, loose, methods } = scope;

  const byName = n => calls.filter(c => c.callee.name === n && !own(n)), anyCall = n => calls.some(c => c.callee.name === n || c.callee.property?.name === n);
  if (pragma.lifecycle) {
    for (const [device, used] of methods) {
      if (loose.has(device)) continue; const reads = [...used].find(([m]) => names(api.inputs[device]).has(m) && !['start', 'stop', 'isSupported'].includes(m));
      if (used.has('start') && !used.has('stop')) add(used.get('start'), 'warning', `Input.${device}.start() is never matched by Input.${device}.stop(). Call it in dispose.`);
      if (!used.has('start') && reads && !env.started.has(device)) add(reads[1], 'warning', `Input.${device}.${reads[0]}() gives nothing before Input.${device}.start(). Call that in startup.`);
    }
    for (const c of byName('setInterval')) if (!anyCall('clearInterval')) add(c, 'warning', 'setInterval is never cleared. Keep its id and call clearInterval in dispose.');
    for (const c of calls) if (c.callee.property?.name === 'addEventListener' && !anyCall('removeEventListener') && !c.arguments[2]?.properties?.some(p => ['once', 'signal'].includes(p.key?.name))) add(c, 'warning', 'This listener is never removed. Call removeEventListener with the same function in dispose.');
    for (const c of byName('subscribe')) if (!anyCall('unsubscribe')) add(c, 'warning', 'subscribe() is never matched by unsubscribe(). Call it in dispose.');
    // Enough to stop it: what delayed() returns is kept and used, or a condition that something changes stands before the next round.
    const moves = t => { let m = false; walk(t, n => { const r = refOf.get(n); if (n.type === 'CallExpression' || (n.type === 'MemberExpression' && (n.property.name === 'parent' || assigned.has(chain(n)))) || (r && (r.binding ? r.binding.kind === 'param' || changed(r.binding) : r.write || env.known(r.name) === false))) m = true; }); return m; };
    for (const [name, f] of functions) { let early; walk(f.body, n => {
      if (n.type !== 'CallExpression' || n.callee.name !== 'delayed' || own('delayed') || n.arguments[0]?.name !== name || calls.some(c => c.callee.type === 'Identifier' && /cancel|stop/i.test(c.callee.name))) return;
      const p = parents.get(n), kept = holds(n); if (kept ? kept.some(u => !u.write) : p.type !== 'ExpressionStatement' && !isFn(p)) return;
      let guarded = false; for (let i = n; i !== f && i; i = parents.get(i)) { const up = parents.get(i); if (up?.type === 'IfStatement' && up.test !== i && moves(up.test)) guarded = true; } if (early === undefined) { early = false; walk(f.body, x => { if (x.type === 'IfStatement' && exits(x.consequent) && moves(x.test)) early = true; }); }
      if (!guarded && !early) add(n, 'warning', `${name} schedules itself again with delayed() and is never cancelled. Keep the function delayed() returns and call it in dispose.`);
    }); }
    if (!own('object')) for (const r of reads) add(r, 'warning', 'MUD documents no "object" global. Use self.');
  }

  const hookFn = h => (pragma.lifecycle ? pragma.lifecycle.get(h) : null);
  const update = functions.get(hookFn('update'));
  if (update) always(update.body, functions, n => {
    const say = (what, why = 'every frame. Do it once in startup, or only when something changes') => add(n, 'warning', `update() ${what} ${why}.`);
    if (n.type === 'NewExpression') { const c = chain(n.callee) ?? ''; if ((c.endsWith('Element') && classes[c] && !own(c)) || c === 'ObjectPool' || /^THREE\.(\w*Geometry|\w*Material|\w*Loader|Mesh|Texture|CanvasTexture|Audio|PositionalAudio|AnimationMixer|WebGLRenderTarget|\w*Light)$/.test(c)) say(`creates a new ${c}`); }
    if (n.type === 'CallExpression') {
      const c = chain(n.callee) ?? '', plain = n.callee.type === 'Identifier' && !own(c) ? c : '';
      if (['spawn', 'subscribe', 'setInterval', 'setTimeout', 'delayed', 'throttled', 'startAnimationSession', 'fetch'].includes(plain)) say(`calls ${plain}()`);
      else if (/^HttpRequest\.(get|post|put|patch|head|delete)$/.test(c)) say(`sends a request (${c})`);
      else if (/^Input\.\w+\.start$/.test(c)) say(`calls ${c}()`);
      else if (n.callee.property?.name === 'addEventListener') say('adds an event listener');
      else if (/^(console\.(log|info|warn)|Logger\.(log|info|warn))$/.test(c)) say('writes to the log', 'every frame, which floods the terminal');
      else if (instances.get(c.split('.')[0]) === 'Persistable') say(`calls ${c}() on stored data`);
    }
    const moved = n.type === 'AssignmentExpression' && /^[+-]=$/.test(n.operator) && n.right.type === 'Literal' ? /\.(position|rotation)\.[xyz]$/.test(chain(n.left) ?? '') : n.type === 'CallExpression' && /\.(rotate|translate)[XYZ]$/.test(chain(n.callee) ?? '') && n.arguments[0]?.type === 'Literal';
    if (moved) add(n, 'note', 'This moves a fixed step each frame, so the speed depends on the frame rate. Multiply by delta.');
  }, new Set([update]), scope.steady);

  // Lifecycle wiring.
  const hooksHere = [...HOOKS, ...Object.keys(OLD)].filter(h => top.has(h) && isFn(top.get(h).init ?? top.get(h)));
  const code = ast.body.filter(s => s.type !== 'EmptyStatement');
  if (!pragma.lifecycle) {
    if (pragma.broken) return;
    if (hooksHere.length) add(top.get(hooksHere[0]), code.length === 1 ? 'note' : 'error', `${code.length === 1 ? 'If this is the whole script: there' : 'There'} is no "#pragma lifecycle(startup, update, dispose)" line, so MUD does not run ${hooksHere.join(', ')}.`);
    else if (code.length && !pragma.exports.length) add(code[0], 'note', 'There is no #pragma lifecycle line. If this is a whole script, MUD runs none of it by itself.');
    return;
  }
  const wired = new Set(pragma.lifecycle.values());
  if (code.length) for (const [hook, fn] of pragma.lifecycle) if (HOOKS.includes(hook) && !top.has(fn) && !pragma.imports.some(i => i.name === fn)) add(pragma.at, 'warning', `The lifecycle line names ${fn}${fn === hook ? '' : ` for ${hook}`}, but there is no function ${fn}${hint(fn, [...functions.keys()])}`);
  const exported = new Set(pragma.exports.map(e => e.name));
  for (const [name, node] of top) {
    if (!isFn(node.init ?? node) || wired.has(name) || used.has(name) || exported.has(name) || name === 'observe') continue;
    const hook = HOOKS.includes(name) ? name : OLD[name] ?? near(name, HOOKS);
    add(node, 'warning', `${name}() never runs: ${HOOKS.includes(name) ? 'it is not in the lifecycle line' : `nothing calls it and it is not in the lifecycle line${hook && !wired.has(hook) ? ` (write ${hook}=${name} there)` : ''}`}.`);
  }
}

/** Findings for one script, each { line, severity: 'error'|'warning'|'note', message }. `shared` is the names other scripts of the project export. */
export function checkScript(source, { shared, started } = {}) {
  const text = String(source).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), lines = text.split('\n'), out = [], said = new Set();
  const add = (at, severity, message) => { const line = typeof at === 'number' ? at : at?.loc.start.line ?? 1, key = `${line} ${message}`; if (!said.has(key)) { said.add(key); out.push({ line, severity, message }); } };
  const done = () => out.sort((a, b) => a.line - b.line);
  if (!text.trim()) { add(1, 'note', 'The script is empty.'); return done(); }

  // # lines inside a template string (shaders) belong to the string, not to MUD.
  const comment = commented(text), keep = new Set([...comment]), macros = new Set();
  // A shader text may hold # lines of its own, even its last one, so the reading that blanks only #pragma comes first.
  for (const t of [lines.map(l => (/^[ \t]*#[ \t]*pragma\b/.test(l) ? '' : l)).join('\n'), prepare(lines, 'all', keep)]) try { const spans = []; walk(parse(t), n => { if (n.type === 'TemplateLiteral') spans.push(n.loc); }); for (const s of spans) for (let i = s.start.line; i < s.end.line; i++) keep.add(i); break; } catch { /* the mistake is reported below */ }

  const pragma = { lifecycle: null, at: 1, broken: false, imports: [], exports: [] }, open = []; let macro = false, exportLine = 0;
  lines.forEach((line, i) => {
    const d = !keep.has(i) && DIRECTIVE.exec(line), n = i + 1;
    if (!d) { if (exportLine && line.trim() && !comment.has(i) && !/^\s*(\/\/|\/\*|\*)/.test(line)) { if (!lines.slice(exportLine).some(l => /^\s*#pragma\s+import\b/.test(l))) add(n, 'warning', 'The docs say #pragma export must be at the bottom of the script; code follows it.'); exportLine = 0; } return; }
    const kind = d[1], rest = line.slice(line.indexOf(kind) + kind.length).replace(/(^|\s)\/\/.*$|\/\*.*?\*\//g, ' ').trim();
    if (kind === 'define') { macro = true; macros.add(/^\w*/.exec(rest)[0]); }
    if (kind === 'if' || kind === 'ifdef' || kind === 'ifndef') open.push(n);
    if ((kind === 'elif' || kind === 'else') && !open.length) add(n, 'error', `#${kind} without an #ifdef before it.`);
    if (kind === 'endif' && !open.pop()) add(n, 'error', '#endif without an #ifdef before it.');
    if (['if', 'undef', 'include', 'import', 'export'].includes(kind)) add(n, 'warning', unknown(`The #${kind} directive`) + (kind === 'import' || kind === 'export' ? `. Did you mean #pragma ${kind}?` : ''));
    if (kind !== 'pragma') return;
    const what = /^(\w+)\s*(.*)$/.exec(rest), inner = /^\((.*)\)\s*;?$/.exec(what?.[2] ?? '')?.[1];
    if (!what || !['lifecycle', 'import', 'export'].includes(what[1])) return add(n, 'warning', unknown(`#pragma ${what?.[1] ?? ''}`) + hint(what?.[1] ?? '', ['lifecycle', 'import', 'export']));
    if (inner === undefined) { if (what[1] === 'lifecycle') pragma.broken = true; return add(n, 'error', `#pragma ${what[1]} needs brackets, such as #pragma ${what[1]}(${what[1] === 'lifecycle' ? 'startup, update, dispose' : 'name'}).`); }
    const parts = inner.split(',').map(s => s.trim()).filter(Boolean);
    if (what[1] === 'lifecycle') {
      if (pragma.lifecycle) add(n, 'warning', 'There is more than one lifecycle line.'); pragma.lifecycle ??= new Map(); pragma.at = n;
      for (const p of parts) {
        const [left, right] = p.split('=').map(s => s.trim()); if (!/^[A-Za-z_$][\w$]*$/.test(left) || (right !== undefined && !/^[A-Za-z_$][\w$]*$/.test(right))) { add(n, 'error', `"${p.slice(0, 60)}" in the lifecycle line is not a name or hook=name.`); continue; }
        if (!HOOKS.includes(left) && left !== 'observe') add(n, 'warning', `"${left}" is not a documented hook (startup, update, dispose)${right === undefined ? `. To use your own name write ${OLD[left] ?? near(left, HOOKS) ?? 'startup'}=${left}` : hint(left, HOOKS)}`);
        pragma.lifecycle.set(left, right ?? left);
      }
    } else for (const p of parts) {
      const name = p.split('=')[0].trim(), url = p.includes('=');
      if (what[1] === 'export') { pragma.exports.push({ name, line: n }); exportLine = n; } else pragma.imports.push({ name, line: n, url });
    }
  });
  for (const n of open) add(n, 'error', 'This #ifdef is never closed with #endif.');

  let asts = [], failure;
  const attempt = mode => { try { asts.push(parse(prepare(lines, mode, keep))); return true; } catch (e) { failure ??= e; return false; } };
  if (!attempt('all')) { attempt('first'); attempt('last'); }
  if (!asts.length) {
    const t = prepare(lines, 'first', keep), message = String(failure.message).replace(/ \(\d+:\d+\)$/, ''), line = failure.loc?.line ?? 1; let soft = null;
    if (/^\s*(precision\s+\w+p\s|uniform\s+\w+\s+\w+|varying\s|attribute\s|void\s+main\s*\()/m.test(t)) soft = 'This looks like raw GLSL, which this tool does not check.';
    else { try { asts = [parse(untyped(t))]; soft = 'This uses TypeScript types. Some doc examples do, but the docs describe JavaScript, so it is unclear whether MUD accepts them. Remove them if the script fails.'; } catch { if (macro) soft = `This could not be read as JavaScript (${message}). It may be because of a #define.`; } }
    add(line, soft ? (soft.startsWith('This uses TypeScript') ? 'note' : 'warning') : 'error', soft ?? `Syntax mistake: ${message}.`);
    if (!asts.length) return done();
  }
  // With #ifdef branches that cannot be read together, a name may come from a branch this reading leaves out.
  const other = new Set(asts.length > 1 ? [...text.matchAll(/\b(?:const|let|var|function|class)\s+(\w+)/g)].map(m => m[1]) : []);
  const known = n => MUD_NAMES.has(n) || MUD_TYPES.has(n) || BROWSER.has(n) || BROWSER_FAMILY.test(n) || macros.has(n) || other.has(n) || !!shared?.has(n) || pragma.imports.some(i => i.name === n);
  for (const ast of asts) analyse(ast, pragma, add, { known, started: started ?? new Set(), macro });
  const declared = new Set(asts.flatMap(a => a.body.flatMap(s => (s.type === 'VariableDeclaration' ? s.declarations.flatMap(d => patternNames(d.id)) : s.id ? [s.id.name] : []))));
  for (const e of pragma.exports) if (!declared.has(e.name) && !pragma.imports.some(i => i.name === e.name)) add(e.line, 'warning', `#pragma export names ${e.name}, which this script does not declare.`);
  if (shared) for (const i of pragma.imports) if (!i.url && !shared.has(i.name)) add(i.line, 'warning', `No script in this project exports ${i.name}.`);
  return done();
}

const words = s => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const entries = Object.entries(classes).flatMap(([cls, c]) => {
  const input = Object.entries(api.inputs).find(([, v]) => v === cls)?.[0], general = ['Functions', 'Globals', 'Lifecycle', 'Preprocessor'].includes(cls);
  return [...(general ? [] : [{ name: cls, signature: input ? `Input.${input}` : cls, doc: c.doc, url: c.url }]), ...c.members.map(([m, signature, doc]) => ({ name: general ? m : input ? `Input.${input}.${m}` : `${cls}.${m}`, signature, doc, url: c.url, owner: cls }))];
});
/** Finds entries of the documented API by words, best first. */
export function searchApi(query, limit = 20) {
  const asked = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 12);
  return entries.map(e => {
    const name = e.name.toLowerCase(), last = name.split('.').at(-1), owner = (e.owner ?? '').toLowerCase(), parts = new Set(words(`${e.name} ${e.owner ?? ''}`)), text = `${e.signature} ${e.doc}`.toLowerCase();
    let score = 0, hits = 0; for (const w of asked) { const s = last === w || name === w ? 10 : parts.has(w) ? 6 : name.includes(w) || owner.includes(w) ? 4 : text.includes(w) ? 1 : 0; score += s; if (s) hits++; }
    return { e, score: hits * 100 + score - name.length / 100, hits };
  }).filter(x => x.hits).sort((a, b) => b.score - a.score).filter((x, _, all) => x.hits === all[0].hits).slice(0, limit).map(({ e: { owner, ...e } }) => e);
}

/** The scripts of a project: all, or the ones called `object` or inside the object called `object`. */
export function behaviours(doc, object) {
  const E = doc.entities ?? {}, code = e => e.components?.find(c => c.name === 'behaviour')?.props?.code;
  const all = Object.entries(E).filter(([, e]) => typeof code(e) === 'string').map(([id, e]) => ({ id, name: String(e.name), on: String(E[e.parent]?.name ?? ''), code: code(e) }));
  const shared = new Set(all.flatMap(s => [...s.code.matchAll(/^[ \t]*#pragma[ \t]+export[ \t]*\(([^)\n]*)\)/gm)].flatMap(m => m[1].split(',').map(x => x.trim()))));
  const started = new Set(all.flatMap(s => [...s.code.matchAll(/\bInput\s*\.\s*(\w+)\s*\.\s*start\b/g)].map(m => m[1])));
  if (object === undefined) return { scripts: all, shared, started };
  const tidy = n => String(n).replace(/\s/g, '_').replace(/[^\p{L}\p{N}_]/gu, ''), ids = Object.keys(E), find = f => ids.filter(id => f(String(E[id].name)));
  let hits = find(n => n === object); if (!hits.length) hits = find(n => tidy(n) === tidy(object));
  if (!hits.length) throw new WorldError(`There is no object called "${object}" in this project${all.length ? `. Scripts: ${all.map(s => s.name).join(', ')}` : ''}.`);
  const under = id => { for (let i = id, n = 0; i && n < 100; i = E[i]?.parent, n++) if (hits.includes(i)) return true; return false; };
  return { scripts: all.filter(s => under(s.id)), shared, started };
}

export function registerCheckScript(server, { guard, reply, inFile }) {
  const finding = z.object({ line: z.number(), severity: z.enum(['error', 'warning', 'note']), message: z.string() });
  server.registerTool('check_script', {
    title: 'Check a MUD script or look up the script API',
    description: 'Check a MUD Behaviour script before using it: syntax, the #pragma lifecycle line, unknown classes or methods, missing functions, listeners and input left running, and work done every frame that should not be. Gives line numbers. Give "script" as text, or "file" (.xrproj) to check its scripts, with "object" for one of them. Give "search" to look up MUD\'s script API by word and get exact names, signatures and the docs link; do this instead of guessing a name. The script is read, never run. MUD\'s docs may be incomplete, so an unknown name is a warning, not proof.',
    inputSchema: z.object({ script: z.string().max(200000).optional(), file: z.string().max(1000).optional(), object: z.string().max(200).optional().describe('With "file": a script, or an object that holds scripts'), search: z.string().max(200).optional().describe('Words such as "keyboard pressed" or "TextElement color"') }),
    outputSchema: z.object({ verdict: z.enum(['errors', 'warnings', 'ok', 'lookup']), scripts: z.array(z.object({ name: z.string(), findings: z.array(finding) })), matches: z.array(z.object({ name: z.string(), signature: z.string(), doc: z.string(), url: z.string() })), docs_date: z.string() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guard(async ({ script, file, object, search }) => {
    if (script === undefined && file === undefined && search === undefined) throw new WorldError('Give "script", "file" or "search".');
    if (script !== undefined && file !== undefined) throw new WorldError('Give "script" or "file", not both.');
    const matches = search === undefined ? [] : searchApi(search), found = file === undefined ? null : behaviours(unpack(await readFile(await inFile(file, '.xrproj'))), object);
    const list = script !== undefined ? [{ name: 'script', code: script }] : found?.scripts ?? [];
    const scripts = list.slice(0, 100).map(s => ({ name: line(s.name), findings: checkScript(s.code, { shared: found?.shared, started: found?.started }).slice(0, 100) }));
    const all = scripts.flatMap(s => s.findings), verdict = script === undefined && file === undefined ? 'lookup' : all.some(f => f.severity === 'error') ? 'errors' : all.some(f => f.severity === 'warning') ? 'warnings' : 'ok';
    return reply({ verdict, scripts, matches, docs_date: api.collected }, [
      file !== undefined && CONTENT,
      file !== undefined && !list.length ? 'No scripts found there.' : '',
      ...scripts.flatMap(s => [`${s.name}: ${s.findings.length ? '' : 'nothing found that would not work. That is not proof it runs.'}`, ...s.findings.map(f => `  line ${f.line} ${f.severity.toUpperCase()}: ${f.message}`)]),
      list.length > 100 ? `Only the first 100 of ${list.length} scripts were checked.` : '',
      search !== undefined && !matches.length ? `Nothing in MUD's public docs (as of ${api.collected}) matches "${search}".` : '',
      ...matches.map(m => `${m.name}: ${m.signature}${m.doc ? `. ${m.doc}` : ''} (${m.url})`)]);
  }));
}
