'use strict';
// More models: vehicles (merged into one mesh each), boats, tent roofs, the player's mirror avatar,
// and G.Icons, which renders item pictures for the shop / storage / backpack.
(function () {
  const M = G.Models, part = M.part, HP = Math.PI / 2;
  const matCache = {};
  const C = (c) => matCache[c] || (matCache[c] = (() => { const m = new THREE.MeshLambertMaterial({ color: c }); m.userData.keep = true; return m; })());
  const B = (g, w, h, d, c, x, y, z, rx, ry, rz) => part(g, M.box(w, h, d), C(c), x, y, z, rx, ry, rz);
  const CY = (g, r, len, c, x, y, z, rx, ry, rz, seg) => part(g, M.cyl(r, len, seg || 12), C(c), x, y, z, rx, ry, rz);
  const GLASS = 0x1c2630, TYRE = 0x151515, RIM = 0x8a8a8a, DARK = 0x222222, OLIVE = 0x4f5a32, CANVAS = 0x5f6342;

  function wheel(g, x, y, z, r, w) { CY(g, r, w, TYRE, x, y, z, 0, 0, HP, 14); CY(g, r * 0.55, w + 0.02, RIM, x, y, z, 0, 0, HP, 10); }
  // half cylinder (canvas truck cover), axis along Z, dome up
  function halfCyl(g, r, len, c, x, y, z) {
    const geo = new THREE.CylinderGeometry(r, r, len, 12, 1, false, HP, Math.PI);
    geo.rotateX(HP);
    const m = new THREE.Mesh(geo, C(c)); m.position.set(x, y, z); g.add(m); return m;
  }

  // ---------------- vehicles (front = +Z, wheels on y = 0) ----------------
  const BUILD = {
    car(g, col) {
      B(g, 1.8, 0.6, 4.3, col, 0, 0.62, 0);
      B(g, 1.76, 0.12, 1.25, col, 0, 0.95, 1.45, -0.1);
      B(g, 1.6, 0.55, 2.0, GLASS, 0, 1.19, -0.25);
      B(g, 1.64, 0.07, 1.75, col, 0, 1.49, -0.3);
      for (const s of [-1, 1]) { B(g, 0.07, 0.55, 0.08, col, s * 0.79, 1.19, 0.72, 0.35); B(g, 0.07, 0.55, 0.1, col, s * 0.79, 1.19, -1.2); B(g, 0.18, 0.1, 0.06, col, s * 0.95, 1.02, 0.62); }
      B(g, 1.84, 0.22, 0.15, DARK, 0, 0.42, 2.18); B(g, 1.84, 0.22, 0.15, DARK, 0, 0.42, -2.18);
      B(g, 0.9, 0.18, 0.03, 0x111111, 0, 0.66, 2.16);
      for (const s of [-1, 1]) { B(g, 0.36, 0.12, 0.04, 0xf0f0d0, s * 0.6, 0.76, 2.16); B(g, 0.36, 0.12, 0.04, 0xc01010, s * 0.6, 0.78, -2.16); }
      B(g, 0.45, 0.12, 0.02, 0xf0f0f0, 0, 0.46, -2.26);
      B(g, 1.82, 0.03, 4.1, DARK, 0, 0.42, 0);
      for (const sx of [-0.86, 0.86]) for (const sz of [-1.35, 1.35]) wheel(g, sx, 0.35, sz, 0.35, 0.24);
    },
    pickup(g, col) {
      B(g, 1.9, 0.7, 5.2, col, 0, 0.75, 0);
      B(g, 1.86, 0.12, 1.3, col, 0, 1.13, 1.85);
      B(g, 1.7, 0.62, 1.6, GLASS, 0, 1.41, 0.55);
      B(g, 1.74, 0.08, 1.5, col, 0, 1.74, 0.5);
      for (const s of [-1, 1]) B(g, 0.08, 0.45, 2.3, col, s * 0.91, 1.32, -1.4);
      B(g, 1.9, 0.45, 0.08, col, 0, 1.32, -2.56);
      B(g, 1.94, 0.25, 0.15, DARK, 0, 0.5, 2.62); B(g, 1.94, 0.25, 0.15, DARK, 0, 0.5, -2.62);
      for (const s of [-1, 1]) { B(g, 0.36, 0.14, 0.04, 0xf0f0d0, s * 0.62, 0.92, 2.61); B(g, 0.2, 0.3, 0.04, 0xc01010, s * 0.8, 1.1, -2.6); }
      for (const sx of [-0.9, 0.9]) for (const sz of [-1.7, 1.75]) wheel(g, sx, 0.42, sz, 0.42, 0.28);
    },
    boxtruck(g, col, amb) {
      B(g, 2.0, 0.4, 6.6, DARK, 0, 0.62, 0);
      B(g, 2.2, 1.5, 1.8, col, 0, 1.45, 2.35);
      B(g, 2.0, 0.65, 0.05, GLASS, 0, 1.85, 3.26);
      for (const s of [-1, 1]) B(g, 0.05, 0.55, 0.9, GLASS, s * 1.11, 1.85, 2.5);
      B(g, 2.42, 2.5, 4.6, amb ? 0xf4f4f4 : 0xe0e0dc, 0, 2.05, -0.85);
      if (amb) {
        B(g, 2.44, 0.28, 4.62, 0xd02020, 0, 1.6, -0.85);
        for (const s of [-1, 1]) { B(g, 0.03, 0.9, 0.28, 0xd02020, s * 1.22, 2.3, -0.85); B(g, 0.03, 0.28, 0.9, 0xd02020, s * 1.22, 2.3, -0.85); }
        B(g, 1.2, 0.15, 0.3, 0x2050ff, -0.3, 2.28, 2.6); B(g, 0.6, 0.15, 0.3, 0xff2020, 0.45, 2.28, 2.6);
      }
      B(g, 2.24, 0.25, 0.15, DARK, 0, 0.6, 3.3);
      for (const s of [-1, 1]) B(g, 0.36, 0.16, 0.04, 0xf0f0d0, s * 0.7, 1.0, 3.26);
      for (const sx of [-0.95, 0.95]) for (const sz of [2.3, -1.4, -2.5]) wheel(g, sx, 0.5, sz, 0.5, 0.32);
    },
    jeep(g) {
      B(g, 2.2, 0.8, 4.6, OLIVE, 0, 0.9, 0);
      B(g, 2.1, 0.15, 1.6, OLIVE, 0, 1.35, 1.45);
      B(g, 2.1, 0.75, 2.0, OLIVE, 0, 1.68, -0.35);
      for (const s of [-1, 1]) B(g, 0.03, 0.35, 1.3, GLASS, s * 1.06, 1.78, -0.25);
      B(g, 1.9, 0.38, 0.03, GLASS, 0, 1.78, 0.66);
      B(g, 2.0, 0.2, 0.2, DARK, 0, 0.62, 2.35);
      for (let i = 0; i < 5; i++) B(g, 0.04, 0.22, 0.03, 0x111111, -0.4 + i * 0.2, 1.05, 2.31);
      CY(g, 0.38, 0.1, OLIVE, 0, 2.1, -0.4, 0, 0, 0, 14);
      B(g, 0.12, 0.2, 0.4, DARK, 0, 2.28, -0.3);
      B(g, 0.06, 0.06, 1.0, DARK, 0, 2.3, 0.25);
      CY(g, 0.012, 2.0, DARK, -0.9, 2.6, -1.9, 0, 0, 0, 4);
      wheel(g, 0, 1.35, -2.4, 0.42, 0.25);
      for (const sx of [-1.0, 1.0]) for (const sz of [-1.5, 1.5]) wheel(g, sx, 0.48, sz, 0.48, 0.36);
    },
    mtruck(g) {
      B(g, 2.2, 0.5, 7.2, DARK, 0, 0.85, 0);
      B(g, 2.4, 1.6, 2.0, OLIVE, 0, 1.9, 2.6);
      B(g, 2.2, 0.6, 0.05, GLASS, 0, 2.25, 3.61);
      B(g, 2.5, 0.6, 4.8, OLIVE, 0, 1.4, -1.1);
      halfCyl(g, 1.25, 4.8, CANVAS, 0, 1.75, -1.1);
      B(g, 2.5, 0.05, 4.8, CANVAS, 0, 1.75, -1.1);
      B(g, 2.44, 0.3, 0.2, DARK, 0, 0.9, 3.65);
      for (const s of [-1, 1]) B(g, 0.36, 0.2, 0.05, 0xf0f0d0, s * 0.75, 1.35, 3.62);
      for (const sx of [-1.05, 1.05]) for (const sz of [2.6, -1.0, -2.4]) wheel(g, sx, 0.55, sz, 0.55, 0.38);
    },
    apc(g) {
      B(g, 2.6, 1.2, 6.0, OLIVE, 0, 1.35, 0);
      B(g, 2.6, 0.9, 1.3, OLIVE, 0, 1.55, 3.2, 0.55);
      B(g, 2.4, 0.2, 4.6, OLIVE, 0, 2.05, -0.6);
      CY(g, 0.65, 0.55, OLIVE, 0, 2.4, -0.4, 0, 0, 0, 14);
      B(g, 0.14, 0.14, 2.2, DARK, 0, 2.5, 0.9);
      CY(g, 0.3, 0.1, DARK, 0.7, 2.18, -2.2, 0, 0, 0, 10);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B(g, 0.04, 0.3, 0.3, DARK, s * 1.31, 1.75, -2 + i * 1.3);
      for (const sx of [-1.3, 1.3]) for (const sz of [-2.2, -0.75, 0.75, 2.2]) wheel(g, sx, 0.55, sz, 0.55, 0.4);
    },
    boat(g) {
      B(g, 2.4, 0.5, 5.8, 0x8a1a1a, 0, 0.25, 0);
      B(g, 2.6, 0.9, 6.0, 0xf2f2ee, 0, 0.9, 0);
      B(g, 1.84, 0.9, 1.84, 0xf2f2ee, 0, 0.9, 3.0, 0, Math.PI / 4, 0);
      B(g, 1.7, 0.45, 1.7, 0x8a1a1a, 0, 0.25, 2.9, 0, Math.PI / 4, 0);
      B(g, 2.62, 0.08, 6.02, 0x3a6a9a, 0, 1.36, 0);
      B(g, 1.8, 1.25, 2.0, 0xe8e8e0, 0, 1.95, -0.9);
      for (const s of [-1, 1]) B(g, 0.03, 0.5, 1.6, GLASS, s * 0.91, 2.1, -0.9);
      B(g, 1.6, 0.5, 0.03, GLASS, 0, 2.1, 0.11);
      B(g, 2.0, 0.08, 2.2, 0x3a6a9a, 0, 2.6, -0.9);
      CY(g, 0.05, 4.0, 0xdddddd, 0, 4.4, -0.4, 0, 0, 0, 6);
      B(g, 0.05, 0.05, 1.6, 0xdddddd, 0, 4.0, -0.4);
      for (const s of [-1, 1]) B(g, 0.04, 0.35, 4.0, 0xcccccc, s * 1.25, 1.6, 0.6);
      B(g, 1.0, 0.4, 0.8, 0x2a2a2a, 0, 1.5, -2.6); // engine box
      B(g, 0.9, 0.5, 0.7, 0x3a5a3a, -0.5, 1.6, 1.4); // net pile
    },
  };
  M.VEH = {
    car: { len: 4.4, rad: 0.95, h: 1.5, n: 3 }, pickup: { len: 5.3, rad: 1.0, h: 1.8, n: 3 },
    boxtruck: { len: 6.8, rad: 1.25, h: 3.3, n: 4 }, ambulance: { len: 6.8, rad: 1.25, h: 3.3, n: 4 },
    jeep: { len: 4.8, rad: 1.15, h: 2.2, n: 3 }, mtruck: { len: 7.4, rad: 1.3, h: 3.0, n: 4 }, apc: { len: 6.4, rad: 1.35, h: 2.6, n: 4 },
  };
  M.CAR_COLS = [0xb02020, 0x2050a0, 0xd8d8d8, 0x2a2a2a, 0x3a6a3a, 0xc8a030, 0x8a8a90, 0x6a2a6a];
  const vcache = {};
  M.vehicle = function (type, col) {
    const key = type + '|' + (col || 0);
    if (!vcache[key]) {
      const g = new THREE.Group();
      if (type === 'ambulance') BUILD.boxtruck(g, 0xf4f4f4, true);
      else BUILD[type](g, col);
      vcache[key] = M.mergeGeo(g);
    }
    const m = new THREE.Mesh(vcache[key], M.vcLam);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // triangular prism (tent roof) along X, base at y = 0
  M.prism = function (L, W, H, col) {
    const x0 = -L / 2, x1 = L / 2, w = W / 2;
    const P = [
      // slope +z
      x0, 0, w, x1, 0, w, x1, H, 0, x0, 0, w, x1, H, 0, x0, H, 0,
      // slope -z
      x1, 0, -w, x0, 0, -w, x0, H, 0, x1, 0, -w, x0, H, 0, x1, H, 0,
      // gable ends
      x0, 0, -w, x0, 0, w, x0, H, 0, x1, 0, w, x1, 0, -w, x1, H, 0,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  // ---------------- the player's avatar (mirror + intro): Rambo look + equipped gear ----------------
  // High-detail model: a sculpted head (displaced sphere with painted skin, lips, stubble and brows),
  // real eyes with lids, ears, strand-coloured hair, a tied bandana, and lathe-turned muscled limbs with
  // hands and fingers. Geometries are cached, so rebuilding it for a new loadout is cheap.
  const AV = {};
  const avKeep = (k, mk) => AV[k] || (AV[k] = (() => { const o = mk(); o.userData = o.userData || {}; o.userData.keep = true; return o; })());
  const smooth3 = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gb = (x, y, cx, cy, sx, sy) => { const u = (x - cx) / sx, v = (y - cy) / sy; return Math.exp(-(u * u + v * v)); };
  const lathe = (k, pts, seg) => avKeep('l' + k, () => new THREE.LatheGeometry(pts.slice().sort((a, b) => a[1] - b[1]).map(([r, y]) => new THREE.Vector2(r, y)), seg || 40));
  const sphA = (r, ws, hs) => avKeep('s' + r + '_' + ws, () => new THREE.SphereGeometry(r, ws || 32, hs || 24));
  const torA = (r, t, rs, ts) => avKeep('t' + r + '_' + t, () => new THREE.TorusGeometry(r, t, rs || 10, ts || 48));
  const cylA = (rt, rb, h, seg) => avKeep('c' + rt + '_' + rb + '_' + h, () => new THREE.CylinderGeometry(rt, rb, h, seg || 24));
  // materials: fabric weave textures for cloth, soft-sheen skin
  const fabricTex = (k, lines) => avKeep('ft' + k, () => {
    const t = G.U.canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < h; i += 2) { c.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.05})`; c.fillRect(0, i, w, 1); }
      for (let i = 0; i < w; i += lines) { c.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`; c.fillRect(i, 0, 1, h); }
      G.U.speckle(c, w, h, 900, 150, 240, 0.25, 1.2);
    }, true);
    t.repeat.set(5, 5);
    return t;
  });
  const cloth = (c, k) => avKeep('mc' + c, () => new THREE.MeshLambertMaterial({ color: c, map: fabricTex(k || 'a', k === 'b' ? 3 : 2) }));
  const skinM = (c) => avKeep('ms' + c, () => new THREE.MeshPhongMaterial({ color: c, shininess: 14, specular: 0x2a1c14 }));
  const shiny = (c, s) => avKeep('mh' + c, () => new THREE.MeshPhongMaterial({ color: c, shininess: s || 60, specular: 0x666666 }));
  const SKIN = 0xc8956a, SHIRT = 0xeeeeea, BANDANA = 0xb81616, HAIR = 0x2e1c10, PANTS = 0x4a4a32, BOOT = 0x1c1612, BELT = 0x2e1e12;

  // head surface for a unit direction (x right, y up, z forward) -> local position + face-region masks
  function headPt(x, y, z) {
    let px = x * 0.087, py = y * 0.116, pz = z * 0.104;
    if (z < 0) pz *= 1.06 + 0.04 * (1 - Math.abs(y));               // fuller back of the skull
    const low = smooth3(-0.05, -0.95, y), front = smooth3(0.25, 0.8, z);
    px *= 1 - 0.2 * low * low;                                        // tapers to the chin
    pz *= 1 - 0.07 * front * (1 - low);                               // flatter face
    let d = 0;
    if (z > 0.1) {
      const f = smooth3(0.1, 0.55, z), B = (cx, cy, sx, sy, a) => a * gb(x, y, cx, cy, sx, sy);
      d += f * (B(0.33, 0.29, 0.2, 0.07, 0.006) + B(-0.33, 0.29, 0.2, 0.07, 0.006)          // brow ridge
        + B(0.34, 0.14, 0.13, 0.075, -0.009) + B(-0.34, 0.14, 0.13, 0.075, -0.009)            // eye sockets
        + B(0, 0.1, 0.075, 0.15, 0.007)                                                        // nose bridge
        + B(0, -0.1, 0.09, 0.11, 0.017) + B(0, -0.19, 0.1, 0.06, 0.009)                      // nose
        + B(0.11, -0.21, 0.06, 0.05, 0.007) + B(-0.11, -0.21, 0.06, 0.05, 0.007)              // nostril wings
        + B(0, -0.32, 0.05, 0.035, -0.002)                                                     // philtrum
        + B(0, -0.39, 0.15, 0.04, 0.006) + B(0, -0.455, 0.18, 0.016, -0.004) + B(0, -0.51, 0.13, 0.04, 0.0055) // lips
        + B(0, -0.62, 0.12, 0.04, -0.003) + B(0, -0.75, 0.17, 0.12, 0.011)                   // chin
        + B(0.5, 0.0, 0.15, 0.1, 0.006) + B(-0.5, 0.0, 0.15, 0.1, 0.006)                      // cheekbones
        + B(0.48, -0.36, 0.13, 0.13, -0.003) + B(-0.48, -0.36, 0.13, 0.13, -0.003));          // cheek hollows
    }
    if (z > -0.3) d += 0.008 * (gb(x, y, 0.8, -0.5, 0.16, 0.2) + gb(x, y, -0.8, -0.5, 0.16, 0.2)); // square jaw
    const l = Math.hypot(px, py, pz);
    return [px + px / l * d, py + py / l * d, pz + pz / l * d];
  }
  const hp = (x, y, z, off) => { const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; const p = headPt(x, y, z), n = Math.hypot(p[0], p[1], p[2]); off = off || 0; return new THREE.Vector3(p[0] + p[0] / n * off, p[1] + p[1] / n * off, p[2] + p[2] / n * off); };
  const vnoise = (x, y, z) => (Math.sin(x * 91.3 + y * 47.1) * Math.sin(y * 63.7 - z * 81.9) * Math.sin(z * 57.3 + x * 29.1));

  // sculpted head with painted skin (vertex colours)
  const headGeo = () => avKeep('head', () => {
    const geo = new THREE.SphereGeometry(1, 128, 96), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), p = headPt(x, y, z);
      pos.setXYZ(i, p[0], p[1], p[2]);
      const nz = vnoise(x, y, z) * 0.025, fr = smooth3(0.2, 0.6, z);
      let c = [0.79 + nz, 0.57 + nz, 0.41 + nz];
      c = lerp3(c, [0.8, 0.5, 0.4], 0.35 * fr * (gb(x, y, 0.45, -0.08, 0.16, 0.14) + gb(x, y, -0.45, -0.08, 0.16, 0.14)));   // cheek flush
      c = lerp3(c, [0.62, 0.42, 0.32], 0.35 * fr * (gb(x, y, 0.34, 0.14, 0.15, 0.09) + gb(x, y, -0.34, 0.14, 0.15, 0.09)));  // socket shadow
      const lips = fr * Math.min(1, gb(x, y, 0, -0.395, 0.15, 0.04) + gb(x, y, 0, -0.505, 0.13, 0.042));
      // stubble on jaw, chin and upper lip (speckled), heavier moustache line
      const jaw = smooth3(-0.25, -0.42, y) * smooth3(-0.2, 0.25, z) + 0.9 * fr * gb(x, y, 0, -0.34, 0.2, 0.04);
      const speck = 0.55 + 0.45 * Math.abs(vnoise(x * 3.1, y * 2.7, z * 3.3));
      c = lerp3(c, [0.4, 0.3, 0.24], Math.min(0.75, jaw * speck) * (1 - lips));
      c = lerp3(c, [0.6, 0.38, 0.31], lips * 0.85);
      c = lerp3(c, [0.28, 0.14, 0.11], fr * Math.min(1, 1.2 * gb(x, y, 0, -0.455, 0.16, 0.011)));   // mouth line
      c = lerp3(c, [0.25, 0.14, 0.1], fr * Math.min(1, 1.3 * (gb(x, y, 0.065, -0.235, 0.03, 0.02) + gb(x, y, -0.065, -0.235, 0.03, 0.02)))); // nostrils
      c = lerp3(c, [0.16, 0.1, 0.06], fr * Math.min(1, 1.2 * (gb(x, y, 0.33, 0.305, 0.19, 0.03) + gb(x, y, -0.33, 0.305, 0.19, 0.03))));     // painted brows
      c = lerp3(c, [0.18, 0.11, 0.07], smooth3(0.38, 0.5, y) + smooth3(-0.15, -0.35, z) * smooth3(-0.7, -0.5, y));  // scalp under the hair
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
  const headMat = () => avKeep('mhead', () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x30221a }));

  // hair: a messy shell over the scalp (only where hair grows), strand-streaked colours
  const hairGeo = (helmet) => avKeep('hair' + helmet, () => {
    // indexed sphere, displaced, keeping only triangles where hair grows (smooth normals, no facets)
    const geo = new THREE.SphereGeometry(1, 128, 96), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const keepV = (x, y, z) => helmet ? (z < -0.25 && y < 0.25 && y > -0.95) || (Math.abs(x) > 0.8 && y < 0.4 && y > -0.35 && z < 0.2)
      : (y > 0.42 - 0.12 * Math.abs(x) && !(z > 0.55 && y < 0.6)) || (z < -0.25 && y > -0.95) || (Math.abs(x) > 0.78 && y > -0.35 && z < 0.22);
    const keep = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      keep[i] = keepV(x, y, z) ? 1 : 0;
      const a = Math.atan2(x, z);
      // soft volume: thicker on top and at the back, gentle waves, strands combed back
      const mess = 0.003 + 0.002 * Math.sin(a * 9 + y * 7) * Math.sin(y * 11) + (y > 0.5 ? 0.004 * (y - 0.5) * 2 : 0) + (z < -0.3 ? 0.005 * (1 - Math.abs(y)) : 0);
      const p = hp(x, y, z, 0.006 + mess);
      pos.setXYZ(i, p.x, p.y, p.z);
      const streak = 0.5 + 0.5 * Math.sin(a * 70 + y * 8) * Math.sin(a * 23 - y * 5), v = 0.12 + 0.09 * streak + 0.02 * vnoise(x, y, z);
      col[i * 3] = v * 1.25; col[i * 3 + 1] = v * 0.82; col[i * 3 + 2] = v * 0.55;
    }
    const idx = geo.index.array, out = [];
    for (let i = 0; i < idx.length; i += 3) if (keep[idx[i]] && keep[idx[i + 1]] && keep[idx[i + 2]]) out.push(idx[i], idx[i + 1], idx[i + 2]);
    geo.setIndex(out);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
  const hairMat = () => avKeep('mhair', () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x3a2a1a, side: THREE.DoubleSide }));

  // bandana: a ribbon wrapped round the forehead following the skull, with small folds
  const bandanaGeo = () => avKeep('band', () => {
    const N = 120, rows = [0.46, 0.53, 0.6, 0.66], pos = [], idx = [];
    rows.forEach((yb, r) => {
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2, s = Math.sqrt(1 - yb * yb), fold = 0.0015 * Math.sin(a * 22 + r);
        const p = hp(Math.sin(a) * s, yb, Math.cos(a) * s, 0.0135 + fold + (r === 0 || r === rows.length - 1 ? 0 : 0.0015));
        pos.push(p.x, p.y, p.z);
      }
    });
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  });

  // eye: white ball, brown iris, pupil, catch-light, heavy upper lid + lower lid (squint)
  function eye(g, s) {
    const c = hp(s * 0.34, 0.135, 0.93, -0.0078), e = new THREE.Group();
    e.position.copy(c); e.rotation.y = s * 0.12; g.add(e);
    part(e, sphA(0.0122, 32, 24), shiny(0xeee8e0, 80), 0, 0, 0);
    part(e, sphA(0.0058, 24, 16), shiny(0x4a2e18, 90), 0, 0, 0.0098, 0, 0, 0, 1, 1, 0.4);
    part(e, sphA(0.0027, 16, 12), shiny(0x050505, 120), 0, 0, 0.0117, 0, 0, 0, 1, 1, 0.4);
    part(e, sphA(0.0009, 8, 6), avKeep('mglint', () => new THREE.MeshBasicMaterial({ color: 0xffffff })), 0.0018, 0.0018, 0.0122);
    // upper lid: a cap over the top of the eyeball, tilted forward so it hangs over the iris (squint),
    // with a dark lash line along its edge; lower lid just under the iris
    const lidG = new THREE.Group(); lidG.rotation.x = 0.22; e.add(lidG);
    part(lidG, avKeep('lidU', () => new THREE.SphereGeometry(0.0134, 40, 16, 0, Math.PI * 2, 0, 0.95)), skinM(0xbc8a62), 0, 0, 0);
    part(lidG, torA(0.0109, 0.00075, 6, 48), avKeep('mlash', () => new THREE.MeshLambertMaterial({ color: 0x1a100a })), 0, 0.0078, 0, HP);
    part(e, avKeep('lidL', () => new THREE.SphereGeometry(0.0131, 40, 12, 0, Math.PI * 2, Math.PI - 0.75, 0.75)), skinM(0xb88660), 0, 0, 0, -0.2);
  }
  // eyebrow: a tapered tube along the brow ridge, inner end pulled down into a frown
  function brow(g, s) {
    const pts = [[0.12, 0.27], [0.22, 0.315], [0.34, 0.33], [0.46, 0.315], [0.56, 0.285]].map(([x, y], i) => hp(s * x, y - (i === 0 ? 0.03 : 0), Math.sqrt(Math.max(0.05, 1 - x * x - y * y)), 0.0032));
    const geo = avKeep('brow' + s, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.0034, 10, false));
    part(g, geo, avKeep('mbrow', () => new THREE.MeshLambertMaterial({ color: 0x2e1c10 })), 0, 0, 0, 0, 0, 0, 1, 0.75, 1);
  }
  function ear(g, s) {
    const p = hp(s, 0.02, -0.08, -0.004), e = new THREE.Group();
    e.position.copy(p); e.rotation.set(0, s * 0.35, s * -0.08); g.add(e);
    const sk = skinM(SKIN);
    part(e, sphA(0.031, 32, 24), sk, s * 0.004, 0, 0, 0, 0, 0, 0.3, 1, 0.66);
    part(e, sphA(0.014, 20, 14), skinM(0x9a6a48), s * 0.009, -0.002, 0.002, 0, 0, 0, 0.3, 1.1, 0.7); // bowl
    part(e, sphA(0.009, 16, 12), sk, s * 0.006, -0.026, 0.003);                                      // lobe
  }
  function hand(parent, side, y, grip) {
    const h = new THREE.Group(); h.position.y = y; parent.add(h);
    const sk = skinM(SKIN), kn = skinM(0xbc8a62);
    part(h, M.rbox(0.07, 0.082, 0.03), sk, 0, -0.043, 0);
    part(h, sphA(0.03, 24, 16), sk, side * 0.018, -0.03, 0.006, 0, 0, 0, 0.9, 1.4, 0.7);              // thumb pad
    const L = [0.03, 0.034, 0.032, 0.026];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(); f.position.set((-0.0255 + i * 0.017) * side, -0.084, 0); f.rotation.x = -grip * (1 + i * 0.05); h.add(f);
      part(f, sphA(0.0092, 16, 12), kn, 0, 0, 0);
      part(f, cylA(0.0086, 0.0082, L[i], 14), sk, 0, -L[i] / 2, 0);
      const j = new THREE.Group(); j.position.y = -L[i]; j.rotation.x = -grip * 1.1; f.add(j);
      part(j, sphA(0.0082, 14, 10), kn, 0, 0, 0);
      part(j, cylA(0.008, 0.0072, L[i] * 0.85, 14), sk, 0, -L[i] * 0.42, 0);
      part(j, sphA(0.0073, 14, 10), sk, 0, -L[i] * 0.85, 0);
      part(j, M.rbox(0.008, 0.008, 0.003), shiny(0xd8b8a0, 40), 0, -L[i] * 0.78, -0.006);          // nail
    }
    const t = new THREE.Group(); t.position.set(side * 0.036, -0.028, 0.008); t.rotation.set(-0.5 * grip, 0, side * 0.7); h.add(t);
    part(t, cylA(0.0105, 0.0095, 0.03, 14), sk, 0, -0.015, 0);
    const t2 = new THREE.Group(); t2.position.y = -0.03; t2.rotation.x = -0.6 * grip; t.add(t2);
    part(t2, sphA(0.0098, 14, 10), kn, 0, 0, 0);
    part(t2, cylA(0.0094, 0.0085, 0.026, 14), sk, 0, -0.013, 0);
    part(t2, sphA(0.0086, 14, 10), sk, 0, -0.026, 0);
    return h;
  }

  // ---------------- gear helpers: panels wrapped round the torso, swept straps, the helmet shell ----------------
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const TP = [[0.186, 1.03], [0.19, 1.08], [0.193, 1.16], [0.2, 1.24], [0.222, 1.32], [0.246, 1.4], [0.257, 1.47], [0.25, 1.53], [0.226, 1.58], [0.17, 1.615]];
  const torsoR = (y) => {
    if (y <= TP[0][1]) return TP[0][0];
    for (let i = 1; i < TP.length; i++) if (y <= TP[i][1]) { const [r0, y0] = TP[i - 1], [r1, y1] = TP[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); }
    return TP[TP.length - 1][0];
  };
  // a point d out from the torso surface at azimuth a (0 = front, + towards +x) and height y.
  // rMin keeps rigid plates from following the waist inwards.
  const wrapPt = (a, y, d, rMin) => {
    const r = Math.max(torsoR(y), rMin || 0), ex = r * 0.88, ez = r * 0.66, sa = Math.sin(a), ca = Math.cos(a);
    let nx = sa / ex, nz = ca / ez; const nl = Math.hypot(nx, nz);
    return V3(sa * ex + nx / nl * d, y, ca * ez + nz / nl * d);
  };
  const wrapYaw = (a, y, rMin) => { const r = Math.max(torsoR(y), rMin || 0); return Math.atan2(Math.sin(a) / (r * 0.88), Math.cos(a) / (r * 0.66)); };
  // thick panel round the torso: a0..a1 across, yb(s)..yt(s) up (s = -1..1 across), d0 inner gap, t thickness.
  // Made from a subdivided box, so the rim faces can take a binding-tape material (groups 0-3) apart from the faces (4, 5).
  const panel = (k, a0, a1, yb, yt, d0, t, rMin) => avKeep('pn' + k, () => {
    const geo = new THREE.BoxGeometry(2, 2, 2, 40, 14, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const bx = p.getX(i), by = p.getY(i), bz = p.getZ(i), y0 = yb(bx), y1 = yt(bx);
      const q = wrapPt(a0 + (a1 - a0) * (bx + 1) / 2, y0 + (y1 - y0) * (by + 1) / 2, d0 + t * (bz + 1) / 2, rMin);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    geo.computeVertexNormals();
    return geo;
  });
  // flat strap swept along a curve (rounded-rectangle section); w lies along sideFn(point), th across it
  const sweep = (k, pts, w, th, sideFn, closed) => avKeep('sw' + k, () => {
    const cv = new THREE.CatmullRomCurve3(pts, !!closed), N = pts.length * 12, R = 16, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, c = cv.getPointAt(closed ? u % 1 : u), tg = cv.getTangentAt(closed ? u % 1 : u), sv = sideFn(c);
      const s = sv.sub(tg.clone().multiplyScalar(sv.dot(tg))).normalize(), n = new THREE.Vector3().crossVectors(tg, s);
      for (let j = 0; j < R; j++) {
        const an = j / R * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
        const px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.35) * w / 2, py = Math.sign(sa) * Math.pow(Math.abs(sa), 0.35) * th / 2;
        pos.push(c.x + s.x * px + n.x * py, c.y + s.y * px + n.y * py, c.z + s.z * px + n.z * py);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  });
  const gearM = (c, ds) => avKeep('mg' + c + (ds ? 'd' : ''), () => new THREE.MeshLambertMaterial({ color: c, map: fabricTex('b', 3), side: ds ? THREE.DoubleSide : THREE.FrontSide }));
  // turn an object so its +z follows the normal n (and its +y stays as upright as possible)
  const orient = (o, n) => {
    n = n.clone().normalize();
    const x = V3(0, 1, 0).cross(n); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n.clone().cross(x), n));
    return o;
  };
  const headN = (p) => V3(p.x / 0.0076, p.y / 0.0135, p.z / 0.0108); // ~ normal of the head ellipsoid

  // helmet: a shell that follows the skull. The light one is high-cut over the ears, the heavy one covers them.
  const rimY = (a, heavy) => {
    const t = (1 - Math.cos(a)) / 2, e = Math.abs(a);
    return 0.5 - 0.86 * t + (heavy ? -0.06 * Math.exp(-(((e - 1.6) / 0.5) ** 2)) : 0.36 * Math.exp(-(((e - 1.75) / 0.42) ** 2)));
  };
  const helmDir = (a, v, heavy) => { const th = v * Math.acos(Math.max(-0.99, Math.min(0.99, rimY(a, heavy)))); return [Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a)]; };
  const HIN = 0.0175;
  const helmOff = (v, heavy) => (heavy ? 0.039 : 0.032) + 0.005 * smooth3(0.8, 1, v) + 0.006 * (1 - v);
  const helmGeo = (heavy) => avKeep('helm' + heavy, () => {
    const NU = 128, NV = 44, pos = [], idx = [];
    for (const layer of [0, 1]) for (let r = 0; r <= NV; r++) for (let i = 0; i < NU; i++) {
      const v = r / NV, d = helmDir(-Math.PI + i / NU * Math.PI * 2, v, heavy), p = hp(d[0], d[1], d[2], layer ? HIN : helmOff(v, heavy));
      pos.push(p.x, p.y, p.z);
    }
    const L = (NV + 1) * NU, id = (l, r, i) => l * L + r * NU + ((i + NU) % NU);
    for (let r = 0; r < NV; r++) for (let i = 0; i < NU; i++) {
      idx.push(id(0, r, i), id(0, r + 1, i), id(0, r, i + 1), id(0, r, i + 1), id(0, r + 1, i), id(0, r + 1, i + 1));
      idx.push(id(1, r, i), id(1, r, i + 1), id(1, r + 1, i), id(1, r, i + 1), id(1, r + 1, i + 1), id(1, r + 1, i));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  });
  // rubber edge trim round the rim (covers the gap between the outer and inner shell)
  const helmRim = (heavy) => avKeep('hrim' + heavy, () => {
    const pts = [];
    for (let i = 0; i < 72; i++) { const d = helmDir(-Math.PI + i / 72 * Math.PI * 2, 1, heavy); pts.push(hp(d[0], d[1], d[2], (helmOff(1, heavy) + HIN) / 2)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, (helmOff(1, heavy) - HIN) / 2 + 0.0015, 10, true);
  });

  // ---------------- arm IK: put a hand (its grip point hPt, in hand space) on target T with hand orientation qH ----------------
  const basisQ = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const handQ = (hx, hz) => { hx = hx.clone().normalize(); hz = hz.clone().sub(hx.clone().multiplyScalar(hz.dot(hx))).normalize(); return basisQ(hx, new THREE.Vector3().crossVectors(hz, hx), hz); };
  function solveArm(A, T, qH, hPt, pole) {
    const S = A.root.position, L1 = A.L1, L2 = A.L2;
    const W = T.clone().sub(hPt.clone().applyQuaternion(qH));
    const D = W.clone().sub(S), dRaw = D.length(), d = Math.min(dRaw, L1 + L2 - 0.002); D.normalize();
    A.reach = dRaw / (L1 + L2);
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pp = pole.clone().sub(D.clone().multiplyScalar(pole.dot(D))).normalize();
    const E = S.clone().addScaledVector(D, a).addScaledVector(pp, h), Wr = S.clone().addScaledVector(D, d);
    // upper arm: -y along shoulder -> elbow, +z towards the bend (biceps side)
    const yU = S.clone().sub(E).normalize(), f = Wr.clone().sub(E);
    let zU = f.sub(yU.clone().multiplyScalar(f.dot(yU)));
    if (zU.lengthSq() < 1e-8) zU = pp.clone().negate(); zU.normalize();
    const qU = basisQ(new THREE.Vector3().crossVectors(yU, zU), yU, zU);
    // forearm: -y along elbow -> wrist, twisted so its +z matches the palm (the wrist then only bends)
    const yF = E.clone().sub(Wr).normalize(), pz = V3(0, 0, 1).applyQuaternion(qH);
    const zF = pz.sub(yF.clone().multiplyScalar(pz.dot(yF))).normalize();
    const qF = basisQ(new THREE.Vector3().crossVectors(yF, zF), yF, zF);
    A.up.quaternion.copy(qU);
    A.el.quaternion.copy(qU.clone().invert().multiply(qF));
    A.hd.quaternion.copy(qF.clone().invert().multiply(qH));
  }

  M.avatar = function (lo) {
    const g = new THREE.Group();
    const P = (geo, m, x, y, z, rx, ry, rz, sx, sy, sz) => part(g, geo, typeof m === 'number' ? C(m) : m, x, y, z, rx, ry, rz, sx, sy, sz);
    const shirt = cloth(SHIRT, 'a'), pants = cloth(PANTS, 'b'), pantsD = cloth(0x3e3e2a, 'b'), skin = skinM(SKIN), boot = shiny(BOOT, 25), sole = C(0x0a0a0a);
    // ---- legs + boots (each leg hangs from a hip pivot so the intro can animate a run) ----
    g.userData.legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.105, 0.93, 0); g.add(leg); g.userData.legs.push(leg);
      const L = (geo, m, x, y, z, rx, ry, rz, sx, sy, sz) => part(leg, geo, m, x, y, z, rx, ry, rz, sx, sy, sz);
      L(lathe('thigh', [[0.001, 0.05], [0.096, 0.03], [0.103, -0.05], [0.1, -0.15], [0.092, -0.27], [0.082, -0.38], [0.075, -0.45]]), pants, 0, 0, 0);
      L(sphA(0.072), pants, 0, -0.455, 0.0, 0, 0, 0, 0.98, 1.2, 0.92);                                  // knee
      L(torA(0.072, 0.006, 8, 40), pantsD, 0, -0.43, 0.01, HP + 0.25, 0, 0, 1, 1, 1);                  // knee crease
      L(lathe('shin', [[0.074, -0.46], [0.079, -0.53], [0.076, -0.6], [0.068, -0.67], [0.064, -0.72]]), pants, 0, 0, 0);
      L(torA(0.056, 0.017, 12, 40), pants, 0, -0.705, 0, HP, 0, 0, 1, 1, 1.6);                                          // trousers bloused over the boot
      L(lathe('bootS', [[0.066, -0.71], [0.069, -0.76], [0.066, -0.82], [0.07, -0.86], [0.076, -0.9], [0.001, -0.9]]), boot, 0, 0, 0);
      L(M.rbox(0.112, 0.07, 0.22), boot, 0, -0.885, 0.05);
      L(sphA(0.057), boot, 0, -0.892, 0.145, 0, 0, 0, 1, 0.62, 1.15);                                  // toe cap
      L(M.rbox(0.124, 0.022, 0.292), sole, 0, -0.919, 0.045);
      L(M.rbox(0.112, 0.032, 0.075), sole, 0, -0.912, -0.065);                                         // heel
      for (let k = 0; k < 5; k++) for (const r of [-0.55, 0.55]) L(M.box(0.05, 0.005, 0.005), C(0x111111), 0, -0.735 - k * 0.026, 0.069, 0, 0, r); // laces
      L(M.rbox(0.042, 0.1, 0.008), boot, 0, -0.8, 0.066, -0.12);                                       // tongue
      L(M.rbox(0.032, 0.13, 0.11), pantsD, s * 0.098, -0.22, 0.012);                                   // cargo pocket
      L(M.rbox(0.036, 0.03, 0.116), pantsD, s * 0.1, -0.15, 0.012);
      L(sphA(0.0055, 10, 8), C(0x2a2a1a), s * 0.118, -0.155, 0.04);
      L(M.box(0.004, 0.36, 0.004), pantsD, s * 0.1, -0.2, -0.03);                                      // outer seam
    }
    // hips, belt and buckle
    P(lathe('hips', [[0.17, 0.0], [0.19, 0.03], [0.2, 0.08], [0.198, 0.15], [0.19, 0.19]]), pants, 0, 0.86, 0, 0, 0, 0, 1, 1, 0.66);
    P(cylA(0.197, 0.197, 0.046, 48), C(BELT), 0, 1.06, 0, 0, 0, 0, 1, 1, 0.68);
    P(M.rbox(0.068, 0.05, 0.014), shiny(0xb89850, 90), 0, 1.06, 0.135);
    P(M.rbox(0.046, 0.03, 0.006), C(BELT), 0, 1.06, 0.143);
    for (const x of [-0.16, -0.08, 0.08, 0.16]) P(M.rbox(0.014, 0.06, 0.008), pantsD, x, 1.06, Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2)) * 0.134 + 0.003);
    // ---- torso: white t-shirt over a broad chest ----
    P(lathe('torso', [[0.186, 1.03], [0.19, 1.08], [0.193, 1.16], [0.2, 1.24], [0.222, 1.32], [0.246, 1.4], [0.257, 1.47], [0.25, 1.53], [0.226, 1.58], [0.17, 1.615], [0.09, 1.635], [0.055, 1.64]], 48), shirt, 0, 0, 0, 0, 0, 0, 0.88, 1, 0.66);
    for (const s of [-1, 1]) {
      P(sphA(0.08), shirt, s * 0.076, 1.45, 0.112, 0, 0, 0, 1.05, 0.68, 0.45);                        // pecs
      P(sphA(0.062), shirt, s * 0.108, 1.585, -0.012, 0, 0, s * -0.42, 1.6, 0.55, 0.85);                 // trapezius
      P(sphA(0.055), shirt, s * 0.065, 1.34, -0.105, 0, 0, 0, 1.6, 2, 0.6);                                  // shoulder blades / lats
    }
    P(torA(0.064, 0.008, 10, 48), cloth(0xdcdcd6, 'a'), 0, 1.632, 0.01, HP, 0, 0, 1, 0.82, 1);         // crew collar
    P(M.box(0.004, 0.16, 0.004), cloth(0xd8d8d2), 0.0, 1.27, 0.123);                                     // shirt fold
    // neck + dog tags
    P(lathe('neck', [[0.06, 1.58], [0.058, 1.62], [0.056, 1.66], [0.06, 1.7], [0.001, 1.7]], 32), skin, 0, 0, -0.005);
    P(M.rbox(0.022, 0.034, 0.003), shiny(0xb8bcc0, 90), 0.006, 1.465, 0.168, -0.2, 0, 0.15);
    P(M.rbox(0.022, 0.034, 0.003), shiny(0xa8acb0, 90), -0.008, 1.458, 0.171, -0.2, 0, -0.1);
    // ---- head ----
    const head = new THREE.Group(); head.position.set(0, 1.755, 0.005); g.add(head);
    const helm = !!(lo && lo.helmet);
    part(head, headGeo(), headMat(), 0, 0, 0);
    for (const s of [-1, 1]) { eye(head, s); brow(head, s); ear(head, s); }
    part(head, hairGeo(helm), hairMat(), 0, 0, 0);
    // long hair hanging to the shoulders: tapered locks
    const lockM = avKeep('mlock', () => new THREE.MeshPhongMaterial({ color: HAIR, shininess: 30, specular: 0x3a2a1a }));
    for (let i = 0; i < 34; i++) {
      const a = Math.PI * (0.62 + 0.76 * (i / 33)) + Math.sin(i * 7.3) * 0.04, yy = -0.15 + 0.25 * Math.abs(Math.sin(i * 3.1));
      const p = hp(Math.sin(a), yy, Math.cos(a), 0.004), len = 0.11 + 0.07 * Math.abs(Math.sin(i * 1.7));
      const lk = part(head, cylA(0.009, 0.0025, len, 8), lockM, p.x, p.y - len / 2 + 0.01, p.z, -Math.cos(a) * 0.15 + Math.sin(i) * 0.06, 0, Math.sin(a) * 0.15);
      lk.scale.set(1.3, 1, 0.7);
    }
    const bandM = avKeep('mband', () => new THREE.MeshLambertMaterial({ color: BANDANA, map: fabricTex('a', 2), side: THREE.DoubleSide }));
    part(head, bandanaGeo(), bandM, 0, 0, 0);
    if (!helm) {
      const knot = hp(0, 0.56, -1, 0.02);
      part(head, sphA(0.014, 20, 14), bandM, knot.x, knot.y, knot.z, 0, 0, 0, 1.3, 1, 0.9);
      part(head, M.rbox(0.036, 0.15, 0.006), bandM, knot.x + 0.018, knot.y - 0.075, knot.z - 0.012, 0.25, 0, 0.18);
      part(head, M.rbox(0.032, 0.13, 0.006), bandM, knot.x - 0.016, knot.y - 0.065, knot.z - 0.014, 0.3, 0, -0.22);
    }
    // ---- arms: short sleeves, muscular bare arms, hands with fingers ----
    // (built in rest pose; userData.pose() below bends them with IK so the hands hold the gun)
    const arm = (side, fore, grip) => {
      const root = new THREE.Group(); root.position.set(side * 0.245, 1.5, 0); g.add(root);
      part(root, sphA(0.094), shirt, -side * 0.008, -0.012, 0, 0, 0, 0, 0.88, 0.92, 0.8);
      const up = new THREE.Group(); root.add(up);
      part(up, lathe('sleeve', [[0.093, 0.02], [0.095, -0.05], [0.091, -0.1], [0.088, -0.128], [0.08, -0.128]]), shirt, 0, 0, 0);
      part(up, torA(0.087, 0.0055, 8, 40), cloth(0xdcdcd6, 'a'), 0, -0.127, 0, HP);
      part(up, lathe('upper', [[0.077, -0.06], [0.081, -0.12], [0.079, -0.17], [0.072, -0.22], [0.062, -0.27], [0.055, -0.295]]), skin, 0, 0, 0);
      part(up, sphA(0.042), skin, 0, -0.17, 0.026, 0, 0, 0, 0.95, 1.7, 0.8);       // biceps
      part(up, sphA(0.04), skin, 0, -0.16, -0.026, 0, 0, 0, 0.95, 1.8, 0.75);      // triceps
      part(up, sphA(0.053), skin, 0, -0.292, 0);                                     // elbow
      const el = new THREE.Group(); el.position.y = -0.29; up.add(el);
      part(el, lathe('fore' + fore, [[0.054, 0.0], [0.062, -0.05], [0.06, -0.1], [0.05, -0.18], [0.042, -fore + 0.01], [0.04, -fore]]), skin, 0, 0, 0);
      part(el, sphA(0.03), skin, side * 0.016, -0.075, 0.016, 0, 0, 0, 0.85, 2.3, 0.75);   // forearm muscle
      part(el, M.box(0.003, 0.09, 0.003), skinM(0xa87050), side * 0.03, -0.14, 0.03); // vein
      if (side < 0) { // watch
        part(el, cylA(0.0445, 0.0445, 0.02, 32), C(0x1a1a1a), 0, -fore + 0.035, 0);
        part(el, cylA(0.016, 0.016, 0.01, 24), shiny(0x8a8a8a, 90), 0, -fore + 0.035, 0.044, HP);
        part(el, cylA(0.013, 0.013, 0.002, 24), C(0x101820), 0, -fore + 0.035, 0.05, HP);
      }
      const hd = hand(el, side, -fore - 0.005, grip);
      return { side, root, up, el, hd, L1: 0.29, L2: fore + 0.005 };
    };
    // main gun: a long gun if there is one, else the pistol (character's right is -x: the firing hand)
    const W0 = (lo && lo.weapons) || [], isPistol = (w) => w === 'handgun' || w === 'glock';
    const gunId = W0.find((w) => !isPistol(w) && w !== 'grenade' && w !== 'syringe') || W0.find(isPistol) || null;
    const pistol = isPistol(gunId);
    const AR = arm(-1, 0.27, gunId ? 0.95 : 0.35), AL = arm(1, 0.27, gunId ? (pistol ? 0.85 : 0.72) : 0.35);
    let gun = null, buttZ = 0;
    if (gunId) {
      gun = M.gun(gunId, true); gun.updateMatrixWorld(true);
      buttZ = new THREE.Box3().setFromObject(gun).max.z;
      gun.scale.setScalar(1.1); g.add(gun);
    }
    const mix = (a, b, t) => a + (b - a) * t;
    // k = 0: low ready (muzzle down and inboard), k = 1: shouldered and level (the intro uses it while firing)
    g.userData.pose = (k, o) => {
      k = k || 0; o = o || {};
      if (!gun) {
        for (const A of [AR, AL]) { const s = A.side; solveArm(A, A.root.position.clone().add(V3(s * 0.035, -0.55, 0.05)), handQ(V3(0, 0, s), V3(-s, 0, 0)), V3(0, 0, 0), V3(s * 0.3, 0, -1)); }
        return;
      }
      const u = gun.userData, sc = gun.scale.x;
      gun.quaternion.setFromEuler(new THREE.Euler(-(o.pitch !== undefined ? o.pitch : mix(pistol ? 0.6 : 0.45, 0.04, k)), Math.PI + (o.yaw !== undefined ? o.yaw : mix(pistol ? 0.1 : 0.75, 0.45, k)), 0, 'YXZ'));
      const q = gun.quaternion, rot = (v) => v.clone().multiplyScalar(sc).applyQuaternion(q), dirG = (v) => v.clone().applyQuaternion(q);
      const gl = pistol ? V3(0, -0.035, 0.008) : V3(0, -0.042, 0.045), tilt = pistol ? 0.22 : 0.28, gUp = V3(0, Math.cos(tilt), Math.sin(tilt));
      if (pistol) gun.position.copy(V3(-0.03, mix(1.2, 1.52, k), mix(0.36, 0.5, k))).sub(rot(gl));
      else gun.position.copy(o.butt || V3(-0.14, mix(1.4, 1.48, k), mix(0.17, 0.15, k))).sub(rot(V3(0, 0.035, buttZ - 0.01)));
      const GP = (v) => rot(v).add(gun.position);
      // firing hand round the pistol grip: thumb up over the top, palm against the right side
      solveArm(AR, GP(gl), handQ(dirG(gUp.clone().negate()), dirG(V3(-1, 0, 0))), V3(0, -0.062, 0.033), V3(-0.7, -0.6, -0.25));
      // support hand: cupping the firing hand (pistol) or under the handguard, thumb forward (rifle)
      let L = null; // last support-hand solve, so o.left can blend away from it
      const solveL = (T, qh, hp, pole) => { L = { T, qh, hp, pole }; solveArm(AL, T, qh, hp, pole); };
      if (pistol) solveL(GP(gl.clone().add(V3(-0.03, -0.012, 0.004))), handQ(dirG(V3(0, 0.45, -1)), dirG(V3(1, 0, 0))), V3(0, -0.06, 0.035), V3(0.6, -0.7, -0.2));
      else { // hand on the handguard, slid back towards the receiver if the arm can't reach (long rifles)
        const qS = handQ(dirG(V3(0, 0, -1)), dirG(V3(0.75, 0.66, 0)));
        for (let fz = o.fz !== undefined ? o.fz : 0.08; fz < 0.4; fz += 0.02) {
          solveL(GP(V3(0, u.foreY, u.foreZ + fz)), qS, V3(0, -0.058, 0.047), V3(0.5, -0.85, -0.1));
          if (AL.reach < 0.97) break;
        }
      }
      // o.left = { T, q, w, pole }: take the support hand off the gun to reach T (avatar space), blended by w (0..1)
      if (o.left && o.left.w > 0) {
        const w = Math.min(1, o.left.w);
        solveArm(AL, L.T.clone().lerp(o.left.T, w), L.qh.clone().slerp(o.left.q, w), L.hp.clone().lerp(V3(0, -0.07, 0.03), w), L.pole.clone().lerp(o.left.pole || V3(0.8, -0.5, -0.3), w).normalize());
      }
      g.userData.reach = [AR.reach, AL.reach];
    };
    g.userData.pose(0);
    g.userData.handL = AL.hd; g.userData.handQ = handQ;
    // ---- gear ----
    if (helm) {
      const heavyH = lo.helmet === 'helmet_heavy', hc = heavyH ? 0x2a302a : 0x5c5f46;
      const hm = avKeep('mhelm' + hc, () => new THREE.MeshPhongMaterial({ color: hc, map: fabricTex('b', 3), shininess: 10, specular: 0x1a1a1a }));
      const rub = avKeep('mrub', () => new THREE.MeshPhongMaterial({ color: 0x161616, shininess: 20, specular: 0x222222 }));
      const blk = shiny(0x1e1e1e, 30), patchM = gearM(heavyH ? 0x222820 : 0x4a4c38);
      part(head, helmGeo(heavyH), hm, 0, 0, 0);
      part(head, helmRim(heavyH), rub, 0, 0, 0);
      const HO = helmOff(0.6, heavyH);
      const onH = (geo, mat, x, y, z, extra, spin) => { const p = hp(x, y, z, HO + extra), m = new THREE.Mesh(geo, mat); m.position.copy(p); orient(m, headN(p)); if (spin) m.rotateZ(spin); head.add(m); return m; };
      // side accessory rails following the shell, with bolts
      for (const s of [-1, 1]) {
        const pts = [];
        for (let i = 0; i < 6; i++) { const d = helmDir(s * (0.95 + i * 0.27), 0.7, heavyH); pts.push(hp(d[0], d[1], d[2], helmOff(0.7, heavyH) + 0.004)); }
        part(head, sweep('rail' + s + heavyH, pts, 0.008, 0.022, (c) => headN(c)), blk, 0, 0, 0);
        for (const t of [1.2, 1.9]) { const d = helmDir(s * t, 0.7, heavyH); onH(cylA(0.004, 0.004, 0.006, 12), C(0x777777), d[0], d[1], d[2], 0.009, 0).rotateX(HP); }
      }
      // front mount (NVG shroud) and velcro patches on top and at the back
      const sh = onH(M.rbox(0.058, 0.04, 0.012), blk, 0, 0.64, 0.77, 0.004);
      part(sh, M.rbox(0.03, 0.016, 0.012), C(0x3a3a3a), 0, -0.006, 0.01);
      onH(M.rbox(0.085, 0.055, 0.004), patchM, 0, 0.93, -0.37, 0.001);
      onH(M.rbox(0.075, 0.045, 0.004), patchM, 0, 0.35, -0.94, 0.001);
      if (!heavyH) { // counterweight pouch + strobe on the high-cut helmet
        const cw = onH(M.rbox(0.09, 0.05, 0.024), gearM(0x3e4030), 0, 0.02, -1, 0.012);
        part(cw, M.rbox(0.094, 0.018, 0.028), gearM(0x4a4c38), 0, 0.02, 0.002);
        onH(cylA(0.011, 0.012, 0.014, 20), blk, 0.2, 0.9, -0.4, 0.006).rotateX(HP);
      }
      // chin strap: from inside the shell, down past the cheeks and under the chin
      const cs = [];
      for (const [x, y, z, o] of [[-0.93, 0.3, 0.15, 0.012], [-0.97, -0.05, 0.25, 0.006], [-0.82, -0.5, 0.33, 0.005], [-0.45, -0.86, 0.3, 0.005], [0, -0.97, 0.25, 0.005]]) cs.push(hp(x, y, z, o));
      for (let i = cs.length - 2; i >= 0; i--) cs.push(V3(-cs[i].x, cs[i].y, cs[i].z));
      part(head, sweep('chin', cs, 0.003, 0.016, (c) => headN(c)), avKeep('mstrap', () => new THREE.MeshLambertMaterial({ color: 0x1c1c1a, side: THREE.DoubleSide })), 0, 0, 0);
      for (const s of [-1, 1]) { const p = hp(s * 0.9, -0.42, 0.33, 0.009); const b = new THREE.Mesh(M.rbox(0.014, 0.024, 0.006), blk); b.position.copy(p); orient(b, headN(p)); head.add(b); }
      if (heavyH) { // ballistic visor on hinges
        const visM = avKeep('mvisor', () => new THREE.MeshPhongMaterial({ color: 0x24303c, transparent: true, opacity: 0.42, shininess: 140, specular: 0xaaaaaa, side: THREE.DoubleSide, depthWrite: false }));
        part(head, avKeep('visor', () => new THREE.SphereGeometry(0.138, 64, 24, Math.PI / 2 - 0.95, 1.9, 1.08, 1.0)), visM, 0, 0, 0.004, 0, 0, 0, 1, 1, 1.1);
        part(head, avKeep('visorE', () => new THREE.TorusGeometry(0.138, 0.0025, 6, 64, 1.9)), rub, 0, 0.0645, 0.004, -HP, 0, Math.PI / 2 - 0.95 - Math.PI / 2, 0.88, 0.97, 1);
        for (const s of [-1, 1]) { const p = hp(s * 0.92, 0.4, 0.35, helmOff(0.8, true)); const b = new THREE.Mesh(cylA(0.012, 0.012, 0.008, 20), blk); b.position.copy(p); orient(b, headN(p)).rotateX(HP); head.add(b); }
      }
    }
    if (lo && lo.vest) {
      const heavy = lo.vest === 'vest_heavy', H = heavy ? 'H' : 'L';
      const vm = gearM(heavy ? 0x2e3828 : 0x8a7a5a), dk = gearM(heavy ? 0x252d20 : 0x76684c), bind = gearM(heavy ? 0x1c2218 : 0x5e523c);
      const web = gearM(heavy ? 0x20271b : 0x6a5d44), vmD = gearM(heavy ? 0x2e3828 : 0x8a7a5a, true), tab = C(0x141414);
      const mats = [bind, bind, bind, bind, vm, vm], T = heavy ? 0.034 : 0.026, RM = 0.235, aF = heavy ? 0.86 : 0.78, pOut = 0.012 + T;
      const at = (a, y, d, rMin) => { const o = new THREE.Group(); o.position.copy(wrapPt(a, y, d, rMin)); o.rotation.y = wrapYaw(a, y, rMin); g.add(o); return o; };
      // front + back plates (rigid: they don't follow the waist in), soft cummerbund round the sides
      P(panel('front' + H, -aF, aF, () => (heavy ? 1.12 : 1.16), (s) => (heavy ? 1.53 : 1.5) - 0.08 * s ** 4, 0.012, T, RM), mats, 0, 0, 0);
      P(panel('back' + H, Math.PI - aF - 0.04, Math.PI + aF + 0.04, () => 1.14, (s) => 1.54 - 0.08 * s ** 4, 0.012, T, RM), mats, 0, 0, 0);
      for (const s of [-1, 1]) {
        const a0 = s > 0 ? aF - 0.12 : -(Math.PI - aF + 0.08), a1 = s > 0 ? Math.PI - aF + 0.08 : -(aF - 0.12);
        P(panel('cb' + H + s, a0, a1, () => 1.15, () => (heavy ? 1.36 : 1.32), 0.004, 0.012), mats, 0, 0, 0);
        // padded shoulder straps over the trapezius
        const sp = [wrapPt(s * 0.5, 1.45, pOut - 0.004, RM), V3(s * 0.118, 1.57, 0.142), V3(s * 0.124, 1.652, 0.0), V3(s * 0.118, 1.575, -0.142), wrapPt(s * (Math.PI - 0.5), 1.47, pOut - 0.004, RM)];
        P(sweep('ss' + H + s, sp, heavy ? 0.068 : 0.052, 0.013, () => V3(1, 0, 0)), vmD, 0, 0, 0);
        const bk = at(s * (aF - 0.02), 1.24, pOut + 0.002, RM); part(bk, M.rbox(0.03, 0.05, 0.012), tab, 0, 0, 0); // cummerbund buckle
      }
      // MOLLE webbing rows across the front plate
      const rows = heavy ? 4 : 3;
      for (let r = 0; r < rows; r++) { const y = 1.19 + r * 0.042; P(panel('mf' + H + r, -aF + 0.08, aF - 0.08, () => y, () => y + 0.022, pOut, 0.003, RM), web, 0, 0, 0); }
      // magazine pouches: open-top with mags and bungee pulls (light), flapped (heavy)
      const pa = heavy ? [-0.42, -0.14, 0.14, 0.42] : [-0.3, 0, 0.3];
      for (const a of pa) {
        const o = at(a, 1.255, pOut + 0.026, RM);
        part(o, M.rbox(0.074, 0.12, 0.046), dk, 0, 0, 0);
        part(o, M.box(0.076, 0.014, 0.048), web, 0, -0.02, 0);                                   // elastic band
        part(o, M.box(0.004, 0.11, 0.004), bind, 0.026, -0.002, 0.024); part(o, M.box(0.004, 0.11, 0.004), bind, -0.026, -0.002, 0.024); // seams
        if (heavy) {
          part(o, M.rbox(0.08, 0.04, 0.052), vm, 0, 0.05, 0.002);                                // flap
          part(o, M.rbox(0.026, 0.016, 0.004), tab, 0, 0.032, 0.029);                            // pull tab
        } else {
          part(o, M.rbox(0.05, 0.034, 0.03), shiny(0x1c1c1c, 20), 0, 0.072, 0);                  // magazine
          part(o, M.rbox(0.054, 0.008, 0.032), shiny(0x2a2a2a, 20), 0, 0.09, 0);
          part(o, M.box(0.004, 0.02, 0.004), tab, 0, 0.098, 0.012); part(o, sphA(0.006, 10, 8), C(0x6a1a14), 0, 0.11, 0.012); // bungee + pull
        }
      }
      // admin pouch with zip and patch on the chest
      const ad = at(0, 1.405, pOut + 0.013, RM);
      part(ad, M.rbox(0.16, 0.085, 0.026), dk, 0, 0, 0);
      part(ad, M.box(0.15, 0.003, 0.003), C(0x111111), 0, 0.03, 0.013);
      part(ad, M.rbox(0.085, 0.048, 0.003), bind, 0, -0.008, 0.0135);
      part(ad, M.rbox(0.012, 0.016, 0.004), C(0x888888), 0.06, 0.03, 0.015);                     // zip puller
      // radio pouch with antenna on the left side, dump pouch on the right
      const rp = at(1.5, 1.24, 0.016 + 0.022);
      part(rp, M.rbox(0.07, 0.12, 0.044), dk, 0, 0, 0); part(rp, M.rbox(0.074, 0.03, 0.048), vm, 0, 0.05, 0.002);
      part(rp, cylA(0.004, 0.003, 0.2, 10), C(0x111111), 0.02, 0.15, 0, 0, 0, -0.08); part(rp, sphA(0.006, 10, 8), C(0x111111), 0.028, 0.25, 0);
      const dp = at(-1.55, 1.22, 0.016 + 0.024);
      part(dp, M.rbox(0.11, 0.1, 0.048), dk, 0, 0, 0); part(dp, M.box(0.112, 0.01, 0.05), web, 0, 0.035, 0);
      if (heavy) {
        // side plates, a soft collar round the back of the neck, a groin flap, deltoid armour on the arms
        for (const s of [-1, 1]) P(panel('sp' + s, s > 0 ? 1.3 : -1.95, s > 0 ? 1.95 : -1.3, () => 1.16, () => 1.33, 0.017, 0.016), mats, 0, 0, 0);
        P(avKeep('collarG', () => new THREE.CylinderGeometry(0.098, 0.118, 0.085, 48, 1, true, 0.85, Math.PI * 2 - 1.7)), vmD, 0, 1.64, -0.012, 0, 0, 0, 1.12, 1, 0.95);
        P(avKeep('collarR', () => new THREE.TorusGeometry(0.098, 0.006, 8, 48, Math.PI * 2 - 1.7)), bind, 0, 1.683, -0.012, HP, 0, 0.85 - Math.PI / 2 + Math.PI, 1.12, 0.95, 1);
        P(panel('groin', -0.32, 0.32, () => 0.93, (s) => 1.13 + 0.0 * s, 0.018, 0.02, RM), mats, 0, 0, 0);
        for (const A of [AR, AL]) {
          const s = A.side;
          part(A.up, avKeep('dcap', () => new THREE.SphereGeometry(0.11, 40, 16, 0, Math.PI * 2, 0, 1.35)), vmD, -s * 0.004, 0, 0, 0, 0, -s * 0.5, 0.97, 0.9, 0.92);
          part(A.up, avKeep('dlame' + s, () => new THREE.CylinderGeometry(0.104, 0.101, 0.1, 40, 1, true, (s > 0 ? HP : -HP) - 1.6, 3.2)), vmD, 0, -0.065, 0);
          part(A.up, avKeep('dlameR' + s, () => new THREE.TorusGeometry(0.101, 0.004, 6, 40, 3.2)), bind, 0, -0.115, 0, HP, 0, (s > 0 ? 0 : Math.PI) - 1.6);
        }
      }
    }
    const bp = (lo && lo.backpack) || 'bp_small';
    const bs = { bp_small: [0.3, 0.36, 0.15], bp_medium: [0.36, 0.48, 0.2], bp_large: [0.42, 0.62, 0.26] }[bp];
    const bpm = cloth(0x5a4a30, 'b'), bpd = cloth(0x46381f, 'b'), zb = -0.17 - (lo && lo.vest ? 0.055 : 0) - bs[2] / 2;
    P(M.rbox(bs[0], bs[1], bs[2]), bpm, 0, 1.36, zb);
    P(M.rbox(bs[0] * 0.98, 0.07, bs[2] * 1.05), bpd, 0, 1.36 + bs[1] / 2 - 0.02, zb);                      // lid
    P(M.rbox(bs[0] * 0.75, bs[1] * 0.36, 0.06), bpd, 0, 1.27, zb - bs[2] / 2 - 0.025);                    // front pocket
    for (const s of [-1, 1]) {
      P(cylA(0.035, 0.035, bs[1] * 0.4, 20), bpd, s * (bs[0] / 2 + 0.025), 1.26, zb);                     // side bottle pockets
      P(M.box(0.022, bs[1] * 0.9, 0.006), C(0x2a2010), s * bs[0] * 0.3, 1.36, zb - bs[2] / 2 - 0.004);   // compression straps
      if (lo && lo.vest) continue;                                                                          // the vest's own straps cover these
      P(M.rbox(0.05, 0.38, 0.022), C(0x2a2010), s * 0.12, 1.39, 0.15);                                    // shoulder straps (front)
      P(M.rbox(0.05, 0.16, 0.022), C(0x2a2010), s * 0.13, 1.61, 0.0, HP * 0.95);                           // over the shoulder
      P(M.rbox(0.03, 0.03, 0.01), C(0x111111), s * 0.12, 1.3, 0.165);                                      // buckle
    }
    P(cylA(0.05, 0.05, bs[0], 24), cloth(0x2a3a2a, 'b'), 0, 1.36 + bs[1] / 2 + 0.06, zb, 0, 0, HP);       // bedroll
    g.traverse((o) => { o.castShadow = false; });
    return g;
  };

  // ---------------- item icons, rendered from the real models ----------------
  const Icons = G.Icons = { cache: {} };
  function helmetModel(id) {
    const g = new THREE.Group(), hc = id === 'helmet_heavy' ? 0x1e2420 : 0x4a5238;
    part(g, M.hemi(0.155), C(hc), 0, 0, 0, 0, 0, 0, 1, 0.9, 1.08);
    part(g, M.cylT(0.158, 0.165, 0.035, 14), C(hc), 0, 0.005, 0, 0, 0, 0, 1, 1, 1.08);
    part(g, M.box(0.05, 0.04, 0.03), C(0x55585c), 0, 0.09, 0.155);
    if (id === 'helmet_heavy') part(g, M.box(0.22, 0.08, 0.03), C(0x111111), 0, -0.02, 0.16);
    g.rotation.set(0.3, 0.6, 0);
    return g;
  }
  function vestModel(id) {
    const g = new THREE.Group(), vc = id === 'vest_heavy' ? 0x2a3324 : 0x8a7a5a;
    part(g, M.box(0.44, 0.42, 0.06), C(vc), 0, 0, 0);
    for (const x of [-0.12, 0, 0.12]) part(g, M.box(0.09, 0.12, 0.05), C(0x3a4430), x, -0.1, 0.05);
    part(g, M.box(0.07, 0.12, 0.04), C(vc), 0.15, 0.25, 0); part(g, M.box(0.07, 0.12, 0.04), C(vc), -0.15, 0.25, 0);
    if (id === 'vest_heavy') { part(g, M.box(0.16, 0.06, 0.18), C(vc), 0.28, 0.2, 0, 0, 0, -0.4); part(g, M.box(0.16, 0.06, 0.18), C(vc), -0.28, 0.2, 0, 0, 0, 0.4); }
    g.rotation.set(0.1, 0.35, 0);
    return g;
  }
  function backpackModel(id) {
    const g = new THREE.Group(), s = { bp_small: 0.8, bp_medium: 1.0, bp_large: 1.25 }[id];
    part(g, M.box(0.36 * s, 0.48 * s, 0.2 * s), C(0x5a4a30), 0, 0, 0);
    part(g, M.box(0.28 * s, 0.16 * s, 0.06 * s), C(0x4a3a24), 0, -0.1 * s, 0.12 * s);
    part(g, M.cylT(0.05, 0.05, 0.36 * s, 8), C(0x2a3a2a), 0, 0.28 * s, 0, 0, 0, HP);
    g.rotation.set(0.15, 0.6, 0);
    return g;
  }
  function ammoModel(id) {
    const g = new THREE.Group();
    g.add(M.ammoBox());
    for (let i = 0; i < 3; i++) {
      part(g, M.cyl(0.012, 0.06, 8), C(0xc8a040), -0.06 + i * 0.05, 0.19, 0.03);
      part(g, M.cylT(0.002, 0.012, 0.025, 8), C(0x8a5a2a), -0.06 + i * 0.05, 0.235, 0.03);
    }
    g.rotation.set(0.35, 0.55, 0);
    return g;
  }
  // armour lying on the ground (in-raid pickups)
  M.armorModel = function (id) {
    const g = id.indexOf('helmet') === 0 ? helmetModel(id) : vestModel(id);
    g.rotation.set(id.indexOf('helmet') === 0 ? 0 : -Math.PI / 2 + 0.05, Math.random() * 6, 0);
    const wrap = new THREE.Group(); wrap.add(g);
    g.position.y = id.indexOf('helmet') === 0 ? 0.01 : 0.04;
    return wrap;
  };
  Icons.model = function (id) {
    const it = G.DATA.item(id);
    if (!it) return null;
    let g;
    if (it.cat === 'weapon' || id === 'grenade') { g = M.gun(id, true); g.rotation.set(0.05, -HP, 0); if (id === 'grenade') g.rotation.set(0.3, 0.4, 0); }
    else if (it.cat === 'helmet') g = helmetModel(id);
    else if (it.cat === 'vest') g = vestModel(id);
    else if (it.cat === 'backpack') g = backpackModel(id);
    else if (it.cat === 'ammo') g = ammoModel(id);
    else if (it.cat === 'meds') { g = M.syringe(); g.rotation.set(0.7, 0.3, 0); }
    else { g = M.loot(id); g.rotation.set(0.55, 0.65, 0); if (id === 'water' || id === 'statue') g.rotation.set(0.15, 0.4, 0); }
    return g;
  };
  Icons.get = function (id) {
    if (Icons.cache[id] !== undefined) return Icons.cache[id];
    try {
      if (!Icons.r) {
        Icons.r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        Icons.r.setSize(128, 96);
        Icons.r.setClearColor(0x000000, 0);
        Icons.scene = new THREE.Scene();
        Icons.scene.add(new THREE.AmbientLight(0xffffff, 0.75));
        const dl = new THREE.DirectionalLight(0xffffff, 0.85); dl.position.set(1, 2, 3); Icons.scene.add(dl);
        Icons.cam = new THREE.OrthographicCamera(-1, 1, 0.75, -0.75, 0.01, 50);
        Icons.cam.position.set(0, 0, 10);
      }
      const obj = Icons.model(id);
      if (!obj) return (Icons.cache[id] = '');
      const wrap = new THREE.Group(); wrap.add(obj); Icons.scene.add(wrap);
      wrap.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(wrap), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      wrap.position.sub(c);
      const half = Math.max(s.x / 2, (s.y / 2) * (128 / 96)) * 1.12;
      const cam = Icons.cam; cam.left = -half; cam.right = half; cam.top = half * 96 / 128; cam.bottom = -half * 96 / 128; cam.updateProjectionMatrix();
      Icons.r.render(Icons.scene, cam);
      Icons.cache[id] = Icons.r.domElement.toDataURL('image/png');
      Icons.scene.remove(wrap);
    } catch (e) { Icons.cache[id] = ''; }
    return Icons.cache[id];
  };
  Icons.img = function (id) { const u = Icons.get(id); return u ? `<img class="ico" src="${u}" alt="">` : ''; };
})();
