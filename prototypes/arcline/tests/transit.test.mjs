// Mass transit: lines + stations, a line works with two stations, working stations cut traffic and lift land value.
// Interstate links: a city road or transit line at the edge next to one of your cities links them; linked cities
// send arrivals each month (more over transit), and the world map can list every link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { lineTiles, buildRoad } from '../js/sim/build.js';
import { quoteTransit, buildTransit, quoteStation, placeStation, transitLines, cutTraffic, transitLandValue, transitUpkeep,
  edgeLinks, neighbourArrivals, worldLinkPairs } from '../js/sim/transit.js';
import { regionAt } from '../js/sim/world.js';

test('transit lines unlock by milestone, cost more over water, and refuse buildings', () => {
  freshTuning();
  const { r, x0, z0 } = startCity();
  const line = lineTiles(x0 + 6, z0 + 12, x0 + 30, z0 + 12);
  assert.match(quoteTransit(r, line, 1).why, /milestone/);
  r.milestone = 3;
  const q = quoteTransit(r, line, 1); assert.ok(q.ok); assert.equal(q.cost, 25 * 160);
  r.ter.water[(z0 + 12) * r.size + x0 + 10] = 1;
  assert.equal(quoteTransit(r, line, 1).cost, 24 * 160 + 3 * 160);
  assert.match(quoteTransit(r, [[r.core.x, r.core.z]], 1).why, /building/);
  r.money = 0; assert.match(quoteTransit(r, line, 1).why, /credits/);
});

test('a line works once two stations sit on it; working stations cut traffic and lift land value', () => {
  freshTuning();
  const { r, x0, z0 } = startCity();
  r.milestone = 3; r.money = 1e6;
  assert.ok(buildTransit(r, lineTiles(x0 + 6, z0 + 12, x0 + 30, z0 + 12), 1).ok);
  assert.match(quoteStation(r, x0 + 8, z0 + 20, 1).why, /beside/);
  assert.ok(placeStation(r, x0 + 8, z0 + 13, 1).ok);
  let L = transitLines(r); assert.equal(L.length, 1); assert.equal(L[0].working, false);
  // one station only: nothing changes
  assert.ok(buildRoad(r, lineTiles(x0 + 22, z0 + 16, x0 + 32, z0 + 16)).ok);   // a street right by the second station
  const N = r.size, roadI = (z0 + 16) * N + x0 + 26;
  r.tiles.traffic.fill(1); r.tiles.value.fill(0.3);
  cutTraffic(r); assert.equal(r.tiles.traffic[roadI], 1);
  assert.ok(placeStation(r, x0 + 26, z0 + 13, 1).ok);
  L = transitLines(r); assert.equal(L[0].working, true); assert.equal(L[0].stations.length, 2);
  cutTraffic(r);
  assert.ok(r.tiles.traffic[roadI] < 1 && r.tiles.traffic[roadI] > 1 - T.transitTrafficCut - 1e-6, `cut: ${r.tiles.traffic[roadI]}`);
  const far = (z0 + 3) * N + x0 + 17; assert.equal(r.tiles.traffic[far], 1, 'roads far from stations unchanged');
  transitLandValue(r);
  assert.ok(r.tiles.value[(z0 + 14) * N + x0 + 25] > 0.3);
  assert.ok(Math.abs(r.tiles.value[(z0 + 35) * N + x0 + 17] - 0.3) < 1e-6, 'land far away unchanged');
  assert.equal(transitUpkeep(r), 25 * 2);
  assert.ok(r.lots.filter(l => l.id === 'station-monorail').every(l => l.upkeep > 0 && l.name === 'Monorail station'));
});

/** Put the city's road out to the region's east edge and found the neighbour across it. */
function linkedPair() {
  const c = startCity(); const { world, wr, r, z0 } = c;
  const N = r.size, zEdge = z0 + 3;
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zEdge / 64));
  assert.ok(o, 'a neighbour to the east');
  for (let x = 0; x < N; x++) r.ter.water[zEdge * N + x] = 0;   // keep the test independent of the seed's rivers
  for (let x = 0; x < N; x++) r.ter.height[zEdge * N + x] = 2;
  r.money = 1e6;
  assert.ok(buildRoad(r, lineTiles(c.x0 + 34, zEdge, N - 1, zEdge)).ok);
  return { ...c, o, zEdge };
}

test('interstate: a city road at the edge links to a neighbouring city — none until it is founded', () => {
  freshTuning();
  const { world, r, o } = linkedPair();
  assert.deepEqual(edgeLinks(world, r), [], 'no city next door yet');
  o.city = { name: 'Second city' };
  const links = edgeLinks(world, r);
  assert.equal(links.length, 1); assert.equal(links[0].id, o.id); assert.equal(links[0].road, true); assert.equal(links[0].transit, false);
  const before = r.people.arriving;
  const got = neighbourArrivals(world, r);
  assert.equal(got.people, T.neighbourTrickle); assert.equal(r.people.arriving - before, T.neighbourTrickle);
  assert.deepEqual(r.links, [{ id: o.id, name: o.name, by: 'road' }]);
  const pairs = worldLinkPairs(world); assert.equal(pairs.length, 1);
  assert.deepEqual([pairs[0].a, pairs[0].b].sort(), [r.id, o.id].sort()); assert.equal(pairs[0].by, 'road');
});

test('a transit line to the edge brings more arrivals than a road', () => {
  freshTuning();
  const { world, r, o, x0, z0 } = linkedPair();
  o.city = { name: 'Second city' };
  r.milestone = 3;
  const zl = z0 + 12, N = r.size;
  for (let x = 0; x < N; x++) { r.ter.water[zl * N + x] = 0; r.ter.height[zl * N + x] = 2; }
  assert.ok(buildTransit(r, lineTiles(x0 + 6, zl, N - 1, zl), 1).ok);
  assert.ok(placeStation(r, x0 + 8, zl + 1, 1).ok);
  const got = neighbourArrivals(world, r);
  assert.equal(got.people, T.neighbourTrickle * T.transitTrickleMul);
  assert.equal(r.links[0].by, 'both');
});

test('a road that does not reach the core does not link', () => {
  freshTuning();
  const c = startCity(); const { world, wr, r, z0 } = c;
  const N = r.size, z = z0 + 30;
  for (let x = 0; x < N; x++) { r.ter.water[z * N + x] = 0; r.ter.height[z * N + x] = 2; }
  r.money = 1e6; buildRoad(r, lineTiles(c.x0 + 38, z, N - 1, z));
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(z / 64)); o.city = { name: 'x' };
  assert.equal(edgeLinks(world, r).length, 0);
});
