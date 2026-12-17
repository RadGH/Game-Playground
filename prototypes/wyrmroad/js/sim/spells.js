// One spell per hero (round 3, owner 2026-12-16: "Remove the spell system and change it so each class gets one spell").
// The class's spell (classes.json `spell`) charges instead of costing mana and grows with level (classes.json
// spellRanks: levels 4 / 8 / 13 / 17 each change it). Pure: the sim, the HUD, the creator and the tests read it.
//
//   spellIdOf(CLASSES, hero, ITEMS?)    → the spell id this hero casts (with ITEMS: a trinket that replaces it counts)
//   heroSpell(CLASSES, stats, level)    → the spell this hero casts at this level: ranks + the trinket's change (stats =
//                                         heroStats(): spellId, spellMod — the ONE place a spell's numbers come from)
//   applyMod(S, mod)                    → a trinket's change on a spell (R3: Wide Bell, Quickwick, Ember Bead …)
//   modText(mod) / modShort(mod)        → what a change does, in words (cards, the bag's Spell slot)
//   rankedSpell(CLASSES, id, level)     → the spell's numbers at this level (ranks applied, `power` = × damage)
//   spellRanksOf(CLASSES, id, level)    → [{ level, grow, got }] every rank with whether it is reached
//   spellGrowth(CLASSES, id, from, to)  → the `grow` lines first reached going from level `from` to `to`

import { heroStats } from './items.js';

export function spellIdOf(CLASSES, h, ITEMS = null) {
  const C = CLASSES.classes[h?.cls];
  if (ITEMS && C) return heroStats(CLASSES, ITEMS, { cls: h.cls, level: h.level || 1, gear: h.gear || {} }).spellId;
  return C?.spell || null;
}
/** The spell a hero casts at this level: the class's spell (or the trinket's) with its ranks, then the trinket's change. */
export const heroSpell = (CLASSES, stats, level = 1) => chargeBoon(rankedSpell(CLASSES, stats.spellId, level, stats.spellMod), stats);
/** R7: a choice that makes the spell charge faster or slower (heroStats chargeK). */
export function chargeBoon(S, stats) { if (S && stats?.chargeK && stats.chargeK !== 1) S.charge = Math.round(S.charge * stats.chargeK * 100) / 100; return S; }

// every size a spell has (a radius, a reach, a step's length, a fan's spread) — Wide Bell grows them all
const SIZES = ['aoe.r', 'aoe.downR', 'aoe.after.r', 'aoe.leave.r', 'shot.burst', 'shot.downR', 'shot.leave.r', 'shot.split.r', 'shot.split.gap',
  'channel.r', 'heal.r', 'zone.r', 'buff.r', 'finish.r', 'fan.spread', 'step.dist', 'step.echo.r', 'reach', 'depth'];
/** A trinket's change on a spell (a fresh copy from rankedSpell): sizes, damage (power), healing, charge time; the
 *  rest (burning, slowing, mending, the echo) is carried as `mod` and done by the sim as the spell lands. */
export function applyMod(S, mod) {
  if (!S || !mod) return S;
  S.mod = mod;
  if (mod.size) for (const p of SIZES) { const [o, k] = at(S, p); if (o && typeof o[k] === 'number') o[k] = Math.round(o[k] * mod.size * 1000) / 1000; }
  if (mod.power) S.power = (S.power || 1) * mod.power;
  if (mod.heal) S.healK = (S.healK || 1) * mod.heal;
  if (mod.charge) S.charge = Math.round(S.charge * mod.charge * 100) / 100;
  return S;
}
/** What a trinket's change does, in a card's line 2 ("Spell: +35% size, −15% damage") and in full. */
export function modShort(mod) {
  const p = v => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
  switch (mod?.id) {
    case 'wide': return `Spell: ${p(mod.size - 1)} size, ${p(mod.power - 1)} damage`;
    case 'quick': return `Spell: charges ${p(1 / mod.charge - 1).slice(1)} faster, ${p(mod.power - 1)} damage`;
    case 'ember': return `Spell: sets enemies burning ${mod.burn} s`;
    case 'frostbite': return `Spell: slows enemies ${Math.round(mod.slow * 100)}% for ${mod.slowTime} s`;
    case 'echo': return `Spell: casts again ${mod.delay} s later at ${Math.round(mod.echo * 100)}%`;
    case 'mend': return `Spell: heals you ${Math.round(mod.mend * 100)}% per enemy hit`;
    default: return 'Spell: changed';
  }
}
export function modText(mod) {
  const pc = v => `${Math.round(v * 100)}%`;
  switch (mod?.id) {
    case 'wide': return `Your spell is ${pc(mod.size - 1)} bigger (every circle, reach and step) and deals ${pc(1 - mod.power)} less damage.`;
    case 'quick': return `Your spell charges ${pc(1 / mod.charge - 1)} faster and deals ${pc(1 - mod.power)} less damage and healing.`;
    case 'ember': return `Every enemy your spell hits burns for ${mod.burn} s (${Math.round(mod.burn * 2)} burns, each ${pc(mod.burnK)} of your spell power).`;
    case 'frostbite': return `Every enemy your spell hits is slowed ${pc(mod.slow)} for ${mod.slowTime} s.`;
    case 'echo': return `Your spell goes off a second time ${mod.delay} s later, where you cast it, at ${pc(mod.echo)} strength (a spin rings out once more; a shield or a holy circle lasts half as long again).`;
    case 'mend': return `Each enemy your spell hits heals you ${pc(mod.mend)} of your health, up to ${mod.most} a cast.`;
    default: return '';
  }
}

const clone = o => JSON.parse(JSON.stringify(o));
function at(obj, path, make = false) {
  const keys = path.split('.'), last = keys.pop();
  let o = obj;
  for (const k of keys) { if (o[k] == null) { if (!make) return [null, last]; o[k] = {}; } o = o[k]; }
  return [o, last];
}

/** The spell at this level: its base numbers with every rank reached applied (a fresh copy). */
export function rankedSpell(CLASSES, id, level = 1, mod = null) {
  const S = CLASSES.spells[id]; if (!S) return null;
  const out = clone(S); out.power = 1;
  for (const r of CLASSES.spellRanks?.[id] || []) {
    if (r.level > level) continue;
    for (const [p, v] of Object.entries(r.set || {})) { const [o, k] = at(out, p, true); o[k] = clone(v); }
    for (const [p, v] of Object.entries(r.mul || {})) { const [o, k] = at(out, p); if (o && typeof o[k] === 'number') o[k] = Math.round(o[k] * v * 1000) / 1000; }
    if (r.power) out.power *= r.power;
  }
  return mod ? applyMod(out, mod) : out;
}

export const spellRanksOf = (CLASSES, id, level = 1) => (CLASSES.spellRanks?.[id] || []).map(r => ({ level: r.level, grow: r.grow, got: r.level <= level }));

export const spellGrowth = (CLASSES, id, from, to) => (CLASSES.spellRanks?.[id] || []).filter(r => r.level > from && r.level <= to).map(r => r.grow);
