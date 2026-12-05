'use strict';
// Enterable buildings for the raid map: family houses, a two-storey office and shacks.
// Everything is axis-aligned boxes (walls with door/window gaps, floors, stairs, furniture), so it
// uses the same collision, bullet and line-of-sight code as the rest of the map.
(function () {
  const U = G.U;
  const P = G.World.prototype;

  const WALL_COLS = [0xe8dcc0, 0xdcd4cc, 0xc8d8e0, 0xe6c8a8, 0xd0dcc4];
  const ROOF_COLS = [0x7a3a2a, 0x5a4a44, 0x3e4a52, 0x8a4a30];
  const FABRIC = [0x4f6b52, 0x6a4a6a, 0x3a5a7a, 0x7a5a3a, 0x8a3a3a];
  const WOOD = 0x8a6440, DARKWOOD = 0x5a3c24, WHITE = 0xeeeeee, GREY = 0x8a8f96, BLACK = 0x1a1a1a;

  // split a wall [s0,s1] of height h into solid pieces around openings {a,b,y0,y1}
  function segs(s0, s1, h, ops) {
    const out = [];
    let cur = s0;
    ops = (ops || []).slice().sort((p, q) => p.a - q.a);
    for (const o of ops) {
      if (o.a > cur + 0.01) out.push({ a: cur, b: o.a, y0: 0, y1: h });
      if (o.y0 > 0.01) out.push({ a: o.a, b: o.b, y0: 0, y1: o.y0 });
      if (o.y1 < h - 0.01) out.push({ a: o.a, b: o.b, y0: o.y1, y1: h });
      cur = o.b;
    }
    if (s1 > cur + 0.01) out.push({ a: cur, b: s1, y0: 0, y1: h });
    return out;
  }
  const door = (a, b) => ({ a, b, y0: 0, y1: 2.15 });
  const win = (a, b, y0, y1) => ({ a, b, y0: y0 === undefined ? 0.9 : y0, y1: y1 === undefined ? 2.0 : y1 });

  // Local-coordinate builder. The building's front faces local -Z; rot (0..3) turns it in 90° steps.
  P.builder = function (cx, cz, rot, baseY) {
    const self = this;
    const tf = (lx, lz, w, d) => {
      switch (rot) {
        case 0: return [cx + lx, cz + lz, w, d];
        case 1: return [cx - lz, cz + lx, d, w];
        case 2: return [cx - lx, cz - lz, w, d];
        default: return [cx + lz, cz - lx, d, w];
      }
    };
    const b = {
      baseY, rot, cx, cz,
      box(type, lx, ly, lz, w, h, d, col, visualOnly) {
        const t = tf(lx, lz, w, d);
        self.solid(type, t[0], baseY + ly, t[1], t[2], h, t[3], { col, visualOnly });
      },
      vis(type, lx, ly, lz, w, h, d, col) { b.box(type, lx, ly, lz, w, h, d, col, true); },
      pt(lx, lz) { const t = tf(lx, lz, 0, 0); return { x: t[0], z: t[1] }; },
      wallX(type, col, lz, x0, x1, ly, h, t, ops) { for (const s of segs(x0, x1, h, ops)) b.box(type, (s.a + s.b) / 2, ly + s.y0, lz, s.b - s.a, s.y1 - s.y0, t, col); },
      wallZ(type, col, lx, z0, z1, ly, h, t, ops) { for (const s of segs(z0, z1, h, ops)) b.box(type, lx, ly + s.y0, (s.a + s.b) / 2, t, s.y1 - s.y0, s.b - s.a, col); },
      // steps from the door threshold (local lx, lz, going towards -Z) down to the terrain
      frontSteps(lx, lz, width) {
        for (let k = 1; k < 14; k++) {
          const sz = lz - (k - 0.5) * 0.4, p = b.pt(lx, sz), g = self.heightAt(p.x, p.z) - baseY, top = -k * 0.3;
          if (top <= g + 0.05) break; // reached the ground
          b.box('concrete', lx, g - 0.3, sz, width, top - g + 0.3, 0.42);
        }
      },
      loot(lx, lz, rich, raise, id) {
        const p = b.pt(lx, lz);
        self.lootSpots.push({ x: p.x, z: p.z, y: self.groundAt(p.x, p.z, baseY + (raise || 0.5)), rich, exact: true, id });
      },
      // in-raid pickups: 'armor' (helmet/vest), 'ammo', 'grenade' (raise lets it sit on furniture)
      drop(kind, lx, lz, raise, id) {
        const p = b.pt(lx, lz);
        self.lootSpots.push({ kind, id, x: p.x, z: p.z, y: self.groundAt(p.x, p.z, baseY + (raise || 0.3)), exact: true });
      },
      food(lx, lz, raise) { b.loot(lx, lz, false, raise, self.r() < 0.5 ? 'water' : 'sausage'); },
      enemy(lx, lz, ly, roam) {
        const p = b.pt(lx, lz);
        self.indoorSpawns.push({ x: p.x, z: p.z, y: baseY + (ly || 0), roam: roam || 2.5 });
      },
      syringe(lx, lz, raise) {
        const p = b.pt(lx, lz);
        self.lootSpots.push({ x: p.x, z: p.z, y: self.groundAt(p.x, p.z, baseY + (raise || 0.5)), exact: true, kind: 'syringe' });
      },
      vehicle(type, lx, lz, localYaw, col) { const p = b.pt(lx, lz); self.vehicle(type, p.x, p.z, self.rotYaw(rot, localYaw), col); },
      hospitalBed(lx, lz) { // head at +Z
        b.box('furn', lx, 0, lz, 0.95, 0.55, 2.0, 0xd8dce0);
        b.vis('furn', lx, 0.55, lz, 0.9, 0.12, 1.9, 0xf4f4f4);
        b.vis('furn', lx, 0.66, lz - 0.25, 0.92, 0.05, 1.2, 0x9ac0d8);
        b.vis('furn', lx, 0.68, lz + 0.72, 0.6, 0.1, 0.32, WHITE);
        b.vis('furn', lx, 0, lz + 1.0, 0.95, 1.05, 0.05, 0xb8bcc0);
        b.vis('furn', lx + 0.65, 0, lz + 0.8, 0.04, 1.8, 0.04, GREY);           // drip stand
        b.vis('furn', lx + 0.65, 1.65, lz + 0.8, 0.12, 0.2, 0.06, 0xd8f0f8);    // drip bag
      },
      curtain(lx, lz, len) { b.vis('furn', lx, 0.2, lz, 0.04, 1.9, len, 0x9ac8d8); },
      // ---- furniture ----
      bed(lx, lz, rotZ) { // headboard at +Z (or -Z if rotZ)
        const s = rotZ ? -1 : 1, blanket = U.pick(self.r, FABRIC);
        b.box('furn', lx, 0, lz, 1.6, 0.35, 2.1, DARKWOOD);
        b.vis('furn', lx, 0.35, lz, 1.5, 0.18, 1.95, WHITE);
        b.vis('furn', lx, 0.5, lz - s * 0.3, 1.54, 0.08, 1.35, blanket);
        b.vis('furn', lx - 0.38, 0.53, lz + s * 0.75, 0.62, 0.12, 0.38, WHITE);
        b.vis('furn', lx + 0.38, 0.53, lz + s * 0.75, 0.62, 0.12, 0.38, WHITE);
        b.box('furn', lx, 0, lz + s * 1.06, 1.64, 0.95, 0.08, DARKWOOD);
      },
      sofa(lx, lz, back) { // back = +1 means backrest on +Z side
        const c = U.pick(self.r, FABRIC);
        b.box('furn', lx, 0, lz, 2.1, 0.42, 0.85, c);
        b.box('furn', lx, 0.42, lz + back * 0.33, 2.1, 0.5, 0.2, c);
        b.vis('furn', lx - 1.0, 0.42, lz, 0.18, 0.22, 0.85, c);
        b.vis('furn', lx + 1.0, 0.42, lz, 0.18, 0.22, 0.85, c);
        b.vis('furn', lx - 0.5, 0.42, lz - back * 0.05, 0.9, 0.1, 0.6, c);
        b.vis('furn', lx + 0.5, 0.42, lz - back * 0.05, 0.9, 0.1, 0.6, c);
      },
      table(lx, lz, w, d, col) {
        b.box('furn', lx, 0.7, lz, w, 0.06, d, col || WOOD);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.vis('furn', lx + sx * (w / 2 - 0.06), 0, lz + sz * (d / 2 - 0.06), 0.06, 0.7, 0.06, col || WOOD);
      },
      chair(lx, lz, face) { // face: direction the sitter looks, +1 = +Z
        b.box('furn', lx, 0, lz, 0.45, 0.45, 0.45, DARKWOOD);
        b.vis('furn', lx, 0.45, lz - face * 0.2, 0.45, 0.5, 0.05, DARKWOOD);
      },
      desk(lx, lz, face) { // monitor on the far side from the chair
        b.box('furn', lx, 0, lz, 1.4, 0.75, 0.7, 0xb8a888);
        b.vis('furn', lx, 0.75, lz + face * 0.2, 0.55, 0.34, 0.04, BLACK);
        b.vis('furn', lx, 0.79, lz + face * 0.2, 0.5, 0.28, 0.045, 0x2a4a7a);
        b.vis('furn', lx, 0.75, lz - face * 0.08, 0.42, 0.02, 0.14, 0x2a2a2a);
        b.vis('furn', lx + 0.35, 0.75, lz - face * 0.08, 0.07, 0.03, 0.1, 0x2a2a2a);
        b.box('furn', lx, 0, lz - face * 0.6, 0.48, 0.45, 0.48, 0x2a2a30);
        b.vis('furn', lx, 0.45, lz - face * 0.83, 0.48, 0.55, 0.06, 0x2a2a30);
      },
      cabinet(lx, lz) { b.box('furn', lx, 0, lz, 0.5, 1.3, 0.6, GREY); for (let i = 0; i < 3; i++) b.vis('furn', lx, 0.25 + i * 0.4, lz - 0.305, 0.18, 0.03, 0.02, 0x333333); },
      wardrobe(lx, lz, w, d) { b.box('furn', lx, 0, lz, w, 2.0, d, DARKWOOD); },
      shelf(lx, lz, w, d) {
        b.box('furn', lx, 0, lz, w, 1.8, d, WOOD);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) b.vis('furn', lx - w / 2 + 0.12 + j * (w - 0.2) / 5, 0.1 + i * 0.44, lz, 0.1, 0.28, d + 0.02, U.pick(self.r, [0x8a2a2a, 0x2a4a8a, 0x2a6a3a, 0xc8a040, 0x444444]));
      },
      fridge(lx, lz) { b.box('furn', lx, 0, lz, 0.7, 1.85, 0.7, 0xdddddd); b.vis('furn', lx + 0.25, 0.9, lz - 0.36, 0.04, 0.5, 0.03, GREY); },
      counter(lx, lz, w, d) {
        b.box('furn', lx, 0, lz, w, 0.88, d, WHITE);
        b.vis('furn', lx, 0.88, lz, w + 0.04, 0.05, d + 0.04, 0x3a3a3a);
      },
      tv(lx, lz, face) {
        b.box('furn', lx, 0, lz, 1.4, 0.5, 0.4, DARKWOOD);
        b.vis('furn', lx, 0.55, lz, 1.1, 0.65, 0.06, BLACK);
        b.vis('furn', lx, 0.58, lz - face * 0.035, 1.0, 0.56, 0.01, 0x1a2a4a);
      },
      rug(lx, lz, w, d) { b.vis('furn', lx, 0.005, lz, w, 0.01, d, U.pick(self.r, [0x7a2a2a, 0x2a3a5a, 0x5a4a2a])); },
      plant(lx, lz) { b.box('furn', lx, 0, lz, 0.35, 0.4, 0.35, 0x8a4a2a); b.vis('furn', lx, 0.4, lz, 0.5, 0.6, 0.5, 0x2f6a2a); },
    };
    return b;
  };

  // flat-enough site for a w x d footprint? returns base floor height or null
  P.site = function (x, z, hw, hd, maxDiff) {
    if (Math.abs(x) > G.World.IN - hw - 4 || Math.abs(z) > G.World.IN - hd - 4) return null;
    const lo = this.minH(x, z, hw, hd), hi = this.maxH(x, z, hw, hd);
    if (hi - lo > maxDiff) return null;
    return { lo, hi };
  };
  P.claim = function (x, z, hw, hd, rot) {
    const w = rot % 2 ? hd : hw, d = rot % 2 ? hw : hd;
    this.footprints.push({ x0: x - w - 0.5, x1: x + w + 0.5, z0: z - d - 0.5, z1: z + d + 0.5 });
    this.placed.push({ x, z, r: Math.hypot(hw, hd) + 1.5 });
  };
  P.inBuilding = function (x, z) {
    for (const f of this.footprints) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) return true;
    return false;
  };

  // world-space yaw of a direction given in a building's local frame (local +Z = 0)
  P.rotYaw = function (rot, localYaw) { return [0, -Math.PI / 2, Math.PI, Math.PI / 2][rot] + (localYaw || 0); };

  // ---------------- family house (8 x 10 m, one storey) ----------------
  P.makeHouse = function (x, z, rot) {
    const W = 8, D = 10, hw = W / 2, hd = D / 2;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    if (!this.denseBuild && !this.free(x, z, Math.hypot(hw, hd) + 1)) return false;
    const s = this.site(x, z, fw + 1, fd + 1, 1.6);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY);
    const wc = U.pick(r, WALL_COLS), H = 2.8, T = 0.2;
    // foundation + floor
    b.box('concrete', 0, s.lo - baseY - 0.4, 0, W, baseY - s.lo + 0.35, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0xb08a60);
    b.vis('floor', 2.5, 0.002, -3, 2.9, 0.01, 3.9, 0xd8d8d0); // kitchen tiles
    // outer walls (front = -Z)
    b.wallX('wall', wc, -hd + T / 2, -hw, hw, 0, H, T, [door(-0.55, 0.55), win(-3.2, -1.8), win(1.8, 3.2)]);
    b.wallX('wall', wc, hd - T / 2, -hw, hw, 0, H, T, [win(-2.8, -1.4), win(1.6, 2.8, 1.3, 2.0)]);
    b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, 0, H, T, [win(-3.2, -1.8), win(2.0, 3.2)]);
    b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, 0, H, T, [win(-1.6, -0.6), win(3.0, 4.0, 1.3, 2.0)]);
    // interior walls: bedroom + bathroom at the back
    const iw = 0xf0ece4;
    b.wallX('wall', iw, 1, -hw + T, hw - T, 0, H, 0.12, [door(-1.2, -0.3), door(2.0, 2.8)]);
    b.wallZ('wall', iw, 1, 1.06, hd - T, 0, H, 0.12, []);
    // door frame (visual)
    b.vis('furn', -0.6, 0, -hd + T / 2, 0.08, 2.2, T + 0.04, 0xffffff); b.vis('furn', 0.6, 0, -hd + T / 2, 0.08, 2.2, T + 0.04, 0xffffff);
    // roof (stepped gable look) + eaves
    const rc = U.pick(r, ROOF_COLS);
    b.box('roof', 0, H, 0, W + 0.7, 0.2, D + 0.7, rc);
    b.box('roof', 0, H + 0.2, 0, W - 1.6, 0.35, D + 0.7, rc);
    b.box('roof', 0, H + 0.55, 0, W - 4, 0.35, D + 0.7, rc);
    b.vis('wall', -2.4, H + 0.2, 2.5, 0.6, 1.2, 0.6, 0x8a5040); // chimney
    // bedroom (left back)
    b.bed(-2.7, 3.7);
    b.box('furn', -1.4, 0, 4.55, 0.45, 0.5, 0.4, DARKWOOD);
    b.vis('furn', -1.4, 0.5, 4.55, 0.18, 0.3, 0.18, 0xf0d890);
    b.wardrobe(0.2, 4.4, 1.2, 0.55);
    b.rug(-2.7, 2.2, 1.6, 1.0);
    // bathroom (right back)
    b.box('furn', 3.4, 0, 4.4, 0.42, 0.45, 0.62, WHITE);
    b.vis('furn', 3.4, 0.45, 4.7, 0.42, 0.4, 0.2, WHITE);
    b.box('furn', 1.8, 0, 4.6, 0.55, 0.85, 0.45, WHITE);
    b.vis('furn', 1.8, 1.2, 4.88, 0.5, 0.6, 0.02, 0xb8d8e8);
    b.vis('furn', 3.3, 0, 1.75, 1.0, 0.12, 1.0, 0xd8e8f0);
    // living room (front left)
    b.sofa(-2.2, -0.4, 1);
    b.table(-2.2, -1.7, 1.0, 0.55, DARKWOOD);
    b.tv(-2.2, -4.55, -1);
    b.rug(-2.2, -1.6, 2.4, 1.8);
    b.plant(-3.5, 0.5);
    // kitchen (front right)
    b.counter(3.45, -2.8, 0.6, 2.8);
    b.vis('furn', 3.45, 0.93, -2.2, 0.4, 0.02, 0.5, 0x9aa0a8);
    b.fridge(3.4, 0.4);
    b.table(1.2, -2.6, 1.2, 0.8);
    b.chair(1.2, -1.8, -1); b.chair(1.2, -3.4, 1);
    b.frontSteps(0, -hd, 1.6);
    // loot (better odds than outside), food & water, maybe an occupant
    b.loot(-2.6, 3.4, r() < 0.55, 0.6);  // on the bed
    b.loot(1.2, -2.6, r() < 0.6, 0.9);   // on the table
    if (r() < 0.6) b.loot(2.6, 3.0, r() < 0.6);
    if (r() < 0.6) b.loot(-0.5, -3.5, r() < 0.4);
    b.food(3.45, -3.6, 1.0);             // kitchen counter
    b.food(3.45, -2.0, 1.0);
    if (r() < 0.7) b.food(1.0, -2.3, 0.9);
    if (r() < 0.5) b.food(-1.4, 4.55, 0.6); // nightstand
    // bedroom gear: helmets / vests turn up very often here
    if (r() < 0.85) b.drop('armor', 0.2, 3.55);           // in front of the wardrobe
    if (r() < 0.35) b.drop('armor', -3.3, 1.7);           // by the bed
    if (r() < 0.35) b.drop('ammo', -2.2, -4.55, 0.6);     // on the TV stand
    if (r() < 0.08) b.drop('grenade', -1.0, 2.0);
    if (r() < 0.4) b.enemy(0, -1.5, 0, 2.5);
    this.houseB.push(b);
    this.roadNodes.push(b.pt(0, -hd - 3));
    return true;
  };

  // ---------------- shack (4 x 5 m, planks + tin roof) ----------------
  P.makeShack = function (x, z, rot) {
    const W = 4, D = 5, hw = W / 2, hd = D / 2;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    if (!this.free(x, z, Math.hypot(hw, hd) + 1)) return false;
    const s = this.site(x, z, fw + 0.5, fd + 0.5, 1.0);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.15, b = this.builder(x, z, rot, baseY), H = 2.3, T = 0.12;
    const pc = U.pick(r, [0x8a6a4a, 0x7a5a3a, 0x6a5a4a, 0x9a7a5a]);
    b.box('wood', 0, s.lo - baseY - 0.3, 0, W, baseY - s.lo + 0.3, D, 0x6a4a2a);
    b.wallX('wood', pc, -hd + T / 2, -hw, hw, 0, H, T, [door(-0.5, 0.45)]);
    b.wallX('wood', pc, hd - T / 2, -hw, hw, 0, H + 0.3, T, []);
    b.wallZ('wood', pc, -hw + T / 2, -hd + T, hd - T, 0, H + 0.15, T, [win(-0.6, 0.6, 1.0, 1.7)]);
    b.wallZ('wood', pc, hw - T / 2, -hd + T, hd - T, 0, H + 0.15, T, r() < 0.5 ? [win(0.4, 1.4, 1.0, 1.7)] : []);
    b.box('roof', 0, H + 0.3, 0.1, W + 0.6, 0.08, D + 0.8, U.pick(r, [0x8a5a3a, 0x7a7a7a, 0x5a6a5a]));
    // inside
    b.box('furn', -1.15, 0, 1.2, 0.95, 0.2, 1.9, 0x9a8a6a);
    b.vis('furn', -1.15, 0.2, 1.75, 0.7, 0.1, 0.35, WHITE);
    b.table(1.15, 1.5, 0.9, 0.6, 0x7a5a3a);
    b.chair(1.15, 0.85, 1);
    b.box('crate', 1.2, 0, -1.6, 0.75, 0.75, 0.75);
    b.vis('furn', -1.5, 0, -1.8, 0.4, 0.6, 0.4, 0x3a5a3a); // gas can / barrel
    b.loot(1.15, 1.5, r() < 0.4, 0.9);
    b.loot(-1.15, 1.0, r() < 0.4, 0.5);
    if (r() < 0.5) b.loot(1.2, -1.6, false, 1.0);
    if (r() < 0.5) b.food(0.9, 1.8, 0.9);
    if (r() < 0.25) b.drop('ammo', -1.5, -1.2);
    if (r() < 0.12) b.drop('armor', -1.15, 0.2);
    if (r() < 0.3) b.enemy(0, 0, 0, 1);
    this.roadNodes.push(b.pt(0, -hd - 3));
    return true;
  };

  // ---------------- office building (12 x 16 m, two storeys + stairs) ----------------
  P.makeOffice = function (x, z, rot) {
    const W = 12, D = 16, hw = W / 2, hd = D / 2;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    if (!this.denseBuild && !this.free(x, z, Math.hypot(hw, hd) + 2)) return false;
    const s = this.site(x, z, fw + 1, fd + 1, 2.0);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY);
    const T = 0.25, F2 = 3.2, H1 = 2.95, H2 = 2.9, wc = U.pick(r, [0xb8bcc0, 0xc8c0b0, 0xa8b4bc]);
    b.box('concrete', 0, s.lo - baseY - 0.4, 0, W, baseY - s.lo + 0.35, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0xb0b4b8);
    // ground floor walls
    b.wallX('wall', wc, -hd + T / 2, -hw, hw, 0, H1, T, [door(-1.0, 1.0), win(-5, -3, 0.9, 2.3), win(3, 5, 0.9, 2.3)]);
    b.wallX('wall', wc, hd - T / 2, -hw, hw, 0, H1, T, [win(-4.5, -2.5), door(-0.6, 0.6), win(2.5, 4.5)]);
    b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, 0, H1, T, [win(-6, -4), win(-1, 1), win(4, 6)]);
    b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, 0, H1, T, [win(-6.5, -4.5), win(4, 6)]);
    // first floor slab with a stairwell hole (x 4.5..6, z -3.2..1.4)
    const sx0 = 4.5, sz0 = -3.2, sz1 = 1.4;
    b.box('floor', (-hw + sx0) / 2, H1, 0, sx0 + hw, F2 - H1, D, 0xb0b4b8);
    b.box('floor', (sx0 + hw) / 2, H1, (-hd + sz0) / 2, hw - sx0, F2 - H1, sz0 + hd, 0xb0b4b8);
    b.box('floor', (sx0 + hw) / 2, H1, (sz1 + hd) / 2, hw - sx0, F2 - H1, hd - sz1, 0xb0b4b8);
    // stairs along the right wall, going up towards +Z
    const steps = 11, rise = F2 / steps, run = 0.4, stx = 5.15;
    for (let k = 1; k <= steps; k++) {
      b.box('floor', stx, 0, -3.0 + (k - 0.5) * run, 1.2, k * rise - 0.05, run + 0.02, 0x9a9ea2);     // solid flight
      b.vis('floor', stx, k * rise - 0.05, -3.0 + (k - 0.5) * run, 1.22, 0.05, run + 0.04, 0x6a5040); // tread
    }
    b.box('furn', stx - 0.62, 0, -3.0 + steps * run / 2, 0.05, 0.9 + F2 / 2, steps * run, 0x444444, true); // handrail panel
    // railing around the stairwell upstairs
    b.box('furn', sx0 - 0.04, F2, (sz0 + sz1) / 2, 0.08, 1.0, sz1 - sz0, 0x444444);
    b.box('furn', (sx0 + hw - T) / 2, F2, sz0 - 0.04, hw - T - sx0, 1.0, 0.08, 0x444444);
    // upper floor walls
    b.wallX('wall', wc, -hd + T / 2, -hw, hw, F2, H2, T, [win(-5, -3), win(-1.5, 1.5), win(3, 5)]);
    b.wallX('wall', wc, hd - T / 2, -hw, hw, F2, H2, T, [win(-4.5, -2.5), win(2.5, 4.5)]);
    b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, F2, H2, T, [win(-6, -4), win(-1, 1), win(4, 6)]);
    b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, F2, H2, T, [win(-6.5, -4.5), win(4, 6)]);
    // meeting room partition upstairs
    b.wallX('wall', 0xe8e8e8, 3, -hw + T, sx0 - 0.1, F2, H2, 0.12, [door(-1.0, 0.0)]);
    // roof + parapet + AC unit
    b.box('roof', 0, F2 + H2, 0, W + 0.2, 0.25, D + 0.2, 0x5a5e62);
    b.box('wall', 0, F2 + H2 + 0.25, -hd, W + 0.2, 0.7, 0.25, wc); b.box('wall', 0, F2 + H2 + 0.25, hd, W + 0.2, 0.7, 0.25, wc);
    b.box('wall', -hw, F2 + H2 + 0.25, 0, 0.25, 0.7, D, wc); b.box('wall', hw, F2 + H2 + 0.25, 0, 0.25, 0.7, D, wc);
    b.vis('furn', -3, F2 + H2 + 0.25, 4, 1.6, 0.9, 1.2, 0x9a9ea2);
    // sign over the door
    b.vis('furn', 0, 2.4, -hd - 0.05, 3.2, 0.45, 0.06, 0x1a3a6a);
    // ---- ground floor: reception + open plan ----
    b.box('furn', -1.2, 0, -5.2, 2.6, 1.05, 0.6, 0x9a7a5a);
    b.box('furn', -2.8, 0, -4.6, 0.6, 1.05, 1.8, 0x9a7a5a);
    b.vis('furn', -1.2, 1.05, -5.2, 2.7, 0.04, 0.7, 0x3a3a3a);
    b.vis('furn', -1.6, 0.75, -4.95, 0.5, 0.34, 0.04, BLACK);
    b.sofa(-4.3, -7.0, -1);
    b.plant(-5.4, -7.4); b.plant(5.4, -7.4);
    b.desk(-3.5, 0.5, 1); b.desk(-1.0, 0.5, 1); b.desk(1.5, 0.5, 1);
    b.desk(-3.5, 4.0, 1); b.desk(-1.0, 4.0, 1); b.desk(1.5, 4.0, 1);
    b.cabinet(-5.5, 2.0); b.cabinet(-5.5, 2.7); b.cabinet(-5.5, 3.4);
    b.box('furn', 5.4, 0, 6.8, 0.4, 1.2, 0.4, 0xdde8f0); // water cooler
    b.vis('furn', 5.4, 1.2, 6.8, 0.28, 0.4, 0.28, 0x8ab8e8);
    // ---- upper floor: open plan + meeting room + boss desk ----
    const B2 = this.builder(x, z, rot, baseY + F2);
    B2.desk(-3.5, -5.5, -1); B2.desk(-1.0, -5.5, -1); B2.desk(1.5, -5.5, -1);
    B2.desk(-3.5, -2.0, -1); B2.desk(-1.0, -2.0, -1);
    B2.cabinet(-5.5, -0.5); B2.cabinet(-5.5, 0.2); B2.cabinet(-5.5, 0.9);
    B2.box('furn', 2.5, 0, -1.4, 1.8, 0.78, 0.9, DARKWOOD); // boss desk
    B2.box('furn', 2.5, 0, -0.5, 0.6, 0.5, 0.55, BLACK);
    B2.vis('furn', 2.5, 0.5, -0.25, 0.6, 0.7, 0.08, BLACK);
    B2.shelf(-2.0, 7.6, 2.2, 0.4);
    B2.table(-2.0, 5.4, 3.2, 1.2, 0xd8d0c0);
    for (const cx of [-3.2, -2.0, -0.8]) { B2.chair(cx, 4.5, 1); B2.chair(cx, 6.3, -1); }
    B2.plant(4.0, 7.2);
    b.frontSteps(0, -hd, 2.4);
    // loot (offices have better electronics) and occupants on both floors
    b.loot(-1.0, 0.5, true, 0.9); b.loot(1.5, 4.0, r() < 0.5, 0.9); b.loot(-1.6, -5.2, false, 1.2);
    B2.loot(-1.0, -5.5, true, 0.9); B2.loot(2.5, -1.4, true, 0.9); B2.loot(-2.0, 5.4, r() < 0.6, 0.9);
    if (r() < 0.5) B2.loot(-3.5, -2.0, false, 0.9);
    if (r() < 0.5) b.loot(5.4, 6.4, false, 1.3, 'water'); // by the water cooler
    if (r() < 0.3) b.drop('ammo', -4.8, 2.7);
    if (r() < 0.12) B2.drop('grenade', 2.5, -0.8);
    if (r() < 0.6) b.enemy(0, -2.0, 0, 3);
    if (r() < 0.7) B2.enemy(0, -3.8, 0, 2.5);
    this.officeB.push({ down: b, up: B2 });
    this.roadNodes.push(b.pt(0, -hd - 4));
    return true;
  };

  // ---------------- apartment block (12 x 14 m, 3-5 storeys, switch-back stairs up to the roof) ----------------
  // Stairs run in two lanes along the right wall: even floors climb lane A towards +Z, odd floors climb
  // lane B back towards -Z, so every flight has headroom through the slab hole above it.
  const APT_COLS = [0xb8aca0, 0xa89a8a, 0x9aa0a4, 0xc4b49a, 0x8a8a84, 0xb09080];
  P.makeApartment = function (x, z, rot, floors) {
    const W = 12, D = 14, hw = W / 2, hd = D / 2;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    if (!this.denseBuild && !this.free(x, z, Math.hypot(hw, hd) + 2)) return false;
    const s = this.site(x, z, fw + 1, fd + 1, 1.6);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY);
    const F = 3.2, SL = 0.25, H = F - SL, T = 0.25, NF = floors || U.ri(r, 3, 5);
    const wc = U.pick(r, APT_COLS), band = 0x5a5650, slab = 0x8a8680, iw = 0xe8e2d8;
    const LA = { x0: 4.5, x1: hw, c: 5.12 }, LB = { x0: 3.25, x1: 4.5, c: 3.87 };
    const HZ0 = -3.25, HZ1 = 1.65, steps = 11, rise = F / steps, run = 0.4;
    b.box('concrete', 0, s.lo - baseY - 0.4, 0, W, baseY - s.lo + 0.35, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0x8a847a);
    for (let k = 0; k < NF; k++) {
      const fy = k * F, B = this.builder(x, z, rot, baseY + fy), L = k % 2 ? LB : LA;
      // outer walls with windows (front door on the ground floor)
      b.wallX('wall', wc, -hd + T / 2, -hw, hw, fy, H, T, k === 0 ? [win(-4.6, -2.6), door(-0.9, 0.9), win(2.0, 3.6)] : [win(-4.6, -2.6), win(-1, 1), win(2.0, 3.6)]);
      b.wallX('wall', wc, hd - T / 2, -hw, hw, fy, H, T, [win(-4.6, -2.6), win(-0.8, 0.8), win(2.6, 4.6)]);
      b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, fy, H, T, [win(-5, -3), win(0.2, 2), win(4, 6)]);
      b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, fy, H, T, [win(-6.2, -4.4), win(3.6, 5.6)]);
      // slab above (the roof on the top floor) with the stair hole for this floor's flight
      const sy = fy + H;
      b.box('floor', (-hw + L.x0) / 2, sy, 0, L.x0 + hw, SL, D, slab);
      if (L.x1 < hw) b.box('floor', (L.x1 + hw) / 2, sy, 0, hw - L.x1, SL, D, slab);
      b.box('floor', (L.x0 + L.x1) / 2, sy, (-hd + HZ0) / 2, L.x1 - L.x0, SL, HZ0 + hd, slab);
      b.box('floor', (L.x0 + L.x1) / 2, sy, (HZ1 + hd) / 2, L.x1 - L.x0, SL, hd - HZ1, slab);
      for (const lz of [-hd - 0.04, hd + 0.04]) b.vis('wall', 0, sy - 0.05, lz, W + 0.1, 0.35, 0.08, band);
      for (const lx of [-hw - 0.04, hw + 0.04]) b.vis('wall', lx, sy - 0.05, 0, 0.08, 0.35, D + 0.1, band);
      // the flight
      for (let j = 1; j <= steps; j++) {
        const zc = k % 2 ? HZ1 - 0.25 - (j - 0.5) * run : HZ0 + 0.25 + (j - 0.5) * run;
        B.box('floor', L.c, 0, zc, 1.2, j * rise - 0.05, run + 0.02, 0x9a968e);
      }
      // railings round the hole on the floor above (open where you step off)
      const ry = F;
      B.box('furn', 4.49, ry, k % 2 ? (HZ0 + 0.6 + HZ1) / 2 : (HZ0 + HZ1) / 2, 0.05, 1.0, k % 2 ? HZ1 - HZ0 - 0.6 : HZ1 - HZ0, 0x3a3a3a);
      if (k % 2) {
        B.box('furn', LB.x0 + 0.02, ry, (HZ0 + HZ1) / 2, 0.05, 1.0, HZ1 - HZ0, 0x3a3a3a);
        B.box('furn', (LB.x0 + LB.x1) / 2, ry, HZ1, LB.x1 - LB.x0, 1.0, 0.05, 0x3a3a3a);
      } else {
        B.box('furn', (LA.x0 + LA.x1 - T) / 2, ry, HZ0, LA.x1 - T - LA.x0, 1.0, 0.05, 0x3a3a3a);
      }
      // flat interior: bedroom at the back behind a partition, living room + kitchen at the front
      B.wallX('wall', iw, 2.6, -hw + T, 3.0, 0, H, 0.12, [door(-1.6, -0.6)]);
      B.wallZ('wall', iw, -1.0, 2.66, hd - T, 0, H, 0.12, [door(4.0, 4.9)]);
      if (k === 0) { // lobby
        for (let i = 0; i < 4; i++) B.vis('furn', -5.7, 1.0 + (i % 2) * 0.35, -2 + Math.floor(i / 2) * 0.5, 0.08, 0.3, 0.45, 0x7a7a70); // mailboxes
        B.box('furn', -3.5, 0, -5.4, 1.6, 0.45, 0.5, 0x5a4a3a);
        B.box('crate', 1.5, 0, 0.5, 0.8, 0.8, 0.8);
        B.loot(1.5, 0.5, false, 1.0);
      } else {
        B.sofa(-3.0, -3.6, 1);
        B.table(-3.0, -5.2, 1.0, 0.55, DARKWOOD);
        B.counter(-5.4, -1.2, 0.6, 2.2);
        B.fridge(-5.35, 1.0);
        B.table(-1.2, -0.6, 1.1, 0.8);
        B.chair(-1.2, 0.1, -1);
        B.loot(-1.2, -0.6, r() < 0.5, 0.9);
        if (r() < 0.6) B.food(-5.4, -1.6, 1.0);
        if (r() < 0.4) B.loot(-3.0, -5.2, r() < 0.4, 0.9);
      }
      B.bed(-4.0, 5.6);
      B.wardrobe(-2.0, 6.4, 1.2, 0.55);
      B.rug(-4.0, 3.8, 1.6, 1.0);
      B.box('furn', 1.5, 0, 6.3, 1.4, 0.8, 0.6, U.pick(r, [WOOD, 0x6a6a6a]));
      if (r() < 0.55) B.drop('armor', -2.0, 5.6);
      if (r() < 0.5) B.loot(-4.0, 5.3, r() < 0.5, 0.6);
      if (r() < 0.4) B.loot(1.5, 6.3, false, 1.0);
      if (r() < 0.25) B.drop('ammo', 0.4, 4.0);
      if (r() < 0.35) B.enemy(-1.5, -2.0, 0, 2.5);
    }
    // roof: parapet, water tank, sometimes a lookout
    const top = NF * F, R = this.builder(x, z, rot, baseY + top);
    R.box('wall', 0, 0, -hd + 0.12, W, 1.0, 0.25, wc); R.box('wall', 0, 0, hd - 0.12, W, 1.0, 0.25, wc);
    R.box('wall', -hw + 0.12, 0, 0, 0.25, 1.0, D - 0.5, wc); R.box('wall', hw - 0.12, 0, 0, 0.25, 1.0, D - 0.5, wc);
    R.box('metal', -3.2, 0, 4.5, 1.8, 1.4, 1.8);
    R.box('furn', -3.5, 0, -3.5, 1.4, 0.9, 1.0, 0x9a9ea2);
    if (r() < 0.5) R.loot(-3.5, -2.6, r() < 0.5, 0.3);
    if (r() < 0.3) { const p = R.pt(-1, 0); this.towerTops.push({ x: p.x, z: p.z, y: baseY + top }); }
    b.frontSteps(0, -hd, 2.2);
    this.aptB.push({ b, floors: NF });
    this.roadNodes.push(b.pt(0, -hd - 4));
    return true;
  };
})();
