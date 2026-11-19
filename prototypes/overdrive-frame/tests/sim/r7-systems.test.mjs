// Round 7 systems: part mods change how parts WORK, Frame Tuning rules + effects, skills, the repair kit, frame rules
// (perks.js) acting in a real mission, the dealer, the one-maker start. Each test moves the knob and checks the game
// changes (lessons rule 32), not that a table equals itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partsIndex, mechStats, weaponSpec } from '../../js/sim/loadout.js';
import { chipsIndex } from '../../js/sim/chips.js';
import { WEAPON_MODS, FRAME_MODS, MOD_BY_ID, rollMods, modPool, applyWeaponMods } from '../../js/sim/mods.js';
import { plainSpec } from '../../js/sim/loadout.js';
import { NODES, NODE_BY_ID, canRaise, canLower, cleanTuning, tuningPoints, pointsSpent } from '../../js/sim/tuning.js';
import { SKILLS, skillsFor, cleanSkill } from '../../js/sim/skills.js';
import { KIT_LEVELS, kitStats } from '../../js/sim/kit.js';
import { rollItem } from '../../js/sim/loot.js';
import { makeRng } from '../../js/sim/rng.js';
import { craft, upgradeKit } from '../../js/sim/craft.js';
import { createMission, stepMission, spawn } from '../../js/sim/mission.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { frameFor } from '../../js/net/mirror.js';
import { freshSave, chooseFirstFrame, upgradeSave, applyResult, needsFirstFrame } from '../../js/save.js';
import { resolveBuild, activeBuild, buildProblems } from '../../js/sim/inventory.js';
import { makeTuning } from '../../../../shared/tune.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const PARTS = J('../../../../mechkit/data/parts.json'), MAKERS = J('../../../../mechkit/data/makers.json').makers;
const CRAFTED = J('../../data/crafted.json'), CHIPS_J = J('../../data/chips.json'), RECIPES = J('../../data/recipes.json').recipes;
const T = makeTuning(J('../../data/tuning.json')), KR = J('../../data/enemies.json');
const KINDS = Object.fromEntries(Object.entries(KR).filter(([k]) => !k.startsWith('_')));
const P = partsIndex(PARTS, CRAFTED), C = chipsIndex(CHIPS_J), CHIPS = CHIPS_J.chips;
const ctx = { PARTS, MAKERS, P, CHIPS, RECIPES, MISSIONS: J('../../data/missions.json').missions };
const DATA = { P, C, KINDS, T };

const starter = (maker = 'brannoch') => { const s = chooseFirstFrame(freshSave(ctx), ctx, maker); return { s, b: resolveBuild(s, activeBuild(s), P) }; };
const arena = (build, seed = 3) => {
  const def = buildMissionDef({ id: 'r7-test', name: 'Test', map: { seed, district: 'downtown', w: 30, h: 30 }, drop: 0, waves: [], objectives: [{ id: 'x', type: 'survive', time: 999 }], tier: 1 });
  const m = frameFor(DATA, 'p1', build, 'Test');
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }] });
  S.phase = 'fight';
  return { S, m, step: (inp = {}, n = 1) => { for (let i = 0; i < n; i++) stepMission(S, { p1: inp }, 1 / 30); } };
};
const foe = (S, kind, x, z) => { const e = spawn(S, kind, x, z, { warn: 0 }); e.state = 'move'; return e; };

test('start: a new pilot owns ONE maker\'s starter frame, its chip fitted, and a Mk I repair kit', () => {
  const s0 = freshSave(ctx); assert.ok(needsFirstFrame(s0)); assert.equal(s0.items.length, 0);
  const { s, b } = starter('calyx');
  assert.equal(s.builds.length, 1); assert.ok(s.items.every(i => P[i.id].slot === 'weapon' || P[i.id].maker === 'calyx'));
  assert.ok(s.items.length <= 12, 'eight frame parts and a few weapons, not four frames');
  assert.equal(s.chips.length, 1); assert.equal(activeBuild(s).chips.length, 1);
  assert.deepEqual(buildProblems(b, P, C).errors, []);
  assert.equal(b.kit, 1); assert.equal(mechStats(b, P, C).kitLevel, 1);
});

