// Realm Kit — the ground anywhere: ONE function every part of the realm reads (W1, docs/realmkit-research.md §10.6).
//
//   const shape = createShape(L, seed, F)          F: the physics fields (js/fields.js)
//   shape.baseAt(x, z, lo)             the ground BEFORE erosion and water (uplift + tablelands + volcanoes + province
//                                      relief): how js/heightfield.js starts the world grid, and the far view past
//                                      the realm's edge
//   shape.setWorld(world)              the finished world grid { N, cell, G, lake, sea } (js/heightfield.js + water)
//   shape.macroAt(x, z)                the world grid, smooth between cells (Catmull-Rom, clamped: no overshoot); past
//                                      the realm's edge it eases into baseAt over ~1 km
//   shape.heightAt(x, z, minWave)      macroAt + small detail + the river channels cut exactly:
//                                      detail is zero on average (dropping octaves for far ground never lowers it),
//                                      never digs dry ground under a water level or lifts a lake or sea bed out of it
//                                      (lessons: no leaks, no puddles), and fades out within a few channel widths
//   shape.setWater(W)                  hand the found water (js/water.js) to the carving
//   shape.regionAt(x, z, out), shape.provWeights(x, z, out), shape.lookup(), shape.massAt(x, z)
//
// Units: metres, x east, z south, y up; the realm spans [0, size]; sea level 0.
import { makeNoise, subSeed, smooth, clamp } from './noise.js';
import { PROVINCES } from './provinces.js';
import { makeReliefNoise, reliefAt, ridgedBand, ridgeMean } from './relief.js';
import { regionLookup, newLookupOut, pairOf } from './layout.js';
import { makeGridLookup } from './heightfield.js';

/** V3 (2026-12-11) the fine grain on gentle ground: where the world grid's slope is under calmLo (tan) the detail octaves
 *  with waves under fineW lose `cut` of their height, fading back to whole by keepW; over calmHi nothing changes.
 *  cut 0 = the old ground (tools: setFineGrain before / after; a brief's `fineGrain` (the cut, 0..1) wins over it — the
 *  page's ?grain=0). Changing these changes the realm: bump GEN_VERSION. */
export const FINE_GRAIN = { cut: 0.9, fineW: 16, keepW: 32, calmLo: 0.36, calmHi: 0.55 };
export const setFineGrain = o => Object.assign(FINE_GRAIN, o);

