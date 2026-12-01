// node --test prototypes/oathwild/tests/rules/combat.test.mjs
// The world sim: every class wins a level-appropriate fight (bot), a party clears a camp and each
// gets XP and their own corpse share, death / revive / respawn, forms, summons, taunt, sneaking,
// leashing, the horse, and the same seed giving the same fight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter, runFight, botInput } from './bot.mjs';
import { PLANS, PLAN_SKILLS, MIXES } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, castSpell, respawnPlayer, snapshot, hit } from '../../js/rules/combat.js';
import { openFor } from '../../js/rules/loot.js';
import { classDef, refundPoints, choosePath, buyNode, castRow } from '../../js/rules/classes.js';

const BASE = Object.keys(PLANS).filter(c => classDef(rules, c).tier === 'base');
const FIGHT = {
  1: [{ id: 'vale_wolf', level: 1 }],
  5: [{ id: 'road_thug', level: 5 }, { id: 'bandit_crossbow', level: 4 }],
  10: [{ id: 'skeleton_warrior', level: 10 }, { id: 'drowned_brute', level: 9 }],
};

for (const cls of BASE) for (const lvl of [1, 5]) {
  test(`${cls} level ${lvl} wins a level-appropriate fight`, () => {
    const ch = buildCharacter(rules, PLANS[cls].slice(0, lvl), { seed: 21, gearLevel: lvl > 1 ? lvl : null });
    const r = runFight(rules, [ch], FIGHT[lvl], { seed: 5 });
    assert.ok(r.won, `${cls} ${lvl}: ${JSON.stringify({ ...r, world: undefined })}`);
  });
}
for (const name of Object.keys(PLANS)) {
  test(`${name} at level 10 wins a level-appropriate fight in the Thornmere Wilds`, () => {
    const ch = buildCharacter(rules, PLANS[name], { seed: 22, gearLevel: 10, skills: PLAN_SKILLS[name] || {} });
    const r = runFight(rules, [ch], FIGHT[10], { seed: 6 });
    assert.ok(r.won, `${name}: ${JSON.stringify({ ...r, world: undefined })}`);
  });
}

test('report (information, not a rule — owner: no guard on spreading): focused vs two-class vs five-class builds', t => {
  const rows = [];
  for (const [name, plan] of [['warrior 10', PLANS.warrior], ['mage 10', PLANS.mage], ['paladin build', PLANS.paladin], ...Object.entries(MIXES)]) {
    const ch = buildCharacter(rules, plan, { seed: 23, gearLevel: 10 });
    const r = runFight(rules, [ch], [...FIGHT[10], { id: 'mountain_lion', level: 10 }], { seed: 9, maxSeconds: 180 });
    rows.push(`${name}: ${r.won ? 'won' : 'lost'} in ${r.seconds}s, health left ${r.players[0].hp}/${r.players[0].maxHp}, damage ${r.damage}`);
  }
  t.diagnostic(rows.join('\n'));
  assert.equal(rows.length, 7);
});

test('a party of four clears the bandit camp: everyone gets XP and their own corpse share', () => {
  const chars = ['warrior', 'cleric', 'mage', 'ranger'].map((c, i) => buildCharacter(rules, PLANS[c].slice(0, 4), { seed: 30 + i, gearLevel: 4 }));
  const world = createWorld(rules, { seed: 3 });
  const ps = chars.map((c, i) => addPlayer(world, c, { at: [i * 2, 0] }));
  const camp = rules.data.regions.regions.brightwater_vale.camps.bandit_camp;
  let k = 0;
  for (const sp of camp.spawns) for (let i = 0; i < sp.count; i++) spawnMonster(world, sp.id, 5, [(k++ % 3) * 2 - 2, 12], { rank: sp.rank || 'normal', camp: 'bandit_camp' });   // camp one level up (reports #192/#225 2026-12-01: heroes hit harder, a level-4 camp fell before the cleric bot landed a blow)
  const events = [];
  for (let t = 0; t < 120 && [...world.units.values()].some(u => u.kind === 'monster'); t += 0.05) {
    const inputs = Object.fromEntries(ps.map(p => [p.id, botInput(world, p)]));
    events.push(...step(world, 0.05, inputs));
  }
  assert.ok(!([...world.units.values()].some(u => u.kind === 'monster')), 'camp cleared');
  assert.ok(events.some(e => e.t === 'camp' && e.camp === 'bandit_camp' && e.cleared));
  for (const p of ps) assert.ok(events.some(e => e.t === 'xp' && e.who === p.id && e.amount > 0), `${p.id} got XP`);
  const loot = events.filter(e => e.t === 'loot');
  assert.equal(loot.length, 6);
  const boss = [...world.containers.values()].find(c => c.table === 'boss');
  const views = ps.map(p => openFor(rules, boss, p.id));
  assert.ok(views.every(v => v.allowed && v.items.length >= 2), 'every helper has their own boss loot');
});

