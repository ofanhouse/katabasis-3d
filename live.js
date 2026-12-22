/*
 * 지옥 하강 산책 · 실시간 연결 (Supabase)
 * - 익명 로그인: 회원가입 없이 브라우저마다 하나의 익명 계정이 생깁니다. 같은 브라우저의 여러 탭은 한 사람으로 셉니다.
 * - 접속 인원: kb2:lobby 채널의 presence (사람마다 한 칸)
 * - 탐험 중 위치: 방마다 kb2:walk:<방> 채널로 숫자만 주고받습니다
 * - 쉼터: kb2:shelter 채널. presence 에는 닉네임·외형·상태(공개에 동의한 책 제목만), broadcast 로 위치와 응원
 * - 대나무숲: bamboo_feed(읽기 전용 보기), bamboo_posts / bamboo_candles / bamboo_reports 표 (sql/schema.sql)
 * 개인 답변, 밑줄, 비공개 책 제목은 어디에도 보내지 않습니다. 관리자 비밀 키는 이 파일에 넣지 마세요.
 */
(function () {
'use strict';
const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : null;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').slice(0, n) : '';
function cleanWalk(p) {
  if (!p || typeof p !== 'object') return null;
  const r = num(p.r, 0, 9), x = num(p.x, -60, 60), z = num(p.z, -80, 60), f = num(p.f, -99, 99); if (r == null || x == null || z == null || f == null) return null;
  return { r: Math.round(r), x, z, f, w: num(p.w, 0, 1e6) || 0, u: num(p.u, 0, 99) || 0 };
}
const CFGK = ['hair', 'robe', 'head', 'eyes', 'mouth', 'item', 'back'];
function cleanMeta(m) {
  if (!m || typeof m !== 'object') return null;
  const cfg = {}; if (m.cfg && typeof m.cfg === 'object') CFGK.forEach(k => { const v = str(m.cfg[k], 16); if (v) cfg[k] = v; });
  return { name: str(m.name, 12) || '이름 없는 마법사', cfg, st: ['walk', 'sit', 'read', 'fire'].includes(m.st) ? m.st : 'walk', seat: str(m.seat, 6), book: str(m.book, 40), since: num(m.since, 0, 9e12) || 0, place: str(m.place, 10) };
}
const SB_SRC = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js';
const LOCAL_ID = 'katabasis:visitor-id';

window.KatabasisLive = function (onChange) {
  const L = { on: false, ready: false, uid: '', anon: false, demo: true, err: '', area: 'idle', all: new Map() };
  const changed = () => { try { onChange && onChange(); } catch (e) { } };
  let c = null, lobby = null, walkCh = null, walkRoom = -1, walkReady = false, shCh = null, shReady = false, lastSend = 0, lastKey = '';
  const people = new Map(), pos = new Map(), cheerFns = [];
  let lobbyCount = 0, myMeta = null;

  /* ── 탐험: 같은 방에 있는 사람들의 위치 ── */
  L.here = r => [...L.all].filter(e => e[1].r === r).map(e => Object.assign({ id: e[0] }, e[1]));
  L.walk = function (s) {
    if (!c || !L.uid) return; const now = Date.now(), k = JSON.stringify(s);
    if (k === lastKey ? now - lastSend < 5000 : now - lastSend < 250) return; lastKey = k; lastSend = now;
    if (s.r !== walkRoom) joinWalk(s.r);
    if (walkReady) walkCh.send({ type: 'broadcast', event: 'w', payload: Object.assign({ i: L.uid }, s) }); else lastSend = 0;
  };
  function joinWalk(r) {
    if (walkCh) { if (walkReady) walkCh.send({ type: 'broadcast', event: 'w', payload: { i: L.uid, bye: 1 } }); c.removeChannel(walkCh); }
    walkReady = false; walkRoom = r; L.all.clear(); changed(); if (r < 0) { walkCh = null; return; }
    const ch = walkCh = c.channel(`kb2:walk:${r}`, { config: { broadcast: { self: false, ack: false } } });
    const heard = new Map();
    ch.on('broadcast', { event: 'w' }, m => {
      const p = m && m.payload; if (ch !== walkCh || !p || typeof p.i !== 'string' || p.i.length > 40 || p.i === L.uid) return;
      if (p.bye) { L.all.delete(p.i); changed(); return; }
      const q = cleanWalk(p); if (!q || q.r !== walkRoom || (!L.all.has(p.i) && L.all.size > 60)) return; heard.set(p.i, Date.now()); if (!L.all.has(p.i)) lastSend = 0; L.all.set(p.i, q); changed();
    }).subscribe(st => { if (ch !== walkCh) return; walkReady = st === 'SUBSCRIBED'; lastSend = 0; });
    ch._heard = heard;
  }
  setInterval(() => { if (!walkCh || !walkCh._heard) return; const t = Date.now(); let n = 0; walkCh._heard.forEach((v, k) => { if (t - v > 13000) { walkCh._heard.delete(k); L.all.delete(k); n++; } }); if (n) changed(); }, 3000);

  /* ── 어디에 있는지: 'walk' | 'shelter' | 'idle' ── */
  L.setArea = function (a) {
    if (L.area === a) return; L.area = a;
    if (a !== 'walk' && walkCh) joinWalk(-1);
    if (a === 'shelter') joinShelter(); else leaveShelter();
    if (lobby && L.ready) lobby.track({ a }).catch(() => { });
  };
  L.count = () => L.on ? Math.max(1, lobbyCount) : 0;

  /* ── 쉼터 ── */
  function joinShelter() {
    if (!c || shCh) return;
    const ch = shCh = c.channel('kb2:shelter', { config: { broadcast: { self: false, ack: false }, presence: { key: L.uid } } });
    const sync = () => {
      if (ch !== shCh) return; const st = ch.presenceState(); people.clear();
      for (const k of Object.keys(st)) { if (k === L.uid) continue; const m = cleanMeta((st[k] || [])[0]); if (m) people.set(k, m); }
      for (const k of [...pos.keys()]) if (!people.has(k)) pos.delete(k); changed();
    };
    ch.on('presence', { event: 'sync' }, sync)
      .on('broadcast', { event: 'p' }, m => { const p = m && m.payload; if (!p || typeof p.i !== 'string' || p.i === L.uid || !people.has(p.i)) return; const x = num(p.x, -30, 30), z = num(p.z, -30, 30), f = num(p.f, -99, 99); if (x == null || z == null || f == null) return; pos.set(p.i, { x, z, f, t: Date.now() }); changed(); })
      .on('broadcast', { event: 'c' }, m => { const p = m && m.payload; if (!p || p.to !== L.uid || typeof p.from !== 'string' || !people.has(p.from)) return; const k = str(p.k, 10); cheerFns.forEach(f => { try { f(p.from, k); } catch (e) { } }); })
      .on('broadcast', { event: 'wave' }, m => { const p = m && m.payload; if (!p || typeof p.i !== 'string' || !people.has(p.i)) return; cheerFns.forEach(f => { try { f(p.i, '__wave', true); } catch (e) { } }); })
      .subscribe(async st => { if (ch !== shCh) return; shReady = st === 'SUBSCRIBED'; if (shReady && myMeta) { try { await ch.track(myMeta); } catch (e) { } } changed(); });
  }
  function leaveShelter() { if (shCh) { try { shCh.untrack(); } catch (e) { } c.removeChannel(shCh); } shCh = null; shReady = false; people.clear(); pos.clear(); changed(); }
  let metaT = 0;
  L.meta = function (m) { myMeta = m; if (!shCh || !shReady) return; clearTimeout(metaT); metaT = setTimeout(() => { shCh.track(myMeta).catch(() => { }); }, 300); };
  let lastPos = 0, lastPosK = '';
  L.shelterPos = function (x, z, f) { if (!shReady) return; const now = Date.now(), k = [x, z, f].map(v => Math.round(v * 20)).join(','); if (k === lastPosK ? now - lastPos < 4000 : now - lastPos < 250) return; lastPos = now; lastPosK = k; shCh.send({ type: 'broadcast', event: 'p', payload: { i: L.uid, x, z, f } }); };
  L.people = () => [...people].map(([id, m]) => Object.assign({ id }, m, pos.get(id) || {}));
  L.person = id => people.get(id);
  const cool = new Map();
  L.cheer = function (to, k) { if (!shReady || !people.has(to)) return 'off'; const key = to + k, t = cool.get(key) || 0; if (Date.now() - t < 20000) return 'wait'; cool.set(key, Date.now()); shCh.send({ type: 'broadcast', event: 'c', payload: { from: L.uid, to, k } }); return 'ok'; };
  L.wave = function () { if (shReady) shCh.send({ type: 'broadcast', event: 'wave', payload: { i: L.uid } }); };
  L.onCheer = f => cheerFns.push(f);

  /* ── 대나무숲 ── */
  const need = () => { if (!c || !L.anon) throw new Error('offline'); };
  L.posts = async function (sort) {
    need(); let q = c.from('bamboo_feed').select('id,alias,cat,body,candles,created_at,mine,lit').limit(80);
    q = sort === 'top' ? q.order('candles', { ascending: false }).order('created_at', { ascending: false }) : q.order('created_at', { ascending: false });
    const { data, error } = await q; if (error) throw error; return data || [];
  };
  L.write = async function (cat, body, alias) { need(); const { error } = await c.from('bamboo_posts').insert({ cat, body: String(body).slice(0, 150), alias }); if (error) throw error; };
  L.candle = async function (id) { need(); const { error } = await c.from('bamboo_candles').insert({ post_id: id }); if (error && error.code !== '23505') throw error; };
  L.report = async function (id) { need(); const { error } = await c.from('bamboo_reports').insert({ post_id: id }); if (error && error.code !== '23505') throw error; };
  L.remove = async function (id) { need(); const { error } = await c.rpc('delete_my_post', { pid: id }); if (error) throw error; };

  /* ── 연결 ── */
  function localId() { try { let v = localStorage.getItem(LOCAL_ID); if (!v) { v = 'v-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); localStorage.setItem(LOCAL_ID, v); } return v; } catch (e) { return 'v-' + Math.random().toString(36).slice(2); } }
  (async () => {
    const cfg = window.KATABASIS_LIVE || {};
    if (!/^https:\/\//.test(cfg.url || '') || !cfg.key) { L.err = 'no-config'; changed(); return; }
    try {
      const lib = await new Promise((res, rej) => { if (window.supabase) return res(window.supabase); const s = document.createElement('script'); s.src = SB_SRC; s.onerror = rej; s.onload = () => res(window.supabase); document.head.appendChild(s); });
      c = lib.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'katabasis-auth' }, realtime: { params: { eventsPerSecond: 8 } } });
      try {
        let { data } = await c.auth.getSession(); let user = data && data.session && data.session.user;
        if (!user) { const r = await c.auth.signInAnonymously(); if (r.error) throw r.error; user = r.data && r.data.user; }
        if (user) { L.uid = user.id; L.anon = true; }
      } catch (e) { L.err = 'anon-off'; }
      if (!L.uid) L.uid = localId();
      lobby = c.channel('kb2:lobby', { config: { presence: { key: L.uid } } });
      lobby.on('presence', { event: 'sync' }, () => { lobbyCount = Object.keys(lobby.presenceState()).length; changed(); })
        .subscribe(async st => { L.on = L.ready = st === 'SUBSCRIBED'; L.demo = !L.on; if (L.on) { try { await lobby.track({ a: L.area }); } catch (e) { } if (L.area === 'shelter' && !shCh) joinShelter(); } changed(); });
      addEventListener('pagehide', () => { try { if (walkReady) walkCh.send({ type: 'broadcast', event: 'w', payload: { i: L.uid, bye: 1 } }); lobby.untrack(); shCh && shCh.untrack(); } catch (e) { } });
      document.addEventListener('visibilitychange', () => { if (!lobby || !L.ready) return; if (document.hidden) { /* 숨겨진 탭도 머무르는 사람: 연결은 유지 */ } });
    } catch (e) { L.err = 'load'; L.demo = true; }
    changed();
  })();
  return L;
};
})();
