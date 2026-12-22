/*
 * 지옥 하강 산책 3D · 나만의 마법사
 * KatabasisWizard: 머리가 크고 몸이 작은 마법사 한 명 (지옥을 걷는 주인공과 꾸미기 화면이 같은 모델을 씁니다)
 * KatabasisDresser: 이름·로브·머리 장식·표정·소지품을 고르는 화면
 */
(function () {
'use strict';
const TAU = Math.PI * 2;

const OPTS = {
  hair: [['bob', '단발'], ['short', '짧은 머리'], ['long', '긴 머리']],
  robe: [['black', '블랙', 0x1f1c22], ['burgundy', '버건디', 0x6e1a2a], ['navy', '네이비', 0x1d2b4d], ['forest', '딥그린', 0x1f4030], ['ivory', '아이보리', 0xe8dfcd], ['purple', '퍼플', 0x47295f], ['brown', '브라운', 0x5a3a24]],
  head: [['hat', '마법사 모자'], ['laurel', '월계관'], ['halo', '천사 고리'], ['horns', '악마 뿔'], ['flower', '꽃'], ['none', '없음'], ['silverlaurel', '은빛 월계관']],
  eyes: [['basic', '기본'], ['angry', '화난 눈'], ['sad', '슬픈 눈'], ['sleepy', '졸린 눈'], ['sparkle', '반짝이는 눈']],
  mouth: [['smile', '미소'], ['blank', '무표정'], ['wow', '놀란 입'], ['cat', '고양이 입']],
  item: [['book', '마법서'], ['lantern', '랜턴'], ['quill', '깃펜'], ['skull', '해골'], ['chalk', '분필'], ['candle', '작은 촛불'], ['goldquill', '황금 깃펜'], ['grimoire', '고대 마법서']],
  back: [['none', '없음'], ['wings', '검은 날개']]
};
/* 누적 독서 시간으로 얻는 것: 얻기 전에는 꾸미기 화면에서 잠겨 있다 */
const LOCKED = { silverlaurel: 'silverlaurel', candle: 'candle', goldquill: 'goldquill', grimoire: 'grimoire', wings: 'wings' };
const NAMES = ['루시안', '오필리아', '세라핀', '테오', '미라벨', '캐스퍼', '엘로이즈', '아스트리드', '펠릭스', '이졸데', '비비안', '오스카', '헤이즐', '레녹스', '몰리', '아서', '박가지', '새벽의 유령', '졸린 악마', '잉크 얼룩', '분필 가루', '반쯤 탄 촛불'];
const DEFAULT = { name: '', hair: 'bob', robe: 'burgundy', head: 'hat', eyes: 'basic', mouth: 'smile', item: 'book', back: 'none' };
const pick = a => a[Math.floor(Math.random() * a.length)];
const free = (k, have) => OPTS[k].filter(x => !LOCKED[x[0]] || (have && have.has(LOCKED[x[0]])));
function randomCfg(have) { return { name: pick(NAMES), hair: pick(OPTS.hair)[0], robe: pick(free('robe', have))[0], head: pick(free('head', have))[0], eyes: pick(free('eyes', have))[0], mouth: pick(free('mouth', have))[0], item: pick(free('item', have))[0], back: 'none' }; }
const OLDFACE = { blank: ['basic', 'blank'], smile: ['basic', 'smile'], angry: ['angry', 'blank'], sad: ['sad', 'blank'], sleepy: ['sleepy', 'wow'] };
function clean(c) {
  const o = Object.assign({}, DEFAULT), ok = (k, v) => OPTS[k].some(x => x[0] === v);
  if (c && typeof c === 'object') {
    if (c.face && OLDFACE[c.face] && !c.eyes) { o.eyes = OLDFACE[c.face][0]; o.mouth = OLDFACE[c.face][1]; }
    for (const k of Object.keys(OPTS)) if (ok(k, c[k])) o[k] = c[k];
    if (typeof c.name === 'string') o.name = c.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
  }
  return o;
}
const displayName = c => (c && c.name) || '이름 없는 마법사';

function glowTexture(THREE) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); return t;
}

