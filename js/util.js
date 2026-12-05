'use strict';
window.G = window.G || {};

(function () {
  const U = G.U = {};

  // Seeded RNG (mulberry32)
  U.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.rr = (r, a, b) => a + (b - a) * r();
  U.ri = (r, a, b) => Math.floor(a + (b - a + 1) * r());
  U.pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  U.shuffle = (r, arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  U.gauss = (r) => { let s = 0; for (let i = 0; i < 3; i++) s += r(); return (s - 1.5) / 0.5; };
  U.smooth = (t) => t * t * (3 - 2 * t);
  U.wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  // Seeded value noise
  U.makeNoise = function (r) {
    const p = new Float32Array(256 * 256);
    for (let i = 0; i < p.length; i++) p[i] = r();
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = yi & 255, y1 = (yi + 1) & 255;
      const a = p[(x0 << 8) | y0], b = p[(x1 << 8) | y0], c = p[(x0 << 8) | y1], d = p[(x1 << 8) | y1];
      const u = U.smooth(xf), v = U.smooth(yf);
      return U.lerp(U.lerp(a, b, u), U.lerp(c, d, u), v) * 2 - 1;
    };
  };
  U.fbm = function (n, x, y, oct) {
    let s = 0, a = 1, f = 1, t = 0;
    for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2; }
    return s / t;
  };

  // ---------- analytic ray tests (direction must be normalised) ----------
  U.rayAABB = function (ox, oy, oz, dx, dy, dz, mn, mx) {
    let t0 = 0, t1 = Infinity;
    const o = [ox, oy, oz], d = [dx, dy, dz];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < mn[i] || o[i] > mx[i]) return Infinity;
      } else {
        let a = (mn[i] - o[i]) / d[i], b = (mx[i] - o[i]) / d[i];
        if (a > b) { const tt = a; a = b; b = tt; }
        if (a > t0) t0 = a;
        if (b < t1) t1 = b;
        if (t0 > t1) return Infinity;
      }
    }
    return t0;
  };
  U.rayCyl = function (ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1) {
    let best = Infinity;
    const px = ox - cx, pz = oz - cz;
    const a = dx * dx + dz * dz;
    if (a > 1e-9) {
      const b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t >= 0) { const y = oy + dy * t; if (y >= y0 && y <= y1) best = t; }
      }
    }
    if (dy < -1e-6 && oy > y1) {
      const t = (y1 - oy) / dy, x = px + dx * t, z = pz + dz * t;
      if (x * x + z * z <= r * r && t < best) best = t;
    } else if (dy > 1e-6 && oy < y0) {
      const t = (y0 - oy) / dy, x = px + dx * t, z = pz + dz * t;
      if (x * x + z * z <= r * r && t < best) best = t;
    }
    return best;
  };
  U.raySphere = function (ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const px = ox - cx, py = oy - cy, pz = oz - cz;
    const b = px * dx + py * dy + pz * dz;
    const c = px * px + py * py + pz * pz - r * r;
    const h = b * b - c;
    if (h < 0) return Infinity;
    const t = -b - Math.sqrt(h);
    return t >= 0 ? t : Infinity;
  };

  // Canvas texture helper
  U.canvasTex = function (w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = U.maxAniso || 8;
    return t;
  };

  // ---- procedural texture helpers (draw onto a 2D canvas context) ----
  // fine random speckle; [lo,hi] brightness, alpha a
  U.speckle = function (c, w, h, n, lo, hi, a, size) {
    for (let i = 0; i < n; i++) { const v = lo + Math.random() * (hi - lo) | 0; c.fillStyle = `rgba(${v},${v},${v},${a})`; const s = (size || 2) * (0.5 + Math.random()); c.fillRect(Math.random() * w, Math.random() * h, s, s); }
  };
  // wood grain: wavy streaks along X inside [x0,y0,w,h]
  U.grain = function (c, x0, y0, w, h, dark) {
    for (let i = 0; i < h * 0.9; i++) {
      const y = y0 + Math.random() * h, ph = Math.random() * 6, amp = 0.6 + Math.random() * 1.6;
      c.strokeStyle = `rgba(${dark ? '30,18,8' : '255,235,200'},${0.05 + Math.random() * 0.12})`; c.lineWidth = 0.6 + Math.random();
      c.beginPath();
      for (let x = 0; x <= w; x += 6) { const yy = y + Math.sin(x * 0.05 + ph) * amp; x === 0 ? c.moveTo(x0, yy) : c.lineTo(x0 + x, yy); }
      c.stroke();
    }
    for (let k = 0; k < Math.max(1, w * h / 9000); k++) { // knots
      const x = x0 + Math.random() * w, y = y0 + Math.random() * h;
      c.strokeStyle = 'rgba(40,24,10,.35)'; c.lineWidth = 1;
      for (let r = 2; r < 7; r += 2) { c.beginPath(); c.ellipse(x, y, r * 1.8, r * 0.7, 0, 0, 7); c.stroke(); }
    }
  };
  // rust / dirt streaks running down from the top
  U.streaks = function (c, w, h, n, col) {
    for (let i = 0; i < n; i++) { const x = Math.random() * w, len = h * (0.15 + Math.random() * 0.6); const g = c.createLinearGradient(0, 0, 0, len); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + Math.random() * 6, len); }
  };

  // Dispose everything in a scene except objects flagged userData.keep
  U.disposeScene = function (scene) {
    scene.traverse((o) => {
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.userData.keep) continue;
          if (m.map && !(m.map.userData && m.map.userData.keep)) m.map.dispose();
          m.dispose();
        }
      }
    });
  };

  // ---------- Synth audio (no files needed) ----------
  // Gunshots are layered: a sharp supersonic "crack", a band-passed "body", a low "thump"
  // and a rumble, all sent through a generated reverb. Distance muffles and adds echo.
  const A = G.Audio = { ctx: null, master: null, noise: null, verb: null };
  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    try {
      const c = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.15;
      comp.connect(c.destination);
      A.master = c.createGain(); A.master.gain.value = 0.55; A.master.connect(comp);
      const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      A.noise = b;
      // outdoor-ish reverb: decaying stereo noise with a few early reflections
      const rl = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, rl, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const d = ir.getChannelData(k);
        for (let i = 0; i < rl; i++) { const t = i / rl; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * 0.6; }
        for (const e of [0.06, 0.13, 0.21]) { const p = Math.floor(e * c.sampleRate) + k * 37; for (let i = 0; i < 400; i++) d[p + i] += (Math.random() * 2 - 1) * 0.5 * (1 - i / 400); }
      }
      A.verb = c.createConvolver(); A.verb.buffer = ir; A.verb.connect(A.master);
    } catch (e) { A.ctx = null; }
  };
  function noiseSrc(t, dur) {
    const s = A.ctx.createBufferSource();
    s.buffer = A.noise;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return s;
  }
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  // bp = body band centre, dec = body decay, th = thump Hz, cr = crack level, bo = body level, rev = reverb send
  const PROF = {
    handgun: { bp: 1700, q: 0.9, dec: 0.13, th: 170, cr: 0.7, bo: 0.9, rev: 0.35, rum: 0.35 },
    mp5:     { bp: 2100, q: 1.1, dec: 0.08, th: 150, cr: 0.45, bo: 0.6, rev: 0.25, rum: 0.25 },
    m4:      { bp: 1300, q: 0.8, dec: 0.15, th: 120, cr: 1.0, bo: 0.9, rev: 0.4, rum: 0.45 },
    ak:      { bp: 950, q: 0.7, dec: 0.2, th: 95, cr: 1.0, bo: 1.0, rev: 0.45, rum: 0.6 },
    scar:    { bp: 1050, q: 0.7, dec: 0.2, th: 88, cr: 1.1, bo: 1.05, rev: 0.5, rum: 0.7 },
    spear:   { bp: 1150, q: 0.75, dec: 0.22, th: 82, cr: 1.2, bo: 1.1, rev: 0.55, rum: 0.75 },
    sniper:  { bp: 700, q: 0.6, dec: 0.32, th: 70, cr: 1.3, bo: 1.1, rev: 0.7, rum: 0.9 },
  };
  // Stereo position of a world point relative to where the player looks: pan -1 (left) .. 1 (right),
  // behind = 0..1 (sounds behind you are a little duller)
  A.spatial = function (x, z) {
    const P = G.Player;
    const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.5) return { pan: 0, behind: 0 };
    const right = (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d;
    const fwd = (-dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw)) / d;
    return { pan: U.clamp(right, -1, 1) * 0.9, behind: fwd < 0 ? -fwd : 0 };
  };
  function out(node, sp) { // route through a stereo panner when a position is given
    if (!sp || !A.ctx.createStereoPanner) { node.connect(A.master); return; }
    const p = A.ctx.createStereoPanner(); p.pan.value = sp.pan;
    node.connect(p); p.connect(A.master);
  }
  A.shot = function (kind, vol, dist, sp) {
    if (!A.ctx) return;
    vol = vol === undefined ? 1 : vol;
    const c = A.ctx, t = c.currentTime + 0.005, p = PROF[kind] || PROF.ak;
    const far = U.clamp((dist || 0) / 180, 0, 1);
    const bus = c.createGain(); bus.gain.value = vol * (0.9 + Math.random() * 0.2);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = U.lerp(15000, 1100, far) * (sp ? 1 - sp.behind * 0.45 : 1);
    bus.connect(lp); out(lp, sp);
    const send = c.createGain(); send.gain.value = p.rev * (0.5 + far * 1.5); lp.connect(send); send.connect(A.verb);
    // crack
    const n1 = noiseSrc(t, 0.05), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
    const g1 = c.createGain(); env(g1, t, p.cr * (1 - far * 0.8), 0.001, 0.035);
    n1.connect(hp); hp.connect(g1); g1.connect(bus);
    // body
    const n2 = noiseSrc(t, p.dec + 0.05), bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(p.bp * (0.95 + Math.random() * 0.1), t); bp.frequency.exponentialRampToValueAtTime(p.bp * 0.45, t + p.dec); bp.Q.value = p.q;
    const g2 = c.createGain(); env(g2, t, p.bo * 1.6, 0.002, p.dec);
    n2.connect(bp); bp.connect(g2); g2.connect(bus);
    // thump
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(p.th, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.14);
    const g3 = c.createGain(); env(g3, t, 0.9, 0.002, 0.16);
    o.connect(g3); g3.connect(bus); o.start(t); o.stop(t + 0.2);
    // low rumble tail
    const n4 = noiseSrc(t, 0.6), lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 260;
    const g4 = c.createGain(); env(g4, t, p.rum * 1.4, 0.005, 0.45 + p.dec);
    n4.connect(lp2); lp2.connect(g4); g4.connect(bus);
  };
  // short mechanical click (magazine, bolt, empty trigger)
  A.click = function (freq, vol, delay) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime + (delay || 0);
    const n = noiseSrc(t, 0.05), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 3000; f.Q.value = 3;
    const g = c.createGain(); env(g, t, vol || 0.4, 0.001, 0.04);
    n.connect(f); f.connect(g); g.connect(A.master);
  };
  A.reloadSounds = function (dur) {
    A.click(2200, 0.35, 0.05);          // mag release
    A.click(1400, 0.4, dur * 0.35);     // mag out
    A.click(1800, 0.5, dur * 0.7);      // mag in
    A.click(3200, 0.45, dur * 0.9);     // bolt / slide
  };
  A.tone = function (freq, dur, vol, type) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type || 'square'; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dur + 0.02);
  };
  A.boom = function (vol, sp) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime;
    const src = noiseSrc(t, 1.4);
    const f = c.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1200, t); f.frequency.exponentialRampToValueAtTime(50, t + 1.2);
    const g = c.createGain(); env(g, t, 1.6 * vol, 0.004, 1.3);
    src.connect(f); f.connect(g); out(g, sp);
    const s = c.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(A.verb);
    const o = c.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(25, t + 0.5);
    const g2 = c.createGain(); env(g2, t, 1.2 * vol, 0.004, 0.6); o.connect(g2); g2.connect(A.master); o.start(t); o.stop(t + 0.7);
  };
  A.hurt = function () { A.tone(110, 0.18, 0.25, 'sawtooth'); };

  // Footsteps: soft and muffled, like boots on earth. Everything goes through a gentle low-pass,
  // attacks are slow (no click), and the body of the sound is a low thud.
  // surface: 'grass' | 'road' | 'floor'. run = a bit louder / heavier. sp = stereo position.
  A.step = function (surface, vol, run, sp) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime, v = vol * 0.8 * (0.85 + Math.random() * 0.3), pitch = 0.9 + Math.random() * 0.2;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = surface === 'road' ? 1400 : surface === 'floor' ? 1000 : 700; lp.Q.value = 0.5;
    const bus = c.createGain(); bus.gain.value = v; bus.connect(lp); out(lp, sp);
    // soft crunch / scuff: low band of noise with a slow attack
    const n = noiseSrc(t, 0.25), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 0.6;
    f.frequency.value = (surface === 'road' ? 650 : surface === 'floor' ? 420 : 320) * pitch;
    env(g, t, (run ? 0.42 : 0.28) * (surface === 'grass' ? 1.1 : 0.9), 0.018, run ? 0.13 : 0.17);
    n.connect(f); f.connect(g); g.connect(bus);
    // heel thud
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime((surface === 'floor' ? 95 : 75) * pitch, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.11);
    const g2 = c.createGain(); env(g2, t, run ? 0.45 : 0.3, 0.012, 0.12);
    o.connect(g2); g2.connect(bus); o.start(t); o.stop(t + 0.15);
    // a second, softer toe contact a moment later
    const n3 = noiseSrc(t + 0.07, 0.2), f3 = c.createBiquadFilter(), g3 = c.createGain();
    f3.type = 'lowpass'; f3.frequency.value = 450 * pitch;
    env(g3, t + 0.07, run ? 0.2 : 0.13, 0.02, 0.12);
    n3.connect(f3); f3.connect(g3); g3.connect(bus);
  };
  // bullet hitting flesh (replaces the old hit-marker cross)
  A.hitThud = function (head) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime;
    const n = noiseSrc(t, 0.12), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = head ? 1600 : 900;
    const g = c.createGain(); env(g, t, head ? 0.7 : 0.5, 0.002, 0.08);
    n.connect(f); f.connect(g); g.connect(A.master);
    const o = c.createOscillator(); o.frequency.setValueAtTime(head ? 220 : 150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.07);
    const g2 = c.createGain(); env(g2, t, 0.45, 0.002, 0.07); o.connect(g2); g2.connect(A.master); o.start(t); o.stop(t + 0.1);
    if (head) A.click(5200, 0.25, 0.0);
  };
  // Constant rain: looping filtered noise (a hiss + a soft low patter). setRain(level): 0 = off,
  // 1 = outdoors, ~0.45 = under a roof (muffled).
  A.rainNodes = null;
  A.setRain = function (level) {
    if (!A.ctx) return;
    const c = A.ctx, t = c.currentTime;
    if (!A.rainNodes && level > 0) {
      const mk = (type, f, q, vol) => {
        const s = c.createBufferSource(); s.buffer = A.noise; s.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = vol;
        s.connect(fl); fl.connect(g); s.start(t, Math.random() * 1.5);
        return { s, fl, g };
      };
      const bus = c.createGain(); bus.gain.value = 0.0001; bus.connect(A.master);
      const hiss = mk('bandpass', 3800, 0.4, 0.09), patter = mk('lowpass', 700, 0.7, 0.22);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
      hiss.g.connect(lp); patter.g.connect(lp); lp.connect(bus);
      A.rainNodes = { bus, lp, parts: [hiss, patter] };
    }
    const R = A.rainNodes;
    if (!R) return;
    if (level <= 0) {
      R.bus.gain.setTargetAtTime(0.0001, t, 0.3);
      setTimeout(() => { if (A.rainNodes === R) { R.parts.forEach((p) => p.s.stop()); R.bus.disconnect(); A.rainNodes = null; } }, 1500);
      return;
    }
    R.bus.gain.setTargetAtTime(0.32 * level, t, 0.5);
    R.lp.frequency.setTargetAtTime(level < 0.7 ? 1300 : 9000, t, 0.4);
  };

  // Intro music: low drone, a slow minor ostinato and heartbeat hits (about 8 s)
  A.introMusic = function (dur) {
    if (!A.ctx) return;
    const c = A.ctx, t0 = c.currentTime + 0.05, bus = c.createGain();
    bus.gain.setValueAtTime(0.0001, t0); bus.gain.exponentialRampToValueAtTime(0.7, t0 + 1.2);
    bus.gain.setValueAtTime(0.7, t0 + dur - 1.2); bus.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    bus.connect(A.master);
    A.introBus = bus;
    const send = c.createGain(); send.gain.value = 0.5; bus.connect(send); send.connect(A.verb);
    // drone (D) with a slow filter sweep
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(200, t0); lp.frequency.linearRampToValueAtTime(900, t0 + dur * 0.8); lp.Q.value = 4;
    lp.connect(bus);
    for (const [f, ty, v] of [[36.7, 'sawtooth', 0.22], [36.9, 'sawtooth', 0.22], [73.4, 'triangle', 0.18], [55, 'sine', 0.12]]) {
      const o = c.createOscillator(); o.type = ty; o.frequency.value = f;
      const g = c.createGain(); g.gain.value = v; o.connect(g); g.connect(lp); o.start(t0); o.stop(t0 + dur);
    }
    // ostinato: D minor, tense half-step at the end (D F A G# ...)
    const notes = [146.8, 174.6, 220, 207.7, 146.8, 174.6, 233.1, 220, 146.8, 174.6, 220, 207.7, 155.6, 185, 233.1, 220];
    const step = (dur - 1.2) / notes.length;
    notes.forEach((f, i) => {
      const t = t0 + 0.6 + i * step, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
      o.type = 'square'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 1400;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 + i * 0.004, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.9);
      o.connect(fl); fl.connect(g); g.connect(bus); o.start(t); o.stop(t + step);
    });
    // heartbeat hits, speeding up
    for (let i = 0, t = t0 + 0.4; t < t0 + dur - 0.8; i++) {
      for (const k of [0, 0.22]) {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(70, t + k); o.frequency.exponentialRampToValueAtTime(35, t + k + 0.18);
        g.gain.setValueAtTime(0.0001, t + k); g.gain.exponentialRampToValueAtTime(k ? 0.5 : 0.75, t + k + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + k + 0.22);
        o.connect(g); g.connect(bus); o.start(t + k); o.stop(t + k + 0.25);
      }
      t += Math.max(0.55, 1.1 - i * 0.08);
    }
  };
  A.stopIntroMusic = function () {
    if (!A.ctx || !A.introBus) return;
    const g = A.introBus.gain, t = A.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0.0001, t, 0.08);
    A.introBus = null;
  };
  A.gulp = function () { for (let i = 0; i < 3; i++) { A.click(380 + i * 30, 0.5, i * 0.28); A.click(240, 0.35, i * 0.28 + 0.06); } };
  A.chew = function () { for (let i = 0; i < 4; i++) A.click(900 + Math.random() * 400, 0.35, i * 0.2); };

  // ---------- deep voice lines (browser speech synthesis) ----------
  const V = G.Voice = { voice: null, killIdx: 0 };
  const KILL_LINES = ['take that bitch', 'damn bro...', 'suck on that'];
  function pickVoice() {
    if (!window.speechSynthesis) return null;
    const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
    return vs.find((v) => /david|guy|mark|george|daniel|james|brian|ryan|male|fred|alex/i.test(v.name)) || vs[0] || null;
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { V.voice = pickVoice(); };
  V.say = function (text, interrupt) {
    if (!window.speechSynthesis) return;
    if (!V.voice) V.voice = pickVoice();
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (V.voice) u.voice = V.voice;
    u.pitch = 0.05;   // as deep as the browser allows
    u.rate = 0.82;
    u.volume = 1;
    speechSynthesis.speak(u);
  };
  V.reloading = function () { V.say('reloading...', true); };
  V.kill = function () { V.say(KILL_LINES[V.killIdx], true); V.killIdx = (V.killIdx + 1) % KILL_LINES.length; };
})();
