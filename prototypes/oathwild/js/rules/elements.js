// Oathwild — elemental weaknesses and resistances of monsters (owner report #201, 2026-12-01: "Holy damage should have
// 50% increased damage against undead. Enemies should have similar elemental vulnerabilities (or strengths) while never
// being completely immune unless temporary or by buff"; report #235: "Water elemental should resist ice damage and extra
// fire"). Pure; the ONE reader of data/combat.json `elements`.
//
//   elementTable(rules, defId, family?)    { element: multiplier } for that monster (family row, then its own row)
//   elementK(rules, monster, element)       the multiplier one blow of `element` gets on `monster` (1 = plain), always
//                                           within [min, max] — never 0: nothing is immune
//   elementLines(rules, defId)              chips for the target frame: [{ id, name, text }] ("Weak to holy", "Resists ice")
import { monsterDef } from './combat.js';

const E = rules => rules.data.combat.elements || {};
const NAME = { physical: 'weapons', fire: 'fire', ice: 'ice', lightning: 'lightning', holy: 'holy', shadow: 'shadow', arcane: 'arcane', nature: 'nature', poison: 'poison' };
const cache = new WeakMap();

function familyOf(rules, defId) {
  try { return monsterDef(rules, defId)?.family || null; } catch { return null; }
}

/** Every element's multiplier for one monster kind: its family's row, then its own row on top (own wins). */
export function elementTable(rules, defId, family = null) {
  let byRules = cache.get(rules);
  if (!byRules) cache.set(rules, (byRules = new Map()));
  const key = `${defId}|${family || ''}`;
  if (byRules.has(key)) return byRules.get(key);
  const D = E(rules), fam = family || familyOf(rules, defId);
  const out = { ...(D.byFamily?.[fam] || {}), ...(D.byMonster?.[defId] || {}) };
  for (const k of Object.keys(out)) if (k.startsWith('_')) delete out[k];
  byRules.set(key, out);
  return out;
}

/** The multiplier a blow of `element` gets on monster `m` (a world unit or { defId, family }). */
export function elementK(rules, m, element = 'physical') {
  if (!m || m.kind === 'player') return 1;
  const D = E(rules);
  const k = elementTable(rules, m.defId || m.id, m.family || null)[element || 'physical'];
  if (k == null) return 1;
  return Math.max(D.min ?? 0.5, Math.min(D.max ?? 2, k));
}

const pct = k => Math.round(Math.abs(k - 1) * 100);

/** The target frame's chips: one for its weaknesses, one for its resistances (each with the numbers in its tip). */
export function elementLines(rules, defId) {
  if (!defId) return [];
  const t = elementTable(rules, defId);
  const D = E(rules), clampK = k => Math.max(D.min ?? 0.5, Math.min(D.max ?? 2, k));
  const weak = Object.entries(t).filter(([, k]) => clampK(k) > 1).sort((a, b) => b[1] - a[1]);
  const strong = Object.entries(t).filter(([, k]) => clampK(k) < 1).sort((a, b) => a[1] - b[1]);
  const out = [];
  const list = rows => rows.map(([el, k]) => `${NAME[el] || el} ${k > 1 ? '+' : '−'}${pct(clampK(k))}%`).join(', ');
  if (weak.length) out.push({ id: 'weak', name: `Weak to ${weak.map(([el]) => NAME[el] || el).join(', ')}`, text: `Takes more damage from ${list(weak)}.` });
  if (strong.length) out.push({ id: 'resist', name: `Resists ${strong.map(([el]) => NAME[el] || el).join(', ')}`, text: `Takes less damage from ${list(strong)} — never none: nothing is immune.` });
  return out;
}