test('downed, revived by an ally, and respawned at a shrine with a small durability cost and no gold lost', () => {
  const a = buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 40 });
  const b = buildCharacter(rules, PLANS.cleric.slice(0, 3), { seed: 41 });
  a.gold = 200;
  const world = createWorld(rules, { seed: 4 });
  const pa = addPlayer(world, a, { at: [0, 0], shrine: [50, 50] });
  const pb = addPlayer(world, b, { at: [1, 0] });
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 1.5]);
  pa.hp = 1;
  let ev = [];
  for (let i = 0; i < 80 && !pa.downed; i++) ev.push(...step(world, 0.05, {}));
  assert.ok(pa.downed, 'downed at 0 health');
  assert.ok(ev.some(e => e.t === 'downed' && e.who === pa.id));
  assert.ok(!m.threat.has(pa.id), 'monsters forget the downed');
  world.units.delete(m.id);
  for (let i = 0; i < 70; i++) ev.push(...step(world, 0.05, { [pb.id]: { revive: pa.id } }));
  assert.ok(!pa.downed && pa.hp > 0, 'revived after holding Interact');
  pa.hp = 0; pa.alive = false; pa.downed = { until: world.t + 30 };
  const before = JSON.stringify(Object.values(a.gear).map(g => g.durability ?? 100));
  const gold0 = a.gold;
  const r = respawnPlayer(world, pa.id);
  assert.equal(r.gold, 0, 'no gold is lost on death (owner report #173)');
  assert.equal(a.gold, gold0);
  assert.notEqual(JSON.stringify(Object.values(a.gear).map(g => g.durability)), before);
  assert.deepEqual([pa.x, pa.z], [50, 50]);
});

test('druid: wolf shape changes the body (a real wolf) and, with Pack Leader, calls wolves', () => {
  const ch = buildCharacter(rules, PLANS.druid, { seed: 50, paths: { druid: 'shapeshifter' } });
  // spend the druid's points by hand: wolf shape, then Pack Leader
  refundPoints(rules, ch);
  choosePath(rules, ch, 'druid', 'shapeshifter');
  for (const id of ['wolf_shape', 'pack_leader']) assert.ok(buyNode(rules, ch, 'druid', id).ok, id);   // one rank per node (2026-11-26 trees)
  const world = createWorld(rules, { seed: 5 });
  const p = addPlayer(world, ch);
  const speed = p.sheet.moveSpeed;
  castSpell(world, p, 'wolf_shape');
  const ev = step(world, 0.05, {});
  assert.equal(p.form.body.creature, 'wolf');
  assert.ok(p.sheet.moveSpeed > speed);
  assert.equal([...world.units.values()].filter(u => u.owner === p.id && u.defId === 'grove_wolf').length, 2);
  assert.ok(snapshot(world).units.find(u => u.id === p.id).body === 'wolf', 'the client is told to draw a wolf');
  world.t += 2;
  castSpell(world, p, 'wolf_shape');
  assert.equal(p.form, null);
  assert.equal([...world.units.values()].filter(u => u.owner === p.id).length, 0, 'the pack leaves with the shape');
  assert.ok(ev.length >= 0);
});

test('summoner druid: called wolves fight what attacks their owner', () => {
  const ch = buildCharacter(rules, PLANS.druid.slice(0, 5), { seed: 51, paths: { druid: 'summoner' }, gearLevel: 5 });
  const world = createWorld(rules, { seed: 6 });
  const p = addPlayer(world, ch);
  castSpell(world, p, 'call_wolf');
  const m = spawnMonster(world, 'vale_wolf', 5, [0, 6]);
  let petHits = 0;
  for (let i = 0; i < 300 && m.alive; i++) for (const e of step(world, 0.05, {})) if (e.t === 'hit' && world.units.get(e.from)?.owner === p.id) petHits++;
  assert.ok(petHits > 0);
});

test('threat: a monster turns on whoever hurts it most, and healing draws it too (no class has a pure taunt since 2026-11-26)', () => {
  const tank = buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 60 });
  const mage = buildCharacter(rules, PLANS.mage.slice(0, 5), { seed: 61 });
  const healer = buildCharacter(rules, PLANS.cleric.slice(0, 5), { seed: 62 });
  const world = createWorld(rules, { seed: 7 });
  const pt = addPlayer(world, tank, { at: [0, 0] });
  const pm = addPlayer(world, mage, { at: [6, 0] });
  const ph = addPlayer(world, healer, { at: [-6, 0] });
  const m = spawnMonster(world, 'road_thug', 5, [6, 3]);
  m.hp = m.maxHp = 1e6;
  hit(world, pm, m, { mult: 1, element: 'arcane', applies: [] }, { basic: true, powerRange: [20, 20] });
  step(world, 0.05, {});
  assert.equal(m.targetId, pm.id, 'the first one to hurt it');
  for (let i = 0; i < 5; i++) hit(world, pt, m, { mult: 1, element: 'physical', applies: [] }, { basic: true, powerRange: [60, 60] });
  for (let i = 0; i < 30; i++) step(world, 0.05, {});
  assert.equal(m.targetId, pt.id, 'the warrior hurt it far more: it turns on him');
  const before = m.threat.get(ph.id) || 0;
  pt.hp = 1;
  castSpell(world, ph, Object.keys(healer.bar.reduce((o, id) => (o[id] = 1, o), {})).find(id => { const r = castRow(rules, healer, id); return r && (r.heal || r.healPower) && !r.mult; }) || healer.bar[0], { aim: { dir: [1, 0, 0] } });
  step(world, 0.05, {});
  assert.ok((m.threat.get(ph.id) || 0) > before, 'healing the warrior put the healer on its list');
});

