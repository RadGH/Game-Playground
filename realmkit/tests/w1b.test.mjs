// Realm Kit W1b — the world-first generator tuned to the owner's wishes (2026-12-10: "a massive world generator with
// huge biomes", "mountains to cross in the distance", "some regions mountainous, some you can see far into the
// distance", "big rivers ... that can fit boats in them"; lead's review of W1: mostly sea, ragged coasts, dozens of small
// lakes, small ranges, biome regions not huge, boat routes 49 → 24 km). The numbers are worked out by
// tools/w1b-measure.mjs (the same numbers tools/w1b-stats.mjs prints).
//   node --test realmkit/tests/w1b.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { worldStats } from '../tools/w1b-measure.mjs';

const BIG = generateRealm({}, 1);                       // the default: 32 km, 2048² world grid
const ST = worldStats(BIG);
// six worlds on the default brief (32 km, a 1024² grid to keep the test quick) and one archipelago by name
const SIX = [1, 2, 3, 4, 5, 6].map(seed => ({ seed, st: worldStats(generateRealm({ grid: 1024 }, seed)) }));

test('the default worlds are mostly land, with a real coast and few islets (the archipelago only by name)', () => {
  for (const { seed, st } of SIX) {
    assert.notEqual(st.preset, 'archipelago', `seed ${seed} rolled the archipelago`);
    assert.ok(st.land >= 0.6, `seed ${seed} (${st.preset}): land ${st.land}`);
    if (st.preset === 'continent' || st.preset === 'coast') assert.ok(st.sea >= 0.1, `seed ${seed} (${st.preset}): sea ${st.sea} — a coast`);
    assert.ok(st.islets <= 15, `seed ${seed}: ${st.islets} islets under 1 km²`);
  }
  const arch = worldStats(generateRealm({ grid: 1024, preset: 'archipelago' }, 3));
  assert.ok(arch.sea >= 0.45 && arch.landPieces >= 6, `archipelago: sea ${arch.sea}, ${arch.landPieces} pieces of land`);
});

test('few, big lakes: a handful a realm, none tiny except a few tarns, at least one great lake', () => {
  assert.ok(ST.lakes.n >= 3 && ST.lakes.n <= 14, `seed 1: ${ST.lakes.n} lakes`);
  assert.ok(ST.lakes.km2[0] >= 5, `seed 1: the biggest lake ${ST.lakes.km2[0]} km²`);
  assert.ok(ST.lakes.small <= 3, `seed 1: ${ST.lakes.small} lakes under 0.5 km²`);
  for (const { seed, st } of SIX) assert.ok(st.lakes.n <= 16 && st.lakes.small <= 4, `seed ${seed}: ${st.lakes.n} lakes, ${st.lakes.small} under 0.5 km²`);
  // a lake is never bigger than a great lake (a bigger basin is a plain tilted to its spill)
  for (const { seed, st } of SIX) assert.ok(st.lakes.km2.every(a => a <= 75), `seed ${seed}: lakes ${st.lakes.km2.join(', ')} km²`);
});

test('long, high ranges to cross: tens of km of range, peaks above the tree line, passes; open lowlands elsewhere', () => {
  assert.ok(ST.range.km >= 20, `seed 1: the longest range ${ST.range.km} km`);
  assert.ok(ST.range.peak >= 2500, `seed 1: the highest peak ${ST.range.peak} m`);
  assert.ok(ST.high > 0.01, `seed 1: ${(ST.high * 100).toFixed(1)}% of the land above the tree line`);
  assert.ok(BIG.stats.passes >= 2, `seed 1: ${BIG.stats.passes} passes`);
  assert.ok(ST.flat >= 0.15, `seed 1: ${(ST.flat * 100).toFixed(0)}% of the land open and flat (you see far)`);
  const long = SIX.filter(({ st }) => st.range.km >= 15).length;
  assert.ok(long >= 4, `${long} of 6 worlds have a range 15 km+ long: ${SIX.map(({ st }) => st.range.km).join(', ')}`);
});

test('huge biome regions: provinces tens of km² to hundreds, most of the land in big ones', () => {
  assert.ok(ST.regions.awMeanKm2 >= 100, `seed 1: an area of land sits in a province region of ${ST.regions.awMeanKm2} km² on average`);
  assert.ok(ST.regions.bigShare >= 0.6, `seed 1: ${(ST.regions.bigShare * 100).toFixed(0)}% of the land in regions of 50 km²+`);
  for (const { seed, st } of SIX) assert.ok(st.regions.bigShare >= 0.5, `seed ${seed}: ${(st.regions.bigShare * 100).toFixed(0)}% of the land in regions of 50 km²+`);
});

test('big boat rivers again: 40 km+ navigable on seed 1, far up from the sea, turn spots; deltas; falls merged', () => {
  const b = BIG.boatRoutes().stats;
  assert.ok(b.km >= 40, `seed 1: ${b.km} km of boat routes (W1: 24.5, before W1: 49)`);
  assert.ok(b.furthestKm >= 15, `seed 1: a boat sails ${b.furthestKm} km up from the sea (W1: 4, before W1: 26)`);
  assert.ok(Object.values(b.spots).reduce((a, c) => a + c, 0) >= 10, `turn spots ${JSON.stringify(b.spots)}`);
  // a delta at a big mouth: low land just above the sea fanned out in front of it, cut by arms of open water
  const W = BIG.water, D = BIG.world.deltas;
  assert.ok(D.length >= 1, 'a delta');
  for (const d of D) {
    let land = 0, water = 0, low = 0;
    for (let k = 0; k < 200; k++) { const a = (k / 200 - 0.5) * 2.4, r = d.r * (0.15 + 0.5 * ((k * 0.618) % 1)), x = d.x + (Math.cos(a) * d.dir[0] - Math.sin(a) * d.dir[1]) * r, z = d.z + (Math.sin(a) * d.dir[0] + Math.cos(a) * d.dir[1]) * r, h = BIG.shape.macroAt(x, z); if (h >= 0) land++; else water++; if (h >= 0 && h <= 3) low++; }
    assert.ok(land >= 30 && water >= 20 && low >= 20, `delta at ${d.x}, ${d.z}: ${land} land (${low} of it 0–3 m), ${water} water`);
  }
  assert.ok(W.reaches.some(r => r.trunk >= 0 && r.end === 'sea'), 'a trunk river to the sea');
  // the falls: a few real ones, each with its height, width and flow (plan step 8)
  assert.ok(W.falls.length <= 40, `${W.falls.length} falls (W1: 136)`);
  for (const f of W.falls) assert.ok(f.h >= 6 && f.w > 0 && f.q >= 0 && f.top - f.bottom >= 5.9, `fall ${JSON.stringify(f)}`);
});
