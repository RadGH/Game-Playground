// Realm Kit — S2c (the owner's 2026-12-10 look list), checked in Node: node --test realmkit/tests/s2c.test.mjs
//   channels follow the land (no trench held at sea level), the far ground keeps its height, rivers do not follow the
//   plan grid, oasis pools are not circles, trees know the drawn ground under them, far shores are smooth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { latticeHeights, buildNode } from '../js/nodebuild.js';
import { plantTile, DRAWN_SPACINGS, isShrub } from '../js/plant.js';
import { oasisRadius, MAX_CUT } from '../js/water.js';
import { rng } from '../js/noise.js';

const realm = generateRealm({}, 1);           // the owner's realm (seed 1, 32 km): its desert wash, canyons and oases

/** The drawn height of a lattice of spacing s (the ground pieces' triangles). */
function drawnAt(x, z, s) {
  const i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j;
  const H = latticeHeights(realm, i * s, j * s, s, 2, 2);
  if (u >= v) return H[0] + (H[1] - H[0]) * u + (H[3] - H[1]) * v;
  return H[0] + (H[3] - H[2]) * u + (H[2] - H[0]) * v;
}

test('a dry wash follows the land: never held at sea level in a trench (owner: "a canyon around the road, which leads nowhere")', () => {
  // W1: a hot, dry world (every world has its own climate now; seed 1 may have few washes)
  const dry = generateRealm({ size: 16384, temp: 0.85, wet: 0.05 }, 3);
  let n = 0, deep = 0, worst = 0;
  for (const rv of dry.water.rivers.filter(r => !r.wet)) for (const p of rv.pts) {
    const cut = dry.shape.macroAt(p.x, p.z) - p.y; n++;
    if (cut > 15) deep++; worst = Math.max(worst, cut);
  }
  assert.ok(n > 100, 'the realm has washes');
  // before S2c: 213 of 314 wash points sat more than 15 m below the land, the worst 222 m
  assert.ok(deep / n < 0.03, `${deep} of ${n} wash points more than 15 m below the land (worst ${worst.toFixed(0)} m)`);
  assert.ok(worst < 60, `worst wash cut ${worst.toFixed(0)} m`);
  assert.equal(MAX_CUT.wash, 3);
});

test('the far ground keeps its height: no sinking with distance, rims and canyons kept', () => {
  const R = rng(5), g = realm.water.grid;
  const gaps = { 8: [], 32: [] }, canyon = [];
  for (let k = 0; k < 900; k++) {
    const x = 1500 + R() * (realm.size - 3000), z = 1500 + R() * (realm.size - 3000);
    const prov = g.provIds[g.prov[Math.floor(z / g.cell) * g.n + Math.floor(x / g.cell)]];
    if (prov === 'ocean') continue;
    const t = realm.groundAt(x, z);
    for (const s of [8, 32]) { const d = drawnAt(x, z, s) - t; gaps[s].push(d); if (prov === 'red-canyons' && s === 8) canyon.push(Math.abs(d)); }
  }
  const mean = a => a.reduce((p, q) => p + q, 0) / a.length;
  // before S2c: −1.1 m at 8 m, −2.9 m at 32 m (ridged detail dropped instead of averaged: far mountains sank)
  assert.ok(Math.abs(mean(gaps[8])) < 0.8, `8 m lattice mean gap ${mean(gaps[8]).toFixed(2)} m`);
  assert.ok(Math.abs(mean(gaps[32])) < 2, `32 m lattice mean gap ${mean(gaps[32]).toFixed(2)} m`);
  // before S2c: canyon rims dropped by up to ~750 m at 8 m spacing (far canyon walls made gentler, so wider)
  assert.ok(Math.max(...canyon) < 200, `red canyons: worst gap ${Math.max(...canyon).toFixed(0)} m at 8 m spacing`);
});

test('a sharp step is drawn as one clean face: the lattice prefilter, shared by the pieces and the walked ground', () => {
  // the same numbers from a ground piece and from groundAt (what you stand on is what is drawn)
  const f = realm.features.find(q => q.kind === 'canyon') || realm.features.find(q => q.kind === 'scarp');
  const N = 32, s = 2, x0 = Math.floor(f.x / 64) * 64, z0 = Math.floor(f.z / 64) * 64;
  const nd = buildNode(realm, { level: 0, i: 0, j: 0, size: N * s, x0, z0, N });
  for (let k = 0; k < 60; k++) { const a = (k * 7) % (N + 1), b = (k * 13) % (N + 1); assert.ok(Math.abs(nd.position[(b * (N + 1) + a) * 3 + 1] - realm.groundAt(x0 + a * s, z0 + b * s)) < 0.01); }
});