test('mods: every weapon mod changes the spec of a weapon it fits; pools only offer what fits', () => {
  for (const mod of WEAPON_MODS) {
    const part = Object.values(P).find(p => p.slot === 'weapon' && mod.fits(plainSpec(p)));
    assert.ok(part, `some weapon fits ${mod.id}`);
    const a = weaponSpec(part), b = weaponSpec(part, { id: part.id, rarity: 'rare', rolls: [], mods: [mod.id] });
    assert.notDeepEqual({ ...a, mods: undefined }, { ...b, mods: undefined }, mod.id);
    assert.ok(b.mods.includes(mod.id));
  }
  const shield = P['slab-shield']; assert.ok(!modPool(shield, plainSpec).some(m => ['incendiary', 'split'].includes(m.id)), 'a shield never rolls damage mods');
  // the ones the owner named: a bigger blast, more projectiles, a different element
  const mortar = P['hammerfall-mortar'], rifle = P['bulwark-rifle'];
  assert.ok(weaponSpec(mortar, { id: mortar.id, rarity: 'rare', rolls: [], mods: ['wide'] }).splash > weaponSpec(mortar).splash * 1.5);
  assert.equal(weaponSpec(rifle, { id: rifle.id, rarity: 'rare', rolls: [], mods: ['split'] }).count, 3);
  assert.equal(weaponSpec(rifle, { id: rifle.id, rarity: 'rare', rolls: [], mods: ['cryo'] }).dtype, 'cryo');
});

test('mods: Rare and better always roll one, Experimental two, Commons none; same seed same mods', () => {
  const part = P['bulwark-rifle'];
  for (let i = 0; i < 50; i++) {
    assert.equal(rollMods(makeRng(i), part, 'common', plainSpec).length, 0);
    assert.equal(rollMods(makeRng(i), part, 'rare', plainSpec).length, 1);
    assert.equal(rollMods(makeRng(i), part, 'experimental', plainSpec).length, 2);
  }
  assert.deepEqual(rollItem(P, { tier: 3, seed: 77 }).mods, rollItem(P, { tier: 3, seed: 77 }).mods);
  let refinedWith = 0; for (let i = 0; i < 400; i++) refinedWith += rollMods(makeRng(i * 3 + 1), part, 'refined', plainSpec).length;
  assert.ok(refinedWith > 90 && refinedWith < 200, 'about a third of Refined parts carry a mod');
});

test('mods: frame mods become rules; a Field Kit adds a repair charge', () => {
  const { b } = starter('brannoch');
  const st0 = mechStats(b, P, C); assert.ok(!st0.rules.kitCharges);
  const b2 = { ...b, core: { ...b.core, mods: ['fieldkit', 'reactive'] } };
  const st = mechStats(b2, P, C); assert.equal(st.rules.kitCharges, 1); assert.equal(st.rules.reactive, 8);
  for (const m of FRAME_MODS) assert.ok(m.text.length > 10 && m.slots.length);
});

test('tuning: rows open with points, keystones exclude each other, take-outs keep rows legal, server check obeys points', () => {
  const pts = tuningPoints(5, 3); assert.equal(pts, 13);
  let t = {};
  assert.match(canRaise(t, 'routing', pts), /Needs 2 points/);
  t = { calibrated: 2 }; assert.equal(canRaise(t, 'routing', pts), null);
  t = { calibrated: 3, cycle: 1 }; assert.equal(canRaise(t, 'frag', pts), null);
  t.frag = 1; assert.match(canRaise(t, 'arcmesh', pts), /other keystone/);
  assert.match(canLower(t, 'cycle'), /Fragmentation needs it/);
  assert.equal(canRaise({ calibrated: 3, cycle: 3, crit: 3, servo: 3, trim: 1 }, 'weave', 13), 'No points left — rank up or fly story missions');
  const sneaky = cleanTuning({ echo: 1, calibrated: 3, routing: 2 }, 4); assert.equal(pointsSpent(sneaky), 4); assert.ok(!sneaky.echo);
  for (const n of NODES) assert.ok(n.text.length > 8 && n.fx && n.max >= 1, n.id);
});

test('tuning: nodes change the frame\'s numbers and weapons', () => {
  const { b } = starter('celerity');
  const st0 = mechStats(b, P, C), st = mechStats({ ...b, tuning: { reinforced: 3, servo: 2, expansion: 2 } }, P, C);
  assert.ok(st.hp > st0.hp * 1.1); assert.ok(st.speedMul > st0.speedMul); assert.equal(st.firmware, st0.firmware + 2);
  const frag = mechStats({ ...b, tuning: { calibrated: 3, cycle: 1, frag: 1 } }, P, C);
  const mortar = P['hammerfall-mortar'], rifle = P['bulwark-rifle'];
  assert.equal(weaponSpec(mortar, null, frag).cluster, 4, 'Fragmentation reaches every blast weapon');
  assert.equal(weaponSpec(rifle, null, frag).cluster, undefined, '…and only those');
  assert.ok(weaponSpec(rifle, null, frag).dmg === weaponSpec(rifle, null, st0).dmg, 'damage bonus lives in dmgMulAll (applied once, when firing)');
  assert.ok(frag.dmgMulAll > 1.1);
});

