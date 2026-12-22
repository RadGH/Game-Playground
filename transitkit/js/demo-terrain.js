// Transit Kit — a small seeded demo region for the review page and the tests: rolling hills, a ridge with a saddle,
// a river winding into a lake. Pure. Heights in tiles (1 tile = 16 m), like everything else in the kit.
//   const T = makeDemoTerrain({ seed: 3, size: 128 })
//   T.heightAt(x, z)  ground (the bed under water)   T.waterAt(x, z) → water surface height or false
//   T.res (samples per tile), T.n (grid side), T.H / T.W (Float32Array grids), T.river (centre line), T.lake

function hash(i, j, seed) {
  let h = (i * 374761393 + j * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z, seed, oct = 4) => { let s = 0, amp = 1, f = 1, tot = 0; for (let o = 0; o < oct; o++) { s += amp * noise(x * f, z * f, seed + o * 31); tot += amp; amp *= 0.5; f *= 2; } return s / tot; };
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

export function makeDemoTerrain({ seed = 3, size = 128, res = 4 } = {}) {
  // river: from the north edge, winding south into the lake
  const lake = { x: size * 0.42, z: size * 0.8, r: size * 0.1, level: 0.25 };
  const river = [];
  for (let k = 0; k <= 60; k++) {
    const t = k / 60, z = -2 + t * (lake.z - lake.r * 0.5 + 2);
    const x = size * 0.3 + Math.sin(t * 5.2 + seed) * size * 0.06 + t * (lake.x - size * 0.3);
    river.push({ x, z, level: 0.95 - (0.95 - lake.level) * t, w: 0.9 + t * 0.6 });
  }
  const ridge = { x: size * 0.7, saddleZ: size * 0.35 };
  const n = size * res + 1;
  const H = new Float32Array(n * n), W = new Float32Array(n * n).fill(NaN);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / res, z = j / res;
    // rolling hills + a ridge running north-south with a lower saddle; the land tilts down toward the lake
    let h = 1.1 + 1.3 * fbm(x / 22, z / 22, seed) - 0.35 * (z / size);
    const rx = ridge.x + Math.sin(z / 17 + seed) * 4;
    const ridgeH = 3.6 - 1.6 * Math.exp(-(((z - ridge.saddleZ) / 10) ** 2));
    h += ridgeH * Math.exp(-(((x - rx) / 7) ** 2)) * (0.8 + 0.4 * fbm(x / 6, z / 6, seed + 7));
    // the river valley
    let best = Infinity, lvl = 0, wid = 1;
    for (let k = 0; k + 1 < river.length; k++) {
      const a = river[k], b = river[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
      if (d < best) { best = d; lvl = a.level + (b.level - a.level) * t; wid = a.w + (b.w - a.w) * t; }
    }
    const valley = smooth(1 - (best - wid) / 9);
    h = h * (1 - valley) + (lvl + 0.18) * valley;
    if (best < wid) h = Math.min(h, lvl - 0.2 * smooth(1 - best / wid) - 0.02);
    // the lake bowl
    const dl = Math.hypot(x - lake.x, z - lake.z);
    const bowl = smooth(1 - (dl - lake.r) / 10);
    h = h * (1 - bowl) + (lake.level + 0.15) * bowl;
    if (dl < lake.r) h = Math.min(h, lake.level - 0.3 * smooth(1 - dl / lake.r) - 0.02);
    H[j * n + i] = h;
    // the water level carries past the shore (the ground hides it there), so the drawn surface meets the bank in a
    // smooth line and drawn == measured: waterAt() is wet exactly where the ground is under this level
    const wl = dl < lake.r + 6 ? lake.level : best < wid + 2.5 ? lvl : NaN;
    if (!Number.isNaN(wl)) W[j * n + i] = wl;
  }
  const W2 = W;
  const bil = (G, x, z) => {
    const fx = Math.max(0, Math.min(n - 1.001, x * res)), fz = Math.max(0, Math.min(n - 1.001, z * res));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = G[j * n + i], b = G[j * n + i + 1], c = G[(j + 1) * n + i], d = G[(j + 1) * n + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  const heightAt = (x, z) => bil(H, x, z);
  function waterAt(x, z) {
    const fx = Math.max(0, Math.min(n - 1.001, x * res)), fz = Math.max(0, Math.min(n - 1.001, z * res));
    const i = Math.floor(fx), j = Math.floor(fz);
    let lvl = NaN;
    const ks = [j * n + i, j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1];
    if (ks.every(k => !Number.isNaN(W2[k]))) { const u = fx - i, v = fz - j; lvl = (W2[ks[0]] * (1 - u) + W2[ks[1]] * u) * (1 - v) + (W2[ks[2]] * (1 - u) + W2[ks[3]] * u) * v; }
    else for (const k of ks) if (!Number.isNaN(W2[k])) lvl = Number.isNaN(lvl) ? W2[k] : Math.max(lvl, W2[k]);
    return !Number.isNaN(lvl) && heightAt(x, z) < lvl ? lvl : false;
  }
  return { seed, size, res, n, H, W: W2, heightAt, waterAt, river, lake, ridge };
}
