import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, loadData, town } from './helpers.js';
import { createSim } from '../../js/sim/index.js';
import { createDriver } from '../../js/sim/driver.js';
import { createSnapshotter } from '../../js/sim/snapshot.js';
import { createClock, inWindow, nextClock } from '../../js/sim/clock.js';

const script = i => (i === 100 ? [{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [3] }] : i === 900 ? [{ kind: 'order', who: 5, order: { kind: 'home' } }] : []);

test('the same seed and the same commands give the same world', () => {
  const a = newSim(11), b = newSim(11);
  assert.equal(a.hash(), b.hash(), 'at birth');
  run(a, ticksFor(a, 1.5), script);
  run(b, ticksFor(b, 1.5), script);
  assert.equal(a.hash(), b.hash());
});

test('a different seed gives a different world', () => {
  assert.notEqual(newSim(1).hash(), newSim(2).hash());
});

test('looking never changes anything: snapshots, needs and positions leave the hash alone', () => {
  const a = newSim(5), b = newSim(5), snaps = createSnapshotter(b);
  for (let i = 0; i < 1500; i++) {
    a.tick(script(i)); b.tick(script(i));
    snaps.snapshot(b.drainEvents());
    for (const p of b.state.people) { b.needsOf(p.id); b.positionOf(p.id); }
  }
  assert.equal(a.hash(), b.hash());
});

test('speed lives outside the sim: 3x reaches the same state as 1x', () => {
  const one = newSim(4), three = newSim(4);
  const d1 = createDriver({ sim: one, post() {} }), d3 = createDriver({ sim: three, post() {} });
  d3.setSpeed(3);
  d1.pump(0); d3.pump(0);
  for (let ms = 250; ms <= 30000; ms += 250) d1.pump(ms);
  for (let ms = 250; ms <= 10000; ms += 250) d3.pump(ms);
  assert.equal(one.t, three.t);
  assert.equal(one.hash(), three.hash());
});

test('one clock: a day is 16 real minutes at 4 ticks a second, and a game hour is 40 seconds', () => {
  const c = createClock(loadData().balance.clock);
  assert.equal(c.tps, 4);
  assert.equal(c.ticksPerDay / c.tps, 16 * 60);
  assert.equal(c.ticks(60) / c.tps, 40);
  assert.equal(c.minute(0), loadData().balance.clock.startMinute);
});

test('clock helpers: windows wrap midnight, next-clock is always in the future', () => {
  assert.ok(inWindow(30, 1380, 420));
  assert.ok(inWindow(1400, 1380, 420));
  assert.ok(!inWindow(600, 1380, 420));
  const c = createClock(loadData().balance.clock);
  for (const t of [0, 1, 500, 3839, 3840, 9999]) {
    const n = nextClock(c, t, 420);
    assert.ok(n > t && n - t <= c.ticksPerDay);
    assert.ok(Math.abs(c.minute(n) - 420) < 1);
  }
});

test('the sim refuses nonsense commands rather than crashing', () => {
  const sim = newSim(2);
  sim.tick([{ kind: 'nope' }, { kind: 'order', who: 9999, order: { kind: 'home' } }, { kind: 'order', who: 1, order: { kind: 'use', action: 'nope' } },
    { kind: 'order', who: 1, order: { kind: 'go', place: 99999 } }, { kind: 'autonomy', household: 0, level: 'nope' }, { kind: 'placeObstacle', edge: 'nope' }, { kind: 'flipCar', trip: 99999 }]);
  const refused = sim.drainEvents().filter(e => e.kind === 'cmd.refused');
  assert.equal(refused.length, 7);
});

test('a save from one town will not load on another', () => {
  const sim = newSim(1), other = { ...town, id: 'somewhere-else' };
  assert.throws(() => createSim({ data: loadData(), town: other, save: sim.save() }), /town/);
});
