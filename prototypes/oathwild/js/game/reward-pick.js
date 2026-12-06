// Choose-your-reward rows (owner #216, 2026-12-01: "For these quests you pick a reward, just like classic MMOs"). Pure: the talk
// window draws one card per choice from this — the very item the quest will make (js/world/quests.js designed(), with
// a fixed roll so the card is steady), its kind and slot, its stats, who it is made for, and whether YOU can wear it.
//
//   pickRows(rules, char, quest) → [{ i, item, name, kind, stats: ['+3 Strength', …], for, wear: { ok, why } }]
import { designed } from '../world/quests.js';
import { canWear } from '../rules/proficiency.js';
import { makeRng } from '../rules/farhold.js';

const TIER = { cloth: 'Cloth', light: 'Leather', medium: 'Mail', heavy: 'Plate' };
const SLOT = { head: 'head', chest: 'chest', legs: 'legs', hands: 'hands', feet: 'feet', offhand: 'off hand', ring: 'ring', necklace: 'neck' };
const STAT = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma', hp: 'Health', mp: 'Mana', armor: 'Armour' };

export function pickRows(rules, char, quest) {
  const I = rules.data.items;
  return (quest?.rewards?.pick || []).map((p, i) => {
    const base = I.armorBases[p.base] || I.weaponBases[p.base] || null;
    let item = null;
    try { item = p.stats ? designed(rules, p, quest, makeRng(7 + i)) : null; } catch { item = null; }
    const b = item ? (I.armorBases[item.baseKey] || I.weaponBases[item.baseKey] || base) : base;
    const kind = !b ? '' : b.type === 'weapon' ? `${b.twoHanded ? 'Two-handed' : 'One-handed'} ${String(b.name || p.base).toLowerCase()}`
      : b.slot === 'ring' || b.slot === 'necklace' ? (b.slot === 'ring' ? 'Ring' : 'Amulet')
      : b.slot === 'offhand' ? `${b.name || 'Off hand'} · off hand` : `${TIER[b.tier] || ''} · ${SLOT[b.slot] || b.slot}`.trim();
    const stats = (p.stats || []).reduce((m, [k, v]) => { m.set(k, (m.get(k) || 0) + v); return m; }, new Map());
    const wear = item && char ? canWear(rules, char, item) : { ok: true, why: null };
    return {
      i, item, name: p.name || p.label, label: p.label, kind, for: p.for || '',
      stats: [...stats].map(([k, v]) => `+${v} ${STAT[k] || k}`),
      rarity: p.rarity || 'magic',
      // the requirement line without its glossary markup ([[prof:dagger|Daggers]] → Daggers) or tags
      wear: { ok: !!wear.ok, why: wear.ok ? null : String(wear.lines?.[0] || wear.why || '').replace(/\[\[[^|\]]*\|([^\]]+)\]\]/g, '$1').replace(/<[^>]+>/g, '') },
    };
  });
}
