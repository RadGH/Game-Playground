import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, problems, sum } from './helpers.js';
import { pick } from '../../js/sim/rng.js';

const focusOn = place => ({ kind: 'focus', points: [{ x: place.x, z: place.z }], party: [] });

test('no focus: everyone is background', () => {
  const sim = newSim(1);
  run(sim, 8);
  assert.ok(sim.state.people.every(p => p.lv === 2));
});

test('levels follow the camera centre, nearest first, and respect the caps', () => {
  const sim = newSim(1), c = sim.context, k = c.k.levels;
  sim.tick([focusOn(c.places[0])]);
  run(sim, k.everyTicks + 1);
  const people = sim.state.people, f = c.places[0];
  const dist = p => { const q = sim.positionOf(p.id); return Math.hypot(q.x - f.x, q.z - f.z); };
  const l0 = people.filter(p => p.lv === 0), l1 = people.filter(p => p.lv === 1), l2 = people.filter(p => p.lv === 2);
  assert.ok(l0.length > 0 && l0.length <= k.l0Cap);
  assert.ok(l1.length <= k.l1Cap);
  assert.ok(l0.every(p => dist(p) <= k.l0Radius + 30), 'L0 is close (allowing one level update of walking)');
  assert.ok(l2.every(p => dist(p) >= k.l0Radius - 30) || l0.length === k.l0Cap);
});

test('the party is always L0, however far from the camera', () => {
  const sim = newSim(1), c = sim.context, far = c.places[c.places.length - 1];
  const home = c.s.people.find(p => Math.hypot(c.places[p.home].x - far.x, c.places[p.home].z - far.z) > 1000);
  sim.tick([{ ...focusOn(far), party: [home.id] }]);
  run(sim, 40);
  assert.equal(sim.state.people[home.id].lv, 0);
});

test('jumping the camera about all day never loses or duplicates anyone or anything', () => {
  const sim = newSim(3), c = sim.context, bot = { rng: 42 };
  for (let i = 0; i < ticksFor(sim, 3); i++) {
    const cmds = i % 7 === 0 ? [i % 3 ? focusOn(pick(bot, c.places)) : { kind: 'focus', points: [], party: [] }] : [];
    sim.tick(cmds);
    sim.drainEvents();
    if (i % 53 === 0) assert.deepEqual(problems(sim), []);
  }
});

test('promoting someone mid-journey puts them on their route at the right moment, and does not change their arrival', () => {
  const sim = newSim(6), c = sim.context;
  let found = null;
  for (let i = 0; i < 4000 && !found; i++) {
    sim.tick();
    found = sim.state.people.find(p => p.trip?.mode === 'walk' && p.trip.end - sim.t > 40 && sim.context.roads.byId(p.trip.route).length > 100);
  }
  assert.ok(found, 'nobody walked far enough to test');
  const trip = { ...found.trip }, r = c.roads.byId(trip.route);
  assert.equal(found.lv, 2);
  run(sim, 10);
  const pos = sim.positionOf(found.id);
  sim.tick([focusOn(pos)]);
  run(sim, c.k.levels.everyTicks + 1);
  assert.equal(sim.state.people[found.id].lv, 0);
  assert.deepEqual(sim.state.people[found.id].trip, trip, 'the journey record is untouched');
  const frac = (sim.t - trip.start) / (trip.end - trip.start), want = c.roads.at(r, r.length * frac), got = sim.positionOf(found.id);
  assert.ok(Math.hypot(want.x - got.x, want.z - got.z) < 0.01);
  while (sim.t < trip.end) sim.tick();
  assert.equal(sim.state.people[found.id].trip, null);
  assert.equal(sim.t, trip.end);
});

test('a person with a stored action keeps it through a level change: pay and needs carry straight across', () => {
  const sim = newSim(8), c = sim.context;
  run(sim, c.clock.ticks(5 * 60));
  const worker = sim.state.people.find(p => p.act?.a === 'work');
  assert.ok(worker);
  const act = JSON.stringify(worker.act), before = sim.state.households[worker.household].money;
  const place = c.places[worker.at];
  sim.tick([focusOn(place)]);
  run(sim, 6);
  assert.equal(worker.lv < 2, true);
  assert.equal(JSON.stringify(worker.act), act);
  assert.equal(sim.state.households[worker.household].money, before, 'no pay until the shift ends');
});

test('background and foreground follow the same rules: both towns earn about what their jobs pay, neither loses money to the switch', () => {
  const quiet = newSim(5), busy = newSim(5), c = busy.context, bot = { rng: 9 };
  const days = 6;
  run(quiet, ticksFor(quiet, days));
  run(busy, ticksFor(busy, days), i => (i % 100 === 0 ? [focusOn(pick(bot, c.places))] : []));
  const pay = sim => sum(sim.state.households.map(h => h.ledger.pay || 0));
  const ratio = pay(busy) / pay(quiet);
  assert.ok(ratio > 0.9 && ratio < 1.1, `pay differs by ${ratio}`);
});

test('L2 people cost almost nothing: most ticks nobody in the background is touched', () => {
  const sim = newSim(1), s = sim.state;
  run(sim, 200);
  let due = 0;
  for (let i = 0; i < 400; i++) { sim.tick(); due += sim.state.people.filter(p => p.wake <= sim.t + 1).length; }
  assert.ok(due / 400 < s.people.length / 10, `${due / 400} people a tick`);
});