export function createShape(L, seed, F) {
  const S = L.size, seeds = L.seeds;
  const look = regionLookup(L, seed);
  const RN = makeReliefNoise(subSeed(seed, 'relief'));
  const MN = makeNoise(subSeed(seed, 'mass'));
  const DN = makeNoise(subSeed(seed, 'detail'));
  const o = newLookupOut();
  const briefCut = Number.isFinite(L.brief?.fineGrain) ? L.brief.fineGrain : null;      // V3: ?grain=0 (before / after)
  let water = null, world = null, gridAt = null, cellW = 16, lakeAt = null, outerAt = null, net = null, edits = null;

  const pw = { n: 0, prov: new Array(4), w: new Float64Array(4) };
  /** The provinces' shares at a point (after regionAt / look on the same lookup `lk`). */
  function provWeights(x, z, out = pw, lk = o) {
    out.n = 0;
    const add = (p, w) => { for (let k = 0; k < out.n; k++) if (out.prov[k] === p) { out.w[k] += w; return; } out.prov[out.n] = p; out.w[out.n++] = w; };
    add(seeds[lk.id[0]].prov, 1);
    for (let k = 1; k < lk.n; k++) {
      const p = seeds[lk.id[k]].prov;
      const w = 1 - smooth(0, 420, lk.b[k]);
      if (w > 0.001) add(p, w);
    }
    let s = 0; for (let k = 0; k < out.n; k++) s += out.w[k];
    for (let k = 0; k < out.n; k++) out.w[k] /= s;
    return out;
  }

  const ctx = { river: 1e9, vf: 1 };
  const baseTable = { h: 0, cap: 0 };          // the tableland under the last baseAt (js/heightfield.js reads its caprock)
  /** The ground before erosion and water at a detail of `lo` metres (see js/heightfield.js for the order). */
  let seaShift = 0;
  function baseAt(x, z, lo = 32, P = null) {
    let h = F.lowAt(x, z) + seaShift;
    const m = F.massAt(x, z);
    if (h < -80 + seaShift && m < 1) { baseTable.h = 0; baseTable.cap = 0; return h; }      // the deep sea floor: nothing more to shape
    if (m > 1) {
      let r = -1;
      if (MP && lo < 64) {
        // W1b (load time): the warp and the ridges' broad octaves (5.6 km … 350 m) from the coarse lattice, the fine
        // octaves here (the same sum as ridgedBand: each octave weighted by the one above it)
        const fx = (x - MP.x0) / MP.step, fz = (z - MP.z0) / MP.step, i = Math.floor(fx), j = Math.floor(fz);
        if (i >= 0 && j >= 0 && i < MP.nx - 1 && j < MP.nz - 1) {
          const u = fx - i, w = fz - j, k = j * MP.nx + i, nx = MP.nx;
          const bl = A => (A[k] * (1 - u) + A[k + 1] * u) * (1 - w) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * w;
          r = ridgeFine(x + bl(MP.DX), z + bl(MP.DZ), lo, bl(MP.S), bl(MP.PV));
        }
      }
      if (r < 0) {
        const wx = x + 900 * MN.fbm(x / 3800 + 11, z / 3800, 3), wz = z + 900 * MN.fbm(x / 3800 - 7, z / 3800 + 5, 3);
        r = ridgedBand(MN, wx, wz, 5600, lo, 1e9, 11, 2.0, 0.45, 0, 1, true);
      }
      h += m * (0.3 + 0.85 * r);
    }
    const tb = F.tableAt(x, z, lo); h += tb.h; baseTable.h = tb.h; baseTable.cap = tb.cap;
    for (const vo of L.volcanoes) {
      const d = Math.hypot(x - vo.x, z - vo.z); if (d >= vo.r) continue;
      const t = d / vo.r, rim = vo.crater / vo.r, ang = Math.atan2(z - vo.z, x - vo.x);
      const gully = 1 - 0.08 * Math.abs(MN.n2(Math.cos(ang) * 6, Math.sin(ang) * 6 + t * 3));
      const c = t < rim ? Math.pow(1 - rim, 1.9) - 0.42 * (1 - (t / rim) ** 2) * (1 - rim) : Math.pow(1 - t, 1.9);
      h += vo.h * c * gully;
    }
    if (!P) { look(x, z, o); P = provWeights(x, z, pw, o); }
    let rel = 0;
    for (let k = 0; k < P.n; k++) rel += P.w[k] * reliefAt(PROVINCES[P.prov[k]], RN, x, z, 'whole', lo, lo, ctx);
    // W1b: the provinces' relief fades near the coast (a fifth at the shore, whole ~1.5 km inland or out): the coast
    // follows the crust's smooth line — bays and headlands, not a ragged fringe of islets and inlets
    const cd = F.coastAt ? Math.abs(F.coastAt(x, z)) : 1e6;
    if (cd < 1500) rel *= 0.2 + 0.8 * smooth(150, 1500, cd);
    // and it never moves the coast: land stays land (a taiga's kettle holes dug below the sea level beside the coast
    // were sea, flooding the lowland in specks), sea stays sea (no islets from a dune or a tower)
    const hr = h + rel;
    if (h > 0) { const fl = Math.min(h, 2 + 0.6 * Math.min(h, 60)); if (hr < fl) return fl; }
    if (h < 0 && hr > Math.max(h, -1.5)) return Math.max(h, -1.5);
    return hr;
  }
  // ---- the coarse lattice for the world grid's first stage (W1b): prepare(x0, z0, step, nx, nz) before a band of
  // rows, done() after; baseAt reads it for lo < 64 inside it and works everything out on the spot elsewhere
  const RC = 5, RW = 5600, RG = 0.45;            // octaves on the lattice: 5.6 km … 350 m
  let MP = null;
  function prepare(x0, z0, step, nx, nz) {
    F.tablePrep?.(x0, z0, step, nx, nz);
    const n = nx * nz, DX = new Float32Array(n), DZ = new Float32Array(n), S2 = new Float32Array(n), PV = new Float32Array(n);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * nx + i;
      const dx = 900 * MN.fbm(x / 3800 + 11, z / 3800, 3), dz = 900 * MN.fbm(x / 3800 - 7, z / 3800 + 5, 3), wx = x + dx, wz = z + dz;
      let a = 1, w = RW, s = 0, prev = 1;
      for (let o = 0; o < RC; o++) { let v = 1 - Math.abs(MN.n2(wx / w + o * 31.7, wz / w + o * 11.3)); v *= v; s += v * a * prev; prev = clamp(v * 1.7, 0, 1); a *= RG; w /= 2; }
      DX[k] = dx; DZ[k] = dz; S2[k] = s; PV[k] = prev;
    }
    MP = { x0, z0, step, nx, nz, DX, DZ, S: S2, PV };
  }
  let RT2 = 0; { let a = 1; for (let o = 0; o < 11; o++) { RT2 += a; a *= RG; } }
  /** ridgedBand(MN, wx, wz, 5600, lo, 1e9, 11, 2, 0.45, 0, 1, true) from octave RC on, given the broad octaves' sum. */
  function ridgeFine(wx, wz, lo, s, prev) {
    const M = ridgeMean(MN, 2.0);
    let a = Math.pow(RG, RC), w = RW / 2 ** RC;
    for (let o = RC; o < 11; o++) {
      const f = smooth(lo * 0.5, lo, w);
      if (f <= 0) { for (let k = o; k < 11; k++) { s += M.v * a * prev; prev = M.c; a *= RG; w /= 2; } break; }
      let v = 1 - Math.abs(MN.n2(wx / w + o * 31.7, wz / w + o * 11.3)); v *= v;
      if (f < 1) v = M.v + (v - M.v) * f;
      s += v * a * prev; prev = clamp(v * 1.7, 0, 1); a *= RG; w /= 2;
    }
    return s / RT2;
  }

  /** How rough the ground is below the world grid's detail (m): each province's fine relief, rocky mountains more. */
  const ampOut = { n: 0, prov: new Array(4), w: new Float64Array(4) };
  function detailAmp(x, z) {
    look(x, z, o); const P = provWeights(x, z, ampOut, o);
    let a = 0; for (let k = 0; k < P.n; k++) a += P.w[k] * (PROVINCES[P.prov[k]].relief.fine ?? 2);
    return a + 3.5 * smooth(150, 1200, F.massAt(x, z));
  }

  const EDGE = 1000;
  // past the realm's edge: the same base formula, baked on a coarse grid over four realms each way (setOuter;
  // ~200 m cells at 32 km) — the far view only, so it need not be worked out per vertex
  const farAt = (x, z) => (outerAt ? outerAt(x, z) : baseAt(x, z, 64));
  function macroAt(x, z) {
    if (!gridAt) return baseAt(x, z, 64);
    const out = Math.max(-x, -z, x - S, z - S);
    if (out <= 0) return gridAt(x, z);
    const g = gridAt(clamp(x, 0, S), clamp(z, 0, S));
    if (out >= EDGE) return farAt(x, z);
    return g + (farAt(x, z) - g) * smooth(0, EDGE, out);
  }

  /** The water level near a point (sea, a lake, a river channel), or null: what the detail must respect. */
  function waterNear(x, z, g, near) {
    let wl = null;
    if (world) {
      const i = Math.floor(x / cellW), j = Math.floor(z / cellW), n = world.N;
      if (i >= 0 && j >= 0 && i < n && j < n) {
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const ii = clamp(i + di, 0, n - 1), jj = clamp(j + dj, 0, n - 1), k = jj * n + ii;
          if (world.sea[k]) wl = Math.max(wl ?? -1e9, 0);
          const id = world.lake[k]; if (id >= 0 && lakeAt) { const lv = lakeAt(id); if (lv !== null) wl = Math.max(wl ?? -1e9, lv); }
        }
      } else if (g < 4) wl = 0;
    }
    if (near && near.seg >= 0 && near.d < near.w + 2 * cellW) wl = Math.max(wl ?? -1e9, near.s);
    return wl;
  }
  /** Zero-mean detail below the world grid's spacing (octaves 24 m … lo; a dropped octave adds nothing on average).
   *  V3 (owner 2026-12-11: "the vehicles can't go far without getting stuck or flipping over"): `calm` 0..1 (gentle
   *  ground, js below) cuts the fine octaves — each by FINE_GRAIN.cut × how far its wave is under FINE_GRAIN.keepW. */
  function detailAt(x, z, lo, calm = 0, cut = 0) {
    let s = 0, a = 1, w = 24;
    for (let oc = 0; oc < 5 && w >= lo * 0.5; oc++) {
      let f = smooth(lo * 0.5, lo, w);
      if (calm > 0) f *= 1 - calm * cut * (1 - smooth(FINE_GRAIN.fineW, FINE_GRAIN.keepW, w));
      s += f * a * DN.n2(x / w + oc * 13.1, z / w - oc * 7.7);
      a *= 0.55; w /= 2;
    }
    return s * 0.55;
  }

  /** C1 (owner 2026-12-10: cliffs "a mess of triangles"; "a flat vertical face with a rounded top and bottom"): the
   *  part of a cliff the world grid cannot hold. The grid keeps every riser ≥ 2.5 × its finest wave wide (~80 m at
   *  16 m cells, softened again by erosion's scree): a draped ramp. Finer than the grid, a steep stretch is re-shaped
   *  ACROSS itself from the grid's own numbers: along the grid's slope direction the lowest and highest ground within
   *  ±5 cells (its foot and its top), and the point's place between them pushed through the cliff profile, squeezed
   *  CLIFF_K× toward the middle — a talus apron, one straight face, a rounded lip. On a long even slope (an alpine
   *  wall) the point sits in the middle and nothing moves; where a slope ends (a lip, a foot) it turns crisp. Reading
   *  the grid itself (not the formulas that made it) keeps the face where the grid's is: the eroded grid's risers sit
   *  15–20 m off the tableland formula's, which dug trenches at the foot when the formulas were differenced.
   *  Plus ribs and buttresses on any steep face: a zero-mean push along the slope, ~±2 m of height (a fraction of a
   *  metre sideways on a face), so a stretched face reads as rock. Only where the grid is steep (0 elsewhere), only
   *  finer than the grid (fading out by its finest wave: far ground keeps its height). */
  const RN2 = makeNoise(subSeed(seed, 'ribs'));
  // squeeze toward the middle; the window ±5 cells. Measured round seed 7's five tallest escarpments (tests/c1): K 1.6
  // keeps ~81% of the ground over 45° (faces narrower, ledges wider) with ~11% more over 70°; K 2.4 left 65% / −20%;
  // a window of ±6 cells with K 3 overshot a lip
  const CLIFF_K = 1.6, CLIFF_R = 5;
  // symmetric C1 cliff profile: a cubic apron over the lowest PA of the width, one straight face, a cubic lip over the
  // top PA (P(0.5) = 0.5: an even slope stays where it is)
  const PA = 0.2, PM = 1 / (1 - 4 * PA / 3), PH = PM * PA / 3;
  const prof = t => {
    if (t <= 0) return 0; if (t >= 1) return 1;
    if (t < PA) { const s = t / PA; return PH * s * s * s; }
    if (t < 1 - PA) return PH + PM * (t - PA);
    const s = (1 - t) / PA; return 1 - PH * s * s * s;
  };
  const cliffOut = { sl: 0, c: 0 };
  function cliffAt(x, z, lo, g) {
    cliffOut.sl = 0; cliffOut.c = 0;
    const fade = 1 - smooth(cellW, 2 * cellW, lo);
    if (!world || fade <= 0 || x < 2 * cellW || z < 2 * cellW || x > S - 2 * cellW || z > S - 2 * cellW) return cliffOut;
    const n = world.N, G = world.G, fx = x / cellW - 0.5, fz = z / cellW - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const at = (a, b) => G[(b < 0 ? 0 : b >= n ? n - 1 : b) * n + (a < 0 ? 0 : a >= n ? n - 1 : a)];
    // the grid's gradient at its four nodes round the point (central differences), blended: smooth slope + direction
    let gx = 0, gz = 0;
    for (let c = 0; c < 4; c++) {
      const a = i + (c & 1), b = j + (c >> 1), wc = (c & 1 ? u : 1 - u) * (c >> 1 ? v : 1 - v);
      gx += wc * (at(a + 1, b) - at(a - 1, b)); gz += wc * (at(a, b + 1) - at(a, b - 1));
    }
    gx /= 2 * cellW; gz /= 2 * cellW;
    const sl = Math.hypot(gx, gz); cliffOut.sl = sl;
    const W = smooth(0.9, 1.4, sl) * fade;            // cliffs only (the grid over ~42°): a hillside keeps its shape
    if (W <= 0) return cliffOut;
    const dx = gx / sl, dz = gz / sl, R = CLIFF_R * cellW;
    // mnN / mxN: the nearest half of the window — the point never goes lower than the ground just below it or higher
    // than the ground just above it (no moat dug at a foot when a gully lies further down, no bump on a lip)
    let mn = g, mx = g, mnN = g, mxN = g;
    for (let k = 1; k <= 4; k++) {
      const s = R * k / 4, a = macroAt(x + dx * s, z + dz * s), b = macroAt(x - dx * s, z - dz * s);
      if (a > mx) mx = a; if (a < mn) mn = a; if (b > mx) mx = b; if (b < mn) mn = b;
      if (k === 1) { mnN = Math.min(mn, g); mxN = Math.max(mx, g); }
    }
    const range = mx - mn;
    if (range < 6) return cliffOut;
    // only a STEP (a riser between ledges: the climb packed into part of the window) is re-shaped; an even or curving
    // mountainside climbs the whole window at this slope (range ≈ 2·R·slope) and keeps its shape — the alpine walls
    // and ridges mostly stay as the grid made them (re-shaping every steep slope moved 11% of seed 1's ground by 5 m+,
    // far − near +0.45 m; this gate: ~6%, +0.13 m; 0.8 / 0.55 kept more but left the escarpments as domes)
    const Ws = W * smooth(0.95, 0.7, range / (2 * R * sl));
    if (Ws <= 0) return cliffOut;
    const t = (g - mn) / range;
    const to = Math.min(mxN, Math.max(mnN, mn + range * prof((t - 0.5) * CLIFF_K + 0.5)));
    cliffOut.c = Ws * (to - g);
    return cliffOut;
  }
  /** Ribs and buttresses on steep faces (zero mean), by the grid's slope sl. */
  function ribsAt(x, z, lo, sl) {
    const rib = (1 - smooth(6, 14, lo)) * smooth(0.75, 1.5, sl);
    return rib > 0 ? rib * (1.6 * RN2.n2(x / 11, z / 11) + (lo < 8 ? 0.8 * RN2.n2(x / 4.3 + 7, z / 4.3 - 3) : 0)) : 0;
  }

  function heightAt(x, z, minWave = 2) {
    const lo = Math.max(minWave, 2);
    const g = macroAt(x, z);
    const near = water ? water.near(x, z) : null;
    // the grid's own slope (32 m central differences) decides how calm the ground is: under FINE_GRAIN.calmLo it is
    // gentle and loses its fine bumps (V3), over calmHi it keeps every one (cliffs, faces, ridges, rims)
    const cl = cliffAt(x, z, lo, g);
    const cut = briefCut ?? FINE_GRAIN.cut, calm = cut > 0 ? 1 - smooth(FINE_GRAIN.calmLo, FINE_GRAIN.calmHi, cl.sl) : 0;
    let d = detailAt(x, z, lo, calm, cut);
    if (d !== 0) d *= detailAmp(x, z);
    if (cl.sl > 0.7) d += ribsAt(x, z, lo, cl.sl);
    d += cl.c;
    if (d !== 0) {
      // fades out within a few channel widths (the channel's banks are cut exactly below)
      if (near && near.seg >= 0) d *= smooth(near.w + 3, near.w + 40, near.d);
      if (near && near.oasis !== undefined) d *= smooth(20, 160, near.oasis);          // an oasis pool's ring stays whole
      const wl = waterNear(x, z, g, near);
      if (wl !== null) {
        if (g >= wl) d = Math.max(d, -(g - wl) * 0.8);          // dry ground never dips under the water level
        else d = Math.min(d, (wl - g) * 0.8);                     // a lake or sea bed never rises out of it
      }
    }
    let h = g + d;
    // W3 / S3: the towns' plateaus, the road corridors (flat across, embankments) and, near, the trails (js/network.js);
    // before the channels, so a ford's river keeps its bed and a bridge's river is never filled
    if (net) h = net.carve(h, x, z, lo);
    if (water) h = water.carve(h, x, z, near, lo);
    // H4: the player's edits (pads, road corridors: js/groundedits.js) LAST, so a pad is flat and a road on its profile
    // whatever lies under them; an empty list returns h untouched
    if (edits) h = edits.carve(h, x, z);
    return h;
  }

  return {
    baseAt, baseTable, macroAt, heightAt, provWeights, detailAmp,
    prepare, done() { MP = null; F.tablePrepDone?.(); },
    massAt: (x, z) => F.massAt(x, z),
    regionAt: (x, z, out) => look(x, z, out),
    look, lookup: () => o,
    setWater(W) { water = W; },
    /** The networks' query (js/network.js createNetQuery): plateaus, corridors, trails in the one height. */
    setNet(q) { net = q; },
    /** H4: the player edits layer (js/groundedits.js createGroundEdits): carved last in the one height. */
    setEdits(e) { edits = e; },
    /** One shift of the whole ground so the realm's sea share is exactly what was asked (js/heightfield.js). */
    setSeaShift(v) { seaShift = v; },
    get seaShift() { return seaShift; },
    /** The far view's coarse grid { n, x0, cell, H } (js/realm.js outerGrid). */
    setOuter(o) { const look2 = makeGridLookup(o.H, o.n, o.cell); outerAt = (x, z) => look2(x - o.x0, z - o.x0); },
    setWorld(w) {
      world = w; cellW = w.cell; gridAt = makeGridLookup(w.G, w.N, w.cell);
      lakeAt = id => (w.lakes && w.lakes[id] && !w.lakes[id].dry ? w.lakes[id].level : null);
    },
    get world() { return world; },
    get water() { return water; },
    get fields() { return F; },
  };
}