/* ─────────── 마법사 모델. 앞은 +z ─────────── */
window.KatabasisWizard = function (THREE, o = {}) {
  const glowTex = o.glowTex || glowTexture(THREE);
  const std = (col, em = .35, rough = .8) => new THREE.MeshStandardMaterial({ color: col, roughness: rough, emissive: col, emissiveIntensity: em });
  const flat = col => new THREE.MeshBasicMaterial({ color: col });
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const HY = 1.18, HR = .38; // 머리 중심과 반지름

  // 로브
  const robeM = std(0x6e1a2a);
  const robe = new THREE.Mesh(new THREE.LatheGeometry([[0, .2], [.35, .2], [.37, .25], [.31, .48], [.25, .7], [.2, .82], [.1, .86], [0, .87]].map(p => new THREE.Vector2(p[0], p[1])), 24), robeM); body.add(robe);
  const trimM = std(0xb69a68, .4, .5);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(.355, .018, 6, 32), trimM); hem.rotation.x = Math.PI / 2; hem.position.y = .23; body.add(hem);
  // 흰 셔츠 깃과 넥타이: 다크 아카데미아
  const white = std(0xf1ece2, .45);
  for (const s of [-1, 1]) { const col = new THREE.Mesh(new THREE.ConeGeometry(.07, .12, 3), white); col.position.set(s * .06, .8, .19); col.rotation.set(-.35, 0, s * 2.1); body.add(col); }
  const tieM = std(0x2a1418, .25);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(.06, .2, .02), tieM); tie.position.set(0, .68, .245); tie.rotation.x = -.22; body.add(tie);
  const knot = new THREE.Mesh(new THREE.BoxGeometry(.06, .05, .03), tieM); knot.position.set(0, .79, .215); knot.rotation.x = -.3; body.add(knot);

  // 머리
  const headG = new THREE.Group(); headG.position.y = HY; body.add(headG);
  const skin = std(0xf2dcc8, .32, .7);
  const head = new THREE.Mesh(new THREE.SphereGeometry(HR, 28, 20), skin); headG.add(head);
  const hairM = std(0x33241d, .25, .9);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(HR + .025, 28, 16, 0, TAU, 0, Math.PI * .5), hairM); cap.rotation.x = -.32; headG.add(cap);
  // 헤어: 단발(bob), 짧은 머리(short), 긴 머리(long)
  const hairs = { bob: new THREE.Group(), short: new THREE.Group(), long: new THREE.Group() };
  Object.values(hairs).forEach(h => headG.add(h));
  const bobBack = () => new THREE.Mesh(new THREE.SphereGeometry(HR + .02, 28, 18, Math.PI * .5 + Math.PI * .32, Math.PI * 1.36, 0, Math.PI * .72), hairM);
  const bangs = (h, sc) => { for (const [x, r] of [[-.2, .3], [-.07, .1], [.07, -.1], [.2, -.3]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), hairM); b.scale.set(1, .6 * sc, .45); b.position.set(x, .2 + (1 - sc) * .06, .29); b.rotation.z = r; h.add(b); } };
  hairs.bob.add(bobBack()); bangs(hairs.bob, 1);
  hairs.long.add(bobBack()); bangs(hairs.long, 1);
  { const L = new THREE.Mesh(new THREE.CylinderGeometry(HR * .98, HR * .8, .5, 20, 1, false, Math.PI * .32, Math.PI * 1.36), hairM); L.position.set(0, -.36, -.02); hairs.long.add(L);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(HR * .78, 20, 8, Math.PI * .5 + Math.PI * .3, Math.PI * 1.4, Math.PI * .5, Math.PI * .5), hairM); tip.scale.y = .35; tip.position.set(0, -.61, -.02); hairs.long.add(tip); }
  // 짧은 머리: 귀 위에서 끝나는 뒷머리, 옆으로 넘긴 짧은 앞머리
  { const sb = new THREE.Mesh(new THREE.SphereGeometry(HR + .022, 28, 16, Math.PI * .5 + Math.PI * .26, Math.PI * 1.48, 0, Math.PI * .6), hairM); hairs.short.add(sb);
    for (const [x, y, r, w] of [[-.19, .24, .55, .1], [-.06, .27, .35, .11], [.08, .27, .15, .11], [.2, .23, -.25, .09]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(w, 10, 8), hairM); b.scale.set(1.1, .42, .45); b.position.set(x, y, .27); b.rotation.z = r; hairs.short.add(b); } }
  const onFace = (m, x, y, out = .005) => { const z = Math.sqrt(Math.max(0, HR * HR - x * x - y * y)) + out; m.position.set(x, y, z); m.rotation.y = Math.asin(x / HR) * .9; m.rotation.x = -Math.asin(y / HR) * .9; return m; };
  // 얼굴 부품: 눈과 입을 따로 고른다
  const ink = flat(0x1a1210), shine = flat(0xffffff), blushM = new THREE.MeshBasicMaterial({ color: 0xf08a8a, transparent: true, opacity: .45, depthWrite: false });
  const face = new THREE.Group(); headG.add(face);
  const parts = {};
  const mk = (name, mesh) => { (parts[name] = parts[name] || []).push(mesh); face.add(mesh); return mesh; };
  const blinkers = [];
  for (const s of [-1, 1]) {
    const eye = mk('eye', onFace(new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 10), ink), s * .13, -.04, -.012)); eye.scale.set(1, 1.35, .5); blinkers.push([eye, 1.35]);
    const sh = mk('eye', onFace(new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), shine), s * .13 + .015, -.015, .012)); blinkers.push([sh, 1]);
    const big = mk('big', onFace(new THREE.Mesh(new THREE.SphereGeometry(.062, 14, 10), ink), s * .13, -.045, -.012)); big.scale.set(1, 1.3, .5); blinkers.push([big, 1.3]);
    const st1 = mk('big', onFace(new THREE.Mesh(new THREE.OctahedronGeometry(.022), shine), s * .13 + .018, -.02, .02)); st1.scale.set(1, 1.5, .3); blinkers.push([st1, 1.5]);
    const st2 = mk('big', onFace(new THREE.Mesh(new THREE.SphereGeometry(.01, 6, 6), shine), s * .13 - .02, -.075, .016)); blinkers.push([st2, 1]);
    const line = mk('sleepy', onFace(new THREE.Mesh(new THREE.TorusGeometry(.05, .01, 6, 14, Math.PI * .7), ink), s * .13, -.06, .003)); line.rotation.z += Math.PI + Math.PI * .15;
    // 화난 눈: 눈꼬리 위를 덮는 굵고 가파른 눈썹 + 살짝 눌린 눈
    const eA = mk('eyeA', onFace(new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 10), ink), s * .13, -.05, -.012)); eA.scale.set(1.05, 1.05, .5); blinkers.push([eA, 1.05]);
    const shA = mk('eyeA', onFace(new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), shine), s * .13 - s * .012, -.06, .012)); blinkers.push([shA, 1]);
    const bA = mk('browA', onFace(new THREE.Mesh(new THREE.BoxGeometry(.13, .034, .014), ink), s * .12, .028, .006)); bA.rotation.z = s * .62;
    const bS = mk('browS', onFace(new THREE.Mesh(new THREE.BoxGeometry(.1, .018, .01), ink), s * .13, .07, .003)); bS.rotation.z = s * -.38;
    const bl = onFace(new THREE.Mesh(new THREE.CircleGeometry(.055, 16), blushM), s * .22, -.12, .004); face.add(bl);
    const cat = mk('cat', onFace(new THREE.Mesh(new THREE.TorusGeometry(.024, .009, 6, 12, Math.PI), ink), s * .024, -.16, .003)); cat.rotation.z += Math.PI;
  }
  const smile = mk('smile', onFace(new THREE.Mesh(new THREE.TorusGeometry(.05, .011, 6, 14, Math.PI), ink), 0, -.15, .003)); smile.rotation.z += Math.PI;
  mk('flat', onFace(new THREE.Mesh(new THREE.BoxGeometry(.07, .014, .01), ink), 0, -.16, .003));
  const wow = mk('wow', onFace(new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), flat(0x3a1a1a)), 0, -.165, -.008)); wow.scale.set(.9, 1.2, .4);
  // 화난 표시(💢): 이마 옆의 빨간 핏줄 무늬
  const veinM = flat(0xd8333a);
  for (const [dx, dy, r] of [[-.03, .03, .8], [.03, .03, -.8], [-.03, -.03, -.8], [.03, -.03, .8]]) { const v = mk('vein', onFace(new THREE.Mesh(new THREE.TorusGeometry(.028, .012, 6, 10, Math.PI * .5), veinM), -.2 + dx, .05 + dy, .004)); v.rotation.z += r + Math.PI * .75; }
  const tear = mk('tear', onFace(new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fd6ff })), -.15, -.12, .01)); tear.scale.set(.8, 1.3, .5);
  const EYES = { basic: ['eye'], angry: ['eyeA', 'browA', 'vein'], sad: ['eye', 'browS', 'tear'], sleepy: ['sleepy'], sparkle: ['big'] }, MOUTH = { smile: ['smile'], blank: ['flat'], wow: ['wow'], cat: ['cat'] };

  // 다리와 신발
  const legs = [], shoeM = std(0x16110f, .15, .6), sock = std(0x2a2226, .2);
  for (const x of [-.11, .11]) {
    const pv = new THREE.Group(); pv.position.set(x, .26, 0);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.055, .05, .2, 8), sock); l.position.y = -.1; pv.add(l);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), shoeM); sh.scale.set(1, .6, 1.4); sh.position.set(0, -.21, .03); pv.add(sh);
    g.add(pv); legs.push(pv);
  }
  // 팔과 손
  const armM = robeM, hand = skin;
  const armR = new THREE.Group(); armR.position.set(.27, .74, 0); body.add(armR);
  const aR = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, .26, 8), armM); aR.position.y = -.12; armR.add(aR); const hR = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), hand); hR.position.y = -.27; armR.add(hR);
  armR.rotation.set(-.55, 0, .35);
  const armL = new THREE.Group(); armL.position.set(-.27, .74, 0); body.add(armL);
  const aL = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, .26, 8), armM); aL.position.y = -.12; armL.add(aL); const hL = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), hand); hL.position.y = -.27; armL.add(hL);
  armL.rotation.set(-.7, 0, -.3);

  // 등불: 오른손. 지옥을 밝히는 빛은 늘 들고 다닌다
  const lampY = .58;
  const lampG = new THREE.Group(); lampG.position.set(.36, lampY, .16); body.add(lampG);
  const brass = std(0x9a7a45, .3, .4);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .1, 4), brass); wire.position.y = -.05; lampG.add(wire);
  const lampBox = new THREE.Group(); lampBox.position.y = -.17; lampG.add(lampBox);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffc070 });
  lampBox.add(new THREE.Mesh(new THREE.BoxGeometry(.1, .13, .1), lampMat));
  const lt = new THREE.Mesh(new THREE.ConeGeometry(.08, .06, 4), brass); lt.position.y = .095; lt.rotation.y = Math.PI / 4; lampBox.add(lt);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(.12, .02, .12), brass); lb.position.y = -.075; lampBox.add(lb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(1.3, 1.3, 1); halo.position.y = -.17; lampG.add(halo);
  const light = new THREE.PointLight(0xffb45a, 1.7, 17, 2); light.position.y = -.14; lampG.add(light);

  // 소지품: 왼손
  const itemG = new THREE.Group(); itemG.position.set(0, -.3, .02); armL.add(itemG);
  const items = {};
  { const b = new THREE.Group(); const cover = new THREE.Mesh(new THREE.BoxGeometry(.2, .26, .07), std(0x5c1720, .35, .6)); b.add(cover); const pages = new THREE.Mesh(new THREE.BoxGeometry(.185, .245, .072), std(0xeee3cc, .4)); pages.position.x = .012; b.add(pages); const sp = new THREE.Mesh(new THREE.BoxGeometry(.03, .265, .075), trimM); sp.position.x = -.1; b.add(sp); const em = new THREE.Mesh(new THREE.CircleGeometry(.035, 10), trimM); em.position.set(0, .02, .036); b.add(em); b.rotation.set(.75, .3, .2); b.position.set(0, -.04, .05); items.book = b; }
  { const q = new THREE.Group(); const f = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), std(0xf4efe6, .5)); f.scale.set(.5, 3, .15); f.position.y = .16; q.add(f); const nib = new THREE.Mesh(new THREE.ConeGeometry(.012, .07, 6), ink); nib.rotation.x = Math.PI; nib.position.y = -.04; q.add(nib); q.rotation.set(.5, 0, -.35); items.quill = q; }
  { const s = new THREE.Group(); const bone = std(0xe9e0cc, .45); const cr = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 12), bone); s.add(cr); const jaw = new THREE.Mesh(new THREE.BoxGeometry(.11, .05, .08), bone); jaw.position.set(0, -.085, .02); s.add(jaw); for (const x of [-.04, .04]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.026, 8, 6), ink); e.position.set(x, -.005, .085); s.add(e); } const n = new THREE.Mesh(new THREE.ConeGeometry(.012, .03, 3), ink); n.rotation.x = Math.PI; n.position.set(0, -.045, .095); s.add(n); s.position.set(0, -.05, .06); s.rotation.x = .7; items.skull = s; }
  { const ch = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .15, 8), std(0xf6f4ee, .6)); ch.rotation.set(.9, 0, .6); ch.position.set(0, -.02, .05); items.chalk = ch; }
  { const c = new THREE.Group(); const wax = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, .16, 10), std(0xf3ead6, .55)); c.add(wax); const dish = new THREE.Mesh(new THREE.CylinderGeometry(.08, .07, .025, 14), std(0x9a7a45, .35, .4)); dish.position.y = -.08; c.add(dish); const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.set(.1, .17, 1); fl.position.y = .13; c.add(fl); c.position.set(0, -.02, .06); c.userData.flame = fl; items.candle = c; }
  { const q = new THREE.Group(); const goldM = new THREE.MeshStandardMaterial({ color: 0xe0b850, roughness: .35, metalness: .6, emissive: 0x7a5418, emissiveIntensity: .7 }); const f = new THREE.Mesh(new THREE.SphereGeometry(.065, 10, 8), goldM); f.scale.set(.55, 3.2, .15); f.position.y = .17; q.add(f); const nib = new THREE.Mesh(new THREE.ConeGeometry(.013, .07, 6), goldM); nib.rotation.x = Math.PI; nib.position.y = -.04; q.add(nib); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(.45); gl.position.y = .15; q.add(gl); q.rotation.set(.5, 0, -.35); items.goldquill = q; }
  { const b = new THREE.Group(); const cover = new THREE.Mesh(new THREE.BoxGeometry(.24, .3, .09), std(0x1f3a2c, .35, .7)); b.add(cover); const pages = new THREE.Mesh(new THREE.BoxGeometry(.22, .28, .092), std(0xe4d6b6, .4)); pages.position.x = .012; b.add(pages); const goldM = std(0xd8b25a, .6, .35); for (const y of [-.11, .11]) { const band = new THREE.Mesh(new THREE.BoxGeometry(.25, .025, .095), goldM); band.position.y = y; b.add(band); } const eye = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a })); eye.scale.z = .4; eye.position.z = .047; b.add(eye); b.rotation.set(.75, .3, .2); b.position.set(0, -.05, .05); items.grimoire = b; }
  items.lantern = new THREE.Group();
  Object.values(items).forEach(m => { m.visible = false; itemG.add(m); });

  // 머리 장식
  const decos = {};
  { const h = new THREE.Group(); const hm = std(0x221c28, .3, .7); const brim = new THREE.Mesh(new THREE.CylinderGeometry(.5, .52, .035, 28), hm); h.add(brim); const cone = new THREE.Mesh(new THREE.ConeGeometry(.3, .55, 24, 1, true), hm); cone.position.y = .29; h.add(cone); const tip = new THREE.Mesh(new THREE.ConeGeometry(.12, .2, 16), hm); tip.position.set(.07, .62, 0); tip.rotation.z = -.7; h.add(tip); const band = new THREE.Mesh(new THREE.TorusGeometry(.285, .025, 6, 28), trimM); band.rotation.x = Math.PI / 2; band.position.y = .06; h.add(band); const star = new THREE.Mesh(new THREE.OctahedronGeometry(.05), new THREE.MeshBasicMaterial({ color: 0xffd98a })); star.position.set(0, .2, .25); h.add(star); h.position.set(0, .3, -.03); h.rotation.set(-.12, 0, .12); decos.hat = h; decos.hatMat = hm; }
  { const l = new THREE.Group(); const lm = std(0xc9a447, .45, .4); for (let i = 0; i < 18; i++) { const t = i / 18 * TAU; if (Math.abs(Math.sin(t / 2)) < .12) continue; const leaf = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), lm); leaf.scale.set(.6, 1.5, .3); leaf.position.set(Math.sin(t) * .37, 0, Math.cos(t) * .37); leaf.rotation.set(0, t, (i % 2 ? .6 : -.6)); l.add(leaf); } l.position.y = .2; l.rotation.x = -.15; decos.laurel = l; }
  { const hg = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(.24, .028, 10, 40), new THREE.MeshBasicMaterial({ color: 0xffe29a })); ring.rotation.x = Math.PI / 2; hg.add(ring); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(.9, .5, 1); hg.add(gl); hg.position.y = .58; decos.halo = hg; }
  { const hn = new THREE.Group(); const hm = std(0x6a1414, .35, .5); for (const s of [-1, 1]) { const c1 = new THREE.Mesh(new THREE.ConeGeometry(.075, .24, 12), hm); c1.position.set(s * .2, .33, .02); c1.rotation.z = s * -.45; hn.add(c1); } decos.horns = hn; }
  { const f = new THREE.Group(); const pet = std(0xf2a6b8, .5, .7), core = std(0xf6d36a, .6, .6), leafM = std(0x3f7a4a, .35); for (let i = 0; i < 5; i++) { const t = i / 5 * TAU, p = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), pet); p.scale.set(1, .45, .7); p.position.set(Math.cos(t) * .06, 0, Math.sin(t) * .06); f.add(p); } const c = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), core); c.position.y = .02; f.add(c); const lf = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), leafM); lf.scale.set(1.3, .3, .6); lf.position.set(-.09, -.02, .04); f.add(lf); f.position.set(.24, .25, .12); f.rotation.set(.5, 0, -.6); decos.flower = f; }
  { const l = new THREE.Group(); const lm = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: .3, metalness: .7, emissive: 0x6c7480, emissiveIntensity: .55 }); for (let i = 0; i < 20; i++) { const t = i / 20 * TAU; if (Math.abs(Math.sin(t / 2)) < .1) continue; const leaf = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), lm); leaf.scale.set(.6, 1.6, .3); leaf.position.set(Math.sin(t) * .37, 0, Math.cos(t) * .37); leaf.rotation.set(0, t, (i % 2 ? .6 : -.6)); l.add(leaf); } const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xcfe0ff, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1, .5, 1); l.add(gl); l.position.y = .2; l.rotation.x = -.15; decos.silverlaurel = l; }
  for (const k of ['hat', 'laurel', 'halo', 'horns', 'flower', 'silverlaurel']) { decos[k].visible = false; headG.add(decos[k]); }
  // 등의 검은 날개
  const wings = new THREE.Group(); { const wm = new THREE.MeshStandardMaterial({ color: 0x141016, roughness: .7, emissive: 0x2a1830, emissiveIntensity: .4, side: THREE.DoubleSide }); const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(.15, .25, .45, .42, .62, .36); shape.bezierCurveTo(.52, .26, .56, .18, .5, .12); shape.bezierCurveTo(.42, .08, .44, 0, .38, -.06); shape.bezierCurveTo(.3, -.08, .28, -.14, .2, -.16); shape.lineTo(0, 0); const wg = new THREE.ShapeGeometry(shape); for (const s of [-1, 1]) { const w = new THREE.Mesh(wg, wm); w.scale.set(s, 1, 1); w.position.set(s * .06, .62, -.22); w.rotation.y = s * -.45; wings.add(w); } } wings.visible = false; body.add(wings);
  // 책 읽기: 두 손으로 펼쳐 든 책과 넘어가는 한 장
  const readBook = new THREE.Group(); { const cvM = std(0x5c1720, .35, .6), pg = std(0xf1e7cf, .5); for (const s of [-1, 1]) { const half = new THREE.Group(); const c = new THREE.Mesh(new THREE.BoxGeometry(.2, .26, .015), cvM); c.position.x = s * .1; half.add(c); const p = new THREE.Mesh(new THREE.BoxGeometry(.18, .24, .02), pg); p.position.set(s * .095, 0, .012); half.add(p); half.rotation.y = s * -.28; readBook.add(half); } const leaf = new THREE.Mesh(new THREE.PlaneGeometry(.18, .24), new THREE.MeshStandardMaterial({ color: 0xf6eedb, emissive: 0xf6eedb, emissiveIntensity: .35, side: THREE.DoubleSide })); leaf.position.x = .09; const hinge = new THREE.Group(); hinge.position.z = .025; hinge.add(leaf); readBook.add(hinge); readBook.userData.hinge = hinge; } readBook.position.set(0, .56, .36); readBook.rotation.x = -.75; readBook.visible = false; body.add(readBook);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.42, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .45, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .02; g.add(shadow);

  let cfg = clean(o.cfg), blinkT = 2 + Math.random() * 2, blink = 0;
  const P = { sit: 0, read: 0, wave: 0 }, want = { sit: 0, read: 0, wave: 0 };
  let flip = 0;
  const itemRest = () => cfg.item === 'lantern' ? -.2 : -.7;
  function set(c) {
    cfg = clean(c);
    const col = (OPTS.robe.find(x => x[0] === cfg.robe) || OPTS.robe[1])[2];
    robeM.color.setHex(col); robeM.emissive.setHex(col); robeM.emissiveIntensity = cfg.robe === 'ivory' ? .5 : .32;
    for (const k of ['hat', 'laurel', 'halo', 'horns', 'flower', 'silverlaurel']) decos[k].visible = cfg.head === k;
    for (const [k, h] of Object.entries(hairs)) h.visible = cfg.hair === k;
    const on = new Set([].concat(EYES[cfg.eyes] || EYES.basic, MOUTH[cfg.mouth] || MOUTH.smile)); for (const [k, ms] of Object.entries(parts)) ms.forEach(m => { m.visible = on.has(k); });
    for (const [k, m] of Object.entries(items)) m.visible = cfg.item === k && P.read < .5;
    wings.visible = cfg.back === 'wings';
    lampG.scale.setScalar(cfg.item === 'lantern' ? 1.35 : 1);
    return cfg;
  }
  set(cfg);
  /* 자세: 'stand' | 'sit' | 'read' | 'wave' */
  function pose(p) { want.sit = p === 'sit' || p === 'read' ? 1 : 0; want.read = p === 'read' ? 1 : 0; want.wave = p === 'wave' ? 1 : 0; }
  function snapPose() { for (const k in P) P[k] = want[k]; }
  /* 숨쉬기와 눈 깜빡임. walk: 0(멈춤)~1(걷기) */
  function tick(dt, T, walk = 0) {
    const kk = Math.min(1, dt * 5); for (const k in P) P[k] += (want[k] - P[k]) * kk;
    const idle = 1 - walk, sit = P.sit, rd = P.read, wv = P.wave;
    body.scale.y = 1 + .022 * Math.sin(T * 2.1) * idle; body.scale.x = body.scale.z = 1 - .008 * Math.sin(T * 2.1) * idle;
    body.position.y = -.17 * sit + (body.userData.bob || 0);
    headG.rotation.z = Math.sin(T * .9) * .05 * idle * (1 - rd); headG.rotation.x = Math.sin(T * .7) * .03 * idle + .28 * rd; headG.rotation.y = Math.sin(T * .35) * .12 * rd;
    legs.forEach((l, i) => { l.position.y = .26 - .17 * sit; if (sit > .02) l.rotation.x = -1.45 * sit + Math.sin(T * 1.2 + i * 2) * .06 * sit; });
    // 팔: 걷기, 들고 있기, 책 읽기, 손 흔들기
    const restL = itemRest() + Math.sin(T * 9) * .25 * walk;
    armL.rotation.x = restL * (1 - rd - wv) + (-1.05) * rd + (-.3 + Math.sin(T * 10) * .35) * wv;
    armL.rotation.z = -.3 * (1 - rd - wv) + .45 * rd + (-2.5) * wv;
    armR.rotation.x = -.55 * (1 - rd) + (-1.05) * rd; armR.rotation.z = .35 * (1 - rd) - .45 * rd;
    readBook.visible = rd > .5; itemG.visible = rd < .5;
    if (rd > .5) { flip += dt; const ph = (flip % 7) / 7; readBook.userData.hinge.rotation.y = ph > .82 ? -Math.PI * Math.min(1, (ph - .82) / .14) : 0; }
    // 앉아서 읽을 땐 등불을 옆에 내려둔다
    lampG.position.set(.36 + .12 * sit, lampY - .5 * sit, .16 - .1 * sit);
    if ((blinkT -= dt) <= 0) { blink = .14; blinkT = 2.2 + Math.random() * 3.2; }
    const sq = blink > 0 ? .08 : 1; blink = Math.max(0, blink - dt);
    blinkers.forEach(([m, y]) => { m.scale.y = y * sq; });
    if (decos.halo.visible) decos.halo.position.y = .58 + Math.sin(T * 2) * .025;
    if (wings.visible) wings.children.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (-.45 - .12 * Math.sin(T * 1.6)); });
    if (items.candle.visible) items.candle.userData.flame.scale.set(.1 + .015 * Math.sin(T * 17), .17 + .03 * Math.sin(T * 11), 1);
  }
  if (o.noLight) { lampG.remove(light); light.intensity = 0; }
  return { g, body, legs, lampG, light, halo, lampY, set, tick, pose, snapPose, get cfg() { return cfg; }, get sitting() { return P.sit > .5; } };
};
window.KatabasisWizard.OPTS = OPTS; window.KatabasisWizard.LOCKED = LOCKED; window.KatabasisWizard.clean = clean; window.KatabasisWizard.random = randomCfg; window.KatabasisWizard.displayName = displayName;

