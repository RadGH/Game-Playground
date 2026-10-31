// Rails and the join: every lane joins up, every sim route lands on them, and the one traffic rule (the sim's) drives every car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork, unreachable, pointAt } from '../js/world/routes.js';
import { buildRail, createRails, railPose } from '../js/world/rails.js';
import { createPaths, pathAt } from '../js/world/pavement.js';
import { createSim } from '../js/sim/index.js';
import { townFromWorld } from '../js/sim/world-town.js';
import { createRoads } from '../js/sim/roads.js';
import { problems, createStuckWatch } from '../js/sim/audit.js';
import { DATA_FILES } from '../js/sim/data.js';
import { readFileSync } from 'node:fs';

const world = buildWorld(FIRST_MAP), net = buildNetwork(world);
const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = townFromWorld(world, data.buildings), roads = createRoads(town);
const focusOn = t => ({ kind: 'focus', points: [{ x: t.x, z: t.z }], party: [] });

test('every lane can reach every other lane', () => {
  assert.deepEqual(unreachable(net), []);
  for (const L of net.lanes) { assert.ok(L.next.length > 0, `${L.id} is a dead end`); assert.ok(L.len > 0.5, `${L.id} is ${L.len} m`); }
});

test('rails are unbroken: a lane ends where its next lane begins, and they stay on the road', () => {
  const { halfW } = world.lane;
  for (const L of net.lanes) {
    for (const j of L.next) {
      const N = net.lanes[j], gap = Math.hypot(L.x[L.n - 1] - N.x[0], L.z[L.n - 1] - N.z[0]);
      assert.ok(gap < 0.01, `${L.id} -> ${N.id} jumps ${gap} m`);
    }
    for (let i = 0; i < L.n; i += 7) assert.ok(world.roadDistance(L.x[i], L.z[i]) < halfW + 1.5, `${L.id} runs ${world.roadDistance(L.x[i], L.z[i])} m off the road`);
  }
});

test('cars keep right: opposite lanes of a road are on opposite sides, right of travel', () => {
  for (const L of net.roads) {
    const i = Math.floor(L.n / 2), r = world.roads.find(x => x.id === L.road), k = Math.floor(r.pts.length / 2);
    const fwd = L.id.endsWith(':f') ? 1 : -1, a = r.pts[k], b = r.pts[k + 1];
    const dx = (b[0] - a[0]) * fwd, dz = (b[1] - a[1]) * fwd, side = (L.x[i] - a[0]) * -dz + (L.z[i] - a[1]) * dx;
    assert.ok(side > 0, `${L.id} is on the left`);
  }
});

test('pointAt walks the rail in metres', () => {
  const L = net.roads[0], p = pointAt(L, L.len / 2), q = pointAt(L, L.len / 2 + 2);
  assert.ok(Math.abs(Math.hypot(p.x - q.x, p.z - q.z) - 2) < 0.2);
});

test('the bridge lanes run on the deck height', () => {
  const L = net.byId.get('county-road:f'), b = world.bridge;
  let hits = 0;
  for (let i = 0; i < L.n; i++) if (Math.hypot(L.x[i] - b.cx, L.z[i] - b.cz) < b.len / 2 - 2) { assert.ok(Math.abs(L.y[i] - b.deck) < 0.01); hits++; }
  assert.ok(hits > 40);
});

test('there is one traffic model: nothing outside the sim counts seconds or blocks a car', () => {
  const src = f => readFileSync(new URL(f, import.meta.url), 'utf8');
  for (const f of ['../js/client/rail-cars.js', '../js/world/rails.js', '../js/client/traffic-view.js']) assert.ok(!/blocked|BLOCKED|queue|askJunction/.test(src(f)), `${f} has traffic rules of its own`);
  assert.throws(() => src('../js/world/traffic.js'), 'the old rail traffic is gone');
});

test('every route the sim can make lands on the lanes, with no gap anywhere on it', () => {
  const nodes = town.nodes.map(n => n.id);
  let checked = 0;
  for (let i = 0; i < nodes.length; i += 3) for (let j = 1; j < nodes.length; j += 4) {
    if (i === j) continue;
    const r = roads.route(nodes[i], nodes[j]); if (!r.steps.length) continue;
    const rail = buildRail(net, r), p = {}, q = {};
    railPose(rail, 0, 4.5, q);
    for (let s = 2; s <= r.length; s += 2) {
      railPose(rail, s, 4.5, p);
      const hop = Math.hypot(p.x - q.x, p.z - q.z);
      assert.ok(hop < 5, `${r.id} jumps ${hop.toFixed(1)} m at ${s}`);
      assert.ok(world.roadDistance(p.x, p.z) < world.lane.halfW + 1.6, `${r.id} leaves the road at ${s}`);
      Object.assign(q, p);
    }
    checked++;
  }
  assert.ok(checked > 60, `only ${checked} routes`);
});

