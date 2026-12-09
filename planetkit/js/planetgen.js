// Planet Kit — the planet's ground: height, climate and biome for any direction from the centre. Pure and seeded:
// same seed + same direction → the same numbers in node, a worker and every browser (noise.js uses no trig).
//
//   const gen = makePlanetGen(BODIES.planet);
//   gen.heights(dx, dy, dz, spacing, out)  → out[0] = height (m above sea level) drawn at that vertex spacing,
//                                            out[1] = the same at twice the spacing (the coarser patch's height),
//                                            out[2] = the broad height the climate reads (no detail under ~30 km)
//   gen.heightAt(dir, spacing = 0.5)       → one height (what you stand on at full detail)
//   gen.climate(dx, dy, dz, broad)         → { temperature, moisture, elevation, fantasy, magic, aura, coast, volcanic }
//                                            on the Biome Kit's scales (README "pickBiome")
//   gen.biomeAt(dx, dy, dz)                → a Biome Kit biome id, or null under the sea. THE biome map: far colours
//                                            and the ground-level Biome Kit planting both read this one function.
//   gen.colorAt(dx, dy, dz, broad, out)    → the ground colour there (0 … 1 rgb), from the biome's own colour
//
// Detail is "spacing-aware": every noise octave shorter than ~4 vertex spacings fades out, and an octave shorter than
// 2 spacings is skipped. That stops far ground from shimmering, and it is what lets a patch morph exactly into its
// parent (the parent's heights are out[1]).
import { makeNoise3, subSeed, smooth, clamp01 } from './noise.js';
import { pickBiome, getBiome } from '../../biomekit/js/plan.js';
import { BIOMES as TREE_BIOMES } from '../../treekit/js/species.js';
import { styleFor } from '../../waterkit/js/styles.js';
import { planWorld } from './worldplan.js';
import { placeLandmarks } from './landmarks.js';

