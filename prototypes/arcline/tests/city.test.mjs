// The city sim end to end, the way a player starts: found a city, draw roads, zone, power, water — then people move
// in on their own (round 2: immigration whenever there are free homes, no ships), homes and shops grow, money moves
// (positive from the first month for a sensible small city), a milestone unlocks things, and a save round-trips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { useTuning, T } from '../js/sim/tuning.js';
import { useCatalog } from '../js/sim/catalog.js';
import { generateWorld } from '../js/sim/world.js';
import { newRegion, found, saveRegion, loadRegion, ZONE } from '../js/sim/region.js';
import { lineTiles, rectTiles, buildRoad, paintZone, place, buildLine, quotePlace, buildWall, buildTurret, bulldoze } from '../js/sim/build.js';
import { tick, census, demand, housing, checkMilestone, nextMilestone, immigrate, immigrationRate, appeal, monthBudget, colonyGrant } from '../js/sim/city.js';
import { solvePower } from '../js/sim/networks.js';
import { isFlat, level } from '../js/sim/terrain.js';

const here = new URL('../data/', import.meta.url);
useTuning(JSON.parse(readFileSync(new URL('tuning.json', here))));
useCatalog(JSON.parse(readFileSync(new URL('catalog.json', here))));

/** A region with a big flat dry patch: flatten one for the test so it never depends on the seed's hills. */
function startCity() {
  const w = generateWorld({ seed: 12, cells: 8 });
  const wr = w.regions.find(r => r.span === 2 && r.land > 0.7) || w.regions.find(r => r.land > 0.7);
  const r = newRegion(w, wr);
  const N = r.size, x0 = 20, z0 = 20, S = 40;
  for (let z = z0; z < z0 + S; z++) for (let x = x0; x < x0 + S; x++) { const i = z * N + x; r.ter.water[i] = 0; r.ter.deposit[i] = 0; }
  level(r.ter, x0, z0, S, S, 2);
  r.ter.water[(z0 + 5) * N + x0 + 30] = 1;   // a pond for the pump
  found(r, x0 + 2, z0 + 2);
  return { r, x0, z0 };
}

test('a founded city grows from its arrivals: roads + zones + power + water → homes, people, money', () => {
  const { r, x0, z0 } = startCity();
  const core = place(r, 'col-core', x0 + 2, z0 + 2); assert.ok(core.ok, core.why);
  // a main road east from the core, side streets south
  assert.ok(buildRoad(r, lineTiles(x0 + 5, z0 + 3, x0 + 34, z0 + 3)).ok);
  for (const sx of [x0 + 10, x0 + 20, x0 + 28]) assert.ok(buildRoad(r, lineTiles(sx, z0 + 4, sx, z0 + 30)).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 6, z0 + 5, x0 + 9, z0 + 28), ZONE.R).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 11, z0 + 5, x0 + 14, z0 + 28), ZONE.R).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 16, z0 + 5, x0 + 19, z0 + 20), ZONE.C).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 21, z0 + 5, x0 + 26, z0 + 20), ZONE.I).ok);
  const pump = place(r, 'svc-water', x0 + 30, z0 + 6); assert.ok(pump.ok, pump.why);
  assert.ok(buildLine(r, lineTiles(x0 + 30, z0 + 8, x0 + 6, z0 + 8), 'pipe').ok);
  const plant = place(r, 'svc-power', x0 + 31, z0 + 10); assert.ok(plant.ok, plant.why);
  const money0 = r.money;
  for (let d = 0; d < 180; d++) tick(r, 1);
  const c = census(r);
  assert.ok(c.homes > 0, 'homes grew');
  assert.ok(r.people.total >= T.foundingSettlers * 0.8, `settlers moved in: ${r.people.total}`);
  assert.ok(c.jobs > 0, 'shops or industry grew');
  assert.ok(r.lots.some(l => l.kind === 'zoned' && l.zone === 'R'));
  assert.notEqual(r.money, money0, 'money moved');
  assert.ok(r.power.supply > 0 && r.power.share > 0, 'the grid is live');
});

