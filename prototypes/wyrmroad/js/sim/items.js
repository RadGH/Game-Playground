// Gear and hero numbers: THE one stat function (heroStats) and the loot roller. Pure — no DOM, no clock.
//
//   const it = rollItem(ITEMS, { chapter: 2, cls: 'duelist', rand, minRarity: 'rare' });   // an owned item
//   const s = heroStats(CLASSES, ITEMS, { cls: 'duelist', level: 5, gear: { weapon: it, ... } });
//   itemStats(ITEMS, it) → summed numbers of one owned item (base × rarity + bonus lines) — what its card shows.
//
// An OWNED item is { uid, base, rarity, bonus: [{ stat, v }] } — the base row lives in data/items.json.
// Four slots (R3, owner 2026-12-16): Armour (one whole set) → health, defence, the look; Weapon → Light and Heavy;
// Off hand → Defend (block or dodge, items.json offKind); Trinket → the spell (stats, `spell`: it becomes another,
// `mod`: it changes).
export const SLOTS = ['armour', 'weapon', 'offhand', 'trinket'];
export const STAT_KEYS = ['power', 'spell', 'def', 'hp', 'crit', 'block', 'regen'];
/** Off-hand kinds that block (a shield, a buckler, a ward focus); every other off hand — or none — dodges. */
export const BLOCK_KINDS = new Set(['shield', 'buckler', 'strap', 'ward']);
/** Drop weights by slot (a drop picks the slot first, then a piece for it). */
export const SLOT_WEIGHT = { armour: 3, weapon: 3, offhand: 2, trinket: 2 };

const r2 = v => Math.round(v * 10) / 10;

export function baseOf(ITEMS, item) {
  const id = typeof item === 'string' ? item : item?.base;
  return ITEMS._byId ? ITEMS._byId.get(id) : (ITEMS._byId = new Map(ITEMS.items.map(b => [b.id, b])), ITEMS._byId.get(id));
}
export const rarityOf = (ITEMS, item) => ITEMS.rarity.find(r => r.id === item?.rarity) || ITEMS.rarity[0];

/** The summed numbers of one owned item: base × rarity, plus its bonus lines on the same stat (one line per stat). */
export function itemStats(ITEMS, item) {
  const b = baseOf(ITEMS, item); if (!b) return {};
  const mul = rarityOf(ITEMS, item).mul, out = {};
  for (const [k, v] of Object.entries(b.stats || {})) out[k] = k === 'regen' ? r2(v * mul) : Math.round(v * mul);
  for (const { stat, v } of item.bonus || []) out[stat] = stat === 'regen' ? r2((out[stat] || 0) + v) : Math.round((out[stat] || 0) + v);
  return out;
}

/** The part of an item's numbers that came from bonus lines (for the card's "(+4)" split). */
export function bonusOf(item) {
  const out = {}; for (const { stat, v } of item?.bonus || []) out[stat] = (out[stat] || 0) + v; return out;
}

/** How big a base's bonus lines roll when found at `tier` (spell charms grow with the place they are found; an armour
 *  set's lines are items.json armourBonus times bigger — four pieces in one). */
export function bonusScale(ITEMS, b, tier = null) {
  const t = b.anyTier ? Math.max(b.chapter, tier ?? b.chapter) : b.chapter;
  return (1 + t * 0.6) * (b.slot === 'armour' ? (ITEMS.armourBonus || 1) : 1);
}
/** The biggest a bonus line of this base can be (the online check: a charm found anywhere up to the last tier). */
export const bonusCap = (ITEMS, b) => bonusScale(ITEMS, b, b.anyTier ? ITEMS.odds.length - 1 : null);
/** Can this drop at chapter tier `tier`? (its own tier; a spell charm from its tier on) */
export const dropsAt = (b, tier, upTo = false) => (upTo || b.anyTier ? b.chapter <= tier : b.chapter === tier);
/** Can this hero wear it? (class list on the base) */
export const canUse = (ITEMS, cls, item) => !!baseOf(ITEMS, item)?.cls.includes(cls);

/** Level from experience points (data/classes.json levels = xp needed for each level). */
export function levelFor(CLASSES, xp) {
  let lv = 1; CLASSES.levels.forEach((need, i) => { if (xp >= need) lv = i + 1; }); return lv;
}
export function xpToNext(CLASSES, xp) {
  const lv = levelFor(CLASSES, xp), need = CLASSES.levels[lv];
  return need == null ? null : { have: xp - CLASSES.levels[lv - 1], need: need - CLASSES.levels[lv - 1] };
}

