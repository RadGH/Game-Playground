// node --test prototypes/oathwild/tests/rules/affix-readers.test.mjs
// D6 (owner 2026-11-29): every stat an item can roll DOES something. About 40 affixes were printed on cards and read by
// nothing (the rapier "of the Glutton" healed nobody). This test rolls thousands of items to find every stat that can
// appear, then for each one puts it on a hero and MEASURES a number the game itself works out — the sheet, a strike in
// the world sim, a kill, a blow taken, a spell row, the loot maths — with and without it (memory note: move the knob
// and ask the module; never compare a file to a constant). A stat with no probe, or a probe that does not move, fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { rollItem, gearPct, goldFindOf, rollShare } from '../../js/rules/loot.js';
import { makeRng } from '../../js/rules/farhold.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { createWorld, addPlayer, spawnMonster, step, hit, walkSpeedOf, castSpell } from '../../js/rules/combat.js';
import { castRow } from '../../js/rules/classes.js';
import { profSources } from '../../js/rules/proficiency.js';
import { makeAffix, OWN_STATS, isRetired } from '../../js/rules/item-affixes.js';
import { setBonuses, makeUnique } from '../../js/rules/uniques.js';
import * as Gear from '../../js/rules/item-powers.js';
import { describeItem } from '../../js/rules/describe.js';
import { plainTerms } from '../../js/rules/terms.js';

const DT = 1 / rules.data.combat.tickHz;

// ---------------------------------------------------------------- every stat that can roll

const rng = makeRng(77);
const seen = new Map();          // stat -> the largest value seen (a realistic size to probe with)
const KINDS = { weapon: 3, armour: 3, jewellery: 2, magic: 2 };
for (let i = 0; i < 9000; i++) {
  const it = rollItem(rules, { kinds: KINDS, rarityBoost: 4 }, 1 + (i % 10), rng);
  for (const a of it?.affixes || []) {
    if (a.baseIntrinsic) continue;
    const v = Math.abs(a.value ?? 0);
    if (!seen.has(a.stat) || v > Math.abs(seen.get(a.stat).value ?? 0)) seen.set(a.stat, a);
  }
}
// uniques and set pieces carry stats too
for (const id of [...Object.keys(rules.data.uniques.uniques), ...Object.keys(rules.data.uniques.setItems)]) {
  for (const a of makeUnique(rules, id, { rng }).affixes) if (!a.baseIntrinsic && !seen.has(a.stat)) seen.set(a.stat, a);
}

test('every one of Oathwild\'s own affixes can roll, and retired Farhold stats never do', () => {
  for (const s of OWN_STATS) assert.ok(seen.has(s), `${s} never rolled in 9000 items`);
  for (const s of rules.data.affixes.retired.stats) assert.ok(!seen.has(s), `${s} is retired but rolled`);
});

// ---------------------------------------------------------------- a hero to put things on

const BASE = buildCharacter(rules, ['warrior', 'warrior', 'warrior', 'warrior', 'warrior'], { seed: 3 });
BASE.gear.ring = rules.rpg.loot.generate('ring', 'normal', 'medium', { rng: makeRng(1), ilvl: 5, level: 5 });
BASE.gear.ring.affixes = [];
let uid = 0;
/** A copy of `char` with `affix` added to the piece in `slot` (made plain if missing). */
function wearing(char, slot, affix) {
  const c = structuredClone(char);
  const it = c.gear[slot] || rules.rpg.loot.generate(slot === 'offhand' ? 'kite_shield' : 'ring', 'normal', 'medium', { rng: makeRng(2), ilvl: 5, level: 5 });
  it.affixes = [...(it.affixes || []), structuredClone(affix)];
  it.id = `probe${++uid}`;
  c.gear[slot] = it;
  return c;
}
const avg = r => (r[0] + r[1]) / 2;
const sheet = c => sheetOf(rules, c);

