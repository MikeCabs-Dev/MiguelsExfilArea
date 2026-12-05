'use strict';
// Biomes. The 400 x 400 m map is split into a 3 x 3 grid of zones (boundaries wobble with noise):
//   hospital (1), military (1), residential (2), forest (2), fields (2) + the corner zone, which is
//   fields with a PORT: sea, beach, wooden pier, boats and a fishing house.
// Roads only join the built-up biomes (residential, military, hospital, port) and run inside them.
(function () {
  const U = G.U, D = G.DATA, M = G.Models;
  const P = G.World.prototype;
  const HALF = G.World.HALF, IN = G.World.IN, ZS = (2 * HALF) / 3;
  const WATER_Y = -1.2, SHORE = 270;
  G.World.WATER_Y = WATER_Y;
  const segDist = (x, z, s) => G.World.segDist(x, z, s);
  const smooth = (t) => { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ======================= planning =======================
  P.planBiomes = function () {
    const r = this.r;
    const port = this.port = { sx: r() < 0.5 ? -1 : 1, sz: r() < 0.5 ? -1 : 1 };
    this.seaD = SHORE - 17; // actual shoreline (in "diagonal distance" d = sx*x + sz*z)
    const types = ['hospital', 'military', 'mall', 'residential', 'residential', 'forest', 'forest', 'fields'];
    for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = types[i]; types[i] = types[j]; types[j] = t; }
    this.zones = [];
    let ti = 0;
    const ci = port.sx > 0 ? 2 : 0, cj = port.sz > 0 ? 2 : 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const corner = i === ci && j === cj;
      const x0 = -HALF + i * ZS, z0 = -HALF + j * ZS;
      this.zones.push({ i, j, type: corner ? 'fields' : types[ti++], port: corner, x0, x1: x0 + ZS, z0, z1: z0 + ZS, cx: x0 + ZS / 2, cz: z0 + ZS / 2 });
    }
    this.pads = []; this.sites = [];
    for (const z of this.zones) {
      const jx = U.rr(r, -8, 8), jz = U.rr(r, -8, 8);
      // keep big sites inside the playable area
      const cx = U.clamp(z.cx + jx, -IN + 40, IN - 40), cz = U.clamp(z.cz + jz, -IN + 40, IN - 40);
      if (z.type === 'hospital') { z.site = { x: cx, z: cz }; this.pads.push({ x: cx, z: cz, r: 30, fall: 18, k: 1 }); this.sites.push({ x: cx, z: cz, r: 34 }); }
      if (z.type === 'military') { z.site = { x: cx, z: cz }; this.pads.push({ x: cx, z: cz, r: 40, fall: 18, k: 0.9 }); this.sites.push({ x: cx, z: cz, r: 42 }); }
      if (z.type === 'residential') {
        const hx = U.clamp(z.cx, -IN + 52, IN - 52), hz = U.clamp(z.cz, -IN + 52, IN - 52);
        this.pads.push({ x: hx, z: hz, r: 66, fall: 14, k: 1 }); // flat ground for the street grid
        this.sites.push({ x: hx, z: hz, r: 52 });
      }
      if (z.type === 'mall') { z.site = { x: cx, z: cz }; this.pads.push({ x: cx, z: cz, r: 38, fall: 18, k: 1 }); this.sites.push({ x: cx, z: cz, r: 40 }); }
    }
    // fishing house on land near the shore
    port.house = { x: port.sx * 118, z: port.sz * 112 };
    this.pads.push({ x: port.house.x, z: port.house.z, r: 16, fall: 14, k: 1, h: 0.9 });
    this.sites.push({ x: port.house.x, z: port.house.z, r: 16 });
  };
  P.portD = function (x, z) { return this.port.sx * x + this.port.sz * z; };
  P.inSeaZone = function (x, z, m) { return this.portD(x, z) > this.seaD - (m || 0); };
  P.featureOK = function (x, z, m) {
    if (this.inSeaZone(x, z, 40 + m)) return false;
    for (const p of this.pads) if (Math.hypot(x - p.x, z - p.z) < p.r + p.fall + m * 0.5) return false;
    return true;
  };
  P.openSpot = function (x, z, m) {
    if (this.inSeaZone(x, z, 12)) return false;
    for (const s of this.sites) if (Math.hypot(x - s.x, z - s.z) < s.r + m) return false;
    return true;
  };
  P.bermFactor = function (x, z) { return 1 - smooth((this.portD(x, z) - (SHORE - 60)) / 40); };
  P.shapeH = function (x, z, h) {
    for (const p of this.pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d >= p.r + p.fall) continue;
      const w = d <= p.r ? 1 : 1 - smooth((d - p.r) / p.fall);
      h = U.lerp(h, p.h, w * p.k);
    }
    const dd = this.portD(x, z);
    if (dd > SHORE - 30) h = U.lerp(h, -5.5, smooth((dd - (SHORE - 30)) / 35)); // the sea floor
    return h;
  };
  P.zoneOf = function (x, z) {
    const n = this.noise, jx = n(x * 0.02 + 500, z * 0.02) * 14, jz = n(x * 0.02, z * 0.02 + 500) * 14;
    const i = U.clamp(Math.floor((x + HALF + jx) / ZS), 0, 2), j = U.clamp(Math.floor((z + HALF + jz) / ZS), 0, 2);
    return this.zones[j * 3 + i];
  };
  P.biomeAt = function (x, z) {
    if (this.inSeaZone(x, z, 45)) return 'port';
    return this.zoneOf(x, z).type;
  };
  const TINT = { mall: [0.02, 0.01, 0.0], forest: [-0.07, -0.07, -0.04], fields: [0.11, 0.05, 0.0], military: [0.07, -0.03, -0.01], hospital: [0, 0, 0], residential: [0.0, 0.02, 0.0], port: [0.05, 0.01, 0.0] };
  P.biomeTint = function (x, z) { return TINT[this.biomeAt(x, z)] || TINT.hospital; };
  // can you stand here? (no stepping or jumping out over the sea; the pier and boats are fine)
  P.walkable = function (x, z, feetY) {
    if (this.portD(x, z) < this.seaD - 6) return true;
    return this.groundAt(x, z, feetY) > WATER_Y + 0.3;
  };

  P.buildSea = function () {
    const s = this.port.sx, t = this.port.sz, H2 = HALF + 2, SW = this.seaD - 28;
    const pts = [[s * H2, t * H2], [s * H2, t * (SW - H2)], [s * (SW - H2), t * H2]];
    const geo = new THREE.BufferGeometry();
    const pos = [], uv = [];
    for (const p of pts) { pos.push(p[0], WATER_Y, p[1]); uv.push(p[0] / 18, p[1] / 18); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const tex = this.waterTex = U.canvasTex(128, 128, (c) => {
      c.fillStyle = '#3a7a9a'; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.12})`; c.fillRect(Math.random() * 128, Math.random() * 128, 8 + Math.random() * 18, 1.5); }
      for (let i = 0; i < 200; i++) { c.fillStyle = 'rgba(10,40,60,.18)'; c.fillRect(Math.random() * 128, Math.random() * 128, 10 + Math.random() * 14, 2); }
    }, true);
    const mat = new THREE.MeshPhongMaterial({ map: tex, color: 0x7a929e, transparent: true, opacity: 0.9, shininess: 60, specular: 0x6a7c88, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    this.scene.add(m);
  };

  // ======================= structures =======================
  P.buildStructures = function () {
    const r = this.r;
    this.houseB = []; this.officeB = []; this.tentB = []; this.aptB = [];
    this.buildPort();
    for (const z of this.zones) {
      if (z.type === 'hospital') this.makeHospital(z.site.x, z.site.z, U.ri(r, 0, 3));
      else if (z.type === 'military') this.makeMilitary(z, z.site.x, z.site.z);
      else if (z.type === 'residential') this.makeResidential(z);
      else if (z.type === 'mall') this.makeMall(z.site.x, z.site.z, U.ri(r, 0, 3));
    }
    this.buildRoads();
    this.portExtras();
    for (const z of this.zones) this.zoneExtras(z);
    this.placeRoadVehicles();
    // rare items, 50/50 each: a GPU in a military tent (guarded by the boss), a golden statue in a house
    if (r() < 0.5 && this.tentB.length) {
      const t = U.pick(r, this.tentB);
      t.b.loot(0, 1.55, false, 0.9, 'gpu');
      const bp = t.b.pt(0, -0.6);
      this.bossSpawn = { x: bp.x, z: bp.z, y: t.b.baseY, boss: true, guard: true, roam: 2 };
    }
    if (r() < 0.5 && this.houseB.length) U.pick(r, this.houseB).loot(-3.4, 1.7, false, 0.5, 'statue');
    this.paintGround();
  };

  // random point inside a zone (shrunk by margin, clipped to the playable area)
  P.inZone = function (z, m) {
    const r = this.r;
    return { x: U.rr(r, Math.max(z.x0, -IN) + m, Math.min(z.x1, IN) - m), z: U.rr(r, Math.max(z.z0, -IN) + m, Math.min(z.z1, IN) - m) };
  };
  P.faceRot = function (x, z, tx, tz) {
    const dx = tx - x, dz = tz - z, fronts = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    let best = 0, bd = -Infinity;
    fronts.forEach((f, i) => { const d = f[0] * dx + f[1] * dz; if (d > bd) { bd = d; best = i; } });
    return best;
  };
  P.clearOfPlaced = function (x, z, rad) {
    for (const p of this.placed) if (Math.hypot(p.x - x, p.z - z) < p.r + rad) return false;
    return !this.inBuilding(x, z) && !this.inSeaZone(x, z, 3);
  };

  // ---------------- residential: a 2 x 2 grid of dense city blocks ----------------
  // Streets (asphalt) on a grid with raised pavements, lamp posts and parked cars. Each block has two
  // rows of buildings facing outwards onto the streets: family houses, 3-5 storey apartment blocks
  // (stairs up to the roof) and offices, with garden walls between the back yards.
  const GRID = 44, ROAD_W = 7, WALK = 2.2;
  P.makeResidential = function (zone) {
    const r = this.r;
    const hub = { x: U.clamp(zone.cx, -IN + GRID + 8, IN - GRID - 8), z: U.clamp(zone.cz, -IN + GRID + 8, IN - GRID - 8) };
    const nodes0 = this.roadNodes.length, spawn0 = this.indoorSpawns.length, loot0 = this.lootSpots.length;
    const offs = [-GRID, 0, GRID];
    // streets
    for (const o of offs) {
      this.roads.push({ x0: hub.x - GRID, z0: hub.z + o, x1: hub.x + GRID, z1: hub.z + o, w: ROAD_W });
      this.roads.push({ x0: hub.x + o, z0: hub.z - GRID, x1: hub.x + o, z1: hub.z + GRID, w: ROAD_W });
    }
    hub.gates = [];
    for (const a of offs) for (const b of offs) if (a !== 0 || b !== 0) { if (Math.abs(a) === GRID || Math.abs(b) === GRID) hub.gates.push({ x: hub.x + a, z: hub.z + b }); }
    // blocks
    const e = ROAD_W / 2 + WALK, kinds = ['rows', 'apt', 'apt', 'mixed', 'twin', 'rows', 'mixed'];
    let parks = r() < 0.35 ? 1 : 0, apts = 0;
    const blocks = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) blocks.push({ x0: hub.x + offs[i] + e, x1: hub.x + offs[i + 1] - e, z0: hub.z + offs[j] + e, z1: hub.z + offs[j + 1] - e });
    this.denseBuild = true;
    blocks.forEach((bl, bi) => {
      this.pavement(bl);
      let kind = U.pick(r, kinds);
      if (parks > 0 && bi === 3) { kind = 'park'; parks--; }
      if (bi === 3 && apts === 0 && kind !== 'park') kind = 'apt';
      apts += this.fillBlock(bl, kind);
    });
    this.denseBuild = false;
    this.streetDressing(hub, offs);
    // keep the loot / occupants of this many buildings in check
    const spawns = this.indoorSpawns.splice(spawn0);
    U.shuffle(r, spawns);
    this.indoorSpawns.push(...spawns.slice(0, U.ri(r, 5, 7)));
    const KEEP = { armor: 0.55, ammo: 0.6, grenade: 1, syringe: 0.8 };
    const spots = this.lootSpots.splice(loot0).filter((s) => {
      if (s.kind) return r() < (KEEP[s.kind] || 0.6);
      if (s.id === 'water' || s.id === 'sausage') return r() < 0.4;
      return r() < 0.45;
    });
    this.lootSpots.push(...spots);
    this.roadNodes.length = nodes0;
    // a few loose buildings out on the edge of town
    if (r() < 0.7) for (let t = 0; t < 200; t++) {
      const a = r() * Math.PI * 2, d = U.rr(r, GRID + 12, GRID + 20), x = hub.x + Math.cos(a) * d, z = hub.z + Math.sin(a) * d;
      if (this.zoneOf(x, z) === zone && this.makeShack(x, z, this.faceRot(x, z, hub.x, hub.z))) break;
    }
    zone.grid = { x0: hub.x - GRID - e, x1: hub.x + GRID + e, z0: hub.z - GRID - e, z1: hub.z + GRID + e };
    this.placed.push({ x: hub.x, z: hub.z, r: 4 });
    this.roadHubs.push(hub);
  };
  // raised concrete pavement ring around a block
  P.pavement = function (bl) {
    const h = this.heightAt((bl.x0 + bl.x1) / 2, (bl.z0 + bl.z1) / 2), y0 = h - 0.35, H = 0.5;
    const W = bl.x1 - bl.x0 + 2 * WALK, D = bl.z1 - bl.z0, cx = (bl.x0 + bl.x1) / 2, cz = (bl.z0 + bl.z1) / 2;
    this.solid('concrete', cx, y0, bl.z0 - WALK / 2, W, H, WALK);
    this.solid('concrete', cx, y0, bl.z1 + WALK / 2, W, H, WALK);
    this.solid('concrete', bl.x0 - WALK / 2, y0, cz, WALK, H, D);
    this.solid('concrete', bl.x1 + WALK / 2, y0, cz, WALK, H, D);
  };
  // fill one block with two rows of buildings facing outwards; returns how many apartment blocks it got
  P.fillBlock = function (bl, kind) {
    const r = this.r, alongX = r() < 0.5; // rows run along X (facing the N/S streets) or along Z
    const L0 = alongX ? bl.x0 : bl.z0, L1 = alongX ? bl.x1 : bl.z1;
    const S0 = alongX ? bl.z0 : bl.x0, S1 = alongX ? bl.z1 : bl.x1;
    const at = (u, v) => (alongX ? { x: u, z: v } : { x: v, z: u });
    const rotFront = alongX ? 0 : 3, rotBack = alongX ? 2 : 1; // front facing the street at S0 / S1
    if (kind === 'park') { this.makePark(bl); return 0; }
    const SIZE = { house: [8, 10], apt: [12, 14], office: [12, 16], shack: [4, 5] };
    const menu = {
      rows: ['house', 'house', 'house', 'house', 'gap'],
      apt: ['apt', 'house', 'house'],
      mixed: ['office', 'house', 'apt', 'house'],
      twin: ['apt', 'apt', 'house'],
    }[kind];
    let apts = 0;
    const deep = []; // north row intervals with deep buildings (to avoid back-to-back overlaps)
    for (const side of [0, 1]) {
      let u = L0 + 0.8;
      for (let n = 0; n < 6; n++) {
        let t = n === 0 && kind !== 'rows' ? menu[0] : U.pick(r, menu);
        if (side === 1 && t === 'office') t = 'house';
        if (t === 'gap') { u += U.rr(r, 3, 6); continue; }
        let [w, d] = SIZE[t];
        if (u + w > L1 - 0.5) { if (t !== 'house' && u + 8 <= L1 - 0.5) { t = 'house'; [w, d] = SIZE.house; } else break; }
        const mid = u + w / 2;
        if (side === 1 && t === 'apt' && deep.some((iv) => mid + w / 2 > iv[0] && mid - w / 2 < iv[1])) { t = 'house'; [w, d] = SIZE.house; }
        const v = side === 0 ? S0 + 0.9 + d / 2 : S1 - 0.9 - d / 2;
        const p = at(mid, v), rot = side === 0 ? rotFront : rotBack;
        let ok = false;
        if (t === 'house') ok = r() < 0.9 && this.makeHouse(p.x, p.z, rot);
        else if (t === 'apt') { ok = this.makeApartment(p.x, p.z, rot); if (ok) apts++; }
        else if (t === 'office') ok = this.makeOffice(p.x, p.z, rot);
        if (ok && side === 0 && d > 12) deep.push([mid - w / 2, mid + w / 2]);
        // garden wall behind houses
        if (ok && t === 'house' && r() < 0.7) {
          const wv = side === 0 ? v + d / 2 + 2.2 : v - d / 2 - 2.2, gp = at(mid, wv), h = this.heightAt(gp.x, gp.z);
          const gx = alongX ? w + 1.4 : 0.22, gz = alongX ? 0.22 : w + 1.4;
          const gap = r() < 0.5;
          if (gap) { // two pieces with a gate
            const half = (w + 1.4) / 2 - 0.6;
            for (const s of [-1, 1]) {
              const q = at(mid + s * (0.6 + half / 2), wv);
              this.solid('wall', q.x, h - 0.2, q.z, alongX ? half : 0.22, 1.85, alongX ? 0.22 : half, { col: U.pick(r, [0xb8a890, 0x9a8a7a, 0xc8c0b0]) });
            }
          } else this.solid('wall', gp.x, h - 0.2, gp.z, gx, 1.85, gz, { col: U.pick(r, [0xb8a890, 0x9a8a7a, 0xc8c0b0]) });
        }
        u += w + U.rr(r, 1.4, 2.6);
      }
    }
    // back-yard clutter
    for (let i = U.ri(r, 1, 3); i > 0; i--) {
      const p = at(U.rr(r, L0 + 2, L1 - 2), (S0 + S1) / 2 + U.rr(r, -1.5, 1.5));
      if (this.inBuilding(p.x, p.z)) continue;
      if (r() < 0.5) this.placeCrate(p.x, p.z);
      else this.dropSpot(r() < 0.3 ? 'ammo' : 'syringe', p.x, p.z);
    }
    return apts;
  };
  // small square: trees, benches, low walls and a kiosk
  P.makePark = function (bl) {
    const r = this.r, cx = (bl.x0 + bl.x1) / 2, cz = (bl.z0 + bl.z1) / 2, h = this.heightAt(cx, cz);
    this.solid('concrete', cx, h - 0.3, cz, 6, 0.75, 6);                 // fountain base
    this.solid('concrete', cx, h + 0.45, cz, 1.2, 1.4, 1.2, { visualOnly: false });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = cx + sx * 9, z = cz + sz * 9;
      this.solid('wall', x, h - 0.2, z + sz * 3, 7, 1.1, 0.4, { col: 0xa8a090 });   // low walls = cover
      this.solid('furn', x - sx * 3, h, z, 1.8, 0.45, 0.6, { col: 0x6a4a2a });      // bench
      this.placed.push({ x, z, r: 2 });
    }
    if (r() < 0.8) { // kiosk
      const x = cx + U.pick(r, [-1, 1]) * 11, z = cz + U.pick(r, [-1, 1]) * 2;
      this.solid('wall', x, h, z, 3, 2.6, 3, { col: 0x3a6a4a });
      this.solid('roof', x, h + 2.6, z, 3.6, 0.2, 3.6, { col: 0x2a2a2a });
      this.lootSpots.push({ x: x + 2.2, z, y: h + 0.05, exact: true, rich: false });
    }
    this.placed.push({ x: cx, z: cz, r: 4 });
  };
  // lamp posts along the pavements and cars parked at the kerb
  P.streetDressing = function (hub, offs) {
    const r = this.r, kerb = ROAD_W / 2 + 0.4, lamp = ROAD_W / 2 + WALK - 0.4;
    for (const o of offs) for (const horiz of [true, false]) {
      for (let t = -GRID + 8; t <= GRID - 8; t += 12) {
        if (Math.abs(t) < 6) continue; // keep junctions clear
        for (const s of [-1, 1]) {
          const x = horiz ? hub.x + t : hub.x + o + s * lamp, z = horiz ? hub.z + o + s * lamp : hub.z + t;
          if (this.inBuilding(x, z) || this.inSeaZone(x, z, 3)) continue;
          if (r() < 0.55) {
            const h = this.heightAt(x, z) + 0.15;
            this.solid('metal', x, h, z, 0.16, 5.4, 0.16);
            const ax = horiz ? 0 : -s * 0.7, az = horiz ? -s * 0.7 : 0;
            this.solid('metal', x + ax, h + 5.3, z + az, horiz ? 0.18 : 1.5, 0.12, horiz ? 1.5 : 0.18, { visualOnly: true });
          }
          if (r() < 0.22) { // parked car
            const px = horiz ? hub.x + t + 4 : hub.x + o + s * kerb * 0.62, pz = horiz ? hub.z + o + s * kerb * 0.62 : hub.z + t + 4;
            if (this.clearOfPlaced(px, pz, 2.4)) this.vehicle(r() < 0.75 ? 'car' : r() < 0.6 ? 'pickup' : 'boxtruck', px, pz, (horiz ? Math.PI / 2 : 0) + (r() < 0.5 ? 0 : Math.PI) + U.rr(r, -0.05, 0.05), U.pick(r, M.CAR_COLS));
          }
        }
      }
    }
  };

  // ---------------- hospital: 2 storeys inside a walled yard with 4 gates ----------------
  P.makeHospital = function (x, z, rot) {
    const r = this.r, W = 20, D = 30, hw = W / 2, hd = D / 2;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    const s = this.site(x, z, fw + 2, fd + 2, 4);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY);
    const T = 0.3, F2 = 3.4, H1 = 3.15, H2 = 3.1, wc = 0xeef2f4, iw = 0xf4f6f6, stripe = 0x3a7ab8;
    b.box('concrete', 0, s.lo - baseY - 0.4, 0, W, baseY - s.lo + 0.35, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0xd8dcd8);
    // ground floor shell
    b.wallX('wall', wc, -hd + T / 2, -hw, hw, 0, H1, T, [{ a: -1.6, b: 1.6, y0: 0, y1: 2.5 }, win(-8.5, -6), win(-5, -3), win(3, 5), win(6, 8.5)]);
    b.wallX('wall', wc, hd - T / 2, -hw, hw, 0, H1, T, [win(-8, -5), door(-0.8, 0.8), win(5, 8)]);
    const sideWins = [win(-12.5, -10.5), win(-5, -3), win(1, 3), win(7, 9), win(11.5, 13.5)];
    b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, 0, H1, T, sideWins);
    b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, 0, H1, T, sideWins);
    for (const lz of [-hd, hd]) b.vis('wall', 0, 2.6, lz + (lz < 0 ? -0.01 : 0.01), W + 0.02, 0.25, T + 0.02, stripe);
    // corridor walls with a door into every room; room dividers
    const roomZ = [[-7, -1], [-1, 5], [5, 11], [11, hd - T]];
    const doorsOn = roomZ.map(([a, c]) => door((a + c) / 2 - 0.6, (a + c) / 2 + 0.6));
    b.wallZ('wall', iw, -1.5, -7, hd - T, 0, H1, 0.15, doorsOn);
    b.wallZ('wall', iw, 1.5, -7, hd - T, 0, H1, 0.15, doorsOn);
    for (const zz of [-7, -1, 5, 11]) { b.wallX('wall', iw, zz, -hw + T, -1.5, 0, H1, 0.15, []); b.wallX('wall', iw, zz, 1.5, hw - T, 0, H1, 0.15, []); }
    // lobby: reception, waiting chairs, plants, stairs on the left
    b.box('furn', 4, 0, -11, 4, 1.05, 0.8, 0xc8ccd0); b.vis('furn', 4, 1.05, -11, 4.1, 0.05, 0.9, stripe);
    b.vis('furn', 3.4, 1.05, -10.9, 0.5, 0.35, 0.05, 0x111111);
    for (let i = 0; i < 4; i++) for (const zz of [-12.5, -10]) b.chair(-5.5 + i * 0.8, zz, -1);
    b.plant(-1.2, -14.3); b.plant(9.2, -14.3);
    const steps = 12, rise = F2 / steps, run = 0.4, stx = -8.9;
    for (let k = 1; k <= steps; k++) {
      b.box('floor', stx, 0, -14.4 + (k - 0.5) * run, 1.3, k * rise - 0.05, run + 0.02, 0xa8acb0);
      b.vis('floor', stx, k * rise - 0.05, -14.4 + (k - 0.5) * run, 1.32, 0.05, run + 0.04, 0x6a7078);
    }
    b.box('furn', stx + 0.7, 0, -14.4 + steps * run / 2, 0.05, 0.9 + F2 / 2, steps * run, 0x8a9096, true);
    // wards: two beds per room, curtain, cabinet; the last right-hand room is the pharmacy
    roomZ.forEach(([a, c], i) => {
      const mid = (a + c) / 2;
      for (const side of [-1, 1]) {
        const ox = side * 6;
        if (side === 1 && i === 3) { // pharmacy
          b.shelf(ox + 2.8, mid, 0.4, 3.0); b.counter(ox - 1.5, mid, 0.6, 2.4);
          b.syringe(ox - 1.5, mid - 0.6, 1.2); b.syringe(ox - 1.5, mid + 0.6, 1.2);
          b.loot(ox + 1.0, mid, true);
          continue;
        }
        b.hospitalBed(ox - 1.6, mid - 0.4); b.hospitalBed(ox + 1.6, mid - 0.4);
        b.curtain(ox, mid - 0.4, 2.2);
        b.cabinet(ox + side * 3.3, mid + 1.6);
        b.loot(ox - 1.6, mid - 0.4, r() < 0.5, 0.8);
        if (r() < 0.35) b.syringe(ox + side * 3.3, mid + 1.6, 1.5);
      }
    });
    // first-floor slab with the stair hole (x -9.7..-8.1, z -14.4..-9.6)
    const hx0 = -hw + T, hx1 = -8.1, hz0 = -14.5, hz1 = -9.5;
    b.box('floor', (hx1 + hw) / 2, H1, 0, hw - hx1, F2 - H1, D, 0xd8dcd8);
    b.box('floor', (hx0 + hx1) / 2 - T / 2, H1, (-hd + hz0) / 2, hx1 + hw, F2 - H1, hz0 + hd, 0xd8dcd8);
    b.box('floor', (hx0 + hx1) / 2 - T / 2, H1, (hz1 + hd) / 2, hx1 + hw, F2 - H1, hd - hz1, 0xd8dcd8);
    b.box('furn', hx1 + 0.04, F2, (hz0 + hz1) / 2 - 0.4, 0.08, 1.0, hz1 - hz0 - 0.8, 0x8a9096);
    b.box('furn', (hx0 + hx1) / 2, F2, hz0 - 0.04, hx1 - hx0, 1.0, 0.08, 0x8a9096);
    // upper floor shell
    b.wallX('wall', wc, -hd + T / 2, -hw, hw, F2, H2, T, [win(-8.5, -6), win(-4, -1), win(1, 4), win(6, 8.5)]);
    b.wallX('wall', wc, hd - T / 2, -hw, hw, F2, H2, T, [win(-8, -5), win(-1.5, 1.5), win(5, 8)]);
    b.wallZ('wall', wc, -hw + T / 2, -hd + T, hd - T, F2, H2, T, sideWins);
    b.wallZ('wall', wc, hw - T / 2, -hd + T, hd - T, F2, H2, T, sideWins);
    // operating theatre at the front (left part open to the stairs), open ward behind
    b.wallX('wall', iw, -7, -6.5, hw - T, F2, H2, 0.15, [door(0, 1.4)]);
    b.wallZ('wall', iw, -6.5, -hd + T, -7, F2, H2, 0.15, [door(-11, -9.8)]);
    const B2 = this.builder(x, z, rot, baseY + F2);
    B2.box('furn', 2, 0, -11.5, 0.9, 0.9, 2.1, 0x9aa4ac); B2.vis('furn', 2, 0.9, -11.5, 0.8, 0.06, 2.0, 0x6aa0b8);
    B2.vis('furn', 2, 2.3, -11.5, 0.9, 0.1, 0.9, 0xe0e0e0); B2.vis('furn', 2, 2.4, -11.5, 0.06, 0.7, 0.06, GREYC);
    B2.cabinet(8.8, -13.8); B2.cabinet(8.8, -12.9); B2.box('furn', 5.5, 0, -14.3, 1.6, 0.9, 0.5, 0xc8ccd0);
    B2.syringe(5.5, -14.3, 1.2);
    for (const lz of [-4.5, -1.2, 2.1, 5.4, 8.7, 12]) { B2.hospitalBed(-7.8, lz); B2.hospitalBed(7.8, lz); }
    for (const lz of [-2.8, 3.8, 10.4]) { B2.curtain(-6.8, lz, 1.4); B2.curtain(6.8, lz, 1.4); }
    B2.box('furn', 0, 0, 3, 1.2, 0.95, 4, 0xc8ccd0); // nurses' station
    B2.loot(0, 2.0, true, 1.2); B2.loot(-7.8, 2.1, r() < 0.5, 0.8); B2.loot(7.8, 8.7, r() < 0.5, 0.8); B2.loot(2, -11.5, true, 1.1);
    B2.syringe(0, 4.2, 1.2);
    // roof, parapet, red crosses, entrance canopy
    b.box('roof', 0, F2 + H2, 0, W + 0.3, 0.3, D + 0.3, 0x8a8e92);
    b.box('wall', 0, F2 + H2 + 0.3, -hd, W + 0.3, 0.8, 0.3, wc); b.box('wall', 0, F2 + H2 + 0.3, hd, W + 0.3, 0.8, 0.3, wc);
    b.box('wall', -hw, F2 + H2 + 0.3, 0, 0.3, 0.8, D, wc); b.box('wall', hw, F2 + H2 + 0.3, 0, 0.3, 0.8, D, wc);
    b.vis('furn', 0, F2 + H2 + 0.31, 4, 5, 0.03, 1.4, 0xd02020); b.vis('furn', 0, F2 + H2 + 0.31, 4, 1.4, 0.03, 5, 0xd02020);
    b.vis('furn', 0, 4.4, -hd - 0.06, 0.45, 1.5, 0.06, 0xd02020); b.vis('furn', 0, 4.92, -hd - 0.06, 1.5, 0.45, 0.06, 0xd02020);
    b.box('roof', 0, 2.75, -hd - 1.6, 6, 0.2, 3.2, 0xd8dcdc);
    b.box('furn', -2.8, 0, -hd - 3.0, 0.2, 2.75, 0.2, 0xd8dcdc); b.box('furn', 2.8, 0, -hd - 3.0, 0.2, 2.75, 0.2, 0xd8dcdc);
    b.frontSteps(0, -hd, 3.4);
    // yard wall with four gates
    const M2 = 10, ww = 0xd0ccc0, wy = s.lo - baseY - 0.4, wh = 2.9 - wy;
    b.wallX('wall', ww, -(hd + M2), -(hw + M2), hw + M2, wy, wh, 0.4, [{ a: -4.5, b: 4.5, y0: 0, y1: wh }]);
    b.wallX('wall', ww, hd + M2, -(hw + M2), hw + M2, wy, wh, 0.4, [{ a: -3, b: 3, y0: 0, y1: wh }]);
    b.wallZ('wall', ww, -(hw + M2), -(hd + M2), hd + M2, wy, wh, 0.4, [{ a: -3, b: 3, y0: 0, y1: wh }]);
    b.wallZ('wall', ww, hw + M2, -(hd + M2), hd + M2, wy, wh, 0.4, [{ a: -3, b: 3, y0: 0, y1: wh }]);
    // car park + ambulance
    for (let i = 0; i < 4; i++) if (r() < 0.8) b.vehicle('car', -15 + i * 2.8, -20.5, r() < 0.5 ? 0 : Math.PI, U.pick(r, M.CAR_COLS));
    b.vehicle('ambulance', 7.5, -20, Math.PI / 2 * (r() < 0.5 ? 1 : -1));
    if (r() < 0.3) b.drop('ammo', 5.5, -12.5);
    if (r() < 0.2) B2.drop('armor', -3, 0);
    // occupants
    b.enemy(0, -9, 0, 3); if (r() < 0.6) b.enemy(0, 6, 0, 4);
    B2.enemy(0, -1, 0, 4); if (r() < 0.6) B2.enemy(3, -11, 0, 2);
    // driveway through the front gate + hub just outside it
    const hub = b.pt(0, -(hd + M2) - 9), gate = b.pt(0, -hd - 3.5);
    this.roads.push({ x0: hub.x, z0: hub.z, x1: gate.x, z1: gate.z, w: 6 });
    this.roadHubs.push(hub);
    const c1 = b.pt(-(hw + M2), -(hd + M2)), c2 = b.pt(hw + M2, hd + M2);
    this.compounds.push({ type: 'hospital', x0: Math.min(c1.x, c2.x), x1: Math.max(c1.x, c2.x), z0: Math.min(c1.z, c2.z), z1: Math.max(c1.z, c2.z) });
    this.placed.push({ x, z, r: Math.hypot(hw + M2, hd + M2) + 2 });
    return true;
  };
  const GREYC = 0x8a8f96;
  function door(a, b) { return { a, b, y0: 0, y1: 2.15 }; }
  function win(a, b, y0, y1) { return { a, b, y0: y0 === undefined ? 0.9 : y0, y1: y1 === undefined ? 2.0 : y1 }; }

  // ---------------- mall: 3 storeys of shops around a central corridor + a car park ----------------
  const STORE_TYPES = ['electronics', 'grocery', 'hardware', 'jewelry', 'clothing', 'pharmacy', 'cafe'];
  const STORE_COLS = { gun: 0x3a4a2a, electronics: 0x2a4a8a, grocery: 0x2a7a3a, hardware: 0xc87a1a, jewelry: 0xb8962a, clothing: 0x8a2a6a, pharmacy: 0x2a9a8a, cafe: 0x7a4a2a };
  const MALL_GUNS = ['handgun', 'glock', 'glock', 'mp5', 'mp5', 'ak', 'm4', 'scar', 'spear', 'sniper'];
  P.makeMall = function (sx0, sz0, rot) {
    const r = this.r, W = 36, D = 24, hw = W / 2, hd = D / 2, FH = 3.6, SL = 0.3, T = 0.3;
    // the building sits behind the car park: building = local +Z of the site, car park = local -Z
    const c = this.builder(sx0, sz0, rot, 0).pt(0, 12), x = c.x, z = c.z;
    const fw = rot % 2 ? hd : hw, fd = rot % 2 ? hw : hd;
    const s = this.site(x, z, fw + 1, fd + 1, 4);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY);
    const wc = 0xa02626, iw = 0xe6e2da, acc = 0xeeeeee; // parapet red, bands white
    b.box('concrete', 0, s.lo - baseY - 0.4, 0, W, baseY - s.lo + 0.35, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0xc8c8c4);
    // floor slabs with stair holes, railings, two stair flights in the east end hall
    const holeA = { x0: 13.6, x1: 15.2, z0: -7.2, z1: -1.6 }, holeB = { x0: 15.8, x1: 17.4, z0: 1.6, z1: 7.2 };
    const slab = (ly, h) => {
      const col = 0xb8bcc0;
      b.box('floor', (-hw + h.x0) / 2, ly - SL, 0, h.x0 + hw, SL, D, col);
      b.box('floor', (h.x1 + hw) / 2, ly - SL, 0, hw - h.x1, SL, D, col);
      b.box('floor', (h.x0 + h.x1) / 2, ly - SL, (-hd + h.z0) / 2, h.x1 - h.x0, SL, h.z0 + hd, col);
      b.box('floor', (h.x0 + h.x1) / 2, ly - SL, (h.z1 + hd) / 2, h.x1 - h.x0, SL, hd - h.z1, col);
    };
    const rail = (ly, h) => {
      b.box('furn', h.x0 - 0.04, ly, (h.z0 + h.z1) / 2, 0.08, 1.0, h.z1 - h.z0, 0x555a60);
      b.box('furn', h.x1 + 0.04, ly, (h.z0 + h.z1) / 2, 0.08, 1.0, h.z1 - h.z0, 0x555a60);
      b.box('furn', (h.x0 + h.x1) / 2, ly, h.z0 - 0.04, h.x1 - h.x0 + 0.16, 1.0, 0.08, 0x555a60);
    };
    const flight = (stx, z0, ly) => {
      const n = 13, rise = FH / n, run = 0.4;
      for (let k = 1; k <= n; k++) {
        b.box('floor', stx, ly, z0 + (k - 0.5) * run, 1.4, k * rise - 0.05, run + 0.02, 0x9a9ea2);
        b.vis('floor', stx, ly + k * rise - 0.05, z0 + (k - 0.5) * run, 1.42, 0.05, run + 0.04, 0x5a5048);
      }
    };
    slab(FH, holeA); slab(2 * FH, holeB);
    rail(FH, holeA); rail(2 * FH, holeB);
    flight(14.4, -7.0, 0); flight(16.6, 1.8, FH);
    // shop types for 24 units: always one gun shop (sometimes two)
    const stores = ['gun'];
    if (r() < 0.3) stores.push('gun');
    while (stores.length < 24) stores.push(U.pick(r, STORE_TYPES));
    for (let i = stores.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = stores[i]; stores[i] = stores[j]; stores[j] = t; }
    const xs = [-hw + T, -10, -2.25, 5.5, 13];
    for (let f = 0; f < 3; f++) {
      const ly = f * FH, h = FH - SL;
      const fc = f % 2 === 0 ? 0x24428a : 0xa02626; // outer walls: blue / red / blue floors
      const fr = [win(-16.5, -11.5, 0.5, 2.8), win(-8.5, -3.5, 0.5, 2.8), win(-1, 4, 0.5, 2.8), win(7, 12, 0.5, 2.8)];
      fr.push(f === 0 ? { a: 14, b: 17.2, y0: 0, y1: 2.6 } : win(14, 17, 1, 2.6));
      b.wallX('wall', fc, -hd + T / 2, -hw, hw, ly, h, T, fr);
      const bk = [win(-15, -12), win(-7, -4), win(1, 4), win(8, 11)];
      bk.push(f === 0 ? door(15, 16.6) : win(14.5, 16.5));
      b.wallX('wall', fc, hd - T / 2, -hw, hw, ly, h, T, bk);
      b.wallZ('wall', fc, -hw + T / 2, -hd + T, hd - T, ly, h, T, f === 0 ? [door(-1.4, 1.4)] : [win(-1.2, 1.2)]);
      b.wallZ('wall', fc, hw - T / 2, -hd + T, hd - T, ly, h, T, [win(-10, -8), win(8, 10)]);
      if (f > 0) { b.vis('wall', 0, ly - 0.15, -hd - 0.01, W + 0.02, 0.3, T + 0.04, acc); b.vis('wall', 0, ly - 0.15, hd + 0.01, W + 0.02, 0.3, T + 0.04, acc); } // white band between floors
      // shop partitions + shopfronts with wide openings onto the corridor (z -2..2)
      for (let i = 1; i < xs.length; i++) { b.wallZ('wall', iw, xs[i], -hd + T, -2, ly, h, 0.15, []); b.wallZ('wall', iw, xs[i], 2, hd - T, ly, h, 0.15, []); }
      const gaps = [];
      for (let i = 0; i < 4; i++) { const m = (xs[i] + xs[i + 1]) / 2; gaps.push({ a: m - 2, b: m + 2, y0: 0, y1: 2.6 }); }
      b.wallX('wall', iw, -2, -hw + T, 13, ly, h, 0.15, gaps);
      b.wallX('wall', iw, 2, -hw + T, 13, ly, h, 0.15, gaps);
      for (let i = 0; i < 4; i++) for (const side of [-1, 1]) this.mallStore(b, ly, xs[i] + 0.1, xs[i + 1] - 0.1, side, stores.pop());
      // benches + plants in the corridor
      b.box('furn', -6, ly, 0, 1.6, 0.45, 0.5, 0x6a5a4a);   // bench
      b.box('furn', 1.6, ly, 0, 0.5, 0.45, 0.5, 0x8a4a2a); b.vis('furn', 1.6, ly + 0.45, 0, 0.6, 0.7, 0.6, 0x2f5a2a); // planter
      b.vis('furn', 9.2, ly, 0, 0.5, 0.9, 0.5, 0x3a3a3a);    // bin
    }
    // roof, parapet, entrance canopy, big sign
    b.box('roof', 0, 3 * FH - SL, 0, W + 0.3, 0.3, D + 0.3, 0x5e6266);
    b.box('wall', 0, 3 * FH, -hd, W + 0.3, 0.8, 0.3, wc); b.box('wall', 0, 3 * FH, hd, W + 0.3, 0.8, 0.3, wc);
    b.box('wall', -hw, 3 * FH, 0, 0.3, 0.8, D, wc); b.box('wall', hw, 3 * FH, 0, 0.3, 0.8, D, wc);
    b.box('roof', 15.6, 2.8, -hd - 1.6, 4.6, 0.2, 3.2, 0xd8d4cc);
    b.box('furn', 13.6, 0, -hd - 3.0, 0.2, 2.8, 0.2, 0xd8d4cc); b.box('furn', 17.6, 0, -hd - 3.0, 0.2, 2.8, 0.2, 0xd8d4cc);
    b.frontSteps(15.6, -hd, 3.2);
    const signTex = U.canvasTex(512, 128, (cx) => {
      cx.fillStyle = '#5a1414'; cx.fillRect(0, 0, 512, 128);
      cx.fillStyle = '#f0c040'; cx.font = 'bold 92px sans-serif'; cx.textAlign = 'center'; cx.fillText('MALL', 256, 100);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshLambertMaterial({ map: signTex, side: THREE.DoubleSide }));
    const sp = b.pt(0, -hd - 0.05);
    sign.position.set(sp.x, baseY + 3 * FH + 2.0, sp.z);
    sign.rotation.y = this.rotYaw(rot, Math.PI);
    this.scene.add(sign);
    b.box('metal', -3.5, 3 * FH + 0.8, -hd + 0.3, 0.15, 0.8, 0.15, undefined); b.box('metal', 3.5, 3 * FH + 0.8, -hd + 0.3, 0.15, 0.8, 0.15, undefined);
    // car park in front: painted bays, parked cars, lamp posts
    const ground = (lx, lz) => { const p = b.pt(lx, lz); return this.heightAt(p.x, p.z) - baseY; };
    const rows = [-hd - 5.5, -hd - 11, -hd - 22];
    for (const rz of rows) {
      for (let i = 0; i <= 14; i++) { const lx = -18.9 + i * 2.7; b.vis('furn', lx, ground(lx, rz) + 0.02, rz, 0.1, 0.02, 5, 0xe8e8e0); }
      for (let i = 0; i < 14; i++) if (r() < 0.45) b.vehicle(r() < 0.8 ? 'car' : 'pickup', -17.55 + i * 2.7, rz, r() < 0.5 ? 0 : Math.PI, U.pick(r, M.CAR_COLS));
    }
    for (const [lx, lz] of [[-12, -hd - 16.5], [12, -hd - 16.5], [-12, -hd - 27], [12, -hd - 27]]) {
      const g = ground(lx, lz);
      b.box('metal', lx, g - 0.2, lz, 0.18, 7.2, 0.18, undefined);
      b.vis('furn', lx, g + 7, lz, 1.2, 0.18, 0.4, 0xd8d8c8);
    }
    // loot that isn't in a shop + occupants
    if (r() < 0.4) b.drop('ammo', 15.6, 3.5);
    b.enemy(0, 0, 0, 6); if (r() < 0.7) b.enemy(-6, 0, FH, 6); if (r() < 0.6) b.enemy(6, 0, 2 * FH, 6); if (r() < 0.5) b.enemy(15.6, -4, 0, 3);
    // road into the car park, area markers
    const hub = b.pt(0, -hd - 37), lot = b.pt(0, -hd - 29);
    this.roads.push({ x0: hub.x, z0: hub.z, x1: lot.x, z1: lot.z, w: 6 });
    this.roadHubs.push(hub);
    const c1 = b.pt(-21, -hd - 30), c2 = b.pt(21, -hd - 1);
    this.compounds.push({ type: 'parking', x0: Math.min(c1.x, c2.x), x1: Math.max(c1.x, c2.x), z0: Math.min(c1.z, c2.z), z1: Math.max(c1.z, c2.z) });
    this.placed.push({ x: sx0, z: sz0, r: 36 });
    return true;
  };
  // shop name sign facing the corridor (canvas text, one material per shop type per map)
  const STORE_NAMES = { gun: 'GUN SHOP', electronics: 'ELECTRONICS', grocery: 'GROCERY', hardware: 'HARDWARE', jewelry: 'JEWELRY', clothing: 'CLOTHING', pharmacy: 'PHARMACY', cafe: 'CAFÉ' };
  P.mallSign = function (B, lx, ly, lz, side, type, col, width) {
    this._signMats = this._signMats || {};
    if (!this._signMats[type]) {
      const hex = '#' + col.toString(16).padStart(6, '0');
      const tex = U.canvasTex(256, 64, (c) => {
        c.fillStyle = hex; c.fillRect(0, 0, 256, 64);
        c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 54, 256, 10);
        c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText(STORE_NAMES[type] || type.toUpperCase(), 128, 44);
      });
      this._signMats[type] = new THREE.MeshLambertMaterial({ map: tex, emissive: 0x222222 });
    }
    const p = B.pt(lx, lz), m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(width, 4.2), 0.55), this._signMats[type]);
    m.position.set(p.x, B.baseY + ly, p.z);
    m.rotation.y = this.rotYaw(B.rot, side < 0 ? 0 : Math.PI); // face the corridor
    this.scene.add(m);
  };
  // one shop unit. side -1 = shop on the front side of the corridor, +1 = back side
  P.mallStore = function (b, ly, x0, x1, side, type) {
    const r = this.r, B = this.builder(b.cx, b.cz, b.rot, b.baseY + ly), w = x1 - x0, mid = (x0 + x1) / 2;
    const Z = (d) => side * (2 + d);            // d = metres in from the shopfront
    const col = STORE_COLS[type] || 0x666666;
    this.mallSign(B, mid, 2.62 + 0.27, side * 2 - side * 0.11, side, type, col, w - 1.4);  // name sign over the opening
    B.vis('furn', mid, 0.005, Z(5), w - 0.4, 0.01, 9.4, type === 'jewelry' ? 0x2a2a3a : 0x8a8478); // floor finish
    const shelfBack = () => B.shelf(mid, Z(9.3), w - 1.4, 0.45);
    switch (type) {
      case 'gun': {
        B.vis('furn', mid, 0.9, Z(9.6), w - 1, 1.6, 0.06, 0x2a2018);           // wall rack board
        for (let i = 0; i < 4; i++) B.vis('furn', x0 + 1.2 + i * (w - 2.4) / 3, 1.3, Z(9.5), 0.9, 0.08, 0.1, 0x111111);
        B.box('furn', mid, 0, Z(4.5), w - 3, 0.95, 0.8, 0x3a3a3a);              // glass counter
        B.vis('furn', mid, 0.95, Z(4.5), w - 3, 0.04, 0.8, 0x9ab8c0);
        const n = U.ri(r, 2, 3);
        for (let i = 0; i < n; i++) B.drop('weapon', x0 + 1.8 + i * (w - 3.6) / Math.max(1, n - 1), Z(4.5), 1.1, U.pick(r, MALL_GUNS));
        B.drop('ammo', x0 + 1.2, Z(7.5)); B.drop('ammo', x1 - 1.2, Z(7.5));
        if (r() < 0.35) B.drop('grenade', mid, Z(7.8));
        if (r() < 0.5) B.drop('armor', mid - 1.5, Z(2.5));
        break;
      }
      case 'electronics':
        shelfBack();
        for (let i = 0; i < 3; i++) B.vis('furn', x0 + 1.5 + i * (w - 3) / 2, 1.0, Z(9.0), 1.0, 0.6, 0.05, 0x101418);
        B.counter(mid, Z(4.5), w - 3, 0.7);
        B.loot(mid - 1.2, Z(4.5), true, 1.0, 'phone'); B.loot(mid + 1.2, Z(4.5), false, 1.0, 'battery');
        if (r() < 0.6) B.loot(mid, Z(4.5), true, 1.0, r() < 0.5 ? 'phone' : 'battery');
        break;
      case 'grocery':
        shelfBack();
        B.fridge(x0 + 0.6, Z(3)); B.fridge(x0 + 0.6, Z(4.2)); B.fridge(x0 + 0.6, Z(5.4));
        B.box('furn', mid + 0.8, 0, Z(5), 0.6, 1.3, 4, 0xc8c8c0);               // centre gondola
        B.food(mid + 0.8, Z(3.8), 1.6); B.food(mid + 0.8, Z(6.2), 1.6); B.food(x1 - 0.8, Z(2.5));
        if (r() < 0.6) B.food(x0 + 1.6, Z(7.5));
        break;
      case 'hardware':
        shelfBack();
        B.box('furn', mid, 0, Z(5), w - 3, 0.95, 0.7, 0x7a6a4a);
        for (let i = 0; i < 3; i++) B.loot(x0 + 1.6 + i * (w - 3.2) / 2, Z(5), false, 1.0, U.pick(r, ['hammer', 'metal', 'timber', 'spray', 'nails', 'tape', 'rope']));
        break;
      case 'jewelry':
        for (const d of [3, 6]) { B.box('furn', mid, 0, Z(d), w - 2.4, 1.0, 0.7, 0x3a3a48); B.vis('furn', mid, 1.0, Z(d), w - 2.4, 0.04, 0.7, 0xa8d0d8); }
        B.loot(mid - 1, Z(3), true, 1.1); B.loot(mid + 1, Z(6), true, 1.1, r() < 0.35 ? 'gold' : 'phone');
        break;
      case 'clothing':
        for (const d of [3.5, 6.5]) {
          B.vis('furn', mid, 1.4, Z(d), w - 2.6, 0.04, 0.04, 0x888888);
          for (let i = 0; i < 6; i++) B.vis('furn', x0 + 1.5 + i * (w - 3) / 5, 0.5, Z(d), 0.35, 0.9, 0.08, U.pick(r, [0x2a3a6a, 0x6a2a2a, 0xd8d8d8, 0x3a3a3a, 0x6a6a2a]));
        }
        B.box('furn', x1 - 1, 0, Z(8.8), 0.5, 1.8, 0.5, 0xd8c8b8);              // mannequin
        B.loot(x0 + 1, Z(8.8), false, 0.3, 'rope'); if (r() < 0.6) B.loot(x0 + 2.2, Z(8.8), false, 0.3, 'tape');
        if (r() < 0.35) B.drop('armor', mid, Z(8.5));
        break;
      case 'pharmacy':
        B.shelf(mid, Z(9.3), w - 1.4, 0.45);
        B.counter(mid, Z(4), w - 3, 0.7);
        B.syringe(mid - 1, Z(4), 1.1); if (r() < 0.6) B.syringe(mid + 1, Z(4), 1.1);
        if (r() < 0.4) B.food(mid, Z(4), 1.1);
        break;
      default: // cafe
        B.counter(mid, Z(8.6), w - 2, 0.7);
        for (const [u, d] of [[-1.6, 3.5], [1.6, 3.5], [0, 6]]) { B.table(mid + u, Z(d), 0.9, 0.9, 0x6a4a2a); B.chair(mid + u - 0.7, Z(d), 1); B.chair(mid + u + 0.7, Z(d), -1); }
        B.food(mid, Z(8.6), 1.1); if (r() < 0.6) B.food(mid + 1.5, Z(8.6), 1.1);
        break;
    }
  };

  // ---------------- military base: fenced compound, towers, tents, vehicles ----------------
  P.fenceLine = function (x0, z0, x1, z1, gaps) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const fixed = alongX ? z0 : x0, PANEL = 3, H = 2.4;
    for (let a = a0; a < a1 - 0.1; a += PANEL) {
      const b = Math.min(a + PANEL, a1), mid = (a + b) / 2;
      if ((gaps || []).some((g) => mid > g[0] && mid < g[1])) continue;
      const x = alongX ? mid : fixed, z = alongX ? fixed : mid;
      const y0 = Math.min(this.heightAt(alongX ? a : x, alongX ? z : a), this.heightAt(alongX ? b : x, alongX ? z : b)) - 0.2;
      this.solid('fence', x, y0, z, alongX ? b - a : 0.05, H, alongX ? 0.05 : b - a, { flags: { bullet: false, sight: false } });
      const px = alongX ? a : x, pz = alongX ? z : a;
      this.solid('metal', px, y0, pz, 0.08, H + 0.15, 0.08, { visualOnly: true });
      this.solid('metal', x, y0 + H, z, alongX ? b - a : 0.04, 0.04, alongX ? 0.04 : b - a, { visualOnly: true });
    }
  };
  P.makeMilitary = function (zone, cx, cz) {
    const r = this.r, HW = 34, HD = 28;
    // central lane from the gate (roads avoid nothing here, other things avoid the road)
    const hub = { x: cx, z: cz - HD - 9 };
    this.roads.push({ x0: hub.x, z0: hub.z, x1: cx, z1: cz + 4, w: 6 });
    this.roadHubs.push(hub);
    // perimeter fence with a front and back gate
    this.fenceLine(cx - HW, cz - HD, cx + HW, cz - HD, [[cx - 5, cx + 5]]);
    this.fenceLine(cx - HW, cz + HD, cx + HW, cz + HD, [[cx - 4, cx + 4]]);
    this.fenceLine(cx - HW, cz - HD, cx - HW, cz + HD, []);
    this.fenceLine(cx + HW, cz - HD, cx + HW, cz + HD, []);
    // guard towers near the corners, stairs pointing inwards
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (r() < 0.2) continue;
      this.tryTower(cx + sx * (HW - 6), cz + sz * (HD - 13), [-sx, 0]);
    }
    // tents in two columns either side of the lane
    let nt = U.ri(r, 3, 4);
    for (let t = 0; t < 200 && nt > 0; t++) {
      const x = cx + (r() < 0.5 ? -1 : 1) * U.rr(r, 9, 22), z = cz + U.rr(r, -HD + 8, HD - 8);
      if (this.makeTent(x, z, r() < 0.5 ? 1 : 3)) nt--;
    }
    // vehicles
    let nv = U.ri(r, 3, 5);
    for (let t = 0; t < 200 && nv > 0; t++) {
      const x = cx + U.rr(r, -HW + 5, HW - 5), z = cz + U.rr(r, -HD + 5, HD - 5);
      if (!this.free(x, z, 4)) continue;
      this.vehicle(U.pick(r, ['jeep', 'jeep', 'mtruck', 'apc']), x, z, U.ri(r, 0, 3) * Math.PI / 2 + U.rr(r, -0.15, 0.15));
      nv--;
    }
    // containers, sandbag walls, crates
    for (let i = U.ri(r, 2, 3), t = 0; i > 0 && t < 100; t++) if (this.placeContainer(cx + U.rr(r, -HW + 6, HW - 6), cz + U.rr(r, -HD + 6, HD - 6), [0x4f5a32, 0x6a6a5a, 0x5a5040])) i--;
    for (let i = U.ri(r, 4, 6), t = 0; i > 0 && t < 100; t++) if (this.placeSandbags(cx + U.rr(r, -HW + 4, HW - 4), cz + U.rr(r, -HD + 4, HD - 4))) i--;
    for (let i = U.ri(r, 5, 8), t = 0; i > 0 && t < 120; t++) if (this.placeCrate(cx + U.rr(r, -HW + 3, HW - 3), cz + U.rr(r, -HD + 3, HD - 3))) i--;
    // ammo boxes lying around the yard, sometimes a grenade (never guaranteed)
    for (let i = U.ri(r, 4, 7), t = 0; i > 0 && t < 80; t++) if (this.dropSpot('ammo', cx + U.rr(r, -HW + 3, HW - 3), cz + U.rr(r, -HD + 3, HD - 3))) i--;
    if (r() < 0.5) for (let t = 0; t < 40; t++) if (this.dropSpot('grenade', cx + U.rr(r, -HW + 3, HW - 3), cz + U.rr(r, -HD + 3, HD - 3))) break;
    this.compounds.push({ type: 'military', x0: cx - HW, x1: cx + HW, z0: cz - HD, z1: cz + HD });
    this.placed.push({ x: cx, z: cz, r: Math.hypot(HW, HD) + 2 });
    zone.compound = { x0: cx - HW, x1: cx + HW, z0: cz - HD, z1: cz + HD };
  };
  // large tent 8 x 5 m: canvas walls, open front, peaked roof, cots, a table
  P.makeTent = function (x, z, rot) {
    const W = 8, D = 5, hw = W / 2, hd = D / 2;
    if (!this.free(x, z, Math.hypot(hw, hd) + 0.5)) return false;
    const s = this.site(x, z, rot % 2 ? hd : hw, rot % 2 ? hw : hd, 1.2);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.1, b = this.builder(x, z, rot, baseY), cv = 0x6a7048, H = 2.1, T = 0.08;
    b.box('floor', 0, s.lo - baseY - 0.2, 0, W, baseY - s.lo + 0.2, D, 0x6a5a40);
    b.wallX('canvas', cv, -hd + T / 2, -hw, hw, 0, H, T, [{ a: -1.2, b: 1.2, y0: 0, y1: H }]);
    b.wallX('canvas', cv, hd - T / 2, -hw, hw, 0, H, T, []);
    b.wallZ('canvas', cv, -hw + T / 2, -hd + T, hd - T, 0, H, T, []);
    b.wallZ('canvas', cv, hw - T / 2, -hd + T, hd - T, 0, H, T, []);
    const roof = M.prism(W + 0.4, D + 0.5, 1.5, 0x5f6640);
    roof.position.set(x, baseY + H, z);
    roof.rotation.y = rot % 2 ? Math.PI / 2 : 0;
    this.scene.add(roof);
    // cots along the side walls, a table with a radio at the back
    for (const lx of [-3.0, -1.6, 1.6, 3.0]) {
      b.box('furn', lx, 0, -0.4, 0.75, 0.38, 1.9, 0x4a5030);
      b.vis('furn', lx, 0.38, -0.4, 0.7, 0.08, 1.8, 0x6a7a4a);
    }
    b.table(0, 1.55, 1.6, 0.8, 0x6a5a3a);
    b.vis('furn', 0.55, 0.76, 1.6, 0.35, 0.2, 0.25, 0x2a3020);
    b.box('crate', -3.2, 0, 1.8, 0.7, 0.7, 0.7);
    b.loot(-3.2, 1.8, r() < 0.4, 1.0);
    if (r() < 0.5) b.loot(1.6, -0.4, r() < 0.3, 0.6);
    if (r() < 0.55) b.drop('ammo', -3.0, -0.4, 0.5);      // on a cot
    if (r() < 0.3) b.drop('ammo', 3.0, -1.0, 0.5);
    if (r() < 0.3) b.drop('grenade', 1.6, 1.0);
    if (r() < 0.2) b.drop('armor', 3.0, 1.6);
    if (r() < 0.35) b.enemy(0, -0.5, 0, 1.5);
    this.tentB.push({ b });
    return true;
  };

  // ---------------- port: pier, boats, fishing house ----------------
  P.buildPort = function () {
    const r = this.r, port = this.port, sx = port.sx, sz = port.sz;
    const H = port.house;
    const rot = this.faceRot(H.x, H.z, 0, 0); // door faces inland
    this.makeFishHouse(H.x, H.z, rot);
    // pier along X, heading out to sea
    const pz = sz * 132, step = 0.5;
    let xs = sx * 100;
    for (let i = 0; i < 300 && this.heightAt(xs, pz) > 0.35; i++) xs += sx * step;
    const L = 40, x0 = xs - sx * 3, x1 = xs + sx * L, deckTop = 0.45;
    const mx = (x0 + x1) / 2, len = Math.abs(x1 - x0);
    this.solid('floor', mx, deckTop - 0.3, pz, len, 0.3, 3.2, { col: 0x9a7a52 });
    for (let k = 0; k <= len; k += 4) for (const s of [-1, 1]) this.solid('wood', x0 + sx * k, -5.5, pz + s * 1.5, 0.3, deckTop - 0.3 + 5.5, 0.3, { visualOnly: true });
    for (let k = 4; k <= len; k += 8) { const bx = x0 + sx * k; this.solid('metal', bx, deckTop, pz + 1.45, 0.25, 0.4, 0.25, { visualOnly: true }); this.solid('metal', bx, deckTop, pz - 1.45, 0.25, 0.4, 0.25, { visualOnly: true }); }
    // lamp posts
    for (const k of [6, 22, 38]) { const bx = x0 + sx * k; this.solid('metal', bx, deckTop, pz - 1.5, 0.1, 3, 0.1, { visualOnly: true }); this.solid('furn', bx, deckTop + 3, pz - 1.3, 0.3, 0.15, 0.5, { visualOnly: true, col: 0xf0e8b0 }); }
    this.pier = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z: pz };
    for (let k = 0; k < len; k += 6) this.placed.push({ x: x0 + sx * k, z: pz, r: 4 });
    // boats moored alongside
    const nb = U.ri(r, 1, 2);
    for (let i = 0; i < nb; i++) {
      const bxp = xs + sx * (16 + i * 14), side = i % 2 ? -1 : 1, bzp = pz + side * 3.5;
      const boat = M.vehicle('boat');
      boat.position.set(bxp, WATER_Y - 0.45, bzp);
      boat.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(boat);
      this.addBox(bxp, WATER_Y - 1, bzp, 6.2, 3, 2.8); // you can't walk onto boats / through them
    }
    // hub inland of the house so the port is linked to the road network
    const hb = { x: H.x - sx * 20, z: H.z - sz * 20 };
    this.roadHubs.push(hb);
    this.roadGroups.push({ hub: hb, nodes: this.roadNodes.slice(-1) });
  };
  // quay clutter: placed after the roads so it never blocks them
  P.portExtras = function () {
    const r = this.r, sx = this.port.sx, sz = this.port.sz, H = this.port.house;
    for (let i = U.ri(r, 2, 3), t = 0; i > 0 && t < 120; t++) {
      const x = H.x + sx * U.rr(r, -18, 8), z = H.z + sz * U.rr(r, -25, -8);
      if (this.placeContainer(x, z, [0x2a4f8a, 0x9b2a22, 0xb87a1a, 0x3a6a32])) i--;
    }
    for (let i = U.ri(r, 4, 7), t = 0; i > 0 && t < 120; t++) if (this.placeCrate(H.x + U.rr(r, -20, 20), H.z + U.rr(r, -20, 20))) i--;
    for (let t = 0; t < 60; t++) {
      const x = H.x + U.rr(r, -14, 14), z = H.z + U.rr(r, -14, 14);
      if (this.free(x, z, 3.2)) { this.vehicle(r() < 0.5 ? 'pickup' : 'boxtruck', x, z, U.ri(r, 0, 3) * Math.PI / 2, U.pick(r, M.CAR_COLS)); break; }
    }
  };
  // fishing house 7 x 9 m, one storey, wooden
  P.makeFishHouse = function (x, z, rot) {
    const W = 7, D = 9, hw = W / 2, hd = D / 2;
    const s = this.site(x, z, rot % 2 ? hd : hw, rot % 2 ? hw : hd, 2.5);
    if (!s) return false;
    this.claim(x, z, hw, hd, rot);
    const r = this.r, baseY = s.hi + 0.3, b = this.builder(x, z, rot, baseY), H = 2.8, T = 0.15, wc = 0x8aa4b8;
    b.box('wood', 0, s.lo - baseY - 0.3, 0, W, baseY - s.lo + 0.25, D);
    b.box('floor', 0, -0.05, 0, W - 0.1, 0.05, D - 0.1, 0x9a8462);
    b.wallX('floor', wc, -hd + T / 2, -hw, hw, 0, H, T, [door(-0.6, 0.6), win(-2.8, -1.5), win(1.5, 2.8)]);
    b.wallX('floor', wc, hd - T / 2, -hw, hw, 0, H, T, [win(-1.0, 1.0)]);
    b.wallZ('floor', wc, -hw + T / 2, -hd + T, hd - T, 0, H, T, [win(-1.5, 0.5)]);
    b.wallZ('floor', wc, hw - T / 2, -hd + T, hd - T, 0, H, T, [win(0.5, 2.5)]);
    b.box('roof', 0, H, 0, W + 0.6, 0.18, D + 0.6, 0x4a5a6a);
    b.box('roof', 0, H + 0.18, 0, W - 2, 0.3, D + 0.6, 0x4a5a6a);
    b.vis('furn', 0, 2.2, -hd - 0.06, 2.4, 0.5, 0.06, 0x1a4a7a); // sign board
    // inside: counter with fish, freezer chest, nets, barrels, rods, crates
    b.counter(-2.3, 0, 0.7, 3.2);
    for (let i = 0; i < 4; i++) b.vis('furn', -2.3, 0.93, -1.0 + i * 0.6, 0.35, 0.06, 0.12, 0x9ab0b8);
    b.box('furn', 2.4, 0, 3.2, 1.6, 0.9, 0.8, 0xf0f0f0);
    b.vis('furn', 3.38, 0.9, 0, 0.04, 1.6, 2.6, 0x5a6a3a);  // net on the wall
    b.vis('furn', -3.38, 0.9, 3, 0.04, 1.4, 2.0, 0x6a5a3a);
    for (const [lx, lz] of [[2.6, -3.4], [2.6, -2.6], [1.8, -3.4]]) b.box('furn', lx, 0, lz, 0.55, 0.85, 0.55, 0x3a5a7a);
    for (let i = 0; i < 3; i++) b.vis('furn', -3.2, 0, -3.6 + i * 0.25, 0.04, 2.2, 0.04, 0x5a3a20);
    b.box('crate', 2.4, 0, 1.2, 0.8, 0.6, 0.8);
    b.table(0.6, 2.8, 1.2, 0.8, 0x7a5a3a); b.chair(0.6, 2.0, 1);
    b.loot(-2.3, 0.5, r() < 0.4, 1.0); b.loot(0.6, 2.8, false, 0.9); b.food(-2.3, -0.8, 1.0); b.food(2.4, 3.2, 1.1);
    if (r() < 0.5) b.loot(2.4, 1.2, false, 0.8);
    if (r() < 0.3) b.drop('ammo', 2.4, -1.0);
    if (r() < 0.12) b.drop('armor', -1.0, 3.2);
    if (r() < 0.6) b.enemy(0, -1, 0, 2);
    b.frontSteps(0, -hd, 1.6);
    this.roadNodes.push(b.pt(0, -hd - 3));
    return true;
  };

  // ---------------- small placement helpers ----------------
  P.placeContainer = function (x, z, cols) {
    const r = this.r, alongX = r() < 0.5, w = alongX ? 6 : 2.4, d = alongX ? 2.4 : 6;
    if (!this.free(x, z, 3.4) || this.slopeAt(x, z) > 0.45) return false;
    const y0 = this.minH(x, z, w / 2, d / 2) - 0.1, h = 2.6;
    this.placed.push({ x, z, r: 3.4 });
    this.solid('container', x, y0, z, w, h, d, { col: U.pick(r, cols) });
    if (r() < 0.35) { this.solid('container', x, y0 + h, z, w, h, d, { col: U.pick(r, cols) }); if (r() < 0.5) this.lootSpots.push({ x, y: y0 + 2 * h, z, rich: false }); }
    return true;
  };
  P.placeCrate = function (x, z) {
    const r = this.r, sz = U.rr(r, 1.0, 2.2);
    if (!this.free(x, z, sz * 0.75)) return false;
    const y0 = this.minH(x, z, sz / 2, sz / 2) - 0.05;
    this.placed.push({ x, z, r: sz * 0.75 });
    this.solid('crate', x, y0, z, sz, sz, sz);
    let top = y0 + sz;
    if (r() < 0.3) { const s2 = sz * U.rr(r, 0.45, 0.7); this.solid('crate', x, top, z, s2, s2, s2); top += s2; }
    if (r() < 0.25) this.lootSpots.push({ x, y: top, z, rich: false });
    if (r() < 0.12) { const a = r() * 6.28, d = sz * 0.75 + 0.5; this.dropSpot('ammo', x + Math.cos(a) * d, z + Math.sin(a) * d); }
    return true;
  };
  P.placeConcreteWall = function (x, z) {
    const r = this.r, L = U.rr(r, 4, 9), alongX = r() < 0.5, w = alongX ? L : 0.5, d = alongX ? 0.5 : L;
    if (!this.free(x, z, L / 2)) return false;
    const h = U.rr(r, 1.8, 3), y0 = this.minH(x, z, w / 2, d / 2) - 0.3;
    this.placed.push({ x, z, r: L / 2 });
    this.solid('concrete', x, y0, z, w, h + 0.3, d);
    return true;
  };
  P.placeSandbags = function (x, z) {
    const r = this.r, L = U.rr(r, 3, 5), alongX = r() < 0.5, w = alongX ? L : 0.7, d = alongX ? 0.7 : L;
    if (!this.free(x, z, L / 2)) return false;
    const y0 = this.minH(x, z, w / 2, d / 2) - 0.1;
    this.placed.push({ x, z, r: L / 2 });
    this.solid('sand', x, y0, z, w, 1.15, d, { col: 0xc8b890 });
    return true;
  };
  P.placeHay = function (x, z) {
    if (!this.free(x, z, 1.0)) return false;
    const y = this.heightAt(x, z) + 0.55;
    this.placed.push({ x, z, r: 1.0 });
    this.hay.push({ x, y, z, ry: this.r() * Math.PI });
    this.addCyl(x, z, 0.75, y - 0.65, y + 0.65);
    return true;
  };

  // biome-specific clutter (after the roads so it keeps them clear)
  P.zoneExtras = function (zone) {
    const r = this.r, rep = (n, fn) => { for (let t = 0; t < n * 40 && n > 0; t++) { const p = this.inZone(zone, 6); if (fn(p.x, p.z)) n--; } };
    switch (zone.type) {
      case 'forest':
        rep(U.ri(r, 0, 1), (x, z) => this.makeShack(x, z, U.ri(r, 0, 3)));
        rep(U.ri(r, 3, 5), (x, z) => this.placeCrate(x, z));
        rep(U.ri(r, 0, 1), (x, z) => this.tryRuin(x, z));
        break;
      case 'fields':
        rep(U.ri(r, 2, 4), (x, z) => this.tryRuin(x, z));
        rep(U.ri(r, 1, 2), (x, z) => this.makeShack(x, z, U.ri(r, 0, 3)));
        if (!zone.port) rep(1, (x, z) => this.makeHouse(x, z, U.ri(r, 0, 3))); // lone farmhouse
        for (let c = U.ri(r, 2, 4); c > 0; c--) { const p = this.inZone(zone, 15); for (let i = U.ri(r, 3, 7); i > 0; i--) this.placeHay(p.x + U.rr(r, -8, 8), p.z + U.rr(r, -8, 8)); }
        rep(U.ri(r, 4, 7), (x, z) => this.placeConcreteWall(x, z));
        rep(U.ri(r, 4, 8), (x, z) => this.placeCrate(x, z));
        rep(U.ri(r, 1, 3), (x, z) => this.placeContainer(x, z, [0x9b2a22, 0x2a4f8a, 0x6a6a6a]));
        this.hedgerows(zone, U.ri(r, 3, 5));
        break;
      case 'residential':
        rep(U.ri(r, 4, 8), (x, z) => this.placeCrate(x, z));
        rep(U.ri(r, 1, 2), (x, z) => this.placeConcreteWall(x, z));
        break;
      case 'military': {
        // loose fence runs, sandbag posts and containers around the compound
        for (let i = U.ri(r, 3, 5); i > 0; i--) {
          const p = this.inZone(zone, 8);
          if (zone.compound && p.x > zone.compound.x0 - 4 && p.x < zone.compound.x1 + 4 && p.z > zone.compound.z0 - 4 && p.z < zone.compound.z1 + 4) continue;
          const L = U.rr(r, 9, 18), alongX = r() < 0.5;
          if (!this.free(p.x, p.z, L / 2)) continue;
          this.fenceLine(p.x - (alongX ? L / 2 : 0), p.z - (alongX ? 0 : L / 2), p.x + (alongX ? L / 2 : 0), p.z + (alongX ? 0 : L / 2), []);
          this.placed.push({ x: p.x, z: p.z, r: L / 2 });
        }
        rep(U.ri(r, 2, 4), (x, z) => this.placeSandbags(x, z));
        rep(U.ri(r, 1, 3), (x, z) => this.placeContainer(x, z, [0x4f5a32, 0x6a6a5a]));
        rep(U.ri(r, 3, 6), (x, z) => this.placeCrate(x, z));
        break;
      }
      case 'hospital':
      case 'mall':
        rep(U.ri(r, 2, 3), (x, z) => this.placeCrate(x, z));
        break;
    }
  };

  // rows of thick bushes across open fields (block sight, not bullets)
  P.hedgerows = function (zone, n) {
    const r = this.r;
    this.hedges = this.hedges || [];
    for (let k = 0; k < n; k++) {
      const p = this.inZone(zone, 12), a = U.pick(r, [0, Math.PI / 2]) + U.rr(r, -0.25, 0.25), L = U.rr(r, 14, 30);
      for (let d = -L / 2; d < L / 2; d += 1.5) {
        if (r() < 0.12) { d += 2; continue; } // gaps to slip through
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        if (!this.free(x, z, 0.5)) continue;
        this.hedges.push({ x, z });
      }
    }
  };

  // ---------------- vehicles ----------------
  P.vehicle = function (type, x, z, yaw, col) {
    const spec = M.VEH[type];
    if (!spec) return;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), hl = spec.len / 2 - 0.6;
    const y = Math.min(this.heightAt(x + fx * hl, z + fz * hl), this.heightAt(x - fx * hl, z - fz * hl), this.heightAt(x, z)) - 0.05;
    const mesh = M.vehicle(type, col);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);
    for (let k = 0; k < spec.n; k++) {
      const off = -spec.len / 2 + spec.rad + k * (spec.len - 2 * spec.rad) / (spec.n - 1);
      this.addCyl(x + fx * off, z + fz * off, spec.rad, y - 0.3, y + spec.h);
    }
    this.placed.push({ x, z, r: spec.len / 2 });
    // sometimes an ammo box by the vehicle (more often by military ones)
    const mil = type === 'jeep' || type === 'mtruck' || type === 'apc';
    if (this.r() < (mil ? 0.5 : 0.22)) {
      const side = this.r() < 0.5 ? -1 : 1, d = spec.rad + 0.6;
      this.dropSpot('ammo', x + fz * side * d, z - fx * side * d);
    }
  };
  // abandoned cars / trucks in the middle of some roads
  P.placeRoadVehicles = function () {
    const r = this.r;
    for (const s of this.roads) {
      const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz);
      if (L < 25 || r() > 0.4) continue;
      const t = U.rr(r, 0.25, 0.75), side = U.rr(r, -1.4, 1.4);
      const x = s.x0 + dx * t + (-dz / L) * side, z = s.z0 + dz * t + (dx / L) * side;
      if (!this.clearOfPlaced(x, z, 2.5)) continue;
      const yaw = Math.atan2(dx, dz) + (r() < 0.5 ? 0 : Math.PI) + U.rr(r, -0.35, 0.35);
      const type = r() < 0.6 ? 'car' : r() < 0.6 ? 'pickup' : 'boxtruck';
      this.vehicle(type, x, z, yaw, U.pick(r, M.CAR_COLS));
    }
  };

  // ---------------- roads: between built-up biomes + streets inside them ----------------
  P.mst = function (nodes) {
    const out = [];
    if (nodes.length < 2) return out;
    const blocked = (a, b) => {
      for (const f of this.footprints) if (G.World.segHitsRect(a.x, a.z, b.x, b.z, f.x0 - 1, f.z0 - 1, f.x1 + 1, f.z1 + 1)) return true;
      for (const c of this.compounds) if (G.World.segHitsRect(a.x, a.z, b.x, b.z, c.x0 + 1, c.z0 + 1, c.x1 - 1, c.z1 - 1)) return true;
      return false;
    };
    const inTree = [0], rest = nodes.map((_, i) => i).slice(1);
    while (rest.length) {
      let best = null, fallback = null;
      for (const i of inTree) for (const j of rest) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
        if (!fallback || d < fallback.d) fallback = { i, j, d };
        if ((!best || d < best.d) && !blocked(nodes[i], nodes[j])) best = { i, j, d };
      }
      const e = best || fallback;
      out.push({ x0: nodes[e.i].x, z0: nodes[e.i].z, x1: nodes[e.j].x, z1: nodes[e.j].z, w: 6, a: nodes[e.i], b: nodes[e.j] });
      inTree.push(e.j); rest.splice(rest.indexOf(e.j), 1);
    }
    return out;
  };
  P.buildRoads = function () {
    // a town joins the network at the edge of its street grid (the gate nearest the other end)
    const near = (h, x, z) => {
      if (!h.gates) return h;
      let best = h.gates[0];
      for (const g of h.gates) if (Math.hypot(g.x - x, g.z - z) < Math.hypot(best.x - x, best.z - z)) best = g;
      return best;
    };
    for (const s of this.mst(this.roadHubs)) {
      const pa = near(s.a, s.b.x, s.b.z), pb = near(s.b, pa.x, pa.z), pa2 = near(s.a, pb.x, pb.z);
      this.roads.push({ x0: pa2.x, z0: pa2.z, x1: pb.x, z1: pb.z, w: 6 });
    }
    for (const g of this.roadGroups) for (const s of this.mst([g.hub].concat(g.nodes))) this.roads.push(s);
    this.buildRoadMesh();
  };

  // ---------------- ground painting: soil, beach sand, yards ----------------
  P.paintGround = function () {
    const geo = this.terrain.geometry, pos = geo.attributes.position, col = geo.attributes.color, n = this.noise;
    const SOIL = { mall: 0.3, fields: 1, forest: 0.8, military: 0.9, residential: 0.4, hospital: 0.3, port: 0.6 };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), bio = this.biomeAt(x, z);
      let soil = U.clamp((U.fbm(n, x * 0.012 + 700, z * 0.012 - 300, 3) - 0.18) * 4, 0, 1) * (SOIL[bio] || 0.5);
      let tr = 0.5, tg = 0.4, tb = 0.27;
      for (const f of this.footprints) {
        const dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1), d = Math.hypot(dx, dz);
        if (d < 4) soil = Math.max(soil, 1 - d / 4);
      }
      for (const c of this.compounds) {
        if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) {
          if (c.type === 'military') soil = Math.max(soil, 0.85);
          else if (c.type === 'parking') { soil = 0.97; tr = 0.25; tg = 0.255; tb = 0.27; } // asphalt car park
          else { soil = Math.max(soil, 0.8); tr = 0.56; tg = 0.56; tb = 0.53; } // hospital yard: paving
        }
      }
      for (const s of this.roads) { if (segDist(x, z, s) < s.w / 2 + 2.5) soil = Math.max(soil, 0.55); }
      const dd = this.portD(x, z), beach = U.clamp((dd - (this.seaD - 16)) / 10, 0, 1);
      if (beach > 0) { soil = Math.max(soil, beach); tr = U.lerp(tr, 0.78, beach); tg = U.lerp(tg, 0.71, beach); tb = U.lerp(tb, 0.52, beach); }
      if (soil <= 0) continue;
      const v = n(x * 0.3 + 50, z * 0.3) * 0.05;
      col.setXYZ(i, U.lerp(col.getX(i), tr + v, soil), U.lerp(col.getY(i), tg + v, soil), U.lerp(col.getZ(i), tb + v * 0.5, soil));
    }
    col.needsUpdate = true;
  };

  // ---------------- nature, weighted by biome ----------------
  P.buildNature = function () {
    const r = this.r;
    this.rocks = []; this.trees = []; this.bushes = [];
    const ROCK = { mall: 0.15, fields: 1, forest: 0.7, port: 0.4, military: 0.25, residential: 0.2, hospital: 0.15 };
    const TREE = { mall: 5, forest: 170, residential: 14, fields: 8, hospital: 6, military: 3 };
    const BUSH = { mall: 8, forest: 55, residential: 22, fields: 10, hospital: 6, military: 4 };
    const addTree = (x, z) => {
      if (!this.free(x, z, 0.9)) return false;
      const sc = U.rr(r, 0.8, 1.6), y0 = this.heightAt(x, z) - 0.2;
      this.placed.push({ x, z, r: 0.9 });
      this.trees.push({ x, y: y0, z, sc, ry: r() * 6.28 });
      this.addCyl(x, z, 0.3 * sc, y0, y0 + 3.6 * sc);
      this.addCyl(x, z, 1.6 * sc, y0 + 2.2 * sc, y0 + 7.8 * sc, { bullet: false, walk: false });
      return true;
    };
    const addBush = (x, z) => {
      if (!this.free(x, z, 0.6)) return false;
      const sc = U.rr(r, 0.8, 1.3), y = this.heightAt(x, z);
      this.bushes.push({ x, y, z, sc });
      this.addCyl(x, z, 0.9 * sc, y - 0.2, y + 1.2 * sc, { bullet: false, walk: false });
      return true;
    };
    for (let i = U.ri(r, 110, 140), t = 0; i > 0 && t < 3000; t++) {
      const x = U.rr(r, -IN, IN), z = U.rr(r, -IN, IN), bio = this.biomeAt(x, z);
      if (r() > (ROCK[bio] || 0.3)) continue;
      const big = r() < (bio === 'fields' || bio === 'forest' ? 0.3 : 0.1);
      const sx = big ? U.rr(r, 2.5, 5) : U.rr(r, 0.7, 2.6), sy = big ? U.rr(r, 2, 4) : U.rr(r, 0.6, 1.9), sz = big ? U.rr(r, 2.5, 5) : U.rr(r, 0.7, 2.6);
      const rad = Math.max(sx, sz);
      if (!this.free(x, z, rad)) continue;
      const yc = this.heightAt(x, z) - sy * 0.25;
      this.placed.push({ x, z, r: rad * 0.9 });
      this.rocks.push({ x, y: yc, z, sx, sy, sz, ry: r() * 6.28 });
      this.addCyl(x, z, Math.min(sx, sz) * 0.85, yc - sy, yc + sy * 0.85);
      i--;
    }
    for (const hg of this.hedges || []) addBush(hg.x + U.rr(r, -0.2, 0.2), hg.z + U.rr(r, -0.2, 0.2));
    for (const zone of this.zones) {
      const nt = TREE[zone.type] || 6, nb = BUSH[zone.type] || 6;
      if (zone.type === 'forest') {
        const cl = []; for (let i = 0; i < 7; i++) cl.push(this.inZone(zone, 10));
        for (let i = nt, t = 0; i > 0 && t < nt * 12; t++) {
          let p;
          if (r() < 0.7) { const c = U.pick(r, cl); p = { x: c.x + U.gauss(r) * 13, z: c.z + U.gauss(r) * 13 }; } else p = this.inZone(zone, 4);
          if (this.zoneOf(p.x, p.z) !== zone) continue;
          if (addTree(p.x, p.z)) i--;
        }
      } else {
        for (let i = nt, t = 0; i > 0 && t < nt * 20; t++) { const p = this.inZone(zone, 4); if (addTree(p.x, p.z)) i--; }
      }
      for (let i = nb, t = 0; i > 0 && t < nb * 20; t++) { const p = this.inZone(zone, 4); if (addBush(p.x, p.z)) i--; }
    }
  };

  // ---------------- loot ----------------
  // random ammo box: mostly common calibres, few sniper rounds
  P.randAmmo = function () {
    const r = this.r, x = r();
    const cal = x < 0.33 ? '9mm' : x < 0.6 ? '762' : x < 0.81 ? '556' : x < 0.88 ? '76251' : x < 0.94 ? '68' : '308';
    return { cal, n: cal === '308' ? U.ri(r, 5, 10) : cal === '76251' || cal === '68' ? U.ri(r, 10, 20) : U.ri(r, 15, 40) };
  };
  // armour found in raids: light more often than heavy, helmets and vests equally
  P.randArmor = function () {
    const r = this.r, heavy = r() < 0.25;
    return r() < 0.5 ? (heavy ? 'helmet_heavy' : 'helmet_light') : (heavy ? 'vest_heavy' : 'vest_light');
  };
  // free-standing pickup spot on the ground (kind: 'ammo' | 'grenade' | 'armor' | 'syringe')
  P.dropSpot = function (kind, x, z, extra) {
    if (this.inSeaZone(x, z, 3) || this.insideSolid(x, z, 0.25)) return false;
    this.lootSpots.push(Object.assign({ kind, x, z, y: this.groundAt(x, z, this.heightAt(x, z) + 0.4), exact: true }, extra || {}));
    return true;
  };
  // Items are placed on the collision top of furniture, but beds, counters etc. have visual-only layers
  // on top (mattress, blanket, pillows, glass). Lift the item onto the highest visible surface just above.
  P.restIndex = function () {
    const S = this.solids, idx = new Map(), C = 4;
    for (const type of ['furn', 'crate', 'wood', 'metal', 'container', 'concrete', 'sand']) for (const b of S[type] || []) {
      const x0 = Math.floor((b.x - b.w / 2) / C), x1 = Math.floor((b.x + b.w / 2) / C), z0 = Math.floor((b.z - b.d / 2) / C), z1 = Math.floor((b.z + b.d / 2) / C);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64) continue; // huge slabs never sit on furniture
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i + ',' + j; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(b); }
    }
    return (x, z) => idx.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || [];
  };
  P.restOn = function (near, x, z, y) {
    let top = y;
    for (const b of near(x, z)) {
      if (Math.abs(x - b.x) > b.w / 2 - 0.03 || Math.abs(z - b.z) > b.d / 2 - 0.03) continue;
      const t = b.y + b.h / 2;
      if (t > top && t <= y + 0.5) top = t;
    }
    return top;
  };
  P.buildLoot = function () {
    if (this.opts.menu) return;
    const r = this.r, near = this.restIndex();
    for (const s of this.lootSpots) {
      let y = s.y;
      if (y === null || y === undefined) { if (this.insideSolid(s.x, s.z, 0.3)) continue; y = this.heightAt(s.x, s.z); }
      else if (!s.exact) y = this.groundAt(s.x, s.z, 1000);
      y = this.restOn(near, s.x, s.z, y);
      if (s.kind) {
        const p = { kind: s.kind, id: s.id };
        if (s.kind === 'ammo') Object.assign(p, this.randAmmo());
        if (s.kind === 'armor') { p.id = p.id || this.randArmor(); p.hits = D.item(p.id).hits; }
        if (s.kind === 'weapon') { p.id = p.id || 'handgun'; p.mag = D.weapons[p.id].mag; }
        this.addPickup(p, s.x, y, s.z, r() * 6.28);
      } else this.addPickup({ kind: 'loot', id: s.id || D.lootPick(r, s.rich) }, s.x, y, s.z, r() * 6.28);
    }
    const W = { mall: 0.8, fields: 0.5, forest: 0.7, port: 0.8, military: 1, residential: 1, hospital: 1 };
    const n = U.ri(r, 95, 125);
    for (let i = 0, t = 0; i < n && t < 5000; t++) {
      const x = U.rr(r, -IN, IN), z = U.rr(r, -IN, IN);
      if (this.inSeaZone(x, z, 3) || this.insideSolid(x, z, 0.3) || this.inBuilding(x, z)) continue;
      if (r() > (W[this.biomeAt(x, z)] || 1)) continue;
      this.addPickup({ kind: 'loot', id: D.lootPick(r) }, x, this.heightAt(x, z), z, r() * 6.28);
      i++;
    }
  };

  // ---------------- enemies, weighted by biome ----------------
  P.pickEnemySpawns = function () {
    if (this.opts.menu) return;
    const r = this.r, sp = this.spawn, far = (x, z, m) => Math.hypot(x - sp.x, z - sp.z) > m;
    const okAt = (x, z) => !this.inSeaZone(x, z, 4) && !this.insideSolid(x, z, 0.6) && !this.inBuilding(x, z) && far(x, z, 55)
      && !this.enemySpawns.some((s) => Math.hypot(s.x - x, s.z - z) < 10);
    for (const e of this.exits) {
      if (r() < 0.7) for (let t = 0; t < 40; t++) {
        const a = r() * 6.28, d = U.rr(r, 9, 16), x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d;
        if (Math.abs(x) < IN && Math.abs(z) < IN && okAt(x, z)) { this.enemySpawns.push({ x, z }); break; }
      }
    }
    for (const t of this.towerTops) if (r() < 0.35 && far(t.x, t.z, 60)) this.enemySpawns.push({ x: t.x, z: t.z, y: t.y, guard: true });
    for (const s of this.indoorSpawns) if (far(s.x, s.z, 45)) this.enemySpawns.push(s);
    if (this.bossSpawn) this.enemySpawns.push(this.bossSpawn);
    const PATROL = { mall: 1, military: 3, hospital: 1, residential: 1, forest: 2, fields: 1 };
    for (const zone of this.zones) {
      let n = PATROL[zone.type] || 1;
      if (zone.port) n += 1;
      for (let t = 0; t < 200 && n > 0; t++) {
        let p;
        if (zone.type === 'military' && zone.compound && r() < 0.7) p = { x: U.rr(r, zone.compound.x0 + 3, zone.compound.x1 - 3), z: U.rr(r, zone.compound.z0 + 3, zone.compound.z1 - 3) };
        else if (zone.port && n <= 2) p = { x: this.port.house.x + U.rr(r, -18, 18), z: this.port.house.z + U.rr(r, -18, 18) };
        else p = this.inZone(zone, 6);
        if (!okAt(p.x, p.z)) continue;
        this.enemySpawns.push({ x: p.x, z: p.z, roam: zone.type === 'military' ? 14 : 22 });
        n--;
      }
    }
  };
})();
