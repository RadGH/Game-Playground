// Oathwild — its OWN item affixes (owner 2026-11-29, D6: "loot that rolls % damage and # damage and all combinations,
// like Emberveil and Farhold"). Pure. The ONE reader of data/affixes.json.
//
// They roll on top of the Farhold affixes an item already has (loot.js rollItem), carry `oathwild: true` so Farhold's
// sheet maths never sees them (sheet.js farholdGear), and are read by Oathwild itself: the sheet (enhanced damage,
// added physical damage, attack / cast speed, ranks) and the world sim (js/rules/item-powers.js: added elemental
// damage, crushing blow, open wounds, life / mana on hit, knockback, slow).
//
//   OWN_STATS                                    every stat this file can roll
//   gearClass(item)                              'melee' | 'ranged' | 'caster' | the armour slot ('gloves', 'ring', …)
//   rollOwnAffixes(rules, item, rarity, rng)     adds 0-4 rows to item.affixes (weapons more), trims a weapon's Farhold
//                                                rows to data `farholdKeep`, drops retired Farhold stats, renames it
//   makeAffix(rules, stat, value, { lo, hi, cls }) one row with fixed numbers (uniques and sets)
//   ownLine(rules, a)                            the card's line: "+38% enhanced damage", "Adds 3-7 fire damage"
//   wornGear(rules, char)                        the worn, unbroken pieces { slot: item }
//   ownTotals(rules, char)                       the summed bag the sheet and the sim read (zeros when nothing rolls)
//   weaponTrait(rules, weapon)                   what that weapon KIND does by itself (dagger fast + crit, mace stuns…)
//   bonusRanks(rules, char, cls)                 "+1 rank to Warrior spells" from worn gear
//   isRetired(rules, a)                          a Farhold stat Oathwild cannot honour (no line on the card, never rolls)

import { fmt, fmtSign } from './farhold.js';
import { isBroken } from './inventory.js';

const A = rules => rules.data.affixes;
const ROW_BY_STAT = new WeakMap();
function rowsByStat(rules) {
  let m = ROW_BY_STAT.get(A(rules));
  if (!m) { m = new Map(A(rules).rows.map(r => [r.stat, r])); ROW_BY_STAT.set(A(rules), m); }
  return m;
}

export const OWN_STATS = Object.freeze(['enhancedDamage', 'enhancedSpell', 'addPhys', 'addFire', 'addCold', 'addLightning', 'addPoison',
  'ignoreArmour', 'castSpeed', 'attackSpeed', 'lifeOnHit', 'manaOnHit', 'crushingBlow', 'openWounds', 'knockback', 'slowOnHit', 'classSkills', 'castMove']);
const RANGE_STATS = new Set(['addPhys', 'addFire', 'addCold', 'addLightning']);
const SLOT_CLASS = { head: 'helm', chest: 'chest', legs: 'legs', hands: 'gloves', feet: 'boots', ring: 'ring', ring2: 'ring', necklace: 'necklace' };

/** What kind of piece this is, for the `on` lists in data/affixes.json. */
export function gearClass(item) {
  if (!item) return null;
  if (item.type === 'weapon') {
    if (item.weaponCategory === 'magic') return 'caster';
    if (item.ranged) return 'ranged';
    return 'melee';
  }
  if (item.isShield || item.isMagicShield) return 'shield';
  return SLOT_CLASS[item.slot] || item.slot || null;
}
const fits = (row, item) => {
  const c = gearClass(item);
  return row.on.includes(c) || (item.type === 'weapon' && row.on.includes('weapon'));
};

export const isRetired = (rules, a) => !!a && A(rules).retired.stats.includes(a.stat);

const lerp = (a, b, k) => a + (b - a) * k;
const levelK = ilvl => Math.max(0, (Math.max(1, ilvl || 1) - 1) / 9);
/** The [low, high] a stat can land in at this item level. */
function rangeAt(pair1, pair10, ilvl) { const k = levelK(ilvl); return [lerp(pair1[0], pair10[0], k), lerp(pair1[1], pair10[1], k)]; }
const pickIn = ([lo, hi], t) => Math.max(1, Math.round(lerp(lo, hi, t)));

function nameFor(row, value, cls, rules) {
  let name = row.names[0][1];
  for (const [at, n] of row.names) if (value >= at) name = n;
  return name.replace('{class}', cls ? rules.data.classes.classes[cls]?.name || cls : '');
}

