// Realm Kit — the height of the ground anywhere, from the layout (and, once found, the water).
//
//   const shape = createShape(L, seed)
//   shape.buildMass(n)                 the mountain-mass grid (n × n over the realm; ranges, passes, the wall edges),
//                                      blurred so ranges end smoothly where three regions meet
//   shape.macroAt(x, z)                the broad shape only (rivers and lakes are found on it)
//   shape.heightAt(x, z, minWave)      the ground: broad + fine (features smaller than minWave left out: far ground
//                                      sampled every 64 m asks for minWave 128) + carved rivers, lakes and oases
//   shape.setWater(W)                  hand the found water (js/water.js) to the carving
//   shape.regionAt(x, z, out)          nearest regions + border distances (layout.js regionLookup)
//   shape.provWeights(x, z, out)       the provinces' shares at a point (out: { n, prov[4], w[4] })
//
// Units: metres, x east, z south, y up; the realm spans [0, size] on x and z; sea level 0. It answers anywhere,
// also far outside the realm (the far view): the regions run on past the edge.
import { makeNoise, subSeed, smooth, clamp, lerp } from './noise.js';
import { PROVINCES } from './provinces.js';
import { makeReliefNoise, reliefAt, ridgedBand, band } from './relief.js';
import { regionLookup, newLookupOut, pairOf } from './layout.js';
import { erodeGrid, localRelief, minFilter, makeErosionLookup } from './erosion.js';

const BLEND = { soft: 1500, coast: 2600, sea: 3000, range: 2200 };