// (M7) the far water wears the Water Kit's styles: the sea by climate (its warmth 0 northern … 0.5 temperate … 1 lagoon,
// carried in the colour's alpha under the sea — the ground shader mixes the three sea styles by it, js/shaders.js
// SEA_STYLES), lakes and rivers their style for the biome there (shallow → deep by depth, in the colour itself)
const hexRGB = h => { const v = parseInt(h.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
export const SEA_WARMTH = { northern_sea: 0, temperate_sea: 0.5, tropical_lagoon: 1 };
const waterLooks = new Map();
export function waterLook(kind, biome) {
  const k = kind + '|' + (biome || '');
  let L = waterLooks.get(k);
  if (!L) { const s = styleFor(kind, biome); L = { id: s.id, shallow: hexRGB(s.shallow), deep: hexRGB(s.deep), clarity: s.clarity || 4, warmth: SEA_WARMTH[s.id] ?? 0.5 }; waterLooks.set(k, L); }
  return L;
}

/** How much of a biome is under tree crowns (0 … 1), from its Tree Kit planting (trees per hectare; dead / bare share). */
const canopyCache = new Map();
export function canopyOf(id) {
  if (!id) return 0;
  let c = canopyCache.get(id); if (c !== undefined) return c;
  const b = getBiome(id), t = b?.trees, TB = TREE_BIOMES.biomes || TREE_BIOMES;
  const mix = typeof t === 'string' ? TB[t] : t;
  const per = mix?.density ?? 0;
  const ts = b?.treeState, gone = typeof ts === 'number' ? ts : ts ? (ts.dead || 0) + (ts.bare || 0) : 0;   // dead / bare share: thin crowns
  c = Math.min(1, per / 70) * (1 - Math.min(1, gone) * 0.7);
  canopyCache.set(id, c);
  return c;
}

/** How much of an octave of wavelength `lam` a grid of spacing `h` keeps: 1 when lam ≥ 4h, 0 when lam ≤ 2h. */
export const octaveWeight = (lam, h) => { const t = (lam / h - 2) * 0.5; return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };

const BROAD = 8000;               // the spacing the climate's height is read at (octaves under ~32 km left out)

export function makePlanetGen(body) {
  const R = body.radius, seed = body.seed >>> 0;
  const PEAK = body.relief.peak, DEEP = body.relief.deep;
  const n = name => makeNoise3(subSeed(seed, name));
  const nWarpA = n('warpA'), nWarpB = n('warpB'), nWarpC = n('warpC');
  const nCont = n('continent'), nBelt = n('belt'), nRidge = n('ridge'), nHill = n('hills'), nDet = n('detail');
  const nTemp = n('temperature'), nMoist = n('moisture'), nMagic = n('magic'), nAura = n('aura'), nVolc = n('volcanic'), nTint = n('tint');
  const KM = R / 1000;                                   // a unit direction × KM = position in km
  const SEA_CUT = body.relief.seaCut ?? 0.02;            // continent value at the shore (sets the land share)

  // octave tables: wavelength (m), amplitude
  const CONT = [700, 350, 175, 88, 44, 22].map((km, i) => ({ lam: km * 1000, f: 1 / km, a: 0.5 ** i }));
  const CONT_NORM = CONT.reduce((s, o) => s + o.a, 0);
  const RIDGE = [180, 90, 45, 22.5, 11.2, 5.6, 2.8].map((km, i) => ({ lam: km * 1000, f: 1 / km, a: 0.5 ** i }));
  const RIDGE_NORM = RIDGE.reduce((s, o) => s + o.a, 0);
  const HILL = [40, 20, 10, 5].map((km, i) => ({ lam: km * 1000, f: 1 / km, a: 0.5 ** i }));
  const HILL_NORM = HILL.reduce((s, o) => s + o.a, 0);
  const DETAIL = [];
  for (let lam = 2400; lam >= 0.75; lam /= 2) DETAIL.push({ lam, f: 1000 / lam, a: 0.03 * lam ** 0.9 });

  // ---- (M7) the world plan: plates, provinces, volcanoes, landmark spikes (js/worldplan.js) — the land is BUILT from it
  const plan = body.plan ? planWorld(body) : null;      // (on once bodies.json says "plan": true)
  const nSpike = n('spike'), nMesa = n('mesa'), nCan = n('canyon'), nBad = n('badlands'), nFj = n('fjord'), nIsl = n('islands'), nPass = n('pass');
  const PV = plan ? plan.provinces : [];
  // per terrain kind: base lift (m), hill factor, mountain share
  const BASE = { plains: 0, hills: 70, highlands: 700, mountains: 250, plateau: 60, canyonlands: 80, badlands: 60, volcanic: 120, glacial: 300, fjords: 180, basin: -90, rift: 0, archipelago: 0, ocean: 0 };
  const HILLF = { plains: 0.25, hills: 2.6, highlands: 1.5, mountains: 1, plateau: 0.45, canyonlands: 0.35, badlands: 0.5, volcanic: 0.8, glacial: 1, fjords: 1, basin: 0.35, rift: 0.7, archipelago: 1.4, ocean: 1 };
  const BELTP = { mountains: 0.8, glacial: 0.72, fjords: 0.6, highlands: 0.22, volcanic: 0.12 };
  const relief = plan ? plan.taste.relief : 1;
  const sstep = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
  /** Terraces of `st` metres; the riser narrows only as far as the grid spacing `s` allows (coarser = smoother). */
  const terrace = (v, st, s) => { const f = v / st, i = Math.floor(f), t = f - i, rise = Math.min(1, 0.22 + s / st); return (i + sstep(1 - rise, 1, t)) * st; };
  const vr = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const pvs = new Array(8).fill(null), mesaOn = new Array(8).fill(0), mesaX = new Array(8).fill(0), canX = new Array(8).fill(0), badV = new Array(8).fill(0);

  /** The three heights at once (see top). x, y, z: a unit direction. */
  function heights(x, y, z, h, out) {
    const px = x * KM, py = y * KM, pz = z * KM;
    const h2 = h * 2;
    // a slow warp of the whole map: bent coastlines and mountain belts (wavelengths ≥ 600 km: always full)
    const wx = nWarpA(px / 900, py / 900, pz / 900) * 160 + nWarpA(px / 300, py / 300, pz / 300) * 40;
    const wy = nWarpB(px / 900, py / 900, pz / 900) * 160 + nWarpB(px / 300, py / 300, pz / 300) * 40;
    const wz = nWarpC(px / 900, py / 900, pz / 900) * 160 + nWarpC(px / 300, py / 300, pz / 300) * 40;
    const qx = px + wx, qy = py + wy, qz = pz + wz;
    // continents
    let c1 = 0, c2 = 0, c3 = 0;
    for (const o of CONT) {
      const w1 = octaveWeight(o.lam, h), w2 = octaveWeight(o.lam, h2), w3 = octaveWeight(o.lam, BROAD);
      if (w1 === 0 && w2 === 0 && w3 === 0) continue;
      const v = nCont(qx * o.f, qy * o.f, qz * o.f) * o.a;
      c1 += v * w1; c2 += v * w2; c3 += v * w3;
    }
    // ---- the plan here: plates (continents, seams) and the provinces' kinds, mixed over their borders
    let belt, spine = 0, rift = 0, scarp = 0, scarpGap = 1e9, cont = 0, arc = 0;
    let base = 0, hillF = 1, beltP = 0, wGlac = 0, wFj = 0, wArch = 0, np = 0;
    if (plan) {
      const P = plan.sample(x, y, z);
      cont = P.cont; arc = P.arc; rift = P.rift; scarp = P.scarp; scarpGap = P.scarpGap;
      hillF = 0;
      for (let k = 0; k < P.pn; k++) {
        const pv = PV[P.prov[k]], w = P.pw[k], kd = pv.kind;
        base += w * BASE[kd]; hillF += w * HILLF[kd]; beltP += w * (BELTP[kd] || 0);
        if (kd === 'glacial') wGlac += w; else if (kd === 'fjords') wFj += w; else if (kd === 'archipelago') wArch += w;
        // the raw fields of the kinds with edges (the edge itself is shaped per spacing below)
        pvs[k] = pv; mesaOn[k] = 0; canX[k] = -1e9; badV[k] = -1;
        if (kd === 'plateau' || kd === 'canyonlands') {
          const L = pv.mesaL / 1000, nm = nMesa(qx / L, qy / L, qz / L) + 0.35 * nMesa(qx * 3 / L + 11.3, qy * 3 / L, qz * 3 / L);
          mesaOn[k] = 1; mesaX[k] = (nm - pv.mesaT + (kd === 'canyonlands' ? 0.35 : 0)) * pv.mesaL / 3.2;       // ≈ metres from the cliff edge (the two octaves' slope)
          if (kd === 'canyonlands') canX[k] = (0.93 - Math.abs(nCan(qx / 9, qy / 9, qz / 9))) * 9000 / 1.6 - 1;
        } else if (kd === 'badlands') {
          const a = 1 - Math.abs(nBad(qx / 3.5, qy / 3.5, qz / 3.5)), b = 1 - Math.abs(nBad(qx / 1.2 + 5.1, qy / 1.2, qz / 1.2));
          badV[k] = (a * 0.65 + b * 0.35) ** 2;
        }
        vr[k] = w;
      }
      np = P.pn;
      belt = Math.max(P.belt * relief, beltP);
      spine = P.spine * relief;
      // passes: the range dips here and there (where the roads will cross it)
      const pass = 0.6 + 0.4 * sstep(-0.3, 0.35, nPass(qx / 140, qy / 140, qz / 140));
      belt *= pass; spine *= pass;
    } else belt = smooth(0.02, 0.42, nBelt(qx / 500, qy / 500, qz / 500) * 0.7 + nBelt(qx / 250, qy / 250, qz / 250) * 0.3);
    const res = [0, 0, 0];
    const ws = [h, h2, BROAD];
    const cs = [c1 / CONT_NORM, c2 / CONT_NORM, c3 / CONT_NORM];
    // ridges and hills share one pass of noise
    const rv = RIDGE.map(o => {
      if (octaveWeight(o.lam, h) === 0 && octaveWeight(o.lam, h2) === 0 && octaveWeight(o.lam, BROAD) === 0) return null;
      const r = 1 - Math.abs(nRidge(px * o.f, py * o.f, pz * o.f)); return r * r;
    });
    const hv = HILL.map(o => (octaveWeight(o.lam, h) === 0 && octaveWeight(o.lam, h2) === 0 && octaveWeight(o.lam, BROAD) === 0) ? null : nHill(px * o.f, py * o.f, pz * o.f));
    const dv = DETAIL.map(o => (octaveWeight(o.lam, h) === 0 && octaveWeight(o.lam, h2) === 0) ? null : nDet(px * o.f, py * o.f, pz * o.f));
    // fjord inlets and archipelago islands (raw fields)
    const fjX = wFj > 0 ? (Math.abs(nFj(qx / 14, qy / 14, qz / 14)) - 0.1) * -14000 / 1.6 : -1e9;
    const isl = wArch > 0 || arc > 0 ? nIsl(qx / 40, qy / 40, qz / 40) * 0.6 + nIsl(qx / 13, qy / 13, qz / 13) * 0.4 + 0.3 * arc : -1;
    for (let k = 0; k < 3; k++) {
      const s = ws[k];
      const e = plan ? cs[k] * 0.62 + 0.085 * cont - SEA_CUT : cs[k] - SEA_CUT;
      const land = smooth(0, 0.1, e);
      // ridged: each octave leans on the one before (sharp crests, smooth valleys)
      let ridge = 0, prev = 1;
      for (let i = 0; i < RIDGE.length; i++) {
        if (rv[i] === null) continue;
        const w = octaveWeight(RIDGE[i].lam, s); if (w === 0) continue;
        const v = rv[i] * prev; ridge += v * RIDGE[i].a * w; prev = Math.min(1, v * 1.6 + 0.25);
      }
      ridge /= RIDGE_NORM;
      // glacial valleys: U-shaped (flat floors, steep walls) where the ice carved them
      if (wGlac > 0) ridge += wGlac * (sstep(0.1, 0.45, ridge) * 0.75 + ridge * 0.25 - ridge);
      let hill = 0;
      for (let i = 0; i < HILL.length; i++) { if (hv[i] === null) continue; const w = octaveWeight(HILL[i].lam, s); if (w) hill += hv[i] * HILL[i].a * w; }
      hill /= HILL_NORM;
      let H;
      if (e >= 0) {
        H = 1500 * smooth(0, 0.45, e) + 40 * land                                // lowlands rise inland
          + PEAK * 0.8 * belt * land * smooth(0.12, 0.85, ridge)                 // mountains
          + PEAK * 0.32 * spine * land * (0.55 + 0.45 * ridge)                   // (M7) the range's own ridgeline
          + 260 * land * (hill * 0.5 + 0.5) * (0.4 + belt) * hillF               // hills
          + base * land;
      } else {
        H = -DEEP * smooth(0, 0.3, -e) - 4;                                       // shelf, then the deep sea
      }
      if (plan) {
        const we = Math.max(45, s * 1.5);                                         // a cliff is never narrower than the grid allows
        for (let j = 0; j < np; j++) {
          const w = vr[j]; if (w <= 0) continue;
          if (mesaOn[j]) {
            // plateaus and mesas: a flat top over cliffs, the face in terraces; canyons cut down through it
            const pv = pvs[j];
            // (M7b) the cliff rises from a talus apron (scree fallen from it), so a mesa reads as cliff over slope from the air
            let m = (0.8 * sstep(-we, we, mesaX[j]) + 0.2 * sstep(-we * 8, -we * 0.5, mesaX[j])) * pv.mesaH;
            if (canX[j] > -1e8) m *= 1 - 0.92 * sstep(-we, we, canX[j]);
            H += w * land * terrace(m, pv.terr * 4, s);
          } else if (badV[j] >= 0) {
            const pv = pvs[j];
            H += w * land * terrace(badV[j] * 300, pv.terr, s);                   // badlands: terraced, gullied
          }
        }
        if (rift > 0) H -= rift * land;                                           // a rift valley's floor and walls
        if (scarp !== 0) H += scarp * land * (2 * sstep(-Math.max(300, s * 2), Math.max(300, s * 2), scarpGap) - 1);
        // inland ground never dips under the sea (a rift floor or a basin would show as sea water): a floor above it
        if (e > 0.02) H = Math.max(H, 2 + 10 * sstep(0.02, 0.08, e));
        // fjords: narrow sea inlets between steep walls, strongest at the coast
        if (wFj > 0 && e > -0.06) { const im = sstep(-we, we, fjX) * wFj * (1 - sstep(0.03, 0.16, e)) * sstep(-0.06, -0.02, e); H += (-70 - 160 * im - H) * im; }
        // islands: the archipelago's (and an island arc's) peaks over the sea, with cliffs
        if (isl > 0.3 && e < 0.04) { const top = -25 + (isl - 0.3) * 2600, a = Math.max(wArch, arc) * sstep(0, 0.07, isl - 0.3) * (1 - sstep(0.0, 0.04, e)); if (top > H) H += (top - H) * a; }
        // volcanoes and landmark spikes (spires, sea stacks)
        H = shapes(x, y, z, H, s);
      }
      if (k < 2) {
        // fine detail: rougher on mountains, gentle on lowlands, almost none under the sea
        const rough = (0.35 + 1.6 * belt * land + 0.6 * smooth(800, 3000, H)) * (e >= 0 ? 1 : 0.3);
        let d = 0;
        for (let i = 0; i < DETAIL.length; i++) { if (dv[i] === null) continue; const w = octaveWeight(DETAIL[i].lam, s); if (w) d += dv[i] * DETAIL[i].a * w; }
        H += d * rough;
      }
      res[k] = H;
    }
    if (features) {
      const q = [x, y, z]; const rv = features.riverNear(q), tw = features.townNear(q), lk = features.lakeNear?.(q) ?? null;
      if (rv || tw || lk) { res[0] = carve(res[0], h, rv, tw, lk); res[1] = carve(res[1], h2, rv, tw, lk); }
      // (M7) routed roads: the ground held to the road's graded surface (cuttings, embankments) — not over bridges or in towns
      if (plan) { const rd = features.roadNear(q); if (rd && rd.y != null) { res[0] = carveRoad(res[0], h, rd, rv, tw); res[1] = carveRoad(res[1], h2, rd, rv, tw); } }
    }
    out[0] = res[0]; out[1] = res[1]; out[2] = res[2];
    return out;
  }
  function carveRoad(H, s, rd, rv, tw) {
    // (near a river the Net Kit grades the road to its bridge itself: the carve eases out over the last ~100 m)
    const nearRiver = rv ? smooth(rv.width / 2 + 40, rv.width / 2 + 140, rv.d) : 1; if (nearRiver <= 0) return H;
    if (tw && tw.d < tw.town.radius) return H;
    const fade = 1 - smooth(60, 220, s); if (fade <= 0) return H;
    const half = rd.width / 2 + 1.5, eff = Math.max(half, s * 0.6), sh = 6 + Math.abs(H - rd.y) * 1.2;
    const f = rd.d < eff ? 1 : 1 - smooth(eff, eff + sh, rd.d);
    return H + (rd.y - H) * f * fade * nearRiver;
  }
  /** Volcanic cones (a caldera in some) and the landmark spikes, given the ground H there and the grid spacing. */
  function shapes(x, y, z, H, s) {
    for (const v of plan.volcanoes) {
      const d = x * v.c[0] + y * v.c[1] + z * v.c[2]; if (d <= v.cosR) continue;
      const r = Math.sqrt(Math.max(0, 2 - 2 * d)) * R, t = 1 - r / v.r;
      let hv = v.h * t * t * Math.sqrt(t) * (1.4 - 0.4 * t);
      if (v.cal) {
        const we = Math.max(v.cal * 0.06, s * 1.5), tr = 1 - v.cal / v.r, rim = v.h * tr * tr * Math.sqrt(tr) * (1.4 - 0.4 * tr);
        const inside = 1 - sstep(v.cal - we, v.cal + we, r);
        hv = Math.min(hv, rim) * (1 - inside) + (rim - v.calD) * inside;
      }
      H = Math.max(H + hv * 0.65, hv - 260);
    }
    for (const sp of plan.spikes) {
      const we = Math.max(sp.r * 0.12, s * 1.5), reach = (sp.r * 2.2 + we * 2) / R;
      const d = x * sp.c[0] + y * sp.c[1] + z * sp.c[2]; if (d <= 1 - 0.5 * reach * reach) continue;   // (its reach grows with the spacing: no cut-off edge)
      const r = Math.sqrt(Math.max(0, 2 - 2 * d)) * R;
      // (M7b) a weathered outline, not a lathe-turned cone: the radius wanders with the rock (lobes, ledges)
      const wob = 1 + 0.22 * nSpike(x * R / 55, y * R / 55, z * R / 55) + 0.1 * nSpike(x * R / 16 + 3.3, y * R / 16, z * R / 16);
      const col = 1 - sstep(sp.r * wob - we, sp.r * wob + we, r), apron = (1 - sstep(sp.r, sp.r * 2.2 + we, r)) * 0.12;
      const top = sp.base + sp.h * (1 - 0.06 * (r / sp.r) * (r / sp.r));
      H = Math.max(H, H + (top - H) * col + sp.h * apron);
    }
    return H;
  }

  // ---- the planet pass carved in (PLAN.md §2.3): lake beds and shores, river channels and their valleys, towns'
  // ground eased level. A function of (direction, spacing) only, like everything above, so patches still morph exactly
  // into their parents.
  let features = null;
  function carve(H, s, rv, tw, lk = null) {
    let floor = -Infinity;
    if (lk) {
      const L = lk.level;
      if (lk.d < 0) return Math.min(H, L - Math.max(0.15, lk.depth));     // the bed: never above the water (the lake's own deeper ground kept)
      // the shore: the ground meets the water at the lake's level and rises to its own height over a short beach;
      // where the land beside it lies lower, a low rim keeps the water in (applied after the rivers, below)
      const bank = L + 0.5 * smooth(0, 12, lk.d), band = Math.min(320, 40 + Math.max(0, H - L) * 2);
      if (lk.d < band) H = bank + (H - bank) * smooth(0, band, lk.d);
      floor = bank - Math.max(0, lk.d - 90) * 0.25;
    }
    if (tw && tw.d < tw.town.radius * 1.5) {
      // keep half the relief under a town (houses stand on plinths and steps for the rest — lessons rule 76c)
      const f = 0.5 * smooth(tw.town.radius * 1.5, tw.town.radius * 0.75, tw.d);
      H += (tw.town.base - H) * f;
    }
    let open = 1;                                   // 0 in a river's channel (it cuts through a lake's rim), 1 well clear of it
    if (rv) {
      const half = rv.width / 2, eff = Math.max(half, s * 0.75), L = rv.surface;
      const valley = Math.min(560, rv.width * 3 + 40 + 80 * Math.min(1, rv.width / 28) + Math.max(0, H - L) * 1.5);   // (a brook's valley is narrower)
      if (rv.d < valley) {
        const bank = L + 0.6, bed = L - rv.depth * (half / eff);
        const H0 = H;
        if (rv.d < eff) H = bed + (bank - bed) * smooth(0, eff, rv.d);
        else H = bank + (H - bank) * smooth(eff, valley, rv.d);
        // never raise sea floor that lies under the water (a river mouth in the sea: no sand ridges); on land a dip
        // beside the channel (between the river's points) gets its banks — the water never stands over the land
        if (H0 < L && (H0 < 0.5 || L < 1)) H = Math.min(H0, H);
      }
      open = smooth(eff, eff + 40, rv.d);
    }
    if (H < floor) H += (floor - H) * open;
    return H;
  }
  /** Hand the generator the planet pass (rivers, towns, roads): from then on heights and colours include them. */
  function setFeatures(f) { features = f; cache.clear(); }

  const tmp3 = [0, 0, 0];
  function heightAt(d, spacing = 0.5) { heights(d[0], d[1], d[2], spacing, tmp3); return tmp3[0]; }

  function climate(x, y, z, broad) {
    const px = x * KM, py = y * KM, pz = z * KM;
    const lat = Math.abs(y);
    const land = broad > 0;
    const elevation = land ? clamp01(broad / (PEAK * 0.95)) : 0;
    const temperature = clamp01(1.04 - lat ** 2.2 * 0.98 + nTemp(px / 420, py / 420, pz / 420) * 0.12 - elevation * 0.42);
    const wet = nMoist(px / 380, py / 380, pz / 380) * 0.7 + nMoist(px / 140, py / 140, pz / 140) * 0.3;
    const coastWet = land ? 0.18 * (1 - smooth(0, 900, broad)) : 0.2;
    const equatorWet = 0.12 * (1 - smooth(0.05, 0.35, lat)) - 0.14 * smooth(0.18, 0.32, lat) * (1 - smooth(0.32, 0.45, lat));   // dry belts near the tropics
    const moisture = clamp01(0.44 + wet * 0.6 + coastWet + equatorWet);
    const magic = clamp01(0.12 + nMagic(px / 260, py / 260, pz / 260) * 0.55 + nMagic(px / 90, py / 90, pz / 90) * 0.15);
    const aura = Math.max(-1, Math.min(1, nAura(px / 320, py / 320, pz / 320) * 0.75));
    const coast = land && broad < 8;                     // a narrow band: beaches, mangroves, sea cliffs
    const volcanic = land && nVolc(px / 180, py / 180, pz / 180) > 0.52;
    return { temperature, moisture, elevation, fantasy: 1, magic, aura, coast, volcanic, river: false };
  }

  // The biome map is pickBiome on the climate rounded to a fine grid (1/64 temperature and moisture, 1/48 height,
  // 1/16 magic and aura): exactly the Biome Kit's own choice, cached, so it costs a lookup per vertex.
  const cache = new Map();
  function biomeOf(cl) {
    const t = Math.round(cl.temperature * 64), m = Math.round(cl.moisture * 64), e = Math.round(cl.elevation * 48);
    const g = Math.round(cl.magic * 16), a = Math.round((cl.aura + 1) * 8);
    const key = ((((t * 65 + m) * 49 + e) * 17 + g) * 17 + a) * 4 + (cl.coast ? 1 : 0) + (cl.volcanic ? 2 : 0);
    let id = cache.get(key);
    if (id === undefined) {
      id = pickBiome({ temperature: t / 64, moisture: m / 64, elevation: e / 48, fantasy: 1, magic: g / 16, aura: a / 8 - 1, coast: cl.coast, volcanic: cl.volcanic });
      cache.set(key, id);
    }
    return id;
  }
  const t3 = [0, 0, 0];
  function biomeAt(x, y, z) {
    heights(x, y, z, BROAD, t3);
    if (t3[2] <= 0) return null;
    return biomeOf(climate(x, y, z, t3[2]));
  }
  const colours = new Map();
  function biomeColour(id) {
    let c = colours.get(id);
    if (!c) {
      const hex = getBiome(id)?.ground?.color || '#6f8a3c';
      const v = parseInt(hex.slice(1), 16);
      c = [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
      colours.set(id, c);
    }
    return c;
  }
  /** Ground colour at a direction, given its broad height (out[2] of heights). Sea floor gets a sand / silt colour. */
  function colorAt(x, y, z, broad, out = [0, 0, 0], spacing = 1) {
    if (broad <= 0) {
      // the sea floor's sand / silt colour; alpha = the sea's warmth (its Water Kit style, by the climate as if it were land)
      out[0] = 0.62; out[1] = 0.58; out[2] = 0.45;
      out[3] = waterLook('sea', biomeOf(climate(x, y, z, 1))).warmth;
      return out;
    }
    const id = biomeOf(climate(x, y, z, broad));
    const c = biomeColour(id);
    // a soft painted variation inside a biome (≥ 25 km, so far views stay calm)
    const px = x * KM, py = y * KM, pz = z * KM;
    const v = nTint(px / 60, py / 60, pz / 60) * 0.6 + nTint(px / 25, py / 25, pz / 25) * 0.4;
    const k = 1 + v * 0.11;
    out[0] = clamp01(c[0] * k * (1 + v * 0.03)); out[1] = clamp01(c[1] * k); out[2] = clamp01(c[2] * k * (1 - v * 0.03));
    out[3] = canopyOf(id);                                  // the forest canopy share (alpha): the ground shader paints it
    if (features) tint(x, y, z, spacing, out, id);
    return out;
  }
  /** Rivers, roads and towns in the far ground colour, by how much of a vertex's footprint (spacing) they cover:
   *  a 40 m river is a line from 20 km, a faint thread from orbit; a town is its roofs and lanes, drawn a little
   *  bigger than it is (owner 2026-12-04: "a slight daytime exaggeration"). */
  function tint(x, y, z, spacing, out, biome = null) {
    const q = [x, y, z];
    const tw = features.townNear(q);
    if (tw) {
      const r = tw.town.radius * 1.6;
      if (tw.d < r) { const f = 0.62 * (1 - smooth(r * 0.55, r, tw.d)); out[0] += (0.56 - out[0]) * f; out[1] += (0.38 - out[1]) * f; out[2] += (0.3 - out[2]) * f; out[3] *= 1 - f / 0.62; }
    }
    const rd = features.roadNear(q);
    if (rd) { const w = rd.width + 2; const cov = Math.min(1, w / spacing) * (1 - smooth(w / 2, w / 2 + spacing, rd.d)); if (cov > 0) { const f = cov * 0.75; out[0] += (0.55 - out[0]) * f; out[1] += (0.47 - out[1]) * f; out[2] += (0.35 - out[2]) * f; out[3] *= 1 - cov; } }
    const lk = features.lakeNear?.(q);
    if (lk && lk.d < spacing) {
      // a lake: deeper water a little darker; its shore is soft by the vertex footprint, like a river's
      const cov = 1 - smooth(-spacing / 2, spacing / 2, lk.d), deep = smooth(0, 12, lk.depth);
      if (cov > 0) {
        const L = waterLook('lake', biome), dd = smooth(0, L.clarity * 3, lk.depth), f = cov * 0.92;
        for (let c = 0; c < 3; c++) out[c] += (L.shallow[c] + (L.deep[c] - L.shallow[c]) * (0.35 + 0.65 * dd) - out[c]) * f;
        out[3] *= 1 - cov; void deep;
      }
    }
    const rv = features.riverNear(q);
    if (rv) {
      const w = rv.width;
      const cov = Math.min(1, w / spacing) * (1 - smooth(w / 2, w / 2 + spacing, rv.d));
      if (cov > 0) {
        const L = waterLook('river', biome), f = cov * 0.9, m = 0.45 + 0.3 * Math.min(1, w / 120);
        for (let c = 0; c < 3; c++) out[c] += (L.shallow[c] + (L.deep[c] - L.shallow[c]) * m - out[c]) * f;
        out[3] *= 1 - cov;
      }
    }
  }
  const api = { body, R, heights, heightAt, climate, biomeAt, biomeOf, colorAt, setFeatures, get features() { return features; }, plan, kind: 'planet' };
  // (M7) the landmarks are placed once the plan has shaped the land (their spikes join the ground from then on)
  if (plan) { const t0 = Date.now(); placeLandmarks(api); plan.landmarkMs = Date.now() - t0; cache.clear?.(); }
  return api;
}
