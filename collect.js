/*
 * 지옥 하강 산책 · 인트로, 문장 발견과 밑줄, 보관함, 레테 엔딩, 결과 카드, 도서 소개
 * 글은 모두 zones.js 에 있습니다. app.js 가 window.KatabasisCollect(DATA, app) 를 불러 씁니다.
 */
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const br = s => esc(s).replace(/\n/g, '<br>');
const two = n => (n < 10 ? '0' : '') + n;
const wait = ms => new Promise(r => setTimeout(r, ms));
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* 지옥마다 결과 카드의 색: 덧입히는 어둠, 지옥 이름 */
const PAL = {
  gate: { k: '12,10,8', c: '#d0b684' }, pride: { k: '12,11,9', c: '#cdae74' }, desire: { k: '16,9,9', c: '#dba996' },
  wrath: { k: '16,6,4', c: '#e59560' }, violence: { k: '12,4,4', c: '#d97a66' }, life: { k: '9,8,7', c: '#e4d3ac' }
};

/* 연필 선: 거의 곧지만 조금 떨리고, 군데군데 옅어지는 짧은 획들 */
function pencil(w, seed) {
  const R = rng(seed * 7919 + 13), out = [], step = 5, tilt = (R() - .5) * 1.4, p1 = R() * 6, p2 = R() * 6;
  for (const pass of [0, 1]) {
    const x0 = pass ? w * (.04 + R() * .1) : 0, x1 = pass ? w * (.8 + R() * .16) : w, dy = pass ? .9 : 0;
    const at = x => 3 + dy + tilt * (x / w - .5) + Math.sin(x * .021 + p1 + pass) * .55 + Math.sin(x * .067 + p2) * .25;
    let y = at(x0);
    for (let x = x0; x < x1; x += step) {
      const nx = Math.min(x1, x + step), ny = at(nx) + (R() - .5) * .35, edge = Math.min(1, (x - x0 + 6) / 22, (x1 - x + 6) / 22);
      out.push([x, y, nx + .4, ny, (pass ? .5 : .95) * (.7 + R() * .6) * (.6 + .4 * edge), (pass ? .28 : .74) * (.65 + R() * .5) * edge]); y = ny;
    }
  }
  return out;
}

