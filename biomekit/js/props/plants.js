// Biome Kit — plants and fungi that are not trees (trees, bushes, ferns and heather are the Tree Kit's): mushrooms
// (small and giant), glowing caps and plants, flowers, grass and dry grass, reeds, three cacti and thorn brambles.
// Builders: (m, rng, lod, size, opts) → info, standing on y = 0 (stems sunk a little). Albedo colours: the vertex colour
// IS the colour (grass and reeds are pale so a biome's tone can tint them per copy). aWind.x = how far a point sways.
import * as THREE from 'three';
import { lathe, tube, placeRock, byLod, hash1, mat, xf } from './hd.js';
import { rand, mul3, mix3, lerp, pickOf, blade, COL, FLOWER, CAPS, TAU } from './util.js';

/**
 * One mushroom by lathe: stem with a foot, gills under the cap (darker), the cap's dome; `spots` lighter flecks on the
 * cap; `glow` a colour above 1 for the gills and spots (the glow material lights them). Shape: 'dome' | 'flat' | 'cone'.
 */
function mushroom(m, rng, lod, at, h, capR, capCol, { spots = false, glow = null, tilt = [0, 0], shape = 'dome', radial, ring = false } = {}) {
  const sr = Math.max(0.006, capR * 0.2), rad = radial || byLod(lod, 14, 10, 6), rings = byLod(lod, 7, 5, 3);
  const under = h * 0.74, rimY = shape === 'flat' ? h * 0.8 : shape === 'cone' ? h * 0.55 : h * 0.68;
  const crown = shape === 'flat' ? h * 0.93 : shape === 'cone' ? h * 1.18 : h * 1.05;
  // stem (foot, a slight belly, the neck), gills, then the cap from its rim up to the crown
  const prof = [[0, -h * 0.06], [sr * 1.5, -h * 0.06], [sr * 1.2, h * 0.1], [sr * 1.05, h * 0.4], [sr * 0.9, under], [capR * 0.9, rimY - h * 0.005], [capR, rimY + h * 0.04]];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings, a = t * Math.PI / 2;
    const r = shape === 'cone' ? capR * Math.pow(1 - t, 1.15) : shape === 'flat' ? capR * Math.pow(Math.cos(a), 0.45) : capR * Math.pow(Math.cos(a), 0.75);
    const y = shape === 'cone' ? lerp(rimY + h * 0.04, crown, t) : lerp(rimY + h * 0.04, crown, shape === 'flat' ? Math.sin(a) ** 2 : Math.sin(a));
    prof.push([i === rings ? 0 : r, y]);
  }
  const seed = rng() * 100, gill = glow || COL.gill, capFrom = 6, yaw = rng() * TAU;
  lathe(m, prof, rad, (j, k) => {
    if (j <= 3) return mul3(COL.stem, j === 0 ? 0.7 : 0.86 + 0.06 * j + 0.06 * hash1(k + seed));
    if (j === 4) return gill;
    const t = (j - capFrom + 0.5) / rings;
    return mul3(capCol, (j === 5 ? 0.62 : 0.78 + 0.34 * t) + 0.07 * hash1(k * 3.3 + j + seed));
  }, { at, rot: [tilt[0], yaw, tilt[1]] });
  if (spots) {   // round flecks lying on the cap (warts), each turned to face out of the cap
    const M0 = mat({ at, rot: [tilt[0], yaw, tilt[1]] }), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion();
    const capPts = prof.slice(capFrom), count = 16, fleck = glow || [0.97, 0.94, 0.86];
    for (let i = 0; i < count; i++) {
      const u = rand(rng, 0.05, 0.85) * (capPts.length - 1), j = Math.floor(u), f = u - j, A = capPts[j], B = capPts[j + 1];
      const r = lerp(A[0], B[0], f), y = lerp(A[1], B[1], f), a = rng() * TAU, dr = B[0] - A[0], dy = B[1] - A[1];
      n.set(dy * Math.cos(a), -dr, dy * Math.sin(a)).normalize(); if (n.y < -0.2) continue;
      const rs = capR * rand(rng, 0.06, 0.13);
      const M = M0.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q.setFromUnitVectors(up, n)).setPosition(r * Math.cos(a), y, r * Math.sin(a)));
      // the same random draws at every level (so the rest of the model does not move); Low skips the flecks
      if (lod === 2 || (lod === 1 && i % 2)) continue;
      lathe(m, [[0, -rs * 0.15], [rs, -rs * 0.1], [rs * 0.8, rs * 0.12], [0, rs * 0.18]], 7, fleck, { matrix: M });
    }
  }
  if (ring) {   // the skirt round the stem under the cap
    const y0 = h * 0.6;
    lathe(m, [[sr * 0.95, y0], [sr * 1.9, y0 - h * 0.06], [sr * 1.85, y0 - h * 0.075], [sr * 0.92, y0 - h * 0.03]], rad, (j) => mul3(COL.stem, j === 1 ? 0.75 : 0.95), { at, rot: [tilt[0], 0, tilt[1]] });
  }
  return crown;
}

