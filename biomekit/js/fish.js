// Biome Kit — fish (2026-12-02, Larkfield A7): ONE parametric fish builder — a lofted body (length, depth, width, head,
// tail stalk), fins (tail: fork / square / round / eel / shark; dorsals, anal, pectorals, pelvics), barbels, eyes and a
// pattern (back → belly shading, lateral stripe or bars, dark or pale spots on the scale cell) — plus two odd shapes
// (crayfish, mussel). Sized to the fish's real length; ≤ 200 triangles; on the shared small-props atlas (never
// untextured, rule 77). Rows are data: data/fish-look.json.
//
//   import { fishList, fishGeometry, fishMaterial, FISH_LOOKS } from '<path>/biomekit/js/fish.js';
//   fishGeometry(id, { scale })   → BufferGeometry: nose along +x, back up (+y), centred on the origin, `len` metres long
//   fishMaterial()                the shared small-props material (one draw per fish kind when instanced)
import * as THREE from 'three';
import { makeBuilder, buildParts, toGeometry, smallMaterial, fetchJson, rgb, mixc, shade } from './smallprops.js';

const LOOK = await fetchJson(new URL('../data/fish-look.json', import.meta.url));
export const FISH_LOOKS = LOOK;
export const fishList = () => Object.keys(LOOK.fish);
export const fishMaterial = smallMaterial;

const RINGS = [0, 0.06, 0.16, 0.3, 0.45, 0.6, 0.74, 0.87, 1];
const AROUND = 8;

/** body half-size at t (0 nose → 1 tail stalk) as a share of the deepest point */
function profile(t, head, ped) {
  if (t <= 0) return 0;
  const tp = 0.32;
  if (t < tp) return Math.max(0.12, Math.pow(Math.sin(Math.PI / 2 * t / tp), 1 - head * 0.8));
  return 1 - (1 - ped) * Math.pow((t - tp) / (1 - tp), 1.25);
}