/** One affix row with fixed numbers (a unique's, a set piece's, or a rolled one). */
export function makeAffix(rules, stat, value, { lo = null, hi = null, cls = null, ilvl = null, name = null } = {}) {
  const row = rowsByStat(rules).get(stat);
  const a = { id: `ow:${row?.id || stat}`, stat, value, oathwild: true, own: true };
  if (RANGE_STATS.has(stat)) { a.lo = lo ?? Math.round(value); a.hi = hi ?? a.lo; a.value = (a.lo + a.hi) / 2; }
  if (cls) a.cls = cls;
  if (ilvl) a.ilvl = ilvl;
  a.name = name || (row ? nameFor(row, a.hi ?? a.value, cls, rules) : stat);
  return a;
}

function rollRow(rules, row, item, rng, tBand) {
  const ilvl = item.ilvl || 1;
  const t = lerp(tBand[0], tBand[1], rng());
  if (row.range) {
    const lo = pickIn(rangeAt(row.lo1, row.lo10, ilvl), t);
    const hi = Math.max(lo + 1, pickIn(rangeAt(row.hi1, row.hi10, ilvl), lerp(tBand[0], tBand[1], rng())));
    return makeAffix(rules, row.stat, 0, { lo, hi, ilvl });
  }
  let cls = null;
  if (row.class) {
    const cf = A(rules).classesFor;
    const list = cf[gearClass(item)] || cf.any;
    cls = list[Math.floor(rng() * list.length)];
  }
  return makeAffix(rules, row.stat, pickIn(rangeAt(row.lv1, row.lv10, ilvl), t), { cls, ilvl });
}

function pickWeighted(rows, rng) {
  const total = rows.reduce((s, r) => s + (r.weight || 1), 0);
  let x = rng() * total;
  for (const r of rows) { x -= r.weight || 1; if (x <= 0) return r; }
  return rows[rows.length - 1];
}

/**
 * Roll Oathwild's own affixes onto a freshly generated item (normal / magic / rare / legendary). A weapon gives up
 * some of its Farhold rows for them (data `farholdKeep`); retired Farhold stats go; the name is rebuilt from the
 * first prefix and first suffix ("Cruel Steel Longsword of Wounding").
 */
export function rollOwnAffixes(rules, item, rarity, rng) {
  if (!item || item.isUnique || item.setId) return item;
  const cfg = A(rules);
  const weapon = item.type === 'weapon';
  // retired Farhold stats never roll
  item.affixes = (item.affixes || []).filter(a => !isRetired(rules, a));
  if (weapon) {
    const keep = cfg.farholdKeep[rarity] ?? 0;
    let kept = 0;
    item.affixes = item.affixes.filter(a => a.baseIntrinsic || a.oathwild || a.stat === 'castElement' || (kept++ < keep));
  }
  const [lo, hi] = cfg.count[weapon ? 'weapon' : 'gear'][rarity] || [0, 0];
  const n = lo + Math.floor(rng() * (hi - lo + 1));
  const band = cfg.t[rarity] || cfg.t.magic;
  const pool = cfg.rows.filter(r => fits(r, item) && (item.ilvl || 1) >= (r.minIlvl || 1));
  const taken = new Set();
  for (let i = 0; i < n && pool.length; i++) {
    const left = pool.filter(r => !taken.has(r.stat));
    if (!left.length) break;
    const row = pickWeighted(left, rng);
    taken.add(row.stat);
    item.affixes.push(rollRow(rules, row, item, rng, band));
  }
  renameItem(rules, item);
  return item;
}

/** "Prefix Base of Suffix" from the item's rows: Oathwild's own first, then Farhold's. */
export function renameItem(rules, item) {
  if (item.isUnique || item.setId) return item;
  const base = item.baseName || item.name;
  const own = (item.affixes || []).filter(a => a.own);
  const farhold = (item.affixes || []).filter(a => !a.own && !a.oathwild && !a.baseIntrinsic && a.name && a.stat !== 'castElement');
  const isSuffix = a => /^of /i.test(a.name);
  const pre = own.find(a => rowsByStat(rules).get(a.stat)?.kind === 'prefix') || farhold.find(a => !isSuffix(a));
  const suf = own.find(a => rowsByStat(rules).get(a.stat)?.kind === 'suffix') || farhold.find(isSuffix);
  // a proficiency enchantment names itself ("… of the Bulwark", loot.js) — keep it when no suffix took its place
  const prof = (item.affixes || []).find(a => a.stat === 'proficiency');
  const profName = prof && / of .*$/.exec(item.name)?.[0]?.trim();
  item.name = [pre?.name, base, suf?.name || profName].filter(Boolean).join(' ');
  return item;
}

// ---------------------------------------------------------------- card lines