/** A world with the hero and one still monster in front. */
function scene(char, { foe = 'road_thug', level = 5, at = [0, 1.6], seed = 5 } = {}) {
  const world = createWorld(rules, { seed });
  const u = addPlayer(world, structuredClone(char), { at: [0, 0] });
  u.safeUntil = 1e9;
  const m = spawnMonster(world, foe, level, at);
  m.speed = 0; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = 1e6;
  return { world, u, m };
}
const SWING = { mult: 1, element: 'physical', reach: 3, arc: 2, applies: [] };
const spell = el => ({ mult: 1, element: el, applies: [], shape: 'bolt', powerFrom: 'spell' });
/** Total damage the hero's events dealt to `m`. */
const dealt = (ev, u, m) => ev.filter(e => e.t === 'hit' && e.from === u.id && e.to === m.id).reduce((s, e) => s + e.amount, 0);
function hits(char, n, { row = SWING, ctx = { basic: true }, setup = null, foe, level } = {}) {
  const S = scene(char, { foe, level });
  setup?.(S);
  let total = 0;
  for (let i = 0; i < n; i++) { hit(S.world, S.u, S.m, row, { ...ctx, powerRange: S.u.sheet.melee }); total += dealt(S.world.events.splice(0), S.u, S.m); }
  return { ...S, total };
}
/** Attack held for `seconds` (the sim's own swing timing). */
function swing(char, seconds, setup = null) {
  const S = scene(char);
  setup?.(S);
  let total = 0;
  for (let t = 0; t < seconds; t += DT) {
    const ev = step(S.world, DT, { [S.u.id]: { attack: true, aim: { origin: [0, 1, 0], dir: [0, 0, 1] } } });
    total += dealt(ev, S.u, S.m);
    S.m.x = 0; S.m.z = 1.6; S.m.flight = null;
  }
  return { ...S, total };
}
/** A monster swings at the hero (row, `n` times); returns the damage the hero took and the monster's health lost. */
function struck(char, { row = { mult: 1, element: 'physical', applies: [] }, n = 6, setup = null } = {}) {
  const S = scene(char);
  S.u.safeUntil = 0; S.u.derived.dodge = 0; S.u.sheet.blockChance = 0;
  S.m.hp = S.m.maxHp = 5000;
  setup?.(S);
  let taken = 0;
  for (let i = 0; i < n; i++) { S.u.hp = S.u.maxHp; const before = S.u.hp; hit(S.world, S.m, S.u, row, {}); taken += before - S.u.hp; }
  return { ...S, taken, monsterLost: 5000 - S.m.hp };
}
/** The hero kills a weak monster: what changes on the hero. */
function kill(char, setup = null) {
  const S = scene(char);
  S.m.hp = 1; S.m.maxHp = 100;
  S.u.hp = Math.round(S.u.maxHp / 2);
  setup?.(S);
  const before = { hp: S.u.hp, speed: walkSpeedOf(S.world, S.u) };
  hit(S.world, S.u, S.m, SWING, { basic: true, powerRange: S.u.sheet.melee });
  step(S.world, DT, {});
  return { ...S, healed: S.u.hp - before.hp, speedUp: walkSpeedOf(S.world, S.u) - before.speed };
}

// ---------------------------------------------------------------- one probe per stat: [slot, measure, 'up' | 'down']

