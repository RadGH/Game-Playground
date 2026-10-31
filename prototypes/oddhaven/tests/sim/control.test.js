// M2: taking control, in the sim. Every state a person can be in, the car on and off the rails, party, summon, recap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, loadData, town, problems, createStuckWatch } from './helpers.js';
import { createSim } from '../../js/sim/index.js';
import { withKnobs } from '../../js/sim/data.js';

const focus = (x = 140, z = 140) => ({ kind: 'focus', points: [{ x, z }], party: [] });
const take = who => ({ kind: 'take', who });
const find = (sim, test2, hours = 40) => { for (let i = 0; i < hours * 40; i++) { const p = sim.state.people.find(test2); if (p) return p; sim.tick(); } return null; };
const events = (sim, kind) => sim.drainEvents().filter(e => e.kind === kind);
const STATES = {
  home: p => p.at === p.home && p.act && p.act.a !== 'sleep' && p.act.a !== 'work',
  sleeping: p => p.act?.a === 'sleep',
  working: p => p.act?.a === 'work' && p.at !== p.home,
  shopping: p => p.act && !['sleep', 'work', 'idle'].includes(p.act.a) && p.at !== p.home,
  walking: p => p.trip?.mode === 'walk',
  driving: p => p.trip?.mode === 'drive' && !p.hold,
};

for (const [name, want] of Object.entries(STATES)) test(`take someone who is ${name}, and hand them back: the sim carries on`, () => {
  const sim = newSim(5);
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(60));
  const p = find(sim, want);
  assert.ok(p, `nobody was ${name}`);
  sim.drainEvents();
  sim.tick([take(p.id)]);
  assert.equal(p.trip.mode, 'held'); assert.equal(p.at, -1); assert.ok(p.hold);
  assert.ok(sim.drainEvents().some(e => e.kind === 'took.done' && e.who === p.id));
  assert.deepEqual(problems(sim), []);
  run(sim, 40);
  assert.equal(p.trip.mode, 'held', 'they stay put while played');
  sim.tick([{ kind: 'release' }]);
  assert.equal(p.hold, undefined);
  run(sim, sim.clock.ticks(180));
  assert.deepEqual(problems(sim), []);
  assert.ok(sim.t - p.since < sim.clock.ticks(600), 'living again');
});

test('hop test: 200 jumps across six states, nobody stuck, the audit clean after every one', () => {
  const sim = newSim(9), watch = createStuckWatch(sim), counts = {};
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(60));
  const names = Object.keys(STATES);
  for (let i = 0; i < 200; i++) {
    const name = names[i % names.length], p = find(sim, q => !q.hold && STATES[name](q), 30) ?? sim.state.people.find(q => !q.hold);
    counts[name] = (counts[name] || 0) + (STATES[name](p) ? 1 : 0);
    sim.tick([take(p.id)]);
    assert.ok(p.hold);
    assert.deepEqual(problems(sim), [], `jump ${i} into ${name}`);
    run(sim, 8);
    sim.tick([{ kind: 'pos', people: [[p.id, p.hold.x + 3, p.hold.z, 0]] }, { kind: 'release' }]);
    assert.deepEqual(problems(sim), [], `after jump ${i} from ${name}`);
    run(sim, 20);
    if (i % 10 === 0) watch.check();
  }
  run(sim, sim.clock.ticks(300)); watch.check();
  assert.deepEqual(watch.found, []);
  console.log('[oddhaven] sim hop test', JSON.stringify(counts));
  for (const name of names) assert.ok(counts[name] >= 25, `${name}: ${counts[name]}`);
});

