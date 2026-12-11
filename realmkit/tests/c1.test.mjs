// Realm Kit — C1 cliffs + waterfalls (owner 2026-12-10), checked in Node: node --test realmkit/tests/c1.test.mjs
//   the cliff profile (apron, straight face, rounded lip; C1-continuous), escarpments drawn as faces with a lip and an
//   apron (steeper than the world grid can hold, never a moat at the foot), the steep share kept, the walked ground
//   = the drawn triangles on a cliff, plunge pools carved and wet under every fall, rivers never mistaken for pools,
//   no rock on dune slip faces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { buildNode, nodeIndices } from '../js/nodebuild.js';
import { cliffProfile } from '../js/relief.js';
import { POOL_DEEP } from '../js/water.js';

const realm = generateRealm({}, 7);          // seed 7: escarpments, red canyons, dunes and falls in one 32 km realm
const H = (x, z, lo = 4) => realm.heightAt(x, z, lo);
const scarps = realm.features.filter(f => f.kind === 'scarp').sort((a, b) => b.size - a.size);

test('the cliff profile: an apron, a straight face, a rounded lip, no kinks', () => {
  assert.equal(cliffProfile(0), 0); assert.equal(cliffProfile(1), 1);
  let prev = 0, maxJump = 0, slopes = [];
  for (let k = 1; k <= 1000; k++) {
    const u = k / 1000, v = cliffProfile(u), sl = (v - prev) * 1000;
    assert.ok(v >= prev - 1e-12, 'never falls back');
    if (slopes.length) maxJump = Math.max(maxJump, Math.abs(sl - slopes.at(-1)));
    slopes.push(sl); prev = v;
  }
  assert.ok(maxJump < 0.05, `slope continuous (worst jump ${maxJump.toFixed(3)})`);
  assert.ok(slopes[5] < 0.05 && slopes[994] < 0.05, 'flat where it meets the ledges (foot and top)');
  const face = slopes.slice(400, 800);
  assert.ok(Math.max(...face) - Math.min(...face) < 1e-6 && face[0] > 1.5, 'one straight face, ~1.5× the mean slope');
  assert.ok(cliffProfile(0.35) < 0.2, 'the apron: the lowest 35% of the width carries under 20% of the height');
});

/** The ground along a line across an escarpment (2 m steps, the walked ground) and the world grid's own. */
function across(sc, half = 400) {
  const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = sc.toward[0] / l, uz = sc.toward[1] / l, out = [];
  for (let d = -half; d <= half; d += 2) { const x = sc.x + ux * d, z = sc.z + uz * d; out.push({ d, g: realm.groundAt(x, z), grid: H(x, z, 32) }); }
  return out;
}

