// Fellhost — the captain's gear (F1.9, owner 2026-12-05: "hasn't seen any gear … or got any loot rewards"). Spoils are
// whole Oathwild items (rolled from the beaten band's own loot table: js/rules.js rollLoot); the captain can WEAR them.
// Worn pieces change the hero's numbers (written on every card) and his LOOK: Oathwild's own mapping turns the worn
// pieces into Tabard pieces (Oathwild js/game/gear.js tabardItems: armour tier → Tabard outfit, named sets from level 5).
// Pure (no DOM, no three.js): tests/gear.test.mjs.
//
//   GEAR_SLOTS, SLOT_NAME
//   slotOf(item)                    → 'head' | 'chest' | 'hands' | 'legs' | 'feet' | 'weapon' | 'offhand' | null
//   canWear(c, item, T)             → null or why not (level)
//   equipSpoil(c, id, T)            → { ok, why, slot, off }   (what was worn there goes back to the spoils)
//   unequipSlot(c, slot)            → { ok }
//   itemBonus(item) / gearBonus(c)  → { armor, power, hp } the pieces add (heroStats adds them)
//   tabardGear(rules, c)            → Tabard item ids the worn ARMOUR shows as (the class keeps its own weapon look)
import { tabardItems } from '../../../oathwild/js/game/gear.js';

export const GEAR_SLOTS = ['weapon', 'offhand', 'head', 'chest', 'hands', 'legs', 'feet'];
export const SLOT_NAME = { weapon: 'Weapon', offhand: 'Off hand', head: 'Head', chest: 'Chest', hands: 'Hands', legs: 'Legs', feet: 'Feet' };
const ARMOUR = new Set(['head', 'chest', 'hands', 'legs', 'feet']);

export function slotOf(item) {
  if (!item) return null;
  if (item.isShield || item.type === 'shield') return 'offhand';
  if (item.type === 'weapon') return item.subtype === 'orb' ? 'offhand' : 'weapon';
  const s = item.slot || item.subtype;
  return GEAR_SLOTS.includes(s) ? s : null;
}
const levelOf = it => it?.levelReq || it?.ilvl || it?.level || 1;

/** What one piece adds. Armour: its Oathwild armour value / 3 to the hero's armour, +3 health per item level. Weapons:
 *  +1.5 % power per item level (+ a little for magic / rare). Rings and the like are not worn here (they sell). */
export function itemBonus(it) {
  const s = slotOf(it); if (!s) return { armor: 0, power: 0, hp: 0 };
  const lvl = it.ilvl || it.level || 1, rare = { magic: 1.1, rare: 1.25, set: 1.35, legendary: 1.5, unique: 1.5 }[it.rarity] || 1;
  if (s === 'weapon') return { armor: 0, power: Math.round(lvl * 1.5 * rare * 10) / 1000, hp: 0 };      // a share: 0.045 = +4.5 %
  return { armor: Math.round((it.armor || 2) / 3 * rare), power: 0, hp: Math.round(lvl * 3 * rare) };
}
export function gearBonus(c) {
  const out = { armor: 0, power: 0, hp: 0 };
  for (const it of Object.values(c.hero?.gear || {})) { if (!it) continue; const b = itemBonus(it); out.armor += b.armor; out.power += b.power; out.hp += b.hp; }
  return out;
}

/** The captain's level (company.js heroLevelFor) against the piece's level. */
export function canWear(c, it, T, level = null) {
  if (!slotOf(it)) return 'This does not go anywhere a captain wears it. Sell it in a town.';
  const lvl = level ?? heroLevel(c, T);
  if (levelOf(it) > lvl + 2) return `Needs level ${levelOf(it) - 2} (you are level ${lvl}).`;
  return null;
}
function heroLevel(c, T) { let xp = c.hero.xp, lvl = 1, need = T.heroXpPerLevel; while (xp >= need && lvl < 50) { xp -= need; lvl++; need = T.heroXpPerLevel * lvl; } return lvl; }

export function equipSpoil(c, id, T) {
  const i = c.spoils.findIndex(s => s.id === id);
  if (i < 0) return { ok: false, why: 'That piece is not in your spoils.' };
  const it = c.spoils[i], slot = slotOf(it), why = canWear(c, it, T);
  if (why) return { ok: false, why };
  c.hero.gear ||= {};
  c.spoils.splice(i, 1);
  const off = c.hero.gear[slot] || null;
  if (off) c.spoils.push(off);
  c.hero.gear[slot] = it;
  return { ok: true, slot, off };
}
export function unequipSlot(c, slot) {
  const it = c.hero.gear?.[slot]; if (!it) return { ok: false };
  delete c.hero.gear[slot]; c.spoils.push(it);
  return { ok: true, item: it };
}

/** Tabard ids for the worn ARMOUR (Oathwild's own look mapping); [] when nothing is worn. */
export function tabardGear(rules, c) {
  const g = c.hero?.gear || {};
  const armour = {}; for (const [s, it] of Object.entries(g)) if (ARMOUR.has(s) && it) armour[s] = it;
  if (g.offhand?.isShield) armour.offhand = g.offhand;
  if (!Object.keys(armour).length) return [];
  // tabardItems always adds a shirt / trousers / shoes underneath an empty slot: only keep what the worn pieces gave
  const worn = tabardItems(rules, { gear: armour }), bare = tabardItems(rules, { gear: {} });
  return worn.filter(id => !bare.includes(id));
}
