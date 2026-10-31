// M2, the page's pure parts on the real map: W is the top of the screen, walls stop you, lanes are found, kerbs are kerbs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork } from '../js/world/routes.js';
import { createPaths } from '../js/world/pavement.js';
import { createFeet, createTrail, moveFromInput, pathStep, needsCatchUp, PACE } from '../js/world/walker.js';
import { recapCard, diaryLines } from '../js/client/recap.js';
import { createRoads } from '../js/sim/roads.js';
import { townFromWorld } from '../js/sim/world-town.js';
import { createRails, railPose } from '../js/world/rails.js';
import { createRailCars } from '../js/client/rail-cars.js';

const world = buildWorld(FIRST_MAP), net = buildNetwork(world), feet = createFeet(world, net);
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const buildingsData = read('../data/buildings.json'), townData = townFromWorld(world, buildingsData), roads = createRoads(townData), paths = createPaths(world);

test('W is the top of the screen at any camera turn', () => {
  const w0 = moveFromInput(0, 1, 0); assert.ok(Math.abs(w0.x) < 1e-9); assert.equal(w0.z, -1);
  const d0 = moveFromInput(1, 0, 0); assert.equal(d0.x, 1); assert.ok(Math.abs(d0.z) < 1e-9);
  // the camera has swung a quarter turn: it sits east of the player looking west, so the top of the screen is west
  const w = moveFromInput(0, 1, Math.PI / 2); assert.ok(Math.abs(w.x + 1) < 1e-9); assert.ok(Math.abs(w.z) < 1e-9);
  for (const yaw of [0.3, 1.2, 2.5, -2]) { const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, m = moveFromInput(0, 1, yaw); assert.ok(Math.hypot(m.x - f.x, m.z - f.z) < 1e-9); }
});

test('walls: nobody walks through any building on the map, from any side', () => {
  for (const b of world.buildings) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, w = { x: b.x + Math.sin(a) * (Math.hypot(b.w, b.d) / 2 + 4), z: b.z + Math.cos(a) * (Math.hypot(b.w, b.d) / 2 + 4), yaw: 0, speed: 0 };
    for (let i = 0; i < 90; i++) feet.step(w, b.x - w.x, b.z - w.z, PACE.run, 1 / 30);
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = w.x - b.x, dz = w.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
    assert.ok(Math.abs(lx) >= b.w / 2 - 0.01 || Math.abs(lz) >= b.d / 2 - 0.01, `inside ${b.id}`);
  }
});

test('the river stops you, the bridge does not, and the deck is what you stand on', () => {
  const B = world.bridge;
  assert.ok(feet.blocked(world.river.pts[3][0], world.river.pts[3][1]));
  assert.ok(!feet.blocked(B.cx, B.cz));
  assert.equal(feet.ground(B.cx, B.cz), B.deck);
  const w = { x: B.cx - Math.sin(B.yaw) * B.len / 2, z: B.cz - Math.cos(B.yaw) * B.len / 2, yaw: 0, speed: 0 }, end = { x: B.cx + Math.sin(B.yaw) * (B.len / 2 + 3), z: B.cz + Math.cos(B.yaw) * (B.len / 2 + 3) };
  for (let i = 0; i < 900 && Math.hypot(end.x - w.x, end.z - w.z) > 1; i++) feet.step(w, end.x - w.x, end.z - w.z, PACE.run, 1 / 30);
  assert.ok(Math.hypot(end.x - w.x, end.z - w.z) <= 1, 'walked across');
});

test('a lane is found from its own points, the right way round, and the pavement is not a lane', () => {
  for (const L of net.roads) {
    const i = Math.floor(L.n / 2), hit = feet.lane(L.x[i], L.z[i], 1.5);
    assert.ok(hit, L.id); assert.equal(hit.edge, L.road); assert.equal(hit.fwd, L.id.endsWith(':f'));
    assert.ok(hit.at > 0 && hit.at < roads.edgeById(L.road).len + 1, `${hit.at}`);
  }
  const r = world.roads.find(x => x.cls === 'street'), m = r.pts[Math.floor(r.pts.length / 2)], side = world.lane.halfW + world.lane.pavement / 2, dx = r.pts.at(-1)[0] - r.pts[0][0], dz = r.pts.at(-1)[1] - r.pts[0][1], l = Math.hypot(dx, dz);
  assert.equal(feet.lane(m[0] - dz / l * side, m[1] + dx / l * side, 1.5), null);
});

test('the lane reported by the page and the road metres the sim uses agree within a car length', () => {
  const rails = createRails(net);
  for (const e of roads.edges.filter(x => x.len > 60)) for (const fwd of [true, false]) {
    const r = roads.routeAlong(e.id, fwd, fwd ? roads.nodes[e.b].id : roads.nodes[e.a].id), rail = rails.of(r.id, r);
    const q = railPose(rail, e.len / 2, 4.5, {}), hit = feet.lane(q.x, q.z, 2.6);
    assert.ok(hit, r.id); assert.equal(hit.edge, e.id); assert.ok(Math.abs(hit.at - e.len / 2) < 5, `${e.id}: ${hit.at} against ${e.len / 2}`);
  }
});

