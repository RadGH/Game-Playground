// R6: writes the hero camp's buildings into data/buildings.json and the new heroes, mercenaries and summons into
// data/units.json (the reference's numbers under our names; safe to run again — it replaces its own rows).
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('../data/', import.meta.url);
const B = JSON.parse(readFileSync(new URL('buildings.json', D), 'utf8'));
const U = JSON.parse(readFileSync(new URL('units.json', D), 'utf8'));
const camp = (o) => ({ gold: 0, wood: 0, build: 0, age: 1, camp: true, ...o });
const rows = {
  camp_hideout: camp({ name: 'Hideout', plural: 'Hideouts', life: 3000, regen: 1.5, armour: 500, size: [2, 2], holds: 1, what: 'Your hero rests inside: 12.5% of his life and mana back every second. Every other camp building but the tower needs one.' }),
  camp_fire: camp({ name: 'Campfire', plural: 'Campfires', life: 2500, regen: 1.25, armour: 100, size: [1, 1], travel: true, what: 'Your hero can travel back to it from anywhere.', ours: 'travel back to it (the map\'s text; its script has no teleport)' }),
  camp_forge: camp({ name: 'Forge', plural: 'Forges', life: 4000, regen: 2, armour: 400, size: [2, 2], slots: 6, forge: true, what: 'Forges armour, swords, helms, wands and claymores from the materials put in it.' }),
  camp_library: camp({ name: 'Library', plural: 'Libraries', life: 5000, regen: 2.5, armour: 500, size: [2, 2], slots: 5, brew: true, what: 'Brews potions from the herbs put in it.' }),
  camp_crate: camp({ name: 'Storage Crate', plural: 'Storage Crates', life: 3000, regen: 1.5, armour: 200, size: [1, 1], slots: 6, what: 'Holds 6 things for your hero.' }),
  camp_spiketrap: camp({ name: 'Spike Trap', plural: 'Spike Traps', life: 100, lifeNote: 'ours (unset)', regen: 0.25, armour: 25, size: [1, 1], walk: true, trap: { arm: 5, trigger: 5, reach: 13.3, dmg: 25000, farReach: 0, farDmg: 0 }, what: 'Hidden from foes. The first foe within 5 m once it is set (5 s): 25,000 damage within 13 m. Once only.' }),
  camp_landmine: camp({ name: 'Land Mine', plural: 'Land Mines', life: 1500, regen: 0.75, armour: 50, size: [1, 1], walk: true, trap: { arm: 5, trigger: 16.7, reach: 16.7, dmg: 99999, farReach: 50, farDmg: 25000 }, what: 'Hidden from foes. The first foe within 17 m once it is set (5 s): 99,999 damage within 17 m and 25,000 out to 50 m. Once only.' }),
  camp_temple: camp({ name: 'Temple', plural: 'Temples', life: 4000, regen: 2, armour: 300, size: [2, 2], slots: 1, temple: true, what: 'Burn materials for power; power pays for gifts and great spells.' }),
};
const TW = [[1000, 0.5, 50, 25, 30], [2500, 1.25, 100, 75, 33.3], [4000, 2, 150, 250, 36.7], [7000, 3.5, 200, 850, 40], [10000, 5, 250, 2250, 43.3], [14000, 7, 300, 4500, 46.7], [19000, 9.5, 350, 8000, 50], [23000, 12.5, 400, 14000, 53.3], [30000, 15, 450, 19000, 56.7], [40000, 20, 500, 25000, 60]];
TW.forEach(([life, regen, armour, dmg, range], k) => {
  rows['camp_tower' + (k + 1)] = camp({ name: `Tower ${k + 1}`, plural: `Towers ${k + 1}`, life, regen, armour, size: [1, 1], slots: k < 9 ? 5 : 0, tower: true, campTower: k + 1, next: k < 9 ? 'camp_tower' + (k + 2) : null,
    attack: { dmg, cd: 0.5, range, atk: 'arrow', air: true, splash: 3.3 }, ...(k === 7 ? { rangeNote: 'ours: 53 m (the map leaves level 8 at the default)' } : {}), dmgNote: 'base + 1 (G2)',
    what: k < 9 ? `Shoots arrows that burst (${dmg.toLocaleString('en-GB')} a shot, two a second, everyone within 3.3 m takes half) within ${Math.round(range)} m. 4 rocks and 1 wood in it raise it a level.` : `Shoots arrows that burst (${dmg.toLocaleString('en-GB')} a shot, two a second) within ${Math.round(range)} m. Its best.` });
});
for (const k of Object.keys(B.kinds)) if (B.kinds[k].camp) delete B.kinds[k];
Object.assign(B.kinds, rows);
// one row a line, as the files were
const NL = String.fromCharCode(10);
const rowsOut = (o, ind) => '{' + NL + Object.entries(o).map(([k, v]) => ind + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',' + NL) + NL + ind.slice(1) + '}';
writeFileSync(new URL('buildings.json', D), '{' + NL + Object.entries(B).map(([k, v]) => ' ' + JSON.stringify(k) + ': ' + (k === 'kinds' ? rowsOut(v, '  ') : JSON.stringify(v))).join(',' + NL) + NL + '}' + NL);

