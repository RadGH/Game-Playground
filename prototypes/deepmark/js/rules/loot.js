// Deepmark — what drops (owner 2026-12-06: "only the good stuff for low levels, and higher levels get more things").
// Pure. The ONE reader of data/loot-pools.json. Oathwild's loot code rolls the drop (its tables, gold, rarity weights,
// item maker, uniques, trophies); Deepmark hands it a narrowed view of its item lists for this one roll:
//   * the pool: the bases every band up to the drop's level has added (bands only ever widen)
//   * the slots: only bases for slots the HERO has opened (data/slots.json) — the rest are never rolled
//   * usable: a share of rolls steered to bases the hero's class can wear now
// then gives every gear item Deepmark's tiered affixes (js/rules/affixes.js) and a chance at a +skills line.
//
//   bandFor(D, level) / poolAt(rules, D, level) → { weapon, magic, armour, jewellery } base keys
//   baseSlot(rules, baseKey)                    → the slot a base is worn in
//   rollDrops(rules, D, { table, level, char, rng, family, monster, name }) → { gold, items }
import { rollShare } from '../../../oathwild/js/rules/loot.js';
import { canWear } from '../../../oathwild/js/rules/proficiency.js';
import { slotOpen } from './slots.js';
import { retier, addPlusSkill } from './affixes.js';

const PIECES = ['helm', 'chest', 'gauntlets', 'legs', 'boots'];

export function bandFor(D, level) {
  const B = D.pools.bands;
  return B.find(b => level >= b.from && level <= b.to) || B[B.length - 1];
}

/** Every base the bands up to `level` add (named armour sets: their five pieces, from the set's own level). */
export function poolAt(rules, D, level) {
  const out = { weapon: [], magic: [], armour: [], jewellery: [] };
  const sets = rules.data.armourSets;
  for (const b of D.pools.bands) {
    if (b.from > level) break;
    for (const [k, list] of Object.entries(b.adds || {})) for (const base of list) if (!out[k].includes(base)) out[k].push(base);
    for (const set of b.named || []) {
      const from = sets?.sets?.[set]?.fromLevel || sets?.fromLevel || 1;
      if (from > level) continue;
      for (const p of PIECES) { const key = `${set}_${p}`; if (rules.data.items.armorBases[key] && !out.armour.includes(key)) out.armour.push(key); }
    }
  }
  return out;
}

export function baseSlot(rules, key) {
  const I = rules.data.items;
  if (I.weaponBases[key]) return key === 'orb' || I.weaponBases[key].subtype === 'orb' ? 'offhand' : 'weapon';
  return I.armorBases[key]?.slot || null;
}

const usableCache = new Map();
/** Can this hero wear a base at all (training + attributes; a probe item at the drop's level)? Cached per hero state. */
export function usableBase(rules, char, key, level) {
  const ck = `${char.dm?.cls}|${char.level}|${key}|${Math.min(level, char.level + 2)}`;
  if (usableCache.has(ck)) return usableCache.get(ck);
  let ok = false;
  try {
    const probe = rules.rpg.loot.generate(key, 'normal', 'medium', { ilvl: Math.min(level, (char.level || 1) + 2), level, raw: true, rng: () => 0.5 });
    ok = !!probe && canWear(rules, char, probe, { slot: baseSlot(rules, key) }).ok;
  } catch { ok = false; }
  if (usableCache.size > 4000) usableCache.clear();
  usableCache.set(ck, ok);
  return ok;
}

/**
 * One corpse's or chest's drop for one hero. `level` = the level of whatever dropped it (item levels come from it),
 * `char` = the hero (their level opens slots, their class steers `usable`).
 */
export function rollDrops(rules, D, { table = 'humanoid', level = 1, char, rng, family = null, monster = null, name = null, magicFind = 0 }) {
  const heroLevel = char?.level || 1;
  const band = bandFor(D, level);
  const pool = poolAt(rules, D, level);
  const steer = rng() < band.usable;
  const kinds = {};
  for (const [k, list] of Object.entries(pool)) {
    let keep = list.filter(key => slotOpen(D, baseSlot(rules, key), heroLevel));
    if (steer && char) { const use = keep.filter(key => usableBase(rules, char, key, level)); if (use.length) keep = use; }
    kinds[k] = keep;
  }
  // the table's own weights, with nothing left for a kind whose list is empty (a ring before the ring slot opens)
  const LT = rules.data.lootTables;
  const t = LT.tables[table] || LT.tables.beast;
  const w = {};
  for (const [k, v] of Object.entries(t.kinds || { armour: 1 })) w[k] = kinds[k]?.length ? v : 0;
  if (!Object.values(w).some(v => v > 0)) for (const k of Object.keys(kinds)) if (kinds[k].length) w[k] = 1;
  const floor = t.minRarity || (rng() < band.rarityFloorChance ? 'magic' : null);
  const view = Object.create(rules);
  view.data = { ...rules.data, lootTables: { ...LT, kinds: { ...LT.kinds, ...kinds }, tables: { ...LT.tables, [table]: { ...t, kinds: w, ...(floor ? { minRarity: floor } : {}) } } } };
  const share = rollShare(view, table in LT.tables ? table : 'beast', level, rng, { family, monster, name, magicFind });
  const items = [];
  for (const it of share.items) {
    if (it.type === 'trophy' || it.type === 'quest') { items.push(it); continue; }
    const slot = it.type === 'weapon' ? baseSlot(rules, it.baseKey) || 'weapon' : it.slot;
    if (slot && !slotOpen(D, slot === 'ring2' ? 'ring' : slot, heroLevel)) continue;   // a unique or set piece for a closed slot
    retier(D, it, rng);
    addPlusSkill(rules, D, it, char?.dm?.cls, rng);
    items.push(it);
  }
  return { gold: share.gold, items };
}
