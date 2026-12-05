'use strict';
// Short-lived visual effects: impact puffs, tracers, muzzle flashes, explosions.
(function () {
  const Fx = G.Fx = { scene: null, list: [] };
  const sph = new THREE.SphereGeometry(1, 7, 5); sph.userData.keep = true;
  const MAX = 140;

  Fx.init = function (scene) { this.clear(); this.scene = scene; };
  Fx.clear = function () {
    for (const f of this.list) { if (f.obj.parent) f.obj.parent.remove(f.obj); if (f.dispose) f.dispose(); }
    this.list = [];
  };
  Fx.add = function (obj, life, upd, dispose) {
    if (!this.scene) return;
    this.scene.add(obj);
    this.list.push({ obj, life, max: life, upd, dispose });
    if (this.list.length > MAX) {
      const f = this.list.shift();
      if (f.obj.parent) f.obj.parent.remove(f.obj);
      if (f.dispose) f.dispose();
    }
  };
  Fx.puff = function (p, color, size) {
    const m = new THREE.MeshBasicMaterial({ color: color || 0x9a8c78, transparent: true, opacity: 0.8, depthWrite: false });
    const mesh = new THREE.Mesh(sph, m);
    mesh.position.copy(p);
    const s = size || 0.1;
    mesh.scale.setScalar(s);
    this.add(mesh, 0.45, (f, k) => { mesh.scale.setScalar(s * (1 + (1 - k) * 2.5)); m.opacity = 0.8 * k; mesh.position.y += 0.004; }, () => m.dispose());
  };
  Fx.tracer = function (a, b, color) {
    const g = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    const m = new THREE.LineBasicMaterial({ color: color || 0xffe9a0, transparent: true, opacity: 0.85 });
    const l = new THREE.Line(g, m);
    l.frustumCulled = false;
    this.add(l, 0.08, (f, k) => { m.opacity = 0.85 * k; }, () => { g.dispose(); m.dispose(); });
  };
  Fx.flash = function (p, size) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 1, depthWrite: false });
    const mesh = new THREE.Mesh(sph, m);
    mesh.position.copy(p);
    mesh.scale.setScalar(size || 0.12);
    this.add(mesh, 0.05, (f, k) => { m.opacity = k; }, () => m.dispose());
  };
  Fx.explosion = function (p) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 1, depthWrite: false });
    const mesh = new THREE.Mesh(sph, m);
    mesh.position.copy(p);
    this.add(mesh, 0.5, (f, k) => { mesh.scale.setScalar(0.5 + (1 - k) * 5); m.opacity = k; m.color.setHSL(0.08 * k, 1, 0.5); }, () => m.dispose());
    for (let i = 0; i < 6; i++) {
      const q = p.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(2.5));
      this.puff(q, 0x3a3530, 0.8);
    }
  };
  // Blood spray where a bullet hits a body: droplets fly out of the wound and fall, plus a red mist.
  const bloodMat = new THREE.MeshBasicMaterial({ color: 0x9a0a0a }); bloodMat.userData.keep = true;
  Fx.blood = function (p, dir, big) {
    const n = big ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(sph, bloodMat);
      mesh.position.copy(p);
      const s = 0.018 + Math.random() * 0.03;
      mesh.scale.setScalar(s);
      // mostly out of the exit side (along the bullet) with some splash back
      const back = Math.random() < 0.3 ? -0.6 : 1;
      const v = new THREE.Vector3(dir.x * back + (Math.random() - 0.5) * 1.2, Math.random() * 0.9 + 0.2, dir.z * back + (Math.random() - 0.5) * 1.2)
        .multiplyScalar(1.5 + Math.random() * 2.5);
      this.add(mesh, 0.45 + Math.random() * 0.25, (f, k) => {
        const dt = 1 / 60;
        v.y -= 9.8 * dt;
        mesh.position.addScaledVector(v, dt);
        mesh.scale.setScalar(s * (0.5 + k * 0.5));
      });
    }
    this.puff(p, 0x8a0a0a, big ? 0.22 : 0.15);
    this.puff(p.clone().addScaledVector(dir, 0.25), 0xa01010, big ? 0.16 : 0.1);
  };

  Fx.update = function (dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.life -= dt;
      if (f.life <= 0) {
        if (f.obj.parent) f.obj.parent.remove(f.obj);
        if (f.dispose) f.dispose();
        this.list.splice(i, 1);
      } else if (f.upd) f.upd(f, f.life / f.max);
    }
  };
})();
