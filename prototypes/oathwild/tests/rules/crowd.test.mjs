// Owner 2026-11-30: "boars move through each other … I try to fix it each game … companions try to stay in front in a
// formation". The sim runs every monster and companion move through the Crowd Kit (playground shared/crowd.js):
// bodies never overlap, two walking at each other step round, a hero is never pushed, idle companions hold slots
// AHEAD of their walking hero and come back after a fight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, step, setCompanionFormation } from '../../js/rules/combat.js';

const STEP = 1 / 20;
const body = u => (u.scale || 1) * 0.5;
function closest(list) {
  let m = Infinity;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z) / (body(list[i]) + body(list[j])));
  return m;
}

test('a pack of boars wandering at one home never stands inside each other; two walking at each other step round', () => {
  const world = createWorld(rules, { seed: 3 });
  const boars = [];
  for (let i = 0; i < 8; i++) { const m = spawnMonster(world, 'bristleback', 2, [i * 0.3, 0], { home: [0, 0] }); m.aggroRange = 0; m.wander = 6; boars.push(m); }
  // a hero close enough that they think (monsters far from everyone sleep), too far to bother them
  const ch = buildCharacter(rules, PLANS.druid.slice(0, 2), { seed: 1 });
  const u = addPlayer(world, ch, { at: [0, 30] }); u.sneaking = true;
  let worst = Infinity;
  for (let i = 0; i < 20 * 40; i++) { step(world, STEP, {}); if (i > 10) worst = Math.min(worst, closest(boars)); }
  assert.ok(worst >= 0.95, `closest two came to ${worst.toFixed(2)} of touching`);
  // head-on: two sent straight at each other's spot
  const [a, b] = boars;
  a.x = -6; a.z = 10; b.x = 6; b.z = 10.02; a.wanderTo = { x: 6, z: 10 }; b.wanderTo = { x: -6, z: 10 }; a.wanderWait = b.wanderWait = 0; a.home = { x: 0, z: 10 }; b.home = { x: 0, z: 10 };
  let pair = Infinity;
  for (let i = 0; i < 20 * 12; i++) { step(world, STEP, {}); pair = Math.min(pair, closest([a, b])); }
  assert.ok(pair >= 0.95, `head-on: closest ${pair.toFixed(2)} of touching`);
});

test('a hero is never pushed by the crowd; monsters chasing it still reach it', () => {
  const world = createWorld(rules, { seed: 4 });
  const ch = buildCharacter(rules, PLANS.druid.slice(0, 2), { seed: 1 });
  const u = addPlayer(world, ch, { at: [0, 0] });
  const ms = [0, 1, 2].map(i => { const m = spawnMonster(world, 'road_thug', 1, [i - 1, 6]); m.dmg = [0, 0]; m.attackEvery = 1e6; m.specials = null; return m; });
  for (let i = 0; i < 20 * 6; i++) step(world, STEP, { [u.id]: {} });
  assert.deepEqual([u.x, u.z], [0, 0], 'the hero stands where it stood');
  for (const m of ms) assert.ok(Math.hypot(m.x, m.z) < (m.reach || 2.2) + 0.8, `a monster reached the hero (${Math.hypot(m.x, m.z).toFixed(2)} m)`);
  assert.ok(closest(ms) >= 0.95, 'and they did not pile into one spot');
});

test('called wolves hold slots IN FRONT of their walking hero (proactive formation) and can be switched behind', () => {
  const world = createWorld(rules, { seed: 7 });
  const ch = buildCharacter(rules, PLANS.druid.slice(0, 6), { seed: 1, gearLevel: 6 });
  for (const n of ['wolf_shape', 'bear_shape', 'cat_shape', 'call_wolf']) ch.nodes[`druid/${n}`] = 1;
  ch.bar = ['thorn_blast', 'wolf_shape', 'grasping_roots', 'bear_shape', 'call_wolf', null, null, null];
  const u = addPlayer(world, ch, { at: [0, 0] });
  u.mp = u.maxMp = 1e4; u.stamina = u.maxStamina = 1e4;
  world.dt = STEP;
  step(world, STEP, { [u.id]: { cast: { spell: 'call_wolf' }, aim: { dir: [0, 0, 1] } } });
  for (let i = 0; i < 40; i++) step(world, STEP, {});   // (the call takes a moment)
  const pets = () => [...world.units.values()].filter(p => p.owner === u.id && p.alive);
  assert.ok(pets().length >= 1, 'a wolf came');
  let ahead = 0, n = 0;
  for (let i = 0; i < 20 * 10; i++) {
    step(world, STEP, { [u.id]: { move: { x: 0, z: 1 } } });
    if (i > 20 * 4) for (const p of pets()) { n++; if (p.z > u.z + 0.5) ahead++; }
  }
  assert.ok(u.z > 15, `the hero walked (${u.z.toFixed(1)} m)`);
  assert.ok(ahead / n > 0.9, `wolves ahead of the walking hero ${(ahead / n * 100).toFixed(0)}% of the time`);
  assert.ok(closest([u, ...pets()]) >= 0.95, 'nobody inside the hero');
  setCompanionFormation(world, u.id, { mode: 'behind' });
  let behind = 0; n = 0;
  for (let i = 0; i < 20 * 8; i++) {
    step(world, STEP, { [u.id]: { move: { x: 0, z: 1 } } });
    if (i > 20 * 4) for (const p of pets()) { n++; if (p.z < u.z - 0.5) behind++; }
  }
  assert.ok(behind / n > 0.9, `behind mode: wolves behind ${(behind / n * 100).toFixed(0)}% of the time`);
});
