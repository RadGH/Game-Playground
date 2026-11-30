// node --test prototypes/oathwild/tests/rules/passive-readers.test.mjs
// D8 (owner 2026-11-29): every class passive DOES something. A printed bonus that nothing reads is a known bug class
// here (the D6 affixes, the magic-find bug), so this test does not compare data to a list: for every passive node in
// every offered tree it puts the node on a hero at its top rank, through the real path (char.nodes → classes.js
// passiveMods → the sheet → the world sim), and MEASURES a number the game itself works out — a swing's damage, a
// spell's hit, a blow taken, a cooldown, a walk, a heal, a companion — with and without it (memory note: move the
// knob and ask the module). A stat with no probe, or a probe that does not move, fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { createWorld, addPlayer, spawnMonster, step, hit, walkSpeedOf, castSpell, spellPowerRange } from '../../js/rules/combat.js';
import { classDef, classIds, nodeMaxRank } from '../../js/rules/classes.js';

const DT = 1 / rules.data.combat.tickHz;
const offered = classIds(rules).filter(c => (classDef(rules, c).round || 1) <= 1);

// ---------------------------------------------------------------- heroes to put passives on

const BASE = buildCharacter(rules, ['warrior', 'warrior', 'warrior', 'warrior', 'warrior'], { seed: 3, gearLevel: 5, gearRarity: 'normal' });
const CASTER = buildCharacter(rules, ['mage', 'mage', 'mage', 'mage', 'mage'], { seed: 3, gearLevel: 5, gearRarity: 'normal' });
const CLERIC = buildCharacter(rules, ['cleric', 'cleric', 'cleric', 'cleric', 'cleric'], { seed: 3, gearLevel: 5, gearRarity: 'normal' });
const WARLOCK = (() => { const c = structuredClone(CASTER); c.classLevels.warlock = 3; c.classOrder.push('warlock'); c.nodes['warlock/summon_imp'] = 1; return c; })();
const WEAPON_KEY = { sword: 'sword', axe: 'battleaxe', mace: 'iron_mace', twohand: 'sword2h', dagger: 'dagger', spear: 'spear', staff: 'staff', bow: 'bow', crossbow: 'crossbow', wand: 'wand', scepter: 'scepter' };
/** `char` holding a plain weapon of `kind` (the masteries). */
function holding(char, kind) {
  const c = structuredClone(char);
  const w = rules.rpg.loot.generate(WEAPON_KEY[kind], 'normal', 'medium', { rng: makeRng(4), ilvl: 5, level: 5 });
  assert.ok(w, `no ${kind} weapon`);
  w.affixes = (w.affixes || []).filter(a => a.baseIntrinsic);
  c.gear.weapon = w;
  if (w.twoHanded || w.ranged) delete c.gear.offhand;
  return c;
}
const withShield = char => { const c = structuredClone(char); c.gear.offhand = rules.rpg.loot.generate('kite_shield', 'normal', 'medium', { rng: makeRng(2), ilvl: 5, level: 5 }); return c; };

/** A world with the hero and one still, tough monster in front. */
function scene(char, { at = [0, 1.6], seed = 5, foe = 'road_thug' } = {}) {
  const world = createWorld(rules, { seed });
  const u = addPlayer(world, structuredClone(char), { at: [0, 0] });
  u.safeUntil = 1e9;
  const m = spawnMonster(world, foe, 5, at);
  m.speed = 0; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = 1e7;
  return { world, u, m };
}
const dealt = (ev, u, m) => ev.filter(e => (e.t === 'hit' || e.t === 'tick') && e.from === u.id && e.to === m.id).reduce((s, e) => s + e.amount, 0);
const AIM = { origin: [0, 1, 0], dir: [0, 0, 1] };
/** Attack held for `seconds` with the game's own swing timing (melee or a bow): damage dealt. `setup` before. */
function swing(char, seconds = 4, setup = null, { at = [0, 1.6] } = {}) {
  const S = scene(char, { at });
  setup?.(S);
  let total = 0, crits = 0, swings = 0;
  for (let t = 0; t < seconds; t += DT) {
    const ev = step(S.world, DT, { [S.u.id]: { attack: true, aim: AIM } });
    total += dealt(ev, S.u, S.m);
    swings += ev.filter(e => e.t === 'hit' && e.from === S.u.id && e.to === S.m.id).length;
    crits += ev.filter(e => e.t === 'hit' && e.from === S.u.id && e.crit).length;
    S.m.x = at[0]; S.m.z = at[1]; S.m.flight = null;
  }
  return { ...S, total, crits, swings };
}
/** One spell hit of `element` through the sim's own hit (spell power, school, spell bonus): damage. */
function spellHit(char, element, n = 4) {
  const S = scene(char);
  let total = 0;
  const row = { mult: 1, element, applies: [], shape: 'ground', powerFrom: 'spell' };
  // the power range castSpell hands hit() for a spell (js/rules/combat.js spellPowerRange)
  for (let i = 0; i < n; i++) { hit(S.world, S.u, S.m, row, { powerRange: spellPowerRange(rules, S.u.sheet, row) }); total += dealt(S.world.events.splice(0), S.u, S.m); }
  return total;
}
/** A monster strikes the hero `n` times (physical or `element`): damage taken in all (health refilled each time). */
function struck(char, { element = 'physical', n = 12, keepDodge = false, keepBlock = false } = {}) {
  const S = scene(char);
  S.u.safeUntil = 0;
  if (!keepDodge) S.u.derived.dodge = 0;
  if (!keepBlock) S.u.sheet.blockChance = 0;
  let taken = 0;
  for (let i = 0; i < n; i++) { S.u.hp = S.u.maxHp; hit(S.world, S.m, S.u, { mult: 1, element, applies: [] }, {}); taken += S.u.maxHp - S.u.hp; }
  return taken;
}