test('more arrivals than homes: they wait, and homes keep growing for them', () => {
  const { r, x0, z0 } = startCity();
  place(r, 'col-core', x0 + 2, z0 + 2);
  buildRoad(r, lineTiles(x0 + 5, z0 + 3, x0 + 34, z0 + 3));
  buildRoad(r, lineTiles(x0 + 10, z0 + 4, x0 + 10, z0 + 30));
  paintZone(r, rectTiles(x0 + 6, z0 + 5, x0 + 9, z0 + 30), ZONE.R);
  paintZone(r, rectTiles(x0 + 11, z0 + 5, x0 + 14, z0 + 30), ZONE.R);
  r.people.arriving = 300;
  const d0 = demand(r).R; assert.ok(d0 > 0.3, `homes wanted: ${d0}`);
  for (let d = 0; d < 90; d++) tick(r, 1);
  assert.ok(housing(r) > 40, `homes for the waiting: ${housing(r)}`);
});

test('milestones unlock in order', () => {
  const { r } = startCity();
  assert.equal(r.milestone, 0); assert.equal(nextMilestone(r), T.milestone1);
  r.people.total = T.milestone2 + 1; checkMilestone(r);
  assert.equal(r.milestone, 2);
  assert.ok(r.log.some(e => e.kind === 'milestone'));
});

test('placing: refuses what is not unlocked, not flat, or not on its deposit; walls and turrets cost money', () => {
  const { r, x0, z0 } = startCity();
  assert.equal(quotePlace(r, 'svc-university', x0 + 20, z0 + 20).ok, false);       // locked
  assert.match(quotePlace(r, 'out-metal', x0 + 20, z0 + 20).why, /deposit/);
  const m = r.money;
  assert.ok(buildWall(r, lineTiles(x0 + 1, z0 + 35, x0 + 30, z0 + 35)).ok);
  assert.ok(buildTurret(r, 'tur-pulse', x0 + 15, z0 + 34).ok);
  assert.ok(r.money < m);
  solvePower(r);
  assert.ok(bulldoze(r, [[x0 + 15, z0 + 34]]).ok); assert.equal(r.turrets.length, 0);
});

test('a save round-trips every field (the real save call)', () => {
  const { r, x0, z0 } = startCity();
  place(r, 'col-core', x0 + 2, z0 + 2); buildRoad(r, lineTiles(x0 + 5, z0 + 3, x0 + 20, z0 + 3));
  paintZone(r, rectTiles(x0 + 6, z0 + 5, x0 + 9, z0 + 9), ZONE.R);
  for (let d = 0; d < 40; d++) tick(r, 1);
  const s = JSON.stringify(saveRegion(r));
  const back = loadRegion(JSON.parse(s));
  for (const k of Object.keys(r)) {
    if (k === 'ter' || k === 'tiles') continue;
    assert.deepEqual(JSON.parse(JSON.stringify(back[k])), JSON.parse(JSON.stringify(r[k])), `field ${k}`);
  }
  for (const k of Object.keys(r.tiles)) assert.deepEqual([...back.tiles[k]], [...r.tiles[k]], `tiles.${k}`);
  for (const k of ['height', 'water', 'deposit', 'amount', 'flora']) assert.deepEqual([...back.ter[k]], [...r.ter[k]], `ter.${k}`);
});

/** The small city every money/growth test starts from: roads, R/C/I, a pump on the pond, a plant — what a player lays
 *  down in the first minutes — plus, when asked, a wall ring with gates and pulse guns. */