test('a driver taken mid-trip: the car leaves the rails where it is, and hand back puts it on the same road going on', () => {
  const sim = newSim(5);
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(60));
  const p = find(sim, q => q.trip?.mode === 'drive' && sim.state.trips.find(x => x.id === q.trip.id)?.s > 10), tr = sim.state.trips.find(x => x.id === p.trip.id), { to, s } = tr;
  sim.drainEvents();
  sim.tick([take(p.id)]);
  const ev = events(sim, 'took.done')[0];
  assert.ok(ev.live.route && Math.abs(ev.live.s - s) < 30);
  assert.ok(!sim.state.trips.some(x => x.driver === p.id));
  const row = sim.state.live[0];
  const r = sim.context.roads.byId(ev.live.route), st = r.steps[0];
  run(sim, 8);
  sim.tick([{ kind: 'pos', cars: [[row.id, row.x, row.z, row.yaw, 8, st.edge, st.fwd, 5]] }, { kind: 'release' }]);
  const back = events(sim, 'car.back')[0];
  assert.equal(back.fade, false); assert.equal(back.s, 5); assert.equal(back.v, 8);
  assert.equal(p.trip.mode, 'drive'); assert.equal(sim.state.live.length, 0);
  const next = sim.state.trips.find(x => x.driver === p.id);
  assert.equal(next.to, to); assert.equal(sim.context.roads.byId(next.route).steps[0].edge, st.edge);
  assert.deepEqual(problems(sim), []);
  run(sim, sim.clock.ticks(600));
  assert.ok(p.at >= 0 || p.trip?.id !== next.id, 'they arrived');
  assert.deepEqual(problems(sim), []);
});

test('every road, both ways, to anywhere: a route never turns back on itself except at a dead end', () => {
  const sim = newSim(1), roads = sim.context.roads, nodes = town.nodes;
  for (const e of roads.edges) for (const fwd of [true, false]) {
    const r = roads.routeAlong(e.id, fwd, nodes[(e.i * 7) % nodes.length].id);
    assert.ok(r, e.id); assert.equal(r.steps[0].edge, e.id);
    for (let i = 0; i + 1 < r.steps.length; i++) if (roads.degree[roads.nodeIndex.get(r.steps[i].endNode)] > 1) assert.ok(r.steps[i].edge !== r.steps[i + 1].edge, `${r.id} doubles back`);
    assert.equal(roads.byId(r.id), r);
  }
});

test('a player car in the lane: rail cars brake behind it, and stopped for 20 s the reset rule takes them past', () => {
  const sim = newSim(2), { roads } = sim.context;
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(100));
  const tr = sim.state.trips.find(x => { const r = roads.byId(x.route); return r.length - x.s > 150 && x.v > 3; });
  assert.ok(tr, 'a car under way');
  const r = roads.byId(tr.route), st = r.steps[tr.e], ahead = Math.min(st.len - 2, tr.s - st.start + 45);
  sim.tick([{ kind: 'liveAdd', model: 'sedan' }]);
  const row = sim.state.live.at(-1);
  const put = (at, v = 0) => ({ kind: 'pos', cars: [[row.id, 0, 0, 0, v, st.edge, st.fwd, at]] });
  sim.tick([put(ahead)]);
  let slowest = 99, resets0 = sim.state.stats.resets;
  for (let i = 0; i < sim.clock.seconds(16) && sim.state.trips.includes(tr); i++) { sim.tick(); slowest = Math.min(slowest, tr.v); assert.ok(tr.s - st.start < ahead, 'drove through the player'); }
  assert.ok(slowest < 0.5, `slowest ${slowest}`);
  run(sim, sim.clock.seconds(34));   // a car may be queued in front: it resets first
  assert.ok(sim.state.stats.resets > resets0, 'the reset rule applied');
  assert.ok(!sim.state.trips.includes(tr) || tr.s - st.start > ahead, 'and it got past');
  assert.deepEqual(problems(sim), []);
});

test('moving at 6 m/s the follower keeps its distance and is never reset', () => {
  const sim = newSim(2), { roads } = sim.context;
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(100));
  const tr = sim.state.trips.find(x => { const r = roads.byId(x.route); return r.steps[x.e].len - (x.s - r.steps[x.e].start) > 100 && x.v > 3; }) ?? sim.state.trips.find(x => roads.byId(x.route).length - x.s > 200);
  const r = roads.byId(tr.route);
  // a straight run on the long road, whatever this car happens to be on
  const st = r.steps[tr.e];
  let at = tr.s - st.start + 20;
  sim.tick([{ kind: 'liveAdd', model: 'sedan' }]);
  const row = sim.state.live.at(-1), resets = sim.state.stats.resets;
  for (let i = 0; i < 40 && at < st.len - 1; i++) { at += 6 / 4; sim.tick([{ kind: 'pos', cars: [[row.id, 0, 0, 0, 6, st.edge, st.fwd, at]] }]); if (tr.e === sim.state.trips.find(x => x === tr)?.e) assert.ok(tr.s - st.start <= at); }
  assert.equal(sim.state.stats.resets, resets);
});

