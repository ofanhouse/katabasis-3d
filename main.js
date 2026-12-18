/*
 * 지옥 하강 산책 3D · 진행과 조작
 * 공간은 world.js, 글은 zones.js, 문장·보관함·엔딩은 collect.js, 다른 방문자는 live.js 에 있습니다.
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

const canvas = $('c3'), act = $('act'), look = $('look'), wave = $('wave'), hint = $('hint'), ttl = $('ttl'), veil = $('veil'), liveEl = $('live'), gauge = $('gauge'), joyEl = $('joy');
let world = null, collect = null, live = null, room = 0, locked = false, busyX = false, ended = false, want = false, meet = null, cand = null, T = 0, waves = 0, hintT = 0, ttlT = 0, pro = null;
const seen = new Set(), keptSet = new Set(), keys = new Set(), isSeen = id => seen.has(id) || keptSet.has(id);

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
const snd = $('snd'), sndl = $('sndl');
snd.addEventListener('click', () => { try { if (Sound.on) { Sound.stop(); snd.setAttribute('aria-pressed', 'false'); sndl.textContent = '소리 켜기'; } else if (Sound.start()) { snd.setAttribute('aria-pressed', 'true'); sndl.textContent = '소리 끄기'; Sound.bell(room * 2); } } catch (e) { sndl.textContent = '소리를 켤 수 없어요'; } });

/* ── 공간 ── */
const dresser = window.THREE && window.KatabasisDresser ? window.KatabasisDresser({ onChange: c => world && world.dress && world.dress(c) }) : null;
world = window.THREE && window.KatabasisWorld ? window.KatabasisWorld(canvas, {
  wizard: dresser ? dresser.cfg : null, touch: TOUCH, reduced: RM, input, isSeen, onMeet, onLight: reread, onExit: next, onStep: () => Sound.step(), onFire: () => Sound.bell(3 + Math.random() * 3), onManual: () => { want = false; ui(); }
}) : { ok: false };
if (!world.ok) { $('nogl').hidden = false; return; }
const map = {}; ROOMS.forEach(r => { map[r.scene] = r.key === 'lethe' ? [] : DATA.zones[r.i].quotes.map(q => q.id); }); world.setLights(map);

function title(r) { ttl.innerHTML = `<p class="lb">${esc(r.label)}</p><h2>${esc(r.name)}</h2><p class="en">${esc(r.en)}</p>${(r.guide || []).length ? `<p class="gd">${r.guide.map(esc).join('<br>')}</p>` : ''}`; ttl.classList.add('on'); ttlT = 7.5; }
gauge.innerHTML = ROOMS.map(r => `<button type="button" aria-label="${esc(r.label)}, ${esc(r.name)}"><span>${esc(r.key === 'lethe' ? r.name : r.label)}</span><b aria-hidden="true">${esc(r.short)}</b><i></i></button>`).join('');
const gb = [...gauge.children]; gb.forEach((b, i) => b.addEventListener('click', () => { if (!busy() && i !== room) go(i); b.blur(); }));

/* 방과 방 사이: 짧은 어둠을 지나 아래로 */
function go(i, at) {
  if (busyX) return; busyX = true; keys.clear(); dropTouch(); setCand(null); ui(); veil.classList.add('on');
  setTimeout(() => {
    room = i; world.enter(ROOMS[i].scene, at); gb.forEach((b, k) => { b.classList.toggle('on', k === i); k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); }); busyX = false; title(ROOMS[i]); Sound.bell(i * 2); ui();
    requestAnimationFrame(() => requestAnimationFrame(() => { veil.classList.remove('on'); resume(); }));
  }, RM ? 30 : 420);
}
function next() { if (ROOMS[room].key === 'lethe') return finish(); go(room + 1); }
function finish() { if (ended) return; ended = true; want = false; ttl.classList.remove('on'); ui(); Sound.bell(12); collect.ending(); }
const busy = () => locked || !!pro || busyX || ended || !!meet;
function resume() { if (want && !busy() && !world.autoOn) world.auto(); ui(); }
function ui() { const off = busy(); act.hidden = off; wave.hidden = off; act.textContent = want ? '멈추기' : '저절로 걷기'; }
act.addEventListener('click', () => { if (busy()) return; if (want) { want = false; world.cancelAuto(); } else { want = true; resume(); } hideHint(); ui(); });

