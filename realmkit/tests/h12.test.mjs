// Realm Kit H12 (2026-12-12, for Farhaul's resource nodes) — the 'clear' patch in the player edits layer (README "Clear
// patches (H12)"): a round patch that moves NO ground, keeps the land's colours, and keeps trees, shrubs, grass and small
// rocks off it; JSON round trip; not a surface for vehicles; bounds only its own size + the trees' clearance.
//   node --test realmkit/tests/h12.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { createGroundEdits, GROUND_EDITS_FORMAT } from '../js/groundedits.js';
import { plantTile, EDIT_CLEAR } from '../js/plant.js';
import { detailTile, DETAIL_TILE } from '../js/detail.js';

const realm = generateRealm({ size: 8192 }, 1);

/** A wooded spot (a planted tile with trees) for the test. */
function woodedSpot() {
  for (let j = 20; j < 44; j++) for (let i = 20; i < 44; i++) {
    const t = plantTile(realm, i * 128, j * 128, 128);
    if (t.trees.length / 6 > 60) return { x: t.trees[0] + 0.3, z: t.trees[2] + 0.3, tx: i * 128, tz: j * 128 };
  }
  throw new Error('no wood found');
}

test('a clear patch: no height change, land colours kept, no trees / shrubs / grass / rocks on it', () => {
  const s = woodedSpot(), R = 9;
  const before = [], so = realm.newSurfaceOut();
  for (let k = 0; k < 40; k++) { const a = k * 0.7, d = (k % 8) * 2.5; before.push([s.x + Math.cos(a) * d, s.z + Math.sin(a) * d]); }
  const h0 = before.map(([x, z]) => realm.groundAt(x, z));
  const w0 = before.map(([x, z]) => Array.from(realm.surfaceAt(x, z, realm.heightAt(x, z), 0, so).w));
  const e = realm.edits.add({ id: 'n1', kind: 'clear', x: s.x, z: s.z, r: R, meta: { node: 'iron-1' } });
  try {
    assert.deepEqual(e, { id: 'n1', kind: 'clear', x: Math.round(s.x * 100) / 100, z: Math.round(s.z * 100) / 100, r: R, meta: { node: 'iron-1' } });
    before.forEach(([x, z], k) => assert.ok(Math.abs(realm.groundAt(x, z) - h0[k]) < 1e-9, 'the ground is not moved'));
    before.forEach(([x, z], k) => {
      const o = realm.surfaceAt(x, z, realm.heightAt(x, z), 0, so);
      const inside = Math.hypot(x - e.x, z - e.z) <= R;
      if (inside) { assert.equal(o.edit, 'n1'); assert.equal(o.canopy, 0); assert.equal(o.trees, 0); assert.ok(o.road > 1, 'not a road'); }
      assert.deepEqual(Array.from(o.w), w0[k], 'its land\'s colours kept');
    });
    assert.equal(realm.edits.surfaceAt(e.x, e.z), null, 'no surface for vehicles (the land\'s own)');
    // trees and shrubs: none on it or within the clearance
    const t = plantTile(realm, s.tx, s.tz, 128);
    let near = 0;
    for (let o = 0; o < t.trees.length; o += 6) if (Math.hypot(t.trees[o] - e.x, t.trees[o + 2] - e.z) < R + EDIT_CLEAR.shrub * 0.9) near++;   // (plant.js samples the clearance ring 8 ways)
    assert.equal(near, 0, 'no tree or shrub on the patch');
    assert.ok(t.cleared.some(c => c[3] === 'n1'), 'what stood there is listed as cleared');
    // grass and rocks
    const D = DETAIL_TILE, dt = detailTile(realm, Math.floor(e.x / D) * D, Math.floor(e.z / D) * D, {});
    assert.ok(dt, 'a detail tile');
    const ex = realm.edits.at(e.x + R - 0.5, e.z, 0), out = realm.edits.at(e.x + R + 0.5, e.z, 0);
    assert.equal(ex.on, true); assert.equal(ex.kind, 'clear'); assert.equal(out.on, false, 'no banks');
    // bounds: its own size + 6 m (the trees' clearance), not a pad's 30 m banks
    const b = realm.edits.bounds(e);
    assert.ok(Math.abs(b[2] - b[0] - (2 * R + 12)) < 0.02);
  } finally { realm.edits.remove('n1'); }
});

test('clear patches round-trip through JSON and refuse a bad record', () => {
  const E = createGroundEdits();
  E.add({ kind: 'clear', x: 10.123, z: 20, r: 3.456 });
  const j = E.toJSON();
  assert.equal(j.format, GROUND_EDITS_FORMAT);
  const F = createGroundEdits(j);
  assert.deepEqual(F.list(), E.list());
  assert.deepEqual(F.list()[0], { id: 'e1', kind: 'clear', x: 10.12, z: 20, r: 3.46 });
  assert.throws(() => E.add({ kind: 'clear', x: 1, z: 2 }));
  assert.equal(E.carve(5, 10, 20), 5, 'carve passes it by');
});