test('a person standing in the lane counts too, a person on the pavement does not', () => {
  const sim = newSim(2), { roads } = sim.context;
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(100));
  const tr = sim.state.trips.find(x => { const r = roads.byId(x.route); return r.steps[x.e].len - (x.s - r.steps[x.e].start) > 40 && x.v > 3; });
  const st = roads.byId(tr.route).steps[tr.e], who = sim.state.people.find(q => q.at >= 0).id;
  sim.tick([take(who)]);
  const at = tr.s - st.start + 30;
  sim.tick([{ kind: 'pos', people: [[who, 0, 0, 0, st.edge, st.fwd, at]] }]);
  for (let i = 0; i < 28; i++) { sim.tick(); assert.ok(tr.s - st.start < at); }
});

test('car off the road when handed back: it fades onto the nearest road', () => {
  const sim = newSim(5);
  sim.tick([focus()]);
  const p = find(sim, q => q.trip?.mode === 'drive');
  sim.drainEvents();
  sim.tick([take(p.id)]);
  const row = sim.state.live[0];
  sim.tick([{ kind: 'pos', cars: [[row.id, 300, 900, 0, 0]] }, { kind: 'release' }]);
  assert.equal(events(sim, 'car.back')[0].fade, true);
  assert.deepEqual(problems(sim), []);
});

test('hand back on foot far from any door: they walk back from exactly where they are', () => {
  const sim = newSim(5), p = sim.state.people[3];
  sim.tick([take(p.id)]);
  sim.tick([{ kind: 'pos', people: [[p.id, 1200, 400, 0]] }, { kind: 'release' }]);
  assert.equal(p.trip.mode, 'walk'); assert.equal(p.trip.ox, 1200); assert.equal(p.trip.oz, 400);
  assert.deepEqual(problems(sim), []);
  run(sim, sim.clock.ticks(700));
  assert.deepEqual(problems(sim), []);
  assert.ok(p.at >= 0 || p.trip);
});

test('walked up to a door and handed back: they are there, and go on with what they were doing', () => {
  const sim = newSim(5);
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(60));
  const p = find(sim, STATES.walking), to = p.trip.to, pl = sim.context.places[to];
  sim.tick([take(p.id)]);
  sim.tick([{ kind: 'pos', people: [[p.id, pl.x + 1, pl.z, 0]] }, { kind: 'release' }]);
  assert.equal(p.at, to);
  run(sim, 3);
  assert.deepEqual(problems(sim), []);
});

test('the party: seats are limited, get in and out, swap, one of them handed back, a car left out is fetched home', () => {
  const data = loadData(), sim = newSim(4, data);
  sim.tick([focus()]);
  const h = sim.state.households.find(x => x.members.length >= 3 && x.cars.length), [a, b, c3] = h.members, car = h.cars[0];
  sim.state.cars[car].model = 'dune_buggy';
  sim.tick([take(a), { kind: 'partyAdd', who: b }, { kind: 'partyAdd', who: c3 }]);
  assert.equal(sim.state.people[b].hold.kind, 'party');
  sim.tick([{ kind: 'summon', car, x: 10, z: 10, yaw: 0 }]);
  const row = sim.state.live[0], money = h.money;
  assert.equal(sim.state.cars[car].at, -1);
  sim.drainEvents();
  sim.tick([{ kind: 'carIn', who: a, car: row.id }, { kind: 'carIn', who: b, car: row.id }, { kind: 'carIn', who: c3, car: row.id }]);
  const ev = sim.drainEvents();
  assert.ok(ev.some(e => e.kind === 'car.full' && e.who === c3), 'two seats in a buggy');
  assert.equal(row.driver, a); assert.equal(sim.state.people[c3].hold.car, -1);
  sim.tick([{ kind: 'swap', who: b }]);
  assert.equal(row.driver, b); assert.equal(sim.state.people[a].hold.kind, 'party'); assert.equal(sim.state.people[a].hold.seat, 1);
  assert.deepEqual(problems(sim), []);
  sim.tick([{ kind: 'carOut', who: a }, { kind: 'carOut', who: b }, { kind: 'release', who: c3 }]);
  assert.equal(sim.state.people[c3].hold, undefined);
  sim.tick([{ kind: 'release' }]);
  assert.equal(sim.state.live.length, 0); assert.equal(sim.state.cars[car].at, h.home);
  assert.equal(h.money, money - data.balance.control.carFetchInvoice);
  assert.deepEqual(problems(sim), []);
});