function smallCity({ walls = false } = {}) {
  const { r, x0, z0 } = startCity();
  place(r, 'col-core', x0 + 2, z0 + 2);
  buildRoad(r, lineTiles(x0 + 5, z0 + 3, x0 + 34, z0 + 3));
  for (const sx of [x0 + 10, x0 + 20, x0 + 28]) buildRoad(r, lineTiles(sx, z0 + 4, sx, z0 + 30));
  paintZone(r, rectTiles(x0 + 6, z0 + 5, x0 + 9, z0 + 28), ZONE.R);
  paintZone(r, rectTiles(x0 + 11, z0 + 5, x0 + 14, z0 + 28), ZONE.R);
  paintZone(r, rectTiles(x0 + 16, z0 + 5, x0 + 19, z0 + 20), ZONE.C);
  paintZone(r, rectTiles(x0 + 21, z0 + 5, x0 + 26, z0 + 20), ZONE.I);
  assert.ok(place(r, 'svc-water', x0 + 30, z0 + 6).ok);
  buildLine(r, lineTiles(x0 + 30, z0 + 8, x0 + 6, z0 + 8), 'pipe');
  assert.ok(place(r, 'svc-power', x0 + 31, z0 + 10).ok);
  if (walls) {
    const a = x0, b = z0, c = x0 + 36, d = z0 + 36;
    assert.ok(buildWall(r, [...lineTiles(a, b, c, b), ...lineTiles(c, b, c, d), ...lineTiles(c, d, a, d), ...lineTiles(a, d, a, b)]).ok);
    for (const [tx, tz] of [[x0 + 2, z0 + 12], [x0 + 2, z0 + 26], [x0 + 34, z0 + 20], [x0 + 34, z0 + 30], [x0 + 18, z0 + 34], [x0 + 8, z0 + 34], [x0 + 30, z0 + 2]]) assert.ok(buildTurret(r, 'tur-pulse', tx, tz).ok, `turret ${tx},${tz}`);
  }
  solvePower(r);
  return { r, x0, z0 };
}

test('people move in on their own whenever there are free homes — no ships — faster in a nicer city', () => {
  const { r } = smallCity();
  assert.equal(r.ships.passing.length, 0);
  r.people.arriving = 0; r.people.total = 20;
  // no free homes: nobody comes
  assert.equal(housing(r), 0); assert.equal(immigrate(r, 10), 0);
  for (let d = 0; d < 30; d++) tick(r, 1);
  assert.ok(r.people.total > 20 && r.people.moved > 0, `moved in: ${r.people.total}`);
  assert.ok(r.people.total <= housing(r), 'never more people than homes');
  // a high homes tax, a recent breach or a blackout make the city less attractive: fewer newcomers a day
  const base = immigrationRate(r);
  r.taxes.R = 0.15; assert.ok(immigrationRate(r) < base, 'high tax'); r.taxes.R = 0.09;
  r.threat = { lastBreach: r.day }; assert.ok(appeal(r).parts.scared && immigrationRate(r) < base, 'scared off'); r.threat = null;
  r.power.share = 0.2; assert.ok(immigrationRate(r) < base * 0.7, 'brownout'); r.power.share = 1;
  // more people → more newcomers a day (the city snowballs)
  const small = immigrationRate(r); r.people.total *= 10; assert.ok(immigrationRate(r) > small);
});

test('a sensibly built small colony with walls and turrets pays its way from the first month', () => {
  const { r } = smallCity({ walls: true });
  const nets = [];
  for (let m = 0; m < 6; m++) { for (let d = 0; d < 30; d++) tick(r, 1); nets.push(Math.round(monthBudget(r).net)); }
  assert.ok(nets.every(n => n > 0), `monthly balance ${nets}`);
  assert.ok(r.turrets.length >= 7 && census(r).homes > 0);
  // the Colony grant is part of that early income and fades as the city grows
  const g0 = colonyGrant(r); assert.ok(g0 > 0 && monthBudget(r).income.grant === g0);
  r.people.total = T.grantFadePop / 2; assert.ok(Math.abs(colonyGrant(r) - T.colonyGrant / 2) < 1e-6);
  r.people.total = T.grantFadePop + 1; assert.equal(colonyGrant(r), 0);
});

test('growth: the first milestone comes within ten real minutes and the city keeps climbing', () => {
  const { r } = smallCity({ walls: true });
  let day = null;
  for (let d = 0; d < 200 && day == null; d++) { tick(r, 1); if (r.milestone >= 1) day = r.day; }
  assert.ok(day != null, `milestone 1 not reached: ${r.people.total} people`);
  const minutes = day * T.dayLengthSec / 60;
  assert.ok(minutes <= 10, `milestone 1 after ${minutes} real minutes`);
  const p = r.people.total; for (let d = 0; d < 60; d++) tick(r, 1);
  assert.ok(r.people.total > p, `still growing: ${p} → ${r.people.total}`);
});