const W = 'weapon', R = 'ring', O = 'offhand';
const PROBES = {
  // the sheet
  hp: [R, c => sheet(c).maxHp], mp: [R, c => sheet(c).maxMp], armor: [R, c => sheet(c).armor], magicResist: [R, c => sheet(c).magicResist],
  dodge: [R, c => sheet(c).dodge], critChance: [R, c => sheet(c).critChance], critDamage: [R, c => sheet(c).critDamage],
  str: [R, c => sheet(c).A.str], dex: [R, c => sheet(c).A.dex], int: [R, c => sheet(c).A.int], con: [R, c => sheet(c).A.con],
  hpRegen: [R, c => sheet(c).hpRegen], mana_regen: [R, c => sheet(c).mpRegen], spellPower: [R, c => avg(sheet(c).spell.int)],
  lifeSteal: [R, c => { const S = hits(c, 1, { setup: S => { S.u.hp = 10; } }); return S.u.hp; }],
  dmg: [R, c => avg(sheet(c).melee)], initiative: [R, c => sheet(c).hastePct], cooldownReduction: [R, c => sheet(c).cooldownPct],
  block_chance: [O, c => sheet(c).blockChance], block_power: [O, c => sheet(c).blockPower],
  barrier: [O, c => { const S = scene(c); step(S.world, DT, {}); return S.u.barrier || 0; }],
  barrierRegen: [O, c => sheet(c).barrierRegen],
  manaSteal: [R, c => hits(c, 4, { setup: S => { S.u.mp = 0; } }).u.mp],
  // loot
  goldFind: [R, c => goldFindOf(rules, c)], cond_goldOnEliteKill: [R, c => goldFindOf(rules, c)],
  magicFind: [R, c => { let n = 0; const r = makeRng(9); for (let i = 0; i < 300; i++) n += rollShare(rules, 'elite', 5, r, { magicFind: gearPct(rules, c, 'magicFind') }).items.filter(it => it.rarity !== 'normal').length; return n; }],
  xpFind: [R, c => gearPct(rules, c, 'xpFind')],
  // what a magic weapon is made of / a training an item grants
  proficiency: [R, c => Object.keys(profSources(rules, { ...c, classLevels: { mage: 1 }, nodes: {} })).length],
  // Farhold conditionals — measured in the sim
  cond_thornsFlat: [R, c => struck(c).monsterLost],
  cond_physDmgReducePct: [R, c => struck(c).taken, 'down'],
  cond_magicDmgReducePct: [R, c => struck(c, { row: { mult: 1, element: 'fire', applies: [] } }).taken, 'down'],
  cond_manaShieldOnHit: [R, c => struck(c).taken, 'down'],
  cond_dotDmgReduce: [R, c => struck(c, { row: { mult: 1, element: 'physical', applies: [{ id: 'burn', over: {} }] }, n: 1 }).u.statuses.burn?.power || 0, 'down'],
  cond_hpOnKill: [R, c => kill(c).healed],
  cond_killInitBonus: [R, c => kill(c).speedUp],
  cond_partyHpOnKill: [R, c => { let pet; kill(c, S => { pet = spawnMonster(S.world, 'grove_wolf', 5, [1, 0], { side: S.u.side, owner: S.u.id }); pet.hp = 1; }); return pet.hp; }],
  cond_speedOnFirstHit: [R, c => { const S = scene(c); const v0 = walkSpeedOf(S.world, S.u); S.u.lastFight = S.world.t + 1; step(S.world, DT, {}); return walkSpeedOf(S.world, S.u) - v0; }],
  cond_combatStartBarrier: [R, c => { const S = scene(c); S.u.lastFight = S.world.t + 1; step(S.world, DT, {}); return S.u.barrier || 0; }],
  cond_manaOnAttack: [W, c => swing(c, 0.1, S => { S.u.mp = 0; S.u.sheet.mpRegen = 0; }).u.mp],
  cond_manaOnCrit: [R, c => hits(c, 3, { row: { ...SWING, critBonus: 100 }, setup: S => { S.u.mp = 0; } }).u.mp],
  cond_bleedOnCrit: [R, c => (hits(c, 1, { row: { ...SWING, critBonus: 100 } }).m.statuses.bleed ? 1 : 0)],
  cond_firstHitCritBonus: [R, c => { let crits = 0; for (let i = 0; i < 120; i++) { const S = scene(c, { seed: 100 + i }); S.u.derived.critChance = 0; hit(S.world, S.u, S.m, SWING, { basic: true, powerRange: S.u.sheet.melee }); crits += S.world.events.filter(e => e.t === 'hit' && e.crit).length; } return crits; }],
  cond_consecutiveHitDmg: [R, c => hits(c, 6).total],
  cond_sustainedDmgBonus: [R, c => { const S = scene(c); S.u.lastFight = 0; for (let t = 0; t < 12; t += DT) { S.u.lastFight = S.world.t; step(S.world, DT, {}); } hit(S.world, S.u, S.m, SWING, { basic: true, powerRange: S.u.sheet.melee }); return dealt(S.world.events, S.u, S.m); }],
  cond_dmgVsUndead: [R, c => hits(c, 3, { foe: 'skeleton_warrior' }).total],
  cond_executeDmgPct: [R, c => hits(c, 1, { setup: S => { S.m.hp = S.m.maxHp * 0.2; } }).total],
  cond_dmgBelowHpThresh: [R, c => hits(c, 1, { setup: S => { S.u.hp = S.u.maxHp * 0.3; } }).total],
  cond_coldDmgVsBurning: [R, c => hits(c, 1, { row: spell('ice'), ctx: {}, setup: S => { S.m.statuses.burn = { type: 'burn', remaining: 5, perSecond: 0, power: 0 }; } }).total],
  cond_fireDmgVsPoisoned: [R, c => hits(c, 1, { row: spell('fire'), ctx: {}, setup: S => { S.m.statuses.poison = { type: 'poison', remaining: 5, perSecond: 0, power: 0 }; } }).total],
  cond_poisonDmgVsBurning: [R, c => hits(c, 1, { row: spell('poison'), ctx: {}, setup: S => { S.m.statuses.burn = { type: 'burn', remaining: 5, perSecond: 0, power: 0 }; } }).total],
  cond_lightningVsSlowed: [R, c => hits(c, 1, { row: spell('lightning'), ctx: {}, setup: S => { S.m.statuses.chill = { type: 'chill', remaining: 5, slow: 0.3 }; } }).total],
  cond_magicDmgVsAnyStatus: [R, c => hits(c, 1, { row: spell('arcane'), ctx: {}, setup: S => { S.m.statuses.curse = { type: 'curse', remaining: 5 }; } }).total],
  cond_critArmorPen: [R, c => hits(c, 1, { row: { ...SWING, critBonus: 100 }, setup: S => { S.m.armor = 200; if (S.m.derived) S.m.derived.armor = 200; } }).total],
  cond_ambushDmgFlat: [R, c => hits(c, 1).total],
  cond_afterSkillSpellPow: [R, c => hits(c, 1, { row: spell('fire'), ctx: {}, setup: S => Gear.onCast(S.world, S.u, 'fireball', { mult: 1 }) }).total],
  cond_burnExtend: [R, c => hits(c, 1, { row: { ...SWING, applies: [{ id: 'burn', over: {} }] } }).m.statuses.burn?.remaining || 0],
  cond_poisonStackPower: [R, c => hits(c, 1, { row: { ...SWING, applies: [{ id: 'poison', over: {} }] } }).m.statuses.poison?.power || 0],
  cond_skillMpCostReduce: [R, c => { const S = scene(c); return Gear.spellCost(S.world, S.u, { mp: 10 }); }, 'down'],
  cond_lowManaRegenBonus: [R, c => { const S = scene(c); S.u.mp = 1; S.u.sheet.mpRegen = 0; for (let t = 0; t < 1; t += DT) step(S.world, DT, {}); return S.u.mp; }],
  cond_cheatDeath: [R, c => { const S = struck(c, { n: 0 }); S.u.hp = 1; hit(S.world, S.m, S.u, { mult: 50, element: 'physical', applies: [] }, {}); return S.u.hp > 0 ? 1 : 0; }],
  cond_extraSetPiece: [R, c => setBonuses(rules, withSet(c, 1)).length],
  cond_setThresholdReduce: [R, c => setBonuses(rules, withSet(c, 1)).length],
  // Oathwild's own
  enhancedDamage: [W, c => avg(sheet(c).melee)],
  enhancedSpell: [W, c => avg(sheet(c).spell.int)],
  addPhys: [W, c => avg(sheet(c).melee)],
  addFire: [W, c => hits(c, 3).total], addCold: [W, c => hits(c, 3).total], addLightning: [W, c => hits(c, 3).total],
  addPoison: [W, c => hits(c, 1).m.statuses.poison?.power || 0],
  ignoreArmour: [W, c => hits(c, 2, { setup: S => { S.m.armor = 120; if (S.m.derived) S.m.derived.armor = 120; } }).total],
  castSpeed: [W, c => -wandPlan(c).attackEvery],
  castMove: [W, c => sheet(c).castMovePct],            // D4 "of the Wanderer": the walk-while-casting share (tests/rules/casting.test.mjs walks with it)
  attackSpeed: [W, c => sheet(c).hastePct],
  lifeOnHit: [W, c => hits(c, 3, { setup: S => { S.u.hp = 10; } }).u.hp],
  manaOnHit: [W, c => hits(c, 3, { setup: S => { S.u.mp = 0; } }).u.mp],
  crushingBlow: [W, c => hits(c, 60, { setup: S => { S.m.hp = S.m.maxHp = 1e5; } }).total],
  openWounds: [W, c => { let n = 0; for (let i = 0; i < 40; i++) n += hits(c, 1, { setup: S => { S.world.rng = makeRng(i + 1); } }).m.statuses.bleed ? 1 : 0; return n; }],
  knockback: [W, c => { let n = 0; for (let i = 0; i < 40; i++) n += hits(c, 1, { setup: S => { S.world.rng = makeRng(i + 1); S.m.hp = S.m.maxHp = 300; } }).world.events.filter(e => e.t === 'knock').length + 0; return n || countFlights(c); }],
  slowOnHit: [W, c => hits(c, 1).m.statuses.chill?.slow || 0],
  classSkills: [W, c => castRow(rules, c, 'cleave')?.rank || 0],
};
function countFlights(c) { let n = 0; for (let i = 0; i < 40; i++) { const S = hits(c, 1, { setup: S => { S.world.rng = makeRng(i + 1); S.m.hp = S.m.maxHp = 300; } }); if (S.m.flight) n++; } return n; }
/** The hero with one piece of a set on (for the set-count stats). */
function withSet(c, n) {
  const x = structuredClone(c);
  const ids = Object.entries(rules.data.uniques.setItems).filter(([, d]) => d.set === 'ravenmoor').slice(0, n).map(([id]) => id);
  for (const id of ids) { const it = makeUnique(rules, id, { rng: makeRng(3) }); x.gear[it.slot] = it; }
  return x;
}
function wandPlan(c) {
  const x = structuredClone(c);
  const wand = rules.rpg.loot.generate('wand', 'normal', 'medium', { rng: makeRng(5), ilvl: 5, level: 5 });
  wand.affixes = [...wand.affixes, ...(c.gear.weapon.affixes || []).filter(a => a.own && a.stat === 'castSpeed')];
  x.gear.weapon = wand; delete x.gear.offhand;
  return sheet(x).caster;
}
// castElement is what a magic weapon is MADE of (no number): its reader is the attack's element
const SPECIAL = {
  castElement: () => {
    const wand = rules.rpg.loot.generate('wand', 'magic', 'medium', { rng: makeRng(5), ilvl: 5, level: 5 });
    const x = structuredClone(BASE); x.gear.weapon = wand; delete x.gear.offhand;
    return sheet(x).caster.element === wand.castElement;
  },
};

