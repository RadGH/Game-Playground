// Round 4 (owner 2026-11-17), statistics + links:
//   the daily history behind the Statistics charts (one row a day, capped, older days folded, old saves start fresh),
//   the defence tallies, the Neighbours report (world map + Statistics read one rule),
//   (a) transit links need a line with a station at the shared border on BOTH sides,
//   (b) a neighbour saved before border roads were recorded keeps its road link (worked out from its save on load),
//   (c) a region opened before its neighbour built a border road gets the starter stub next time it opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { regionAt, generateWorld } from '../js/sim/world.js';
import { newRegion, found, saveRegion, loadRegion } from '../js/sim/region.js';
import { buildRoad, lineTiles, place } from '../js/sim/build.js';
import { tick } from '../js/sim/city.js';
import { buildTransit, placeStation, edgeLinks, edgeTransitTiles, transitMeets, linkKind, citiesLinked, linkReport, linkBoost,
  lateEdgeRoads, seedEdgeRoads, neighbourArrivals } from '../js/sim/transit.js';
import { COLS, recordDay, sampleCity, series, ensureHistory, noteKill, noteDamage, noteSwarm, ensureTally, recentCap, oldCap, wallHealth } from '../js/sim/stats.js';
import { summarize, edgesFromSave, newWorldSave, loadWorld, saveRegionTo, storage, KEYS, pack, regionKey } from '../js/save.js';

class FakeStorage {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}

// ------------------------------------------------------------------ history
test('history: one row a day with every column, a second sample the same day replaces it', () => {
  freshTuning();
  const { r } = startCity();
  assert.equal(r.history, undefined, 'a save from before 2026-11-17 has no history');
  ensureHistory(r);
  assert.deepEqual(r.history.recent, [], 'it starts recording from now');
  r.people.total = 120; r.money = 5000;
  const row = recordDay(r);
  assert.equal(row.length, COLS.length);
  assert.equal(row[COLS.indexOf('p')], 120); assert.equal(row[COLS.indexOf('m')], 5000);
  recordDay(r); assert.equal(r.history.recent.length, 1, 'same day: replaced, not added');
  tick(r, 1); recordDay(r); assert.equal(r.history.recent.length, 2);
  const s = series(r); assert.deepEqual(s.days, r.history.recent.map(x => x[0])); assert.equal(s.p.length, 2);
});

test('history: capped — the last T.statsRecentDays days daily, older days folded into blocks, the whole story kept', () => {
  freshTuning();
  const { r } = startCity();
  T.statsRecentDays = 30; T.statsOldRows = 12;
  try {
    let killsIn = 0;
    for (let d = 1; d <= 600; d++) {
      r.day = d; r.people.total = d;
      noteKill(r, 2); killsIn += 2;
      recordDay(r);
    }
    const h = r.history;
    assert.equal(h.recent.length, recentCap(), 'recent holds exactly the cap');
    assert.ok(h.old.length <= oldCap(), `old rows ${h.old.length} ≤ ${oldCap()}`);
    assert.ok(h.every > 10, 'older blocks widened as the city aged');
    assert.equal(h.recent[h.recent.length - 1][0], 600, 'the newest day is last');
    const all = series(r);
    assert.ok(all.days[0] <= 40, `the story still starts near day 1 (first row day ${all.days[0]})`);
    for (let i = 1; i < all.days.length; i++) assert.ok(all.days[i] > all.days[i - 1], 'days in order');
    const kills = all.k.reduce((a, b) => a + b, 0);
    assert.equal(kills, killsIn, 'kills add up across folding (counts are summed, not averaged)');
    const last30 = series(r, 30); assert.equal(last30.days.length, 30);
    // a folded row is dated by its first day and holds the block's average (people = day here): inside the block
    assert.ok(all.p[0] >= all.days[0] && all.p[0] < all.days[1], `first block: day ${all.days[0]}, people ${all.p[0]}`);
    // size: about 16 numbers a row, a few hundred rows at most
    assert.ok(JSON.stringify(h).length < 40000, `history JSON ${JSON.stringify(h).length} chars`);
  } finally { freshTuning(); }
});

