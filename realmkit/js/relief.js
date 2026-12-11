// Realm Kit — the shape of a province's ground (its "relief"), as height above the province's own floor.
//
// Every kind is split in two parts so a huge realm stays cheap and exact:
//   'macro'  the broad shape (every noise octave with a wavelength ≥ cut). Stored on the realm's plan grid, so the
//            rivers and lakes are found on it; drawn from that grid (smoothly interpolated).
//   'fine'   everything smaller (octaves < cut, down to the sampling spacing: far ground skips what it cannot show)
//            plus the shaped features that must stay crisp at any distance — dunes, mesas and buttes, slot canyons,
//            karst towers, granite domes, lava ridges. Worked out on the spot wherever the ground is wanted.
// macro + fine at full detail is the province's whole relief.
//
//   reliefAt(P, N, x, z, part, minWave, cut, ctx) → metres     P: province, N: noises (makeReliefNoise),
//                                                               ctx: { river (m to the nearest channel), vf (fine relief share: 1, less on eroded valley floors) }
//   RELIEF_KINDS   the kinds a province may use (data/provinces.json relief.kind); add one with registerRelief(kind, fn)
import { makeNoise, worley, smooth, clamp } from './noise.js';

export function makeReliefNoise(seed) {
  return { a: makeNoise(seed), b: makeNoise(seed + 101), c: makeNoise(seed + 202), w1: worley(seed + 303), w2: worley(seed + 404), w3: worley(seed + 505) };
}

/** A fractal sum split by wavelength: only the octaves with lo ≤ wavelength < hi are added; the weights are those of
 *  the whole sum, so the two halves add up to it exactly. Returns roughly -1..1 for the whole. */
export function band(n, x, z, wave, lo, hi, gain = 0.5, oct = 12) {
  let a = 1, w = wave, s = 0, tot = 0;
  for (let o = 0; o < oct; o++) {
    if (w >= lo && w < hi) s += a * n.n2(x / w + o * 17.3, z / w - o * 9.1);
    tot += a; a *= gain; w /= 2;
    if (w < lo) { for (let k = o + 1; k < oct; k++) { tot += a; a *= gain; } break; }
  }
  return s / (tot * 0.6);
}
/** (W1b: sharpness 2 everywhere, was 1.9: v² instead of a power — the world grid makes ~10 M of these)
 *  Ridged mountains split the same way (octaves shorter than cut scaled by fineMul). Each octave is weighted by the one above it (detail gathers on the crests),
 *  so the octaves above the band are worked out too but not added. 0..1 for the whole.
 *  fill (S2c): the octaves too fine for the spacing (shorter than lo) are not dropped but replaced by their AVERAGE
 *  (fading over one octave), so far ground keeps its height: ridged octaves only ever add, and leaving them out sank
 *  far mountains by ~12 m on average and peaks by ~40 m (owner 2026-12-10: "a mountain rises out of the ground" as
 *  you come near, trees floating). Only the drawing calls fill; the broad / fine split (macro + fine) does not. */
const RIDGE_MEAN = new Map();
export function ridgeMean(n, sharp) {
  let m = RIDGE_MEAN.get(sharp);
  if (!m) {
    let sv = 0, sc = 0; const K = 4096;
    for (let k = 0; k < K; k++) { const v = Math.pow(1 - Math.abs(n.n2(k * 0.731 + 0.13, k * 0.377 - 4.1)), sharp); sv += v; sc += clamp(v * 1.7, 0, 1); }
    m = { v: sv / K, c: sc / K }; RIDGE_MEAN.set(sharp, m);
  }
  return m;
}
export function ridgedBand(n, x, z, wave, lo, hi, oct = 11, sharp = 2, gain = 0.43, cut = 0, fineMul = 1, fill = false) {
  let a = 1, w = wave, s = 0, tot = 0, prev = 1;
  const M = fill ? ridgeMean(n, sharp) : null;
  for (let o = 0; o < oct; o++) {
    const f = M ? smooth(lo * 0.5, lo, w) : (w < lo ? 0 : 1);       // how much of this octave the spacing can draw
    if (f <= 0) {
      if (!M) break;
      // the rest of the octaves at their average: the first one weighted by the real octave above it
      for (let k = o; k < oct && w < hi; k++) { s += M.v * a * prev * (w < cut ? fineMul : 1); prev = M.c; a *= gain; w /= 2; }
      break;
    }
    let v = 1 - Math.abs(n.n2(x / w + o * 31.7, z / w + o * 11.3));
    v = sharp === 2 ? v * v : Math.pow(v, sharp);
    if (f < 1) v = M.v + (v - M.v) * f;
    if (w < hi) s += v * a * prev * (w < cut ? fineMul : 1);     // octaves under cut scaled (eroded valley floors calmer)
    tot += a; prev = clamp(v * 1.7, 0, 1); a *= gain; w /= 2;
  }
  let t2 = 0, a2 = 1; for (let o = 0; o < oct; o++) { t2 += a2; a2 *= gain; }
  return s / t2;
}
/** C1 (owner 2026-12-10: "a flat vertical face with a rounded top and a rounded foot"): a cliff's cross-section over
 *  its riser, u 0..1 (foot → top) → 0..1 of its height. A concave talus apron (cubic, ~35% of the width carrying ~18%
 *  of the height), a straight face (the steepest part, ~1.55× the riser's mean slope, ONE plane), a convex rounded lip
 *  (cubic, the top ~18% of the width). C1-continuous: no kink at the joins, flat at both ends (ledges meet it smoothly).
 *  Replaces the smoothstep every riser used (an S-curve with no face: cliffs read as draped sheets). */
