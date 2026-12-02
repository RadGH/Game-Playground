// js/world/terrain.js reads back exactly what the bake wrote (PLAN §7 A4 "reader == bake at sample points"): tile
// vertices, the graded roads stamped into the ground, the levelled settlements, the water surfaces; the farm is one flat
// terrace (farm-flat), rivers run downhill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTile } from '../../js/world/terrain.js';
import { terrain as T, MAP } from './load.mjs';

test('reader == bake: every tile vertex, at 400 sample spots, and between vertices it is the bilinear of the four', () => {
  let n = 0;
  for (let s = 0; s < 400; s++) {
    const tx = MAP.baked.tiles[(s * 37) % 100][0], tz = MAP.baked.tiles[(s * 37) % 100][1], t = T.tile(tx, tz);
    const i = (s * 13) % 128, k = (s * 29) % 128, x = t.x0 + i * 2, z = t.z0 + k * 2;
    assert.ok(Math.abs(T.heightAt(x, z) - t.height[k * 129 + i]) < 1e-4, `vertex ${x},${z}`);
    const mid = T.heightAt(x + 1, z + 1), want = (t.height[k * 129 + i] + t.height[k * 129 + i + 1] + t.height[(k + 1) * 129 + i] + t.height[(k + 1) * 129 + i + 1]) / 4;
    assert.ok(Math.abs(mid - want) < 1e-4); n++;
  }
  assert.equal(n, 400);
  // a tile edge is shared with its neighbour
  const a = T.tile(0, 0), b = T.tile(1, 0);
  for (let k = 0; k < 129; k += 16) assert.equal(a.height[k * 129 + 128], b.height[k * 129]);
});

test('roads are walked at their graded height; settlements on their levelled pads', () => {
  for (const r of MAP.roads) for (let i = 0; i < r.pts.length; i += 7) {
    const [x, z] = r.pts[i];
    if (MAP.crossings.some(c => c.road === r.id && Math.hypot(x - (c.deck[0][0] + c.deck[1][0]) / 2, z - (c.deck[0][1] + c.deck[1][1]) / 2) < 16)) continue;
    const junction = MAP.roads.some(o => o !== r && [o.pts[0], o.pts[o.pts.length - 1]].some(e => Math.hypot(e[0] - x, e[1] - z) < 8));
    assert.ok(Math.abs(T.heightAt(x, z) - r.y[i]) < (junction ? 0.3 : 0.05), `${r.id} at ${x},${z}: ${T.heightAt(x, z).toFixed(2)} vs ${r.y[i]}`);
    const hit = T.roadAt(x, z); assert.ok(hit, `${r.id}: roadAt`);
  }
  for (const [id, s] of Object.entries(MAP.settlements)) for (let q = 0; q < 50; q++) {
    const x = s.pad[0] + (s.pad[2] - s.pad[0]) * ((q * 0.618) % 1), z = s.pad[1] + (s.pad[3] - s.pad[1]) * ((q * 0.382) % 1);
    if (!T.waterAt(x, z)) assert.ok(Math.abs(T.heightAt(x, z) - s.y) < 0.01, `${id} at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
});

test('farm-flat: every 2 m of Lark Hollow (but the pond) is at the farm height — the tile marker never floats', () => {
  const s = MAP.settlements.lark_hollow;
  let n = 0;
  for (let x = s.pad[0]; x <= s.pad[2]; x += 2) for (let z = s.pad[1]; z <= s.pad[3]; z += 2) {
    const pond = MAP.lakes.find(l => l.id === 'farm_pond'), e = Math.hypot((x - pond.at[0]) / pond.radius[0], (z - pond.at[1]) / pond.radius[1]);
    if (e <= 1.05) continue;
    assert.ok(Math.abs(T.heightAt(x, z) - s.y) < 1e-3, `farm at ${x},${z}: ${T.heightAt(x, z)} vs ${s.y}`); n++;
  }
  assert.ok(n > 14000, `${n} farm points`);
  // the home field is in it, and the pond holds water
  const f = MAP.farm.field, o = MAP.farm.origin;
  assert.ok(!T.waterAt(o[0] + (f[0] + f[2]) / 2, o[1] + (f[1] + f[3]) / 2));
  const pond = MAP.lakes.find(l => l.id === 'farm_pond');
  assert.ok(T.waterAt(...pond.at)?.depth > 0.8, 'the farm pond is water');
});

test('water: the river falls all the way to the lake, the lake and isle are where the brief says', () => {
  const rv = MAP.rivers[0];
  for (let i = 1; i < rv.surface.length; i++) assert.ok(rv.surface[i] <= rv.surface[i - 1] + 1e-6, 'never rises');
  for (let i = 2; i < rv.pts.length - 2; i += 3) { const w = T.waterAt(...rv.pts[i]); assert.ok(w && w.depth > 1, `river at ${rv.pts[i]}`); }
  const lake = MAP.lakes.find(l => l.id === 'stillwater');
  assert.ok(T.waterAt(lake.at[0] - 200, lake.at[1])?.kind === 'lake');
  const isle = MAP.islands[0];
  assert.ok(!T.waterAt(...isle.at) && T.heightAt(...isle.at) > lake.surface + 1, 'Heron Isle stands out of the lake');
  assert.equal(T.regionAt(...isle.at), 'heron_isle');
  assert.equal(T.regionAt(150, 40), 'larkfield'); assert.equal(T.regionAt(-360, 60), 'lark_hollow');
  assert.equal(T.biomeAt(-360, 60), 'none');
});

test('readTile refuses what is not a tile', () => {
  assert.throws(() => readTile(new ArrayBuffer(16)));
});
