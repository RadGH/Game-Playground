// People in real rooms. PLAN M3's pass test first: a family lives through whole days indoors on the real map, and at every tick
// nobody is in a wall, in furniture, or in anybody else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { loadData, problems, createStuckWatch } from './helpers.js';
import { SAVE_VERSION } from '../../js/sim/index.js';
import { createSim } from '../../js/sim/index.js';
import { realTown } from '../door-list.js';
import { solids } from '../../js/sim/interior-nav.js';
import { spotRow, spotInWorld } from '../../js/sim/spots.js';

const T = realTown(), data = loadData();
const newTown = seed => createSim({ seed, data, town: T.town });
const inRect = (q, x, z, m) => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m;

/** Standing somewhere a body cannot be? The stand point of every spot, against the real walls and furniture. */
function badStand(place, row) {
  const x = row.sx ?? row.x, z = row.sz ?? row.z;
  return solids(place.plan, row.lv ?? 0).find(q => inRect(q, x, z, 0.28));
}

function liveADay(sim, home, members, days, each = null) {
  const c = sim.context, pl = c.places[home], seen = new Map(members.map(id => [id, new Set()]));
  let ticks = 0, indoorsTicks = 0, minGap = 9;
  const n = sim.clock.ticks(days * 24 * 60);
  for (let i = 0; i < n; i++) {
    sim.tick(i % 8 === 0 ? [{ kind: 'focus', points: [{ x: pl.x, z: pl.z }], party: members }] : []);
    sim.drainEvents();
    ticks++;
    const here = [];
    for (const id of members) {
      const p = sim.state.people[id], row = seen.get(id);
      if (p.act) row.add(p.act.a);
      if (p.at !== home && p.at >= 0) row.add('@out');
      if (p.trip) row.add('@away');
      if (p.at === home && row.has('@away')) row.add('@back');
      if (p.at === home && p.act?.spot !== null && p.act?.spot !== undefined && p.act.spot !== -1) {
        const r = spotRow(pl, p.act.spot);
        indoorsTicks++;
        assert.ok(!badStand(pl, r), `${p.name} doing ${p.act.a} stands in a wall or furniture (spot ${p.act.spot})`);
        here.push({ id, r });
      }
    }
    for (let a = 0; a < here.length; a++) for (let b = a + 1; b < here.length; b++) {
      const A = here[a].r, B = here[b].r, d = (A.lv ?? 0) === (B.lv ?? 0) && Math.abs((A.y ?? 0) - (B.y ?? 0)) < 0.5 ? Math.hypot(A.x - B.x, A.z - B.z) : 9;   // a bunk has two people in one spot, one above the other
      minGap = Math.min(minGap, d);
      assert.ok(d >= 0.5, `${here[a].id} and ${here[b].id} stand ${d.toFixed(2)} m apart`);
    }
    if (i % 480 === 0) assert.deepEqual(problems(sim), []);
    each?.(i);
  }
  return { seen, ticks, indoorsTicks, minGap };
}

test('a family lives through two whole days indoors: sleep, wash, eat, leave, come back; nobody in a wall, furniture or each other', () => {
  const sim = newTown(11), h = sim.state.households.find(x => x.members.length >= 3 && sim.context.places[x.home].kind === 'house' && x.members.some(id => sim.state.people[id].job)), { seen, indoorsTicks, minGap } = liveADay(sim, h.home, h.members, 2);
  const need = ['sleep', 'eat_meal', 'shower'], all = new Set(), rows = [];
  for (const [id, set] of seen) {
    for (const v of set) all.add(v);
    const p = sim.state.people[id], did = [...set].filter(a => !a.startsWith('@'));
    rows.push(`${p.name}: ${did.join(', ')}${set.has('@back') ? ' + left and came back' : ''}`);
    assert.ok(set.has('sleep'), `${p.name} never slept: ${did}`);
    assert.ok(set.has('eat_meal') || set.has('snack') || set.has('dine_out'), `${p.name} never ate: ${did}`);
    assert.ok(set.has('shower') || set.has('freshen_up'), `${p.name} never washed: ${did}`);
    if (p.job) { assert.ok(set.has('@away'), `${p.name} never left`); assert.ok(set.has('@back'), `${p.name} never came back`); }
  }
  for (const v of need) assert.ok(all.has(v), v);
  console.log(`    ${h.members.length} people, ${indoorsTicks} person-ticks in rooms, closest two bodies ${minGap.toFixed(2)} m`);
  rows.forEach(r => console.log(`    ${r}`));
});

test('and a family in a flat, up on a high floor', () => {
  const sim = newTown(12), c = sim.context, h = sim.state.households.find(x => c.places[x.home].kind === 'apartment' && c.places[x.home].spotLv >= 2 && x.members.length >= 2);
  const { seen } = liveADay(sim, h.home, h.members, 1.5);
  for (const [id, set] of seen) assert.ok(set.has('sleep'), `${sim.state.people[id].name}`);
});

