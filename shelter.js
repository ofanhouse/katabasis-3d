/*
 * 지옥 하강 산책 · 지옥의 마지막 쉼터
 * 쉼터 화면(자리, 인사와 응원, 지도 이동), 독서 모드(소리·타이머·밝기·저전력), 독서 기록증, 누적 보상, 지옥의 대나무숲.
 * 글은 zones.js 의 shelter / reading / bamboo / rewards 에 있습니다.
 *
 * [소리] 기본은 브라우저에서 직접 합성하는 소리라 저작권 문제가 없습니다.
 *        확보한 음원으로 바꾸려면 zones.js 의 reading.sounds[].src 에 'sounds/fire.mp3' 처럼 경로를 넣으세요.
 *        (상업적 이용이 허락된 음원만. 파일은 sounds/ 폴더에 둡니다)
 */
(function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const two = n => (n < 10 ? '0' : '') + n;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wait = ms => new Promise(r => setTimeout(r, ms));
const SERIF = '"Noto Serif KR","Nanum Myeongjo","AppleMyungjo",serif';

/* ─────────── 독서용 소리: 합성 ─────────── */
function Ambience() {
  const A = { ac: null, out: null, nodes: [], timers: [], audio: null, kind: '', vol: .6, muted: false, ducked: false };
  const AC = window.AudioContext || window.webkitAudioContext;
  function ensure() { if (!AC) return false; if (!A.ac) { A.ac = new AC(); A.out = A.ac.createGain(); A.out.gain.value = 0; A.out.connect(A.ac.destination); } A.ac.resume(); return true; }
  function buf(type) {
    const ac = A.ac, len = ac.sampleRate * 4, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (type === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.4; } else if (type === 'pink') { b0 = .997 * b0 + w * .029591; b1 = .985 * b1 + w * .032534; b2 = .95 * b2 + w * .048056; d[i] = (b0 + b1 + b2 + w * .05) * .9; } else d[i] = w; }
    return b;
  }
  const cache = {};
  function src(type) { const s = A.ac.createBufferSource(); s.buffer = cache[type] || (cache[type] = buf(type)); s.loop = true; s.start(0, Math.random() * 3); A.nodes.push(s); return s; }
  function chain(from, ...ns) { let p = from; for (const n of ns) { p.connect(n); p = n; } p.connect(A.out); A.nodes.push(...ns); return p; }
  const filt = (type, f, q = .7) => { const n = A.ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = v => { const g = A.ac.createGain(); g.gain.value = v; return g; };
  function lfo(param, f, depth) { const o = A.ac.createOscillator(), g = A.ac.createGain(); o.frequency.value = f; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); A.nodes.push(o, g); }
  function every(min, max, f) { const run = () => { if (!A.kind) return; f(); A.timers.push(setTimeout(run, min + Math.random() * (max - min))); }; A.timers.push(setTimeout(run, min * Math.random())); }
  function burst(type, f, q, amp, dur, sweep) {
    const ac = A.ac, t = ac.currentTime + .01, s = ac.createBufferSource(); s.buffer = cache[type] || (cache[type] = buf(type));
    const bp = filt('bandpass', f, q), g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + Math.min(.02, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    if (sweep) bp.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    s.connect(bp); bp.connect(g); g.connect(A.out); s.start(t, Math.random() * 3, dur + .05);
  }
  function tone(f, amp, dur) { const ac = A.ac, t = ac.currentTime + .01, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + dur + .05); }
  const BUILD = {
    fire() { chain(src('brown'), filt('lowpass', 380), gain(.55)); const n = chain(src('pink'), filt('bandpass', 900, .6), gain(.05)); void n; every(40, 260, () => burst('white', 2200 + Math.random() * 3200, 1.4, .05 + Math.random() * .18, .02 + Math.random() * .05)); every(900, 3200, () => burst('white', 300 + Math.random() * 300, 1, .25, .09)); },
    rain() { chain(src('white'), filt('highpass', 900), filt('lowpass', 7000), gain(.16)); chain(src('brown'), filt('lowpass', 260), gain(.3)); every(30, 160, () => burst('white', 3000 + Math.random() * 4000, 3, .03 + Math.random() * .06, .015 + Math.random() * .02)); every(180, 900, () => tone(1800 + Math.random() * 2400, .012, .05)); },
    library() { chain(src('pink'), filt('lowpass', 800), gain(.06)); every(6000, 14000, () => { burst('white', 700, .6, .16, .55, 3200); setTimeout(() => burst('white', 2400, .8, .06, .25), 380); }); every(2600, 7000, () => { const n = 3 + Math.floor(Math.random() * 6); for (let i = 0; i < n; i++) setTimeout(() => burst('white', 3600 + Math.random() * 900, 4, .05, .05), i * (60 + Math.random() * 50)); }); },
    river() { const lp = filt('lowpass', 650); chain(src('brown'), lp, gain(.5)); lfo(lp.frequency, .09, 180); const bp = filt('bandpass', 1300, .7), g = gain(.06); chain(src('white'), bp, g); lfo(bp.frequency, .13, 500); lfo(g.gain, .21, .03); every(500, 2400, () => burst('white', 900 + Math.random() * 1200, 5, .05, .18, 1600 + Math.random() * 900)); },
    bamboo() { const bp = filt('bandpass', 520, .8), g = gain(.22); chain(src('pink'), bp, g); lfo(bp.frequency, .07, 260); lfo(g.gain, .11, .12); const hp = filt('highpass', 3200), g2 = gain(.04); chain(src('white'), hp, g2); lfo(g2.gain, .17, .03); every(7000, 18000, () => { tone(520, .09, .16); setTimeout(() => tone(780, .05, .12), 30); }); },
    silent() { }
  };
  A.play = function (kind, file) {
    A.stop(); A.kind = kind;
    if (file) { try { const a = A.audio = new Audio(file); a.loop = true; a.volume = A.muted ? 0 : A.vol; a.play().catch(() => { }); return; } catch (e) { } }
    if (!ensure()) return; (BUILD[kind] || BUILD.silent)(); A.level();
  };
  A.stop = function () { A.kind = ''; A.timers.forEach(clearTimeout); A.timers = []; A.nodes.forEach(n => { try { n.stop && n.stop(); } catch (e) { } try { n.disconnect(); } catch (e) { } }); A.nodes = []; if (A.audio) { A.audio.pause(); A.audio = null; } if (A.out) A.out.gain.setTargetAtTime(0, A.ac.currentTime, .2); };
  A.level = function () { const v = A.muted ? 0 : A.vol * (A.ducked ? .25 : 1); if (A.audio) A.audio.volume = clamp(v, 0, 1); if (A.out) A.out.gain.setTargetAtTime(v * .9, A.ac.currentTime, .6); };
  A.chime = function () { if (!ensure()) return; const ac = A.ac, t = ac.currentTime + .05; for (const [f, a, d] of [[523.25, .09, 3], [783.99, .05, 2.4], [1046.5, .03, 1.6]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + .1); } };
  return A;
}