/* ── 작은 빛: 닿으면 멈추고 문장이 나타난다 ── */
function onMeet(id) { if (busy()) return; keys.clear(); dropTouch(); world.pause(true); setCand(null); meet = { id, t: 0 }; hideHint(); ui(); }
function open(id) { const q = collect.ALL.find(x => x.id === id); seen.add(id); world.markDone(id); meet = null; if (q) collect.discover(q); else { world.pause(false); resume(); } }
function setCand(id) { if (id === cand) return; cand = id; look.classList.toggle('on', !!id); look.tabIndex = id ? 0 : -1; }
function reread(id) { const q = id || cand; if (q && !busy()) { setCand(null); open(q); } }
look.textContent = DATA.collect.again; look.addEventListener('click', () => reread());

/* ── 등불 인사 ── */
function hello() { if (busy()) return; if (world.wave()) { waves++; Sound.bell(1); } }
wave.addEventListener('click', () => { hello(); wave.blur(); });

/* ── 조작: 왼쪽을 끌면 걷고, 오른쪽을 끌면 둘러본다. 바닥을 누르면 그리로 걷는다 ── */
const joy = { id: null, x: 0, y: 0, m: 0, ox: 0, oy: 0 }, eye = { id: null, x: 0, y: 0 }, press = new Map();
function dropTouch() { joy.id = null; joy.x = joy.y = joy.m = 0; eye.id = null; joyEl.classList.remove('on'); press.clear(); }
function input() {
  let x = 0, y = 0; if (keys.has('l')) x--; if (keys.has('r')) x++; if (keys.has('u')) y--; if (keys.has('d')) y++; const m = Math.hypot(x, y);
  return m ? { x: x / m, y: y / m, m: 1 } : { x: joy.x, y: joy.y, m: joy.m };
}
canvas.addEventListener('pointerdown', e => {
  if (busy()) return; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } press.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), far: 0 });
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
const lift = e => { const p = press.get(e.pointerId); press.delete(e.pointerId); if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = joy.m = 0; joyEl.classList.remove('on'); } if (e.pointerId === eye.id) eye.id = null; if (p && e.type === 'pointerup' && p.far < 8 && performance.now() - p.t < 450 && !busy()) { want = false; world.tap(e.clientX, e.clientY); ui(); } };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => { e.preventDefault(); world.zoom(e.deltaY > 0 ? 1.08 : .93); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const KEY = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
addEventListener('keydown', e => {
  if (busy() || e.metaKey || e.ctrlKey || e.altKey) return; const k = KEY[e.code] || KEY[e.key];
  if (k) { e.preventDefault(); keys.add(k); if (want) { want = false; world.cancelAuto(); ui(); } if (hintT > 1.5) hintT = 1.5; return; }
  if (e.code === 'KeyE' && cand) reread(); else if (e.code === 'KeyF') hello(); else if (e.code === 'Space' && !e.target.closest('button,a,input')) { e.preventDefault(); act.click(); }
});
addEventListener('keyup', e => { keys.delete(KEY[e.code] || KEY[e.key]); }); addEventListener('blur', () => { keys.clear(); dropTouch(); });

function showHint() { hint.innerHTML = TOUCH ? '왼쪽을 끌어 걷고, 오른쪽을 끌어 둘러보세요.' : '방향키나 WASD로 걷고, 마우스로 끌어 둘러보세요.<br>F를 누르면 등불을 들어 인사해요.'; hint.classList.add('on'); hintT = 9; }
function hideHint() { hint.classList.remove('on'); hintT = 0; }

/* ── 문장·보관함·엔딩 ── */
function lock(on) { locked = !!on; root.classList.toggle('locked', locked); if (on) { keys.clear(); dropTouch(); setCand(null); } world.pause(locked); ui(); if (!on) resume(); }
collect = window.KatabasisCollect(DATA, {
  lock, restart, reduced: RM, touch: TOUCH, busy: () => !!pro || busyX || ended || !!meet,
  back() { ended = false; want = false; go(ROOMS.length - 2, [0, -20, Math.PI]); },
  who: () => dresser ? dresser.name() : '이름 없는 마법사',
  portrait: (w, h) => dresser ? dresser.portrait(w, h, 'front') : null,
  side: () => dresser ? dresser.portrait(256, 256, 'side') : null,
  zoneDone: key => { const z = DATA.zones.find(q => q.key === key); return !!z && z.quotes.every(q => seen.has(q.id)); },
  answered: key => { const i = ROOMS.findIndex(r => r.key === key); if (i >= 0 && i === room) next(); },
  scene(c, key, id, W, H) { const z = DATA.zones.find(q => q.key === key), cv = world.snapshot(SCENE[key], z.quotes.findIndex(q => q.id === id), W, H); if (!cv) return false; c.drawImage(cv, 0, 0, W, H); return true; }
});
const sync = () => { keptSet.clear(); collect.keptIds().forEach(i => keptSet.add(i)); }; collect.onChange(sync); sync();
function begin() { ended = false; want = false; meet = null; seen.clear(); room = 0; world.enter('gate'); world.hold(true); gb.forEach((b, k) => b.classList.toggle('on', !k)); ui(); collect.intro(() => dresser ? dresser.open('start', c => { world.dress(c); prologue(); }) : prologue()); }
/* 첫 장면: 한 줄씩 나타났다가 사라진다. 누르면 바로 넘어간다 */
const proEl = $('pro');
function prologue() {
  const ls = DATA.prologue || []; if (!ls.length) return start();
  proEl.innerHTML = ls.map((l, i) => `<span style="--d:${RM ? 0 : .35 + i * 1.5}s">${esc(l)}</span>`).join(''); proEl.hidden = false; void proEl.offsetWidth; proEl.classList.add('on'); Sound.bell(0); ui();
  pro = setTimeout(endPro, 1500 * ls.length + 1700);
}
function endPro() { if (!pro) return; clearTimeout(pro); pro = null; start(); proEl.classList.remove('on'); setTimeout(() => { if (!pro) proEl.hidden = true; }, 800); }
proEl.addEventListener('click', endPro);
addEventListener('keydown', e => { if (pro && !e.repeat && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); e.stopImmediatePropagation(); endPro(); } }, true);
function start() { world.hold(false); world.enter('gate'); title(ROOMS[0]); showHint(); ui(); }
function restart() { begin(); }

