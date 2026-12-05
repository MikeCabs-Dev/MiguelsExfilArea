'use strict';
// Enemy bots: patrol, spot the player (view cone + line of sight), shoot with deliberately poor aim.
(function () {
  const U = G.U, D = G.DATA;
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();

  // Aim tuning (degrees). Raise to make enemies worse shots.
  const AIM = { base: 2.4, perMeter: 0.035, moving: 1.6, perBurstShot: 0.8 };
  const DMG = { ak: 34, mp5: 20, handgun: 24 };
  // Boss: guards the GPU tent in the military base (only spawns when a GPU does)
  const BOSS = { hp: 350, helmetHits: 3, vestHits: 12, scale: 1.12, aimMul: 0.6, dmg: 40 };
  // Chase tuning (metres / seconds). Bots give up when you get far away or stay out of sight.
  const CHASE = {
    spotRange: 75,     // how far they can first notice you
    combatRange: 90,   // once fighting, they lose you beyond this
    lostTime: 2.5,     // out of sight this long -> stop shooting, decide what to do
    giveUpDist: 70,    // if you're further than this when they lose you, they go home
    searchTime: 8,     // how long they look around where they last saw you
    leash: 60,         // never chase further than this from their post
  };

  class Enemy {
    constructor(game, s, r) {
      this.game = game;
      this.r = r;
      const w = game.world, x = s.x, z = s.z;
      this.guard = !!s.guard; // tower lookouts stay on their platform
      this.boss = !!s.boss;
      this.sc = this.boss ? BOSS.scale : 1; // size (hitboxes scale with it)
      // regular bots carry a handgun or an MP5; only the boss has an AK
      this.weapon = this.boss ? 'ak' : r() < 0.5 ? 'mp5' : 'handgun';
      this.helmetHits = this.boss ? BOSS.helmetHits : r() < 0.3 ? 1 : 0;
      this.vestHits = this.boss ? BOSS.vestHits : r() < 0.35 ? 3 : 0;
      this.mesh = G.Models.soldier(this.weapon, this.helmetHits > 0, this.vestHits > 0, this.boss);
      if (this.boss) this.mesh.scale.setScalar(this.sc);
      this.pos = new THREE.Vector3(x, s.y !== undefined ? s.y : w.heightAt(x, z), z);
      this.home = this.pos.clone();
      this.origin = this.pos.clone();            // where it returns to after giving up
      this.roam = s.roam || (this.guard ? 1.2 : 22); // patrol radius (indoor bots stay inside)
      this.yaw = r() * Math.PI * 2;
      this.hp = this.boss ? BOSS.hp : 100;
      this.alive = true;
      this.state = 'patrol';
      this.wp = null; this.wait = U.rr(r, 0, 3);
      this.lastSeen = new THREE.Vector3(); this.lostT = 0;
      this.react = 0; this.shotT = 0; this.burst = 0; this.burstLen = 3;
      this.percT = r() * 0.25; this.canSee = false;
      this.walkPh = 0; this.deadT = 0; this.strafe = 0; this.strafeT = 0; this.searchT = 0;
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.y = this.yaw;
      game.world.scene.add(this.mesh);
    }

    eye(out) { return out.set(this.pos.x, this.pos.y + 1.62, this.pos.z); }

    // returns {t, zone} or null
    hitTest(o, d, max) {
      if (!this.alive) return null;
      // hitboxes follow the drawn model (on slopes it's lowered so no foot floats)
      const x = this.pos.x, y = this.mesh.position.y, z = this.pos.z;
      // quick reject: distance from ray to body axis
      const px = x - o.x, py = y + 1 - o.y, pz = z - o.z, tc = px * d.x + py * d.y + pz * d.z;
      if (tc < 0 || tc > max + 2) return null;
      const cx = px - d.x * tc, cy = py - d.y * tc, cz = pz - d.z * tc;
      if (cx * cx + cy * cy + cz * cz > 2.2) return null;
      let best = Infinity, zone = null, t;
      const k = this.sc;
      t = U.raySphere(o.x, o.y, o.z, d.x, d.y, d.z, x, y + 1.68 * k, z, 0.16 * k); if (t < best) { best = t; zone = 'head'; }
      t = U.rayCyl(o.x, o.y, o.z, d.x, d.y, d.z, x, z, 0.27 * k, y + 0.95 * k, y + 1.55 * k); if (t < best) { best = t; zone = 'torso'; }
      t = U.rayCyl(o.x, o.y, o.z, d.x, d.y, d.z, x, z, 0.2 * k, y, y + 0.95 * k); if (t < best) { best = t; zone = 'legs'; }
      return zone && best <= max ? { t: best, zone } : null;
    }

    leashOK(p) { return Math.hypot(p.x - this.origin.x, p.z - this.origin.z) < CHASE.leash; }
    hear(p) {
      if (!this.alive || this.state === 'combat') return;
      if (!this.leashOK(p)) { this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); return; } // too far: just look
      this.state = 'search';
      this.wp = p.clone();
      this.searchT = CHASE.searchTime;
    }
    onHit(from) {
      this.lastSeen.copy(from);
      if (this.state !== 'combat') { this.state = 'search'; this.wp = this.leashOK(from) ? from.clone() : null; this.searchT = CHASE.searchTime; }
      // flinch: face the shooter immediately
      this.yaw = Math.atan2(from.x - this.pos.x, from.z - this.pos.z);
    }

    die() {
      this.alive = false;
      this.deadT = 0;
    }

    checkSee(pl, dist) {
      const vis = this.game.world.wx ? this.game.world.wx.sightMul : 1; // fog / rain shorten their eyesight too
      if (!pl.alive || dist > (this.state === 'combat' ? CHASE.combatRange : CHASE.spotRange) * vis) return false;
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const dot = (dx * fx + dz * fz) / (dist || 1);
      if (this.state !== 'combat' && dist > 7 && dot < Math.cos(70 * Math.PI / 180)) return false;
      // crouching far away makes you much harder to notice
      if (pl.crouch && dist > 55 && this.state !== 'combat') return false;
      const w = this.game.world;
      this.eye(_o);
      _t.set(pl.pos.x, pl.pos.y + pl.eyeH, pl.pos.z);
      if (!w.blocked(_o, _t, 'sight')) return true;
      _t.y = pl.pos.y + pl.eyeH * 0.6;
      return !w.blocked(_o, _t, 'sight');
    }

    moveToward(tx, tz, speed, dt, face) {
      const w = this.game.world;
      const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.05) return true;
      const step = Math.min(d, speed * dt);
      const nx = this.pos.x + dx / d * step, nz = this.pos.z + dz / d * step;
      if (!w.slopeOK(this.pos.x, this.pos.z, nx, nz, this.pos.y)) { this.wp = null; return true; }
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x = nx; this.pos.z = nz;
      w.resolve(this.pos, 0.4, 1.8);
      if (!w.walkable(this.pos.x, this.pos.z, this.pos.y)) { this.pos.x = ox; this.pos.z = oz; this.wp = null; return true; }
      this.pos.y = w.groundAt(this.pos.x, this.pos.z, this.pos.y);
      if (face) this.turnTo(Math.atan2(dx, dz), dt, 6);
      this.moved = Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt;
      if (this.moved < speed * 0.3) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 1) { this.wp = null; this.stuck = 0; return true; } }
      else this.stuck = 0;
      return d < 0.6;
    }
    turnTo(target, dt, rate) {
      const diff = U.wrapAngle(target - this.yaw);
      this.yaw += U.clamp(diff, -rate * dt, rate * dt);
    }

    update(dt, pl) {
      if (!this.alive) {
        if (this.deadT < 1) {
          this.deadT += dt;
          const k = Math.min(1, this.deadT / 0.5);
          this.mesh.rotation.x = -k * Math.PI / 2 * 0.98;
          this.mesh.position.y = this.pos.y + 0.1 * k;
        }
        return;
      }
      const r = this.r;
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      this.moved = 0;
      // AI culling: far-away bots idle
      if (dist > 170) return;

      this.percT -= dt;
      if (this.percT <= 0) {
        this.percT = 0.2 + r() * 0.05;
        const saw = this.canSee;
        this.canSee = this.checkSee(pl, dist);
        if (this.canSee && !saw && this.state !== 'combat') {
          this.react = U.rr(r, 0.6, 1.2) * (dist > 40 ? 1.3 : 1);
        }
      }
      // while walking home they only re-engage if you come close again
      if (this.canSee && !(this.state === 'return' && dist > 45)) {
        this.state = 'combat';
        this.lastSeen.copy(pl.pos);
        this.lostT = 0;
      }

      if (this.state === 'return') {
        if (this.moveToward(this.origin.x, this.origin.z, 2.2, dt, true) || Math.hypot(this.pos.x - this.origin.x, this.pos.z - this.origin.z) < 1) {
          this.state = 'patrol'; this.home.copy(this.origin); this.wp = null; this.wait = U.rr(r, 1, 3);
        }
      } else if (this.state === 'patrol') {
        if (!this.wp) {
          this.wait -= dt;
          if (this.wait <= 0) {
            const a = r() * Math.PI * 2, d = U.rr(r, Math.min(5, this.roam * 0.3), this.roam), B = G.World.IN;
            this.wp = new THREE.Vector3(U.clamp(this.home.x + Math.cos(a) * d, -B, B), 0, U.clamp(this.home.z + Math.sin(a) * d, -B, B));
          }
        } else if (this.moveToward(this.wp.x, this.wp.z, 1.5, dt, true)) {
          this.wp = null; this.wait = U.rr(r, 1.5, 5);
        }
      } else if (this.state === 'search') {
        this.searchT -= dt;
        if (this.guard && this.wp) { this.turnTo(Math.atan2(this.wp.x - this.pos.x, this.wp.z - this.pos.z), dt, 3); this.wp = null; }
        if (this.wp && this.moveToward(this.wp.x, this.wp.z, 3.2, dt, true)) this.wp = null;
        if (!this.wp) this.turnTo(this.yaw + 1, dt, 1.2); // look around
        if (this.searchT <= 0) { this.state = 'return'; this.wp = null; } // lost interest: go home
      } else if (this.state === 'combat') {
        if (!this.canSee) {
          this.lostT += dt;
          if (this.lostT > CHASE.lostTime) {
            // you ran far away (or past their leash): they give up. Otherwise they check where you were.
            if (dist > CHASE.giveUpDist || !this.leashOK(this.lastSeen)) { this.state = 'return'; this.wp = null; }
            else { this.state = 'search'; this.wp = this.lastSeen.clone(); this.searchT = CHASE.searchTime; }
          }
        } else {
          this.turnTo(Math.atan2(dx, dz), dt, 5);
          // small strafing so they are not static targets
          this.strafeT -= dt;
          if (this.strafeT <= 0) { this.strafeT = U.rr(r, 1, 2.5); this.strafe = this.guard || r() < 0.4 ? 0 : (r() < 0.5 ? -1 : 1); }
          if (this.strafe) {
            const sx = Math.cos(this.yaw) * this.strafe, sz = -Math.sin(this.yaw) * this.strafe;
            this.moveToward(this.pos.x + sx, this.pos.z + sz, 1.6, dt, false);
          } else if (dist > 45 && !this.guard && this.leashOK(this.pos)) {
            this.moveToward(pl.pos.x, pl.pos.z, 2.5, dt, false);
          }
          this.react -= dt;
          this.shotT -= dt;
          const facing = Math.abs(U.wrapAngle(Math.atan2(dx, dz) - this.yaw)) < 0.25;
          if (this.react <= 0 && this.shotT <= 0 && facing && pl.alive) this.fire(pl, dist);
        }
      }

      // animation; on slopes sit the model at the lowest point under the feet so no foot floats
      const w = this.game.world, x = this.pos.x, z = this.pos.z;
      let my = this.pos.y;
      const hh = w.heightAt(x, z);
      if (Math.abs(my - hh) < 0.05) {
        const fx = Math.sin(this.yaw) * 0.2, fz = Math.cos(this.yaw) * 0.2;
        my = Math.min(hh, w.heightAt(x + fx, z + fz), w.heightAt(x - fx, z - fz), w.heightAt(x + fz, z - fx), w.heightAt(x - fz, z + fx));
      }
      this.mesh.position.set(x, my - 0.02, z);
      this.mesh.rotation.y = this.yaw;
      const ud = this.mesh.userData, mv = this.moved > 0.2;
      // footsteps you can hear (and locate) when they're close
      if (mv && dist < 30) {
        this.stepDist = (this.stepDist || 0) + this.moved * dt;
        if (this.stepDist >= 1.6) {
          this.stepDist = 0;
          G.Audio.step(w.surfaceAt(x, z, this.pos.y), (1 - dist / 30) * 0.55, this.moved > 2.5, G.Audio.spatial(x, z));
        }
      }
      this.walkPh += dt * (mv ? 7 : 0);
      const sw = mv ? Math.sin(this.walkPh) * 0.55 : 0;
      ud.legL.rotation.x = sw; ud.legR.rotation.x = -sw;
    }

    fire(pl, dist) {
      const r = this.r, w = this.game.world;
      if (this.weapon === 'ak' || this.weapon === 'mp5') { // automatic: short bursts (MP5 a bit faster)
        this.burst++;
        if (this.burst >= this.burstLen) { this.burst = 0; this.burstLen = this.boss ? U.ri(r, 4, 6) : U.ri(r, 2, 4); this.shotT = U.rr(r, 0.9, 1.8) * (this.boss ? 0.7 : 1); }
        else this.shotT = this.weapon === 'mp5' ? 0.08 : 0.12;
      } else {
        this.shotT = U.rr(r, 0.55, 1.0);
      }
      this.eye(_o);
      _o.x += Math.sin(this.yaw) * 0.5; _o.z += Math.cos(this.yaw) * 0.5; _o.y -= 0.2;
      _t.set(pl.pos.x, pl.pos.y + (pl.crouch ? 0.8 : 1.2), pl.pos.z);
      _d.subVectors(_t, _o).normalize();
      // aim error
      const sigma = (AIM.base + dist * AIM.perMeter + (pl.speedNow > 2 ? AIM.moving : 0) + this.burst * AIM.perBurstShot) * Math.PI / 180 * (this.boss ? BOSS.aimMul : 1);
      const yaw = Math.atan2(_d.x, _d.z) + U.gauss(r) * sigma;
      const pitch = Math.asin(U.clamp(_d.y, -1, 1)) + U.gauss(r) * sigma * 0.7;
      _d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const maxD = dist + 40;
      const tw = w.raycast(_o, _d, maxD, 'bullet');
      const hp = pl.hitTest(_o, _d, Math.min(tw, maxD));
      const end = new THREE.Vector3();
      if (hp) {
        end.copy(_o).addScaledVector(_d, hp.t);
        pl.hit(hp.zone, this.boss ? BOSS.dmg : DMG[this.weapon], this.pos, false);
      } else {
        const t = tw === Infinity ? maxD : tw;
        end.copy(_o).addScaledVector(_d, t);
        if (tw !== Infinity) G.Fx.puff(end, 0x8a7a60, 0.08);
      }
      G.Fx.tracer(_o, end, 0xffc070);
      G.Fx.flash(_o, 0.1);
      G.Audio.shot(this.weapon, U.clamp(1 - dist / 220, 0.08, 0.85), dist, G.Audio.spatial(this.pos.x, this.pos.z));
    }
  }
  Enemy.AIM = AIM;
  Enemy.CHASE = CHASE;
  Enemy.BOSS = BOSS;
  G.Enemy = Enemy;
})();