/** The probe affix for a stat: the biggest roll seen (a set-count stat is a flag). */
function probeAffix(stat) {
  const a = seen.get(stat) || { stat, value: 1 };
  if (stat === 'classSkills') return makeAffix(rules, stat, 1, { cls: 'warrior' });
  if (stat === 'proficiency') return a;
  return structuredClone(a);
}

test('every stat that can roll has a reader: wearing it changes a number the game works out', () => {
  const missing = [], dead = [];
  for (const stat of seen.keys()) {
    if (SPECIAL[stat]) { if (!SPECIAL[stat]()) dead.push(`${stat}: the magic weapon does not take its element`); continue; }
    const p = PROBES[stat];
    if (!p) { missing.push(stat); continue; }
    const [slot, measure, way = 'up'] = p;
    let c = BASE;
    if (stat === 'enhancedSpell' || stat === 'castSpeed') { c = structuredClone(BASE); }
    if (stat === 'enhancedSpell') { c.gear.weapon = rules.rpg.loot.generate('wand', 'normal', 'medium', { rng: makeRng(5), ilvl: 5, level: 5 }); delete c.gear.offhand; }
    if (stat === 'block_chance' || stat === 'block_power' || stat === 'barrier' || stat === 'barrierRegen') c = structuredClone(BASE);
    if (slot === O && !c.gear.offhand?.isShield) { c = structuredClone(c); c.gear.offhand = rules.rpg.loot.generate(stat.startsWith('barrier') ? 'warded_focus' : 'kite_shield', 'normal', 'medium', { rng: makeRng(2), ilvl: 5, level: 5 }); c.gear.offhand.affixes = c.gear.offhand.affixes.filter(a => !(a.baseIntrinsic && a.stat.startsWith('barrier'))); }
    const a = measure(c), b = measure(wearing(c, slot, probeAffix(stat)));
    const ok = way === 'up' ? b > a + 1e-9 : b < a - 1e-9;
    if (!ok) dead.push(`${stat}: ${a} -> ${b} (expected ${way})`);
  }
  assert.deepEqual(missing, [], 'stats that can roll with no probe here');
  assert.deepEqual(dead, [], 'stats that change nothing');
});

