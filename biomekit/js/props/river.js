// Biome Kit — props for river banks and slack water (K8, 2026-12-04): lily pads, driftwood and cattails. The other bank
// pieces are kinds the kit already had (reeds, river stones, pebbles, mossy boulders) and the Tree Kit's ferns.
// Builders: (m, rng, lod, size, opts) → info, standing on y = 0 (lily pads float ON y = 0: a game puts them at the water
// surface). Vertex colours are the colours (the 'prop' / 'plant' materials lay a painted grain over them).
import { lathe, tube, disc, byLod, hash1 } from './hd.js';
import { rand, mul3, mix3, lerp, blade, TAU } from './util.js';

const PAD = [0.2, 0.42, 0.14], PAD_LIGHT = [0.36, 0.6, 0.2], PAD_RIM = [0.42, 0.28, 0.16];
const WOOD = [0.62, 0.58, 0.52], WOOD_DARK = [0.38, 0.34, 0.3];

export const RIVER = {
  /** Lily pads floating in slack water: round leaves with a notch, a few flowers. size = the cluster's width. */
  lily_pads(m, rng, lod, size, opts = {}) {
    const n = byLod(lod, 9, 7, 5), segs = byLod(lod, 14, 10, 7);
    const pads = [];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.4, r = size * rand(rng, 0.09, 0.17);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (pads.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] + r) * 0.75)) continue;   // pads touch, never stack
      pads.push([x, z, r]);
      const notch = rng() * TAU, y = 0.008 + i * 0.0015, shade = rand(rng, 0.85, 1.15);
      // a fan of triangles round the middle, leaving out a wedge (the notch), lighter towards the middle (a dish)
      for (let k = 0; k < segs; k++) {
        const a0 = notch + 0.35 + (k / segs) * (TAU - 0.5), a1 = notch + 0.35 + ((k + 1) / segs) * (TAU - 0.5);
        const rr0 = r * (0.95 + 0.08 * hash1(k * 3.1 + i)), rr1 = r * (0.95 + 0.08 * hash1((k + 1) * 3.1 + i));
        const c0 = [x, y + 0.004, z], p0 = [x + Math.cos(a0) * rr0, y, z + Math.sin(a0) * rr0], p1 = [x + Math.cos(a1) * rr1, y, z + Math.sin(a1) * rr1];
        const cc = mul3(PAD_LIGHT, shade), ce = mul3(k % 2 ? PAD : mix3(PAD, PAD_RIM, 0.25), shade);
        m.tri(c0, p1, p0, [cc, ce, ce]);
      }
      // a flower on some pads: a cup of pointed petals round a gold heart
      if (lod < 2 && rng() < (opts.flowers ?? 0.35)) {
        const pc = rng() < 0.5 ? [0.98, 0.96, 0.92] : [0.96, 0.62, 0.74], fx = x + r * 0.2, fz = z - r * 0.1, petals = 8;
        for (let p = 0; p < petals; p++) {
          const pa = (p / petals) * TAU, pw = 0.035, len = r * 0.55, up = 0.07;
          const b0 = [fx + Math.cos(pa - 0.3) * pw, y + 0.01, fz + Math.sin(pa - 0.3) * pw], b1 = [fx + Math.cos(pa + 0.3) * pw, y + 0.01, fz + Math.sin(pa + 0.3) * pw];
          const tip = [fx + Math.cos(pa) * len, y + up, fz + Math.sin(pa) * len];
          m.tri(b0, b1, tip, [mul3(pc, 0.8), mul3(pc, 0.8), pc]); m.tri(b0, tip, b1, [mul3(pc, 0.8), pc, mul3(pc, 0.8)]);
        }
        lathe(m, [[0, y + 0.01], [0.03, y + 0.015], [0.02, y + 0.05], [0, y + 0.055]], 6, [0.98, 0.78, 0.2], { at: [fx, 0, fz] });
      }
    }
    return {};
  },

  /** A bleached log the river left on the bank: a crooked trunk, a root plate at one end, stubs of branches. size = length. */
  driftwood(m, rng, lod, size) {
    const dir = rng() * TAU, cx = Math.cos(dir), cz = Math.sin(dir), r0 = size * rand(rng, 0.05, 0.065);
    const segs = byLod(lod, 10, 7, 4), sides = byLod(lod, 9, 7, 5), bend = rand(rng, -0.12, 0.12) * size;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs - 0.5, s = t * size, side = bend * (1 - 4 * t * t);
      pts.push([cx * s - cz * side, r0 * 0.7, cz * s + cx * side]);
    }
    const colOf = (i, k) => mul3(mix3(WOOD, WOOD_DARK, k % 3 === 0 ? 0.55 : 0.1), 0.85 + 0.25 * hash1(i * 2.3 + k * 0.7) - (k > sides * 0.6 ? 0.12 : 0));
    tube(m, pts, t => r0 * (1.15 - 0.45 * t), sides, colOf, { caps: true, capColor: [0.7, 0.6, 0.48] });
    // the root plate at the thick end: a few short twisted roots splaying out
    const [rx, ry, rz] = pts[0];
    for (let i = 0; i < byLod(lod, 6, 4, 3); i++) {
      const a = dir + Math.PI + rand(rng, -1.3, 1.3), up = rand(rng, -0.4, 0.9), L = size * rand(rng, 0.08, 0.16);
      const end = [rx + Math.cos(a) * L, Math.max(0.03, ry + up * L * 0.6), rz + Math.sin(a) * L];
      tube(m, [[rx, ry, rz], [lerp(rx, end[0], 0.5), lerp(ry, end[1], 0.5) + 0.03, lerp(rz, end[2], 0.5)], end], t => r0 * 0.4 * (1 - t * 0.8), byLod(lod, 5, 4, 3), WOOD_DARK, { caps: true, capColor: WOOD });
    }
    // broken branch stubs
    for (let i = 0; i < byLod(lod, 4, 3, 2); i++) {
      const t = rand(rng, 0.2, 0.85), p = pts[Math.round(t * segs)], side = rng() < 0.5 ? -1 : 1, L = size * rand(rng, 0.06, 0.14);
      const end = [p[0] - cz * side * L * 0.8 + cx * L * 0.4, p[1] + L * rand(rng, 0.2, 0.7), p[2] + cx * side * L * 0.8 + cz * L * 0.4];
      tube(m, [p, end], tt => r0 * 0.45 * (1 - tt * 0.6), byLod(lod, 5, 4, 3), WOOD, { caps: true, capColor: [0.75, 0.66, 0.52] });
    }
    return {};
  },

  /** Cattails: a stand of tall flat leaves and many brown velvet heads on stalks (the reeds' cousin). size = height. */
  cattails(m, rng, lod, size) {
    const green = [0.28, 0.42, 0.18], tip = [0.55, 0.62, 0.3];
    for (let i = 0; i < byLod(lod, 12, 8, 5); i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.14, h = size * rand(rng, 0.7, 1.05);
      blade(m, rng, [Math.cos(a) * d, -0.05, Math.sin(a) * d], h, 0.06, a + rand(rng, -0.5, 0.5), h * rand(rng, 0.1, 0.28), green, tip, { segs: 3 });
    }
    for (let i = 0; i < byLod(lod, 9, 6, 4); i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, h = size * rand(rng, 0.8, 1.05), ph = rng();
      blade(m, rng, [x, -0.05, z], h, 0.02, a, 0.03, [0.3, 0.38, 0.18], [0.42, 0.48, 0.24], { segs: 2 });
      const len = size * rand(rng, 0.11, 0.15), r = 0.035;
      lathe(m, [[0, 0], [r, 0.012], [r * 1.08, len * 0.5], [r, len], [0, len + 0.025]], byLod(lod, 7, 5, 4), j => (j === 1 ? [0.3, 0.17, 0.08] : [0.38, 0.22, 0.11]), { at: [x + Math.cos(a) * 0.03, h * 0.72, z + Math.sin(a) * 0.03], wind: [0.75, ph] });
      // the thin spike above the head
      blade(m, rng, [x + Math.cos(a) * 0.03, h * 0.72 + len, z + Math.sin(a) * 0.03], size * 0.08, 0.008, a, 0.005, [0.5, 0.45, 0.3], [0.6, 0.55, 0.35], { segs: 1, sway: 0.8 });
    }
    return {};
  },
};
