'use strict';
// Opening cut-scene (~8.7 s) played once when the game starts, before the main menu.
//   0.0 - 2.3  the hero runs down a ruined street and opens fire on two soldiers
//   2.3 - 3.8  return fire: he dives into cover behind a concrete wall, bullets chip the wall
//   3.8 - 6.0  he takes a box of ammo from a crate and stows it in his backpack
//   6.0 - 8.7  slow push-in on his face, title + voice over, fade to the menu
// Uses its own small scene and camera; everything is disposed when it ends.
(function () {
  const U = G.U, M = G.Models;
  const LEN = 8.7, S3 = 3.8, S4 = 6.0;
  const AMMO_AT = [1.32, 0.9, 5.42], AMMO_S = 0.75, FACE = -Math.PI / 2 + 0.05;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = (t) => { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  const I = G.Intro = { active: false };

  I.start = function (renderer, onDone) {
    this.onDone = onDone;
    this.t = 0; this.active = true; this.fired = {};
    this.fx = [];
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x262b30);
    s.fog = new THREE.Fog(0x262b30, 14, 75);
    this.cam = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.03, 300);
    s.add(new THREE.HemisphereLight(0x8a96a6, 0x1a1c16, 0.55));
    const key = new THREE.DirectionalLight(0xb8c0d0, 0.55);
    key.position.set(-20, 30, -14); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera; sc.left = -25; sc.right = 25; sc.top = 25; sc.bottom = -25; sc.near = 1; sc.far = 90;
    key.shadow.bias = -0.0006;
    s.add(key); s.add(key.target);
    // fire glow (a burning car) for a warm rim light
    this.fire = new THREE.PointLight(0xff7a2a, 2.2, 22, 1.6);
    this.fire.position.set(4, 1.4, 4.5); s.add(this.fire);

    // ground + street
    const groundTex = U.canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#5a5648'; c.fillRect(0, 0, w, h);
      U.speckle(c, w, h, 6000, 50, 120, 0.5, 1.6);
    }, true);
    groundTex.repeat.set(40, 40);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ map: groundTex, color: 0x8a8670 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 8), new THREE.MeshLambertMaterial({ color: 0x2c2e30 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, 0); road.receiveShadow = true; s.add(road);
    for (let x = -60; x < 60; x += 6) { const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.18), new THREE.MeshBasicMaterial({ color: 0x8a7a40 })); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.02, 0); s.add(d); }

    const conc = new THREE.MeshLambertMaterial({ color: 0x8a8880 }), dark = new THREE.MeshLambertMaterial({ color: 0x4a4a46 });
    const box = (w, h, d, x, y, z, mat, ry) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || conc);
      m.position.set(x, y + h / 2, z); m.rotation.y = ry || 0; m.castShadow = true; m.receiveShadow = true; s.add(m); return m;
    };
    // the cover wall (runs along Z, just off the road), ruined buildings on both sides
    this.wall = box(0.45, 2.2, 3.2, 2.6, 0, 3.4);
    box(0.45, 1.3, 1.4, 2.6, 2.2, 2.6);
    for (const [x, z, w, h, d] of [[-12, 10, 9, 7, 6], [-1, 12, 7, 11, 7], [10, 11, 8, 5, 6], [-10, -10, 8, 9, 6], [3, -11, 9, 6, 7], [15, -10, 7, 13, 6], [26, 9, 9, 8, 6]]) {
      box(w, h, d, x, 0, z, U.pick(Math.random, [conc, dark]));
      for (let k = 0; k < 3; k++) box(1.0, 1.2, 0.2, x - w / 3 + k * w / 3, h * 0.55, z - Math.sign(z) * (d / 2 + 0.05), new THREE.MeshBasicMaterial({ color: 0x0a0a0c }));
    }
    for (let i = 0; i < 6; i++) box(0.8, 0.8, 0.8, -8 + i * 5.3, 0, (i % 2 ? -1 : 1) * 4.6, new THREE.MeshLambertMaterial({ color: 0x7a5a34 }), i);
    this.crate = box(0.9, 0.9, 0.9, 1.0, 0, 5.4, new THREE.MeshLambertMaterial({ color: 0x6a5030 }));
    const car = M.vehicle('car', 0x2a2a2a); car.position.set(4.8, 0, 6.6); car.rotation.y = 0.5; s.add(car);
    // flames on the car (flickering additive blobs)
    this.flames = [];
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff9a30 : 0xff5a10, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.position.set(4.4 + i * 0.25, 1.5, 6.3 + (i % 2) * 0.4); s.add(f); this.flames.push(f);
    }

    // a box of ammo on the crate
    this.ammo = M.ammoBox(); this.ammo.position.set(AMMO_AT[0], AMMO_AT[1], AMMO_AT[2]); this.ammo.rotation.y = FACE + 0.15;
    this.ammo.scale.setScalar(AMMO_S); this.ammo.traverse((o) => { if (o.isMesh) o.castShadow = true; }); s.add(this.ammo);
    this.ammoHeld = false;

    // the hero (mirror avatar with a rifle, vest and backpack)
    const h = this.hero = M.avatar({ weapons: ['m4'], vest: 'vest_light', backpack: 'bp_medium' });
    h.rotation.order = 'YXZ';
    h.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.layers.set(0); } });
    s.add(h);
    h.traverse((o) => { if (o.userData && o.userData.muzzleZ !== undefined && o.userData.id) this.heroGun = o; });

    // two enemies down the street
    this.foes = [];
    for (const [x, z] of [[24, -1.5], [27, 1.8]]) {
      const e = M.soldier(Math.random() < 0.5 ? 'mp5' : 'handgun', true, true, false);
      e.position.set(x, 0, z); e.rotation.y = -Math.PI / 2; s.add(e);
      e.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.foes.push({ m: e, dead: 0 });
    }
    this.flashL = new THREE.PointLight(0xffd080, 0, 8, 2); s.add(this.flashL);

    G.Audio.init();
    G.Audio.introMusic(LEN);
    this.el = document.getElementById('intro');
    this.el.classList.remove('hidden');
    document.getElementById('introTitle').classList.remove('on');
    document.getElementById('introSub').classList.remove('on');
    document.getElementById('introSub').textContent = '';
    this.fade(false);
    this.renderer = renderer;
  };

  I.fade = function (black) { document.getElementById('introFade').style.opacity = black ? 1 : 0; };

  // ---------- small effects ----------
  I.flash = function (p, col) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ color: col || 0xffe08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(p); this.scene.add(m);
    this.fx.push({ m, life: 0.06, max: 0.06, grow: 6 });
  };
  I.tracer = function (a, b, col) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col || 0xfff0b0, transparent: true }));
    this.scene.add(l);
    this.fx.push({ m: l, life: 0.07, max: 0.07 });
  };
  I.puff = function (p, col) {
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshLambertMaterial({ color: col || 0xa09888, transparent: true, opacity: 0.85 }));
      m.position.copy(p); this.scene.add(m);
      this.fx.push({ m, life: 0.5, max: 0.5, grow: 2.5, v: V3((Math.random() - 0.5) * 1.6, Math.random() * 1.6, (Math.random() - 0.5) * 1.6) });
    }
  };
  I.heroShot = function () {
    if (!this.heroGun) return;
    this.hero.updateMatrixWorld(true);
    const mz = this.heroGun.localToWorld(V3(0, 0.045, this.heroGun.userData.muzzleZ));
    const tgt = U.pick(Math.random, this.foes).m.position.clone().add(V3((Math.random() - 0.5) * 1.2, 1 + Math.random() * 0.7, (Math.random() - 0.5) * 1.2));
    this.flash(mz); this.tracer(mz, tgt);
    this.flashL.position.copy(mz); this.flashL.intensity = 3;
    this.puff(tgt, 0x8a8478);
    G.Audio.shot('m4', 0.55, 0);
  };
  I.foeShot = function (target) {
    const f = U.pick(Math.random, this.foes.filter((q) => !q.dead));
    if (!f) return;
    const mz = f.m.position.clone().add(V3(-0.6, 1.35, 0));
    this.flash(mz, 0xffc060); this.tracer(mz, target, 0xffd890);
    G.Audio.shot('mp5', 0.3, 40, { pan: 0.4, behind: 0 });
  };

  // ---------- timeline ----------
  I.once = function (key, fn) { if (!this.fired[key]) { this.fired[key] = true; fn(); } };
  I.update = function (dt) {
    if (!this.active) return;
    const t = this.t += dt, h = this.hero, cam = this.cam, L = h.userData.legs;
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    for (const f of this.flames) { f.scale.setScalar(0.7 + Math.random() * 0.6); f.position.y = 1.4 + Math.random() * 0.4; }
    this.fire.intensity = 1.8 + Math.random() * 0.9;
    this.flashL.intensity = Math.max(0, this.flashL.intensity - dt * 40);
    let legA = 0;
    if (t < 2.3) {
      // ---- shot 1: running + firing ----
      const k = t / 2.3, x = -15 + k * 15.5;
      const ph = t * 11;
      h.position.set(x, Math.abs(Math.sin(ph)) * 0.07, 0.6);
      h.rotation.set(0.12, Math.PI / 2 - 0.4, Math.sin(ph) * 0.04); // bladed stance: the shouldered gun points down the street
      legA = Math.sin(ph) * 0.75;
      cam.position.set(x + 3.2 - k * 1.2, 1.05, -4.2 + k * 0.6);
      cam.lookAt(x + 1.2, 1.2, 0.6);
      if (t > 1.15) { const n = Math.floor((t - 1.15) / 0.11); this.once('hs' + n, () => this.heroShot()); }
      if (t > 1.9) this.once('kill', () => { this.foes[0].dead = 0.001; });
    } else if (t < 3.8) {
      // ---- shot 2: incoming fire, dive into cover behind the wall ----
      const k = ease((t - 2.3) / 0.45);
      const x = U.lerp(0.5, 1.95, k), z = U.lerp(0.6, 3.4, k);
      h.position.set(x, Math.sin(t * 9) * 0.008, z);
      h.rotation.set(U.lerp(0.12, -0.05, k), U.lerp(Math.PI / 2, -Math.PI / 2, k), 0);
      legA = k < 1 ? Math.sin(t * 11) * 0.6 * (1 - k) : 0;
      const ck = ease((t - 2.3) / 1.5);
      cam.position.set(U.lerp(-1.2, -0.6, ck), U.lerp(1.5, 1.35, ck), U.lerp(5.6, 4.9, ck));
      cam.lookAt(2.3, 1.45, 3.2);
      const n = Math.floor((t - 2.3) / 0.13);
      this.once('fs' + n, () => {
        // hits on the wall's top and end edges, and in the dirt beside it
        const q = Math.random(), p = q < 0.4 ? V3(2.6 + Math.random() * 0.2, 2.22, 3.5 + Math.random() * 1.4)
          : q < 0.75 ? V3(2.5 + Math.random() * 0.3, 0.3 + Math.random() * 1.8, 5.0) : V3(3.2 + Math.random() * 2.5, 0.03, 5.3 + Math.random() * 1.5);
        this.foeShot(p); this.puff(p);
        if (Math.random() < 0.5) G.Audio.click(4200 + Math.random() * 1500, 0.25);
      });
    } else if (t < S4) {
      // ---- shot 3: take the ammo off the crate with the free hand and stow it in the backpack ----
      const k = (t - S3) / (S4 - S3), e1 = ease(k / 0.32);
      h.position.set(U.lerp(1.95, 1.9, e1), Math.sin(e1 * Math.PI * 4) * 0.015, U.lerp(3.4, 5.4, e1));
      legA = Math.sin(e1 * Math.PI * 4) * 0.5 * (1 - e1);
      const lean = 0.3 * ease((k - 0.18) / 0.2) - 0.3 * ease((k - 0.5) / 0.18);
      h.rotation.set(lean, U.lerp(-Math.PI / 2 + 0.6, FACE, e1), 0);
      cam.position.set(U.lerp(2.55, 2.4, k), U.lerp(1.85, 1.75, k), U.lerp(7.7, 7.5, k));
      cam.lookAt(1.65, 1.15, 5.3);
      h.updateMatrixWorld(true);
      // hand path (avatar space): onto the ammo box -> out to the side -> into the backpack's side pocket -> back to the rifle
      const grabW = h.worldToLocal(V3(AMMO_AT[0], AMMO_AT[1] + 0.16 * AMMO_S + 0.01, AMMO_AT[2]));
      const side = V3(0.3, 1.4, -0.31), mid = V3(0.4, 1.25, -0.02);
      const qGrab = h.userData.handQ(V3(-1, 0, 0), V3(0, -1, 0)), qStow = h.userData.handQ(V3(0, 0, 1), V3(-1, 0, 0));
      const wL = ease((k - 0.14) / 0.2) * (1 - ease((k - 0.84) / 0.14));
      const b = ease((k - 0.5) / 0.24), T = b < 0.5 ? grabW.clone().lerp(mid, b * 2) : mid.clone().lerp(side, b * 2 - 1);
      this.leftPose = { T, q: qGrab.clone().slerp(qStow, b), w: wL, pole: V3(0.8, -0.3, 0.2 - b * 1.0) };
      if (k > 0.44 && !this.ammoHeld && this.ammo.parent) { this.ammoHeld = true; G.Audio.click(1100, 0.45); G.Audio.click(700, 0.3, 0.06); }
      if (k > 0.8 && this.ammo.parent) {
        this.scene.remove(this.ammo);
        G.Audio.click(2400, 0.25); G.Audio.click(2000, 0.25, 0.05); G.Audio.click(1700, 0.25, 0.1); // backpack zip
      }
      if (k > 0.2) { const n = Math.floor((k - 0.2) / 0.2); this.once('far' + n, () => G.Audio.shot('mp5', 0.12, 120, { pan: 0.6, behind: 0 })); }
    } else {
      // ---- shot 4: close-up on the face ----
      const k = (t - S4) / (LEN - S4);
      h.position.set(1.4, 0, 4.3);
      h.rotation.set(0, Math.PI + 0.25 + Math.sin(t * 0.8) * 0.02, 0);
      h.updateMatrixWorld(true);
      const head = h.localToWorld(V3(0, 1.74, 0)), front = h.localToWorld(V3(0.12, 1.7, 1)).sub(h.localToWorld(V3(0, 1.7, 0))).normalize();
      const dist = U.lerp(1.25, 0.72, ease(k));
      cam.position.copy(head).addScaledVector(front, dist).add(V3(0, 0.02, 0));
      cam.lookAt(head.x, head.y - 0.03, head.z);
      this.once('voice', () => {
        G.Voice.say('Welcome to Exfil Area... good luck surviving...', true);
        const sub = document.getElementById('introSub'); sub.textContent = '"Welcome to Exfil Area… good luck surviving…"'; sub.classList.add('on');
      });
      if (k > 0.3) this.once('title', () => document.getElementById('introTitle').classList.add('on'));
    }
    if (L) { L[0].rotation.x = legA; L[1].rotation.x = -legA; }
    if (h.userData.pose) h.userData.pose(t < 2.3 ? 1 : 0, t >= S3 && t < S4 ? { left: this.leftPose } : undefined); // shouldered while firing, low ready after
    // the ammo box rides in the left hand, under the palm, until it goes into the backpack
    if (this.ammoHeld && this.ammo.parent) {
      h.updateMatrixWorld(true);
      // the box sits against the palm (on the palm-normal side), kept upright
      const hd = h.userData.handL, palm = hd.localToWorld(V3(0, -0.07, 0.03)), n = hd.localToWorld(V3(0, -0.07, 0.2)).sub(palm).normalize();
      const k = (t - S3) / (S4 - S3), sink = ease((k - 0.74) / 0.06);
      this.ammo.position.copy(palm).addScaledVector(n, (0.075 + sink * 0.1) * AMMO_S).add(V3(0, -0.08 * AMMO_S, 0));
      this.ammo.rotation.set(0, h.rotation.y + 0.1, 0);
      this.ammo.scale.setScalar(AMMO_S * (1 - sink * 0.6));
    }
    // dead foe falls
    for (const f of this.foes) if (f.dead) { f.dead = Math.min(1, f.dead + dt * 2.2); f.m.rotation.x = -f.dead * Math.PI / 2 * 0.95; }
    // cuts: quick black dips between shots, fade out at the end
    const cutDip = [2.3, S3, S4].some((c) => Math.abs(t - c) < 0.05);
    this.fade(cutDip || t > LEN - 0.45);
    // effects
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      if (f.v) { f.m.position.addScaledVector(f.v, dt); f.v.y -= dt * 2; }
      if (f.grow) f.m.scale.multiplyScalar(1 + f.grow * dt);
      if (f.m.material) f.m.material.opacity = Math.max(0, f.life / f.max);
      if (f.life <= 0) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); this.fx.splice(i, 1); }
    }
    if (t >= LEN) this.finish();
  };

  I.render = function (renderer) { if (this.active) renderer.render(this.scene, this.cam); };

  I.finish = function () {
    if (!this.active) return;
    this.active = false;
    this.el.classList.add('hidden');
    U.disposeScene(this.scene);
    this.scene = null; this.fx = [];
    const cb = this.onDone; this.onDone = null;
    if (cb) cb();
  };
  I.skip = function () {
    if (!this.active || this.t < 0.3) return;
    G.Audio.stopIntroMusic();
    if (window.speechSynthesis) speechSynthesis.cancel();
    this.finish();
  };
})();