/* ─────────── 꾸미기 화면 ─────────── */
window.KatabasisDresser = function (o = {}) {
  const THREE = window.THREE, doc = document, $ = id => doc.getElementById(id);
  const KEY = 'katabasis-walk3d:wizard:v1';
  let cfg; try { cfg = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { cfg = clean(null); }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TX = Object.assign({ title: '지옥에 내려갈 준비가 되었나요?', sub: '당신의 모습을 선택하세요. 이 모습으로 지옥을 여행하게 됩니다.', random: '랜덤으로 꾸미기', go: '이 모습으로 지옥에 내려가기', skip: '기본 캐릭터로 시작하기', editGo: '이 모습으로 계속하기', editSkip: '바꾸지 않고 돌아가기' }, o.text || {});
  const have = () => { try { return new Set(o.unlocked ? o.unlocked() : []); } catch (e) { return new Set(); } };
  const REQ = o.req || {};
  const chips = (k, cls = 'chip') => OPTS[k].map(([v, l, col]) => `<button type="button" class="${cls}" data-k="${k}" data-v="${v}" role="radio" aria-checked="false"${LOCKED[v] ? ' data-lock="' + LOCKED[v] + '"' : ''}>${col != null ? `<i style="background:#${col.toString(16).padStart(6, '0')}"></i>` : ''}<span>${esc(l)}</span>${LOCKED[v] ? `<em class="lk">${esc(REQ[LOCKED[v]] || '보상')}</em>` : ''}</button>`).join('');
  const el = doc.createElement('section'); el.className = 'ov dress'; el.id = 'dress'; el.setAttribute('aria-labelledby', 'dresst'); el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
  <div class="dstage"><canvas id="dcv" aria-label="꾸민 마법사 미리보기"></canvas><p class="dnm" id="dnm"></p><p class="dtip">끌어서 돌려 보세요</p></div>
  <div class="dpanel">
    <header><p class="dk">나만의 마법사 만들기</p><h2 id="dresst">${esc(TX.title)}</h2><p>${esc(TX.sub)}</p></header>
    <div class="drow"><p class="dl">닉네임</p><div class="dname"><input id="dname" maxlength="12" placeholder="닉네임을 입력하세요" autocomplete="off" aria-label="닉네임"><button type="button" class="chip" id="dnamer">랜덤 생성</button></div></div>
    <div class="drow"><p class="dl">헤어</p><div class="dchips" role="radiogroup" aria-label="헤어">${chips('hair')}</div></div>
    <div class="drow"><p class="dl">로브</p><div class="dchips sw" role="radiogroup" aria-label="로브">${chips('robe', 'chip swc')}</div></div>
    <div class="drow"><p class="dl">머리 장식</p><div class="dchips" role="radiogroup" aria-label="머리 장식">${chips('head')}</div></div>
    <div class="drow"><p class="dl">눈</p><div class="dchips" role="radiogroup" aria-label="눈">${chips('eyes')}</div></div>
    <div class="drow"><p class="dl">입</p><div class="dchips" role="radiogroup" aria-label="입">${chips('mouth')}</div></div>
    <div class="drow"><p class="dl">소지품</p><div class="dchips" role="radiogroup" aria-label="소지품">${chips('item')}</div></div>
    <div class="drow" id="dback"><p class="dl">등 장식</p><div class="dchips" role="radiogroup" aria-label="등 장식">${chips('back')}</div></div>
    <div class="dacts"><button type="button" class="btn ghost" id="drand">${esc(TX.random)}</button><button type="button" class="btn go" id="dgo">${esc(TX.go)}</button><button type="button" class="txt" id="dskip">${esc(TX.skip)}</button></div>
  </div>`;
  doc.body.appendChild(el);
  const cv = $('dcv'), nameIn = $('dname'), dnm = $('dnm');
  // 미리보기: 따로 작은 무대
  let R = null, scene, cam, wiz, raf = 0, last = 0, T = 0, rotY = .35, drag = null, spin = 0;
  function initGL() {
    if (R || !THREE) return !!R;
    try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { R = null; return false; }
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.outputEncoding = THREE.sRGBEncoding;
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
    scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a1810, .42));
    const key = new THREE.DirectionalLight(0xffe2bd, .55); key.position.set(2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xb04030, .5); rim.position.set(-3, 2, -3); scene.add(rim);
    wiz = window.KatabasisWizard(THREE, { cfg }); wiz.light.intensity = .9; wiz.light.distance = 4; scene.add(wiz.g);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshBasicMaterial({ color: 0xb69a68, transparent: true, opacity: .12 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    return true;
  }
  function size() { if (!R) return; const r = cv.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); R.setSize(w, h, false); cam.aspect = w / h; frameCam(w / h); }
  function frameCam(a) { const dist = a < .8 ? 7.2 : a > 1.05 ? 5.6 : 6.2; cam.position.set(0, 1.3, dist); cam.lookAt(0, .88, 0); cam.updateProjectionMatrix(); }
  function loop(now) {
    if (!el.classList.contains('on')) { raf = 0; return; }
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; T += dt;
    if (!drag) { spin = Math.max(0, spin - dt); if (!spin) rotY += (Math.sin(T * .5) * .45 + .2 - rotY) * Math.min(1, dt * 1.5); }
    wiz.g.rotation.y = rotY; wiz.tick(dt, T, 0); wiz.halo.material.opacity = .45 + .1 * Math.sin(T * 7); R.render(scene, cam); raf = requestAnimationFrame(loop);
  }
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
  cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; rotY += (e.clientX - drag.x) * .012; drag.x = e.clientX; spin = 2.5; });
  const up = () => { drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  function sync() {
    const hv = have();
    el.querySelectorAll('[data-k]').forEach(b => { const on = cfg[b.dataset.k] === b.dataset.v, lk = b.dataset.lock && !hv.has(b.dataset.lock); b.classList.toggle('sel', on); b.classList.toggle('locked', !!lk); b.disabled = !!lk; b.setAttribute('aria-checked', String(on)); if (lk) b.setAttribute('aria-label', b.textContent + ' (잠김)'); });
    if (doc.activeElement !== nameIn) nameIn.value = cfg.name; dnm.textContent = displayName(cfg);
    if (wiz) wiz.set(cfg);
  }
  function commit() { cfg = clean(cfg); try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } o.onChange && o.onChange(cfg); }
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; cfg[b.dataset.k] = b.dataset.v; sync(); });
  nameIn.addEventListener('input', () => { cfg.name = nameIn.value; dnm.textContent = displayName(clean(cfg)); });
  $('dnamer').addEventListener('click', () => { cfg.name = pick(NAMES.filter(n => n !== cfg.name)); nameIn.value = cfg.name; sync(); });
  $('drand').addEventListener('click', () => { cfg = Object.assign(randomCfg(have()), { name: cfg.name || pick(NAMES), back: cfg.back }); sync(); spin = 0; });
  let done = null;
  function close(useDefault) {
    if (useDefault && mode === 'start') cfg = Object.assign(clean(null), { name: cfg.name });
    commit(); el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); doc.documentElement.classList.remove('dress-on');
    const d = done; done = null; d && d(cfg);
  }
  let mode = 'start';
  $('dgo').addEventListener('click', () => close(false));
  $('dskip').addEventListener('click', () => close(mode === 'start'));
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });
  addEventListener('resize', () => { if (el.classList.contains('on')) size(); });
  function open(m, cb) {
    mode = m || 'start'; done = cb;
    $('dgo').textContent = mode === 'start' ? TX.go : TX.editGo;
    $('dskip').textContent = mode === 'start' ? TX.skip : TX.editSkip;
    $('dback').hidden = !have().has('wings');
    el.classList.add('on'); el.removeAttribute('aria-hidden'); doc.documentElement.classList.add('dress-on');
    initGL(); sync(); requestAnimationFrame(() => { size(); if (!raf && R) { last = 0; raf = requestAnimationFrame(loop); } });
  }
  // 돌아가기(편집 모드)는 고른 것을 되돌린다
  let before = null;
  const openEdit = cb => { before = JSON.stringify(cfg); open('edit', cb); };
  $('dskip').addEventListener('click', () => { if (mode !== 'start' && before) { try { cfg = clean(JSON.parse(before)); } catch (e) { } if (wiz) wiz.set(cfg); } }, true);

  /* 결과 카드용 정면 그림 (투명 배경) */
  function portrait(w, h, view = 'front', useCfg) {
    if (!initGL()) return null;
    const pr = R.getPixelRatio(), old = new THREE.Vector2(); R.getSize(old);
    const oy = wiz.g.rotation.y; wiz.set(useCfg || cfg); wiz.pose('stand'); wiz.snapPose(); wiz.tick(0, 1.3, 0);
    wiz.g.rotation.y = view === 'side' ? Math.PI / 2 - .25 : .32; R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h;
    if (view === 'side') { cam.position.set(0, 1.0, 5.2); cam.lookAt(0, .9, 0); } else { cam.position.set(0, 1.2, 4.3); cam.lookAt(0, .95, 0); }
    cam.updateProjectionMatrix(); R.setClearColor(0, 0); R.render(scene, cam);
    const out = doc.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
    wiz.set(cfg); wiz.g.rotation.y = oy; R.setPixelRatio(pr); R.setSize(old.x, old.y, false); cam.aspect = old.x / Math.max(1, old.y); frameCam(cam.aspect);
    return out;
  }
  function setCfg(c) { cfg = clean(c); commit(); if (wiz) wiz.set(cfg); }
  return { open, openEdit, get cfg() { return clean(cfg); }, name: () => displayName(cfg), portrait, setCfg, get isOpen() { return el.classList.contains('on'); } };
};
})();
