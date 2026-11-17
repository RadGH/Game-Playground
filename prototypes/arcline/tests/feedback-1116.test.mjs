// Owner reports 2026-11-16 (evening), city + world + HUD:
//   #75 a new region showed the last city's cars in its grass and water → the view's traffic resets per region
//   #74 a road at the region edge: the neighbour starts with that road; the world map links two cities only when roads meet
//   #83 a bridge drawn below the ground → every deck sits at least at the height of both its banks
//   #85 income per day (the actual pay-out), #79 the day bar's progress to it
//   #84 zoned buildings show how close they are to levelling up and what they need — and actually do level up
//   #80 power / water warnings near and over the limit
//   #71 street lights along the roads and neon signs at the shops
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { Traffic } from '../js/render/traffic.js';
import { generateWorld, regionAt } from '../js/sim/world.js';
import { newRegion, found, ZONE } from '../js/sim/region.js';
import { buildRoad, lineTiles, paintZone, rectTiles, addLot } from '../js/sim/build.js';
import { tick, dailyNet, dayProgress, levelUp, grow, monthBudget, DAYS_PER_MONTH } from '../js/sim/city.js';
import { bridgeDecks, solvePower } from '../js/sim/networks.js';
import { settleRivers, level } from '../js/sim/terrain.js';
import { edgeRoadTiles, seedEdgeRoads, citiesLinked, roadsMeet } from '../js/sim/transit.js';
import { summarize } from '../js/save.js';
import { utilityStatus, limitLevel, demandInfo } from '../js/sim/advice.js';
import { rng } from '../../../citykit/js/kit/rng.js';
import { cat } from '../js/sim/catalog.js';
import { streetPlan, LAMP_EVERY } from '../js/render/street.js';

// ------------------------------------------------------------------ #75
test('#75 traffic belongs to one region: switching to another leaves no car from the last city', () => {
  const { r } = startCity();
  r.people.total = 900;
  const tr = new Traffic();
  for (let k = 0; k < 20; k++) tr.update(r, 0.1);
  assert.ok(tr.list.length > 10, `the first city has traffic (${tr.list.length})`);
  // a brand-new region (not founded, no roads): nothing drives there
  const world = generateWorld({ seed: 33, cells: 8 }), fresh = newRegion(world, world.regions[0]);
  tr.update(fresh, 0.1);
  assert.equal(tr.list.length, 0, 'no leftover vehicles in the new region');
  // a founded city with its own roads: every vehicle is on one of ITS road tiles
  const { r: other } = startCity({ seed: 40 }); other.people.total = 600;
  for (let k = 0; k < 10; k++) tr.update(other, 0.1);
  for (const v of tr.list) assert.ok(other.tiles.road[Math.floor(v.z) * other.size + Math.floor(v.x)], `vehicle at ${v.x.toFixed(1)},${v.z.toFixed(1)} is on a road`);
});

// ------------------------------------------------------------------ #74
/** City A with a road to its east border, saved as a summary on the world record. → { world, wr, r, o, zEdge } */
function cityWithBorderRoad() {
  const c = startCity(); const { world, wr, r, z0 } = c;
  const N = r.size, zEdge = z0 + 3;
  for (let x = 0; x < N; x++) { r.ter.water[zEdge * N + x] = 0; r.ter.height[zEdge * N + x] = 2; }
  r.money = 1e6; assert.ok(buildRoad(r, lineTiles(c.x0 + 34, zEdge, N - 1, zEdge)).ok);
  wr.city = summarize(r);
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zEdge / 64));
  return { ...c, o, zEdge };
}
test('#74 a city summary keeps its border roads, and a new neighbour starts with a road pointing out at each one', () => {
  freshTuning();
  const { world, wr, r, o, zEdge } = cityWithBorderRoad();
  assert.deepEqual(wr.city.edgeRoads, edgeRoadTiles(r));
  assert.ok(wr.city.edgeRoads.some(([x, z]) => x === r.size - 1 && z === zEdge), 'the east-border road tile is saved');
  const n = newRegion(world, o);
  const laid = seedEdgeRoads(world, n);
  assert.equal(laid, T.edgeStub ?? 3, 'one stub, edgeStub tiles long');
  const zl = wr.wz + zEdge - o.wz;
  for (let k = 0; k < laid; k++) assert.ok(n.tiles.road[zl * n.size + k], `stub tile ${k} runs straight in from the west border`);
  assert.equal(n.tiles.road[zl * n.size + laid], 0, 'and stops there');
  assert.equal(n.tiles.road[(zl + 1) * n.size + 0], 0, 'nothing beside it');
  assert.equal(seedEdgeRoads(world, n), 0, 'safe to run more than once');
});
test('#74 the world map links two cities only when their border roads meet', () => {
  freshTuning();
  const { world, wr, r, o, zEdge } = cityWithBorderRoad();
  // the neighbour founded but with no road at the border: no link
  o.city = { name: 'B', founded: true, edgeRoads: [] };
  assert.equal(citiesLinked(world, wr, o), false);
  assert.equal(citiesLinked(world, o, wr), false);
  // a road of theirs on the border but a few tiles off: still no link
  o.city.edgeRoads = [[0, wr.wz + zEdge - o.wz + 4, 1]];
  assert.equal(roadsMeet(world, wr, o), false);
  // their stub, laid by seedEdgeRoads, meets ours: linked, both ways
  const n = newRegion(world, o); seedEdgeRoads(world, n); found(n, 30, 30);
  o.city = { ...summarize(n), founded: true };
  assert.equal(citiesLinked(world, wr, o), true);
  assert.equal(citiesLinked(world, o, wr), true);
  // our road goes: the link goes
  wr.city = { ...wr.city, edgeRoads: [] };
  assert.equal(citiesLinked(world, wr, o), false);
  assert.ok(r);
});