// ---------------------------------------------------------------- one probe per stat: (char with the passive or not) -> number

const PROBES = {
  // weapon damage, through the real attack step
  meleePct: c => swing(c).total,
  physicalPct: c => swing(c).total,
  ...Object.fromEntries(['sword', 'axe', 'mace', 'twohand', 'dagger', 'spear'].map(k => [`${k}Pct`, c => swing(holding(c, k)).total])),
  rangedPct: c => swing(holding(c, 'bow'), 4, null, { at: [0, 6] }).total,
  bowPct: c => swing(holding(c, 'bow'), 4, null, { at: [0, 6] }).total,
  crossbowPct: c => swing(holding(c, 'crossbow'), 4, null, { at: [0, 6] }).total,
  hastePct: c => { const S = swing(c, 12); return S.world.t && S.swings; },
  critChance: c => swing(c, 30).crits,
  critDamage: c => swing(c, 6, S => { S.u.derived.critChance = 100; if (S.u.sheet) S.u.sheet.critChance = 100; }).total,
  lifeSteal: c => { const S = swing(c, 2, S => { S.u.hp = 10; S.u.sheet.hpRegen = 0; }); return S.u.hp; },
  // spells
  spellPct: c => spellHit(c, 'arcane'),
  ...Object.fromEntries(['fire', 'ice', 'lightning', 'arcane', 'shadow', 'holy', 'nature', 'poison'].map(el => [`${el}Pct`, c => spellHit(c, el)])),
  wandPct: c => spellHit(holding(c, 'wand'), 'fire'),
  staffPct: c => spellHit(holding(c, 'staff'), 'fire'),
  scepterPct: c => spellHit(holding(c, 'scepter'), 'holy'),
  // the body in the world
  maxHpPct: c => scene(c).u.maxHp,
  maxMpPct: c => scene(c).u.maxMp,
  mpRegen: c => { const S = scene(c); S.u.mp = 0; for (let t = 0; t < 2; t += DT) step(S.world, DT, {}); return S.u.mp; },
  movePct: c => { const S = scene(c); return walkSpeedOf(S.world, S.u); },
  armorPct: [c => struck(c), 'down'],
  magicResist: [c => struck(c, { element: 'fire' }), 'down'],
  dodge: [c => { let t = 0; for (let s = 1; s <= 6; s++) { const S = scene(c, { seed: s }); S.u.safeUntil = 0; S.u.sheet.blockChance = 0; for (let i = 0; i < 20; i++) { S.u.hp = S.u.maxHp; hit(S.world, S.m, S.u, { mult: 1, element: 'physical', applies: [] }, {}); t += S.u.maxHp - S.u.hp; } } return t; }, 'down'],
  blockChance: [c => struck(withShield(c), { n: 60, keepBlock: true }), 'down'],
  // abilities
  cooldownPct: [c => { const S = scene(c); S.u.mp = S.u.maxMp = 1e4; assert.ok(castSpell(S.world, S.u, 'cleave', { aim: AIM })); return S.u.cooldowns.cleave - S.world.t; }, 'down'],
  castMovePct: c => {
    const S = scene(c); S.u.mp = S.u.maxMp = 1e4;
    for (let i = 0; i < 12; i++) step(S.world, DT, { [S.u.id]: { aim: AIM } });
    step(S.world, DT, { [S.u.id]: { aim: AIM, cast: { spell: 'fireball', at: [0, 0, 6] } } });
    step(S.world, DT, { [S.u.id]: { aim: AIM, move: { x: 1, z: 0 } } });
    return S.u.casting ? 1 : 0;
  },
  healPct: c => { const S = scene(c); S.u.mp = S.u.maxMp = 1e4; S.u.hp = 1; castSpell(S.world, S.u, 'heal', { aim: { origin: [0, 1, 0], dir: [1, 0, 0] }, at: [0, 0, 0] }); for (let t = 0; t < 4; t += DT) step(S.world, DT, { [S.u.id]: { aim: AIM } }); return S.u.hp; },
  petPct: c => { const S = scene(c); S.u.mp = S.u.maxMp = 1e4; step(S.world, DT, { [S.u.id]: { aim: AIM, cast: { spell: 'summon_imp', at: [0, 0, 3] } } }); let pet = null; for (let t = 0; t < 3 && !pet; t += DT) { step(S.world, DT, { [S.u.id]: { aim: AIM } }); pet = [...S.world.units.values()].find(p => p.owner === S.u.id); } assert.ok(pet, 'the imp came'); return pet.maxHp + pet.dmg[0] + pet.dmg[1]; },
};
/** The hero a stat is measured on (casters for spell power, a cleric for heals, a warlock with an imp). */
const HERO = { healPct: CLERIC, petPct: WARLOCK, castMovePct: CASTER, mpRegen: CASTER, maxMpPct: CASTER, spellPct: CASTER, wandPct: CASTER, staffPct: CASTER, scepterPct: CLERIC };
for (const el of ['fire', 'ice', 'lightning', 'arcane', 'shadow', 'holy', 'nature', 'poison']) HERO[`${el}Pct`] = CASTER;

