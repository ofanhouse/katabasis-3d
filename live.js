/*
 * 지금 함께 걷는 사람들. 위치·방향·인사·밑줄 개수만 주고받고, 이름이나 글은 보내지 않습니다.
 * Claude 링크에서는 room 기능을, 자체 주소에서는 Supabase Realtime(live.config.js)을 씁니다. 둘 다 없으면 조용히 혼자 걷습니다.
 */
(function () {
'use strict';
const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : null;
/* 남이 보낸 값은 숫자만, 정해진 범위 안에서만 받는다 */
function clean(p) {
  if (!p || typeof p !== 'object') return null;
  const r = num(p.r, 0, 9), x = num(p.x, -60, 60), z = num(p.z, -80, 60), f = num(p.f, -99, 99); if (r == null || x == null || z == null || f == null) return null;
  return { r: Math.round(r), x, z, f, w: num(p.w, 0, 1e6) || 0, u: num(p.u, 0, 99) || 0 };
}
window.KatabasisLive = function (onChange) {
  const L = { on: false, all: new Map(), mine: null }; let send = null, last = '', lastT = 0;
  const here = r => [...L.all].filter(e => e[1].r === r).map(e => Object.assign({ id: e[0] }, e[1]));
  const changed = () => onChange && onChange();
  /* 움직일 때만, 1초에 네 번까지 */
  L.set = function (s) {
    if (!send) return; const now = Date.now(), k = JSON.stringify(s); if (k === last ? now - lastT < 5000 : now - lastT < 250) return; last = k; lastT = now; L.mine = s; send(s);
  };
  L.here = here; L.count = () => L.all.size;

  async function viaClaude() {
    const room = await window.claude.use('room'); if (!room) return false;
    room.onPeers(ch => { L.all.clear(); for (const p of ch.peers) { if (p.sameTab || p.kind !== 'viewer') continue; const q = clean(p.presence && p.presence.walk); if (q) L.all.set(String(p.peer), q); } changed(); }, () => { L.on = false; send = null; L.all.clear(); changed(); });
    room.onConnection(c => { L.on = c; changed(); }, () => { });
    send = s => { room.presence({ walk: s }).catch(() => { }); }; return true;
  }
  function viaSupabase(cfg) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'; s.onerror = rej; s.onload = () => res(window.supabase); document.head.appendChild(s);
    }).then(lib => {
      const me = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), c = lib.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 5 } } }), heard = new Map();
      /* 사람이 몰려도 가볍도록, 들어올 때 여덟 무리 중 하나에 나뉘어 들어가고 방마다 채널이 다르다 */
      const herd = Math.floor(Math.random() * (cfg.herds || 1)); let ch = null, room = -1, ready = false;
      const join = r => {
        if (ch) c.removeChannel(ch); ready = false; room = r; heard.clear(); L.all.clear(); changed();
        const mine = ch = c.channel(`katabasis:${herd}:${r}`, { config: { broadcast: { self: false, ack: false } } });
        mine.on('broadcast', { event: 'w' }, m => {
          const p = m && m.payload; if (mine !== ch || !p || typeof p.i !== 'string' || p.i.length > 40) return;
          if (p.bye) { heard.delete(p.i); L.all.delete(p.i); changed(); return; }
          const q = clean(p); if (!q || q.r !== room || (!heard.has(p.i) && heard.size > 60)) return; const fresh = !heard.has(p.i); heard.set(p.i, Date.now()); L.all.set(p.i, q); if (fresh) lastT = 0; changed();
        }).subscribe(st => { if (mine !== ch) return; ready = st === 'SUBSCRIBED'; L.on = ready; lastT = 0; changed(); });
      };
      send = s => { if (s.r !== room) { if (ready) ch.send({ type: 'broadcast', event: 'w', payload: { i: me, bye: 1 } }); join(s.r); } if (ready) ch.send({ type: 'broadcast', event: 'w', payload: Object.assign({ i: me }, s) }); else lastT = 0; };
      addEventListener('pagehide', () => { if (ready) ch.send({ type: 'broadcast', event: 'w', payload: { i: me, bye: 1 } }); });
      setInterval(() => { const t = Date.now(); let n = 0; heard.forEach((v, k) => { if (t - v > 13000) { heard.delete(k); L.all.delete(k); n++; } }); if (n) changed(); }, 3000);
      return true;
    });
  }
  (async () => { try { const cfg = window.KATABASIS_LIVE || {}; if (window.claude && window.claude.use) await viaClaude(); else if (/^https:\/\//.test(cfg.url || '') && cfg.key) await viaSupabase(cfg); } catch (e) { } })();
  return L;
};
})();