// ------------------------------------------------------------------ #83
/** Every straight bridge run across `r`: the deck is at least the bank height at both ends. */
function checkDecks(r) {
  const N = r.size, decks = bridgeDecks(r); let runs = 0;
  for (const [i, deck] of decks) {
    const x = i % N, z = (i / N) | 0;
    assert.ok(deck >= r.ter.height[i], 'deck above the water');
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // walk along the road over water to the first tile that isn't a bridge: if it's dry land with this road on it,
      // it's a bank of this bridge and the deck must not be lower than it
      let cx = x, cz = z; for (;;) { cx += dx; cz += dz; if (cx < 0 || cz < 0 || cx >= N || cz >= N) break; const j = cz * N + cx; if (!r.tiles.road[j]) break; if (!r.ter.water[j]) { runs++; assert.ok(deck >= r.ter.height[j], `deck ${deck} at ${x},${z} below its bank ${r.ter.height[j]} at ${cx},${cz}`); break; } }
    }
  }
  return runs;
}
test('#83 a bridge over a river carved below its banks sits at bank height (the reported case)', () => {
  freshTuning();
  const { r, x0, z0 } = startCity();
  const N = r.size;
  level(r.ter, x0, z0 + 8, 30, 20, 3);
  for (let z = z0 + 8; z < z0 + 28; z++) for (let x = x0 + 12; x < x0 + 17; x++) r.ter.water[z * N + x] = 1;
  settleRivers(r.ter);
  assert.ok(r.ter.height[(z0 + 15) * N + x0 + 14] < 3, 'the river sits below its banks');
  r.money = 1e6; assert.ok(buildRoad(r, lineTiles(x0 + 8, z0 + 15, x0 + 22, z0 + 15)).ok);
  const decks = bridgeDecks(r);
  assert.equal(decks.size, 5, 'five bridge tiles');
  for (const d of decks.values()) assert.equal(d, 3, 'every deck at the banks\' height');
  assert.ok(checkDecks(r) >= 2);
});
test('#83 on generated worlds every road across water has its deck at or above both banks', () => {
  freshTuning();
  let checked = 0;
  for (const seed of [7, 19, 4242]) {
    const world = generateWorld({ seed, cells: 8 });
    for (const wr of world.regions.filter(w => w.river || w.coast).slice(0, 3)) {
      const r = newRegion(world, wr), N = r.size; r.money = 1e9;
      // a road straight across the first few crossings of each row
      for (let z = 4; z < N - 4; z += 9) {
        for (let x = 1; x < N - 2; x++) {
          const i = z * N + x; if (r.ter.water[i] || !r.ter.water[i + 1]) continue;
          let k = 1; while (x + k < N && r.ter.water[i + k]) k++;
          if (x + k >= N || k > 12) continue;
          buildRoad(r, lineTiles(x, z, x + k, z)); x += k;
        }
      }
      checked += checkDecks(r);
    }
  }
  assert.ok(checked >= 10, `checked ${checked} bridge ends`);
});

