// Carries requests from a Claude session on this computer to the one tab the person connected. It reads no cookies and no sign-ins.
import { greet, PORTS, tidy, WHY } from './greet.js';
import { page } from './page.js';

const MUD = 'https://verse.mud.foundation', GIVE_UP = 180000, links = new Map(), store = chrome.storage.session, disk = chrome.storage.local; // links: tab id -> { port, session, name, link, ws, lost, tries }
disk.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
const secret = async () => (await disk.get('secret')).secret, keep = () => store.set({ links: [...links].map(([tab, { port, session, name, link, lost }]) => [tab, { port, session, name, link, lost }]) });
/** MUD's editor, or another address the person added by hand. */
async function allowed(url) { let u; try { u = new URL(url); } catch { return false; } if (u.origin === MUD) return u.pathname.startsWith('/xr-creator/'); return u.protocol === 'https:' ? chrome.permissions.contains({ origins: [`${u.protocol}//${u.hostname}/*`] }) : false; }

async function show(tab) {
  const l = links.get(tab), on = !!l?.ws, text = { text: l ? (on ? 'ON' : '...') : '', tabId: tab };
  try { await chrome.action.setBadgeText(text); if (l) await chrome.action.setBadgeBackgroundColor({ color: on ? '#15803d' : '#b45309', tabId: tab }); } catch { /* tab closed */ }
  try { if (l) await chrome.scripting.executeScript({ target: { tabId: tab }, files: ['banner.js'] }); await chrome.tabs.sendMessage(tab, { banner: l ? { on, name: l.name } : null }); } catch { /* page is changing */ }
}
function use(tab, got, l) {
  const { ws } = got; Object.assign(l, { ws, name: got.name, session: got.session, lost: 0, tries: 0 }); links.set(tab, l);
  ws.onmessage = async e => {
    let m; try { m = JSON.parse(e.data); } catch { return; } if (m.beat) return ws.send('{"beat":1}'); if (!m.id) return;
    const r = await run(tab, m), now = links.get(tab)?.ws; if (now?.readyState === 1 && links.get(tab) === l) now.send(JSON.stringify({ id: m.id, ...r }));
  };
  ws.onclose = e => { if (l.ws !== ws) return; l.ws = null; if (links.get(tab) !== l) return; if (e.code === 4000 || e.code === 4001) return drop(tab); l.lost = Date.now(); keep(); show(tab); again(tab, l); };
  ws.send(JSON.stringify({ attach: { link: l.link, version: chrome.runtime.getManifest().version } })); keep(); return show(tab);
}
async function run(tab, m) {
  try {
    const t = await chrome.tabs.get(tab); if (!(await allowed(t.url))) return { error: 'The connected tab is not showing a MUD editor any more. The person can open the world there again.' };
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab, frameIds: [0] }, world: 'MAIN', func: page, args: [m.do, m.args ?? {}] }); return r?.result ?? { error: 'The editor page gave no answer. It may have been reloaded. Read the world again before going on.' };
  } catch (e) { return { error: `The editor page could not be reached: ${String(e?.message ?? e).slice(0, 200)}` }; }
}
/** After a break: tries again for three minutes, and only with the same Claude session. */
function again(tab, l) {
  setTimeout(async () => {
    if (links.get(tab) !== l || l.ws || l.trying) return; if (Date.now() - l.lost > GIVE_UP) return drop(tab); l.trying = true;
    try { const got = await greet(l.port, { secret: await secret() }); if (links.get(tab) !== l) return got.ws.close(); if (got.session !== l.session) { got.ws.close(); return drop(tab); } await use(tab, got, l); } catch { /* not back yet */ } finally { l.trying = false; } if (!l.ws) again(tab, l);
  }, Math.min(10000, 500 * 2 ** (l.tries = (l.tries ?? 0) + 1)));
}
function drop(tab) { const l = links.get(tab); links.delete(tab); try { l?.ws?.close(1000); } catch { /* closed */ } keep(); return show(tab); }

async function connect({ tab, port, code }) {
  const t = await chrome.tabs.get(tab); if (!(await allowed(t.url))) return { error: 'This tab is not a MUD editor.' }; code = tidy(code); if (code) { if (!/^[0-9][0-9A-Z]{7}$/.test(code)) return { error: 'A code has 8 signs, such as 0-ABC2345.' }; port = PORTS[+code[0]]; } if (!PORTS.includes(port)) return { error: WHY.off };
  try { const got = await greet(port, { code, secret: await secret() }); if (got.secret) await disk.set({ secret: got.secret }); await drop(tab); await use(tab, got, { port, link: crypto.randomUUID() }); return { ok: true }; } catch (e) { return { error: WHY[e.message] ?? WHY.off }; }
}
/** Claude sessions on this computer that know this browser. */
async function sessions() { const s = await secret(); if (!s) return []; return (await Promise.all(PORTS.map(async port => { try { const g = await greet(port, { secret: s, ms: 1500 }); g.ws.close(); return { port, name: g.name, busy: g.busy }; } catch { return null; } }))).filter(Boolean); }

const start = (async () => { for (const [tab, l] of (await store.get('links')).links ?? []) { l.lost ||= Date.now(); links.set(tab, l); again(tab, l); } })(); // the browser puts this worker to sleep at times; on waking it picks up where it was
chrome.runtime.onMessage.addListener((m, from, answer) => {
  if (from.id !== chrome.runtime.id) return; const ask = async () => {
    await start; if (from.tab && !from.url?.startsWith(chrome.runtime.getURL(''))) return m.do === 'disconnect' ? drop(from.tab.id) : null; // the banner can only disconnect its own tab
    if (m.do === 'state') { const l = links.get(m.tab); return { ok: await allowed(m.url), link: l ? { on: !!l.ws, name: l.name } : null, known: !!(await secret()) }; }
    if (m.do === 'sessions') return sessions(); if (m.do === 'connect') return connect(m); if (m.do === 'disconnect') return drop(m.tab); if (m.do === 'forget') { for (const t of [...links.keys()]) await drop(t); return disk.remove('secret'); }
  }; ask().then(r => answer(r ?? null), () => answer({ error: 'Something went wrong. Try again.' })); return true;
});
chrome.runtime.onConnect.addListener(p => { p.onMessage.addListener(() => {}); }); // the banner keeps a line open, which wakes this worker when it was stopped
chrome.tabs.onRemoved.addListener(async tab => { await start; if (links.has(tab)) drop(tab); });
chrome.tabs.onUpdated.addListener(async (tab, c) => { await start; if (c.status !== 'complete' || !links.has(tab)) return; const t = await chrome.tabs.get(tab).catch(() => null); if (t && await allowed(t.url)) show(tab); else drop(tab); });