/* ── 탐험 중 오른쪽 위: 내 마법사 고치기 ── */
if (dresser) {
  const wb = document.createElement('button'); wb.type = 'button'; wb.className = 'wizb'; wb.id = 'wizb'; wb.setAttribute('aria-label', '내 마법사 꾸미기');
  wb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19h14"/><path d="M7.5 19 11 4.5c.2-.7 1.1-.8 1.5-.2L17 19"/><path d="M9.2 12.5h6.1"/><path d="M14.6 4.2l2.6-1.2"/></svg><span>내 마법사</span>';
  const barr = document.querySelector('.barr'); if (barr) barr.insertBefore(wb, barr.firstChild);
  wb.addEventListener('click', () => { if (busy() || collect.open()) return; lock(true); dresser.openEdit(c => { world.dress(c); lock(false); }); });
}

/* ── 함께 걷는 사람들 ── */
live = window.KatabasisLive(() => showLive());
function showLive() { const n = live.on ? live.count() : 0; liveEl.hidden = !n; if (n) { const h = live.here(room).length; liveEl.textContent = h ? `이 방에 다른 방문자 ${h}명` : `다른 방에 방문자 ${n}명`; } }

function size() { world.resize(innerWidth, innerHeight); } addEventListener('resize', size);
let last = 0, netT = 0;
function tick(dt) {
  T += dt; if (meet && (meet.t += dt) > (RM ? 0 : .3)) open(meet.id); if (ttlT > 0 && !busy() && (ttlT -= dt) <= 0) ttl.classList.remove('on'); if (hintT > 0 && !busy() && (hintT -= dt) <= 0) hideHint();
  if (ended) return; world.update(dt, T); setCand(busy() ? null : world.nearLight());
  if ((netT += dt) > .12) { netT = 0; const p = world.pos(), r2 = v => Math.round(v * 20) / 20; if (!pro && !root.classList.contains('intro-on')) live.set({ r: room, x: r2(p.x), z: r2(p.z), f: r2(Math.atan2(Math.sin(p.f), Math.cos(p.f))), w: waves, u: keptSet.size }); world.guests(live.here(room)); showLive(); }
}
function frame(now) { const dt = Math.min(.05, Math.max(0, (now - (last || now)) / 1000)); last = now; tick(dt); if (!ended && !document.hidden) world.render(); requestAnimationFrame(frame); }
window.__walk = { world, collect, live, tick, go, seen, get room() { return room; }, get meet() { return meet; }, get ended() { return ended; }, get want() { return want; }, get busy() { return busy(); } };
size(); begin(); requestAnimationFrame(frame);
})();
