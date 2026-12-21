/*
 * 지옥 하강 산책 3D · 공간 (입구, 다섯 지옥, 레테 강)
 * Three.js r128 위에서 돌아갑니다. 글은 zones.js 에만 있고, 여기에는 공간만 있습니다.
 * app.js 가 window.KatabasisWorld(canvas, opts) 를 불러 씁니다.
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  window.KatabasisWorld = function (canvas, o) {
    const THREE = window.THREE;
    const api = { ok: false, autoOn: false };
    if (!THREE) return api;
    let R;
    try { R = new THREE.WebGLRenderer({ canvas, antialias: !o.touch, powerPreference: 'high-performance' }); }
    catch (e) { return api; }
    if (!R || !R.getContext || !R.getContext()) return api;
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.touch ? 1.5 : 1.75));
    R.setClearColor(0x050404, 1);

    const camera = new THREE.PerspectiveCamera(46, 1, .1, 420);
    let portrait = false;

    /* ─────────── 공용 재료 ─────────── */
    function stoneCanvas(seed) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const c = cv.getContext('2d'), r = rng(seed);
      c.fillStyle = '#8a8580'; c.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 900; k++) { const v = 100 + r() * 70 | 0; c.fillStyle = `rgba(${v},${v - 4},${v - 9},${.08 + r() * .14})`; const s = 2 + r() * 18; c.fillRect(r() * 256, r() * 256, s, s * (.4 + r())); }
      c.strokeStyle = 'rgba(30,26,24,.55)'; c.lineWidth = 2;
      for (let y = 0; y < 256; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); const off = (y / 64) % 2 ? 0 : 64; for (let x = off; x < 256; x += 128) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 64); c.stroke(); } }
      c.strokeStyle = 'rgba(20,16,14,.5)'; c.lineWidth = 1;
      for (let k = 0; k < 14; k++) { let x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - .5) * 40; y += r() * 26; c.lineTo(x, y); } c.stroke(); }
      return cv;
    }
    const stoneImg = stoneCanvas(7);
    const texCache = {};
    function stoneTex(rep) {
      if (texCache[rep]) return texCache[rep];
      const t = new THREE.CanvasTexture(stoneImg); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
      t.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy ? R.capabilities.getMaxAnisotropy() : 1);
      return (texCache[rep] = t);
    }
    const glowTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
    })();
    const stoneMat = (color, rep = 1) => new THREE.MeshStandardMaterial({ color, roughness: .96, metalness: 0, map: stoneTex(rep) });
    const BRASS = 0xa8864e, RUST = 0x4a2a22, BLOOD = 0x8c1d18;

    /* ─────────── 등불을 든 나만의 마법사 (wizard.js) ─────────── */
    const hero = window.KatabasisWizard(THREE, { glowTex, cfg: o.wizard });
    api.dress = cfg => hero.set(cfg);

    /* ─────────── 공간 만들기 도구 ─────────── */
    function Kit(scene, seed, tone) {
      const r = rng(seed);
      const K = { scene, r, solid: [], braziers: [], regions: [], obst: [], pick: [], tickers: [], ghosts: [] };
      const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); scene.add(m); return m; };
      K.add = add;
      K.mat = stoneMat(tone);
      K.matDark = stoneMat(new THREE.Color(tone).multiplyScalar(.6).getHex());
      K.box = (w, h, d, x, y, z, mat = K.mat, ry = 0) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z); m.rotation.y = ry; if (h > 3.5) K.solid.push(m); return m; };
      K.rect = (x0, x1, z0, z1, h) => K.regions.push({ t: 'r', x0, x1, z0, z1, h: h || (() => 0) });
      K.ring = (r0, r1, h) => K.regions.push({ t: 'o', r0, r1, h: h || (() => 0) });
      K.ob = (x, z, rr) => K.obst.push({ x, z, r: rr });
      /* 울퉁불퉁한 바위 덩어리 */
      K.rock = (w, h, d, x, y, z, amp = .18, mat = K.matDark) => {
        const g = new THREE.BoxGeometry(w, h, d, 6, 8, 6), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const k = 1 + (r() - .5) * amp * 2; p.setXYZ(i, p.getX(i) * k + (r() - .5) * amp * w * .2, p.getY(i) * (1 + (r() - .5) * amp * .5), p.getZ(i) * k + (r() - .5) * amp * d * .2); }
        g.computeVertexNormals(); const m = add(new THREE.Mesh(g, mat), x, y, z); K.solid.push(m); return m;
      };
      /* 그리스풍 기둥 */
      K.column = (x, z, h, rr, op = {}) => {
        const g = new THREE.Group(), mat = op.mat || K.mat;
        const sh = op.broken ? h * (.35 + r() * .35) : h;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rr * .9, rr, sh, 18, 1, false), mat); shaft.position.y = .5 + sh / 2; g.add(shaft);
        const base = new THREE.Mesh(new THREE.BoxGeometry(rr * 2.6, .5, rr * 2.6), mat); base.position.y = .25; g.add(base);
        if (!op.broken) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(rr * 2.7, .45, rr * 2.7), mat); cap.position.y = .5 + sh + .22; g.add(cap);
          const ech = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.25, rr * .9, .35, 16), mat); ech.position.y = .5 + sh - .05; g.add(ech);
        } else {
          const top = new THREE.Mesh(new THREE.CylinderGeometry(rr * .5, rr * .9, rr * .9, 7), mat); top.position.y = .5 + sh + rr * .4; top.rotation.z = (r() - .5) * .5; g.add(top);
          if (op.fallen !== false) { const dr = new THREE.Mesh(new THREE.CylinderGeometry(rr * .9, rr * .9, h * .25, 16), mat); dr.rotation.z = Math.PI / 2; dr.rotation.y = r() * TAU; dr.position.set((r() - .5) * 3, rr * .9, (r() - .5) * 3); g.add(dr); }
        }
        g.position.set(x, op.y || 0, z);
        if (op.inv) { g.rotation.z = Math.PI; g.position.y = (op.y || 0); }
        if (op.tilt) { g.rotation.z = op.tilt; g.rotation.y = op.ry || 0; }
        scene.add(g);
        if (op.solid !== false && !op.inv && !op.y) K.ob(x, z, rr * 1.35);
        return g;
      };
      /* 쇠사슬 (고리를 하나씩 이어 붙인다) */
      const linkG = new THREE.TorusGeometry(.32, .085, 5, 10);
      K.chain = (a, b, sag, scale = 1, color = RUST) => {
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B) + sag;
        const n = Math.max(4, Math.floor(len / (.5 * scale)));
        const mat = new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: .45 });
        const im = new THREE.InstancedMesh(linkG, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(scale, scale, scale), p = new THREE.Vector3(), p2 = new THREE.Vector3();
        const at = t => p.lerpVectors(A, B, t).clone().add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0));
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1), P = at(t); p2.copy(at(Math.min(1, t + .01))).sub(at(Math.max(0, t - .01))).normalize();
          q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), p2);
          e.setFromQuaternion(q); const q2 = new THREE.Quaternion().setFromAxisAngle(p2, i % 2 ? Math.PI / 2 : 0);
          m4.compose(P, q2.multiply(q), s); im.setMatrixAt(i, m4);
        }
        scene.add(im); return im;
      };
      /* 반투명한 망자 */
      const ghostG = new THREE.LatheGeometry([[0, 0], [.34, .02], [.3, .5], [.24, 1.0], [.18, 1.35], [.2, 1.55], [.15, 1.78], [0, 1.86]].map(p => new THREE.Vector2(p[0], p[1])), 12);
      K.ghost = (x, z, op = {}) => {
        const mat = new THREE.MeshBasicMaterial({ color: op.color || 0xb9b2a6, transparent: true, opacity: 0, depthWrite: false });
        const m = add(new THREE.Mesh(ghostG, mat), x, op.y || 0, z); m.scale.setScalar(op.s || 1);
        const gh = { m, mat, x, z, hx: x, hz: z, tx: x, tz: z, a: op.a || (.14 + r() * .1), ph: r() * TAU, still: !!op.still, roam: op.roam || 4, drift: op.drift || 0, y: op.y || 0, wrap: op.wrap || 0, face: r() * TAU, fade: 1 };
        if (op.face != null) gh.face = op.face;
        K.ghosts.push(gh); return gh;
      };
      /* 정체를 알 수 없는 거대한 그림자 */
      K.giant = (x, y, z, s, op = {}) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op.a || .62, fog: false, depthWrite: false });
        const g = new THREE.Group();
        const torso = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.4, 0], [1.2, 1.6], [1.5, 2.6], [.9, 3.3], [0, 3.35]].map(p => new THREE.Vector2(p[0], p[1])), 18), mat); g.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(.62, 14, 10), mat); head.position.y = 3.85; head.scale.set(1, 1.25, 1); g.add(head);
        const horn = new THREE.Mesh(new THREE.ConeGeometry(.16, 1.1, 6), mat); horn.position.set(-.35, 4.6, 0); horn.rotation.z = .45; g.add(horn);
        const horn2 = horn.clone(); horn2.position.x = .35; horn2.rotation.z = -.45; g.add(horn2);
        g.position.set(x, y, z); g.scale.setScalar(s); g.renderOrder = -5; scene.add(g);
        const ph = r() * TAU;
        K.tickers.push((dt, T) => { g.rotation.y = Math.sin(T * .05 + ph) * .35; head.rotation.z = Math.sin(T * .09 + ph) * .12; g.position.x = x + Math.sin(T * .02 + ph) * s * .8; });
        return g;
      };
      /* 아주 멀리 보이는 또 다른 법정 */
      K.farCourt = (x, y, z, s, glow = 0xff7a3a) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0x14100e, fog: false });
        const g = new THREE.Group();
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 6), mat); g.add(plinth);
        for (let k = 0; k < 8; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.32, .36, 6, 8), mat); c.position.set(-6 + k * 12 / 7, 3.7, 0); g.add(c); }
        const ent = new THREE.Mesh(new THREE.BoxGeometry(14.4, .9, 6.4), mat); ent.position.y = 7.1; g.add(ent);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 3), mat); ped.rotation.set(-Math.PI / 2, 0, 0); ped.scale.set(4.4, 6, 1.6); ped.position.y = 8.3; g.add(ped);
        const rock = new THREE.Mesh(new THREE.ConeGeometry(10, 16, 7), mat); rock.rotation.x = Math.PI; rock.position.y = -8.6; g.add(rock);
        for (let k = 0; k < 5; k++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: glow, transparent: true, opacity: .55, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
          sp.scale.setScalar(1.6 + r() * 1.4); sp.position.set(-5 + k * 2.5, 1.8 + r() * 2, 2.6); g.add(sp);
          const ph = r() * TAU; K.tickers.push((dt, T) => { sp.material.opacity = .35 + .25 * Math.sin(T * 1.7 + ph); });
        }
        g.position.set(x, y, z); g.scale.setScalar(s); g.renderOrder = -4; scene.add(g); return g;
      };
      /* 독서대(제단): 가까이 가면 문장이 보인다 */
      K.altar = (x, z, mat = K.mat) => {
        const g = new THREE.Group();
        const st1 = new THREE.Mesh(new THREE.BoxGeometry(1.7, .25, 1.7), mat); st1.position.y = .125; g.add(st1);
        const ped = new THREE.Mesh(new THREE.BoxGeometry(.85, 1.05, .85), mat); ped.position.y = .77; g.add(ped);
        const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, .16, 1.15), mat); top.position.y = 1.36; g.add(top);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.42, .22, .22, 14, 1, true), new THREE.MeshStandardMaterial({ color: BRASS, roughness: .4, metalness: .7, side: THREE.DoubleSide })); bowl.position.y = 1.55; g.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(.17, .55, 10), new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: .92 })); flame.position.y = 1.86; g.add(flame);
        const fg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a40, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending })); fg.position.y = 1.85; fg.scale.setScalar(2.2); g.add(fg);
        const light = new THREE.PointLight(0xffa04a, 1.2, 10, 2); light.position.y = 2.1; g.add(light);
        const ringM = new THREE.MeshBasicMaterial({ color: 0xB69A68, transparent: true, opacity: 0, depthWrite: false });
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 1.98, 48), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
        g.position.set(x, 0, z); scene.add(g);
        [st1, ped, top, bowl, flame].forEach(m => { m.userData.altar = true; K.pick.push(m); });
        K.ob(x, z, 1.0);
        const A = { x, z, flame, fg, light, ringM, flare: 0, near: 0 };
        K.tickers.push((dt, T) => {
          A.flare = Math.max(0, A.flare - dt * .7);
          const fl = 1 + .08 * Math.sin(T * 13) + .05 * Math.sin(T * 7.3);
          flame.scale.set(1 + A.flare * .8, fl * (1 + A.flare * 1.8), 1 + A.flare * .8);
          light.intensity = (1.1 + .15 * Math.sin(T * 11)) * (1 + A.flare * 2.6);
          fg.scale.setScalar(2.2 * (1 + A.flare * 1.4)); ringM.opacity = A.near * (.35 + .25 * Math.sin(T * 2.4));
        });
        K.altarObj = A; return A;
      };
      /* 계단 (보이는 디딤돌) */
      K.steps = (x0, z0, dx, dz, n, run, rise, width, y0, mat = K.mat) => {
        for (let i = 0; i < n; i++) {
          const h = 1.2, y = y0 + rise * i;
          const w = Math.abs(dx) > 0 ? run : width, d = Math.abs(dx) > 0 ? width : run;
          K.box(w, h, d, x0 + dx * run * (i + .5), y - h / 2, z0 + dz * run * (i + .5), mat);
        }
      };
      /* 불씨와 재 */
      K.embers = (n, color, size, rise) => {
        const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), sp = [];
        for (let i = 0; i < n; i++) { pos[i * 3] = (r() - .5) * 40; pos[i * 3 + 1] = r() * 18 - 4; pos[i * 3 + 2] = (r() - .5) * 40; sp.push({ v: rise * (.4 + r()), ph: r() * TAU }); }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, color, size, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
        m.frustumCulled = false; scene.add(m);
        K.tickers.push((dt, T, cx, cz) => {
          for (let i = 0; i < n; i++) {
            let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const s = sp[i];
            y += s.v * dt; x += Math.sin(T * .7 + s.ph) * dt * .4; z += Math.cos(T * .5 + s.ph) * dt * .2;
            if (y > 16) { y = -5; x = cx + (r() - .5) * 40; z = cz + (r() - .5) * 40 - 8; }
            if (x - cx > 22) x -= 44; if (x - cx < -22) x += 44; if (z - cz > 18) z -= 40; if (z - cz < -22) z += 40;
            pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
          }
          g.attributes.position.needsUpdate = true;
        });
      };
      /* 안개 */
      K.mist = (n, x0, x1, z0, z1, y, size, a, color = 0x8a847c, speed = .4) => {
        for (let i = 0; i < n; i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: a * (.5 + r() * .7), depthWrite: false }));
          const s = size * (.6 + r() * .8); sp.scale.set(s * 1.8, s * .7, 1);
          const px = lerp(x0, x1, r()), pz = lerp(z0, z1, r()), v = speed * (.5 + r());
          sp.position.set(px, y + r() * 1.2, pz); scene.add(sp);
          K.tickers.push(dt => { sp.position.x += v * dt; if (sp.position.x > x1) sp.position.x = x0; });
        }
      };
      /* 위쪽에서 새어 드는 빛줄기 */
      K.shaft = (x, y, z, r0, r1, h, a, color = 0xd9cdb5) => {
        const m = add(new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), x, y, z);
        K.tickers.push((dt, T) => { m.material.opacity = a * (.8 + .2 * Math.sin(T * .3)); });
        return m;
      };
      /* 바닥 균열에서 새어 나오는 붉은빛 */
      K.crack = (x, z, len, ang) => {
        const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xff5a28, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending });
        let px = 0, pz = 0;
        for (let k = 0; k < 6; k++) { const a = ang + (r() - .5) * 1.1, l = len / 6; const s = new THREE.Mesh(new THREE.PlaneGeometry(l, .07), mat); s.rotation.x = -Math.PI / 2; s.rotation.z = -a; s.position.set(px + Math.cos(a) * l / 2, .035, pz + Math.sin(a) * l / 2); g.add(s); px += Math.cos(a) * l; pz += Math.sin(a) * l; }
        g.position.set(x, 0, z); scene.add(g);
        const ph = r() * TAU; K.tickers.push((dt, T) => { mat.opacity = .35 + .35 * (.5 + .5 * Math.sin(T * 1.2 + ph)); });
      };
      K.disc = (x, z, rr) => K.regions.push({ t: 'c', x, z, r: rr, h: () => 0 });
      /* 아래로 내려가는 계단: 방마다 끝에 있다 */
      K.exit = (cx, z0, mat = K.matDark) => {
        K.rect(cx - 2.4, cx + 2.4, z0 - 16, z0 + .9, (x, z) => z < z0 ? (z - z0) * .64 : 0);
        for (let i = 0; i < 22; i++) K.box(4.9, 1, .72, cx, -.45 * (i + 1) - .5, z0 - .35 - i * .7, mat);
        K.box(1.1, 13, 15, cx - 3, -6, z0 - 7.5, mat); K.box(1.1, 13, 15, cx + 3, -6, z0 - 7.5, mat);
      };
      /* 꺼진 화로: 등불을 들고 다가가면 불이 옮겨붙는다 */
      K.brazier = (x, z, s = 1) => {
        const g = new THREE.Group(), post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .16, 1.1, 8), K.matDark); post.position.y = .55; g.add(post);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.46, .2, .34, 12, 1, false), new THREE.MeshStandardMaterial({ color: 0x6a5436, roughness: .5, metalness: .6 })); bowl.position.y = 1.22; g.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(.2, .75, 9), new THREE.MeshBasicMaterial({ color: 0xffb860, transparent: true, opacity: .95 })); flame.position.y = 1.7; g.add(flame);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a44, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.y = 1.7; glow.scale.setScalar(5); g.add(glow);
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xd07a34, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.y = .04; g.add(pool);
        g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); K.ob(x, z, .5 * s);
        const B = { x, z, lit: false, k: 0 }, ph = r() * 9; K.braziers.push(B);
        K.tickers.push((dt, T) => {
          B.k = lerp(B.k, B.lit ? 1 : 0, Math.min(1, dt * 3)); const fl = 1 + .12 * Math.sin(T * 12 + ph) + .06 * Math.sin(T * 7 + ph);
          flame.visible = B.k > .02; flame.scale.set(B.k, B.k * fl, B.k); glow.material.opacity = .62 * B.k * fl; pool.material.opacity = .34 * B.k * fl;
        });
        return B;
      };
      /* 발자국이 남기는 것: 방마다 다르다 */
      K.trail = (tex, color, n, op) => {
        const list = []; let at = 0;
        for (let i = 0; i < n; i++) {
          const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: op.add ? THREE.AdditiveBlending : THREE.NormalBlending });
          const m = op.up ? new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false })) : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
          if (!op.up) m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); list.push({ m, t: 99, s: 1 });
        }
        K.onStep = (x, y, z) => { for (let q = 0; q < (op.many || 1); q++) { const e = list[at++ % n], w = op.spread || 0; e.t = 0; e.s = op.size * (.7 + r() * .6); e.m.position.set(x + (r() - .5) * w, y + (op.up ? e.s * .42 : .05 + (at % 9) * .002), z + (r() - .5) * w); if (!op.up) e.m.rotation.z = r() * 6; e.m.visible = true; } };
        K.tickers.push(dt => { for (const e of list) { if (!e.m.visible) continue; e.t += dt; const u = e.t / op.life; if (u >= 1) { e.m.visible = false; continue; } const g = op.up ? Math.min(1, e.t * 1.6) : .35 + u * .9; e.m.scale.setScalar(e.s * g); e.m.material.opacity = op.a * (op.up ? Math.min(1, (1 - u) * 4) : 1 - u); } });
      };
      /* 흩날리는 잎 */
      K.petals = (n, tex, color, size, fall) => {
        const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), ph = []; for (let i = 0; i < n; i++) { pos[i * 3] = (r() - .5) * 36; pos[i * 3 + 1] = r() * 14 - 1; pos[i * 3 + 2] = (r() - .5) * 40; ph.push(r() * 9); }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: tex, color, size, transparent: true, opacity: .9, depthWrite: false, alphaTest: .05 })); m.frustumCulled = false; scene.add(m);
        K.tickers.push((dt, T, cx, cz) => { for (let i = 0; i < n; i++) { let y = pos[i * 3 + 1] - fall * dt * (.6 + (i % 5) * .15); if (y < -1) { y = 13; pos[i * 3] = cx + (r() - .5) * 36; pos[i * 3 + 2] = cz + (r() - .5) * 40; } pos[i * 3 + 1] = y; pos[i * 3] += Math.sin(T * .8 + ph[i]) * dt * .7; } g.attributes.position.needsUpdate = true; });
      };
      K.sprite = (x, y, z, sx, sy, color, a, op = {}) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: op.map || glowTex, color, transparent: true, opacity: a, depthWrite: false, fog: !!op.fog, blending: op.normal ? THREE.NormalBlending : THREE.AdditiveBlending })); m.scale.set(sx, sy, 1); m.position.set(x, y, z); scene.add(m); return m; };
      /* 마른 나무 (꽃이 필 수도 있다) */
      K.tree = (x, z, h, mat, bloom) => {
        const g = new THREE.Group(), tips = [], up = new THREE.Vector3(0, 1, 0);
        const grow = (p, d, l, w, k) => { const e = p.clone().addScaledVector(d, l), m = new THREE.Mesh(new THREE.CylinderGeometry(w * .62, w, l, 6), mat); m.position.copy(p).add(e).multiplyScalar(.5); m.quaternion.setFromUnitVectors(up, d); g.add(m); if (!k) { tips.push(e); return; } if (k < 3) tips.push(e); for (let q = 0; q < (k > 2 ? 3 : 2); q++) grow(e, d.clone().add(new THREE.Vector3((r() - .5) * 1.5, (r() - .15) * .7, (r() - .5) * 1.5)).normalize(), l * (.6 + r() * .2), w * .6, k - 1); };
        grow(new THREE.Vector3(), new THREE.Vector3((r() - .5) * .2, 1, (r() - .5) * .2).normalize(), h * .4, h * .045, 3);
        if (bloom) { const n = tips.length * 26, pos = new Float32Array(n * 3); tips.forEach((t, i) => { for (let q = 0; q < 26; q++) { const o = (i * 26 + q) * 3; pos[o] = t.x + (r() - .5) * h * .34; pos[o + 1] = t.y + (r() - .4) * h * .24; pos[o + 2] = t.z + (r() - .5) * h * .34; } }); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.add(new THREE.Points(bg, new THREE.PointsMaterial({ map: petalTex, color: bloom, size: .42, transparent: true, alphaTest: .1, opacity: .92, depthWrite: false }))); }
        g.position.set(x, 0, z); scene.add(g); K.ob(x, z, h * .07); return g;
      };
      return K;
    }
    /* 책등 무늬: 도서관과 쉼터의 서가 */
    const spineTex = (() => { const t = mkTex0(256, 256, c => { const q = rng(31); c.fillStyle = '#1a120c'; c.fillRect(0, 0, 256, 256); const cols = ['#6e1a2a', '#1f4030', '#2a2f4d', '#5a3a24', '#8a6a34', '#3a2a22', '#47295f', '#a08050']; for (let row = 0; row < 4; row++) { let x = 2; const y0 = row * 64 + 6; while (x < 252) { const w = 6 + q() * 10, h = 44 + q() * 12; c.fillStyle = cols[Math.floor(q() * cols.length)]; c.fillRect(x, y0 + 56 - h, w, h); c.fillStyle = 'rgba(214,180,106,.7)'; c.fillRect(x + 1, y0 + 56 - h + 6, w - 2, 2); c.fillRect(x + 1, y0 + 50, w - 2, 1.5); x += w + 1; } c.fillStyle = '#3a2618'; c.fillRect(0, row * 64 + 60, 256, 4); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const way = pts => (x, z) => { const w = pts.filter(p => p[1] < z - .6).map(p => p.slice()); return w.length ? w : [pts[pts.length - 1].slice()]; };
    function mkTex0(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return new THREE.CanvasTexture(c); }
    const mkTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return new THREE.CanvasTexture(c); };
    const petalTex = mkTex(32, 32, c => { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(16, 16, 12, 6.5, .7, 0, TAU); c.fill(); });
    const ringTex = mkTex(128, 128, c => { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 54, 0, TAU); c.stroke(); c.globalAlpha = .4; c.lineWidth = 3; c.beginPath(); c.arc(64, 64, 38, 0, TAU); c.stroke(); });
    const crackTex = mkTex(128, 128, c => { const q = rng(5); c.strokeStyle = '#fff'; c.lineCap = 'round'; for (let k = 0; k < 6; k++) { let a = k * 1.05 + q() * .5, x = 64, y = 64; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) { a += (q() - .5); x += Math.cos(a) * 14; y += Math.sin(a) * 14; c.lineTo(x, y); } c.stroke(); } });
    const flowerTex = mkTex(64, 96, c => { c.strokeStyle = '#6f7a5c'; c.lineWidth = 3; c.beginPath(); c.moveTo(32, 96); c.quadraticCurveTo(26, 62, 32, 32); c.stroke(); c.fillStyle = '#fbf3df'; for (let k = 0; k < 6; k++) { c.save(); c.translate(32, 28); c.rotate(k * TAU / 6); c.beginPath(); c.ellipse(0, -12, 6, 11, 0, 0, TAU); c.fill(); c.restore(); } c.fillStyle = '#e0b04e'; c.beginPath(); c.arc(32, 28, 6, 0, TAU); c.fill(); });

    /* ─────────── ① 지옥의 입구: 넓고 아직 바깥빛이 남은 곳 ─────────── */
    function buildGate() {
      const scene = new THREE.Scene(), FOG = 0x1d1915;
      scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .026);
      scene.add(new THREE.HemisphereLight(0x8a8274, 0x18120e, .62));
      const sun = new THREE.DirectionalLight(0xd8cdb8, .55); sun.position.set(6, 40, 10); scene.add(sun);
      const K = Kit(scene, 101, 0x9a8f80), r = K.r;
      const floorM = stoneMat(0x857b6e, 6);
      // 광장 바닥과 걸어 다닐 수 있는 영역
      K.box(27, 2, 33, 0, -1, -4, floorM); K.box(34, 2, 20, 0, -1.01, 22.5, floorM); K.rect(-13, 13, -20.2, 12.4);
      // 들어오는 계단 (왼쪽 절벽을 깎아 낸 길): 위로 오르면 지나온 하강으로 돌아간다
      K.rect(-22.5, -13, 4.3, 8.7, (x) => x < -13 ? Math.min(4.6, (-13 - x) * .6) : 0);
      K.steps(-13, 6.5, -1, 0, 8, 1.0, .6, 4.4, .6, K.mat); K.box(5, 6, 4.4, -24.5, 4.6 - 3, 6.5);
      // 나가는 계단: 문 너머 어둠 속으로 끝없이
      const downH = (x, z) => z < -21 ? (z + 21) * .64 : 0;
      K.rect(-2.9, 2.9, -36, -20, downH);
      for (let i = 0; i < 22; i++) K.box(5.8, 1, .7, 0, -.45 * (i + 1) - .5, -21 - .35 - i * .7, K.matDark);
      K.box(1.2, 14, 16, -3.5, -4, -28, K.matDark); K.box(1.2, 14, 16, 3.5, -4, -28, K.matDark);
      // 거대한 문
      for (const s of [-1, 1]) { K.box(2.8, 17, 3, s * 4.7, 8.5, -20.4); K.ob(s * 4.7, -20.4, 1.9); K.ob(s * 6, -20.4, 1.9); }
      K.box(13.4, 2, 3.6, 0, 18, -20.4); K.box(12.2, .6, 3.2, 0, 16.8, -20.4, K.matDark);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 3), K.mat); ped.rotation.set(-Math.PI / 2, 0, 0); ped.scale.set(4.8, 3.1, 2); ped.position.set(0, 20, -20.4); scene.add(ped);
      // 문 양옆 높은 담과 절벽
      K.rock(16, 26, 4, -14, 9, -22.5); K.rock(16, 26, 4, 14, 9, -22.5);
      K.rock(5, 40, 21, -18, 14, -10.5, .22); K.rock(5, 40, 34, 18, 14, -4, .22);
      K.rock(5, 40, 20, -18, 14, 19.5, .22); K.rock(5, 14, 5, -18, 13, 6.5, .2);
      // 기둥이 늘어선 길: 몇 개는 무너졌다
      const zs = [4, -1, -6, -11, -15.5];
      zs.forEach((z, i) => { for (const s of [-1, 1]) K.column(s * 8, z, 9.5, .7, { broken: (i * 3 + (s > 0 ? 1 : 0)) % 4 === 1 }); });
      // 쇠사슬: 절벽에 박혀 광장 위를 가로지른다
      K.chain([-16, 24, -2], [16, 22, -8], 7, 1.3);
      K.chain([-16, 18, 8], [-4.6, 17, -19], 5, 1);
      K.chain([16, 26, 6], [4.6, 18, -19], 6, 1);
      K.chain([-16, 30, -14], [-15, 0, -14], 0, 1.1);
      // 위에서 새어 드는 희미한 바깥빛
      K.shaft(0, 26, -2, 3.5, 11, 52, .045);
      K.shaft(-6, 28, 8, 1.5, 4, 40, .03);
      // 케임브리지에서 가져온 분필 마법진과 칠판
      { const t = mkTex(512, 512, c => { c.strokeStyle = 'rgba(245,240,228,.9)'; c.fillStyle = 'rgba(245,240,228,.9)'; c.lineCap = 'round'; const q = rng(5); for (const [rr, w] of [[236, 5], [214, 3], [150, 4]]) { c.lineWidth = w; c.beginPath(); for (let a = 0; a <= TAU + .04; a += .04) { const k = rr + Math.sin(a * 9 + q()) * 1.6; c.lineTo(256 + Math.cos(a) * k, 256 + Math.sin(a) * k); } c.stroke(); } c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 7; i++) { const a = i * TAU * 3 / 7 - Math.PI / 2; c.lineTo(256 + Math.cos(a) * 150, 256 + Math.sin(a) * 150); } c.stroke(); c.font = '34px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; ['∀', '∃', '¬', '→', '⊢', 'P', 'Q', '∧', '∨', 'λ', 'Ω', '∴'].forEach((g, i) => { const a = i / 12 * TAU; c.save(); c.translate(256 + Math.cos(a) * 184, 256 + Math.sin(a) * 184); c.rotate(a + Math.PI / 2); c.fillText(g, 0, 0); c.restore(); }); c.font = 'italic 26px serif'; c.fillText('¬(A ∧ ¬A)', 256, 256); });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .55, depthWrite: false, color: 0xf4eee0 })); m.rotation.x = -Math.PI / 2; m.position.set(-.4, .03, 3.2); scene.add(m);
        K.tickers.push((dt, T) => { m.material.opacity = .45 + .12 * Math.sin(T * .9); });
        const bd = new THREE.Group(); const fr = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, .18), stoneMat(0x4a3424, 1)); bd.add(fr); const sl = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.2), new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 1, map: mkTex(512, 300, c => { c.fillStyle = '#1d2420'; c.fillRect(0, 0, 512, 300); c.strokeStyle = 'rgba(240,236,226,.75)'; c.fillStyle = 'rgba(240,236,226,.8)'; c.font = '30px serif'; c.fillText('Katabasis  ⊢  descent', 30, 60); c.font = 'italic 26px serif'; c.fillText('∀x (Px → Qx)   ⊬   ∃x Px', 30, 120); c.fillText('A ↔ ¬A  ?', 30, 175); c.lineWidth = 2; c.beginPath(); c.arc(400, 210, 55, 0, TAU); c.stroke(); c.fillText('Ω', 388, 220); }) })); sl.position.z = .1; bd.add(sl); bd.position.set(-9.4, 2.4, 1.5); bd.rotation.y = Math.PI / 2; const leg = new THREE.Mesh(new THREE.BoxGeometry(.15, 2.4, .15), stoneMat(0x4a3424, 1)); leg.position.set(0, -1.6, 0); bd.add(leg); scene.add(bd); K.ob(-9.4, 1.5, .8); }
      const altar = K.altar(0, -13);
      for (const [x, z] of [[-4.6, 5], [4.6, 5], [-4.6, -5], [4.6, -5], [-2.9, -17.4], [2.9, -17.4]]) K.brazier(x, z);
      K.trail(ringTex, 0xb8a684, 20, { size: 1.1, a: .16, life: 1.1 });
      for (let i = 0; i < 6; i++) K.ghost((r() - .5) * 20, (r() - .5) * 26 - 2, { roam: 5 });
      K.giant(-30, -26, -120, 13, { a: .5 });
      K.farCourt(26, -34, -150, 1.6);
      K.embers(90, 0xff8a3c, .14, .8);
      K.embers(60, 0x9a9088, .1, .35);
      K.mist(10, -30, 30, -18, 10, .3, 10, .1);
      return Object.assign(K, {
        key: 'gate', baseFog: .026,
        spots: [[-.8, 1.5], [.6, -17.4]], passed: (x, z, L) => z < L.z + 1.3,   // 작은 빛이 놓이는 자리
        spawn: { start: [-.4, 6.2, Math.PI], top: [-20.6, 6.5, Math.PI / 2], topTo: [-10.8, 6.5], bottom: [0, -26.6, Math.PI], bottomTo: [0, -18.5], altar: [0, -10.8, Math.PI] },
        route: (x, z) => { const w = []; if (x < -13) w.push([-10.8, 6.5], [-5, 6.5]); if (z > -10.5) w.push([1.9, -10.5]); if (z > -15.4) w.push([1.9, -15.4]); w.push([0, -19.8], [0, -32]); return w; },
        downAt: -1.8, upAt: 99
      });
    }

    /* ─────────── ② 레테 강: 검은 강과 안개, 망자 ─────────── */
    function buildLethe() {
      const scene = new THREE.Scene(), FOG = 0x101113;
      scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .042);
      scene.add(new THREE.HemisphereLight(0x8a90a4, 0x1c1c22, .85));
      const moon = new THREE.DirectionalLight(0xb4c0dc, .55); moon.position.set(-10, 30, -6); scene.add(moon);
      const K = Kit(scene, 202, 0x6c645b), r = K.r;
      const shoreM = stoneMat(0x4f4842, 5);
      // 강
      const W = 160, D = 20, river = new THREE.PlaneGeometry(W, D, 80, 14); river.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(river, new THREE.MeshPhongMaterial({ color: 0x040506, specular: 0x5c5e66, shininess: 70 }));
      water.position.set(0, -1.25, -7); scene.add(water);
      const wp = river.attributes.position, base = Float32Array.from(wp.array);
      let wf = 0;
      K.tickers.push((dt, T) => {
        if ((wf++ & 1)) return;
        for (let i = 0; i < wp.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; wp.setY(i, .09 * Math.sin(x * .35 - T * .9 + z * .2) + .05 * Math.sin(x * .9 + T * 1.3 - z * .6)); }
        wp.needsUpdate = true; river.computeVertexNormals();
      });
      // 가까운 기슭, 다리, 먼 기슭
      K.rock(30, 4, 11, 0, -2, 7.6, .08, shoreM); K.box(40, 4, 22, 0, -2.06, 23.6, shoreM); K.rect(-13, 13, 2.2, 12.4);
      K.rock(30, 4, 12, 0, -2, -22.2, .08, shoreM); K.rect(-13, 13, -27.6, -16.6);
      const archH = z => { const t = clamp((2.6 - z) / 19.6, 0, 1); return .95 * Math.sin(Math.PI * t); };
      K.rect(-1.65, 1.65, -17, 2.6, (x, z) => archH(z));
      for (let i = 0; i < 28; i++) {
        const z = 2.6 - (i + .5) * 19.6 / 28, h = archH(z);
        K.box(3.4, .5, .75, 0, h - .25, z, K.mat);
        if (i % 3 === 0) for (const s of [-1, 1]) K.box(.25, .7, .25, s * 1.6, h + .35, z, K.mat);
      }
      for (const z of [-2.5, -9.5]) K.box(2.6, 4, 1.6, 0, -2.8 + archH(z) - .7, z, K.matDark);
      // 나가는 계단: 먼 기슭의 절벽 틈으로
      const downH = (x, z) => z < -27.6 ? (z + 27.6) * .64 : 0;
      K.rect(-1.9, 1.9, -40, -27.4, downH);
      for (let i = 0; i < 18; i++) K.box(3.8, 1, .7, 0, -.45 * (i + 1) - .5, -27.6 - .35 - i * .7, K.matDark);
      K.rock(12, 30, 10, -8.2, 10, -33); K.rock(12, 30, 10, 8.2, 10, -33);
      K.box(5, 2, 4, 0, 9, -29.5, K.matDark);
      // 들어오는 계단
      K.rect(13, 23, 4.6, 9.4, x => x > 13 ? Math.min(4.6, (x - 13) * .6) : 0);
      K.steps(13, 7, 1, 0, 8, 1, .6, 4.4, .6, K.mat);
      K.rock(6, 22, 18, 22, 6, -6, .2); K.rock(6, 22, 14, 22, 6, 18, .2); K.rock(6, 10, 6, 22, 13, 7, .2); K.rock(6, 22, 26, -21, 6, 0, .2);
      // 물속의 부서진 기둥과 신전 잔해
      [[-7, -6], [-11, -12], [6, -4], [10, -11], [-18, -3], [19, -9], [-26, -10], [28, -5]].forEach(([x, z], i) => K.column(x, z, 8, .65, { broken: i % 3 !== 0, y: -2.2, solid: false, fallen: false }));
      K.column(-7, -24, 9, .7, { broken: true }); K.column(7, -24.5, 9, .7);
      K.column(-9, 6, 8, .65, { broken: true });
      // 강을 가로지르는 쇠사슬
      K.chain([-21, 24, -20], [22, 22, 2], 6, 1.2);
      K.chain([-21, 21, -2], [8, 22, -33], 5, 1);
      K.chain([-6, 30, -8], [-6, -1.2, -8], 0, 1);
      K.chain([11, 30, -12], [11, -1.2, -12], 0, 1);
      const altar = K.altar(0, -21.2);
      // 강을 떠도는 망자: 반쯤 잠겨 하류로 흘러간다
      for (let i = 0; i < 12; i++) K.ghost((r() - .5) * 60, -14 + r() * 13, { y: -1.7, drift: .25 + r() * .35, wrap: 34, a: .12 + r() * .1, roam: 0 });
      for (let i = 0; i < 5; i++) K.ghost((r() - .5) * 20, r() < .5 ? 5 + r() * 5 : -19 - r() * 6, { roam: 4 });
      K.giant(32, -30, -110, 15, { a: .55 });
      K.farCourt(-34, -30, -160, 1.8);
      K.mist(26, -40, 40, -18, 2, -.6, 12, .14, 0x8d8f95, .35);
      K.mist(8, -30, 30, -28, 10, .2, 9, .08);
      K.embers(50, 0xff8a3c, .12, .6);
      K.embers(60, 0x8e8a86, .09, .25);
      return Object.assign(K, {
        key: 'lethe', baseFog: .042,
        spots: [], finish: (x, z) => z < 4.4,
        spawn: { start: [0, 8.4, Math.PI], top: [20.6, 7, -Math.PI / 2], topTo: [8.5, 7], bottom: [0, -33.2, Math.PI], bottomTo: [0, -24.5], altar: [0, -19, Math.PI] },
        route: (x, z) => { const w = []; if (x > 13) w.push([8.5, 7]); if (z > 3.6) w.push([0, 3.6]); if (z > -16) w.push([0, -16]); if (z > -19.5) w.push([2.2, -19.5]); if (z > -23.5) w.push([2.2, -23.5]); w.push([0, -26], [0, -38]); return w; },
        downAt: -99, upAt: 99
      });
    }

    /* ─────────── ③ 최후의 법정: 빛이 거의 없는, 있을 수 없는 건축 ─────────── */
    function buildLast() {
      const scene = new THREE.Scene(), FOG = 0x0a0606;
      scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .04);
      scene.add(new THREE.HemisphereLight(0x8a6458, 0x2a100c, .85));
      const pitL = new THREE.PointLight(0xb02a18, 3.2, 40, 1.4); pitL.position.set(0, -7, 0); scene.add(pitL);
      const K = Kit(scene, 303, 0x4a403b), r = K.r;
      // 구덩이를 둘러싼 고리 바닥
      const prof = [[6.8, -5], [6.6, -1], [6.8, 0], [13.2, 0], [13.6, -2], [12.6, -6]].map(p => new THREE.Vector2(p[0], p[1]));
      const ringM = stoneMat(0x3c3431, 4); ringM.side = THREE.DoubleSide;
      const ring = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), ringM); scene.add(ring); K.pick.push(ring);
      K.ring(6.85, 13.15);
      // 끝을 알 수 없는 아래: 아주 먼 붉은빛
      const deep = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: BLOOD, fog: false, transparent: true, opacity: .55 })); deep.rotation.x = -Math.PI / 2; deep.position.y = -60; scene.add(deep);
      const deepG = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xa82a18, fog: false, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending })); deepG.scale.setScalar(26); deepG.position.y = -30; scene.add(deepG);
      K.tickers.push((dt, T) => { pitL.intensity = 2.8 + .6 * Math.sin(T * .6) + .3 * Math.sin(T * 1.7); deepG.material.opacity = .4 + .12 * Math.sin(T * .6); });
      // 구덩이로 내려가는 좁은 계단 (θ = π)
      const downH = (x) => x > -7 ? -(x + 7) * .8 : 0;
      K.rect(-7.6, -0.9, -1.2, 1.2, downH);
      for (let i = 0; i < 9; i++) K.box(.7, .5, 2.4, -7 + .35 + i * .7, -.56 * (i + 1) - .25, 0, K.matDark);
      K.box(16, 2, 12, 20.4, -1.02, 0, stoneMat(0x3c3431, 4));
      // 들어오는 계단 (θ = 0)
      K.rect(13, 21.5, -2, 2, x => x > 13 ? Math.min(4.6, (x - 13) * .6) : 0);
      K.steps(13, 0, 1, 0, 8, 1, .6, 3.8, .6, K.mat);
      // 기울어진 기둥, 거꾸로 매달린 기둥, 떠 있는 기둥 조각
      for (let k = 0; k < 9; k++) {
        const a = k / 9 * TAU + .35, rr = 12.3; if (Math.abs(Math.cos(a)) > .93 || Math.sin(a) > .45) continue;
        K.column(Math.cos(a) * rr, Math.sin(a) * rr, 7 + r() * 3, .55, { tilt: (r() - .5) * .45, ry: r() * TAU, broken: r() < .35, fallen: false });
      }
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, rr = 14 + r() * 6; if (Math.sin(a) > .3) continue; K.column(Math.cos(a) * rr, Math.sin(a) * rr, 9, .6, { inv: true, y: 15 + r() * 7 }); }
      const floaters = [];
      for (let k = 0; k < 9; k++) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 1.5 + r() * 2, 14), K.mat); const a = r() * TAU, rr = 2 + r() * 4;
        m.position.set(Math.cos(a) * rr, k < 6 ? -7 + r() * 7 : 13 + r() * 4, Math.sin(a) * rr); m.rotation.set(r() * TAU, r() * TAU, 0); scene.add(m);
        floaters.push({ m, y: m.position.y, ph: r() * TAU, sp: .1 + r() * .2 });
      }
      K.tickers.push((dt, T) => floaters.forEach(f => { f.m.position.y = f.y + Math.sin(T * .3 + f.ph) * .6; f.m.rotation.x += f.sp * dt; f.m.rotation.z += f.sp * .6 * dt; }));
      // 하늘에 거꾸로 걸린 계단
      for (let i = 0; i < 12; i++) K.box(3, .5, .8, -4 + i * .9, 18 - i * .55, -16 - i * .2, K.matDark).rotation.z = Math.PI;
      // 어디로도 이어지지 않는 문틀
      for (const [x, z, ry] of [[9.6, -6.8, .6], [-11.5, -5, -.5], [-8.2, -8.6, -.8]]) {
        const g = new THREE.Group(); const m = K.mat;
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(.5, 4.2, .5), m); p1.position.set(-1.1, 2.1, 0);
        const p2 = p1.clone(); p2.position.x = 1.1; const l = new THREE.Mesh(new THREE.BoxGeometry(2.8, .5, .6), m); l.position.y = 4.4;
        g.add(p1, p2, l); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
        K.ob(x + Math.cos(ry) * -1.1, z - Math.sin(ry) * -1.1, .45); K.ob(x + Math.cos(ry) * 1.1, z - Math.sin(ry) * 1.1, .45);
      }
      // 구덩이 속으로 늘어진 쇠사슬
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + .2; K.chain([Math.cos(a) * 18, 26, Math.sin(a) * 18], [Math.cos(a) * 3, -40, Math.sin(a) * 3], 2, 1.1, 0x3a201a); }
      K.chain([-16, 14, -14], [16, 12, -10], 6, 1.2, 0x3a201a);
      // 움직이지 않는 망자들: 고리 가장자리에서 구덩이를 바라본다
      for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + .15, rr = 7.6; if (Math.abs(Math.cos(a)) > .9 || (Math.sin(a) < -.85)) continue; K.ghost(Math.cos(a) * rr, Math.sin(a) * rr, { still: true, face: Math.atan2(-Math.cos(a), -Math.sin(a)), a: .1, s: .95 }); }
      for (let k = 0; k < 4; k++) K.ghost((r() - .5) * 24, (r() - .5) * 24, { roam: 3, a: .1 });
      for (let k = 0; k < 6; k++) K.crack(Math.cos(k) * 9.5, Math.sin(k) * 9.5, 3, k * 1.3);
      const altar = K.altar(0, -10);
      K.giant(-6, -60, -100, 22, { a: .7 });
      K.farCourt(40, -48, -150, 1.4, 0xc0301c);
      K.embers(120, 0xff6a2c, .13, 1.1);
      K.embers(50, 0x6e6560, .09, .3);
      K.mist(10, -30, 30, -20, 20, -2.5, 10, .09, 0x5a3430, .25);
      return Object.assign(K, {
        key: 'last', baseFog: .04, lanternBoost: 1.35,
        calm: .12,   // 움직임을 거의 멈춰 문장에 집중하게
        yaw: Math.PI / 2, spots: [[-.5, -7.7], [-6, -5.4]], passed: (x, z, L) => x < L.x + 1.2,
        spawn: { start: [12, 0, -Math.PI / 2], bottom: [-2.6, 0, -Math.PI / 2], bottomTo: [-9.6, 0], altar: [0, -7.8, Math.PI] },
        route: (x, z) => {
          if (x < 0 && Math.hypot(x, z) < 6.95) return [[-1.1, 0]];
          const w = []; if (x > 10.5) w.push([8.1, 0]);
          let a = Math.atan2(x > 10.5 ? 0 : z, x > 10.5 ? 8.1 : x); const tgt = Math.PI, dir = a > .05 && a < 3 ? 1 : -1; if (a >= 3) a -= TAU;
          let d = (tgt * dir) - a; const steps = Math.max(1, Math.ceil(Math.abs(d) / .35));
          for (let i = 1; i <= steps; i++) { const t = a + d * i / steps; w.push([Math.cos(t) * 8.1, Math.sin(t) * 8.1]); }
          w.push([-7.4, 0], [-1.1, 0]); return w;
        },
        downAt: -1.8, upAt: 99
      });
    }

    const common = (K, o2) => Object.assign(K, { passed: (x, z, L) => z < L.z + 1.2, downAt: -1.8, upAt: 99 }, o2);

    /* ─────────── 제1지옥: 황금빛 신전. 왼쪽 벽감의 거대한 거울에 조금 늦은 그림자가 비친다 ─────────── */
    function buildPride() {
      const scene = new THREE.Scene(), FOG = 0x3a2c18; scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .019);
      scene.add(new THREE.HemisphereLight(0xe0b878, 0x2a1a0c, .74)); const sun = new THREE.DirectionalLight(0xffcf86, .85); sun.position.set(14, 30, 6); scene.add(sun);
      const K = Kit(scene, 411, 0xb89c6e), r = K.r, gold = new THREE.MeshStandardMaterial({ color: 0xc9983f, roughness: .38, metalness: .55, emissive: 0x5a3a10, emissiveIntensity: .5 }), floor = stoneMat(0xa58c64, 7);
      K.box(26, 2, 46, 0, -1, -8, floor); K.box(36, 2, 20, 0, -1.01, 25, floor); K.box(5, .06, 20, 0, .01, 23.4, stoneMat(0x6d3026, 3)); K.box(5, .06, 43, 0, .02, -8, stoneMat(0x6d3026, 3)); K.rect(-12.2, 12.2, -30.6, 14.4); K.exit(0, -31); for (const s of [-1, 1]) K.box(1.1, 13, 16, s * 3.7, 5.6, -41.2, K.matDark); K.box(8.4, .6, 16, 0, 11.4, -41.2, K.matDark); { const b = new THREE.Mesh(new THREE.PlaneGeometry(9, 30), new THREE.MeshBasicMaterial({ color: 0x0a0603, fog: false })); b.position.set(0, -2, -47.6); scene.add(b); }
      for (let z = 10; z > -29; z -= 6.4) for (const s of [-1, 1]) { if (s < 0 && z < -2 && z > -14) continue; const c = K.column(s * 7.6, z, 13, .85); const b = new THREE.Mesh(new THREE.TorusGeometry(.86, .12, 6, 20), gold); b.rotation.x = Math.PI / 2; b.position.y = 1.2; c.add(b); const b2 = b.clone(); b2.position.y = 12.8; c.add(b2); }
      for (const s of [-1, 1]) { K.box(2.2, 1.6, 46, s * 7.6, 15, -8); K.box(2.6, .35, 46, s * 7.6, 16, -8, gold); }
      // 끝의 신전 정면과 문
      for (const s of [-1, 1]) { K.box(9, 18, 2.4, s * 7.6, 9, -32.4); K.box(.5, 11, 2.8, s * 3, 5.5, -32.2, gold); K.ob(s * 3.6, -31.6, .9); }
      K.box(6.4, 7, 2.4, 0, 14.6, -32.4); K.box(7, .5, 2.8, 0, 11.2, -32.2, gold);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 3), K.mat); ped.rotation.set(-Math.PI / 2, 0, 0); ped.scale.set(13.6, 3, 5); ped.position.set(0, 20.4, -32.4); scene.add(ped);
      K.sprite(0, 20, -30.6, 5, 5, 0xffc860, .75);
      K.rock(5, 34, 52, 19, 8, -8, .2); K.rock(5, 34, 60, -28, 8, -8, .2); K.box(5, 24, 20, -15, 11, 8.5, K.matDark); K.box(5, 24, 20, -15, 11, -24.5, K.matDark); K.box(5, 13, 13, -15, 17, -8, K.matDark);
      // 얼굴 없는 황금상: 받침 위에서 서로를 내려다본다
      for (const [x, z] of [[10.4, 6.6], [10.4, -6.2], [10.4, -19], [-10.4, 6.6], [-10.4, -19]]) { K.box(2, 1.7, 2, x, .85, z); K.ob(x, z, 1.5); const st = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.8, 0], [.62, 1.6], [.8, 2.7], [.5, 3.3], [.2, 3.5], [0, 3.5]].map(p => new THREE.Vector2(p[0], p[1])), 16), gold); st.position.set(x, 1.7, z); scene.add(st); const hd = new THREE.Mesh(new THREE.SphereGeometry(.36, 14, 10), gold); hd.position.set(x, 5.5, z); scene.add(hd); const cr = new THREE.Mesh(new THREE.TorusGeometry(.5, .05, 6, 18), gold); cr.position.set(x, 5.8, z); cr.rotation.x = 1.3; scene.add(cr); }
      // 탐욕: 흩어진 금화 더미
      const coin = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .15, .035, 10), gold, 420), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), hs = [[5, -23], [-5.4, -24], [10.6, .4], [-10.6, -25.5], [5.6, 9.6]];
      for (let k = 0; k < 420; k++) { const h = hs[k % hs.length], d = Math.pow(r(), .7) * 1.7, a = r() * TAU; e.set((r() - .5) * .9, r() * 6, (r() - .5) * .9); m4.compose(new THREE.Vector3(h[0] + Math.cos(a) * d, .04 + (1.7 - d) * .45 * r(), h[1] + Math.sin(a) * d), q.setFromEuler(e), one); coin.setMatrixAt(k, m4); } scene.add(coin);
      // 거울
      const dark = new THREE.MeshBasicMaterial({ color: 0x120c07, side: THREE.BackSide }), niche = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9.4), dark); niche.position.set(-16, 4.5, -8); scene.add(niche);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9), new THREE.MeshBasicMaterial({ color: 0xd8b878, transparent: true, opacity: .13, depthWrite: false })); glass.rotation.y = Math.PI / 2; glass.position.set(-11.45, 4.5, -8); scene.add(glass);
      for (const z of [-3, -13]) K.box(.9, 10, .7, -11.5, 5, z, gold); K.box(.9, .8, 10.7, -11.5, 9.6, -8, gold);
      K.mirror = { x: -11.5, z0: -12.6, z1: -3.4 };
      K.shaft(4, 24, -4, 1.6, 5, 46, .075, 0xffcf80); K.shaft(-4, 24, -18, 1.4, 5, 46, .07, 0xffcf80); K.shaft(1, 25, 8, 1.2, 4, 48, .06, 0xffcf80);
      for (const [x, z] of [[-4.4, 7], [4.4, -1], [-4.4, -17], [4.4, -27], [-4.4, -27]]) K.brazier(x, z);
      for (let i = 0; i < 5; i++) K.ghost((r() - .5) * 12, 8 - r() * 34, { roam: 4, color: 0xe0c898 });
      K.trail(ringTex, 0xffd27a, 26, { size: 1.7, a: .5, life: 1.3, add: 1 }); K.embers(110, 0xffc766, .11, .28);
      // 황금빛 도서관: 기둥 뒤로 끝없이 이어지는 서가
      { const frame = new THREE.MeshStandardMaterial({ color: 0x6a4a22, roughness: .5, metalness: .35, emissive: 0x2a1808, emissiveIntensity: .5 });
        for (const [x, z0, z1] of [[11.6, -28, 13], [-11.6, 3, 13], [-11.6, -28, -15]]) { const len = z1 - z0, tex = spineTex.clone(); tex.needsUpdate = true; tex.repeat.set(len / 3, 3); const bm = new THREE.MeshStandardMaterial({ map: tex, roughness: .8, emissive: 0x3a2410, emissiveIntensity: .45 }); const sh = new THREE.Mesh(new THREE.BoxGeometry(len, 9, .8), [frame, frame, frame, frame, bm, bm]); sh.rotation.y = Math.PI / 2; sh.position.set(x, 4.5, (z0 + z1) / 2); scene.add(sh); }
        // 끝없는 계단: 서가 사이에서 나선을 그리며 빛이 닿지 않는 곳까지 오른다
        const cx = 5.2, cz = -11.6, stepM = new THREE.MeshStandardMaterial({ color: 0xb89058, roughness: .45, metalness: .45, emissive: 0x4a3010, emissiveIntensity: .55 }), sg = new THREE.BoxGeometry(1.5, .16, .62);
        const n = 120, im = new THREE.InstancedMesh(sg, stepM, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
        for (let i = 0; i < n; i++) { const a = i * .34 + Math.PI, y = .1 + i * .3, rr = 1.6; e.set(0, -a, 0); m4.compose(new THREE.Vector3(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr), q.setFromEuler(e), one); im.setMatrixAt(i, m4); }
        scene.add(im); K.ob(cx, cz, 2.3);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, 40, 10), gold); pole.position.set(cx, 20, cz); scene.add(pole);
        K.shaft(cx, 30, cz, 1.2, 3.2, 60, .05, 0xffd890); }
      return common(K, { key: 'pride', baseFog: .019, spots: [[-2.2, 3.5], [2.4, -9.6]], spawn: { start: [-1.1, 8.2, Math.PI] }, route: way([[0, 6], [-1, -8], [0, -18], [0, -28], [0, -42]]) });
    }

    /* ─────────── 제2지옥: 분홍 달 아래 검은 연못과 꽃나무 ─────────── */
    function buildDesire() {
      const scene = new THREE.Scene(), FOG = 0x321d2c; scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .021);
      scene.add(new THREE.HemisphereLight(0xe0a8bc, 0x24121e, .78)); const moonL = new THREE.DirectionalLight(0xffc4cc, .6); moonL.position.set(12, 24, -30); scene.add(moonL);
      const K = Kit(scene, 522, 0x9a8088), r = K.r, st = stoneMat(0x8a6f78, 3), bark = stoneMat(0x4a343a, 2);
      const isle = (x, z, rr) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * .86, 2.2, 40), st); m.position.set(x, -1.1, z); scene.add(m); const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, .16, 6, 60), K.mat); rim.rotation.x = Math.PI / 2; rim.position.set(x, .02, z); scene.add(rim); K.disc(x, z, rr - .4); };
      isle(0, 8, 6.4); isle(0, -9.5, 8.2); isle(0, -28, 6.6);
      const span = (z0, z1) => { const n = Math.round((z1 - z0) / .62), hh = z => .95 * Math.sin(Math.PI * clamp((z - z0) / (z1 - z0), 0, 1)); K.rect(-1.55, 1.55, z0, z1, (x, z) => hh(z)); for (let i = 0; i < n; i++) { const z = z0 + (i + .5) * (z1 - z0) / n; K.box(3.2, .3, .66, 0, hh(z) - .15, z); if (i % 3 === 0) for (const s of [-1, 1]) K.box(.16, .8, .16, s * 1.5, hh(z) + .4, z); } };
      span(-2.4, 2.6); span(-22.6, -16.6); K.exit(0, -33.8);
      for (const s of [-1, 1]) { K.box(1.1, 8, 1.1, s * 3.1, 4, -33.6); K.ob(s * 3.1, -33.6, .9); } K.box(8.4, .9, 1.4, 0, 8.3, -33.6);
      const pg = new THREE.PlaneGeometry(150, 130, 60, 50); pg.rotateX(-Math.PI / 2); const water = new THREE.Mesh(pg, new THREE.MeshPhongMaterial({ color: 0x2a1626, specular: 0x4a2c38, shininess: 24 })); water.position.set(0, -.75, -20); scene.add(water);
      const wp = pg.attributes.position, base = Float32Array.from(wp.array); let wf = 0;
      K.tickers.push((dt, T) => { if (wf++ % 3) return; for (let i = 0; i < wp.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; wp.setY(i, .1 * Math.sin(x * .3 - T * .6 + z * .2) + .06 * Math.sin(x * .7 + T * .9 - z * .5)); } wp.needsUpdate = true; pg.computeVertexNormals(); });
      const disc = mkTex(256, 256, c => { const g = c.createRadialGradient(100, 96, 10, 128, 128, 126); g.addColorStop(0, '#fff1ea'); g.addColorStop(.7, '#f2bfc2'); g.addColorStop(.97, '#d892a0'); g.addColorStop(1, 'rgba(216,146,160,0)'); c.fillStyle = g; c.beginPath(); c.arc(128, 128, 126, 0, TAU); c.fill(); c.globalAlpha = .1; c.fillStyle = '#a05a70'; for (const p of [[150, 90, 24], [96, 150, 32], [160, 165, 18], [80, 90, 12]]) { c.beginPath(); c.arc(p[0], p[1], p[2], 0, TAU); c.fill(); } });
      K.sprite(14, 32, -118, 130, 130, 0xc06a80, .5); K.sprite(14, 32, -116, 34, 34, 0xffffff, .95, { map: disc, normal: true }); for (let k = 0; k < 7; k++) K.sprite(13 + (r() - .5) * 4, -.5, -50 - k * 8, 9 + k * 2.4, .7, 0xffb8c0, .3);
      K.tree(-4.4, -11.5, 10.5, bark, 0xf0b4c0); K.tree(5, 9.6, 7, bark, 0xe8a0b4); K.tree(-4.6, -30.5, 7.5, bark, 0xf4c4c8);
      for (const [x, z, h] of [[-17, -4, 12], [16, -17, 13], [-15, -32, 11], [18, 5, 10]]) { isle(x, z, 2.4); K.tree(x, z, h, bark, 0xd890a8); } K.regions = K.regions.filter(q => !(q.t === 'c' && Math.abs(q.x) > 10));
      // 흔들리는 얇은 장막
      for (const [x, z, y, w] of [[-8.6, -3, 5, 3.2], [8.8, -5, 6, 3.6], [7, -16.5, 5, 3], [-8, -19, 6, 3.4], [4.4, -30, 5, 2.6]]) { const g = new THREE.PlaneGeometry(w, 11, 8, 1), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe8b0bc, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false })), p = g.attributes.position, b = Float32Array.from(p.array), ph = r() * 9; m.position.set(x, y, z); m.rotation.y = (r() - .5); scene.add(m); K.tickers.push((dt, T) => { for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(b[i * 3] * 1.6 + T * .9 + ph) * .35 * (b[i * 3 + 1] < 0 ? 1.5 : .3)); p.needsUpdate = true; }); }
      // 물 위의 등: 다가가면 하나씩 떠오른다
      K.floatLamps = []; for (let k = 0; k < 26; k++) { const x = (r() - .5) * 34, z = 14 - r() * 50; if ([[0, 8, 7.4], [0, -9.5, 9.2], [0, -28, 7.6]].some(c => Math.hypot(x - c[0], z - c[1]) < c[2]) || Math.abs(x) < 2.4) continue; const l = K.sprite(x, -.35, z, .9, .9, 0xffb890, .8, { fog: true }), L = { l, x, z, up: 0, go: false, ph: r() * 9 }; K.floatLamps.push(L); K.tickers.push((dt, T, cx, cz) => { if (Math.hypot(cx - x, cz - z) < 8.5) L.go = true; if (L.go) L.up += dt * (.5 + L.up * .08); l.position.y = -.35 + L.up + Math.sin(T + L.ph) * .06; l.position.x = x + Math.sin(T * .5 + L.ph) * Math.min(1, L.up * .2); l.scale.setScalar(.9 + Math.min(1, L.up * .4) * .7); if (L.up > 26) { L.up = 0; L.go = false; } }); }
      for (const [x, z] of [[-3.2, 5], [5.6, -6], [5, -14], [3.4, -30.4]]) K.brazier(x, z);
      for (const [x, z] of [[-1.6, -7.4], [-.6, -7], [4, 6.2]]) K.ghost(x, z, { roam: 2, color: 0xf0c8d0 }); for (let i = 0; i < 5; i++) K.ghost((r() - .5) * 40, 10 - r() * 50, { roam: 6, y: -.5, color: 0xe0a8bc });
      K.petals(230, petalTex, 0xf2bcc8, .24, .55); K.mist(14, -36, 36, -46, 10, -.4, 11, .13, 0xc890a4, .3); K.trail(petalTex, 0xffc8d4, 60, { size: .34, a: .9, life: 5, many: 3, spread: .9 });
      return common(K, { key: 'desire', baseFog: .021, spots: [[-1.4, 6], [1, -4]], spawn: { start: [-.7, 9.4, Math.PI] }, route: way([[0, 2.4], [0, -2.6], [2, -10], [0, -16.4], [0, -23], [0, -31], [0, -45]]) });
    }

    /* ─────────── 제3지옥: 갈라진 바닥과 용암. 발을 디딜 때마다 바닥이 달아오른다 ─────────── */
    function buildWrath() {
      const scene = new THREE.Scene(), FOG = 0x260b06; scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .024);
      scene.add(new THREE.HemisphereLight(0xb0543a, 0x8a220e, .95)); const up = new THREE.DirectionalLight(0xff5a28, .55); up.position.set(4, -12, 6); scene.add(up); const top = new THREE.DirectionalLight(0xc08070, .35); top.position.set(-8, 24, 10); scene.add(top);
      const K = Kit(scene, 633, 0x64483e), r = K.r, pl = stoneMat(0x5a4038, 3);
      const plate = (x0, x1, z0, z1) => { K.rock(x1 - x0 + .5, 5, z1 - z0 + .5, (x0 + x1) / 2, -2.52, (z0 + z1) / 2, .035, pl); K.box(x1 - x0 + .2, .3, z1 - z0 + .2, (x0 + x1) / 2, -.15, (z0 + z1) / 2, pl); K.rect(x0, x1, z0, z1); };
      plate(-6.4, 6.4, 5, 14.4); plate(-2, 1.8, -3.2, 5.6); plate(-9.4, 7.4, -15.4, -3); plate(3, 6.6, -23, -15); plate(-7, 8.4, -33.6, -22.6); K.exit(0, -34);
      K.solid = [];
      const lava = mkTex(256, 256, c => { const q = rng(9); c.fillStyle = '#5a0d04'; c.fillRect(0, 0, 256, 256); for (let k = 0; k < 120; k++) { const x = q() * 256, y = q() * 256, s = 10 + q() * 34, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, q() < .5 ? 'rgba(255,150,40,.75)' : 'rgba(30,4,2,.8)'); g.addColorStop(1, 'rgba(120,20,6,0)'); c.fillStyle = g; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { c.save(); c.translate(a, b); c.fillRect(x - s, y - s, s * 2, s * 2); c.restore(); } } }); lava.wrapS = lava.wrapT = THREE.RepeatWrapping; lava.repeat.set(9, 9);
      const lm = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), new THREE.MeshBasicMaterial({ map: lava, color: 0xff9060 })); lm.rotation.x = -Math.PI / 2; lm.position.set(0, -4.4, -20); scene.add(lm); K.tickers.push((dt, T) => { lava.offset.set(T * .006, Math.sin(T * .1) * .03 + T * .004); lm.material.color.setRGB(1, .5 + .08 * Math.sin(T * .7), .32); });
      for (let k = 0; k < 22; k++) { const s = k % 2 ? 1 : -1, x = s * (12 + r() * 16), z = 16 - k * 2.9, h = 6 + r() * 17, m = new THREE.Mesh(new THREE.ConeGeometry(1.5 + r() * 2.6, h, 5), K.matDark); m.position.set(x, h / 2 - 6, z); m.rotation.set((r() - .5) * .3, r() * 6, (r() - .5) * .4); scene.add(m); }
      for (const [x, z, t] of [[-5.2, 7, .16], [5.4, 11.6, 0], [-8, -6, 0], [-7.6, -13, -.2], [7.6, -25.4, 0], [-5.8, -31, .12], [-5.9, -24, 0]]) K.column(x, z, 8, .65, { broken: true, tilt: t });
      const lean = K.column(6.2, -4.4, 11, .7, { tilt: .5 }); void lean;
      for (const s of [-1, 1]) { K.box(1.6, 12, 1.8, s * 3.4, 6, -34.4); K.ob(s * 3.4, -34.4, 1.2); } K.box(9.2, 1.5, 2.2, .3, 12.4, -34.4).rotation.z = .05;
      for (const [x, z, l, a] of [[-3, 11, 5, -.6], [1.5, 7.6, 4, -2], [-6, -8, 7, -.4], [1, -12, 6, -1], [4, -26, 5, -2.2], [-3, -29, 6, -.9], [5, -7, 4, 1]]) K.crack(x, z, l, a);
      for (let k = 0; k < 9; k++) { const x = (k % 2 ? 1 : -1) * (9.5 + r() * 9), z = 10 - k * 5.4, f = K.sprite(x, -2.6, z, 5, 9, 0xff5a20, .5, { fog: true }), ph = r() * 9; K.tickers.push((dt, T) => { const q = Math.max(0, Math.sin(T * .8 + ph)); f.scale.y = 5 + q * 9; f.position.y = -3.4 + q * 3; f.material.opacity = .18 + .42 * q; }); }
      K.chain([-18, 22, 4], [18, 20, -8], 8, 1.4); K.chain([-16, 20, -18], [18, 24, -28], 9, 1.3);
      for (const [x, z] of [[4.4, 7.4], [-8.4, -9.8], [5.6, -12.8], [-4.8, -27.4], [3.4, -31.4]]) K.brazier(x, z);
      for (let i = 0; i < 4; i++) K.ghost(-7 + r() * 12, -5 - r() * 9, { roam: 3, color: 0xe08868 }); for (let i = 0; i < 3; i++) K.ghost(-5 + r() * 10, -25 - r() * 7, { roam: 3, color: 0xe08868 });
      K.giant(14, -22, -90, 11, { a: .6 }); K.embers(210, 0xff7a2c, .16, 1.9); K.embers(70, 0xffc070, .1, 2.6); K.trail(crackTex, 0xff5a1e, 34, { size: 2.1, a: .85, life: 3.2, add: 1 });
      return common(K, { key: 'wrath', baseFog: .024, spots: [[-.2, .8], [2.3, -9.3]], spawn: { start: [0, 7, Math.PI] }, route: way([[0, 5.6], [0, -3.4], [1.2, -9], [4.8, -14.6], [4.8, -23.4], [0, -31.6], [0, -45]]) });
    }

    /* ─────────── 제5지옥: 잿빛 벌판. 걸을수록 멀리서 빛이 밝아지고, 발자국마다 꽃이 핀다 ─────────── */
    function buildLife() {
      const scene = new THREE.Scene(), c0 = new THREE.Color(0x0c0d10), c1 = new THREE.Color(0x6e6350), cc = new THREE.Color(); scene.background = cc.clone(); scene.fog = new THREE.FogExp2(0x0c0d10, .03);
      const hemi = new THREE.HemisphereLight(0xa8a294, 0x141416, .4); scene.add(hemi); const far = new THREE.DirectionalLight(0xffe6b8, .2); far.position.set(0, 9, -40); scene.add(far);
      const K = Kit(scene, 744, 0x77736b), r = K.r, ash = stoneMat(0x5d5a55, 8), bark = stoneMat(0x2c2927, 2);
      const g = new THREE.PlaneGeometry(90, 76, 60, 50); g.rotateX(-Math.PI / 2); const gp = g.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i) - 6, e = Math.max(0, Math.abs(x) - 11.5), b = z < -35.5 && Math.abs(x) < 4.5; gp.setY(i, b ? -14 : e * .16 + Math.sin(x * .4 + z * .23) * Math.min(1, e * .3) * .8); } g.computeVertexNormals(); const ground = new THREE.Mesh(g, ash); ground.position.set(0, -.02, -6); scene.add(ground); K.rect(-11.6, 11.6, -35, 14.4); K.box(90, .1, 1, 0, -14, 34); K.exit(0, -35.2);
      for (const [x, z, h] of [[-7, 8, 9], [8, 2, 11], [-9.6, -10, 10], [7.6, -17, 9], [-6.8, -26, 8], [15, -8, 13], [-16, 0, 13]]) K.tree(x, z, h, bark);
      for (let k = 0; k < 26; k++) { const x = (r() - .5) * 34, z = 12 - r() * 44; if (Math.abs(x) < 3.2) continue; const h = .9 + r() * 1.8, m = K.box(.8 + r() * .5, h, .24, x, h / 2 - .05, z, K.mat, (r() - .5) * .6); m.rotation.z = (r() - .5) * .24; if (Math.abs(x) < 12) K.ob(x, z, .45); }
      for (const s of [-1, 1]) { K.box(1.5, 13, 1.7, s * 3.6, 6.5, -35.6); K.ob(s * 3.6, -35.6, 1.1); K.column(s * 8, -33, 9, .7, { broken: s < 0 }); } K.box(10.4, 1.4, 2.2, 0, 13.6, -35.6);
      const sun = K.sprite(0, 6, -70, 46, 46, 0xffe2b0, .3), core = K.sprite(0, 5.4, -68, 11, 11, 0xfff6e0, .5), rays = []; for (let k = 0; k < 5; k++) { const q = K.shaft((k - 2) * 3.4, 12, -33, .5, 3, 30, .02, 0xffe8c0); q.rotation.z = (k - 2) * .16; rays.push(q); }
      let w = 0; K.dawn = 0;
      K.tickers.push((dt, T, x, z) => { const u = clamp((11 - z) / 42, 0, 1); w = lerp(w, u * u * (3 - 2 * u), Math.min(1, dt * 1.6)); K.dawn = w; cc.copy(c0).lerp(c1, w * .78); scene.background.copy(cc); scene.fog.color.copy(cc); scene.fog.density = .03 - .011 * w; hemi.intensity = .56 + .42 * w; far.intensity = .15 + 1.0 * w; sun.material.opacity = .16 + .6 * w; core.material.opacity = .28 + .7 * w; sun.scale.setScalar(34 + 34 * w); });
      for (const [x, z] of [[-4.6, 4], [4.8, -6], [-4.4, -19], [4.4, -29]]) K.brazier(x, z);
      for (let i = 0; i < 10; i++) K.ghost((r() - .5) * 20, 10 - r() * 42, { roam: 3, color: 0xc8c4ba }); K.embers(120, 0xa8a294, .1, .22); K.mist(12, -30, 30, -34, 12, .2, 10, .07, 0x9a948a, .25);
      K.trail(flowerTex, 0xffffff, 90, { size: .62, a: 1, life: 60, up: 1, many: 2, spread: 1.3 });
      return common(K, { key: 'life', baseFog: 0, spots: [[-.8, 3], [0, -12]], spawn: { start: [-.4, 8, Math.PI] }, route: way([[-.4, 4], [.6, -10], [-.6, -20], [0, -33], [0, -46]]) });
    }

    /* ─────────── 지옥의 마지막 쉼터: 밤하늘 아래 작은 광장 ─────────── */
    function buildShelter() {
      const scene = new THREE.Scene(), FOG = 0x0d0b10; scene.background = new THREE.Color(FOG); scene.fog = new THREE.FogExp2(FOG, .021);
      scene.add(new THREE.HemisphereLight(0x7a6a86, 0x2a1a10, .62)); const moon = new THREE.DirectionalLight(0xa8b4d8, .32); moon.position.set(-20, 40, -30); scene.add(moon);
      const K = Kit(scene, 909, 0x6e5c48), r = K.r;
      const floorM = stoneMat(0x5e4e3c, 9), wood = stoneMat(0x4a3020, 1), velvetR = new THREE.MeshStandardMaterial({ color: 0x6e1a2a, roughness: .9, emissive: 0x2a0810, emissiveIntensity: .4 }), velvetG = new THREE.MeshStandardMaterial({ color: 0x1f4030, roughness: .9, emissive: 0x0a1a12, emissiveIntensity: .4 }), brass = new THREE.MeshStandardMaterial({ color: 0xb08a48, roughness: .4, metalness: .6, emissive: 0x4a3010, emissiveIntensity: .5 });
      K.box(48, 2, 46, 0, -1, -1, floorM); K.rect(-21, 21, -21, 18.6);
      // 광장 가운데 원형 포석
      { const t = mkTex(256, 256, c => { c.strokeStyle = 'rgba(214,180,106,.5)'; c.lineWidth = 3; for (const rr of [120, 100]) { c.beginPath(); c.arc(128, 128, rr, 0, TAU); c.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.beginPath(); c.moveTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); c.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120); c.stroke(); } }); const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .02; scene.add(m); }
      // 별과 달
      { const n = 700, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = r() * TAU, e = .08 + r() * 1.3, R0 = 160; pos[i * 3] = Math.cos(a) * Math.cos(e) * R0; pos[i * 3 + 1] = Math.sin(e) * R0; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R0; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const st = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff2dc, size: .9, sizeAttenuation: true, fog: false, transparent: true, opacity: .85 })); scene.add(st); K.sprite(-40, 70, -120, 26, 26, 0xf4e2c0, .55); K.sprite(-40, 70, -119, 7, 7, 0xffffff, .9); }
      const seats = [], spots = [];
      const seat = (x, z, f, h, place, kind) => { seats.push({ id: 's' + seats.length, x, z, f, h, place, kind }); };
      const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
      // ── 모닥불 광장 ──
      { const g = new THREE.Group(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, s = new THREE.Mesh(new THREE.DodecahedronGeometry(.32, 0), K.matDark); s.position.set(Math.cos(a) * 1.15, .16, Math.sin(a) * 1.15); s.rotation.set(r() * 3, r() * 3, 0); g.add(s); }
        for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, 1.6, 7), wood); l.rotation.set(Math.PI / 2 - .5, i * Math.PI / 2 + .4, 0); l.position.y = .35; g.add(l); }
        const fl = []; for (const [x, z, s] of [[0, 0, 1], [.25, .1, .7], [-.2, -.15, .75]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(.3 * s, 1.2 * s, 9), new THREE.MeshBasicMaterial({ color: 0xffa648, transparent: true, opacity: .9 })); f.position.set(x, .6 * s + .2, z); g.add(f); fl.push(f); }
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9440, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(5.5); glow.position.y = 1; g.add(glow);
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xc0622a, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.y = .04; g.add(pool);
        const L = new THREE.PointLight(0xff9a4a, 2.4, 26, 1.6); L.position.y = 1.4; g.add(L); scene.add(g); K.ob(0, 0, 1.6); K.fire = { x: 0, z: 0 };
        K.tickers.push((dt, T) => { const k = 1 + .12 * Math.sin(T * 11) + .08 * Math.sin(T * 6.3) + .05 * Math.sin(T * 23); fl.forEach((f, i) => { f.scale.set(1, k * (1 + .1 * Math.sin(T * 9 + i * 2)), 1); }); glow.material.opacity = .7 * k; pool.material.opacity = .4 * k; L.intensity = 2.3 * k; });
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.3, st = new THREE.Mesh(new THREE.CylinderGeometry(.42, .48, .36, 12), wood); st.position.set(x, .18, z); scene.add(st); const top = new THREE.Mesh(new THREE.CircleGeometry(.4, 14), stoneMat(0x8a6a48, 1)); top.rotation.x = -Math.PI / 2; top.position.set(x, .365, z); scene.add(top); seat(x, z, faceTo(x, z, 0, 0), .36, 'fire', 'stump'); }
        const sparks = K.embers; void sparks; }
      // 소파와 독서 의자: 남는 자리
      const chair = (x, z, f, mat, place) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(1, .42, .9), mat); b.position.y = .21; g.add(b); const bk = new THREE.Mesh(new THREE.BoxGeometry(1, 1, .22), mat); bk.position.set(0, .6, -.38); g.add(bk); for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(.18, .62, .9), mat); a.position.set(s * .5, .38, 0); g.add(a); } for (const [sx, sz] of [[-.4, -.35], [.4, -.35], [-.4, .35], [.4, .35]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .1, 6), brass); l.position.set(sx, .02, sz); g.add(l); } g.position.set(x, 0, z); g.rotation.y = f; scene.add(g); seat(x + Math.sin(f) * .05, z + Math.cos(f) * .05, f, .42, place, 'chair'); };
      const sofa = (x, z, f, mat, place) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, .42, .95), mat); b.position.y = .21; g.add(b); const bk = new THREE.Mesh(new THREE.BoxGeometry(2.2, .95, .25), mat); bk.position.set(0, .6, -.4); g.add(bk); for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(.22, .6, .95), mat); a.position.set(s * 1.1, .38, 0); g.add(a); } g.position.set(x, 0, z); g.rotation.y = f; scene.add(g); for (const s of [-.5, .5]) seat(x + Math.cos(f) * s, z - Math.sin(f) * s, f, .42, place, 'sofa'); };
      const table = (x, z) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(.38, .3, .55, 12), wood); t.position.set(x, .28, z); scene.add(t); const c = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .2, 8), new THREE.MeshStandardMaterial({ color: 0xf3ead6, emissive: 0xf3ead6, emissiveIntensity: .3 })); c.position.set(x, .66, z); scene.add(c); const fl = K.sprite(x, .82, z, .28, .4, 0xffc070, .9); const ph = r() * 9; K.tickers.push((dt, T) => { fl.material.opacity = .75 + .2 * Math.sin(T * 13 + ph); }); K.sprite(x, .8, z, 1.6, 1.6, 0xff9a50, .22); K.ob(x, z, .4); };
      sofa(6.4, 3.4, faceTo(6.4, 3.4, 0, 0), velvetR, 'fire'); chair(-6.2, 3.8, faceTo(-6.2, 3.8, 0, 0), velvetG, 'fire'); table(-5.2, 5.2); chair(5.6, -5.4, faceTo(5.6, -5.4, 0, 0), velvetG, 'fire');
      // ── 지옥의 도서관 (북서쪽) ──
      { const tex = spineTex.clone(); tex.needsUpdate = true; tex.repeat.set(4, 2); const bm = new THREE.MeshStandardMaterial({ map: tex, roughness: .85, emissive: 0x2a180a, emissiveIntensity: .5 }), fr = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: .7 });
        const shelf = (x, z, len, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(len, 6, .9), [fr, fr, fr, fr, bm, fr]); m.position.set(x, 3, z); m.rotation.y = ry; scene.add(m); K.solid.push(m); const n = Math.ceil(len / 1.2); for (let i = 0; i <= n; i++) { const t = i / n - .5; K.ob(x + Math.cos(ry) * t * len, z - Math.sin(ry) * t * len, .7); } };
        shelf(-13, -20.2, 14, 0); shelf(-20.4, -13, 14, Math.PI / 2); shelf(-6.4, -19.4, 3, -.5);
        const rug = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 1, map: mkTex(128, 96, c => { c.fillStyle = '#5a1a22'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#b08a48'; c.lineWidth = 3; c.strokeRect(8, 8, 112, 80); c.strokeRect(16, 16, 96, 64); }) })); rug.rotation.x = -Math.PI / 2; rug.position.set(-13.5, .025, -13); scene.add(rug);
        chair(-16, -16.4, faceTo(-16, -16.4, -13, -12), velvetR, 'library'); chair(-12.2, -17, faceTo(-12.2, -17, -13, -12), velvetG, 'library'); chair(-17.4, -11.6, faceTo(-17.4, -11.6, -13, -12), velvetG, 'library'); sofa(-11.8, -9.2, faceTo(-11.8, -9.2, -14, -14), velvetR, 'library'); table(-14.2, -14.2); table(-9.4, -14.6);
        const L = new THREE.PointLight(0xffb06a, 1.6, 16, 1.6); L.position.set(-13.5, 4, -13); scene.add(L); K.sprite(-13.5, 4.4, -13, 2.4, 2.4, 0xffc070, .5);
        for (const [x, z] of [[-18.6, -18.6], [-8, -18.2]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 3, 8), brass); p.position.set(x, 1.5, z); scene.add(p); K.sprite(x, 3.1, z, 1.2, 1.2, 0xffc070, .8); } }
      // ── 지옥의 대나무숲 (북동쪽) ──
      { const stalkM = new THREE.MeshStandardMaterial({ color: 0x4f6e3a, roughness: .7, emissive: 0x16240e, emissiveIntensity: .5 }), nodeM = new THREE.MeshStandardMaterial({ color: 0x6c8a4a, roughness: .6, emissive: 0x1a2a10, emissiveIntensity: .5 });
        const clumps = []; for (let k = 0; k < 18; k++) { const cx = 8 + r() * 13, cz = -21 + r() * 17; if (Math.hypot(cx - 13, cz - 11.2 + 22) < 0 || Math.hypot(cx - 13.4, cz + 10.6) < 4.2 || (cx < 11 && cz > -8)) continue; const g = new THREE.Group(); g.position.set(cx, 0, cz); const n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i++) { const h = 7 + r() * 6, x = (r() - .5) * 1.4, z = (r() - .5) * 1.4, s = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, h, 7), stalkM); s.position.set(x, h / 2, z); g.add(s); for (let y = 1.2; y < h; y += 1.4) { const nd = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .06, 7), nodeM); nd.position.set(x, y, z); g.add(nd); } } scene.add(g); K.ob(cx, cz, .9); clumps.push({ g, ph: r() * 9 }); }
        const lp = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { lp[i * 3] = 8 + r() * 13; lp[i * 3 + 1] = 5 + r() * 8; lp[i * 3 + 2] = -21 + r() * 17; } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); const leaves = new THREE.Points(lg, new THREE.PointsMaterial({ map: petalTex, color: 0x7a9a5a, size: .5, transparent: true, opacity: .85, depthWrite: false, alphaTest: .05 })); scene.add(leaves);
        K.tickers.push((dt, T) => { for (const c of clumps) { c.g.rotation.z = Math.sin(T * .7 + c.ph) * .03; c.g.rotation.x = Math.sin(T * .5 + c.ph * 1.3) * .02; } leaves.position.x = Math.sin(T * .4) * .25; });
        // 오래된 나무 게시판과 바람에 흔들리는 쪽지
        const bg = new THREE.Group(); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.18, 2.6, .18), wood); p.position.set(s * 1.4, 1.3, 0); bg.add(p); } const bd = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, .12), stoneMat(0x5a3e26, 1)); bd.position.y = 1.9; bg.add(bd); const rf = new THREE.Mesh(new THREE.BoxGeometry(3.6, .14, .7), wood); rf.position.set(0, 2.95, .1); rf.rotation.x = .2; bg.add(rf);
        const notes = []; for (let i = 0; i < 9; i++) { const n = new THREE.Mesh(new THREE.PlaneGeometry(.42, .52), new THREE.MeshStandardMaterial({ color: [0xf1e7cf, 0xe8dcc0, 0xf4ead6][i % 3], emissive: 0x5a4a30, emissiveIntensity: .4, side: THREE.DoubleSide })); n.position.set(-1.2 + (i % 5) * .6, 2.3 - Math.floor(i / 5) * .7, .08); n.rotation.z = (r() - .5) * .3; bg.add(n); notes.push({ n, ph: r() * 9 }); }
        bg.position.set(13.4, 0, -12.4); bg.rotation.y = -.15; scene.add(bg); K.ob(13.4, -12.4, 1.6);
        K.tickers.push((dt, T) => { for (const q of notes) q.n.rotation.x = Math.sin(T * 1.7 + q.ph) * .18; });
        for (const [x, z] of [[11.6, -11], [15.2, -11.2], [12, -8.4], [15, -8.6]]) { const c = K.sprite(x, .35, z, .3, .5, 0xffc070, .9); K.sprite(x, .35, z, 1.4, 1.4, 0xff9a50, .25); const ph = r() * 9; K.tickers.push((dt, T) => { c.material.opacity = .7 + .25 * Math.sin(T * 12 + ph); }); }
        const L = new THREE.PointLight(0xffc27a, 1.2, 12, 1.6); L.position.set(13.4, 3, -9.6); scene.add(L);
        for (const [x, z] of [[9, -4], [18.5, -5], [9.5, -18], [19, -17]]) { K.sprite(x, 2.2 + r(), z, .8, .8, 0xffd08a, .85); }
        spots.push({ k: 'board', x: 13.4, z: -10.4, r: 2.8 }); }
      // ── 레테 강가 (남쪽) ──
      { const pg = new THREE.PlaneGeometry(120, 60, 40, 20); pg.rotateX(-Math.PI / 2); const water = new THREE.Mesh(pg, new THREE.MeshPhongMaterial({ color: 0x141a22, specular: 0x3a4658, shininess: 30 })); water.position.set(0, -.45, 49); scene.add(water); const wp = pg.attributes.position, base = Float32Array.from(wp.array); let wf = 0;
        K.tickers.push((dt, T) => { if (wf++ % 3) return; for (let i = 0; i < wp.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; wp.setY(i, .06 * Math.sin(x * .25 - T * .5 + z * .2) + .04 * Math.sin(x * .6 + T * .7)); } wp.needsUpdate = true; pg.computeVertexNormals(); });
        K.box(48, .5, 1.2, 0, -.2, 19.4, stoneMat(0x4a4038, 6)); for (let i = 0; i < 3; i++) K.box(8, .2, .7, 0, -.35 - i * .2, 20.2 + i * .7, stoneMat(0x4a4038, 2));
        for (const x of [-5, 0, 5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, .38, .6), stoneMat(0x7a6c5c, 1)); b.position.set(x, .19, 17.4); scene.add(b); seat(x, 17.45, 0, .38, 'river', 'bench'); }
        K.mist(16, -30, 30, 22, 40, .2, 9, .16, 0x9aa2b0, .3); K.sprite(6, 3, 70, 30, 12, 0xe8d8b8, .35); K.sprite(6, 2.6, 69, 4, 4, 0xfff4dc, .8);
        for (let j = 0; j < 14; j++) { const sp = K.sprite(6 + (r() - .5) * 2, -.38, 26 + j * 3, 1.5 + j * .3, .1, 0xe8d8b8, .2); void sp; }
        spots.push({ k: 'river', x: 0, z: 18.2, r: 3.2 }); }
      // ── 마법사의 서재 (서쪽) ──
      { const wm = stoneMat(0x7a6a58, 2); K.box(.6, 5, 9, -20.4, 2.5, 6, wm); K.box(6, 5, .6, -17.6, 2.5, 1.6, wm); K.box(6, 5, .6, -17.6, 2.5, 10.4, wm); const roof = new THREE.Mesh(new THREE.CylinderGeometry(.01, 5.4, 2.6, 4, 1), stoneMat(0x3a2a22, 2)); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.4); roof.position.set(-17.6, 6.3, 6); scene.add(roof);
        for (let z = 1.6; z <= 10.4; z += 1) K.ob(-20.2, z, .55); for (let x = -20.4; x <= -15; x += 1) { K.ob(x, 1.6, .55); K.ob(x, 10.4, .55); }
        const desk = new THREE.Mesh(new THREE.BoxGeometry(1.2, .9, 2.6), wood); desk.position.set(-18.8, .45, 6); scene.add(desk); K.ob(-18.8, 6, 1.2);
        const cv = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.82), new THREE.MeshBasicMaterial({ color: 0xffffff })); new THREE.TextureLoader().load('images/katabasis-3d.png', t => { t.encoding = THREE.sRGBEncoding; cv.material.map = t; cv.material.needsUpdate = true; }, undefined, () => { cv.material.color.setHex(0x6e1a2a); }); cv.position.set(-18.9, 1.95, 6); cv.rotation.y = Math.PI / 2; cv.rotation.x = 0; scene.add(cv);
        K.sprite(-18.7, 1.95, 6, 3.2, 3.2, 0xffd08a, .4); const sh = new THREE.Mesh(new THREE.BoxGeometry(.6, 3.6, 3.6), [new THREE.MeshStandardMaterial({ color: 0x3a2618 }), new THREE.MeshStandardMaterial({ color: 0x3a2618 }), new THREE.MeshStandardMaterial({ color: 0x3a2618 }), new THREE.MeshStandardMaterial({ color: 0x3a2618 }), new THREE.MeshStandardMaterial({ map: spineTex, emissive: 0x2a180a, emissiveIntensity: .5 }), new THREE.MeshStandardMaterial({ map: spineTex, emissive: 0x2a180a, emissiveIntensity: .5 })]); sh.rotation.y = Math.PI / 2; sh.position.set(-17.4, 1.8, 2.2); scene.add(sh);
        const L = new THREE.PointLight(0xffc27a, 1.4, 12, 1.6); L.position.set(-17, 3.4, 6); scene.add(L); table(-16, 8.6);
        spots.push({ k: 'study', x: -15.6, z: 6, r: 3 }); }
      // 둘레: 오래된 석조 건물과 불 켜진 창, 나무
      const facade = (x, z, w, h, ry) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), stoneMat(0x5a4c40, 2)); m.position.y = h / 2; g.add(m); for (let i = 0; i < Math.floor(w / 3); i++) for (let j = 0; j < Math.floor(h / 4); j++) { const wdw = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.5), new THREE.MeshBasicMaterial({ color: r() < .6 ? 0xffb868 : 0x2a2018 })); wdw.position.set(-w / 2 + 1.5 + i * 3, 2.2 + j * 4, 1.52); g.add(wdw); } g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); };
      facade(0, -26, 22, 14, 0); facade(26, -6, 18, 12, -Math.PI / 2); facade(-27, -14, 10, 16, Math.PI / 2); facade(25, 12, 12, 9, -Math.PI / 2); facade(-25, 14, 8, 10, Math.PI / 2);
      const bark = stoneMat(0x2c2420, 2); for (const [x, z, h] of [[-8, 13, 7], [9, 12, 8], [19, 4, 9], [-21, -3, 8], [3, -21, 9]]) K.tree(x, z, h, bark, 0x8a6a3a);
      K.embers(70, 0xff9a4a, .1, .5); K.embers(40, 0xffe2b0, .07, .15);
      for (const [x, z] of [[9.5, 8], [-9.5, 9], [-4, -9], [4, 10]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 2.6, 8), brass); p.position.set(x, 1.3, z); scene.add(p); K.sprite(x, 2.8, z, 1.3, 1.3, 0xffc070, .85); K.ob(x, z, .3); }
      for (let i = 0; i < 3; i++) K.ghost(-3 + r() * 6, 12 + r() * 4, { roam: 3, color: 0xc8c0b0, a: .08 });
      return common(K, {
        key: 'shelter', baseFog: .021, spots: [], shelter: true, seats, places: spots, lanternBoost: .6,
        anchors: { fire: [0, 6.4, Math.PI], library: [-9.6, -7, faceTo(-9.6, -7, -13, -13)], bamboo: [12.2, -7.4, faceTo(12.2, -7.4, 13.4, -12)], river: [0, 14.6, 0], study: [-13.2, 6, -Math.PI / 2] },
        spawn: { start: [0, 11, Math.PI] }, route: () => [[0, 6]], downAt: -99
      });
    }

    const builders = { shelter: buildShelter, gate: buildGate, pride: buildPride, desire: buildDesire, wrath: buildWrath, last: buildLast, life: buildLife, lethe: buildLethe };
    const scenes = {}; let S = null;
    const me = { x: 0, z: 0, y: 0, face: 0, walk: 0, ph: 0, gone: false, target: null, path: null, paused: false, wave: 0, seat: null };
    function heightAt(x, z) {
      let best = null;
      for (const g of S.regions) {
        if (g.t === 'r') { if (x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) { const h = g.h(x, z); if (best == null || Math.abs(h - me.y) < Math.abs(best - me.y)) best = h; } }
        else if (g.t === 'c') { if (Math.hypot(x - g.x, z - g.z) <= g.r) { const h = 0; if (best == null || Math.abs(h - me.y) < Math.abs(best - me.y)) best = h; } }
        else { const d = Math.hypot(x, z); if (d >= g.r0 && d <= g.r1) { const h = g.h(x, z); if (best == null || Math.abs(h - me.y) < Math.abs(best - me.y)) best = h; } }
      }
      return best;
    }
    function free(x, z) {
      const h = heightAt(x, z); if (h == null) return false;
      if (Math.abs(h - me.y) > 1.2) return false;
      for (const b of S.obst) if (Math.hypot(x - b.x, z - b.z) < b.r + .3 && Math.abs(me.y) < 1.5) return false;
      return true;
    }
    function moveBy(dx, dz) {
      const nx = me.x + dx, nz = me.z + dz;
      if (free(nx, nz)) { me.x = nx; me.z = nz; return true; }
      if (Math.abs(dx) > 1e-4 && free(nx, me.z)) { me.x = nx; return true; }
      if (Math.abs(dz) > 1e-4 && free(me.x, nz)) { me.z = nz; return true; }
      // 장애물을 비켜 가기: 가장 가까운 장애물의 둘레를 따라 미끄러진다
      const m = Math.hypot(dx, dz), a0 = Math.atan2(dz, dx);
      let bo = null, bd = 1e9;
      for (const b of S.obst) { const d = Math.hypot(nx - b.x, nz - b.z) - b.r; if (d < .3 && d < bd) { bd = d; bo = b; } }
      if (bo) {
        let ux = me.x - bo.x, uz = me.z - bo.z; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        let tx = -uz, tz = ux; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
        const x2 = me.x + (tx + ux * .25) * m, z2 = me.z + (tz + uz * .25) * m;
        if (free(x2, z2)) { me.x = x2; me.z = z2; return true; }
      }
      for (const da of [.5, -.5, 1, -1]) { const x2 = me.x + Math.cos(a0 + da) * m, z2 = me.z + Math.sin(a0 + da) * m; if (free(x2, z2)) { me.x = x2; me.z = z2; return true; } }
      return false;
    }