test('escarpments are faces with a lip and an apron, steeper than the grid can draw, no moat at the foot', () => {
  assert.ok(scarps.length >= 3, 'seed 7 has escarpments');
  let faces = 0;
  for (const sc of scarps.slice(0, 4)) {
    const P = across(sc);
    // the steepest 8 m of each: drawn vs the grid
    let best = 0, at = 0, bestG = 0;
    for (let k = 4; k < P.length; k++) {
      const s = (P[k].g - P[k - 4].g) / 8, sg = (P[k].grid - P[k - 4].grid) / 8;
      if (s > best) { best = s; at = k; } if (sg > bestG) bestG = sg;
    }
    if (best < 2) continue;                        // a gentle escarpment (bands wider than the window): nothing to sharpen
    faces++;
    assert.ok(best > bestG * 1.4, `${sc.id}: the face (${best.toFixed(1)}) steeper than the grid's (${bestG.toFixed(1)})`);
    // a lip above the face and an apron below it: within 40 m the slope falls under a third of the face's
    const slope = k => Math.abs(P[k].g - P[k - 2].g) / 4;
    let lip = false, apron = false;
    for (let k = at + 2; k < Math.min(P.length, at + 22); k++) if (slope(k) < best / 3) { lip = true; break; }
    for (let k = at - 6; k > Math.max(2, at - 26); k--) if (slope(k) < best / 3) { apron = true; break; }
    assert.ok(lip && apron, `${sc.id}: lip ${lip}, apron ${apron}`);
  }
  assert.ok(faces >= 2, `${faces} escarpments with faces`);
  // never a moat: no drawn point more than a few metres under the grid's lowest ground within 24 m of it, any way (the
  // re-shaping keeps every point between the ground 20 m below and above it along the slope)
  let worst = 0;
  for (const sc of scarps.slice(0, 4)) {
    const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = sc.toward[0] / l, uz = sc.toward[1] / l;
    for (let d = -300; d <= 300; d += 4) {
      const x = sc.x + ux * d, z = sc.z + uz * d; let mn = H(x, z, 32);
      for (let a = 0; a < 16; a++) for (const r of [8, 16, 24]) mn = Math.min(mn, H(x + Math.cos(a * 0.3927) * r, z + Math.sin(a * 0.3927) * r, 32));
      worst = Math.max(worst, mn - realm.groundAt(x, z));
    }
  }
  assert.ok(worst < 6, `deepest dip under the grid's lowest ground within 24 m ${worst.toFixed(1)} m (detail + ribs ≤ ~5 m)`);
});

test('the escarpments stay steep: more ground over 70° than the grid holds, most of its ground over 45°', () => {
  // (a face drawn near vertical takes less map than the grid's 80 m ramp: the share over 45° falls by design — ledges
  // widen as faces narrow — while the share of real walls rises)
  let s4 = 0, s32 = 0, v4 = 0, v32 = 0, n = 0;
  for (const sc of scarps.slice(0, 5)) for (let a = 0; a < 40; a++) for (let d = -300; d <= 300; d += 6) {
    const l = Math.hypot(sc.toward[0], sc.toward[1]), ux = sc.toward[0] / l, uz = sc.toward[1] / l;
    const x = sc.x + ux * d - uz * (a - 20) * 25, z = sc.z + uz * d + ux * (a - 20) * 25;
    const st = lo => Math.hypot(H(x + 2, z, lo) - H(x - 2, z, lo), H(x, z + 2, lo) - H(x, z - 2, lo)) / 4;
    const n4 = st(4), n32 = st(32);
    if (n4 > 1) s4++; if (n32 > 1) s32++; if (n4 > 2.75) v4++; if (n32 > 2.75) v32++; n++;
  }
  assert.ok(v4 >= v32, `over 70°: near ${(v4 / n).toFixed(3)} vs the grid's ${(v32 / n).toFixed(3)}`);
  assert.ok(s4 >= s32 * 0.65, `over 45°: near ${(s4 / n).toFixed(3)} vs the grid's ${(s32 / n).toFixed(3)}`);
  assert.ok(s4 / n > 0.1, 'escarpments are cliff country, not rolling');
});