test('a car stays on the right of its road: the rail is the lane, not the middle of the road', () => {
  const edge = town.edges.find(e => e.points.length > 20), r = roads.route(edge.a, edge.b), rail = buildRail(net, r);
  const at = railPose(rail, r.length / 2, 4.5, {}), ctr = roads.at(r, r.length / 2);
  void ctr; assert.ok(Math.abs(world.roadDistance(at.x, at.z) - world.lane.offset) < 0.7, String(world.roadDistance(at.x, at.z)));
});

test('five days of the sim drive the rail: every car on the road at every look, heading along it', () => {
  const sim = createSim({ seed: 3, data, town }), rails = createRails(net), t0 = world.towns[0];
  const p = {}, seen = new Set();
  let looks = 0;
  sim.tick([focusOn(t0)]);
  for (let i = 0; i < sim.clock.ticksPerDay * 5; i++) {
    sim.tick();
    if (i % 37) continue;
    for (const trip of sim.state.trips) {
      const route = sim.routeById(trip.route); if (!route.steps.length) continue;
      railPose(rails.of(trip.route, route), trip.s, 4.5, p); looks++;
      assert.ok(world.roadDistance(p.x, p.z) < world.lane.halfW + 2, `trip ${trip.id} off the road`);
      seen.add(trip.route);
    }
  }
  assert.ok(looks > 2000 && seen.size > 40, `${looks} looks, ${seen.size} routes`);
  assert.deepEqual(problems(sim), []);
});

test('a truck parked on the bridge: both ways keep flowing, by the sim\'s one rule, and no car overlaps it for long', () => {
  const sim = createSim({ seed: 2, data, town }), bridge = world.roads.find(r => r.id === world.bridge.road);
  const mid = (world.bridge.from + world.bridge.to) * 2 / 2;
  sim.tick([{ kind: 'placeObstacle', edge: bridge.id, pos: mid, len: 16, dir: 0 }]);
  // send everyone with a car across the river, and let two days run
  const c = sim.context, far = c.places.filter(pl => pl.role !== 'home' && pl.zone !== c.places[0].zone);
  const before = sim.state.stats.resets;
  const drivers = sim.state.people.filter(p => p.car >= 0).slice(0, 12);
  const orders = drivers.map((p, i) => ({ kind: 'order', who: p.id, order: { kind: 'go', place: (c.places[p.home].zone === 'oddhaven' ? c.places.filter(x => x.zone === 'brackenford' && x.role !== 'home') : c.places.filter(x => x.zone === 'oddhaven' && x.role !== 'home'))[i % 5].id } }));
  sim.tick(orders);
  const watch = createStuckWatch(sim);
  for (let i = 0; i < sim.clock.ticksPerDay * 2; i++) { sim.tick(); if (i % 160 === 0) watch.check(); }
  assert.ok(sim.state.stats.resets > before, `only ${sim.state.stats.resets - before} resets`);
  assert.deepEqual(watch.found, []);
  assert.deepEqual(problems(sim), []);
  assert.ok(sim.state.stats.trips > 60);
  void far;
});

test('walkers keep to the pavement: door, kerb side, across at the junctions, door', () => {
  const paths = createPaths(world), sim = createSim({ seed: 4, data, town }), c = sim.context;
  const { halfW, pavement } = world.lane, homes = c.places.filter(p => p.zone === 'oddhaven');
  let checked = 0, onPave = 0, onRoad = 0;
  for (let i = 0; i < homes.length; i += 3) for (let j = 2; j < homes.length; j += 11) {
    const a = homes[i], b = homes[j]; if (a === b) continue;
    const route = c.roads.route(a.node, b.node), path = paths.of(route.id, route, a, b);
    assert.ok(Math.hypot(path.pts[0][0] - a.x, path.pts[0][1] - a.z) < 0.01, 'it starts at the door');
    assert.ok(Math.hypot(path.pts.at(-1)[0] - b.x, path.pts.at(-1)[1] - b.z) < 0.01, 'it ends at the door');
    assert.ok(path.length < (route.length + 80) * 1.3, `a ${route.length} m road walk took ${path.length} m`);
    for (let k = 0; k <= 40; k++) {
      const p = pathAt(path, k / 40), d = world.roadDistance(p.x, p.z);
      if (d >= halfW && d < halfW + pavement + 1.5) onPave++; else if (d < halfW) onRoad++;
    }
    checked++;
  }
  assert.ok(checked > 60);
  assert.ok(onPave > onRoad * 3.5, `pavement ${onPave}, road ${onRoad}: people are walking down the road`);
});