test('ten days, whole town: every spot held by one person, no room overcrowded, nobody stuck', () => {
  const sim = newTown(13), c = sim.context, watch = createStuckWatch(sim), hours = sim.clock.ticks(60);
  let lines = 0;
  for (let i = 0; i < 10 * sim.clock.ticksPerDay; i++) {
    const pl = c.places[(i >> 8) % c.places.length];
    sim.tick(i % 64 === 0 ? [{ kind: 'focus', points: [{ x: pl.x, z: pl.z }], party: [] }] : []);
    sim.drainEvents();
    if (i % hours === 0) { watch.check(); assert.deepEqual(problems(sim), [], `tick ${i}`); }
    if (i % 200 === 0) for (const p of sim.state.people) if (p.act?.spot === -1) lines++;
  }
  assert.deepEqual(watch.found.slice(0, 8), []);
  console.log(`    ${lines} sightings of someone waiting at a door (a full room)`);
});

test('a full room: they wait their turn, then take it', () => {
  const sim = newTown(14), c = sim.context, h = sim.state.households.find(x => x.members.length >= 3 && c.places[x.home].kind === 'house');
  const [a, b] = h.members;
  for (let i = 0; i < sim.clock.ticks(60 * 20) && !(sim.state.people[a].at === h.home && sim.state.people[b].at === h.home); i++) { sim.tick(); sim.drainEvents(); }
  sim.tick([{ kind: 'order', who: a, order: { kind: 'use', action: 'shower' } }, { kind: 'order', who: b, order: { kind: 'use', action: 'shower' } }]);
  let both = false, waited = false, turns = new Set();
  for (let i = 0; i < sim.clock.ticks(70); i++) {
    sim.tick(); sim.drainEvents();
    const A = sim.state.people[a], B = sim.state.people[b];
    if (A.act?.a === 'shower' && B.act?.a === 'shower') both = true;
    if (A.act?.a === 'shower') turns.add(a);
    if (B.act?.a === 'shower') turns.add(b);
    if ((A.act?.a === 'shower' && B.act?.a === 'idle') || (B.act?.a === 'shower' && A.act?.a === 'idle')) waited = true;
  }
  assert.equal(both, false, 'two people in one shower');
  assert.ok(waited, 'nobody waited');
  assert.equal(turns.size, 2, 'somebody never got their turn');
});

test('dinner is two parts: cook at the stove, then sit down at a chair', () => {
  const sim = newTown(15), c = sim.context, h = sim.state.households.find(x => c.places[x.home].kind === 'house'), id = h.members[0];
  for (let i = 0; i < sim.clock.ticks(60 * 30) && sim.state.people[id].at !== h.home; i++) { sim.tick(); sim.drainEvents(); }
  sim.tick([{ kind: 'order', who: id, order: { kind: 'use', action: 'eat_home' } }]);
  const did = [];
  for (let i = 0; i < sim.clock.ticks(90); i++) {
    sim.tick(); sim.drainEvents();
    const p = sim.state.people[id];
    if (p.act && did[did.length - 1] !== p.act.a) did.push(p.act.a);
    if (p.act?.a === 'eat_home') assert.equal(spotRow(c.places[h.home], p.act.spot).kind, 'stove');
    if (p.act?.a === 'eat_meal') assert.equal(spotRow(c.places[h.home], p.act.spot).kind, 'chair');
  }
  assert.ok(did.indexOf('eat_home') >= 0 && did.indexOf('eat_meal') > did.indexOf('eat_home'), did.join());
});

test('every need is met at a real thing: the fridge, the bed, the shower, the till', () => {
  const sim = newTown(16), c = sim.context, kinds = new Map();
  for (let i = 0; i < 3 * sim.clock.ticksPerDay; i++) {
    if (i % 32 === 0) { const pl = c.places[(i >> 6) % c.places.length]; sim.tick([{ kind: 'focus', points: [{ x: pl.x, z: pl.z }], party: [] }]); } else sim.tick();
    sim.drainEvents();
    if (i % 16) continue;
    for (const p of sim.state.people) {
      const a = p.act; if (!a?.slot) continue;
      const r = spotRow(c.places[a.place], a.spot);
      if (!r) continue;
      if (a.slot !== 'work') assert.equal(r.kind, a.slot, `${a.a} at ${r.kind}`);
      const k = `${a.a}:${r.use}`; kinds.set(k, (kinds.get(k) || 0) + 1);
    }
  }
  for (const k of ['sleep:sleep', 'shower:wash', 'freshen_up:toilet', 'eat_home:cook', 'eat_meal:eat', 'snack:snack', 'watch_tv:sit', 'read:desk', 'work:till', 'browse_shops:browse']) assert.ok(kinds.has(k), `${k} never happened: ${[...kinds.keys()].join(' ')}`);
});