window.KatabasisShelter = function (o) {
  const { DATA, world, live, collect, Profile, dresser } = o, doc = document, $ = id => doc.getElementById(id), root = doc.documentElement;
  const SH = DATA.shelter, RD = DATA.reading, BB = DATA.bamboo, RW = DATA.rewards || [];
  const amb = Ambience();
  const toast = (m, ms) => collect.toast(m, ms);
  const placeName = k => (SH.places.find(p => p.k === k) || {}).n || '';

  /* ── 화면 요소 ── */
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
<div class="shud" id="shud" hidden>
  <p class="scount" id="scount" role="status"></p>
  <div class="sintro" id="sintro"><h2>${esc(SH.title)}</h2>${SH.lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>
  <p class="splace" id="splace"></p>
  <div class="sact" id="sact"></div>
</div>
<div class="note" id="note" role="status" aria-live="polite"></div>
<div class="cheer" id="cheer" role="dialog" aria-labelledby="cheern" hidden><p class="chn" id="cheern"></p><div class="chb">${SH.cheers.map(c => `<button type="button" class="chip" data-ck="${c.k}">${esc(c.b)}</button>`).join('')}</div><button type="button" class="txt" id="cheerx">닫기</button></div>
<section class="ov rsetup" id="rsetup" role="dialog" aria-modal="true" aria-labelledby="rsq1">
  <div class="rsbox">
    <h2 id="rsq1">${esc(RD.askBook)}</h2>
    <input id="rsbook" maxlength="40" placeholder="${esc(RD.bookPh)}" autocomplete="off" aria-label="${esc(RD.bookPh)} (선택)">
    <label class="rspub"><input type="checkbox" id="rspub"> <span>${esc(RD.bookPublic)}</span></label>
    <h3>${esc(RD.askTime)}</h3>
    <div class="dchips" id="rstime" role="radiogroup">${RD.times.map(([m, l]) => `<button type="button" class="chip" data-m="${m}" role="radio">${esc(l)}</button>`).join('')}</div>
    <h3>${esc(RD.askSound)}</h3>
    <div class="rssnd" id="rssnd" role="radiogroup">${RD.sounds.map(s => `<button type="button" class="chip" data-s="${s.k}" role="radio"><b>${esc(s.n)}</b><span>${esc(s.d)}</span></button>`).join('')}</div>
    <div class="rsgo"><button type="button" class="btn go" id="rsstart">${esc(RD.start)}</button><button type="button" class="txt" id="rscancel">그냥 앉아 쉬기</button></div>
  </div>
</section>
<div class="dim" id="dim" aria-hidden="true"></div>
<div class="rhud" id="rhud" hidden>
  <div class="rtop"><p class="rtime" id="rtime">00:00</p><p class="rbook" id="rbook"></p><p class="rbadge" id="rbadge" hidden></p></div>
  <button type="button" class="rmore" id="rmore" aria-expanded="false">독서 설정</button>
  <div class="rctl" id="rctl">
    <button type="button" class="btn" id="rpause">일시정지</button>
    <label class="rsel">소리 <select id="rsound">${RD.sounds.map(s => `<option value="${s.k}">${esc(s.n)}</option>`).join('')}</select></label>
    <label class="rrng">볼륨 <input type="range" id="rvol" min="0" max="100" value="60"></label>
    <button type="button" class="chip" id="rmute" aria-pressed="false">음소거</button>
    <label class="rrng">밝기 <input type="range" id="rbri" min="30" max="100" value="100"></label>
    <button type="button" class="chip" id="rlow" aria-pressed="false">저전력 모드</button>
    <button type="button" class="btn ghost" id="rend">독서 마치기</button>
  </div>
</div>
<div class="rdone" id="rdone" role="dialog" aria-labelledby="rdonet" hidden><p id="rdonet">약속한 시간이 다 되었어요.</p><div><button type="button" class="btn" id="rmore15">15분 더 읽기</button><button type="button" class="btn ghost" id="rfin">독서 마치기</button></div></div>
<section class="ov rcert" id="rcert" aria-label="독서 기록증">
  <div class="rcin">
    <div class="rcard"><img id="rcimg" alt="독서 기록증" width="1080" height="1920"><p class="rwait" id="rcwait">독서 기록증을 만드는 중…</p></div>
    <div class="racts"><button type="button" class="btn" id="rcsave">독서 기록 저장하기</button><button type="button" class="btn" id="rcshare">친구에게 공유하기</button><button type="button" class="btn ghost" id="rcmore">계속 책 읽기</button><button type="button" class="btn ghost" id="rcback">쉼터로 돌아가기</button></div>
  </div>
</section>
<section class="ov rwd" id="rwd" role="dialog" aria-modal="true" aria-labelledby="rwdt"><div class="rwdbox"><p class="rwdk">새로운 칭호</p><h2 id="rwdt"></h2><p id="rwdi"></p><div class="rwda"><button type="button" class="btn go" id="rwdeq">새로운 아이템 장착하기</button><button type="button" class="txt" id="rwdx">나중에 하기</button></div></div></section>
<section class="ov bamboo" id="bamboo" role="dialog" aria-modal="true" aria-labelledby="bbt">
  <div class="apaper bbp">
    <button class="ax" type="button" id="bbx">닫기</button>
    <header class="ahead"><h2 id="bbt">${esc(BB.title)}</h2>${BB.lines.map(l => `<p class="as">${esc(l)}</p>`).join('')}</header>
    <p class="bbdemo" id="bbdemo" hidden></p>
    <div class="bbtabs"><button type="button" class="chip" data-bv="write">${esc(BB.write)}</button><button type="button" class="chip" data-bv="read">${esc(BB.read)}</button></div>
    <div id="bbwrite" hidden>
      <div class="dchips" id="bbcats" role="radiogroup" aria-label="이야기의 자리">${BB.cats.map(c => `<button type="button" class="chip" data-cat="${c.k}" role="radio"><b>${esc(c.n)}</b><span>${esc(c.p)}</span></button>`).join('')}</div>
      <textarea id="bbtext" maxlength="150" rows="5" aria-label="나의 이야기"></textarea>
      <p class="bbcnt"><span id="bbn">0</span> / 150</p>
      <p class="bbal">이 글에 붙는 익명 이름: <b id="bbalias"></b> <button type="button" class="txt" id="bbre">다시 뽑기</button></p>
      <p class="bbrule">${esc(BB.rule)}</p>
      <button type="button" class="btn go" id="bbsend" disabled>대나무숲에 두고 가기</button>
    </div>
    <div id="bbread" hidden>
      <div class="bbsort"><button type="button" class="chip sel" data-sort="new">최신순</button><button type="button" class="chip" data-sort="top">공감순</button></div>
      <ol class="bblist" id="bblist"></ol>
    </div>
  </div>
</section>`;
  while (wrap.firstChild) doc.body.appendChild(wrap.firstChild);
  ['rsetup', 'rcert', 'rwd', 'bamboo'].forEach(id => $(id).setAttribute('aria-hidden', 'true'));
  const shud = $('shud'), sact = $('sact'), scount = $('scount'), sintro = $('sintro'), splace = $('splace'), note = $('note'), cheer = $('cheer');

  /* ── 상태 ── */
  const st = { on: false, ctx: '', ctxT: 0, peopleT: 0, introT: 0 };
  const R = { on: false, paused: false, acc: 0, last: 0, dur: 0, book: '', pub: false, sound: 'fire', cheers: 0, done: false, saveT: 0 };
  let low = false;

  /* 지난번에 독서 중에 창이 닫혔다면 그 시간까지 기록으로 남긴다 */
  (function recover() { const P = Profile.d, c = P.reading.current; if (c && c.sec > 0) { P.reading.total += c.sec; P.reading.sessions.push({ date: c.date || Date.now(), sec: c.sec, book: c.book || '', sound: c.sound || '', cheers: c.cheers || 0 }); } delete P.reading.current; checkRewards(true); Profile.save(); })();

  function statusOf(m) {
    if (m.st === 'read') { const mins = m.since ? Math.floor((Date.now() - m.since) / 60000) : 0; return m.book ? `《${m.book}》 읽는 중` : mins >= 1 ? `${mins}분째 독서 중` : '책 읽는 중'; }
    if (m.st === 'sit') return m.place === 'fire' ? '모닥불 쬐는 중' : m.place === 'river' ? '물가에 앉아 쉬는 중' : '앉아서 쉬는 중';
    return { fire: '모닥불 곁을 거니는 중', library: '서가를 둘러보는 중', bamboo: '대나무숲을 걷는 중', river: '레테 강가에서 쉬는 중', study: '서재를 구경하는 중' }[m.place] || '광장을 거니는 중';
  }
  function myMeta() {
    const seat = world.seated(), cfg = dresser ? dresser.cfg : {};
    return { name: dresser ? dresser.name() : '이름 없는 마법사', cfg: { hair: cfg.hair, robe: cfg.robe, head: cfg.head, eyes: cfg.eyes, mouth: cfg.mouth, item: cfg.item, back: cfg.back }, st: R.on ? 'read' : seat ? 'sit' : 'walk', seat: seat ? seat.id : '', book: R.on && R.pub ? R.book : '', since: R.on ? R.startAt : 0, place: world.place() || '' };
  }
  function meta() { if (st.on) live.meta(myMeta()); }

  /* ── 들어가기와 나가기 ── */
  function enter() {
    st.on = true; shud.hidden = false; sintro.classList.add('on'); st.introT = 6; st.ctx = '';
    meta(); onLive(); paintCtx(true);
  }
  function leave() { if (!st.on) return; if (R.on) endReading(false); st.on = false; shud.hidden = true; hideCheer(); world.stand(); world.readCam(false); }

  /* ── 접속 인원 ── */
  function onLive() {
    if (!st.on) return;
    if (live.on) { scount.textContent = SH.count.replace('{N}', live.count()); scount.classList.remove('demo'); }
    else { scount.textContent = SH.demo; scount.classList.add('demo'); }
    const n = live.people().length; world.npcs(n < 3);
  }

  /* ── 자리에 따라 바뀌는 버튼 ── */
  function ctxOf() {
    if (R.on) return 'reading';
    const seat = world.seated(); if (seat) return 'seated';
    const ns = world.nearSpot(); if (!ns) return 'none';
    return ns.k === 'seat' ? 'seat:' + ns.seat.id + ':' + ns.place : ns.k;
  }
  function paintCtx(force) {
    const k = ctxOf(); if (!force && k === st.ctx) return; st.ctx = k;
    let h = '';
    if (k === 'seated') h = `<button type="button" class="btn go" data-a="read">책 펼치기</button><button type="button" class="btn ghost" data-a="stand">일어나기</button>`;
    else if (k.startsWith('seat:')) h = `<button type="button" class="btn go" data-a="sitread">앉아서 책 읽기</button><button type="button" class="btn ghost" data-a="sit">${k.endsWith(':river') ? '물가에 앉아 쉬기' : '잠시 앉아 쉬기'}</button>`;
    else if (k === 'fire') h = `<button type="button" class="btn go" data-a="firesit">모닥불 곁에 앉기</button>`;
    else if (k === 'board') h = `<button type="button" class="btn go" data-a="board">대나무숲 게시판 열기</button>`;
    else if (k === 'study') h = `<button type="button" class="btn go" data-a="study">마법사의 서재 열기</button>`;
    else if (k === 'river') h = `<button type="button" class="btn go" data-a="cross">레테 강 건너기</button>`;
    if (k !== 'reading') h += `<button type="button" class="btn ghost hi" data-a="greet">인사하기</button>`;
    sact.innerHTML = h; meta();
  }
  sact.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, ns = world.nearSpot();
    if (a === 'greet') greet();
    else if (a === 'sit' && ns && ns.seat) { world.sit(ns.seat, false); paintCtx(true); }
    else if (a === 'sitread' && ns && ns.seat) { world.sit(ns.seat, true); paintCtx(true); openSetup(); }
    else if (a === 'firesit') { const s = freeSeat('fire'); if (s) { world.sit(s, false); paintCtx(true); } else toast('모닥불 곁 자리가 모두 찼어요'); }
    else if (a === 'read') { world.read(true); openSetup(); }
    else if (a === 'stand') { world.stand(); paintCtx(true); }
    else if (a === 'board') openBamboo();
    else if (a === 'study') o.book();
    else if (a === 'cross') o.ask();
  });
  function freeSeat(place) { const me = world.pos(); const list = world.seats().filter(s => s.place === place && !world.isTaken(s.id)); list.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); return list[0]; }
  function greet() { if (world.greet()) live.wave(); }
  function travel(k) { if (R.on) return; world.teleport(k); sintro.classList.remove('on'); st.introT = 0; splace.textContent = placeName(k); splace.classList.add('on'); clearTimeout(travel.t); travel.t = setTimeout(() => splace.classList.remove('on'), 2200); paintCtx(true); }

  /* ── 다른 여행자를 누르면: 인사와 응원 ── */
  let target = null;
  function person(id, x, y) {
    const m = live.person(id); if (!m) return; target = id;
    $('cheern').textContent = `${m.name} · ${statusOf(m)}`; cheer.hidden = false;
    const w = cheer.offsetWidth || 260, h = cheer.offsetHeight || 140;
    if (innerWidth < 600) { cheer.style.left = ''; cheer.style.top = ''; cheer.classList.add('sheet'); } else { cheer.classList.remove('sheet'); cheer.style.left = clamp(x - w / 2, 10, innerWidth - w - 10) + 'px'; cheer.style.top = clamp(y - h - 24, 60, innerHeight - h - 10) + 'px'; }
  }
  function hideCheer() { cheer.hidden = true; target = null; }
  $('cheerx').addEventListener('click', hideCheer);
  cheer.addEventListener('click', e => {
    const b = e.target.closest('[data-ck]'); if (!b || !target) return; const k = b.dataset.ck, c = SH.cheers.find(x => x.k === k), m = live.person(target);
    const r = live.cheer(target, k);
    toast(r === 'ok' ? `${m ? m.name : '여행자'}에게 ${({ candle: '촛불을 선물했어요', coffee: '커피를 건넸어요', hello: '인사했어요', cheer: '독서를 응원했어요' })[k]}` : r === 'wait' ? '조금 뒤에 다시 보낼 수 있어요' : '지금은 연결되어 있지 않아요');
    if (r === 'ok') { if (k === 'hello') greet(); hideCheer(); }
  });
  /* 받은 응원: 독서 중에는 작게 */
  let pendingN = 0;
  live.onCheer((from, k, isWave) => {
    if (isWave) { world.personWave(from); return; }
    const c = SH.cheers.find(x => x.k === k); if (!c) return;
    if (R.on) R.cheers++; else sessionCheers++;
    world.personWave(from); if (!world.seated()) world.greet();
    if (!Profile.d.notify) return;
    if (R.on) { pendingN++; $('rbadge').hidden = false; $('rbadge').textContent = `받은 응원 ${R.cheers}`; return; }
    showNote(c.m);
  });
  let sessionCheers = 0, noteT = 0;
  function showNote(m) { note.textContent = m; note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 3600); }

  /* ═════════════ 독서 ═════════════ */
  const rsetup = $('rsetup');
  let pick = { m: 30, s: 'fire' };
  function openSetup() {
    if (!world.seated()) return; const last = Profile.d.lastRead || {};
    $('rsbook').value = last.book || ''; $('rspub').checked = !!last.pub; pick = { m: last.m != null ? last.m : 30, s: last.s || 'fire' }; paintSetup();
    collect.openPanel(rsetup, null);
  }
  function paintSetup() {
    $('rstime').querySelectorAll('[data-m]').forEach(b => { const on = +b.dataset.m === pick.m; b.classList.toggle('sel', on); b.setAttribute('aria-checked', String(on)); });
    $('rssnd').querySelectorAll('[data-s]').forEach(b => { const on = b.dataset.s === pick.s; b.classList.toggle('sel', on); b.setAttribute('aria-checked', String(on)); });
  }
  $('rstime').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { pick.m = +b.dataset.m; paintSetup(); } });
  $('rssnd').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { pick.s = b.dataset.s; paintSetup(); } });
  $('rscancel').addEventListener('click', () => { collect.closePanel(rsetup); world.read(false); paintCtx(true); });
  $('rsstart').addEventListener('click', () => {
    const book = $('rsbook').value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40), pub = $('rspub').checked;
    Profile.d.lastRead = { book, pub, m: pick.m, s: pick.s }; Profile.save();
    collect.closePanel(rsetup); startReading(book, pub, pick.m, pick.s);
  });
  function startReading(book, pub, m, s) {
    Object.assign(R, { on: true, paused: false, acc: 0, last: Date.now(), startAt: Date.now(), dur: m, book, pub, sound: s, cheers: 0, done: false, saveT: 0 }); pendingN = 0;
    world.read(true); world.readCam(true); o.setMode('reading'); root.classList.add('reading');
    o.Sound.stop(); playSound(); o.setSnd(s !== 'silent');
    $('rsound').value = s; $('rbook').textContent = book ? `《${book}》` : ''; $('rbadge').hidden = true; $('rpause').textContent = '일시정지';
    $('rhud').hidden = false; shud.hidden = true; hideCheer(); paintTime(); meta();
  }
  function playSound() { const def = RD.sounds.find(x => x.k === R.sound) || {}; amb.play(R.sound, def.src || ''); amb.level(); }
  function elapsed() { return R.acc + (R.on && !R.paused ? (Date.now() - R.last) / 1000 : 0); }
  function paintTime() {
    const e = elapsed(), show = R.dur ? Math.max(0, R.dur * 60 - e) : e, mm = Math.floor(show / 60), ss = Math.floor(show % 60);
    $('rtime').textContent = `${R.dur ? '' : ''}${mm >= 60 ? Math.floor(mm / 60) + ':' + two(mm % 60) : two(mm)}:${two(ss)}`;
    $('rtime').setAttribute('aria-label', R.dur ? `남은 시간 ${mm}분 ${ss}초` : `읽은 시간 ${mm}분 ${ss}초`);
  }
  function pause(on) { if (!R.on || R.paused === on) return; if (on) { R.acc = elapsed(); R.paused = true; amb.ducked = true; } else { R.paused = false; R.last = Date.now(); amb.ducked = false; } amb.level(); $('rpause').textContent = R.paused ? '계속 읽기' : '일시정지'; }
  $('rpause').addEventListener('click', () => pause(!R.paused));
  $('rsound').addEventListener('change', e => { R.sound = e.target.value; playSound(); o.setSnd(R.sound !== 'silent' && !amb.muted); });
  $('rvol').addEventListener('input', e => { amb.vol = +e.target.value / 100; amb.level(); });
  $('rmute').addEventListener('click', e => { amb.muted = !amb.muted; e.currentTarget.setAttribute('aria-pressed', String(amb.muted)); amb.level(); o.setSnd(!amb.muted); });
  $('rbri').addEventListener('input', e => { $('dim').style.opacity = (1 - e.target.value / 100) * .85; });
  $('rlow').addEventListener('click', e => { low = !low; e.currentTarget.setAttribute('aria-pressed', String(low)); world.lowPower(low); });
  $('rmore').addEventListener('click', () => { const on = !$('rhud').classList.contains('open'); $('rhud').classList.toggle('open', on); $('rmore').setAttribute('aria-expanded', String(on)); });
  $('rend').addEventListener('click', () => endReading(true));
  $('rmore15').addEventListener('click', () => { $('rdone').hidden = true; R.dur = Math.ceil(elapsed() / 60) + 15; pause(false); });
  $('rfin').addEventListener('click', () => { $('rdone').hidden = true; endReading(true); });
  function stopReadingUI() {
    $('rhud').hidden = true; $('rhud').classList.remove('open'); $('rdone').hidden = true; root.classList.remove('reading'); $('dim').style.opacity = 0; $('rbri').value = 100;
    if (low) { low = false; $('rlow').setAttribute('aria-pressed', 'false'); world.lowPower(false); }
    amb.stop(); world.readCam(false); world.read(false); if (o.getMode() === 'reading') o.setMode('shelter'); if (st.on) shud.hidden = false; paintCtx(true);
  }
  /* 독서 마치기: 일시정지를 뺀 실제 시간만 기록 */
  let newRewards = [];
  function endReading(show) {
    if (!R.on) return; const sec = Math.round(elapsed()); R.on = false; R.paused = false;
    const P = Profile.d, sess = { date: Date.now(), sec, book: R.book, sound: R.sound, cheers: R.cheers };
    if (sec > 0) { P.reading.total += sec; P.reading.sessions.push(sess); }
    delete P.reading.current; newRewards = checkRewards(false); Profile.save(); stopReadingUI(); meta();
    if (show) showCert(sess);
  }
  function checkRewards(silent) {
    const P = Profile.d, mins = P.reading.total / 60, got = [];
    for (const r of RW) if (mins >= r.min && !P.rewards.includes(r.item)) { P.rewards.push(r.item); P.title = r.title; got.push(r); }
    if (!silent && got.length) return [got[got.length - 1]].map(r => Object.assign({}, r, { also: got.slice(0, -1) })); return [];
  }
  function tickReading() {
    if (!R.on) return; paintTime();
    if (R.dur && !R.paused && elapsed() >= R.dur * 60) { pause(true); amb.chime(); $('rdone').hidden = false; }
    if (Date.now() - R.saveT > 15000) { R.saveT = Date.now(); Profile.d.reading.current = { sec: Math.round(elapsed()), book: R.book, sound: R.sound, cheers: R.cheers, date: R.startAt }; Profile.save(); }
  }

  /* ── 독서 기록증 1080×1920 ── */
  const fmtMin = s => { const m = Math.round(s / 60); const h = Math.floor(m / 60); return h ? `${h}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };
  const fmtSec = s => s < 60 ? `${Math.round(s)}초` : fmtMin(s);
  async function makeReadingCard(sess) {
    const W = 1080, H = 1920, cv = doc.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const nm = dresser ? dresser.name() : '이름 없는 마법사', when = new Date(sess.date), snd = (RD.sounds.find(x => x.k === sess.sound) || {}).n || '';
    const rows = [['날짜', `${when.getFullYear()}. ${two(when.getMonth() + 1)}. ${two(when.getDate())}`], ['닉네임', nm]];
    if (sess.book) rows.push(['읽은 책', `《${sess.book}》`]);
    rows.push(['오늘 읽은 시간', fmtSec(sess.sec)], ['함께한 소리', snd], ['받은 응원', `${sess.cheers}번`], ['지옥에서 읽은 시간', fmtSec(Profile.d.reading.total)]);
    try { await Promise.race([doc.fonts.load(`500 40px "Noto Serif KR"`, rows.flat().join('') + RD.certTitle + RD.certFoot + '지옥의 마지막 쉼터 R. F. 쿠앙 《카타바시스》'), wait(2500)]); } catch (e) { }
    c.fillStyle = '#0b0908'; c.fillRect(0, 0, W, H);
    let pic = null; try { pic = world.snapshotRead(W, H); } catch (e) { pic = null; } if (pic) c.drawImage(pic, 0, 0);
    let g = c.createLinearGradient(0, 0, 0, H); for (const [p, a] of [[0, .82], [.2, .5], [.3, .06], [.52, .04], [.6, .62], [.66, .9], [1, .96]]) g.addColorStop(p, `rgba(12,9,7,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(214,180,106,.9)'; c.font = `500 30px ${SERIF}`; c.fillText('지옥의 마지막 쉼터 · 독서 기록증', W / 2, 300);
    c.fillStyle = '#f3ebda'; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 18; c.font = `500 54px ${SERIF}`; c.fillText(RD.certTitle, W / 2, 384); c.shadowBlur = 0;
    const L = 150, Rr = W - 150, rh = Math.min(60, 400 / rows.length), top = 1540 - rows.length * rh;
    c.strokeStyle = 'rgba(214,180,106,.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(L, top - 30); c.lineTo(Rr, top - 30); c.stroke();
    rows.forEach(([k, v], i) => { const y = top + 20 + i * rh; c.textAlign = 'left'; c.fillStyle = 'rgba(214,180,106,.9)'; c.font = `500 28px ${SERIF}`; c.fillText(k, L, y); c.textAlign = 'right'; c.fillStyle = '#f3ebda'; let fs = 32; c.font = `500 ${fs}px ${SERIF}`; while (c.measureText(v).width > Rr - L - 260 && fs > 20) { fs--; c.font = `500 ${fs}px ${SERIF}`; } c.fillText(v, Rr, y); });
    const fy = top + 20 + rows.length * rh + 14; c.beginPath(); c.moveTo(L, fy - 30); c.lineTo(Rr, fy - 30); c.stroke();
    c.textAlign = 'center'; c.fillStyle = 'rgba(243,235,218,.92)'; c.font = `400 30px ${SERIF}`; c.fillText(RD.certFoot, W / 2, fy + 40);
    c.fillStyle = 'rgba(232,223,205,.6)'; c.font = `400 24px ${SERIF}`; c.fillText('R. F. 쿠앙 장편소설 《카타바시스》', W / 2, fy + 86);
    return cv;
  }
  let cert = null, certSess = null;
  async function showCert(sess) {
    certSess = sess; cert = null; $('rcimg').removeAttribute('src'); $('rcwait').hidden = false; collect.openPanel($('rcert'), $('rcsave'));
    try { const cv = await makeReadingCard(sess), blob = await collect.toBlob(cv); cert = { blob, url: blob ? URL.createObjectURL(blob) : '', data: cv.toDataURL('image/png') }; $('rcimg').src = cert.data; $('rcwait').hidden = true; }
    catch (e) { $('rcwait').textContent = '기록증을 만들지 못했어요.'; }
  }
  function closeCert() { collect.closePanel($('rcert')); if (cert && cert.url) setTimeout(() => URL.revokeObjectURL(cert.url), 4000); if (newRewards.length) { const r = newRewards.shift(); showReward(r); } }
  $('rcsave').addEventListener('click', () => collect.saveImage(cert, 'katabasis-reading-record.png', '독서 기록증'));
  $('rcshare').addEventListener('click', () => collect.shareImage(cert, 'katabasis-reading-record.png', `${RD.certTitle} · 《카타바시스》 지옥 하강 산책`));
  $('rcmore').addEventListener('click', () => { closeCert(); if (!world.seated()) { const s = freeSeat('fire'); if (s) world.sit(s, true); } const l = Profile.d.lastRead || {}; if (world.seated()) startReading(l.book || '', !!l.pub, l.m != null ? l.m : 30, l.s || 'fire'); });
  $('rcback').addEventListener('click', () => { closeCert(); world.stand(); paintCtx(true); });

  /* ── 보상 ── */
  let rewardItem = '';
  function showReward(r) {
    rewardItem = r.item; $('rwdt').textContent = r.title;
    $('rwdi').textContent = `당신은 지옥에서 ${fmtMin(Profile.d.reading.total)}을 보냈습니다. ‘${r.title}’ 칭호를 획득했습니다. 새 아이템: ${[r].concat(r.also || []).map(x => x.itemName).join(', ')}`;
    collect.openPanel($('rwd'), $('rwdeq'));
  }
  $('rwdeq').addEventListener('click', () => { collect.closePanel($('rwd')); o.equip(rewardItem); });
  $('rwdx').addEventListener('click', () => { collect.closePanel($('rwd')); });

  /* ═════════════ 지옥의 대나무숲 ═════════════ */
  const bamboo = $('bamboo'), ADJ = ['잿빛', '이름 없는', '길 잃은', '졸린', '조용한', '불 꺼진', '먼지 낀', '새벽의', '깊은 밤의', '망설이는', '젖은', '오래된'], NOUN = ['망령', '올빼미', '촛불', '책벌레', '그림자', '여행자', '사서', '유령', '잉크병', '나방', '까마귀', '분필'];
  const alias = () => `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${NOUN[Math.floor(Math.random() * NOUN.length)]} ${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
  const bb = { view: 'read', sort: 'new', cat: '', alias: alias(), list: [], poll: 0, busy: false, confirm: null };
  function openBamboo() { hideCheer(); collect.openPanel(bamboo, $('bbx')); bbView(live.anon ? 'read' : 'read'); }
  function bbView(v) {
    bb.view = v; bamboo.querySelectorAll('[data-bv]').forEach(b => b.classList.toggle('sel', b.dataset.bv === v));
    $('bbwrite').hidden = v !== 'write'; $('bbread').hidden = v !== 'read';
    const off = !live.anon; $('bbdemo').hidden = !off; $('bbdemo').textContent = off ? (live.err === 'anon-off' ? '서버의 익명 로그인이 꺼져 있어 지금은 이야기를 남기거나 읽을 수 없어요.' : '서버에 연결되지 않은 데모 상태입니다. 다른 여행자의 이야기를 불러올 수 없어요.') : '';
    if (v === 'write') { $('bbalias').textContent = bb.alias; paintCats(); $('bbtext').focus(); } else loadPosts();
    clearInterval(bb.poll); if (v === 'read') bb.poll = setInterval(() => { if (bamboo.classList.contains('on')) loadPosts(true); else clearInterval(bb.poll); }, 20000);
  }
  bamboo.querySelectorAll('[data-bv]').forEach(b => b.addEventListener('click', () => bbView(b.dataset.bv)));
  $('bbx').addEventListener('click', () => { clearInterval(bb.poll); collect.closePanel(bamboo); });
  function paintCats() { $('bbcats').querySelectorAll('[data-cat]').forEach(b => { const on = b.dataset.cat === bb.cat; b.classList.toggle('sel', on); b.setAttribute('aria-checked', String(on)); }); const c = BB.cats.find(x => x.k === bb.cat); $('bbtext').placeholder = c ? `${c.p}…` : '먼저 위에서 이야기의 자리를 골라 주세요.'; canSend(); }
  const canSend = () => { $('bbsend').disabled = !live.anon || !bb.cat || !$('bbtext').value.trim(); $('bbn').textContent = $('bbtext').value.length; };
  $('bbcats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { bb.cat = b.dataset.cat; paintCats(); } });
  $('bbtext').addEventListener('input', canSend);
  $('bbre').addEventListener('click', () => { bb.alias = alias(); $('bbalias').textContent = bb.alias; });
  $('bbsend').addEventListener('click', async () => {
    const body = $('bbtext').value.trim().slice(0, 150); if (!body || !bb.cat || bb.busy) return; bb.busy = true; $('bbsend').disabled = true;
    try { await live.write(bb.cat, body, bb.alias); $('bbtext').value = ''; bb.alias = alias(); toast('이야기를 대나무숲에 두고 왔습니다'); bb.sort = 'new'; paintSort(); bbView('read'); }
    catch (e) { toast(/too_fast/.test(e.message || '') ? '조금 뒤에 다시 남길 수 있어요' : /daily_limit/.test(e.message || '') ? '오늘은 더 남길 수 없어요' : '이야기를 남기지 못했어요'); }
    bb.busy = false; canSend();
  });
  function paintSort() { bamboo.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('sel', b.dataset.sort === bb.sort)); }
  bamboo.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => { bb.sort = b.dataset.sort; paintSort(); loadPosts(); }));
  const ago = t => { const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : `${Math.floor(s / 86400)}일 전`; };
  async function loadPosts(quiet) {
    const ul = $('bblist'); if (!live.anon) { ul.innerHTML = ''; return; }
    if (!quiet) ul.innerHTML = '<li class="bbwait">이야기를 불러오는 중…</li>';
    try { bb.list = await live.posts(bb.sort); paintPosts(); } catch (e) { if (!quiet) ul.innerHTML = '<li class="bbwait">이야기를 불러오지 못했어요.</li>'; }
  }
  function paintPosts() {
    const ul = $('bblist');
    ul.innerHTML = bb.list.length ? bb.list.map(p => { const c = BB.cats.find(x => x.k === p.cat) || {}; const cf = bb.confirm && bb.confirm.id === p.id ? bb.confirm.k : ''; return `<li data-id="${p.id}"><p class="bbc">${esc(c.n || '')}</p><p class="bbb">${esc(p.body)}</p><p class="bbm">${esc(p.alias)} · ${esc(ago(p.created_at))}</p>
      <div class="bba"><button type="button" class="chip cdl${p.lit ? ' sel' : ''}" data-x="candle" ${p.lit ? 'disabled' : ''} aria-pressed="${!!p.lit}"><i aria-hidden="true"></i>${esc(BB.candle)}</button>${cf ? `<span class="bbq">${cf === 'del' ? '이 글을 지울까요?' : '이 글을 신고할까요?'}</span><button type="button" class="txt" data-x="${cf}-ok">${cf === 'del' ? '지우기' : '신고하기'}</button><button type="button" class="txt" data-x="no">취소</button>` : p.mine ? '<button type="button" class="txt" data-x="del">내 글 삭제</button>' : '<button type="button" class="txt" data-x="rep">신고</button>'}</div>
      ${p.candles > 0 ? `<p class="bbl">${esc(BB.candled.replace('{N}', p.candles))}</p>` : ''}</li>`; }).join('') : '<li class="bbwait">아직 남겨진 이야기가 없습니다. 첫 이야기를 두고 가도 좋아요.</li>';
  }
  $('bblist').addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'), li = e.target.closest('[data-id]'); if (!b || !li) return; const id = +li.dataset.id, x = b.dataset.x, p = bb.list.find(q => q.id === id); if (!p) return;
    try {
      if (x === 'candle' && !p.lit) { b.disabled = true; await live.candle(id); p.lit = true; p.candles++; paintPosts(); }
      else if (x === 'del' || x === 'rep') { bb.confirm = { id, k: x }; paintPosts(); }
      else if (x === 'no') { bb.confirm = null; paintPosts(); }
      else if (x === 'del-ok') { bb.confirm = null; await live.remove(id); toast('글을 지웠습니다'); loadPosts(); }
      else if (x === 'rep-ok') { bb.confirm = null; await live.report(id); toast('신고했습니다. 확인 후 숨겨질 수 있어요'); paintPosts(); }
    } catch (err) { toast(/too_fast/.test(err.message || '') ? '잠시 후 다시 시도해 주세요' : '지금은 할 수 없어요'); paintPosts(); }
  });

  /* ── 매 프레임 ── */
  let posT = 0;
  function tick(dt) {
    if (!st.on) return;
    if (st.introT > 0 && (st.introT -= dt) <= 0) sintro.classList.remove('on');
    if ((st.ctxT += dt) > .25) { st.ctxT = 0; paintCtx(); }
    if ((posT += dt) > .2) { posT = 0; const p = world.pos(); const seat = world.seated(); live.shelterPos(seat ? seat.x : p.x, seat ? seat.z : p.z, p.f); }
    if ((st.peopleT += dt) > .25) { st.peopleT = 0; world.people(live.people().map(m => Object.assign({}, m, { x: m.x != null ? m.x : 0, z: m.z != null ? m.z : 7, f: m.f || 0, status: statusOf(m) }))); }
    tickReading();
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !cheer.hidden) hideCheer(); });
  sintro.addEventListener('click', () => sintro.classList.remove('on'));
  addEventListener('pagehide', () => { if (R.on) { Profile.d.reading.current = { sec: Math.round(elapsed()), book: R.book, sound: R.sound, cheers: R.cheers, date: R.startAt }; Profile.save(); } });

  return {
    enter, leave, tick, onLive, person, greet, travel, meta,
    reading: () => R.on, endReading, lowPower: () => low,
    soundOn: () => R.on && !amb.muted && R.sound !== 'silent', mute(m) { amb.muted = m; $('rmute').setAttribute('aria-pressed', String(m)); amb.level(); },
    pauseForReturn() { if (R.on) pause(true); }, resumeAfterReturn() { if (R.on) pause(false); },
    makeReadingCard
  };
};
})();