test('history + tallies survive save and load; an old save loads and records', () => {
  freshTuning();
  const { r } = startCity();
  noteKill(r, 5); noteDamage(r, 'wall-broken'); recordDay(r);
  const back = loadRegion(JSON.parse(JSON.stringify(saveRegion(r))));
  assert.deepEqual(back.history.recent, r.history.recent);
  assert.equal(back.stats.kills, 5); assert.equal(back.stats.wallsBroken, 1);
  // a save from before: no history, no stats
  const old = JSON.parse(JSON.stringify(saveRegion(r))); delete old.history; delete old.stats;
  const o = loadRegion(old);
  assert.doesNotThrow(() => { tick(o, 1); recordDay(o); });
  assert.equal(o.history.recent.length, 1); assert.equal(o.stats.kills, 0);
});

test('defence tallies: kills, damage per day, swarms faced and held (held = nothing broke for T.swarmHoldDays)', () => {
  freshTuning();
  const { r } = startCity();
  noteKill(r, 3); noteDamage(r, 'building-wrecked'); noteDamage(r, 'turret-wrecked'); noteDamage(r, 'nonsense');
  let row = recordDay(r);
  assert.equal(row[COLS.indexOf('k')], 3); assert.equal(row[COLS.indexOf('x')], 2);
  assert.equal(ensureTally(r).dayKills, 0, 'the day\'s tallies reset after a row');
  noteSwarm(r); r.day += 1; recordDay(r); assert.equal(r.stats.swarms, 0, 'still under way');
  r.day += 3; recordDay(r); assert.equal(r.stats.swarms, 1); assert.equal(r.stats.held, 1, 'nothing broke: held');
  noteSwarm(r); noteDamage(r, 'wall-broken'); r.day += 4; recordDay(r);
  assert.equal(r.stats.swarms, 2); assert.equal(r.stats.held, 1, 'a breach: faced but not held');
  assert.equal(wallHealth(r), 1, 'no walls: full health');
});

// ------------------------------------------------------------------ links: shared setup
/** City r with a monorail + 2 stations running to its east border on row zl, and the region east of it. */
function railToEdge() {
  const c = startCity(); const { world, wr, r, z0, x0 } = c;
  const N = r.size, zl = z0 + 12;
  for (let x = 0; x < N; x++) { r.ter.water[zl * N + x] = 0; r.ter.height[zl * N + x] = 2; r.ter.water[(zl + 1) * N + x] = 0; r.ter.height[(zl + 1) * N + x] = 2; r.ter.water[(zl + 2) * N + x] = 0; r.ter.height[(zl + 2) * N + x] = 2; }
  r.money = 1e7; r.milestone = 9;
  assert.ok(buildTransit(r, lineTiles(x0 + 6, zl, N - 1, zl), 1).ok);
  assert.ok(placeStation(r, x0 + 8, zl + 1, 1).ok);
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zl / 64));
  return { ...c, o, zl };
}

// ------------------------------------------------------------------ (a)
test('(a) a transit line links only when the neighbour also runs transit with a station to the shared border', () => {
  freshTuning();
  const { world, wr, r, o, zl } = railToEdge();
  const mine = edgeTransitTiles(r);
  assert.ok(mine.some(([x, z]) => x === r.size - 1 && z === zl), 'the border tile of a line with a station is recorded');
  wr.city = summarize(r);
  assert.deepEqual(wr.city.edgeTransit, mine);
  // their side: a city with no transit
  o.city = { name: 'East city', founded: true, edgeRoads: [], edgeTransit: [] };
  assert.equal(edgeLinks(world, r).length, 0, 'one end only: no link (it used to count)');
  assert.equal(transitMeets(world, wr, o), false); assert.equal(linkKind(world, wr, o), null); assert.equal(citiesLinked(world, o, wr), false);
  // their line reaches a DIFFERENT border (north): still no link
  o.city.edgeTransit = [[5, 0, 1]];
  assert.equal(edgeLinks(world, r).length, 0);
  // their line reaches the border they share with us (their west edge), anywhere along it
  o.city.edgeTransit = [[0, 7, 1]];
  const L = edgeLinks(world, r); assert.equal(L.length, 1); assert.equal(L[0].transit, true); assert.equal(L[0].road, false);
  assert.equal(linkKind(world, wr, o), 'transit'); assert.equal(linkKind(world, o, wr), 'transit', 'the same both ways');
  // a line without a station doesn't count on our side
  const bare = startCity({ seed: 12 }); bare.r.money = 1e7; bare.r.milestone = 9;
  assert.equal(edgeTransitTiles(bare.r).length, 0);
});