test('item cards say the numbers plainly: "+38% enhanced damage", "Adds 3-7 fire damage", no "0.1 spell power"', () => {
  const r = makeRng(12);
  let checked = 0;
  for (let i = 0; i < 400; i++) {
    const it = rollItem(rules, { kinds: { weapon: 1 }, rarityBoost: 6 }, 6, r);
    const lines = describeItem(rules, BASE, it).lines.map(plainTerms);
    for (const a of it.affixes.filter(x => x.own)) {
      checked++;
      if (/^add(Fire|Cold|Lightning|Phys)$/.test(a.stat)) assert.ok(lines.some(l => new RegExp(`^Adds ${a.lo}–${a.hi} `).test(l)), `${a.stat} ${a.lo}-${a.hi}: ${lines.join(' | ')}`);
    }
    for (const l of lines) {
      assert.doesNotMatch(l, /\d+\.\d{2,}(?!s)/, `long decimal: ${l}`);
      assert.doesNotMatch(l, /^\+0\.\d+ spell power/, l);
      assert.doesNotMatch(l, /fiends|fewer levels to wear/, `retired stat shown: ${l}`);
    }
  }
  assert.ok(checked > 200);
  // an old item that still carries a retired stat shows no line for it
  const old = rules.rpg.loot.generate('longsword', 'magic', 'medium', { rng: makeRng(3), ilvl: 5, level: 5 });
  old.affixes.push({ id: 'dmg_vs_demons', name: 'of Demon Slaying', stat: 'cond_dmgVsDemon', value: 0.2 }, { id: 'early_promise', name: 'of Early Promise', stat: 'cond_levelReqReduce', value: 3 });
  const lines = describeItem(rules, BASE, old).lines.map(plainTerms).join(' | ');
  assert.doesNotMatch(lines, /fiends|fewer levels/);
  assert.ok(isRetired(rules, { stat: 'cond_dmgVsDemon' }));
});