// ------------------------------------------------------------------ #85 #79
test('#85 the HUD\'s "per day" is exactly what one day adds to the money; #79 the day bar runs 0 → 1 over a day', () => {
  freshTuning();
  const { r } = startCity();
  r.people.total = 120;
  tick(r, 1);                              // settle a first day so the budget exists
  const before = r.money;
  r.day = Math.floor(r.day) + 0.25;
  assert.ok(Math.abs(dayProgress(r) - 0.25) < 1e-9);
  tick(r, 0.7); assert.equal(r.money, before, 'nothing is paid mid-day');
  tick(r, 0.1);                            // crosses the day line
  assert.ok(dayProgress(r) < 0.1, 'the bar starts again');
  assert.ok(Math.abs((r.money - before) - dailyNet(r, r.budget)) < 1e-6, `paid ${r.money - before}, HUD says ${dailyNet(r, r.budget)}`);
  assert.ok(Math.abs(dailyNet(r, r.budget) - monthBudget(r).net / DAYS_PER_MONTH) < 1e-6, 'a day is a 30th of the month\'s budget');
  // broke: only income (minus loans) is paid
  r.money = (T.debtShutdown ?? -5000) - 10; const b = monthBudget(r);
  assert.ok(Math.abs(dailyNet(r, b) - (b.inTotal - b.upkeep.loans) / DAYS_PER_MONTH) < 1e-9);
});

// ------------------------------------------------------------------ #84
/** A tier-1 home beside the road with zoned room behind it, on good land, powered and watered. */
function homeReadyToGrow() {
  const c = startCity(); const { r, x0, z0 } = c, N = r.size;
  const x = x0 + 12, z = z0 + 4;           // just south of the main road (z0 + 3)
  assert.ok(paintZone(r, rectTiles(x, z, x + 1, z + 1), ZONE.R).ok);
  const t1 = cat().zones.R.find(t => t.tier === 1);
  const lot = addLot(r, { n: 999, id: 'zone-R-1', kind: 'zoned', zone: 'R', tier: 1, x, z, w: 1, d: 1, face: 0, recipe: t1.recipe, params: { seed: 1, floors: 2 }, people: 12, jobs: 0, power: -1, water: 0, upkeep: 0, built: r.day - 100, value: 0.5 });
  for (let k = -2; k < 4; k++) for (let j = -2; j < 4; j++) r.tiles.value[(z + k) * N + x + j] = 0.6;
  r.people.total = 400; r.milestone = 1;
  lot.powered = 1; lot.wet = 1;
  return { ...c, lot };
}
test('#84 levelUp: a ready home lists every need met; a missing one shows as a plain-words need and lowers the bar', () => {
  freshTuning();
  const { r, lot } = homeReadyToGrow();
  // 2026-11-17: a 1×1 home on a 2×2 plot's next step is to combine into a building the plot's size
  const u = levelUp(r, lot);
  assert.equal(u.top, false); assert.equal(u.kind, 'combine'); assert.equal(u.nextTier, 1);
  assert.deepEqual([u.spot.w, u.spot.d], [2, 2]);
  assert.ok(u.ready, 'ready: ' + u.needs.filter(n => !n.ok).map(n => n.text).join(' / '));
  assert.equal(u.progress, 1);
  lot.built = r.day - 30;
  const v = levelUp(r, lot), missing = v.needs.filter(n => !n.ok).map(n => n.key).sort();
  assert.deepEqual(missing, ['age']);
  assert.ok(v.progress < 1 && v.progress > 0.5, `progress ${v.progress}`);
  assert.match(v.needs.find(n => n.key === 'age').text, /30 more days/);
  // the plot isn't flat: the room need says so
  lot.built = r.day - 100; r.ter.height[(lot.z + 1) * r.size + lot.x + 1] += 1;
  const w = levelUp(r, lot); assert.equal(w.ready, false); assert.match(w.needs.find(n => n.key === 'room').text, /flat/);
});
test('#84 a ready home really combines into its plot, then aims a level up (with water)', () => {
  freshTuning();
  const { r, lot } = homeReadyToGrow();
  const keep = lot.n;
  grow(r, rng(5));
  const now = r.lots.find(l => l.n === keep);
  assert.ok(now, 'the same building (it keeps its number)');
  assert.equal(now.tier, 1, 'same level');
  assert.deepEqual([now.w, now.d], [2, 2], 'on its whole 2×2 plot');
  for (let k = 0; k < now.d; k++) for (let j = 0; j < now.w; j++) assert.equal(r.lots[r.tiles.lot[(now.z + k) * r.size + now.x + j]], now, 'its tiles point at it');
  now.built = r.day - 100; now.powered = 1; now.wet = 0;
  const u = levelUp(r, now);
  assert.equal(u.kind, 'level'); assert.equal(u.nextTier, 2, 'and now aims for the next level');
  assert.ok(u.needs.some(n => n.key === 'water' && !n.ok && /pipe/.test(n.text)), 'level 2 needs water');
});

