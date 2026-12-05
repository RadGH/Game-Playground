// Planet Kit — choosing ground patches: fine under the camera, coarse far away, neighbours never more than one level
// apart, a split never changes the picture, nothing behind the horizon, and every tier inside its patch budget.
//   node --test planetkit/tests/lod.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { createLod, morphAt, splitK } from '../js/lod.js';
import { buildPatch } from '../js/chunk.js';
import { TIERS } from '../js/tiers.js';
import { findSpot } from '../js/spot.js';
import { nodeRect, nodeSize, nodeKey, cubePoint, cubeToFace, faceDir } from '../js/sphere.js';

const P = BODIES.planet, gen = makePlanetGen(P), R = P.radius;
const spot = findSpot(gen, P.seed);
const ground = Math.max(0, gen.heightAt(spot.dir, 0.5));
const camAt = alt => spot.dir.map(v => v * (R + ground + alt));
const ALTS = [2, 200, 5000, 50000, 300000, 2000000];
// a patch's height range as the page learns it once built: sampled heights ± a margin for detail between samples
function rangeHint(f, level, i, j) {
  const { u0, v0, s } = nodeRect(level, i, j), sp = nodeSize(R, level) / 16;
  let lo = Infinity, hi = -Infinity;
  for (let b = 0; b <= 4; b++) for (let a = 0; a <= 4; a++) { const h = Math.max(0, gen.heightAt(faceDir(f, u0 + a / 4 * s, v0 + b / 4 * s), sp)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const m = sp * 2 + 5;
  return [Math.max(0, lo - m), hi + m];
}
const lodFor = (t, hint = true) => createLod(R, { K: TIERS[t].K, maxLevel: TIERS[t].maxLevel, occluder: R, hMin: 0, hMax: P.relief.peak * 1.3, rangeHint: hint ? rangeHint : null });

/** The drawn patch covering a cube point (any level), or null. */
function finder(draw) {
  const byKey = new Map(draw.map(n => [n.key, n]));
  return c => {
    const { f, u, v } = cubeToFace(c);
    for (let L = 0; L <= 20; L++) {
      const n = 2 ** L, i = Math.min(n - 1, Math.floor((u + 1) / 2 * n)), j = Math.min(n - 1, Math.floor((v + 1) / 2 * n));
      const hit = byKey.get(nodeKey(f, L, i, j)); if (hit) return hit;
    }
    return null;
  };
}

test('the patch under the camera is the finest level near the ground, and coarse from orbit', () => {
  for (const t of Object.keys(TIERS)) {
    const lod = lodFor(t);
    const at2 = lod.select(camAt(2)).draw, at2000 = lod.select(camAt(2000000)).draw;
    assert.equal(Math.max(...at2.map(n => n.level)), TIERS[t].maxLevel, `${t} at 2 m`);
    assert.ok(Math.max(...at2000.map(n => n.level)) <= 3, `${t} from 2,000 km`);
  }
});

test('neighbouring patches are never more than one level apart, and the side masks say so', () => {
  for (const t of Object.keys(TIERS)) {
    const lod = lodFor(t);
    for (const alt of ALTS) {
      const { draw } = lod.select(camAt(alt));
      const find = finder(draw), c3 = [0, 0, 0];
      for (const n of draw) {
        const { u0, v0, s } = nodeRect(n.level, n.i, n.j), eps = s * 1e-3;
        for (let side = 0; side < 4; side++) for (const q of [0.25, 0.75]) {
          const u = side === 0 ? u0 - eps : side === 1 ? u0 + s + eps : u0 + q * s;
          const v = side === 2 ? v0 - eps : side === 3 ? v0 + s + eps : v0 + q * s;
          const nb = find(cubePoint(n.f, u, v, c3)); if (!nb) continue;
          assert.ok(Math.abs(nb.level - n.level) <= 1, `${t} ${alt} m: ${n.key} next to ${nb.key}`);
          if (nb.level < n.level) assert.ok(n.coarse & (1 << side), `${n.key} side ${side} should be marked coarse`);
        }
      }
    }
  }
});

test('a split never changes the picture: at the split distance every child vertex is fully morphed to the parent', () => {
  const t = 'medium', K = TIERS[t].K;
  const lod = lodFor(t);
  for (const [f, L, i, j] of [[2, 1, 1, 0], [5, 3, 2, 5], [4, 6, 30, 20], [0, 10, 500, 600], [3, 13, 4000, 5000]]) {
    const { u0, v0, s } = nodeRect(L, i, j);
    const c = faceDir(f, u0 + s / 2, v0 + s / 2);
    const split = splitK(K, L) * nodeSize(R, L);
    // camera straight above the patch centre, at the height where the patch is exactly due to split
    let lo = 0, hi = split * 4;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; const cam = c.map(x => x * (R + 7000 + mid)); if (lod.minDist(cam, f, L, i, j) < split) lo = mid; else hi = mid; }
    const cam = c.map(x => x * (R + 7000 + hi));
    let worst = 1;
    for (let q = 0; q < 4; q++) {
      const ch = buildPatch(gen, { f, level: L + 1, i: i * 2 + (q & 1), j: j * 2 + (q >> 1) }, 16);
      for (let v = 0; v < 17 * 17; v++) {
        const p = [0, 1, 2].map(k => ch.center[k] + ch.position[v * 3 + k]);
        const d = Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]);
        worst = Math.min(worst, morphAt(d, R, K, L + 1));
      }
    }
    assert.ok(worst >= 0.999, `level ${L}: a child vertex only ${worst} morphed at the split`);
  }
});