test('rarer weapons roll more and bigger affixes of their own', () => {
  const r = makeRng(21);
  const by = {};
  for (const rarity of ['magic', 'rare', 'legendary']) {
    let n = 0, ed = 0, edN = 0;
    for (let i = 0; i < 300; i++) {
      const it = rollItem(rules, { kinds: { weapon: 1 }, minRarity: rarity, rarityBoost: 1e-6 }, 8, r);
      const own = it.affixes.filter(a => a.own);
      n += own.length;
      for (const a of own) if (a.stat === 'enhancedDamage') { ed += a.value; edN++; }
    }
    by[rarity] = { n: n / 300, ed: ed / Math.max(1, edN) };
  }
  assert.ok(by.magic.n < by.rare.n && by.rare.n < by.legendary.n, JSON.stringify(by));
  assert.ok(by.magic.ed < by.rare.ed && by.rare.ed < by.legendary.ed, JSON.stringify(by));
});

test('affixes grow with item level 1 to 10', () => {
  const avgOf = (ilvl, stat) => {
    const r = makeRng(31); let s = 0, n = 0;
    for (let i = 0; i < 600; i++) { const it = rollItem(rules, { kinds: { weapon: 1 }, minRarity: 'rare', rarityBoost: 1e-6 }, ilvl, r); for (const a of it.affixes) if (a.stat === stat) { s += a.hi ?? a.value; n++; } }
    return s / Math.max(1, n);
  };
  for (const stat of ['enhancedDamage', 'addFire', 'attackSpeed']) assert.ok(avgOf(10, stat) > avgOf(2, stat) * 1.4, stat);
});

