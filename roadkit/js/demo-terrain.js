// Road Kit — the demo ground for the review page and the tests: rolling farmland with a town on a gentle rise, a river
// winding north to south with a lake, a ridge in the north-east (tunnels), a valley in the south (a tall bridge). Pure.
// Metres; y up. 0..size on x and z.
//   const T = makeDemoTerrain({ seed, size })   T.heightAt(x, z), T.waterAt(x, z) → surface | false, T.river, T.lake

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
const sstep = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

export function makeDemoTerrain({ seed = 5, size = 1600, res = 4 } = {}) {
  const lake = { x: size * 0.2, z: size * 0.86, r: 150, level: 4.0 };
  // the river: from the north edge, west of town, down into the lake
  const river = [];
  for (let k = 0; k <= 80; k++) {
    const t = k / 80, z = -20 + t * (lake.z + 20);
    const x = size * 0.31 + Math.sin(t * 6.1 + seed) * 55 + Math.sin(t * 13 + 1) * 14 - t * (size * 0.31 - lake.x) * 0.9;
    river.push({ x, z, level: 11 - (11 - lake.level) * t, w: 22 + t * 14 });
  }
  const ridge = { x: size * 0.93, z: size * 0.22 };
  const n = Math.round(size / res) + 1;
  const H = new Float32Array(n * n), W = new Float32Array(n * n).fill(NaN);
  const riverAt = (x, z) => {
    let best = Infinity, lv = 0, w = 20;
    for (let k = 0; k + 1 < river.length; k++) {
      const a = river[k], b = river[k + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
      if (d < best) { best = d; lv = a.level + (b.level - a.level) * t; w = a.w + (b.w - a.w) * t; }
    }
    return { d: best, level: lv, w };
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * res, z = j * res;
    // rolling farmland, rising a little toward the north-east
    let h = 14 + 16 * fbm(x / 420, z / 420, seed) + 5 * fbm(x / 120, z / 120, seed + 9) - 6 * (z / size) + 4 * (x / size);
    // the town sits on a broad, gentle rise (kept gentle so streets stay level)
    const tc = Math.hypot(x - size * 0.56, z - size * 0.5);
    h = h + (22 - h) * 0.75 * (1 - sstep(260, 560, tc));
    // the ridge in the north-east
    const rd = Math.hypot((x - ridge.x) / 220, (z - ridge.z) / 120);
    h += 42 * Math.exp(-rd * rd) * (0.8 + 0.4 * fbm(x / 60, z / 60, seed + 3));
    // a valley in the south-east (a tall bridge for the rural highway)
    const vx = size * 0.78 + Math.sin(z / 140) * 30;
    if (z > size * 0.55) h -= 18 * Math.exp(-(((x - vx) / 60) ** 2)) * sstep(size * 0.55, size * 0.7, z);
    // the river valley and the lake basin
    const r = riverAt(x, z);
    const bank = r.w * 0.5;
    if (r.d < bank + 90) {
      const f = sstep(bank + 90, bank, r.d);
      h = h + (r.level + 2.5 - h) * f * 0.9;
      if (r.d < bank) { h = Math.min(h, r.level - 1.6 * (1 - r.d / bank) - 0.3); W[j * n + i] = r.level; }
    }
    const ld = Math.hypot(x - lake.x, z - lake.z);
    if (ld < lake.r + 120) {
      const f = sstep(lake.r + 120, lake.r, ld);
      h = h + (lake.level + 1.8 - h) * f;
      if (ld < lake.r) { h = Math.min(h, lake.level - 3 * (1 - ld / lake.r) - 0.4); W[j * n + i] = lake.level; }
    }
    H[j * n + i] = h;
  }
  const sample = (A, x, z) => {
    const fx = Math.max(0, Math.min(n - 1.001, x / res)), fz = Math.max(0, Math.min(n - 1.001, z / res));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = A[j * n + i], b = A[j * n + i + 1], c = A[(j + 1) * n + i], d = A[(j + 1) * n + i + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  };
  const heightAt = (x, z) => sample(H, x, z);
  const waterAt = (x, z) => {
    const i = Math.round(Math.max(0, Math.min(n - 1, x / res))), j = Math.round(Math.max(0, Math.min(n - 1, z / res)));
    const w = W[j * n + i];
    return Number.isNaN(w) ? false : w;
  };
  return { size, res, n, H, W, heightAt, waterAt, river, lake, ridge, seed };
}

/** Gentle open ground for the interchange gallery (a little roll so the ramps have something to follow). */
export function makeGentleTerrain({ seed = 2, size = 6400, res = 10 } = {}) {
  const n = Math.round(size / res) + 1;
  const H = new Float32Array(n * n), W = new Float32Array(n * n).fill(NaN);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * res, z = j * res; H[j * n + i] = 20 + 3 * fbm(x / 900, z / 900, seed) + 1.2 * fbm(x / 200, z / 200, seed + 4); }
  const sample = (x, z) => {
    const fx = Math.max(0, Math.min(n - 1.001, x / res)), fz = Math.max(0, Math.min(n - 1.001, z / res));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return H[j * n + i] * (1 - u) * (1 - v) + H[j * n + i + 1] * u * (1 - v) + H[(j + 1) * n + i] * (1 - u) * v + H[(j + 1) * n + i + 1] * u * v;
  };
  return { size, res, n, H, W, heightAt: sample, waterAt: () => false, river: [], lake: null, seed, gentle: true };
}
