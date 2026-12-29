// Rooms. Every page shares one small object ("presence") with everyone in its room.
// Two carriers with the same shape: the Claude artifact room, or our own server.js.
{
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
let cid = store.get('cid'); if (!cid) store.set('cid', cid = Math.random().toString(36).slice(2, 12));

async function viaClaude(code, onPeers, onDown) {
  const room = await window.claude.use('room');
  if (!room) throw Error('unavailable');
  const r = await room.join('auction-' + code.toLowerCase());
  const fail = () => onDown('The connection to the room was lost.');
  r.onPeers(c => onPeers(c.peers.map(p => ({ peer: p.peer, me: p.sameTab, ...p.presence }))), fail);
  return { set: o => r.presence(o).catch(() => {}), leave: () => r.leave().catch(() => {}) };
}
function viaServer(code, onPeers, onDown) {
  return new Promise((ok, no) => {
    const me = cid + '-' + Math.random().toString(36).slice(2, 6), q = '?room=' + code.toLowerCase() + '&peer=' + me;
    const all = new Map(); let mine = {}, busy = false, dirty = false, open = false;
    const es = new EventSource('/api/events' + q);
    const tell = () => onPeers([...all].map(([peer, p]) => ({ peer, me: peer === me, ...p })));
    async function flush() { // one request in flight, always the newest state
      if (busy) return; busy = true;
      while (dirty) { dirty = false; try { await fetch('/api/presence' + q, { method: 'POST', body: JSON.stringify(mine) }); } catch { /* resent on reconnect */ } }
      busy = false;
    }
    es.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.all) {
        all.clear(); for (const p of m.all) all.set(p.peer, p.presence);
        if (open) { dirty = true; flush(); } else { open = true; ok({ set(o) { mine = { ...mine, ...o }; dirty = true; flush(); }, leave() { es.close(); } }); }
      } else if (m.left) all.delete(m.left); else all.set(m.peer, m.presence);
      tell();
    };
    es.onerror = () => { if (!open) { es.close(); no(Error('unavailable')); } else if (es.readyState === 2) onDown('The connection to the room was lost.'); };
  });
}
globalThis.Net = {
  cid, store,
  join: (code, onPeers, onDown) => (window.claude?.use ? viaClaude : viaServer)(code, onPeers, onDown),
};
}
