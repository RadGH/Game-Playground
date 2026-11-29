// Oathwild — uniques and sets (owner 2026-11-29, D7: "How can we get more interesting loot?"). Pure. The ONE reader of
// data/uniques.json. Each one is a fixed item with a power that changes how you fight (js/rules/item-powers.js runs them).
//
//   makeUnique(rules, id, { rng })        a unique or a set piece (ids from `uniques` or `setItems`), or null
//   uniqueDrop(rules, tableId, level, rng) a share's chance at one (elites, bosses, boss chests), or null
//   uniqueIds(rules)                      every unique and set-piece id
//   setCounts(rules, char)                { setId: pieces worn } (cond_extraSetPiece / cond_setThresholdReduce count too)
//   setBonuses(rules, char)               [{ set, name, pieces, mods, power, source }] that are switched on
//   activePowers(rules, char)             [{ ...power, from }] every power worn (uniques + set bonuses), unbroken gear only
//   powerLine(rules, power)               the card's sentence for a power, with its numbers
//   uniqueLines(rules, char, item, modLine) the power + set part of the card ("Ravenmoor Stalker set: 2 of 3 worn" …)

import { fmt } from './farhold.js';
import { makeAffix, wornGear } from './item-affixes.js';
import { empower } from './gear-power.js';
import { finishCaster } from './casters.js';

const U = rules => rules.data.uniques;
const pct = v => fmt(Math.round(v * 100));
const nth = n => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

export const uniqueIds = rules => [...Object.keys(U(rules).uniques), ...Object.keys(U(rules).setItems)];
const defOf = (rules, id) => U(rules).uniques[id] || U(rules).setItems[id] || null;

/** One fixed affix from data: [stat, value] or [stat, low, high]. Farhold stats keep Farhold's row shape. */
function fixedAffix(rules, [stat, a, b]) {
  if (rules.data.affixes.rows.some(r => r.stat === stat)) return b != null ? makeAffix(rules, stat, 0, { lo: a, hi: b }) : makeAffix(rules, stat, a);
  return { id: `u:${stat}`, name: stat, stat, value: a, fixed: true };
}

export function makeUnique(rules, id, { rng } = {}) {
  rng = rng || rules.rng;
  const def = defOf(rules, id);
  if (!def) return null;
  const it = rules.rpg.loot.generate(def.base, 'legendary', 'high', { rng, ilvl: def.level, level: def.level, raw: true });
  if (!it) return null;
  it.id = `u${Math.floor(rng() * 1e9).toString(36)}`;
  it.affixes = [...(it.affixes || []).filter(a => a.baseIntrinsic || a.stat === 'castElement'), ...def.affixes.map(x => fixedAffix(rules, x))];
  it.name = def.name;
  it.uniqueId = id;
  if (def.set) { it.setId = def.set; it.setName = U(rules).sets[def.set].name; it.rarity = 'set'; }
  else { it.isUnique = true; it.rarity = 'unique'; }
  // gear power again, now as a unique / set piece (its enhanced range), keeping its fixed name
  delete it.power;
  empower(rules, it);
  return finishCaster(rules, it);
}

/** A loot table's chance at one unique or set piece near `level` (data drops). */
export function uniqueDrop(rules, tableId, level, rng) {
  const d = U(rules).drops;
  const chance = d.chance[tableId] || 0;
  if (!(chance > 0) || !(rng() < chance)) return null;
  const ids = uniqueIds(rules).filter(id => { const l = defOf(rules, id).level; return l <= level + d.above && l >= level - d.below; });
  if (!ids.length) return null;
  // nearer levels are likelier
  const w = ids.map(id => 1 / (1 + Math.abs(defOf(rules, id).level - level)));
  let x = rng() * w.reduce((s, v) => s + v, 0);
  for (let i = 0; i < ids.length; i++) { x -= w[i]; if (x <= 0) return makeUnique(rules, ids[i], { rng }); }
  return makeUnique(rules, ids[ids.length - 1], { rng });
}

// ---------------------------------------------------------------- sets

export function setCounts(rules, char) {
  const n = {};
  let extra = 0, early = 0;
  for (const it of Object.values(wornGear(rules, char))) {
    if (it.setId) n[it.setId] = (n[it.setId] || 0) + 1;
    for (const a of it.affixes || []) {
      if (a.stat === 'cond_extraSetPiece') extra += 1;                    // "counts as 2 pieces of every set you are wearing"
      if (a.stat === 'cond_setThresholdReduce') early += 1;               // "every set bonus comes on 1 piece early"
    }
  }
  if (extra) for (const k of Object.keys(n)) n[k] += extra;
  return { counts: n, early, extra };
}

export function setBonuses(rules, char) {
  const { counts, early } = setCounts(rules, char);
  const out = [];
  for (const [set, have] of Object.entries(counts)) {
    const def = U(rules).sets[set];
    if (!def) continue;
    for (const [need, b] of Object.entries(def.bonuses)) {
      if (have + early < Number(need)) continue;
      out.push({ set, name: def.name, pieces: Number(need), mods: b.mods || {}, power: b.power || null, source: `${def.name} (${need} pieces)` });
    }
  }
  return out;
}

