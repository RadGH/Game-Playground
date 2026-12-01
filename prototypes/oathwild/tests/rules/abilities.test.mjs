// node --test prototypes/oathwild/tests/rules/abilities.test.mjs
// Owner reports 2026-11-29..12-01 on ability damage and casting feel:
//   #192 "All of my abilities do less damage than a regular auto attack … cleave, whirlwind etc should do MORE damage
//        than an auto attack … activating an ability should be higher priority than auto attacking, but it often gets
//        stuck … More player damage! More ability damage! More weapon damage!"
//   #225 "Basic starting weapon does more damage than fireball, double fireball dmg"   #228 "a very good sword … just better"
//   #198 "If a spell is over 75% finished casting and you move, it should have forgiveness and allow the spell to finish"
// Numbers: data/combat.json `abilities` and `casting` (forgiveShare, queueSeconds); tools/sim-press.mjs prints them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS, PLAN_SKILLS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, weaponWeight } from '../../js/rules/combat.js';
import { castRow } from '../../js/rules/classes.js';
import { castSteps, channelSteps, castForgiven } from '../../js/rules/casting.js';
import { createPredictor } from '../../js/client/play/predict.js';
import { pressReport } from '../../tools/sim-press.mjs';

const C = rules.data.combat, STEP = 1 / 20, AIM = { dir: [0, 0, 1] };
const flat = { settle: (a, b) => ({ x: b.x, z: b.z }) };

test('every damaging ability press out-hits one weapon blow (bot builds, levels 1 / 5 / 10)', () => {
  for (const cls of ['warrior', 'paladin', 'rogue', 'ranger', 'mage', 'cleric', 'spellblade']) {
    for (const L of [1, 5, 10]) {
      const r = pressReport(rules, PLANS[cls], L, { tries: 3, skills: PLAN_SKILLS[cls] });
      for (const row of r.rows) assert.ok(row.ratio > 1, `${cls} L${L} ${row.name}: ${row.press} vs a ${r.weapon} blow of ${r.auto} (x${row.ratio})`);
    }
  }
});

test('a great axe (weight 2 a swing) no longer out-hits Cleave or Light Hammer (the owner\'s level-8 paladin, #192)', () => {
  const ch = buildCharacter(rules, PLANS.paladin.slice(0, 8), { seed: 11, gearLevel: 8, gearRarity: 'magic' });
  const axe = rules.rpg.loot.generate('axe2h', 'magic', 'high', { rng: () => 0.5, ilvl: 8, level: 8, raw: true });
  assert.ok(axe, 'a great axe');
  ch.gear.weapon = axe; delete ch.gear.offhand;
  assert.ok(weaponWeight(axe) >= 1.5, `great axe weight ${weaponWeight(axe)}`);
  const r = pressReport(rules, null, 8, { char: ch, tries: 4 });
  for (const row of r.rows) assert.ok(row.ratio >= 1.4, `${row.name} ${row.press} vs a swing of ${r.auto} (x${row.ratio})`);
});

test('Fireball: twice the old hit — a level-1 mage\'s Fireball is over 3x a staff attack (it was 2.2x)', () => {
  const r = pressReport(rules, PLANS.mage, 1, { tries: 6 });
  const fb = r.rows.find(x => x.id === 'fireball');
  assert.ok(fb && fb.ratio >= 3, `Fireball x${fb?.ratio}`);
  // the built row carries the mage tree's power 0.7: 2.4 x 0.7 = 1.68 (was 1.8 x 0.7 = 1.26), x ability power 1.5
  assert.ok(Math.abs(C.abilities.abilityPower * rules.data.spells.spells.fireball.mult / (1.8 * 0.7) - 2) < 1e-6, 'twice the hit it had');
});

