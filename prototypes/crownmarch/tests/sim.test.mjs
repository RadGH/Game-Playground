// The sim (js/sim/sim.js): R1's acceptance check — 200 workers path across the March without overlapping or getting
// stuck — plus formations, orders into water, a wall that reroutes units, seats without a cap, and determinism.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
await loadMarchKits();
import { createSim, formationSlots, STEP } from '../js/sim/sim.js';
import { runMarch } from '../tools/march-sim.mjs';

const spec = JSON.parse(readFileSync(new URL('../data/march.json', import.meta.url), 'utf8'));
const kinds = JSON.parse(readFileSync(new URL('../data/units.json', import.meta.url), 'utf8'));
const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v));

for (const [name, to] of [['the Black Keep (up the causeway)', [-560, -560]], ['the green before Eastmere', [590, -105]], ['over the river to the south', [300, 620]]]) {
  test(`200 workers march from the Crossing to ${name}: nobody inside anybody, nobody stuck`, { timeout: 120000 }, () => {
    const r = runMarch({ n: 200, to, secs: 900 });
    assert.equal(r.units, 200);
    assert.equal(r.stillMoving, 0, 'everyone came to a stop');
    assert.ok(r.minDist >= 0.42 * 1.9, `closest two bodies ${r.minDist} m (diameter 0.84)`);
    assert.equal(r.onBlockedCell, 0, 'nobody stands on a blocked cell');
    assert.equal(r.cannot, 0, 'nobody gave up the order');
    assert.ok(r.maxOffSlot <= 8, `farthest from its slot ${r.maxOffSlot} m`);
    assert.ok(r.standing99 < 700, `99 % standing after ${r.standing99} s`);
  });
}

test('formation slots: one per unit, apart by the spacing, on walkable ground joined to the goal', () => {
  const M = buildMarch(spec), g = M.grid;
  const goal = g.cellAt(150, 140);
  const s = formationSlots(g, goal, 120, 0.7, { spacing: 1.7, r: 0.42 });
  assert.equal(s.length, 120);
  for (let i = 0; i < s.length; i++) {
    assert.ok(!g.blockedAt(s[i].x, s[i].z, 0.42));
    for (let j = i + 1; j < s.length; j++) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) >= 1.7 * 0.9);
  }
});

test('an order into deep water goes to the nearest dry ground; seats are an open list (20 seats here)', () => {
  const M = buildMarch(spec), S = createSim({ march: M, kinds, tuning, seed: 5 });
  for (let k = 0; k < 20; k++) S.addSeat({ name: 'P' + k });
  assert.equal(S.seats.length, 20);
  const ids = [];
  for (let k = 0; k < 20; k++) ids.push(...S.spawnGroup('spearman', 3, 150 + k * 3, 140, k));
  assert.equal(new Set(S.units.map(u => u.seat)).size, 20);
  const o = S.order(ids, -100, 495);      // the middle of the Silverrun
  assert.ok(o, 'an order was made');
  assert.ok(M.grid.walkable(M.grid.cellAt(o.goal[0], o.goal[1])));
});

test('a wall built across the way reroutes the marchers; taking it down lets them through again', () => {
  const M = buildMarch(spec), S = createSim({ march: M, kinds, tuning, seed: 7 }), g = M.grid;
  S.addSeat({});
  // a short corridor: a wall north–south across open ground east of the Crossing, with the units west of it
  const wallX = -20, [wi] = g.ij(g.cellAt(wallX, 0));
  const ids = S.spawnGroup('worker', 12, -60, 0, 0);
  const cells = [];
  for (let z = -60; z <= 60; z += 4) { const [, j] = g.ij(g.cellAt(wallX, z)); cells.push(j); S.setCell(wi, j, 'wall'); }
  const crossed = () => S.units.filter(u => u.x > wallX + 2).length;
  S.order(ids, 20, 0);
  let sawInside = 0;
  for (let k = 0; k < 20 * 120; k++) { S.step(); for (const u of S.units) if (g.blockedAt(u.x, u.z, 0)) sawInside++; }
  assert.equal(sawInside, 0, 'nobody walked through the wall');
  assert.equal(crossed(), 12, 'all went round its ends');
  // back west, then a gate in the wall: shut it stays shut, open they take it
  S.order(ids, -60, 0); for (let k = 0; k < 20 * 120; k++) S.step();
  const [, gj] = g.ij(g.cellAt(wallX, 0));
  for (const dj of [-1, 0, 1]) S.setCell(wi, gj + dj, 'gate');
  S.order(ids, 20, 0);
  for (let k = 0; k < 20 * 8; k++) S.step();
  assert.equal(crossed(), 0, 'a shut gate is a wall');
  for (const dj of [-1, 0, 1]) S.setGate(wi, gj + dj, true);
  let tookGate = false;
  for (let k = 0; k < 20 * 40; k++) { S.step(); if (S.units.some(u => Math.abs(u.x - wallX) < 3 && Math.abs(u.z) < 8)) tookGate = true; }
  assert.ok(tookGate, 'they went through the open gate');
  assert.equal(crossed(), 12);
});

test('same seed and orders → the same walk, step for step', () => {
  const run = () => {
    const S = createSim({ march: buildMarch(spec), kinds, tuning, seed: 9 }); S.addSeat({});
    const ids = S.spawnGroup('worker', 40, 150, 140, 0); S.order(ids, -100, 0);
    for (let k = 0; k < 400; k++) S.step();
    return Array.from(S.snapshot());
  };
  assert.deepEqual(run(), run());
});