test('taken indoors they are in the room, on their floor; handed back they carry on from there', () => {
  const sim = newTown(17), c = sim.context, h = sim.state.households.find(x => c.places[x.home].kind === 'apartment' && c.places[x.home].spotLv >= 1), id = h.members[0];
  for (let i = 0; i < sim.clock.ticks(60 * 22); i++) { sim.tick(); sim.drainEvents(); if (sim.state.people[id].act?.a === 'sleep') break; }
  const p = sim.state.people[id], want = spotInWorld(c.places[p.at], p.act.spot);
  sim.tick([{ kind: 'take', who: id }]);
  const e = sim.drainEvents().find(x => x.kind === 'took.done');
  assert.ok(Math.hypot(e.x - want.x, e.z - want.z) < 0.01, 'not at their bed');
  assert.equal(e.lv, c.places[h.home].spotLv);
  sim.tick([{ kind: 'release' }]);
  assert.equal(sim.state.people[id].at, h.home);
  sim.tick(); assert.deepEqual(problems(sim), []);
});

/** A real passenger, the way the game makes one: a player drives off with someone in the back and hands back on the road. */
function passenger(sim) {
  const s = sim.state, c = sim.context, h = s.households.find(x => x.members.length >= 2 && x.cars.length && s.cars[x.cars[0]].at >= 0 && s.cars[x.cars[0]].model === 'sedan'), [a, b] = h.members, car = h.cars[0];
  const e = c.roads.edges.find(x => x.len > 60 && (c.town.edges.find(y => y.id === x.id)?.a ?? '').startsWith('oddhaven')) ?? c.roads.edges[0];
  sim.tick([{ kind: 'take', who: a }, { kind: 'partyAdd', who: b }, { kind: 'summon', car, x: e.pts[0][0], z: e.pts[0][1], yaw: 0 }]);
  const id = s.live[s.live.length - 1].id;
  sim.tick([{ kind: 'carIn', who: a, car: id }, { kind: 'carIn', who: b, car: id }]);
  sim.tick([{ kind: 'pos', cars: [[id, e.pts[1][0], e.pts[1][1], 0, 9, e.id, true, 2]] }]);
  sim.tick([{ kind: 'release' }]);
  sim.drainEvents();
  const trip = s.trips.find(t => t.car === car);
  assert.deepEqual(trip.riders, [b]);
  return { trip, rider: b };
}

test('a passenger you take stays in their seat; asked, the driver stops and lets them out; the car drives on', () => {
  const sim = newTown(18), { trip, rider } = passenger(sim), s = sim.state, c = sim.context;
  for (let i = 0; i < 24; i++) sim.tick();
  sim.drainEvents();
  sim.tick([{ kind: 'take', who: rider }]);
  const ev = sim.drainEvents().find(e => e.kind === 'took.done');
  assert.equal(ev.ride, trip.id, 'not riding');
  assert.deepEqual(problems(sim), []);
  assert.ok(s.trips.includes(trip)); assert.ok(trip.riders.includes(rider));
  sim.tick([{ kind: 'rideOut', who: rider }]);
  let out = false, slowest = 99;
  for (let i = 0; i < 160 && !out && s.trips.includes(trip); i++) { sim.tick(); slowest = Math.min(slowest, trip.v); out = sim.drainEvents().some(e => e.kind === 'ride.out'); }
  assert.ok(out, 'never let out'); assert.ok(slowest <= c.k.control.rideOutSpeed, `did not slow (${slowest})`);
  assert.ok(!trip.riders.includes(rider)); assert.ok(trip.halt === undefined);
  sim.tick([{ kind: 'release' }]);
  assert.deepEqual(problems(sim), []);
});

test('handed back while still riding, they stay a passenger', () => {
  const sim = newTown(19), { trip, rider } = passenger(sim), r = sim.state.people[rider];
  for (let i = 0; i < 12; i++) sim.tick();
  sim.tick([{ kind: 'take', who: rider }]); sim.tick([{ kind: 'release' }]);
  assert.equal(r.trip.mode, 'ride'); assert.ok(trip.riders.includes(rider));
  assert.deepEqual(problems(sim), []);
});

test('a real old save loads: written by the game before this milestone, every person gets a real spot, every rule holds', () => {
  const text = gunzipSync(readFileSync(new URL('../fixtures/save-v2.json.gz', import.meta.url))).toString();
  assert.equal(JSON.parse(text).v, 2);
  const sim = createSim({ data, town: T.town, save: text }), s = sim.state, c = sim.context;
  assert.equal(s.v, SAVE_VERSION);
  assert.deepEqual(problems(sim), []);
  let placed = 0;
  for (const p of s.people) if (p.act && c.places[p.act.place].plan && !c.actionById[p.act.a].outdoors) { assert.notEqual(p.act.spot, undefined); placed++; }
  assert.ok(placed > 50, `${placed}`);
  sim.tick([{ kind: 'releaseAll' }]);
  const watch = createStuckWatch(sim);
  for (let i = 0; i < 2 * sim.clock.ticksPerDay; i++) { sim.tick(); sim.drainEvents(); if (i % 240 === 0) { watch.check(); assert.deepEqual(problems(sim), []); } }
  assert.deepEqual(watch.found.slice(0, 5), []);
  const again = createSim({ data, town: T.town, save: sim.save() });
  assert.equal(again.hash(), sim.hash());
});