test('(a) the arrivals: a two-ended transit link sends more people than a road', () => {
  freshTuning();
  const { world, wr, r, o, zl } = railToEdge();
  o.city = { name: 'East city', founded: true, edgeRoads: [], edgeTransit: [[0, wr.wz + zl - o.wz, 1]] };
  const got = neighbourArrivals(world, r);
  assert.equal(got.people, T.neighbourTrickle * T.transitTrickleMul);
  assert.equal(r.links[0].by, 'transit');
});

// ------------------------------------------------------------------ report
test('neighbour report: every neighbouring region, how it links and what it gives — totals follow the cap', () => {
  freshTuning();
  const { world, wr, r } = startCity();
  const ns = world.regions.filter(o => o.id !== wr.id && regionAt(world, o.cx, o.cz) && [...new Set([...Array(wr.span)].flatMap((_, k) => [regionAt(world, wr.cx - 1, wr.cz + k), regionAt(world, wr.cx + wr.span, wr.cz + k), regionAt(world, wr.cx + k, wr.cz - 1), regionAt(world, wr.cx + k, wr.cz + wr.span)]))].includes(o));
  assert.ok(ns.length >= 2, 'the test region has neighbours');
  ns[0].city = { name: 'Alpha', founded: true, population: 900 }; ns[1].city = { name: 'Beta', founded: true, population: 300 };
  const none = linkReport(world, wr, []);
  assert.equal(none.rows.length, ns.length); assert.equal(none.total.linked, 0); assert.equal(none.total.R, 0);
  const rep = linkReport(world, wr, [{ id: ns[0].id, by: 'road' }, { id: ns[1].id, by: 'transit' }]);
  const a = rep.rows.find(x => x.id === ns[0].id), b = rep.rows.find(x => x.id === ns[1].id);
  assert.equal(a.name, 'Alpha'); assert.equal(a.people, 900); assert.equal(a.R, T.linkRoad); assert.equal(a.arrivals, T.neighbourTrickle);
  assert.equal(b.R, T.linkTransit); assert.equal(b.arrivals, T.neighbourTrickle * T.transitTrickleMul);
  assert.equal(rep.rows[0].id, b.id, 'the strongest link first');
  r.links = [{ id: ns[0].id, by: 'road' }, { id: ns[1].id, by: 'transit' }];
  assert.deepEqual({ R: rep.total.R, C: rep.total.C, appeal: rep.total.appeal }, linkBoost(r), 'the panel total is what the city gets');
  // past the cap
  T.linkCap = 0.2;
  try { const c = linkReport(world, wr, r.links); assert.equal(c.total.capped, true); assert.equal(c.total.R, 0.2); assert.deepEqual({ R: c.total.R, C: c.total.C, appeal: c.total.appeal }, linkBoost(r)); }
  finally { freshTuning(); r.links = []; }
});

// ------------------------------------------------------------------ (b)
test('(b) a neighbour saved before border roads were recorded keeps its road link: worked out from its save on load', async () => {
  freshTuning();
  globalThis.localStorage = new FakeStorage();
  const c = startCity(); const { world, wr, r, z0, x0 } = c;
  const N = r.size, zEdge = z0 + 3;
  for (let x = 0; x < N; x++) { r.ter.water[zEdge * N + x] = 0; r.ter.height[zEdge * N + x] = 2; }
  r.money = 1e6; assert.ok(buildRoad(r, lineTiles(x0 + 34, zEdge, N - 1, zEdge)).ok);
  const ws = newWorldSave({ name: 'Old links', seed: 12, cells: 8 });
  assert.ok((await saveRegionTo(ws.meta.id, r)).ok);
  // the neighbour, opened (stub laid) and saved too
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zEdge / 64));
  wr.city = summarize(r); const n = newRegion(world, o); seedEdgeRoads(world, n); found(n, 30, 30);
  assert.ok((await saveRegionTo(ws.meta.id, n)).ok);
  // make both summaries look like 2026-11-15 saves: no border roads, no border transit
  const idx = JSON.parse(storage.get(KEYS.worlds));
  for (const s of Object.values(idx.worlds[0].regions)) { delete s.edgeRoads; delete s.edgeTransit; }
  storage.set(KEYS.worlds, JSON.stringify(idx));
  const back = await loadWorld(ws.meta.id);
  const A = back.world.regions[wr.id], B = back.world.regions[o.id];
  assert.ok(A.city.edgeRoads?.length, 'border roads worked out from the city save');
  assert.ok(Array.isArray(B.city.edgeTransit), 'border transit too (none here)');
  assert.equal(linkKind(back.world, A, B), 'road', 'the old road link still works');
  // kept: the next load doesn't need to work it out again
  assert.ok(JSON.parse(storage.get(KEYS.worlds)).worlds[0].regions[wr.id].edgeRoads.length);
  assert.deepEqual(edgesFromSave(JSON.parse(JSON.stringify(saveRegion(r)))).edgeRoads, A.city.edgeRoads);
});

