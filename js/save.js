'use strict';
// Profile (money, storage, loadout) + localStorage save. Saving only happens from the safe-house.
(function () {
  const KEY = 'exfil_save_v1';

  function emptyLoadout() {
    return { weapons: [], helmet: null, vest: null, backpack: null, ammo: {}, grenades: 0, syringes: 0, food: {} };
  }

  G.Save = {
    fresh() {
      return {
        version: 1, money: 150, stash: {},
        loadout: { weapons: ['handgun'], helmet: null, vest: null, backpack: null, ammo: { '9mm': 48 }, grenades: 0, syringes: 1, food: { water: 1, sausage: 1 } },
        gpuRack: 0,
        safe: { w: 2, h: 2, items: [] }, // safe container: never lost, even when you die
        trophies: [],                    // up to 5 item ids shown on the safe-house trophy shelf
        stats: { raids: 0, extracts: 0, deaths: 0, kills: 0, earned: 0 },
        savedAt: null,
      };
    },
    emptyLoadout,
    info() {
      try {
        const s = JSON.parse(localStorage.getItem(KEY));
        if (!s || s.version !== 1) return null;
        if (s.loadout.syringes === undefined) s.loadout.syringes = 0; // older saves
        if (!s.loadout.food) s.loadout.food = {};
        if (s.gpuRack === undefined) s.gpuRack = 0;
        if (!s.safe) s.safe = { w: 2, h: 2, items: [] };
        if (!s.trophies) s.trophies = [];
        // items removed from the game (shoes): sold automatically at their old value (1€)
        const gone = (id) => !G.DATA.loot[id] && !G.DATA.item(id);
        for (const id of Object.keys(s.stash)) if (gone(id)) { s.money += s.stash[id]; delete s.stash[id]; }
        s.safe.items = s.safe.items.filter((it) => !gone(it.id) || (s.money++, false));
        s.trophies = s.trophies.filter((id) => !gone(id) || (s.money++, false));
        return s;
      } catch (e) { return null; }
    },
    load() { return this.info(); },
    save(p) {
      try {
        p.savedAt = Date.now();
        localStorage.setItem(KEY, JSON.stringify(p));
        return true;
      } catch (e) { return false; }
    },
  };

  // Helpers operating on the current profile G.Prof.p
  const P = G.Prof = {
    p: null,
    add(id, n) {
      const s = this.p.stash;
      s[id] = (s[id] || 0) + (n === undefined ? 1 : n);
      if (s[id] <= 0) delete s[id];
    },
    has(id) { return this.p.stash[id] || 0; },
    owned(id) {
      const lo = this.p.loadout;
      let n = this.has(id);
      n += lo.weapons.filter((w) => w === id).length;
      if (lo.helmet === id || lo.vest === id || lo.backpack === id) n++;
      if (id === 'grenade') n += lo.grenades;
      if (id === 'syringe') n += lo.syringes || 0;
      if (lo.food && lo.food[id]) n += lo.food[id];
      if (id === 'gpu') n += this.p.gpuRack || 0;
      if (this.p.safe) n += this.p.safe.items.filter((it) => it.id === id).length;
      if (this.p.trophies) n += this.p.trophies.filter((t) => t === id).length;
      if (id.indexOf('ammo_') === 0) n += lo.ammo[id.slice(5)] || 0;
      return n;
    },
    // materials (loot in storage) needed to buy id: [{ id, n, have }]
    matsFor(id) {
      const m = G.DATA.MATS[id] || {};
      return Object.keys(m).map((k) => ({ id: k, n: m[k], have: this.has(k) }));
    },
    canBuy(id) {
      const it = G.DATA.item(id);
      return !!it && this.p.money >= it.price && this.matsFor(id).every((m) => m.have >= m.n);
    },
    buy(id) {
      const it = G.DATA.item(id);
      if (!this.canBuy(id)) return false;
      for (const m of this.matsFor(id)) this.add(m.id, -m.n);
      this.p.money -= it.price;
      this.add(id, it.cat === 'ammo' ? it.pack : 1);
      return true;
    },
    sell(id, n) {
      const have = this.has(id);
      n = Math.min(n, have);
      if (n <= 0) return 0;
      const v = Math.floor(G.DATA.sellValue(id) * n);
      this.add(id, -n);
      this.p.money += v;
      return v;
    },
    equipWeapon(id) {
      const lo = this.p.loadout;
      if (lo.weapons.length >= 3 || !this.has(id)) return false;
      this.add(id, -1); lo.weapons.push(id); return true;
    },
    unequipWeapon(i) {
      const lo = this.p.loadout;
      if (!lo.weapons[i]) return;
      this.add(lo.weapons[i], 1); lo.weapons.splice(i, 1);
    },
    equipGear(slot, id) {
      const lo = this.p.loadout;
      if (!this.has(id)) return;
      if (lo[slot]) this.add(lo[slot], 1);
      this.add(id, -1); lo[slot] = id;
    },
    unequipGear(slot) {
      const lo = this.p.loadout;
      if (!lo[slot]) return;
      this.add(lo[slot], 1); lo[slot] = null;
    },
    moveAmmo(cal, n) {
      const lo = this.p.loadout, id = 'ammo_' + cal;
      if (n > 0) { const t = Math.min(n, this.has(id)); this.add(id, -t); lo.ammo[cal] = (lo.ammo[cal] || 0) + t; }
      else { const t = Math.min(-n, lo.ammo[cal] || 0); lo.ammo[cal] -= t; this.add(id, t); if (!lo.ammo[cal]) delete lo.ammo[cal]; }
    },
    moveFood(id, n) {
      const lo = this.p.loadout;
      lo.food = lo.food || {};
      if (n > 0) { const t = Math.min(n, this.has(id)); this.add(id, -t); lo.food[id] = (lo.food[id] || 0) + t; }
      else { const t = Math.min(-n, lo.food[id] || 0); lo.food[id] = (lo.food[id] || 0) - t; this.add(id, t); }
    },
    gpuInstall(n) {
      const p = this.p, max = G.DATA.GPU_RACK.slots;
      p.gpuRack = p.gpuRack || 0;
      if (n > 0) { const t = Math.min(n, this.has('gpu'), max - p.gpuRack); this.add('gpu', -t); p.gpuRack += t; }
      else { const t = Math.min(-n, p.gpuRack); p.gpuRack -= t; this.add('gpu', t); }
    },
    // safe container (2x2 grid of loot items)
    gridFit(g, w, h) {
      const occ = [];
      for (let y = 0; y < g.h; y++) occ.push(new Array(g.w).fill(false));
      for (const it of g.items) for (let y = it.y; y < it.y + it.h; y++) for (let x = it.x; x < it.x + it.w; x++) occ[y][x] = true;
      for (let y = 0; y <= g.h - h; y++) for (let x = 0; x <= g.w - w; x++) {
        let ok = true;
        for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) if (occ[yy][xx]) { ok = false; break; }
        if (ok) return { x, y };
      }
      return null;
    },
    safeFits(id) { const L = G.DATA.loot[id]; return !!(L && (this.gridFit(this.p.safe, L.w, L.h) || this.gridFit(this.p.safe, L.h, L.w))); },
    safePut(id) { // storage -> safe container
      const L = G.DATA.loot[id];
      if (!L || !this.has(id)) return false;
      let w = L.w, h = L.h, spot = this.gridFit(this.p.safe, w, h);
      if (!spot && w !== h) { [w, h] = [h, w]; spot = this.gridFit(this.p.safe, w, h); }
      if (!spot) return false;
      this.add(id, -1); this.p.safe.items.push({ id, x: spot.x, y: spot.y, w, h }); return true;
    },
    safeTake(i) { const it = this.p.safe.items[i]; if (!it) return; this.p.safe.items.splice(i, 1); this.add(it.id, 1); },
    // trophy shelf (max 5 of anything from storage)
    trophyAdd(id) { const t = this.p.trophies; if (t.length >= 5 || !this.has(id)) return false; this.add(id, -1); t.push(id); return true; },
    trophyRemove(i) { const t = this.p.trophies; if (!t[i]) return; this.add(t[i], 1); t.splice(i, 1); },
    moveSyringes(n) {
      const lo = this.p.loadout;
      lo.syringes = lo.syringes || 0;
      if (n > 0) { const t = Math.min(n, this.has('syringe')); this.add('syringe', -t); lo.syringes += t; }
      else { const t = Math.min(-n, lo.syringes); lo.syringes -= t; this.add('syringe', t); }
    },
    moveGrenades(n) {
      const lo = this.p.loadout;
      if (n > 0) { const t = Math.min(n, this.has('grenade')); this.add('grenade', -t); lo.grenades += t; }
      else { const t = Math.min(-n, lo.grenades); lo.grenades -= t; this.add('grenade', t); }
    },
  };
})();

// Player settings (separate from the save game, kept in this browser)
(function () {
  const KEY = 'exfil_settings_v1';
  const S = G.Settings = { fps: 60 };
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if ([30, 60, 90].includes(s.fps)) S.fps = s.fps; } catch (e) { /* storage blocked: defaults */ }
  S.set = function (k, v) {
    S[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify({ fps: S.fps })); } catch (e) { /* ignore */ }
  };
})();