test('on the real map, a car reported by the page: the rail car behind it brakes and the 20 s rule still gets it past', async () => {
  const { createSim } = await import('../js/sim/index.js'), { DATA_FILES } = await import('../js/sim/data.js');
  const data = Object.fromEntries(DATA_FILES.map(f => [f, read(`../data/${f}.json`)])), sim = createSim({ seed: 12, data, town: townData }), rails = createRails(net);
  const t = world.towns[0];
  sim.tick([{ kind: 'focus', points: [{ x: t.x, z: t.z }], party: [] }]);
  let tr = null;
  for (let i = 0; i < 12000 && !tr; i++) { sim.tick(); tr = sim.state.trips.find(x => { const r = sim.routeById(x.route), st = r.steps[x.e]; return x.v > 4 && st.len - (x.s - st.start) > 90; }); }
  assert.ok(tr, 'a car on a long road');
  const r = sim.routeById(tr.route), ahead = railPose(rails.of(r.id, r), tr.s + 50, 4.5, {}), L = feet.lane(ahead.x, ahead.z, 3.4);
  assert.ok(L);
  sim.tick([{ kind: 'liveAdd', model: 'sedan' }]);
  const row = sim.state.live[0];
  sim.tick([{ kind: 'pos', cars: [[row.id, ahead.x, ahead.z, ahead.yaw, 0, L.edge, L.fwd, L.at]] }]);
  let slowest = 99;
  const start = r.steps[tr.e].start;
  for (let i = 0; i < 60; i++) { sim.tick(); slowest = Math.min(slowest, tr.v); assert.ok(tr.s - start < L.at, 'through the player'); }
  assert.ok(slowest < 0.5, `slowest ${slowest}`);
  const resets = sim.state.stats.resets;
  for (let i = 0; i < 80; i++) sim.tick();
  assert.ok(sim.state.stats.resets > resets, 'reset');
});

test('a summoned car: at the kerb, clear of the lane, near you, and out of sight when the camera allows', () => {
  const t = world.towns[0], s = feet.kerb(t.x + 20, t.z + 20);
  assert.ok(s.d >= 16 && s.d <= 90);
  const L = feet.lane(s.x, s.z, 3); assert.ok(L && L.d > 1.2 && L.d < 2.4, `${L?.d}`);
  const seenNorth = (x, z) => z < t.z + 20, hidden = feet.kerb(t.x + 20, t.z + 20, { seen: seenNorth });
  assert.equal(hidden.hidden, true); assert.ok(hidden.z >= t.z + 20);
  assert.equal(feet.kerb(t.x, t.z, { seen: () => true }).hidden, false, 'still finds a spot when everywhere is in view');
});

test('tap to walk stays on the pavement and reaches the spot', () => {
  const t = world.towns[0], a = roads.nodes.find(n => Math.hypot(n.x - t.x, n.z - t.z) < 90), b = [...roads.nodes].filter(n => n.zone === a.zone).sort((p, q) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(p.x - a.x, p.z - a.z))[0];
  const start = { x: a.x + 6, z: a.z + 6 }, end = { x: b.x + 6, z: b.z + 6 }, route = roads.route(a.id, b.id), path = paths.of(route.id, route, start, end), w = { ...start, yaw: 0, speed: 0 };
  let on = 0, n = 0;
  for (let i = 0; i < 6000; i++) { const d = pathStep(w, path); if (!d) break; feet.step(w, d.x, d.z, PACE.run, 1 / 30); n++; if (world.roadDistance(w.x, w.z) > world.lane.halfW - 0.3) on++; }
  assert.ok(Math.hypot(end.x - w.x, end.z - w.z) < 1.5, `ended ${Math.hypot(end.x - w.x, end.z - w.z)} m off`);
  assert.ok(on / n > 0.8, `on the pavement ${on / n}`);
});

test('the trail, and when a follower gives up walking', () => {
  const t = createTrail();
  for (let x = 0; x <= 20; x += 0.1) t.push(x, 0);
  assert.ok(Math.abs(t.behind(5).x - 15) < 1);
  assert.equal(needsCatchUp(100, 18, 0), false, 'never while you are driving away');
  assert.equal(needsCatchUp(40, 0, 0), true);
  assert.equal(needsCatchUp(8, 5, 4), true, 'walled in');
  assert.equal(needsCatchUp(8, 5, 0), false);
});

