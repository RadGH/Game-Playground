// Round 2 (owner play-test 2026-11-16): power reaches like water and passes through zones and buildings; power lines
// get pylons spaced up to PYLON_SPAN apart that re-space when a line grows; roads run under gates (a road through a
// wall makes a gate, a wall across a road leaves one); placed buildings move free for a minute, then for 10%; the
// Comms timetable and called ships; the world-map picture is saved beside the city.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity } from './arcline-setup.mjs';
import { item, cat } from '../js/sim/catalog.js';
import { ZONE } from '../js/sim/region.js';
import { solvePower, pylonPlan, POWER_REACH, PYLON_SPAN, reachOf } from '../js/sim/networks.js';
import { lineTiles, rectTiles, buildLine, buildRoad, quoteRoad, buildWall, quoteWall, place, paintZone, bulldoze, GATE,
  quoteMove, moveLot, moveFee, moveProblem, MOVE_FREE_SEC } from '../js/sim/build.js';
import { scheduleTick, scheduleView, requestVisit, REQUESTS, VISITS, ensureSchedule } from '../js/sim/schedule.js';
import { answer } from '../js/sim/ships.js';

/** A lone powered consumer far from the city: a Metal Drill with no deposit check (we make one). */
function drillAt(r, x, z) {
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) r.ter.deposit[(z + k) * r.size + x + j] = 1;
  const q = place(r, 'out-metal', x, z); assert.ok(q.ok, q.why); return q.lot;
}

test(`power reaches ${POWER_REACH} tiles from a live line, and no farther`, () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  // a line south from the main road, 20 tiles long
  assert.ok(buildLine(r, lineTiles(x0 + 20, z0 + 4, x0 + 20, z0 + 30), 'power').ok);
  const near = drillAt(r, x0 + 20 + POWER_REACH, z0 + 28);        // its nearest tile is exactly POWER_REACH away
  const far = drillAt(r, x0 + 20 + POWER_REACH + 3, z0 + 40);     // well out of reach of everything
  solvePower(r);
  assert.ok(near.powered > 0, 'within reach: powered');
  assert.equal(far.powered, 0, 'out of reach: no power');
  assert.ok(r.power.reach[(z0 + 28) * r.size + x0 + 20 + POWER_REACH], 'the overlay shows the reach');
  assert.ok(!r.power.reach[(z0 + 52) * r.size + x0 + 50], 'and not everywhere');
  // the reach array stays off the save
  assert.ok(!JSON.stringify(r.power).includes('reach'));
});

test('zoned land and buildings hand power on (no pole needed between them)', () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  const lone = drillAt(r, x0 + 40, z0 + 40); solvePower(r); assert.equal(lone.powered, 0, 'far from everything');
  // paint homes zone from the road down toward it: zoned land carries the power
  assert.ok(paintZone(r, rectTiles(x0 + 38, z0 + 4, x0 + 39, z0 + 37), ZONE.R).ok);
  solvePower(r);
  assert.ok(lone.powered > 0, 'the zone carried power to it');
});