export const PLANTS = {
  /** A clump of woodland mushrooms: 3-7 caps of one kind (brown, red with spots, tan), leaning a little. */
  mushroom_cluster(m, rng, lod, size) {
    const n = byLod(lod, 3 + Math.floor(rng() * 5), 4, 3), ci = Math.floor(rng() * CAPS.length), cap = CAPS[ci];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = i === 0 ? 0 : Math.sqrt(rng()) * size * 0.4, h = size * rand(rng, 0.22, 0.5) * (i === 0 ? 1.2 : 1);
      mushroom(m, rng, lod, [Math.cos(a) * d, 0, Math.sin(a) * d], h, h * rand(rng, 0.45, 0.7), mul3(cap, rand(rng, 0.9, 1.1)),
        { spots: ci === 1, tilt: [rand(rng, -0.18, 0.18), rand(rng, -0.18, 0.18)], shape: rng() < 0.25 ? 'cone' : 'dome' });
    }
    return {};
  },

  /** A giant mushroom (fantasy), round 2: a curved, bulbous stem with a skirt, a smooth many-segment cap painted rim to
   *  crown, raised warts that sit on the cap, real gills (thin fins) under it, small ones at its foot. size = height.
   *  opts.glow → the underside, gills and warts give off light. Smooth normals (props.json "smooth"). */
  giant_mushroom(m, rng, lod, size, opts = {}) {
    const glow = opts.glow ? pickOf(rng, [COL.glowTeal, COL.glowBlue, COL.glowViolet]) : null;
    const capCol = opts.glow ? pickOf(rng, [[0.3, 0.22, 0.5], [0.16, 0.3, 0.46], [0.4, 0.2, 0.36]]) : pickOf(rng, [[0.72, 0.15, 0.09], [0.62, 0.4, 0.22], [0.8, 0.64, 0.46], [0.52, 0.28, 0.44]]);
    const shape = pickOf(rng, ['dome', 'dome', 'flat', 'cone']);
    const capR = size * rand(rng, 0.36, 0.48), rad = byLod(lod, 32, 20, 10), seed = rng() * 100;
    const yaw = rng() * TAU, lean = rand(rng, 0.04, 0.1), la = rng() * TAU;
    // the stem: a curved tube, a bulb at its foot, narrowing to the neck
    const stemTop = size * 0.66, sr = size * rand(rng, 0.065, 0.08), segs = byLod(lod, 12, 8, 5), stem = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs, bend = Math.sin(t * Math.PI * 0.9) * size * lean; stem.push([Math.cos(la) * bend, -size * 0.04 + t * (stemTop + size * 0.05), Math.sin(la) * bend]); }
    const stemR = t => sr * (1 + 0.55 * Math.exp(-t * 9) - 0.18 * t + 0.05 * Math.sin(t * 9));
    tube(m, stem, stemR, byLod(lod, 18, 12, 7), (i, k) => mul3(COL.stem, 0.72 + 0.28 * (i / segs) + 0.05 * hash1(k * 1.7 + seed)), { caps: true, capColor: COL.stem });
    const top = stem[segs], tilt = [Math.sin(la) * lean * 1.6, -Math.cos(la) * lean * 1.6];
    // the skirt round the stem
    const y0 = stemTop * 0.82, ring = stem[Math.round(segs * 0.82)];
    lathe(m, [[sr * 0.92, 0], [sr * 1.75, -size * 0.05], [sr * 1.7, -size * 0.065], [sr * 0.9, -size * 0.025]], rad, (j) => mul3(COL.stem, j === 1 ? 0.78 : 0.95), { at: [ring[0], y0, ring[2]] });
    // the cap: underside (gill plate) from the neck to the rim, then the dome
    const rimY = shape === 'flat' ? size * 0.12 : shape === 'cone' ? -size * 0.04 : size * 0.02, crown = shape === 'flat' ? size * 0.2 : shape === 'cone' ? size * 0.5 : size * 0.3;
    const rings = byLod(lod, 12, 8, 5), prof = [[0, -size * 0.01], [sr * 0.9, -size * 0.01], [capR * 0.94, rimY - size * 0.015], [capR, rimY + size * 0.02]];
    for (let i = 1; i <= rings; i++) {
      const t = i / rings, a2 = t * Math.PI / 2;
      const r = shape === 'cone' ? capR * Math.pow(1 - t, 1.1) : shape === 'flat' ? capR * Math.pow(Math.cos(a2), 0.45) : capR * Math.pow(Math.cos(a2), 0.8);
      const y = shape === 'cone' ? lerp(rimY + size * 0.02, crown, t) : lerp(rimY + size * 0.02, crown, shape === 'flat' ? Math.sin(a2) ** 2 : Math.sin(a2));
      prof.push([i === rings ? 0 : r, y]);
    }
    const under = glow ? mul3(glow, 0.85) : COL.gill;
    lathe(m, prof, rad, (j, k) => {
      if (j <= 1) return under;
      const t = (j - 2) / (prof.length - 3);
      const streak = 0.06 * Math.sin(k * 2.1 + seed) + 0.04 * hash1(k * 3.3 + seed);
      return mul3(capCol, (j === 2 ? 0.55 : 0.7 + 0.45 * t) + streak);
    }, { at: top, rot: [tilt[0], yaw, tilt[1]] });
    const M0 = mat({ at: top, rot: [tilt[0], yaw, tilt[1]] });
    // gills: thin fins from the neck out to the rim, under the cap
    const fins = byLod(lod, 44, 22, 0), gill = glow || [0.78, 0.68, 0.56];
    for (let i = 0; i < fins; i++) {
      const a2 = (i / fins) * TAU, c = Math.cos(a2), sn = Math.sin(a2), r0 = sr * 1.05, r1 = capR * 0.92, d = size * 0.035;
      const P = (r, y) => xf(M0, [c * r, y, sn * r]);
      // each fin hangs deepest near the stem and meets the cap's underside at the rim (no teeth below the rim)
      const A = P(r0, -size * 0.012), B = P(r1, lerp(-size * 0.012, rimY - size * 0.015, 0.97)), D = P(r0 * 1.6, -size * 0.012 - d);
      m.tri(A, B, D, gill); m.tri(A, D, B, gill);
    }
    // warts sitting on the cap, turned to face out of it
    const warts = opts.glow || rng() < 0.6, up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), fleck = glow || [0.97, 0.94, 0.86];
    const capPts = prof.slice(3);
    for (let i = 0; i < 26; i++) {
      const u = rand(rng, 0.08, 0.8) * (capPts.length - 1), j = Math.floor(u), fr = u - j, A = capPts[j], B = capPts[j + 1];
      const r = lerp(A[0], B[0], fr), y = lerp(A[1], B[1], fr), a2 = rng() * TAU, dr = B[0] - A[0], dy = B[1] - A[1];
      n.set(dy * Math.cos(a2), -dr, dy * Math.sin(a2)).normalize();
      const rs = capR * rand(rng, 0.05, 0.11);
      if (!warts || n.y < -0.2 || lod === 2 || (lod === 1 && i % 2)) continue;   // same draws at every level
      const M = M0.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q.setFromUnitVectors(up, n)).setPosition(r * Math.cos(a2), y, r * Math.sin(a2)));
      lathe(m, [[0, -rs * 0.2], [rs, -rs * 0.12], [rs * 0.75, rs * 0.16], [0, rs * 0.24]], 8, fleck, { matrix: M });
    }
    for (let i = 0; i < 3; i++) {   // small ones at its foot, at every level (part of what you bump into)
      const a2 = rng() * TAU, d = size * rand(rng, 0.11, 0.15), h = size * rand(rng, 0.05, 0.09);
      mushroom(m, rng, lod, [Math.cos(a2) * d, 0, Math.sin(a2) * d], h, h * 0.6, capCol, { glow, spots: !!glow, tilt: [Math.sin(a2) * 0.3, -Math.cos(a2) * 0.3] });
    }
    return { emissive: !!glow };
  },

  /** Glowcaps (fantasy): thin-stemmed little mushrooms whose caps give off light. */
  glowcap(m, rng, lod, size) {
    const glow = pickOf(rng, [COL.glowTeal, COL.glowBlue, COL.glowGold, COL.glowViolet]), n = byLod(lod, 9, 6, 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.45, h = size * rand(rng, 0.25, 0.6);
      mushroom(m, rng, lod, [Math.cos(a) * d, 0, Math.sin(a) * d], h, h * rand(rng, 0.25, 0.4), mul3(glow, 0.85), { glow, spots: true, shape: 'cone', tilt: [rand(rng, -0.25, 0.25), rand(rng, -0.25, 0.25)], radial: byLod(lod, 8, 6, 5) });
    }
    return { emissive: true };
  },

  /** A patch of wildflowers: one or two colours (picked by seed), five-petal cups on thin stems, leaves at the foot. */
  flower_patch(m, rng, lod, size) {
    const n = byLod(lod, 16, 10, 5), cols = [pickOf(rng, FLOWER), pickOf(rng, FLOWER)], leaf = [0.26, 0.42, 0.16], leafHi = [0.42, 0.6, 0.24];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.45, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = rand(rng, 0.22, 0.5), dir = rng() * TAU, lean = rand(rng, 0, 0.08), col = cols[i % 3 === 2 ? 1 : 0];
      blade(m, rng, [x, -0.02, z], h, 0.014, dir, lean, [0.2, 0.32, 0.12], [0.34, 0.5, 0.2], { segs: 2 });
      if (lod < 2) for (let l = 0; l < 2; l++) blade(m, rng, [x, -0.02, z], h * 0.4, 0.05, rng() * TAU, h * 0.25, leaf, leafHi, { segs: 2 });
      // the head: petals round a centre, cupped upward; it sways with the top of its stem
      const hx = x + Math.cos(dir) * lean, hz = z + Math.sin(dir) * lean, hy = h - 0.01, pr = rand(rng, 0.035, 0.06), k = 5, ph = rng(), wd = [1, ph];
      const centre = [hx, hy + 0.012, hz];
      for (let p = 0; p < k; p++) {
        const a0 = (p / k) * TAU + ph * 3, a1 = a0 + TAU / k * 0.5, a2 = a0 + TAU / k;
        const P = (ang, r, up) => [hx + Math.cos(ang) * r, hy + up, hz + Math.sin(ang) * r];
        const c0 = mul3(col, 0.75), c1 = mul3(col, 1.05);
        for (const [q, r] of [[P(a0, pr * 0.55, 0.012), P(a1, pr, 0.03)], [P(a1, pr, 0.03), P(a2, pr * 0.55, 0.012)]]) {
          m.tri(centre, q, r, [c0, c1, c1], [wd, wd, wd]); m.tri(centre, r, q, [c0, c1, c1], [wd, wd, wd]);
        }
      }
      const yc = [0.95, 0.78, 0.2];
      for (let p = 0; p < 3; p++) { const a0 = p * TAU / 3, a1 = a0 + TAU / 3; m.tri([hx, hy + 0.022, hz], [hx + Math.cos(a0) * pr * 0.3, hy + 0.016, hz + Math.sin(a0) * pr * 0.3], [hx + Math.cos(a1) * pr * 0.3, hy + 0.016, hz + Math.sin(a1) * pr * 0.3], yc, wd); m.tri([hx, hy + 0.022, hz], [hx + Math.cos(a1) * pr * 0.3, hy + 0.016, hz + Math.sin(a1) * pr * 0.3], [hx + Math.cos(a0) * pr * 0.3, hy + 0.016, hz + Math.sin(a0) * pr * 0.3], yc, wd); }
    }
    return {};
  },

  /** A tuft of grass: curved blades from one root, dark at the foot, pale at the tip (the biome's tone tints it). */
  grass_tuft(m, rng, lod, size) {
    const n = byLod(lod, 22, 13, 7);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.22, h = size * rand(rng, 0.45, 1.0);
      blade(m, rng, [Math.cos(a) * d, -0.03, Math.sin(a) * d], h, size * rand(rng, 0.05, 0.08), a + rand(rng, -0.5, 0.5), h * rand(rng, 0.15, 0.45), COL.grassLo, COL.grassHi, { segs: byLod(lod, 3, 2, 2) });
    }
    return {};
  },

  /** Dry, tall grass with seed heads (steppe, savanna, desert edge, moor). Pale; tinted gold or grey by the biome. */
  dry_grass(m, rng, lod, size) {
    const n = byLod(lod, 18, 11, 6);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.2, h = size * rand(rng, 0.7, 1.4), dir = a + rand(rng, -0.4, 0.4), lean = h * rand(rng, 0.15, 0.4);
      blade(m, rng, [Math.cos(a) * d, -0.03, Math.sin(a) * d], h, size * 0.035, dir, lean, [0.55, 0.52, 0.42], [1.0, 0.97, 0.88], { segs: byLod(lod, 3, 2, 2) });
      if (lod < 2 && rng() < 0.5) {   // a seed head: a little spindle at the tip
        const tx = Math.cos(a) * d + Math.cos(dir) * lean, tz = Math.sin(a) * d + Math.sin(dir) * lean;
        blade(m, rng, [tx, h * 0.93 - 0.03, tz], size * 0.18, size * 0.05, dir, size * 0.05, [0.9, 0.85, 0.7], [1.05, 1.0, 0.86], { segs: 1, sway: 1.2 });
      }
    }
    return {};
  },

  /** Reeds and cattails at the water's edge: long blades and brown velvet heads on stalks. size = height. */
  reeds(m, rng, lod, size) {
    const n = byLod(lod, 16, 10, 6), green = [0.3, 0.44, 0.2], tip = [0.62, 0.7, 0.38];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.16, h = size * rand(rng, 0.55, 1.0);
      blade(m, rng, [Math.cos(a) * d, -0.05, Math.sin(a) * d], h, 0.045, a + rand(rng, -0.6, 0.6), h * rand(rng, 0.08, 0.3), green, tip, { segs: 3 });
    }
    for (let i = 0; i < byLod(lod, 5, 3, 2); i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, h = size * rand(rng, 0.85, 1.1), ph = rng();
      blade(m, rng, [x, -0.05, z], h, 0.018, a, 0.02, [0.3, 0.4, 0.2], [0.45, 0.52, 0.28], { segs: 2 });
      const len = size * rand(rng, 0.1, 0.14), r = 0.028;
      lathe(m, [[0, 0], [r, 0.01], [r * 1.05, len], [0, len + 0.02]], byLod(lod, 7, 5, 4), (j) => (j === 1 ? [0.36, 0.22, 0.12] : [0.42, 0.27, 0.15]), { at: [x + Math.cos(a) * 0.02, h * 0.74, z + Math.sin(a) * 0.02], wind: [0.75, ph] });
    }
    return {};
  },

  /** A tall desert cactus with ribs, pale spines and arms that turn up. size = its height (2.5-6 m). */
  cactus_tall(m, rng, lod, size) {
    const r = size * rand(rng, 0.07, 0.09), ribs = byLod(lod, 14, 12, 8), rad = ribs * 2;
    const prof = [[0, -0.2], [r * 1.02, -0.2]];
    for (let i = 1; i <= 10; i++) prof.push([r * (1 - 0.03 * Math.sin(i * 1.7)), size * 0.88 * i / 10]);
    prof.push([r * 0.82, size * 0.96], [r * 0.4, size], [0, size + 0.01]);
    const colOf = (j, k) => mul3(k % 2 ? COL.cactus : (hash1(j * 5.3 + k * 1.7) > 0.88 && lod < 2 ? COL.spine : COL.cactusRib), 0.78 + 0.3 * Math.min(1, j / prof.length));
    lathe(m, prof, rad, colOf, { jitter: (j, k) => [k % 2 ? -prof[j][0] * 0.1 : 0, 0] });
    const arms = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * TAU + rng() * 1.2, ya = size * rand(rng, 0.3, 0.55), out = r * rand(rng, 2.2, 3.2), up = size * rand(rng, 0.25, 0.4), ra = r * rand(rng, 0.6, 0.72);
      const c = Math.cos(a), s = Math.sin(a);
      const pts = [[c * r * 0.3, ya, s * r * 0.3], [c * out * 0.7, ya + ra * 0.2, s * out * 0.7], [c * out, ya + ra * 1.4, s * out], [c * out, ya + up * 0.6, s * out], [c * out, ya + up, s * out]];
      const pts2 = []; for (let t = 0; t <= 1.0001; t += 0.125) { const u = t * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(u)), f = u - i0; pts2.push([lerp(pts[i0][0], pts[i0 + 1][0], f), lerp(pts[i0][1], pts[i0 + 1][1], f), lerp(pts[i0][2], pts[i0 + 1][2], f)]); }
      tube(m, pts2, () => ra, byLod(lod, 16, 10, 6), (seg, k) => (k % 2 ? COL.cactus : COL.cactusRib), { caps: true, capColor: mul3(COL.cactusRib, 1.1) });
    }
    return {};
  },

  /** A barrel cactus: a squat ribbed ball crowned with small flowers. */
  cactus_barrel(m, rng, lod, size) {
    const r = size * 0.45, ribs = byLod(lod, 14, 10, 8), rad = ribs * 2, h = size;
    const prof = [[0, -0.05], [r * 0.85, -0.05], [r, h * 0.35], [r * 0.92, h * 0.75], [r * 0.6, h * 0.95], [0, h]];
    lathe(m, prof, rad, (j, k) => (k % 2 ? mul3(COL.cactus, 1.05) : (hash1(j * 3 + k) > 0.5 ? COL.spine : COL.cactusRib)), { jitter: (j, k) => [k % 2 ? -prof[j][0] * 0.12 : 0, 0] });
    const fc = pickOf(rng, [[0.95, 0.7, 0.15], [0.9, 0.25, 0.2], [0.95, 0.45, 0.55]]);
    for (let i = 0; i < byLod(lod, 7, 4, 0); i++) {
      const a = (i / 7) * TAU, x = Math.cos(a) * r * 0.35, z = Math.sin(a) * r * 0.35, y = h * 0.97;
      m.tri([x, y, z], [x + Math.cos(a + 0.5) * 0.07, y + 0.05, z + Math.sin(a + 0.5) * 0.07], [x + Math.cos(a - 0.5) * 0.07, y + 0.05, z + Math.sin(a - 0.5) * 0.07], fc);
      m.tri([x, y, z], [x + Math.cos(a - 0.5) * 0.07, y + 0.05, z + Math.sin(a - 0.5) * 0.07], [x + Math.cos(a + 0.5) * 0.07, y + 0.05, z + Math.sin(a + 0.5) * 0.07], fc);
    }
    return {};
  },

  /** A paddle cactus: flat oval pads growing from each other's edges, red fruit on the top pads. size = height. */
  prickly_pear(m, rng, lod, size) {
    const padH = size * 0.36, sides = byLod(lod, 12, 9, 6), ell = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI; ell.push([Math.sin(t) * padH * 0.34, (1 - Math.cos(t)) / 2 * padH]); }
    const pads = [{ at: [0, -padH * 0.12, 0], yaw: rng() * TAU, lean: 0, depth: 0 }];
    for (let i = 0; i < pads.length && pads.length < byLod(lod, 9, 6, 4); i++) {
      const p = pads[i]; if (p.depth >= 2) continue;
      for (let c = 0; c < 2; c++) {
        const side = c ? 1 : -1, lean = p.lean + side * rand(rng, 0.35, 0.7), top = p.at[1] + padH * 0.85;
        const ox = Math.sin(p.lean) * padH * 0.8 * Math.cos(p.yaw), oz = Math.sin(p.lean) * padH * 0.8 * Math.sin(p.yaw);
        pads.push({ at: [p.at[0] + ox, top, p.at[2] + oz], yaw: p.yaw + rand(rng, -0.7, 0.7), lean: Math.max(-0.9, Math.min(0.9, lean)), depth: p.depth + 1 });
      }
    }
    for (const p of pads) {
      lathe(m, ell, sides, (j, k) => (hash1(j * 7 + k * 3) > 0.8 && lod < 2 ? COL.spine : mul3(COL.cactus, 1.1 + 0.1 * Math.sin(j))), { at: p.at, rot: [0, p.yaw, p.lean], scale: [1, 1, 0.26] });
      if (p.depth === 2 && rng() < 0.6) lathe(m, [[0, 0], [0.035, 0.01], [0.04, 0.06], [0, 0.08]], 6, [0.72, 0.12, 0.2], { at: [p.at[0], p.at[1] + padH * 0.92, p.at[2]] });
    }
    return {};
  },

  /** Glow plant (fantasy): a rosette of dark leaves, curling stalks with glowing bulbs at their tips. size = height. */
  glow_plant(m, rng, lod, size) {
    const glow = pickOf(rng, [COL.glowTeal, COL.glowBlue, COL.glowViolet, COL.glowGold]), leaf = [0.14, 0.24, 0.2], leafHi = [0.26, 0.42, 0.34];
    for (let i = 0; i < byLod(lod, 9, 6, 4); i++) { const a = (i / 9) * TAU + rng() * 0.4; blade(m, rng, [0, -0.02, 0], size * 0.22, size * 0.1, a, size * 0.3, leaf, leafHi, { segs: 3, sway: 0.4 }); }
    for (let i = 0; i < byLod(lod, 5, 3, 2); i++) {
      const a = rng() * TAU, h = size * rand(rng, 0.55, 1.0), bend = size * rand(rng, 0.08, 0.25), ph = rng();
      const pts = [[0, 0, 0], [Math.cos(a) * bend * 0.3, h * 0.5, Math.sin(a) * bend * 0.3], [Math.cos(a) * bend, h * 0.85, Math.sin(a) * bend], [Math.cos(a) * bend * 1.2, h, Math.sin(a) * bend * 1.2]];
      tube(m, pts, t => size * 0.018 * (1 - t * 0.5), byLod(lod, 5, 4, 3), [0.2, 0.32, 0.24], { wind: [0.3, ph] });
      const br = size * rand(rng, 0.05, 0.08);
      lathe(m, [[0, -br * 0.2], [br * 0.7, br * 0.3], [br, br], [br * 0.7, br * 1.7], [0, br * 2]], byLod(lod, 8, 6, 5), (j) => (j >= 1 ? glow : [0.3, 0.4, 0.3]), { at: pts[3], wind: [0.3, ph] });
    }
    return { emissive: true };
  },

  /** Thorn bramble (blighted lands): dark arching vines tangled into a low thicket, hooked thorns along them. */
  thorn_bramble(m, rng, lod, size) {
    const n = byLod(lod, 9, 6, 4), col = [0.22, 0.14, 0.16], thorn = [0.42, 0.3, 0.26], sides = byLod(lod, 5, 4, 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * size * 0.3, a2 = a + rand(rng, -1.6, 1.6), span = size * rand(rng, 0.25, 0.5), h = size * rand(rng, 0.2, 0.4);
      const x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, x1 = x0 + Math.cos(a2) * span, z1 = z0 + Math.sin(a2) * span, pts = [];
      for (let s = 0; s <= 8; s++) { const t = s / 8; pts.push([lerp(x0, x1, t) + Math.sin(t * 9 + i) * 0.04 * size, Math.sin(t * Math.PI) * h - 0.04, lerp(z0, z1, t) + Math.cos(t * 7 + i) * 0.04 * size]); }
      const r0 = size * 0.016;
      tube(m, pts, t => r0 * (1.1 - 0.6 * t), sides, (s) => mul3(col, 0.85 + 0.2 * hash1(s + i)));
      if (lod < 2) for (let s = 1; s < 8; s += lod ? 2 : 1) {
        const p = pts[s], ang = rng() * TAU;
        lathe(m, [[0, 0], [r0 * 0.7, 0], [0, r0 * 5]], 3, thorn, { at: p, rot: [Math.cos(ang) * 1.3, 0, Math.sin(ang) * 1.3] });
      }
    }
    return {};
  },
};
