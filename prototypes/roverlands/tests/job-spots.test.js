// Expansion 1 M7: where the emergency and haul jobs happen — js/world/county/job-spots.js, run by the county generator
// into world.sites.jobSpots. Builds the real Wayfare County (seed 7) once.
//   - every list the jobs read is there and every spot is dry ground near its road's height, clear of buildings
//   - the runaway routes are long, joined roads; parcel stops sit on each town's streets, spread out
//   - tests/m7-sites.json (the copy the referee tests use) matches what the generator gives today
// Run: node --test prototypes/roverlands/tests/job-spots.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../js/world/worldgen.js';
import { along, resample } from '../js/world/county/job-spots.js';

const W = generateWorld({ seed: 7, map: 'county' });
const S = W.sites.jobSpots;
const COPY = JSON.parse(readFileSync(new URL('./m7-sites.json', import.meta.url), 'utf8'));

test('along / resample: a point part-way along a polyline, and even spacing', () => {
  const line = [[0, 0, 0], [10, 0, 10], [10, 10, 20]];
  assert.deepEqual(along(line, 0.5), { x: 10, z: 0, y: 10, yaw: Math.PI / 2 });
  const r = resample(line, 2.5); assert.equal(r.length, 9); assert.deepEqual(r[4], [10, 0, 10]);
});

test('every job spot list is there, on dry ground, clear of buildings', () => {
  for (const k of ['crash', 'hiker', 'gorge']) assert.ok(S[k].length >= 2, k);
  for (const k of ['shoulder', 'ditch', 'cliff', 'heavy']) assert.ok(S.wreck[k].length >= 2, 'wreck ' + k);
  const all = [...S.crash, ...S.hiker, ...S.gorge, ...Object.values(S.wreck).flat()];
  const buildings = W.objects.filter(o => o.kind === 'building');
  for (const p of all) {
    assert.equal(W.waterAt(p.x, p.z), null, `${p.id} is dry`);
    assert.ok(Math.abs(W.heightAt(p.x, p.z) - p.y) < 0.5, `${p.id} sits on the ground`);
    for (const b of buildings) assert.ok(Math.abs(p.x - b.x) > b.shape.hx + 1 || Math.abs(p.z - b.z) > b.shape.hz + 1, `${p.id} clear of building ${b.id}`);
  }
  // the gorge floor is far below the rims (only a helicopter gets down there in reasonable time)
  for (const g of S.gorge) assert.ok(g.y < 30, g.id);
  // hikers are up the switchback
  for (const h of S.hiker) assert.ok(h.y > 60, h.id);
});

test('runaway routes are long joined roads; parcel stops on each town\'s streets, spread out', () => {
  for (const k of ['vale', 'mountain', 'highway']) {
    const r = S.chase[k]; assert.ok(r && r.pts.length > 150, k);
    for (let i = 1; i < r.pts.length; i++) assert.ok(Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]) < 6.5, `${k} has no gaps (point ${i})`);
  }
  for (const c of W.sites.cities) {
    const list = S.stops[c.id]; assert.ok(list?.length >= 5, c.id);
    for (const s of list) { assert.ok(W.roadDistAt(s.x, s.z) < 3, `${s.id} on the street`); for (const t of list) if (t !== s) assert.ok(Math.hypot(s.x - t.x, s.z - t.z) >= 45); }
  }
});

test('the referee tests\' copy of the sites matches the generator', () => {
  assert.deepEqual(COPY.jobSpots, S);
  const mine = list => list.filter(p => ['fire_station', 'hospital', 'tow_yard', 'depot'].includes(p.kind));
  assert.deepEqual(mine(COPY.places), mine(W.sites.places));
  assert.deepEqual(COPY.fireRisk, W.sites.fireRisk);
});