test('a good sword makes a hybrid\'s spells better too: a spell hit is never below a weapon blow x spellFloor (#228)', () => {
  const lo = pressReport(rules, PLANS.spellblade, 5, { tries: 4 });
  const ch = buildCharacter(rules, PLANS.spellblade.slice(0, 5), { seed: 11, gearLevel: 5, gearRarity: 'magic' });
  ch.gear.weapon = rules.rpg.loot.generate('longsword', 'rare', 'high', { rng: () => 0.9, ilvl: 10, level: 10, raw: true });
  const hi = pressReport(rules, null, 5, { char: ch, tries: 4 });
  const f0 = lo.rows.find(x => x.id === 'fireball'), f1 = hi.rows.find(x => x.id === 'fireball');
  assert.ok(f0 && f1 && f1.press > f0.press * 1.3, `Fireball ${f0?.press} with a level-5 sword -> ${f1?.press} with a level-10 rare`);
  assert.ok(f1.ratio > 1, `still more than one swing of the better sword (x${f1.ratio})`);
});

// ---------------------------------------------------------------- cast forgiveness (#198)

function mage(lvl = 6) {
  const c = buildCharacter(rules, PLANS.mage.slice(0, lvl), { seed: 3, gearLevel: lvl, gearRarity: 'normal' });
  for (const k of Object.keys(c.nodes)) if (/walking_cast/.test(k)) delete c.nodes[k];
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, c, { at: [0, 0] });
  u.mp = u.maxMp = 1e4;
  return { world, u, c };
}
const go = (S, input = {}) => step(S.world, STEP, { [S.u.id]: { aim: AIM, ...input } });

test('castForgiven: from forgiveShare (75%) of the wind-up on', () => {
  assert.equal(C.casting.forgiveShare, 0.75);
  assert.equal(castForgiven(C.casting, 5, 16), false);   // 11/16 = 69%
  assert.equal(castForgiven(C.casting, 4, 16), true);    // 12/16 = 75%
  assert.equal(castForgiven(C.casting, 0, 16), false);
  assert.equal(castForgiven({}, 1, 16), false);
});

test('moving at 75%+ of a wind-up: you walk at full speed and the spell still goes off; earlier, it stops', () => {
  for (const [wait, goesOff] of [[13, true], [6, false]]) {
    const S = mage();
    const total = castSteps(castRow(rules, S.c, 'fireball'), S.u.sheet, STEP);
    go(S, { cast: { spell: 'fireball' } });
    assert.equal(S.u.casting?.total, total);
    for (let i = 0; i < wait; i++) go(S);
    const x0 = S.u.x;
    let fired = false, stopped = false;
    for (let i = 0; i < 8; i++) for (const e of go(S, { move: { x: 1, z: 0 } })) { if (e.t === 'cast' && e.spell === 'fireball') fired = true; if (e.t === 'castEnd' && e.why === 'moved') stopped = true; }
    assert.equal(fired, goesOff, `after ${wait}/${total} steps: ${goesOff ? 'goes off' : 'stopped'}`);
    assert.equal(stopped, !goesOff);
    assert.ok(S.u.x - x0 > 8 * STEP * S.u.sheet.moveSpeed * 0.5, 'walked (at speed) either way');
  }
});

