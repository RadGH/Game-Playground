// The DRIFT PROBE: every number Oathwild borrows from Farhold / Emberveil / Thousandvale, read live.
// tests/rules/drift.test.mjs compares it with tests/rules/drift-pins.json; tools/pin-drift.mjs re-pins
// after a human has read the change in the other game and decided Oathwild should follow it.
import {
  STATUS_POWER_SHARE, cooldownPower, OFFHAND_DAMAGE, TICK_EVERY, THREAT, swingTiming, strikeAt, hashStr, makeRng,
  WAND_BEHAVIOURS, STAFF_SPELLS,
} from '../../js/rules/farhold.js';

const stable = o => JSON.stringify(o, Object.keys(o || {}).sort());
const deep = o => JSON.stringify(sortDeep(o));
function sortDeep(o) { if (Array.isArray(o)) return o.map(sortDeep); if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).sort().map(k => [k, sortDeep(o[k])])); return o; }
const h = o => hashStr(deep(o)).toString(16);

export function probe(rules) {
  const d = rules.data;
  const out = {};
  out.constants = {
    STATUS_POWER_SHARE, OFFHAND_DAMAGE, TICK_EVERY, THREAT: { ...THREAT },
    cooldownPower: [2.5, 4, 8, 12, 16, 30].map(c => +cooldownPower(c).toFixed(4)),
  };
  const P = d.balance.player, E = d.balance.enemies;
  out.player = Object.fromEntries(['baseHp', 'baseMp', 'critChance', 'critDamage', 'hpRegen', 'attackEvery', 'moveSpeed', 'damagePerLevel', 'unarmed'].map(k => [k, P[k]]));
  out.enemies = Object.fromEntries(['perLevel', 'dmgPerLevel', 'xpPerLevel', 'hp', 'dmg', 'xp', 'gold'].map(k => [k, E[k]]));
  out.ranks = Object.fromEntries(['normal', 'champion', 'rare'].map(k => [k, h(d.balance.ranks[k])]));
  // the reused spell rows, raw as the other game has them (minus their talent trees and card text)
  out.spells = {};
  for (const c of Object.values(rules.spells)) {
    if (c.source === 'oathwild') continue;
    const [game, srcId] = c.source.split(':');
    const raw = game === 'farhold' ? d.skills.skills[srcId] : (d.tvSkills.add?.[srcId] || d.tvClasses.skills?.[srcId]);
    const { talents, desc, forms, ...rest } = raw || {};
    out.spells[c.source] = raw ? h(rest) : 'missing';
  }
  // every status a spell or a monster can apply
  const used = new Set(['barrier', 'stagger', 'form', 'mounted']);
  for (const c of Object.values(rules.spells)) {
    const b = c.base;
    for (const s of [b.status, ...(b.statuses || []).map(x => (typeof x === 'string' ? x : x.id)), b.stack?.status, b.place?.debuff?.id, b.place?.buff?.id, b.form?.basic?.status, ...(b.buffs || []).map(x => x.id)]) if (s) used.add(s);
  }
  out.statuses = Object.fromEntries([...used].sort().filter(id => d.skills.statuses[id]).map(id => [id, h(d.skills.statuses[id])]));
  // Farhold monster and pet rows Oathwild's monsters stand on
  out.monsters = {};
  const rows = [...d.enemies.enemies, ...d.enemies.pets];
  for (const m of [...Object.values(d.monsters.monsters), ...Object.values(d.monsters.companions)]) {
    if (!m.base) continue;
    const r = rows.find(x => x.id === m.base);
    out.monsters[m.base] = r ? h(Object.fromEntries(['hp', 'dmg', 'armor', 'speed', 'reach', 'attackEvery', 'xp', 'gold', 'ranged', 'aggroRange', 'family', 'kind', 'onHit'].map(k => [k, r[k] ?? null]))) : 'missing';
  }
  // Emberveil item bases Oathwild drops or hands out
  const bases = new Set([...Object.values(d.lootTables.kinds).filter(Array.isArray).flat()]);
  for (const c of Object.values(d.classes.classes)) for (const b of c.starter || []) bases.add(b);
  for (const b of Object.keys(d.armourSets?.bases || {})) bases.delete(b);   // Oathwild's own named sets (data/armour-sets.json), not borrowed
  out.bases = {};
  for (const b of [...bases].sort()) {
    const r = d.items.weaponBases[b] || d.items.armorBases[b];
    out.bases[b] = r ? h(Object.fromEntries(['dmg', 'armor', 'speed', 'twoHanded', 'subtype', 'weaponCategory', 'tier', 'slot', 'statScaling', 'ranged', 'blockChance', 'blockPower', 'barrier'].map(k => [k, r[k] ?? null]))) : 'missing';
  }
  // the caster styles (Thousandvale's caster-forms.json, Farhold's wand behaviours and staff spells): js/rules/casters.js
  out.casters = { forms: h(d.casterForms), wandBehaviours: h(WAND_BEHAVIOURS), staffSpells: h(STAFF_SPELLS) };
  // weapon timing and one seeded strike, as behaviour
  const sword = d.items.weaponBases.longsword;
  const st = swingTiming({ ...sword, type: 'weapon', baseKey: 'longsword' }, 0, 1);
  const sa = strikeAt({ ...sword, type: 'weapon', baseKey: 'longsword' }, 0);
  out.weapon = { every: +st.every.toFixed(4), strike: sa.key, damage: sa.damage, reach: +sa.reach.toFixed(3) };
  const atk = { name: 'a', level: 5, equipment: {}, derived: { damage: [20, 30], critChance: 0, critDamage: 50, spellPower: 0 }, statuses: {} };
  const def = rules.rpg.makeEnemy({ id: 'x', name: 'X', hp: 500, dmg: [5, 8], armor: 12 }, 5, makeRng(3));
  const res = rules.rpg.strike(atk, def, makeRng(9), { multiplier: 1.5, element: 'fire' });
  out.strike = { amount: res.amount, hp: def.maxHp, armor: def.armor };
  return out;
}
export { stable };
