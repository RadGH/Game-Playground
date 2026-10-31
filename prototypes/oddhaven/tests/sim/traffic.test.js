import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, problems, loadData } from './helpers.js';
import { withKnobs } from '../../js/sim/data.js';
import { createSim } from '../../js/sim/index.js';
import { fakeTown } from '../../js/sim/fake-town.js';

/** Send a person across town in their own car right now. */
function dispatch(sim, p) {
  const c = sim.context, from = c.places[p.at].node;
  const to = c.places.find(x => x.role !== 'home' && c.roads.distance(from, x.node) > 800);
  return { kind: 'order', who: p.id, order: { kind: 'go', place: to.id } };
}
const parkedDriver = sim => sim.state.people.find(p => p.car >= 0 && p.at >= 0 && sim.state.cars[p.car].at === p.at && p.at === p.home);
function firstTrip(sim, id) {
  for (let i = 0; i < 40; i++) { sim.tick(); const t = sim.state.trips.find(x => x.driver === id); if (t) return t; }
  throw new Error('no trip');
}
const liveTrip = (sim, trip) => sim.state.trips.find(x => x.id === trip.id);

test('a trip names a route the client can draw, and never stores a position', () => {
  const sim = newSim(1);
  const p = parkedDriver(sim);
  sim.tick([dispatch(sim, p)]);
  const trip = firstTrip(sim, p.id), route = sim.routeById(trip.route);
  assert.ok(route.points.length >= 2 && route.length > 500);
  assert.equal(route.points.length, route.cum.length);
  assert.ok(!('x' in trip) && !('z' in trip));
  const a = sim.context.roads.at(route, 0), b = sim.context.roads.at(route, route.length);
  assert.ok(Math.hypot(a.x - route.points[0][0], a.z - route.points[0][1]) < 1e-6);
  assert.ok(Math.hypot(b.x - route.points.at(-1)[0], b.z - route.points.at(-1)[1]) < 1e-6);
});

test('flipped: the car waits out the timer, reappears further along, keeps going, and a tow gnome sends an invoice', () => {
  const sim = newSim(1), c = sim.context, k = c.k.traffic;
  const p = parkedDriver(sim);
  sim.tick([dispatch(sim, p)]);
  const trip = firstTrip(sim, p.id);
  run(sim, 40);
  const h = sim.state.households[p.household];
  sim.drainEvents();
  sim.tick([{ kind: 'flipCar', trip: trip.id }]);
  const flippedAt = trip.s;
  run(sim, c.clock.seconds(k.resetSeconds) - 2);
  assert.equal(trip.state, 'flipped');
  assert.equal(trip.s, flippedAt, 'it does not progress while on its roof');
  run(sim, 3);
  assert.equal(trip.state, 'rail');
  assert.ok(trip.s > flippedAt, 'it reappeared further along');
  assert.ok(h.ledger.tow < 0, 'the household was billed');
  const events = sim.drainEvents();
  assert.ok(events.some(e => e.kind === 'tow' && e.reason === 'flipped' && e.who === p.id));
  assert.ok(events.some(e => e.kind === 'car.reset' && e.trip === trip.id));
  assert.ok(sim.state.log.some(e => e.kind === 'tow'), 'the invoice is in the shared log');
  const s0 = trip.s;
  run(sim, 40);
  assert.ok(trip.s > s0, 'and keeps driving');
  assert.deepEqual(problems(sim), []);
});

test('a client that rights the car in time gets no invoice', () => {
  const sim = newSim(1), p = parkedDriver(sim);
  sim.tick([dispatch(sim, p)]);
  const trip = firstTrip(sim, p.id);
  run(sim, 30);
  sim.tick([{ kind: 'flipCar', trip: trip.id }]);
  run(sim, 10);
  sim.tick([{ kind: 'clearCar', trip: trip.id }]);
  run(sim, 100);
  assert.equal(sim.state.households[p.household].ledger.tow, undefined);
  assert.equal(sim.state.stats.resets, 0);
});

test('a flip near the end of a route still arrives: the driver is never lost', () => {
  const sim = newSim(1), p = parkedDriver(sim);
  sim.tick([dispatch(sim, p)]);
  const trip = firstTrip(sim, p.id), r = sim.routeById(trip.route);
  run(sim, 4);
  trip.s = r.length - 5;
  while (trip.e < r.steps.length - 1 && trip.s >= r.steps[trip.e].start + r.steps[trip.e].len) trip.e++;
  sim.tick([{ kind: 'flipCar', trip: trip.id }]);
  run(sim, sim.clock.seconds(sim.context.k.traffic.resetSeconds) + 2);
  assert.equal(liveTrip(sim, trip), undefined);
  assert.notEqual(sim.state.people[p.id].trip?.id, trip.id);
  assert.deepEqual(problems(sim), []);
});