test('the browser predicts the same forgiveness: position and wind-up step for step', () => {
  const S = mage();
  const P = createPredictor({ ground: flat, combat: C }); P.reset(S.u.x, S.u.z);
  const R = { x: 1, z: 0 };
  const script = [{ cast: { spell: 'fireball' } }, ...Array(13).fill({}), ...Array(6).fill({ move: R }), ...Array(30).fill({}),
    { cast: { spell: 'fireball' } }, ...Array(5).fill({}), ...Array(4).fill({ move: R })];
  const sent = [];
  for (let i = 0; i < script.length; i++) {
    const s = script[i];
    const row = s.cast ? castRow(rules, S.c, s.cast.spell) : null;
    const willStart = row && !(S.u.cooldowns[s.cast.spell] > S.world.t);
    step(S.world, STEP, { [S.u.id]: { aim: AIM, move: s.move || null, cast: s.cast || null } });
    P.step(s.move || { x: 0, z: 0 }, { canMove: true, speed: S.u.sheet.moveSpeed, stamina: 1000, facingDir: { x: 0, z: 1 },
      cast: willStart ? { spell: s.cast.spell, steps: castSteps(row, S.u.sheet, STEP), chan: channelSteps(row, STEP) } : null, castMove: 0 }, STEP);
    sent.push({ q: P.state.q, sw: Math.max(-1, S.u.swingAt - S.world.t), sl: S.u.actSlow, se: S.u.swingEvery, cast: { cs: S.u.casting?.steps || 0, cc: S.u.channel?.steps || 0, cn: S.u.casting?.chan || 0 } });
    if (sent.length > 3) { const x = sent[sent.length - 4]; P.syncAct(x.q, x.sw, x.sl, x.se, x.cast); }
    assert.ok(Math.hypot(S.u.x - P.state.x, S.u.z - P.state.z) < 1e-6, `step ${i}: position`);
    assert.equal(P.state.cs, S.u.casting?.steps || 0, `step ${i}: wind-up steps`);
  }
});

// ---------------------------------------------------------------- the press beats the swing (#192)

test('an ability pressed just before it is ready is held and cast the moment it is; the weapon waits for it', () => {
  const ch = buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 11, gearLevel: 5, gearRarity: 'magic' });
  const world = createWorld(rules, { seed: 2 });
  const u = addPlayer(world, ch, { at: [0, 0] });
  u.mp = u.maxMp = 1e4;
  const m = spawnMonster(world, 'road_thug', 5, [0, 2]);
  m.maxHp = m.hp = 1e9; m.speed = 0; m.dmg = [0, 0]; m.windupSeconds = 999;
  const slot = (ch.bar || []).indexOf('cleave');
  assert.ok(slot >= 0, 'Cleave on the bar');
  const tick = input => step(world, STEP, { [u.id]: { aim: AIM, attack: true, ...input } });
  tick({ cast: { slot } });
  assert.ok(u.cooldowns.cleave > world.t, 'Cleave went off');
  // wait until it is 0.3 s from ready, press once (no repeat), keep swinging
  while (u.cooldowns.cleave - world.t > 0.3) tick();
  const ready = u.cooldowns.cleave;
  let castAt = null, refused = false;
  for (const e of tick({ cast: { slot } })) if (e.t === 'refused') refused = true;
  for (let i = 0; i < 20 && castAt == null; i++) for (const e of tick()) if (e.t === 'cast' && e.spell === 'cleave') castAt = world.t;
  assert.ok(!refused, 'not refused');
  assert.ok(castAt != null && castAt - ready < STEP + 1e-9, `cast on time (ready ${ready.toFixed(2)}, cast ${castAt})`);
});

// ---------------------------------------------------------------- the blow lands on the swing's contact (#215)