test(`pylons stand at most ${PYLON_SPAN} tiles apart, evenly, with one at each end and corner`, () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  const line = lineTiles(x0 + 5, z0 + 20, x0 + 17, z0 + 20);          // 13 tiles: 12 apart end to end
  assert.ok(buildLine(r, line, 'power').ok);
  let P = pylonPlan(r);
  const xs = P.poles.map(p => p.x).sort((a, b) => a - b);
  assert.deepEqual([xs[0], xs.at(-1)], [x0 + 5, x0 + 17], 'ends');
  assert.equal(xs.length, 4, 'ceil(12 / 5) = 3 gaps → 4 pylons');
  for (let k = 1; k < xs.length; k++) assert.ok(xs[k] - xs[k - 1] <= PYLON_SPAN && xs[k] - xs[k - 1] >= 3, 'even spacing');
  assert.equal(P.spans.length, 3, 'a wire between each pair');
  assert.ok(P.poles.every(p => p.axis === 'x'));
  // extend it: the poles re-space (same line, now 20 apart → 4 gaps of 5)
  assert.ok(buildLine(r, lineTiles(x0 + 18, z0 + 20, x0 + 25, z0 + 20), 'power').ok);
  P = pylonPlan(r);
  const xs2 = P.poles.map(p => p.x).sort((a, b) => a - b);
  assert.deepEqual(xs2, [0, 5, 10, 15, 20].map(d => x0 + 5 + d), 're-spaced to the full span');
  // turn a corner: a pylon on the corner with two arms, and the new run along z
  assert.ok(buildLine(r, lineTiles(x0 + 25, z0 + 21, x0 + 25, z0 + 32), 'power').ok);
  P = pylonPlan(r);
  const corner = P.poles.find(p => p.x === x0 + 25 && p.z === z0 + 20);
  assert.ok(corner?.corner, 'corner pylon has two arms');
  assert.ok(P.poles.some(p => p.axis === 'z'), 'the new run faces along z');
  for (const [a, b] of P.spans) { const A = P.poles[a], B = P.poles[b]; assert.ok(Math.abs(A.x - B.x) + Math.abs(A.z - B.z) <= PYLON_SPAN, 'no wire longer than the span'); }
  // a pylon never stands on a road: one crossing the main road slides off it
  assert.ok(buildLine(r, lineTiles(x0 + 30, z0 + 1, x0 + 30, z0 + 8), 'power').ok);
  P = pylonPlan(r);
  assert.ok(!P.poles.some(p => r.tiles.road[p.z * r.size + p.x]), 'no pylon on a road');
});

test('the ghost reach while drawing matches the rule', () => {
  const { r } = startCity();
  const s = reachOf(r, [[50, 50]]);
  assert.ok(s.has(50 * r.size + 50 + POWER_REACH)); assert.ok(!s.has(50 * r.size + 50 + POWER_REACH + 1));
});

test('roads run under gates: a road through a wall makes a gate (gate price), a wall across a road leaves one', () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  r.money = 1e6;
  // a wall line across the main road (road along z0 + 3)
  const wall = lineTiles(x0 + 30, z0 + 1, x0 + 30, z0 + 8);
  const q = quoteWall(r, wall);
  assert.equal(q.gates.length, 1, 'one gate where the road crosses');
  assert.equal(q.cost, item('wall-1').cost * (wall.length - 1) + item('gate').cost);
  assert.ok(buildWall(r, wall).ok);
  const gi = (z0 + 3) * r.size + x0 + 30;
  assert.equal(r.tiles.wall[gi], GATE); assert.ok(r.tiles.road[gi], 'the road is still there under the gate');
  // a new road drawn through a plain wall tile: that tile becomes a gate
  const qr = quoteRoad(r, lineTiles(x0 + 26, z0 + 6, x0 + 34, z0 + 6));
  assert.equal(qr.gates.length, 1); assert.ok(qr.cost >= item('gate').cost);
  assert.ok(buildRoad(r, lineTiles(x0 + 26, z0 + 6, x0 + 34, z0 + 6)).ok);
  assert.equal(r.tiles.wall[(z0 + 6) * r.size + x0 + 30], GATE);
  // a road along an existing gate costs nothing extra
  r.tiles.road[gi] = 0;
  const q3 = quoteRoad(r, [[x0 + 30, z0 + 3]]);
  assert.equal(q3.gates.length, 0); assert.equal(q3.cost, cat().roads[0].cost, 'just the street');
});

test('roads reach the region edge', () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  r.money = 1e6;
  for (let x = 0; x < x0; x++) { const i = (z0 + 3) * r.size + x; r.ter.water[i] = 0; r.ter.height[i] = r.ter.height[(z0 + 3) * r.size + x0]; }
  const res = buildRoad(r, lineTiles(x0 + 4, z0 + 3, 0, z0 + 3));
  assert.ok(res.ok, res.why); assert.ok(r.tiles.road[(z0 + 3) * r.size + 0], 'the edge tile has road');
});

