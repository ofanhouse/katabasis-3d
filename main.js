/*
 * 지옥 하강 산책 3D · 흐름과 조작
 * 첫 화면 → (탐험) 꾸미기 → 인트로 → 입구 → 다섯 지옥 → 레테 → 기록 → 머무르기/떠나기
 *        → (머무르기) 쉼터 → 귀환 → 도서 소개
 * 공간은 world.js, 글은 zones.js, 문장·기록·도서 소개는 collect.js, 쉼터 화면은 shelter.js, 실시간 연결은 live.js 에 있습니다.
 */
(function () {
'use strict';
const $ = id => document.getElementById(id), DATA = window.KATABASIS_ZONES, root = document.documentElement;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
root.classList.toggle('touch', TOUCH);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const SCENE = { gate: 'gate', pride: 'pride', desire: 'desire', wrath: 'wrath', violence: 'last', life: 'life', lethe: 'lethe' };
const ROOMS = DATA.zones.map((z, i) => ({ i, key: z.key, scene: SCENE[z.key], label: z.label, name: z.name, en: z.en, guide: z.guide, short: i || z.label }));
ROOMS.push({ i: ROOMS.length, key: 'lethe', scene: 'lethe', label: '망각의 강', name: '레테', en: 'Lethe', guide: (DATA.lethe || {}).guide, short: '레테' });

/* ── 개인 기록: 이 브라우저에만 저장 ── */
const PKEY = 'katabasis-walk3d:profile:v2';
const Profile = {
  d: null,
  load() { let v = null; try { v = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { } v = v && typeof v === 'object' ? v : {}; v.records = Array.isArray(v.records) ? v.records.slice(-40) : []; v.reading = v.reading && typeof v.reading === 'object' ? v.reading : {}; v.reading.total = +v.reading.total || 0; v.reading.sessions = Array.isArray(v.reading.sessions) ? v.reading.sessions.slice(-60) : []; v.rewards = Array.isArray(v.rewards) ? v.rewards : []; v.seen = Array.isArray(v.seen) ? v.seen : []; if (v.notify == null) v.notify = true; this.d = v; return v; },
  save() { try { localStorage.setItem(PKEY, JSON.stringify(this.d)); } catch (e) { } }
};
Profile.load();
const visit = { quote: null, recId: null, walked: false };
const Sound = {
  ac: null, out: null, oscs: [], noise: null, on: false, depth: 0,
  start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!this.ac) {
      const ac = this.ac = new AC();
      const out = this.out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = .4; lp.connect(out);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .05; lg.gain.value = 90; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      for (const [f, g] of [[55, .16], [55.4, .12], [82.4, .06], [110.2, .025]]) {
        const o = ac.createOscillator(), og = ac.createGain();
        o.type = 'sine'; o.frequency.value = f; og.gain.value = g; o.connect(og); og.connect(lp); o.start();
        this.oscs.push([o, f]);
      }
      const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), dd = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; dd[i] = last * 3; }
      this.noise = buf;
      const nz = ac.createBufferSource(); nz.buffer = buf; nz.loop = true;
      const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 500;
      const ng = ac.createGain(); ng.gain.value = .05;
      nz.connect(nf); nf.connect(ng); ng.connect(out); nz.start();
    }
    this.ac.resume();
    const t = this.ac.currentTime;
    this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(.55, t, 1.2);
    this.on = true; this.tune(this.depth);
    return true;
  },
  stop() { if (!this.ac) return; const t = this.ac.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, .4); this.on = false; },
  tune(d) { this.depth = d; if (!this.ac) return; for (const [o, f] of this.oscs) o.frequency.setTargetAtTime(f * (1 - d * .22), this.ac.currentTime, 1.5); },
  bell(k) {
    if (!this.on || !this.ac) return;
    this.tune(k / 12);
    const ac = this.ac, t = ac.currentTime + .05, base = 392 * Math.pow(2, -k / 9);
    for (const [r, a, dur] of [[1, .12, 5], [2.76, .04, 3], [5.4, .02, 1.6]]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = base * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .1);
    }
  },
  step() {
    if (!this.on || !this.ac || !this.noise) return;
    const ac = this.ac, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noise;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = ac.createGain(); g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 3, .12);
  }
};
const snd = $('snd');
function setSnd(on) { snd.setAttribute('aria-pressed', String(on)); snd.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); $('sndl').textContent = on ? '소리 끄기' : '소리 켜기'; }
snd.addEventListener('click', () => { try { if (Sound.on || (shelter && shelter.soundOn())) { Sound.stop(); shelter && shelter.mute(true); setSnd(false); } else { if (mode === 'reading' && shelter) shelter.mute(false); else if (Sound.start()) Sound.bell(room * 2); setSnd(true); } } catch (e) { } });

