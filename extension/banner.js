// The sign in the page that says Claude is connected. It shares nothing with the page and can only disconnect.
(() => {
  if (globalThis.mudLinkBanner) return; globalThis.mudLinkBanner = true; let box, line, again;
  const gone = () => { clearTimeout(again); box?.remove(); box = null; try { line?.disconnect(); } catch { /* closed */ } line = null; };
  const hold = () => { if (!box) return; if (!chrome.runtime?.id) return gone(); try { line = chrome.runtime.connect({ name: 'banner' }); line.onDisconnect.addListener(() => { void chrome.runtime?.lastError; line = null; again = setTimeout(hold, 1000); }); } catch { gone(); } };
  function draw({ on, name }) {
    if (!box) { box = document.createElement('mud-editor-link'); box.style.cssText = 'all:initial;position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647'; const root = box.attachShadow({ mode: 'closed' }), pill = document.createElement('div'), dot = document.createElement('span'), text = document.createElement('span'), b = document.createElement('button'); pill.setAttribute('role', 'status'); pill.style.cssText = 'display:flex;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-radius:99px;background:#111827;color:#f9fafb;font:13px/1.3 system-ui,sans-serif;box-shadow:0 2px 12px #0006'; dot.style.cssText = 'width:8px;height:8px;border-radius:50%'; b.textContent = 'Disconnect'; b.style.cssText = 'all:unset;cursor:pointer;padding:4px 11px;border-radius:99px;background:#374151;color:#f9fafb'; b.onclick = e => { if (e.isTrusted) chrome.runtime.sendMessage({ do: 'disconnect' }); }; pill.append(dot, text, b); root.append(pill); document.documentElement.append(box); box.say = (o, n) => { dot.style.background = o ? '#4ade80' : '#fbbf24'; text.textContent = o ? `Claude can see and change this world (${n})` : 'Claude is not answering. Trying again...'; }; hold(); }
    box.say(on, name);
  }
  chrome.runtime.onMessage.addListener(m => { if ('banner' in m) { if (m.banner) draw(m.banner); else gone(); } });
})();
