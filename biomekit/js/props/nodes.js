// Biome Kit — resource NODES (H12, asked for by Farhaul: docs/haulroad.md §7.4): big modelled outcrops a game mines by
// hand or builds a miner on, readable at a glance and sized for a person (a 1.8 m settler beside them on the page).
// Purity reads by size and by how much ore shows: impure is small and cracked with thin veins, normal a solid outcrop,
// pure a big one with wide bright veins and loose ore lumps at its foot. Each purity is its own kind (props.json `opts`).
//
//   ore_node      iron: dark weathered stone with rust-red veins and ore nuggets
//   quarry_node   stone: a pale quarry face — cut benches, flat faces and squared blocks at its foot
//   seep_node     oil seep / spring: a pool in a ring of stained stones (`fluid`: oil = a dark violet-black sheen with a
//                 slow bubble the game animates; water = clear blue over pale sand)
//   lumite_node   Lumite: tall glowing mint-teal crystals out of a violet-grey base (Dungeon Kit's glow paint idea, daylight:
//                 dark-rooted crystals, bright toward the tips, the tips over 1 so the glowing material lights them)
// Colours stay colours (painter's rule): the oil is a deep violet, never black.
import { chunkyRock } from './chunky.js';
import { crystal } from './rocks.js';
import { placeRock, lathe, box, disc, makeNoise, byLod } from './hd.js';
import { rand, mix3, mul3, clamp, TAU } from './util.js';

/** The pool's surface over the ground at the node's middle (m): the game lays its bubble here. */
export const POOL_Y = 0.45;
const RUST = [0.66, 0.26, 0.12], RUST_HI = [1.0, 0.5, 0.22], ORE = [0.78, 0.46, 0.3];

/** A rusty vein painter: bands of noise across the rock; `amt` 0..1 how much of it is vein, `bright` how bright. */
function veins(noise, amt, bright) {
  return (x, y, z, nx, ny, nz, c) => {
    const n = noise.fbm(x * 1.3 + y * 0.6, y * 2.4, z * 1.3 - y * 0.4, 3);
    const w = 0.025 + 0.06 * amt;
    if (Math.abs(n) < w) { const t = 1 - Math.abs(n) / w; return mix3(mul3(c, 0.7), mix3(RUST, RUST_HI, bright * t), 0.55 + 0.45 * t); }
    if (Math.abs(n) < w * 1.8) return mix3(c, [c[0] * 1.05, c[1] * 0.82, c[2] * 0.7], 0.6);   // rust staining beside a vein
    return mul3(c, 0.88);
  };
}

/** Loose ore lumps at the foot. */
function nuggets(m, rng, lod, n, R, s) {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, d = R * rand(rng, 0.85, 1.15);
    placeRock(m, rng, { detail: byLod(lod, 1, 1, 0), size: s * rand(rng, 0.7, 1.3), amp: 0.12, freq: 1.8, octaves: 2, sy: 0.7, cut: 0.2, sink: 0.3, base: ORE, tintVar: 0.12, crevice: 0.6,
      at: [Math.cos(a) * d, 0, Math.sin(a) * d] });
  }
}