// ---------------------------------------------------------------- units
const hero = (name, look, o = {}) => ({ name, plural: name + 's', hero: true, speed: 1.25, marker: 'hero', armourType: 'hero', atk: 'blade', range: 2.67, level: 1, supply: 0, r: 0.5, look, ...o });
const U2 = {
  ranger: hero('Ranger', { body: 'female', set: 'hawkridge', weapon: 'wpn_bow_sunbow' }, { atk: 'arrow', range: 25, missile: 'arrow', about: 'Your hero: shoots from 25 m.' }),
  necromancer: hero('Necromancer', { body: 'male', set: 'moonquill_robe', weapon: 'wpn_staff_spire' }, { about: 'Your hero: raises bone servants.' }),
  monk: hero('Monk', { body: 'male', set: 'trade_monk_legs', weapon: 'wpn_staff_vinecrook' }, { about: 'Your hero: quick fists, can vanish.' }),
  cleric: hero('Cleric', { body: 'female', set: 'sunmantle_robe', weapon: 'wpn_mace_crownhead', shield: true }, { about: 'Your hero: heals friends near.' }),
  wizard: hero('Wizard', { body: 'male', set: 'starweaver_robe', weapon: 'wpn_staff_halo' }, { about: 'Your hero: fire and lightning.' }),
  trader: hero('Trader', { body: 'female', set: 'trade_merchant_red', weapon: 'wpn_wand_bellmouth' }, { atk: 'arrow', range: 10, missile: 'stone', about: 'Your hero: earns trade points, throws coins.' }),
};
const merc = (name, o) => ({ name, plural: name.replace(/(Warrior|Archer|Breaker|Cleric|Defender|Berserker|Rider|Ranger|Rogue|Enchanter|Warlord)$/, m => m + 's'), merc: true, speed: 1, marker: 'disc', armourType: 'light', atk: 'blade', range: 2.67, level: 1, supply: 1, ...o });
const DB = { chance: 0.05, mult: 5, name: 'Deadly Blow' }, TS = { chance: 0.1, mult: 2, name: 'True Shot' };
Object.assign(U2, {
  merc_warrior: merc('Mercenary Warrior', { price: 40, life: 75, regen: 0.75, dmg: 12, cd: 4, evade: 0.25, crit: DB, about: 'Sword and shield; one blow in four misses him.', look: { body: 'male', set: 'footman', weapon: 'wpn_sword_crossroads', shield: true } }),
  merc_archer: merc('Mercenary Archer', { price: 40, life: 50, regen: 0.5, dmg: 12, dmgNote: 'ours (unset)', cd: 5, range: 25, atk: 'arrow', missile: 'arrow', air: true, crit: TS, about: 'Shoots from 25 m.', look: { body: 'mixed', set: 'trailscout', weapon: 'wpn_bow_yew' } }),
  merc_breaker: merc('Mercenary Breaker', { price: 60, life: 100, regen: 1, dmg: 12, cd: 5, range: 16.7, missile: 'stone', evade: 0.25, about: 'Throws stones from 17 m.', look: { body: 'male', set: 'ironjaw', weapon: 'wpn_ghammer_quarry' } }),
  merc_cleric: merc('Mercenary Cleric', { price: 60, life: 50, regen: 0.5, dmg: 6, cd: 5, range: 16.7, atk: 'arrow', missile: 'bolt', air: true, heal: { amount: 0, share: 0.05, mana: 50, regen: 1, cost: 3, cd: 0.25, range: 50 }, about: 'Heals a friend 5% of its life a cast within 50 m.', look: { body: 'female', set: 'pilgrim_robe', weapon: 'wpn_staff_halo' } }),
  merc_defender: merc('Mercenary Defender', { price: 80, life: 150, regen: 1.5, dmg: 6, cd: 5, evade: 0.25, taunt: { reach: 50, cd: 5 }, about: 'Makes foes within 50 m turn on him.', look: { body: 'male', set: 'bulwark', weapon: 'wpn_mace_sixfold', shield: true } }),
  merc_berserker: merc('Mercenary Berserker', { price: 60, life: 50, regen: 0.5, dmg: 14, cd: 5, evade: 0.25, crit: DB, about: 'A great axe; one blow in twenty hits five times as hard.', look: { body: 'male', set: 'redfern', weapon: 'wpn_gaxe_bardiche_2h' } }),
  merc_nightrider: merc('Mercenary Night Rider', { price: 120, life: 75, regen: 0.75, armourType: 'heavy', dmg: 14, cd: 5, range: 13.3, missile: 'spear', supply: 3, r: 0.75, mount: true, evade: 0.25, about: 'Rides and throws from 13 m.', look: { body: 'male', set: 'duskhound', weapon: 'wpn_spear_ashleaf', mount: true } }),
  merc_ranger: merc('Mercenary Ranger', { price: 80, life: 75, regen: 0.75, dmg: 16, cd: 5, range: 25, atk: 'arrow', missile: 'arrow', air: true, crit: TS, about: 'A crossbow from 25 m.', look: { body: 'mixed', set: 'hawkridge', weapon: 'wpn_xbow_stirrup' } }),
  merc_rogue: merc('Mercenary Rogue', { price: 100, life: 50, regen: 0.5, dmg: 40, cd: 7.5, hidden: true, bash: { chance: 0.25, stun: 1, dmg: 0, name: 'Backstab' }, about: 'Unseen until it strikes; a backstab stuns.', look: { body: 'mixed', set: 'nightjar', weapon: 'wpn_dagger_thornguard' } }),
  merc_enchanter: merc('Mercenary Enchanter', { price: 100, life: 50, regen: 0.5, dmg: 6, cd: 5, range: 16.7, missile: 'bolt', enchant: { dmg: 0.1, reach: 50, secs: 30, cd: 30 }, disenchant: { slow: 0.25, reach: 33.3 }, about: 'Friends within 50 m +10% damage; foes within 33 m 25% slower.', look: { body: 'female', set: 'moonquill_robe', weapon: 'wpn_wand_forked' } }),
  merc_warlord: merc('Mercenary Warlord', { price: 150, life: 125, regen: 1.25, dmg: 18, cd: 4, evade: 0.25, crit: DB, about: 'The best blade the Captain sells.', look: { body: 'male', set: 'banneret', weapon: 'wpn_gsword_highland_2h' } }),
  servant: { name: 'Bone Servant', plural: 'Bone Servants', summon: true, speed: 1.25, marker: 'disc', armourType: 'heavy', atk: 'blade', range: 2.67, level: 1, supply: 0, life: 50, dmg: 10, cd: 1, armour: 0, about: 'Raised by your Necromancer; follows him.', look: { fal: 'skeleton-warrior', height: 1.8, fallback: { body: 'male', set: 'mail', weapon: 'sword_arming' } } },
  temple_guardian: { name: 'Temple Guardian', plural: 'Temple Guardians', summon: true, speed: 1, marker: 'disc', armourType: 'heavy', atk: 'dread', range: 2.67, level: 10, supply: 0, life: 5000, dmg: 3000, cd: 1.5, armour: 500, r: 0.6, about: 'Called by your temple for 60 s.', look: { body: 'male', set: 'crownwall', weapon: 'wpn_ghammer_ironbound_2h', scale: 1.3 } },
  great_fiend: { name: 'The Great Fiend', plural: 'Great Fiends', summon: true, speed: 1, marker: 'disc', armourType: 'heavy', atk: 'dread', range: 4, level: 30, supply: 0, life: 250000, dmg: 15000, cd: 2, armour: 500, r: 1.2, splash: 4, about: 'Called by your temple for 60 s.', look: { fal: 'pit-fiend', height: 4.5, fallback: { body: 'male', set: 'blackthorn', weapon: 'wpn_gaxe_headsman_2h', scale: 2.2 } } },
  coin: { name: 'Gold Coin', plural: 'Gold Coins', summon: true, speed: 2, marker: 'disc', armourType: 'heavy', atk: 'siege', range: 2, level: 1, supply: 0, life: 5000, regen: 50, dmg: 0, armour: 100, r: 0.4, draw: 'coin', about: 'Runs at a foe and bursts.' },
  keeper: { name: 'Trader', plural: 'Traders', speed: 0, marker: 'none', armourType: 'light', atk: 'blade', range: 0, level: 1, supply: 0, life: 1, dmg: 0, civil: true, drawOnly: true, about: 'Keeps a shop in a trader town.', look: { body: 'mixed', set: 'trade_merchant_plum' } },
  captain: { name: 'The Captain', plural: 'Captains', speed: 0, marker: 'none', armourType: 'light', atk: 'blade', range: 0, level: 1, supply: 0, life: 1, dmg: 0, civil: true, drawOnly: true, about: 'Sells mercenaries to Generals.', look: { body: 'male', set: 'banneret', weapon: 'wpn_spear_partisan', shield: true } },
  ward: { name: 'Healing Ward', plural: 'Healing Wards', summon: true, speed: 0, marker: 'disc', armourType: 'building', atk: 'blade', range: 0, level: 1, supply: 0, life: 50, dmg: 0, armour: 0, r: 0.3, draw: 'ward', about: 'Heals friends within 33 m.' },
});
for (const [k, v] of Object.entries(U2)) U[k] = v;
writeFileSync(new URL('units.json', D), '{' + NL + Object.entries(U).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',' + NL) + NL + '}' + NL);
console.log('buildings', Object.keys(rows).length, 'units', Object.keys(U2).length);
