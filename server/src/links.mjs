// Asks each file a world points at whether it is really there. Only on request: it is the one part of make_world that uses the network.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
const inner = new net.BlockList(); for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) inner.addSubnet(a, n); for (const [a, n] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]]) inner.addSubnet(a, n, 'ipv6');
/** True for an address, or a name, that belongs to a private network. */
export const priv = h => { const a = h.replace(/^\[|\]$/g, ''); if (/^::ffff:/i.test(a)) return true; /* an old address in new clothes: nobody public needs it */ const v = net.isIP(a); return v ? inner.check(a, v === 6 ? 'ipv6' : 'ipv4') : /^localhost\.?$|\.(localhost|local|internal|lan|home\.arpa)\.?$/i.test(a); };
/** Names are looked up at the moment of connecting and refused if they lead to a private network. */
export const safeLookup = (resolve = dns.lookup) => (host, opts, cb) => resolve(host, { ...opts, all: true }, (e, list) => { if (e) return cb(e); if (!list.length || list.some(x => priv(x.address))) return cb(Object.assign(new Error('private address'), { code: 'EPRIVATE' })); return opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family); });
const get1 = (u, { headers }) => new Promise((ok, no) => { const r = https.get(u, { headers, lookup: safeLookup(), timeout: 10000 }, m => { ok({ status: m.statusCode, headers: new Headers(Object.entries(m.headers).map(([k, v]) => [k, String(v)])) }); m.destroy(); }); r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', no); });
async function ask(url, get) {
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (u.protocol !== 'https:' || priv(u.hostname)) return 'leads to an address that is not public';
    let r; try { r = await get(u, { headers: { Range: 'bytes=0-0' } }); } catch (e) { if (e?.code === 'EPRIVATE') return 'leads to an address that is not public'; throw e; }
    const to = r.headers.get('location'); if (r.status >= 300 && r.status < 400 && to) { u = new URL(to, u); continue; }
    if (r.status === 416) return 'seems to be empty'; if (r.status >= 400) return `answers with error ${r.status}`; if (/^text\/html/i.test(r.headers.get('content-type') ?? '')) return 'is a web page, not a file'; return '';
  }
  return 'keeps sending visitors on to other addresses';
}
export async function checkFiles(doc, get = get1) {
  const uses = new Map(); for (const e of Object.values(doc.entities)) for (const c of e.components) for (const k of ['src', 'navMeshSrc']) { const v = c.props?.[k]; if (typeof v === 'string' && /^https:/.test(v)) uses.set(v, [...new Set([...(uses.get(v) ?? []), e.name ?? 'the scene'])]); }
  const all = [...uses], bad = [], list = all.slice(0, 200); let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < list.length) { const [url, names] = list[next++]; let why; try { why = await ask(url, get); } catch { why = 'could not be reached'; } if (why) bad.push(`The file of ${names.slice(0, 5).join(', ')} ${why}.`); } }));
  return { bad, asked: list.length, skipped: all.length - list.length };
}