test('park a truck across the only bridge at rush hour: traffic keeps flowing and nobody waits long', () => {
  const sim = newSim(2), c = sim.context, k = c.k.traffic;
  run(sim, c.clock.ticks(30));
  sim.tick([{ kind: 'placeObstacle', edge: 'bridge' }]);
  const limit = c.clock.seconds(k.resetSeconds) + 2, seen = new Map();
  let worst = 0, crossed = 0;
  for (let i = 0; i < ticksFor(sim, 1); i++) {
    sim.tick();
    sim.drainEvents();
    for (const trip of sim.state.trips) {
      worst = Math.max(worst, trip.stuck);
      const st = c.roads.byId(trip.route).steps.find(x => x.edge === 'bridge');
      if (!st) continue;
      const past = trip.s >= st.start + st.len;
      if (past && !seen.get(trip.id)) crossed++;
      seen.set(trip.id, past);
    }
  }
  assert.ok(crossed > 10, `only ${crossed} cars got over the bridge`);
  assert.ok(worst <= limit, `a car sat for ${worst} ticks`);
  assert.deepEqual(problems(sim), []);
  assert.ok(sim.state.stats.resets > 0, 'the truck did stop people');
});

test('with no truck, a normal day has next to no resets: the rule is for trouble, not traffic', () => {
  const sim = newSim(2);
  run(sim, ticksFor(sim, 1));
  assert.ok(sim.state.stats.resets <= 2, `${sim.state.stats.resets} resets`);
});

test('clearing the truck ends the invoices', () => {
  const sim = newSim(2), c = sim.context;
  run(sim, c.clock.ticks(30));
  sim.tick([{ kind: 'placeObstacle', edge: 'bridge' }]);
  run(sim, ticksFor(sim, 1));
  sim.tick([{ kind: 'clearObstacle', id: 1 }]);
  run(sim, 200);
  const r = sim.state.stats.resets;
  run(sim, c.clock.ticks(240));
  assert.ok(sim.state.stats.resets - r <= 2);
});

test('cars keep their gap: two cars on one road never overlap in normal running', () => {
  const sim = newSim(3), c = sim.context, k = c.k.traffic;
  let checked = 0;
  for (let i = 0; i < ticksFor(sim, 1); i++) {
    sim.tick();
    const byKey = new Map();
    for (const trip of sim.state.trips) {
      if (trip.ghost > sim.t || trip.s < k.carLength * 2 || trip.siren) continue; // a car pulling out of a drive has not joined the lane yet; a siren passes on purpose
      const st = c.roads.byId(trip.route).steps[trip.e], pos = trip.s - st.start;
      if (pos < k.carLength) continue;
      (byKey.get(st.key) || byKey.set(st.key, []).get(st.key)).push(pos);
    }
    for (const list of byKey.values()) {
      list.sort((a, b) => a - b);
      for (let j = 1; j < list.length; j++) { checked++; assert.ok(list[j] - list[j - 1] >= k.carLength * 0.5, `${list[j] - list[j - 1]} m apart`); }
    }
  }
  assert.ok(checked > 20, `only ${checked} pairs`);
});

test('a jam with no way out cannot last: in a tiny crowded town no car waits past the timer', () => {
  const sim = createSim({ seed: 5, data: withKnobs(loadData(), {}), town: fakeTown({ size: 6, spacing: 30, gap: 600 }) });
  let worst = 0;
  for (let i = 0; i < ticksFor(sim, 1); i++) { sim.tick(); sim.drainEvents(); for (const t of sim.state.trips) worst = Math.max(worst, t.stuck); }
  assert.ok(worst <= sim.clock.seconds(sim.context.k.traffic.resetSeconds) + 1, `${worst}`);
  assert.deepEqual(problems(sim), []);
});

test('taxis have no owner: they run the same rules and bill nobody for a tow', () => {
  const sim = newSim(4), c = sim.context;
  const p = sim.state.people.find(x => x.car < 0 && x.at >= 0);
  const far = c.places.find(x => c.roads.distance(c.places[p.at].node, x.node) > 1000);
  sim.tick([{ kind: 'order', who: p.id, order: { kind: 'go', place: far.id } }]);
  const trip = firstTrip(sim, p.id);
  assert.equal(trip.car, -1);
  sim.tick([{ kind: 'flipCar', trip: trip.id }]);
  run(sim, sim.clock.seconds(c.k.traffic.resetSeconds) + 2);
  assert.equal(sim.state.households[p.household].ledger.tow, undefined);
  assert.ok(trip.state === 'rail' || !liveTrip(sim, trip));
});
