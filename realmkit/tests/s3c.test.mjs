// Realm Kit S3c — who lives where (js/fauna.js): the same place gives the same animals (in any process, a realm rebuilt
// from its data too); every kind comes from the matrix row of the ground it stands on; nothing on land stands in water,
// in a town or (large animals) on a road; swimmers are on water; the time of day and the weather pick who is out; the
// budget per quality tier holds; the cached ground is the walked ground. ~25 s (a 1024² realm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { createRealmFauna, installFauna, createGroundCache, faunaBiomeOf, isWaterKind, modelFor, timeOf, weatherOf, weatherShare, chooseWildlife, WILDLIFE_TIERS, FAUNA_CELL } from '../js/fauna.js';
import { FAUNA, faunaFor, drawnBy } from '../../faunakit/js/plan.js';

const realm = generateRealm({ grid: 1024 }, 1);
const fauna = installFauna(realm);
const S = realm.size;
const lands = realm.features.filter(f => f.kind === 'land');
// places: every land's middle and a ring round it (the same points every run)
const PLACES = lands.flatMap(l => [[l.x, l.z], [l.x + 900, l.z], [l.x, l.z + 900], [l.x - 900, l.z - 600]]).filter(([x, z]) => x > 300 && z > 300 && x < S - 300 && z < S - 300);
const sOut = realm.newSurfaceOut();
const here = (x, z) => { const h = realm.heightAt(x, z); realm.surfaceAt(x, z, h, 0, sOut); return { h, water: sOut.water > h + 0.05 ? sOut.water : null, town: sOut.town, road: sOut.road, biome: sOut.biome }; };
const near = (x, z, opts) => fauna.spawnsNear(x, z, 260, opts);
const ALL = PLACES.flatMap(([x, z]) => near(x, z, { time: 'day' }));

test('the same place gives the same animals (a second planner, a realm rebuilt from its data)', () => {
  const again = createRealmFauna(realmFromData(realm.data()));
  const other = createRealmFauna(realm);
  let n = 0;
  for (const [x, z] of PLACES.slice(0, 10)) for (const time of ['day', 'night']) {
    const a = JSON.stringify(near(x, z, { time })), b = JSON.stringify(again.spawnsNear(x, z, 260, { time })), c = JSON.stringify(other.spawnsNear(x, z, 260, { time }));
    assert.equal(a, b, `rebuilt realm, ${x},${z} ${time}`); assert.equal(a, c, `second planner, ${x},${z} ${time}`); n += JSON.parse(a).length;
    assert.deepEqual(realm.faunaAt(x, z, { hours: 12 }).kinds.map(k => k.id), again.faunaAt(x, z, { hours: 12 }).kinds.map(k => k.id));
  }
  assert.ok(n > 200, `groups found (${n})`);
  // and a different seed of the same realm puts different animals in places
  const seed2 = createRealmFauna(realm, { seed: 99 });
  assert.notEqual(JSON.stringify(near(...PLACES[0], { time: 'day' })), JSON.stringify(seed2.spawnsNear(...PLACES[0], 260, { time: 'day' })));
});