window.KatabasisCollect = function (DATA, app) {
  const T = DATA.collect || {}, IN = DATA.intro || {}, EN = DATA.ending || {}, CD = DATA.card || {}, BK = DATA.book || {};
  const doc = document, body = doc.body, $ = id => doc.getElementById(id);
  const listeners = [];
  const placeOf = k => { const z = (DATA.zones || []).find(q => q.key === k) || {}; return [z.label, z.name].filter(Boolean).join(' · '); };

  const paras = ls => ls.reduce((a, l) => { if (l) a[a.length - 1].push(l); else if (a[a.length - 1].length) a.push([]); return a; }, [[]]).map(p => p.join(' '));
  const paraHTML = it => it.paras.map(p => `<span class="pa">${esc(p)}</span>`).join(' ');
  /* 문장 12개. 보관함에는 id만 저장하고 글은 늘 zones.js에서 읽는다: 목록에 없는 옛 문장은 다시 나타나지 않는다 */
  const ALL = []; (DATA.zones || []).forEach(z => (z.quotes || []).forEach(q => ALL.push({ id: q.id, lines: q.lines, card: q.card || q.lines, text: q.lines.filter(Boolean).join(' '), paras: paras(q.lines), page: q.page, cite: q.page + '쪽', zone: z.key, n: ALL.length })));
  const byId = id => ALL.find(q => q.id === id);

  /* ── 저장: 새로고침해도 남도록 localStorage. 막혀 있으면 이 창에서만 기억 ── */
  const KEY = 'katabasis-walk3d:underlined:v1';
  const store = {
    mem: {},
    get(k, d) { try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { } return store.mem[k] !== undefined ? store.mem[k] : d; },
    set(k, v) { store.mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  let kept = store.get(KEY, null);
  if (!Array.isArray(kept)) kept = [];
  kept = kept.filter((id, i, a) => byId(id) && a.indexOf(id) === i);
  const isKept = id => kept.includes(id);
  const save = () => { store.set(KEY, kept); updBadge(); listeners.forEach(f => f()); };

  /* ── 화면 요소 ── */
  const wrap = doc.createElement('div');
  wrap.innerHTML = `
<button class="arcb" id="arcb" type="button" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5C6.5 4.6 9.3 4.7 12 6.2c2.7-1.5 5.5-1.6 8-.7V19c-2.5-.9-5.3-.8-8 .7-2.7-1.5-5.5-1.6-8-.7z"/><path d="M12 6.2v13.5"/></svg><span>${esc(T.badge)} <b id="arcn">00</b></span></button>
<p class="toast" id="toast" role="status" aria-live="polite"></p>
<section class="ov intro" id="intro" aria-labelledby="introt">
  <h1 id="introt">${esc(IN.title)}</h1>
  <div class="ilines">${(IN.lines || []).map(l => l ? `<p>${esc(l)}</p>` : '<p class="isp" aria-hidden="true"></p>').join('')}</div>
  <button class="btn go" type="button" id="introGo">${esc(IN.button)}</button>
</section>
<div class="ov find" id="find" role="dialog" aria-modal="true" aria-labelledby="fq">
  <div class="fbox" id="fbox">
    <p class="fq" id="fq"></p>
    <p class="fc" id="fc"></p>
    <div class="fa">
      <button class="btn" type="button" id="fkeep">${esc(T.keep)}</button>
      <button class="btn ghost" type="button" id="fpass">${esc(T.pass)}</button>
    </div>
  </div>
  <div class="fask" id="fask" hidden>
    <p class="qz" id="qz"></p>
    <h2 class="qq" id="qq"></h2>
    <div class="qopts" id="qopts" role="radiogroup" aria-labelledby="qq"></div>
    <button class="btn qgo" type="button" id="qgo" disabled></button>
  </div>
</div>
<aside class="ov arch" id="arch" role="dialog" aria-modal="true" aria-labelledby="archt">
  <div class="apaper">
    <button class="ax" type="button" id="archx">${esc(T.close)}</button>
    <header class="ahead"><h2 id="archt">${esc(T.title)}</h2><p class="as">${esc(T.sub)}</p></header>
    <ol class="alist" id="alist"></ol>
    <p class="aempty" id="aempty">${br(T.empty)}</p>
  </div>
</aside>
<section class="ov end" id="end" aria-label="망각의 강, 레테">
  <canvas id="endc" aria-hidden="true"></canvas>
  <div class="epick" id="epick">
    <header class="eph" id="eph"></header>
    <div class="ecards" id="ecards" role="radiogroup" aria-labelledby="eph"></div>
    <p class="egb"><button class="txt" type="button" id="eback2">${esc(EN.goBack)}</button></p>
  </div>
  <div class="ebar" id="ebar"><button class="btn" type="button" id="ecross" disabled>${esc(EN.cross)}</button></div>
  <div class="echosen" id="echosen"></div>
  <div class="eback" id="eback"><p id="ebackt" aria-live="polite"></p></div>
  <div class="eres" id="eres">
    <div class="rtabs" role="tablist"><button type="button" class="chip sel" role="tab" aria-selected="true" data-v="rec">탐험 기록</button><button type="button" class="chip" role="tab" aria-selected="false" data-v="quote">문장 카드</button></div>
    <div class="rcard"><img id="rimg" alt="" width="1080" height="1920"><p class="rwait" id="rwait"></p></div>
    <div class="racts">
      <button class="btn" type="button" id="rsave">탐험 기록 저장하기</button>
      <button class="btn" type="button" id="rsave2">문장 카드 저장하기</button>
      <button class="btn rwide" type="button" id="rshare">${esc(CD.share)}</button>
      <button class="btn ghost" type="button" id="rother">${esc(CD.other)}</button>
      <button class="btn ghost" type="button" id="ragain">${esc(CD.again)}</button>
    </div>
    <div class="rlink" id="rlink" hidden><input id="rlinkv" readonly aria-label="공유 링크"></div>
    <section class="bk" id="bk">
      <p class="bl">${(BK.lead || []).map(esc).join('<br>')}</p>
      <p class="bt2">${(BK.tag || []).map(esc).join('<br>')}</p>
      <picture class="bcov"><source srcset="${esc((BK.cover || {}).webp || '')}" type="image/webp"><img src="${esc((BK.cover || {}).png || '')}" alt="${esc((BK.cover || {}).alt || '')}" width="640" height="895" loading="lazy"></picture>
      <p class="btt">${esc(BK.title || '')}</p>
      <p class="bko">《${esc(BK.ko || '')}》</p>
      <p class="bby">${esc(BK.by || '')}</p>
      <p class="bdt">${esc(BK.date || '')}</p>
      <p class="bab">${br(BK.about || '')}</p>
      <div class="bst" id="bst"></div>
      <p class="bsoon" id="bsoon"></p>
      <a class="btn ghost blk" id="blk" target="_blank" rel="noopener"></a>
      <p class="foot">${esc(BK.foot || '')}</p>
    </section>
  </div>
  <div class="rhold" id="rhold" role="dialog" aria-modal="true" aria-labelledby="rholdt" hidden><img id="rholdi" alt=""><p id="rholdt"></p><button class="btn ghost" type="button" id="rholdx">${esc(T.close)}</button></div>
</section>`;
  while (wrap.firstChild) body.appendChild(wrap.firstChild);
  const bar = doc.querySelector('.bar'), grp = doc.createElement('div'); grp.className = 'barr'; bar.appendChild(grp); grp.appendChild($('snd')); grp.appendChild($('arcb'));

  const arcb = $('arcb'), arcn = $('arcn'), toastEl = $('toast');
  function updBadge() { arcn.textContent = two(kept.length); arcb.setAttribute('aria-label', `${T.review}, ${kept.length}개`); }
  updBadge();
  let toastT = 0;
  function toast(msg, ms = 1900) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms); }

  /* ── 열린 창 쌓기: 맨 위 것만 닫는다 ── */
  const stack = [];
  let lastFocus = null;
  const focusOn = el => { try { el && el.focus({ preventScroll: true }); } catch (e) { } };
  function open(el, focus) {
    if (stack.includes(el)) return;
    toastEl.classList.remove('on');
    if (!stack.length) { lastFocus = doc.activeElement; app.lock(true); }
    stack.push(el); el.classList.add('on'); el.removeAttribute('aria-hidden');
    if (focus) setTimeout(() => { if (stack[stack.length - 1] === el) focusOn(focus); }, 60);
  }
  function close(el) {
    const i = stack.indexOf(el); if (i < 0) return;
    stack.splice(i, 1); el.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    if (!stack.length) { app.lock(false); focusOn(lastFocus); }
  }
  ['find', 'arch', 'intro', 'end'].forEach(id => $(id).setAttribute('aria-hidden', 'true'));

  /* ═════════════ 인트로: 한 화면, 버튼은 처음부터 ═════════════ */
  const intro = $('intro'), introGo = $('introGo');
  let introDone = null;
  function runIntro(done) { introDone = done; doc.documentElement.classList.add('intro-on'); open(intro, app.touch ? null : introGo); }
  introGo.addEventListener('click', () => { if (!introDone) return; const d = introDone; introDone = null; doc.documentElement.classList.remove('intro-on'); close(intro); d(); });

  /* ═════════════ 발견과 밑줄 ═════════════ */
  const find = $('find'), fbox = $('fbox'), fq = $('fq'), fc = $('fc'), fkeep = $('fkeep'), fpass = $('fpass');
  let fItem = null, fDone = null, fBusy = false;
  const linesHTML = ls => ls.map(l => l ? `<span class="ln">${esc(l)}</span>` : '<span class="gap" aria-hidden="true"></span>').join(' ');
  /* 가장 긴 줄이 화면에 들어오는 크기로. 휴대폰에서도 18px 아래로 내려가지 않는다 */
  function fitLines(el, avail, max) {
    el.style.fontSize = '20px'; let w = 1; el.querySelectorAll('.ln').forEach(l => { w = Math.max(w, l.offsetWidth); });
    const s = clamp(Math.floor(20 * avail / w * 10) / 10, 16, max); el.style.fontSize = s + 'px';
    el.classList.toggle('wrapok', s * w / 20 > avail + 1);
  }
  function strokes(el, seed, ms) {
    const ls = [...el.querySelectorAll('.ln')], tot = ls.reduce((a, l) => a + l.offsetWidth, 0) || 1; let t = 0;
    el.querySelectorAll('.pl').forEach(p => p.remove());
    ls.forEach((l, i) => {
      const w = l.offsetWidth, d = ms * w / tot, s = doc.createElement('span'); s.className = 'pl'; s.setAttribute('aria-hidden', 'true');
      s.innerHTML = `<svg width="${w}" height="8" viewBox="0 0 ${w} 8">${pencil(w, seed * 20 + i).map(p => `<path d="M${p[0].toFixed(1)} ${p[1].toFixed(2)}L${p[2].toFixed(1)} ${p[3].toFixed(2)}" stroke-width="${p[4].toFixed(2)}" opacity="${p[5].toFixed(2)}"/>`).join('')}</svg>`;
      l.appendChild(s);
      if (ms) { s.style.animation = `draw ${d.toFixed(0)}ms linear ${t.toFixed(0)}ms both`; t += d; }
    });
  }
  function showFind(item, focus) {
    fItem = item; fBusy = false;
    fq.innerHTML = linesHTML(item.lines); fc.textContent = `${T.book} ${item.cite}`;
    const vw = doc.documentElement.clientWidth;
    fitLines(fq, Math.min(600, vw - 48), vw < 600 ? 24 : 30);
    open(find, focus);
  }
  function discover(item, done) {
    if (stack.length) return;
    const it = byId(item.id); if (!it) return;
    fDone = done; fFromArch = false; hideAsk();
    const on = isKept(it.id);
    fkeep.hidden = on; fkeep.disabled = false; fpass.disabled = false; fpass.textContent = T.pass;
    showFind(it, on ? fpass : fkeep); if (on) strokes(fq, it.n, 0);
  }
  function reread(it) {
    fFromArch = true; fDone = null; fkeep.hidden = true; fpass.disabled = false; fpass.textContent = T.close;
    showFind(it, fpass); strokes(fq, it.n, 0);
  }
  let fFromArch = false;
  function endFind() {
    if (!find.classList.contains('on')) return;
    const it = fItem, z = it && !fFromArch && ZQ.find(q => q.key === it.zone);
    if (z && app.zoneDone && app.zoneDone(z.key)) { fBusy = false; showAsk(z); return; }
    const d = fDone; fDone = null; fItem = null; fBusy = false; close(find); d && d();
  }
  fpass.addEventListener('click', () => { if (!fBusy) endFind(); });
  fkeep.addEventListener('click', () => {
    if (!fItem || fBusy || isKept(fItem.id)) return;
    const it = fItem, ms = app.reduced ? 0 : 1000; fBusy = true; fkeep.disabled = true; fpass.disabled = true;
    strokes(fq, it.n, ms);
    setTimeout(() => { if (!isKept(it.id)) { kept.push(it.id); save(); } toast(T.kept); arcb.classList.remove('pulse'); void arcb.offsetWidth; arcb.classList.add('pulse'); }, ms + 30);
    setTimeout(endFind, ms + 450);
  });

  /* ═════════════ 지옥마다 하나의 질문: 두 문장을 모두 보면 같은 화면에서 이어진다 ═════════════ */
  const AKEY = 'katabasis-walk3d:answers:v1';
  let answers = store.get(AKEY, {}); if (!answers || typeof answers !== 'object') answers = {};
  const ZQ = (DATA.zones || []).filter(z => z.ask);
  Object.keys(answers).forEach(k => { const z = ZQ.find(q => q.key === k); if (!z || !z.ask.options.includes(answers[k])) delete answers[k]; });
  const fask = $('fask'), qz = $('qz'), qq = $('qq'), qopts = $('qopts'), qgo = $('qgo');
  let qZone = null, qPick = null;
  function showAsk(z) {
    qZone = z; qPick = answers[z.key] || null;
    qz.textContent = `${z.label} · ${z.name}`; qq.textContent = z.ask.q; qgo.textContent = z.ask.button;
    qopts.innerHTML = z.ask.options.map((t, i) => `<button type="button" class="chip qo${t === qPick ? ' sel' : ''}" role="radio" aria-checked="${t === qPick}" data-i="${i}">${esc(t)}</button>`).join('');
    qgo.disabled = !qPick; fbox.hidden = true; fask.hidden = false; find.classList.add('asking'); find.scrollTop = 0;
    setTimeout(() => focusOn(qopts.querySelector('.sel') || qopts.firstChild), 60);
  }
  qopts.addEventListener('click', e => { const b = e.target.closest('.qo'); if (!b || !qZone) return; qPick = qZone.ask.options[+b.dataset.i]; qopts.querySelectorAll('.qo').forEach(x => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', String(on)); }); qgo.disabled = false; });
  qgo.addEventListener('click', () => {
    if (!qZone || !qPick) return; answers[qZone.key] = qPick; store.set(AKEY, answers);
    const z = qZone; qZone = null; hideAsk(); fItem = null; fDone = null; close(find); app.answered && app.answered(z.key);
  });
  function hideAsk() { fask.hidden = true; fbox.hidden = false; find.classList.remove('asking'); }

  /* ═════════════ 보관함 ═════════════ */
  const arch = $('arch'), alist = $('alist'), aempty = $('aempty');
  function renderArch() {
    alist.innerHTML = kept.map(byId).map(k => `<li data-id="${esc(k.id)}"><blockquote>${paraHTML(k)}</blockquote><p class="am">${esc(placeOf(k.zone))}, ${esc(k.cite)}</p><div class="aa"><button type="button" data-r>${esc(T.reread)}</button><button type="button" data-x>${esc(T.remove)}</button></div></li>`).join('');
    aempty.hidden = kept.length > 0;
  }
  arcb.addEventListener('click', () => { if (arch.classList.contains('on')) { close(arch); return; } if (stack.length || (app.busy && app.busy())) return; renderArch(); open(arch, $('archx')); });
  $('archx').addEventListener('click', () => close(arch));
  arch.addEventListener('click', e => {
    if (e.target === arch) { close(arch); return; }
    const li = e.target.closest('li'); if (!li) return;
    const k = byId(li.dataset.id); if (!k) return;
    if (e.target.closest('[data-r]')) reread(k);
    else if (e.target.closest('[data-x]') && !li.classList.contains('gone')) { li.classList.add('gone'); setTimeout(() => { kept = kept.filter(x => x !== k.id); save(); renderArch(); toast(T.removed); }, app.reduced ? 0 : 350); }
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('rhold').hidden) { $('rhold').hidden = true; return; }
    const top = stack[stack.length - 1];
    if (top === find) { if (!fBusy && fask.hidden) endFind(); } else if (top === arch) close(arch);
  });

  /* ═════════════ 결과 카드: 1080×1920 ═════════════ */
  function figure(c, x, y, k, walk, ph, col, face = 1) {
    c.save(); c.translate(x, y); c.scale(face * k, k); c.translate(-20, -58);
    const bob = walk ? -Math.abs(Math.sin(ph)) * 1.5 : 0, a = walk ? Math.sin(ph) * .4 * walk : 0;
    c.translate(0, bob); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 3;
    for (const [lx, ang] of [[16.5, a], [23.5, -a]]) { c.beginPath(); c.moveTo(lx, 43); c.lineTo(lx - Math.sin(ang) * 14, 43 + Math.cos(ang) * 14); c.stroke(); }
    c.fillStyle = col; c.beginPath(); c.arc(20, 11, 6, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(14, 20); c.bezierCurveTo(17, 17, 23, 17, 26, 20); c.lineTo(29, 45); c.lineTo(11, 45); c.closePath(); c.fill();
    c.lineWidth = 2.2; c.beginPath(); c.moveTo(25, 23); c.lineTo(31, 33); c.stroke();
    c.strokeStyle = '#B69A68'; c.lineWidth = 1; c.beginPath(); c.moveTo(31, 33); c.lineTo(31, 35.5); c.stroke();
    c.fillStyle = '#e9b665'; c.fillRect(28.6, 35.5, 4.8, 6);
    c.restore();
  }

  const SERIF = '"Noto Serif KR","Nanum Myeongjo","AppleMyungjo",serif';
  async function fontsReady(text) {
    if (!doc.fonts || !doc.fonts.load) return;
    const s = text + CD.top + CD.title + CD.author + '0123456789쪽·';
    try { await Promise.race([Promise.all([300, 400, 500].map(w => doc.fonts.load(`${w} 60px "Noto Serif KR"`, s))), wait(3500)]); } catch (e) { }
  }
  /* ═════════════ 문장 카드: 문장을 만난 지옥의 풍경 위에 ═════════════ */
  async function makeQuoteCard(item) {
    await fontsReady(item.text + placeOf(item.zone));
    const W = 1080, H = 1920, cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), P = PAL[item.zone] || PAL.gate;
    c.fillStyle = '#0b0908'; c.fillRect(0, 0, W, H);
    // 문장을 발견한 지옥의 풍경. 등불을 든 사람도 그 안에 서 있다
    let drawn = false;
    try { drawn = app.scene(c, item.zone, item.id, W, H); } catch (e) { drawn = false; }
    if (!drawn) figure(c, W / 2, 1480, 2.3, 0, 0, '#e8dfcd');
    let g = c.createLinearGradient(0, 0, 0, H);
    for (const [o, a] of [[0, .72], [.12, .66], [.3, .7], [.54, .62], [.66, .12], [.78, .06], [.86, .55], [1, .88]]) g.addColorStop(o, `rgba(${P.k},${a})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(232,223,205,.72)'; c.font = `400 34px ${SERIF}`; c.fillText(CD.top, W / 2, 284);
    c.fillStyle = P.c; c.font = `500 42px ${SERIF}`; c.fillText(placeOf(item.zone), W / 2, 362);
    // 문장
    const ls = item.card, maxW = 920, boxTop = 430, boxH = 770, n = ls.filter(Boolean).length, rows = n + (ls.length - n) * .55, lead = n <= 3 ? 2 : n <= 5 ? 1.9 : 1.74; let size = 74, lh = 0, ww = [];
    for (; size > 34; size--) { c.font = `400 ${size}px ${SERIF}`; lh = size * lead; ww = ls.map(l => c.measureText(l).width); if (Math.max(...ww) <= maxW && rows * lh <= boxH) break; }
    const y0 = boxTop + (boxH - rows * lh) / 2 + size * 1.1; let row = 0;
    ls.forEach((l, i) => {
      if (!l) { row += .55; return; }
      const y = y0 + row++ * lh, k = 2.6, uw = ww[i] + 12;
      c.fillStyle = '#f3ebda'; c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 16; c.fillText(l, W / 2, y); c.shadowBlur = 0;
      c.lineCap = 'round'; c.strokeStyle = '#d9cdb6';
      for (const p of pencil(uw / k, item.n * 20 + i)) { c.globalAlpha = p[5]; c.lineWidth = p[4] * k * .85; c.beginPath(); c.moveTo(W / 2 - uw / 2 + p[0] * k, y + size * .3 + p[1] * k); c.lineTo(W / 2 - uw / 2 + p[2] * k, y + size * .3 + p[3] * k); c.stroke(); }
      c.globalAlpha = 1;
    });
    c.fillStyle = 'rgba(240,232,214,.92)'; c.font = `400 36px ${SERIF}`; c.fillText(`${CD.title} ${item.cite}`, W / 2, 1640);
    c.fillStyle = 'rgba(232,223,205,.7)'; c.font = `400 30px ${SERIF}`; c.fillText(CD.author, W / 2, 1694);
    return cv;
  }
  /* ═════════════ 귀환 보고서: 지옥 원정대원이 돌아와 남기는 보고서 한 장 ═════════════ */
  const CINZEL = '"Cinzel","Cormorant Garamond",serif', CORM = '"Cormorant Garamond",serif', SCRIPT = '"Pinyon Script","Cormorant Garamond",cursive';
  const INK = '#2a221d', RED = '#9b1f2a', MUTE = '#7b6c60';
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function reportNo(item) { let h = 0; for (const ch of String(item.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const r = (h ^ (Date.now() & 0xffff)) % 10000; return `KTB-${String(item.n || 0).padStart(2, '0')}-${String(r).padStart(4, '0')}`; }
  function spaced(c, txt, x, y, sp) { const ws = [...txt].map(ch => c.measureText(ch).width), tw = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1); let px = c.textAlign === 'center' ? x - tw / 2 : c.textAlign === 'right' ? x - tw : x; const al = c.textAlign; c.textAlign = 'left'; [...txt].forEach((ch, i) => { c.fillText(ch, px, y); px += ws[i] + sp; }); c.textAlign = al; }
  // 분필 자국: 앨리스와 피터가 바닥에 그리던 원과 논리 기호
  function chalk(c, W, H, seed) {
    const R = rng(seed * 31 + 7); c.save(); c.strokeStyle = 'rgba(235,228,214,.16)'; c.fillStyle = 'rgba(235,228,214,.16)'; c.lineCap = 'round';
    for (const [x, y, r] of [[W * .12, H * .1, 150], [W * .9, H * .9, 190]]) {
      for (let k = 0; k < 2; k++) { c.lineWidth = 3 + R() * 2; c.beginPath(); for (let t = 0; t <= TAU + .05; t += .05) { const rr2 = r - k * 26 + Math.sin(t * 7 + R()) * 2.5; c.lineTo(x + Math.cos(t) * rr2, y + Math.sin(t) * rr2); } c.stroke(); }
      c.lineWidth = 2.5; c.beginPath(); for (let i = 0; i < 6; i++) { const t = i / 5 * TAU * 2 - Math.PI / 2; c.lineTo(x + Math.cos(t * 1.2) * (r - 30), y + Math.sin(t * 1.2) * (r - 30)); } c.stroke();
    }
    c.font = `400 52px ${CORM}`; c.textAlign = 'center';
    for (const [t, x, y, a] of [['∀x', .86, .07, -.2], ['P → Q', .1, .93, .15], ['¬(A ∧ ¬A)', .3, .045, -.06], ['∃', .06, .3, .1], ['⊢', .95, .42, -.1]]) { c.save(); c.translate(W * x, H * y); c.rotate(a); c.fillText(t, 0, 0); c.restore(); }
    c.restore();
  }
  function stamp(c, x, y, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = .82; c.strokeStyle = RED; c.fillStyle = RED;
    c.lineWidth = 6; rr(c, -170, -66, 340, 132, 14); c.stroke(); c.lineWidth = 2; rr(c, -156, -52, 312, 104, 8); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 52px ${SERIF}`; spaced(c, '귀환 완료', 0, -8, 10);
    c.font = `600 19px ${CINZEL}`; spaced(c, 'RETURNED FROM HELL', 0, 34, 2);
    // 잉크가 덜 묻은 자리
    c.globalCompositeOperation = 'destination-out'; const R = rng(77);
    for (let i = 0; i < 260; i++) { c.globalAlpha = .25 + R() * .6; c.beginPath(); c.arc((R() - .5) * 360, (R() - .5) * 150, R() * 4 + .6, 0, TAU); c.fill(); }
    c.restore();
  }
  async function makeRecord(item) {
    const place = placeOf(item.zone);
    await fontsReady(item.text + place + (app.who ? app.who() : '') + Object.values(answers).join('') + (DATA.zones || []).map(z => z.ask ? z.ask.label : '').join('') + '모든지옥을지나당신은다시돌아왔습니다그리고가져온단하나의문장탐험기록이름없는마법사' + '귀환보고서지옥원정대케임브리지대학교도달지점동행앨리스피터치른대가남은수명의절반귀환일돌아와서도자꾸떠오르는문장보고자서명확인본부완료');
    try { await Promise.race([Promise.all([doc.fonts.load(`600 60px "Cinzel"`, 'KATABASIS EXPEDITION RETURNED FROM HELL'), doc.fonts.load(`italic 400 40px "Cormorant Garamond"`, 'Report of Return from the Underworld ∀∃¬→∧⊢PQAx'), doc.fonts.load(`700 52px "Noto Serif KR"`, '귀환 완료')]), wait(2500)]); } catch (e) { }
    const W = 1080, H = 1920, cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    // 바깥: 문장을 만난 지옥의 풍경 위에 분필 자국
    c.fillStyle = '#0b0908'; c.fillRect(0, 0, W, H);
    try { app.scene(c, item.zone, item.id, W, H); } catch (e) { }
    let g = c.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(10,7,6,.62)'); g.addColorStop(1, 'rgba(4,3,3,.93)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    chalk(c, W, H, item.n);
    // 보고서 종이: 살짝 기울어져 있고 위에 집게
    const pw = 900, ph = 1600, px = (W - pw) / 2, py = 170;
    c.save(); c.translate(W / 2, py + ph / 2); c.rotate(-.012); c.translate(-W / 2, -(py + ph / 2));
    c.save(); c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 50; c.shadowOffsetY = 22; c.fillStyle = '#e9e1d0'; c.fillRect(px + 10, py + 10, pw, ph); c.restore();
    const pg = c.createLinearGradient(px, py, px + pw, py + ph); pg.addColorStop(0, '#f5f0e4'); pg.addColorStop(1, '#ebe2cf'); c.fillStyle = pg; c.fillRect(px, py, pw, ph);
    for (let i = 0; i < 2000; i++) { const R = rng(i * 13 + 5); c.fillStyle = `rgba(110,85,50,${R() * .05})`; c.fillRect(px + R() * pw, py + R() * ph, 1.5, 1.5); }
    const L = px + 70, Rr = px + pw - 70; let y = py + 120;
    c.textBaseline = 'alphabetic';
    // 머리말
    const nm = app.who ? app.who() : '이름 없는 마법사';
    c.textAlign = 'left'; c.fillStyle = RED; c.font = `600 22px ${CINZEL}`; spaced(c, 'KATABASIS EXPEDITION', L, y, 5);
    c.textAlign = 'right'; c.fillStyle = MUTE; c.font = `500 22px ${CINZEL}`; c.fillText(`No. ${reportNo(item)}`, Rr, y);
    y += 22; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.moveTo(L, y); c.lineTo(Rr, y); c.stroke();
    // 제목: 이름의 지옥 탐험 기록
    y += 70; c.textAlign = 'left'; c.fillStyle = INK; c.font = `500 44px ${SERIF}`; c.fillText(`${nm}의`, L, y);
    y += 92; c.font = `700 84px ${SERIF}`; spaced(c, '지옥 탐험 기록', L - 4, y, 6);
    y += 50; c.fillStyle = MUTE; c.font = `400 28px ${SERIF}`; c.fillText('모든 지옥을 지나, 당신은 다시 돌아왔습니다.', L, y);
    y += 30; c.lineWidth = 5; c.beginPath(); c.moveTo(L, y); c.lineTo(Rr, y); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.moveTo(L, y + 10); c.lineTo(Rr, y + 10); c.stroke();
    // 직접 꾸민 마법사: 등불빛 동그라미 안에
    const ptop = y + 26, pH = 270, pcx = W / 2;
    const glow = c.createRadialGradient(pcx, ptop + pH * .55, 10, pcx, ptop + pH * .55, pH * .62); glow.addColorStop(0, 'rgba(233,182,101,.38)'); glow.addColorStop(1, 'rgba(233,182,101,0)'); c.fillStyle = glow; c.fillRect(L, ptop, Rr - L, pH);
    let pic = null; try { pic = app.portrait ? app.portrait(560, 560) : null; } catch (e) { pic = null; }
    if (pic) c.drawImage(pic, pcx - pH * .5, ptop, pH, pH); else figure(c, pcx, ptop + pH - 30, 3.4, 0, 0, '#3a2a22');
    c.textAlign = 'center'; c.fillStyle = INK; c.font = `500 26px ${SERIF}`; c.fillText(nm, pcx, ptop + pH + 26);
    y = ptop + pH + 44;
    // 다섯 지옥에서 고른 것
    const AN = answers, rows = (DATA.zones || []).filter(z => z.ask).map(z => [z.ask.label, AN[z.key] || '—']);
    const rowH = 54, lx = L + 290;
    rows.forEach(([k, v], i) => {
      const yy = y + rowH * (i + 1) - 20;
      c.textAlign = 'left'; c.fillStyle = RED; c.font = `600 24px ${SERIF}`; c.fillText(k, L + 6, yy);
      let fs = 30; c.font = `500 ${fs}px ${SERIF}`; while (c.measureText(v).width > Rr - lx - 6 && fs > 20) { fs--; c.font = `500 ${fs}px ${SERIF}`; }
      c.fillStyle = INK; c.fillText(v, lx, yy);
      c.strokeStyle = 'rgba(42,34,29,.35)'; c.lineWidth = 1; c.setLineDash([3, 5]); c.beginPath(); c.moveTo(L, y + rowH * (i + 1)); c.lineTo(Rr, y + rowH * (i + 1)); c.stroke(); c.setLineDash([]);
    });
    c.strokeStyle = 'rgba(42,34,29,.35)'; c.beginPath(); c.moveTo(lx - 24, y + 8); c.lineTo(lx - 24, y + rowH * rows.length); c.stroke();
    y += rowH * rows.length + 66;
    // 가져온 단 하나의 문장
    c.textAlign = 'left'; c.fillStyle = INK; c.font = `600 28px ${SERIF}`; c.fillText('그리고 당신이 지옥에서 가져온 단 하나의 문장', L, y);
    const citeY = py + ph - 118, qTop = y + 30, qH = citeY - 56 - qTop, qx = L + 40, maxW = Rr - qx - 10;
    c.fillStyle = RED; c.fillRect(L + 4, qTop, 6, qH);
    const ls = item.card, n = ls.filter(Boolean).length, nr = n + (ls.length - n) * .5; let size = 44, lh = 0, ww = [];
    for (; size > 20; size--) { c.font = `500 ${size}px ${SERIF}`; lh = size * 1.55; ww = ls.map(l => c.measureText(l).width); if (Math.max(...ww) <= maxW && nr * lh <= qH - 10) break; }
    let ty = Math.max(qTop + size * 1.05, qTop + (qH - nr * lh) / 2 + size * 1.02), row = 0;
    ls.forEach((l, i) => {
      if (!l) { row += .5; return; }
      const yy = ty + row++ * lh; c.fillStyle = INK; c.font = `500 ${size}px ${SERIF}`; c.fillText(l, qx, yy);
      const k = 2.2, uw = ww[i] + 8; c.lineCap = 'round'; c.strokeStyle = 'rgba(155,31,42,.55)';
      for (const p of pencil(uw / k, item.n * 20 + i)) { c.globalAlpha = p[5]; c.lineWidth = p[4] * k * .8; c.beginPath(); c.moveTo(qx - 4 + p[0] * k, yy + size * .3 + p[1] * k); c.lineTo(qx - 4 + p[2] * k, yy + size * .3 + p[3] * k); c.stroke(); }
      c.globalAlpha = 1;
    });
    y = citeY; c.textAlign = 'left'; c.fillStyle = MUTE; c.font = `400 26px ${SERIF}`; c.fillText(`${CD.title} ${item.cite} · ${CD.author}`, qx, y);
    stamp(c, Rr - 140, py + ph - 58, -.12);
    c.restore();
    // 집게
    const clx = W / 2;
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
    const mg = c.createLinearGradient(0, py - 40, 0, py + 70); mg.addColorStop(0, '#3a3a3e'); mg.addColorStop(.5, '#141416'); mg.addColorStop(1, '#2a2a2e'); c.fillStyle = mg;
    c.beginPath(); c.moveTo(clx - 150, py - 6); c.lineTo(clx + 150, py - 6); c.lineTo(clx + 132, py + 62); c.lineTo(clx - 132, py + 62); c.closePath(); c.fill(); c.restore();
    c.strokeStyle = '#c9ccd2'; c.lineWidth = 7; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(clx + s * 104, py + 4); c.quadraticCurveTo(clx + s * 112, py - 80, clx + s * 70, py - 96); c.stroke(); }
    c.beginPath(); c.moveTo(clx - 70, py - 96); c.lineTo(clx + 70, py - 96); c.stroke();
    // 종이 아래
    c.textAlign = 'center'; c.fillStyle = 'rgba(240,226,206,.85)'; c.font = `400 30px ${SERIF}`; c.fillText(`${CD.author} 장편소설 ${CD.title}`, W / 2, py + ph + 100);
    return cv;
  }
  const toBlob = cv => new Promise(res => { try { cv.toBlob(b => res(b), 'image/png'); } catch (e) { res(null); } });

  /* ═════════════ 엔딩: 망각의 강, 레테 ═════════════ */
  const end = $('end'), endc = $('endc'), ectx = endc.getContext('2d'), epick = $('epick'), eph = $('eph'), ecards = $('ecards'), ebar = $('ebar'), ecross = $('ecross'), echosen = $('echosen'), eback = $('eback'), ebackt = $('ebackt'), eres = $('eres');
  const E = { on: false, phase: '', t: 0, ch: { x: -60, walk: 0, ph: 0, cross: 0 }, light: 0, raf: 0, last: 0, timers: [], choice: null, blob: null, url: '', seq: 0 };
  const later = (ms, f) => { const h = setTimeout(f, app.reduced ? Math.min(ms, 60) : ms); E.timers.push(h); return h; };
  const clearT = () => { E.timers.forEach(clearTimeout); E.timers = []; };
  let EW = 1, EH = 1, ER = 1;
  function esize() { EW = Math.max(1, innerWidth); EH = Math.max(1, innerHeight); ER = Math.min(devicePixelRatio || 1, 2); endc.width = Math.round(EW * ER); endc.height = Math.round(EH * ER); }
  addEventListener('resize', () => { if (E.on) esize(); });

  function drawEnd(dt) {
    const c = ectx, W = EW, H = EH, t = E.t, k = H / 800;
    c.setTransform(ER, 0, 0, ER, 0, 0);
    const hz = H * .5, gy = H * .8, ch = E.ch, cr = ease(clamp(ch.cross, 0, 1));
    const lx = W * (W / H < .8 ? .7 : .64), ly = hz - 4;
    // 하늘: 차가운 어둠, 빛 쪽만 조금 따뜻하게
    let g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#050608'); g.addColorStop(1, '#171a1d'); c.fillStyle = g; c.fillRect(0, 0, W, hz + 1);
    const L = .35 + E.light * .65 + cr * .8, pul = 1 + .04 * Math.sin(t * 1.3);
    g = c.createRadialGradient(lx, ly, 0, lx, ly, H * (.45 + cr * .5) * pul); g.addColorStop(0, `rgba(236,214,170,${.3 * L})`); g.addColorStop(.35, `rgba(200,180,150,${.1 * L})`); g.addColorStop(1, 'rgba(200,180,150,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 먼 강변
    c.fillStyle = '#0b0d0f'; c.beginPath(); c.moveTo(0, hz + 2);
    for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, hz + 2 - (Math.sin(x * .013) * 3 + Math.sin(x * .041 + 1) * 2 + (Math.abs(x - lx) < 120 ? 0 : 4)) * k);
    c.lineTo(W, hz + 8); c.lineTo(0, hz + 8); c.fill();
    // 수면
    g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#0d1013'); g.addColorStop(.5, '#07090b'); g.addColorStop(1, '#030405'); c.fillStyle = g; c.fillRect(0, hz + 6, W, H - hz);
    // 빛의 물그림자
    c.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 26; j++) {
      const yy = hz + 8 + j * j * .8 * k, w = (6 + j * 2.2) * k * (1 + cr), o = Math.sin(t * .8 + j * 1.7) * 6 * k;
      c.fillStyle = `rgba(236,214,170,${(.16 - j * .005) * L})`; c.fillRect(lx - w / 2 + o, yy, w, 1.2 * k);
    }
    c.fillStyle = `rgba(255,244,220,${.7 * L})`; c.beginPath(); c.arc(lx, ly - 2 * k, (2.4 + cr * 5) * k, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    // 고요한 잔물결
    c.strokeStyle = 'rgba(150,165,175,.07)'; c.lineWidth = 1; c.beginPath();
    for (let j = 0; j < 14; j++) { const yy = hz + 14 + j * j * 1.6 * k; const sp = 8 + j * 3, len = 30 + j * 10; for (let x = -len; x < W + len; x += 120 + j * 20) { const xx = x + ((t * sp + j * 37) % (120 + j * 20)); c.moveTo(xx, yy); c.lineTo(xx + len, yy); } }
    c.stroke();
    // 강을 건너는 디딤돌: 빛 쪽으로 멀어진다
    const sx = W * .36, path = u => ({ x: lerp(sx + 30 * k, lx, Math.pow(u, .8)), y: lerp(gy + 2 * k, ly + 6 * k, Math.pow(u, .55)) });
    for (let j = 1; j <= 16; j++) {
      const u = j / 17, p = path(u), s = (1 - Math.pow(u, .55)) * 26 * k + 2;
      c.fillStyle = `rgba(60,58,54,${.55 - u * .3})`; c.beginPath(); c.ellipse(p.x, p.y, s, s * .28, 0, 0, TAU); c.fill();
      c.fillStyle = `rgba(236,214,170,${.06 * L})`; c.fillRect(p.x - s * .7, p.y - s * .14, s * 1.4, 1);
    }
    // 이쪽 강가
    c.fillStyle = '#14120f'; c.beginPath(); c.moveTo(-10, gy - 4 * k);
    c.lineTo(sx - 40 * k, gy - 6 * k); c.quadraticCurveTo(sx + 10 * k, gy - 3 * k, sx + 40 * k, gy + 6 * k); c.lineTo(sx + 10 * k, H); c.lineTo(-10, H); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(182,154,104,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-10, gy - 4 * k); c.lineTo(sx - 40 * k, gy - 6 * k); c.quadraticCurveTo(sx + 10 * k, gy - 3 * k, sx + 40 * k, gy + 6 * k); c.stroke();
    // 안개
    for (let j = 0; j < 7; j++) {
      const mx = ((t * (6 + j * 2) * k + j * W / 4) % (W + 600)) - 300, my = hz + (20 + j * 26) * k;
      const mg = c.createRadialGradient(mx, my, 0, mx, my, 260 * k); mg.addColorStop(0, 'rgba(140,148,156,.07)'); mg.addColorStop(1, 'rgba(140,148,156,0)');
      c.fillStyle = mg; c.save(); c.translate(mx, my); c.scale(1, .3); c.translate(-mx, -my); c.fillRect(mx - 260 * k, my - 260 * k, 520 * k, 520 * k); c.restore();
    }
    // 사람
    let px, py, sc = 1.25 * k, al = 1;
    if (ch.cross > 0) { const p = path(cr * .98); px = p.x; py = p.y; sc *= lerp(1, .16, Math.pow(cr, .7)); al = 1 - clamp((cr - .8) / .2, 0, 1); }
    else { px = ch.x; py = gy - 4 * k; }
    if (al > .01) {
      c.globalAlpha = al;
      g = c.createRadialGradient(px + 14 * sc, py - 30 * sc, 0, px + 14 * sc, py - 30 * sc, 90 * sc); g.addColorStop(0, 'rgba(233,182,101,.25)'); g.addColorStop(1, 'rgba(233,182,101,0)'); c.fillStyle = g; c.fillRect(px - 120 * sc, py - 130 * sc, 260 * sc, 220 * sc);
      if (E.side) { const S = 96 * sc, bob = -Math.abs(Math.sin(ch.ph)) * 2.5 * sc * ch.walk; c.drawImage(E.side, px - S / 2, py - S * .86 + bob, S, S); } else figure(c, px, py, sc, ch.walk, ch.ph, '#e8dfcd', 1);
      c.globalAlpha = 1;
    }
    // 아래쪽 어둠
    g = c.createLinearGradient(0, H * .82, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(0, H * .82, W, H * .18);
  }

  function eloop(now) {
    if (!E.on) return;
    const dt = Math.min(.05, Math.max(0, (now - (E.last || now)) / 1000)); E.last = now; E.t += dt;
    const ch = E.ch;
    if (E.phase === 'cross') {
      ch.cross = Math.min(1.02, ch.cross + dt / (app.reduced ? .2 : 2.2)); ch.walk = 1; ch.ph += dt * 9;
      if (ch.cross >= 1 && !E.crossed) { E.crossed = true; brighten(); }
    } else {
      const target = EW * .36 - 6;
      if (ch.x < target) { ch.x = Math.min(target, ch.x + dt * 92 * EH / 800); ch.walk = lerp(ch.walk, 1, dt * 8); ch.ph += dt * 8; } else ch.walk = lerp(ch.walk, 0, dt * 8);
    }
    E.light = lerp(E.light, .7, dt * .6);
    if (!E.hidden) drawEnd(dt);
    E.raf = requestAnimationFrame(eloop);
  }
  function setPhase(p) { E.phase = p; end.dataset.phase = p; }
  function startEnding() {
    if (E.on) return;
    clearT(); try { E.side = app.side ? app.side() : null; } catch (e) { E.side = null; } E.on = true; E.t = 0; E.light = .25; E.ch = { x: -20, walk: 1, ph: 0, cross: 0 };
    esize(); reset(); showPick(); open(end, null);
    E.last = 0; cancelAnimationFrame(E.raf); E.raf = requestAnimationFrame(eloop);
  }
  function reset() { E.crossed = false; E.hidden = false; echosen.innerHTML = ''; echosen.classList.remove('on', 'from'); eback.classList.remove('on', 'txt'); eres.classList.remove('on'); eres.scrollTop = 0; $('rhold').hidden = true; $('rlink').hidden = true; }
  function showPick() {
    setPhase('pick');
    const none = !kept.length, list = none ? ALL : kept.map(byId);
    eph.innerHTML = (none ? EN.headNone : EN.head).map(l => l ? `<p>${esc(l.replace('{N}', kept.length))}</p>` : '<p class="isp" aria-hidden="true"></p>').join('');
    ecards.innerHTML = list.map((k, i) => `<button type="button" class="ec" role="radio" aria-checked="false" data-i="${i}" style="--d:${(app.reduced ? 0 : .35 + Math.min(i, 6) * .07).toFixed(2)}s"><span class="et">${paraHTML(k)}</span><span class="ez">${esc(placeOf(k.zone))}, ${esc(k.cite)}</span></button>`).join('');
    E.list = list; E.choice = null; ecross.disabled = true;
    ecards.classList.remove('picked'); epick.classList.remove('melting'); ebar.classList.remove('out'); epick.classList.add('on'); epick.scrollTop = 0;
  }
  ecards.addEventListener('click', e => {
    const b = e.target.closest('.ec'); if (!b || E.phase !== 'pick') return;
    E.choice = E.list[+b.dataset.i];
    ecards.querySelectorAll('.ec').forEach(x => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', String(on)); });
    ecards.classList.add('picked'); ecross.disabled = false;
  });
  $('eback2').addEventListener('click', () => { if (E.phase !== 'pick') return; finishEnding(); app.back(); });
  ecross.addEventListener('click', () => {
    if (!E.choice || E.phase !== 'pick') return;
    const sel = ecards.querySelector('.ec.sel'); if (!sel) return;
    setPhase('melt'); epick.classList.add('melting'); ebar.classList.add('out'); ecross.disabled = true;
    let i = 0; ecards.querySelectorAll('.ec:not(.sel)').forEach(x => { x.style.setProperty('--m', (i++ % 5 * .07).toFixed(2) + 's'); });
    /* 남은 한 문장이 가운데로. 여기까지 2초 안 */
    later(650, () => {
      const r = sel.getBoundingClientRect(), er = end.getBoundingClientRect();
      echosen.innerHTML = `<p class="ct">${linesHTML(E.choice.lines)}</p>`;
      echosen.style.setProperty('--fy', (r.top + r.height / 2 - er.top - er.height * .27) + 'px');
      fitLines(echosen.firstChild, Math.min(560, er.width - 48), 24);
      echosen.classList.add('from', 'on'); sel.style.visibility = 'hidden'; void echosen.offsetWidth; echosen.classList.remove('from');
      epick.classList.remove('on');
    });
    later(1750, () => { E.ch.x = EW * .36 - 6; E.ch.cross = .001; setPhase('cross'); });
  });
  function brighten() {
    setPhase('back');
    ebackt.innerHTML = EN.back.map((l, i) => `<span style="--d:${(.3 + i * .7).toFixed(1)}s">${esc(l)}</span>`).join('');
    eback.classList.add('on', 'txt');
    const seq = ++E.seq, item = E.choice;
    Object.values(E.cards || {}).forEach(k => k.url && URL.revokeObjectURL(k.url)); E.cards = {}; E.view = 'rec'; showTab('rec');
    $('rimg').removeAttribute('src'); $('rwait').hidden = false; $('rwait').textContent = '탐험 기록을 만드는 중…';
    later(1300, () => { E.hidden = true; echosen.classList.remove('on'); (async () => {
      for (const [k, fn] of [['rec', makeRecord], ['quote', makeQuoteCard]]) {
        const cv = await fn(item), b = await toBlob(cv); if (seq !== E.seq) return;
        E.cards[k] = { blob: b, url: b ? URL.createObjectURL(b) : '', data: cv.toDataURL('image/png') };
        if (E.view === k) paint();
      }
    })().catch(() => { $('rwait').textContent = '카드를 만들지 못했어요. 다른 문장 선택하기를 눌러 다시 시도해 주세요.'; }); });
    later(3500, toResult);
  }
  const rtabs = doc.querySelector('.rtabs');
  function showTab(v) { E.view = v; rtabs.querySelectorAll('[data-v]').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('sel', on); b.setAttribute('aria-selected', String(on)); }); paint(); }
  function paint() {
    const k = (E.cards || {})[E.view], img = $('rimg'), item = E.choice;
    if (!k) { img.removeAttribute('src'); $('rwait').hidden = false; $('rwait').textContent = E.view === 'rec' ? '탐험 기록을 만드는 중…' : '문장 카드를 만드는 중…'; return; }
    img.alt = E.view === 'rec' ? `${app.who ? app.who() : ''}의 지옥 탐험 기록` : `${item ? placeOf(item.zone) + ': ' + item.text : ''}`; img.src = k.data; $('rwait').hidden = true;
  }
  rtabs.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) showTab(b.dataset.v); });
  function toResult() { if (E.phase !== 'back') return; setPhase('result'); eres.classList.add('on'); later(1300, () => eback.classList.remove('on', 'txt')); }

  /* ── 저장과 공유. Claude 링크 안에서는 페이지가 직접 내려받기·공유 창을 열 수 없어 다른 길을 쓴다 ── */
  const framed = !!window.claude || (() => { try { return window.top !== window; } catch (e) { return true; } })();
  const inApp = /Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|Line\//i.test(navigator.userAgent);
  let dl = null;
  try { if (window.claude && claude.use) claude.use('downloads').then(d => { dl = d; }, () => { }); } catch (e) { }
  const NAMES = { rec: 'katabasis-expedition-record.png', quote: CD.fileName };
  const cardFile = (v = 'rec') => { const k = (E.cards || {})[v]; try { return k && k.blob && window.File ? new File([k.blob], NAMES[v], { type: 'image/png' }) : null; } catch (e) { return null; } };
  const canFile = f => { try { return !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
  function hold(v) { const k = E.cards[v]; $('rholdi').src = k.data; $('rholdi').alt = v === 'rec' ? '지옥 탐험 기록' : '문장 카드'; $('rholdt').textContent = app.touch ? CD.hold : CD.holdPc; $('rhold').hidden = false; focusOn($('rholdx')); }
  $('rholdx').addEventListener('click', () => { $('rhold').hidden = true; focusOn($('rsave')); });
  async function saveCard(v) {
    const k = (E.cards || {})[v]; if (!k) { toast('카드를 만드는 중이에요'); return; }
    if (E.view !== v) showTab(v);
    if (dl && k.blob) { try { await dl.save({ filename: NAMES[v], data: k.blob }); toast('이미지를 저장했습니다'); } catch (e) { hold(v); } return; }
    if (framed) return hold(v);
    const f = cardFile(v);
    if (app.touch && canFile(f)) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    if (inApp || !k.url) return hold(v);
    const a = doc.createElement('a'); a.href = k.url; a.download = NAMES[v]; body.appendChild(a); a.click(); a.remove(); toast('이미지를 저장했습니다');
  }
  $('rsave').addEventListener('click', () => saveCard('rec'));
  $('rsave2').addEventListener('click', () => saveCard('quote'));
  const shareUrl = () => /^https:\/\//.test(CD.shareUrl || '') ? CD.shareUrl : framed ? CD.artifactUrl : location.href.split('#')[0];
  async function copyLink(url) {
    try { await navigator.clipboard.writeText(url); toast(CD.copied); return; } catch (e) { }
    const v = $('rlinkv'); $('rlink').hidden = false; v.value = url; v.focus(); v.select();
    try { if (doc.execCommand('copy')) { toast(CD.copied); return; } } catch (e) { }
    toast('링크를 길게 눌러 복사해 주세요');
  }
  $('rshare').addEventListener('click', async () => {
    const url = shareUrl(), text = `${CD.shareText}\n\n“${E.choice ? E.choice.text : ''}”`;
    if (!framed && navigator.share) {
      const f = cardFile(E.view);
      try { if (canFile(f)) await navigator.share({ files: [f], text: `${text}\n${url}` }); else await navigator.share({ title: IN.title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyLink(url);
  });
  $('rother').addEventListener('click', () => { clearT(); E.seq++; reset(); E.ch = { x: EW * .36 - 6, walk: 0, ph: 0, cross: 0 }; esize(); showPick(); });
  /* 처음부터 다시: 여기서만 밑줄을 지운다 */
  $('ragain').addEventListener('click', () => { finishEnding(); kept = []; save(); answers = {}; store.set(AKEY, answers); app.restart(); });
  function finishEnding() { clearT(); E.seq++; E.on = false; cancelAnimationFrame(E.raf); epick.classList.remove('on'); setPhase(''); close(end); }

  /* 도서 소개: 서점 버튼 */
  (function fillBook() {
    const bst = $('bst'), soon = $('bsoon'), blk = $('blk');
    const stores = BK.stores || [];
    bst.innerHTML = stores.map((s, i) => { const ok = s.url && /^https:\/\//.test(s.url); return ok ? `<a class="btn sb" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : `<button type="button" class="btn sb soon" data-i="${i}">${esc(s.name)}</button>`; }).join('');
    bst.addEventListener('click', e => { if (e.target.closest('.soon')) { soon.textContent = BK.storeSoon || ''; soon.classList.add('on'); } });
    if (BK.link && /^https:\/\//.test(BK.link)) { blk.href = BK.link; blk.textContent = BK.linkLabel || '도서 소개'; } else blk.hidden = true;
  })();


  return {
    isKept, keptIds: () => kept.slice(), discover, intro: runIntro, ending: startEnding,
    onChange(f) { listeners.push(f); }, open: () => stack.length > 0,
    makeCard: makeRecord, makeRecord, makeQuoteCard, answers: () => Object.assign({}, answers), ALL, _E: E
  };
};
})();