export const NODES = {
  /** Iron outcrop. opts.purity 0 impure · 1 normal · 2 pure. */
  ore_node(m, rng, lod, size, o = {}) {
    const pur = o.purity ?? 1, noise = makeNoise(rng);
    const paint = veins(noise, [0.25, 0.6, 1][pur], [0.35, 0.65, 1][pur]);
    const base = [0.74, 0.68, 0.63];
    const main = chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size: size * (pur === 2 ? 0.62 : 0.78), cuts: 7, depth: 0.24, ledges: pur ? 1 : 0, sx: rand(rng, 1.0, 1.3), sy: [0.55, 0.72, 0.85][pur], sz: rand(rng, 0.85, 1.05),
      crack: pur === 0 ? { width: 0.16, depth: 0.32 } : undefined, crackLines: pur === 0 ? 1 : 0.5, base, lichen: 0.15, sink: 0.16, paint });
    // the rest of the outcrop: pieces leaning on the main block (pure: two big ones; impure: broken chips)
    const extra = [1, 2, 3][pur];
    for (let i = 0; i < extra; i++) {
      const a = (i / extra) * TAU + rng() * 1.2, d = main.radius * rand(rng, 0.7, 0.95), s = size * (pur === 0 ? rand(rng, 0.16, 0.24) : rand(rng, 0.3, 0.42));
      chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: s, cuts: 6, depth: 0.22, sx: rand(rng, 0.9, 1.3), sy: rand(rng, 0.6, 0.95), sz: rand(rng, 0.8, 1.1), base, lichen: 0.15, sink: 0.25, paint,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [rand(rng, -0.2, 0.2), rng() * TAU, rand(rng, -0.2, 0.2)] });
    }
    nuggets(m, rng, lod, [2, 4, 7][pur], main.radius * 1.05, size * [0.06, 0.08, 0.1][pur]);
    return {};
  },

  /** Stone quarry face. opts.purity 1 normal · 2 pure (bigger, more cut blocks). */
  quarry_node(m, rng, lod, size, o = {}) {
    const pur = o.purity ?? 1, base = [0.9, 0.87, 0.8];
    const main = chunkyRock(m, rng, { detail: byLod(lod, 4, 3, 1), size: size * 0.74, cuts: 6, depth: 0.3, ledges: 2, sx: 1.3, sy: pur === 2 ? 1.0 : 0.88, sz: 0.85, strata: 5, strataAmp: 0.06, crackLines: 0.4, lichen: 0.25, base, sink: 0.12,
      paint: (x, y, z, nx, ny, nz, c) => (ny > 0.8 ? mul3(c, 1.06) : Math.abs(ny) < 0.25 ? mul3(c, 1.1) : c) });
    // squared blocks cut from the face, stacked at its foot (every level: they are part of the outline)
    const blocks = pur === 2 ? 6 : 4, side = rng() * TAU;
    for (let i = 0; i < blocks; i++) {
      const a = side + rand(rng, -0.9, 0.9), d = main.radius * rand(rng, 0.95, 1.25);
      const w = size * rand(rng, 0.12, 0.17), h = w * rand(rng, 0.55, 0.8), stack = i >= blocks - 2 && i % 2 ? h : 0;
      const k = rand(rng, 0.92, 1.06);
      box(m, [w * 1.4, h, w], mul3(base, 1.08 * k), { at: [Math.cos(a) * d, h / 2 - 0.05 + stack, Math.sin(a) * d], rot: [0, a + rand(rng, -0.4, 0.4), 0], chamfer: 0.04,
        colorOf: (axis) => mul3(base, (axis === 1 ? 1.12 : 0.98) * k) });
    }
    return {};
  },

  /** A pool in a ring of stones. opts.fluid 'oil' | 'water', opts.purity 0 · 1 · 2 (bigger pool, more stones). The pool's
   *  surface is a disc at y 0.05 rising to a low rim (+0.25 m) and a skirt that sinks into the ground, so it sits on a
   *  gentle slope without a gap. Its bubble (oil) is the game's to animate. */
  seep_node(m, rng, lod, size, o = {}) {
    const oil = o.fluid !== 'water', pur = o.purity ?? 1, R = size / 2;
    const pool = oil ? [0.13, 0.1, 0.17] : [0.2, 0.46, 0.58], deep = oil ? [0.09, 0.075, 0.13] : [0.1, 0.27, 0.42];
    const earth = oil ? [0.3, 0.24, 0.22] : [0.78, 0.72, 0.56], sheen = oil ? [0.3, 0.22, 0.42] : [0.55, 0.8, 0.86];
    disc(m, rng, R, byLod(lod, 7, 5, 3), byLod(lod, 28, 20, 12), (x, z, t, ang) => {
      // the pool lies in a low mound of its own stained earth (it stands over the grass: you see it from the road)
      const y = t < 0.55 ? POOL_Y - 0.03 * (1 - t / 0.55) : t < 0.66 ? POOL_Y + 0.14 * ((t - 0.55) / 0.11) : POOL_Y + 0.14 - (POOL_Y + 0.32) * Math.pow((t - 0.66) / 0.34, 1.4);
      let c;
      if (t < 0.55) { c = mix3(deep, pool, t / 0.55); const s = Math.sin(ang * 3 + t * 9); if (s > 0.85) c = mix3(c, sheen, 0.5); }
      else c = mix3(oil ? [0.18, 0.14, 0.18] : [0.42, 0.5, 0.42], earth, clamp((t - 0.55) / 0.3, 0, 1));
      return { y, color: c };
    }, { rimNoise: 0.12 });
    // stained stones round the rim
    const n = [5, 7, 10][pur];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rng() * 0.5, d = R * rand(rng, 0.56, 0.72), s = size * rand(rng, 0.09, 0.16);
      placeRock(m, rng, { detail: byLod(lod, 2, 1, 0), size: s, amp: 0.14, freq: 1.6, octaves: 2, sy: rand(rng, 0.45, 0.7), cut: 0.18, sink: 0.3, base: oil ? [0.42, 0.38, 0.4] : [0.86, 0.84, 0.78], tintVar: 0.1, crevice: 0.5,
        at: [Math.cos(a) * d, POOL_Y, Math.sin(a) * d],
        paint: oil ? (x, y, z, nx, ny, nz, c) => (y < 0.25 ? mul3(c, 0.55) : c) : undefined });
    }
    if (oil) {
      // tar domes where it wells up (pure: a little mound vent in the middle)
      for (let i = 0; i < 2 + pur; i++) {
        const a = rng() * TAU, d = R * rand(rng, 0, 0.35), r = R * rand(rng, 0.05, 0.09);
        lathe(m, [[0, 0], [r, 0], [r * 0.8, r * 0.45], [r * 0.4, r * 0.7], [0, r * 0.75]], 8, (j) => mix3(pool, sheen, j / 4 * 0.6), { at: [Math.cos(a) * d, POOL_Y - 0.02, Math.sin(a) * d] });
      }
    } else {
      // reeds of pale grass round a spring
      for (let i = 0; i < byLod(lod, 6, 4, 2); i++) {
        const a = rng() * TAU, d = R * rand(rng, 0.5, 0.6);
        lathe(m, [[0, 0], [0.05, 0], [0.01, rand(rng, 0.5, 0.9)], [0, 0.95]], 4, [0.45, 0.62, 0.3], { at: [Math.cos(a) * d, POOL_Y, Math.sin(a) * d] });
      }
    }
    return {};
  },

  /** Lumite cluster. opts.purity 1 normal · 2 pure (taller, more crystals). The glowing material lights the tips. */
  lumite_node(m, rng, lod, size, o = {}) {
    const pur = o.purity ?? 1;
    const base = chunkyRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: size * 0.8, cuts: 6, sx: 1.2, sy: 0.45, sz: 1.0, cut: 0.2, sink: 0.25, base: [0.56, 0.5, 0.62], lichen: 0.2 });
    const hue = [0.42, 1.0, 0.86];
    const n = pur === 2 ? 11 : 7, tall = size * (pur === 2 ? 1.05 : 0.95);
    for (let i = 0; i < n; i++) {
      const main = i === 0, a = rng() * TAU, d = main ? 0 : rand(rng, 0.15, 0.55) * base.radius;
      const h = tall * (main ? 1 : rand(rng, 0.3, 0.7)), r = h * (main ? 0.14 : rand(rng, 0.11, 0.17));
      const tilt = main ? rand(rng, -0.05, 0.05) : 0.2 + 0.55 * d / base.radius;
      crystal(m, [Math.cos(a) * d, base.height * 0.3, Math.sin(a) * d], [Math.sin(a) * tilt, rng() * Math.PI, -Math.cos(a) * tilt], h, r, hue, lod < 2);
    }
    // shards scattered round the foot
    for (let i = 0; i < 3 + pur * 2; i++) {
      const a = rng() * TAU, d = base.radius * rand(rng, 1.0, 1.3), h = size * rand(rng, 0.08, 0.16);
      crystal(m, [Math.cos(a) * d, -0.05, Math.sin(a) * d], [rand(rng, -0.5, 0.5), rng() * Math.PI, rand(rng, -0.5, 0.5)], h, h * 0.18, mul3(hue, 0.9), false);
    }
    return { emissive: true };
  },
};