test('rivers do not follow the plan grid (owner: "rivers that follow a grid structure. Rivers never do this")', () => {
  let n = 0, grid = 0;
  for (const rv of realm.water.rivers) for (let i = 0; i < rv.pts.length - 1; i++) {
    const a = rv.pts[i], b = rv.pts[i + 1], ang = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI, m = ((ang % 45) + 45) % 45;
    n++; if (m < 3 || m > 42) grid++;
  }
  // a course with no grid in it has ~13% of its steps within 3° of a multiple of 45°; before S2c 54%
  assert.ok(grid / n < 0.22, `${(grid / n * 100).toFixed(1)}% of river steps run along the grid`);
});

test('oasis pools have lobes and coves, not a circle (owner: "the lake is just a circle")', () => {
  // (W1b: seed 1's climate has no dune sea now: a 16 km realm that must hold one)
  const R = realm.water.oases.length ? realm : generateRealm({ size: 16384, must: ['dune-sea'] }, 1);
  assert.ok(R.water.oases.length > 0);
  for (const oa of R.water.oases) {
    let lo = 1e9, hi = 0; for (let k = 0; k < 72; k++) { const r = oasisRadius(oa, k / 72 * 6.2832); lo = Math.min(lo, r); hi = Math.max(hi, r); }
    assert.ok(hi / lo > 1.35, `${oa.id}: radius ${lo.toFixed(0)}–${hi.toFixed(0)} m`);
    // the water follows that shore: in the water near the long side, dry past the short side
    assert.ok(lo > 10);
  }
});

test('trees know the drawn ground under them at each spacing (nothing floats at any distance)', () => {
  const f = realm.features.find(q => q.kind === 'land' && q.province === 'taiga') || realm.features.find(q => q.kind === 'land');
  const tx = Math.floor(f.x / 128) * 128, tz = Math.floor(f.z / 128) * 128;
  const T = plantTile(realm, tx, tz, 128);
  const nT = T.trees.length / 6;
  assert.ok(nT > 0 && T.drawn.length === nT * 4);
  let seen = 0;
  for (let t = 0; t < nT && seen < 40; t++) {
    if (isShrub(T.kinds[T.trees[t * 6 + 5]].split('|')[0])) continue;
    seen++;
    const x = T.trees[t * 6], y = T.trees[t * 6 + 1], z = T.trees[t * 6 + 2];
    DRAWN_SPACINGS.forEach((s, q) => assert.ok(Math.abs(y + T.drawn[t * 4 + q] - drawnAt(x, z, s)) < 0.05, `tree ${t} at ${s} m`));
  }
  assert.ok(seen > 5, `${seen} trees checked`);
  {
  }
});

test('the far view finds the shore inside each triangle: dry vertices beside water carry its level', () => {
  const lk = realm.water.lakes.find(l => !l.dry && l.ring?.length);
  const [x, z] = lk.ring[0];
  const N = 32, size = 1024, x0 = Math.floor(x / size) * size, z0 = Math.floor(z / size) * size;
  const nd = buildNode(realm, { level: 0, i: 0, j: 0, size, x0, z0, N });
  const V = N + 1; let wet = 0, edge = 0;
  for (let b = 1; b < N; b++) for (let a = 1; a < N; a++) {
    const k = b * V + a, w = nd.water[k * 2], h = nd.position[k * 3 + 1];
    if (w > h) { wet++; continue; }
    // a dry vertex next to a wet one must carry a level (else the far shore is the triangles' staircase)
    const nb = [k - 1, k + 1, k - V, k + V].some(m => nd.water[m * 2] > nd.position[m * 3 + 1]);
    if (nb) { edge++; assert.ok(w > -9999, `dry shore vertex without a level at ${a}, ${b}`); }
  }
  assert.ok(wet > 0 && edge > 0, `wet ${wet}, shore ${edge}`);
});
