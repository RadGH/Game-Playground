// Realm Kit H5 (2026-12-12, for Farhaul's road tool) — painted player road surfaces: edits.surfaceAt (what Drive Kit's
// grip will read, H6), and the cover under a painted road's core (the land's own layers, no grass, no trees; the paint
// in js/groundmat.js draws the road to its edge), banks and unpainted edits still worked earth.
//   node --test realmkit/tests/h5.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { createGroundEdits, planRoad } from '../js/groundedits.js';
import { PAINTED_SURFACES } from '../js/surface.js';

test('edits.surfaceAt: the newest core under the point, null on banks and off every edit', () => {
  const E = createGroundEdits();
  E.add({ kind: 'road', w: 4, pts: [0, 0, 10, 100, 0, 10], meta: { surface: 'dirt' } });
  E.add({ kind: 'road', w: 7, pts: [50, -50, 10, 50, 50, 10], meta: { surface: 'paved' } });
  E.add({ kind: 'pad', x: 200, z: 0, w: 10, d: 10, y: 5 });
  E.add({ kind: 'road', w: 4, pts: [300, 0, 1, 400, 0, 1] });
  assert.equal(E.surfaceAt(20, 0), 'dirt');
  assert.equal(E.surfaceAt(20, 1.9), 'dirt');
  assert.equal(E.surfaceAt(20, 2.2), null, 'just past the core: a bank or the land');
  assert.equal(E.surfaceAt(50, 0), 'paved', 'the newer road on top at the crossing');
  assert.equal(E.surfaceAt(53, 30), 'paved');
  assert.equal(E.surfaceAt(200, 3), 'pad');
  assert.equal(E.surfaceAt(350, 0), 'worked', 'a road with no surface');
  assert.equal(E.surfaceAt(600, 600), null);
  assert.equal(E.suspend(() => E.surfaceAt(20, 0)), null, 'no edits while suspended');
  assert.deepEqual([...PAINTED_SURFACES].sort(), ['dirt', 'gravel', 'paved']);
});

test('a painted road core keeps the land\'s layers (bare, no trees); its banks and an unpainted road are worked earth', () => {
  const realm = generateRealm({ size: 8192 }, 1);
  // a sloping dry line near the middle, so the road has a cut or fill bank beside it
  let line = null;
  for (let x = 3000; x < 5200 && !line; x += 37) for (let z = 3000; z < 5200 && !line; z += 41) {
    const a = [x, z], b = [x + 90, z + 20];
    if ([a, b, [x + 45, z + 10]].some(([px, pz]) => realm.waterAt(px, pz) !== null)) continue;
    if (Math.abs(realm.heightAt(...a) - realm.heightAt(...b)) < 4) continue;
    const s = realm.surfaceAt(x, z, realm.heightAt(x, z), 0, realm.newSurfaceOut());
    if (s.town > 0.05 || s.road < 10) continue;
    const p = planRoad(realm, { pts: [a, b], w: 6, grade: 0.14 });
    if (p.ok && Math.max(p.cut, p.fill) > 0.8) line = { a, b, p };
  }
  assert.ok(line, 'found a sloping test line');
  const out = realm.newSurfaceOut();
  const mid = [(line.a[0] + line.b[0]) / 2, (line.a[1] + line.b[1]) / 2];
  const before = realm.surfaceAt(mid[0], mid[1], realm.heightAt(...mid), 0, realm.newSurfaceOut());
  const rec = realm.edits.add({ ...line.p.rec, meta: { surface: 'gravel' } });
  const h = realm.heightAt(...mid);
  realm.surfaceAt(mid[0], mid[1], h, 0, out);
  assert.equal(out.edit, rec.id);
  assert.equal(out.bare, 1, 'no grass on the road');
  assert.equal(out.trees, 0);
  assert.ok(Math.abs(out.w[2] - before.w[2]) < 1e-6 && out.w[0] === before.w[0], 'the land\'s own layers under the paint (no worked-earth fringe)');
  assert.equal(realm.edits.surfaceAt(...mid), 'gravel');
  // a bank point (cut or fill) next to the core: worked earth
  let bank = null;
  const dx = line.b[0] - line.a[0], dz = line.b[1] - line.a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  for (let t = 0.1; t < 0.9 && !bank; t += 0.05) for (const s of [1, -1]) for (let off = 3.6; off < 12 && !bank; off += 0.4) {
    const x = line.a[0] + dx * t + nx * off * s, z = line.a[1] + dz * t + nz * off * s, hh = realm.heightAt(x, z);
    const o = realm.surfaceAt(x, z, hh, 0, realm.newSurfaceOut());
    if (o.edit === rec.id && realm.edits.surfaceAt(x, z) === null) bank = o;
  }
  assert.ok(bank, 'found a bank point');
  assert.equal(bank.w[2], 1, 'the bank is worked earth');
  // the same road with no surface: its core is worked earth (H4 as before)
  realm.edits.remove(rec.id);
  const bare = realm.edits.add({ ...line.p.rec });
  realm.surfaceAt(mid[0], mid[1], realm.heightAt(...mid), 0, out);
  assert.equal(out.edit, bare.id);
  assert.equal(out.w[2], 1);
  realm.edits.remove(bare.id);
});