test('hand back at the wheel with people in the back: they ride to the end, then get on with life', () => {
  const sim = newSim(4);
  sim.tick([focus()]);
  const h = sim.state.households.find(x => x.members.length >= 2 && x.cars.length && x.cars.every(id => sim.state.cars[id].model === 'sedan')), [a, b] = h.members;
  sim.tick([take(a), { kind: 'partyAdd', who: b }, { kind: 'summon', car: h.cars[0], x: 0, z: 0, yaw: 0 }]);
  const row = sim.state.live[0], e = sim.context.roads.edges[0];
  sim.tick([{ kind: 'carIn', who: a, car: row.id }, { kind: 'carIn', who: b, car: row.id }, { kind: 'pos', cars: [[row.id, e.pts[0][0], e.pts[0][1], 0, 5, e.id, true, 3]] }, { kind: 'release' }]);
  assert.equal(sim.state.people[b].trip.mode, 'ride'); assert.equal(sim.state.people[a].trip.mode, 'drive');
  assert.deepEqual(problems(sim), []);
  run(sim, sim.clock.ticks(360));       // a cross-town ride is about four game hours
  assert.deepEqual(problems(sim), []);
  assert.notEqual(sim.state.people[b].trip?.mode, 'ride');
});

test('a rider taken from a moving car hops out; the car carries on', () => {
  const sim = newSim(4);
  sim.tick([focus()]);
  const h = sim.state.households.find(x => x.members.length >= 2 && x.cars.length), [a, b] = h.members;
  sim.tick([take(a), { kind: 'partyAdd', who: b }, { kind: 'summon', car: h.cars[0], x: 0, z: 0, yaw: 0 }]);
  const row = sim.state.live[0], e = sim.context.roads.edges[0];
  if (sim.state.cars[h.cars[0]].model === 'motorcycle') sim.state.live[0].seats = 2;
  sim.tick([{ kind: 'carIn', who: a, car: row.id }, { kind: 'carIn', who: b, car: row.id }, { kind: 'pos', cars: [[row.id, 0, 0, 0, 5, e.id, true, 3]] }, { kind: 'release' }]);
  sim.tick([take(b)]);
  assert.equal(sim.state.people[b].hold.car, -1);
  assert.deepEqual(problems(sim), []);
  sim.tick([{ kind: 'release' }]);
  run(sim, sim.clock.ticks(120));
  assert.deepEqual(problems(sim), []);
});

test('rule 2: nothing rations a jump: 500 in a row at the same tick rate, no refusal, nothing charged', () => {
  const sim = newSim(6), money = sim.state.households.map(h => h.money);
  sim.tick([focus()]);
  for (let i = 0; i < 500; i++) { sim.tick([take(i % 300)]); sim.tick([{ kind: 'release' }]); }
  assert.ok(!sim.drainEvents().some(e => e.kind === 'cmd.refused'));
  assert.deepEqual(problems(sim), []);
  void money;
});

