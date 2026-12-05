'use strict';
// The safe-house: a rough concrete bunker (14 x 10 m). Mattress on pallets, old sofa, TV on crates,
// workbench, metal shelves, fridge, lockers, terminal, GPU rack, mirror, trophy shelf, posters,
// pipes on the ceiling and bare bulbs (one flickers).
(function () {
  const U = G.U;
  const XMIN = -7, XMAX = 7, ZMIN = -5, ZMAX = 5, H = 3.2;

  const House = G.House = { scene: null, boxes: [], interactables: [], tvMode: 0, built: false };

  function lam(c, extra) { return new THREE.MeshLambertMaterial(Object.assign({ color: c }, extra || {})); }
  function box(parent, w, h, d, mat, x, y, z, solid) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    if (solid) House.boxes.push({ mn: [x - w / 2, y - h / 2, z - d / 2], mx: [x + w / 2, y + h / 2, z + d / 2] });
    return m;
  }
  function cyl(parent, rt, rb, h, mat, x, y, z, rx, rz, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), mat);
    m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function plane(parent, w, h, mat, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry || 0; parent.add(m); return m;
  }
  function poster(parent, draw, w, h, x, y, z, ry) {
    const t = U.canvasTex(128, Math.round(128 * h / w), draw);
    plane(parent, w, h, new THREE.MeshLambertMaterial({ map: t }), x, y, z, ry);
  }
  // crate with stencil-ish planks
  let crateMat = null;
  function crate(parent, s, x, y, z, solid) {
    if (!crateMat) crateMat = lam(0xffffff, { map: U.canvasTex(64, 64, (c) => { c.fillStyle = '#7a5a34'; c.fillRect(0, 0, 64, 64); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, i * 16 + 15, 64, 1); } c.strokeStyle = '#3a2814'; c.lineWidth = 4; c.strokeRect(2, 2, 60, 60); }) });
    return box(parent, s, s, s, crateMat, x, y + s / 2, z, solid);
  }

  House.build = function () {
    if (this.built) return;
    this.built = true;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x0e0d0c);
    const W = XMAX - XMIN, D = ZMAX - ZMIN;

    // ---- shell: stained concrete floor, cinder-block walls, concrete ceiling ----
    const floorTex = U.canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#6a6762'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { const v = 85 + Math.random() * 40 | 0; c.fillStyle = `rgba(${v},${v - 2},${v - 6},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(30,25,20,${0.12 + Math.random() * 0.15})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 6 + Math.random() * 25, Math.random() * 3, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(20,20,20,.5)'; c.lineWidth = 1;
      for (let i = 0; i < 6; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; c.lineTo(x, y); } c.stroke(); }
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 127, w, 2); c.fillRect(127, 0, 2, h); // slab joints
    }, true);
    floorTex.repeat.set(3, 2);
    const floor = plane(s, W, D, lam(0xffffff, { map: floorTex }), 0, 0, 0); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    const ceilTex = U.canvasTex(128, 128, (c) => { c.fillStyle = '#4a4844'; c.fillRect(0, 0, 128, 128); for (let i = 0; i < 600; i++) { c.fillStyle = 'rgba(20,20,20,.25)'; c.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); } }, true);
    ceilTex.repeat.set(4, 3);
    const ceil = plane(s, W, D, lam(0xffffff, { map: ceilTex }), 0, H, 0); ceil.rotation.x = Math.PI / 2;
    const blockTex = (rep) => {
      const t = U.canvasTex(256, 256, (c) => {
        c.fillStyle = '#5c5a56'; c.fillRect(0, 0, 256, 256);
        for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
          const x = col * 64 + (row % 2 ? 32 : 0), y = row * 32, v = 108 + Math.random() * 22 | 0;
          c.fillStyle = `rgb(${v},${v - 2},${v - 6})`; c.fillRect(x + 2, y + 2, 60, 28);
        }
        for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(40,30,20,${0.08 + Math.random() * 0.12})`; c.fillRect(Math.random() * 256, Math.random() * 120 + 120, 20 + Math.random() * 50, 60 + Math.random() * 80); } // damp stains
      }, true);
      t.repeat.set(rep, 1.6); return t;
    };
    const wallsDef = [[W, 0, ZMIN, 0], [W, 0, ZMAX, Math.PI], [D, XMIN, 0, Math.PI / 2], [D, XMAX, 0, -Math.PI / 2]];
    for (const w of wallsDef) {
      const m = plane(s, w[0], H, lam(0xffffff, { map: blockTex(w[0] / 2.2) }), w[1], H / 2, w[2], w[3]);
      m.receiveShadow = true;
    }
    // ceiling pipes and a cable run
    const pipeM = lam(0x5a5048), rustM = lam(0x6a3a22);
    cyl(s, 0.07, 0.07, W, pipeM, 0, H - 0.25, ZMAX - 0.35, 0, Math.PI / 2);
    cyl(s, 0.045, 0.045, W, rustM, 0, H - 0.18, ZMAX - 0.6, 0, Math.PI / 2);
    cyl(s, 0.06, 0.06, D, pipeM, XMAX - 0.4, H - 0.22, 0, Math.PI / 2);
    for (let x = XMIN + 1; x < XMAX; x += 2.5) box(s, 0.06, 0.25, 0.06, lam(0x333333), x, H - 0.12, ZMAX - 0.35);
    cyl(s, 0.015, 0.015, W, lam(0x111111), 0, H - 0.05, -0.2, 0, Math.PI / 2);

    // ---- door (west wall) ----
    const doorMat = lam(0x3a3a3c);
    box(s, 0.1, 2.15, 1.1, doorMat, XMIN + 0.05, 1.075, -2.5);
    for (const y of [0.4, 1.1, 1.8]) box(s, 0.12, 0.06, 1.1, lam(0x2a2a2c), XMIN + 0.06, y, -2.5);
    box(s, 0.12, 2.25, 0.1, lam(0x2a2a2a), XMIN + 0.05, 1.12, -3.1); box(s, 0.12, 2.25, 0.1, lam(0x2a2a2a), XMIN + 0.05, 1.12, -1.9);
    box(s, 0.12, 0.1, 1.3, lam(0x2a2a2a), XMIN + 0.05, 2.22, -2.5);
    box(s, 0.12, 0.05, 0.3, lam(0x8a8a8a), XMIN + 0.13, 1.05, -2.15); // bar handle
    const sign = U.canvasTex(256, 64, (c) => { c.fillStyle = '#7a1010'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText('TO THE RAID', 22, 43); });
    plane(s, 0.8, 0.2, new THREE.MeshBasicMaterial({ map: sign }), XMIN + 0.02, 2.5, -2.5, Math.PI / 2);
    // jerry cans + crates by the door
    for (const z of [-3.75, -3.35]) box(s, 0.18, 0.42, 0.34, lam(0x9a1e14), XMIN + 0.3, 0.21, z, true);

    // ---- mirror (west wall) ----
    {
      const MW = 1.0, MH = 1.9, mz = 0.6, my = 1.12;
      this.mirrorRT = new THREE.WebGLRenderTarget(512, 1024);
      this.mirrorCam = new THREE.PerspectiveCamera(75, 1, 0.05, 50);
      this.mirrorCam.layers.enable(1); // sees the avatar (layer 1) as well as the room
      const mat = new THREE.ShaderMaterial({
        uniforms: { tex: { value: this.mirrorRT.texture }, tm: { value: new THREE.Matrix4() } },
        vertexShader: 'uniform mat4 tm; varying vec4 vUv; void main(){ vUv = tm * vec4(position,1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform sampler2D tex; varying vec4 vUv; void main(){ vec4 c = texture2DProj(tex, vUv); gl_FragColor = vec4(c.rgb * 0.9 + vec3(0.015, 0.02, 0.02), 1.0); }',
      });
      const mirror = this.mirror = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), mat);
      mirror.position.set(XMIN + 0.03, my, mz); mirror.rotation.y = Math.PI / 2; s.add(mirror);
      this.mirrorNormal = new THREE.Vector3(1, 0, 0);
      const fr = lam(0x2a2420);
      box(s, 0.05, 0.08, MW + 0.16, fr, XMIN + 0.025, my + MH / 2 + 0.04, mz); box(s, 0.05, 0.08, MW + 0.16, fr, XMIN + 0.025, my - MH / 2 - 0.04, mz);
      box(s, 0.05, MH + 0.16, 0.08, fr, XMIN + 0.025, my, mz - MW / 2 - 0.04); box(s, 0.05, MH + 0.16, 0.08, fr, XMIN + 0.025, my, mz + MW / 2 + 0.04);
      this.avatar = null;
    }

    // ---- posters ----
    poster(s, (c) => {
      c.fillStyle = '#20252a'; c.fillRect(0, 0, 128, 180); c.fillStyle = '#ffd23a'; c.font = 'bold 15px sans-serif'; c.fillText("MIGUEL'S", 16, 30); c.font = 'bold 21px sans-serif'; c.fillText('EXFILAREA', 8, 56);
      c.fillStyle = '#7cff7c'; c.fillRect(30, 80, 68, 68); c.fillStyle = '#000'; c.fillRect(38, 88, 52, 52); c.fillRect(62, 60, 4, 30);
    }, 0.7, 1.0, XMIN + 0.01, 1.65, 2.6, Math.PI / 2);
    poster(s, (c) => { // wanted poster
      c.fillStyle = '#d8c8a0'; c.fillRect(0, 0, 128, 170); c.fillStyle = '#3a2410'; c.font = 'bold 26px serif'; c.fillText('WANTED', 12, 30);
      c.fillStyle = '#5a4a3a'; c.fillRect(24, 40, 80, 80); c.fillStyle = '#d8c8a0'; c.beginPath(); c.arc(64, 72, 20, 0, 7); c.fill(); c.fillRect(40, 92, 48, 28);
      c.fillStyle = '#3a2410'; c.font = 'bold 16px serif'; c.textAlign = 'center'; c.fillText('YO MAMA', 64, 140); c.textAlign = 'left'; c.font = '11px serif'; c.fillText('REWARD 1000€', 26, 158);
    }, 0.6, 0.8, -5.2, 1.85, ZMAX - 0.01, Math.PI);
    poster(s, (c) => { // hand-drawn map
      c.fillStyle = '#c8bc98'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#3a3020'; c.lineWidth = 2;
      c.strokeRect(8, 8, 112, 80); c.beginPath(); c.moveTo(10, 60); c.lineTo(50, 40); c.lineTo(90, 70); c.lineTo(118, 30); c.stroke();
      c.fillStyle = '#a01010'; for (const [x, y] of [[30, 30], [80, 25], [100, 75]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
      c.fillStyle = '#3a3020'; c.font = 'bold 10px sans-serif'; c.fillText('EXIT A', 20, 22); c.fillText('EXIT B', 84, 88);
    }, 1.2, 0.9, 1.9, 1.7, ZMIN + 0.01, 0);
    poster(s, (c) => { // football poster
      c.fillStyle = '#c0141a'; c.fillRect(0, 0, 128, 170); c.fillStyle = '#fff'; c.textAlign = 'center';
      c.font = 'bold 40px sans-serif'; c.fillText('SLB', 64, 72);
      c.font = 'bold 21px sans-serif'; c.fillText('GLORIOSO', 64, 108);
    }, 0.6, 0.8, XMAX - 0.01, 1.8, 3.8, -Math.PI / 2);

    // ---- sleeping corner: mattress on pallets (NW) ----
    const palletM = lam(0x8a6a44);
    box(s, 2.1, 0.22, 1.1, palletM, -5.6, 0.11, 3.9, true);
    for (let i = 0; i < 4; i++) box(s, 2.1, 0.03, 0.06, lam(0x5a4428), -5.6, 0.235, 3.45 + i * 0.3);
    box(s, 1.95, 0.16, 0.9, lam(0xb0a890), -5.6, 0.33, 3.9);
    box(s, 1.3, 0.06, 0.92, lam(0x4a5530), -5.4, 0.42, 3.9);
    box(s, 0.5, 0.12, 0.4, lam(0xd0c8b4), -6.3, 0.46, 3.9);

    // ---- living area: old sofa, cable-spool table, worn rug ----
    const fab = lam(0x5a4632);
    box(s, 2.4, 0.45, 0.9, fab, 0, 0.225, 3.9, true);
    box(s, 2.4, 0.65, 0.25, fab, 0, 0.75, 4.3, true);
    box(s, 0.25, 0.62, 0.9, fab, -1.25, 0.31, 3.9, true); box(s, 0.25, 0.62, 0.9, fab, 1.25, 0.31, 3.9, true);
    box(s, 0.7, 0.1, 0.65, lam(0x6a5440), -0.6, 0.5, 3.85); box(s, 0.7, 0.1, 0.65, lam(0x4a3828), 0.6, 0.49, 3.85);
    const rug = plane(s, 3.0, 2.0, lam(0x4a2420), 0, 0.006, 2.4); rug.rotation.x = -Math.PI / 2;
    const spoolM = lam(0x8a6a44);
    cyl(s, 0.55, 0.55, 0.06, spoolM, 0, 0.62, 2.4); cyl(s, 0.55, 0.55, 0.06, spoolM, 0, 0.03, 2.4); cyl(s, 0.22, 0.22, 0.56, lam(0x6a5032), 0, 0.32, 2.4);
    this.boxes.push({ mn: [-0.55, 0, 1.85], mx: [0.55, 0.65, 2.95] });
    box(s, 0.25, 0.1, 0.18, lam(0xdddddd), 0.2, 0.7, 2.4); box(s, 0.08, 0.22, 0.08, lam(0x1a5a2a), -0.25, 0.76, 2.5); // pizza box, bottle
    cyl(s, 0.04, 0.04, 0.1, lam(0xb0b0b0), -0.1, 0.7, 2.2); // tin can

    // ---- TV on crates (south wall) ----
    crate(s, 0.7, -0.4, 0, ZMIN + 0.45, true); crate(s, 0.7, 0.4, 0, ZMIN + 0.45, true);
    box(s, 1.7, 1.0, 0.12, lam(0x141414), 0, 1.22, ZMIN + 0.4);
    this.tvCanvas = document.createElement('canvas'); this.tvCanvas.width = 512; this.tvCanvas.height = 288;
    this.tvTex = new THREE.CanvasTexture(this.tvCanvas);
    plane(s, 1.6, 0.9, new THREE.MeshBasicMaterial({ map: this.tvTex }), 0, 1.22, ZMIN + 0.47);
    cyl(s, 0.006, 0.006, 0.9, lam(0x111111), 0.75, 0.9, ZMIN + 0.35); // antenna wire

    // ---- GPU rack (south wall, west of the TV) ----
    const rackX = -4.0, rackZ = ZMIN + 0.35, metalM = lam(0x2a2d32);
    box(s, 1.5, 2.0, 0.55, metalM, rackX, 1.0, rackZ, true);
    box(s, 1.4, 1.9, 0.02, lam(0x15171a), rackX, 1.0, rackZ + 0.27);
    const rl = U.canvasTex(256, 64, (c) => { c.fillStyle = '#111'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#76b900'; c.font = 'bold 30px monospace'; c.fillText('GPU FARM', 52, 43); });
    plane(s, 0.8, 0.2, new THREE.MeshBasicMaterial({ map: rl }), rackX, 2.15, rackZ + 0.1);
    this.rackGPUs = [];
    const gpuBody = lam(0x202226), fanM = lam(0x55585c), ledOn = new THREE.MeshBasicMaterial({ color: 0x40ff60 });
    for (let i = 0; i < 10; i++) {
      const col = i % 2, rowI = Math.floor(i / 2), g = new THREE.Group();
      g.position.set(rackX - 0.34 + col * 0.68, 0.3 + rowI * 0.36, rackZ + 0.29);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.05), gpuBody));
      for (const fx of [-0.15, 0.15]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 14), fanM); f.rotation.x = Math.PI / 2; f.position.set(fx, 0, 0.03); g.add(f); }
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.01), ledOn); led.position.set(0, -0.065, 0.03); g.add(led);
      s.add(g); this.rackGPUs.push(g);
    }
    crate(s, 0.6, -5.6, 0, ZMIN + 0.4, true); crate(s, 0.45, -5.6, 0.6, ZMIN + 0.4, false);
    cyl(s, 0.3, 0.3, 0.9, lam(0x1e4a8a), -6.4, 0.45, ZMIN + 0.45); this.boxes.push({ mn: [-6.7, 0, ZMIN], mx: [-6.1, 0.9, ZMIN + 0.75] }); // blue barrel

    // ---- workbench + tool board (south wall, east) ----
    const wb = lam(0x6a5032);
    box(s, 2.2, 0.08, 0.8, wb, 3.6, 0.9, ZMIN + 0.45, true);
    for (const x of [2.6, 4.6]) box(s, 0.08, 0.9, 0.7, lam(0x3a3a3a), x, 0.45, ZMIN + 0.45);
    box(s, 2.0, 0.04, 0.6, lam(0x4a3a24), 3.6, 0.35, ZMIN + 0.45);
    box(s, 2.2, 1.0, 0.04, lam(0x8a7a5a), 3.6, 1.75, ZMIN + 0.04);
    for (let i = 0; i < 6; i++) box(s, 0.04, 0.28 + (i % 3) * 0.08, 0.03, lam(i % 2 ? 0x8a1a1a : 0x2a2a2a), 2.8 + i * 0.32, 1.75, ZMIN + 0.08); // hanging tools
    box(s, 0.25, 0.15, 0.2, lam(0x3a4a5a), 4.3, 1.02, ZMIN + 0.5);          // vise
    box(s, 0.4, 0.2, 0.25, lam(0xb02020), 3.0, 1.04, ZMIN + 0.55);           // toolbox
    cyl(s, 0.06, 0.06, 0.2, lam(0x2a5a2a), 3.6, 1.04, ZMIN + 0.6);           // ammo can-ish tin

    // ---- terminal desk (east wall) ----
    const desk = lam(0x2a2a2e);
    box(s, 0.8, 0.05, 1.6, desk, 6.5, 0.75, 2.2, true);
    box(s, 0.05, 0.75, 1.5, desk, 6.85, 0.375, 2.2);
    box(s, 0.06, 0.55, 0.85, lam(0x111111), 6.78, 1.12, 2.2);
    box(s, 0.12, 0.3, 0.12, lam(0x111111), 6.8, 0.9, 2.2);
    box(s, 0.25, 0.02, 0.6, lam(0x222222), 6.3, 0.785, 2.2);
    this.termCanvas = document.createElement('canvas'); this.termCanvas.width = 256; this.termCanvas.height = 160;
    const tc = this.termCanvas.getContext('2d');
    tc.fillStyle = '#031407'; tc.fillRect(0, 0, 256, 160);
    tc.fillStyle = '#5bff7a'; tc.font = 'bold 20px monospace'; tc.fillText('SAFE-HOUSE', 20, 40); tc.fillText('TERMINAL', 20, 66);
    tc.font = '14px monospace'; tc.fillText('> shop / storage', 20, 100); tc.fillText('> sell / save', 20, 120); tc.fillText('> press E_', 20, 145);
    plane(s, 0.8, 0.5, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(this.termCanvas) }), 6.745, 1.12, 2.2, -Math.PI / 2);
    box(s, 0.5, 0.5, 0.5, lam(0x333333), 5.8, 0.25, 2.2, true); box(s, 0.08, 0.6, 0.5, lam(0x333333), 5.55, 0.75, 2.2);

    // ---- metal shelving (east wall) with supplies ----
    const shelfM = lam(0x6a6e72);
    const metalShelf = (x, z, w, d, alongX) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(s, 0.04, 2.0, 0.04, shelfM, x + (alongX ? sx * w / 2 : sx * d / 2), 1.0, z + (alongX ? sz * d / 2 : sz * w / 2));
      for (const y of [0.15, 0.75, 1.35, 1.95]) box(s, alongX ? w : d, 0.03, alongX ? d : w, shelfM, x, y, z);
      this.boxes.push({ mn: [x - (alongX ? w : d) / 2, 0, z - (alongX ? d : w) / 2], mx: [x + (alongX ? w : d) / 2, 2, z + (alongX ? d : w) / 2] });
      const cols = [0x8a7a5a, 0x4a5a3a, 0xb0b0b0, 0x8a2a1a, 0x2a3a5a, 0xd8c890];
      for (const y of [0.17, 0.77, 1.37]) for (let i = 0; i < 4; i++) {
        if (Math.random() < 0.25) continue;
        const o = -w / 2 + 0.25 + i * (w - 0.4) / 3, sz = 0.18 + Math.random() * 0.15;
        box(s, alongX ? sz : sz * 0.9, 0.12 + Math.random() * 0.25, alongX ? sz * 0.9 : sz, lam(cols[(i + Math.round(y * 10)) % cols.length]), x + (alongX ? o : 0), y + 0.12, z + (alongX ? 0 : o));
      }
    };
    metalShelf(6.6, -0.1, 1.6, 0.5, false);
    metalShelf(-2.9, ZMAX - 0.35, 1.6, 0.5, true);

    // ---- storage lockers (east wall, south) ----
    const lockMat = lam(0x4a5a62);
    box(s, 0.6, 2.1, 1.6, lockMat, 6.65, 1.05, -2.6, true);
    for (const z of [-3.0, -2.2]) { box(s, 0.02, 1.9, 0.02, lam(0x2a3236), 6.34, 1.05, z + 0.4); box(s, 0.03, 0.15, 0.04, lam(0xcccccc), 6.33, 1.1, z + 0.25); }
    const lab = U.canvasTex(256, 64, (c) => { c.fillStyle = '#d8b020'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#111'; c.font = 'bold 36px sans-serif'; c.fillText('STORAGE', 40, 45); });
    plane(s, 0.8, 0.2, new THREE.MeshBasicMaterial({ map: lab }), 6.34, 1.85, -2.6, -Math.PI / 2);

    // ---- old fridge (NE corner) ----
    box(s, 0.75, 1.8, 0.7, lam(0xd0ccc0), 6.45, 0.9, 4.45, true);
    box(s, 0.02, 0.5, 0.05, lam(0x888888), 6.06, 1.25, 4.2); box(s, 0.76, 0.02, 0.71, lam(0x9a968a), 6.45, 1.25, 4.45);
    for (const [y, c] of [[1.5, 0xc02020], [1.38, 0x2a6ad8], [1.6, 0xe0c020]]) box(s, 0.02, 0.06, 0.06, lam(c), 6.07, y, 4.35 + (y - 1.5));
    box(s, 0.3, 0.12, 0.3, lam(0xa8a8a8), 6.45, 1.86, 4.45); // microwave-ish box on top

    // ---- trophy shelf (north wall, east of the sofa) ----
    const tsM = lam(0x5a3a1e);
    box(s, 2.8, 0.06, 0.45, tsM, 3.4, 1.1, ZMAX - 0.27, true);
    box(s, 2.8, 0.06, 0.45, tsM, 3.4, 0.35, ZMAX - 0.27);
    for (const x of [2.0, 4.8]) box(s, 0.06, 1.15, 0.45, tsM, x, 0.575, ZMAX - 0.27);
    const tl = U.canvasTex(256, 48, (c) => { c.fillStyle = '#2a1a0a'; c.fillRect(0, 0, 256, 48); c.fillStyle = '#e0b84a'; c.font = 'bold 28px serif'; c.fillText('★ TROPHIES ★', 32, 34); });
    plane(s, 1.2, 0.22, new THREE.MeshBasicMaterial({ map: tl }), 3.4, 1.62, ZMAX - 0.01, Math.PI);
    this.trophySlots = [];
    for (let i = 0; i < 5; i++) this.trophySlots.push(new THREE.Vector3(3.4 + (i - 2) * 0.54, 1.13, ZMAX - 0.27));
    this.trophyGroup = new THREE.Group(); s.add(this.trophyGroup);

    // ---- boarded-up window above the sofa ----
    plane(s, 1.8, 1.0, new THREE.MeshBasicMaterial({ color: 0x8aa0b0 }), 0, 1.95, ZMAX - 0.01, Math.PI);
    for (let i = 0; i < 4; i++) box(s, 2.0, 0.2, 0.04, lam(0x6a5434), 0, 1.55 + i * 0.27, ZMAX - 0.04, false).rotation.z = (i % 2 ? 1 : -1) * 0.04;

    // ---- lights: two bare bulbs on cords ----
    s.add(new THREE.AmbientLight(0xd8ccb8, 0.27));
    this.bulbs = [];
    for (const [x, z, k] of [[-2.8, 0.4, 0.7], [3.2, 0.6, 0.65]]) {
      const pl = new THREE.PointLight(0xffc888, k, 14, 1.6); pl.position.set(x, H - 0.55, z); s.add(pl);
      cyl(s, 0.006, 0.006, 0.45, lam(0x111111), x, H - 0.22, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })); bulb.position.set(x, H - 0.5, z); s.add(bulb);
      this.bulbs.push({ light: pl, bulb, base: k });
    }
    const dl = new THREE.DirectionalLight(0x9ab0c8, 0.15); dl.position.set(0, 3, 6); s.add(dl); // a little grey daylight through the boards

    this.interactables = [
      { pos: new THREE.Vector3(6.5, 1.1, 2.2), reach: 2.6, label: '[E] Use terminal (shop, storage, sell, save)', action: () => G.UI.openTerminal('shop') },
      { pos: new THREE.Vector3(6.4, 1.2, -2.6), reach: 2.6, label: '[E] Open storage / loadout', action: () => G.UI.openTerminal('loadout') },
      { pos: new THREE.Vector3(XMIN + 0.1, 1.2, -2.5), reach: 2.6, label: '[E] Go on a raid', action: () => G.Game.tryDeploy() },
      { pos: new THREE.Vector3(rackX, 1.1, ZMIN + 0.4), reach: 2.6, label: '[E] GPU farm', action: () => G.UI.openTerminal('gpu') },
      { pos: new THREE.Vector3(3.4, 1.25, ZMAX - 0.3), reach: 2.6, label: '[E] Trophy shelf', action: () => G.UI.openTerminal('trophies') },
      { pos: new THREE.Vector3(0, 1.22, ZMIN + 0.47), reach: 4.5, label: '[E] Change TV channel', action: () => { this.tvMode = (this.tvMode + 1) % 3; this.drawTV(); } },
    ];
    this.drawTV();
  };

  // lights are static (no flicker); kept as a hook for future ambience
  House.tick = function () {};

  // items on the trophy shelf (from G.Prof.p.trophies)
  House.updateTrophies = function () {
    if (!this.trophyGroup || !G.Prof.p) return;
    const g = this.trophyGroup;
    while (g.children.length) g.remove(g.children[0]);
    (G.Prof.p.trophies || []).forEach((id, i) => {
      const obj = G.Icons.model(id);
      if (!obj) return;
      const wrap = new THREE.Group(); wrap.add(obj);
      wrap.updateMatrixWorld(true);
      let bb = new THREE.Box3().setFromObject(wrap), sz = bb.getSize(new THREE.Vector3());
      const k = Math.min(0.46 / Math.max(sz.x, sz.z, 0.001), 0.5 / Math.max(sz.y, 0.001), 3.5);
      wrap.scale.setScalar(k);
      wrap.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(wrap);
      const c = bb.getCenter(new THREE.Vector3()), slot = this.trophySlots[i];
      wrap.position.set(slot.x - c.x, slot.y - bb.min.y, slot.z - c.z);
      g.add(wrap);
    });
  };

  // rebuild the avatar with the current loadout (helmet, vest, backpack, main gun)
  House.refreshAvatar = function () {
    if (!this.scene || !G.Prof.p) return;
    if (this.avatar) { this.scene.remove(this.avatar); }
    const a = this.avatar = G.Models.avatar(G.Prof.p.loadout);
    a.traverse((o) => o.layers.set(1)); // only the mirror camera renders it
    this.scene.add(a);
  };
  const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Vector3(), _mp = new THREE.Vector3();
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  // planar reflection (same idea as three.js' Reflector): mirror the camera across the glass
  House.updateMirror = function (renderer, camera) {
    if (!this.mirror) return;
    const pl = G.Player;
    if (this.avatar) { this.avatar.position.set(pl.pos.x, 0, pl.pos.z); this.avatar.rotation.y = pl.yaw + Math.PI; }
    camera.updateMatrixWorld();
    const n = this.mirrorNormal, mp = _mp.setFromMatrixPosition(this.mirror.matrixWorld), cp = camera.position;
    _v.subVectors(mp, cp);
    if (_v.dot(n) > 0 || _v.length() > 10) return; // behind the mirror or too far to matter
    _v.reflect(n).negate().add(mp);                 // reflected camera position
    const mc = this.mirrorCam;
    mc.position.copy(_v);
    camera.getWorldDirection(_q);
    _t.copy(cp).add(_q);
    _t.subVectors(mp, _t).reflect(n).negate().add(mp); // reflected look target
    mc.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(n);
    mc.lookAt(_t);
    mc.fov = camera.fov; mc.aspect = camera.aspect; mc.near = camera.near; mc.far = camera.far;
    mc.updateProjectionMatrix(); mc.updateMatrixWorld();
    this.mirror.material.uniforms.tm.value.copy(BIAS).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse).multiply(this.mirror.matrixWorld);
    this.mirror.visible = false;
    renderer.setRenderTarget(this.mirrorRT);
    renderer.clear();
    renderer.render(this.scene, mc);
    renderer.setRenderTarget(null);
    this.mirror.visible = true;
  };

  House.updateRack = function () {
    if (!this.rackGPUs || !G.Prof.p) return;
    const n = G.Prof.p.gpuRack || 0;
    this.rackGPUs.forEach((g, i) => { g.visible = i < n; });
    const it = this.interactables.find((x) => x.label.indexOf('GPU') >= 0);
    if (it) it.label = `[E] GPU farm (${n}/${G.DATA.GPU_RACK.slots} GPUs · ${n * G.DATA.GPU_RACK.perRaid}€ per raid)`;
  };

  House.drawTV = function () {
    const c = this.tvCanvas.getContext('2d'), p = G.Prof.p;
    c.fillStyle = '#0a1a2a'; c.fillRect(0, 0, 512, 288);
    c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif';
    if (this.tvMode === 0 && p) {
      c.fillText('EXFILAREA NEWS — YOUR STATS', 20, 44);
      c.font = '24px sans-serif';
      const st = p.stats;
      c.fillText('Money: ' + p.money + ' €', 30, 100);
      c.fillText('Raids: ' + st.raids + '   Extracted: ' + st.extracts + '   Died: ' + st.deaths, 30, 140);
      c.fillText('Kills: ' + st.kills + '   Loot earned: ' + st.earned + ' €', 30, 180);
      c.fillStyle = '#ffd23a'; c.fillText('Save at the terminal before you quit!', 30, 240);
    } else if (this.tvMode === 1) {
      c.fillStyle = '#2a8a3a'; c.fillRect(0, 0, 512, 288); c.fillStyle = '#fff'; c.fillRect(250, 0, 4, 288);
      c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(256, 144, 50, 0, Math.PI * 2); c.stroke();
      // scoreboard
      c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect(14, 12, 250, 44);
      c.fillStyle = '#e0262a'; c.fillRect(14, 12, 10, 44);
      c.fillStyle = '#1a4fd0'; c.fillRect(254, 12, 10, 44);
      c.fillStyle = '#fff'; c.font = 'bold 28px sans-serif'; c.fillText('SLB 5 - FCP 0', 36, 45);
      c.font = 'bold 18px sans-serif'; c.fillText("90'", 450, 40);
    } else {
      for (let i = 0; i < 2500; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * 512, Math.random() * 288, 6, 4); }
    }
    this.tvTex.needsUpdate = true;
  };

  // ---- environment interface used by the player controller ----
  House.heightAt = function () { return 0; };
  House.groundAt = function () { return 0; };
  House.slopeOK = function () { return true; };
  House.raycast = function () { return Infinity; };
  House.resolve = function (p, r) {
    for (const b of this.boxes) {
      const cx = U.clamp(p.x, b.mn[0], b.mx[0]), cz = U.clamp(p.z, b.mn[2], b.mx[2]);
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; p.x += dx / d * push; p.z += dz / d * push; }
        else { // centre inside the box: push out on the shallow side
          const l = p.x - b.mn[0], rr = b.mx[0] - p.x, n = p.z - b.mn[2], f = b.mx[2] - p.z, m = Math.min(l, rr, n, f);
          if (m === l) p.x = b.mn[0] - r; else if (m === rr) p.x = b.mx[0] + r; else if (m === n) p.z = b.mn[2] - r; else p.z = b.mx[2] + r;
        }
      }
    }
    p.x = U.clamp(p.x, XMIN + r, XMAX - r);
    p.z = U.clamp(p.z, ZMIN + r, ZMAX - r);
  };
})();
