// node --test prototypes/oathwild/tests/rules/uniques.test.mjs
// D7 (owner 2026-11-29: "How can we get more interesting loot?"): uniques and sets with powers that change how you
// fight, across levels 1-10; elites and bosses drop them; every power is measured doing what its card says in the sim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { createWorld, addPlayer, spawnMonster, step, hit, castSpell } from '../../js/rules/combat.js';
import { castRow } from '../../js/rules/classes.js';
import { spellRow } from '../../js/rules/spells.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { rollShare } from '../../js/rules/loot.js';
import { makeUnique, uniqueIds, setBonuses, activePowers, POWER_KINDS, powerLine } from '../../js/rules/uniques.js';
import { spellPatch } from '../../js/rules/item-powers.js';
import { describeItem } from '../../js/rules/describe.js';
import { plainTerms } from '../../js/rules/terms.js';

const U = rules.data.uniques;
const DT = 1 / rules.data.combat.tickHz;
const WARRIOR = buildCharacter(rules, ['warrior', 'warrior', 'warrior', 'warrior', 'warrior'], { seed: 3 });
const MAGE = buildCharacter(rules, ['mage', 'mage', 'mage', 'mage', 'mage'], { seed: 3 });
const CLERIC = buildCharacter(rules, ['cleric', 'cleric', 'cleric'], { seed: 3 });

function wear(char, ...ids) {
  const c = structuredClone(char);
  for (const id of ids) {
    const it = makeUnique(rules, id, { rng: makeRng(5) });
    const slot = it.type === 'weapon' ? (it.baseKey === 'orb' ? 'offhand' : 'weapon') : it.slot;
    if (it.twoHanded) delete c.gear.offhand;
    c.gear[slot] = it;
  }
  return c;
}
function scene(char, { foes = 1, at = [0, 1.6], spread = 1.2, hp = 1e5 } = {}) {
  const world = createWorld(rules, { seed: 5 });
  const u = addPlayer(world, char, { at: [0, 0] });
  u.safeUntil = 1e9;
  const ms = [];
  for (let i = 0; i < foes; i++) {
    const m = spawnMonster(world, 'road_thug', 5, [at[0] + (i ? (i % 2 ? 1 : -1) * spread * Math.ceil(i / 2) : 0), at[1]]);
    m.speed = 0; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = hp;
    ms.push(m);
  }
  return { world, u, ms, m: ms[0] };
}
const SWING = { mult: 1, element: 'physical', reach: 3, arc: 2, applies: [] };
const strike = (S, t = S.m, row = SWING) => hit(S.world, S.u, t, row, { basic: true, powerRange: S.u.sheet.melee });
const lost = m => m.maxHp - m.hp;