test('(b) no city save to work from: the old summary\'s own link list stands in', () => {
  freshTuning();
  const { world, wr, r, o, zl } = railToEdge();
  wr.city = { name: 'A', founded: true, links: [{ id: o.id, name: 'B', by: 'road' }] };   // a 2026-11-15 summary
  o.city = { name: 'B', founded: true };
  assert.equal(linkKind(world, wr, o), 'road');
  // one new summary (with border roads) + one old: the old side's list + the new side's border road toward it
  o.city = { name: 'B', founded: true, edgeRoads: [[0, 10, 1]], edgeTransit: [] };
  assert.equal(linkKind(world, wr, o), 'road');
  wr.city = { name: 'A', founded: true, links: [] };
  assert.equal(linkKind(world, wr, o), null, 'the old side never listed it: no link');
  assert.ok(zl && r);
});

// ------------------------------------------------------------------ (c)
test('(c) a region opened before its neighbour built a border road gets the stub the next time it opens', () => {
  freshTuning();
  const c = startCity(); const { world, wr, r, z0, x0 } = c;
  const N = r.size, zEdge = z0 + 3;
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zEdge / 64));
  // the neighbour was opened first, when we had no border road: no stub
  wr.city = summarize(r);
  const n = newRegion(world, o); assert.equal(seedEdgeRoads(world, n), 0); found(n, 30, 30);
  const saved = JSON.parse(JSON.stringify(saveRegion(n)));
  // later we build a road to the border
  for (let x = 0; x < N; x++) { r.ter.water[zEdge * N + x] = 0; r.ter.height[zEdge * N + x] = 2; }
  r.money = 1e6; assert.ok(buildRoad(r, lineTiles(x0 + 34, zEdge, N - 1, zEdge)).ok);
  wr.city = summarize(r);
  // the neighbour opens again
  const back = loadRegion(saved), zl = wr.wz + zEdge - o.wz;
  for (let k = 0; k < 3; k++) { back.tiles.lot[zl * back.size + k] = -1; back.tiles.wall[zl * back.size + k] = 0; }
  const res = lateEdgeRoads(world, back);
  assert.equal(res.laid, T.edgeStub ?? 3); assert.deepEqual(res.from, [wr.city.name || wr.name], 'it names the city (for the notice)');
  for (let k = 0; k < res.laid; k++) assert.ok(back.tiles.road[zl * back.size + k]);
  assert.equal(linkKind(world, wr, { ...o, city: { ...summarize(back), founded: true } }), 'road', 'and now they link');
  // offered once: bulldozed, it stays gone
  for (let k = 0; k < 3; k++) back.tiles.road[zl * back.size + k] = 0;
  assert.equal(lateEdgeRoads(world, back).laid, 0);
});

test('(c) late stubs only on free tiles: a building on the border tile means no stub (and no notice)', () => {
  freshTuning();
  const c = startCity(); const { world, wr, r, z0, x0 } = c;
  const N = r.size, zEdge = z0 + 3;
  const o = regionAt(world, wr.cx + wr.span, wr.cz + Math.floor(zEdge / 64));
  const n = newRegion(world, o); found(n, 30, 30);
  for (let x = 0; x < N; x++) { r.ter.water[zEdge * N + x] = 0; r.ter.height[zEdge * N + x] = 2; }
  r.money = 1e6; assert.ok(buildRoad(r, lineTiles(x0 + 34, zEdge, N - 1, zEdge)).ok);
  wr.city = summarize(r);
  const zl = wr.wz + zEdge - o.wz; n.tiles.lot[zl * n.size] = 0;   // something stands on the border tile
  const res = lateEdgeRoads(world, n);
  assert.equal(res.laid, 0); assert.deepEqual(res.from, []);
  assert.equal(n.tiles.road[zl * n.size + 1], 0, 'nothing laid behind it either');
});

test('no two regions of a world share a name (seed 4242 had two side by side)', () => {
  for (const [seed, cells] of [[4242, 10], [4242, 14], [12, 8], [1, 18]]) {
    const names = generateWorld({ seed, cells }).regions.map(r => r.name);
    assert.equal(new Set(names).size, names.length, `seed ${seed}, ${cells} cells`);
  }
});
