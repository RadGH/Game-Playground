// Far forest (js/forest.js) and the painted canopy in the ground colour (M3.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen, canopyOf } from '../js/planetgen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { launchSite } from '../js/spot.js';
import { planForestTile, tileKeyAt, tileCentre, TILE_LEVEL } from '../js/forest.js';
import { parseKey } from '../js/sphere.js';

const P = BODIES.planet;
const gen = makePlanetGen(P), pass = makePlanetPass(gen); gen.setFeatures(pass);
const site = launchSite(gen, pass);

test('canopy share follows the Tree Kit planting: forests full, grass and desert thin, ice bare', () => {
  assert.equal(canopyOf('tropical_rainforest'), 1);
  assert.equal(canopyOf('boreal_taiga'), 1);
  assert.ok(canopyOf('savanna') < 0.3);
  assert.ok(canopyOf('desert_xeric') < 0.1);
  assert.ok(canopyOf('glacier') < 0.01);
});

test('the ground colour carries the canopy in its alpha; the sea and towns have none', () => {
  const out = [0, 0, 0, 0], h = [0, 0, 0];
  let forest = 0, n = 0;
  for (let k = 0; k < 400; k++) {
    const d = [Math.sin(k * 1.7) * Math.cos(k * 0.3), Math.sin(k * 0.9), Math.cos(k * 1.7) * Math.cos(k * 0.3)], l = Math.hypot(...d);
    const q = d.map(v => v / l);
    gen.heights(q[0], q[1], q[2], 200, h); gen.colorAt(q[0], q[1], q[2], h[2], out, 200);
    assert.ok(out[3] >= 0 && out[3] <= 1);
    // (M7) under the sea the alpha is the sea's warmth (its Water Kit style: 0 northern, 0.5 temperate, 1 lagoon) — the
    // ground shader paints canopy only on land
    if (h[2] <= 0) assert.ok([0, 0.5, 1].includes(out[3]), 'the sea carries its Water Kit warmth, not canopy');
    else { n++; if (out[3] > 0.5) forest++; }
  }
  assert.ok(n > 50 && forest > 3, `some land is forest (${forest} of ${n})`);
  const t = site.town; gen.heights(t.dir[0], t.dir[1], t.dir[2], 20, h); gen.colorAt(t.dir[0], t.dir[1], t.dir[2], h[2], out, 20);
  assert.ok(out[3] < 0.05, 'a town centre has no canopy');
});

test('forest tiles: keyed right, same every time, clumps on land in forest and out of towns and rivers', () => {
  const key = tileKeyAt(site.dir);
  assert.equal(parseKey(key).level, TILE_LEVEL);
  const c = tileCentre(key), dd = Math.acos(Math.min(1, c[0] * site.dir[0] + c[1] * site.dir[1] + c[2] * site.dir[2])) * P.radius;
  assert.ok(dd < 1400, 'the tile holds the spot');
  const a = planForestTile(gen, key), b = planForestTile(gen, key);
  assert.equal(a.rings.length, 3);
  for (let r = 0; r < 3; r++) assert.deepEqual([...a.rings[r]], [...b.rings[r]], 'the same clumps every time');
  // a forested tile somewhere: walk along a line until one has clumps
  let tile = a.rings[0].length ? a : null;
  for (let k = 1; !tile && k < 200; k++) { const d = [site.dir[0] + k * 0.004, site.dir[1], site.dir[2] - k * 0.003], l = Math.hypot(...d); const t = planForestTile(gen, tileKeyAt(d.map(v => v / l))); if (t.rings[0].length > 80) tile = t; }
  assert.ok(tile, 'found a forest');
  const R = P.radius, h = [0, 0, 0], col = [0, 0, 0, 0];
  for (let r = 0; r < 3; r++) {
    const A = tile.rings[r];
    assert.ok(A.length % 8 === 0);
    for (let k = 0; k < A.length; k += 8) {
      const p = [tile.centre[0] + A[k], tile.centre[1] + A[k + 1], tile.centre[2] + A[k + 2]], l = Math.hypot(...p), d = p.map(v => v / l);
      assert.ok(l - R > 1, 'above the sea');
      const tw = pass.townNear(d); assert.ok(!tw || tw.d > tw.town.radius, 'not in a town');
      const rv = pass.riverNear(d); assert.ok(!rv || rv.d > rv.width / 2, 'not in a river');
      if (k < 80) { gen.heights(d[0], d[1], d[2], 15, h); gen.colorAt(d[0], d[1], d[2], h[2], col, 15); assert.ok(col[3] > 0.04, 'where the ground says forest'); }
    }
  }
  assert.ok(tile.rings[0].length > tile.rings[1].length && tile.rings[1].length > tile.rings[2].length, 'sparser further out');
});
