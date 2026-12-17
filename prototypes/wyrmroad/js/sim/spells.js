// One spell per hero (round 3, owner 2026-12-16: "Remove the spell system and change it so each class gets one spell").
// The class's spell (classes.json `spell`) charges instead of costing mana and grows with level (classes.json
// spellRanks: levels 4 / 8 / 13 / 17 each change it). Pure: the sim, the HUD, the creator and the tests read it.
//
//   spellIdOf(CLASSES, hero)            → the spell id this hero casts
//   rankedSpell(CLASSES, id, level)     → the spell's numbers at this level (ranks applied, `power` = × damage)
//   spellRanksOf(CLASSES, id, level)    → [{ level, grow, got }] every rank with whether it is reached
//   spellGrowth(CLASSES, id, from, to)  → the `grow` lines first reached going from level `from` to `to`

export function spellIdOf(CLASSES, h) {
  const C = CLASSES.classes[h?.cls];
  return C?.spell || null;
}

const clone = o => JSON.parse(JSON.stringify(o));
function at(obj, path, make = false) {
  const keys = path.split('.'), last = keys.pop();
  let o = obj;
  for (const k of keys) { if (o[k] == null) { if (!make) return [null, last]; o[k] = {}; } o = o[k]; }
  return [o, last];
}

/** The spell at this level: its base numbers with every rank reached applied (a fresh copy). */
export function rankedSpell(CLASSES, id, level = 1) {
  const S = CLASSES.spells[id]; if (!S) return null;
  const out = clone(S); out.power = 1;
  for (const r of CLASSES.spellRanks?.[id] || []) {
    if (r.level > level) continue;
    for (const [p, v] of Object.entries(r.set || {})) { const [o, k] = at(out, p, true); o[k] = clone(v); }
    for (const [p, v] of Object.entries(r.mul || {})) { const [o, k] = at(out, p); if (o && typeof o[k] === 'number') o[k] = Math.round(o[k] * v * 1000) / 1000; }
    if (r.power) out.power *= r.power;
  }
  return out;
}

export const spellRanksOf = (CLASSES, id, level = 1) => (CLASSES.spellRanks?.[id] || []).map(r => ({ level: r.level, grow: r.grow, got: r.level <= level }));

export const spellGrowth = (CLASSES, id, from, to) => (CLASSES.spellRanks?.[id] || []).filter(r => r.level > from && r.level <= to).map(r => r.grow);