/** The hero `base` with the node at `rank` (or without any passive of that class), the rest of its nodes left as built. */
function withNode(base, cls, id, rank) {
  const c = structuredClone(base);
  // no other passive with the same stat muddles the measure: passives off, then this one on
  for (const k of Object.keys(c.nodes)) { const [cc, nid] = k.split('/'); if (classDef(rules, cc)?.nodes.find(n => n.id === nid)?.kind === 'passive') delete c.nodes[k]; }
  if (rank) c.nodes[`${cls}/${id}`] = rank;
  return c;
}

test('every passive stat in the offered trees has a probe', () => {
  const missing = new Set();
  for (const c of offered) for (const n of classDef(rules, c).nodes) if (n.kind === 'passive') for (const k of Object.keys(n.mods || {})) if (!PROBES[k]) missing.add(`${k} (${c}/${n.id})`);
  assert.deepEqual([...missing], []);
});

test('every passive in every offered tree moves a number the game works out (top rank vs none)', () => {
  const cache = new Map(), bad = [];
  for (const c of offered) for (const n of classDef(rules, c).nodes) {
    if (n.kind !== 'passive') continue;
    const rank = nodeMaxRank(rules, n);
    for (const [k, v] of Object.entries(n.mods || {})) {
      const p = PROBES[k];
      if (!p) continue;
      const [fn, dir] = Array.isArray(p) ? p : [p, 'up'];
      const sign = (v > 0 ? 1 : -1) * (dir === 'down' ? -1 : 1);
      const key = `${k}:${v * rank}`;
      if (!cache.has(key)) {
        const base = HERO[k] || BASE;
        // the probe hero carries ONLY this stat: a stand-in node of this class with the one stat (other stats of a
        // two-stat passive are probed on their own)
        const solo = { ...n, mods: { [k]: v } };
        const def = classDef(rules, c);
        const i = def.nodes.indexOf(n);
        def.nodes[i] = solo;
        try {
          const without = fn(withNode(base, c, n.id, 0));
          const withIt = fn(withNode(base, c, n.id, rank));
          cache.set(key, { without, withIt });
        } finally { def.nodes[i] = n; }
      }
      const { without, withIt } = cache.get(key);
      if (!((withIt - without) * sign > 0)) bad.push(`${c}/${n.id} ${k} ${v} x ${rank}: ${without} -> ${withIt}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('a ranked passive grows with its ranks in the sim (rank 1 < rank 3 < rank 5)', () => {
  const n = classDef(rules, 'warrior').nodes.find(x => x.id === 'hard_strikes');
  assert.equal(nodeMaxRank(rules, n), 5);
  const d = [1, 3, 5].map(r => swing(withNode(BASE, 'warrior', 'hard_strikes', r)).total);
  assert.ok(d[0] < d[1] && d[1] < d[2], `swing damage by rank: ${d.join(' < ')}`);
});