/**
 * A hero's numbers, every source added once: class base × level growth, then gear. `parts` keeps where each number
 * came from so the sheet can print "Power 31 (24 base +7 gear)".
 */
/** boons (R7, js/sim/choices.js boonsFor): the hero's choices active in this act — damage, spell damage, max health, food,
 *  spell charge time (the Peddler's price is read by the Peddler). Applied here only: the ONE stat function (lessons 33). */
export function heroStats(CLASSES, ITEMS, { cls, level = 1, gear = {}, boons = null }) {
  const C = CLASSES.classes[cls], g = CLASSES.perLevel, lv = Math.max(1, level) - 1;
  const base = {
    hp: Math.round(C.hp * (1 + g.hp * lv)), power: Math.round(C.power * (1 + g.power * lv)),
    spell: Math.round(C.power * (1 + g.power * lv) * 0.6), def: C.def, crit: 5, block: 0, regen: 0,
  };
  const fromGear = {}; let effects = [];
  // the spell (R3): the class's own, unless the trinket makes it another (`spell`) or changes it (`mod`)
  let spellId = C.spell, spellMod = null;
  for (const slot of SLOTS) {
    const it = gear[slot]; if (!it) continue;
    const b = baseOf(ITEMS, it); if (!b || !b.cls.includes(cls)) continue;
    for (const [k, v] of Object.entries(itemStats(ITEMS, it))) fromGear[k] = (fromGear[k] || 0) + v;
    if (b.effect) effects.push(b.effect);
    if (slot === 'trinket' && b.spell && CLASSES.spells?.[b.spell]) spellId = b.spell;
    if (slot === 'trinket' && b.mod) spellMod = b.mod;
  }
  const total = {};
  for (const k of STAT_KEYS) total[k] = k === 'regen' ? r2((base[k] || 0) + (fromGear[k] || 0)) : Math.round((base[k] || 0) + (fromGear[k] || 0));
  // R7: a choice's lasting boon or cost
  const B = { power: 0, spell: 0, hp: 0, food: 0, charge: 0 };
  for (const b of boons || []) if (b && b.boon in B) B[b.boon] += b.k || 0;
  if (B.hp) total.hp = Math.max(1, Math.round(total.hp * (1 + B.hp)));
  if (B.power) total.power = Math.round(total.power * (1 + B.power));
  if (B.power || B.spell) total.spell = Math.round(total.spell * (1 + B.power + B.spell));
  total.crit = Math.min(60, total.crit);
  // Damage cut from defence: def / (def + 60) — 20 def = 25%, 60 def = 50%. Capped at 75%.
  total.cut = Math.min(0.75, total.def / (total.def + 60));
  total.blockCut = Math.min(0.95, (C.blockBonus || 0) + total.block / 100);
  return { ...total, base, gear: fromGear, effects, speed: C.speed, spellId, spellMod, boons: boons || [], foodK: Math.max(0, 1 + B.food), chargeK: Math.max(0.2, 1 + B.charge) };
}

// ---- prices (the Peddler's; the sell-back price is a share of it)
const RARITY_PRICE = { common: 1, fine: 1.9, rare: 3.6, storied: 6.5, legendary: 12 };
export const PRICE = { base: 36, perChapter: 0.55, sellShare: 0.25, stock: 7 };
const SLOT_PRICE = { weapon: 1.3, trinket: 1.2, armour: 2.2 };   // an armour set is four pieces' worth (less a little)
/** The price of a piece by tier, rarity and slot (also prices the old single armour pieces in the save's gear step). */
export const priceFor = (chapter, rarity, slot) => Math.max(5, Math.round(PRICE.base * (1 + (chapter || 0) * PRICE.perChapter) * (RARITY_PRICE[rarity] || 1) * (SLOT_PRICE[slot] || 1) / 5) * 5);
/** What the Peddler asks for an item. */
export function priceOf(ITEMS, it) { const b = baseOf(ITEMS, it); return b ? priceFor(b.chapter, it.rarity, b.slot) : 0; }
/** What the Peddler pays for it (salvage). */
export const sellPrice = (ITEMS, it) => Math.max(2, Math.round(priceOf(ITEMS, it) * PRICE.sellShare));