export function createShape(L, seed) {
  const S = L.size, seeds = L.seeds;
  const look = regionLookup(L, seed);
  const RN = makeReliefNoise(subSeed(seed, 'relief'));
  const MN = makeNoise(subSeed(seed, 'mass'));
  const EN = makeNoise(subSeed(seed, 'edges'));
  const cutFor = cell => cell * 4;
  let mass = null, mn = 0, mcell = 1, CUT = 256;
  let water = null;
  let ero = null, erosionAt = () => 0;
  const o = newLookupOut();

  /** The two altitudes across one border and how far between them this point sits (0 = the other side, 1 = ours). */
  function share(k, pr, x, z, lo = 2) {
    const kind = pr ? pr.kind : 'soft';
    let W, b = o.b[k];
    if (kind === 'cliff' || kind === 'seacliff') {
      W = pr.width;
      // the escarpment wanders (bays and spurs a few hundred metres deep, gullies), the same shift seen from both sides
      const sign = o.id[0] === pr.a ? 1 : -1;
      b += sign * (420 * MN.fbm(x / 2900, z / 2900, 3) + (lo < 130 ? 70 * MN.fbm(x / 260, z / 260, 2) : 0) + (lo < 16 ? 12 * MN.n2(x / 33, z / 33) : 0));
      // a stair of cliff bands with ledges between (mirrored about the middle, so both sides agree)
      const v = clamp(b / W, -1, 1), a = Math.abs(v) * pr.bands, kk = Math.floor(a), f = a - kk;
      const sheer = Math.min(1, Math.max(pr.sheer, 1.5 * lo * pr.bands / W));
      const g = Math.min(1, (kk + smooth(1 - sheer, 1, f)) / pr.bands);
      return 0.5 + 0.5 * Math.sign(v) * g;
    } else W = BLEND[kind] ?? 1500;
    return smooth(-W, W, b);
  }

  function altAt(x, z, lo = 2) {
    const s0 = seeds[o.id[0]];
    let num = s0.alt, den = 1;
    for (let k = 1; k < o.n; k++) {
      const pr = pairOf(L, o.id[0], o.id[k]);
      const t = clamp(share(k, pr, x, z, lo), 0.02, 1);
      if (t >= 0.999) continue;
      const w = (1 - t) / t;
      num += w * seeds[o.id[k]].alt; den += w;
    }
    return num / den;
  }

  /** Mountain mass at a point from the ranges along its region's borders and the wall edges (raw: steps where three
   *  regions meet; buildMass blurs it). */
  function rawMass(x, z) {
    let m = 0;
    for (let k = 1; k < o.n; k++) {
      const pr = pairOf(L, o.id[0], o.id[k]);
      if (!pr || pr.kind !== 'range') continue;
      const t = o.b[k] / pr.half;
      if (t >= 1) continue;
      let v = pr.peak * Math.pow(1 - t, 1.35) * (0.8 + 0.35 * MN.fbm(x / 6000 + pr.id * 7, z / 6000, 2));
      for (const p of pr.passes) { const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); if (d2 < 9) v *= 1 - p.depth * Math.exp(-d2); }
      if (v > m) m = v;
    }
    return m;
  }
  /** The great ranges along the brief's "wall" sides (smooth by themselves; continue past the edge). */
  function wallMass(x, z) {
    let m = 0;
    const E = L.brief.edges;
    for (const [side, d] of [['west', x], ['east', S - x], ['north', z], ['south', S - z]]) {
      if (E[side] !== 'wall') continue;
      const dd = d - 900 * EN.fbm((side === 'west' || side === 'east' ? z : x) / 5000, side.length, 3);
      const v = 2100 * smooth(4200, 300, dd);
      if (v > m) m = v;
    }
    return m;
  }
  function volcanoAt(x, z) {
    let h = 0;
    for (const v of L.volcanoes) {
      const d = Math.hypot(x - v.x, z - v.z);
      if (d >= v.r) continue;
      const t = d / v.r, rim = v.crater / v.r;
      const ang = Math.atan2(z - v.z, x - v.x);
      const gully = 1 - 0.08 * Math.abs(MN.n2(Math.cos(ang) * 6, Math.sin(ang) * 6 + t * 3));
      let c = t < rim ? Math.pow(1 - rim, 1.9) - 0.42 * (1 - (t / rim) ** 2) * (1 - rim) : Math.pow(1 - t, 1.9);
      h = Math.max(h, v.h * c * gully);
    }
    return h;
  }

  function buildMass(n) {
    mn = n; mcell = S / n; CUT = cutFor(mcell);
    const raw = new Float32Array(n * n);
    // passes sit ON the range's real border (warped Voronoi): collect each range's border cells, then put its passes at
    // even spacing along them (the layout's guesses from the seeds can land off the range entirely)
    const border = new Map();
    for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) {
      const x = (i + 0.5) * mcell, z = (j + 0.5) * mcell;
      look(x, z, o);
      for (let k = 1; k < o.n; k++) {
        if (o.b[k] > mcell * 1.5) continue;
        const pr = pairOf(L, o.id[0], o.id[k]);
        if (pr && pr.kind === 'range') { let a = border.get(pr); if (!a) border.set(pr, a = []); a.push([x, z]); }
      }
    }
    for (const [pr, cells] of border) {
      if (!pr.passes.length || cells.length < 6) continue;
      const A = seeds[pr.a], B = seeds[pr.b], tx = -(B.z - A.z), tz = B.x - A.x;
      cells.sort((p, q) => (p[0] * tx + p[1] * tz) - (q[0] * tx + q[1] * tz));
      const m = pr.passes.length;
      pr.passes.forEach((p, k) => { const c = cells[Math.floor(cells.length * (m === 1 ? 0.5 : k ? 0.7 : 0.3))]; p.x = c[0]; p.z = c[1]; });
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * mcell, z = (j + 0.5) * mcell;
      look(x, z, o);
      raw[j * n + i] = rawMass(x, z);
    }
    // separable blur, radius ~ 3 cells
    const R = Math.max(2, Math.round(260 / mcell)), ker = [];
    let ks = 0; for (let k = -R; k <= R; k++) { const w = Math.exp(-(k * k) / (R * R * 0.5)); ker.push(w); ks += w; }
    const tmp = new Float32Array(n * n); mass = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * raw[j * n + clamp(i + k, 0, n - 1)]; tmp[j * n + i] = s / ks; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * tmp[clamp(j + k, 0, n - 1) * n + i]; mass[j * n + i] = s / ks; }
    return mass;
  }
  function massAt(x, z) {
    if (!mass) return 0;
    const fx = clamp(x / mcell - 0.5, 0, mn - 1.001), fz = clamp(z / mcell - 0.5, 0, mn - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = mass[j * mn + i], b = mass[j * mn + i + 1], c = mass[(j + 1) * mn + i], d = mass[(j + 1) * mn + i + 1];
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);           // smooth between cells (no creases)
    return (a + (b - a) * su) * (1 - sv) + (c + (d - c) * su) * sv;
  }

  const pw = { n: 0, prov: new Array(4), w: new Float64Array(4) };
  function provWeights(x, z, out = pw) {
    out.n = 0;
    const add = (p, w) => { for (let k = 0; k < out.n; k++) if (out.prov[k] === p) { out.w[k] += w; return; } out.prov[out.n] = p; out.w[out.n++] = w; };
    add(seeds[o.id[0]].prov, 1);
    for (let k = 1; k < o.n; k++) {
      const p = seeds[o.id[k]].prov;
      const pr = pairOf(L, o.id[0], o.id[k]);
      const W = pr && (pr.kind === 'cliff' || pr.kind === 'seacliff') ? pr.width : 320;
      const w = 1 - smooth(0, W, o.b[k]);
      if (w > 0.001) add(p, w);
    }
    let s = 0; for (let k = 0; k < out.n; k++) s += out.w[k];
    for (let k = 0; k < out.n; k++) out.w[k] /= s;
    return out;
  }

  function mountains(x, z, lo, hi, fineMul = 1, fill = false) {
    const m = Math.max(massAt(x, z), wallMass(x, z) * 1.15);
    if (m < 1) return 0;
    // the ridges are warped so they branch into spurs and bend round, instead of running as even ripples
    const wx = x + 900 * MN.fbm(x / 3800 + 11, z / 3800, 3), wz = z + 900 * MN.fbm(x / 3800 - 7, z / 3800 + 5, 3);
    const R = ridgedBand(MN, wx, wz, 5600, lo, hi, 11, 2.0, 0.45, CUT, fineMul, fill);
    const base = hi >= 1e8 ? 0.3 : 0;          // the flat share belongs to the broad part
    return m * (base + 0.85 * R);
  }

  function macroAt(x, z) {
    look(x, z, o);
    let h = altAt(x, z, CUT) + mountains(x, z, CUT, 1e9) + volcanoAt(x, z) + erosionAt(x, z);
    const P = provWeights(x, z);
    for (let k = 0; k < P.n; k++) h += P.w[k] * reliefAt(PROVINCES[P.prov[k]], RN, x, z, 'macro', CUT, CUT, null);
    return h;
  }

  const ctx = { river: 1e9, vf: 1 };
  function heightAt(x, z, minWave = 2) {
    look(x, z, o);
    const lo = Math.max(minWave, 2);
    // eroded valleys (the cut deeper than ~20 m) lose most of the fine ridged detail: calm floors and aprons, crisp ridges
    const e = erosionAt(x, z);
    ctx.vf = e < -20 ? 1 - 0.55 * smooth(20, 220, -e) : 1;
    let h = altAt(x, z, lo) + mountains(x, z, Math.max(4, lo * 2.5), 1e9, ctx.vf, true) + volcanoAt(x, z) + e;      // only octaves the spacing can draw (no needles far off)
    const near = water ? water.near(x, z) : null;
    ctx.river = near ? near.d - near.w : 1e9;
    const P = provWeights(x, z);
    for (let k = 0; k < P.n; k++) {
      const pv = PROVINCES[P.prov[k]];
      h += P.w[k] * (reliefAt(pv, RN, x, z, 'macro', CUT, CUT, ctx) + reliefAt(pv, RN, x, z, 'fine', lo, CUT, ctx));
    }
    if (water) h = water.carve(h, x, z, near, lo);
    return h;
  }

  /** The broad shape at every plan cell centre (before erosion) and the region each cell belongs to. */
  function sampleMacro(n) {
    const cell = S / n, H = new Float32Array(n * n), region = new Int32Array(n * n), cliff = new Float32Array(n * n);
    const keep = erosionAt; erosionAt = () => 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i; H[k] = macroAt((i + 0.5) * cell, (j + 0.5) * cell); region[k] = o.id[0];
      // how far outside the nearest cliff / sea-cliff band this cell is (m; ≤ 0 inside it)
      let c = 1e9;
      for (let q = 1; q < o.n; q++) { const pr = pairOf(L, o.id[0], o.id[q]); if (pr && (pr.kind === 'cliff' || pr.kind === 'seacliff')) c = Math.min(c, o.b[q] - pr.width); }
      cliff[k] = c;
    }
    erosionAt = keep;
    return { H, region, cliff, n, cell };
  }
  /** Erode the broad shape (js/erosion.js) and keep the correction; returns it. Where it acts: local relief (mountains,
   *  high hills) times the province's own erosion share (data/provinces.json "erosion", default 1; 0 for canyonlands,
   *  dunes, marsh, karst, inselbergs), and never within ~1 km of a cliff or sea-cliff border: escarpments and plateau
   *  rims keep their sheer steps (owner 2026-12-10: sharp edges are the point, rolling hills the failure). */
  function erode(G, opts = {}) {
    const { H, region, cliff, n, cell } = G, N = n * n;
    const rel = localRelief(H, n, Math.max(3, Math.round(1200 / cell)));
    const w = new Float32Array(N);
    // the cliff share spread ~700 m by a minimum filter: the border distances jump between neighbouring cells (the
    // nearest regions change), and no cell beside a cliff band may be cut
    let keepOut = null;
    if (cliff) { keepOut = new Float32Array(N); for (let k = 0; k < N; k++) keepOut[k] = smooth(500, 1400, cliff[k]); keepOut = minFilter(keepOut, n, Math.max(2, Math.round(700 / cell))); }
    for (let k = 0; k < N; k++) { const pv = PROVINCES[seeds[region[k]].prov]; w[k] = H[k] <= 0 ? 0 : smooth(60, 520, rel[k]) * (pv.erosion ?? 1) * (keepOut ? keepOut[k] : 1); }
    setErosionGrid(erodeGrid(H, n, cell, { weight: w, ...opts }), n);
    return ero;
  }
  function setErosionGrid(g, n) { ero = g; erosionAt = g ? makeErosionLookup(g, n, S / n) : () => 0; }

  return {
    buildMass, sampleMacro, erode, setErosionGrid, erosionAt: (x, z) => erosionAt(x, z),
    get erosionGrid() { return ero; }, macroAt, heightAt, massAt, provWeights,
    regionAt: (x, z, out) => look(x, z, out),
    lookup: () => o,
    setWater(W) { water = W; },
    get massGrid() { return mass; },
    setMassGrid(g, n) { mass = g; mn = n; mcell = S / n; CUT = cutFor(mcell); },
    get water() { return water; },
    get cut() { return CUT; },
  };
}
