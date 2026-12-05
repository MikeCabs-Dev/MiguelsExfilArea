'use strict';
// Game state machine, main loop, input, raid flow (deploy / extract / death), grenades.
(function () {
  const U = G.U, D = G.DATA, UI = G.UI, P = G.Player;
  const _v = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();

  // ---------- input ----------
  const Input = G.Input = {
    keys: {}, mouse: false,
    init(canvas) {
      addEventListener('keydown', (e) => {
        if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
        this.keys[e.code] = true;
        if (!e.repeat) Game.onKey(e.code);
      });
      addEventListener('keyup', (e) => { this.keys[e.code] = false; });
      addEventListener('blur', () => { this.keys = {}; this.mouse = false; });
      addEventListener('mousedown', (e) => {
        if (!Game.locked()) return;
        if (e.button === 0) { this.mouse = true; P.firedThisPress = false; }
        if (e.button === 2 && Game.state === 'raid') P.toggleAds();
      });
      addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse = false; });
      addEventListener('mousemove', (e) => { if (Game.locked()) P.look(e.movementX, e.movementY); });
      addEventListener('contextmenu', (e) => e.preventDefault());
      document.addEventListener('pointerlockchange', () => Game.onLockChange());
      canvas.addEventListener('click', () => { if ((Game.state === 'raid' || Game.state === 'house') && !Game.uiOpen && !Game.overlay) Game.lock(); });
    },
  };

  const Game = G.Game = {
    state: 'menu', paused: false, uiOpen: false, overlay: false,
    world: null, scene: null, enemies: [], grenades: [], time: 0, raidTime: 0, extractT: 0,

    init() {
      const c = document.getElementById('game');
      const r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: 'high-performance' });
      // render a bit above screen resolution (supersampling) for a crisper image, capped for speed
      r.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1) * 1.3, 2));
      U.maxAniso = Math.min(16, r.capabilities.getMaxAnisotropy()); // sharp textures at grazing angles
      r.setSize(innerWidth, innerHeight);
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 1500);
      this.camera.rotation.order = 'YXZ';
      P.initViewmodel(this.camera);
      Input.init(c);
      UI.init();
      addEventListener('resize', () => {
        r.setSize(innerWidth, innerHeight);
        this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
        UI.resize();
      });
      this.clock = new THREE.Clock();
      this.showMenu();
      // splash -> intro cut-scene -> menu (browsers only allow sound after a click)
      UI.show('menu', false);
      this.state = 'splash';
      const sp = document.getElementById('splash');
      sp.classList.remove('hidden');
      sp.addEventListener('click', () => {
        sp.classList.add('hidden');
        this.state = 'intro';
        G.Intro.start(this.renderer, () => { this.state = 'menu'; UI.show('menu', true); });
      });
      document.getElementById('intro').addEventListener('click', () => G.Intro.skip());
      // frame-rate limit (Settings: 30 / 60 / 90). Frames are spaced on a fixed schedule so the average
      // rate matches the setting even when the screen refreshes at a different rate.
      let next = 0;
      const loop = (now) => {
        requestAnimationFrame(loop);
        const step = 1000 / (G.Settings.fps || 60);
        if (now < next - 1) return;
        next = now - next > step * 2 ? now + step : next + step;
        this.frame();
      };
      requestAnimationFrame(loop);
    },

    locked() { return document.pointerLockElement === this.renderer.domElement; },
    lock() {
      const c = this.renderer.domElement;
      try {
        const pr = c.requestPointerLock();
        if (pr && pr.catch) pr.catch(() => {});
      } catch (e) { /* ignore */ }
      clearTimeout(this._lockT);
      this._lockT = setTimeout(() => {
        if (!this.locked() && (this.state === 'raid' || this.state === 'house') && !this.uiOpen && !this.overlay) this.pause();
      }, 600);
    },
    onLockChange() {
      if (this.locked()) { this.paused = false; UI.show('pause', false); return; }
      Input.mouse = false;
      if ((this.state === 'raid' || this.state === 'house') && !this.uiOpen && !this.overlay) this.pause();
    },
    pause(title, text) {
      this.paused = true;
      UI.showPause(title || 'Paused', text);
      if (!text) UI.pauseText();
    },
    resume() {
      UI.show('pause', false);
      UI.show('howto', false);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // so Space never "clicks" a menu button
      G.Audio.init();
      this.paused = false;
      this.lock();
    },
    openUI() { this.uiOpen = true; Input.mouse = false; if (this.locked()) document.exitPointerLock(); },
    closeUI() { this.uiOpen = false; this.lock(); },

    onKey(code) {
      if (this.state === 'intro') { if (code === 'Space' || code === 'Escape' || code === 'Enter') G.Intro.skip(); return; }
      if (code === 'Escape') {
        if (!document.getElementById('terminal').classList.contains('hidden')) UI.closeTerminal();
        else if (!document.getElementById('inventory').classList.contains('hidden')) UI.closeInventory();
        return;
      }
      if (code === 'Tab' && this.state === 'raid' && P.alive && !this.overlay) {
        if (!document.getElementById('inventory').classList.contains('hidden')) UI.closeInventory();
        else if (this.locked()) UI.openInventory();
        return;
      }
      if (!this.locked() || this.uiOpen) return;
      if (code === 'KeyE') P.interact();
      if (code === 'Space') P.jumpQ = 0.2;
      if (this.state !== 'raid') return;
      if (code === 'KeyR') P.reload();
      if (code === 'KeyQ') P.cycle();
      if (code === 'KeyH') P.useSyringe();
      if (code === 'KeyF' && P.alive) P.consume();
    },

    // ---------- scenes ----------
    setScene(scene) {
      if (this.camera.parent) this.camera.parent.remove(this.camera);
      this.scene = scene;
      scene.add(this.camera);
    },
    disposeWorld() {
      if (!this.world) return;
      for (const g of this.grenades) if (g.mesh.parent) g.mesh.parent.remove(g.mesh);
      this.grenades = [];
      this.enemies = [];
      G.Fx.clear();
      this.world.dispose();
      this.world = null;
    },

    showMenu() {
      this.state = 'menu';
      this.paused = false; this.uiOpen = false; this.overlay = false;
      if (this.locked()) document.exitPointerLock();
      ['pause', 'terminal', 'inventory', 'result', 'howto', 'credits', 'loading'].forEach((id) => UI.show(id, false));
      UI.show('menu', true);
      UI.setMode('menu');
      UI.refreshMenu();
      this.disposeWorld();
      this.world = new G.World((Math.random() * 1e9) | 0, { menu: true });
      this.setScene(this.world.scene);
      P.armed = false; P.buildViewmodel();
      this.camera.fov = 70; this.camera.updateProjectionMatrix();
    },

    newGame() {
      G.Prof.p = G.Save.fresh();
      UI.show('menu', false);
      this.enterHouse(false);
      UI.toast('New game. You have a handgun and 150€. Save at the terminal!', 3500);
    },
    continueGame() {
      const s = G.Save.load();
      if (!s) { UI.toast('No saved game found'); return; }
      G.Prof.p = s;
      UI.show('menu', false);
      this.enterHouse(false);
    },
    saveGame() {
      if (this.state !== 'house') { UI.toast('You can only save in the safe-house'); return; }
      if (G.Save.save(G.Prof.p)) UI.toast('Game saved'); else UI.toast('Could not save (browser storage blocked?)');
    },

    enterHouse(fromGesture) {
      this.disposeWorld();
      UI.clearDamageDirs();
      G.House.build();
      G.House.drawTV();
      G.House.updateRack();
      G.House.refreshAvatar();
      G.House.updateTrophies();
      // GPU farm pays out after every raid
      if (this.pendingPayout) {
        this.pendingPayout = false;
        const n = G.Prof.p.gpuRack || 0, pay = n * D.GPU_RACK.perRaid;
        if (pay > 0) { G.Prof.p.money += pay; setTimeout(() => UI.toast('GPU farm earned ' + pay + '€ (' + n + ' GPU' + (n > 1 ? 's' : '') + ')', 3000), 400); }
      }
      this.setScene(G.House.scene);
      this.state = 'house';
      this.overlay = false; this.uiOpen = false;
      P.reset(G.House, 0, -0.5, 0, false);
      UI.setMode('house');
      if (fromGesture) this.lock();
      else this.pause('Safe-house', 'Click to enter your safe-house.');
    },

    tryDeploy() {
      const lo = G.Prof.p.loadout;
      if (!lo.weapons.length && !this.confirmNoGun) {
        this.confirmNoGun = true;
        UI.toast('You have no weapon equipped! Press E again to go anyway.', 3000);
        setTimeout(() => { this.confirmNoGun = false; }, 3000);
        return;
      }
      this.confirmNoGun = false;
      this.startRaid();
    },

    startRaid() {
      this.overlay = true;
      if (this.locked()) document.exitPointerLock();
      UI.show('loading', true);
      setTimeout(() => {
        this.disposeWorld();
        const seed = (Math.random() * 1e9) | 0;
        const weather = this.forceWeather || U.pick(Math.random, ['sunny', 'rainy', 'foggy']);
        const w = this.world = new G.World(seed, { weather });
        this.setScene(w.scene);
        G.Fx.init(w.scene);
        const er = U.rng(seed ^ 0x5bd1e995);
        this.enemies = w.enemySpawns.map((s) => new G.Enemy(this, s, er));
        const yaw = Math.atan2(w.spawn.x, w.spawn.z); // face the map centre
        P.reset(w, w.spawn.x, w.spawn.z, yaw, true);
        P.setKit(G.Prof.p.loadout);
        G.Prof.p.stats.raids++;
        this.raidTime = 0; this.extractT = 0;
        this.state = 'raid';
        UI.show('loading', false);
        UI.setMode('raid');
        this.overlay = false;
        const WTXT = { sunny: 'Weather: clear.', rainy: 'Weather: heavy rain. It is dark out there.', foggy: 'Weather: thick fog. You won\'t see far (neither will they).' };
        this.pause('Raid ready', `${WTXT[weather]} ${w.exits.length} exits on this map (green marks on the compass). Find loot and extract!`);
      }, 60);
    },

    // ---------- combat ----------
    playerShot(o, d, w) {
      const world = this.world;
      const range = 400;
      const tw = world.raycast(o, d, range, 'bullet');
      let best = null;
      for (const e of this.enemies) {
        const h = e.hitTest(o, d, Math.min(tw, range));
        if (h && (!best || h.t < best.t)) best = { e, t: h.t, zone: h.zone };
      }
      const end = new THREE.Vector3();
      if (best) {
        end.copy(o).addScaledVector(d, best.t);
        this.damageEnemy(best.e, best.zone, w);
        G.Fx.blood(end, d, best.zone === 'head');
      } else {
        const t = tw === Infinity ? range : tw;
        end.copy(o).addScaledVector(d, t);
        if (tw !== Infinity) G.Fx.puff(end, 0x9a8c78, 0.09);
      }
      if (P.vmModel && P.vmModel.visible) {
        const mz = P.vmModel.localToWorld(_v.set(0, 0.045, P.vmModel.userData.muzzleZ));
        G.Fx.tracer(mz, end, 0xfff0b0);
      }
      this.noise(P.pos, 75);
    },

    damageEnemy(e, zone, w, flatDmg) {
      if (!e.alive) return;
      let d = flatDmg !== undefined ? flatDmg : w.dmg, kill = false;
      if (flatDmg === undefined) {
        if (w.ignoreArmor) kill = true;
        else if (zone === 'head') { if (e.helmetHits > 0) { e.helmetHits--; d = 45; } else kill = true; }
        else if (zone === 'torso') { if (e.vestHits > 0) { e.vestHits--; d *= 0.5; } }
        else d *= 0.6;
      }
      if (kill) d = e.boss ? (w && w.ignoreArmor ? 200 : 150) : 9999; // the boss can't be one-shot
      e.hp -= d;
      G.Audio.hitThud(zone === 'head');
      if (e.hp <= 0) this.killEnemy(e, zone);
      else e.onHit(P.pos);
    },

    killEnemy(e, zone) {
      e.die();
      G.Prof.p.stats.kills++;
      UI.killfeed((e.boss ? 'BOSS down' : 'Enemy down') + (zone === 'head' ? ' (headshot)' : ''));
      if (e.boss) {
        UI.toast('You killed the boss!', 2500);
        this.world.addPickup({ kind: 'loot', id: 'gold' }, e.pos.x + 0.8, e.pos.y, e.pos.z + 0.8, 0);
        this.world.addPickup({ kind: 'syringe' }, e.pos.x - 0.8, e.pos.y, e.pos.z + 0.6, 0);
        this.world.addPickup({ kind: 'ammo', cal: '762', n: 60 }, e.pos.x, e.pos.y, e.pos.z + 1.2, 0);
      }
      G.Voice.kill();
      const w = this.world, r = Math.random;
      const def = D.weapons[e.weapon];
      w.addPickup({ kind: 'weapon', id: e.weapon, mag: 4 + Math.floor(r() * (def.mag - 4)) }, e.pos.x + 0.6, e.pos.y, e.pos.z, r() * 6);
      w.addPickup({ kind: 'ammo', cal: def.cal, n: 10 + Math.floor(r() * 25) }, e.pos.x - 0.5, e.pos.y, e.pos.z + 0.4, r() * 6);
      if (r() < 0.45) w.addPickup({ kind: 'loot', id: D.lootPick(r) }, e.pos.x, e.pos.y, e.pos.z - 0.6, r() * 6);
      if (r() < 0.2) w.addPickup({ kind: 'syringe' }, e.pos.x + 0.4, e.pos.y, e.pos.z - 0.7, r() * 6);
      this.noise(e.pos, 25);
    },

    noise(pos, radius) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z;
        if (dx * dx + dz * dz < radius * radius) e.hear(P.pos);
      }
    },

    spawnGrenade(p, v) {
      const mesh = G.Models.gun('grenade');
      mesh.scale.setScalar(1.6);
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.grenades.push({ mesh, pos: mesh.position, vel: v, t: 3 });
    },
    updateGrenades(dt) {
      const w = this.world;
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.vel.y -= 18 * dt;
        const sp = g.vel.length();
        if (sp > 0.01) {
          _d.copy(g.vel).divideScalar(sp);
          const step = sp * dt, hit = w.raycast(g.pos, _d, step + 0.08, 'bullet');
          if (hit !== Infinity && hit < step + 0.08) {
            // bounce off obstacle (approximate: reverse horizontal velocity)
            g.vel.x *= -0.35; g.vel.z *= -0.35; g.vel.y *= 0.5;
          } else g.pos.addScaledVector(g.vel, dt);
        }
        const gr = w.groundAt(g.pos.x, g.pos.z, g.pos.y + 0.3);
        if (g.pos.y < gr + 0.05) { g.pos.y = gr + 0.05; g.vel.y = Math.abs(g.vel.y) * 0.3; g.vel.x *= 0.6; g.vel.z *= 0.6; }
        g.mesh.rotation.x += dt * 8;
        g.t -= dt;
        if (g.t <= 0) { this.explode(g.pos.clone()); this.scene.remove(g.mesh); this.grenades.splice(i, 1); }
      }
    },
    explode(p) {
      const R = 7, w = this.world;
      G.Fx.explosion(p);
      const dist = p.distanceTo(P.pos);
      G.Audio.boom(U.clamp(1 - dist / 200, 0.1, 1), G.Audio.spatial(p.x, p.z));
      _o.copy(p); _o.y += 0.4;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v.set(e.pos.x, e.pos.y + 1.1, e.pos.z);
        const d = _v.distanceTo(_o);
        if (d > R || w.blocked(_o, _v, 'bullet')) continue;
        let dmg = 150 * (1 - d / R);
        if (e.vestHits > 0) dmg *= 0.7;
        this.damageEnemy(e, 'torso', null, dmg);
      }
      if (P.alive) {
        _v.set(P.pos.x, P.pos.y + 1.1, P.pos.z);
        const d = _v.distanceTo(_o);
        if (d < R && !w.blocked(_o, _v, 'bullet')) {
          let dmg = 150 * (1 - d / R);
          if (P.kit.vest && P.kit.vest.hits > 0) dmg *= 0.7;
          P.hit('blast', dmg, p, true);
        }
      }
      this.noise(p, 90);
    },

    // ---------- extraction / death ----------
    checkExtraction(dt) {
      let near = null;
      for (const e of this.world.exits) {
        const ob = e.ob;
        const dx = Math.max(ob.mn[0] - P.pos.x, 0, P.pos.x - ob.mx[0]);
        const dz = Math.max(ob.mn[2] - P.pos.z, 0, P.pos.z - ob.mx[2]);
        if (Math.hypot(dx, dz) <= 1.0 && P.pos.y < ob.mx[1] + 0.5) { near = e; break; }
      }
      if (near && P.alive) {
        this.extractT += dt;
        if (this.extractT >= 5) this.extract(near);
      } else this.extractT = 0;
    },

    extract(exit) {
      const p = G.Prof.p, k = P.kit;
      this.overlay = true;
      if (this.locked()) document.exitPointerLock();
      p.loadout.weapons = k.weapons.map((w) => w.id).slice(0, 3);
      // put loaded magazines back into the ammo pool
      for (const w of k.weapons) { const c = D.weapons[w.id].cal; k.ammo[c] = (k.ammo[c] || 0) + w.mag; }
      p.loadout.ammo = {};
      for (const c in k.ammo) if (k.ammo[c] > 0) p.loadout.ammo[c] = k.ammo[c];
      p.loadout.grenades = k.grenades;
      p.loadout.syringes = k.syringes;
      // armour you wear out goes home with you (repaired in the safe-house)
      p.loadout.helmet = k.helmet ? k.helmet.id : null;
      p.loadout.vest = k.vest ? k.vest.id : null;
      let value = 0;
      const counts = {};
      for (const it of k.bp.items) { G.Prof.add(it.id, 1); value += D.loot[it.id].value; counts[it.id] = (counts[it.id] || 0) + 1; }
      p.stats.extracts++; p.stats.earned += value;
      this.pendingPayout = true;
      // food/water came home in the backpack (now in storage): re-pack the same amounts for next time
      const want = p.loadout.food || {};
      p.loadout.food = {};
      for (const id in want) G.Prof.moveFood(id, want[id]);
      const list = Object.keys(counts).map((id) => `${counts[id]} × ${D.loot[id].name}`).join('<br>') || 'No loot this time.';
      this.state = 'result';
      UI.setMode('none');
      G.Audio.tone(660, 0.15, 0.2, 'triangle'); setTimeout(() => G.Audio.tone(990, 0.25, 0.2, 'triangle'), 150);
      UI.showResult('EXTRACTED — EXIT ' + exit.name,
        `<p>Raid time: ${Math.floor(this.raidTime / 60)}m ${Math.floor(this.raidTime % 60)}s</p><p><b>Loot brought home (${value}€):</b><br>${list}</p>
         <p>Your loot is now in storage. Sell it at the terminal, and remember to save the game.</p>`);
    },

    playerDied(cause) {
      const p = G.Prof.p;
      p.loadout = G.Save.emptyLoadout();
      p.stats.deaths++;
      this.pendingPayout = true;
      let gift = '';
      const hasGun = Object.keys(p.stash).some((id) => D.weapons[id]);
      if (!hasGun && p.money < D.weapons.handgun.price) {
        p.loadout.weapons = ['handgun']; p.loadout.ammo = { '9mm': 36 };
        gift = '<p>You were broke, so a friend left you a handgun and 36 rounds.</p>';
      }
      setTimeout(() => {
        this.overlay = true;
        if (this.locked()) document.exitPointerLock();
        this.state = 'result';
        UI.setMode('none');
        UI.showResult('YOU DIED', `<p>${cause}.</p><p>Everything you brought into the raid is lost.</p>${gift}`);
      }, 1600);
    },

    quitToMenu() {
      if (this.state === 'raid' && P.alive) {
        if (!confirm('Abandon the raid? You will lose everything you brought in.')) return;
        const p = G.Prof.p;
        p.loadout = G.Save.emptyLoadout(); p.stats.deaths++;
      } else if (this.state === 'house') {
        if (!confirm('Quit to the main menu? Unsaved progress will be lost.')) return;
      }
      this.showMenu();
    },

    // ---------- loop ----------
    frame() {
      const raw = this.clock.getDelta(), dt = Math.min(raw, 0.05);
      this.time += dt;
      if (this.state === 'intro') {
        G.Intro.update(Math.min(raw, 0.25)); // real time, so the music and voice stay in sync
        if (this.state === 'intro') { G.Intro.render(this.renderer); return; }
      }
      if (this.state === 'menu' || this.state === 'splash') {
        const a = this.time * 0.05, cam = this.camera, w = this.world;
        cam.position.set(Math.cos(a) * 110, 0, Math.sin(a) * 110);
        cam.position.y = w.heightAt(cam.position.x, cam.position.z) + 18;
        cam.rotation.set(-0.12, Math.atan2(cam.position.x, cam.position.z), 0);
        w.update(dt, this.time, null);
      } else if (this.state === 'house' && !this.paused) {
        P.update(dt);
        UI.updateHouse();
        G.House.tick(dt, this.time);
        G.House.updateMirror(this.renderer, this.camera);
      } else if (this.state === 'raid' && !this.paused) {
        this.raidTime += dt;
        P.update(dt);
        for (const e of this.enemies) e.update(dt, P);
        this.updateGrenades(dt);
        this.checkExtraction(dt);
        this.world.update(dt, this.time, P.pos);
        G.Fx.update(dt);
        UI.updateDamageDirs(dt);
        UI.updateHud(this);
      }
      if (this.scene) this.renderer.render(this.scene, this.camera);
    },
  };

  window.addEventListener('DOMContentLoaded', () => {
    if (!window.THREE) {
      document.body.innerHTML = '<p style="color:#fff;padding:20px;font-family:sans-serif">Could not load the 3D engine (js/vendor/three.min.js). Make sure you unzipped the whole game folder and opened "Miguel\'s game.html" from inside it.</p>';
      return;
    }
    Game.init();
  });
})();
