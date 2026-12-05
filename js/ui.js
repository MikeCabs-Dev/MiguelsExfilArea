'use strict';
// Menus, HUD, safe-house terminal, backpack screen, reticles.
(function () {
  const D = G.DATA, U = G.U;
  const $ = (id) => document.getElementById(id);
  const UI = G.UI = { reticleDirty: true, lastReticle: '', cache: {}, termTab: 'shop' };

  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  UI.show = show;
  function set(id, txt) { if (UI.cache[id] !== txt) { UI.cache[id] = txt; $(id).textContent = txt; } }
  function setHTML(id, h) { if (UI.cache[id] !== h) { UI.cache[id] = h; $(id).innerHTML = h; } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const eur = (v) => Math.floor(v) + '€';

  UI.init = function () {
    $('btnNew').onclick = () => { G.Audio.init(); G.Game.newGame(); };
    $('btnContinue').onclick = () => { G.Audio.init(); G.Game.continueGame(); };
    $('btnHow').onclick = () => { show('menu', false); show('howto', true); UI.backTo = 'menu'; };
    $('btnCredits').onclick = () => { show('menu', false); show('credits', true); UI.backTo = 'menu'; };
    document.querySelectorAll('.back').forEach((b) => { b.onclick = () => { show('howto', false); show('credits', false); show('settings', false); show(UI.backTo || 'menu', true); }; });
    // settings: frame-rate limit (saved in this browser)
    const openSettings = (from) => { show(from, false); show('settings', true); UI.backTo = from; UI.refreshSettings(); };
    $('btnSettings').onclick = () => openSettings('menu');
    $('btnPauseSettings').onclick = () => openSettings('pause');
    document.querySelectorAll('#fpsSeg button').forEach((b) => { b.onclick = () => { G.Settings.set('fps', +b.dataset.fps); UI.refreshSettings(); }; });
    $('btnResume').onclick = () => G.Game.resume();
    $('btnPauseSave').onclick = () => { G.Game.saveGame(); UI.pauseText(); };
    $('btnPauseHow').onclick = () => { show('pause', false); show('howto', true); UI.backTo = 'pause'; };
    $('btnQuit').onclick = () => G.Game.quitToMenu();
    // quit the whole game from the main menu (offers to save the game played this session)
    $('btnExit').onclick = () => {
      const hasGame = !!G.Prof.p;
      $('quitText').textContent = hasGame
        ? 'Do you want to save your game before quitting?'
        : 'Close the game?';
      $('btnQuitSave').style.display = hasGame ? '' : 'none';
      $('btnQuitNoSave').textContent = hasGame ? 'Quit without saving' : 'Quit';
      show('menu', false); show('quitDlg', true);
    };
    const exitGame = () => {
      show('quitDlg', false);
      window.close(); // only works if the browser allows it (e.g. the tab was opened by a script)
      setTimeout(() => { if (!window.closed) show('bye', true); }, 300);
    };
    $('btnQuitSave').onclick = () => {
      if (!G.Save.save(G.Prof.p)) { UI.toast('Could not save (browser storage blocked?)'); return; }
      UI.refreshMenu(); exitGame();
    };
    $('btnQuitNoSave').onclick = exitGame;
    $('btnQuitCancel').onclick = () => { show('quitDlg', false); show('menu', true); };
    $('btnByeBack').onclick = () => { show('bye', false); show('menu', true); };
    $('resultBtn').onclick = () => { show('result', false); G.Game.enterHouse(true); };
    $('termClose').onclick = () => UI.closeTerminal();
    document.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { UI.termTab = b.dataset.tab; UI.renderTerminal(); }; });
    $('termBody').addEventListener('click', UI.onTermClick);
    $('invClose').onclick = () => UI.closeInventory();
    // click an item (backpack or safe container) to select it; drag it to move it (R / right click rotates)
    $('invGrid').addEventListener('pointerdown', (e) => UI.dragStart(e, 'bp'));
    $('safeGrid').addEventListener('pointerdown', (e) => UI.dragStart(e, 'safe'));
    $('inventory').addEventListener('contextmenu', (e) => e.preventDefault());
    $('invActions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-inv]');
      if (!b || !UI.invSel) return;
      const pl = G.Player, { where, i } = UI.invSel, act = b.dataset.inv;
      if (act === 'move') pl.moveItem(where, i);
      else if (act === 'use') pl.consume(i, where);
      else if (act === 'drop') pl.dropItem(i, where);
      UI.invSel = null;
      UI.renderInventory();
    });
    UI.ret = $('reticle'); UI.retCtx = UI.ret.getContext('2d');
    UI.comp = $('compass').getContext('2d');
    UI.resize();
    UI.refreshMenu();
  };

  UI.resize = function () {
    UI.ret.width = innerWidth; UI.ret.height = innerHeight;
    UI.reticleDirty = true;
  };

  UI.refreshMenu = function () {
    const s = G.Save.info();
    $('btnContinue').disabled = !s;
    $('saveInfo').textContent = s ? 'Saved game: ' + new Date(s.savedAt).toLocaleString() + ' · ' + s.money + '€' : 'No saved game yet.';
  };

  // ---------- small feedback ----------
  UI.toast = function (msg, ms) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(UI._toastT);
    UI._toastT = setTimeout(() => t.classList.remove('show'), ms || 1800);
  };
  UI.hitmarker = function (head) {
    const h = $('hitmarker');
    h.classList.toggle('head', !!head);
    h.style.transition = 'none'; h.style.opacity = 1;
    requestAnimationFrame(() => { h.style.transition = 'opacity .25s'; h.style.opacity = 0; });
  };
  UI.damageFlash = function (k) {
    const v = $('vignette');
    v.style.transition = 'none'; v.style.opacity = Math.min(1, 0.4 + k);
    requestAnimationFrame(() => { v.style.transition = 'opacity .8s'; v.style.opacity = 0; });
  };
  // red arrows at the screen edge pointing to where damage came from (they follow as you turn)
  UI.dmgList = [];
  UI.damageDir = function (from) {
    if (!from) return;
    const el = document.createElement('div');
    el.className = 'dmgArrow';
    $('dmgDirs').appendChild(el);
    UI.dmgList.push({ x: from.x, z: from.z, t: 1.6, el });
    if (UI.dmgList.length > 6) { const o = UI.dmgList.shift(); o.el.remove(); }
  };
  UI.updateDamageDirs = function (dt) {
    const pl = G.Player, W = innerWidth, H = innerHeight;
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
    for (let i = UI.dmgList.length - 1; i >= 0; i--) {
      const d = UI.dmgList[i];
      d.t -= dt;
      if (d.t <= 0) { d.el.remove(); UI.dmgList.splice(i, 1); continue; }
      const dx = d.x - pl.pos.x, dz = d.z - pl.pos.z;
      const a = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz); // 0 = ahead, + = to the right
      const x = W / 2 + Math.sin(a) * W * 0.4, y = H / 2 - Math.cos(a) * H * 0.38;
      d.el.style.transform = `translate(${x}px, ${y}px) rotate(${a}rad)`;
      d.el.style.opacity = Math.min(1, d.t * 1.5);
    }
  };
  UI.clearDamageDirs = function () { for (const d of UI.dmgList) d.el.remove(); UI.dmgList = []; };

  UI.killfeed = function (txt) {
    const k = $('killfeed'), d = document.createElement('div');
    d.textContent = txt; k.prepend(d);
    setTimeout(() => d.remove(), 4000);
  };

  // ---------- HUD ----------
  UI.setMode = function (mode) { // 'menu' | 'house' | 'raid' | 'none'
    show('hud', mode === 'raid');
    show('houseInfo', mode === 'house');
    show('crosshair', mode === 'raid');
    if (mode !== 'raid') { UI.retCtx.clearRect(0, 0, UI.ret.width, UI.ret.height); UI.lastReticle = ''; }
    if (mode !== 'raid' && mode !== 'house') $('prompt').style.display = 'none';
  };

  UI.updateHouse = function () {
    const p = G.Prof.p;
    setHTML('houseInfo', `<b>SAFE-HOUSE</b> · Money: <b style="color:#ffd23a">${p.money}€</b><br>Terminal = shop · storage · save &nbsp;|&nbsp; Door = start raid`);
    UI.updatePrompt();
  };

  UI.updatePrompt = function () {
    const t = G.Player.promptText(), el = $('prompt');
    if (UI.cache.prompt !== t) { UI.cache.prompt = t; el.textContent = t; el.style.display = t ? 'block' : 'none'; }
  };

  UI.updateHud = function (game) {
    const pl = G.Player, k = pl.kit;
    set('hpVal', String(Math.ceil(pl.hp)));
    $('hpBox').classList.toggle('low', pl.hp < 35);
    let arm = '';
    if (k.helmet) arm += `Helmet ${k.helmet.hits}/${k.helmet.max} `;
    if (k.vest) arm += ` Vest ${k.vest.hits}/${k.vest.max}`;
    arm += ` · Syringes ${k.syringes}` + (pl.healT > 0 ? ' (healing…)' : ' [H]');
    set('armorInfo', arm);
    const c = pl.cur();
    if (!c) { set('weaponName', 'NO WEAPON'); set('ammoMag', '-'); set('ammoRes', ''); }
    else if (c.type === 'grenade') { set('weaponName', 'GRENADE'); set('ammoMag', String(k.grenades)); set('ammoRes', ''); }
    else {
      const w = D.weapons[c.w.id];
      set('weaponName', w.name.toUpperCase() + (pl.reloadT > 0 ? ' · RELOADING' : ''));
      set('ammoMag', String(c.w.mag)); set('ammoRes', String(k.ammo[w.cal] || 0));
    }
    const t = game.raidTime, mm = Math.floor(t / 60), ss = Math.floor(t % 60);
    setHTML('raidInfo', `RAID ${mm}:${ss < 10 ? '0' : ''}${ss}<br>Backpack: ${k.bp.items.length} items · <b style="color:#ffd23a">${pl.bpValue()}€</b><br><span style="opacity:.75">Tab = backpack</span>`);
    // extraction
    const bar = $('extractBar');
    if (game.extractT > 0) {
      bar.style.display = 'block';
      $('extractFill').style.width = (game.extractT / 5 * 100) + '%';
      set('extractText', 'EXTRACTING… ' + Math.max(0, 5 - game.extractT).toFixed(1) + 's');
    } else bar.style.display = 'none';
    // stamina bar: only shown while running (fades out after)
    const st = $('stamina');
    st.classList.toggle('on', pl.sprinting || (pl.exhausted && pl.stamina < 1));
    st.classList.toggle('low', pl.stamina < 0.25);
    const sv = Math.round(pl.stamina * 100);
    if (UI.cache.st !== sv) { UI.cache.st = sv; $('staminaFill').style.width = sv + '%'; }
    // hunger & thirst
    const th = Math.round(pl.thirst), hu = Math.round(pl.hunger);
    if (UI.cache.th !== th) { UI.cache.th = th; $('thirstFill').style.width = th + '%'; $('thirstFill').parentNode.parentNode.classList.toggle('low', th < 20); }
    if (UI.cache.hu !== hu) { UI.cache.hu = hu; $('hungerFill').style.width = hu + '%'; $('hungerFill').parentNode.parentNode.classList.toggle('low', hu < 20); }
    UI.updatePrompt();
    UI.drawCompass(game);
    UI.updateCrosshair();
    UI.drawReticle();
  };

  UI.updateCrosshair = function () {
    const pl = G.Player, def = pl.curWeaponDef();
    const ch = $('crosshair');
    const hide = !pl.alive || pl.adsT > 0.4;
    ch.style.opacity = hide ? 0 : 1;
    if (hide) return;
    if (pl.sprintT > 0.3 || pl.healT > 0) { ch.style.opacity = 0.25; }
    let sp = def ? def.spread : 1.5;
    if (pl.speedNow > 1) sp += 1.8;
    if (!pl.onGround) sp += 3;
    const gap = Math.round(4 + sp * 4 + pl.kick * 6);
    if (UI.cache.gap === gap) return;
    UI.cache.gap = gap;
    const q = (s) => ch.querySelector(s).style;
    q('.t').top = (-gap - 8) + 'px'; q('.b').top = gap + 'px'; q('.l').left = (-gap - 8) + 'px'; q('.r').left = gap + 'px';
  };

  UI.drawCompass = function (game) {
    const c = UI.comp, W = 520, H = 44, pl = G.Player, yaw = pl.yaw;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 8, W, 22);
    const pxPerRad = 200;
    c.textAlign = 'center'; c.font = 'bold 13px sans-serif';
    const marks = [['N', 0], ['NW', Math.PI / 4], ['W', Math.PI / 2], ['SW', 3 * Math.PI / 4], ['S', Math.PI], ['SE', -3 * Math.PI / 4], ['E', -Math.PI / 2], ['NE', -Math.PI / 4]];
    for (const [l, a] of marks) {
      const rel = U.wrapAngle(a - yaw), x = W / 2 - rel * pxPerRad;
      if (x < 10 || x > W - 10) continue;
      c.fillStyle = l.length === 1 ? '#ffd23a' : '#ddd';
      c.fillText(l, x, 24);
    }
    for (const e of game.world.exits) {
      const dx = e.x - pl.pos.x, dz = e.z - pl.pos.z, a = Math.atan2(-dx, -dz), rel = U.wrapAngle(a - yaw);
      let x = W / 2 - rel * pxPerRad;
      const clamped = x < 12 || x > W - 12;
      x = U.clamp(x, 12, W - 12);
      c.fillStyle = clamped ? 'rgba(124,255,124,.6)' : '#7cff7c';
      c.fillRect(x - 1, 8, 2, 22);
      c.font = 'bold 11px sans-serif';
      c.fillText(e.name + ' ' + Math.round(Math.hypot(dx, dz)) + 'm', x, 42);
    }
    c.fillStyle = '#fff'; c.fillRect(W / 2 - 1, 4, 2, 30);
  };

  // ---------- reticles (2D overlay) ----------
  UI.drawReticle = function () {
    const pl = G.Player, def = pl.curWeaponDef();
    const type = def && pl.alive && pl.adsT > 0.85 && G.Game.state === 'raid' && !G.Game.uiOpen ? def.sight : '';
    const key = type + '|' + UI.ret.width + 'x' + UI.ret.height;
    if (key === UI.lastReticle && !UI.reticleDirty) return;
    UI.lastReticle = key; UI.reticleDirty = false;
    const c = UI.retCtx, W = UI.ret.width, H = UI.ret.height, cx = W / 2, cy = H / 2;
    c.clearRect(0, 0, W, H);
    if (!type || type === 'iron') return;
    c.save();
    if (type === 'reddot') {
      c.shadowColor = '#ff0000'; c.shadowBlur = 8; c.fillStyle = '#ff3030';
      c.beginPath(); c.arc(cx, cy, 3, 0, Math.PI * 2); c.fill();
    } else if (type === 'holo') {
      c.shadowColor = '#ff0000'; c.shadowBlur = 6; c.strokeStyle = '#ff3a3a'; c.fillStyle = '#ff3a3a'; c.lineWidth = 2;
      c.beginPath(); c.arc(cx, cy, 30, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(cx, cy, 2.5, 0, Math.PI * 2); c.fill();
    } else if (type === 'tdot') {
      c.shadowColor = '#00ff40'; c.shadowBlur = 6; c.strokeStyle = '#3cff60'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(cx - 16, cy); c.lineTo(cx + 16, cy); c.moveTo(cx, cy); c.lineTo(cx, cy + 22); c.stroke();
    } else if (type === 'scope') {
      const R = Math.min(W, H) * 0.44;
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'source-over';
      const g = c.createRadialGradient(cx, cy, R * 0.85, cx, cy, R);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.8)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#000'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
      c.lineWidth = 6;
      c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx - R * 0.35, cy); c.moveTo(cx + R * 0.35, cy); c.lineTo(cx + R, cy);
      c.moveTo(cx, cy + R * 0.35); c.lineTo(cx, cy + R); c.moveTo(cx, cy - R); c.lineTo(cx, cy - R * 0.35); c.stroke();
      c.fillStyle = '#000';
      for (let i = 1; i <= 4; i++) {
        const o = i * R * 0.07;
        for (const [x, y] of [[cx + o, cy], [cx - o, cy], [cx, cy + o], [cx, cy - o]]) { c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2); c.fill(); }
      }
    }
    c.restore();
  };

  // ---------- pause ----------
  UI.showPause = function (title, text) {
    $('pauseTitle').textContent = title;
    $('pauseText').textContent = text || '';
    $('btnPauseSave').style.display = G.Game.state === 'house' ? '' : 'none';
    $('btnResume').textContent = title === 'Paused' ? 'Resume' : 'Click to start';
    show('pause', true);
  };
  UI.refreshSettings = function () {
    document.querySelectorAll('#fpsSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.fps === G.Settings.fps));
  };
  UI.pauseText = function () {
    const p = G.Prof.p;
    $('pauseText').textContent = p && p.savedAt ? 'Last saved: ' + new Date(p.savedAt).toLocaleTimeString() : 'Not saved yet.';
  };

  // ---------- result screens ----------
  UI.showResult = function (title, html) {
    $('resultTitle').textContent = title;
    $('resultText').innerHTML = html;
    show('result', true);
  };

  // ---------- terminal ----------
  UI.openTerminal = function (tab) {
    UI.termTab = tab || UI.termTab;
    G.Game.openUI();
    show('terminal', true);
    UI.renderTerminal();
  };
  UI.closeTerminal = function () {
    show('terminal', false);
    G.Game.closeUI();
    G.House.drawTV();
    G.House.refreshAvatar(); // the mirror shows your new gear
  };

  function gunStats(w) {
    return `DMG ${w.ignoreArmor ? 'one-shot kill' : w.dmg} · ${w.rpm} RPM · ${w.auto ? 'auto' : 'semi'} · mag ${w.mag} · ${D.calibers[w.cal].name} · ${w.sightName}`;
  }
  // 'Owned: N' for the shop - a zero is shown in red
  const ownedTxt = (id) => { const n = G.Prof.owned(id); return 'Owned: ' + (n ? n : '<span style="color:#ff4a3a;font-weight:700">0</span>'); };
  // row with a small rendered picture of the item (G.Icons, models2.js)
  function rowI(id, name, sub, mid, price, btns) {
    return `<div class="row"><div>${id ? G.Icons.img(id) : ''}${esc(name)}<small>${sub}</small></div><div>${mid}</div><div class="pr">${price}</div><div class="btns">${btns}</div></div>`;
  }
  function row(name, sub, mid, price, btns) {
    return `<div class="row"><div>${esc(name)}<small>${sub}</small></div><div>${mid}</div><div class="pr">${price}</div><div class="btns">${btns}</div></div>`;
  }
  // 'Needs: Metal ingot 1/1 · Nails 0/1' - materials from storage, green when you have them, red when not
  const matsTxt = (id) => {
    const m = G.Prof.matsFor(id);
    if (!m.length) return '';
    return '<br><span class="mats">Needs: ' + m.map((x) => `<span class="${x.have >= x.n ? 'ok' : 'no'}">${G.Icons.img(x.id)}${esc(D.loot[x.id].name)} ${Math.min(x.have, x.n)}/${x.n}</span>`).join(' ') + '</span>';
  };
  const MAT_IDS = new Set([].concat(...Object.values(D.MATS).map(Object.keys)));
  const buyBtn = (id) => btn('buy', id, 'Buy', !G.Prof.canBuy(id));
  const btn = (act, id, label, dis, extra) => `<button class="tbtn" data-act="${act}" data-id="${id}"${extra || ''}${dis ? ' disabled' : ''}>${label}</button>`;

  UI.renderTerminal = function () {
    const p = G.Prof.p;
    $('termMoney').textContent = 'MONEY: ' + p.money + '€';
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.termTab));
    let h = '';
    if (UI.termTab === 'shop') {
      h += '<div class="sec">WEAPONS <span class="small">(guns and armour also need materials from your storage)</span></div>';
      for (const id in D.weapons) { const w = D.weapons[id]; h += rowI(id, w.name, gunStats(w) + matsTxt(id), ownedTxt(id), eur(w.price), buyBtn(id)); }
      h += rowI('grenade', 'Grenade', 'Thrown with left click · 3 s fuse · 7 m blast', ownedTxt('grenade'), eur(D.grenade.price), btn('buy', 'grenade', 'Buy', p.money < D.grenade.price));
      h += '<div class="sec">MEDICAL</div>';
      h += rowI('syringe', D.syringe.name, `Press H in a raid · heals ${D.syringe.heal} HP in ${D.syringe.time} s (can't shoot meanwhile)`, ownedTxt('syringe'), eur(D.syringe.price), btn('buy', 'syringe', 'Buy', p.money < D.syringe.price));
      h += '<div class="sec">FOOD &amp; WATER</div>';
      for (const id of ['water', 'sausage']) {
        const L = D.loot[id];
        h += rowI(id, L.name, (L.thirst ? '+' + L.thirst + ' thirst' : '+' + L.hunger + ' hunger') + ' · 1×1 backpack slot · press F in a raid', ownedTxt(id), eur(L.price), btn('buy', id, 'Buy', p.money < L.price));
      }
      h += '<div class="sec">AMMUNITION</div>';
      for (const cal in D.calibers) {
        const c = D.calibers[cal], id = 'ammo_' + cal;
        const users = Object.values(D.weapons).filter((w) => w.cal === cal).map((w) => w.name).join(', ');
        h += rowI(id, c.name + ' × ' + c.pack, 'For: ' + users, ownedTxt(id), eur(c.price), btn('buy', id, 'Buy', p.money < c.price));
      }
      h += '<div class="sec">ARMOUR</div>';
      for (const id in D.helmets) { const a = D.helmets[id]; h += rowI(id, a.name, `Survives ${a.hits} headshot${a.hits > 1 ? 's' : ''} (then breaks). Not vs sniper.` + matsTxt(id), ownedTxt(id), eur(a.price), buyBtn(id)); }
      for (const id in D.vests) { const a = D.vests[id]; h += rowI(id, a.name, `Torso damage ×${a.mul} for ${a.hits} hits. Not vs sniper.` + matsTxt(id), ownedTxt(id), eur(a.price), buyBtn(id)); }
      h += '<div class="sec">BACKPACKS</div>';
      for (const id of ['bp_medium', 'bp_large']) { const b = D.backpacks[id]; h += rowI(id, b.name, `${b.w} × ${b.h} grid (default is 4 × 3)`, ownedTxt(id), eur(b.price), btn('buy', id, 'Buy', p.money < b.price)); }
    } else if (UI.termTab === 'loadout') {
      const lo = p.loadout;
      let L = '<div class="sec">LOADOUT (taken into the raid)</div>';
      L += `<div class="small" style="text-align:left">Lost if you die. Returned when you extract.</div>`;
      for (let i = 0; i < 3; i++) {
        const id = lo.weapons[i];
        if (id) {
          const w = D.weapons[id], has = (lo.ammo[w.cal] || 0) > 0;
          L += rowI(id, 'Weapon ' + (i + 1) + ': ' + w.name, has ? D.calibers[w.cal].name : `<span class="warn">no ${D.calibers[w.cal].name} ammo in loadout!</span>`, '', '', btn('unw', i, 'Unequip'));
        } else L += row('Weapon ' + (i + 1) + ': —', 'Equip one from storage', '', '', '');
      }
      for (const slot of ['helmet', 'vest', 'backpack']) {
        const id = lo[slot], it = id ? D.item(id) : null;
        L += rowI(id || (slot === 'backpack' ? 'bp_small' : ''), slot[0].toUpperCase() + slot.slice(1) + ': ' + (it ? it.name : slot === 'backpack' ? 'Small backpack (free, 4×3)' : '—'), '', '', '', id ? btn('ung', slot, 'Unequip') : '');
      }
      for (const cal in D.calibers) {
        const n = lo.ammo[cal] || 0, s = G.Prof.has('ammo_' + cal);
        if (!n && !s) continue;
        L += rowI('ammo_' + cal, D.calibers[cal].name + ' ammo: ' + n, 'In storage: ' + s, '', '',
          btn('ammo', cal, '−30', !n, ' data-n="-30"') + btn('ammo', cal, '+30', !s, ' data-n="30"') + btn('ammo', cal, 'All', !s, ' data-n="99999"'));
      }
      lo.food = lo.food || {};
      for (const id of ['water', 'sausage']) {
        const n = lo.food[id] || 0, s = G.Prof.has(id);
        if (n || s) L += rowI(id, D.loot[id].name + 's in backpack: ' + n, 'In storage: ' + s + ' · takes backpack space · lost if you die', '', '', btn('food', id, '−1', !n, ' data-n="-1"') + btn('food', id, '+1', !s, ' data-n="1"'));
      }
      const sy = lo.syringes || 0;
      if (sy || G.Prof.has('syringe')) L += rowI('syringe', 'Healing syringes: ' + sy, 'In storage: ' + G.Prof.has('syringe'), '', '', btn('syr', '-1', '−1', !sy) + btn('syr', '1', '+1', !G.Prof.has('syringe')));
      if (lo.grenades || G.Prof.has('grenade')) L += rowI('grenade', 'Grenades: ' + lo.grenades, 'In storage: ' + G.Prof.has('grenade'), '', '', btn('gren', '-1', '−1', !lo.grenades) + btn('gren', '1', '+1', !G.Prof.has('grenade')));

      // safe container: always with you, never lost
      const safe = p.safe || { items: [] };
      L += '<div class="sec" style="margin-top:12px">SAFE CONTAINER (2×2 · never lost)</div>';
      if (!safe.items.length) L += '<div class="small" style="text-align:left">Empty. Put valuables in it from storage, or in a raid with Tab.</div>';
      safe.items.forEach((it, i) => { L += rowI(it.id, D.loot[it.id].name, it.w + '×' + it.h, '', '', btn('safeout', i, 'To storage')); });

      let S = '<div class="sec">STORAGE</div>';
      const keys = Object.keys(p.stash).filter((id) => p.stash[id] > 0);
      if (!keys.length) S += '<div class="small" style="text-align:left">Empty. Buy gear in the shop or bring loot back from raids.</div>';
      const order = { weapon: 0, grenade: 1, meds: 1, ammo: 2, helmet: 3, vest: 4, backpack: 5, loot: 6 };
      keys.sort((a, b) => order[D.item(a).cat] - order[D.item(b).cat]);
      for (const id of keys) {
        const it = D.item(id), n = p.stash[id];
        let b = '';
        if (it.cat === 'weapon') b = btn('eqw', id, 'Equip', lo.weapons.length >= 3);
        else if (it.cat === 'helmet' || it.cat === 'vest' || it.cat === 'backpack') b = btn('eqg', id, 'Equip', false, ` data-slot="${it.cat}"`);
        else if (it.cat === 'ammo') b = btn('ammo', it.cal, 'Take all', false, ' data-n="99999"');
        else if (it.cat === 'grenade') b = btn('gren', '1', 'Take 1');
        else if (it.cat === 'meds') b = btn('syr', '1', 'Take 1');
        else if (id === 'water' || id === 'sausage') b = btn('food', id, 'Pack 1', false, ' data-n="1"');
        else if (id === 'gpu') b = btn('gpuin', '1', 'Install in rack', (p.gpuRack || 0) >= D.GPU_RACK.slots);
        if (it.cat === 'loot') b += btn('safein', id, '🔒 To safe', !G.Prof.safeFits(id));
        S += rowI(id, it.name, it.cat === 'loot' ? 'Worth ' + it.value + '€' + (MAT_IDS.has(id) ? ' · material' : '') : it.cat, '× ' + n, '', b);
      }
      h = `<div class="cols"><div>${L}</div><div>${S}</div></div>`;
    } else if (UI.termTab === 'sell') {
      const keys = Object.keys(p.stash).filter((id) => p.stash[id] > 0);
      const lootKeys = keys.filter((id) => D.item(id).cat === 'loot');
      const lootTotal = lootKeys.reduce((s, id) => s + D.sellValue(id) * p.stash[id], 0);
      const keepTotal = lootKeys.filter((id) => !MAT_IDS.has(id)).reduce((s, id) => s + D.sellValue(id) * p.stash[id], 0);
      h += `<div class="row"><div>Sell loot<small>Loot sells for its full value. Gear and ammo sell for 50%. Materials are needed to buy guns and armour.</small></div><div></div><div class="pr">${eur(keepTotal)} / ${eur(lootTotal)}</div><div class="btns">${btn('sellloot', 'keep', 'Sell all but materials', !keepTotal)}${btn('sellloot', '', 'Sell all loot', !lootTotal)}</div></div>`;
      if (!keys.length) h += '<div class="small" style="text-align:left;margin-top:10px">Nothing in storage to sell. (Unequip items from your loadout first to sell them.)</div>';
      for (const id of keys) {
        const it = D.item(id), n = p.stash[id];
        if (it.cat === 'ammo') {
          const pk = Math.min(it.pack, n);
          h += rowI(id, it.name, n + ' rounds', '', eur(D.sellValue(id) * pk) + ' / ' + pk, btn('sell', id, 'Sell ' + pk, false, ` data-n="${pk}"`) + btn('sell', id, 'Sell all', false, ` data-n="${n}"`));
        } else {
          h += rowI(id, it.name, '× ' + n, '', eur(D.sellValue(id)) + ' each', btn('sell', id, 'Sell 1', false, ' data-n="1"') + btn('sell', id, 'Sell all', false, ` data-n="${n}"`));
        }
      }
    } else if (UI.termTab === 'trophies') {
      const t = p.trophies || [];
      h += `<div class="sec">TROPHY SHELF — ${t.length} / 5</div><div class="small" style="text-align:left">Show off anything you own on the shelf by the sofa. Take it back to storage any time.</div>`;
      if (!t.length) h += '<div class="small" style="text-align:left;margin:8px 0">The shelf is empty.</div>';
      t.forEach((id, i) => { const it = D.item(id); h += rowI(id, it.name, 'On display', '', '', btn('trophyout', i, 'Back to storage')); });
      h += '<div class="sec" style="margin-top:12px">ADD FROM STORAGE</div>';
      const keys = Object.keys(p.stash).filter((id) => p.stash[id] > 0);
      if (!keys.length) h += '<div class="small" style="text-align:left">Storage is empty.</div>';
      for (const id of keys) { const it = D.item(id); h += rowI(id, it.name, '× ' + p.stash[id], '', '', btn('trophyin', id, 'Put on shelf', t.length >= 5)); }
    } else if (UI.termTab === 'gpu') {
      const n = p.gpuRack || 0, R = D.GPU_RACK, inStash = G.Prof.has('gpu');
      let slots = '';
      for (let i = 0; i < R.slots; i++) slots += `<span style="display:inline-block;width:46px;height:22px;margin:3px;border:1px solid #2f7a3a;border-radius:3px;background:${i < n ? '#1d4a26' : 'transparent'};text-align:center;line-height:22px;font-size:11px">${i < n ? 'GPU' : '—'}</span>`;
      h += `<div style="padding:10px"><div class="sec">GPU FARM — ${n} / ${R.slots} slots</div>
        <p>Every installed GPU earns <b style="color:#ffd23a">${R.perRaid}€</b> after each raid (extracted or not). Current income: <b style="color:#ffd23a">${n * R.perRaid}€ per raid</b>.</p>
        <div>${slots}</div>
        <p>GPUs in storage: ${inStash}. Find them in a tent at the military base (not every raid has one, and a boss guards it).</p>
        <div class="btns" style="justify-content:flex-start">${btn('gpuin', '1', 'Install 1 GPU', !inStash || n >= R.slots)}${btn('gpuin', '99', 'Install all', !inStash || n >= R.slots)}${btn('gpuin', '-1', 'Remove 1 GPU', !n)}</div></div>`;
    } else if (UI.termTab === 'save') {
      const st = p.stats;
      h += `<div style="text-align:center;padding:20px"><button class="bigSave" data-act="save">SAVE GAME</button>
        <p>${p.savedAt ? 'Last saved: ' + new Date(p.savedAt).toLocaleString() : 'Not saved yet.'}</p>
        <p>Raids: ${st.raids} · Extracted: ${st.extracts} · Died: ${st.deaths} · Kills: ${st.kills} · Loot earned: ${st.earned}€</p>
        <p class="small">You can only save here, in the safe-house.</p></div>`;
    }
    $('termBody').innerHTML = h;
  };

  UI.onTermClick = function (e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act, id = b.dataset.id, Pf = G.Prof;
    if (act === 'buy') { if (!Pf.buy(id)) UI.toast(Pf.p.money < D.item(id).price ? 'Not enough money' : 'Missing materials (find them in raids)'); else { G.Audio.tone(1200, 0.06, 0.1, 'triangle'); UI.toast('Bought ' + D.item(id).name, 900); } }
    else if (act === 'unw') Pf.unequipWeapon(+id);
    else if (act === 'ung') Pf.unequipGear(id);
    else if (act === 'eqw') Pf.equipWeapon(id);
    else if (act === 'eqg') Pf.equipGear(b.dataset.slot, id);
    else if (act === 'ammo') Pf.moveAmmo(id, +b.dataset.n);
    else if (act === 'gren') Pf.moveGrenades(+id);
    else if (act === 'syr') Pf.moveSyringes(+id);
    else if (act === 'food') Pf.moveFood(id, +b.dataset.n);
    else if (act === 'safein') { if (!Pf.safePut(id)) UI.toast('No room in the safe container'); }
    else if (act === 'safeout') Pf.safeTake(+id);
    else if (act === 'trophyin') { Pf.trophyAdd(id); G.House.updateTrophies(); }
    else if (act === 'trophyout') { Pf.trophyRemove(+id); G.House.updateTrophies(); }
    else if (act === 'gpuin') { Pf.gpuInstall(+id); G.House.updateRack(); }
    else if (act === 'sell') { const v = Pf.sell(id, +b.dataset.n); if (v) G.Audio.tone(1500, 0.05, 0.1, 'triangle'); }
    else if (act === 'sellloot') {
      let v = 0;
      for (const k of Object.keys(Pf.p.stash)) if (D.item(k).cat === 'loot' && !(id === 'keep' && MAT_IDS.has(k))) v += Pf.sell(k, Pf.p.stash[k]);
      UI.toast('Sold loot for ' + v + '€');
    } else if (act === 'save') G.Game.saveGame();
    UI.renderTerminal();
  };

  // ---------- backpack screen ----------
  UI.openInventory = function () {
    G.Game.openUI();
    UI.invSel = null;
    show('inventory', true);
    UI.renderInventory();
  };
  UI.closeInventory = function () {
    show('inventory', false);
    G.Game.closeUI();
  };
  // ---------- drag & drop between / inside the backpack and the safe container ----------
  const CELL = 64;
  const invGrids = () => { const k = G.Player.kit; return { bp: { el: $('invGrid'), g: k.bp }, safe: { el: $('safeGrid'), g: k.safe } }; };
  function gridFree(g, x, y, w, h, skip) {
    if (x < 0 || y < 0 || x + w > g.w || y + h > g.h) return false;
    for (const it of g.items) if (it !== skip && x < it.x + it.w && x + w > it.x && y < it.y + it.h && y + h > it.y) return false;
    return true;
  }
  UI.dragStart = function (e, where) {
    const el = e.target.closest('.item');
    if (!el || e.button !== 0 || UI.drag) return;
    e.preventDefault();
    const grids = invGrids(), it = grids[where].g.items[+el.dataset.i];
    if (!it) return;
    const r = el.getBoundingClientRect();
    UI.drag = { where, it, el, w: it.w, h: it.h, offX: e.clientX - r.left, offY: e.clientY - r.top, sx: e.clientX, sy: e.clientY, mx: e.clientX, my: e.clientY, moved: false, target: null };
    window.addEventListener('pointermove', UI.dragMove);
    window.addEventListener('pointerup', UI.dragEnd);
    window.addEventListener('keydown', UI.dragKey, true);
    window.addEventListener('mousedown', UI.dragRight, true);
  };
  UI.dragRotate = function () {
    const d = UI.drag;
    if (!d || !d.moved || d.w === d.h) return;
    [d.w, d.h] = [d.h, d.w];
    d.offX = d.w * CELL / 2; d.offY = d.h * CELL / 2; // hold it by the middle after turning
    d.ghost.style.width = d.w * CELL - 4 + 'px'; d.ghost.style.height = d.h * CELL - 4 + 'px';
    G.Audio.click(1000, 0.25);
    UI.dragMove({ clientX: d.mx, clientY: d.my });
  };
  UI.dragKey = function (e) {
    if (e.code === 'KeyR') { e.preventDefault(); e.stopPropagation(); UI.dragRotate(); }
    else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); UI.dragEnd(null); }
  };
  UI.dragRight = function (e) { if (e.button === 2) { e.preventDefault(); UI.dragRotate(); } };
  UI.dragMove = function (e) {
    const d = UI.drag;
    if (!d) return;
    d.mx = e.clientX; d.my = e.clientY;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
      d.moved = true;
      const gh = d.ghost = d.el.cloneNode(true);
      gh.classList.add('dragGhost'); gh.classList.remove('sel');
      gh.style.width = d.w * CELL - 4 + 'px'; gh.style.height = d.h * CELL - 4 + 'px';
      document.body.appendChild(gh);
      d.el.style.opacity = 0.3;
      d.hint = document.createElement('div'); d.hint.className = 'dropHint';
    }
    d.ghost.style.left = e.clientX - d.offX + 'px'; d.ghost.style.top = e.clientY - d.offY + 'px';
    // which grid cell would the item's top-left corner snap to?
    d.target = null;
    const grids = invGrids();
    for (const where of ['bp', 'safe']) {
      const G0 = grids[where], r = G0.el.getBoundingClientRect();
      const cx = e.clientX - d.offX + d.w * CELL / 2, cy = e.clientY - d.offY + d.h * CELL / 2; // item centre
      if (cx < r.left - CELL / 2 || cx > r.right + CELL / 2 || cy < r.top - CELL / 2 || cy > r.bottom + CELL / 2) continue;
      const x = Math.round((e.clientX - d.offX - r.left) / CELL), y = Math.round((e.clientY - d.offY - r.top) / CELL);
      const cxl = U.clamp(x, 0, Math.max(0, G0.g.w - d.w)), cyl = U.clamp(y, 0, Math.max(0, G0.g.h - d.h));
      d.target = { where, x: cxl, y: cyl, ok: d.w <= G0.g.w && d.h <= G0.g.h && gridFree(G0.g, cxl, cyl, d.w, d.h, d.it) };
      const hs = d.hint.style;
      hs.left = cxl * CELL + 'px'; hs.top = cyl * CELL + 'px'; hs.width = Math.min(d.w, G0.g.w) * CELL + 'px'; hs.height = Math.min(d.h, G0.g.h) * CELL + 'px';
      d.hint.classList.toggle('bad', !d.target.ok);
      if (d.hint.parentNode !== G0.el) G0.el.appendChild(d.hint);
      break;
    }
    if (!d.target && d.hint.parentNode) d.hint.parentNode.removeChild(d.hint);
  };
  UI.dragEnd = function (e) {
    const d = UI.drag;
    if (!d) return;
    window.removeEventListener('pointermove', UI.dragMove);
    window.removeEventListener('pointerup', UI.dragEnd);
    window.removeEventListener('keydown', UI.dragKey, true);
    window.removeEventListener('mousedown', UI.dragRight, true);
    UI.drag = null;
    if (d.ghost) d.ghost.remove();
    if (d.hint && d.hint.parentNode) d.hint.parentNode.removeChild(d.hint);
    d.el.style.opacity = '';
    const grids = invGrids();
    if (!d.moved) { // a plain click selects the item
      if (e) { UI.invSel = { where: d.where, i: grids[d.where].g.items.indexOf(d.it) }; UI.renderInventory(); }
      return;
    }
    const t = d.target;
    if (e && t && t.ok) {
      const src = grids[d.where].g, dst = grids[t.where].g;
      if (src !== dst) { src.items.splice(src.items.indexOf(d.it), 1); dst.items.push(d.it); }
      d.it.x = t.x; d.it.y = t.y; d.it.w = d.w; d.it.h = d.h;
      G.Audio.click(t.where === 'safe' ? 1500 : 1300, 0.35);
    } else if (e && t) { G.Audio.click(300, 0.3); UI.toast(t.where === 'safe' ? 'Does not fit in the safe container there' : 'Does not fit there'); }
    UI.invSel = null;
    UI.renderInventory();
  };

  // draw a grid of loot items (backpack or safe container)
  function drawGrid(el, grid, where) {
    const S = CELL, sel = UI.invSel && UI.invSel.where === where ? UI.invSel.i : -1;
    el.style.width = grid.w * S + 'px'; el.style.height = grid.h * S + 'px';
    el.innerHTML = grid.items.map((it, i) => {
      const L = D.loot[it.id];
      return `<div class="item${it.id === 'gold' ? ' gold' : ''}${i === sel ? ' sel' : ''}" data-i="${i}" style="left:${it.x * S + 2}px;top:${it.y * S + 2}px;width:${it.w * S - 4}px;height:${it.h * S - 4}px">${esc(L.name)}${G.Icons.img(it.id)}<b>${L.value}€</b></div>`;
    }).join('');
  }
  UI.renderInventory = function () {
    const pl = G.Player, k = pl.kit, bp = k.bp;
    drawGrid($('invGrid'), bp, 'bp');
    drawGrid($('safeGrid'), k.safe, 'safe');
    // action panel for the selected item
    const sel = UI.invSel, grid = sel && (sel.where === 'safe' ? k.safe : bp), it = grid && grid.items[sel.i];
    let a = '';
    if (it) {
      const L = D.loot[it.id];
      a += `<div><b>${esc(L.name)}</b> · ${L.value}€</div>`;
      a += sel.where === 'bp' ? '<button class="tbtn" data-inv="move">🔒 Move to safe container</button>' : '<button class="tbtn" data-inv="move">Move to backpack</button>';
      if (L.thirst || L.hunger) a += `<button class="tbtn" data-inv="use">${L.thirst ? 'Drink' : 'Eat'}</button>`;
      a += '<button class="tbtn" data-inv="drop">Drop on the ground</button>';
    } else a = '<div class="small" style="text-align:left"><b>Drag</b> items to rearrange them or to move them between the backpack and the safe container. While dragging, press <b>R</b> (or right click) to turn an item sideways.<br><br>Click an item for more options.<br><br>Items in the <b>safe container</b> stay yours even if you die.</div>';
    $('invActions').innerHTML = a;
    $('invValue').textContent = 'VALUE: ' + pl.bpValue() + '€';
    let s = `<b>${D.backpacks[bp.id].name}</b> (${bp.w}×${bp.h})<br><br><b>Weapons</b><br>`;
    s += k.weapons.length ? k.weapons.map((w) => `${D.weapons[w.id].name} — ${w.mag}/${D.weapons[w.id].mag}`).join('<br>') : 'none';
    s += `<br>Grenades: ${k.grenades}<br>Healing syringes: ${k.syringes} (H)<br>Thirst: ${Math.round(pl.thirst)}% · Hunger: ${Math.round(pl.hunger)}% (F)<br><br><b>Ammo</b><br>`;
    const am = Object.keys(k.ammo).filter((c) => k.ammo[c] > 0);
    s += am.length ? am.map((c) => `${D.calibers[c].name}: ${k.ammo[c]}`).join('<br>') : 'none';
    s += '<br><br><b>Armour</b><br>';
    s += k.helmet ? `${D.helmets[k.helmet.id].name}: ${k.helmet.hits}/${k.helmet.max}<br>` : 'No helmet<br>';
    s += k.vest ? `${D.vests[k.vest.id].name}: ${k.vest.hits}/${k.vest.max}` : 'No vest';
    $('invSide').innerHTML = s;
  };
})();
