// Deepmark — gear for the slots that open later (round D5: shoulders, waist, wrists, back, trinkets; data/late-gear.json).
// Pure. The ONE reader of late-gear.json. Laid over Oathwild's booted rules in memory (Oathwild's own files and game are
// untouched; it never sets these hooks):
//   * the bases join the item table's armour bases (the same fields as Emberveil's), so Oathwild's item maker, prices,
//     wear rules and Farhold's affix pools take them like any armour piece
//   * rules.gearSlots — Oathwild's sheet (sheet.js farholdGear) reads these slots too, so their armour and affixes count
//   * rules.tabardLayer — Oathwild's gear.js tabardItems hands the hero's Tabard pieces here last: a worn piece for one of
//     these slots adds its Tabard piece and replaces what a named set's chest or gloves folded in for the same slot
//
//   installLateGear(rules, D)        the three overlays above
//   lateBase(D, key)                 → the base row (with tabard / icon) or null
//   LATE_SLOTS                       the slots this file gives bases for
import { GEAR_SLOTS } from '../../../oathwild/js/rules/sheet.js';

export const LATE_SLOTS = Object.freeze(['shoulders', 'waist', 'wrists', 'back', 'trinket', 'trinket2']);
const FIELDS = ['name', 'type', 'slot', 'tier', 'armor', 'dodgeBonus'];

export const lateBase = (D, key) => D.lateGear?.bases?.[key] || null;

export function installLateGear(rules, D) {
  const L = D.lateGear; if (!L) return;
  const A = rules.data.items.armorBases;
  const bases = rules.rpg.loot.bases;                         // (the item maker keeps its own copy of the base table)
  for (const [k, b] of Object.entries(L.bases)) A[k] = bases[k] = Object.fromEntries(FIELDS.map(f => [f, b[f]]));
  rules.gearSlots = [...GEAR_SLOTS, ...LATE_SLOTS];
  const fold = L.fold || {};
  rules.tabardLayer = (gear, out) => {
    for (const slot of LATE_SLOTS) {
      const it = gear?.[slot]; if (!it) continue;
      const piece = L.bases[it.baseKey]?.tabard; if (!piece) continue;
      const starts = fold[slot] || [];
      for (let i = out.length - 1; i >= 0; i--) if (starts.some(s => out[i].startsWith(s))) out.splice(i, 1);
      out.push(piece);
    }
    return out;
  };
}
