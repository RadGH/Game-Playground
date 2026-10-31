import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, loadData, town, problems } from './helpers.js';
import { createSim } from '../../js/sim/index.js';
import { gzipText, gunzipText } from '../../js/sim/save.js';
import { withKnobs } from '../../js/sim/data.js';
import { rand, pick } from '../../js/sim/rng.js';

const reload = (sim, data = loadData()) => createSim({ data, town, save: sim.save() });

test('a save round-trips exactly, mid-rush with people in cars, in beds and at work', () => {
  const sim = newSim(3);
  sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [1, 2] }]);
  run(sim, sim.clock.ticks(150));
  assert.ok(sim.state.trips.length > 0 || sim.state.people.some(p => p.trip), 'nobody on the move to test with');
  const copy = reload(sim);
  assert.equal(copy.hash(), sim.hash());
  assert.equal(copy.save(), sim.save());
});

test('a loaded world carries on exactly as the original would have', () => {
  const sim = newSim(4), bot = { rng: 77 };
  const cmd = i => (i % 50 === 0 ? [{ kind: 'order', who: Math.floor(rand(bot) * 300), order: { kind: 'home' } }, { kind: 'focus', points: [{ x: 100 + (i % 500), z: 140 }], party: [] }] : []);
  run(sim, 2500, cmd);
  const copy = reload(sim), botB = { ...bot };
  const cmdB = i => (i % 50 === 0 ? [{ kind: 'order', who: Math.floor(rand(botB) * 300), order: { kind: 'home' } }, { kind: 'focus', points: [{ x: 100 + (i % 500), z: 140 }], party: [] }] : []);
  for (let i = 0; i < 3000; i++) { sim.tick(cmd(i)); copy.tick(cmdB(i)); }
  assert.equal(copy.hash(), sim.hash());
});

test('a traffic jam survives a save: obstacles, junctions and a flipped car carry on', () => {
  const sim = newSim(2);
  run(sim, sim.clock.ticks(100));
  sim.tick([{ kind: 'placeObstacle', edge: 'bridge' }]);
  run(sim, sim.clock.ticks(40));
  if (sim.state.trips[0]) sim.tick([{ kind: 'flipCar', trip: sim.state.trips[0].id }]);
  const copy = reload(sim);
  run(sim, 800); run(copy, 800);
  assert.equal(copy.hash(), sim.hash());
  assert.deepEqual(problems(copy), []);
});

test('saved through gzip and back, and sixty days of play stays under a megabyte', async () => {
  const sim = newSim(1), bot = { rng: 3 }, c = sim.context;
  for (let i = 0; i < ticksFor(sim, 60); i++) {
    const cmds = i % 500 === 0 ? [{ kind: 'focus', points: [(p => ({ x: p.x, z: p.z }))(pick(bot, c.places))], party: [] }] : [];
    sim.tick(cmds);
    sim.drainEvents();
  }
  const text = sim.save(), gz = await gzipText(text);
  console.log(`[oddhaven] 60-day save: ${(text.length / 1024).toFixed(0)} KB plain, ${(gz.length / 1024).toFixed(0)} KB gzip`);
  assert.ok(gz.length < 1024 * 1024, `${gz.length} bytes`);
  assert.equal(await gunzipText(gz), text);
  assert.equal(createSim({ data: loadData(), town, save: text }).hash(), sim.hash());
});

test('the event log is capped and feelings stay sparse however long the game runs', () => {
  const data = withKnobs(loadData(), { log: { cap: 25 }, feelings: { cap: 7 } });
  const sim = newSim(1, data);
  sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }]);
  run(sim, ticksFor(sim, 6));
  assert.ok(sim.state.log.length <= 25);
  for (const p of sim.state.people) assert.ok(Object.keys(p.f).length <= 7, `person ${p.id}`);
});

test('time away: the town catches up in the background, capped', () => {
  const sim = newSim(1), c = sim.context, t0 = sim.t;
  const week = c.k.saves.catchUpDays * c.clock.ticksPerDay;
  assert.equal(sim.catchUp(1000), c.clock.tps);
  assert.equal(sim.t, t0 + c.clock.tps);
  const before = sim.t;
  assert.equal(sim.catchUp(1e12), week);
  assert.equal(sim.t, before + week);
  assert.deepEqual(problems(sim), []);
});

test('a save from a newer build is refused rather than misread', () => {
  const sim = newSim(1), broken = JSON.parse(sim.save());
  broken.v = 99;
  assert.throws(() => createSim({ data: loadData(), town, save: broken }), /version/);
});
