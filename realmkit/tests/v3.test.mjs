// Realm Kit — V3 fine grain on gentle ground (owner 2026-12-11: "our terrain is rather lumpy and the vehicles can't go
// far without getting stuck or flipping over"), checked in Node: node --test realmkit/tests/v3.test.mjs
//   gentle ground is smooth at a vehicle's size (4 m wheelbase bumps), steep ground is untouched to the millimetre,
//   the escarpments keep their walls, and the drawn ground is still the walked ground (no separate physics copy).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { FINE_GRAIN, setFineGrain } from '../js/shape.js';
import { roughness, gridSlope } from '../tools/roughness.mjs';

const realm = generateRealm({}, 7);          // seed 7: escarpments, red canyons, dunes and plains in one realm
const STOCK = { ...FINE_GRAIN };
const withGrain = (o, f) => { setFineGrain(o); try { return f(); } finally { setFineGrain(STOCK); } };

test('gentle ground: 4 m bumps median under 6 cm, 90th percentile under 15 cm (was ~0.2 / 0.45 m)', () => {
  const now = roughness(realm, { tries: 6000 }), was = withGrain({ cut: 0 }, () => roughness(realm, { tries: 6000 }));
  assert.ok(now.gentle.share > 0.6, `most dry ground is gentle (${now.gentle.share})`);
  assert.ok(now.gentle.bump.p50 < 0.06, `median ${now.gentle.bump.p50} m (was ${was.gentle.bump.p50})`);
  assert.ok(now.gentle.bump.p90 < 0.15, `p90 ${now.gentle.bump.p90} m (was ${was.gentle.bump.p90})`);
  assert.ok(was.gentle.bump.p50 > now.gentle.bump.p50 * 2.5, 'at least 2.5× smoother than before');
  assert.ok(now.grade.p50 < was.grade.p50 * 0.6, `crests and dips over 4 m: ${now.grade.p50} (was ${was.grade.p50})`);
});

test('steep ground is untouched: over the calm limit the height is the same to the millimetre', () => {
  let n = 0, worst = 0, rnd = 4242; const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40000 && n < 1500; k++) {
    const x = realm.size * (0.05 + 0.9 * r()), z = realm.size * (0.05 + 0.9 * r());
    // (the shape blends the grid nodes' own slopes; this 32 m planH slope reads a little lower or higher: a margin)
    if (gridSlope(realm, x, z) < STOCK.calmHi * 1.4) continue;
    const a = realm.heightAt(x, z, 4), b = withGrain({ cut: 0 }, () => realm.heightAt(x, z, 4));
    worst = Math.max(worst, Math.abs(a - b)); n++;
  }
  assert.ok(n > 500, `${n} steep samples`);
  assert.ok(worst < 0.001, `worst change ${worst.toFixed(4)} m`);
});

test('the escarpments keep their walls: the share over 45° and over 70° round the five tallest barely moves', () => {
  const scarps = realm.features.filter(f => f.kind === 'scarp').sort((a, b) => b.size - a.size).slice(0, 5);
  assert.ok(scarps.length >= 3, 'seed 7 has escarpments');
  const count = () => {
    let s45 = 0, s70 = 0, n = 0;
    for (const sc of scarps) for (let a = 0; a < 30; a++) for (let d = -300; d <= 300; d += 6) {
      const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = sc.toward[0] / l, uz = sc.toward[1] / l;
      const x = sc.x + ux * d - uz * (a - 15) * 30, z = sc.z + uz * d + ux * (a - 15) * 30, H = (p, q) => realm.heightAt(p, q, 4);
      const st = Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4;
      if (st > 1) s45++; if (st > 2.75) s70++; n++;
    }
    return { s45: s45 / n, s70: s70 / n };
  };
  const now = count(), was = withGrain({ cut: 0 }, count);
  assert.ok(now.s45 >= was.s45 * 0.97, `over 45°: ${now.s45.toFixed(3)} (was ${was.s45.toFixed(3)})`);
  assert.ok(now.s70 >= was.s70 * 0.97, `over 70°: ${now.s70.toFixed(3)} (was ${was.s70.toFixed(3)})`);
});

test('the walked ground is still the drawn ground (one surface, nothing smoothed only for physics)', () => {
  // groundAt splits the 2 m lattice of heightAt(·, 4) along the drawn diagonal: at the lattice corners they agree
  let worst = 0, rnd = 99; const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const x = Math.round(realm.size * (0.1 + 0.8 * r()) / 2) * 2, z = Math.round(realm.size * (0.1 + 0.8 * r()) / 2) * 2;
    if (gridSlope(realm, x, z) > 0.5 || realm.waterAt(x, z) !== null) continue;
    worst = Math.max(worst, Math.abs(realm.groundAt(x, z) - realm.heightAt(x, z, 4)));
  }
  assert.ok(worst < 0.02, `lattice corners match (worst ${worst.toFixed(4)} m)`);
});
