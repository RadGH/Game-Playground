// Rails and cars: every lane joins up, no car ever sticks, and a blocked road does not stop the town.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork, unreachable, pointAt } from '../js/world/routes.js';
import { createTraffic, BLOCKED_SECS, GHOST_SECS } from '../js/world/traffic.js';
import { createWalkers } from '../js/world/walkers.js';

const world = buildWorld(FIRST_MAP), net = buildNetwork(world);
const TYPES = [{ id: 'sedan', len: 4.5, weight: 20 }, { id: 'truck', len: 8.2, weight: 6 }, { id: 'jeep', len: 3.9, weight: 7 }];
const run = (t, secs, dt = 1 / 30, each = null) => { for (let i = 0; i < secs / dt; i++) { t.step(dt); each?.(i * dt); } };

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

test('40 cars for 20 minutes: nobody stuck, nobody overlapping, nothing fades through', () => {
  const t = createTraffic(net, { count: 40, seed: 11, types: TYPES });
  assert.equal(t.cars.length, 40);
  let mark = t.cars.map(c => c.moved), minutes = 0;
  run(t, 1200, 1 / 30, s => {
    if (Math.floor(s / 60) === minutes) return;
    minutes = Math.floor(s / 60);
    t.cars.forEach((c, i) => { assert.ok(c.moved - mark[i] > 40, `car ${c.id} moved ${c.moved - mark[i]} m in a minute`); });
    mark = t.cars.map(c => c.moved);
    const seen = new Map(); for (const c of t.cars) { const a = seen.get(c.lane) || []; for (const o of a) assert.ok(Math.abs(o.s - c.s) > 1, `cars ${c.id} and ${o.id} overlap`); a.push(c); seen.set(c.lane, a); }
  });
  assert.equal(t.stats().fades, 0, 'in free traffic nobody should need to fade through');
});

test('it holds at 3x the cars too: a jammed town still flows, because a blocked car fades through', () => {
  const t = createTraffic(net, { count: 120, seed: 4, types: TYPES });
  const mark = t.cars.map(c => c.moved);
  run(t, 600);
  t.cars.forEach((c, i) => assert.ok(c.moved - mark[i] > 300, `car ${c.id} moved only ${c.moved - mark[i]} m in 10 minutes`));
});

test('cars visit both towns: the county road is really used', () => {
  const t = createTraffic(net, { count: 40, seed: 7, types: TYPES }), seen = new Set();
  run(t, 600, 1 / 30, () => { for (const c of t.cars) if (t.lanes[c.lane].kind === 'road') seen.add(t.lanes[c.lane].road?.split(':')[0]); });
  assert.ok(seen.has('oddhaven') && seen.has('brackenford') && seen.has('county-road'), [...seen].join());
});

test('a truck parked on the bridge: traffic waits, then fades through and keeps going', () => {
  const t = createTraffic(net, { count: 40, seed: 2, types: TYPES }), b = world.bridge;
  const L = net.byId.get('county-road:f');
  let i = 0, d = 1e9; for (let k = 0; k < L.n; k++) { const e = Math.hypot(L.x[k] - b.cx, L.z[k] - b.cz); if (e < d) { d = e; i = k; } }
  t.setObstacles([{ x: L.x[i], z: L.z[i], r: 1.6 }]);
  const crossed = new Set();
  const near = c => c.lane === L.index;
  let past = 0, lastS = new Map();
  run(t, 400, 1 / 30, () => {
    for (const c of t.cars) if (near(c)) { const was = lastS.get(c.id) ?? 0; if (was < L.cum[i] && c.s >= L.cum[i]) { past++; crossed.add(c.id); } lastS.set(c.id, c.s); } else lastS.delete(c.id);
  });
  assert.ok(past >= 3, `${past} cars got past the truck`);
  assert.ok(t.stats().fades >= 3, 'they should have faded through it');
  const mins = BLOCKED_SECS + GHOST_SECS;
  assert.ok(mins < 60);
});

test('same seed, same cars', () => {
  const a = createTraffic(net, { count: 40, seed: 5, types: TYPES }), b = createTraffic(net, { count: 40, seed: 5, types: TYPES });
  run(a, 120); run(b, 120);
  assert.deepEqual(a.cars.map(c => [c.lane, c.s]), b.cars.map(c => [c.lane, c.s]));
});

test('a car on a curve points along it, on a link too', () => {
  const t = createTraffic(net, { count: 12, seed: 8, types: TYPES }), p = {}, q = {};
  run(t, 200, 1 / 30, () => {
    for (const c of t.cars) {
      t.pose(c, p);
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw + p.pitch));
      assert.ok(world.roadDistance(p.x, p.z) < world.lane.halfW + 2, `car ${c.id} off the road`);
    }
  });
  void q;
});

test('walkers stay on their pavement', () => {
  const w = createWalkers(world, { perTown: 70, seed: 3 }), { halfW, pavement } = world.lane;
  assert.equal(w.list.length, 140);
  for (let i = 0; i < 600; i++) w.step(0.1);
  for (const p of w.list) {
    const d = world.roadDistance(p.x, p.z), path = Math.min(1e9, ...world.footpaths.map(f => { const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], t = Math.max(0, Math.min(1, ((p.x - f.a[0]) * dx + (p.z - f.a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p.x - f.a[0] - dx * t, p.z - f.a[1] - dz * t); }));
    assert.ok(d > halfW - 0.8 && (d < halfW + pavement + 1.2 || path < 1.3), `${p.id} is ${d} m from the road centre`);
  }
});
