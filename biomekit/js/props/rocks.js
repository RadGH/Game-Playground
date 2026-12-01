// Biome Kit — the NEW rock kinds (highdef-3d's twelve rocks and its cliff pieces are used as they are; see index.js).
// Every builder: (m, rng, lod, size) → info. `m` is highdef-3d's MeshBuilder; the geometry stands on y = 0 with its base
// sunk a little below it (a rock grows out of the ground, it is never set on top of it). `size` is the width across,
// or the height for tall kinds (props.json says which). lod 0 / 1 / 2 = High / Medium / Low.
import { placeRock, lathe, tube, makeNoise, byLod, hash1, buildCliff } from './hd.js';
import { rand, mul3, mix3, lerp, clamp, COL, TAU } from './util.js';

/** Paint vertices added since triangle `from` by height share (0 at the ground, 1 at the top). */
function paintBy(m, from, height, fn) {
  m.paint(from, (x, y, z, c) => fn(clamp(y / Math.max(0.01, height), 0, 1), x, y, z, c));
}

export const ROCKS = {
  /** Hexagonal basalt columns packed tight, tallest in the middle, a few broken drums at the foot. */
  basalt_columns(m, rng, lod, size) {
    const rc = size * 0.12, cols = [], R = size / 2;
    for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
      const x = rc * 1.74 * (q + r / 2), z = rc * 1.5 * r;
      if (Math.hypot(x, z) < R - rc * 0.6 && rng() < 0.92) cols.push([x, z]);
    }
    const max = 40;   // every level keeps every column (the outline is the collider); Low only drops the bevel
    cols.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); cols.length = Math.min(cols.length, max);
    let top = 0;
    for (const [x, z] of cols) {
      const d = Math.hypot(x, z) / R;
      const h = size * (0.35 + 0.9 * (1 - d) * (1 - d)) * rand(rng, 0.65, 1.1) + (rng() < 0.12 ? size * 0.3 : 0);
      const k = rand(rng, 0.82, 1.08), tilt = rand(rng, -0.04, 0.04);
      const capCol = mul3([1.12, 1.1, 1.08], k), side = mul3([0.9, 0.9, 0.92], k);
      lathe(m, lod === 2 ? [[0, -0.3], [rc * 0.98, -0.3], [rc * 0.97, h], [0, h + rc * 0.08]] : [[0, -0.3], [rc * 0.98, -0.3], [rc * 0.97, h], [rc * 0.82, h + rc * 0.1], [0, h + rc * 0.14]], 6,
        (j, s) => (j >= 2 ? capCol : mul3(side, 0.9 + 0.2 * hash1(s * 3.7 + x * 11))), { at: [x, 0, z], rot: [tilt, Math.PI / 6, -tilt] });
      top = Math.max(top, h);
    }
    for (let i = 0; i < 3; i++) {   // broken drums lying round the foot (every level: they are part of the outline)
      const a = rng() * TAU, d = R * rand(rng, 0.85, 1.1), L = rc * rand(rng, 1.5, 3);
      lathe(m, [[0, 0], [rc * 0.9, 0], [rc * 0.9, L], [0, L]], 6, mul3([0.85, 0.85, 0.88], rand(rng, 0.85, 1.05)),
        { at: [Math.cos(a) * d, rc * 0.55, Math.sin(a) * d], rot: [Math.PI / 2, a, rand(rng, -0.3, 0.3)] });
    }
    return { height: top };
  },

  /** A black, pitted lava rock with glowing cracks (glow material: the cracks light up). */
  lava_rock(m, rng, lod, size) {
    const noise = makeNoise(rng);
    const r = placeRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, amp: 0.26, freq: 1.7, sx: rand(rng, 0.9, 1.3), sy: rand(rng, 0.5, 0.8), sz: rand(rng, 0.85, 1.1), taper: 0.15, cut: 0.18, base: [0.2, 0.18, 0.18], tintVar: 0.1, crevice: 1,
      paint: (x, y, z, nx, ny, nz, c) => {
        const n = noise.fbm(x * 2.4, y * 2.4, z * 2.4, 3);
        if (Math.abs(n) < 0.055 && ny < 0.8) return mix3(COL.ember, [1.4, 0.3, 0.06], hash1(x * 9 + z * 5));
        return mul3(c, 0.75 + 0.35 * (n * 0.5 + 0.5) + (ny > 0.6 ? 0.12 : 0));
      } });
    return { height: r.height, emissive: true };
  },

  /** A chunk of glacier ice: big flat facets, bluer and darker toward the ground. */
  ice_chunk(m, rng, lod, size) {
    const from = m.triCount;
    const r = placeRock(m, rng, { detail: byLod(lod, 3, 2, 1), size, amp: 0.3, freq: 1.1, octaves: 2, sx: rand(rng, 0.9, 1.4), sy: rand(rng, 0.6, 1.0), sz: rand(rng, 0.8, 1.1), skew: rand(rng, -0.2, 0.2), taper: 0.2, cut: 0.12, crevice: 0.3, tintVar: 0.06 });
    paintBy(m, from, r.height, (t, x, y, z, c) => mix3(mul3(c, 0.72), mul3(c, 1.08), Math.sqrt(t)));
    return { height: r.height };
  },

  /** Ice spikes: a few tall shards leaning out from one root. */
  ice_spike(m, rng, lod, size) {
    const n = 5 + Math.floor(rng() * 3); let top = 0;   // every level keeps every spike (the outline is the collider)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rng() * 0.8, d = i === 0 ? 0 : size * rand(rng, 0.08, 0.2), h = size * (i === 0 ? 1 : rand(rng, 0.35, 0.75)), lean = i === 0 ? rand(rng, -0.08, 0.08) : rand(rng, 0.2, 0.45);
      const from = m.triCount;
      const r = placeRock(m, rng, { detail: byLod(lod, 2, 1, 0), size: h, tall: true, amp: 0.14, freq: 1.6, octaves: 2, sx: 0.32, sy: 2.2, sz: 0.28, taper: 0.85, cut: 0.06, sink: 0.12,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [Math.sin(a) * lean, rng() * TAU, -Math.cos(a) * lean] });
      paintBy(m, from, h, (t, x, y, z, c) => mix3(mul3(c, 0.78), mul3(c, 1.12), t));
      top = Math.max(top, r.height);
    }
    return { height: top };
  },

  /** A great crystal formation (fantasy): one tall six-sided crystal and its brood, growing out of a grey rock base. */
  giant_crystal(m, rng, lod, size) {
    const base = placeRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: size * 0.55, amp: 0.2, freq: 1.8, sx: 1.25, sy: 0.55, sz: 1.0, cut: 0.2, sink: 0.25, base: [0.42, 0.42, 0.46] });
    const n = byLod(lod, 9, 6, 3), sides = 6;
    let top = base.height;
    for (let i = 0; i < n; i++) {
      const main = i === 0, a = rng() * TAU, d = main ? 0 : rand(rng, 0.15, 0.5) * base.radius;
      const h = size * (main ? 1 : rand(rng, 0.25, 0.6)), r = h * (main ? 0.13 : rand(rng, 0.11, 0.17));
      const tilt = main ? rand(rng, -0.06, 0.06) : 0.25 + 0.5 * d / base.radius, f = rng();
      lathe(m, [[0, -h * 0.1], [r, -h * 0.05], [r * 1.02, h * 0.74], [r * 0.45, h * 0.92], [0, h]], sides,
        (j, k) => { const lit = 0.85 + 0.3 * hash1(k * 3.1 + f * 7) + (j >= 2 ? 0.18 : 0); return mul3([0.95, 1.12, 1.25], lit); },
        { at: [Math.cos(a) * d, base.height * 0.35, Math.sin(a) * d], rot: [Math.sin(a) * tilt, rng() * Math.PI, -Math.cos(a) * tilt] });
      top = Math.max(top, base.height * 0.35 + h);
    }
    return { height: top, emissive: true };
  },

  /** River stones: a bed of rounded, flattish pebbles, warm and cool greys, thickest in the middle. */
  river_stones(m, rng, lod, size) {
    const n = byLod(lod, 46, 24, 10), R = size / 2;
    const tints = [[1, 1, 1], [1.1, 1.0, 0.88], [0.86, 0.9, 0.98], [0.75, 0.74, 0.72], [1.15, 1.12, 1.05]];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * R * 0.92, s = size * rand(rng, 0.05, 0.14) * (1.25 - d / R * 0.6);
      placeRock(m, rng, { detail: byLod(lod, 1, 1, 0), size: s, amp: 0.07, freq: 1.6, octaves: 2, sx: rand(rng, 1, 1.5), sy: rand(rng, 0.32, 0.5), sz: rand(rng, 0.8, 1.1), cut: 0.2, sink: 0.35, base: tints[Math.floor(rng() * tints.length)], tintVar: 0.1, crevice: 0.2,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [rand(rng, -0.08, 0.08), rng() * TAU, rand(rng, -0.08, 0.08)] });
    }
    return {};
  },

  /** Scree: sharp, broken stones fallen from a slope — angular, few faces, all sizes. */
  scree_patch(m, rng, lod, size) {
    const n = byLod(lod, 34, 18, 8), R = size / 2;
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * R * 0.95, s = size * (rng() < 0.15 ? rand(rng, 0.12, 0.2) : rand(rng, 0.04, 0.1));
      placeRock(m, rng, { detail: 0, size: s, amp: 0.35, freq: 1.3, octaves: 2, sx: rand(rng, 0.8, 1.4), sy: rand(rng, 0.45, 0.8), sz: rand(rng, 0.7, 1.1), skew: rand(rng, -0.3, 0.3), cut: 0.15, sink: 0.3, tintVar: 0.18,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [rand(rng, -0.3, 0.3), rng() * TAU, rand(rng, -0.3, 0.3)] });
    }
    return {};
  },

  /** Banded sandstone: soft red layers stepped in and out by the wind. */
  sandstone_rock(m, rng, lod, size) {
    const noise = makeNoise(rng), from = m.triCount;
    const r = placeRock(m, rng, { detail: byLod(lod, 5, 3, 1), size, amp: 0.16, freq: 1.4, sx: rand(rng, 1, 1.4), sy: rand(rng, 0.6, 1.0), sz: rand(rng, 0.8, 1.1), taper: rand(rng, 0, 0.25), cut: 0.15, strata: 7, strataAmp: 0.1 });
    paintBy(m, from, r.height, (t, x, y, z, c) => {
      const band = Math.sin(y * 7 / Math.max(0.3, r.height) * 3 + noise.noise(x * 0.8, y * 0.5, z * 0.8) * 1.5);
      const k = Math.min(1, Math.max(0, band * 1.6 * 0.5 + 0.5));
      return mix3([c[0] * 0.72, c[1] * 0.62, c[2] * 0.6], [c[0] * 1.22, c[1] * 1.16, c[2] * 1.05], k);
    });
    return { height: r.height };
  },

  /** A hoodoo: a tall, banded rock pillar pinched at the waist, a hard cap stone balanced on top. */
  hoodoo(m, rng, lod, size) {
    const noise = makeNoise(rng), from = m.triCount;
    const col = placeRock(m, rng, { detail: byLod(lod, 5, 3, 1), size, tall: true, amp: 0.2, freq: 1.7, sx: rand(rng, 0.45, 0.6), sy: 2.3, sz: rand(rng, 0.42, 0.55), taper: rand(rng, -0.3, 0.1), skew: rand(rng, -0.08, 0.08), cut: 0.08, sink: 0.08, strata: 11, strataAmp: 0.13 });
    paintBy(m, from, col.height, (t, x, y, z, c) => {
      const band = Math.sin(y * 5.5 + noise.noise(x, y * 0.4, z) * 1.4), k = Math.min(1, Math.max(0, band * 0.8 + 0.5));
      return mix3([c[0] * 0.7, c[1] * 0.6, c[2] * 0.58], [c[0] * 1.22, c[1] * 1.15, c[2] * 1.04], k);
    });
    placeRock(m, rng, { detail: byLod(lod, 3, 2, 1), size: size * rand(rng, 0.28, 0.38), amp: 0.22, freq: 1.8, sx: 1.15, sy: 0.38, sz: 1.0, cut: 0.25, sink: 0, at: [0, col.height * 0.94, 0], base: [0.62, 0.56, 0.54], rot: [rand(rng, -0.12, 0.12), rng() * 6.28, rand(rng, -0.12, 0.12)] });
    return {};
  },

  /** Volcanic glass: black shards with sharp edges, glossy blue-black. */
  obsidian_shard(m, rng, lod, size) {
    const n = 3 + Math.floor(rng() * 2); let top = 0;
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = i === 0 ? 0 : size * rand(rng, 0.15, 0.3), h = size * (i === 0 ? 1 : rand(rng, 0.4, 0.7));
      const r = placeRock(m, rng, { detail: byLod(lod, 1, 1, 0), size: h, tall: true, amp: 0.2, freq: 1.4, octaves: 2, sx: 0.55, sy: 1.6, sz: 0.4, taper: 0.7, skew: rand(rng, -0.2, 0.2), cut: 0.08, sink: 0.15, crevice: 0.2,
        at: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [rand(rng, -0.2, 0.2), rng() * TAU, rand(rng, -0.2, 0.2)] });
      top = Math.max(top, r.height);
    }
    return { height: top };
  },

  /** A shore boulder: wet and dark below the tide line, pale barnacles in a band, green weed on top. */
  tide_rock(m, rng, lod, size) {
    const from = m.triCount;
    const r = placeRock(m, rng, { detail: byLod(lod, 5, 3, 1), size, amp: 0.2, freq: 1.5, sx: rand(rng, 0.9, 1.3), sy: rand(rng, 0.55, 0.85), sz: rand(rng, 0.85, 1.1), taper: 0.2, cut: 0.18 });
    const tide = rand(rng, 0.35, 0.5);
    paintBy(m, from, r.height, (t, x, y, z, c) => {
      if (t < tide) {
        const wet = mul3([c[0] * 0.8, c[1] * 0.85, c[2] * 0.92], 0.62);
        return t > tide - 0.16 && hash1(Math.floor(x * 14) * 7.1 + Math.floor(z * 14) * 3.3 + Math.floor(y * 14)) > 0.62 ? [1.3, 1.26, 1.15] : wet;
      }
      return t > 0.82 ? mix3(c, [c[0] * 0.75, c[1] * 1.05, c[2] * 0.6], 0.6) : c;
    });
    return { height: r.height };
  },

  /** A cliff chunk: tilted beds of rock breaking out of the ground (highdef-3d's outcrop, sized as one prop). */
  cliff_chunk(m, rng, lod, size) {
    const c = buildCliff('outcrop', { rng, lod, width: size, height: size * 0.45, depth: size * 0.55 });
    m.add(c.geometry); c.geometry.dispose();
    return {};
  },

  /** A rock needle standing tall over the land (highdef-3d's spire; size = its height). */
  rock_spire(m, rng, lod, size) {
    const c = buildCliff('spire', { rng, lod, height: size, width: size * 0.3, depth: size * 0.3 });
    m.add(c.geometry); c.geometry.dispose();
    return {};
  },

  /** A natural stone arch you can walk under (size = its width). */
  rock_arch(m, rng, lod, size) {
    const c = buildCliff('arch', { rng, lod, width: size, height: size * 0.72, depth: size * 0.24 });
    m.add(c.geometry); c.geometry.dispose();
    return {};
  },

  /** A coral head (shore, warm seas): a mound with branching fingers, or a ridged brain coral. Albedo colours. */
  coral_head(m, rng, lod, size) {
    const palette = [[0.92, 0.42, 0.36], [0.95, 0.62, 0.3], [0.62, 0.36, 0.72], [0.9, 0.78, 0.55], [0.32, 0.62, 0.66]];
    const col = palette[Math.floor(rng() * palette.length)];
    if (rng() < 0.4) {
      const noise = makeNoise(rng);
      placeRock(m, rng, { detail: byLod(lod, 4, 3, 1), size, amp: 0.08, freq: 1.2, sx: 1.1, sy: 0.7, sz: 1, cut: 0.3, sink: 0.2, base: col, tintVar: 0.08, crevice: 0.2,
        paint: (x, y, z, nx, ny, nz, c) => { const r = Math.sin((x * 9 + noise.noise(x * 2, y * 2, z * 2) * 4) + z * 3); return mul3(c, r > 0.3 ? 1.08 : 0.62); } });
      return {};
    }
    placeRock(m, rng, { detail: byLod(lod, 2, 1, 1), size: size * 0.7, amp: 0.15, freq: 2, sy: 0.45, cut: 0.25, sink: 0.25, base: mul3(col, 0.75), tintVar: 0.08 });
    const n = byLod(lod, 14, 8, 4), sides = byLod(lod, 6, 5, 4);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = rand(rng, 0, 0.3) * size, h = size * rand(rng, 0.35, 0.7), out = rand(rng, 0.15, 0.35) * size;
      const p0 = [Math.cos(a) * d, size * 0.1, Math.sin(a) * d];
      const pts = [p0, [p0[0] + Math.cos(a) * out * 0.3, h * 0.5, p0[2] + Math.sin(a) * out * 0.3], [p0[0] + Math.cos(a) * out, h, p0[2] + Math.sin(a) * out]];
      const r0 = size * rand(rng, 0.04, 0.06);
      tube(m, pts, t => r0 * (1 - 0.45 * t), sides, (s) => mul3(col, 0.8 + 0.25 * s), { caps: true, capColor: mul3(col, 1.15) });
    }
    return {};
  },

  /** A long-dead tree turned to stone: a broken trunk lying half sunk, grain bands along it. Rock material. */
  petrified_log(m, rng, lod, size) {
    const noise = makeNoise(rng), r0 = size * rand(rng, 0.07, 0.09), sides = byLod(lod, 10, 8, 5), segs = byLod(lod, 9, 6, 3);
    const dir = rng() * TAU, gap = rand(rng, 0.03, 0.08) * size;
    for (const [t0, t1] of [[-0.5, -gap / size / 2 + 0.02 * rng()], [gap / size / 2, 0.5]]) {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = lerp(t0, t1, i / segs), s = t * size;
        pts.push([Math.cos(dir) * s + Math.sin(t * 5) * r0 * 0.3, r0 * 0.55, Math.sin(dir) * s]);
      }
      tube(m, pts, (t) => r0 * (1 - 0.12 * (t1 + 0.5)) * (1 + 0.04 * Math.sin(t * 20)), sides,
        (i, k) => mul3([1.02, 0.97, 0.92], 0.78 + 0.3 * hash1(i * 2.7 + k * 0.3) * (k % 2 ? 1 : 0.85)),
        { caps: true, capColor: [1.15, 1.05, 0.9], noiseFn: (x, y, z) => 0.1 * noise.noise(x * 3, y * 3, z * 3) });
    }
    return {};
  },
};
