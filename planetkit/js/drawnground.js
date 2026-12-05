// Planet Kit — the ground EXACTLY as it is drawn (M4: "the ground you walk on equals the drawn ground"). The ground
// mesh is a grid of flat triangles between points the generator gives (js/chunk.js: N × N cells a patch, each cell cut
// corner (a, b) → (a + 1, b + 1)); the generator's own height between those points is smooth, so it differs from the
// drawn triangles by a few centimetres. Here the same points are taken at the level the terrain draws at that spot and
// the vertical line through the direction is met with the same flat triangle: feet, trees and houses stand on what you
// see to float precision.
//
//   const ground = createDrawnGround(gen, { N, levelAt })
//     levelAt(dir) → the patch level drawn there (terrain.levelAt); default: the finest
//   ground.heightAt(dir) → metres above sea level of the drawn surface (sea clamped to 0 on the planet, as drawn)
//   ground.normalAt(dir) → the drawn triangle's up-facing normal (planet-centred axes)
import { faceDir, nodeSize, cubeToFace, sphereToCube } from './sphere.js';

export function createDrawnGround(gen, { N = 32, maxLevel = 16, levelAt = null, clampSea = true } = {}) {
  // clampSea false: the sea FLOOR (the walker wades and swims over it; the drawn sea surface is flat at 0)
  const R = gen.R, seaClamp = clampSea && gen.kind === 'planet';
  const cache = new Map();          // 'f/L/ga/gb' → [x, y, z] the grid point (planet-centred)
  const d = [0, 0, 0], h3 = [0, 0, 0];
  function point(f, L, ga, gb) {
    const key = ((f * 20 + L) * 4194304 + ga) * 4194304 + gb;   // exact below 2^53 (grid indices reach 2^21)
    let p = cache.get(key);
    if (!p) {
      const n = 2 ** L * N, du = 2 / n;
      faceDir(f, -1 + ga * du, -1 + gb * du, d);
      gen.heights(d[0], d[1], d[2], nodeSize(R, L) / N, h3);
      const r = R + (seaClamp ? Math.max(h3[0], 0) : h3[0]);
      p = [d[0] * r, d[1] * r, d[2] * r];
      if (cache.size > 20000) cache.clear();
      cache.set(key, p);
    }
    return p;
  }
  /** The drawn triangle under a direction: its three corners. */
  function triangle(dir) {
    const fu = cubeToFace(sphereToCube(dir));
    const L = levelAt ? Math.min(maxLevel, levelAt(dir) ?? maxLevel) : maxLevel, n = 2 ** L * N;
    const x = (fu.u + 1) / 2 * n, y = (fu.v + 1) / 2 * n;
    const a = Math.min(n - 1, Math.max(0, Math.floor(x))), b = Math.min(n - 1, Math.max(0, Math.floor(y))), fx = x - a, fy = y - b;
    // cell (a, b): triangles (a,b)(a+1,b)(a+1,b+1) below the diagonal and (a,b)(a+1,b+1)(a,b+1) above it
    const p0 = point(fu.f, L, a, b), p2 = point(fu.f, L, a + 1, b + 1);
    const p1 = fx >= fy ? point(fu.f, L, a + 1, b) : point(fu.f, L, a, b + 1);
    return [p0, p1, p2];
  }
  function hit(dir) {
    const [A, B, C] = triangle(dir);
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(v => v / nl);
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) n = n.map(v => -v);
    // the line from the planet's centre along dir meets the triangle's plane at t
    const t = (n[0] * A[0] + n[1] * A[1] + n[2] * A[2]) / (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]);
    return { t, n };
  }
  return {
    heightAt: dir => hit(dir).t - R,
    normalAt: dir => hit(dir).n,
    triangle,
  };
}
