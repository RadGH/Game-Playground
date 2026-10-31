// The M1 pass test: a bot pokes the town for ten days and nobody gets stuck.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, ticksFor, problems, createStuckWatch } from './helpers.js';
import { rand, pick } from '../../js/sim/rng.js';

function botRun(seed, days) {
  const sim = newSim(seed), c = sim.context, hourly = c.clock.ticks(60), bot = { rng: seed * 7919 };
  // The bot marches people about and sets some households to autonomy off, so a need may run dry for longer here.
  const watch = createStuckWatch(sim, { maxZeroHours: 60 });
  const wrong = [];
  const end = ticksFor(sim, days);
  for (let i = 0; i < end; i++) {
    const cmds = [];
    const s = sim.state;
    if (i % 40 === 0) {
      const f = pick(bot, c.places);
      cmds.push({ kind: 'focus', points: [{ x: f.x, z: f.z }], party: [Math.floor(rand(bot) * 300)] });
    }
    if (i % 23 === 0) {
      const who = Math.floor(rand(bot) * 300), roll = rand(bot);
      const order = roll < 0.3 ? { kind: 'go', place: pick(bot, c.places).id }
        : roll < 0.5 ? { kind: 'use', action: pick(bot, ['eat_home', 'shower', 'watch_tv', 'dine_out', 'coffee', 'park_walk']) }
          : roll < 0.7 ? { kind: 'chat', person: Math.floor(rand(bot) * 300) }
            : roll < 0.85 ? { kind: 'home' } : { kind: 'work' };
      cmds.push({ kind: 'order', who, order });
    }
    if (i % 311 === 0 && s.trips.length) cmds.push({ kind: 'flipCar', trip: pick(bot, s.trips).id });
    if (i % 977 === 0) cmds.push({ kind: 'autonomy', household: Math.floor(rand(bot) * 100), level: pick(bot, ['off', 'essentials', 'full']) });
    if (i === ticksFor(sim, 2)) cmds.push({ kind: 'placeObstacle', edge: 'bridge' });
    if (i === ticksFor(sim, 3)) cmds.push({ kind: 'clearObstacle', id: 1 });
    sim.tick(cmds);
    sim.drainEvents();
    if (i % hourly === 0) { watch.check(); wrong.push(...problems(sim)); if (wrong.length) break; }
  }
  return { sim, watch, wrong };
}

for (const seed of [1, 2]) {
  test(`ten days of a bot poking the town, seed ${seed}: nobody stuck, every rule holds`, () => {
    const { sim, watch, wrong } = botRun(seed, 10), s = sim.state;
    assert.deepEqual(wrong, []);
    assert.deepEqual(watch.found.slice(0, 10), []);
    for (const p of s.people) {
      assert.ok(p.since >= s.t - sim.context.clock.ticks(20 * 60), `person ${p.id} has not done anything new lately`);
      if (p.job) assert.ok(p.shifts > 0, `person ${p.id} never went to work in ten days`);
    }
    assert.ok(s.stats.trips > 500, 'people are actually going places');
  });
}

test('a town left completely alone for ten days: same rules, workers work most of their shifts', () => {
  const sim = newSim(9), c = sim.context, watch = createStuckWatch(sim), hourly = c.clock.ticks(60);
  for (let i = 0; i < ticksFor(sim, 10); i++) {
    sim.tick(); sim.drainEvents();
    if (i % hourly === 0) { watch.check(); assert.deepEqual(problems(sim), []); }
  }
  assert.deepEqual(watch.found.slice(0, 10), []);
  for (const p of sim.state.people) {
    if (!p.job) continue;
    const [on, off] = c.jobById[p.job].days;
    assert.ok(p.shifts >= Math.floor(10 * on / (on + off)) - 1, `person ${p.id} worked ${p.shifts} shifts`);
  }
});

test('every person eats, sleeps and keeps moving: no need sits empty for a whole day', () => {
  const sim = newSim(4), watch = createStuckWatch(sim, { maxZeroHours: 24 }), hourly = sim.context.clock.ticks(60);
  sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }]);
  for (let i = 0; i < ticksFor(sim, 5); i++) { sim.tick(); sim.drainEvents(); if (i % hourly === 0) watch.check(); }
  assert.deepEqual(watch.found.slice(0, 10), []);
});
