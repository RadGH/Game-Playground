// Biome Kit — small helpers the prop builders share. The real building blocks (MeshBuilder, rockCore, placeRock,
// lathe, tube, disc, box, grassTuft, noise) are highdef-3d's rock kit (highdef-3d/js/kit/rocks.js §11) — one kit,
// grown, not a copy. Colours are linear RGB; values above 1 are the glow mask (the 'glow' material lights them).
export const rand = (rng, a, b) => a + (b - a) * rng();
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mul3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const pickOf = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
export const TAU = Math.PI * 2;

/** A few named linear colours the new props use (highdef-3d's KIT_COLOURS cover wood, stone, bone, moss…). */
export const COL = {
  bone: [0.78, 0.73, 0.62], boneDark: [0.52, 0.47, 0.38], horn: [0.36, 0.3, 0.24], tooth: [0.86, 0.82, 0.7],
  stoneLight: [0.74, 0.7, 0.62], stoneGrey: [0.5, 0.49, 0.47], dirt: [0.3, 0.23, 0.15],
  grassLo: [0.42, 0.46, 0.34], grassHi: [0.95, 1.0, 0.86],
  cactus: [0.2, 0.38, 0.17], cactusRib: [0.27, 0.46, 0.22], spine: [0.78, 0.76, 0.58],
  stem: [0.86, 0.8, 0.68], gill: [0.5, 0.4, 0.3],
  ember: [1.9, 0.62, 0.14], glowTeal: [0.45, 1.6, 1.4], glowBlue: [0.6, 1.2, 1.9], glowGold: [1.8, 1.5, 0.5], glowViolet: [1.3, 0.7, 1.9],
};

/** Flower and cap palettes (picked by seed). */
export const FLOWER = [[0.95, 0.93, 0.86], [0.98, 0.8, 0.18], [0.35, 0.45, 0.95], [0.62, 0.32, 0.82], [0.85, 0.16, 0.12], [0.95, 0.5, 0.65], [0.98, 0.55, 0.15]];
export const CAPS = [[0.55, 0.34, 0.18], [0.66, 0.12, 0.08], [0.78, 0.64, 0.42], [0.42, 0.28, 0.2]];

/**
 * A thin blade (grass, reed, leaf): a ribbon of `segs` quads from `at` rising `h`, leaning `lean` metres along `dir`
 * at the tip (a curve, not a stick), `w` wide at the base, coming to a point. Both windings (lit from either side).
 * Wind: aWind.x = (height share)² × `sway`, so the root never moves; aWind.y = a phase.
 */
export function blade(m, rng, at, h, w, dir, lean, colLo, colHi, { segs = 3, sway = 1 } = {}) {
  const ph = rng(), dx = Math.cos(dir), dz = Math.sin(dir), sx = -dz, sz = dx;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, off = lean * t * t, ww = w * (1 - t) * 0.5 + (i === segs ? 0 : 0.002);
    const cx = at[0] + dx * off, cz = at[2] + dz * off, y = at[1] + h * t * (1 - 0.18 * t * Math.abs(lean) / Math.max(0.01, h));
    pts.push({ l: [cx - sx * ww, y, cz - sz * ww], r: [cx + sx * ww, y, cz + sz * ww], c: mix3(colLo, colHi, t), w: [t * t * sway, ph] });
  }
  for (let i = 0; i < segs; i++) {
    const A = pts[i], B = pts[i + 1];
    const quad = [[A.l, A.r, B.r, [A.c, A.c, B.c], [A.w, A.w, B.w]], [A.l, B.r, B.l, [A.c, B.c, B.c], [A.w, B.w, B.w]]];
    for (const [p, q, r, c, wv] of quad) { m.tri(p, q, r, c, wv); m.tri(p, r, q, [c[0], c[2], c[1]], [wv[0], wv[2], wv[1]]); }
  }
}

/**
 * A flat outline (counter-clockwise [x, y] points, convex or star-shaped round `centre`) pushed `depth` deep along z:
 * a gravestone, a slab. Front, back and the side strip. Transform with `M` (a Matrix4).
 */
export function prism(m, outline, depth, colorOf, M, xf) {
  const n = outline.length, hz = depth / 2;
  const cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n;
  const P = (p, z) => xf(M, [p[0], p[1], z]);
  const centre = xf(M, [cx, cy, 0]);
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n];
    m.triOut(P([cx, cy], hz), P(a, hz), P(b, hz), xf(M, [cx, cy, -1]), colorOf('front', a, b));
    m.triOut(P([cx, cy], -hz), P(b, -hz), P(a, -hz), xf(M, [cx, cy, 1]), colorOf('back', a, b));
    m.quadOut(P(a, hz), P(a, -hz), P(b, -hz), P(b, hz), centre, colorOf('side', a, b));
  }
}