function buildFish(F) {
  const B = makeBuilder(), L = F.len, D = L * F.depth, W = L * (F.width ?? F.depth * 0.45), tf = F.tailFrac ?? 0.17, Lb = L * (1 - tf);
  const head = F.head ?? 0.4, ped = F.ped ?? 0.18, belly = F.bellyFlat ?? 0.85;
  const x0 = L / 2, xAt = t => x0 - t * Lb;
  const back = rgb(F.back), bel = rgb(F.belly), fin = rgb(F.fin ?? F.back), cell = F.skin ?? 'scales';
  const mk = F.marks ?? {};
  // the body rings
  const R = RINGS.map(t => {
    const p = profile(t, head, ped), hd = D / 2 * p, hw = W / 2 * p, out = [];
    for (let i = 0; i <= AROUND; i++) {
      const th = i / AROUND * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      const y = c * hd * (c < 0 ? belly : 1), z = s * hw;
      let k = mixc(bel, back, Math.pow((c + 1) / 2, 0.8));
      if (mk.kind === 'stripe' && Math.abs(c) < 0.25) k = mixc(k, mk.col, 0.75);
      if (mk.kind === 'bars' && c > -0.4 && t > 0.1 && t < 0.95 && Math.cos(t * Math.PI * 2 * (mk.n ?? 5)) > 0.2) k = mixc(k, mk.col, 0.6);
      if (mk.kind === 'gradient') k = mixc(k, mk.col, t * 0.6);
      out.push({ p: [xAt(t), y, z], k, u: t, v: i / AROUND });
    }
    return out;
  });
  for (let r = 0; r < RINGS.length - 1; r++) for (let i = 0; i < AROUND; i++) {
    const a = R[r][i], b = R[r][i + 1], c = R[r + 1][i + 1], d = R[r + 1][i];
    if (r > 0) B.tri(cell, [a.p, c.p, b.p], [[a.u, a.v], [c.u, c.v], [b.u, b.v]], [a.k, c.k, b.k]);
    B.tri(cell, [a.p, d.p, c.p], [[a.u, a.v], [d.u, d.v], [c.u, c.v]], [a.k, d.k, c.k]);
  }
  // close the tail stalk
  const end = R[RINGS.length - 1], ce = [xAt(1), 0, 0];
  for (let i = 0; i < AROUND; i++) B.tri(cell, [ce, end[i].p, end[i + 1].p], [[1, 0.5], [1, end[i].v], [1, end[i + 1].v]], [end[i].k, end[i].k, end[i + 1].k]);
  const topY = t => D / 2 * profile(t, head, ped), botY = t => -D / 2 * profile(t, head, ped) * belly;
  const fq = (p, uv) => B.tri('fin', p, uv, [fin, fin, fin]);
  // tail
  const xt = xAt(1), tl = tf * L, th = D * (F.tailH ?? 0.42), sh = D / 2 * ped;
  const tail = F.tail ?? 'fork';
  if (tail === 'fork' || tail === 'shark') {
    const up = tail === 'shark' ? 1.35 : 1, dn = tail === 'shark' ? 0.6 : 1;
    const tipT = [xt - tl * up, th * up], tipB = [xt - tl * dn * 0.9, -th * dn], notch = [xt - tl * 0.5, 0];
    fq([[xt, sh, 0], [tipT[0], tipT[1], 0], [notch[0], notch[1], 0]], [[0, 0.5], [1, 1], [0.6, 0.5]]);
    fq([[xt, -sh, 0], [notch[0], notch[1], 0], [tipB[0], tipB[1], 0]], [[0, 0.5], [0.6, 0.5], [1, 0]]);
    fq([[xt, sh, 0], [notch[0], notch[1], 0], [xt, -sh, 0]], [[0, 1], [0.6, 0.5], [0, 0]]);
  } else if (tail === 'eel') {
    fq([[xt + 0.02 * L, sh * 1.6, 0], [xt - tl, 0, 0], [xt + 0.02 * L, -sh * 1.6, 0]], [[0, 1], [1, 0.5], [0, 0]]);
  } else {   // square / round: a fan from the stalk
    const bulge = tail === 'round' ? 1.25 : 1;
    const pts = [[xt - tl, th], [xt - tl * bulge, 0], [xt - tl, -th]];
    fq([[xt, sh, 0], [pts[0][0], pts[0][1], 0], [pts[1][0], pts[1][1], 0]], [[0, 0.5], [1, 1], [1, 0.5]]);
    fq([[xt, sh, 0], [pts[1][0], pts[1][1], 0], [xt, -sh, 0]], [[0, 1], [1, 0.5], [0, 0]]);
    fq([[xt, -sh, 0], [pts[1][0], pts[1][1], 0], [pts[2][0], pts[2][1], 0]], [[0, 0.5], [1, 0.5], [1, 0]]);
  }
  // dorsal fins: [t0, t1, height (share of depth)]
  for (const [t0, t1, h] of F.dorsal ?? [[0.3, 0.6, 0.35]]) {
    const a = [xAt(t0), topY(t0) * 0.96, 0], b = [xAt(t1), topY(t1) * 0.96, 0], pk = [xAt(t0 + (t1 - t0) * 0.35), topY(t0) + h * D, 0], tl2 = [xAt(t1) - 0.02 * L, topY(t1) + h * D * 0.35, 0];
    fq([a, pk, b], [[0, 0], [0.3, 1], [1, 0]]); fq([b, pk, tl2], [[1, 0], [0.3, 1], [1, 0.4]]);
  }
  // anal fin
  if (F.anal !== null) { const [t0, t1, h] = F.anal ?? [0.66, 0.8, 0.18]; fq([[xAt(t0), botY(t0) * 0.96, 0], [xAt(t1), botY(t1) * 0.96, 0], [xAt(t1) - 0.02 * L, botY(t1) - h * D, 0]], [[0, 1], [1, 1], [1, 0]]); }
  // pectorals and pelvics: small swept cards, both sides
  for (const [t, yk, len] of [[0.22, -0.25, F.pec ?? 0.12], [0.45, -0.7, (F.pec ?? 0.12) * 0.75]]) {
    const hw = W / 2 * profile(t, head, ped) * 0.95, y = D / 2 * profile(t, head, ped) * yk;
    for (const s of [-1, 1]) fq([[xAt(t), y, s * hw], [xAt(t) - len * L, y - 0.15 * len * L, s * (hw + len * L * 0.5)], [xAt(t) - len * L * 0.4, y - 0.02 * L, s * hw]], [[0, 0.5], [1, 1], [1, 0]]);
  }
  // eyes: a dark square with a pale rim, each side
  const te = 0.075, he = D / 2 * profile(te, head, ped), we = W / 2 * profile(te, head, ped), e = Math.max(0.004, D * (F.eyeSize ?? 0.12)), ex = xAt(te), ey = he * 0.3;
  for (const s of [-1, 1]) {
    const z = s * (we * 1.02 + 0.0005), ring = rgb(F.eyeRim ?? '#e8dca0'), pupil = rgb(F.eye ?? '#1a1a1a');
    B.tri('ceramic', [[ex - e, ey - e, z], [ex + e, ey - e, z], [ex + e, ey + e, z]], [[0, 0], [1, 0], [1, 1]], [ring, ring, ring]);
    B.tri('ceramic', [[ex - e, ey - e, z], [ex + e, ey + e, z], [ex - e, ey + e, z]], [[0, 0], [1, 1], [0, 1]], [ring, ring, ring]);
    const p = e * 0.55, zz = z + s * 0.0006;
    B.tri('ceramic', [[ex - p, ey - p, zz], [ex + p, ey - p, zz], [ex + p, ey + p, zz]], [[0, 0], [1, 0], [1, 1]], [pupil, pupil, pupil]);
    B.tri('ceramic', [[ex - p, ey - p, zz], [ex + p, ey + p, zz], [ex - p, ey + p, zz]], [[0, 0], [1, 1], [0, 1]], [pupil, pupil, pupil]);
  }
  // barbels: thin cards hanging from the mouth
  for (let i = 0; i < (F.barbels ?? 0); i++) {
    const s = i % 2 ? 1 : -1, bl = (F.barbelLen ?? 0.08) * L, k = shade(F.back, 0.8), y0 = -D * 0.08 - (i >> 1) * D * 0.04;
    B.tri('skin', [[x0 - 0.01 * L, y0, s * W * 0.12], [x0 - 0.01 * L, y0 - 0.006, s * W * 0.12], [x0 - bl * 0.5, y0 - bl * 0.8, s * (W * 0.25 + bl * 0.3)]], [[0, 0], [0, 1], [1, 0.5]], [k, k, k]);
  }
  return B;
}