// ------------------------------------------------------------------ #80
test('#80 power and water: ok under 85% use, near from 85%, over past 100%, with what is cut off and what to build', () => {
  assert.equal(limitLevel(100, 50), 'ok'); assert.equal(limitLevel(100, 85), 'near'); assert.equal(limitLevel(100, 100), 'near'); assert.equal(limitLevel(100, 101), 'over'); assert.equal(limitLevel(0, 0), 'none');
  freshTuning();
  const { r } = startCity();
  solvePower(r);
  const ok = utilityStatus(r, 'power');
  assert.equal(ok.level, 'ok'); assert.ok(ok.builds.some(b => b.id === 'svc-power' && b.open), 'suggests a Fusion Plant');
  // a city using more than it makes: over, and the short buildings are named
  const { lot } = homeReadyToGrow(); void lot;
  r.power = { supply: 40, demand: 45, share: 40 / 45 };
  for (const l of r.lots) if ((l.power ?? 0) < 0) l.powered = 40 / 45;
  r.lots.push({ id: 'zone-R-1', kind: 'zoned', zone: 'R', tier: 1, x: 0, z: 0, w: 1, d: 1, power: -1, powered: 0, people: 6, jobs: 0 });
  const over = utilityStatus(r, 'power');
  assert.equal(over.level, 'over');
  assert.ok(over.cut.some(c => /no power line/.test(c.why)), 'names the building with no power at all');
  r.lots.pop();
  const water = utilityStatus(r, 'water');
  assert.ok(water.builds.some(b => b.id === 'svc-water'), 'suggests a Water Pump');
  const dm = demandInfo(r);
  for (const z of ['R', 'C', 'I']) { assert.ok(dm[z].reasons.length >= 1, `${z} has a reason`); assert.ok(Number.isFinite(dm[z].value)); }
});

// ------------------------------------------------------------------ #71
test('#71 street lights every few tiles on straight roads (none on crossings or corners), arms over the road; signs at the shops', () => {
  freshTuning();
  const { r, x0, z0 } = startCity();
  const N = r.size;
  assert.ok(buildRoad(r, lineTiles(x0 + 12, z0 + 4, x0 + 12, z0 + 20)).ok);   // a side street south off the main road
  // a shop beside the side street
  const t1 = cat().zones.C.find(t => t.tier === 1);
  assert.ok(paintZone(r, rectTiles(x0 + 13, z0 + 8, x0 + 13, z0 + 8), ZONE.C).ok);
  const shops = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) { const lot = addLot(r, { n: seed, id: 'zone-C-1', kind: 'zoned', zone: 'C', tier: 1, x: x0 + 13, z: z0 + 4 + seed * 2, w: 1, d: 1, face: 1, recipe: t1.recipe, params: { seed }, people: 0, jobs: 6, power: -1, built: 0 }); shops.push(lot); }
  r.lineRev = (r.lineRev || 0) + 1;
  const plan = streetPlan(r), lamps = plan.filter(s => s.id === 'st-lamp'), signs = plan.filter(s => s.id === 'st-billboard');
  assert.ok(lamps.length >= 8, `${lamps.length} lamps`);
  for (const l of lamps) {
    const tx = Math.floor(l.x), tz = Math.floor(l.z), i = tz * N + tx;
    assert.ok(r.tiles.road[i], 'a lamp stands on a road tile');
    const isR = (x, z) => r.tiles.road[z * N + x] > 0, ax = isR(tx + 1, tz) || isR(tx - 1, tz), az = isR(tx, tz + 1) || isR(tx, tz - 1);
    assert.notEqual(ax, az, `no lamp on a crossing or corner (${tx},${tz})`);
    assert.equal((ax ? tx : tz) % LAMP_EVERY, 0, 'spaced along the road');
    // the arm reaches back toward the middle of the road
    const toMid = [tx + 0.5 - l.x, tz + 0.5 - l.z];
    if (!l.params.kind) assert.ok(toMid[0] * l.arm[0] + toMid[1] * l.arm[1] > 0.3, 'arm over the road');
    assert.equal([[1, 0], [0, 1], [-1, 0], [0, -1]][l.turn].join(), l.arm.join(), 'the model turn matches the arm');
  }
  assert.ok(signs.length >= 3 && signs.length <= shops.length, `${signs.length} signs for ${shops.length} shops (most, not all)`);
  for (const s of signs) {
    const i = Math.floor(s.z) * N + Math.floor(s.x);
    assert.ok(r.tiles.road[i], 'a sign stands on the pavement of a road');
    assert.ok(shops.some(l => Math.abs(l.x + 0.5 - s.x) <= 1.05 && Math.abs(l.z + 0.5 - s.z) <= 1.05), 'beside its shop');
    const lampHere = lamps.find(l => Math.floor(l.x) === Math.floor(s.x) && Math.floor(l.z) === Math.floor(s.z));
    if (lampHere) assert.ok(Math.hypot(lampHere.x - s.x, lampHere.z - s.z) > 0.5, 'the lamp keeps clear of the sign');
  }
  // homes and industry get no signs
  assert.ok(signs.every(s => r.tiles.zone[Math.floor(s.z) * N + Math.floor(s.x)] !== ZONE.R));
});
