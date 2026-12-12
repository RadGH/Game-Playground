// Realm Kit — the physics fields a realm is made from (W1, owner 2026-12-10: "I want to build dwarf-fortress type of
// worlds ... can our map generator be more like Dwarf Fortress?"). Nothing here is a province or a height to draw yet:
// it is the world's physics, worked out first, and everything else is DERIVED from it in physical order
// (js/heightfield.js: uplift → erosion → water → carving; js/layout.js: provinces from climate).
//
//   const F = makeFields(brief, seed)
//   F.lowAt(x, z)      the low, smooth part of the ground (m, sea level 0): crust (continent / ocean floor), the
//                      mountain mass of colliding plates (smooth), rifts, the sea-level shift — answers anywhere
//   F.massAt(x, z)     mountain mass (m): how high colliding plates push the ground (0 away from ranges)
//   F.tableAt(x, z)    tablelands: height of the hard caprock steps (escarpments; 0 off them) and how hard the rock
//                      is there ({ h, cap }: cap 0..1 = in the top hard layer)
//   F.tempAt(x, z, h)  temperature 0 (frozen) .. 1 (hot): latitude (a cold side per seed) minus altitude
//   F.rainAt(x, z)     rain 0 (desert) .. 1 (soaked): carried by the wind off the sea, wrung out climbing mountains
//                      (rain shadow behind them)
//   F.ranges           colliding plate borders: [{ id, a, b, peak, half, passes: [{ x, z, r, depth }] }]
//   F.volcanoes        [{ id, x, z, h, r, crater }]
//   F.preset, F.wind, F.seaShift, F.stats
//
// Plates: a jittered grid of plates over three realms each way (the world goes on past the edge: no frame), each
// continental or oceanic with a drift. Where two plates push together a range rises along their border (centred on it
// between two continents, set back inland where an ocean plate dives under a continent); where they pull apart a rift
// sinks; sliding past leaves nothing. Coasts are where the crust + noise crosses sea level, which is set as a share
// of the realm (brief.sea) — so continents, coasts and islands land anywhere, different every seed.
import { rng, subSeed, makeNoise, smooth, clamp } from './noise.js';
import { cliffProfile } from './relief.js';

/** World presets (brief.preset). 'random' (the default) picks one per seed. */
// W1b (owner 2026-12-10, lead review: "most maps are mostly sea, with ragged coasts"): the defaults are mostly land
// with a real coast on some sides; the archipelago stays a preset (asked for by name, never rolled). minIsland: land
// smaller than this (km²) sinks (no dust of islets off a coast); rough: how much the coast wanders at km scale.
export const PRESETS = Object.freeze({
  continent: { sea: 0.2, ranges: 0.8, tablelands: 0.4, islands: 0.05, crust: 0.72, minIsland: 2.5, rough: 0.1 },
  archipelago: { sea: 0.6, ranges: 0.35, tablelands: 0.15, islands: 1, crust: 0.38, minIsland: 0.08, rough: 0.25 },
  inland: { sea: 0, ranges: 0.75, tablelands: 0.5, islands: 0, crust: 0.85, minIsland: 2.5, rough: 0.1 },
  highlands: { sea: 0.08, ranges: 1, tablelands: 0.65, islands: 0, crust: 0.8, minIsland: 2.5, rough: 0.1 },
  coast: { sea: 0.3, ranges: 0.7, tablelands: 0.35, islands: 0.1, crust: 0.62, minIsland: 1.5, rough: 0.12 },
});
const PRESET_ROLL = ['continent', 'continent', 'coast', 'coast', 'inland', 'highlands'];