/* ── 공간 ── */
const R = DATA.rewards || [], REQ = {}; R.forEach(x => { REQ[x.item] = x.min >= 60 ? `${x.min / 60}시간` : `${x.min}분`; });
const dresser = window.THREE && window.KatabasisDresser ? window.KatabasisDresser({ text: DATA.dresser, unlocked: () => Profile.d.rewards, req: REQ, onChange: c => { world && world.dress && world.dress(c); shelter && shelter.meta(); } }) : null;
const canvas = $('c3'), act = $('act'), look = $('look'), hint = $('hint'), ttl = $('ttl'), veil = $('veil'), liveEl = $('live'), gauge = $('gauge'), joyEl = $('joy');
let world = null, collect = null, live = null, shelter = null, room = 0, locked = false, busyX = false, ended = false, want = false, meet = null, cand = null, T = 0, hintT = 0, ttlT = 0, mode = 'landing', maxRoom = 0;
const seen = new Set(Profile.d.seen), keptSet = new Set(), keys = new Set(), isSeen = id => seen.has(id) || keptSet.has(id);
world = window.THREE && window.KatabasisWorld ? window.KatabasisWorld(canvas, {
  wizard: dresser ? dresser.cfg : null, touch: TOUCH, reduced: RM, input, isSeen, onMeet, onLight: reread, onExit: next, onStep: () => Sound.step(), onFire: () => Sound.bell(3 + Math.random() * 3), onManual: () => { want = false; ui(); }
}) : { ok: false };
if (!world.ok) { $('nogl').hidden = false; return; }
const map = {}; ROOMS.forEach(r => { map[r.scene] = r.key === 'lethe' ? [] : DATA.zones[r.i].quotes.map(q => q.id); }); world.setLights(map);

function title(r, first) { ttl.innerHTML = `<p class="lb">${esc(r.label)}</p><h2>${esc(r.name)}</h2><p class="en">${esc(r.en)}</p>${first && (r.guide || []).length ? `<p class="gd">${r.guide.map(esc).join('<br>')}</p>` : ''}`; ttl.classList.add('on'); ttlT = first ? 4.5 : 2.4; }
gauge.innerHTML = ROOMS.map(r => `<button type="button" aria-label="${esc(r.label)}, ${esc(r.name)}"><span>${esc(r.key === 'lethe' ? r.name : r.label)}</span><b aria-hidden="true">${esc(r.short)}</b><i></i></button>`).join('');
const gb = [...gauge.children]; gb.forEach((b, i) => b.addEventListener('click', () => { if (!busy() && i !== room && i <= maxRoom) go(i); b.blur(); }));
function paintGauge() { gb.forEach((b, k) => { b.classList.toggle('on', k === room); b.classList.toggle('far', k > maxRoom); b.disabled = k > maxRoom; k === room ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); }); }
const titled = new Set();
/* 방과 방 사이: 짧은 어둠을 지나 아래로 (1초 안) */
function go(i, at) {
  if (busyX) return; busyX = true; keys.clear(); dropTouch(); setCand(null); ui(); veil.classList.add('on');
  setTimeout(() => {
    room = i; maxRoom = Math.max(maxRoom, i); world.enter(ROOMS[i].scene, at); paintGauge(); busyX = false; title(ROOMS[i], !titled.has(i)); titled.add(i); Sound.bell(i * 2); ui();
    requestAnimationFrame(() => requestAnimationFrame(() => { veil.classList.remove('on'); resume(); }));
  }, RM ? 30 : 300);
}
function next() { if (mode !== 'walk') return; if (ROOMS[room].key === 'lethe') return finish(); go(room + 1); }
function finish() { if (ended) return; ended = true; want = false; ttl.classList.remove('on'); ui(); Sound.bell(12); collect.ending(); }
const busy = () => locked || busyX || ended || !!meet || mode !== 'walk' && mode !== 'shelter';
function resume() { if (want && !busy() && !world.autoOn && mode === 'walk') world.auto(); ui(); }
function ui() { const off = busy() || mode !== 'walk'; act.hidden = off; act.textContent = want ? '멈추기' : '저절로 걷기'; }
act.addEventListener('click', () => { if (busy()) return; if (want) { want = false; world.cancelAuto(); } else { want = true; resume(); } hideHint(); ui(); });

