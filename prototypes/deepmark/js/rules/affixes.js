// Deepmark — tiered, level-gated affixes (owner 2026-12-06). Pure. The ONE reader of data/affix-tiers.json.
// An item is made by Oathwild's own maker (base, rarity, Farhold + Oathwild affixes, item power); then every affix whose
// STAT has a Deepmark family is rolled again from Deepmark's tiers: every tier unlocked at the item's level may roll,
// higher ones weighted up a little (tierLift), so a high item can still carry a low line. The stat stays the same, so
// the sheet and combat read it exactly as in Oathwild. Then, on magic or better items, a chance at one +skills line.
//
//   tiersOpen(D, stat, ilvl)             → [{ n, min, lo, hi }] the tiers that can roll at this item level
//   rollTier(D, stat, ilvl, rng)         → { tier: n (1-based), of: tiers in the family, lo, hi, value } | null
//   retier(D, item, rng)                 → the item, its affixes re-rolled from Deepmark's tiers (`dm` on each line)
//   addPlusSkill(rules, D, item, cls, rng) → the item, maybe with one '+N to …' line (level-gated)
//   tierWeights(D, n)                    → the weights of n open tiers (lowest first)
import { treesOf } from './ranks.js';
import { itemSlot } from './slots.js';

const TI = D => D.tiers;
const fam = (D, stat) => TI(D).families[stat] || TI(D).plus[stat] || null;
// the number a card prints IS the number rolled (lessons 1: rounded numbers): attributes whole, anything from 3 up whole,
// smaller ones to one place, shares (spell power) to two
const WHOLE = new Set(['str', 'dex', 'int', 'con', 'wis', 'cha']);
export const roundAffix = (stat, unit, v) => unit === 'frac' ? Math.round(v * 100) / 100 : WHOLE.has(stat) || Math.abs(v) >= 3 ? Math.round(v) : Math.round(v * 10) / 10;

export function tiersOpen(D, stat, ilvl) {
  const f = fam(D, stat);
  if (!f) return [];
  return f.tiers.map(([min, lo, hi], i) => ({ n: i + 1, min, lo, hi })).filter(t => t.min <= ilvl);
}
export function tierWeights(D, n) {
  return Array.from({ length: n }, (_, i) => 1 + TI(D).tierLift * i);
}
function pick(weights, rng) {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
  return weights.length - 1;
}

/** One roll of `stat` at item level `ilvl`: which open tier, then a value inside that tier's range. */
export function rollTier(D, stat, ilvl, rng) {
  const open = tiersOpen(D, stat, ilvl);
  if (!open.length) return null;
  const t = open[pick(tierWeights(D, open.length), rng)];
  const f = fam(D, stat);
  const unit = f.unit || 'flat';
  // a +skills line is a whole number of ranks (lo..hi inclusive); a stat rolls inside its tier's range
  const value = TI(D).plus[stat] ? t.lo + Math.floor(rng() * (t.hi - t.lo + 1)) : roundAffix(stat, unit, t.lo + rng() * (t.hi - t.lo));
  return { tier: t.n, of: f.tiers.length, lo: t.lo, hi: t.hi, value, unit };
}

/** Re-roll an item's affixes from Deepmark's tiers (uniques and set pieces keep their fixed powers). */
export function retier(D, item, rng) {
  if (!item || item.isUnique || item.setId) return item;
  const ilvl = item.ilvl || 1;
  // Oathwild's '+1 rank to <class> spells' is Deepmark's +skills now (addPlusSkill)
  item.affixes = (item.affixes || []).filter(a => a.stat !== 'classSkills');
  for (const a of item.affixes) {
    if (!TI(D).families[a.stat]) continue;
    const r = rollTier(D, a.stat, ilvl, rng);
    if (!r) continue;
    a.value = r.value;
    if (a.min != null) { a.min = r.lo; a.max = r.hi; }
    a.dm = { tier: r.tier, of: r.of, lo: r.lo, hi: r.hi };
  }
  return item;
}

/** Maybe one +skills line on a magic-or-better item: the kind by chance, each only from its own first item level. */
export function addPlusSkill(rules, D, item, cls, rng) {
  if (!item || item.isUnique || item.setId || !cls) return item;
  const rarity = item.rarity || 'normal';
  const slot = itemSlot(item);
  const kinds = ['dmAll', 'dmTree', 'dmSkill'];          // the rarest first: each gets its own chance
  for (const stat of kinds) {
    const P = TI(D).plus[stat];
    if (!P.on.includes(slot)) continue;
    if (!(rng() < (P.chance[rarity] || 0))) continue;
    const r = rollTier(D, stat, item.ilvl || 1, rng);
    if (!r) continue;                                    // not at this item level yet
    const line = { id: `dm:${stat}`, stat, value: r.value, dm: { tier: r.tier, of: r.of, lo: r.lo, hi: r.hi }, own: true };
    if (stat === 'dmSkill') {
      const all = treesOf(D, cls).flatMap(t => t.skills.map(([s]) => s));
      line.skill = all[Math.floor(rng() * all.length)];
      line.cls = cls;
    } else if (stat === 'dmTree') {
      const trees = treesOf(D, cls);
      line.tree = trees[Math.floor(rng() * trees.length)].id;
      line.cls = cls;
    }
    item.affixes = [...(item.affixes || []), line];
    return item;
  }
  return item;
}
