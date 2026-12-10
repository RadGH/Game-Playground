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
import { makeReliefNoise, reliefAt, ridgedBand } from './relief.js';
import { regionLookup, newLookupOut, pairOf } from './layout.js';
import { makeGridLookup } from './heightfield.js';

export function createShape(L, seed, F) {
  const S = L.size, seeds = L.seeds;
  const look = regionLookup(L, seed);
  const RN = makeReliefNoise(subSeed(seed, 'relief'));
  const MN = makeNoise(subSeed(seed, 'mass'));
  const DN = makeNoise(subSeed(seed, 'detail'));
  const o = newLookupOut();
  let water = null, world = null, gridAt = null, cellW = 16, lakeAt = null, outerAt = null;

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
      const wx = x + 900 * MN.fbm(x / 3800 + 11, z / 3800, 3), wz = z + 900 * MN.fbm(x / 3800 - 7, z / 3800 + 5, 3);
      h += m * (0.3 + 0.85 * ridgedBand(MN, wx, wz, 5600, lo, 1e9, 11, 2.0, 0.45, 0, 1, true));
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
    for (let k = 0; k < P.n; k++) h += P.w[k] * reliefAt(PROVINCES[P.prov[k]], RN, x, z, 'whole', lo, lo, ctx);
    return h;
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
  /** Zero-mean detail below the world grid's spacing (octaves 24 m … lo; a dropped octave adds nothing on average). */
  function detailAt(x, z, lo) {
    let s = 0, a = 1, w = 24;
    for (let oc = 0; oc < 5 && w >= lo * 0.5; oc++) {
      const f = smooth(lo * 0.5, lo, w);
      s += f * a * DN.n2(x / w + oc * 13.1, z / w - oc * 7.7);
      a *= 0.55; w /= 2;
    }
    return s * 0.55;
  }

  function heightAt(x, z, minWave = 2) {
    const lo = Math.max(minWave, 2);
    const g = macroAt(x, z);
    const near = water ? water.near(x, z) : null;
    let d = detailAt(x, z, lo);
    if (d !== 0) {
      d *= detailAmp(x, z);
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
    if (water) h = water.carve(h, x, z, near, lo);
    return h;
  }

  return {
    baseAt, baseTable, macroAt, heightAt, provWeights, detailAmp,
    massAt: (x, z) => F.massAt(x, z),
    regionAt: (x, z, out) => look(x, z, out),
    look, lookup: () => o,
    setWater(W) { water = W; },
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