/* ── 작은 빛: 닿으면 반드시 멈추고 문장이 바로 나타난다 ── */
function onMeet(id) { if (busy() || mode !== 'walk') return; keys.clear(); dropTouch(); world.pause(true); setCand(null); meet = { id, t: 0 }; root.classList.add('meeting'); hideHint(); ui(); }
function open(id) { const q = collect.ALL.find(x => x.id === id); seen.add(id); Profile.d.seen = [...seen]; Profile.save(); world.markDone(id); meet = null; root.classList.remove('meeting'); if (q) collect.discover(q); else { world.pause(false); resume(); } }
function setCand(id) { if (id === cand) return; cand = id; look.classList.toggle('on', !!id); look.tabIndex = id ? 0 : -1; }
function reread(id) { const q = id || cand; if (q && !busy()) { setCand(null); open(q); } }
look.textContent = DATA.collect.again; look.addEventListener('click', () => reread());

/* ── 조작: 왼쪽을 끌면 걷고, 오른쪽을 끌면 둘러본다. 바닥을 누르면 그리로 걷는다 ── */
const joy = { id: null, x: 0, y: 0, m: 0, ox: 0, oy: 0 }, eye = { id: null, x: 0, y: 0 }, press = new Map();
function dropTouch() { joy.id = null; joy.x = joy.y = joy.m = 0; eye.id = null; joyEl.classList.remove('on'); press.clear(); }
function input() {
  let x = 0, y = 0; if (keys.has('l')) x--; if (keys.has('r')) x++; if (keys.has('u')) y--; if (keys.has('d')) y++; const m = Math.hypot(x, y);
  return m ? { x: x / m, y: y / m, m: 1 } : { x: joy.x, y: joy.y, m: joy.m };
}
canvas.addEventListener('pointerdown', e => {
  if (busy() || world.seated()) return; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } press.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), far: 0 });
  if (e.pointerType === 'mouse' || e.clientX > innerWidth * .5) { if (eye.id == null) { eye.id = e.pointerId; eye.x = e.clientX; eye.y = e.clientY; } }
  else if (joy.id == null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; }
});
canvas.addEventListener('pointermove', e => {
  const p = press.get(e.pointerId); if (!p) return; p.far = Math.max(p.far, Math.hypot(e.clientX - p.x, e.clientY - p.y)); if (p.far < 8) return;
  if (e.pointerId === joy.id) {
    const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, d = Math.hypot(dx, dy) || 1, m = clamp(d / 46, 0, 1); joy.x = dx / d * m; joy.y = dy / d * m; joy.m = m;
    if (want) { want = false; world.cancelAuto(); ui(); } joyEl.classList.add('on'); joyEl.style.transform = `translate(${joy.ox}px,${joy.oy}px)`; joyEl.firstElementChild.style.transform = `translate(${dx / d * m * 34}px,${dy / d * m * 34}px)`; if (hintT > 1.5) hintT = 1.5;
  } else if (e.pointerId === eye.id) { world.look((e.clientX - eye.x) * .0062, (e.clientY - eye.y) * .0042); eye.x = e.clientX; eye.y = e.clientY; }
});
const lift = e => { const p = press.get(e.pointerId); press.delete(e.pointerId); if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = joy.m = 0; joyEl.classList.remove('on'); } if (e.pointerId === eye.id) eye.id = null; if (p && e.type === 'pointerup' && p.far < 8 && performance.now() - p.t < 450 && !busy()) { onTap(e.clientX, e.clientY); } };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => { e.preventDefault(); world.zoom(e.deltaY > 0 ? 1.08 : .93); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const KEY = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
addEventListener('keydown', e => {
  if (busy() || world.seated() || e.metaKey || e.ctrlKey || e.altKey) return; const k = KEY[e.code] || KEY[e.key];
  if (k) { e.preventDefault(); keys.add(k); if (want) { want = false; world.cancelAuto(); ui(); } if (hintT > 1.5) hintT = 1.5; return; }
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if (e.code === 'KeyE' && cand) reread(); else if (e.code === 'KeyF') hello(); else if (e.code === 'Space' && mode === 'walk' && !e.target.closest('button,a,input')) { e.preventDefault(); act.click(); }
});
addEventListener('keyup', e => { keys.delete(KEY[e.code] || KEY[e.key]); }); addEventListener('blur', () => { keys.clear(); dropTouch(); });

function onTap(x, y) {
  if (mode === 'shelter') { const id = world.pickPerson(x, y); if (id) { shelter && shelter.person(id, x, y); return; } }
  want = false; world.tap(x, y); ui();
}
function hello() { if (busy()) return; if (mode === 'shelter') { shelter && shelter.greet(); return; } if (world.wave()) Sound.bell(1); }
function showHint() { hint.innerHTML = TOUCH ? '왼쪽을 끌어 걷고, 오른쪽을 끌어 둘러보세요.' : '방향키나 WASD로 걷고, 마우스로 끌어 둘러보세요.'; hint.classList.add('on'); hintT = 6; }
function hideHint() { hint.classList.remove('on'); hintT = 0; }

/* ── 문장·보관함·레테·기록 ── */
function lock(on) { locked = !!on; root.classList.toggle('locked', locked); if (on) { keys.clear(); dropTouch(); setCand(null); } world.pause(locked); ui(); if (!on) resume(); }
collect = window.KatabasisCollect(DATA, {
  lock, reduced: RM, touch: TOUCH, busy: () => busyX || ended || !!meet,
  back() { ended = false; want = false; go(ROOMS.length - 2, [0, -6, Math.PI]); },
  who: () => dresser ? dresser.name() : '이름 없는 마법사',
  portrait: (w, h, cfg) => dresser ? dresser.portrait(w, h, 'front', cfg) : null,
  side: () => dresser ? dresser.portrait(256, 256, 'side') : null,
  zoneDone: key => { const z = DATA.zones.find(q => q.key === key); return !!z && z.quotes.every(q => seen.has(q.id)); },
  answered: key => { const i = ROOMS.findIndex(r => r.key === key); if (i >= 0 && i === room && mode === 'walk') next(); },
  scene(c, key, id, W, H) { const z = DATA.zones.find(q => q.key === key), cv = world.snapshot(SCENE[key], z.quotes.findIndex(q => q.id === id), W, H); if (!cv) return false; c.drawImage(cv, 0, 0, W, H); return true; },
  /* 문장을 간직하면 기록이 남는다. 이번 방문에서 다시 고르면 같은 기록을 고친다 */
  keepFinal(item, answers) {
    const P = Profile.d, cfg = dresser ? dresser.cfg : null, name = dresser ? dresser.name() : '이름 없는 마법사';
    let r = visit.recId && P.records.find(x => x.id === visit.recId);
    if (!r) { r = { id: 'r' + Date.now().toString(36), date: Date.now() }; P.records.push(r); visit.recId = r.id; }
    Object.assign(r, { name, cfg, answers, quote: item.id }); P.final = item.id; P.walkDone = true; visit.quote = item; Profile.save(); return r;
  },
  stay() { ended = false; enterShelter(); },
  leave() { ended = false; askReturn(); },
  home() { toLanding(); },
  profile: () => Profile.d
});
const sync = () => { keptSet.clear(); collect.keptIds().forEach(i => keptSet.add(i)); const n = keptSet.size; $('arcn').textContent = (n < 10 ? '0' : '') + n; }; collect.onChange(sync); sync();

/* ── 상단: 캐릭터 · 소리 · 밑줄 · 나의 기록 · 지도 · 메뉴 ── */
const ICON = {
  wiz: '<path d="M5 19h14"/><path d="M7.5 19 11 4.5c.2-.7 1.1-.8 1.5-.2L17 19"/><path d="M9.2 12.5h6.1"/><path d="M14.6 4.2l2.6-1.2"/>',
  rec: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4"/>',
  map: '<path d="M3.5 6.5 9 4l6 2.5 5.5-2.5v13L15 19.5 9 17l-5.5 2.5z"/><path d="M9 4v13M15 6.5v13"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};
const barr = document.querySelector('.barr');
function barBtn(id, label, icon) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tb'; b.id = id; b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${esc(label)}</span>`; return b; }
const wizb = barBtn('wizb', '내 마법사', ICON.wiz), recb = barBtn('recb', '나의 기록', ICON.rec), mapb = barBtn('mapb', '지도', ICON.map), menub = barBtn('menub', '전체 메뉴', ICON.menu);
barr.insertBefore(wizb, barr.firstChild); barr.appendChild(recb); barr.appendChild(mapb); barr.appendChild(menub);
$('arcb').classList.add('tb');
wizb.addEventListener('click', () => { if (!dresser || collect.open() || mode === 'reading') return; lock(true); dresser.openEdit(c => { world.dress(c); lock(false); shelter && shelter.meta(); }); });
recb.addEventListener('click', () => { if (collect.open()) return; collect.showRecords(); });
const panel = $('panel');
function showPanel(kind) {
  if (collect.open() && collect.top() !== panel) return;
  let h = '';
  if (kind === 'map') {
    if (mode === 'shelter' || mode === 'reading') h = `<h2>쉼터 지도</h2><div class="plist">${DATA.shelter.places.map(p => `<button type="button" class="pl2" data-place="${p.k}"><b>${esc(p.n)}</b><span>${esc(p.d)}</span></button>`).join('')}</div>`;
    else h = `<h2>지옥의 지도</h2><div class="plist">${ROOMS.map((r, i) => `<button type="button" class="pl2${i === room && mode === 'walk' ? ' on' : ''}" data-room="${i}" ${i > maxRoom || mode !== 'walk' ? 'disabled' : ''}><b>${esc(r.label)} · ${esc(r.name)}</b><span>${i > maxRoom ? '아직 도착하지 않은 곳' : i === room && mode === 'walk' ? '지금 있는 곳' : '다시 가 보기'}</span></button>`).join('')}</div>`;
  } else {
    const P = Profile.d;
    h = `<h2>전체 메뉴</h2><div class="plist">
      <button type="button" class="pl2" data-go="home"><b>처음 화면</b><span>세 갈래 길로 돌아가기</span></button>
      <button type="button" class="pl2" data-go="walk"><b>지옥으로 내려가기</b><span>다섯 구역을 지나 나만의 문장 찾기</span></button>
      <button type="button" class="pl2" data-go="stay"><b>쉼터로 바로 가기</b><span>쉼터에서 함께 책 읽기</span></button>
      <button type="button" class="pl2" data-go="book"><b>《카타바시스》 알아보기</b><span>이 모든 이야기가 시작된 소설</span></button>
      <button type="button" class="pl2" data-go="records"><b>나의 기록</b><span>탐험 기록과 독서 시간</span></button>
      ${mode === 'shelter' || mode === 'reading' ? '<button type="button" class="pl2" data-go="return"><b>지옥을 떠나기</b><span>레테 강을 건너 돌아가기</span></button>' : ''}
      <button type="button" class="pl2" data-go="notify" aria-pressed="${P.notify}"><b>쉼터 알림 ${P.notify ? '켜짐' : '꺼짐'}</b><span>다른 여행자가 보낸 응원 알림</span></button>
    </div><h3>칭호와 보상</h3><ul class="rwl">${R.map(x => { const ok = P.rewards.includes(x.item); return `<li class="${ok ? 'ok' : ''}"><b>${esc(x.title)}</b><span>${esc(REQ[x.item])} · ${esc(x.itemName)}</span>${ok ? `<button type="button" class="chip" data-equip="${x.item}">장착하기</button>` : '<em>잠김</em>'}</li>`; }).join('')}</ul>`;
  }
  $('panelb').innerHTML = h; collect.openPanel(panel, $('panelx'));
}
mapb.addEventListener('click', () => showPanel('map'));
menub.addEventListener('click', () => showPanel('menu'));
$('panelx').addEventListener('click', () => collect.closePanel(panel));
panel.addEventListener('click', e => {
  if (e.target === panel) { collect.closePanel(panel); return; }
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.room != null) { collect.closePanel(panel); if (+d.room !== room) go(+d.room); return; }
  if (d.place) { collect.closePanel(panel); shelter && shelter.travel(d.place); return; }
  if (d.equip) { collect.closePanel(panel); equip(d.equip); return; }
  if (d.go === 'notify') { Profile.d.notify = !Profile.d.notify; Profile.save(); showPanel('menu'); return; }
  if (d.go) { collect.closePanel(panel); ({ home: toLanding, walk: startWalk, stay: enterShelter, book: () => collect.showBook({ closable: true }), records: () => collect.showRecords(), return: askReturn })[d.go](); }
});
function equip(item) {
  if (!dresser) return; const c = dresser.cfg; if (item === 'silverlaurel') c.head = item; else if (item === 'wings') c.back = item; else c.item = item;
  dresser.setCfg(c); world.dress(dresser.cfg); lock(true); dresser.openEdit(cfg => { world.dress(cfg); lock(false); shelter && shelter.meta(); });
}

/* ── 첫 화면 ── */
const landing = $('landing');
(function fillLanding() {
  const L = DATA.landing;
  landing.innerHTML = `<div class="lin"><p class="lbr">${esc(L.brand)}</p><h1>${esc(L.title)}</h1><p class="len">${esc(L.en)}</p>
  <div class="llines">${L.lines.map(l => l ? `<p>${esc(l)}</p>` : '<p class="isp" aria-hidden="true"></p>').join('')}</div>
  <div class="lpaths">${L.paths.map((p, i) => `<button type="button" class="lp${i === 0 ? ' main' : ''}" data-path="${p.k}"><b>${esc(p.b)}</b><span>${esc(p.d)}</span></button>`).join('')}</div></div>`;
})();
landing.addEventListener('click', e => { const b = e.target.closest('[data-path]'); if (!b) return; const k = b.dataset.path; if (k === 'walk') startWalk(); else if (k === 'stay') enterShelter(); else { collect.showBook({ closable: true, again: false }); } });
function setMode(m) { mode = m; root.dataset.mode = m; live && live.setArea(m === 'walk' ? 'walk' : m === 'shelter' || m === 'reading' ? 'shelter' : 'idle'); ui(); }
function toLanding() {
  if (shelter) shelter.leave(); ended = false; meet = null; want = false; world.pause(false); world.enter('gate'); world.hold(true); setMode('landing'); hideHint(); ttl.classList.remove('on');
  landing.classList.add('on'); landing.removeAttribute('aria-hidden');
}
function hideLanding() { landing.classList.remove('on'); landing.setAttribute('aria-hidden', 'true'); }

/* ── 탐험: 꾸미기 → 인트로 → 입구 ── */
function startWalk() {
  hideLanding(); if (shelter) shelter.leave();
  if (Profile.d.walkDone) { collect.clearAnswers(); Profile.d.walkDone = false; Profile.d.seen = []; seen.clear(); Profile.save(); }
  setMode('intro'); world.enter('gate'); world.hold(true);
  const go2 = () => collect.intro(() => beginWalk());
  if (dresser) dresser.open('start', c => { world.dress(c); go2(); }); else go2();
}
function beginWalk() {
  ended = false; want = false; meet = null; room = 0; maxRoom = Math.max(0, maxRoom); visit.walked = true; titled.clear();
  setMode('walk'); world.hold(false); world.enter('gate'); paintGauge(); title(ROOMS[0], true); titled.add(0); showHint(); ui();
}

/* ── 쉼터 ── */
function enterShelter() {
  hideLanding(); ended = false; meet = null; want = false; world.hold(false); world.pause(false); ttl.classList.remove('on'); hideHint();
  setMode('shelter'); world.enter('shelter'); shelter && shelter.enter();
}
/* ── 귀환 ── */
const retq = $('retq');
function askReturn() {
  if (shelter) shelter.pauseForReturn();
  $('retsave').hidden = !(shelter && shelter.reading());
  collect.openPanel(retq, $('retcross'));
}
$('retstay').addEventListener('click', () => { collect.closePanel(retq); if (mode !== 'shelter' && mode !== 'reading') enterShelter(); else shelter && shelter.resumeAfterReturn(); });
$('retsave').addEventListener('click', () => { collect.closePanel(retq); shelter && shelter.endReading(true); });
$('retcross').addEventListener('click', () => {
  collect.closePanel(retq); if (shelter) { shelter.endReading(false); shelter.leave(); }
  setMode('return'); Sound.bell(12);
  collect.crossing(visit.quote || null, () => { setMode('book'); collect.showBook({ again: true, onClose: toLanding }); });
});

/* ── 함께 걷는 사람들 ── */
live = window.KatabasisLive(() => { showLive(); shelter && shelter.onLive(); });
function showLive() { if (mode !== 'walk') { if (mode !== 'shelter' && mode !== 'reading') liveEl.hidden = true; return; } const n = live.on ? live.here(room).length : 0; liveEl.hidden = !n; if (n) liveEl.textContent = `이 구역에 다른 여행자 ${n}명`; }
if (window.KatabasisShelter) shelter = window.KatabasisShelter({ DATA, world, live, collect, Profile, dresser, Sound, lock, touch: TOUCH, reduced: RM, ask: askReturn, setMode: m => setMode(m), getMode: () => mode, setSnd, book: () => collect.showBook({ closable: true, again: false }), equip });
if (/#whoami/.test(location.hash)) setTimeout(() => collect.toast('익명 id: ' + (live.uid || '연결 중'), 9000), 2500);

function size() { world.resize(innerWidth, innerHeight); } addEventListener('resize', size);
let last = 0, netT = 0;
function tick(dt) {
  T += dt; if (meet && (meet.t += dt) > (RM ? 0 : .12)) open(meet.id); if (ttlT > 0 && !busy() && (ttlT -= dt) <= 0) ttl.classList.remove('on'); if (hintT > 0 && !busy() && (hintT -= dt) <= 0) hideHint();
  if (ended) return; world.update(dt, T); setCand(busy() || mode !== 'walk' ? null : world.nearLight());
  if (shelter && (mode === 'shelter' || mode === 'reading')) shelter.tick(dt, T);
  if ((netT += dt) > .12) { netT = 0; const p = world.pos(), r2 = v => Math.round(v * 20) / 20; if (mode === 'walk') { live.walk({ r: room, x: r2(p.x), z: r2(p.z), f: r2(Math.atan2(Math.sin(p.f), Math.cos(p.f))), w: 0, u: keptSet.size }); world.guests(live.here(room)); showLive(); } else world.guests([]); }
}
let skip = 0;
function frame(now) { const dt = Math.min(.05, Math.max(0, (now - (last || now)) / 1000)); if (shelter && shelter.lowPower() && (skip = (skip + 1) % 4)) { requestAnimationFrame(frame); return; } last = now; tick(dt); if (!ended && !document.hidden) world.render(); requestAnimationFrame(frame); }
window.__walk = { world, collect, live, shelter, Profile, tick, go, seen, startWalk, enterShelter, askReturn, toLanding, get room() { return room; }, get meet() { return meet; }, get ended() { return ended; }, get want() { return want; }, get busy() { return busy(); }, get mode() { return mode; } };
size(); toLanding(); requestAnimationFrame(frame);
})();