/* ─────────── 숨은 문장의 작은 빛: 희미하게 빛나는 종이 조각 ─────────── */
    const paperTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 84; const g = c.getContext('2d');
      g.fillStyle = 'rgba(244,234,210,1)'; g.fillRect(6, 6, 52, 72);
      g.strokeStyle = 'rgba(150,120,80,.55)'; g.lineWidth = 2;
      for (let y = 22; y < 70; y += 9) { g.beginPath(); g.moveTo(14, y); g.lineTo(50 - (y % 3) * 6, y); g.stroke(); }
      const t = new THREE.CanvasTexture(c); return t;
    })();
    function makeLight(S0, id, x, z) {
      const g = new THREE.Group();
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(1.4); g.add(glow);
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(.26, .34), new THREE.MeshBasicMaterial({ map: paperTex, color: 0xfff2d6, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      g.add(paper);
      // 배경의 불씨·등불과 구분되도록 가는 빛줄기를 세운다
      const beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0cc, transparent: true, opacity: .4, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      beam.scale.set(.34, 5.4, 1); beam.position.y = 1.1; g.add(beam);
      const motes = [];
      for (let k = 0; k < 4; k++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2b0, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(.14); g.add(m); motes.push(m); }
      const y0 = (function () { let best = 0, bd = 1e9; for (const r of S0.regions) { const inR = r.t === 'r' ? (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) : r.t === 'c' ? Math.hypot(x - r.x, z - r.z) <= r.r : (Math.hypot(x, z) >= r.r0 && Math.hypot(x, z) <= r.r1); if (inR) { const h = r.h(x, z); if (Math.abs(h) < bd) { bd = Math.abs(h); best = h; } } } return best; })();
      g.position.set(x, y0 + 1.25, z); S0.scene.add(g);
      return { id, x, z, y0, g, glow, beam, paper, motes, done: false, kept: false, near: 0, flare: 0, ph: Math.random() * TAU, fade: 1 };
    }
    let lightIds = {};
    api.setLights = map => { lightIds = map || {}; };
    function ensureLights(Q) { if (Q.lights) return; Q.lights = (lightIds[Q.key] || []).slice(0, Q.spots.length).map((id, i) => makeLight(Q, id, Q.spots[i][0], Q.spots[i][1])); }

    /* ─────────── 다른 방문자: 푸른빛이 도는 반투명한 사람과 작은 등불 ─────────── */
    const guests = new Map(), bodyG = new THREE.LatheGeometry([[0, .04], [.3, .06], [.27, .8], [.21, 1.12], [.17, 1.36], [.1, 1.44], [0, 1.46]].map(p => new THREE.Vector2(p[0], p[1])), 14), headG = new THREE.SphereGeometry(.17, 12, 10);
    const CAP = 14;
    function makeGuest() {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0, depthWrite: false }); g.add(new THREE.Mesh(bodyG, mat)); const hd = new THREE.Mesh(headG, mat); hd.position.y = 1.67; g.add(hd); const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x6cc8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); mark.position.y = 2.2; mark.scale.setScalar(.95); g.add(mark); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x5aaee8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.y = .9; halo.scale.set(1.8, 2.6, 1); g.add(halo);
      const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd49a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); lamp.position.set(.4, .8, .12); lamp.scale.setScalar(1.3); g.add(lamp);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffe0b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; g.add(ring);
      return { g, mat, lamp, ring, mark, halo, a: 0, x: 0, z: 0, y: 0, f: 0, wave: 0, wc: null, uc: null, rise: 0, seen: true };
    }
    /* list: [{id, x, z, f, w(인사 횟수), u(밑줄 수)}] 지금 이 방에 있는 사람만 */
    api.guests = function (list) {
      guests.forEach(q => { q.seen = false; });
      for (const p of list.slice(0, CAP)) {
        let q = guests.get(p.id); if (!q) { q = makeGuest(); q.x = p.x; q.z = p.z; q.f = p.f; q.wc = p.w; q.uc = p.u; guests.set(p.id, q); }
        q.seen = true; q.tx = p.x; q.tz = p.z; q.tf = p.f; if (p.w !== q.wc) { q.wc = p.w; q.wave = 1; } if (p.u > q.uc) q.rise = 1; q.uc = p.u;
      }
    };
    function updateGuests(dt, T) {
      guests.forEach((q, id) => {
        if (q.g.parent !== S.scene) S.scene.add(q.g);
        q.a = lerp(q.a, q.seen ? 1 : 0, Math.min(1, dt * 3)); if (!q.seen && q.a < .03) { q.g.parent && q.g.parent.remove(q.g); guests.delete(id); return; }
        const k = Math.min(1, dt * 4), d = Math.hypot(q.tx - q.x, q.tz - q.z); if (d > 12) { q.x = q.tx; q.z = q.tz; } q.x = lerp(q.x, q.tx, k); q.z = lerp(q.z, q.tz, k); let da = q.tf - q.f; da = Math.atan2(Math.sin(da), Math.cos(da)); q.f += da * k;
        const y0 = me.y; me.y = q.y; const h = heightAt(q.x, q.z); me.y = y0; if (h != null) q.y = lerp(q.y, h, k);
        q.wave = Math.max(0, q.wave - dt / 1.8); q.rise = Math.max(0, q.rise - dt / 2.6);
        q.g.position.set(q.x, q.y + (d > .1 ? Math.abs(Math.sin(T * 8)) * .04 : 0), q.z); q.g.rotation.y = q.f;
        const dm = Math.hypot(q.x - me.x, q.z - me.z); const near = dm < 1.2 ? .45 : 1; q.mat.opacity = .82 * q.a * near; q.halo.material.opacity = .35 * q.a * near; q.mark.material.opacity = (.75 + Math.sin(T * 3 + q.x) * .25) * q.a; q.mark.position.y = 2.2 + Math.sin(T * 2 + q.z) * .07;
        const wv = Math.sin(Math.PI * q.wave); q.lamp.position.y = .8 + wv * 1.3 + (q.rise ? (1 - q.rise) * 5 : 0); q.lamp.material.opacity = (.7 + wv * .3) * q.a; q.lamp.scale.setScalar(1.3 + wv * 2 + Math.sin(Math.PI * q.rise) * 1.6);
        q.ring.scale.setScalar(.1 + (1 - q.wave) * 7); q.ring.material.opacity = q.wave > 0 ? .7 * q.wave : 0;
      });
    }
    /* 내 등불 인사: 빛이 퍼지고, 가까운 망자들이 돌아본다 */
    const myRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); myRing.rotation.x = -Math.PI / 2; myRing.position.y = .07; hero.g.add(myRing);
    api.wave = function () { if (!S || me.paused || me.wave > .3) return false; me.wave = 1; for (const g of S.ghosts) if (!g.still && Math.hypot(g.x - me.x, g.z - me.z) < 15) { const a = Math.atan2(g.x - me.x, g.z - me.z); g.call = 6; g.tx = me.x + Math.sin(a) * 2.4; g.tz = me.z + Math.cos(a) * 2.4; } return true; };

    /* ─────────── 거울 속의 나: 조금 늦게 따라 움직이는 검은 그림자 ─────────── */
    const shade = (() => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x050302 }); g.add(new THREE.Mesh(bodyG, m)); const h = new THREE.Mesh(headG, m); h.position.y = 1.67; g.add(h); const e = new THREE.MeshBasicMaterial({ color: 0xff8a3a }); for (const x of [-.06, .06]) { const q = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 6), e); q.position.set(x, 1.7, .155); g.add(q); } const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a34, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending })); l.position.set(-.4, .8, .1); l.scale.setScalar(2.2); g.add(l); const bk = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb87a3a, transparent: true, opacity: .5, depthWrite: false })); bk.position.set(0, 1.6, -.7); bk.scale.set(5, 6, 1); g.add(bk); g.visible = false; return { g, x: 0, z: 0, f: 0 }; })();
    function updateMirror(dt) {
      const M = S.mirror; if (!M) { shade.g.visible = false; return; }
      if (shade.g.parent !== S.scene) S.scene.add(shade.g);
      const near = me.x < 3.5 && me.z > M.z0 - 4 && me.z < M.z1 + 4, k = Math.min(1, dt * 2.6);
      shade.x = lerp(shade.x, Math.max(M.x - 8, 2 * M.x - me.x), k); shade.z = lerp(shade.z, clamp(me.z, M.z0 + .6, M.z1 - .6), k); let da = -me.face - shade.f; da = Math.atan2(Math.sin(da), Math.cos(da)); if (me.walk < .2) da = Math.atan2(Math.sin(Math.PI / 2 - shade.f), Math.cos(Math.PI / 2 - shade.f)); shade.f += da * k;
      shade.g.position.set(shade.x, 0, shade.z); shade.g.rotation.y = shade.f; shade.g.scale.setScalar(1.25); shade.g.visible = near;
    }

    /* ─────────── 작은 빛과 만남 ─────────── */
    api.nearLight = function () { if (!S || me.gone || me.paused) return null; let b = null, bd = 2.8; for (const L of S.lights) { const d = Math.hypot(me.x - L.x, me.z - L.z); if (d > 4) L.done = false; if (!L.done && o.isSeen(L.id) && d < bd) { bd = d; b = L; } } return b && b.id; };
    api.markDone = id => { for (const L of S.lights) if (L.id === id) L.done = true; };
    function checkMeet() {
      if (me.gone || me.paused || me.hold) return;
      for (const L of S.lights) { if (o.isSeen(L.id)) continue; const d = Math.hypot(me.x - L.x, me.z - L.z);
        if (d < 1.6 || S.passed(me.x, me.z, L)) { if (d > 2.4) { const p = S.route(me.x, me.z)[0], a = Math.atan2(p[1] - me.z, p[0] - me.x); L.x = me.x + Math.cos(a) * 1.5; L.z = me.z + Math.sin(a) * 1.5; } L.flare = 1; o.onMeet(L.id); return; } }
    }
    function updateLights(dt, T) {
      for (const L of S.lights) {
        const d = Math.hypot(me.x - L.x, me.z - L.z); L.fade = lerp(L.fade, o.isSeen(L.id) && !me.paused ? .3 : 1, Math.min(1, dt * 2)); L.near = lerp(L.near, clamp(1 - (d - 1) / 6, 0, 1), Math.min(1, dt * 3)); L.flare = me.paused && d < 2.6 ? 1 : lerp(L.flare, 0, Math.min(1, dt * 4));
        const k = L.near * .7 * L.fade + L.flare * .9, pulse = .5 + .5 * Math.sin(T * 1.6 + L.ph), q = Math.min(1, dt * 9);
        L.g.position.set(lerp(L.g.position.x, L.x, q), L.y0 + 1.25 + Math.sin(T * 1.1 + L.ph) * .08, lerp(L.g.position.z, L.z, q));
        L.paper.rotation.set(0, T * .5 + L.ph, Math.sin(T * .7 + L.ph) * .25); L.paper.material.opacity = (.45 + .45 * k + .1 * pulse) * L.fade; L.glow.material.opacity = (.3 + .18 * pulse + .5 * k) * L.fade; L.beam.material.opacity = (.5 + .12 * pulse + .35 * k) * L.fade; L.beam.scale.set(.42, 9, 1); L.beam.position.y = 2.6; L.glow.scale.setScalar(1.4 + .9 * k + .3 * pulse);
        L.motes.forEach((m, i) => { const a = T * (.6 + i * .17) + i * 1.7 + L.ph; m.position.set(Math.cos(a) * (.42 + i * .07), Math.sin(T * .9 + i) * .25, Math.sin(a) * (.42 + i * .07)); m.material.opacity = (.25 + .5 * k) * L.fade; });
      }
    }

    /* ─────────── 카메라: 등 뒤에서 따라가고, 끌어서 둘러본다 ─────────── */
    const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), camLook = new THREE.Vector3();
    const cam = { yaw: 0, pitch: .34, dist: 7, cur: 7, free: 0, drop: 0 }; let lastStep = 0;
    api.look = (dx, dy) => { cam.yaw -= dx; cam.pitch = clamp(cam.pitch + dy, .04, 1.15); cam.free = 1.6; };
    api.zoom = k => { cam.dist = clamp(cam.dist * k, 4, 11); };
    function placeCam(dt, snap) {
      const base = cam.dist * (portrait ? 1.28 : 1), hy = me.y + 1.55; tmp.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
      let want = base; ray.set(tmp2.set(me.x, hy, me.z), tmp); ray.far = base + .4; const hit = ray.intersectObjects(S.solid, false)[0]; if (hit) want = Math.max(1.8, hit.distance - .4);
      cam.cur = snap ? want : want < cam.cur ? lerp(cam.cur, want, Math.min(1, dt * 12)) : lerp(cam.cur, want, Math.min(1, dt * 2.5));
      const e = cam.drop * cam.drop; camera.position.set(me.x + tmp.x * cam.cur, hy + tmp.y * cam.cur + e * 11, me.z + tmp.z * cam.cur); if (camera.position.y < me.y + .35) camera.position.y = me.y + .35;
      const k = snap ? 1 : 1 - Math.exp(-dt * 9); camLook.lerp(tmp2.set(me.x - Math.sin(cam.yaw) * 1.6, hy + (portrait ? .75 : .55), me.z - Math.cos(cam.yaw) * 1.6), k); camera.lookAt(camLook);
    }
    api.resize = function (w, h) { R.setSize(w, h, false); camera.aspect = w / h; portrait = w / h < .8; camera.fov = portrait ? 62 : 50; camera.updateProjectionMatrix(); };

    api.enter = function (key, at) {
      S = scenes[key] || (scenes[key] = builders[key]()); ensureLights(S); S.scene.add(hero.g); S.scene.updateMatrixWorld(true);
      const sp = at || S.spawn.start; me.x = sp[0]; me.z = sp[1]; me.face = sp[2]; me.y = 0; me.y = heightAt(me.x, me.z) || 0; me.walk = 0; me.gone = false; me.target = me.path = null; api.autoOn = false; me.wave = 0; me.seat = null; readCam = false; hero.pose('stand'); people.forEach(q => { q.w.g.parent && q.w.g.parent.remove(q.w.g); }); people.clear(); npcs.forEach(q => { q.w.g.parent && q.w.g.parent.remove(q.w.g); }); npcs.length = 0; npcOn = false; taken.clear();
      S.lights.forEach((L, i) => { L.done = false; L.flare = 0; L.x = S.spots[i][0]; L.z = S.spots[i][1]; L.g.position.x = L.x; L.g.position.z = L.z; });
      guests.forEach(q => { q.g.parent && q.g.parent.remove(q.g); }); guests.clear();
      cam.yaw = S.yaw != null ? S.yaw : me.face + Math.PI; cam.pitch = .34; cam.drop = o.reduced ? 0 : 1; cam.free = 0; shade.x = -16; shade.z = me.z; placeCam(0, true);
    };
    api.pause = on => { me.paused = !!on; if (on) { me.target = me.path = null; api.autoOn = false; } };
    api.hold = on => { me.hold = on; };   // 인트로: 배경만 천천히 돈다
    api.cancelAuto = () => { me.path = me.target = null; api.autoOn = false; };
    api.auto = () => { if (!S || me.gone || me.paused) return; me.path = S.route(me.x, me.z); me.target = me.path.shift(); api.autoOn = true; };
    api.pos = () => ({ x: me.x, z: me.z, f: me.face });
    /* 바닥이나 작은 빛을 누르면 그리로 걷는다 */
    api.tap = function (px, py) {
      if (!S || me.gone || me.paused) return; const rc = canvas.getBoundingClientRect(); v2.set((px - rc.left) / rc.width * 2 - 1, -((py - rc.top) / rc.height) * 2 + 1); api.cancelAuto();
      for (const L of S.lights) { tmp.copy(L.g.position).project(camera); if (tmp.z < 1 && Math.hypot((tmp.x - v2.x) * rc.width / 2, (tmp.y - v2.y) * rc.height / 2) < 46) { if (o.isSeen(L.id) && Math.hypot(me.x - L.x, me.z - L.z) < 2.8) o.onLight(L.id); else me.target = [L.x, L.z]; return; } }
      ray.setFromCamera(v2, camera); ray.far = 400; const pt = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -me.y), pt) && Math.hypot(pt.x - me.x, pt.z - me.z) < 40) me.target = [pt.x, pt.z];
    };

    api.update = function (dt, T) {
      if (!S) return; dt = Math.min(dt, .05); let stuck = false;
      if (me.hold) cam.yaw += dt * .045;
      if (me.paused || me.hold || me.seat) me.walk = lerp(me.walk, 0, Math.min(1, dt * 10));
      else {
        const inp = me.gone ? { x: 0, y: 0, m: 0 } : o.input(); let mx = 0, mz = 0, sp = 6.4, follow = 0;
        if (me.gone) { mx = Math.sin(me.face); mz = Math.cos(me.face); sp = 3.4; }
        else if (inp.m > .06) { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); mx = c * inp.x + s * inp.y; mz = -s * inp.x + c * inp.y; follow = .9 * Math.max(0, 1 - Math.max(0, inp.y) * 2.2) * Math.min(1, Math.abs(inp.x) + .35); if (me.target) { api.cancelAuto(); o.onManual(); } }
        else if (me.target) { const dx = me.target[0] - me.x, dz = me.target[1] - me.z, d = Math.hypot(dx, dz); follow = 1.7; if (d < .45) { if (me.path && me.path.length) me.target = me.path.shift(); else { me.target = null; api.autoOn = false; } } else { mx = dx / d; mz = dz / d; } }
        const m = Math.hypot(mx, mz);
        if (m > .01) {
          const st = sp * Math.min(1, m) * dt, ox = me.x, oz = me.z; if (!moveBy(mx / m * st, mz / m * st) && me.target && !me.path) stuck = true; if (me.target && !me.path && Math.hypot(me.x - ox, me.z - oz) < st * .2) stuck = true; if (stuck) me.target = null;
          const wa = Math.atan2(mx, mz); let da = wa - me.face; da = Math.atan2(Math.sin(da), Math.cos(da)); me.face += da * Math.min(1, dt * 10);
          if (cam.free <= 0 && !me.gone) { let dy = me.face + Math.PI - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * Math.min(1, dt * follow); }
        }
        const h = heightAt(me.x, me.z); if (h != null) me.y = lerp(me.y, h, Math.min(1, dt * 14)); me.walk = lerp(me.walk, m > .01 ? 1 : 0, Math.min(1, dt * 10));
        if (m > .01) { const op = me.ph; me.ph += dt * 9 * Math.min(1, m); if (Math.floor(op / Math.PI) !== Math.floor(me.ph / Math.PI) && T - lastStep > .2) { lastStep = T; o.onStep(); S.onStep && S.onStep(me.x, me.y, me.z); } }
        checkMeet();
        if (!me.gone && !me.paused && (me.y < S.downAt || S.finish && S.finish(me.x, me.z))) { me.gone = true; api.autoOn = false; o.onExit(); }
        for (const b of S.braziers) if (!b.lit && Math.hypot(b.x - me.x, b.z - me.z) < 2.9) { b.lit = true; o.onFire(); }
      }
      cam.free = Math.max(0, cam.free - dt); cam.drop = Math.max(0, cam.drop - dt / 1.5); me.wave = Math.max(0, me.wave - dt / 1.6);
      hero.g.position.set(me.x, me.y, me.z); hero.g.rotation.y = me.face; const sw = Math.sin(me.ph) * .5 * me.walk, wv = Math.sin(Math.PI * me.wave); hero.legs[0].rotation.x = sw; hero.legs[1].rotation.x = -sw; hero.body.userData.bob = -Math.abs(Math.sin(me.ph)) * .05 * me.walk;
      hero.tick(dt, T, me.walk); hero.lampG.position.y = hero.lampY + wv * 1.15; hero.lampG.rotation.x = Math.sin(me.ph) * .25 * me.walk + Math.sin(T * 1.3) * .05; hero.light.intensity = (1.5 + wv * 2) * (S.lanternBoost || 1) * (1 + .06 * Math.sin(T * 9) + .04 * Math.sin(T * 23)); hero.light.distance = 17 + wv * 10; hero.halo.material.opacity = .45 + .1 * Math.sin(T * 7) + wv * .4; hero.halo.scale.setScalar(1.3 + wv * 1.6);
      myRing.scale.setScalar(.1 + (1 - me.wave) * 13); myRing.material.opacity = me.wave > 0 ? .75 * me.wave : 0;
      for (const g of S.ghosts) {
        if (g.drift) { g.x += g.drift * dt; if (g.x > g.wrap) g.x = -g.wrap; g.face = Math.PI / 2; }
        else if (!g.still) { const dx = g.tx - g.x, dz = g.tz - g.z, d = Math.hypot(dx, dz), v = g.call > 0 ? 1.3 : .35; let wa = Math.atan2(dx, dz); if (g.call > 0) g.call -= dt; if (d < .2) { if (!(g.call > 0)) { g.tx = g.hx + (S.r() - .5) * g.roam * 2; g.tz = g.hz + (S.r() - .5) * g.roam * 2; } } else { g.x += dx / d * v * dt; g.z += dz / d * v * dt; } if (g.call > 0) wa = Math.atan2(me.x - g.x, me.z - g.z); let da = wa - g.face; da = Math.atan2(Math.sin(da), Math.cos(da)); g.face += da * Math.min(1, dt * (g.call > 0 ? 4 : 1)); }
        g.fade = lerp(g.fade, Math.hypot(g.x - me.x, g.z - me.z) < 1.6 ? .25 : g.call > 0 ? 1.9 : 1, Math.min(1, dt * 2)); g.mat.opacity = g.a * g.fade * (.8 + .2 * Math.sin(T * .8 + g.ph)); g.m.position.set(g.x, g.y + (g.still ? 0 : Math.sin(T * .9 + g.ph) * .08), g.z); g.m.rotation.y = g.face;
      }
      { const k = S.calm || 1; for (const f of S.tickers) f(dt * k, T * k, me.x, me.z); }
      updateLights(dt, T); updateGuests(dt, T); updatePeople(dt, T); updateMirror(dt); if (readCam && me.seat) { const st = me.seat, a = st.f + .6, k = Math.min(1, dt * 3); tmp.set(st.x + Math.sin(a) * 4.3, st.h + 1.9, st.z + Math.cos(a) * 4.3); camera.position.lerp(tmp, k); camLook.lerp(tmp2.set(st.x - Math.sin(st.f) * .5, st.h + .8, st.z - Math.cos(st.f) * .5), k); camera.lookAt(camLook); } else placeCam(dt);
    };
    api.render = () => { if (S) R.render(S.scene, camera); };
    /* 결과 카드: 그 방의 풍경 앞에 선 뒷모습 */
    api.snapshot = function (key, i, w, h) {
      const cv = document.createElement('canvas'), pr = R.getPixelRatio(), sz = R.getSize(new THREE.Vector2()); cv.width = w; cv.height = h;
      const prevS = S, keep = Object.assign({}, me), camK = Object.assign({}, cam), rc0 = readCam;
      try {
        S = scenes[key] || (scenes[key] = builders[key]()); ensureLights(S); S.scene.add(hero.g); S.scene.updateMatrixWorld(true); hero.pose('stand'); hero.snapPose(); me.seat = null; readCam = false;
        const sp = S.snap && S.snap[i] || S.spots[i] || [0, 0]; me.x = sp[0]; me.z = sp[1]; me.face = Math.PI; me.y = 0; me.y = heightAt(me.x, me.z) || 0; me.paused = true; me.gone = false; me.hold = false; cam.yaw = S.yaw != null ? S.yaw : me.face + Math.PI; cam.drop = 0; cam.free = 0; cam.dist = 8.6; cam.pitch = .26; S.braziers.forEach(b => { b.lit = true; }); R.setPixelRatio(1); api.resize(w, h);
        for (let k = 0; k < 50; k++) api.update(.05, 3 + k * .05); S.lights.forEach(L => { L.g.visible = false; });
        camera.setViewOffset(w, h, 0, -h * .115, w, h); placeCam(0, true); R.render(S.scene, camera); cv.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
      } finally {
        camera.clearViewOffset(); R.setPixelRatio(pr); api.resize(sz.x, sz.y); S.lights.forEach(L => { L.g.visible = true; }); S.braziers.forEach(b => { b.lit = false; });
        S = prevS; Object.assign(me, keep); Object.assign(cam, camK); readCam = rc0; if (S) { S.scene.add(hero.g); hero.pose(me.seat ? (me.reading ? 'read' : 'sit') : 'stand'); hero.snapPose(); placeCam(0, true); }
      }
      return cv;
    };
    /* ─────────── 쉼터: 자리, 다른 여행자, 책 읽는 망령 ─────────── */
    api.key = () => S && S.key;
    api.seats = () => (S && S.seats) || [];
    const taken = new Map();   // seat id -> who (다른 사람이 앉은 자리)
    api.nearSpot = function () {
      if (!S || !S.shelter || me.seat) return null; let best = null, bd = 1e9;
      for (const st of S.seats) { if (taken.has(st.id)) continue; const d = Math.hypot(me.x - st.x, me.z - st.z); if (d < 1.7 && d < bd) { bd = d; best = { k: 'seat', seat: st, place: st.place }; } }
      for (const p of S.places) { const d = Math.hypot(me.x - p.x, me.z - p.z); if (d < p.r && d - 1 < bd) { bd = d - 1; best = { k: p.k }; } }
      if (!best && Math.hypot(me.x, me.z) < 4.6) best = { k: 'fire' };
      return best;
    };
    api.place = function () { if (!S || !S.shelter) return null; const x = me.x, z = me.z; if (z > 14) return 'river'; if (x < -9 && z < -4) return 'library'; if (x > 7 && z < -3) return 'bamboo'; if (x < -12 && z > 0) return 'study'; return 'fire'; };
    api.sit = function (st, read) {
      if (!S || !st) return; me.seat = st; me.target = me.path = null; api.autoOn = false; me.x = st.x; me.z = st.z; me.face = st.f; me.y = st.h - .02; me.reading = !!read; hero.pose(read ? 'read' : 'sit');
      cam.yaw = st.f + Math.PI + .5; cam.free = 0;
    };
    api.read = on => { if (me.seat) { me.reading = !!on; hero.pose(on ? 'read' : 'sit'); } };
    api.stand = function () { if (!me.seat) return; const st = me.seat; me.seat = null; hero.pose('stand'); me.x = st.x + Math.sin(st.f) * 1; me.z = st.z + Math.cos(st.f) * 1; me.y = heightAt(me.x, me.z) || 0; readCam = false; };
    api.seated = () => me.seat;
    api.isTaken = id => taken.has(id);
    api.greet = function () { if (me.seat || me.paused) return false; hero.pose('wave'); clearTimeout(api._gt); api._gt = setTimeout(() => { if (!me.seat) hero.pose('stand'); }, 1700); return true; };
    api.teleport = function (k) { if (!S || !S.anchors || !S.anchors[k]) return; api.stand(); const a = S.anchors[k]; me.x = a[0]; me.z = a[1]; me.face = a[2]; me.y = heightAt(me.x, me.z) || 0; me.target = me.path = null; cam.yaw = me.face + Math.PI; cam.free = 0; placeCam(0, true); };
    let readCam = false; api.readCam = on => { readCam = !!on; };
    let basePR = R.getPixelRatio(); api.lowPower = on => { R.setPixelRatio(on ? Math.min(basePR, .6) : basePR); const sz = R.getSize(new THREE.Vector2()); R.setSize(sz.x, sz.y, false); };

    /* 이름표: 캐릭터 위의 작은 글씨 */
    function labelTex(text, sub) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.font = '600 34px "Noto Serif KR", serif'; const t = text + (sub ? ' · ' + sub : ''); let w = g.measureText(t).width; const fs = w > 470 ? Math.floor(34 * 470 / w) : 34; g.font = `600 ${fs}px "Noto Serif KR", serif`; w = Math.min(490, g.measureText(t).width);
      g.fillStyle = 'rgba(12,9,8,.72)'; const x0 = 256 - w / 2 - 18, rw = w + 36; g.beginPath(); g.moveTo(x0 + 20, 26); g.arcTo(x0 + rw, 26, x0 + rw, 86, 20); g.arcTo(x0 + rw, 86, x0, 86, 20); g.arcTo(x0, 86, x0, 26, 20); g.arcTo(x0, 26, x0 + rw, 26, 20); g.fill();
      g.fillStyle = '#efe4cc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 57); const tx = new THREE.CanvasTexture(c); return tx;
    }
    function makeLabel() { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false })); sp.scale.set(3, .66, 1); sp.position.y = 2.05; sp.renderOrder = 5; return sp; }
    function setLabel(q, txt, sub) { const k = txt + '|' + (sub || ''); if (q.lk === k) return; q.lk = k; if (q.label.material.map) q.label.material.map.dispose(); q.label.material.map = labelTex(txt, sub); q.label.material.needsUpdate = true; }
    const hitG = new THREE.SphereGeometry(.75, 8, 6), hitM = new THREE.MeshBasicMaterial({ visible: false });
    function makePerson(cfg, ghost) {
      const w = window.KatabasisWizard(THREE, { glowTex, cfg, noLight: true }); const label = makeLabel(); w.g.add(label); const hit = new THREE.Mesh(hitG, hitM); hit.position.y = .9; w.g.add(hit);
      if (ghost) w.g.traverse(m => { if (m.material && m.material.color && m !== label) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = .45; m.material.depthWrite = false; if (m.material.emissive) { m.material.emissive.setHex(0x8a9aa8); m.material.emissiveIntensity = .4; } } });
      return { w, label, hit, x: 0, z: 0, y: 0, f: 0, tx: 0, tz: 0, tf: 0, ph: Math.random() * 9, a: 0, seen: true, walk: 0, lk: '', cfgK: '' };
    }
    const people = new Map();
    /* list: [{id, x, z, f, cfg, name, status, st('walk'|'sit'|'read'), seat}] */
    api.people = function (list) {
      people.forEach(q => { q.seen = false; }); taken.clear();
      for (const p of list.slice(0, 40)) {
        let q = people.get(p.id); if (!q) { q = makePerson(p.cfg); q.x = q.tx = p.x; q.z = q.tz = p.z; q.f = p.f; people.set(p.id, q); }
        q.seen = true; q.st = p.st; const ck = JSON.stringify(p.cfg || {}); if (ck !== q.cfgK) { q.cfgK = ck; q.w.set(p.cfg); }
        const st = p.seat && S && S.seats ? S.seats.find(s => s.id === p.seat) : null; q.seat = st;
        if (st && (p.st === 'sit' || p.st === 'read')) { taken.set(st.id, p.id); q.tx = st.x; q.tz = st.z; q.tf = st.f; } else { q.tx = p.x; q.tz = p.z; q.tf = p.f; }
        q.w.pose(p.st === 'read' && st ? 'read' : st && p.st === 'sit' ? 'sit' : q.waveT > 0 ? 'wave' : 'stand');
        setLabel(q, p.name || '이름 없는 마법사', p.status || '');
      }
    };
    api.personWave = id => { const q = people.get(id); if (q) { q.waveT = 1.8; q.w.pose('wave'); } };
    const npcs = []; let npcOn = false;
    api.npcs = function (on) {
      if (!S || !S.shelter) return; npcOn = on;
      if (on && !npcs.length) { const pick = [['s0', '책 읽는 망령', { robe: 'ivory', head: 'none', eyes: 'sleepy', mouth: 'blank', item: 'book' }], ['s9', '서가의 그림자', { robe: 'black', head: 'hat', eyes: 'basic', mouth: 'smile', item: 'book' }], ['s16', '물가의 망령', { robe: 'navy', head: 'halo', eyes: 'sleepy', mouth: 'smile', item: 'book' }]];
        for (const [sid, nm, cfg] of pick) { const st = S.seats.find(s => s.id === sid) || S.seats[0]; const q = makePerson(cfg, true); q.npc = true; q.seat = st; q.x = q.tx = st.x; q.z = q.tz = st.z; q.f = q.tf = st.f; q.w.pose('read'); q.w.snapPose(); setLabel(q, nm, 'NPC'); npcs.push(q); } }
      npcs.forEach(q => { if (on) { if (q.w.g.parent !== S.scene) S.scene.add(q.w.g); taken.set(q.seat.id, 'npc'); } else if (q.w.g.parent) q.w.g.parent.remove(q.w.g); });
    };
    function updatePeople(dt, T) {
      if (!S || !S.shelter) return;
      const all = [...people.entries()];
      for (const [id, q] of all) {
        if (q.w.g.parent !== S.scene) S.scene.add(q.w.g);
        q.a = lerp(q.a, q.seen ? 1 : 0, Math.min(1, dt * 3)); if (!q.seen && q.a < .05) { q.w.g.parent && q.w.g.parent.remove(q.w.g); people.delete(id); continue; }
        if (q.waveT > 0 && (q.waveT -= dt) <= 0 && !q.seat) q.w.pose('stand');
        const k = Math.min(1, dt * 4), d = Math.hypot(q.tx - q.x, q.tz - q.z); if (d > 14) { q.x = q.tx; q.z = q.tz; } q.x = lerp(q.x, q.tx, k); q.z = lerp(q.z, q.tz, k); let da = q.tf - q.f; da = Math.atan2(Math.sin(da), Math.cos(da)); q.f += da * k;
        q.walk = lerp(q.walk, d > .08 && !q.seat ? 1 : 0, Math.min(1, dt * 8)); q.ph += dt * 9 * q.walk;
        const sw = Math.sin(q.ph) * .5 * q.walk; q.w.legs[0].rotation.x = sw; q.w.legs[1].rotation.x = -sw; q.w.body.userData.bob = -Math.abs(Math.sin(q.ph)) * .05 * q.walk;
        q.y = q.seat && (q.st === 'sit' || q.st === 'read') ? q.seat.h - .02 : 0;
        q.w.g.position.set(q.x, q.y, q.z); q.w.g.rotation.y = q.f; q.w.tick(dt, T + q.ph, q.walk); q.w.g.scale.setScalar(.25 + .75 * q.a);
      }
      for (const q of npcs) if (npcOn) { q.w.g.position.set(q.x, q.seat.h - .02, q.z); q.w.g.rotation.y = q.f; q.w.tick(dt, T + q.ph, 0); }
    }
    api.pickPerson = function (px, py) {
      if (!S || !S.shelter || !people.size) return null; const rc = canvas.getBoundingClientRect(); v2.set((px - rc.left) / rc.width * 2 - 1, -((py - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(v2, camera); ray.far = 80;
      let best = null, bd = 1e9; people.forEach((q, id) => { const h = ray.intersectObject(q.hit, false)[0]; if (h && h.distance < bd) { bd = h.distance; best = id; } }); return best;
    };
    /* 독서 기록증: 모닥불 곁에서 책을 읽는 모습 */
    api.snapshotRead = function (w, h) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; if (!S || !S.shelter) return null;
      const keep = { x: me.x, z: me.z, y: me.y, face: me.face, seat: me.seat, reading: me.reading }, rc0 = readCam, pr = R.getPixelRatio(), sz = R.getSize(new THREE.Vector2()), st = S.seats[1];
      try {
        me.seat = st; me.x = st.x; me.z = st.z; me.face = st.f; me.y = st.h - .02; hero.pose('read'); hero.snapPose(); R.setPixelRatio(1); api.resize(w, h); readCam = true; people.forEach(q => { q.w.g.visible = false; }); npcs.forEach(q => { q.w.g.visible = false; });
        for (let k = 0; k < 8; k++) api.update(.05, 7 + k * .05);
        { const fx = Math.sin(st.f), fz = Math.cos(st.f), rx = Math.cos(st.f), rz = -Math.sin(st.f); camera.position.set(st.x + fx * 2.4 + rx * 6.4, st.h + 2.5, st.z + fz * 2.4 + rz * 6.4); camera.lookAt(st.x + fx * 1.55, st.h + .7, st.z + fz * 1.55); }
        camera.setViewOffset(w, h, 0, h * .1, w, h); R.render(S.scene, camera); cv.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
      } finally { camera.clearViewOffset(); Object.assign(me, keep); hero.pose(keep.seat ? (keep.reading ? 'read' : 'sit') : 'stand'); hero.snapPose(); R.setPixelRatio(pr); api.resize(sz.x, sz.y); readCam = rc0; people.forEach(q => { q.w.g.visible = true; }); npcs.forEach(q => { q.w.g.visible = true; }); }
      return cv;
    };
    api._ = { me, cam, get S() { return S; }, scenes, R };
    api.ok = true; return api;
  };
})();