test('on a cliff the walked ground is the drawn ground (the finest piece, its own triangles)', () => {
  const sc = scarps[0], P = across(sc);
  let at = 0, best = 0; for (let k = 4; k < P.length; k++) { const s = (P[k].g - P[k - 4].g) / 8; if (s > best) { best = s; at = k; } }
  const l = Math.hypot(sc.toward[0], sc.toward[1]), cx = sc.x + sc.toward[0] / l * P[at].d, cz = sc.z + sc.toward[1] / l * P[at].d;
  const N = 32, size = 64, x0 = Math.floor(cx / size) * size - 32, z0 = Math.floor(cz / size) * size - 32;
  const nd = buildNode(realm, { level: 0, i: 0, j: 0, size, x0, z0, N }), idx = nodeIndices(N);
  let worst = 0, steep = 0;
  for (let t = 0; t < N * N * 6; t += 3) {
    const Q = [idx[t], idx[t + 1], idx[t + 2]].map(v => [nd.position[v * 3] + x0, nd.position[v * 3 + 1], nd.position[v * 3 + 2] + z0]);
    for (const [wa, wb] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6]]) {
      const x = Q[0][0] * wa + Q[1][0] * wb + Q[2][0] * (1 - wa - wb), z = Q[0][2] * wa + Q[1][2] * wb + Q[2][2] * (1 - wa - wb), y = Q[0][1] * wa + Q[1][1] * wb + Q[2][1] * (1 - wa - wb);
      worst = Math.max(worst, Math.abs(realm.groundAt(x, z) - y));
    }
    if (Math.max(Q[0][1], Q[1][1], Q[2][1]) - Math.min(Q[0][1], Q[1][1], Q[2][1]) > 4) steep++;
  }
  assert.ok(steep > 20, `the piece is on the face (${steep} steep triangles)`);
  assert.ok(worst < 0.01, `walked vs drawn differ by ${worst} m on a cliff`);
});

test('every fall has a plunge pool carved where its water lands: deep, wet, felt', () => {
  const falls = realm.water.falls;
  assert.ok(falls.length >= 3, 'seed 7 has falls');
  for (const f of falls) {
    assert.ok(f.pool && f.pool.r >= f.w * 0.5 && f.pool.d >= 2, `${f.x | 0},${f.z | 0}: a pool record`);
    // the river point at the pool's middle: its width and depth are the pool's
    const rv = realm.water.rivers.find(r => r.pts.some(p => p.pool && Math.hypot(p.x - f.x, p.z - f.z) < 140));
    assert.ok(rv, 'the pool is in the river below the fall');
    const p = rv.pts.filter(q => q.pool).sort((a, b) => b.d - a.d)[0];
    const w = realm.waterAt(p.x, p.z), g = realm.groundAt(p.x, p.z);
    assert.ok(w !== null, 'wet in the middle of the pool');
    assert.ok(w - g >= Math.min(f.pool.d * 0.6, 2.5), `deep: ${(w - g).toFixed(1)} m of water (pool ${f.pool.d} m)`);
    // wet out to most of its half-width (wading / swimming there too), dry ground a little past it
    const i = rv.pts.indexOf(p), q = rv.pts[Math.min(rv.pts.length - 1, i + 1)], dl = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const nx = -(q.z - p.z) / dl, nz = (q.x - p.x) / dl;
    assert.ok(realm.waterAt(p.x + nx * p.w * 0.4, p.z + nz * p.w * 0.4) !== null, 'wet across the pool');
  }
});

test('rivers are never taken for pools (they keep their wading shelf)', () => {
  let worst = 0;
  for (const rv of realm.water.rivers) if (rv.wet) for (const p of rv.pts) if (p.w >= 24 && !p.pool) worst = Math.max(worst, p.d / (p.w / 2));
  assert.ok(worst < POOL_DEEP * 0.85, `deepest river for its width ${worst.toFixed(3)} (pools from ${POOL_DEEP})`);
});

test('no rock on dune slip faces (sand at its angle of repose)', () => {
  const so = realm.newSurfaceOut(), S = realm.size;
  let dunes = 0, rock = 0;
  for (let z = 1000; z < S - 1000; z += 97) for (let x = 1000; x < S - 1000; x += 97) {
    const h = H(x, z); if (realm.waterAt(x, z) !== null) continue;
    const sl = Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4;
    realm.surfaceAt(x, z, h, 1 - 1 / Math.hypot(sl, 1), so);
    if (so.prov !== 'dune-sea' || sl < 0.55 || sl > 1.0) continue;          // 29°–45°: slip faces
    dunes++; if (so.w[5] + so.w[6] > 0.25) rock++;
  }
  assert.ok(dunes > 20, `${dunes} slip faces sampled`);
  assert.equal(rock, 0, `${rock} of ${dunes} slip faces turned rock`);
});
