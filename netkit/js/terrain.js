// Net Kit — the ground a network is laid on. Two grids over the same square:
//   fine   (default 2 m) — what is walked and drawn: rivers are carved into it, roads pressed into it; heightAt() samples
//                          it with World Build's GRID SPLIT (worldbuild/js/core.js gridSample), so a mesh built from the
//                          grid with the same diagonal IS the walked surface (lessons rule 22)
//   coarse (default 8 m) — drainage and road routing (fast; the lines found are carved / pressed into the fine grid)
// Pure (no DOM, no three.js).
//
//   makeTerrain({ seed, size, cell, coarse, relief })     a generated region (noise hills tilted toward one side)
//   terrainFrom({ groundAt, bounds, cell, coarse })        any game's ground (a function) sampled into the same grids
//   T.heightAt(x, z)  T.coarseAt(x, z)  T.slopeAt(x, z)   T.copy() / T.fingerprint()

import { makeNoise2D, fbm, ridged, makeGrid, gridSample, gridBilinear, gridBox, fingerprint, clamp, rngFor } from '../../worldbuild/js/core.js';

/** Wrap a filled fine grid as a terrain object. */
function wrap(fine, coarseCell, extra = {}) {
  const T = {
    ...extra,
    fine,
    minX: fine.minX, minZ: fine.minZ, maxX: fine.maxX, maxZ: fine.maxZ, size: fine.maxX - fine.minX,
    bounds: [fine.minX, fine.minZ, fine.maxX, fine.maxZ],
    heightAt: (x, z) => gridSample(fine, x, z),
    slopeAt(x, z, e = 1) { return Math.hypot(T.heightAt(x + e, z) - T.heightAt(x - e, z), T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e); },
    gridBox: (x, z, r, fn) => gridBox(fine, x, z, r, fn),
    fingerprint: () => fingerprint(fine.data),
  };
  T.coarse = coarseOf(T, coarseCell);
  T.coarseAt = (x, z) => gridBilinear(T.coarse, x, z);
  T.copy = () => wrap({ ...fine, data: Float32Array.from(fine.data) }, coarseCell, extra);
  return T;
}

/** The coarse grid: the fine one averaged over each coarse cell (worldbuild/js/water.js wants { nx, nz, H, cell }). */
export function coarseOf(T, cell) {
  const nx = Math.floor((T.maxX - T.minX) / cell) + 1, nz = Math.floor((T.maxZ - T.minZ) / cell) + 1;
  const g = makeGrid({ minX: T.minX, minZ: T.minZ, cell, nx, nz }, Float64Array);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = T.minX + i * cell, z = T.minZ + k * cell;
    let s = 0, n = 0;
    for (const [dx, dz] of [[0, 0], [-cell / 3, 0], [cell / 3, 0], [0, -cell / 3], [0, cell / 3]]) { s += T.heightAt(clamp(x + dx, T.minX, T.maxX), clamp(z + dz, T.minZ, T.maxZ)); n++; }
    g.data[k * nx + i] = s / n;
  }
  g.H = g.data;
  return g;
}

/**
 * A generated region: rolling hills, a ridge or two, the whole thing tilted so water leaves by one side (rivers need
 * somewhere to go). Same seed + size = the same ground.
 */
export function makeTerrain({ seed = 1, size = 1024, cell = 2, coarse = 8, relief = 42 } = {}) {
  const n1 = makeNoise2D(seed), n2 = makeNoise2D(seed + 17), n3 = makeNoise2D(seed + 91);
  const R = rngFor(seed, 'tilt'), ang = R() * Math.PI * 2, tx = Math.cos(ang), tz = Math.sin(ang);
  const half = size / 2, nx = Math.round(size / cell) + 1;
  const fine = makeGrid({ minX: -half, minZ: -half, cell, nx, nz: nx });
  for (let k = 0; k < nx; k++) for (let i = 0; i < nx; i++) {
    const x = -half + i * cell, z = -half + k * cell;
    const hills = fbm(n1, x / 520, z / 520, { octaves: 5 });
    const ridge = ridged(n2, x / 700 + 3.1, z / 700 - 1.7, { octaves: 4 });
    const detail = fbm(n3, x / 90, z / 90, { octaves: 3 }) - 0.5;
    const tilt = (x * tx + z * tz) / size;                                    // −0.5 … 0.5 across the square
    fine.data[k * nx + i] = relief * (0.62 * hills + 0.38 * ridge * ridge) + relief * 0.55 * tilt + detail * 2.2;
  }
  return wrap(fine, coarse, { seed, generated: true, tilt: [tx, tz] });
}

/** Any game's ground, sampled into the kit's grids (bounds = [x0, z0, x1, z1]). */
export function terrainFrom({ groundAt, bounds, cell = 2, coarse = 8, seed = 1 }) {
  const [x0, z0, x1, z1] = bounds, nx = Math.round((x1 - x0) / cell) + 1, nz = Math.round((z1 - z0) / cell) + 1;
  const fine = makeGrid({ minX: x0, minZ: z0, cell, nx, nz });
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) fine.data[k * nx + i] = groundAt(x0 + i * cell, z0 + k * cell);
  return wrap(fine, coarse, { seed, generated: false });
}