test('moving a placed building: free for a minute, then 10%, same placement checks; not zoned lots', () => {
  const { r, x0, z0 } = startCity({ S: 60 });
  r.money = 100000;
  const t0 = 1_000_000;
  const q = place(r, 'svc-park', x0 + 12, z0 + 6, { placedAt: t0 }); assert.ok(q.ok, q.why);
  const lot = q.lot;
  assert.equal(moveFee(lot, t0 + 10_000).cost, 0); assert.equal(moveFee(lot, t0 + 10_000).secondsLeft, MOVE_FREE_SEC - 10);
  const m1 = quoteMove(r, lot, x0 + 12, z0 + 10, t0 + 10_000); assert.ok(m1.ok, m1.why); assert.equal(m1.cost, 0);
  assert.equal(quoteMove(r, lot, x0 + 12, z0 + 2, t0).why, 'A road is in the way', 'same checks as building it');
  assert.equal(quoteMove(r, lot, x0 + 13, z0 + 6, t0).ok, true, 'overlapping its own old spot is fine');
  const money = r.money;
  assert.ok(moveLot(r, lot, x0 + 12, z0 + 10, t0 + 10_000).ok);
  assert.equal(r.money, money); assert.equal(lot.z, z0 + 10);
  assert.equal(r.tiles.lot[(z0 + 10) * r.size + x0 + 12], r.lots.indexOf(lot)); assert.equal(r.tiles.lot[(z0 + 6) * r.size + x0 + 12], -1);
  // after the minute: 10% of its price
  const later = t0 + (MOVE_FREE_SEC + 1) * 1000, fee = Math.round(item('svc-park').cost * 0.1);
  assert.equal(quoteMove(r, lot, x0 + 15, z0 + 10, later).cost, fee);
  assert.ok(moveLot(r, lot, x0 + 15, z0 + 10, later).ok); assert.equal(r.money, money - fee);
  // the Colony Core can move (its centre moves with it)
  const core = r.lots.find(l => l.id === 'col-core');
  assert.ok(moveLot(r, core, x0 + 2, z0 + 8, later).ok); assert.deepEqual([r.core.x, r.core.z], [x0 + 2, z0 + 8]);
  // zoned lots don't
  assert.ok(moveProblem({ kind: 'zoned', id: 'zR' }));
});

test('Comms timetable: regular visits come by on their beat; called ships arrive after the delay and can be answered', () => {
  const { r } = startCity({ comms: true, money: 50000 });
  solvePower(r);
  ensureSchedule(r);
  const v = scheduleView(r);
  assert.equal(v.visits.length, VISITS.length); assert.ok(v.visits.every(x => /in \d+ days|tomorrow|any moment/.test(x.when)));
  // call a warship
  const before = r.money, req = REQUESTS.find(q => q.kind === 'warship');
  const res = requestVisit(r, req.id); assert.ok(res.ok, res.why); assert.equal(r.money, before - req.fee);
  assert.equal(requestVisit(r, req.id).ok, false, 'one at a time');
  assert.ok(scheduleView(r).requests.find(q => q.id === req.id).pending);
  let arrived = null;
  for (let d = 0; d < req.delay + 1 && !arrived; d++) { r.day += 1; arrived = scheduleTick(r).find(e => e.type === 'ship-arrived'); }
  assert.ok(arrived, 'the called warship came'); assert.equal(arrived.ship.kind, 'warship');
  r.stock.crystal = 1000;
  assert.ok(answer(r, arrived.ship.id, 1).ok, 'answerable like any other ship');
  // the regular patrol shows up on its beat
  const p = VISITS.find(x => x.id === 'patrol');
  r.day = (r.foundedDay ?? 0) + p.first;
  assert.ok(scheduleTick(r).some(e => e.type === 'ship-arrived' && e.why === 'patrol'));
  // no array listening → missed
  r.lots = r.lots.filter(l => !item(l.id)?.comms); solvePower(r);
  r.day += p.every + 1;
  assert.ok(scheduleTick(r).some(e => e.type === 'visit-missed'));
});
