// Planet Kit — the moon's ground: dark plains, bright highlands and craters at every size, on sphere positions (the
// Roverlands moon's ideas — bowl + rim + plains — moved onto a sphere and made streamable). Same door as planetgen.js:
//   gen.heights(dx, dy, dz, spacing, out) · gen.heightAt(dir, spacing) · gen.colorAt(dx, dy, dz, broad, out) · gen.biomeAt() → null
import { makeNoise3, subSeed, smooth, clamp01 } from './noise.js';
import { octaveWeight } from './planetgen.js';

const BROAD = 8000;

/** A 32-bit integer hash of three cell numbers and a layer → 0 … 1 values via `pick(k)`. */
function cellHash(ix, iy, iz, layer) {
  let h = Math.imul(ix | 0, 0x8da6b343) ^ Math.imul(iy | 0, 0xd8163841) ^ Math.imul(iz | 0, 0xcb1ab31f) ^ Math.imul(layer + 1, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
const u01 = (h, k) => { let x = Math.imul(h ^ Math.imul(k + 1, 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

export function makeMoonGen(body) {
  const R = body.radius, seed = body.seed >>> 0, KM = R / 1000;
  const nMare = makeNoise3(subSeed(seed, 'mare')), nRough = makeNoise3(subSeed(seed, 'rough')), nTone = makeNoise3(subSeed(seed, 'tone'));
  // crater layers: cell size (km) and how deep a crater is for its size
  const LAYERS = [160, 64, 26, 10, 4, 1.6, 0.64, 0.26, 0.1].map((km, i) => ({ km, lam: km * 1000, keep: Math.min(0.9, 0.35 + i * 0.07) }));
  const DETAIL = [];
  for (let lam = 3000; lam >= 0.75; lam /= 2) DETAIL.push({ lam, f: 1000 / lam, a: 0.02 * lam ** 0.9 });

  function craters(px, py, pz, s) {
    let sum = 0;
    for (let L = 0; L < LAYERS.length; L++) {
      const C = LAYERS[L];
      const w = octaveWeight(C.lam * 0.5, s); if (w === 0) continue;
      const qx = px / C.km, qy = py / C.km, qz = pz / C.km;
      const cx = Math.floor(qx), cy = Math.floor(qy), cz = Math.floor(qz);
      let layer = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const h = cellHash(cx + dx, cy + dy, cz + dz, L + seed);
        if (u01(h, 0) > C.keep) continue;
        const r = 0.12 + u01(h, 4) * 0.3;                          // radius in cell units
        const ox = cx + dx + 0.5 + (u01(h, 1) - 0.5) * 0.4, oy = cy + dy + 0.5 + (u01(h, 2) - 0.5) * 0.4, oz = cz + dz + 0.5 + (u01(h, 3) - 0.5) * 0.4;
        const ex = qx - ox, ey = qy - oy, ez = qz - oz;
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez) / r;
        if (d >= 1.8) continue;
        const depth = r * C.lam * 0.16;                            // a bowl a sixth as deep as it is wide (bigger = shallower below)
        let v;
        if (d < 1) v = (d * d - 1) * depth + smooth(0.75, 1, d) * depth * 0.25;
        else v = depth * 0.25 * (1 - smooth(1, 1.8, d)) ** 2;      // the rim, falling away
        layer += v;
      }
      sum += layer * w;
    }
    return sum;
  }

  function heights(x, y, z, h, out) {
    const px = x * KM, py = y * KM, pz = z * KM;
    const ss = [h, h * 2, BROAD];
    const mare = smooth(0.05, 0.35, nMare(px / 260, py / 260, pz / 260) * 0.7 + nMare(px / 90, py / 90, pz / 90) * 0.3);
    for (let k = 0; k < 3; k++) {
      const s = ss[k];
      let H = -1400 * mare + 600 * nRough(px / 180, py / 180, pz / 180);
      H += craters(px, py, pz, s) * (1 - mare * 0.55);
      if (k < 2) {
        let d = 0;
        for (const o of DETAIL) { const w = octaveWeight(o.lam, s); if (w) d += nRough(px * o.f, py * o.f, pz * o.f) * o.a * w; }
        H += d * (1 - mare * 0.6);
      }
      out[k] = H;
    }
    return out;
  }
  const t3 = [0, 0, 0];
  const heightAt = (d, spacing = 0.5) => { heights(d[0], d[1], d[2], spacing, t3); return t3[0]; };
  function colorAt(x, y, z, broad, out = [0, 0, 0]) {
    const px = x * KM, py = y * KM, pz = z * KM;
    const mare = smooth(0.05, 0.35, nMare(px / 260, py / 260, pz / 260) * 0.7 + nMare(px / 90, py / 90, pz / 90) * 0.3);
    const t = nTone(px / 40, py / 40, pz / 40) * 0.05;
    const g = clamp01(0.58 - mare * 0.24 + t + smooth(0, 1500, broad) * 0.05);
    out[0] = g * 1.0; out[1] = g * 0.98; out[2] = g * 0.94; out[3] = 0;
    return out;
  }
  return { body, R, heights, heightAt, colorAt, biomeAt: () => null, climate: null, kind: 'moon' };
}