/** Every power the worn, unbroken gear grants: uniques' own and switched-on set bonuses. */
export function activePowers(rules, char) {
  const out = [];
  for (const it of Object.values(wornGear(rules, char))) {
    const def = it.uniqueId && U(rules).uniques[it.uniqueId];
    if (def?.power) out.push({ ...def.power, from: def.name });
  }
  for (const b of setBonuses(rules, char)) if (b.power) out.push({ ...b.power, from: b.source });
  return out;
}

// ---------------------------------------------------------------- card text

const EL = { fire: 'fire', ice: 'frost', lightning: 'lightning', holy: 'holy', nature: 'nature', physical: 'weapon', shadow: 'shadow', poison: 'poison', arcane: 'arcane' };
const POWER_TEXT = {
  chainEvery: p => `Every ${nth(p.every)} ${p.on === 'any' ? 'hit, weapon or spell,' : 'weapon hit'} leaps to ${fmt(p.targets)} more foes within ${fmt(p.range)} m for ${pct(p.share)}% of the hit as ${EL[p.element] || p.element} damage`,
  spellPatch: p => p.text.replace('{pct}', pct(p.mult ?? 1)).replace('{n}', fmt(Object.values(p.add || {})[0] ?? 0)),
  spellTrail: p => p.text,
  killBurst: p => `Foes you kill explode for ${pct(p.share)}% of their health as ${EL[p.element]} damage to everything within ${fmt(p.radius)} m`,
  critNova: p => `Critical hits burst with frost: ${pct(p.share)}% of the hit as frost damage to foes within ${fmt(p.radius)} m, and they move ${pct(p.slow)}% slower for ${fmt(p.seconds)} seconds`,
  spellEcho: p => `Damaging spells have a ${fmt(p.chance)}% chance to cast again ${fmt(p.delay, { decimals: 1 })} seconds later at ${pct(p.share)}% damage, for free`,
  blockBlast: p => [p.share ? `Every block releases holy light: ${pct(p.share)}% of your maximum health as holy damage to foes within ${fmt(p.radius)} m` : null,
    p.heal ? `Every block heals you for ${pct(p.heal)}% of your maximum health` : null].filter(Boolean).join('. '),
  lastStand: p => `Falling below ${pct(p.below)}% health gives you a barrier of ${pct(p.share)}% of your maximum health (once every ${fmt(p.cooldown)} seconds)`,
  killCooldown: p => `Every kill takes ${fmt(p.seconds)} second${p.seconds === 1 ? '' : 's'} off all your spell cooldowns`,
  frenzy: p => `Every kill gives +${fmt(p.haste)}% attack speed for ${fmt(p.seconds)} seconds, up to ${fmt(p.stacks)} times`,
  healShield: p => `Your heals also give the one you heal a barrier worth ${pct(p.share)}% of the heal`,
  poisonSpread: p => `A poisoned foe that dies passes its poison to every foe within ${fmt(p.radius)} m`,
  thornBurst: p => `When you are hit, a ${fmt(p.chance)}% chance to burst with thorns: ${pct(p.share)}% of the blow as nature damage to every foe within ${fmt(p.radius)} m`,
};
export const POWER_KINDS = Object.freeze(Object.keys(POWER_TEXT));
export const powerLine = (rules, p) => (POWER_TEXT[p?.kind] ? POWER_TEXT[p.kind](p) : '');

/** A unique's or a set piece's own card lines (the power; the set and its bonuses with what is on). `modLine(key, v)`
 *  = describe.js modLine (passed in: describe.js imports this file). */
export function uniqueLines(rules, char, item, modLine = (k, v) => `${k} ${v}`) {
  const out = [];
  const def = item?.uniqueId && defOf(rules, item.uniqueId);
  if (!def) return out;
  if (def.power) out.push(`Power: ${powerLine(rules, def.power)}.`);
  if (item.setId) {
    const set = U(rules).sets[item.setId];
    const pieces = Object.values(U(rules).setItems).filter(s => s.set === item.setId);
    const { counts, early } = setCounts(rules, char);
    const worn = counts[item.setId] || 0;
    out.push(`${set.name} set (${pieces.map(p => p.name).join(', ')}): you wear ${fmt(worn)} of ${fmt(pieces.length)}.`);
    for (const [need, b] of Object.entries(set.bonuses)) {
      const on = worn + early >= Number(need);
      const parts = [...Object.entries(b.mods || {}).map(([k, v]) => modLine(k, v)), b.power ? powerLine(rules, b.power) : null].filter(Boolean);
      out.push(`${on ? '✓' : '·'} ${need} pieces: ${parts.join('; ')}.`);
    }
  }
  return out;
}
