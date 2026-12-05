'use strict';
// Game catalogue: weapons, ammo, armour, backpacks, loot.
(function () {
  const weapons = {
    handgun: { name: 'Handgun', price: 60, dmg: 34, rpm: 320, auto: false, mag: 12, cal: '9mm', reload: 1.5,
      spread: 1.6, adsSpread: 0.35, sight: 'iron', sightName: 'Iron sights', adsFov: 58, recoil: 1.3, sound: 'handgun', pistol: true },
    glock: { name: 'Glock 18 (auto)', price: 180, dmg: 24, rpm: 1100, auto: true, mag: 19, cal: '9mm', reload: 1.6,
      spread: 2.3, adsSpread: 0.5, sight: 'iron', sightName: 'Iron sights', adsFov: 58, recoil: 0.85, sound: 'handgun', pistol: true },
    mp5: { name: 'MP5', price: 350, dmg: 21, rpm: 850, auto: true, mag: 30, cal: '9mm', reload: 2.1,
      spread: 2.4, adsSpread: 0.7, sight: 'reddot', sightName: 'Red dot', adsFov: 52, recoil: 0.5, sound: 'mp5' },
    m4: { name: 'M4', price: 750, dmg: 31, rpm: 720, auto: true, mag: 30, cal: '556', reload: 2.4,
      spread: 2.0, adsSpread: 0.35, sight: 'holo', sightName: 'Red holo circle-dot', adsFov: 46, recoil: 0.7, sound: 'm4' },
    ak: { name: 'AK', price: 550, dmg: 39, rpm: 600, auto: true, mag: 30, cal: '762', reload: 2.6,
      spread: 2.4, adsSpread: 0.55, sight: 'tdot', sightName: 'Green T sight', adsFov: 46, recoil: 1.1, sound: 'ak' },
    scar: { name: 'SCAR (FDE)', price: 950, dmg: 44, rpm: 620, auto: true, mag: 20, cal: '76251', reload: 2.5,
      spread: 2.1, adsSpread: 0.3, sight: 'reddot', sightName: 'Red dot', adsFov: 44, recoil: 1.0, sound: 'scar' },
    spear: { name: 'MCX Spear', price: 1150, dmg: 47, rpm: 700, auto: true, mag: 20, cal: '68', reload: 2.5,
      spread: 1.9, adsSpread: 0.25, sight: 'holo', sightName: 'Red holo circle-dot', adsFov: 44, recoil: 0.95, sound: 'spear' },
    sniper: { name: 'Sniper rifle', price: 1300, dmg: 1000, rpm: 42, auto: false, mag: 5, cal: '308', reload: 3.4,
      spread: 5, adsSpread: 0.02, sight: 'scope', sightName: '4x scope', adsFov: 14, recoil: 3.2, sound: 'sniper', ignoreArmor: true },
  };
  for (const k in weapons) weapons[k].id = k;

  const calibers = {
    '9mm': { name: '9x19mm', pack: 30, price: 12 },
    '556': { name: '5.56mm', pack: 30, price: 30 },
    '762': { name: '7.62mm', pack: 30, price: 24 },
    '76251': { name: '7.62x51mm NATO', pack: 20, price: 38 },
    '68': { name: '6.8x51mm', pack: 20, price: 42 },
    '308': { name: '.308', pack: 10, price: 45 },
  };
  const grenade = { id: 'grenade', name: 'Grenade', cat: 'grenade', price: 45 };
  const syringe = { id: 'syringe', name: 'Healing syringe', cat: 'meds', price: 70, heal: 60, time: 2.5 };
  const helmets = {
    helmet_light: { name: 'Light helmet', price: 160, hits: 1 },
    helmet_heavy: { name: 'Heavy helmet', price: 420, hits: 2 },
  };
  const vests = {
    vest_light: { name: 'Light vest', price: 220, hits: 4, mul: 0.5 },
    vest_heavy: { name: 'Heavy vest', price: 520, hits: 8, mul: 0.35 },
  };
  // materials needed (from storage) to buy guns and armour, on top of the money
  const MATS = {
    handgun: { nails: 1 }, glock: { nails: 1 },
    mp5: { metal: 1, nails: 1 },
    ak: { metal: 1, timber: 1 },
    m4: { metal: 1, spray: 1 }, scar: { metal: 1, spray: 1 }, spear: { metal: 1, spray: 1 },
    sniper: { metal: 1, phone: 1, tape: 1 },
    helmet_light: { rope: 1, timber: 1 }, helmet_heavy: { metal: 1, hammer: 1 },
    vest_light: { timber: 1, tape: 1 }, vest_heavy: { metal: 1, hammer: 1 },
  };
  const backpacks = {
    bp_small: { name: 'Small backpack', w: 4, h: 3, price: 0 },
    bp_medium: { name: 'Medium backpack', w: 5, h: 4, price: 220 },
    bp_large: { name: 'Large backpack', w: 6, h: 5, price: 520 },
  };
  const loot = {
    timber:  { name: 'Piece of timber', value: 3, w: 1, h: 1, weight: 18 },
    nails:   { name: 'Nails', value: 4, w: 1, h: 1, weight: 16 },
    tape:    { name: 'Duct tape', value: 5, w: 1, h: 1, weight: 14 },
    metal:   { name: 'Metal ingot', value: 6, w: 1, h: 1, weight: 15 },
    spray:   { name: 'Spray can', value: 8, w: 1, h: 1, weight: 14 },
    rope:    { name: 'Rope', value: 10, w: 2, h: 1, weight: 9 },
    hammer:  { name: 'Hammer', value: 15, w: 1, h: 1, weight: 10 },
    battery: { name: 'Battery', value: 20, w: 1, h: 1, weight: 9 },
    book:    { name: 'Book', value: 20, w: 1, h: 1, weight: 7 },
    phone:   { name: 'Phone', value: 45, w: 1, h: 1, weight: 6 },
    gold:    { name: 'Gold bar', value: 100, w: 2, h: 2, weight: 2 },
    // special items (weight 0 = never random; placed on purpose)
    water:   { name: 'Water bottle', value: 4, price: 8, w: 1, h: 1, weight: 0, thirst: 40 },
    sausage: { name: 'Tactical sausage', value: 5, price: 10, w: 1, h: 1, weight: 0, hunger: 35 },
    gpu:     { name: 'GPU', value: 150, w: 2, h: 1, weight: 0 },
    statue:  { name: 'Golden statue', value: 500, w: 1, h: 2, weight: 0 },
  };
  const GPU_RACK = { slots: 10, perRaid: 20 }; // € per installed GPU after every raid
  const SURVIVAL = { thirstSecs: 600, hungerSecs: 840, sprintMul: 1.6, starveDps: 0.8 };

  function item(id) {
    if (weapons[id]) return Object.assign({ cat: 'weapon' }, weapons[id]);
    if (id === 'grenade') return grenade;
    if (id === 'syringe') return syringe;
    if (helmets[id]) return Object.assign({ id, cat: 'helmet' }, helmets[id]);
    if (vests[id]) return Object.assign({ id, cat: 'vest' }, vests[id]);
    if (backpacks[id]) return Object.assign({ id, cat: 'backpack' }, backpacks[id]);
    if (id.indexOf('ammo_') === 0) {
      const cal = id.slice(5), c = calibers[cal];
      if (!c) return null;
      return { id, cat: 'ammo', cal, name: c.name + ' rounds', price: c.price, pack: c.pack };
    }
    if (loot[id]) return Object.assign({ id, cat: 'loot' }, loot[id]);
    return null;
  }
  // Sell value of ONE unit (one round for ammo)
  function sellValue(id) {
    const it = item(id);
    if (!it) return 0;
    if (it.cat === 'loot') return it.value;
    if (it.cat === 'ammo') return (it.price / it.pack) * 0.5;
    return Math.floor(it.price * 0.5);
  }
  // rich = better odds (tower tops, hard-to-reach places)
  const RICH = { timber: 3, nails: 3, tape: 4, metal: 5, spray: 5, rope: 4, hammer: 6, battery: 8, book: 6, phone: 8, gold: 4 };
  function lootPick(r, rich) {
    const wt = (k) => (rich ? RICH[k] || 0 : loot[k].weight);
    let tot = 0;
    for (const k in loot) tot += wt(k);
    let x = r() * tot;
    for (const k in loot) { x -= wt(k); if (x <= 0) return k; }
    return 'timber';
  }

  G.DATA = { weapons, calibers, grenade, syringe, helmets, vests, backpacks, loot, item, sellValue, lootPick, GPU_RACK, SURVIVAL, MATS };
})();
