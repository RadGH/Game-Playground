// R2: map sizes and kinds (and, as R2 grows: cloud save summaries, the chronicle, winter, caravans).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, tuning, run } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { generateWorld, standable } from '../js/sim/world.js';
import { findPath } from '../js/sim/path.js';
import { setMapSize, SIZES, F, W, D, idx, xOf, zOf } from '../js/sim/consts.js';
import { fluidTotal } from '../js/sim/fluid.js';

after(() => setMapSize(40));

test('every map kind at every size: a wagon on dry ground, joined to the road, caverns, magma', () => {
  for (const size of Object.values(SIZES)) for (const kind of ['valley', 'lake', 'volcano']) {
    setMapSize(size);
    const g = generateWorld(17, { kind });
    assert.ok(g.spots.wagon >= 0 && standable(g, g.spots.wagon), `${kind} ${size}: wagon`);
    assert.ok(findPath(g, g.spots.wagon, c => c === g.spots.roadEast || c === g.spots.roadWest, { maxNodes: 60000 }), `${kind} ${size}: wagon to the road`);
    assert.ok(g.spots.cavern.length > 30 && g.spots.magma.length > 10, `${kind} ${size}: caverns and magma`);
    assert.equal(g.mat.length, size * size * 10);
  }
});

test('the lake shore keeps its lake; the fire mountain has lava in its crater', () => {
  setMapSize(40);
  const lake = generateWorld(5, { kind: 'lake' });
  assert.ok(fluidTotal(lake, F.WATER) > 2000, 'a wide lake');
  const v = generateWorld(5, { kind: 'volcano' });
  assert.ok(v.spots.crater.length > 6, 'a crater of lava');
  let high = 0; for (const c of v.spots.crater) if (c >= 0 && Math.floor(c / (W * D)) >= 6) high++;
  assert.ok(high > 0, 'lava near the top of the mountain');
});

test('a large settlement plays and its size survives a save', () => {
  const sim = createSim(loadData(), tuning()); sim.newGame({ seed: 3, size: 64, kind: 'volcano' });
  assert.equal(sim.S.size, 64);
  run(sim, 400);
  const sv = JSON.parse(JSON.stringify(sim.save()));
  setMapSize(40);
  const sim2 = createSim(loadData(), tuning()); sim2.load(sv);
  assert.equal(sim2.S.size, 64); assert.equal(sim2.S.kind, 'volcano'); assert.equal(W, 64);
  assert.deepEqual([...sim2.S.g.mat], [...sim.S.g.mat]);
  run(sim2, 200);
  setMapSize(40);
});