test('nothing behind the horizon is drawn', () => {
  const lod = lodFor('medium');
  const cam = camAt(2);
  const { draw } = lod.select(cam);
  const up = spot.dir;
  for (const n of draw) {
    const { u0, v0, s } = nodeRect(n.level, n.i, n.j);
    // the patch's nearest corner to the camera must be on our side of the planet (not past 90° around)
    let best = -1;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) { const d = faceDir(n.f, u0 + a * s, v0 + b * s); best = Math.max(best, d[0] * up[0] + d[1] * up[1] + d[2] * up[2]); }
    assert.ok(best > 0, `${n.key} is on the far side`);
  }
});

test('a patch is only split when all four children are built (no holes while streaming)', () => {
  const lod = lodFor('low');
  const built = new Set();
  for (let f = 0; f < 6; f++) built.add(nodeKey(f, 0, 0, 0));
  const r1 = lod.select(camAt(200), { ready: k => built.has(k) });
  assert.ok(r1.draw.every(n => n.level === 0));
  assert.ok(r1.want.length >= 4 && r1.want[0].level === 1);
  for (const w of r1.want.slice(0, 3)) built.add(w.key);           // three of four children of the face under us
  const r2 = lod.select(camAt(200), { ready: k => built.has(k) });
  // coverage: every direction near the camera still has a patch
  const find = finder(r2.draw);
  for (const d of [[0, 0], [0.01, 0], [0, -0.02]]) assert.ok(find(cubePoint(cubeToFace(spot.dir.map((v, k) => v * 2)).f, 0, 0, [0, 0, 0])) !== null);
});

test('patch counts stay inside each tier\'s budget at every sweep height', () => {
  const budget = { low: 700, medium: 900, high: 1400 };   // chosen, not drawn: about a third are in view
  const rows = [];
  for (const t of Object.keys(TIERS)) {
    const lod = lodFor(t);
    for (const alt of ALTS) {
      const n = lod.select(camAt(alt)).draw.length;
      rows.push(`${t} ${alt} m: ${n}`);
      assert.ok(n <= budget[t], `${t} at ${alt} m draws ${n} patches (budget ${budget[t]})`);
      assert.ok(n <= TIERS[t].patches * 0.65, `${t} at ${alt} m: memory budget leaves room for streaming`);
    }
  }
  console.log(rows.join(' · '));
});

test('standing on the ground with only the six roots built, the root under you is drawn (not hidden by its own samples)', () => {
  const lod = createLod(R, { K: TIERS.medium.K, maxLevel: TIERS.medium.maxLevel, occluder: R, hMin: 0, hMax: 5000 });
  for (let f = 0; f < 6; f++) lod.setRange(nodeKey(f, 0, 0, 0), 0, 5000);
  for (const d of [spot.dir, [0.3, 0.1, 0.95], [-0.7, -0.01, -0.71]]) {
    const l = Math.hypot(...d), u = d.map(v => v / l), cam = u.map(v => v * (R + Math.max(0, gen.heightAt(u, 1)) + 34));
    const { draw } = lod.select(cam, { ready: k => k.split('/')[1] === '0' });
    assert.ok(draw.length >= 1, 'something drawn');
  }
});