test('weapon kinds feel different: dagger faster with more crits, staff spell damage, spear reach, mace stun, axe bleed', () => {
  const make = base => { const c = structuredClone(BASE); c.gear.weapon = rules.rpg.loot.generate(base, 'normal', 'medium', { rng: makeRng(8), ilvl: 5, level: 5 }); delete c.gear.offhand; return c; };
  const sw = sheet(make('sword')), dg = sheet(make('dagger'));
  assert.ok(dg.critChance >= sw.critChance + 5 - 1e-9 && dg.hastePct >= sw.hastePct + 10 - 1e-9);
  assert.ok(sheet(make('staff')).spell.int[1] > sheet(make('wand')).spell.int[1] * 0 && sheet(make('staff')).trait.spellPct === 10);
  assert.equal(sheet(make('spear')).reachBonus, 1);
  const statusRate = (base, id) => { let n = 0; for (let i = 0; i < 60; i++) { const S = hits(make(base), 1, { setup: S => { S.world.rng = makeRng(i + 7); } }); if (S.m.statuses[id]) n++; } return n; };
  assert.ok(statusRate('iron_mace', 'stagger') > 0 && statusRate('sword', 'stagger') === 0);
  assert.ok(statusRate('battleaxe', 'bleed') > statusRate('sword', 'bleed'));
});

test('the item compare leads with the change in weapon damage per second', () => {
  const better = structuredClone(BASE.gear.weapon);
  better.id = 'cmp1';
  better.affixes = [...better.affixes, makeAffix(rules, 'addFire', 0, { lo: 10, hi: 20 }), makeAffix(rules, 'attackSpeed', 20)];
  const card = describeItem(rules, BASE, better);
  const row = card.compare[0];
  assert.equal(row?.label, 'Weapon damage per second');
  assert.ok(row.better && row.lead, JSON.stringify(row));
  // a worse one says so
  const worse = structuredClone(BASE.gear.weapon); worse.id = 'cmp2'; worse.dmg = [1, 2];
  const w = describeItem(rules, BASE, worse).compare.find(r => r.label === 'Weapon damage per second');
  assert.ok(w && !w.better);
});