/** Crayfish: a segmented tail, a head shell, two claws, legs, feelers and a tail fan — lying nose +x. */
function buildCrayfish(F) {
  const B = makeBuilder(), L = F.len, col = F.back, dk = shade(col, 0.7), u = L / 1.5;   // nose of the feelers to the tail fan = len
  buildParts(B, [
    { k: 'ball', r: u * 0.16, sx: 1.9, sy: 0.75, sz: 1, n: 6, m: 4, cell: 'shell', col, at: [u * 0.18, 0, 0] },                    // head + thorax
    { k: 'lathe', prof: [[u * 0.12, 0], [u * 0.11, u * 0.12], [u * 0.09, u * 0.24], [u * 0.07, u * 0.34], [u * 0.04, u * 0.42]], n: 6, cell: 'shell', col, sz: 0.7, rot: [0, 0, Math.PI / 2], at: [u * 0.0, 0, 0] },
    { k: 'tri', p: [[-u * 0.42, 0, 0], [-u * 0.56, 0, -u * 0.1], [-u * 0.56, 0, u * 0.1]], cell: 'fin', col: F.belly },                      // tail fan
    { k: 'tri', p: [[-u * 0.42, 0, 0], [-u * 0.52, 0, -u * 0.16], [-u * 0.5, 0, -u * 0.04]], cell: 'fin', col: dk },
    { k: 'tri', p: [[-u * 0.42, 0, 0], [-u * 0.5, 0, u * 0.04], [-u * 0.52, 0, u * 0.16]], cell: 'fin', col: dk },
    ...[-1, 1].map(s => [
      { k: 'stem', a: [u * 0.42, 0, s * u * 0.05], b: [u * 0.58, 0, s * u * 0.16], r: u * 0.025, cell: 'shell', col: dk },          // arm
      { k: 'ball', r: u * 0.07, sx: 1.8, sy: 0.6, n: 5, m: 3, cell: 'shell', col, at: [u * 0.7, 0, s * u * 0.2], rot: [0, -s * 0.4, 0] },
      { k: 'tri', p: [[u * 0.78, 0, s * u * 0.2], [u * 0.92, 0, s * u * 0.25], [u * 0.86, 0, s * u * 0.18]], cell: 'shell', col: dk },
      { k: 'stem', a: [u * 0.48, u * 0.02, s * u * 0.02], b: [u * 0.95, u * 0.04, s * u * 0.3], r: u * 0.006, cell: 'skin', col: dk, sides: 3 },  // feeler
      ...[0, 1, 2].map(i => ({ k: 'stem', a: [u * (0.26 - i * 0.07), -u * 0.03, s * u * 0.08], b: [u * (0.24 - i * 0.08), -u * 0.06, s * u * 0.2], r: u * 0.008, cell: 'shell', col: F.belly, sides: 3 })),
    ]),
  ]);
  return B;
}
/** Mussel: two dark shell halves, a little open, nose +x. */
function buildMussel(F) {
  const B = makeBuilder(), L = F.len, col = F.back, inner = F.belly;
  buildParts(B, [
    { k: 'ball', r: L / 2, sx: 1, sy: 0.22, sz: 0.48, n: 8, m: 3, cell: 'shell', col, top: inner, at: [0, L * 0.07, 0], rot: [0.12, 0, 0] },
    { k: 'ball', r: L / 2, sx: 1, sy: 0.22, sz: 0.48, n: 8, m: 3, cell: 'shell', col: shade(col, 1.3), top: inner, at: [0, L * 0.06, 0], rot: [Math.PI - 0.12, 0, 0] },
  ]);
  return B;
}

const cache = new Map();
/** One fish as a BufferGeometry (cached): nose +x, back +y, centred, F.len metres long (× scale). */
export function fishGeometry(id, { scale = 1 } = {}) {
  const key = id + ':' + scale;
  if (!cache.has(key)) {
    const F = LOOK.fish[id]; if (!F) throw new Error(`biomekit fish: no look for "${id}" (data/fish-look.json)`);
    const B = F.shape === 'crayfish' ? buildCrayfish(F) : F.shape === 'mussel' ? buildMussel(F) : buildFish(F);
    const g = toGeometry(B, { fish: id });
    if (scale !== 1) { g.scale(scale, scale, scale); g.computeBoundingBox(); g.computeBoundingSphere(); }
    cache.set(key, g);
  }
  return cache.get(key);
}
/** A ready mesh (for a review page or a single held fish). */
export const makeFish = (id, opt) => new THREE.Mesh(fishGeometry(id, opt), fishMaterial());