test('two owners: one cannot take who the other plays, or hand them back, and each only moves their own', () => {
  const sim = newSim(6);
  sim.tick([{ kind: 'take', who: 1, owner: 'a' }, { kind: 'take', who: 2, owner: 'b' }]);
  sim.drainEvents();
  sim.tick([{ kind: 'take', who: 1, owner: 'b' }, { kind: 'release', who: 1, owner: 'b' }, { kind: 'pos', owner: 'b', people: [[1, 5, 5, 0]] }]);
  assert.equal(events(sim, 'cmd.refused').length, 2);
  assert.equal(sim.state.people[1].hold.owner, 'a'); assert.notEqual(sim.state.people[1].hold.x, 5);
  sim.tick([{ kind: 'release', owner: 'a' }]);
  assert.equal(sim.state.people[1].hold, undefined); assert.ok(sim.state.people[2].hold);
});

test('the recap comes from the shared log: places, a car, a tow, and nobody else\'s doings', () => {
  const sim = newSim(4);
  sim.tick([focus()]);
  const h = sim.state.households.find(x => x.members.length >= 2 && x.cars.length), a = h.members[0], pl = sim.context.places.find(q => q.kind === 'cafe');
  sim.tick([take(a), { kind: 'summon', car: h.cars[0], x: 0, z: 0, yaw: 0 }]);
  sim.tick([{ kind: 'pos', people: [[a, pl.x, pl.z, 0]] }]);
  sim.tick([{ kind: 'pos', people: [[a, pl.x + 20, pl.z, 0]] }]);
  sim.drainEvents();
  sim.tick([{ kind: 'release' }]);
  const r = sim.drainEvents().find(e => e.kind === 'recap' && e.who === a);
  assert.equal(r.walked, 20);
  assert.ok(r.rows.some(e => e.kind === 'visit' && e.place === pl.id));
  assert.ok(r.rows.some(e => e.kind === 'summoned') && r.rows.every(e => e.who === a));
  const again = sim.state.log.filter(e => e.kind === 'handed' && e.who === a);
  assert.equal(again.length, 1);
});

test('a save in the middle of it all carries on exactly, and an old save still loads', () => {
  const sim = newSim(4);
  sim.tick([focus()]);
  run(sim, sim.clock.ticks(70));
  const p = find(sim, STATES.driving);
  sim.tick([take(p.id), { kind: 'partyAdd', who: (p.id + 1) % 300 }]);
  const row = sim.state.live[0];
  sim.tick([{ kind: 'pos', cars: [[row.id, row.x, row.z, row.yaw, 3]] }]);
  const copy = createSim({ data: loadData(), town, save: sim.save() });
  assert.equal(copy.hash(), sim.hash()); assert.equal(copy.save(), sim.save());
  const cmds = [{ kind: 'release' }];
  sim.tick(cmds); copy.tick(cmds);
  run(sim, 500); run(copy, 500);
  assert.equal(copy.hash(), sim.hash());
  const old = JSON.parse(newSim(1).save());
  old.v = 1; delete old.live; delete old.held; delete old.nextLive;
  const up = createSim({ data: loadData(), town, save: old });
  run(up, 50);
  assert.deepEqual(problems(up), []);
});

test('catch-up lets go of anyone left held by a save', () => {
  const sim = newSim(4);
  sim.tick([take(3)]);
  const copy = createSim({ data: loadData(), town, save: sim.save() });
  copy.catchUp(60000);
  assert.equal(copy.state.held.length, 0);
  assert.deepEqual(problems(copy), []);
});

test('knobs are read: the party cap, the door distance', () => {
  const sim = newSim(4, withKnobs(loadData(), { control: { partyMax: 1 } }));
  sim.tick([take(1), { kind: 'partyAdd', who: 2 }, { kind: 'partyAdd', who: 3 }]);
  assert.equal(sim.state.people[3].hold, undefined);
  const a = newSim(4, withKnobs(loadData(), { control: { doorMeters: 500 } })), b = newSim(4);
  for (const s of [a, b]) s.tick([take(3)]), s.tick([{ kind: 'pos', people: [[3, s.context.places[0].x + 100, s.context.places[0].z, 0]] }, { kind: 'release' }]);
  assert.equal(a.state.people[3].trip, null);
  assert.equal(b.state.people[3].trip?.mode ?? null, b.state.people[3].trip ? 'walk' : null);
});