/** Pick a rarity id for a drop in this chapter (data/items.json odds; minRarity raises the floor). */
export function rollRarity(ITEMS, chapter, rand, minRarity = 'common') {
  const w = ITEMS.odds[Math.max(0, Math.min(ITEMS.odds.length - 1, chapter))];
  const floor = ITEMS.rarity.findIndex(r => r.id === minRarity);
  const tot = w.reduce((a, v, i) => a + (i >= floor ? v : 0), 0) || 1;
  let x = rand() * tot;
  for (let i = 0; i < w.length; i++) { if (i < floor) continue; x -= w[i]; if (x <= 0) return ITEMS.rarity[i].id; }
  return ITEMS.rarity[Math.max(floor, 0)].id;
}

let uidN = 0;
/**
 * Roll an owned item. Picks the slot first (SLOT_WEIGHT — drops come by the four slots), then a base from this chapter
 * for this class (or any chapter up to it when `upTo`; a spell charm from its own tier on), a rarity, and bonus lines
 * (none on Common). `slot` narrows it; `base` forces one.
 */
export function rollItem(ITEMS, { chapter = 0, cls, rand, slot = null, base = null, minRarity = 'common', upTo = false, uid = null }) {
  let b = base ? baseOf(ITEMS, base) : null;
  if (!b) {
    const pool = ITEMS.items.filter(x => !x.legendary && (!cls || x.cls.includes(cls)) && dropsAt(x, chapter, upTo) && (!slot || x.slot === slot));
    if (!pool.length) return null;
    let from = pool;
    if (!slot) {
      const slots = SLOTS.filter(s => pool.some(x => x.slot === s)), tot = slots.reduce((a, s) => a + (SLOT_WEIGHT[s] || 1), 0);
      let x = rand() * tot, pick = slots[slots.length - 1];
      for (const s of slots) { x -= SLOT_WEIGHT[s] || 1; if (x <= 0) { pick = s; break; } }
      from = pool.filter(q => q.slot === pick);
    }
    b = from[Math.floor(rand() * from.length)];
  }
  const rarity = b.legendary ? 'legendary' : rollRarity(ITEMS, chapter, rand, minRarity);
  const R = ITEMS.rarity.find(r => r.id === rarity);
  const scale = bonusScale(ITEMS, b, chapter), bonus = [], taken = new Set();
  const lines = b.legendary ? 1 : R.lines;
  for (let i = 0; i < lines; i++) {
    const opts = ITEMS.bonus.filter(o => !taken.has(o.stat) && (o.stat !== 'spell' || b.cls.includes('arcanist') || b.slot === 'trinket'));
    if (!opts.length) break;
    const o = opts[Math.floor(rand() * opts.length)]; taken.add(o.stat);
    const v = (o.min + (o.max - o.min) * rand()) * scale;
    bonus.push({ stat: o.stat, v: o.stat === 'regen' ? r2(v) : Math.max(1, Math.round(v)) });
  }
  return { uid: uid || `i${(Math.floor(rand() * 1e9)).toString(36)}${(++uidN).toString(36)}`, base: b.id, rarity, bonus };
}

/** The starting kit for a new hero: the chapter-1 armour, weapon and off hand at Common. */
export function starterGear(ITEMS, cls) {
  const g = {};
  for (const slot of ['armour', 'weapon', 'offhand']) {
    const b = ITEMS.items.find(x => x.chapter === 0 && x.slot === slot && x.cls.includes(cls) && !x.legendary && !x.anyTier);
    if (b) g[slot] = { uid: `start_${cls}_${slot}`, base: b.id, rarity: 'common', bonus: [] };
  }
  return g;
}

/**
 * What a player who has played up to `chapter` plausibly wears: that chapter's own designed pieces for the class in
 * every slot, at `rarity`, no bonus lines (bots and balance runs use it; chapter 0 + common = a bit more than starterGear).
 */
export function chapterGear(ITEMS, cls, chapter, rarity = 'fine') {
  const g = {};
  for (const slot of SLOTS) {
    // the first-listed piece of the slot (the off hand of the class's own kind; the tier's stat trinket, not a charm)
    const b = ITEMS.items.find(x => x.chapter === chapter && x.slot === slot && x.cls.includes(cls) && !x.legendary && !x.anyTier);
    if (b) g[slot] = { uid: `fair_${cls}_${slot}_${chapter}`, base: b.id, rarity, bonus: [] };
  }
  return g;
}

// (What a hero's gear shows on the body: js/render/hd-map.js wornOf — the hero is drawn by Tabard from that and their preset.)
