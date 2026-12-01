// Biome Kit — remains and ruins that highdef-3d's kit does not already have (it has ruined pillars, walls and arches,
// dolmens, rune stones, cairns and a bone scatter — index.js uses those as they are): a great beast's skull, the
// ribcage of something huge, a fallen column, gravestones and a scatter of sea shells. Albedo colours, stone-standing.
import { placeRock, lathe, tube, box, byLod, hash1, mat, xf, makeNoise } from './hd.js';
import { rand, mul3, mix3, lerp, pickOf, prism, COL, TAU } from './util.js';

export const REMAINS = {
  /** The skull of a great horned beast lying in the dust: cranium, snout with teeth, dark eye holes, curling horns.
   *  size = its length (1.2-3 m). Lies along +x. */
  beast_skull(m, rng, lod, size) {
    const bone = mul3(COL.bone, rand(rng, 0.9, 1.05)), from = m.triCount;
    const cr = placeRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: size * 0.55, amp: 0.08, freq: 1.4, sx: 1.15, sy: 0.85, sz: 0.95, cut: 0.22, sink: 0.22, base: bone, tintVar: 0.05, crevice: 0.4, at: [-size * 0.12, 0, 0], rot: [0, 0, 0] });
    placeRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: size * 0.42, amp: 0.07, freq: 1.6, sx: 1.6, sy: 0.55, sz: 0.62, taper: 0.2, cut: 0.25, sink: 0.25, base: bone, tintVar: 0.05, at: [size * 0.24, 0, 0], rot: [0, 0, -0.08] });
    // eye holes and the nose: dark where a socket sits (front-upper sides of the cranium, the snout's tip)
    const eyeX = size * 0.06, eyeY = cr.height * 0.6, eyeZ = size * 0.15, er = size * 0.1;
    m.paint(from, (x, y, z, c) => {
      const eye = Math.hypot(x - eyeX, y - eyeY, Math.abs(z) - eyeZ) < er, nose = Math.hypot(x - size * 0.47, y - cr.height * 0.3, z) < er * 0.7;
      return eye || nose ? [0.08, 0.06, 0.05] : mix3(c, mul3(COL.boneDark, 1), y < cr.height * 0.18 ? 0.6 : 0);
    });
    // teeth along the snout's lower edge
    if (lod < 2) for (let s = -1; s <= 1; s += 2) for (let i = 0; i < byLod(lod, 5, 3, 0); i++) {
      lathe(m, [[0, 0], [size * 0.018, 0], [0, -size * 0.06]], 4, COL.tooth, { at: [size * (0.12 + i * 0.07), cr.height * 0.18, s * size * 0.11], rot: [s * 0.2, 0, 0] });
    }
    // horns: from the top sides of the cranium, sweeping back and curling up
    const hornLen = size * rand(rng, 0.45, 0.7), sides = byLod(lod, 7, 5, 4);
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([-size * 0.2 - t * hornLen * 0.25 + t * t * hornLen * 0.15, cr.height * 0.72 + t * t * hornLen * 0.55, s * (size * 0.12 + Math.sin(t * 1.9) * hornLen * 0.6)]); }
      tube(m, pts, t => size * 0.07 * (1 - t * 0.85), sides, (i) => mix3(COL.horn, mul3(COL.horn, 1.5), i / 6), { caps: true, capColor: COL.horn });
    }
    return {};
  },

  /** The ribcage of something enormous: a sunken spine with ribs arching over it into the ground. size = length. */
  ribcage(m, rng, lod, size) {
    const bone = COL.bone, n = byLod(lod, 7, 5, 4), sides = byLod(lod, 7, 5, 4), noise = makeNoise(rng);
    const sp = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; sp.push([lerp(-size / 2, size / 2, t), size * 0.012 + Math.sin(t * Math.PI) * size * 0.035, Math.sin(t * 3) * size * 0.03]); }
    tube(m, sp, t => size * 0.035 * (1 + 0.25 * Math.sin(t * 60)), sides, (i, k) => mul3(bone, 0.8 + 0.2 * hash1(i * 3 + k)), { caps: true, capColor: COL.boneDark });
    const H = size * rand(rng, 0.32, 0.42), W = size * 0.32;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = lerp(-size * 0.38, size * 0.32, t), scale = Math.sin(lerp(0.4, 2.8, t)) * 0.9 + 0.1;
      for (const s of [-1, 1]) {
        if (rng() < 0.18) continue;                  // a missing rib
        const broken = rng() < 0.25 ? rand(rng, 0.45, 0.75) : 1, pts = [];
        for (let k = 0; k <= 8; k++) {
          const u = (k / 8) * broken, ang = u * Math.PI * 0.95;
          pts.push([x + u * size * 0.04 + noise.noise(x, u * 3, s) * size * 0.01, size * 0.04 + Math.sin(ang) * H * scale - (u > 0.85 ? (u - 0.85) * H : 0), s * (1 - Math.cos(ang)) * W * scale * 0.55]);
        }
        tube(m, pts, u => size * 0.022 * (1 - u * 0.45), byLod(lod, 6, 4, 3), (k) => mul3(bone, 0.82 + 0.15 * hash1(k + i * 5 + s)), { caps: true, capColor: COL.boneDark });
      }
    }
    return {};
  },

  /** A fallen column: fluted drums lying where they fell beside the broken stump still standing on its plinth. */
  broken_column(m, rng, lod, size) {
    const r = size * 0.11, flutes = byLod(lod, 16, 12, 8), rad = flutes * 2, stone = mul3(COL.stoneLight, rand(rng, 0.92, 1.05));
    const fluted = (j, k) => (k % 2 ? stone : mul3(stone, 0.8));
    const jitterOf = prof => (j, k) => [k % 2 ? 0 : -prof[j][0] * 0.07, 0];
    box(m, [r * 3, r * 0.7, r * 3], mul3(stone, 0.9), { at: [0, r * 0.2, 0], chamfer: r * 0.08, rot: [0, rng() * 0.5, 0] });
    const stumpH = size * rand(rng, 0.18, 0.32);
    const sp = [[0, r * 0.5], [r, r * 0.5], [r, stumpH * 0.8], [r * 0.85, stumpH], [r * 0.3, stumpH * 0.92], [0, stumpH * 0.95]];
    lathe(m, sp, rad, fluted, { jitter: jitterOf(sp) });
    const dir = rng() * TAU, c = Math.cos(dir), s = Math.sin(dir);
    let along = r * 2.2;
    for (let i = 0; i < 3; i++) {   // every drum at every level (the outline is the collider)
      const L = size * rand(rng, 0.18, 0.28);
      const dp = [[0, 0], [r, 0], [r, L], [0, L]];
      lathe(m, dp, rad, fluted, { jitter: jitterOf(dp), matrix: mat({ at: [c * along, r * 0.82, s * along], rot: [0, -dir, 0] }).multiply(mat({ rot: [0, 0, -Math.PI / 2 + rand(rng, -0.08, 0.08)] })) });
      along += L + r * rand(rng, 0.2, 0.9);
    }
    m.paint(0, (x, y, z, col) => (y < r * 0.35 ? mix3(col, COL.dirt, 0.55) : null));
    return {};
  },

  /** A gravestone: a rounded, pointed or cross-topped stone leaning a little, lichen on its shoulders, a low mound. */
  gravestone(m, rng, lod, size) {
    const w = size * rand(rng, 0.45, 0.6), d = size * 0.12, stone = mul3(COL.stoneGrey, rand(rng, 0.9, 1.15)), style = pickOf(rng, ['round', 'round', 'point', 'cross']);
    const out = [];
    if (style === 'cross') {
      const t = w * 0.28;
      out.push([-t / 2, -0.15 * size], [t / 2, -0.15 * size], [t / 2, size * 0.62], [w / 2, size * 0.62], [w / 2, size * 0.62 + t], [t / 2, size * 0.62 + t], [t / 2, size], [-t / 2, size], [-t / 2, size * 0.62 + t], [-w / 2, size * 0.62 + t], [-w / 2, size * 0.62], [-t / 2, size * 0.62]);
    } else {
      out.push([-w / 2, -0.15 * size], [w / 2, -0.15 * size], [w / 2, size - w / 2]);
      const k = byLod(lod, 8, 6, 3);
      for (let i = 1; i < k; i++) { const a = (i / k) * Math.PI; out.push(style === 'point' ? [w / 2 * Math.cos(a) * (1 - Math.sin(a) * 0.3), size - w / 2 + Math.sin(a) * w * 0.55] : [w / 2 * Math.cos(a), size - w / 2 + Math.sin(a) * w / 2]); }
      out.push([-w / 2, size - w / 2]);
    }
    const lean = rand(rng, -0.14, 0.14), M = mat({ at: [0, 0, 0], rot: [lean, 0, rand(rng, -0.08, 0.08)] });
    const from = m.triCount;
    prism(m, out, d, (face) => (face === 'side' ? mul3(stone, 0.85) : stone), M, xf);
    m.paint(from, (x, y, z, c) => (y > size * 0.7 && hash1(Math.floor(x * 20) + Math.floor(y * 20) * 3.1) > 0.55 ? mix3(c, [0.55, 0.6, 0.4], 0.6) : y < size * 0.12 ? mul3(c, 0.7) : null));
    placeRock(m, rng, { detail: lod < 2 ? 1 : 0, size: size * 0.7, amp: 0.06, sx: 1, sy: 0.18, sz: 1.6, cut: 0.4, sink: 0.4, base: [0.36, 0.3, 0.22], at: [0, 0, size * 0.55] });
    return {};
  },

  /** Sea shells and a crab-claw or two, washed up on the sand. A ground detail (flat, walk-over). */
  shells(m, rng, lod, size) {
    const n = byLod(lod, 14, 8, 4), pal = [[0.95, 0.9, 0.82], [0.92, 0.75, 0.62], [0.85, 0.82, 0.88], [0.98, 0.86, 0.7]];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.45, x = Math.cos(a) * d, z = Math.sin(a) * d, c = pickOf(rng, pal), s = size * rand(rng, 0.04, 0.08);
      if (rng() < 0.5) {   // a clam half, ribbed
        lathe(m, [[0, 0], [s, s * 0.05], [s * 0.7, s * 0.4], [0, s * 0.5]], byLod(lod, 10, 7, 5), (j, k) => mul3(c, k % 2 ? 1 : 0.8), { at: [x, -s * 0.15, z], rot: [0, rng() * TAU, 0], scale: [1, 1, 0.8] });
      } else {             // a spiral shell lying on its side
        lathe(m, [[0, 0], [s * 0.55, s * 0.2], [s * 0.4, s * 0.9], [s * 0.18, s * 1.4], [0, s * 1.7]], byLod(lod, 8, 6, 4), (j) => mul3(c, j % 2 ? 1 : 0.78), { at: [x, s * 0.25, z], rot: [Math.PI / 2 - 0.2, rng() * TAU, 0] });
      }
    }
    return {};
  },
};
