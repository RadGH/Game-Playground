// Far Wilds F5 — loot sets per biome. Pure. The ONE reader of data/sets.json.
//
// Two named sets a ring, four pieces each, with a bonus at 2 and at 4 pieces. They are laid into Oathwild's own set rules
// in memory (rules.data.uniques: `sets` and `setItems`), so the item card (describe.js uniqueLines), the bonuses on the
// hero's sheet (sheet.js setBonuses) and the set powers (item-powers.js) are Oathwild's own; Oathwild's own drop roll
// never picks them (their level is out of its reach). A Far Wilds piece is made at the level it drops at and its fixed
// affixes grow with that level, so a set is worth wearing however far out it was found.
//
//   installSets(rules, D)                     lays the sets into rules.data.uniques (once, at boot)
//   setsOfRing(D, ringId)                     the ring's sets
//   makeSetPiece(rules, D, pieceId, level, rng) → the item (or null)
//   setDrop(rules, D, { ring, kind, tier, level, rng }) → a piece of one of the ring's sets, or null
//      kind: normal | elite | boss | dungeonBoss | dragon | chest (tier 0-3)
//   collectionRows(rules, D, fw, char)        → per ring: its sets with each piece (found?), the bonuses (on now?)
//   noteFound(fw, item)                       a piece the hero picked up counts for the Collection
import { makeAffix } from '../../../oathwild/js/rules/item-affixes.js';
import { empower } from '../../../oathwild/js/rules/gear-power.js';
import { finishCaster } from '../../../oathwild/js/rules/casters.js';
import { setCounts } from '../../../oathwild/js/rules/uniques.js';

const S = D => D.sets;
const FW_LEVEL = 99999;          // Oathwild's uniqueDrop only picks pieces near the drop's level: never these

export function installSets(rules, D) {
  const U = rules.data.uniques;
  if (U.fwSets) return;
  for (const [ring, list] of Object.entries(S(D).rings)) for (const set of list) {
    U.sets[set.id] = { name: set.name, bonuses: set.bonuses, fwRing: ring };
    for (const p of set.pieces) U.setItems[p.id] = { name: p.name, set: set.id, base: p.base, level: FW_LEVEL, affixes: p.affixes, fw: true };
  }
  U.fwSets = true;
}
export const setsOfRing = (D, ring) => S(D).rings[ring] || [];
export const allSets = D => Object.entries(S(D).rings).flatMap(([ring, list]) => list.map(s => ({ ...s, ring })));
const pieceDef = (D, id) => { for (const s of allSets(D)) { const p = s.pieces.find(x => x.id === id); if (p) return { ...p, set: s }; } return null; };

/** One fixed affix grown to the level (Oathwild's affix rows keep their own row; Farhold stats keep Farhold's shape). */
function grownAffix(rules, [stat, v], k) {
  const val = Math.max(1, Math.round(v * k));
  if (rules.data.affixes.rows.some(r => r.stat === stat)) return makeAffix(rules, stat, val);
  return { id: `u:${stat}`, name: stat, stat, value: val, fixed: true };
}

export function makeSetPiece(rules, D, pieceId, level, rng) {
  const p = pieceDef(D, pieceId); if (!p) return null;
  const lv = Math.max(1, Math.round(level));
  let it = rules.rpg.loot.generate(p.base, 'legendary', 'high', { rng, ilvl: lv, level: lv, raw: true });
  if (!it) return null;
  const k = 1 + S(D).affixGrowth * (lv - 1);
  it.id = `s${Math.floor(rng() * 1e9).toString(36)}`;
  it.affixes = [...(it.affixes || []).filter(a => a.baseIntrinsic || a.stat === 'castElement'), ...p.affixes.map(a => grownAffix(rules, a, k))];
  it.name = p.name; it.uniqueId = p.id; it.setId = p.set.id; it.setName = p.set.name; it.rarity = 'set';
  delete it.power;
  try { empower(rules, it); } catch { /* the base has no power table */ }
  try { it = finishCaster(rules, it) || it; } catch { /* not a caster */ }
  it.fwSet = { ring: p.set.ring, level: lv };
  return it;
}

export function dropChance(D, kind, tier = 0) {
  const d = S(D).drops;
  return kind === 'chest' ? d.chestPerTier * (tier + 1) : d[kind] ?? d.normal;
}
export function setDrop(rules, D, { ring, kind = 'normal', tier = 0, level = 1, rng }) {
  if (!(rng() < dropChance(D, kind, tier))) return null;
  const sets = setsOfRing(D, ring); if (!sets.length) return null;
  const set = sets[Math.floor(rng() * sets.length)], piece = set.pieces[Math.floor(rng() * set.pieces.length)];
  return makeSetPiece(rules, D, piece.id, level, rng);
}

export function noteFound(fw, item) {
  if (!item?.setId || !item.uniqueId) return false;
  const f = (fw.setsFound ||= {});
  if (f[item.uniqueId]) return false;
  f[item.uniqueId] = Date.now();
  return true;
}

export function collectionRows(rules, D, fw, char) {
  const found = fw.setsFound || {};
  let counts = {};
  try { counts = setCounts(rules, char).counts; } catch { counts = {}; }
  return D.bands.rings.map(r => ({ ring: r.id, name: r.name, sets: setsOfRing(D, r.id).map(s => {
    const worn = counts[s.id] || 0;
    return { id: s.id, name: s.name, about: s.about, worn, found: s.pieces.filter(p => found[p.id]).length,
      pieces: s.pieces.map(p => ({ id: p.id, name: p.name, base: p.base, found: !!found[p.id] })),
      bonuses: Object.entries(s.bonuses).map(([n, b]) => ({ pieces: Number(n), mods: b.mods || {}, power: b.power || null, on: worn >= Number(n) })) };
  }) }));
}