test('sneaking: an enemy notices you from much closer in', () => {
  const ch = buildCharacter(rules, PLANS.rogue.slice(0, 3), { seed: 70 });
  const world = createWorld(rules, { seed: 8 });
  const p = addPlayer(world, ch, { at: [0, 0] });
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 15]);
  step(world, 0.05, { [p.id]: { sneak: true } });
  assert.ok(!m.threat?.size, 'not noticed while sneaking at 15 m');
  step(world, 0.05, { [p.id]: { sneak: false } });
  assert.ok(m.threat?.has(p.id), 'noticed when standing up');
});

test('a monster dragged past its leash walks home and cannot be hurt until it gets there', () => {
  const ch = buildCharacter(rules, PLANS.ranger.slice(0, 3), { seed: 80 });
  const world = createWorld(rules, { seed: 9 });
  const p = addPlayer(world, ch, { at: [0, 0] });
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 5]);
  step(world, 0.05, {});
  m.x = 0; m.z = 60; p.z = 61;
  const ev = step(world, 0.05, {});
  assert.ok(ev.some(e => e.t === 'leash'));
  assert.ok(m.returning);
  assert.equal(hit(world, p, m, { mult: 1, applies: [] }, { basic: true, powerRange: [10, 10] }), null);
  for (let i = 0; i < 400 && m.returning; i++) step(world, 0.05, {});
  assert.ok(!m.returning && m.hp === m.maxHp);
});

test('the horse makes you faster, and a hit throws you off', () => {
  const ch = buildCharacter(rules, PLANS.warrior.slice(0, 2), { seed: 90 });
  ch.horse = true;
  const world = createWorld(rules, { seed: 10 });
  const p = addPlayer(world, ch, { at: [0, 0] });
  step(world, 0.05, { [p.id]: { mount: true } });
  assert.ok(p.mounted);
  const z0 = p.z;
  step(world, 0.5, { [p.id]: { move: { x: 0, z: 1 } } });
  assert.ok(p.z - z0 > p.sheet.moveSpeed * 0.5 * 1.5);
  const m = spawnMonster(world, 'vale_wolf', 2, [0, p.z + 1]);
  hit(world, m, p, { mult: 1, applies: [] }, { basic: true });
  assert.equal(p.mounted, false);
});

test('the same seed gives the same fight, event for event', () => {
  const run = () => {
    const ch = buildCharacter(rules, PLANS.paladin, { seed: 99, gearLevel: 10 });
    const r = runFight(rules, [ch], FIGHT[10], { seed: 12 });
    return JSON.stringify([r.seconds, r.damage, r.taken]);
  };
  assert.equal(run(), run());
});

test('stamina: walking is free (no run any more), a dodge spends it and the roll avoids a hit', () => {
  const ch = buildCharacter(rules, PLANS.rogue.slice(0, 2), { seed: 91 });
  const world = createWorld(rules, { seed: 11 });
  const p = addPlayer(world, ch);
  const full = p.stamina;
  const x0 = p.x;
  step(world, 0.05, { [p.id]: { move: { x: 1, z: 0 }, sprint: true } });      // an old client's sprint: ignored
  assert.equal(p.stamina, full, 'no stamina spent walking');
  assert.ok(Math.abs((p.x - x0) - p.sheet.moveSpeed * 0.05) < 1e-6, 'plain walking speed');
  step(world, 0.05, { [p.id]: { dodge: true, move: { x: 1, z: 0 } } });
  assert.ok(p.stamina < full);
  const m = spawnMonster(world, 'vale_wolf', 2, [p.x, p.z + 1]);
  assert.equal(hit(world, m, p, { mult: 1, applies: [] }, { basic: true }), null, 'inside the roll');
});

test('camps and roamers spawn at their region levels', async () => {
  const { spawnCamp, spawnRoamers } = await import('../../js/rules/combat.js');
  const world = createWorld(rules, { seed: 13 });
  const barrow = spawnCamp(world, 'barrow');
  assert.equal(barrow.length, 8);
  // the camp's own band (data/regions.json), the boss at its top — read off the data, not pinned (the map went 1-5)
  const band = rules.data.regions.regions.thornmere_wilds.camps.barrow.levels;
  for (const m of barrow) assert.ok(m.level >= band[0] && m.level <= band[1], `${m.defId} ${m.level}`);
  assert.equal(barrow.find(m => m.rank === 'boss').level, band[1]);
  assert.equal(world.camps.barrow, 8);
  const roam = spawnRoamers(world, 'brightwater_vale', [0, 0], { packs: 4 });
  assert.ok(roam.length >= 4);
  for (const m of roam) assert.ok(m.level >= 1 && m.level <= 5);
});