test('a weapon swing deals its blow on the contact moment (not when it starts), sooner for a faster weapon', () => {
  const contactOf = base => {
    const ch = buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 11, gearLevel: 5, gearRarity: 'normal' });
    ch.gear.weapon = rules.rpg.loot.generate(base, 'normal', 'medium', { rng: () => 0.5, ilvl: 5, level: 5, raw: true });
    delete ch.gear.offhand;
    const world = createWorld(rules, { seed: 2 });
    const u = addPlayer(world, ch, { at: [0, 0] });
    const m = spawnMonster(world, 'road_thug', 5, [0, 1.6]);
    m.maxHp = m.hp = 1e9; m.speed = 0; m.dmg = [0, 0]; m.windupSeconds = 999; m.aggroRange = 0;
    const first = step(world, STEP, { [u.id]: { aim: AIM, attack: true } });
    const sw = first.find(e => e.t === 'swing' && e.who === u.id);
    assert.ok(sw, `${base}: a swing event`);
    assert.ok(!first.some(e => e.t === 'hit' && e.from === u.id), `${base}: no damage the moment the swing starts`);
    const t0 = world.t;
    for (let i = 0; i < 20; i++) for (const e of step(world, STEP, { [u.id]: { aim: AIM } })) if (e.t === 'hit' && e.from === u.id) return { hitIn: sw.hitIn, landed: world.t - t0 };
    assert.fail(`${base}: never landed`);
  };
  const axe = contactOf('axe2h'), dagger = contactOf('dagger');
  assert.ok(Math.abs(axe.landed - axe.hitIn) <= STEP + 1e-9, `great axe lands on its contact (${axe.landed.toFixed(2)} vs ${axe.hitIn})`);
  assert.ok(axe.hitIn >= 0.4, `a great axe's contact ${axe.hitIn}`);
  assert.ok(dagger.hitIn < axe.hitIn, `a dagger lands sooner (${dagger.hitIn} < ${axe.hitIn})`);
});

// ---------------------------------------------------------------- elements (#201, #235)

test('holy hits undead 50% harder; a water elemental resists ice and takes extra fire; nothing is ever immune', async () => {
  const { elementK, elementLines } = await import('../../js/rules/elements.js');
  const world = createWorld(rules, { seed: 2 });
  const skel = spawnMonster(world, 'skeleton_warrior', 5, [0, 0]), water = spawnMonster(world, 'water_elemental', 5, [4, 0]), thug = spawnMonster(world, 'road_thug', 5, [8, 0]);
  assert.equal(elementK(rules, skel, 'holy'), 1.5);
  assert.equal(elementK(rules, water, 'ice'), 0.5);
  assert.equal(elementK(rules, water, 'fire'), 1.5);
  assert.equal(elementK(rules, thug, 'holy'), 1, 'a plain bandit: no change');
  for (const id of Object.keys(rules.data.monsters.monsters)) for (const el of ['physical', 'fire', 'ice', 'lightning', 'holy', 'shadow', 'arcane', 'nature', 'poison']) {
    const k = elementK(rules, { defId: id, kind: 'monster' }, el);
    assert.ok(k >= 0.5 && k <= 2, `${id} ${el}: x${k} (never immune, never absurd)`);
  }
  assert.deepEqual(elementLines(rules, 'water_elemental').map(l => l.name), ['Weak to fire, lightning', 'Resists poison, ice']);
  // dealt in the world sim: the same hero's Sunlance (holy) on a skeleton vs on a bandit of the same level, armour off
  const ch = buildCharacter(rules, PLANS.cleric.slice(0, 5), { seed: 11, gearLevel: 5 });
  const dealt = id => {
    const w = createWorld(rules, { seed: 9 });
    const u = addPlayer(w, ch, { at: [0, 0] }); u.mp = u.maxMp = 1e4;
    const m = spawnMonster(w, id, 5, [0, 6]); m.maxHp = m.hp = 1e9; m.armor = 0; m.magicResist = 0; m.speed = 0; m.dmg = [0, 0]; m.aggroRange = 0;
    let sum = 0, ek = null;
    step(w, STEP, { [u.id]: { aim: AIM, cast: { spell: 'sunlance' } } });
    for (let i = 0; i < 60; i++) for (const e of step(w, STEP, { [u.id]: { aim: AIM } })) if (e.t === 'hit' && e.from === u.id && e.spell === 'sunlance') { sum += e.amount; ek = e.ek ?? ek; }
    return { sum, ek };
  };
  const a = dealt('skeleton_warrior'), b = dealt('road_thug');
  assert.equal(a.ek, 1.5, 'the hit says it struck a weakness');
  assert.ok(a.sum > b.sum * 1.3, `Sunlance on a skeleton ${a.sum} vs a bandit ${b.sum}`);
});