const n0 = v => fmt(Math.round(v));
const LINES = {
  enhancedDamage: a => `${fmtSign(Math.round(a.value))}% enhanced damage`,
  enhancedSpell: a => `${fmtSign(Math.round(a.value))}% spell power`,
  addPhys: a => `Adds ${n0(a.lo)}–${n0(a.hi)} damage to weapon hits`,
  addFire: a => `Adds ${n0(a.lo)}–${n0(a.hi)} fire damage to weapon hits`,
  addCold: a => `Adds ${n0(a.lo)}–${n0(a.hi)} frost damage to weapon hits (chills: −25% move speed for 1.5 s)`,
  addLightning: a => `Adds ${n0(a.lo)}–${n0(a.hi)} lightning damage to weapon hits`,
  addPoison: a => `Adds ${n0(a.value)} poison damage over 3 seconds to weapon hits`,
  ignoreArmour: a => `Weapon hits ignore ${n0(a.value)}% of the target's armour`,
  castSpeed: a => `${fmtSign(Math.round(a.value))}% cast speed (faster wand, staff, sceptre and tome attacks)`,
  attackSpeed: a => `${fmtSign(Math.round(a.value))}% attack speed`,
  castMove: a => `Walk while casting or channelling at ${fmtSign(Math.round(a.value))}% of your speed (moving no longer stops a spell)`,
  lifeOnHit: a => `${fmtSign(Math.round(a.value))} health on every weapon hit`,
  manaOnHit: a => `${fmtSign(Math.round(a.value))} mana on every weapon hit`,
  crushingBlow: a => `${n0(a.value)}% chance of a crushing blow (takes a fifth of a monster's health; less on elites and bosses)`,
  openWounds: a => `${n0(a.value)}% chance on hit to open wounds (bleeds 75% of the hit over 4 seconds)`,
  knockback: a => `${n0(a.value)}% chance on hit to knock the target back 2 m`,
  slowOnHit: a => `Weapon hits slow the target by ${n0(a.value)}% for 2 seconds`,
  classSkills: (a, rules) => `+${n0(a.value)} rank to ${rules.data.classes.classes[a.cls]?.name || a.cls} spells (up to their top rank)`,
};
/** The card line for one of Oathwild's own affixes, or null for a stat this file does not own. */
export function ownLine(rules, a) {
  const f = LINES[a?.stat];
  return f ? f(a, rules) : null;
}

// ---------------------------------------------------------------- readers

export function wornGear(rules, char) {
  const out = {};
  for (const [slot, it] of Object.entries(char?.gear || {})) if (it && !isBroken(rules, it)) out[slot] = it;
  return out;
}

/** The summed numbers of every own affix on worn, unbroken gear. `main` / `off`: the weapon-only shares. */
export function ownTotals(rules, char) {
  const t = { enhancedDamage: 0, enhancedDamageOff: 0, enhancedSpell: 0, addPhys: [0, 0], addFire: [0, 0], addCold: [0, 0], addLightning: [0, 0], addPoison: 0,
    ignoreArmour: 0, castSpeed: 0, castMove: 0, attackSpeed: 0, lifeOnHit: 0, manaOnHit: 0, crushingBlow: 0, openWounds: 0, knockback: 0, slowOnHit: 0, classSkills: {}, any: false };
  for (const [slot, it] of Object.entries(wornGear(rules, char))) {
    for (const a of it.affixes || []) {
      if (!a.own) continue;
      t.any = true;
      if (a.stat === 'enhancedDamage') { if (slot === 'weapon') t.enhancedDamage += a.value; else if (slot === 'offhand') t.enhancedDamageOff += a.value; continue; }
      if (RANGE_STATS.has(a.stat)) { t[a.stat][0] += a.lo; t[a.stat][1] += a.hi; continue; }
      if (a.stat === 'classSkills') { t.classSkills[a.cls] = (t.classSkills[a.cls] || 0) + a.value; continue; }
      if (a.stat in t) t[a.stat] += a.value;
    }
  }
  return t;
}

/** What a weapon kind does by itself (data/affixes.json weaponKinds), or null. */
export function weaponTrait(rules, weapon) {
  if (!weapon || weapon.type !== 'weapon') return null;
  const kind = rules.data.proficiency.weapons.bySubtype[weapon.subtype];
  const row = A(rules).weaponKinds[kind];
  return row ? { kind, ...row } : null;
}

/** "+N rank to <class> spells" from worn gear. */
export function bonusRanks(rules, char, cls) {
  let n = 0;
  for (const it of Object.values(wornGear(rules, char))) for (const a of it.affixes || []) if (a.own && a.stat === 'classSkills' && a.cls === cls) n += a.value;
  return n;
}