test('skills: open with rank; the server falls back to one the pilot owns', () => {
  assert.deepEqual(skillsFor(1).map(s => s.id), ['repulse']); assert.equal(skillsFor(5).length, 5); assert.equal(skillsFor(9).length, SKILLS.length);
  assert.equal(cleanSkill('lance', 3), 'repulse'); assert.equal(cleanSkill('dome', 3), 'dome'); assert.equal(cleanSkill('nonsense', 9), 'repulse');
});

test('repair kit: key restores 30% at Mk I, charges run out, upgrades cost and raise it', () => {
  const { b } = starter();
  const { S, m, step } = arena(b);
  step({}, 2);
  assert.equal(m.kit.n, 2); m.hp = m.hpMax * 0.4;
  step({ kit: true }); assert.ok(Math.abs(m.hp - m.hpMax * 0.7) < 1, 'heals 30%');
  assert.ok(S.events.some(e => e.type === 'kit') || m.kit.n === 1);
  m.hp = m.hpMax * 0.5; step({ kit: true }); assert.equal(m.kit.n, 1, 'a second press inside the cooldown does nothing');
  step({}, 4 * 30); step({ kit: true }); assert.equal(m.kit.n, 0); step({}, 4 * 30); m.hp = 10; step({ kit: true }); assert.equal(m.hp, 10, 'out of charges');
  assert.ok(kitStats(5).heal > kitStats(1).heal && kitStats(5).charges > kitStats(1).charges);
  assert.equal(kitStats(1, { kitCharges: 1 }).charges, 3);
  const s = freshSave(ctx); assert.equal(upgradeKit(s).ok, false, 'costs money');
  s.credits = 1e6; s.mats.alloy = 999; s.mats.exotic = 99; for (let i = 2; i <= 5; i++) assert.ok(upgradeKit(s).ok); assert.equal(s.kit, 5); assert.equal(upgradeKit(s).ok, false);
  assert.ok(KIT_LEVELS[0].heal === 0.3);
});

test('skills in a mission: repulsor pushes and stuns, the well drags enemies in, the dome cuts damage, the decoy draws enemies', () => {
  const { b } = starter();
  { const { S, m, step } = arena({ ...b, skill: 'repulse' }); m.x = 15; m.z = 15; const e = foe(S, 'swarmer', 16, 15); step({}, 1); const x0 = e.x; step({ skill: true, ax: 18, az: 15 }); step({}, 3);
    assert.ok(e.dead || e.x > x0 + 0.05, 'pushed away'); assert.ok(e.dead || e.status.shock > 0); assert.equal(m.skill.n, 0); }
  { const { S, m, step } = arena({ ...b, skill: 'well', tuning: {} }); m.x = 10; m.z = 15; m.skill = null; m.perks = false; step({}, 1);
    const sk = { ...b, skill: 'well' }; const mm = frameFor(DATA, 'p1', sk, 'x'); Object.assign(m.stats, mm.stats); m.perks = false; step({}, 1);
    const e = foe(S, 'brute', 17, 15); e.hp = e.hpMax = 1e9; step({ skill: true, ax: 16, az: 15 });
    const d0 = Math.hypot(e.x - 16, e.z - 15); step({}, 20); assert.ok(Math.hypot(e.x - 16, e.z - 15) < d0 || d0 < 0.3, 'dragged toward the well'); }
  { const { S, m, step } = arena({ ...b, skill: 'dome' }); step({}, 1); step({ skill: true }); const hp = m.hp; S.hurtPlayer(m, 1000, 'kinetic', null); assert.ok(hp - m.hp < 1000 * 0.5); }
  { const { S, m, step } = arena({ ...b, skill: 'decoy' }); m.x = 5; m.z = 5; step({}, 1); step({ skill: true, ax: 6, az: 5 }); assert.equal(S.decoys.length, 1);
    const e = foe(S, 'swarmer', 9, 5); step({}, 2); assert.equal(e.target, S.decoys[0].id, 'the decoy is the target'); }
});

