// Realm Kit — the ground detail near the camera (S2b): grass, rocks, small props and shrubs never on water or cliffs,
// standing on the drawn ground, the same every time. node --test realmkit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { detailTile, DETAIL_TILE, ITEM, PROP_KINDS, growth } from '../js/detail.js';
import { plantTile, isShrub } from '../js/plant.js';
import { PROPS } from '../../biomekit/js/data.js';

const realm = generateRealm({ size: 16384, plan: 256, regionSize: 4000 }, 11);
const snap = v => Math.floor(v / DETAIL_TILE) * DETAIL_TILE;
// tiles that matter: along big rivers (banks, braided beds), at cliffs (escarpments, canyons), on lake shores, plus a spread
const spots = [];
for (const rv of realm.water.rivers.filter(r => r.wet).sort((a, b) => b.pts[b.pts.length - 1].w - a.pts[a.pts.length - 1].w).slice(0, 6)) {
  for (let i = 10; i < rv.pts.length; i += Math.max(10, Math.floor(rv.pts.length / 3))) spots.push([rv.pts[i].x, rv.pts[i].z, 'river']);
}
for (const f of realm.features.filter(f => ['scarp', 'canyon', 'waterfall', 'lake', 'oasis'].includes(f.kind)).slice(0, 14)) spots.push([f.x, f.z, f.kind]);
for (let k = 0; k < 24; k++) spots.push([1000 + (k * 7919) % 14000, 1000 + (k * 104729) % 14000, 'spread']);
const tiles = spots.map(([x, z, why]) => ({ why, tx: snap(x), tz: snap(z), T: detailTile(realm, snap(x), snap(z), { step: 2 }) }));
const steepAt = (x, z) => { const e = 1, gx = (realm.groundAt(x + e, z) - realm.groundAt(x - e, z)) / (2 * e), gz = (realm.groundAt(x, z + e) - realm.groundAt(x, z - e)) / (2 * e); return 1 - 1 / Math.hypot(gx, 1, gz); };

test('the cover stands on the drawn ground: lattice heights = the walked (drawn) triangles', () => {
  for (const { tx, tz, T } of tiles.slice(0, 8)) for (let k = 0; k < 40; k++) {
    const i = (k * 7) % T.cells, j = (k * 13) % T.cells;
    assert.ok(Math.abs(T.h[j * T.cells + i] - realm.groundAt(tx + i * 2, tz + j * 2)) < 0.01);
  }
});

test('no grass on water, cliffs, bare rock or snow', () => {
  const so = realm.newSurfaceOut();
  let grown = 0, wet = 0;
  for (const { tx, tz, T } of tiles) for (let j = 0; j < T.cells; j++) for (let i = 0; i < T.cells; i++) {
    const d = T.mask[(j * T.cells + i) * 4] / 255; if (d <= 0) continue;
    grown++;
    const x = tx + i * 2, z = tz + j * 2, h = T.h[j * T.cells + i], st = steepAt(x, z);
    realm.surfaceAt(x, z, h, st, so);
    if (so.water > h - 0.05) wet++;
    assert.ok(st < 0.55, `grass on a cliff (${st.toFixed(2)}) at ${x}, ${z}`);
    assert.ok(so.w[6] + so.w[5] + so.w[7] < 0.995, `grass on bare rock / snow at ${x}, ${z}`);
  }
  assert.ok(grown > 5000, `grass grows somewhere (${grown} points)`);
  assert.equal(wet, 0, `${wet} grass points under water`);
  // and the rule itself: water over the ground → nothing grows
  const fake = { ...realm.newSurfaceOut(), biome: 'meadow', water: 5 };
  assert.equal(growth(fake, 4, 0), 0);
});

test('rocks, stones and small props never on water or a cliff face; solid ones have colliders', () => {
  let n = 0, solid = 0, cols = 0, fit = 0;
  for (const { T } of tiles) {
    const a = T.items;
    for (let o = 0; o < a.length; o += ITEM) {
      n++;
      const x = a[o], z = a[o + 2], P = PROPS.kinds[PROP_KINDS[a[o + 8]]];
      const w = realm.waterAt(x, z), g = realm.groundAt(x, z);
      assert.ok(w === null || w <= g - 0.02, `${PROP_KINDS[a[o + 8]]} in water at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      assert.ok(steepAt(x, z) < 0.6, `${PROP_KINDS[a[o + 8]]} on a cliff at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      assert.ok(a[o + 1] <= g + 0.02, 'nothing floats: its base at or under the ground');
      if (P.solid) solid++;
    }
    cols += T.cols.length / 4; fit += T.counts.fit;
  }
  assert.ok(n > 1000, `things lie about (${n})`);
  // R5: a solid rock sunk flush with the ground (under 5 cm showing) has no post — the rest have theirs (tests/r5.test.mjs
  // checks each post against the drawn rock)
  assert.ok(solid > 20 && cols >= solid * 0.9, `solid rocks (${solid}) have colliders (${cols} circles)`);
  assert.ok(fit > 50, `some placed by fit (cliff feet, banks, slopes): ${fit}`);
});

test('river stones lie along the banks of big rivers', () => {
  const RS = PROP_KINDS.indexOf('river_stones');
  let banks = 0;
  for (const { T, why } of tiles) if (why === 'river') for (let o = 0; o < T.items.length; o += ITEM) if (T.items[o + 8] === RS) banks++;
  assert.ok(banks > 5, `river stones on the banks: ${banks}`);
});

test('same tile, same detail; Low halves the small things, never the solid ones', () => {
  const { tx, tz, T } = tiles.find(t => t.why === 'spread' && t.T.items.length > 20 * ITEM) || tiles[0];
  const again = detailTile(realm, tx, tz, { step: 2 });
  assert.deepEqual([...again.items], [...T.items]); assert.deepEqual([...again.mask], [...T.mask]);
  let small = 0, smallLow = 0, sol = 0, solLow = 0;
  for (const t of tiles) {
    const lo = detailTile(realm, t.tx, t.tz, { step: 4, low: true });
    for (const [arr, isLow] of [[t.T.items, false], [lo.items, true]]) for (let o = 0; o < arr.length; o += ITEM) {
      const P = PROPS.kinds[PROP_KINDS[arr[o + 8]]];
      if (P.solid) isLow ? solLow++ : sol++; else isLow ? smallLow++ : small++;
    }
  }
  assert.ok(smallLow < small * 0.75, `Low: small things ${smallLow} vs ${small}`);
  assert.ok(solLow > sol * 0.7, `Low keeps the solid ones: ${solLow} vs ${sol}`);
});

test('shrubs (the understory) grow near the trees, never in water', () => {
  let shrubs = 0;
  for (const { tx, tz } of tiles.slice(0, 16)) {
    const r = plantTile(realm, Math.floor(tx / 128) * 128, Math.floor(tz / 128) * 128, 128);
    for (let o = 0; o < r.trees.length; o += 6) {
      if (!isShrub(r.kinds[r.trees[o + 5]].split('|')[0])) continue;
      shrubs++;
      const w = realm.waterAt(r.trees[o], r.trees[o + 2]);
      assert.ok(w === null || w < r.trees[o + 1], 'a shrub in water');
    }
  }
  assert.ok(shrubs > 50, `shrubs: ${shrubs}`);
});