test('about 20 uniques and set pieces across levels 1-10, original names, all makeable', () => {
  const ids = uniqueIds(rules);
  assert.ok(ids.length >= 20, `${ids.length}`);
  const levels = new Set(ids.map(id => (U.uniques[id] || U.setItems[id]).level));
  assert.ok([...levels].some(l => l <= 2) && [...levels].some(l => l >= 7) && Math.max(...levels) <= 10, [...levels].join(','));
  for (const id of ids) {
    const it = makeUnique(rules, id, { rng: makeRng(1) });
    assert.ok(it, id);
    assert.ok(it.isUnique || it.setId, id);
    assert.match(it.name, /^[A-Za-z][A-Za-z' ,-]+$/, id);
    assert.ok(!/ember|veil|muster|\brim\b|gyre|shove/i.test(it.name), it.name);
    const card = describeItem(rules, WARRIOR, it);
    const text = card.lines.map(plainTerms).join(' | ');
    if (U.uniques[id]?.power) assert.match(text, /^Power: |\| Power: /, `${id}: ${text}`);
    if (it.setId) assert.match(text, /set \(.*\): you wear/, `${id}: ${text}`);
    for (const p of [U.uniques[id]?.power].filter(Boolean)) assert.ok(powerLine(rules, p).length > 20 && !/\{|undefined|NaN/.test(powerLine(rules, p)), `${id}: ${powerLine(rules, p)}`);
  }
  for (const s of Object.values(U.sets)) for (const b of Object.values(s.bonuses)) if (b.power) assert.ok(POWER_KINDS.includes(b.power.kind));
});

test('every spell a unique changes exists, and the change lands on the spell row', () => {
  for (const [id, u] of Object.entries(U.uniques)) {
    if (u.power?.kind !== 'spellPatch' && u.power?.kind !== 'spellTrail') continue;
    const c = wear(WARRIOR, id);
    for (const sp of u.power.spells) {
      assert.ok(rules.spells[sp], `${id}: no spell ${sp}`);
      if (u.power.kind !== 'spellPatch') continue;
      const row = spellRow(rules, sp, { rank: 1 });
      const patched = spellPatch(rules, c, sp, row);
      for (const [k, v] of Object.entries(u.power.add || {})) assert.equal(patched[k], (row[k] ?? 1) + v, `${id} ${sp}.${k}`);
      if (u.power.add?.projectiles) assert.equal(row.shape, 'bolt', `${id}: ${sp} is not a bolt`);
      if (u.power.add?.count) assert.equal(row.shape, 'summon', `${id}: ${sp} summons nothing`);
    }
  }
  // the real cast: Forkflame's Fireball leaves as three bolts
  const S = scene(wear(MAGE, 'forkflame'));
  S.u.mp = 999;
  assert.equal(castRow(rules, S.u.char, 'fireball').projectiles, 3);
  castSpell(S.world, S.u, 'fireball', { aim: { origin: [0, 1, 0], dir: [0, 0, 1] } });
  let fired = null;                                                    // D3: the fireball winds up first
  for (let i = 0; i < 40 && !fired; i++) fired = step(S.world, DT, {}).find(e => e.t === 'projectile' && e.who === S.u.id && e.spell === 'fireball');
  assert.equal(fired?.n, 3);
});

test('powers do what they say, in the sim', () => {
  // Stormtally: every 5th hit leaps to more foes
  {
    const S = scene(wear(WARRIOR, 'stormtally'), { foes: 3 });
    for (let i = 0; i < 5; i++) strike(S);
    assert.ok(lost(S.ms[1]) > 0 && lost(S.ms[2]) > 0, 'chain');
    const B = scene(WARRIOR, { foes: 3 });
    for (let i = 0; i < 5; i++) strike(B);
    assert.equal(lost(B.ms[1]), 0);
  }
  // Pyre Crown: a kill explodes
  {
    const S = scene(wear(WARRIOR, 'pyre_crown'), { foes: 3 });
    S.m.hp = 1;
    strike(S);
    assert.ok(lost(S.ms[1]) > 0, 'burst');
  }
  // Hoarfang: a crit bursts with frost and chills
  {
    const S = scene(wear(WARRIOR, 'hoarfang'), { foes: 2 });
    strike(S, S.m, { ...SWING, critBonus: 100 });
    assert.ok(lost(S.ms[1]) > 0 && S.ms[1].statuses.chill, 'nova');
  }
  // Mirewidow: a poisoned foe's death spreads its poison
  {
    const S = scene(wear(WARRIOR, 'mirewidow'), { foes: 2 });
    strike(S, S.m, { ...SWING, applies: [{ id: 'poison', over: {} }] });
    S.m.hp = 1;
    strike(S);
    assert.ok(S.ms[1].statuses.poison, 'spread');
  }
  // Quickening Band: a kill takes a second off every cooldown
  {
    const S = scene(wear(WARRIOR, 'quickening_band'));
    S.u.cooldowns.cleave = S.world.t + 5;
    S.m.hp = 1; strike(S);
    assert.ok(S.u.cooldowns.cleave < S.world.t + 5 - 0.9);
  }
  // Hunter's Tally: kills stack attack speed
  {
    const S = scene(wear(WARRIOR, 'hunters_tally'), { foes: 2 });
    S.ms[0].hp = 1; strike(S, S.ms[0]); S.ms[1].hp = 1; strike(S, S.ms[1]);
    assert.ok(Math.abs((S.u.statuses.buff_gear_frenzy?.haste || 0) - 0.12) < 1e-9);
  }
  // Hollowhill Hauberk: low health gives a barrier, once a cooldown
  {
    const S = scene(wear(WARRIOR, 'hollowhill'));
    S.u.hp = S.u.maxHp * 0.2;
    step(S.world, DT, {});
    assert.ok(S.u.barrier >= S.u.maxHp * 0.29);
    S.u.barrier = 0; step(S.world, DT, {});
    assert.equal(S.u.barrier, 0);
  }
  // Cinderstep: Whirlwind leaves burning ground behind you
  {
    const c = wear(WARRIOR, 'cinderstep');
    const S = scene(c);
    S.u.mp = 999;
    assert.ok(castSpell(S.world, S.u, 'whirlwind', { aim: { origin: [0, 1, 0], dir: [0, 0, 1] } }));
    for (let t = 0; t < 1; t += DT) step(S.world, DT, {});
    assert.ok(S.world.zones.length >= 2, `${S.world.zones.length} zones`);
  }
  // Echoing Psalter: some spells cast twice
  {
    const S = scene(wear(MAGE, 'echoing_psalter'));
    let casts = 0, echoes = 0;
    for (let i = 0; i < 40; i++) {
      S.u.mp = 999; S.u.cooldowns = {};
      castSpell(S.world, S.u, 'fireball', { aim: { origin: [0, 1, 0], dir: [0, 0, 1] } }); casts++;
      for (let t = 0; t < 1.4; t += DT) for (const e of step(S.world, DT, {})) if (e.t === 'cast' && e.who === S.u.id) echoes++;   // (D3: through the 0.8 s wind-up)
    }
    echoes -= casts;      // every cast's own event drains with the next step too
    assert.ok(echoes > 3 && echoes < 25, `${echoes} echoes of ${casts}`);
  }
  // Oakheart Bulwark: a block heals; Ironvow (3 pieces): a block hurts foes near you
  {
    const c = wear(WARRIOR, 'oakheart', 'ironvow_helm', 'ironvow_hauberk');
    const S = scene(c, { foes: 2 });
    S.u.safeUntil = 0; S.u.sheet.blockChance = 100; S.u.facing = 0;
    S.u.hp = S.u.maxHp / 2; const before = S.u.hp;
    hit(S.world, S.m, S.u, { mult: 0.01, element: 'physical', applies: [] }, {});
    assert.ok(S.u.hp > before, 'block heal');
    const I = scene(wear(WARRIOR, 'ironvow_helm', 'ironvow_hauberk', 'ironvow_shield'), { foes: 2 });
    I.u.safeUntil = 0; I.u.sheet.blockChance = 100; I.u.facing = 0;
    hit(I.world, I.m, I.u, { mult: 0.5, element: 'physical', applies: [] }, {});
    assert.ok(lost(I.ms[0]) > 0 && lost(I.ms[1]) > 0, 'block blast');
  }
  // Bramblehide Jerkin: blows taken sometimes burst with thorns
  {
    const S = scene(wear(WARRIOR, 'bramblehide'), { foes: 2 });
    S.u.safeUntil = 0;
    for (let i = 0; i < 40; i++) { S.u.hp = S.u.maxHp; hit(S.world, S.m, S.u, { mult: 1, element: 'physical', applies: [] }, {}); }
    assert.ok(lost(S.ms[1]) > 0, 'thorn burst');
  }
  // Mender's Grace: a heal leaves a barrier
  {
    const c = wear(CLERIC, 'menders_grace');
    const S = scene(c);
    S.u.mp = 999; S.u.hp = S.u.maxHp / 2;
    castSpell(S.world, S.u, 'heal', { aim: { origin: [0, 1, 0], dir: [0, 0, 1] } });
    for (let t = 0; t < 1.5; t += DT) step(S.world, DT, {});
    assert.ok(S.u.barrier > 0, 'heal shield');
  }
  // Bonecaller: one more companion
  {
    const n = c => castRow(rules, c, 'raise_skeleton')?.count;
    const nec = buildCharacter(rules, ['mage', 'mage', 'necromancer'], { seed: 3 });
    assert.equal(n(wear(nec, 'bonecaller')), (n(nec) || 1) + 1);
  }
});

test('sets switch on by pieces worn: 2 pieces their numbers, 3 their power', () => {
  const one = wear(WARRIOR, 'ravenmoor_hood'), two = wear(WARRIOR, 'ravenmoor_hood', 'ravenmoor_coat'), three = wear(WARRIOR, 'ravenmoor_hood', 'ravenmoor_coat', 'ravenmoor_treads');
  assert.equal(setBonuses(rules, one).length, 0);
  assert.ok(sheetOf(rules, two).hastePct >= sheetOf(rules, one).hastePct + 10 - 1e-9);
  assert.ok(!activePowers(rules, two).some(p => p.kind === 'chainEvery'));
  assert.ok(activePowers(rules, three).some(p => p.kind === 'chainEvery'));
  // and the card ticks the bonuses that are on
  const lines = describeItem(rules, two, two.gear.chest).lines.map(plainTerms).join(' | ');
  assert.match(lines, /✓ 2 pieces/);
  assert.match(lines, /· 3 pieces/);
});

test('elites, bosses and boss chests drop uniques; ordinary kills never do', () => {
  const count = (table, level, n) => { const r = makeRng(41); let k = 0; for (let i = 0; i < n; i++) k += rollShare(rules, table, level, r).items.filter(it => it.uniqueId).length; return k; };
  assert.ok(count('boss', 5, 300) > 40);
  assert.ok(count('elite', 5, 600) > 10);
  assert.ok(count('chest_boss', 8, 300) > 30);
  assert.equal(count('beast', 5, 400), 0);
  assert.equal(count('humanoid', 5, 400), 0);
  // near the drop's level
  const r = makeRng(42);
  for (let i = 0; i < 300; i++) for (const it of rollShare(rules, 'boss', 3, r).items) if (it.uniqueId) assert.ok(it.ilvl <= 3 + U.drops.above, `${it.name} ${it.ilvl}`);
});
