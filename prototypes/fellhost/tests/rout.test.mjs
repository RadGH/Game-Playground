// Report #276 (owner 2026-12-05): "4 foes ran away. My troops set to charge stand still. The round should have ended."
// The classic army-game rule: when every remaining foe is running (their groups routed) or gone, the field is won; and
// troops ordered to Charge ride down fleeing foes instead of standing idle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle, SIDE_PLAYER, SIDE_FOE } from '../js/sim/battle.js';

const TROOPS = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('../data/troops.json', import.meta.url))).troops).map(([id, t]) => [id, { id, ...t }]));
const field = (seed = 4) => createBattle({ seed, troops: TROOPS, hero: { x: 0, z: -50, hp: 400, atk: 20, def: 6 }, groups: [
  { side: SIDE_PLAYER, troop: 'spearman', count: 30, x: 0, z: -30, facing: 0, order: 'hold' },
  { side: SIDE_FOE, troop: 'reaver', count: 20, x: 0, z: 30, facing: Math.PI, order: 'hold', ai: false },
  { side: SIDE_FOE, troop: 'reaver_bow', count: 8, x: 20, z: 40, facing: Math.PI, order: 'hold', ai: false },
] });
const rout = (b, gid) => { b.groups[gid].morale = 0; };

test('while any foe group still stands, the battle goes on', () => {
  const b = field();
  rout(b, 1);
  for (let k = 0; k < 10; k++) b.step();
  assert.equal(b.groups[1].order, 'rout');
  assert.equal(b.result(), null, 'the bowmen still hold');
});

test('every remaining foe running = victory, at once (the runners escape)', () => {
  const b = field();
  rout(b, 1); rout(b, 2);
  b.step(); b.step();
  const r = b.result();
  assert.ok(r, 'the battle ends');
  assert.equal(r.winner, SIDE_PLAYER);
  assert.ok(r.routed > 0 && r.sides[1].alive === r.routed, `the ${r.routed} runners are counted as escaped, not killed`);
});

test('a captain still standing keeps his side in the fight even when all his troops run', () => {
  const b = field();
  rout(b, 0);
  for (let k = 0; k < 5; k++) b.step();
  assert.equal(b.result(), null, 'the hero fights on');
  b.damage(b.hero.i, 1e6, 'melee');
  b.step();
  assert.equal(b.result()?.winner, SIDE_FOE, 'hero down + troops running = the field is lost');
});

test('Charge rides down fleeing foes instead of standing still', () => {
  const b = field();
  rout(b, 1); rout(b, 2);
  b.order(0, 'charge');
  const c0 = { x: b.groups[0].x, z: b.groups[0].z };
  const foeAt = () => { let x = 0, z = 0, n = 0; for (const s of b.soldiers) if (s.side === SIDE_FOE && s.alive && !s.fled) { x += s.x; z += s.z; n++; } return n ? { x: x / n, z: z / n, n } : null; };
  const f0 = foeAt();
  const d0 = Math.hypot(f0.x - c0.x, f0.z - c0.z);
  for (let k = 0; k < 20 * 8; k++) b.step();
  const c1 = { x: b.groups[0].x, z: b.groups[0].z };
  assert.ok(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 10, `the charging group moved ${Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(1)} m`);
  const dir = ((c1.x - c0.x) * (f0.x - c0.x) + (c1.z - c0.z) * (f0.z - c0.z)) / (Math.hypot(c1.x - c0.x, c1.z - c0.z) * d0);
  assert.ok(dir > 0.7, `towards the runners (cos ${dir.toFixed(2)})`);
});

test('the same with hold: troops told to hold stay put when the foe runs', () => {
  const b = field();
  rout(b, 1); rout(b, 2);
  const c0 = { x: b.groups[0].x, z: b.groups[0].z };
  for (let k = 0; k < 20 * 5; k++) b.step();
  assert.ok(Math.hypot(b.groups[0].x - c0.x, b.groups[0].z - c0.z) < 1, 'hold means hold');
});
