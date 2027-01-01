// The opening words between the extension and a Claude session on this computer. Each side proves itself before anything else is said.
export const PORTS = Array.from({ length: 10 }, (_, i) => 28460 + i), VERSION = 1;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, ...p) { const t = new TextEncoder(), k = await crypto.subtle.importKey('raw', t.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, t.encode(p.join('|')))); }
/** "4-KD7Q2FM" as typed, in any case and with or without the line. The first digit says which session. */
export const tidy = code => String(code ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
export const WHY = { off: 'No Claude session answers there. Ask Claude to connect to the MUD editor, then try again.', code: 'That code is not right, or was used already. Ask Claude for the code again.', pair: 'This browser is not known there yet. Type the code that Claude shows.', version: 'The extension and the plugin are not the same version. Ask Claude to set up the extension again.' };

/** Opens a socket and says hello. Gives { ws, session, name, busy, secret } or throws an Error whose message is a key of WHY. */
export function greet(port, { secret, code, WS = WebSocket, ms = 4000 } = {}) {
  return new Promise((done, fail) => {
    const ws = new WS(`ws://127.0.0.1:${port}/mud`), nonce = hex(crypto.getRandomValues(new Uint8Array(16))), stop = why => { clearTimeout(t); ws.onmessage = ws.onclose = null; try { ws.close(); } catch { /* closed */ } fail(new Error(why)); }, t = setTimeout(() => stop('off'), ms); let step = 0;
    ws.onerror = () => {}; ws.onclose = e => stop(e.code === 4004 ? 'version' : e.code === 4003 ? (code ? 'code' : 'pair') : 'off'); ws.onopen = () => ws.send(JSON.stringify({ v: VERSION, nonce }));
    ws.onmessage = async e => {
      try {
        const m = JSON.parse(e.data);
        if (step++ === 0) { if (code) return ws.send(JSON.stringify({ code })); if (!secret || !m.proof || m.proof !== await hmac(secret, 'server', port, nonce, m.nonce)) return stop('pair'); return ws.send(JSON.stringify({ proof: await hmac(secret, 'page', port, nonce, m.nonce) })); }
        if (!m.ready) return stop('off'); clearTimeout(t); ws.onmessage = ws.onclose = null; done({ ws, session: m.session, name: m.name, busy: m.busy, secret: m.secret ?? secret });
      } catch { stop('off'); }
    };
  });
}