test('every kind comes from the matrix row of where it is (and is out at that time)', () => {
  const kinds = new Set();
  for (const s of ALL) {
    assert.ok(FAUNA.biomes[s.biome]?.[s.kind], `${s.kind} is not in the ${s.biome} row`);
    assert.ok(faunaFor(s.biome, { time: 'day' }).some(f => f.id === s.kind), `${s.kind} is not out by day`);
    assert.equal(s.drawn, drawnBy(s.kind));
    if (s.drawn === 'model') assert.equal(s.model, modelFor(s.kind), `${s.kind} model`);
    kinds.add(s.kind);
    // a land group's row is the biome of ground in its cell; a water group's row is the main land row, riparian or beach
    if (s.water === null) {
      const c = fauna.cell(Math.floor(s.x / FAUNA_CELL), Math.floor(s.z / FAUNA_CELL));
      const rows = new Set(c.samples.filter(q => q && !q.wet).map(q => q.fb));
      // (the group may stand a few metres into the next cell: its own cell id says where it was planned)
      const [i, j] = s.id.split(':').map(Number), c2 = fauna.cell(i, j);
      for (const q of c2.samples) if (q && !q.wet) rows.add(q.fb);
      assert.ok(rows.has(s.biome), `${s.kind} row ${s.biome} not in its cell`);
    }
  }
  // the realm's own biomes read as matrix rows
  assert.equal(faunaBiomeOf('riverbed'), 'riparian'); assert.equal(faunaBiomeOf('sea_floor'), null); assert.equal(faunaBiomeOf('meadow'), 'meadow');
  assert.ok(kinds.size >= 15, `many kinds across the realm (${kinds.size}: ${[...kinds].join(', ')})`);
  for (const d of ['model', 'bird', 'critter']) assert.ok(ALL.some(s => s.drawn === d), `some ${d}`);
  assert.ok(ALL.some(s => s.drawn === 'bird' && s.water !== null && s.hab === 'water'), 'water birds on water');
  assert.ok(ALL.some(s => s.drawn === 'model' && s.hab === 'open' && s.count > 1), 'a herd on open ground');
  assert.ok(ALL.some(s => s.drawn === 'model' && s.hab === 'trees'), 'a forest animal under trees');
});

test('no land animal in water, in a town or (large) on a road; swimmers on water', () => {
  let land = 0, wet = 0;
  for (const s of ALL) {
    const p = here(s.x, s.z);
    if (s.hab === 'water' || s.hab === 'under_water') {
      assert.ok(p.water !== null, `${s.kind} (${s.hab}) at ${s.x},${s.z} is not on water`);
      assert.ok(Math.abs(p.water - s.water) < 1.6, `${s.kind} water level ${s.water} vs ${p.water}`);
      assert.ok(isWaterKind(s.kind) || s.drawn === 'bird', `${s.kind} swims`);
      // the area it swims in is water all round (rings of 8 checks out to 80 % of its radius)
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = here(s.x + Math.cos(a) * s.r * 0.75, s.z + Math.sin(a) * s.r * 0.75); assert.ok(q.water !== null, `${s.kind} swim area reaches land`); }
      wet++;
    } else {
      assert.equal(p.water, null, `${s.kind} (${s.hab}) at ${s.x},${s.z} stands in water`);
      assert.ok(p.town < 0.1, `${s.kind} in a town`);
      if (s.drawn === 'model') assert.ok(p.road >= 7.5, `${s.kind} herd on a road (${p.road.toFixed(1)} m)`);
      land++;
    }
  }
  assert.ok(land > 100 && wet > 5, `land ${land}, water ${wet}`);
  // the towns: nothing lives in one
  for (const t of (realm.settlements?.() || []).slice(0, 8)) for (const s of near(t.x, t.z, { time: 'day' })) if (s.water === null) assert.ok(here(s.x, s.z).town < 0.1);
});