export function makeFields(brief, seed, pre = null) {
  const S = brief.size;
  const r = rng(subSeed(seed, 'fields'));
  const presetId = brief.preset && brief.preset !== 'random' && PRESETS[brief.preset] ? brief.preset : PRESET_ROLL[Math.floor(r() * PRESET_ROLL.length)];
  const P = { ...PRESETS[presetId] };
  if (brief.sea !== undefined && brief.sea !== null) P.sea = clamp(+brief.sea, 0, 0.85);
  if (brief.mountains !== undefined && brief.mountains !== null) P.ranges = clamp(P.ranges * (0.4 + 1.2 * brief.mountains), 0, 1.4);
  if (brief.tablelands !== undefined && brief.tablelands !== null) P.tablelands = clamp(+brief.tablelands, 0, 1);
  const NC = makeNoise(subSeed(seed, 'crust')), NW = makeNoise(subSeed(seed, 'plate-warp')), NT = makeNoise(subSeed(seed, 'table'));
  const NM = makeNoise(subSeed(seed, 'mass')), NK = makeNoise(subSeed(seed, 'climate'));

  // H0 (small realms): brief.calm { r: [r0, r1], at: [x, z] } — gentle home ground round the start: no range and no
  // tableland within r0 of it, rising to full strength at r1 (opt-in; small realms get it by default, js/layout.js)
  const CALM = brief.calm ? { x: (brief.calm.at || brief.center || [S / 2, S / 2])[0], z: (brief.calm.at || brief.center || [S / 2, S / 2])[1], r0: brief.calm.r[0], r1: brief.calm.r[1] } : null;
  const calmAt = (x, z) => (CALM ? smooth(CALM.r0, CALM.r1, Math.hypot(x - CALM.x, z - CALM.z)) : 1);
  // ------------------------------------------------------------------ plates
  const PS = 11000 * Math.pow(S / 32768, 0.4);          // a plate ~11 km across at 32 km (fantasy scale: a few per realm)
  const pc0 = Math.floor(-1.5 * S / PS) - 1, pc1 = Math.ceil(2.5 * S / PS) + 1, PW = pc1 - pc0 + 1;
  // W1b (owner: "long, high mountain ranges to cross", "some regions mountainous, some you can see far"): plates belong
  // to a few SUPERPLATES (~30 km apart at 32 km) that drift as one and share their crust. Inside one superplate plates
  // slide past each other (nothing rises); where two superplates push together their whole border — a chain of plate
  // borders tens of km long — rises as ONE range (Himalaya-style between two continents, a coastal range set back
  // inland where an ocean dives). Landmasses are whole superplates: big land, real coasts, few stray islands.
  const SPS = 2.8 * PS, sc0 = Math.floor(-1.5 * S / SPS) - 1, sc1 = Math.ceil(2.5 * S / SPS) + 1;
  const supers = [];
  for (let j = sc0; j <= sc1; j++) for (let i = sc0; i <= sc1; i++) {
    const a = r() * 6.2832, sp = 0.45 + 0.55 * r();
    supers.push({ id: supers.length, x: (i + 0.5 + (r() - 0.5) * 0.7) * SPS, z: (j + 0.5 + (r() - 0.5) * 0.7) * SPS, cont: r() < P.crust, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp });
  }
  const NSW = makeNoise(subSeed(seed, 'super-warp'));
  const superOf = (x, z) => {
    const wx = x + SPS * 0.18 * NSW.fbm(x / (SPS * 0.7), z / (SPS * 0.7), 3), wz = z + SPS * 0.18 * NSW.fbm(x / (SPS * 0.7) + 17.3, z / (SPS * 0.7) - 9.1, 3);
    let b = supers[0], bd = 1e30; for (const q of supers) { const d = (q.x - wx) ** 2 + (q.z - wz) ** 2; if (d < bd) { bd = d; b = q; } }
    return b;
  };
  const plates = [];
  for (let j = pc0; j <= pc1; j++) for (let i = pc0; i <= pc1; i++) {
    const x = (i + 0.5 + (r() - 0.5) * 0.8) * PS, z = (j + 0.5 + (r() - 0.5) * 0.8) * PS, a = r() * 6.2832, sp = 0.08 * r(), flip = r(), lift = r();
    const sup = superOf(x, z);
    plates.push({ id: plates.length, x, z, sup: sup.id, flip: flip < 0.1, cont: false, vx: sup.vx + Math.cos(a) * sp, vz: sup.vz + Math.sin(a) * sp, lift });
  }
  // a realm asked for mountains gets them: the superplate border crossing the realm the most is made to push
  // together (the highlands preset: the two longest) when it would not by itself
  { const cnt = new Map();
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
      const x = (i + 0.5) * S / 24, z = (j + 0.5) * S / 24, a = superOf(x, z), b = superOf(x + S / 24, z), c = superOf(x, z + S / 24);
      for (const o of [b, c]) if (o !== a) { const k = Math.min(a.id, o.id) + ':' + Math.max(a.id, o.id); cnt.set(k, (cnt.get(k) || 0) + 1); }
    }
    const top = [...cnt].sort((p, q) => q[1] - p[1]).slice(0, P.ranges >= 0.95 ? 2 : P.ranges > 0.3 ? 1 : 0);
    for (const [k] of top) {
      const [ia, ib] = k.split(':').map(Number), A = supers[ia], B = supers[ib];
      const sep = Math.hypot(B.x - A.x, B.z - A.z) || 1, nx = (B.x - A.x) / sep, nz = (B.z - A.z) / sep;
      if ((A.vx - B.vx) * nx + (A.vz - B.vz) * nz > 0.6) continue;
      const v = 0.45 + 0.35 * r();
      A.vx = nx * v; A.vz = nz * v; B.vx = -nx * v * 0.6; B.vz = -nz * v * 0.6;
      if (!A.cont && !B.cont) A.cont = true;
    }
    for (const p of plates) { const sp = supers[p.sup]; const d = Math.hypot(p.vx - sp.vx, p.vz - sp.vz); if (d > 0.1) { p.vx = sp.vx; p.vz = sp.vz; } p.cont = p.flip ? !sp.cont : sp.cont; }
  }
  const plateAt2 = (i, j) => (i < pc0 || j < pc0 || i > pc1 || j > pc1 ? null : plates[(j - pc0) * PW + (i - pc0)]);
  const WA = PS * 0.22, WF = 1 / (PS * 0.6);
  const pl = { a: 0, b: 0, d: 0, nx: 0, nz: 0 };
  /** The nearest two plates at a point (warped borders) and the distance to their border (m). */
  function plateLook(x, z) {
    const wx = x + WA * NW.fbm(x * WF, z * WF, 3), wz = z + WA * NW.fbm(x * WF + 31.4, z * WF - 17.2, 3);
    const ci = Math.floor(wx / PS), cj = Math.floor(wz / PS);
    let d1 = 1e30, d2 = 1e30, a = -1, b = -1;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const p = plateAt2(ci + di, cj + dj); if (!p) continue;
      const d = (p.x - wx) ** 2 + (p.z - wz) ** 2;
      if (d < d1) { d2 = d1; b = a; d1 = d; a = p.id; } else if (d < d2) { d2 = d; b = p.id; }
    }
    if (a < 0) { pl.a = pl.b = plates[0].id; pl.d = 1e9; return pl; }
    if (b < 0) b = a;
    const A = plates[a], B = plates[b], sep = Math.hypot(B.x - A.x, B.z - A.z) || 1;
    pl.a = a; pl.b = b; pl.d = (d2 - d1) / (2 * sep); pl.nx = (B.x - A.x) / sep; pl.nz = (B.z - A.z) / sep;
    return pl;
  }
  const keyAB = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  const borders = new Map();          // plate pair → { kind: range | rift | slide, ... }
  function borderOf(a, b) {
    const k = keyAB(a, b); let bo = borders.get(k);
    if (bo) return bo;
    const A = plates[Math.min(a, b)], B = plates[Math.max(a, b)];
    const sep = Math.hypot(B.x - A.x, B.z - A.z) || 1, nx = (B.x - A.x) / sep, nz = (B.z - A.z) / sep;
    const h = ((A.id * 73856093) ^ (B.id * 19349663)) >>> 0, u = (h % 1000) / 1000, u2 = ((h >>> 10) % 1000) / 1000;
    // W1b: plates of one superplate drift together (a slide); across two superplates the push is mostly the
    // superplates' own (judged between their centres), so a whole border rises alike: one long range
    const SA = supers[A.sup], SB = supers[B.sup];
    let conv = 0;
    if (SA !== SB) {
      const ss = Math.hypot(SB.x - SA.x, SB.z - SA.z) || 1;
      conv = 0.7 * ((SA.vx - SB.vx) * (SB.x - SA.x) + (SA.vz - SB.vz) * (SB.z - SA.z)) / ss + 0.3 * ((A.vx - B.vx) * nx + (A.vz - B.vz) * nz);
    }
    const hS = ((Math.min(SA.id, SB.id) * 83492791) ^ (Math.max(SA.id, SB.id) * 2971215073)) >>> 0, uS = (hS % 1000) / 1000;
    if (conv > 0.18 && (A.cont || B.cont)) {
      // owner 2026-12-10: "sharp terrain changes with mountains to cross in the distance": ranges stand 1.5–4 km high
      // (W1b: peaks well above the tree line), as wide as 5–9 km, alike along the whole superplate border (±12%)
      const s = smooth(0.18, 0.9, conv) * P.ranges;
      bo = { kind: 'range', a: A.id, b: B.id, peak: (1400 + 2700 * s) * (A.cont && B.cont ? 1.1 : 0.9) * (0.88 + 0.24 * u2), half: 2400 + 1500 * uS + 400 * u, rough: 0.55 + 0.45 * u2, arc: A.cont !== B.cont ? (A.cont ? -1 : 1) : 0, passes: [] };
      if (s < 0.08) bo.kind = 'slide';
    } else if (conv < -0.55) bo = { kind: 'rift', a: A.id, b: B.id, depth: 60 + 160 * u, half: 1400 + 800 * u2 };
    else bo = { kind: 'slide', a: A.id, b: B.id };
    borders.set(k, bo);
    return bo;
  }

  // ------------------------------------------------------------------ the fields grid (three realms each way)
  const FN = pre ? pre.FN : brief.fieldsGrid || 640, FX0 = -1.5 * S, FCELL = 4 * S / FN;
  const crust = pre ? null : new Float32Array(FN * FN), mass = pre ? pre.mass : new Float32Array(FN * FN);
  const low = pre ? pre.low : new Float32Array(FN * FN);
  const coastD = pre ? pre.coastD : new Float32Array(FN * FN).fill(1e6);      // W1b: metres to the coast (+ land, − sea)
  let ranges = [], TL, seaShift = 0, volcanoes = [], lowRaw = null;
  if (pre) ({ ranges, TL, seaShift, volcanoes } = pre.meta);
  // passes first: each range's border cells (inside the realm and a little past it), a saddle at 1–2 even spots
  const rangeCells = new Map();
  if (!pre) for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
    const x = FX0 + (i + 0.5) * FCELL, z = FX0 + (j + 0.5) * FCELL;
    const q = plateLook(x, z);
    if (q.a === q.b) continue;
    const bo = borderOf(q.a, q.b);
    if (bo.kind === 'range' && q.d < FCELL * 0.75 && x > -0.2 * S && z > -0.2 * S && x < 1.2 * S && z < 1.2 * S) { let a = rangeCells.get(bo); if (!a) rangeCells.set(bo, a = []); a.push([x, z]); }
  }
  for (const [bo, cells] of rangeCells) {
    if (cells.length < 4) continue;
    const A = plates[bo.a], B = plates[bo.b], tx = -(B.z - A.z), tz = B.x - A.x;
    cells.sort((p, q) => (p[0] * tx + p[1] * tz) - (q[0] * tx + q[1] * tz));
    const len = cells.length * FCELL, n = len > 9000 ? 2 : 1;
    for (let k = 0; k < n; k++) { const c = cells[Math.floor(cells.length * (n === 1 ? 0.35 + 0.3 * r() : k ? 0.68 + 0.1 * r() : 0.22 + 0.1 * r()))]; bo.passes.push({ x: c[0], z: c[1], r: 1300 + 600 * r(), depth: 0.7 + 0.15 * r() }); }
    bo.id = ranges.length; ranges.push(bo);
  }
  // edge options (brief.edges, opt-in): a side forced to sea or to a great wall of mountains
  const E = brief.edges || {};
  const sideD = (side, x, z) => (side === 'west' ? x : side === 'east' ? S - x : side === 'north' ? z : S - z);
  function edgeTerms(x, z) {
    let sea = 0, wall = 0;
    for (const side of ['west', 'east', 'north', 'south']) {
      if (!E[side]) continue;
      const d = sideD(side, x, z) - 900 * NM.fbm((side === 'west' || side === 'east' ? z : x) / 5000, side.length, 3);
      if (E[side] === 'sea') sea = Math.max(sea, smooth(0.16 * S, -0.02 * S, d));
      if (E[side] === 'wall') wall = Math.max(wall, 2300 * smooth(4200, 300, d));
    }
    return [sea, wall];
  }
  if (!pre) {
  // crust height (continents up, ocean floor down, blended across plate borders, wobbled by big noise and islands)
  // and the raw mountain mass (ranges along colliding borders, saddles at the passes); rifts sink
  for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
    const x = FX0 + (i + 0.5) * FCELL, z = FX0 + (j + 0.5) * FCELL, k = j * FN + i;
    const q = plateLook(x, z), A = plates[q.a], B = plates[q.b];
    const ca = A.cont ? 1 : 0, cb = B.cont ? 1 : 0;
    const t = q.a === q.b ? 1 : smooth(-2600, 2600, q.d);       // 1 deep in A, 0.5 on the border
    let c = ca * t + cb * (1 - t);
    c += 0.45 * NC.fbm(x / (S * 0.6), z / (S * 0.6), 4) + (P.rough ?? 0.25) * NC.fbm(x / 4500 + 7, z / 4500 - 3, 3);
    if (P.islands > 0) { const isl = NC.fbm(x / 4200 - 19, z / 4200 + 23, 4); c += P.islands * 0.75 * smooth(0.18, 0.5, isl); }
    const [seaE, wallE] = edgeTerms(x, z);
    c -= 1.4 * seaE;
    crust[k] = c;
    let m = wallE;
    if (q.a !== q.b) {
      const bo = borderOf(q.a, q.b);
      if (bo.kind === 'range') {
        // a continent over an ocean plate: the range stands back from the border on the continent's side
        const off = bo.arc ? (plates[bo.a] === A ? 1 : -1) * bo.arc * bo.half * 0.55 : 0;
        const dd = Math.abs(q.d + off), tt = dd / bo.half;
        if (tt < 2.2) {
          // the main range, then foothills (W1b): a broad shoulder a sixth of its height out to 2.2 half-widths
          let v = (tt < 1 ? bo.peak * Math.pow(1 - tt, 1.35) : 0) + bo.peak * 0.16 * Math.pow(1 - tt / 2.2, 1.6);
          v *= 0.75 + 0.4 * NM.fbm(x / 6000 + bo.id * 7, z / 6000, 2);
          for (const p of bo.passes) { const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); if (d2 < 9) v *= 1 - p.depth * Math.exp(-d2); }
          m = Math.max(m, v);
        }
      } else if (bo.kind === 'rift') {
        const tt = q.d / bo.half; if (tt < 1) m -= bo.depth * (1 - tt * tt);
      }
    }
    mass[k] = m;
  }
  // blur the mass (ranges end smoothly where three plates meet)
  { const R = Math.max(1, Math.round(300 / FCELL)), ker = []; let ks = 0;
    for (let k = -R; k <= R; k++) { const w = Math.exp(-(k * k) / (R * R * 0.5 + 0.5)); ker.push(w); ks += w; }
    const tmp = new Float32Array(FN * FN);
    for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * mass[j * FN + clamp(i + k, 0, FN - 1)]; tmp[j * FN + i] = s / ks; }
    for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * tmp[clamp(j + k, 0, FN - 1) * FN + i]; mass[j * FN + i] = s / ks; }
  }
  if (CALM) for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const k = j * FN + i; if (mass[k] > 0) mass[k] *= calmAt(FX0 + (i + 0.5) * FCELL, FX0 + (j + 0.5) * FCELL); }
  // the crust as metres: continents ~150–450 m, ocean floor to −900 m
  for (let k = 0; k < FN * FN; k++) {
    const c = crust[k];
    low[k] = c > 0.5 ? 30 + 420 * smooth(0.5, 1.9, c) : -900 * smooth(0.5, -0.3, c) + 40 * (c - 0.5) / 0.8;
  }

  }
  // ------------------------------------------------------------------ tablelands: hard caprock steps
  // a slow noise thresholded into plateaus; the step is sharp (escarpments a few hundred metres wide climbing
  // 300–700 m), cut into 3–5 rock bands with ledges; the top layer is hard rock, so erosion keeps the edge
  if (!pre) TL = { wave: 9000 + 4000 * r(), theta: 0.62 - 0.45 * P.tablelands, rise: 320 + 380 * r(), rise2: 180 + 200 * r(), bands: 3 + Math.floor(r() * 3), sheer: 0.24 + 0.14 * r() };
  const tOut = { h: 0, cap: 0, edge: 0 };
  // W1b (load time): the tableland noise is slow (~9 km waves, its warp ~2.6 km): for the world grid it is worked out on a
  // coarse lattice (tablePrep: 64 m) with its slope, and each cell adds only the fine 300 m wobble along that slope
  let TP = null;
  function tablePrep(x0, z0, step, nx, nz) {
    if (P.tablelands <= 0) { TP = null; return; }
    const n = nx * nz, V = new Float32Array(n), GX = new Float32Array(n), GZ = new Float32Array(n), hh = 40;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * nx + i;
      const wx = x + 420 * NT.fbm(x / 2600 + 5, z / 2600 - 8, 3), wz = z + 420 * NT.fbm(x / 2600 - 13, z / 2600 + 2, 3);
      V[k] = NT.fbm(wx / TL.wave, wz / TL.wave, 2) - 0.6 * smooth(250, 900, massSample(x, z)) - (CALM ? 1.2 * (1 - calmAt(x, z)) : 0);
      GX[k] = (NT.fbm((wx + hh) / TL.wave, wz / TL.wave, 2) - NT.fbm((wx - hh) / TL.wave, wz / TL.wave, 2)) / (2 * hh);
      GZ[k] = (NT.fbm(wx / TL.wave, (wz + hh) / TL.wave, 2) - NT.fbm(wx / TL.wave, (wz - hh) / TL.wave, 2)) / (2 * hh);
    }
    TP = { x0, z0, step, nx, nz, V, GX, GZ };
  }
  function tableAt(x, z, lo = 16) {
    tOut.h = 0; tOut.cap = 0; tOut.edge = 1e9;
    if (P.tablelands <= 0) return tOut;
    if (TP && lo < 64) {
      const fx = (x - TP.x0) / TP.step, fz = (z - TP.z0) / TP.step, i = Math.floor(fx), j = Math.floor(fz);
      if (i >= 0 && j >= 0 && i < TP.nx - 1 && j < TP.nz - 1) {
        const u = fx - i, w = fz - j, k = j * TP.nx + i, nx = TP.nx;
        const bl = A => (A[k] * (1 - u) + A[k + 1] * u) * (1 - w) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * w;
        const gx = bl(TP.GX), gz = bl(TP.GZ);
        const v = bl(TP.V) + gx * 40 * NT.n2(x / 300, z / 300) + gz * 40 * NT.n2(x / 300 + 9, z / 300);
        const eps = 0.16;
        let width = eps * TL.wave * 0.8;
        if (Math.abs(v - TL.theta) < eps * 0.7 || Math.abs(v - TL.theta - 0.2) < eps * 0.7) width = eps / Math.max(1e-7, Math.hypot(gx, gz));
        return tableFrom(v, width, lo);
      }
    }
    const m = massSample(x, z);
    // the edge wanders in bays and spurs by pushing the point sideways (not by adding fine noise to the threshold,
    // which squeezed the whole climb into ~50 m): the step's width is set by the smooth noise alone, ~ as wide as
    // it climbs, so the cliff bands have ledges between them (owner: steep, in bands, not one sheer wall)
    const wx = x + 420 * NT.fbm(x / 2600 + 5, z / 2600 - 8, 3) + (lo < 64 ? 40 * NT.n2(x / 300, z / 300) : 0);
    const wz = z + 420 * NT.fbm(x / 2600 - 13, z / 2600 + 2, 3) + (lo < 64 ? 40 * NT.n2(x / 300 + 9, z / 300) : 0);
    const v = NT.fbm(wx / TL.wave, wz / TL.wave, 2) - 0.6 * smooth(250, 900, m) - (CALM ? 1.2 * (1 - calmAt(x, z)) : 0);   // never on top of a range
    const eps = 0.16;
    // how wide the escarpment is HERE (eps over the noise's own slope): each riser gets at least ~2.5 × lo of it, or
    // a grid of lo/2 cells draws a riser crossing it at a slant as a staircase of triangle teeth (lead 2026-12-10,
    // 64 km desert escarpments); far from any edge the slope is not needed
    let width = eps * TL.wave * 0.8;
    if (Math.abs(v - TL.theta) < eps * 0.7 || Math.abs(v - TL.theta - 0.2) < eps * 0.7) {
      const hh = 40, gx = (NT.fbm((wx + hh) / TL.wave, wz / TL.wave, 2) - NT.fbm((wx - hh) / TL.wave, wz / TL.wave, 2)) / (2 * hh);
      const gz = (NT.fbm(wx / TL.wave, (wz + hh) / TL.wave, 2) - NT.fbm(wx / TL.wave, (wz - hh) / TL.wave, 2)) / (2 * hh);
      width = eps / Math.max(1e-7, Math.hypot(gx, gz));
    }
    return tableFrom(v, width, lo);
  }
  /** The caprock steps from the tableland noise v and the escarpment's width there. */
  function tableFrom(v, width, lo) {
    const eps = 0.16;
    const step = (th, rise) => {
      const s = clamp((v - th) / eps + 0.5, 0, 1);
      const a = s * TL.bands, kk = Math.floor(a), f = a - kk;
      const sheer = Math.min(1, Math.max(TL.sheer, 2.5 * lo * TL.bands / width));
      // C1: each riser in the cliff profile (talus apron, straight face, rounded lip; was a smoothstep)
      return rise * Math.min(1, (kk + cliffProfile((f - (1 - sheer)) / sheer)) / TL.bands);
    };
    tOut.h = step(TL.theta, TL.rise) + step(TL.theta + 0.2, TL.rise2);
    tOut.cap = smooth(TL.theta + eps * 0.3, TL.theta + eps * 0.7, v);
    tOut.edge = Math.abs(v - TL.theta) / eps;            // < ~1 on the escarpment
    return tOut;
  }
  /** Bicubic-free smooth sample of a fields grid (bilinear on a smooth grid is enough at 125+ m). */
  function sample(A, x, z) {
    const fx = clamp((x - FX0) / FCELL - 0.5, 0, FN - 1.001), fz = clamp((z - FX0) / FCELL - 0.5, 0, FN - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const k = j * FN + i;
    return (A[k] * (1 - su) + A[k + 1] * su) * (1 - sv) + (A[k + FN] * (1 - su) + A[k + FN + 1] * su) * sv;
  }
  function massSample(x, z) { return sample(mass, x, z); }

  // sea level: the share of the realm under the sea is brief / preset 'sea' (the crust + mass + tablelands, judged
  // inside the realm); no sea at all when 'sea' is 0 (the lowest ground stays above 20 m)
  if (!pre) { const hs = [];
    for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) { const x = (i + 0.5) * S / 96, z = (j + 0.5) * S / 96; hs.push(sample(low, x, z) + 0.45 * Math.max(0, sample(mass, x, z)) + tableAt(x, z, 256).h); }
    hs.sort((a, b) => a - b);
    seaShift = P.sea <= 0.005 ? hs[Math.floor(0.04 * hs.length)] - 40 : hs[Math.min(hs.length - 1, Math.floor(P.sea * hs.length))];
    for (let k = 0; k < FN * FN; k++) low[k] -= seaShift;
    // a realm asked for little or no sea: low ground becomes basins and plains above the sea instead (never under it)
    if (P.sea < 0.05) for (let k = 0; k < FN * FN; k++) if (low[k] < 60) low[k] = 60 - 45 * (1 - Math.exp((low[k] - 60) / 300));
    // coastal plains: the land's low end is flattened (100 m → ~24 m, 400 m → ~220 m), so rivers reach the sea over
    // broad lowlands instead of tumbling off a coast that climbs straight from the water (what boats need)
    for (let k = 0; k < FN * FN; k++) if (low[k] > 0) low[k] = low[k] * low[k] / (low[k] + 320);
    lowRaw = Float32Array.from(low);
    coastPlain();
  }
  // and near the sea the crust never stands above a gentle ramp (a coastal plain: ~25 m at 2 km, ~90 m at 5 km,
    // ~280 m at 10 km from the shore; distance by a chamfer pass over the fields grid). Ranges and tablelands still
    // rise on top of it: a range can stand right on the coast, a plain is what lies between.
  function coastPlain() {
    if (P.sea >= 0.05) {
      const chamfer = isSrc => {
        const D = new Float32Array(FN * FN).fill(1e9), d1 = FCELL, d2 = FCELL * Math.SQRT2;
        for (let k = 0; k < FN * FN; k++) if (isSrc(k)) D[k] = 0;
        for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const k = j * FN + i; let v = D[k]; if (i > 0) v = Math.min(v, D[k - 1] + d1); if (j > 0) { v = Math.min(v, D[k - FN] + d1); if (i > 0) v = Math.min(v, D[k - FN - 1] + d2); if (i < FN - 1) v = Math.min(v, D[k - FN + 1] + d2); } D[k] = v; }
        for (let j = FN - 1; j >= 0; j--) for (let i = FN - 1; i >= 0; i--) { const k = j * FN + i; let v = D[k]; if (i < FN - 1) v = Math.min(v, D[k + 1] + d1); if (j < FN - 1) { v = Math.min(v, D[k + FN] + d1); if (i < FN - 1) v = Math.min(v, D[k + FN + 1] + d2); if (i > 0) v = Math.min(v, D[k + FN - 1] + d2); } D[k] = v; }
        return D;
      };
      const D = chamfer(k => low[k] <= 0), Ds = chamfer(k => low[k] > 0);
      for (let k = 0; k < FN * FN; k++) {
        if (low[k] > 0) { const d = D[k], ramp = 3 + 0.008 * d + 2e-6 * d * d; if (low[k] > ramp) low[k] = ramp + (low[k] - ramp) * 0.15;
          // W1b: and never flatter than a gentle rise from the shore (2 m at the coast, ~6.5 m at 3 km, 17 m at 10 km): a
          // coastal plain left within a metre of the sea for kilometres flooded in specks under any relief
          low[k] = Math.max(low[k], 2 + 0.0015 * d); coastD[k] = d; }
        // W1b: the sea floor drops to a shelf just off the shore (−6 m at the coast, −18 m 1 km out), so the coast is the
        // crust's own smooth line and the land's small relief cannot scatter islets and inlets along it
        else { const d = Ds[k]; low[k] = Math.min(low[k], -6 - 0.012 * d); coastD[k] = -d; }
      }
    } else coastD.fill(1e6);
  }
  /** Move the sea level by dz metres (js/realm.js settleSea: the estimate above leaves out the provinces' relief) and
   *  lay the coastal plain along the coast that results. */
  function settleSea(dz) {
    if (!lowRaw || P.sea < 0.05) return;
    for (let k = 0; k < FN * FN; k++) low[k] = lowRaw[k] - dz;
    lowRaw = Float32Array.from(low);
    seaShift += dz;
    coastPlain();
  }
  // continents never stand more than ~500 m above the sea before the mountains: shift the land part down if the sea
  // share pushed it high (a dry realm keeps low plains to look across)
  const lowAt = (x, z) => sample(low, x, z) + Math.min(0, sample(mass, x, z));

  // ------------------------------------------------------------------ volcanoes: over where an ocean plate dives, and hotspots
  if (!pre) { const cand = [];
    for (const bo of ranges) if (bo.arc) for (const p of [0.3, 0.7]) { const c = rangeCells.get(bo); if (c && c.length > 6) cand.push(c[Math.floor(c.length * p)]); }
    if (r() < 0.45) cand.push([S * (0.2 + 0.6 * r()), S * (0.2 + 0.6 * r())]);
    for (const [cx, cz] of cand) {
      const x = cx + (r() - 0.5) * 3000, z = cz + (r() - 0.5) * 3000;
      if (CALM && calmAt(x, z) < 1) continue;
      if (x < 0.06 * S || z < 0.06 * S || x > 0.94 * S || z > 0.94 * S) continue;
      if (volcanoes.some(v => Math.hypot(v.x - x, v.z - z) < 9000) || volcanoes.length >= 3) continue;
      if (r() < 0.45) continue;
      volcanoes.push({ id: 'volcano' + volcanoes.length, x, z, h: 900 + r() * 700, r: 3600 + r() * 1400, crater: 260 + r() * 160 });
    }
  }

  // ------------------------------------------------------------------ climate
  const M0 = pre ? pre.meta : null;
  const coldA = M0 ? M0.cold : brief.cold && { north: -Math.PI / 2, south: Math.PI / 2, west: Math.PI, east: 0 }[brief.cold] !== undefined
    ? { north: -Math.PI / 2, south: Math.PI / 2, west: Math.PI, east: 0 }[brief.cold] : (r() < 0.5 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 1.2;
  const cdx = Math.cos(coldA), cdz = Math.sin(coldA);
  const temp0 = M0 ? M0.temp0 : brief.temp !== undefined && brief.temp !== null ? clamp(+brief.temp, 0, 1) : 0.36 + 0.38 * r();
  const tempSpan = 0.55;
  const windA = M0 ? M0.wind : typeof brief.wind === 'number' ? brief.wind : brief.wind && { west: 0, east: Math.PI, north: Math.PI / 2, south: -Math.PI / 2 }[brief.wind] !== undefined
    ? { west: 0, east: Math.PI, north: Math.PI / 2, south: -Math.PI / 2 }[brief.wind] : r() * 6.2832;   // the direction the wind blows TOWARD
  const wdx = Math.cos(windA), wdz = Math.sin(windA);
  const wet0 = M0 ? M0.wet0 : brief.wet !== undefined && brief.wet !== null && typeof brief.wet === 'number' ? clamp(brief.wet, 0, 1) : 0.25 + 0.6 * r();
  function tempAt(x, z, h = 0) {
    const lat = ((x - S / 2) * cdx + (z - S / 2) * cdz) / S;      // −0.5 warm side … +0.5 cold side
    return clamp(temp0 - tempSpan * lat + 0.1 * NK.fbm(x / 14000, z / 14000, 3) - 0.0003 * Math.max(0, h - 300), 0, 1);      // W1b: 0.0003 a metre (was 0.00024): peaks stand well above the tree line
  }
  // rain: a semi-Lagrangian sweep with the wind on a coarse grid; the air picks up water over the sea, rains a little
  // everywhere and a lot where it is forced up a slope, so the lee of a range is dry (rain shadow)
  const RN = pre ? pre.RN : 208, RX0 = -1.5 * S, RC = 4 * S / RN, rain = pre ? pre.rain : new Float32Array(RN * RN);
  if (!pre) { const hAt = (x, z) => lowAt(x, z) + Math.max(0, massSample(x, z)) * 0.7 + tableAt(x, z, 512).h;
    const H = new Float32Array(RN * RN);
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) H[j * RN + i] = hAt(RX0 + (i + 0.5) * RC, RX0 + (j + 0.5) * RC);
    const Hs = (x, z) => { const i = clamp(Math.round((x - RX0) / RC - 0.5), 0, RN - 1), j = clamp(Math.round((z - RX0) / RC - 0.5), 0, RN - 1); return H[j * RN + i]; };
    const steps = Math.round(1.1 * S / RC), base = 0.012 + 0.02 * wet0;
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
      const x = RX0 + (i + 0.5) * RC, z = RX0 + (j + 0.5) * RC;
      let m = 0.45 + 0.5 * wet0, last = 0, hp = Hs(x - wdx * steps * RC, z - wdz * steps * RC);
      for (let s = steps - 1; s >= 0; s--) {
        const px = x - wdx * s * RC, pz = z - wdz * s * RC, h = Hs(px, pz);
        if (h < 0) { m = Math.min(1, m + 0.08); last = 0; hp = 0; continue; }
        const climb = Math.max(0, h - hp) / RC;
        const drop = m * Math.min(0.5, base + 5 * climb);
        m = Math.max(0, m - drop); last = drop; hp = h;
      }
      rain[j * RN + i] = 0.8 * m + 6 * last;          // the air's water left + what the last climb wrung out
    }
    // spread a little (rain falls over an area)
    const t2 = Float32Array.from(rain);
    for (let j = 1; j < RN - 1; j++) for (let i = 1; i < RN - 1; i++) { let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += t2[(j + dj) * RN + i + di]; rain[j * RN + i] = s / 9; }
    // as a rank over the realm's land (0 driest … 1 wettest), shifted by how wet this world is: the pattern (wet
    // coasts and windward slopes, dry lee and interiors) is the physics; the spread keeps every realm varied
    const land = [];
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) { const x = RX0 + (i + 0.5) * RC, z = RX0 + (j + 0.5) * RC; if (x > 0 && z > 0 && x < S && z < S && H[j * RN + i] > 0) land.push(rain[j * RN + i]); }
    land.sort((a, b) => a - b);
    const rank = v => { if (!land.length) return 0.5; let lo = 0, hi = land.length; while (lo < hi) { const m = (lo + hi) >> 1; if (land[m] < v) lo = m + 1; else hi = m; } return lo / land.length; };
    for (let k = 0; k < RN * RN; k++) rain[k] = clamp(0.12 + 0.76 * rank(rain[k]) + 0.7 * (wet0 - 0.55), 0, 1);
  }
  function rainAt(x, z) {
    const fx = clamp((x - RX0) / RC - 0.5, 0, RN - 1.001), fz = clamp((z - RX0) / RC - 0.5, 0, RN - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * RN + i;
    const m = (rain[k] * (1 - u) + rain[k + 1] * u) * (1 - v) + (rain[k + RN] * (1 - u) + rain[k + RN + 1] * u) * v;
    return clamp(m + 0.1 * NK.fbm(x / 9000 + 40, z / 9000 - 7, 3), 0, 1);
  }

  return {
    S, preset: presetId, P, plates, ranges, volcanoes, seaShift, wind: windA, cold: coldA, temp0, wet0, TL,
    lowAt, massAt: massSample, tableAt, tablePrep, tablePrepDone: () => { TP = null; }, tempAt, rainAt, plateLook, borderOf, settleSea,
    grids: { FN, FX0, FCELL, low, mass, coastD, RN, rain },
    /** W1b: distance to the coast (m; + on land, − at sea; 1e6 with no sea). */
    coastAt: (x, z) => sample(coastD, x, z),
    /** What a worker needs to rebuild these fields without the slow parts: makeFields(brief, seed, F.data()). */
    data: () => ({ FN, RN, low, mass, coastD, rain, meta: { ranges, TL, seaShift, volcanoes, cold: coldA, temp0, wind: windA, wet0, preset: presetId } }),
  };
}
