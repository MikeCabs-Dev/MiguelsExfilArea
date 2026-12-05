'use strict';
// Low-poly models built from primitives. Geometries and materials are shared (flagged keep).
// Enemy soldiers and dropped guns are MERGED into a few vertex-coloured meshes, so their detail
// costs almost nothing in draw calls.
(function () {
  const M = G.Models = {};
  const cache = {};
  const HP = Math.PI / 2;
  function keep(o) { o.userData.keep = true; return o; }
  function lam(color, extra) { return keep(new THREE.MeshLambertMaterial(Object.assign({ color }, extra || {}))); }
  function phong(color, shin, extra) { return keep(new THREE.MeshPhongMaterial(Object.assign({ color, shininess: shin, specular: 0x333333 }, extra || {}))); }

  M.mats = {
    // weapons (viewmodel keeps these materials, so metal has a little sheen)
    metal: phong(0x2c2d30, 40), metalLight: phong(0xb4b4b8, 70, { specular: 0x666666 }), dark: phong(0x141414, 25),
    polymer: phong(0x1f1f1f, 8), wood: phong(0x7a4421, 20), woodDark: phong(0x5a3016, 20), olive: phong(0x4b5320, 10),
    magOrange: phong(0x8a4a1c, 15), tan: phong(0xb8a27a, 14, { specular: 0x2a2620 }), steel: phong(0x6a6c70, 60, { specular: 0x777777 }), fde: phong(0x8a7a5a, 10),
    metalDS: phong(0x1d1d1f, 30, { side: THREE.DoubleSide }), lensBlue: phong(0x1a3a6a, 90, { specular: 0xaaaaaa }),
    redFiber: keep(new THREE.MeshBasicMaterial({ color: 0xff3020 })),
    // hands
    glove: phong(0x1c1c1e, 6), knuckle: phong(0x2e2e30, 6), sleeve: lam(0x3b4630), cuff: lam(0x2a3324), watch: phong(0x111111, 60), watchFace: lam(0x8aa8c8),
    // soldier (colour source for merging)
    suit: lam(0x1e2638), suit2: lam(0x262f42), armor: lam(0x16191e), strap: lam(0x0f1114), boot: lam(0x15130f),
    bootSole: lam(0x070707), lace: lam(0x3a3630), mask: lam(0x121418), visor: lam(0xd8f040), helmet: lam(0x22282e),
    vest: lam(0x2f3a28), pouch: lam(0x3a4430), sMetal: lam(0x55585c),
    // loot
    ammo: lam(0x4a5a2a), stripe: lam(0xd8b020),
    timber: lam(0x9a7448), timberEnd: lam(0xd8b888), iron: phong(0x5d6068, 55, { specular: 0x555555 }),
    nail: phong(0xa0a3a8, 80, { specular: 0x777777 }), tape: phong(0x60656a, 35), cardboard: lam(0xb89870),
    rope: lam(0xb59a62), ropeDark: lam(0x7a6238), cover: lam(0x6a1e1e), pages: lam(0xece6d2), coverGold: lam(0xc8a040),
    spray: lam(0xc0392b), cap: lam(0xeeeeee), hammerHead: lam(0x555a60), battery: lam(0x1a1a1a), battTop: lam(0xe0b000),
    phone: lam(0x0a0a0a), screen: keep(new THREE.MeshBasicMaterial({ color: 0x4a7dff })),
    gold: keep(new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.8, roughness: 0.3, emissive: 0x4a3000 })),
    syrBody: lam(0xe8eef0), syrLiquid: lam(0xd02030), red: lam(0xd02020),
    bottle: keep(new THREE.MeshPhongMaterial({ color: 0x6ab0e8, transparent: true, opacity: 0.7, shininess: 90 })), bottleCap: lam(0x1a50c8),
    label: lam(0xf0f0f0), sausage: phong(0x8a3a22, 40), sausageEnd: lam(0x5a2414),
    pcb: lam(0x1a5a2a), gpuShroud: phong(0x202226, 30), fan: lam(0x55585c), gpuAccent: lam(0x76b900),
  };
  // Surface textures for weapon materials (light greyscale so they just modulate the colour):
  // brushed metal, stippled polymer, wood grain, worn paint
  (function () {
    const U = G.U;
    const mk = (draw, rep) => { const t = U.canvasTex(256, 256, draw, true); t.repeat.set(rep, rep); return t; };
    const brushed = mk((c) => {
      c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) { const v = 170 + Math.random() * 85 | 0; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * 256, Math.random() * 256, 20 + Math.random() * 80, 1); }
      U.speckle(c, 256, 256, 300, 120, 170, 0.25, 1.5); // tiny wear marks
    }, 6);
    const stipple = mk((c) => {
      c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, 256, 256);
      U.speckle(c, 256, 256, 9000, 150, 255, 0.55, 2.2);
    }, 6);
    const grainT = mk((c) => {
      c.fillStyle = '#ece4d8'; c.fillRect(0, 0, 256, 256);
      U.grain(c, 0, 0, 256, 256, true);
      U.speckle(c, 256, 256, 400, 160, 210, 0.2);
    }, 3);
    const worn = mk((c) => {
      c.fillStyle = '#e0e0e0'; c.fillRect(0, 0, 256, 256);
      U.speckle(c, 256, 256, 2500, 170, 255, 0.35, 2);
      for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 12, 1.5); } // scuffs
    }, 5);
    const k = M.mats;
    for (const n of ['metal', 'metalLight', 'steel', 'metalDS']) { k[n].map = brushed; k[n].needsUpdate = true; }
    for (const n of ['polymer', 'dark']) { k[n].map = stipple; k[n].needsUpdate = true; }
    for (const n of ['wood', 'woodDark']) { k[n].map = grainT; k[n].needsUpdate = true; }
    for (const n of ['olive', 'tan', 'magOrange']) { k[n].map = worn; k[n].needsUpdate = true; }
    for (const n of ['glove', 'knuckle']) { k[n].map = stipple; k[n].needsUpdate = true; }
  })();
  M.vcLam = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
  M.vcPhong = keep(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x222222 }));

  M.box = function (w, h, d) {
    const k = 'b' + w + '_' + h + '_' + d;
    return cache[k] || (cache[k] = keep(new THREE.BoxGeometry(w, h, d)));
  };
  M.cyl = function (r, h, seg, open) {
    const k = 'c' + r + '_' + h + '_' + (seg || 10) + (open ? 'o' : '');
    return cache[k] || (cache[k] = keep(new THREE.CylinderGeometry(r, r, h, seg || 10, 1, !!open)));
  };
  M.tor = function (r, tube, rs, ts) {
    const k = 'tor' + r + '_' + tube + '_' + rs + '_' + ts;
    return cache[k] || (cache[k] = keep(new THREE.TorusGeometry(r, tube, rs || 8, ts || 24)));
  };
  M.cylT = function (rt, rb, h, seg) {
    const k = 't' + rt + '_' + rb + '_' + h + '_' + (seg || 10);
    return cache[k] || (cache[k] = keep(new THREE.CylinderGeometry(rt, rb, h, seg || 10)));
  };
  // box with rounded (bevelled) edges, centred like BoxGeometry
  M.rbox = function (w, h, d) {
    const m = Math.min(w, h, d);
    if (m < 0.0035) return M.box(w, h, d);
    const k = 'r' + w + '_' + h + '_' + d;
    if (cache[k]) return cache[k];
    const b = Math.min(0.006, m * 0.22);
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + b, -h / 2 + b); s.lineTo(w / 2 - b, -h / 2 + b); s.lineTo(w / 2 - b, h / 2 - b); s.lineTo(-w / 2 + b, h / 2 - b); s.lineTo(-w / 2 + b, -h / 2 + b);
    const depth = Math.max(0.0005, d - 2 * b);
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    return (cache[k] = keep(geo));
  };
  M.sph = function (r, ws, hs) {
    const k = 's' + r + '_' + (ws || 10);
    return cache[k] || (cache[k] = keep(new THREE.SphereGeometry(r, ws || 10, hs || 8)));
  };
  M.hemi = function (r) {
    const k = 'h' + r;
    return cache[k] || (cache[k] = keep(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)));
  };
  function part(parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    if (sx !== undefined) m.scale.set(sx, sy, sz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  M.part = part;

  // Merge every mesh under root into one non-indexed BufferGeometry with vertex colours
  M.mergeGeo = function (root) {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const P = [], Nn = [], C = [], m = new THREE.Matrix4();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      m.multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(m);
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = o.material.color;
      for (let i = 0; i < p.length; i++) { P.push(p[i]); Nn.push(n[i]); }
      for (let i = 0; i < p.length / 3; i++) C.push(c.r, c.g, c.b);
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.computeBoundingSphere();
    return keep(geo);
  };

  // ---------------- guns: pointing along -Z, origin at the top of the grip ----------------
  // hi = high-detail version (first-person view, shop icons): rounded/bevelled edges, smoother round parts.
  // Enemies' and dropped guns use the cheaper low version.
  M.gun = function (id, hi) {
    const g = new THREE.Group(), k = M.mats;
    const B = (w, h, d, mat, x, y, z, rx, ry, rz) => part(g, hi ? M.rbox(w, h, d) : M.box(w, h, d), mat, x, y, z, rx, ry, rz);
    const C = (r, len, mat, x, y, z, open, seg) => part(g, M.cyl(r, len, hi ? Math.max(36, seg || 0) : seg || 12, open), mat, x, y, z, HP); // along Z
    const X = (r, len, mat, x, y, z) => part(g, M.cyl(r, len, hi ? 16 : 8), mat, x, y, z, 0, 0, HP);                                       // along X (pins)
    let sightY = 0.06, foreZ = -0.25, foreY = 0.03, muzzleZ = -0.45;
    if (id === 'handgun') {
      B(0.03, 0.032, 0.19, k.metalLight, 0, 0.046, -0.075);
      B(0.022, 0.006, 0.17, k.metalLight, 0, 0.064, -0.08);           // top rib
      for (let i = 0; i < 5; i++) B(0.031, 0.024, 0.003, k.dark, 0, 0.048, 0.012 - i * 0.006);
      for (let i = 0; i < 3; i++) B(0.031, 0.02, 0.003, k.dark, 0, 0.048, -0.13 - i * 0.006);
      B(0.002, 0.013, 0.032, k.dark, 0.0155, 0.051, -0.07);
      B(0.012, 0.01, 0.028, k.steel, 0.008, 0.051, -0.07);              // barrel hood in the port
      B(0.026, 0.022, 0.16, k.polymer, 0, 0.02, -0.07);
      for (let i = 0; i < 3; i++) B(0.027, 0.004, 0.006, k.dark, 0, 0.006, -0.105 - i * 0.014); // rail slots
      C(0.007, 0.006, k.dark, 0, 0.046, -0.171);
      B(0.004, 0.008, 0.018, k.metal, 0.015, 0.03, -0.04);              // slide stop
      X(0.003, 0.033, k.metal, 0, 0.026, -0.1);                         // takedown pin
      B(0.03, 0.11, 0.048, k.polymer, 0, -0.035, 0.008, 0.22);
      for (let i = 0; i < 4; i++) B(0.032, 0.012, 0.03, k.dark, 0, -0.012 - i * 0.02, 0.008 + i * 0.004, 0.22); // grip texture
      B(0.034, 0.012, 0.052, k.dark, 0, -0.093, 0.022, 0.22);
      B(0.006, 0.008, 0.008, k.dark, 0.016, 0.004, -0.012);             // mag release
      B(0.008, 0.006, 0.05, k.polymer, 0, -0.016, -0.04);
      B(0.008, 0.025, 0.006, k.polymer, 0, -0.004, -0.065);
      B(0.005, 0.018, 0.006, k.dark, 0, -0.004, -0.03, 0.3);
      B(0.012, 0.012, 0.012, k.dark, 0, 0.04, 0.026);
      B(0.006, 0.012, 0.006, k.dark, 0, 0.067, -0.158);
      B(0.003, 0.003, 0.003, k.redFiber, 0, 0.073, -0.161);
      B(0.009, 0.011, 0.008, k.dark, -0.01, 0.067, 0.014);
      B(0.009, 0.011, 0.008, k.dark, 0.01, 0.067, 0.014);
      sightY = 0.068; foreZ = null; muzzleZ = -0.175;
    } else if (id === 'glock') { // Glock 18: blocky black slide, auto selector, extended magazine
      B(0.03, 0.03, 0.185, k.dark, 0, 0.047, -0.075);
      for (let i = 0; i < 5; i++) B(0.031, 0.022, 0.003, k.polymer, 0, 0.048, 0.01 - i * 0.006);
      B(0.002, 0.012, 0.035, k.polymer, 0.0155, 0.052, -0.075);
      B(0.012, 0.009, 0.03, k.steel, 0.008, 0.052, -0.075);              // barrel hood in the port
      for (let i = 0; i < 3; i++) B(0.031, 0.004, 0.01, k.polymer, 0, 0.034, -0.15 + i * 0.012); // vent cuts (G18C)
      B(0.027, 0.021, 0.16, k.polymer, 0, 0.021, -0.07);
      for (let i = 0; i < 3; i++) B(0.028, 0.004, 0.006, k.dark, 0, 0.008, -0.105 - i * 0.014);
      C(0.0065, 0.006, k.dark, 0, 0.047, -0.169);
      B(0.012, 0.012, 0.012, k.metal, -0.012, 0.05, 0.022);              // auto selector on the slide
      B(0.03, 0.11, 0.048, k.polymer, 0, -0.035, 0.008, 0.22);
      for (let i = 0; i < 4; i++) B(0.032, 0.012, 0.03, k.dark, 0, -0.012 - i * 0.02, 0.008 + i * 0.004, 0.22);
      B(0.027, 0.06, 0.04, k.dark, 0, -0.115, 0.03, 0.22);               // extended magazine
      B(0.031, 0.012, 0.046, k.polymer, 0, -0.148, 0.038, 0.22);
      B(0.008, 0.006, 0.05, k.polymer, 0, -0.016, -0.04);
      B(0.008, 0.025, 0.006, k.polymer, 0, -0.004, -0.065);
      B(0.005, 0.018, 0.006, k.dark, 0, -0.004, -0.03, 0.3);
      B(0.006, 0.012, 0.006, k.metalLight, 0, 0.068, -0.158);
      B(0.009, 0.011, 0.008, k.dark, -0.01, 0.068, 0.014); B(0.009, 0.011, 0.008, k.dark, 0.01, 0.068, 0.014);
      sightY = 0.069; foreZ = null; muzzleZ = -0.175;
    } else if (id === 'mp5') {
      B(0.048, 0.06, 0.3, k.metal, 0, 0.04, -0.08);
      C(0.026, 0.3, k.metal, 0, 0.066, -0.08);
      for (let i = 0; i < 4; i++) X(0.004, 0.05, k.dark, 0, 0.022, -0.2 + i * 0.07);   // rivets / pins
      C(0.012, 0.2, k.metal, 0, 0.075, -0.32);
      B(0.03, 0.01, 0.012, k.dark, -0.02, 0.075, -0.34);
      C(0.03, 0.15, k.polymer, 0, 0.034, -0.29, false, 14);              // round handguard
      for (let i = 0; i < 5; i++) C(0.0305, 0.006, k.dark, 0, 0.034, -0.235 - i * 0.026, false, 14);
      C(0.011, 0.1, k.dark, 0, 0.045, -0.41);
      C(0.014, 0.03, k.metal, 0, 0.045, -0.44);                          // barrel lug
      C(0.018, 0.02, k.metalDS, 0, 0.088, -0.38, true);
      B(0.012, 0.02, 0.02, k.metal, 0, 0.072, -0.38);
      C(0.018, 0.025, k.metal, 0, 0.09, 0.03);                           // rear drum sight
      B(0.036, 0.03, 0.05, k.metal, 0, 0.0, -0.15);
      B(0.026, 0.09, 0.045, k.dark, 0, -0.05, -0.155, 0.15);
      B(0.026, 0.09, 0.042, k.dark, 0, -0.13, -0.135, 0.4);
      B(0.028, 0.012, 0.046, k.metal, 0, -0.18, -0.115, 0.4);            // mag base
      B(0.034, 0.1, 0.042, k.polymer, 0, -0.035, 0.03, 0.25);
      B(0.03, 0.02, 0.07, k.polymer, 0, 0.0, 0.0);
      B(0.008, 0.006, 0.045, k.polymer, 0, -0.018, -0.03);
      B(0.004, 0.012, 0.025, k.metal, 0.018, 0.012, 0.0, 0, 0, 0.2);     // selector
      B(0.006, 0.006, 0.2, k.metal, 0.018, 0.045, 0.17); B(0.006, 0.006, 0.2, k.metal, -0.018, 0.045, 0.17);
      B(0.035, 0.09, 0.02, k.polymer, 0, 0.025, 0.27);
      B(0.012, 0.02, 0.008, k.metal, 0, -0.02, 0.27);                    // sling loop
      // red dot
      B(0.024, 0.02, 0.05, k.dark, 0, 0.1, -0.05);
      C(0.022, 0.06, k.metalDS, 0, 0.128, -0.05, true);
      C(0.025, 0.008, k.metalDS, 0, 0.128, -0.08, true);
      C(0.025, 0.008, k.metalDS, 0, 0.128, -0.02, true);
      B(0.012, 0.014, 0.014, k.dark, 0.026, 0.128, -0.05);
      sightY = 0.128; foreZ = -0.29; foreY = 0.034; muzzleZ = -0.46;
    } else if (id === 'm4') {
      B(0.045, 0.05, 0.2, k.metal, 0, 0.02, -0.05);
      B(0.05, 0.045, 0.24, k.metal, 0, 0.065, -0.07);
      B(0.024, 0.01, 0.24, k.dark, 0, 0.092, -0.07);
      for (let i = 0; i < 7; i++) B(0.027, 0.005, 0.009, k.dark, 0, 0.099, -0.18 + i * 0.035);
      B(0.03, 0.01, 0.02, k.dark, 0, 0.088, 0.062);
      B(0.002, 0.02, 0.05, k.dark, 0.026, 0.065, -0.05);
      B(0.004, 0.022, 0.054, k.metal, 0.027, 0.065, -0.05);              // dust cover
      C(0.008, 0.02, k.metal, 0.028, 0.07, 0.0);                         // forward assist
      B(0.004, 0.01, 0.022, k.steel, -0.024, 0.01, 0.005, 0, 0, 0.3);    // selector
      B(0.006, 0.01, 0.01, k.dark, 0.024, 0.008, -0.08);                  // mag release
      B(0.004, 0.025, 0.012, k.dark, -0.024, 0.02, -0.06);                // bolt catch
      X(0.003, 0.048, k.steel, 0, 0.02, 0.03); X(0.003, 0.048, k.steel, 0, 0.03, -0.13); // takedown pins
      B(0.06, 0.06, 0.25, k.polymer, 0, 0.06, -0.32);
      B(0.066, 0.012, 0.24, k.dark, 0, 0.06, -0.32);
      B(0.012, 0.068, 0.24, k.dark, 0, 0.06, -0.32);
      for (let i = 0; i < 5; i++) B(0.064, 0.064, 0.008, k.dark, 0, 0.06, -0.22 - i * 0.045);
      for (let i = 0; i < 4; i++) X(0.004, 0.068, k.steel, 0, 0.075, -0.24 - i * 0.055);  // rail screws
      B(0.02, 0.04, 0.02, k.dark, 0, 0.09, -0.47);
      B(0.008, 0.04, 0.008, k.dark, 0, 0.12, -0.47);
      B(0.03, 0.006, 0.008, k.dark, 0, 0.104, -0.47);
      C(0.01, 0.18, k.dark, 0, 0.06, -0.53);
      C(0.014, 0.045, k.dark, 0, 0.06, -0.635);
      for (let i = 0; i < 3; i++) B(0.03, 0.004, 0.035, k.metal, 0, 0.06, -0.635 + (i - 1) * 0.0, 0, 0, i * 1.05); // flash hider prongs
      B(0.04, 0.04, 0.07, k.metal, 0, 0.0, -0.1);
      B(0.028, 0.07, 0.06, k.fde, 0, -0.04, -0.1, 0.08);
      B(0.028, 0.08, 0.058, k.fde, 0, -0.11, -0.092, 0.2);
      B(0.032, 0.014, 0.064, k.dark, 0, -0.152, -0.084, 0.2);           // mag base
      for (let i = 0; i < 3; i++) B(0.029, 0.004, 0.05, k.dark, 0, -0.06 - i * 0.03, -0.098 + i * 0.004, 0.12); // mag ribs
      B(0.032, 0.1, 0.042, k.polymer, 0, -0.04, 0.04, 0.3);
      B(0.008, 0.006, 0.05, k.metal, 0, -0.012, -0.02);
      C(0.014, 0.18, k.metal, 0, 0.06, 0.12);
      C(0.018, 0.012, k.steel, 0, 0.06, 0.035);                          // castle nut
      B(0.04, 0.075, 0.12, k.polymer, 0, 0.045, 0.2);
      B(0.03, 0.02, 0.04, k.dark, 0, 0.0, 0.18);                         // stock latch
      B(0.042, 0.085, 0.015, k.dark, 0, 0.045, 0.265);
      B(0.012, 0.02, 0.008, k.metal, 0, 0.0, 0.25);                      // sling swivel
      // holo sight
      B(0.04, 0.02, 0.08, k.dark, 0, 0.108, -0.06);
      B(0.005, 0.05, 0.045, k.dark, -0.024, 0.14, -0.07);
      B(0.005, 0.05, 0.045, k.dark, 0.024, 0.14, -0.07);
      B(0.054, 0.006, 0.06, k.dark, 0, 0.168, -0.07);
      B(0.01, 0.012, 0.03, k.dark, 0.026, 0.115, -0.04);
      B(0.008, 0.008, 0.008, k.steel, 0.026, 0.115, -0.06);
      sightY = 0.14; foreZ = -0.32; foreY = 0.06; muzzleZ = -0.66;
    } else if (id === 'ak') {
      B(0.048, 0.065, 0.3, k.metal, 0, 0.035, -0.04);
      B(0.046, 0.02, 0.26, k.metal, 0, 0.075, -0.03);
      for (let i = 0; i < 6; i++) B(0.047, 0.003, 0.012, k.dark, 0, 0.0855, -0.13 + i * 0.045); // dust cover ribs
      for (let i = 0; i < 4; i++) X(0.004, 0.052, k.steel, 0, 0.01 + (i % 2) * 0.03, -0.15 + i * 0.07); // rivets
      B(0.004, 0.04, 0.16, k.steel, 0.026, 0.05, -0.04, 0.12);           // selector lever
      B(0.03, 0.025, 0.04, k.metal, 0, 0.08, -0.17);
      B(0.02, 0.006, 0.05, k.metal, 0, 0.095, -0.17, -0.1);              // rear sight leaf
      B(0.056, 0.05, 0.2, k.wood, 0, 0.025, -0.3);
      for (let i = 0; i < 3; i++) B(0.057, 0.004, 0.16, k.woodDark, 0, 0.012 + i * 0.012, -0.3);
      B(0.04, 0.03, 0.16, k.wood, 0, 0.07, -0.28);
      B(0.03, 0.035, 0.03, k.metal, 0, 0.06, -0.41);
      C(0.009, 0.16, k.metal, 0, 0.075, -0.48);
      C(0.004, 0.24, k.steel, 0, 0.018, -0.5);                           // cleaning rod
      B(0.02, 0.04, 0.02, k.metal, 0, 0.065, -0.6);
      B(0.012, 0.02, 0.02, k.metal, 0, 0.02, -0.6);                      // bayonet lug
      B(0.005, 0.02, 0.005, k.dark, 0, 0.09, -0.6);
      C(0.011, 0.26, k.dark, 0, 0.04, -0.52);
      C(0.015, 0.05, k.metal, 0, 0.04, -0.67);
      B(0.026, 0.08, 0.06, k.magOrange, 0, -0.035, -0.11, 0.15);
      B(0.026, 0.08, 0.058, k.magOrange, 0, -0.105, -0.095, 0.4);
      B(0.026, 0.07, 0.055, k.magOrange, 0, -0.165, -0.065, 0.65);
      for (let i = 0; i < 3; i++) B(0.027, 0.004, 0.05, k.woodDark, 0, -0.06 - i * 0.045, -0.1 + i * 0.012, 0.25 + i * 0.2); // mag ribs
      B(0.028, 0.012, 0.058, k.metal, 0, -0.2, -0.04, 0.65);
      B(0.008, 0.006, 0.06, k.metal, 0, -0.012, -0.02);
      B(0.032, 0.1, 0.042, k.woodDark, 0, -0.04, 0.05, 0.3);
      B(0.04, 0.06, 0.12, k.wood, 0, 0.03, 0.17);
      B(0.042, 0.1, 0.14, k.wood, 0, 0.0, 0.29, -0.12);
      B(0.044, 0.105, 0.012, k.dark, 0, -0.005, 0.36, -0.12);
      B(0.012, 0.02, 0.008, k.metal, 0, -0.05, 0.3);                     // sling swivel
      // side mount + optic
      B(0.006, 0.05, 0.08, k.dark, 0.028, 0.07, -0.06);
      B(0.034, 0.012, 0.05, k.dark, 0.012, 0.1, -0.06);
      C(0.026, 0.09, k.metalDS, 0, 0.128, -0.06, true);
      C(0.029, 0.01, k.metalDS, 0, 0.128, -0.105, true);
      C(0.029, 0.01, k.metalDS, 0, 0.128, -0.015, true);
      B(0.012, 0.014, 0.014, k.dark, -0.03, 0.128, -0.06);
      sightY = 0.128; foreZ = -0.3; foreY = 0.025; muzzleZ = -0.69;
    } else if (id === 'scar') { // SCAR-H, flat dark earth
      const T = k.tan;
      B(0.052, 0.06, 0.42, T, 0, 0.07, -0.12);                                   // monolithic upper receiver
      B(0.03, 0.012, 0.42, k.dark, 0, 0.106, -0.12);                            // full-length top rail
      for (let i = 0; i < 10; i++) B(0.032, 0.005, 0.01, k.dark, 0, 0.114, -0.31 + i * 0.042);
      B(0.01, 0.036, 0.18, k.dark, 0.031, 0.066, -0.26); B(0.01, 0.036, 0.18, k.dark, -0.031, 0.066, -0.26); // side rails
      B(0.012, 0.03, 0.17, k.dark, 0, 0.03, -0.26);                              // bottom rail
      for (let i = 0; i < 4; i++) B(0.054, 0.004, 0.02, k.dark, 0, 0.088, -0.05 - i * 0.04); // receiver grooves
      B(0.046, 0.05, 0.2, T, 0, 0.018, -0.03);                                   // lower receiver
      B(0.012, 0.016, 0.03, k.dark, -0.034, 0.08, -0.07);                        // charging handle (left)
      B(0.004, 0.01, 0.022, k.steel, 0.025, 0.012, 0.01, 0, 0, 0.3);             // selector
      X(0.003, 0.05, k.steel, 0, 0.02, 0.04); X(0.003, 0.05, k.steel, 0, 0.03, -0.11);
      B(0.036, 0.09, 0.075, k.dark, 0, -0.045, -0.1, 0.05);                      // 20-round steel mag
      B(0.036, 0.075, 0.074, k.dark, 0, -0.12, -0.096, 0.1);
      B(0.04, 0.014, 0.08, k.dark, 0, -0.163, -0.092, 0.1);
      for (let i = 0; i < 3; i++) B(0.037, 0.004, 0.06, k.metal, 0, -0.06 - i * 0.03, -0.1, 0.07);
      B(0.034, 0.1, 0.044, k.dark, 0, -0.04, 0.05, 0.3);                         // grip
      B(0.008, 0.006, 0.05, k.dark, 0, -0.012, 0.0);
      B(0.03, 0.03, 0.03, k.dark, 0, 0.062, -0.36);                              // gas block
      C(0.012, 0.14, k.dark, 0, 0.062, -0.42);                                   // barrel
      C(0.017, 0.06, k.dark, 0, 0.062, -0.51);                                   // flash hider
      for (let i = 0; i < 3; i++) B(0.035, 0.004, 0.03, k.metal, 0, 0.062, -0.52, 0, 0, i * 1.05);
      // folding stock with cheek riser
      B(0.044, 0.06, 0.07, T, 0, 0.06, 0.13);
      B(0.03, 0.02, 0.2, T, 0, 0.078, 0.26); B(0.03, 0.02, 0.19, T, 0, 0.02, 0.25, -0.25);
      B(0.034, 0.025, 0.11, T, 0, 0.098, 0.25);
      B(0.046, 0.11, 0.03, k.dark, 0, 0.045, 0.355);
      B(0.012, 0.02, 0.008, k.metal, 0, 0.0, 0.3);
      // red dot on the top rail
      B(0.03, 0.02, 0.05, k.dark, 0, 0.125, -0.08);
      C(0.024, 0.06, k.metalDS, 0, 0.152, -0.08, true);
      C(0.027, 0.008, k.metalDS, 0, 0.152, -0.11, true);
      C(0.027, 0.008, k.metalDS, 0, 0.152, -0.05, true);
      B(0.012, 0.014, 0.014, k.dark, 0.027, 0.152, -0.08);
      sightY = 0.152; foreZ = -0.27; foreY = 0.066; muzzleZ = -0.55;
    } else if (id === 'spear') { // MCX Spear: coyote-tan receiver, long slotted handguard, folding stock
      const T = k.fde;
      B(0.05, 0.055, 0.26, T, 0, 0.068, -0.06);                                   // upper receiver
      B(0.046, 0.05, 0.2, T, 0, 0.02, -0.04);                                     // lower receiver
      B(0.026, 0.01, 0.62, k.dark, 0, 0.1, -0.2);                                 // full-length top rail
      for (let i = 0; i < 15; i++) B(0.028, 0.005, 0.009, k.dark, 0, 0.107, -0.49 + i * 0.04);
      B(0.058, 0.062, 0.34, T, 0, 0.066, -0.36);                                  // handguard
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) B(0.003, 0.014, 0.036, k.dark, s * 0.0295, 0.06, -0.24 - i * 0.056); // M-LOK slots
      for (let i = 0; i < 4; i++) B(0.03, 0.003, 0.036, k.dark, 0, 0.0345, -0.25 - i * 0.07);   // slots underneath
      B(0.012, 0.016, 0.03, k.dark, -0.031, 0.082, -0.02);                        // side charging handle
      B(0.004, 0.01, 0.022, k.steel, 0.025, 0.012, 0.01, 0, 0, 0.3);              // selector
      B(0.006, 0.01, 0.01, k.dark, 0.024, 0.008, -0.08);                          // mag release
      X(0.003, 0.05, k.steel, 0, 0.02, 0.03); X(0.003, 0.05, k.steel, 0, 0.03, -0.12);
      C(0.011, 0.1, k.dark, 0, 0.066, -0.58);                                     // barrel
      C(0.018, 0.075, k.dark, 0, 0.066, -0.665);                                  // flash hider / suppressor mount
      for (let i = 0; i < 3; i++) B(0.034, 0.004, 0.03, k.metal, 0, 0.066, -0.69, 0, 0, i * 1.05);
      B(0.034, 0.09, 0.072, k.dark, 0, -0.045, -0.1, 0.05);                       // 20-round mag
      B(0.034, 0.072, 0.07, k.dark, 0, -0.118, -0.095, 0.12);
      B(0.038, 0.014, 0.078, k.dark, 0, -0.158, -0.09, 0.12);
      for (let i = 0; i < 3; i++) B(0.035, 0.004, 0.055, k.metal, 0, -0.06 - i * 0.03, -0.1, 0.08);
      B(0.032, 0.1, 0.042, k.polymer, 0, -0.04, 0.045, 0.3);                      // grip
      B(0.008, 0.006, 0.05, k.dark, 0, -0.012, -0.01);                            // trigger guard
      // folding, telescoping stock
      B(0.044, 0.055, 0.06, T, 0, 0.062, 0.12);                                   // hinge block
      B(0.022, 0.022, 0.21, k.dark, 0, 0.078, 0.255);
      B(0.02, 0.02, 0.19, k.dark, 0, 0.03, 0.25, -0.2);
      B(0.036, 0.03, 0.12, T, 0, 0.096, 0.26);                                    // cheek riser
      B(0.046, 0.115, 0.026, k.dark, 0, 0.048, 0.365);                            // butt pad
      B(0.012, 0.02, 0.008, k.metal, 0, 0.0, 0.3);                                // sling swivel
      // holographic sight
      B(0.04, 0.02, 0.08, k.dark, 0, 0.115, -0.06);
      B(0.005, 0.05, 0.045, k.dark, -0.024, 0.147, -0.07);
      B(0.005, 0.05, 0.045, k.dark, 0.024, 0.147, -0.07);
      B(0.054, 0.006, 0.06, k.dark, 0, 0.175, -0.07);
      B(0.01, 0.012, 0.03, k.dark, 0.026, 0.122, -0.04);
      sightY = 0.147; foreZ = -0.34; foreY = 0.066; muzzleZ = -0.7;
    } else if (id === 'sniper') {
      C(0.024, 0.24, k.metal, 0, 0.045, -0.05);
      C(0.02, 0.04, k.metal, 0, 0.045, 0.09);                            // bolt shroud
      part(g, M.cyl(0.006, 0.05), k.metal, 0.035, 0.045, 0.03, 0, 0, HP);
      part(g, M.sph(0.012), k.metal, 0.062, 0.045, 0.03);
      C(0.015, 0.4, k.dark, 0, 0.045, -0.37);
      C(0.012, 0.3, k.dark, 0, 0.045, -0.71);
      for (let i = 0; i < 4; i++) B(0.003, 0.004, 0.22, k.metal, i % 2 ? 0.012 : -0.012, 0.045 + (i < 2 ? 0.008 : -0.008), -0.68); // flutes
      B(0.034, 0.025, 0.06, k.dark, 0, 0.045, -0.87);
      for (let i = 0; i < 3; i++) B(0.036, 0.006, 0.008, k.metal, 0, 0.045, -0.85 - i * 0.015);
      B(0.055, 0.06, 0.42, k.olive, 0, 0.015, -0.33);
      B(0.055, 0.07, 0.24, k.olive, 0, 0.0, -0.02);
      B(0.035, 0.1, 0.045, k.olive, 0, -0.05, 0.07, 0.35);
      B(0.05, 0.12, 0.25, k.olive, 0, 0.0, 0.25);
      B(0.045, 0.03, 0.15, k.olive, 0, 0.07, 0.24);
      B(0.052, 0.125, 0.02, k.dark, 0, 0.0, 0.385);
      B(0.03, 0.05, 0.07, k.dark, 0, -0.035, -0.06);
      B(0.008, 0.006, 0.05, k.dark, 0, -0.04, 0.02);
      B(0.004, 0.01, 0.015, k.steel, 0.026, 0.06, 0.06);                 // safety
      B(0.024, 0.008, 0.2, k.dark, 0, 0.073, -0.05);                     // rail
      C(0.005, 0.22, k.metal, 0.02, -0.018, -0.42); C(0.005, 0.22, k.metal, -0.02, -0.018, -0.42);
      // scope
      B(0.03, 0.04, 0.02, k.dark, 0, 0.085, -0.13); B(0.03, 0.04, 0.02, k.dark, 0, 0.085, 0.02);
      C(0.022, 0.02, k.metal, 0, 0.115, -0.13); C(0.022, 0.02, k.metal, 0, 0.115, 0.02);
      C(0.019, 0.32, k.dark, 0, 0.115, -0.05);
      C(0.032, 0.08, k.dark, 0, 0.115, -0.25);
      C(0.026, 0.06, k.dark, 0, 0.115, 0.13);
      C(0.03, 0.003, k.lensBlue, 0, 0.115, -0.292);
      C(0.034, 0.008, k.metal, 0, 0.115, -0.21);
      part(g, M.cyl(0.012, 0.03), k.metal, 0, 0.145, -0.05);
      part(g, M.cyl(0.012, 0.03), k.metal, 0.03, 0.115, -0.05, 0, 0, HP);
      sightY = 0.115; foreZ = -0.33; foreY = 0.015; muzzleZ = -0.9;
    } else if (id === 'grenade') {
      part(g, M.sph(0.045), k.olive, 0, 0, 0);
      for (let i = -1; i <= 1; i++) part(g, M.cyl(0.046, 0.006, 12), k.dark, 0, i * 0.022, 0);
      part(g, M.cyl(0.013, 0.03), k.metal, 0, 0.05, 0);
      B(0.012, 0.07, 0.02, k.metal, 0.02, 0.02, 0, 0, 0, 0.3);
      part(g, M.cyl(0.016, 0.004, 10, true), k.metalDS, -0.022, 0.066, 0, 0, 0, HP);
      sightY = 0; foreZ = null; muzzleZ = 0;
    }
    g.userData = { id, sightY, foreZ, foreY, muzzleZ };
    return g;
  };

  // single-mesh gun (dropped weapons)
  M.gunMerged = function (id) {
    const key = 'gm_' + id;
    if (!cache[key]) cache[key] = M.mergeGeo(M.gun(id));
    const m = new THREE.Mesh(cache[key], M.vcPhong);
    m.castShadow = true;
    return m;
  };

  // ---------------- first-person hands (gloves with fingers, sleeves, watch) ----------------
  function forearm(g, x, y, z, rx, rz, watch) {
    const k = M.mats;
    // local -Y runs from the wrist back towards the elbow (back/down towards the camera)
    const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.set(rx - Math.PI, 0, -rz); g.add(f);
    part(f, M.cylT(0.03, 0.033, 0.06, 10), k.glove, 0, 0.03, 0);       // glove cuff
    part(f, M.cylT(0.036, 0.04, 0.04, 10), k.cuff, 0, -0.01, 0);        // sleeve cuff
    part(f, M.cylT(0.04, 0.05, 0.36, 10), k.sleeve, 0, -0.2, 0);        // sleeve
    part(f, M.box(0.03, 0.008, 0.2), k.cuff, 0, -0.18, 0.042);          // seam
    if (watch) {
      part(f, M.cylT(0.034, 0.034, 0.018, 12), k.watch, 0, 0.012, 0);
      part(f, M.box(0.03, 0.012, 0.03), k.watch, 0.03, 0.012, 0);
      part(f, M.box(0.002, 0.022, 0.022), k.watchFace, 0.046, 0.012, 0);
    }
  }
  // right hand on a pistol grip (gun space)
  function rightHand(g) {
    const k = M.mats;
    part(g, M.rbox(0.026, 0.085, 0.07), k.glove, 0.028, -0.04, 0.022, 0.25);             // palm (right side of grip)
    part(g, M.rbox(0.03, 0.07, 0.012), k.knuckle, 0.041, -0.04, 0.0, 0.25);              // knuckle pad
    for (let i = 0; i < 3; i++) {
      const y = -0.032 - i * 0.022, z = -0.027 + i * 0.006;
      part(g, M.rbox(0.058, 0.019, 0.02), k.glove, 0.008, y, z, 0.25);                    // finger wraps the front
      part(g, M.rbox(0.016, 0.018, 0.03), k.glove, -0.022, y + 0.002, z + 0.018, 0.25);   // fingertip on the left side
    }
    part(g, M.rbox(0.015, 0.016, 0.034), k.glove, 0.02, -0.004, -0.028);                 // index (straight)
    part(g, M.rbox(0.013, 0.014, 0.022), k.glove, 0.01, -0.01, -0.05, 0.6);               // index tip on trigger
    part(g, M.rbox(0.017, 0.017, 0.05), k.glove, -0.023, 0.016, -0.008, 0, 0.2);          // thumb (left side)
    part(g, M.rbox(0.04, 0.05, 0.04), k.glove, 0.032, -0.072, 0.06, 0.6);                 // heel of the hand
    forearm(g, 0.04, -0.09, 0.09, 2.0, -0.15, false);
  }
  // left hand under a handguard at (foreY, foreZ)
  function leftHand(g, fy, fz) {
    const k = M.mats;
    part(g, M.rbox(0.062, 0.022, 0.085), k.glove, -0.004, fy - 0.045, fz);                // palm under
    for (let i = 0; i < 4; i++) part(g, M.rbox(0.016, 0.046, 0.018), k.glove, 0.04, fy - 0.015, fz - 0.032 + i * 0.021); // fingers up the right side
    part(g, M.rbox(0.012, 0.02, 0.07), k.knuckle, 0.034, fy - 0.04, fz);
    part(g, M.rbox(0.016, 0.022, 0.06), k.glove, -0.04, fy - 0.01, fz + 0.005, 0, -0.15); // thumb on the left side
    forearm(g, -0.03, fy - 0.08, fz + 0.07, 2.05, 0.45, true);
  }
  // left hand supporting a pistol (wraps around the right hand)
  function supportHand(g) {
    const k = M.mats;
    part(g, M.rbox(0.024, 0.08, 0.07), k.glove, -0.034, -0.045, 0.018, 0.25);
    for (let i = 0; i < 4; i++) part(g, M.rbox(0.062, 0.019, 0.02), k.glove, 0.004, -0.034 - i * 0.021, -0.048 + i * 0.006, 0.25);
    part(g, M.rbox(0.016, 0.016, 0.05), k.glove, -0.028, 0.004, -0.058, 0, -0.1);
    forearm(g, -0.05, -0.09, 0.09, 2.0, 0.35, true);
  }
  M.viewmodel = function (id) {
    const g = M.gun(id, true), u = g.userData;
    if (id === 'grenade') {
      const k = M.mats;
      part(g, M.box(0.06, 0.02, 0.07), k.glove, 0, -0.05, 0.01);
      for (let i = 0; i < 4; i++) part(g, M.box(0.016, 0.05, 0.018), k.glove, 0.04, -0.02, -0.03 + i * 0.02);
      part(g, M.box(0.016, 0.04, 0.02), k.glove, -0.04, -0.01, 0.0);
      forearm(g, 0.02, -0.09, 0.05, 2.0, -0.2, false);
    } else {
      rightHand(g);
      if (u.foreZ !== null) leftHand(g, u.foreY, u.foreZ);
      else supportHand(g);
    }
    g.traverse((o) => { o.castShadow = false; });
    return g;
  };
  M.syringeVM = function () {
    const g = new THREE.Group(), k = M.mats;
    const s = new THREE.Group();
    part(s, M.cyl(0.016, 0.12), k.syrLiquid, 0, 0, 0);
    part(s, M.cyl(0.02, 0.01), k.syrBody, 0, -0.06, 0);
    part(s, M.cyl(0.005, 0.06), k.syrBody, 0, -0.09, 0);
    part(s, M.cyl(0.014, 0.006), k.syrBody, 0, -0.12, 0);
    part(s, M.cyl(0.004, 0.06), k.sMetal, 0, 0.09, 0);
    s.rotation.set(-0.3, 0, -1.1);
    g.add(s);
    part(g, M.box(0.05, 0.07, 0.08), k.glove, 0.03, -0.035, 0.0);
    for (let i = 0; i < 3; i++) part(g, M.box(0.016, 0.018, 0.05), k.glove, 0.012 - i * 0.018, -0.005, -0.02);
    forearm(g, 0.05, -0.08, 0.06, 2.0, -0.2, false);
    g.traverse((o) => { o.castShadow = false; });
    g.userData = { id: 'syringe', sightY: 0, foreZ: null, muzzleZ: 0 };
    return g;
  };

  // ---------------- enemy soldier (rounded limbs, detailed boots) ----------------
  const BOSS_MATS = {
    suit: lam(0x141414), suit2: lam(0x1c1c1c), armor: lam(0x0a0a0a), vest: lam(0x1a1a1a), pouch: lam(0x262626),
    helmet: lam(0x0e0e0e), visor: lam(0xff2a1a), mask: lam(0x0c0c0c), sMetal: lam(0xa01010),
  };
  function buildSoldier(weaponId, helmet, vest, boss) {
    const k = boss ? Object.assign({}, M.mats, BOSS_MATS) : M.mats;
    const body = new THREE.Group();
    const B = (p, w, h, d, mat, x, y, z, rx, ry, rz) => part(p, M.rbox(w, h, d), mat, x, y, z, rx, ry, rz); // rounded gear
    // hips + belt
    part(body, M.cylT(0.19, 0.18, 0.18, 18), k.suit, 0, 0.05, 0, 0, 0, 0, 1, 1, 0.65);
    part(body, M.cylT(0.205, 0.205, 0.06, 20), k.strap, 0, 0.13, 0, 0, 0, 0, 1, 1, 0.68);
    B(body, 0.06, 0.04, 0.012, k.sMetal, 0, 0.13, 0.142);
    B(body, 0.08, 0.09, 0.06, k.pouch, 0.15, 0.08, 0.12); B(body, 0.08, 0.09, 0.06, k.pouch, -0.15, 0.08, 0.12);
    B(body, 0.06, 0.15, 0.09, k.strap, 0.22, 0.02, 0);
    // torso (tapered, flattened cylinders)
    part(body, M.cylT(0.2, 0.18, 0.22, 20), k.suit2, 0, 0.26, 0, 0, 0, 0, 1, 1, 0.62);
    part(body, M.cylT(0.24, 0.2, 0.3, 20), k.suit2, 0, 0.5, 0, 0, 0, 0, 1, 1, 0.58);
    part(body, M.cylT(0.12, 0.2, 0.06, 20), k.suit, 0, 0.67, 0, 0, 0, 0, 1, 1, 0.7);
    if (vest) {
      B(body, 0.4, 0.36, 0.06, k.vest, 0, 0.45, 0.13);
      B(body, 0.4, 0.38, 0.06, k.vest, 0, 0.46, -0.13);
      B(body, 0.06, 0.3, 0.22, k.vest, 0.21, 0.42, 0); B(body, 0.06, 0.3, 0.22, k.vest, -0.21, 0.42, 0);
      for (const x of [-0.11, 0, 0.11]) { B(body, 0.085, 0.11, 0.05, k.pouch, x, 0.35, 0.175); B(body, 0.07, 0.025, 0.055, k.strap, x, 0.4, 0.177); }
      B(body, 0.07, 0.04, 0.28, k.vest, 0.13, 0.65, 0); B(body, 0.07, 0.04, 0.28, k.vest, -0.13, 0.65, 0);
      B(body, 0.05, 0.12, 0.04, k.strap, -0.15, 0.56, 0.17);
      B(body, 0.12, 0.05, 0.02, k.sMetal, 0.1, 0.58, 0.162);   // patch
    } else {
      B(body, 0.05, 0.36, 0.02, k.strap, 0.1, 0.48, 0.13); B(body, 0.05, 0.36, 0.02, k.strap, -0.1, 0.48, 0.13);
      B(body, 0.3, 0.05, 0.03, k.strap, 0, 0.36, 0.13);
    }
    B(body, 0.28, 0.32, 0.13, k.pouch, 0, 0.47, -0.2);
    part(body, M.cyl(0.04, 0.28, 8), k.strap, 0, 0.66, -0.2, 0, 0, HP);
    part(body, M.cyl(0.006, 0.35, 4), k.strap, -0.1, 0.8, -0.23);
    // shoulders
    part(body, M.sph(0.075, 16, 12), k.suit, 0.25, 0.62, 0); part(body, M.sph(0.075, 16, 12), k.suit, -0.25, 0.62, 0);
    B(body, 0.12, 0.05, 0.16, k.armor, 0.27, 0.66, 0, 0, 0, -0.3); B(body, 0.12, 0.05, 0.16, k.armor, -0.27, 0.66, 0, 0, 0, 0.3);
    // neck + head with gas mask
    part(body, M.cyl(0.06, 0.1), k.suit, 0, 0.7, 0);
    part(body, M.sph(0.12, 20, 14), k.mask, 0, 0.8, 0, 0, 0, 0, 0.92, 1.08, 1.0);
    part(body, M.sph(0.075), k.mask, 0, 0.755, 0.075, 0, 0, 0, 1, 0.9, 0.8);
    part(body, M.cylT(0.04, 0.045, 0.06, 18), k.strap, 0, 0.72, 0.15, HP);
    part(body, M.cyl(0.03, 0.05), k.strap, 0.085, 0.73, 0.1, HP, 0, 0.7);
    part(body, M.cyl(0.026, 0.012, 12), k.visor, 0.045, 0.82, 0.108, HP);
    part(body, M.cyl(0.026, 0.012, 12), k.visor, -0.045, 0.82, 0.108, HP);
    part(body, M.cyl(0.03, 0.006, 12), k.armor, 0.045, 0.82, 0.103, HP);
    part(body, M.cyl(0.03, 0.006, 12), k.armor, -0.045, 0.82, 0.103, HP);
    if (boss) { // red stripe on the helmet, red armband
      part(body, M.cylT(0.159, 0.166, 0.03, 22), k.sMetal, 0, 0.88, -0.005, 0, 0, 0, 1, 1, 1.08);
      part(body, M.cylT(0.06, 0.06, 0.05, 18), k.sMetal, 0.27, 0.48, 0.05);
    }
    if (helmet) {
      part(body, M.hemi(0.155), k.helmet, 0, 0.84, -0.005, 0, 0, 0, 1, 0.9, 1.08);
      part(body, M.cylT(0.158, 0.165, 0.035, 22), k.helmet, 0, 0.845, -0.005, 0, 0, 0, 1, 1, 1.08);
      B(body, 0.05, 0.04, 0.03, k.sMetal, 0, 0.93, 0.15);
      B(body, 0.03, 0.06, 0.015, k.strap, 0.13, 0.82, 0); B(body, 0.03, 0.06, 0.015, k.strap, -0.13, 0.82, 0);
    } else {
      part(body, M.hemi(0.13), k.suit, 0, 0.84, -0.01, 0, 0, 0, 1, 0.85, 1.05);
    }
    // arms (rounded segments)
    const arm = (side, ry, rx1, rx2, foreLen) => {
      const root = new THREE.Group(); root.position.set(side * 0.27, 0.6, 0); root.rotation.y = ry; body.add(root);
      const up = new THREE.Group(); up.rotation.x = rx1; root.add(up);
      part(up, M.cylT(0.055, 0.048, 0.28, 14), k.suit, 0, -0.14, 0);
      const el = new THREE.Group(); el.position.y = -0.28; el.rotation.x = rx2; up.add(el);
      part(el, M.sph(0.05), k.armor, 0, 0, -0.01, 0, 0, 0, 1, 1, 0.8);
      part(el, M.cylT(0.048, 0.04, foreLen, 14), k.suit, 0, -foreLen / 2, 0);
      part(el, M.cylT(0.042, 0.042, 0.03, 14), k.strap, 0, -foreLen + 0.01, 0);
      part(el, M.rbox(0.07, 0.07, 0.09), k.strap, 0, -foreLen - 0.035, 0);              // gloved hand
      for (let f = 0; f < 4; f++) part(el, M.rbox(0.016, 0.05, 0.018), k.strap, -0.026 + f * 0.017, -foreLen - 0.09, 0.03); // fingers
      part(el, M.rbox(0.018, 0.045, 0.02), k.strap, 0.04, -foreLen - 0.05, 0.035);     // thumb
    };
    arm(1, -0.35, -0.6, -1.0, 0.26);
    arm(-1, 0.55, -0.45, -1.2, 0.3);
    const gun = M.gun(weaponId, true); // same detailed gun as first person
    gun.scale.setScalar(1.25);
    gun.position.set(0.08, 0.42, 0.5);
    gun.rotation.y = Math.PI;
    body.add(gun);
    // ---- leg (relative to hip joint; shared by both legs) ----
    const leg = new THREE.Group();
    part(leg, M.cylT(0.09, 0.075, 0.44, 18), k.suit, 0, -0.22, 0);
    B(leg, 0.05, 0.11, 0.1, k.pouch, 0.085, -0.2, 0.02);
    part(leg, M.sph(0.065), k.armor, 0, -0.45, 0.06, 0, 0, 0, 1.05, 1.1, 0.6);
    part(leg, M.cylT(0.07, 0.06, 0.32, 18), k.suit, 0, -0.62, 0);
    // boot: shaft, foot, rounded toe cap, sole, heel, laces, tongue
    part(leg, M.cylT(0.066, 0.07, 0.15, 18), k.boot, 0, -0.785, 0);
    part(leg, M.box(0.125, 0.07, 0.17), k.boot, 0, -0.85, 0.03);
    part(leg, M.sph(0.065, 12, 8), k.boot, 0, -0.858, 0.115, 0, 0, 0, 0.98, 0.62, 1.05);
    part(leg, M.box(0.135, 0.022, 0.27), k.bootSole, 0, -0.889, 0.04);
    part(leg, M.cyl(0.067, 0.022, 12), k.bootSole, 0, -0.889, 0.175, 0, 0, 0, 1, 1, 0.55);
    part(leg, M.box(0.13, 0.035, 0.07), k.bootSole, 0, -0.878, -0.06);
    part(leg, M.box(0.05, 0.1, 0.02), k.boot, 0, -0.79, 0.07, -0.3);
    for (let i = 0; i < 4; i++) part(leg, M.box(0.055, 0.007, 0.01), k.lace, 0, -0.75 - i * 0.025, 0.073 + i * 0.008, -0.3);
    // ---- extra kit: MOLLE webbing, holster + pistol, belt grenades, knife, helmet rails & goggles ----
    if (vest) for (let i = 0; i < 3; i++) B(body, 0.4, 0.012, 0.004, k.strap, 0, 0.5 + i * 0.05, 0.162);
    B(body, 0.05, 0.14, 0.08, k.strap, 0.235, -0.02, 0.04);                       // drop holster
    B(body, 0.03, 0.06, 0.035, k.armor, 0.235, 0.075, 0.045, 0.25);                // pistol grip in it
    for (const x of [-0.08, -0.15]) part(body, M.sph(0.028, 12, 8), k.vest, x, 0.11, 0.165);  // grenades on the belt
    B(body, 0.022, 0.16, 0.035, k.armor, -0.17, 0.5, 0.17, 0, 0, 0.35);           // knife on the chest
    part(body, M.cylT(0.075, 0.07, 0.05, 18), k.strap, 0, 0.69, 0.005);           // neck gaiter
    if (helmet) {
      for (const s of [-1, 1]) B(body, 0.012, 0.03, 0.14, k.sMetal, s * 0.15, 0.87, -0.01); // side rails
      part(body, M.cylT(0.16, 0.162, 0.02, 22), k.strap, 0, 0.885, -0.005, 0, 0, 0, 1, 1, 1.08); // cover band
      for (const s of [-1, 1]) part(body, M.cyl(0.025, 0.02, 14), k.armor, s * 0.04, 0.95, 0.12, HP - 0.5);  // goggles parked on the helmet
    }
    // trousers: knee seam + cargo pocket flap (shared leg geometry)
    B(leg, 0.16, 0.012, 0.19, k.strap, 0, -0.38, 0);
    B(leg, 0.052, 0.02, 0.105, k.suit2, 0.087, -0.14, 0.02);
    return { body: M.mergeGeo(body), leg: M.mergeGeo(leg) };
  }

  const soldierCache = {};
  M.soldier = function (weaponId, helmet, vest, boss) {
    const key = weaponId + '|' + !!helmet + '|' + !!vest + '|' + !!boss;
    const sg = soldierCache[key] || (soldierCache[key] = buildSoldier(weaponId, helmet, vest, boss));
    const mk = (geo) => { const m = new THREE.Mesh(geo, M.vcLam); m.castShadow = true; return m; };
    const root = new THREE.Group(), hipY = 0.9;
    const legL = new THREE.Group(); legL.position.set(-0.1, hipY, 0); legL.add(mk(sg.leg)); root.add(legL);
    const legR = new THREE.Group(); legR.position.set(0.1, hipY, 0); legR.add(mk(sg.leg)); root.add(legR);
    const body = new THREE.Group(); body.position.y = hipY; body.add(mk(sg.body)); root.add(body);
    root.userData = { legL, legR, body };
    return root;
  };

  // ---------------- loot ----------------
  // ingot: a box whose top face is smaller than the base (cast-metal bar), sitting on y = 0
  M.ingotGeo = function (w, h, d, taper) {
    const key = 'ing' + w + '_' + h + '_' + d + '_' + taper;
    if (cache[key]) return cache[key];
    const geo = new THREE.BoxGeometry(w, h, d, 1, 1, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) { p.setX(i, p.getX(i) * (1 - taper)); p.setZ(i, p.getZ(i) * (1 - taper * 1.6)); }
      p.setY(i, p.getY(i) + h / 2);
    }
    geo.computeVertexNormals();
    return (cache[key] = keep(geo));
  };
  // detailed loot made of many small parts is merged into one vertex-coloured mesh (one draw call)
  function mergedLoot(id, build) {
    const key = 'lm_' + id;
    if (!cache[key]) { const tmp = new THREE.Group(); build(tmp); cache[key] = M.mergeGeo(tmp); }
    const m = new THREE.Mesh(cache[key], M.vcPhong);
    m.castShadow = true;
    return m;
  }
  M.loot = function (id) {
    const g = new THREE.Group(), k = M.mats;
    switch (id) {
      case 'timber': // a rough stick: tapered, slightly bent, with a couple of knots and a cut end
        g.add(mergedLoot(id, (t) => {
          part(t, M.cylT(0.019, 0.025, 0.36, 10), k.timber, -0.17, 0.025, 0, 0, 0, HP - 0.03);
          part(t, M.cylT(0.016, 0.019, 0.32, 10), k.timber, 0.16, 0.022, 0.006, 0, -0.06, HP + 0.04);
          part(t, M.cyl(0.0245, 0.004, 10), k.timberEnd, -0.351, 0.03, 0, 0, 0, HP);
          part(t, M.sph(0.012, 8, 6), k.timber, -0.05, 0.045, 0.006, 0, 0, 0, 1, 0.6, 1);
          part(t, M.cylT(0.004, 0.009, 0.05, 6), k.timber, 0.1, 0.035, 0.02, 0.9, 0, -0.5);   // twig stub
        }));
        break;
      case 'metal': // a single iron ingot
        part(g, M.ingotGeo(0.2, 0.05, 0.09, 0.14), k.iron, 0, 0, 0);
        break;
      case 'nails': // a bundle of nails held by a wire band
        g.add(mergedLoot(id, (t) => {
          const L = 0.13;
          for (let i = 0; i < 19; i++) {
            const ring = i === 0 ? 0 : i < 7 ? 1 : 2, a = ring === 1 ? (i - 1) / 6 * Math.PI * 2 : (i - 7) / 12 * Math.PI * 2 + 0.26;
            const y = 0.032 + Math.sin(a) * ring * 0.0105, z = Math.cos(a) * ring * 0.0105, off = (i * 0.37 % 1) * 0.012;
            part(t, M.cyl(0.0035, L, 6), k.nail, off, y, z, 0, 0, HP);                 // shank (along X)
            part(t, M.cyl(0.0075, 0.002, 8), k.nail, off - L / 2, y, z, 0, 0, HP);      // flat head
            part(t, M.cylT(0.0035, 0.0002, 0.012, 6), k.nail, off + L / 2 + 0.006, y, z, 0, 0, -HP); // point
          }
          for (const x of [-0.035, 0.035]) part(t, M.cyl(0.032, 0.008, 14, true), k.ropeDark, x, 0.032, 0, 0, 0, HP);
        }));
        break;
      case 'tape': // roll of grey duct tape on a cardboard core, with a loose end
        g.add(mergedLoot(id, (t) => {
          const tapeG = cache.tapeRoll || (cache.tapeRoll = keep(new THREE.LatheGeometry([new THREE.Vector2(0.036, 0), new THREE.Vector2(0.062, 0), new THREE.Vector2(0.064, 0.025), new THREE.Vector2(0.062, 0.05), new THREE.Vector2(0.036, 0.05)].map((v) => v), 28)));
          part(t, tapeG, k.tape, 0, 0, 0);
          const core = cache.tapeCore || (cache.tapeCore = keep(new THREE.LatheGeometry([new THREE.Vector2(0.03, -0.001), new THREE.Vector2(0.036, -0.001), new THREE.Vector2(0.036, 0.051), new THREE.Vector2(0.03, 0.051), new THREE.Vector2(0.03, -0.001)], 24)));
          part(t, core, k.cardboard, 0, 0, 0);
          part(t, M.box(0.05, 0.003, 0.05), k.tape, 0.075, 0.0015, 0.02, 0, 0.3, 0);   // loose end on the floor
        }));
        break;
      case 'rope': // a coiled rope, tied round at both ends (2x1 item)
        g.add(mergedLoot(id, (t) => {
          for (let i = 0; i < 4; i++) part(t, M.tor(0.075 - i * 0.006, 0.016, 10, 40), i % 2 ? k.ropeDark : k.rope, 0, 0.017 + i * 0.009, (i % 2) * 0.006, HP, 0, 0, 2.1, 1, 1);
          for (const x of [-0.125, 0.125]) part(t, M.tor(0.034, 0.007, 8, 20), k.ropeDark, x, 0.03, 0, 0, HP, 0, 1.8, 1, 1);
          part(t, M.cylT(0.014, 0.014, 0.13, 8), k.rope, 0.155, 0.014, 0.075, 0, 0.75, HP);               // loose end
          part(t, M.sph(0.016, 8, 6), k.ropeDark, 0.105, 0.016, 0.115);                                   // knot
        }));
        break;
      case 'book': // hardback book lying flat
        g.add(mergedLoot(id, (t) => {
          part(t, M.box(0.15, 0.006, 0.22), k.cover, 0, 0.003, 0);
          part(t, M.box(0.15, 0.006, 0.22), k.cover, 0, 0.041, 0);
          part(t, M.box(0.008, 0.044, 0.22), k.cover, -0.075, 0.022, 0);
          part(t, M.box(0.14, 0.032, 0.21), k.pages, 0.002, 0.022, 0);
          part(t, M.box(0.1, 0.0015, 0.02), k.coverGold, 0.005, 0.0448, -0.06);
          part(t, M.box(0.07, 0.0015, 0.012), k.coverGold, 0.005, 0.0448, -0.03);
        }));
        break;
      case 'spray':
        part(g, M.cyl(0.05, 0.22), k.spray, 0, 0.11, 0);
        part(g, M.cyl(0.04, 0.05), k.cap, 0, 0.245, 0);
        break;
      case 'hammer':
        part(g, M.box(0.04, 0.04, 0.34), k.wood, 0, 0.02, 0);
        part(g, M.box(0.16, 0.05, 0.05), k.hammerHead, 0, 0.03, -0.17);
        break;
      case 'battery':
        part(g, M.box(0.26, 0.19, 0.17), k.battery, 0, 0.095, 0);
        part(g, M.box(0.26, 0.02, 0.17), k.battTop, 0, 0.2, 0);
        part(g, M.cyl(0.02, 0.04), k.spray, 0.08, 0.22, 0);
        part(g, M.cyl(0.02, 0.04), k.polymer, -0.08, 0.22, 0);
        break;
      case 'phone':
        part(g, M.box(0.08, 0.014, 0.16), k.phone, 0, 0.007, 0);
        part(g, M.box(0.07, 0.002, 0.14), k.screen, 0, 0.015, 0);
        break;
      case 'gold': // a single gold ingot
        part(g, M.ingotGeo(0.24, 0.065, 0.11, 0.13), k.gold, 0, 0, 0);
        break;
      case 'water':
        part(g, M.cyl(0.035, 0.2, 12), k.bottle, 0, 0.1, 0);
        part(g, M.cylT(0.015, 0.035, 0.05, 12), k.bottle, 0, 0.225, 0);
        part(g, M.cyl(0.016, 0.02, 10), k.bottleCap, 0, 0.26, 0);
        part(g, M.cyl(0.0355, 0.06, 12), k.label, 0, 0.11, 0);
        break;
      case 'sausage':
        part(g, M.cyl(0.03, 0.22, 10), k.sausage, 0, 0.03, 0, 0, 0, HP);
        part(g, M.sph(0.03), k.sausage, 0.11, 0.03, 0); part(g, M.sph(0.03), k.sausage, -0.11, 0.03, 0);
        part(g, M.cyl(0.008, 0.02, 6), k.sausageEnd, 0.145, 0.03, 0, 0, 0, HP);
        break;
      case 'gpu':
        part(g, M.box(0.3, 0.04, 0.12), k.gpuShroud, 0, 0.03, 0);
        part(g, M.box(0.3, 0.006, 0.11), k.pcb, 0, 0.007, 0);
        part(g, M.cyl(0.045, 0.006, 16), k.fan, -0.07, 0.052, 0); part(g, M.cyl(0.045, 0.006, 16), k.fan, 0.07, 0.052, 0);
        part(g, M.cyl(0.012, 0.008, 8), k.gpuShroud, -0.07, 0.056, 0); part(g, M.cyl(0.012, 0.008, 8), k.gpuShroud, 0.07, 0.056, 0);
        part(g, M.box(0.3, 0.008, 0.01), k.gpuAccent, 0, 0.05, 0.058);
        part(g, M.box(0.012, 0.06, 0.12), k.sMetal, -0.155, 0.03, 0); // bracket
        break;
      case 'statue':
        part(g, M.box(0.16, 0.04, 0.16), k.gold, 0, 0.02, 0);
        part(g, M.cylT(0.04, 0.06, 0.16, 10), k.gold, 0, 0.12, 0);     // robe
        part(g, M.cylT(0.035, 0.04, 0.1, 10), k.gold, 0, 0.25, 0);     // chest
        part(g, M.sph(0.035), k.gold, 0, 0.33, 0);                      // head
        part(g, M.cylT(0.012, 0.012, 0.11, 6), k.gold, 0.05, 0.31, 0, 0, 0, -0.5); // raised arm
        part(g, M.sph(0.018), k.gold, 0.08, 0.37, 0);                   // torch / orb
        part(g, M.cylT(0.012, 0.012, 0.1, 6), k.gold, -0.045, 0.22, 0, 0, 0, 0.3);
        break;
    }
    return g;
  };

  M.ammoBox = function () {
    const g = new THREE.Group(), k = M.mats;
    part(g, M.box(0.28, 0.16, 0.14), k.ammo, 0, 0.08, 0);
    part(g, M.box(0.285, 0.03, 0.145), k.stripe, 0, 0.11, 0);
    return g;
  };

  // Syringe lying flat on a red-cross case so it reads at a distance
  M.syringe = function () {
    const g = new THREE.Group(), k = M.mats;
    part(g, M.box(0.22, 0.05, 0.1), k.syrBody, 0, 0.025, 0);
    part(g, M.box(0.12, 0.052, 0.03), k.red, 0, 0.026, 0);
    part(g, M.box(0.03, 0.052, 0.08), k.red, 0, 0.026, 0);
    part(g, M.cyl(0.016, 0.12), k.syrLiquid, 0, 0.07, 0, 0, 0, HP);
    part(g, M.cyl(0.018, 0.01), k.syrBody, -0.06, 0.07, 0, 0, 0, HP);
    part(g, M.cyl(0.004, 0.06), k.sMetal, 0.09, 0.07, 0, 0, 0, HP);
    part(g, M.cyl(0.005, 0.05), k.syrBody, -0.09, 0.07, 0, 0, 0, HP);
    return g;
  };
})();
