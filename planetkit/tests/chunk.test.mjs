// Planet Kit — ground patches: a split or a merge never changes the picture, and neighbours never leave a crack.
//   node --test planetkit/tests/chunk.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { buildPatch, perimeter } from '../js/chunk.js';
import { nodeSize } from '../js/sphere.js';

const planet = makePlanetGen(BODIES.planet), moon = makeMoonGen(BODIES.moon);
const N = 16;
// world position of vertex v with morph m (what the shader draws)
const at = (p, v, m) => [0, 1, 2].map(c => p.center[c] + p.position[v * 3 + c] + p.morph[v * 3 + c] * m);
const vid = (a, b) => b * (N + 1) + a;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const tol = (gen, level) => Math.max(2e-3, nodeSize(gen.R, level) * 2e-7);   // float32 rounding of local positions

/** A fully morphed child (m = 1) must lie exactly on its parent's triangles. */
function childOnParent(gen, f, level, i, j) {
  const parent = buildPatch(gen, { f, level, i, j }, N);
  let worst = 0;
  for (let c = 0; c < 4; c++) {
    const ci = i * 2 + (c & 1), cj = j * 2 + (c >> 1);
    const child = buildPatch(gen, { f, level: level + 1, i: ci, j: cj }, N);
    const oa = (c & 1) * N / 2, ob = (c >> 1) * N / 2;               // child's grid inside the parent's
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
      const w = at(child, vid(a, b), 1);
      // the parent's surface at that spot: its vertex (even) or the midpoint of its triangle edge / diagonal (odd)
      const pa = oa + a / 2, pb = ob + b / 2;
      const a0 = Math.floor(pa), b0 = Math.floor(pb), a1 = Math.ceil(pa), b1 = Math.ceil(pb);
      const p0 = at(parent, vid(a0, b0), 0), p1 = at(parent, vid(a1, b1), 0);
      const want = p0.map((x, k) => (x + p1[k]) / 2);
      worst = Math.max(worst, dist(w, want));
    }
  }
  return worst;
}

test('a fully morphed child sits exactly on its parent (planet, coarse to fine levels)', () => {
  for (const [level, i, j, f] of [[0, 0, 0, 4], [2, 1, 2, 0], [6, 20, 33, 3], [11, 1000, 1500, 5], [14, 9000, 4000, 2]]) {
    const w = childOnParent(planet, f, level, i, j);
    assert.ok(w <= tol(planet, level), `level ${level}: off by ${w} m`);
  }
});

test('the same holds on the moon', () => {
  for (const [level, i, j, f] of [[1, 1, 0, 0], [8, 100, 70, 4], [13, 5000, 3000, 1]]) {
    const w = childOnParent(moon, f, level, i, j);
    assert.ok(w <= tol(moon, level), `moon level ${level}: off by ${w} m`);
  }
});

/** Two side-by-side patches, the fine one forced to m = 1 on the shared side: its edge lies on the coarse edge. */
function edgeGap(gen, fine, coarse, fineSide, coarseSide) {
  const F = buildPatch(gen, fine, N), C = buildPatch(gen, coarse, N);
  const ringF = perimeter(N).filter(p => p[2] === fineSide), ringC = perimeter(N).filter(p => p[2] === coarseSide);
  const cPts = ringC.map(([a, b]) => at(C, vid(a, b), 0));
  let worst = 0;
  for (const [a, b] of ringF) {
    const p = at(F, vid(a, b), 1);
    // distance to the coarse edge polyline
    let best = Infinity;
    for (let k = 0; k + 1 < cPts.length; k++) {
      const A = cPts[k], Bp = cPts[k + 1];
      const ab = [0, 1, 2].map(c => Bp[c] - A[c]), ap = [0, 1, 2].map(c => p[c] - A[c]);
      const t = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
      best = Math.min(best, dist(p, [0, 1, 2].map(c => A[c] + ab[c] * t)));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}

test('no crack between a patch and its coarser neighbour (same face)', () => {
  // level 9 patch (f 2, i 100, j 60) has its u-max side against level 8 (i 51, j 30)
  const w = edgeGap(planet, { f: 2, level: 9, i: 101, j: 60 }, { f: 2, level: 8, i: 51, j: 30 }, 1, 0);
  assert.ok(w <= tol(planet, 8), `gap ${w} m`);
});

test('no crack across a cube-face seam', () => {
  // face 4 (+Z) u-max side (u = 1) meets face 0 (+X) u-min side (u = −1); v runs the same way on both
  const L = 7, n = 2 ** L;
  const w = edgeGap(planet, { f: 4, level: L, i: n - 1, j: 40 }, { f: 0, level: L - 1, i: 0, j: 20 }, 1, 0);
  assert.ok(w <= tol(planet, L - 1), `seam gap ${w} m`);
  // same level on both sides: edges identical to the bit
  const A = buildPatch(planet, { f: 4, level: L, i: n - 1, j: 40 }, N), B = buildPatch(planet, { f: 0, level: L, i: 0, j: 40 }, N);
  for (let b = 0; b <= N; b++) assert.ok(dist(at(A, vid(N, b), 0), at(B, vid(0, b), 0)) < tol(planet, L));
});

test('skirts hang below every edge, deeper than the largest neighbour gap could be', () => {
  const p = buildPatch(planet, { f: 1, level: 10, i: 300, j: 700 }, N);
  const V = (N + 1) ** 2;
  for (let k = 0; k < 4 * (N + 1); k++) {
    const s = at(p, V + k, 0), r = Math.hypot(...s);
    const [a, b] = perimeter(N)[k]; const t = at(p, vid(a, b), 0);
    assert.ok(Math.hypot(...t) - r >= Math.max(2, nodeSize(planet.R, 10) / N * 3) - 0.01);
  }
});