const CP_A = 0.35, CP_B = 0.82, CP_M = 1 / (CP_A / 3 + (CP_B - CP_A) + (1 - CP_B) / 3), CP_HA = CP_M * CP_A / 3, CP_HB = CP_HA + CP_M * (CP_B - CP_A);
export function cliffProfile(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < CP_A) { const t = u / CP_A; return CP_HA * t * t * t; }
  if (u < CP_B) return CP_HA + CP_M * (u - CP_A);
  const t = (1 - u) / (1 - CP_B); return 1 - (1 - CP_HB) * t * t * t;
}
/** Hard steps (rock strata) with a short steep riser: the walls of mesas and canyons (C1: each riser in the cliff profile). */
export const strata = (h, step, sharp = 0.18) => { const k = Math.floor(h / step), f = h / step - k; return (k + cliffProfile((f - (1 - sharp)) / sharp)) * step; };

/** The red canyons' slot-canyon maze and buttes: the noise read once (cell edges, butte cells) … */
const CPARTS = new Float64Array(3);
function canyonParts(N, x, z) {
  const wx = x + 120 * N.b.n2(x / 700, z / 700), wz = z + 120 * N.b.n2(x / 700 + 9, z / 700 - 4);
  const [c1, c2] = N.w1.f12(wx / 1100, wz / 1100);
  const [m1, , mid] = N.w2.f12(x / 520, z / 520);
  CPARTS[0] = c2 - c1; CPARTS[1] = m1; CPARTS[2] = mid; return CPARTS;
}
/** … and the walls at a detail of lo. */
function canyonWalls(R, parts, lo) {
  const e = parts[0], m1 = parts[1], mid = parts[2];
  // the walls get at least ~1.5 sample spacings of width (lo): sharp up close, no saw-tooth fences further out
  const pad = 1.5 * lo;
  // S2c: the wall widens INTO the canyon (its rim stays where it is: far canyons kept their width and their rims
  // spilled downward, so trees on the rim floated until you came near)
  const cut1 = 1 - smooth(0.025 - pad / 1100, 0.085, e);
  // buttes and mesas standing up out of the plateau
  const butte = mid < 0.3 ? 1 - smooth(0.16 + mid * 0.25, 0.2 + mid * 0.25 + pad / 520, m1) : 0;
  const up = butte * (60 + 140 * mid / 0.3);
  // the band risers get at least ~2.5 sample spacings of width (a riser thinner than the spacing is a saw-tooth
  // fence): how many bands the wall climbs over how wide it is, so far off a wall becomes one clean slope
  const shC = clamp(1.25 * lo * (R.amp * 1.5 / 14) / (66 + pad), 0.18, 1), shB = clamp(1.25 * lo * (up / 18) / (21 + pad), 0.18, 1);
  return strata(up, 18, shB) - strata(R.amp * 1.5 * cut1, 14, shC);
}
const KINDS = {
  rolling(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * band(N.a, x, z, R.wave, cut, 1e9);
    return R.amp * band(N.a, x, z, R.wave, lo, cut) + R.fine * band(N.b, x, z, 48, lo, 1e9, 0.55, 4);
  },
  hills(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * (0.6 * band(N.a, x, z, R.wave, cut, 1e9) + 0.9 * (ridgedBand(N.c, x, z, R.wave * 1.3, cut, 1e9) - 0.25));
    return R.amp * (0.6 * band(N.a, x, z, R.wave, lo, cut) + 0.9 * ridgedBand(N.c, x, z, R.wave * 1.3, lo, cut, 11, 2, 0.43, 0, 1, true)) + R.fine * band(N.b, x, z, 48, lo, 1e9, 0.55, 4);
  },
  marsh(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * band(N.a, x, z, R.wave, cut, 1e9) - 4.5 * smooth(0.15, 0.5, N.b.fbm(x / R.wave, z / R.wave, 2));
    return R.fine * band(N.b, x, z, 30, lo, 1e9, 0.5, 3);
  },
  dunes(P, N, x, z, part, lo, cut, ctx) {
    const R = P.relief;
    if (part === 'macro') return R.draa * band(N.a, x, z, 2600, cut, 1e9);
    // transverse dunes: a gentle windward slope and a steep slip face, crests bending, heights varying in long swells
    const ang = 0.5 + 0.25 * N.b.n2(x / 9000, z / 9000);
    const u = (x * Math.cos(ang) + z * Math.sin(ang)) / R.wave, v = (-x * Math.sin(ang) + z * Math.cos(ang)) / R.wave;
    const bend = 0.55 * N.a.fbm(v * 0.35, u * 0.12, 2) + 0.18 * N.c.n2(v * 1.3, u * 0.4);
    const p = u + bend, f = p - Math.floor(p);
    const shape = f < 0.78 ? Math.pow(f / 0.78, 1.6) : Math.pow((1 - f) / 0.22, 1.2) * 0.999;    // slip face on the lee side
    const swell = 0.45 + 0.55 * smooth(-0.6, 0.7, N.b.fbm(x / 1800, z / 1800, 2));
    const far = ctx?.river ?? 1e9;
    return R.amp * shape * swell * smooth(40, 200, far) + R.draa * band(N.a, x, z, 2600, lo, cut) + R.fine * band(N.b, x, z, 12, lo, 1e9, 0.5, 2);
  },
  canyonlands(P, N, x, z, part, lo, cut, ctx) {
    const R = P.relief;
    if (part === 'macro') return R.amp * 0.35 * band(N.a, x, z, R.wave * 3, cut, 1e9);
    const h = R.amp * 0.35 * band(N.a, x, z, R.wave * 3, lo, cut) + canyonWalls(R, canyonParts(N, x, z), lo);
    return h + R.fine * band(N.c, x, z, 40, lo, 1e9, 0.55, 3);
  },
  inselbergs(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * band(N.a, x, z, R.wave, cut, 1e9);
    let h = R.amp * band(N.a, x, z, R.wave, lo, cut) + R.fine * band(N.b, x, z, 40, lo, 1e9, 0.5, 3);
    // lone granite domes (bornhardts) rising sheer from the plain
    const [d1, , id] = N.w1.f12(x / 2300, z / 2300);
    if (id < 0.32) {
      const r = 0.1 + id * 0.35, t = d1 / r;
      if (t < 1.25) {
        const H = 110 + 260 * (id / 0.32);
        const dome = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(t, 1), 2.6)));
        h += H * dome * (0.85 + 0.15 * N.c.n2(x / 60, z / 60)) + (t < 1.25 ? 6 * (1 - smooth(1, 1.25, t)) : 0);
      }
    }
    return h;
  },
  plateau(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * band(N.a, x, z, R.wave, cut, 1e9) - 5 * smooth(0.35, 0.6, N.c.fbm(x / 900, z / 900, 2));
    let h = R.amp * band(N.a, x, z, R.wave, lo, cut) + R.fine * band(N.b, x, z, 40, lo, 1e9, 0.55, 3);
    // tors: knuckles of bare rock on the open top
    const [t1, , tid] = N.w2.f12(x / 380, z / 380);
    if (tid < 0.18) h += strata(16 * (1 - smooth(0.05, 0.14, t1)), 5, clamp(1.25 * lo * 3.2 / 34, 0.3, 1));
    return h;
  },
  alpine(P, N, x, z, part, lo, cut, ctx) {
    const R = P.relief;
    // ridged mountains over broad glacial valley floors (the low parts of the ridged sum stay smooth)
    if (part === 'macro') return R.amp * (ridgedBand(N.a, x, z, R.wave, cut, 1e9) - 0.3);
    return R.amp * ridgedBand(N.a, x, z, R.wave, Math.max(4, lo * 2.5), cut, 11, 2, 0.43, 0, 1, true) * (ctx?.vf ?? 1) + R.fine * band(N.b, x, z, 32, lo, 1e9, 0.55, 3);
  },
  kettles(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') { const v = band(N.a, x, z, R.wave, cut, 1e9); return R.amp * (v - 0.6 * Math.abs(N.b.n2(x / (R.wave * 0.6), z / (R.wave * 0.6)))); }
    return R.amp * band(N.a, x, z, R.wave, lo, cut) + R.fine * band(N.c, x, z, 36, lo, 1e9, 0.55, 3);
  },
  lava(P, N, x, z, part, lo, cut) {
    const R = P.relief;
    if (part === 'macro') return R.amp * band(N.a, x, z, R.wave, cut, 1e9);
    // ropey flows: low ridges that run in tongues
    const flows = ridgedBand(N.c, x * 1.7, z, 260, Math.max(lo, 8), 1e9, 5, 3, 0.43, 0, 1, true);
    return R.amp * band(N.a, x, z, R.wave, lo, cut) + 9 * flows + R.fine * band(N.b, x, z, 24, lo, 1e9, 0.6, 3);
  },
  karst(P, N, x, z, part, lo, cut, ctx) {
    const R = P.relief;
    if (part === 'macro') return 8 * band(N.a, x, z, 1500, cut, 1e9);
    let h = 8 * band(N.a, x, z, 1500, lo, cut) + R.fine * band(N.b, x, z, 30, lo, 1e9, 0.55, 3);
    // tower karst: steep limestone pillars with rounded, jungle-capped tops
    const wx = x + 40 * N.c.n2(x / 200, z / 200), wz = z + 40 * N.c.n2(x / 200 + 7, z / 200 + 3);
    const [d1, , id] = N.w1.f12(wx / R.wave, wz / R.wave);
    if (id < 0.62) {
      const r = 0.24 + 0.14 * id, t = d1 / r;
      if (t < 1) {
        const H = R.amp * (0.35 + 0.65 * Math.pow(id / 0.62, 0.8));
        const tower = Math.pow(1 - Math.pow(t, 7), 0.45) * (1 - 0.12 * t * t);
        const keep = smooth(30, 120, ctx?.river ?? 1e9);
        h += H * tower * keep * (0.9 + 0.1 * N.b.n2(x / 25, z / 25));
      }
    }
    return h;
  },
};
// W1: the whole relief at one detail (the world grid and the far view past the edge) in one pass — the same as
// 'macro' (cut = lo) + 'fine' (lo, cut = lo), without working the ridged octaves out twice
const WHOLE = {
  hills(P, N, x, z, lo) { const R = P.relief; return R.amp * (0.6 * band(N.a, x, z, R.wave, lo, 1e9) + 0.9 * (ridgedBand(N.c, x, z, R.wave * 1.3, lo, 1e9, 11, 2, 0.43, 0, 1, true) - 0.25)) + R.fine * band(N.b, x, z, 48, lo, 1e9, 0.55, 4); },
  alpine(P, N, x, z, lo) { const R = P.relief; return R.amp * (ridgedBand(N.a, x, z, R.wave, lo, 1e9, 11, 2, 0.43, 0, 1, true) - 0.3) + R.fine * band(N.b, x, z, 32, lo, 1e9, 0.55, 3); },
};
export const RELIEF_KINDS = Object.keys(KINDS);
export function registerRelief(kind, fn) { KINDS[kind] = fn; if (!RELIEF_KINDS.includes(kind)) RELIEF_KINDS.push(kind); }

export function reliefAt(P, N, x, z, part, minWave, cut, ctx) {
  if (part === 'whole') { const f = WHOLE[P.relief.kind]; return f ? f(P, N, x, z, minWave) : KINDS[P.relief.kind](P, N, x, z, 'macro', minWave, minWave, ctx) + KINDS[P.relief.kind](P, N, x, z, 'fine', minWave, minWave, ctx); }
  return KINDS[P.relief.kind](P, N, x, z, part, minWave, cut, ctx);
}