test('frame rules in a mission: reactive plate blocks a hit, phase dash, shock landing, static shell, painter', () => {
  const { b } = starter();
  const withRule = (rules) => { const a = arena(b); a.step({}, 1); Object.assign(a.m.stats.rules, rules); a.m.perks = false; a.step({}, 1); return a; };
  { const { S, m } = withRule({ reactive: 8 }); const hp = m.hp; S.hurtPlayer(m, 500, 'kinetic', null); assert.equal(m.hp, hp); S.hurtPlayer(m, 500, 'kinetic', null); assert.ok(m.hp < hp); }
  { const { S, m, step } = withRule({ phase: 0.35 }); step({ qb: true, mx: 1 }); const hp = m.hp; S.hurtPlayer(m, 500, 'kinetic', null); assert.equal(m.hp, hp); }
  { const { S, m, step } = withRule({ shockland: 1 }); const e = foe(S, 'swarmer', m.x + 3, m.z); e.hp = e.hpMax = 1e6; step({ jump: true, jumpPressed: true }, 1);   // the landing pad: open ground (a rooftop would be a landing too, but not a fall)
    let landed = false; for (let i = 0; i < 90 && !landed; i++) { e.x = m.x + 0.8; e.z = m.z; step({}, 1); landed = S.events.some(v => v.type === 'shockland'); }
    assert.ok(landed && e.hp < 1e6, 'landing hurt the swarmer'); }
  { const { S, m, step } = withRule({ static: 1 }); const e = foe(S, 'swarmer', 17, 15); e.hp = e.hpMax = 1e6; let hurt = false; for (let i = 0; i < 30 && !hurt; i++) { e.x = m.x + 0.3; e.z = m.z; step({}, 1); hurt = e.hp < 1e6; } assert.ok(hurt, 'touching the shell hurts'); }
  { const { S, m, step } = withRule({ painter: 0.2 }); const e = foe(S, 'brute', 20, 20); e.hp = e.hpMax = 1e6; e.painted = S.time + 5; e.paintMul = 0.2;
    const a = S.damageEnemy(e, 100, 'energy', m.id, 0); assert.ok(Math.abs(a - 120) < 1e-6); }
});

test('a version 2 pilot keeps everything, gains the kit and a chip if they had none', () => {
  const s0 = chooseFirstFrame(freshSave(ctx), ctx, 'patchwork'); s0.v = 2; s0.chips = []; activeBuild(s0).chips = []; delete s0.kit; s0.rep = { calyx: 9000 };
  for (const b of s0.builds) { delete b.skill; delete b.tuning; }
  const s = upgradeSave(JSON.parse(JSON.stringify(s0)), ctx);
  assert.equal(s.v, 3); assert.equal(s.kit, 1); assert.equal(s.items.length, s0.items.length); assert.equal(s.rep, undefined);
  assert.equal(s.chips.length, 1); assert.equal(activeBuild(s).chips.length, 1); assert.equal(activeBuild(s).skill, 'repulse');
});

test('early crates always carry a firmware chip until the pilot has three', () => {
  const s = freshSave(ctx); s.chips = [];
  const won = { won: true, grade: 'B', pay: 1000, crates: 1, seed: 1, perPlayer: [{ id: 'p1', mats: {}, loot: [] }] };
  for (let i = 0; i < 3; i++) applyResult(s, { ...won, seed: i + 1 }, 'c-x', { ...ctx, mission: { id: 'c-x', contract: true, tier: 1 } });
  assert.ok(s.chips.length >= 3);
});

test('workshop: Rewire a mod swaps one mod; raising to Rare adds one', () => {
  const s = freshSave(ctx); s.credits = 1e6; s.mats = { scrap: 999, alloy: 999, exotic: 99 };
  const it = { uid: 'z1', id: 'bulwark-rifle', rarity: 'rare', rolls: [], mods: ['split'] }; s.items.push(it);
  const R = id => RECIPES.find(r => r.id === id);
  assert.ok(craft(s, R('remod'), { uid: 'z1', line: 0 }, { P, CHIPS, rank: 1, seed: 4 }).ok); assert.notEqual(it.mods[0], 'split'); assert.ok(MOD_BY_ID[it.mods[0]].fits(plainSpec(P['bulwark-rifle'])));
  const low = { uid: 'z2', id: 'bulwark-rifle', rarity: 'refined', rolls: [{ stat: 'damage', value: 5, pct: true }], mods: [] }; s.items.push(low);
  assert.ok(craft(s, R('upgrade-rare'), { uid: 'z2' }, { P, CHIPS, rank: 3, seed: 8 }).ok); assert.equal(low.mods.length, 1);
});

test('applyWeaponMods ignores ids it doesn\'t know (an older client, a newer save)', () => {
  const s = applyWeaponMods({ kind: 'bullet', dmg: 10, count: 1, spread: 0.03 }, ['nope', 'split']);
  assert.deepEqual(s.mods, ['split']);
});
