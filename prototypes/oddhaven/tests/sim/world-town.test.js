// The sim on the real map from js/world, not the fake town.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, run, ticksFor, problems, createStuckWatch } from './helpers.js';
import { createSim } from '../../js/sim/index.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { buildWorld } from '../../js/world/build-world.js';

const world = buildWorld(FIRST_MAP), data = loadData(), town = townFromWorld(world, data.buildings);

test('the real map converts: every road, every building, and every shell has a job', () => {
  assert.equal(town.edges.length, world.roads.length);
  assert.equal(town.buildings.length, world.buildings.length + world.blocks.filter(b => b.style === 'park').length);
  for (const b of town.buildings) assert.ok(data.buildings.kinds[b.kind], b.kind);
});

test('300 people live five days on the real map: nobody stuck, every rule holds, and cars use the real road', () => {
  const sim = createSim({ seed: 3, data, town }), c = sim.context, hourly = c.clock.ticks(60), watch = createStuckWatch(sim);
  assert.equal(sim.state.people.length, 300);
  for (const b of c.places) assert.ok(c.roads.nodeIndex.has(b.node));
  for (let i = 0; i < ticksFor(sim, 5); i++) {
    sim.tick(); sim.drainEvents();
    if (i % hourly === 0) { watch.check(); assert.deepEqual(problems(sim), []); }
  }
  assert.deepEqual(watch.found.slice(0, 10), []);
  assert.ok(sim.state.stats.trips > 300);
  const paid = sim.state.people.filter(p => p.job && p.shifts > 0).length, workers = sim.state.people.filter(p => p.job).length;
  assert.ok(paid > workers * 0.9, `${paid} of ${workers}`);
});

test('park a truck on the real bridge: traffic keeps flowing', () => {
  const sim = createSim({ seed: 2, data, town }), c = sim.context, b = world.bridge;
  run(sim, c.clock.ticks(30));
  // The bridge's ends are point numbers on the county road; the obstacle wants metres along it.
  const road = world.roads.find(r => r.id === b.road), mid = Math.round((b.from + b.to) / 2);
  let pos = 0;
  for (let i = 1; i <= mid; i++) pos += Math.hypot(road.pts[i][0] - road.pts[i - 1][0], road.pts[i][1] - road.pts[i - 1][1]);
  sim.tick([{ kind: 'placeObstacle', edge: b.road, pos }]);
  let worst = 0, before = sim.state.stats.trips;
  for (let i = 0; i < ticksFor(sim, 1); i++) { sim.tick(); sim.drainEvents(); for (const t of sim.state.trips) worst = Math.max(worst, t.stuck); }
  assert.ok(worst <= c.clock.seconds(c.k.traffic.resetSeconds) + 2, `a car sat for ${worst} ticks`);
  assert.ok(sim.state.stats.trips - before > 100);
  assert.ok(sim.state.stats.resets > 0, 'the truck did stop people');
  assert.deepEqual(problems(sim), []);
});