test('rail to live and back: the same entry, no step in the drawing, the sim\'s number takes over', () => {
  const rails = createRails(net), r = roads.route(roads.nodes[0].id, roads.nodes[5].id), routes = () => r;
  const types = new Map([['sedan', { len: 4.5 }]]), cars = createRailCars({ rails, routes, types });
  const snap = (extra = {}) => ({ cars: [[7, 'sedan', r.id, 30, 8, 0, 3, 2]], events: [], live: [], ...extra });
  cars.apply(snap());
  const c = cars.byTrip.get(7), a = cars.pose(c, {});
  cars.apply({ cars: [], live: [], events: [{ kind: 'took.done', owner: 'solo', live: { id: 1, trip: 7, route: r.id, s: 30, v: 8, model: 'sedan', car: 2 } }] });
  assert.equal(cars.byLive.get(1), c, 'the same car'); assert.equal(c.gone, 0);
  const b = cars.pose(c, {});
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6);
  c.fixed.x += 1.5;   // the player has it a metre and a half off the rail
  const before = { ...c.fixed };
  cars.apply({ cars: [[9, 'sedan', r.id, 30, 8, 0, 3, 2]], live: [], events: [{ kind: 'car.back', live: 1, trip: 9, route: r.id, s: 30, v: 8, fade: false }] });
  const after = cars.pose(cars.byTrip.get(9), {});
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 1e-3, 'not a jump');
  assert.equal(cars.cars.length, 1, 'never two of it');
  let last = after, worst = 0;
  for (let i = 0; i < 90; i++) { cars.step(1 / 60, 1); const q = cars.pose(cars.byTrip.get(9), {}), step = Math.hypot(q.x - last.x, q.z - last.z); worst = Math.max(worst, step); last = q; }
  assert.ok(worst < 0.4, `worst frame step ${worst} m`);
  assert.equal(cars.byTrip.get(9).blend, null);
});

test('the card says what happened, in plain words', () => {
  const roster = { people: [{ name: 'Ada Birch' }, { name: 'Bo Marl' }], places: [{ kind: 'cafe', name: null }, { kind: 'park' }], actions: { sleep: { label: 'Sleeping' }, work: { label: 'At work' } } };
  const card = recapCard({ who: 0, walked: 240, drove: 1800, rows: [{ kind: 'visit', place: 0 }, { kind: 'visit', place: 0 }, { kind: 'car.in', model: 'sedan' }, { kind: 'fetched', amount: 5 }, { kind: 'friends', a: 0, b: 1 }] }, roster, () => 'Meadowlark Sedan');
  assert.equal(card.title, 'What did Ada just do?');
  assert.deepEqual(card.lines, ['Walked 240 m.', 'Drove 1.8 km.', 'Stopped by Cafe.', 'Got into the Meadowlark Sedan.', 'Left the car out. The tow gnome took it home for 5 coins.', 'Made a friend: Bo.']);
  assert.deepEqual(recapCard({ who: 1, walked: 0, drove: 0, rows: [] }, roster).lines, ['Not much. A quiet moment.']);
  assert.deepEqual(diaryLines([[1, 'sleep', 1], [9, 'work', 0], [10, 'work', 0]], 5, roster), ['At work, Cafe']);
});

test('a car has as many seats as Roverlands says', () => {
  const v = read('../../roverlands/data/vehicles.json'), seats = read('../data/balance.json').control.carSeats, models = new Set(read('../data/people.json').cars);
  for (const m of models) assert.equal(seats[m], v.vehicles.find(x => x.id === m).seats.length, m);
});

// ---- the iPhone list: nobody at the pedals means nobody reversing
import { restPedals, fitsGarage } from '../js/sim/parking.js';
import { occludeK } from '../js/world/sightline.js';
test('a car at rest gets no pedal: the brake pedal is reverse under 1 m/s', () => {
  assert.deepEqual(restPedals(0), { gas: 0, brake: 0 });
  assert.deepEqual(restPedals(0.9), { gas: 0, brake: 0 });
  assert.equal(restPedals(-0.9).brake, 0);
  assert.ok(restPedals(5).brake > 0);
  assert.equal(restPedals(-3).brake, 0, 'rolling back is stopped with the gas, never the brake');
  assert.ok(restPedals(-3).gas > 0);
});
test('a tall jeep fits the garage, a truck does not', () => {
  assert.ok(fitsGarage({ width: 2.26, height: 2.25, len: 4.43 }));
  assert.ok(!fitsGarage({ width: 2.86, height: 3.5, len: 6.3 }));
});
test('only a building between you and the camera comes down, and only as far as it must', () => {
  const b = { x: 0, z: 0, y: 0, yaw: 0, w: 10, d: 10, h: 15, roof: 'flat' }, cam = { x: 0, y: 12, z: 12 };
  assert.equal(occludeK(b, { x: 30, y: 0, z: 0 }, { x: 30, y: 12, z: 12 }), 0, 'off to one side');
  const k = occludeK(b, { x: 0, y: 0, z: -7 }, cam);
  assert.ok(k > 0.2 && k <= 0.9, String(k));
  assert.equal(occludeK(b, { x: 0, y: 0, z: 7 }, cam), 0, 'you are in front of it');
});