test('the time of day and the weather pick who is out', () => {
  assert.equal(timeOf(12), 'day'); assert.equal(timeOf(19), 'dusk'); assert.equal(timeOf(23), 'night'); assert.equal(timeOf(3), 'night');
  assert.equal(weatherOf({ kind: 'storm' }), 'storm'); assert.equal(weatherOf({ kind: 'clear', rain: 0, tempC: 15 }), 'fair'); assert.equal(weatherOf({ kind: 'rain', rain: 0.5 }), 'rain');
  const night = PLACES.flatMap(([x, z]) => near(x, z, { time: 'night' }));
  for (const s of night) assert.ok(['night', 'both', 'dusk'].includes(s.active), `${s.kind} (${s.active}) out at night`);
  assert.ok(!night.some(s => s.kind === 'songbird' || s.kind === 'butterfly'), 'no songbirds or butterflies at night');
  assert.ok(night.length > 20, `night animals (${night.length})`);
  const count = (list, f) => list.filter(f).length;
  const storm = PLACES.flatMap(([x, z]) => near(x, z, { time: 'day', weather: 'storm' }));
  const rain = PLACES.flatMap(([x, z]) => near(x, z, { time: 'day', weather: 'rain' }));
  const flyer = s => s.drawn === 'bird' && s.water === null;
  assert.ok(count(storm, flyer) < count(ALL, flyer) * 0.25, `few birds in a storm (${count(storm, flyer)} of ${count(ALL, flyer)})`);
  assert.ok(count(rain, flyer) < count(ALL, flyer) * 0.6, `fewer birds in rain (${count(rain, flyer)} of ${count(ALL, flyer)})`);
  assert.equal(count(rain, s => FAUNA.kinds[s.kind].class === 'insect') <= count(ALL, s => FAUNA.kinds[s.kind].class === 'insect') * 0.15, true, 'hardly any insects in rain');
  // the large animals stay out (they shelter under trees instead) and the weather thins groups, never moves them
  assert.equal(count(rain, s => s.drawn === 'model'), count(ALL, s => s.drawn === 'model'));
  const ids = new Set(ALL.map(s => s.id)); for (const s of rain) assert.ok(ids.has(s.id), `rain group ${s.id} was not a fair-weather group`);
  assert.equal(weatherShare('deer', 'storm'), 1); assert.equal(weatherShare('butterfly', 'rain') < 0.1, true);
});

test('the budget per quality tier holds (phones = Low), nearest first with every kind before seconds', () => {
  for (const [x, z] of PLACES.slice(0, 16)) {
    const all = near(x, z, { time: 'day' });
    let prev = null;
    for (const tier of ['low', 'medium', 'high']) {
      const T = WILDLIFE_TIERS[tier], pick = chooseWildlife(all, { x, z }, T);
      const herds = pick.filter(s => s.drawn === 'model'), large = herds.reduce((a, s) => a + Math.min(s.count, T.perHerd), 0);
      assert.ok(herds.length <= T.herds && large <= T.large, `${tier} herds ${herds.length} / bodies ${large}`);
      assert.ok(pick.filter(s => s.drawn === 'bird').length <= T.flocks, `${tier} flocks`);
      assert.ok(pick.filter(s => s.drawn === 'critter').length <= T.critters, `${tier} small groups`);
      for (const s of pick) assert.ok(Math.hypot(s.x - x, s.z - z) < T.R, 'within reach');
      if (prev) assert.ok(pick.length >= prev, `${tier} not fewer than the tier below`);
      prev = pick.length;
      // variety: a kind appears twice only when no unpicked kind of that class was within reach and budget
      const kinds = new Set(pick.map(s => s.kind)), cand = new Set(all.filter(s => Math.hypot(s.x - x, s.z - z) < T.R).map(s => s.kind));
      if (pick.length < all.length) assert.ok(kinds.size >= Math.min(cand.size, pick.length) * 0.6, `${tier} variety ${kinds.size} of ${cand.size}`);
    }
  }
  assert.ok(WILDLIFE_TIERS.low.large < WILDLIFE_TIERS.medium.large && WILDLIFE_TIERS.medium.large < WILDLIFE_TIERS.high.large);
});

test('the cached ground is the walked ground (realm.groundAt), and fast', () => {
  const g = createGroundCache(realm);
  let worst = 0, k = 7;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) { const [x0, z0] = PLACES[i % PLACES.length], x = x0 + rnd() * 60, z = z0 + rnd() * 60; worst = Math.max(worst, Math.abs(g(x, z) - realm.groundAt(x, z))); }
  assert.ok(worst < 1e-9, `same height (worst ${worst})`);
  const t0 = performance.now(); for (let i = 0; i < 20000; i++) g(PLACES[0][0] + rnd() * 20, PLACES[0][1] + rnd() * 20);
  const us = (performance.now() - t0) * 1000 / 20000;
  assert.ok(us < 5, `${us.toFixed(2)} µs a call once known`);
});
