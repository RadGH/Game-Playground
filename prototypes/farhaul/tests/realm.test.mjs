// Farhaul H0 — the 8 km realm: the size constant, new worlds remember it, an H1 world (32 km) moves onto it.
//   node --test prototypes/farhaul/tests/realm.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REALM_SIZE, moveToRealm } from '../js/sim/world.js';
import { exportSave, importSave } from '../js/sim/save.js';
import { loadData } from './helpers.mjs';
import { busyWorld } from './fixtures/busy-world.mjs';
import { createSim } from '../js/sim/sim.js';

const data = loadData();
const sim = createSim(data);

test('the realm is 8 km and a new world remembers it', () => {
  assert.equal(REALM_SIZE, 8192);
  const s = sim.newWorld({ seed: 4, realmSize: REALM_SIZE, landing: [4000, 30, 4100] });
  assert.equal(s.world.realmSize, 8192);
  assert.equal(moveToRealm(s, { size: REALM_SIZE, landing: [1, 2, 3] }), false, 'same size: nothing moves');
  assert.deepEqual(s.world.landing, [4000, 30, 4100]);
  assert.equal(importSave(data, exportSave(s, { savedAt: 1 })).world.realmSize, 8192);
});

test('an H1 world (32 km, no realmSize) wakes at the new Landing with everything it owned', () => {
  const b = busyWorld(), s = b.state ?? b;
  delete s.world.realmSize;
  const bags = JSON.stringify(Object.values(s.players).map(p => [p.bag, p.belt, p.level, p.xp]));
  const goods = JSON.stringify([s.drops.map(d => [d.item, d.n]), s.sacks.map(k => k.slots), Object.values(s.containers).map(c => c.slots)]);
  const landing = [4100, 42, 3990];
  assert.equal(moveToRealm(s, { size: REALM_SIZE, landing }), true);
  assert.equal(s.world.realmSize, REALM_SIZE);
  assert.deepEqual(s.world.landing, landing);
  for (const p of Object.values(s.players)) { assert.deepEqual(p.at, landing); assert.equal(p.bed, null); }
  for (const t of [...s.drops, ...s.sacks, ...Object.values(s.containers)]) assert.ok(Math.hypot(t.at[0] - landing[0], t.at[2] - landing[2]) < 2, 'beside the Landing');
  assert.equal(JSON.stringify(Object.values(s.players).map(p => [p.bag, p.belt, p.level, p.xp])), bags, 'nothing carried is lost');
  assert.equal(JSON.stringify([s.drops.map(d => [d.item, d.n]), s.sacks.map(k => k.slots), Object.values(s.containers).map(c => c.slots)]), goods, 'nothing stored is lost');
  assert.deepEqual(s.felled, []); assert.deepEqual(s.piles, {}); assert.deepEqual(s.trees, {});
});
