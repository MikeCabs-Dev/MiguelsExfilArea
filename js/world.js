'use strict';
// Random raid map (400 x 400 m): heightmap terrain (hills, pits, plateaus with ramps), obstacles
// (crates, container stacks, concrete walls, ruins, climbable watchtowers, rocks, trees, bushes),
// exits, loot, enemy spawns.
// Performance: obstacles are chunked InstancedMeshes (frustum-culled per chunk); collision and
// bullets use analytic shapes looked up through a spatial grid instead of triangle raycasts.
(function () {
  const U = G.U, D = G.DATA, M = G.Models;
  // terrain grid: 1 m cells
  const HALF = 200, SEG = 400, N = SEG + 1, CELL = (2 * HALF) / SEG, BOUND = HALF - 5;
  const IN = HALF - 12;  // usable inner area for placement
  const GC = 10, GN = Math.ceil((2 * HALF) / GC); // spatial grid
  // distance from point to a road segment {x0,z0,x1,z1}
  function segDist(x, z, s) {
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L2 = dx * dx + dz * dz || 1;
    const t = U.clamp(((x - s.x0) * dx + (z - s.z0) * dz) / L2, 0, 1);
    return Math.hypot(x - (s.x0 + dx * t), z - (s.z0 + dz * t));
  }
  // does segment a-b pass through rectangle [x0,x1]x[z0,z1]? (2D slab test)
  function segHitsRect(ax, az, bx, bz, x0, z0, x1, z1) {
    let t0 = 0, t1 = 1;
    const d = [bx - ax, bz - az], o = [ax, az], mn = [x0, z0], mx = [x1, z1];
    for (let i = 0; i < 2; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return false; continue; }
      let a = (mn[i] - o[i]) / d[i], b = (mx[i] - o[i]) / d[i];
      if (a > b) { const t = a; a = b; b = t; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) return false;
    }
    return true;
  }
  // Weather, rolled per raid. Tweak here: fog near/far are in metres (foggy 'far' = how far you can see),
  // sightMul scales how far enemies can spot you.
  const WEATHER = {
    sunny: { bg: 0x8a949c, fog: 0x939ba1, near: 110, far: 600, sky: 0xffffff, skyVisible: true, hemiSky: 0xb4bcc6, hemiGround: 0x323826, hemi: 0.6, sunCol: 0xd8d4c8, sun: 0.72, sightMul: 1 },
    rainy: { bg: 0x2e3338, fog: 0x30353a, near: 25, far: 230, sky: 0x4a4e52, skyVisible: true, hemiSky: 0x6a7480, hemiGround: 0x15180f, hemi: 0.34, sunCol: 0x9aa2b0, sun: 0.2, sightMul: 0.8, rain: true },
    foggy: { bg: 0x7a8086, fog: 0x7a8086, near: 4, far: 75, sky: 0xffffff, skyVisible: false, hemiSky: 0x9aa2aa, hemiGround: 0x2a2e24, hemi: 0.5, sunCol: 0xb8bcc4, sun: 0.4, sightMul: 0.6 },
  };
  const TINTED = { container: 1, wall: 1, floor: 1, furn: 1, roof: 1, canvas: 1, sand: 1 }; // solid types that take a per-instance colour

  class World {
    constructor(seed, opts) {
      this.opts = opts || {};
      this.weather = this.opts.weather || 'sunny';
      this.seed = seed;
      this.r = U.rng(seed);
      this.noise = U.makeNoise(this.r);
      this.obs = [];
      this.grid = [];
      for (let i = 0; i < GN * GN; i++) this.grid.push([]);
      this.stamp = 0;
      this.placed = [];
      this.pickups = [];
      this.exits = [];
      this.enemySpawns = [];
      this.solids = { crate: [], container: [], concrete: [], wood: [], metal: [], wall: [], floor: [], furn: [], roof: [], canvas: [], fence: [], sand: [] };
      this.footprints = [];
      this.indoorSpawns = [];
      this.roadNodes = [];
      this.roads = [];
      this.roadHubs = [];    // one per built-up biome; joined by roads between biomes
      this.roadGroups = [];  // local street networks (residential)
      this.fixedRoads = [];  // driveways (hospital, military)
      this.compounds = [];   // walled / fenced areas
      this.hay = [];
      this.lootSpots = [];   // {x,y,z,rich,id,kind}
      this.towerTops = [];
      this.scene = new THREE.Scene();
      this.planBiomes();     // biomes.js: zones, port corner, flat pads for big sites
      this.genFeatures();
      this.genHeights();
      this.pickSpawnAndExits();
      this.buildTerrain();
      this.buildSurroundings();
      this.buildSea();
      this.buildExits();
      this.buildStructures();
      this.buildNature();
      this.renderSolids();
      this.buildLoot();
      this.pickEnemySpawns();
      if (this.wx.rain) this.buildRain();
    }

    // ---------- rain: streaks in a box that follows the player ----------
    buildRain() {
      const N = 3200, pos = new Float32Array(N * 6);
      this.rain = { N, pos, box: 34, top: 26, indoorT: 0, indoor: false, seed: [] };
      for (let i = 0; i < N; i++) this.rain.seed.push({ x: (Math.random() * 2 - 1) * 34, y: Math.random() * 26, z: (Math.random() * 2 - 1) * 34, v: 17 + Math.random() * 6 });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8b4c0, transparent: true, opacity: 0.32, depthWrite: false }));
      m.frustumCulled = false;
      this.rain.mesh = m;
      this.scene.add(m);
    }
    updateRain(dt, focus) {
      const R = this.rain;
      if (!R || !focus) return;
      // under a roof? (look straight up) -> hide nearby drops, muffle the sound
      R.indoorT -= dt;
      if (R.indoorT <= 0) {
        R.indoorT = 0.25;
        const o = new THREE.Vector3(focus.x, focus.y + 1.6, focus.z);
        R.indoor = this.raycast(o, new THREE.Vector3(0, 1, 0), 40, 'bullet') !== Infinity;
        G.Audio.setRain(R.indoor ? 0.45 : 1);
      }
      const p = R.pos, B = R.box, hide2 = R.indoor ? 14 * 14 : 0;
      for (let i = 0; i < R.N; i++) {
        const d = R.seed[i];
        d.y -= d.v * dt;
        if (d.y < -4) { d.y += R.top + 4; d.x = (Math.random() * 2 - 1) * B; d.z = (Math.random() * 2 - 1) * B; }
        const x = focus.x + d.x, z = focus.z + d.z, y = focus.y + d.y - 6, k = i * 6;
        const len = d.x * d.x + d.z * d.z < hide2 ? 0 : 0.55;
        p[k] = x; p[k + 1] = y; p[k + 2] = z;
        p[k + 3] = x + 0.03; p[k + 4] = y - len; p[k + 5] = z + 0.02;
        if (!len) p[k + 1] = p[k + 4] = -999;
      }
      R.mesh.geometry.attributes.position.needsUpdate = true;
    }

    // ---------- terrain ----------
    genFeatures() {
      const r = this.r, A = IN - 15;
      this.hills = [];
      for (let i = U.ri(r, 26, 38); i > 0; i--) this.hills.push({ x: U.rr(r, -A, A), z: U.rr(r, -A, A), a: U.rr(r, 3, 13), s: U.rr(r, 9, 24) });
      this.pits = [];
      for (let i = U.ri(r, 8, 13); i > 0; i--) this.pits.push({ x: U.rr(r, -A, A), z: U.rr(r, -A, A), a: -U.rr(r, 4, 7), s: U.rr(r, 5.5, 9) });
      this.plats = [];
      for (let i = U.ri(r, 4, 7); i > 0; i--) this.plats.push({ x: U.rr(r, -A, A), z: U.rr(r, -A, A), rot: r() * Math.PI * 2, a: U.rr(r, 5, 11), b: U.rr(r, 4, 8), L: U.rr(r, 10, 15), h: U.rr(r, 3, 5) });
      // keep hills / pits / plateaus away from the sea and from big flat building sites
      const ok = (f, m) => this.featureOK(f.x, f.z, m);
      this.hills = this.hills.filter((f) => ok(f, f.s * 1.6));
      this.pits = this.pits.filter((f) => ok(f, f.s * 2));
      this.plats = this.plats.filter((f) => ok(f, 30));
      for (const p of this.pads) if (p.h === undefined) p.h = this.genH(p.x, p.z, true);
    }
    genH(x, z, raw) {
      const h = this.rawH(x, z);
      return raw ? h : this.shapeH(x, z, h); // shapeH (biomes.js): flatten pads, carve the sea
    }
    rawH(x, z) {
      let h = U.fbm(this.noise, x * 0.022 + 50, z * 0.022 + 50, 3) * 2.4;
      for (const f of this.hills) { const dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 < 9 * f.s * f.s) h += f.a * Math.exp(-d2 / (2 * f.s * f.s)); }
      for (const f of this.pits) { const dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 < 9 * f.s * f.s) h += f.a * Math.exp(-d2 / (2 * f.s * f.s)); }
      for (const p of this.plats) {
        const c = Math.cos(p.rot), s = Math.sin(p.rot), lx = x - p.x, lz = z - p.z;
        const u = lx * c + lz * s, v = -lx * s + lz * c, av = Math.abs(v);
        let fu;
        if (u < -p.a) fu = 1 - (-p.a - u) / 2.5;
        else if (u <= p.a) fu = 1;
        else fu = 1 - (u - p.a) / p.L; // the ramp
        const fv = av <= p.b ? 1 : 1 - (av - p.b) / 2.5;
        const f = U.clamp(Math.min(fu, fv), 0, 1);
        if (f > 0) h += p.h * f;
      }
      const e = Math.max(Math.abs(x), Math.abs(z)), b = HALF - 15;
      if (e > b) h += (e - b) * (e - b) * 0.04 * this.bermFactor(x, z); // berm up to the boundary wall (none along the sea)
      return h;
    }
    genHeights() {
      this.H = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.H[j * N + i] = this.genH(-HALF + i * CELL, -HALF + j * CELL);
    }
    heightAt(x, z) {
      const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
      let i = Math.floor(fx), j = Math.floor(fz);
      if (i < 0) i = 0; else if (i > SEG - 1) i = SEG - 1;
      if (j < 0) j = 0; else if (j > SEG - 1) j = SEG - 1;
      const tx = U.clamp(fx - i, 0, 1), tz = U.clamp(fz - j, 0, 1), H = this.H;
      const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i], d = H[(j + 1) * N + i + 1];
      if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz; // same triangle split as PlaneGeometry
      return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
    }
    slopeAt(x, z) {
      return Math.hypot(this.heightAt(x + 1, z) - this.heightAt(x - 1, z), this.heightAt(x, z + 1) - this.heightAt(x, z - 1)) / 2;
    }

    pickSpawnAndExits() {
      const r = this.r;
      let sp = null;
      for (let t = 0; t < 400 && !sp; t++) {
        const x = U.rr(r, -IN + 20, IN - 20), z = U.rr(r, -IN + 20, IN - 20), h = this.heightAt(x, z);
        if (h > -1 && h < 5 && this.slopeAt(x, z) < 0.4 && this.openSpot(x, z, t < 250 ? 30 : 12)) sp = { x, z };
      }
      this.spawn = sp || { x: 0, z: 0 };
      const n = U.ri(r, 2, 3), names = ['A', 'B', 'C'];
      let minSp = 160, minEx = 120;
      for (let t = 0; t < 3000 && this.exits.length < n; t++) {
        if (t === 1000) { minSp = 120; minEx = 90; }
        if (t === 2000) { minSp = 90; minEx = 60; }
        const x = U.rr(r, -IN + 4, IN - 4), z = U.rr(r, -IN + 4, IN - 4);
        if (Math.hypot(x - this.spawn.x, z - this.spawn.z) < minSp) continue;
        if (this.exits.some((e) => Math.hypot(e.x - x, e.z - z) < minEx)) continue;
        if (this.heightAt(x, z) < -1.5 || this.slopeAt(x, z) > 0.6 || !this.openSpot(x, z, 18)) continue;
        this.exits.push({ name: names[this.exits.length], x, z });
      }
      for (const e of this.exits) this.placed.push({ x: e.x, z: e.z, r: 4 });
      this.placed.push({ x: this.spawn.x, z: this.spawn.z, r: 5 });
    }

    buildTerrain() {
      const geo = new THREE.PlaneGeometry(2 * HALF, 2 * HALF, SEG, SEG);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
      const n = this.noise;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), h = this.heightAt(x, z);
        pos.setY(i, h);
        const sl = this.slopeAt(x, z);
        const v = n(x * 0.15 + 300, z * 0.15) * 0.06, v2 = n(x * 0.03 + 900, z * 0.03) * 0.05;
        const bt = this.biomeTint(x, z); // forest darker, fields drier, military dustier
        let cr = 0.31 + v + v2 + bt[0], cg = 0.46 + v * 1.3 + v2 + bt[1], cb = 0.21 + v * 0.5 + bt[2]; // muted, slightly dead grass
        const dirt = U.clamp((sl - 0.55) * 1.6, 0, 1) + U.clamp((-h - 2.5) * 0.25, 0, 0.6);
        cr = U.lerp(cr, 0.47, dirt); cg = U.lerp(cg, 0.38, dirt); cb = U.lerp(cb, 0.26, dirt);
        col[i * 3] = cr; col[i * 3 + 1] = cg; col[i * 3 + 2] = cb;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      // 512 px ground detail (greyscale, tinted by the vertex colours): soft clumps, grass blades, pebbles.
      // Drawn wrap-safe so the tiling doesn't show seams.
      const tex = U.canvasTex(512, 512, (c, w, h) => {
        c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, w, h);
        const wrap = (fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) fn(ox, oy); };
        for (let i = 0; i < 160; i++) { // clumps / patches
          const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 30, v = 150 + Math.random() * 90 | 0;
          c.fillStyle = `rgba(${v},${v},${v},.35)`;
          wrap((ox, oy) => { c.beginPath(); c.ellipse(x + ox, y + oy, r, r * 0.7, Math.random() * 3, 0, 7); c.fill(); });
        }
        c.lineCap = 'round';
        for (let i = 0; i < 9000; i++) { // blades
          const x = Math.random() * w, y = Math.random() * h, len = 3 + Math.random() * 9, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2, v = 120 + Math.random() * 135 | 0;
          c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = 0.6 + Math.random() * 1.1;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
        }
        for (let i = 0; i < 260; i++) { // pebbles / dirt specks
          const x = Math.random() * w, y = Math.random() * h, v = 90 + Math.random() * 60 | 0;
          c.fillStyle = `rgb(${v},${v - 4},${v - 10})`; c.beginPath(); c.arc(x, y, 0.8 + Math.random() * 1.6, 0, 7); c.fill();
        }
      }, true);
      tex.repeat.set(100, 100);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }));
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.terrain = mesh;
    }

    buildSurroundings() {
      const s = this.scene, r = this.r, W = this.wx = WEATHER[this.weather] || WEATHER.sunny;
      s.background = new THREE.Color(W.bg);
      s.fog = new THREE.Fog(W.fog, W.near, W.far);
      const skyG = new THREE.SphereGeometry(1100, 24, 12);
      const sc = new Float32Array(skyG.attributes.position.count * 3);
      for (let i = 0; i < skyG.attributes.position.count; i++) {
        const t = U.clamp(skyG.attributes.position.getY(i) / 1100, 0, 1);
        sc[i * 3] = U.lerp(0.56, 0.3, t); sc[i * 3 + 1] = U.lerp(0.59, 0.34, t); sc[i * 3 + 2] = U.lerp(0.62, 0.4, t);
      }
      skyG.setAttribute('color', new THREE.BufferAttribute(sc, 3));
      const sky = new THREE.Mesh(skyG, new THREE.MeshBasicMaterial({ vertexColors: true, color: W.sky, side: THREE.BackSide, fog: false, depthWrite: false }));
      sky.renderOrder = -1;
      sky.visible = W.skyVisible;
      s.add(sky);
      this.sky = sky;
      s.add(new THREE.HemisphereLight(W.hemiSky, W.hemiGround, W.hemi));
      const sun = new THREE.DirectionalLight(W.sunCol, W.sun);
      sun.castShadow = !this.opts.menu;
      sun.shadow.mapSize.set(4096, 4096); // finer shadow edges
      sun.shadow.radius = 2;
      const sc2 = sun.shadow.camera; sc2.left = -50; sc2.right = 50; sc2.top = 50; sc2.bottom = -50; sc2.near = 1; sc2.far = 280;
      sun.shadow.bias = -0.0006;
      s.add(sun); s.add(sun.target);
      this.sun = sun;
      this.sunOffset = new THREE.Vector3(60, 120, 40);
      sun.position.copy(this.sunOffset);

      // Outer ground ONLY outside the wall (a full plane here would cut through the map's hills)
      const outerMat = new THREE.MeshLambertMaterial({ color: 0x4c5642 });
      const F = 1400, y = 8.6;
      const outs = [
        [2 * F, F - HALF, 0, -(F + HALF) / 2], [2 * F, F - HALF, 0, (F + HALF) / 2],
        [F - HALF, 2 * HALF, -(F + HALF) / 2, 0], [F - HALF, 2 * HALF, (F + HALF) / 2, 0],
      ];
      for (const o of outs) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(o[0], o[1]), outerMat);
        m.rotation.x = -Math.PI / 2; m.position.set(o[2], y, o[3]); s.add(m);
      }
      // boundary walls
      const concrete = new THREE.MeshLambertMaterial({ color: 0xa8a59c });
      const wallH = 15, wy = 5.5;
      const walls = [[2 * HALF + 2, 1, 0, -HALF], [2 * HALF + 2, 1, 0, HALF], [1, 2 * HALF + 2, -HALF, 0], [1, 2 * HALF + 2, HALF, 0]];
      for (const w of walls) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w[0], wallH, w[1]), concrete);
        m.position.set(w[2], wy, w[3]); m.receiveShadow = true; s.add(m);
        this.addBox(w[2], wy - wallH / 2, w[3], w[0], wallH, w[1], { noGround: true });
      }
      // city skyline (one instanced draw call)
      const winTex = U.canvasTex(128, 256, (c) => {
        c.fillStyle = '#d8d4c8'; c.fillRect(0, 0, 128, 256);
        U.speckle(c, 128, 256, 1500, 170, 230, 0.4);
        for (let yy = 8; yy < 256; yy += 20) for (let x = 6; x < 128; x += 16) {
          c.fillStyle = Math.random() < 0.12 ? '#8a9aa8' : Math.random() < 0.08 ? '#1a1e22' : '#4a5866'; c.fillRect(x, yy, 10, 12);
          c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x, yy, 10, 2);
        }
        U.streaks(c, 128, 256, 8, 'rgba(60,55,50,.2)');
      }, true);
      const nb = 90;
      const bld = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: winTex }), nb);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
      const tints = [0xb4b4b4, 0xa6a29a, 0x969ca2, 0xaa9e8c, 0x949c90];
      for (let i = 0; i < nb; i++) {
        const a = r() * Math.PI * 2, rad = U.rr(r, 300, 560), w = U.rr(r, 18, 40), d = U.rr(r, 18, 40), h = U.rr(r, 25, 110);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI);
        m4.compose(new THREE.Vector3(Math.cos(a) * rad, 8 + h / 2, Math.sin(a) * rad), q, new THREE.Vector3(w, h, d));
        bld.setMatrixAt(i, m4);
        bld.setColorAt(i, col.setHex(U.pick(r, tints)));
      }
      bld.frustumCulled = false;
      s.add(bld);
    }

    // ---------- obstacle registry + spatial grid ----------
    register(o) {
      let x0, x1, z0, z1;
      if (o.k === 'box') { x0 = o.mn[0]; x1 = o.mx[0]; z0 = o.mn[2]; z1 = o.mx[2]; }
      else { x0 = o.x - o.r; x1 = o.x + o.r; z0 = o.z - o.r; z1 = o.z + o.r; }
      const pad = 0.6;
      const i0 = U.clamp(Math.floor((x0 - pad + HALF) / GC), 0, GN - 1), i1 = U.clamp(Math.floor((x1 + pad + HALF) / GC), 0, GN - 1);
      const j0 = U.clamp(Math.floor((z0 - pad + HALF) / GC), 0, GN - 1), j1 = U.clamp(Math.floor((z1 + pad + HALF) / GC), 0, GN - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.grid[j * GN + i].push(o);
      this.obs.push(o);
      o._s = 0;
      return o;
    }
    cellAt(x, z) {
      const i = U.clamp(Math.floor((x + HALF) / GC), 0, GN - 1), j = U.clamp(Math.floor((z + HALF) / GC), 0, GN - 1);
      return this.grid[j * GN + i];
    }
    addBox(x, y0, z, w, h, d, extra) {
      const o = Object.assign({ k: 'box', mn: [x - w / 2, y0, z - d / 2], mx: [x + w / 2, y0 + h, z + d / 2], bullet: true, sight: true, walk: true }, extra || {});
      o.top = o.noGround ? Infinity : o.mx[1];
      return this.register(o);
    }
    addCyl(x, z, r, y0, y1, extra) {
      return this.register(Object.assign({ k: 'cyl', x, z, r, y0, y1, top: y1, bullet: true, sight: true, walk: true }, extra || {}));
    }
    // visible + solid box; type picks the instanced material
    solid(type, x, y0, z, w, h, d, extra) {
      const col = TINTED[type] && extra && extra.col !== undefined ? extra.col : 0xffffff;
      this.solids[type].push({ x, y: y0 + h / 2, z, w, h, d, col });
      if (!(extra && extra.visualOnly)) this.addBox(x, y0, z, w, h, d, extra && extra.flags);
    }

    // ---------- placement helpers ----------
    free(x, z, rad) {
      if (Math.abs(x) > IN || Math.abs(z) > IN) return false;
      if (this.inSeaZone(x, z, rad + 4)) return false;
      for (const p of this.placed) { const dx = p.x - x, dz = p.z - z, m = p.r + rad + 0.8; if (dx * dx + dz * dz < m * m) return false; }
      for (const s of this.roads) if (segDist(x, z, s) < s.w / 2 + rad + 0.5) return false; // keep roads clear
      return true;
    }
    onRoad(x, z) {
      for (const s of this.roads) if (segDist(x, z, s) < s.w / 2) return true;
      return false;
    }
    surfaceAt(x, z, y) {
      if (y > this.heightAt(x, z) + 0.15) return 'floor';
      return this.onRoad(x, z) ? 'road' : 'grass';
    }

    // ---------- road mesh (the network itself is planned in biomes.js) ----------
    buildRoadMesh() {
      if (!this.roads.length) return;
      const pos = [], uv = [], idx = [];
      const ACROSS = 5;
      this.roads.forEach((s, si) => {
        const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz);
        if (L < 0.5) return;
        const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
        const ext = s.w / 2; // extend past the nodes so junctions overlap nicely
        const steps = Math.ceil((L + 2 * ext) / 1.5), lift = 0.07 + (si % 5) * 0.004;
        const base = pos.length / 3;
        for (let i = 0; i <= steps; i++) {
          const t = -ext + (L + 2 * ext) * (i / steps);
          for (let k = 0; k < ACROSS; k++) {
            const a = (k / (ACROSS - 1) - 0.5) * s.w;
            const x = s.x0 + ux * t + nx * a, z = s.z0 + uz * t + nz * a;
            pos.push(x, this.heightAt(x, z) + lift, z);
            uv.push(k / (ACROSS - 1), t / 8);
          }
        }
        for (let i = 0; i < steps; i++) for (let k = 0; k < ACROSS - 1; k++) {
          const a = base + i * ACROSS + k, b = a + ACROSS;
          idx.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise seen from above (faces up)
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const tex = U.canvasTex(256, 512, (c, w, h) => {
        c.fillStyle = '#4a4c50'; c.fillRect(0, 0, w, h);
        U.speckle(c, w, h, 14000, 45, 110, 0.55, 1.6);                                     // aggregate
        for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(25,25,28,${0.12 + Math.random() * 0.15})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 15 + Math.random() * 40, 10 + Math.random() * 25, 0, 0, 7); c.fill(); } // patches / oil
        c.strokeStyle = 'rgba(20,20,20,.45)'; c.lineWidth = 1.2;
        for (let i = 0; i < 7; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 30; y += (Math.random() - 0.5) * 30; c.lineTo(x, y); } c.stroke(); } // cracks
        c.fillStyle = '#d8d8d0'; c.fillRect(12, 0, 7, h); c.fillRect(w - 19, 0, 7, h);       // edge lines
        c.fillStyle = '#e0b830'; c.fillRect(w / 2 - 4, 0, 8, h * 0.55);                       // dashed centre line
        U.speckle(c, w, h, 2500, 30, 60, 0.35, 1.2);                                        // wear over the paint
      }, true);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
    // ---------- placement helpers ----------
    minH(x, z, hw, hd) {
      return Math.min(this.heightAt(x - hw, z - hd), this.heightAt(x + hw, z - hd), this.heightAt(x - hw, z + hd), this.heightAt(x + hw, z + hd), this.heightAt(x, z));
    }
    maxH(x, z, hw, hd) {
      return Math.max(this.heightAt(x - hw, z - hd), this.heightAt(x + hw, z - hd), this.heightAt(x - hw, z + hd), this.heightAt(x + hw, z + hd), this.heightAt(x, z));
    }

    buildExits() {
      const s = this.scene;
      const black = new THREE.MeshLambertMaterial({ color: 0x0c0c0c });
      const metal = new THREE.MeshLambertMaterial({ color: 0x777777 });
      this.exitLights = [];
      for (const e of this.exits) {
        const S = 2.4, y0 = this.minH(e.x, e.z, S / 2, S / 2) - 0.3, h = S + 0.3;
        const label = U.canvasTex(256, 128, (c) => {
          c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, 256, 128);
          c.fillStyle = '#ffd23a'; c.fillRect(0, 0, 256, 10); c.fillRect(0, 118, 256, 10);
          c.fillStyle = '#fff'; c.font = 'bold 54px sans-serif'; c.fillText('EXIT ' + e.name, 30, 85);
        });
        const sideMat = new THREE.MeshLambertMaterial({ map: label });
        const box = new THREE.Mesh(new THREE.BoxGeometry(S, h, S), [sideMat, sideMat, black, black, sideMat, sideMat]);
        box.position.set(e.x, y0 + h / 2, e.z); box.castShadow = true; box.receiveShadow = true; s.add(box);
        const top = y0 + h;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 9, 6), metal);
        mast.position.set(e.x, top + 4.5, e.z); mast.castShadow = true; s.add(mast);
        for (let i = 0; i < 4; i++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6 - i * 0.35, 0.05, 0.05), metal);
          bar.position.set(e.x, top + 3 + i * 1.5, e.z); s.add(bar);
        }
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.1, 0.25, 12), metal);
        dish.position.set(e.x + 0.3, top + 1.6, e.z); dish.rotation.z = -1.2; s.add(dish);
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
        light.position.set(e.x, top + 9.1, e.z); s.add(light);
        this.exitLights.push(light);
        e.y0 = y0; e.top = top;
        e.ob = this.addBox(e.x, y0, e.z, S, h, S);
      }
    }

    // ---------- man-made structures ----------
    tryTower(px, pz, forcedDir) {
      const r = this.r, hs = 2.3, H = U.rr(r, 6, 13), rise = 0.3, run = 0.42, sw = 1.4;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const [sx, sz] = forcedDir || U.pick(r, dirs);
      const stairLen = (H / rise) * run;
      const midX = px + sx * (hs + stairLen / 2), midZ = pz + sz * (hs + stairLen / 2);
      if (!this.free(px, pz, hs + 1.5) || !this.free(midX, midZ, stairLen / 2 + 1)) return false;
      if (Math.abs(midX + sx * stairLen / 2) > IN || Math.abs(midZ + sz * stairLen / 2) > IN) return false;
      if (this.slopeAt(px, pz) > 0.5) return false;
      const base = this.minH(px, pz, hs, hs) - 0.3;
      const topY = this.maxH(px, pz, hs, hs) + H;
      this.placed.push({ x: px, z: pz, r: hs + 1.5 }, { x: midX, z: midZ, r: stairLen / 2 + 1 });
      // legs
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const lx = px + cx * (hs - 0.2), lz = pz + cz * (hs - 0.2);
        this.solid('wood', lx, base, lz, 0.32, topY - 0.25 - base, 0.32);
      }
      // cross braces (visual only) halfway up
      const midY = (base + topY) / 2;
      this.solid('wood', px, midY, pz - hs + 0.2, hs * 2, 0.15, 0.12, { visualOnly: true });
      this.solid('wood', px, midY, pz + hs - 0.2, hs * 2, 0.15, 0.12, { visualOnly: true });
      this.solid('wood', px - hs + 0.2, midY, pz, 0.12, 0.15, hs * 2, { visualOnly: true });
      this.solid('wood', px + hs - 0.2, midY, pz, 0.12, 0.15, hs * 2, { visualOnly: true });
      // platform
      this.solid('wood', px, topY - 0.25, pz, hs * 2, 0.25, hs * 2);
      // railings (with a gap where the stairs arrive)
      const rh = 1.05, rt = 0.12, gap = 1.7;
      const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      for (const [ax, az] of sides) {
        const isStair = ax === sx && az === sz;
        const cx = px + ax * (hs - rt / 2), cz = pz + az * (hs - rt / 2);
        if (ax === 0) { // runs along x
          if (!isStair) this.solid('wood', cx, topY, cz, hs * 2, rh, rt);
          else { const seg = hs - gap / 2; this.solid('wood', px - hs + seg / 2, topY, cz, seg, rh, rt); this.solid('wood', px + hs - seg / 2, topY, cz, seg, rh, rt); }
        } else {
          if (!isStair) this.solid('wood', cx, topY, cz, rt, rh, hs * 2);
          else { const seg = hs - gap / 2; this.solid('wood', cx, topY, pz - hs + seg / 2, rt, rh, seg); this.solid('wood', cx, topY, pz + hs - seg / 2, rt, rh, seg); }
        }
      }
      // roof for the taller towers
      if (H > 9) {
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.solid('wood', px + cx * (hs - 0.1), topY, pz + cz * (hs - 0.1), 0.14, 2.4, 0.14);
        this.solid('metal', px, topY + 2.4, pz, hs * 2 + 0.6, 0.15, hs * 2 + 0.6);
      }
      // stairs: treads walking down away from the platform
      const ex = px + sx * hs, ez = pz + sz * hs;
      let k = 1, last = null;
      for (; k < 80; k++) {
        const dcen = (k - 0.5) * run, tx = ex + sx * dcen, tz = ez + sz * dcen, top = topY - k * rise;
        const g = this.heightAt(tx, tz);
        if (top <= g + 0.05) break;
        const w = sx ? run + 0.03 : sw, d = sx ? sw : run + 0.03;
        this.solid('wood', tx, top - 0.1, tz, w, 0.1, d);
        last = { tx, tz, top };
      }
      // stringers (visual)
      if (last) {
        const L = Math.hypot((k - 1) * run, (k - 1) * rise);
        const yaw = Math.atan2(sx, sz), pitch = Math.atan2((k - 1) * rise, (k - 1) * run);
        for (const side of [-1, 1]) {
          const g = new THREE.Group();
          g.rotation.y = yaw;
          const px2 = -sz * side * (sw / 2 + 0.05), pz2 = sx * side * (sw / 2 + 0.05);
          g.position.set(ex + sx * (k - 1) * run / 2 + px2, topY - (k - 1) * rise / 2 - 0.15, ez + sz * (k - 1) * run / 2 + pz2);
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, L), this.woodMat || (this.woodMat = new THREE.MeshLambertMaterial({ color: 0x6a4a2c })));
          m.rotation.x = pitch; m.castShadow = true;
          g.add(m);
          this.scene.add(g);
        }
      }
      this.towerTops.push({ x: px, y: topY, z: pz });
      // towers are vantage points, not treasure chests: 0-2 ordinary items
      for (let n = U.ri(r, 0, 2); n > 0; n--) this.lootSpots.push({ x: px + U.rr(r, -1.4, 1.4), y: topY, z: pz + U.rr(r, -1.4, 1.4), rich: false, exact: true });
      return true;
    }

    tryRuin(cx, cz) {
      const r = this.r, S = U.rr(r, 7, 11), T = 0.45, hs = S / 2;
      if (!this.free(cx, cz, hs + 1.5) || this.slopeAt(cx, cz) > 0.35) return false;
      this.placed.push({ x: cx, z: cz, r: hs + 1.5 });
      const y0 = this.minH(cx, cz, hs, hs) - 0.4;
      const doors = r() < 0.5 ? 2 : 1;
      const sides = [0, 1, 2, 3].sort(() => r() - 0.5).slice(0, doors);
      for (let s = 0; s < 4; s++) {
        const h = U.rr(r, 2.6, 5.5) + (this.maxH(cx, cz, hs, hs) - y0);
        const alongX = s < 2;
        const wallZ = s === 0 ? cz - hs + T / 2 : cz + hs - T / 2, wallX = s === 2 ? cx - hs + T / 2 : cx + hs - T / 2;
        const seg = (a0, a1, hh) => {
          if (a1 - a0 < 0.3) return;
          const m = (a0 + a1) / 2, L = a1 - a0;
          if (alongX) this.solid('concrete', m, y0, wallZ, L, hh, T);
          else this.solid('concrete', wallX, y0, m, T, hh, L);
        };
        const c0 = alongX ? cx : cz;
        if (sides.includes(s)) {
          const dpos = c0 + U.rr(r, -hs + 1.5, hs - 1.5), gap = 1.8;
          seg(c0 - hs, dpos - gap / 2, h);
          seg(dpos + gap / 2, c0 + hs, h * U.rr(r, 0.6, 1));
          // lintel over the door if the wall is tall
          if (h > 3.4) { if (alongX) this.solid('concrete', dpos, y0 + 2.6, wallZ, gap, 0.6, T); else this.solid('concrete', wallX, y0 + 2.6, dpos, T, 0.6, gap); }
        } else seg(c0 - hs, c0 + hs, h);
      }
      for (let n = U.ri(r, 2, 4); n > 0; n--) this.lootSpots.push({ x: cx + U.rr(r, -hs + 1, hs - 1), y: null, z: cz + U.rr(r, -hs + 1, hs - 1), rich: r() < 0.25 });
      return true;
    }

    // ---------- nature ----------
    renderSolids() {
      const r = this.r;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      const boxFill = (c, i, im, cx, cz) => {
        m4.compose(V(c.x - cx, c.y, c.z - cz), q.identity(), V(c.w, c.h, c.d)); im.setMatrixAt(i, m4);
        im.setColorAt(i, col.setHex(c.col));
      };
      // 256 px textures: planks with grain and nails, corrugated steel with rust, weathered concrete
      const crateTex = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#8a6438'; c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 6; i++) {
          const y = i * 42.6, v = Math.random() * 0.12;
          c.fillStyle = `rgba(0,0,0,${0.04 + v})`; c.fillRect(0, y, 256, 41);
          U.grain(c, 0, y + 2, 256, 38, true);
          c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, y + 41, 256, 2);
        }
        c.strokeStyle = '#4a3418'; c.lineWidth = 20; c.strokeRect(10, 10, 236, 236);
        c.beginPath(); c.moveTo(16, 16); c.lineTo(240, 240); c.stroke();
        U.grain(c, 0, 0, 256, 20, true); U.grain(c, 0, 236, 256, 20, true);
        c.fillStyle = '#2a2018'; for (const [x, y] of [[10, 10], [246, 10], [10, 246], [246, 246], [128, 10], [128, 246], [10, 128], [246, 128]]) { c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); }
        U.speckle(c, 256, 256, 500, 40, 90, 0.15);
      });
      const contTex = U.canvasTex(256, 128, (c) => {
        c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 128);
        for (let x = 0; x < 256; x += 16) { // corrugation: light ridge, dark groove
          const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, 'rgba(0,0,0,.25)'); g.addColorStop(0.35, 'rgba(255,255,255,.1)'); g.addColorStop(0.7, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
          c.fillStyle = g; c.fillRect(x, 0, 16, 128);
        }
        U.streaks(c, 256, 128, 14, 'rgba(110,50,20,.35)');
        U.speckle(c, 256, 128, 700, 60, 120, 0.12);
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, 256, 5); c.fillRect(0, 123, 256, 5);
      });
      const concTex = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#a19d94'; c.fillRect(0, 0, 256, 256);
        U.speckle(c, 256, 256, 4000, 120, 200, 0.35);
        for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(60,55,45,${0.05 + Math.random() * 0.08})`; c.beginPath(); c.ellipse(Math.random() * 256, Math.random() * 256, 20 + Math.random() * 50, 10 + Math.random() * 30, Math.random() * 3, 0, 7); c.fill(); }
        U.streaks(c, 256, 256, 10, 'rgba(50,45,40,.18)');
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 127, 256, 2); c.fillRect(127, 0, 2, 256);
        c.strokeStyle = 'rgba(30,30,30,.35)'; c.lineWidth = 1;
        for (let i = 0; i < 4; i++) { c.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 30; c.lineTo(x, y); } c.stroke(); }
      });
      const woodTex = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#7a5634'; c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 4; i++) { const y = i * 64; c.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.1})`; c.fillRect(0, y, 256, 62); U.grain(c, 0, y + 2, 256, 58, true); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, y + 62, 256, 2); }
      });
      const S = this.solids;
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: crateTex }), S.crate, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: contTex }), S.container, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: concTex }), S.concrete, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: woodTex }), S.wood, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x5a6066 }), S.metal, boxFill);
      // buildings
      const plaster = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, 256, 256);
        U.speckle(c, 256, 256, 6000, 205, 255, 0.6);
        for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(120,110,95,${0.03 + Math.random() * 0.05})`; c.beginPath(); c.ellipse(Math.random() * 256, Math.random() * 256, 15 + Math.random() * 45, 10 + Math.random() * 30, 0, 0, 7); c.fill(); }
        U.streaks(c, 256, 256, 8, 'rgba(90,85,75,.12)');
      });
      const planks = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#f0f0f0'; c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 4; i++) { const y = i * 64; c.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.06})`; c.fillRect(0, y, 256, 62); U.grain(c, 0, y + 2, 256, 58, true); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, y + 62, 256, 2); }
      });
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: plaster }), S.wall, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: planks }), S.floor, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), S.furn, boxFill);
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), S.roof, boxFill);
      // military: tent canvas, chain-link fence panels (see-through), sandbags
      const canvasTex = U.canvasTex(64, 64, (c) => {
        c.fillStyle = '#e8e8e0'; c.fillRect(0, 0, 64, 64);
        for (let i = 0; i < 300; i++) { const v = 200 + Math.random() * 50 | 0; c.fillStyle = `rgb(${v},${v},${v - 8})`; c.fillRect(Math.random() * 64, Math.random() * 64, 3, 1); }
      });
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: canvasTex }), S.canvas, boxFill);
      const fenceTex = U.canvasTex(64, 64, (c) => {
        c.clearRect(0, 0, 64, 64); c.strokeStyle = '#b8bcc0'; c.lineWidth = 2;
        for (let i = -64; i < 128; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); }
        c.fillStyle = '#8a8e92'; c.fillRect(0, 0, 64, 3); c.fillRect(0, 61, 64, 3);
      });
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: fenceTex, alphaTest: 0.4, side: THREE.DoubleSide }), S.fence, boxFill);
      const sandTex = U.canvasTex(64, 64, (c) => {
        c.fillStyle = '#ece4cc'; c.fillRect(0, 0, 64, 64);
        for (let y = 0; y < 64; y += 16) for (let x = (y / 16) % 2 ? -12 : 0; x < 64; x += 24) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, y + 14, 24, 2); c.fillRect(x + 22, y, 2, 16); }
      });
      this.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: sandTex }), S.sand, boxFill);
      // hay bales (fields), lying cylinders
      const hayGeo = new THREE.CylinderGeometry(0.65, 0.65, 1.4, 14); hayGeo.rotateZ(Math.PI / 2);
      this.instanced(hayGeo, new THREE.MeshLambertMaterial({ color: 0xd8b860 }), this.hay, (h, i, im, cx, cz) => {
        q.setFromAxisAngle(up, h.ry);
        m4.compose(V(h.x - cx, h.y, h.z - cz), q, V(1, 1, 1)); im.setMatrixAt(i, m4);
      });

      this.instanced(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshPhongMaterial({ color: 0xffffff, flatShading: true, shininess: 0 }), this.rocks, (k, i, im, cx, cz) => {
        q.setFromAxisAngle(up, k.ry);
        m4.compose(V(k.x - cx, k.y, k.z - cz), q, V(k.sx, k.sy, k.sz)); im.setMatrixAt(i, m4);
        const g = U.rr(r, 0.45, 0.62); im.setColorAt(i, col.setRGB(g, g * 0.98, g * 0.93));
      });
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 4, 6); trunkGeo.translate(0, 2, 0);
      const coneA = new THREE.ConeGeometry(2.2, 4.2, 7); coneA.translate(0, 4.2, 0);
      const coneB = new THREE.ConeGeometry(1.5, 3.2, 7); coneB.translate(0, 6.4, 0);
      for (const t of this.trees) t.col = new THREE.Color(U.rr(r, 0.17, 0.24), U.rr(r, 0.33, 0.45), U.rr(r, 0.15, 0.2));
      const treeFill = (withCol) => (t, i, im, cx, cz) => {
        q.setFromAxisAngle(up, t.ry);
        m4.compose(V(t.x - cx, t.y, t.z - cz), q, V(t.sc, t.sc, t.sc)); im.setMatrixAt(i, m4);
        if (withCol) im.setColorAt(i, t.col);
      };
      this.instanced(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5a3d26 }), this.trees, treeFill(false));
      const leafMat = new THREE.MeshPhongMaterial({ color: 0xffffff, flatShading: true, shininess: 0 });
      this.instanced(coneA, leafMat, this.trees, treeFill(true));
      this.instanced(coneB, leafMat, this.trees, treeFill(true));
      this.instanced(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshPhongMaterial({ color: 0xffffff, flatShading: true, shininess: 0 }), this.bushes, (b, i, im, cx, cz) => {
        m4.compose(V(b.x - cx, b.y + 0.35 * b.sc, b.z - cz), q.identity(), V(1.1 * b.sc, 0.85 * b.sc, 1.1 * b.sc)); im.setMatrixAt(i, m4);
        im.setColorAt(i, col.setRGB(U.rr(r, 0.2, 0.28), U.rr(r, 0.4, 0.5), U.rr(r, 0.16, 0.22)));
      });
    }

    // Split instances into 80 m chunks, one InstancedMesh each, with a correct bounding sphere
    // so the renderer can frustum-cull whole chunks (also for the shadow pass).
    instanced(baseGeo, mat, items, fill) {
      const CH = 80, groups = {};
      for (const it of items) {
        const key = Math.floor((it.x + HALF) / CH) + '_' + Math.floor((it.z + HALF) / CH);
        (groups[key] = groups[key] || []).push(it);
      }
      for (const key in groups) {
        const arr = groups[key];
        let cx = 0, cy = 0, cz = 0;
        for (const a of arr) { cx += a.x; cy += a.y; cz += a.z; }
        cx /= arr.length; cy /= arr.length; cz /= arr.length;
        let rad = 0;
        for (const a of arr) rad = Math.max(rad, Math.hypot(a.x - cx, a.z - cz, a.y - cy) + Math.max(a.w || 0, a.d || 0, a.h || 0) / 2);
        const g = baseGeo.clone();
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), rad + 12);
        const im = new THREE.InstancedMesh(g, mat, arr.length);
        im.position.set(cx, 0, cz);
        arr.forEach((a, i) => fill(a, i, im, cx, cz));
        im.castShadow = true; im.receiveShadow = true;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        this.scene.add(im);
      }
      baseGeo.dispose();
    }

    insideSolid(x, z, pad) {
      for (const o of this.cellAt(x, z)) {
        if (!o.walk) continue;
        if (o.k === 'box') { if (x > o.mn[0] - pad && x < o.mx[0] + pad && z > o.mn[2] - pad && z < o.mx[2] + pad) return true; }
        else { const dx = x - o.x, dz = z - o.z, m = o.r + pad; if (dx * dx + dz * dz < m * m) return true; }
      }
      return false;
    }

    addPickup(p, x, y, z, ry) {
      let mesh;
      if (p.kind === 'loot') mesh = M.loot(p.id);
      else if (p.kind === 'weapon') { mesh = M.gunMerged(p.id); mesh.scale.setScalar(1.3); mesh.rotation.z = Math.PI / 2; y += 0.06; }
      else if (p.kind === 'syringe') mesh = M.syringe();
      else if (p.kind === 'armor') mesh = M.armorModel(p.id);
      else if (p.kind === 'grenade') { mesh = M.gun('grenade'); mesh.scale.setScalar(1.6); y += 0.07; }
      else mesh = M.ammoBox();
      mesh.position.set(x, y + 0.01, z);
      mesh.rotation.y = ry || 0;
      mesh.traverse((o) => { o.castShadow = false; });
      this.scene.add(mesh);
      p.mesh = mesh;
      p.pos = mesh.position;
      this.pickups.push(p);
      return p;
    }
    removePickup(p) {
      const i = this.pickups.indexOf(p);
      if (i >= 0) this.pickups.splice(i, 1);
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
    }

    groundAt(x, z, feetY) {
      let g = this.heightAt(x, z);
      for (const o of this.cellAt(x, z)) {
        if (!o.walk || feetY < o.top - 0.45 || o.top <= g) continue;
        if (o.k === 'box') { if (x >= o.mn[0] && x <= o.mx[0] && z >= o.mn[2] && z <= o.mx[2]) g = o.top; }
        else { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz <= o.r * o.r) g = o.top; }
      }
      return g;
    }
    slopeOK(x0, z0, x1, z1, feetY) {
      const h0 = this.heightAt(x0, z0);
      if (feetY > h0 + 0.3) return true; // standing on something / in the air
      const dist = Math.hypot(x1 - x0, z1 - z0);
      return this.heightAt(x1, z1) - h0 <= dist * 1.25 + 0.01;
    }
    resolve(p, rad, height) {
      const feet = p.y;
      for (const o of this.cellAt(p.x, p.z)) {
        if (!o.walk) continue;
        if (feet >= o.top - 0.45) continue; // standing on / above it
        if (o.k === 'box') {
          if (feet + height < o.mn[1]) continue;
          const cx = U.clamp(p.x, o.mn[0], o.mx[0]), cz = U.clamp(p.z, o.mn[2], o.mx[2]);
          const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
          if (d2 < rad * rad) {
            if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (rad - d) / d; p.x += dx * k; p.z += dz * k; }
            else {
              const l = p.x - o.mn[0], rr = o.mx[0] - p.x, n = p.z - o.mn[2], f = o.mx[2] - p.z, m = Math.min(l, rr, n, f);
              if (m === l) p.x = o.mn[0] - rad; else if (m === rr) p.x = o.mx[0] + rad; else if (m === n) p.z = o.mn[2] - rad; else p.z = o.mx[2] + rad;
            }
          }
        } else {
          if (feet + height < o.y0) continue;
          const dx = p.x - o.x, dz = p.z - o.z, m = o.r + rad, d2 = dx * dx + dz * dz;
          if (d2 < m * m) {
            const d = Math.sqrt(d2) || 0.001;
            p.x = o.x + dx / d * m; p.z = o.z + dz / d * m;
          }
        }
      }
      p.x = U.clamp(p.x, -BOUND, BOUND);
      p.z = U.clamp(p.z, -BOUND, BOUND);
    }
    // mode: 'bullet' (trunks, rocks, boxes, walls) or 'sight' (also foliage and bushes).
    // Walks the spatial grid along the ray (DDA) so only nearby obstacles are tested.
    raycast(o, d, max, mode) {
      let best = max;
      const st = ++this.stamp;
      const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z;
      const x = ox + HALF, z = oz + HALF;
      let i = Math.floor(x / GC), j = Math.floor(z / GC);
      if (i >= 0 && i < GN && j >= 0 && j < GN) {
        const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
        const adx = Math.abs(dx), adz = Math.abs(dz);
        const tdx = adx > 1e-9 ? GC / adx : Infinity, tdz = adz > 1e-9 ? GC / adz : Infinity;
        let tmx = adx > 1e-9 ? (dx > 0 ? (i + 1) * GC - x : x - i * GC) / adx : Infinity;
        let tmz = adz > 1e-9 ? (dz > 0 ? (j + 1) * GC - z : z - j * GC) / adz : Infinity;
        let tCell = 0;
        while (tCell <= best) {
          for (const b of this.grid[j * GN + i]) {
            if (b._s === st) continue;
            b._s = st;
            if (mode === 'bullet' ? !b.bullet : !b.sight) continue;
            const t = b.k === 'box' ? U.rayAABB(ox, oy, oz, dx, dy, dz, b.mn, b.mx) : U.rayCyl(ox, oy, oz, dx, dy, dz, b.x, b.z, b.r, b.y0, b.y1);
            if (t < best) best = t;
          }
          if (tmx < tmz) { tCell = tmx; tmx += tdx; i += si; } else { tCell = tmz; tmz += tdz; j += sj; }
          if (i < 0 || i >= GN || j < 0 || j >= GN) break;
        }
      }
      const tt = this.rayTerrain(o, d, best);
      if (tt < best) best = tt;
      return best < max ? best : Infinity;
    }
    rayTerrain(o, d, max) {
      const step = 0.8;
      if (o.y < this.heightAt(o.x, o.z)) return 0;
      for (let t = step; t <= max + step; t += step) {
        const tc = Math.min(t, max);
        const x = o.x + d.x * tc, y = o.y + d.y * tc, z = o.z + d.z * tc;
        if (Math.abs(x) > HALF || Math.abs(z) > HALF) return Infinity;
        if (y < this.heightAt(x, z)) {
          let lo = tc - step, hi = tc;
          for (let k = 0; k < 7; k++) {
            const m = (lo + hi) / 2;
            if (o.y + d.y * m < this.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m;
          }
          return lo;
        }
        if (tc >= max) break;
      }
      return Infinity;
    }
    blocked(a, b, mode) {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length();
      d.divideScalar(len);
      return this.raycast(a, d, len - 0.1, mode) !== Infinity;
    }

    update(dt, time, focus) {
      const on = Math.floor(time * 2) % 2 === 0;
      for (const l of this.exitLights) l.visible = on;
      if (this.waterTex) { this.waterTex.offset.x = time * 0.004; this.waterTex.offset.y = time * 0.006; }
      if (focus && this.sun.castShadow) { // keep the shadow frustum around the player
        this.sun.position.set(focus.x + this.sunOffset.x, focus.y + this.sunOffset.y, focus.z + this.sunOffset.z);
        this.sun.target.position.copy(focus);
      }
      if (focus) this.sky.position.copy(focus);
      if (this.rain) this.updateRain(dt, focus);
      // distance culling for small pickups; nearby loot spins slowly so it catches the eye
      if (focus) for (const p of this.pickups) {
        const dx = p.pos.x - focus.x, dz = p.pos.z - focus.z, d2 = dx * dx + dz * dz;
        p.mesh.visible = d2 < 60 * 60;
        if (p.kind !== 'weapon' && d2 < 625) p.mesh.rotation.y += dt * 0.8;
      }
    }
    dispose() {
      if (this.rain) G.Audio.setRain(0);
      U.disposeScene(this.scene);
      this.pickups = [];
    }
  }
  World.WEATHER = WEATHER;
  World.HALF = HALF;
  World.IN = IN;
  World.segDist = segDist;
  World.segHitsRect = segHitsRect;
  G.World = World;
})();
