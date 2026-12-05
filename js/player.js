'use strict';
// Player: movement, weapons, aiming, reloading, inventory/backpack, taking damage.
(function () {
  const U = G.U, D = G.DATA;
  const BASE_FOV = 75;
  const STAMINA = { sprintSecs: 6, refillSecs: 10, delay: 0.8 };
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();

  const P = G.Player = {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0,
    onGround: true, crouch: false, eyeH: 1.62, hp: 100, alive: true, armed: false,
    kit: null, slot: 0, ads: false, adsT: 0, fireCd: 0, reloadT: 0, switchT: 0,
    firedThisPress: false, kick: 0, bobT: 0, speedNow: 0, target: null, env: null,
    camera: null, vm: null, vmModel: null, sens: 0.0022, deathT: 0,
    jumpQ: 0, sprinting: false, sprintT: 0, healT: 0,
  };

  P.initViewmodel = function (camera) {
    this.camera = camera;
    this.vm = new THREE.Group();
    camera.add(this.vm);
  };

  P.reset = function (env, x, z, yaw, armed) {
    this.env = env;
    this.pos.set(x, env.heightAt(x, z), z);
    this.vel.set(0, 0, 0); this.vy = 0;
    this.yaw = yaw || 0; this.pitch = 0;
    this.hp = 100; this.alive = true; this.deathT = 0;
    this.ads = false; this.adsT = 0; this.reloadT = 0; this.switchT = 0; this.fireCd = 0;
    this.armed = !!armed; this.target = null; this.crouch = false; this.eyeH = 1.62;
    this.jumpQ = 0; this.sprinting = false; this.sprintT = 0; this.healT = 0; this.stamina = 1; this.exhausted = false; this.recoilDebt = 0;
    this.camera.fov = BASE_FOV; this.camera.updateProjectionMatrix();
    this.buildViewmodel();
  };

  P.setKit = function (lo) {
    const bp = D.backpacks[lo.backpack || 'bp_small'];
    const k = {
      weapons: lo.weapons.map((id) => ({ id, mag: 0 })),
      ammo: Object.assign({}, lo.ammo),
      grenades: lo.grenades || 0,
      syringes: lo.syringes || 0,
      helmet: lo.helmet ? { id: lo.helmet, hits: D.helmets[lo.helmet].hits, max: D.helmets[lo.helmet].hits } : null,
      vest: lo.vest ? { id: lo.vest, hits: D.vests[lo.vest].hits, max: D.vests[lo.vest].hits, mul: D.vests[lo.vest].mul } : null,
      bp: { id: lo.backpack || 'bp_small', w: bp.w, h: bp.h, items: [] },
    };
    for (const w of k.weapons) {
      const def = D.weapons[w.id], take = Math.min(def.mag, k.ammo[def.cal] || 0);
      w.mag = take; k.ammo[def.cal] = (k.ammo[def.cal] || 0) - take;
    }
    // the safe container is the profile's own grid: whatever is in it survives death
    const p = G.Prof.p;
    if (!p.safe) p.safe = { w: 2, h: 2, items: [] };
    k.safe = p.safe;
    this.kit = k;
    this.slot = 0;
    this.hunger = 100; this.thirst = 100;
    // food & water the player chose to bring go into the backpack
    const food = lo.food || {};
    for (const id of ['water', 'sausage']) for (let i = 0; i < (food[id] || 0); i++) this.bpAdd(id);
    this.buildViewmodel();
  };

  P.slots = function () {
    if (!this.kit) return [];
    const s = this.kit.weapons.map((w) => ({ type: 'gun', w }));
    if (this.kit.grenades > 0) s.push({ type: 'grenade' });
    return s;
  };
  P.cur = function () {
    const s = this.slots();
    if (!s.length) return null;
    if (this.slot >= s.length) this.slot = 0;
    return s[this.slot];
  };
  P.curWeaponDef = function () { const c = this.cur(); return c && c.type === 'gun' ? D.weapons[c.w.id] : null; };

  P.buildViewmodel = function () {
    if (!this.vm) return;
    while (this.vm.children.length) this.vm.remove(this.vm.children[0]);
    this.vmModel = null;
    if (!this.armed) return;
    const c = this.cur();
    if (this.healT > 0) this.vmModel = G.Models.syringeVM();
    else if (!c) return;
    else this.vmModel = G.Models.viewmodel(c.type === 'gun' ? c.w.id : 'grenade');
    this.vm.add(this.vmModel);
    this.switchT = 0.35;
    G.UI.reticleDirty = true;
  };

  P.look = function (mx, my) {
    if (!this.alive) return;
    const def = this.curWeaponDef();
    const s = this.sens * (def && this.adsT > 0.5 ? def.adsFov / BASE_FOV : 1);
    this.yaw -= mx * s;
    this.pitch = U.clamp(this.pitch - my * s, -1.5, 1.5);
  };

  P.forward = function (out) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  };

  // ---------- update ----------
  P.update = function (dt) {
    const game = G.Game;
    const frozen = game.uiOpen;
    if (this.alive) this.move(dt, frozen);
    else {
      this.deathT += dt;
      this.eyeH = U.lerp(this.eyeH, 0.3, Math.min(1, dt * 4));
    }
    if (this.armed && this.alive) {
      this.fireCd -= dt;
      if (this.switchT > 0) this.switchT = Math.max(0, this.switchT - dt);
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload(); }
      if (this.healT > 0) { this.healT -= dt; if (this.healT <= 0) this.finishHeal(); }
      this.updateSurvival(dt);
      if (G.Input.mouse && !frozen) this.tryFire();
      this.kick = Math.max(0, this.kick - dt * 6);
      // recoil recovery: shortly after you stop firing the sight returns to where you aimed
      this.sinceShot = (this.sinceShot || 0) + dt;
      if (this.recoilDebt > 0 && this.sinceShot > 0.08) {
        const back = Math.min(this.recoilDebt, this.recoilDebt * (1 - Math.exp(-dt * 9)) + dt * 0.01);
        this.pitch -= back; this.recoilDebt -= back;
      }
    }
    // camera
    const cam = this.camera;
    cam.position.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, this.alive ? 0 : Math.min(1, this.deathT * 2) * 0.6);
    // ADS
    const def = this.curWeaponDef();
    const adsTarget = this.ads && def && this.reloadT <= 0 ? 1 : 0;
    this.adsT = U.clamp(this.adsT + (adsTarget ? dt * 7 : -dt * 9), 0, 1);
    const fov = def ? U.lerp(BASE_FOV, def.adsFov, this.adsT) : BASE_FOV;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.animViewmodel(dt, def);
    if (!frozen) this.findTarget();
  };

  P.move = function (dt, frozen) {
    const k = frozen ? {} : G.Input.keys, env = this.env;
    let fx = 0, fz = 0;
    if (k.KeyW) fz -= 1; if (k.KeyS) fz += 1; if (k.KeyA) fx -= 1; if (k.KeyD) fx += 1;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = fx * cy + fz * sy, wz = -fx * sy + fz * cy;
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx /= len; wz /= len; }
    this.crouch = !!k.KeyC;
    // stamina: ~6 s of sprint, refills more slowly (~10 s) after a short pause; when empty you must
    // recover a little before you can sprint again
    if (this.stamina === undefined) this.stamina = 1;
    const wantSprint = (k.ShiftLeft || k.ShiftRight) && fz < 0 && !this.ads && !this.crouch && this.healT <= 0;
    if (this.stamina <= 0) this.exhausted = true;
    if (this.exhausted && this.stamina > 0.25) this.exhausted = false;
    const sprint = wantSprint && !this.exhausted;
    this.sprinting = !!sprint && this.speedNow > 3;
    if (this.sprinting) { this.stamina = Math.max(0, this.stamina - dt / STAMINA.sprintSecs); this.staminaRest = 0; }
    else {
      this.staminaRest = (this.staminaRest || 0) + dt;
      if (this.staminaRest > STAMINA.delay) this.stamina = Math.min(1, this.stamina + dt / STAMINA.refillSecs);
    }
    this.sprintT = U.clamp(this.sprintT + (this.sprinting ? dt * 6 : -dt * 6), 0, 1);
    let sp = this.crouch ? 2.0 : sprint ? 6.8 : 4.4;
    if (this.ads) sp *= 0.6;
    const accel = this.onGround ? 12 : 2.5, a = Math.min(1, accel * dt);
    this.vel.x += (wx * sp - this.vel.x) * a;
    this.vel.z += (wz * sp - this.vel.z) * a;
    const ox = this.pos.x, oz = this.pos.z;
    let nx = ox + this.vel.x * dt, nz = oz + this.vel.z * dt;
    if (this.onGround && !env.slopeOK(ox, oz, nx, nz, this.pos.y)) {
      if (env.slopeOK(ox, oz, nx, oz, this.pos.y)) nz = oz;
      else if (env.slopeOK(ox, oz, ox, nz, this.pos.y)) nx = ox;
      else { nx = ox; nz = oz; }
    }
    this.pos.x = nx; this.pos.z = nz;
    env.resolve(this.pos, 0.35, this.crouch ? 1.1 : 1.75);
    // never step (or jump) out over the sea: slide along the shore / pier edge instead
    if (env.walkable && !env.walkable(this.pos.x, this.pos.z, this.pos.y)) {
      const tx = this.pos.x, tz = this.pos.z;
      if (env.walkable(tx, oz, this.pos.y)) this.pos.z = oz;
      else if (env.walkable(ox, tz, this.pos.y)) this.pos.x = ox;
      else { this.pos.x = ox; this.pos.z = oz; }
      this.vel.x *= 0.5; this.vel.z *= 0.5;
    }
    this.speedNow = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4);
    // vertical
    // jump is buffered: a quick tap of Space is remembered for 0.2 s
    if (this.jumpQ > 0) {
      this.jumpQ -= dt;
      if (this.onGround) { this.vy = 6.2; this.onGround = false; this.jumpQ = 0; }
    }
    this.vy -= 20 * dt;
    this.pos.y += this.vy * dt;
    const g = env.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g) { this.pos.y = g; this.vy = 0; this.onGround = true; }
    else if (this.onGround && this.vy <= 0 && this.pos.y - g < 0.3) { this.pos.y = g; this.vy = 0; }
    else this.onGround = false;
    const eyeT = this.crouch ? 1.0 : 1.62;
    this.eyeH = U.lerp(this.eyeH, eyeT, Math.min(1, dt * 10));
    if (this.speedNow > 0.5 && this.onGround) this.bobT += dt * this.speedNow * 1.9;
    // footsteps (distance based) + landing thump
    const wasAir = this._air;
    this._air = !this.onGround;
    if (this.onGround && this.speedNow > 1) {
      this.stepDist = (this.stepDist || 0) + this.speedNow * dt;
      const stride = this.sprinting ? 2.3 : this.crouch ? 1.2 : 1.7;
      if (this.stepDist >= stride) {
        this.stepDist = 0;
        const surf = env.surfaceAt ? env.surfaceAt(this.pos.x, this.pos.z, this.pos.y) : 'floor';
        G.Audio.step(surf, this.crouch ? 0.22 : this.sprinting ? 0.8 : 0.5, this.sprinting);
      }
    }
    if (wasAir && this.onGround) G.Audio.step(env.surfaceAt ? env.surfaceAt(this.pos.x, this.pos.z, this.pos.y) : 'floor', 0.9, true);
  };

  // ---------- hunger & thirst ----------
  P.updateSurvival = function (dt) {
    const S = D.SURVIVAL, mul = this.sprinting ? S.sprintMul : 1;
    this.thirst = Math.max(0, this.thirst - (100 / S.thirstSecs) * mul * dt);
    this.hunger = Math.max(0, this.hunger - (100 / S.hungerSecs) * mul * dt);
    let dmg = 0, cause = '';
    if (this.thirst <= 0) { dmg += S.starveDps * dt; cause = 'You died of thirst'; }
    if (this.hunger <= 0) { dmg += S.starveDps * dt; cause = cause || 'You starved to death'; }
    if (dmg > 0 && this.alive) {
      this.hp = Math.max(0, this.hp - dmg);
      if (this.hp <= 0) { this.alive = false; this.ads = false; G.Game.playerDied(cause); }
    }
  };
  // eat / drink an item from the backpack (index), or the most needed one if idx is undefined
  P.consume = function (idx, where) {
    const items = where === 'safe' ? this.kit.safe.items : this.kit.bp.items;
    if (idx === undefined) {
      const want = this.thirst <= this.hunger ? ['water', 'sausage'] : ['sausage', 'water'];
      for (const id of want) { idx = items.findIndex((it) => it.id === id); if (idx >= 0) break; }
      if (idx < 0) { G.UI.toast('No food or water in your backpack'); return false; }
    }
    const it = items[idx], L = it && D.loot[it.id];
    if (!L || (!L.thirst && !L.hunger)) return false;
    items.splice(idx, 1);
    if (L.thirst) { this.thirst = Math.min(100, this.thirst + L.thirst); G.Audio.gulp(); G.UI.toast('Drank water (+' + L.thirst + ' thirst)', 1200); }
    if (L.hunger) { this.hunger = Math.min(100, this.hunger + L.hunger); G.Audio.chew(); G.UI.toast('Ate a tactical sausage (+' + L.hunger + ' hunger)', 1200); }
    return true;
  };

  P.animViewmodel = function (dt, def) {
    const vm = this.vm;
    if (!this.vmModel) return;
    const m = this.vmModel, ud = m.userData;
    const isScope = def && def.sight === 'scope';
    m.visible = !(isScope && this.adsT > 0.85);
    const hip = !def ? [0.24, -0.26, -0.42] : def.pistol ? [0.2, -0.21, -0.42] : [0.19, -0.22, -0.48];
    const adsPos = [0, -ud.sightY, def && def.pistol ? -0.3 : -0.36];
    const t = this.adsT, mv = Math.min(1, this.speedNow / 5) * (1 - t * 0.85);
    let x = U.lerp(hip[0], adsPos[0], t) + Math.cos(this.bobT) * 0.012 * mv;
    let y = U.lerp(hip[1], adsPos[1], t) + Math.abs(Math.sin(this.bobT)) * 0.014 * mv;
    let z = U.lerp(hip[2], adsPos[2], t) + this.kick * 0.05;
    let rx = this.kick * 0.12, rz = 0;
    if (this.reloadT > 0 && def) {
      const p = 1 - this.reloadT / def.reload, s = Math.sin(p * Math.PI);
      rx -= s * 0.7; rz = s * 0.4; y -= s * 0.08;
    }
    y -= this.switchT * 0.6;
    // sprint pose: gun lowered and turned in
    const s = this.sprintT;
    x += s * 0.04; y -= s * 0.08; rx -= s * 0.45;
    let ry = s * 0.6;
    if (this.healT > 0) { const p = 1 - this.healT / D.syringe.time; x = 0.12; y = -0.2 + Math.sin(p * Math.PI) * 0.06; z = -0.35; rx = 0; ry = 0; rz = 0; }
    vm.position.set(x, y, z);
    vm.rotation.set(rx, ry, rz);
  };

  // ---------- weapons ----------
  P.tryFire = function () {
    const c = this.cur();
    if (!c || this.reloadT > 0 || this.switchT > 0 || this.fireCd > 0 || this.healT > 0) return;
    if (this.sprinting || this.sprintT > 0.3) return; // no shooting while running
    if (c.type === 'grenade') {
      if (!this.firedThisPress) { this.firedThisPress = true; this.throwGrenade(); }
      return;
    }
    const w = D.weapons[c.w.id];
    if (!w.auto && this.firedThisPress) return;
    this.firedThisPress = true;
    if (c.w.mag <= 0) {
      G.Audio.click(4200, 0.5);
      this.fireCd = 0.25;
      if ((this.kit.ammo[w.cal] || 0) > 0) G.UI.toast('Empty — press R to reload');
      else G.UI.toast('Out of ' + D.calibers[w.cal].name + ' ammo');
      return;
    }
    c.w.mag--;
    this.fireCd = 60 / w.rpm;
    // spread. Bullets are instant straight lines (no drop). Aiming down sights while standing
    // still is perfectly accurate: the bullet lands exactly on the centre of the dot / reticle.
    const aimed = this.adsT > 0.95, still = this.speedNow < 0.6 && this.onGround;
    const moving = this.speedNow > 1 ? (aimed ? 0.5 : 1.8) : 0;
    const air = this.onGround ? 0 : 3;
    const sp = aimed && still ? 0 : (U.lerp(w.spread, w.adsSpread, this.adsT) + moving + air) * Math.PI / 180;
    const a = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * sp;
    const yaw = this.yaw + Math.cos(a) * rad, pitch = this.pitch + Math.sin(a) * rad;
    const cp = Math.cos(pitch);
    _d.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    _o.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z); // the eye, this frame (not last frame's camera)
    G.Game.playerShot(_o, _d, w);
    // recoil: the view kicks up, then settles back (recoilDebt is recovered in update)
    const rf = aimed ? 0.6 : 1, kickP = w.recoil * 0.011 * rf;
    this.pitch = U.clamp(this.pitch + kickP, -1.5, 1.5);
    this.recoilDebt = (this.recoilDebt || 0) + kickP;
    this.sinceShot = 0;
    this.yaw += (Math.random() - 0.5) * w.recoil * 0.004 * rf;
    this.kick = Math.min(1, this.kick + 0.5 + w.recoil * 0.15);
    G.Audio.shot(w.sound, 1);
    if (this.vmModel && this.vmModel.visible) {
      this.vmModel.updateMatrixWorld(true);
      const mz = this.vmModel.localToWorld(_v.set(0, 0.045, this.vmModel.userData.muzzleZ));
      G.Fx.flash(mz, 0.06);
    }
    if (c.w.mag === 0 && (this.kit.ammo[w.cal] || 0) > 0) G.UI.toast('Press R to reload', 900);
  };

  P.reload = function () {
    const c = this.cur();
    if (!c || c.type !== 'gun' || this.reloadT > 0 || this.healT > 0) return;
    const w = D.weapons[c.w.id];
    if (c.w.mag >= w.mag) return;
    if ((this.kit.ammo[w.cal] || 0) <= 0) { G.UI.toast('No ' + D.calibers[w.cal].name + ' ammo left'); return; }
    this.reloadT = w.reload;
    this.ads = false;
    G.Audio.reloadSounds(w.reload);
    G.Voice.reloading();
  };
  P.finishReload = function () {
    const c = this.cur();
    if (!c || c.type !== 'gun') return;
    const w = D.weapons[c.w.id], need = w.mag - c.w.mag, take = Math.min(need, this.kit.ammo[w.cal] || 0);
    c.w.mag += take;
    this.kit.ammo[w.cal] -= take;
  };

  P.useSyringe = function () {
    const k = this.kit;
    if (!k || !this.alive || this.healT > 0) return;
    if (!k.syringes) { G.UI.toast('No healing syringes'); return; }
    if (this.hp >= 100) { G.UI.toast('Already at full health'); return; }
    this.healT = D.syringe.time;
    this.ads = false; this.reloadT = 0;
    this.buildViewmodel();
    this.switchT = 0;
    G.Audio.tone(400, 0.08, 0.1, 'triangle');
  };
  P.finishHeal = function () {
    const k = this.kit;
    this.healT = 0;
    if (this.alive && k.syringes > 0) {
      k.syringes--;
      this.hp = Math.min(100, this.hp + D.syringe.heal);
      G.UI.toast('+' + D.syringe.heal + ' health', 1000);
      G.Audio.tone(900, 0.12, 0.12, 'sine');
    }
    this.buildViewmodel();
  };

  P.cycle = function () {
    if (this.healT > 0) return;
    const s = this.slots();
    if (s.length < 2) return;
    this.slot = (this.slot + 1) % s.length;
    this.ads = false; this.reloadT = 0;
    this.buildViewmodel();
  };
  P.toggleAds = function () {
    if (!this.curWeaponDef() || !this.alive || this.healT > 0) return;
    this.ads = !this.ads;
    if (this.ads && this.reloadT > 0) this.reloadT = 0; // aiming cancels reload
  };

  P.throwGrenade = function () {
    if (this.kit.grenades <= 0) return;
    this.kit.grenades--;
    this.forward(_d);
    const p = this.camera.position.clone().addScaledVector(_d, 0.5);
    const v = _d.clone().multiplyScalar(17); v.y += 3;
    G.Game.spawnGrenade(p, v);
    this.fireCd = 0.8;
    if (this.kit.grenades <= 0) { this.slot = 0; this.buildViewmodel(); }
  };

  // ---------- damage ----------
  P.hitTest = function (o, d, max) {
    if (!this.alive) return null;
    const x = this.pos.x, y = this.pos.y, z = this.pos.z, c = this.crouch;
    let best = Infinity, zone = null, t;
    t = U.raySphere(o.x, o.y, o.z, d.x, d.y, d.z, x, y + (c ? 1.08 : 1.68), z, 0.16); if (t < best) { best = t; zone = 'head'; }
    t = U.rayCyl(o.x, o.y, o.z, d.x, d.y, d.z, x, z, 0.27, y + (c ? 0.55 : 0.95), y + (c ? 0.95 : 1.55)); if (t < best) { best = t; zone = 'torso'; }
    t = U.rayCyl(o.x, o.y, o.z, d.x, d.y, d.z, x, z, 0.2, y, y + (c ? 0.55 : 0.95)); if (t < best) { best = t; zone = 'legs'; }
    return zone && best <= max ? { t: best, zone } : null;
  };

  P.hit = function (zone, dmg, from, ignoreArmor) {
    if (!this.alive) return;
    const k = this.kit;
    let d = dmg;
    if (zone === 'head') {
      if (!ignoreArmor && k.helmet && k.helmet.hits > 0) { k.helmet.hits--; d = 45; G.UI.toast(k.helmet.hits > 0 ? 'Helmet absorbed a headshot!' : 'Helmet broken!'); G.Audio.tone(1800, 0.08, 0.2, 'triangle'); }
      else d = 999;
    } else if (zone === 'torso') {
      if (!ignoreArmor && k.vest && k.vest.hits > 0) { k.vest.hits--; d *= k.vest.mul; if (k.vest.hits === 0) G.UI.toast('Vest broken!'); }
    } else if (zone === 'legs') d *= 0.6;
    this.hp = Math.max(0, this.hp - d);
    G.UI.damageFlash(Math.min(1, d / 40));
    G.UI.damageDir(from);
    G.Audio.hurt();
    if (this.hp <= 0) {
      this.alive = false;
      this.ads = false;
      G.Game.playerDied(zone === 'head' ? 'Headshot' : 'Killed in action');
    }
  };

  // ---------- backpack ----------
  P.bpFits = function (bp, w, h) {
    const occ = [];
    for (let y = 0; y < bp.h; y++) occ.push(new Array(bp.w).fill(false));
    for (const it of bp.items) for (let y = it.y; y < it.y + it.h; y++) for (let x = it.x; x < it.x + it.w; x++) occ[y][x] = true;
    for (let y = 0; y <= bp.h - h; y++) for (let x = 0; x <= bp.w - w; x++) {
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) if (occ[yy][xx]) { ok = false; break; }
      if (ok) return { x, y };
    }
    return null;
  };
  P.bpAdd = function (id) {
    const L = D.loot[id], bp = this.kit.bp;
    let w = L.w, h = L.h, spot = this.bpFits(bp, w, h);
    if (!spot && w !== h) { [w, h] = [h, w]; spot = this.bpFits(bp, w, h); } // try it turned sideways
    if (!spot) return false;
    bp.items.push({ id, x: spot.x, y: spot.y, w, h });
    return true;
  };
  P.bpValue = function () { return this.kit ? this.kit.bp.items.reduce((s, it) => s + D.loot[it.id].value, 0) : 0; };

  // ---------- interaction ----------
  P.findTarget = function () {
    const game = G.Game;
    const list = game.state === 'raid' ? game.world.pickups : game.state === 'house' ? G.House.interactables : [];
    const cam = this.camera.position, f = this.forward(_d);
    let best = null, bs = -Infinity;
    for (const it of list) {
      _v.subVectors(it.pos, cam);
      const d = _v.length(), reach = it.reach || 2.6;
      if (d > reach) continue;
      const cos = _v.dot(f) / (d || 1);
      if (cos < (d < 1.4 ? 0.55 : 0.88)) continue;
      const score = cos - d * 0.08;
      if (score > bs) { bs = score; best = it; }
    }
    this.target = this.alive ? best : null;
  };
  P.promptText = function () {
    const t = this.target;
    if (!t) return '';
    if (t.label) return t.label;
    if (t.kind === 'loot') { const L = D.loot[t.id]; return `[E] Pick up ${L.name} (${L.value}€)`; }
    if (t.kind === 'ammo') return `[E] Take ${t.n} × ${D.calibers[t.cal].name} rounds`;
    if (t.kind === 'syringe') return '[E] Take healing syringe';
    if (t.kind === 'grenade') return '[E] Take grenade';
    if (t.kind === 'armor') {
      const it = D.item(t.id), slot = it.cat, cur = this.kit[slot];
      return cur ? `[E] Swap your ${D.item(cur.id).name} (${cur.hits}/${cur.max}) for ${it.name} (${t.hits}/${it.hits})` : `[E] Wear ${it.name} (${t.hits}/${it.hits})`;
    }
    if (t.kind === 'weapon') {
      const name = D.weapons[t.id].name;
      if (this.kit.weapons.length < 3) return `[E] Take ${name}`;
      const c = this.cur();
      const swap = c && c.type === 'gun' ? c.w : this.kit.weapons[0];
      return `[E] Swap ${D.weapons[swap.id].name} for ${name}`;
    }
    return '';
  };
  P.interact = function () {
    const t = this.target, game = G.Game;
    if (!t || !this.alive) return;
    if (game.state === 'house') { t.action(); return; }
    const w = game.world;
    if (t.kind === 'loot') {
      if (this.bpAdd(t.id)) { w.removePickup(t); G.Audio.tone(900, 0.05, 0.12, 'triangle'); G.UI.toast('+ ' + D.loot[t.id].name, 900); }
      else G.UI.toast('No room in the backpack! (Tab: drag items to make room)');
    } else if (t.kind === 'ammo') {
      this.kit.ammo[t.cal] = (this.kit.ammo[t.cal] || 0) + t.n;
      w.removePickup(t); G.Audio.tone(700, 0.05, 0.12, 'triangle');
      G.UI.toast('+ ' + t.n + ' ' + D.calibers[t.cal].name, 900);
    } else if (t.kind === 'grenade') {
      const hadNone = !this.kit.grenades;
      this.kit.grenades++;
      w.removePickup(t); G.Audio.click(1800, 0.4);
      G.UI.toast('+ Grenade (Q to select)', 1200);
      if (hadNone) G.UI.reticleDirty = true;
    } else if (t.kind === 'armor') {
      const it = D.item(t.id), slot = it.cat, k = this.kit, old = k[slot];
      k[slot] = slot === 'vest' ? { id: t.id, hits: t.hits, max: it.hits, mul: it.mul } : { id: t.id, hits: t.hits, max: it.hits };
      w.removePickup(t);
      if (old) w.addPickup({ kind: 'armor', id: old.id, hits: old.hits }, this.pos.x, this.pos.y, this.pos.z, this.yaw); // drop what you wore
      G.Audio.click(900, 0.5); G.Audio.click(600, 0.4, 0.12);
      G.UI.toast('Wearing ' + it.name, 1200);
    } else if (t.kind === 'syringe') {
      this.kit.syringes++;
      w.removePickup(t); G.Audio.tone(700, 0.05, 0.12, 'triangle');
      G.UI.toast('+ Healing syringe (H to use)', 1200);
    } else if (t.kind === 'weapon') {
      const k = this.kit;
      if (k.weapons.length < 3) {
        k.weapons.push({ id: t.id, mag: t.mag });
        w.removePickup(t);
        this.slot = k.weapons.length - 1;
      } else {
        const c = this.cur();
        const idx = c && c.type === 'gun' ? k.weapons.indexOf(c.w) : 0;
        const old = k.weapons[idx];
        k.weapons[idx] = { id: t.id, mag: t.mag };
        w.removePickup(t);
        w.addPickup({ kind: 'weapon', id: old.id, mag: old.mag }, this.pos.x, this.pos.y, this.pos.z, this.yaw);
        this.slot = idx;
      }
      this.ads = false; this.reloadT = 0;
      this.buildViewmodel();
      G.Audio.tone(500, 0.08, 0.15, 'triangle');
    }
  };
  // move an item between the backpack and the safe container (from = 'bp' | 'safe')
  P.moveItem = function (from, idx) {
    const k = this.kit, src = from === 'bp' ? k.bp : k.safe, dst = from === 'bp' ? k.safe : k.bp, it = src.items[idx];
    if (!it) return false;
    let w = it.w, h = it.h, spot = G.Prof.gridFit(dst, w, h);
    if (!spot && w !== h) { [w, h] = [h, w]; spot = G.Prof.gridFit(dst, w, h); }
    if (!spot) { G.UI.toast(from === 'bp' ? 'No room in the safe container (2x2) - drag items to make room' : 'No room in the backpack - drag items to make room'); return false; }
    src.items.splice(idx, 1);
    dst.items.push({ id: it.id, x: spot.x, y: spot.y, w, h });
    G.Audio.click(1300, 0.35);
    return true;
  };
  P.dropItem = function (idx, where) {
    const k = this.kit, grid = where === 'safe' ? k.safe : k.bp, it = grid.items[idx];
    if (!it) return;
    grid.items.splice(idx, 1);
    this.forward(_d);
    const x = this.pos.x + _d.x * 0.9, z = this.pos.z + _d.z * 0.9;
    G.Game.world.addPickup({ kind: 'loot', id: it.id }, x, G.Game.world.groundAt(x, z, this.pos.y + 0.5), z, Math.random() * 6);
  };
})();
