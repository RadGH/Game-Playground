// Realm Kit — the water of a realm, found on the broad shape and then carved into the fine ground.
//
//   const W = findWater(shape, L, n, { H, region, rain })   W1: run on the WORLD grid itself (js/heightfield.js: n = 2048 at
//                                      32 km, 16 m cells), so lakes fill the drawn basin to its spill height and rivers
//                                      follow the drawn valleys; region (coarse grid) and rain (per cell) from the fields
//   W.grid    { n, cell, H (broad height), F (filled), sea Uint8, lake Int32 (-1 / lake index), acc (rain-weighted km²),
//               rec Int32 (where each cell drains) }
//   W.rivers  [{ id, style, wet, valley, pts: [{ x, z, y (surface), w (width m), d (depth) }], falls, into, end }]
//             each a run of ONE style (a Water Kit river body); 'wet: false' = a dry wash (sand bed, no water)
//   W.lakes   [{ id, level, cells, x, z, area (m²), dry (salt flat), style, ring: [[x, z]…] (outline, dilated) }]
//   W.oases   [{ id, x, z, r, level }]
//   W.falls   [{ x, z, top, bottom, w, dir: [dx, dz], river }]
//   W.near(x, z) → nearest channel { d, w, s (surface), depth, valley, wet, tx, tz (its direction), cx, cz (centre line) } | null
//   W.carve(h, x, z, near, lo) → the ground with the channels, valleys, canyons, oasis bowls and salt flats cut in
//
// Rules (README "Water"): rain from each province fills the rivers (deserts add ~none and drink a little of what passes,
// so small rivers die out into dry washes while big ones cross as a green ribbon); pits fill into lakes, a dry pit in a
// desert becomes a salt flat; a river's surface never climbs downstream, and is held to its style's steepest grade — so
// a river crossing a plateau cuts a CANYON into it, while one that may fall (highlands, mountains) drops over the edge as
// a WATERFALL; mountain rivers sit in V valleys, glacial ones in broad U valleys with braided gravel beds; lowland
// rivers meander.
import { PROVINCES } from './provinces.js';
import { rng, subSeed, makeNoise, smooth, clamp, lerp } from './noise.js';
import { strata } from './relief.js';
import { newLookupOut } from './layout.js';

const TRUNK_GRADE = 0.004, TRUNK_CUT = 60;
/** R5: points (20 m) over which a river comes down to its harbour basin at sea level. */
export const HARBOUR_RAMP = 20;
/** R6: a harbour basin's depth at its middle (m): the coast's own sea bed, so the basin is no dark round pool. */
export const HARBOUR_DEPTH = 3.8;
const MAX_GRADE = { flat: 0.0025, braided: 0.008, v: 0.08, u: 0.025, canyon: 0.0035, wash: 0.012 };
const REACH = { flat: 70, braided: 70, v: 280, u: 720, canyon: 260, wash: 45 };
const VALLEYS = ['flat', 'braided', 'v', 'u', 'canyon', 'wash'];
// S2c (owner 2026-12-10: a dry wash held at sea level cut a 220 m trench 4 km inland; mountain rivers held to their grade
// sat up to 1 km below the land, their banks ending as sheer curtains): the deepest a channel may sit below the land it
// crosses (m). Where the land climbs faster than the style's grade, the channel climbs with it (steeper water) instead
// of cutting deeper. Canyons cut by design; trunks have TRUNK_CUT.
export const MAX_CUT = { flat: 18, braided: 6, v: 80, u: 110, canyon: Infinity, wash: 3 };

// ------------------------------------------------------------------ big rivers (S2): widths, depths, boats
/** The boat the realm's turn-around spots are planned for (README "Boats"): beam (m), draft (m), turning circle (m). */
export const DEFAULT_BOAT = Object.freeze({ beam: 6, draft: 1.2, turn: 25 });
/** A river's width (m) from the water it carries (rain-weighted km²): brooks 3–8 m, rivers tens of metres, the realm's
 *  trunk rivers boosted toward their mouth width (`T` = { f, Qm }: the boost at the mouth and the mouth's water). */
export function riverWidth(Q, T = null) {
  let w = 2 + 0.1 * Q + 1.1 * Math.sqrt(Q);
  // (W1b: the boost reaches further up — Q^0.35, was √Q — so a trunk stays wide enough to sail most of its length)
  if (T) w *= 1 + (T.f - 1) * Math.pow(Math.min(1, Q / T.Qm), 0.35);
  return clamp(w, 3, 240);
}
/** How box-like a river bed is (the power of its cross-section): brooks a round trough, big rivers flat-bottomed. */
export const bedPow = w => 2 + Math.min(2, w / 40);
/** The width (m) of water at least `draft` deep in a channel of width w and centre depth d. */
export const clearWidth = (w, d, draft) => (d <= draft ? 0 : Math.min(w * Math.pow(1 - draft / d, 1 / bedPow(w)), w >= SHELF_W ? w - 2 * (draft - 0.05) / SHELF : w));
/** Big rivers (SHELF_W m and wider) have a shallow shelf along each bank, 1 : 1/SHELF: ~10 m of wading water. */
export const SHELF = 0.12, SHELF_W = 24;
/** C1: a plunge pool's depth is at least this share of its half-width (rivers stay well under it: tests/c1.test.mjs). */
export const POOL_DEEP = 0.3;
/** A flat valley's parts for a channel of half-width w (m past the channel edge + 3): floodplain, terrace step, terrace
 *  (W1b: the floodplain broader on big rivers). */
const flatParts = w => { const fp = 25 + 2.2 * w + 1.6 * Math.max(0, w - 20), step = Math.min(5, 0.6 + 0.06 * w), tw = 30 + 1.4 * w; return { fp, step, tw }; };
/** How far a valley reaches past the channel's edge (half-width w). */
function reachOf(v, w) {
  if (v === 0) { const f = flatParts(w); return 3 + f.fp + 10 + f.tw; }
  return REACH[VALLEYS[v]] + (v === 1 ? w * 2.2 : 0);
}
// past a valley's reach its sides keep rising (1.2 : 1, steepening) until they meet the land, for up to BANK_MAX metres more:
// a valley that stopped dead at its reach left a sheer wall wherever the river runs well below its surroundings
const BANK = 1.2, BANK_MAX = 200;
const bankRise = past => past * (BANK + past * 0.01);      // steepening as it climbs: ~640 m over the 200 m

/** How fast a fall's water leaves its lip (m/s) by its width and flow: the sheet's throw (js/water3d.js) and where
 *  its plunge pool is carved (C1). */
export const fallV0 = (w, q) => 1.2 + Math.min(6, Math.sqrt(Math.max(0.1, q)) * 1.1 + Math.max(3, w) * 0.05);
/** An oasis pool's shore (S2c, owner 2026-12-10: "disappointed the lake is just a circle"): its radius by direction,
 *  a few smooth lobes and coves from its id (the same everywhere), stretched along one axis. */
export function oasisRadius(oa, ang) {
  let h = 0; for (const c of String(oa.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ph = k => ((Math.imul(h ^ (k * 0x9e3779b9), 2654435761) >>> 0) / 4294967296) * 6.2832;
  const st = 0.1 + 0.14 * ((h >>> 3) % 100) / 100;              // stretch
  return oa.r * (1 + st * Math.cos(2 * (ang - ph(1))) + 0.17 * Math.sin(3 * ang + ph(2)) + 0.11 * Math.sin(4 * ang + ph(5)) + 0.08 * Math.sin(5 * ang + ph(3)) + 0.05 * Math.sin(7 * ang + ph(4)) + 0.03 * Math.sin(11 * ang + ph(6)));
}
/** Signed distance (m, roughly) from an oasis pool's shore: < 0 in the water. */
export const oasisShore = (oa, x, z) => { const dx = x - oa.x, dz = z - oa.z, d = Math.hypot(dx, dz), R = oasisRadius(oa, Math.atan2(dz, dx)); return (d / R - 1) * oa.r; };
/** The shore as a polygon (n points) for the near water. */
export const oasisRing = (oa, n = 56, grow = 0) => Array.from({ length: n }, (_, k) => { const a = k / n * 6.2832, r = oasisRadius(oa, a) + grow; return [oa.x + Math.cos(a) * r, oa.z + Math.sin(a) * r]; });

/** Binary min-heap of cell indices by key. */
function heap(cap) {
  const ids = new Int32Array(cap), keys = new Float64Array(cap); let n = 0;
  return {
    get size() { return n; },
    push(id, k) { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= k) break; ids[i] = ids[p]; keys[i] = keys[p]; i = p; } ids[i] = id; keys[i] = k; },
    pop() {
      const top = ids[0], id = ids[--n], k = keys[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && keys[c + 1] < keys[c]) c++; if (keys[c] >= k) break; ids[i] = ids[c]; keys[i] = keys[c]; i = c; }
      ids[i] = id; keys[i] = k; return top;
    },
  };
}

export function findWater(shape, L, n, opts = {}) {
  const S = L.size, cell = S / n, N = n * n;
  const seed = L.seed;
  const r = rng(subSeed(seed, 'water'));
  const nzm = makeNoise(subSeed(seed, 'meander'));
  const o = newLookupOut();
  const H = new Float32Array(N), prov = new Uint8Array(N);
  const provIds = Object.keys(PROVINCES), provIx = Object.fromEntries(provIds.map((id, i) => [id, i]));
  // the region of a cell: from a coarse region grid ({ pn, region }) when given (the world grid is too fine to look up)
  const RG = opts.regionGrid || null;
  const regionAtCell = RG ? (k => { const i = k % n, j = (k - i) / n; return RG.region[Math.min(RG.pn - 1, Math.floor((j + 0.5) * RG.pn / n)) * RG.pn + Math.min(RG.pn - 1, Math.floor((i + 0.5) * RG.pn / n))]; }) : null;
  if (opts.H) {          // the ground already made (realm.js: the world grid, eroded)
    H.set(opts.H);
    for (let k = 0; k < N; k++) prov[k] = provIx[L.seeds[RG ? regionAtCell(k) : opts.region[k]].prov];
  } else for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    H[j * n + i] = shape.macroAt(x, z);
    shape.regionAt(x, z, o);
    prov[j * n + i] = provIx[L.seeds[o.id[0]].prov];
  }
  const provOf = k => PROVINCES[provIds[prov[k]]];
  /** Rain on a cell (the fields' rain per world cell when given, else the province's). */
  const rainOf = opts.rain ? (k => opts.rain[k]) : (k => provOf(k).rain);
  /** The region a cell centre lies in (from the sampled grid when given). */
  const regionOf = k => { if (RG) return regionAtCell(k); if (opts.region) return opts.region[k]; const i = k % n; shape.regionAt((i + 0.5) * cell, ((k - i) / n + 0.5) * cell, o); return o.id[0]; };

  // the sea: below 0 and joined to the realm's edge
  const sea = new Uint8Array(N);
  const q = new Int32Array(N); let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (H[k] < 0 && !sea[k]) { sea[k] = 1; q[qt++] = k; }
  while (qh < qt) {
    const k = q[qh++], i = k % n, j = (k - i) / n;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const m = jj * n + ii; if (!sea[m] && H[m] < 0) { sea[m] = 1; q[qt++] = m; }
    }
  }
  // priority flood from the sea and the edge: F = filled height, rec = the cell each drains into
  const F = new Float32Array(N), rec = new Int32Array(N).fill(-2), order = new Int32Array(N); let on = 0;
  const hp = heap(N);
  for (let k = 0; k < N; k++) {
    const i = k % n, j = (k - i) / n;
    if (sea[k] || i === 0 || j === 0 || i === n - 1 || j === n - 1) { F[k] = sea[k] ? Math.min(H[k], 0) : H[k]; rec[k] = -1; hp.push(k, F[k]); }
  }
  // a tiny random rise per step across flats (so paths wander instead of running as canals), scaled to the cell: on the
  // world grid (16 m) the plan grid's 1 mm a step piled up past the 0.6 m lake test across long filled flats
  const EPS = 1e-3 * Math.min(1, cell / 64); const er = rng(subSeed(seed, 'flood'));
  while (hp.size) {
    const k = hp.pop(); order[on++] = k;
    const i = k % n, j = (k - i) / n;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const m = jj * n + ii; if (rec[m] !== -2) continue;
      F[m] = Math.max(H[m], F[k] + EPS * (di && dj ? 1.414 : 1) * (0.15 + 1.7 * er())); rec[m] = k; hp.push(m, F[m]);
    }
  }
  // lakes: filled pits (connected cells under their spill level); small ones are left as dry dips
  const lake = new Int32Array(N).fill(-1);
  const lakes = [];
  const cellKm2 = (cell * cell) / 1e6;
  const drainedBasins = [];      // pits too small or too deep for a lake: re-routed below
  const minCells = Math.max(6, Math.round((opts.H ? 0.05 : 0.22) / cellKm2));      // W1b: tarns from 0.06 km² on the world grid
  const seen = new Uint8Array(N);
  for (let k0 = 0; k0 < N; k0++) {
    if (seen[k0] || sea[k0] || F[k0] - H[k0] < 0.6) continue;
    const cells = []; qh = qt = 0; q[qt++] = k0; seen[k0] = 1;
    let level = -1e9, sx = 0, sz = 0;
    while (qh < qt) {
      const k = q[qh++]; cells.push(k);
      const i = k % n, j = (k - i) / n; level = Math.max(level, F[k]); sx += i; sz += j;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const m = jj * n + ii; if (!seen[m] && !sea[m] && F[m] - H[m] >= 0.6) { seen[m] = 1; q[qt++] = m; }
      }
    }
    if (cells.length < minCells) { for (const k of cells) F[k] = H[k]; drainedBasins.push(cells); continue; }
    // no lake deeper than its province allows: the rest drains through a gorge cut in the rim (the river carving
    // makes it: its surface is kept from climbing, so it cuts down through the spill point to the new level)
    { const Pm = provOf(cells[0]); let kmin = cells[0]; for (const k of cells) if (H[k] < H[kmin]) kmin = k;
      const allowed = opts.lakeDepthLimit ? Pm.lakeDepth ?? 8 : Infinity;      // W1: a lake fills its basin to the spill
      if (level - H[kmin] > allowed && rainOf(kmin) >= 0.3) {
        level = H[kmin] + allowed;
        drainedBasins.push(cells.slice());
        const keep = new Set([kmin]), st = [kmin];
        const inC = new Set(cells);
        while (st.length) { const k = st.pop(), i = k % n, j = (k - i) / n;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (!keep.has(m) && inC.has(m) && H[m] < level) { keep.add(m); st.push(m); } } }
        for (const k of cells) F[k] = keep.has(k) ? level : H[k];
        cells.length = 0; sx = sz = 0;
        for (const k of keep) { cells.push(k); const i = k % n; sx += i; sz += (k - i) / n; }
        if (cells.length < minCells) { for (const k of cells) F[k] = H[k]; continue; }
      }
    }
    const id = lakes.length;
    for (const k of cells) lake[k] = id;
    lakes.push({ id, level, cells: cells.length, area: cells.length * cell * cell, x: (sx / cells.length + 0.5) * cell, z: (sz / cells.length + 0.5) * cell, _cells: cells });
  }
  // drained basins are re-routed: the old flood crossed them at its fill level in any direction (over inner ridges);
  // now each drains along its LOWEST ground to the cell the flood first entered it by (a flood keyed by the ground
  // itself, from that outlet inwards), so a river leaving it runs down valley floors, not along a ridge in a trench
  if (drainedBasins.length) {
    const pos = new Int32Array(N); for (let t = 0; t < on; t++) pos[order[t]] = t;
    const inR = new Int32Array(N).fill(-1), done = new Uint8Array(N), lh = heap(N);
    drainedBasins.forEach((cells, b) => {
      let out = cells[0]; for (const k of cells) { inR[k] = b; if (pos[k] < pos[out]) out = k; }
      lh.push(out, H[out]); done[out] = 1;
      while (lh.size) {
        const k = lh.pop(), i = k % n, j = (k - i) / n;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
          const m = jj * n + ii; if (inR[m] !== b || done[m]) continue;
          done[m] = 1; rec[m] = k; lh.push(m, H[m]);
        }
      }
    });
    // the order from the outlets up again (donor lists, a walk from every outlet)
    const nd = new Int32Array(N + 1), dn = new Int32Array(N), st = new Int32Array(N);
    for (let k = 0; k < N; k++) if (rec[k] >= 0) nd[rec[k] + 1]++;
    for (let k = 0; k < N; k++) nd[k + 1] += nd[k];
    const fa = nd.slice(0, N); for (let k = 0; k < N; k++) if (rec[k] >= 0) dn[fa[rec[k]]++] = k;
    on = 0;
    for (let k = 0; k < N; k++) {
      if (rec[k] >= 0) continue;
      let sp = 0; st[sp++] = k;
      while (sp) { const c = st[--sp]; order[on++] = c; for (let e = nd[c]; e < nd[c + 1]; e++) st[sp++] = dn[e]; }
    }
  }
  // rain gathered downhill (km², weighted by each province's rain); dry provinces drink some of what passes
  const acc = new Float32Array(N), area = new Float32Array(N);
  const loss = 0.0022 * (cell / 64);
  for (let t = on - 1; t >= 0; t--) {
    const k = order[t]; if (sea[k]) continue;
    const rk = rainOf(k);
    acc[k] += rk * cellKm2; area[k] += cellKm2;
    const to = rec[k]; if (to < 0) continue;
    acc[to] += rk < 0.3 ? acc[k] * (1 - loss) : acc[k]; area[to] += area[k];
  }
  for (const lk of lakes) {
    // the lake's inflow: the most water arriving at any of its cells
    const cells = lk._cells; delete lk._cells;
    let inflow = 0; for (const k of cells) inflow = Math.max(inflow, acc[k]);
    const kc = cells[Math.floor(cells.length / 2)], P = provOf(kc), rc = rainOf(kc);
    lk.dry = rc < 0.3 && inflow < (L.brief.rivers.threshold * 1.5);
    // (Far Wilds C4) brief.lakeStyles { dry, wet, provinces: { id: style } }: a game's own lake looks — a temperate fantasy
    // land's dry-ish meadows got turquoise tropical lagoons ("a flat turquoise lake"); without it, as before
    const LS = L.brief.lakeStyles || {};
    lk.style = lk.dry ? null : (LS.provinces?.[P.id] || P.lakeStyle || (rc < 0.3 ? (LS.dry || 'tropical_lagoon') : (LS.wet || 'lowland_lake'))); lk.province = P.id;
    lk._list = cells;
  }

  // outlines (cells dilated by one, traced as a ring of cell corners: the Water Kit's lake polygon)
  for (const lk of lakes) { lk.ring = outline(lake, n, cell, lk.id, lk._list); delete lk._list; }

  // rivers and dry washes
  const thr = L.brief.rivers.threshold, washThr = L.brief.rivers.wash;
  const kindOf = k => (sea[k] || lake[k] >= 0 ? 0 : acc[k] >= thr ? 2 : area[k] >= washThr && rainOf(k) < 0.3 ? 1 : 0);
  const kind = new Uint8Array(N); for (let k = 0; k < N; k++) kind[k] = kindOf(k);
  // a dry wash running on into wetter country keeps its bed until it meets a river, a lake or the sea (W1b: one ended on
  // a flat in the middle of the land where the rain rose but its water was still too little for a river)
  for (let k0 = 0; k0 < N; k0++) {
    if (kind[k0] !== 1) continue;
    let k = rec[k0], g = 0;
    while (k >= 0 && g++ < N && kind[k] === 0 && !sea[k] && lake[k] < 0) { kind[k] = 1; k = rec[k]; }
  }
  const donor = new Uint8Array(N); for (let k = 0; k < N; k++) if (kind[k] && rec[k] >= 0) donor[rec[k]] = 1;
  const owner = new Int32Array(N).fill(-1);
  const reaches = [];
  const sources = []; for (let k = 0; k < N; k++) if (kind[k] && !donor[k]) sources.push(k);
  sources.sort((a, b) => H[b] - H[a]);
  // trace from every source; the longest go first so main stems own the cells and tributaries join them
  const traces = sources.map(k0 => { const path = []; let k = k0, g = 0; while (k >= 0 && kind[k] && g++ < N) { path.push(k); k = rec[k]; } return { k0, path, end: k }; });
  traces.sort((a, b) => b.path.length - a.path.length);
  for (const t of traces) {
    const cells = []; let into = null, end = 'edge';
    for (const k of t.path) {
      if (owner[k] >= 0) { into = { reach: owner[k], cell: k }; end = 'join'; cells.push(k); break; }
      owner[k] = reaches.length; cells.push(k);
    }
    if (!into) { const e = t.end; end = e < 0 ? 'edge' : sea[e] ? 'sea' : lake[e] >= 0 ? 'lake' : 'edge'; if (e >= 0) cells.push(e); t.endLake = e >= 0 ? lake[e] : -1; }
    if (cells.length < 3) { for (const k of cells) if (owner[k] === reaches.length) owner[k] = -1; continue; }
    reaches.push({ id: reaches.length, cells, into, end, endLake: t.endLake ?? -1 });
  }
  // a reach that joins one traced later is impossible (longest first owns), so ordering by dependency is simple:
  const done = new Array(reaches.length).fill(false), seq = [];
  const visit = R => { if (done[R.id]) return; if (R.into) visit(reaches[R.into.reach]); done[R.id] = true; seq.push(R); };
  for (const R of reaches) visit(R);

  // trunk rivers (S2): the realm's biggest rivers to the sea (up to three), each followed up through any lake it drains,
  // get widths that reach the trunk's mouth width (130 / 95 / 70 m at 32 km, more on bigger realms) — big enough for boats
  const lakeOut = new Map();          // the cell a lake spills into → lake id
  for (let k = 0; k < N; k++) { const id = lake[k]; if (id >= 0 && rec[k] >= 0 && lake[rec[k]] !== id) lakeOut.set(rec[k], id); }
  for (const R of reaches) { R.fromLake = lakeOut.get(R.cells[0]) ?? -1; R.Q = 0; for (const k of R.cells) if (!sea[k] && acc[k] > R.Q) R.Q = acc[k]; }
  { const wet = R => kind[R.cells[0]] === 2;
    // how far up from its mouth a river stays gentle enough to sail (no 1 km stretch climbing more than 1.2%; W1: was 0.6% on the plan grid): a big river
    // that tumbles off a coastal plateau makes a poor trunk
    const gentle = R => {
      const c = R.cells, win = Math.max(2, Math.round(1000 / cell));
      let i = c.length - 1; while (i > 0 && sea[c[i]]) i--;
      const top = i, ys = [];
      let y = 0, j = i;
      for (; j >= 0; j--) { y = Math.max(y + TRUNK_GRADE * cell, F[c[j]] - TRUNK_CUT); ys.push(y); if (ys.length > win && (y - ys[ys.length - 1 - win]) / (win * cell) > 0.012) break; }
      return (top - j) * cell;
    };
    for (const R of reaches) if (R.end === 'sea') R.gentle = gentle(R);
    const cand = reaches.filter(R => R.end === 'sea' && wet(R) && R.cells.length * cell > S * 0.12 && R.gentle > S * 0.06)
      .sort((a, b) => b.Q * Math.min(1, b.gentle / (S * 0.25)) - a.Q * Math.min(1, a.gentle / (S * 0.25)));
    const sizeK = clamp(Math.sqrt(S / 32768), 0.8, 1.3);
    const trunkReaches = [];
    cand.slice(0, 3).forEach((R, rank) => {
      if (rank && R.Q < cand[0].Q * 0.2) return;
      const target = [130, 95, 70][rank] * sizeK, T = { rank, Qm: R.Q, f: Math.max(1, target / riverWidth(R.Q)), target };
      let cur = R;
      for (let g = 0; cur && g < 8; g++) {
        cur.trunk = T; trunkReaches.push(cur);
        const L0 = cur.fromLake; if (L0 < 0) break;
        cur = reaches.filter(o => o.end === 'lake' && o.endLake === L0 && wet(o)).sort((a, b) => b.Q - a.Q)[0];
      }
    });
    // W1b (owner: "big rivers that can fit boats in them"): a trunk's big tributaries are boat rivers too — every wet
    // river joining a trunk with at least a sixth of the trunk's water gets a mouth width up to ~45% of the trunk's
    // (same rank: one trunk system), and the same gentle floodplain valley
    const isTrunk = new Set(trunkReaches);
    for (let pass = 0; pass < 2; pass++) for (const R of reaches) {
      if (R.trunk || R.end !== 'join' || !wet(R)) continue;
      const P = reaches[R.into.reach]; if (!P || !P.trunk || !isTrunk.has(P)) continue;
      const T0 = P.trunk; if (R.Q < T0.Qm * 0.16 || R.cells.length * cell < 3000) continue;
      const tw = T0.target * (T0.trib ? 0.7 : 0.45) * Math.sqrt(Math.min(1, R.Q / (T0.Qm * 0.5)));
      R.trunk = { rank: T0.rank, Qm: R.Q, f: Math.max(1, tw / riverWidth(R.Q)), target: tw, trib: true }; isTrunk.add(R);
    }
  }

  // each reach → a smooth line with surface, width, style; then split by style
  const rivers = [], falls = [];
  const look = newLookupOut();
  const surfAt = new Map();      // reach id → { pts } for joins
  for (const R of seq) {
    const f0 = falls.length;          // this river's falls start here (W1b: merged below)
    // cell centres → corner-cut line, carrying acc / F / kind
    let pts = R.cells.map(k => { const i = k % n, j = (k - i) / n; return [(i + 0.5) * cell, (j + 0.5) * cell, acc[k], F[k], kind[k] === 1 ? 0 : 1, k]; });
    if (R.end === 'join') { const J = surfAt.get(R.into.reach); const jp = J && nearestPt(J, pts.at(-1)[0], pts.at(-1)[1]); if (jp) { pts.at(-1)[0] = jp.x; pts.at(-1)[1] = jp.z; } }
    // S2c (owner 2026-12-10: "rivers that follow a grid structure. Rivers never do this"): the cell centres step in right
    // angles and 45° runs; a weighted average over ±3 cells first (the ends stay put) turns the steps into curves
    if (pts.length > 4) {
      const Wt = [1, 2, 3, 4, 3, 2, 1], m0 = pts.length;
      const sm = pts.map((p0, i) => {
        if (i === 0 || i === m0 - 1) return p0;
        const r = Math.min(3, i, m0 - 1 - i); let sx = 0, sz = 0, sw = 0;
        for (let k = -r; k <= r; k++) { const w = Wt[k + 3]; sx += pts[i + k][0] * w; sz += pts[i + k][1] * w; sw += w; }
        return [sx / sw, sz / sw, p0[2], p0[3], p0[4], p0[5]];
      });
      pts = sm;
    }
    for (let round = 0; round < 3; round++) {
      if (pts.length < 3) break;
      const out = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1];
        const mix = (u) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u, A[3] + (B[3] - A[3]) * u, u < 0.5 ? A[4] : B[4], u < 0.5 ? A[5] : B[5]];
        if (i > 0) out.push(mix(0.25));
        if (i < pts.length - 2) out.push(mix(0.75));
      }
      out.push(pts.at(-1)); pts = out;
    }
    // resample every ~20 m
    const res = [pts[0]];
    { let carry = 0; const STEP = 20;
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1], L2 = Math.hypot(B[0] - A[0], B[1] - A[1]);
        let u = STEP - carry;
        while (u < L2) { const f = u / L2; res.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, A[3] + (B[3] - A[3]) * f, f < 0.5 ? A[4] : B[4], f < 0.5 ? A[5] : B[5]]); u += STEP; }
        carry = L2 - (u - STEP);
      }
      if (Math.hypot(res.at(-1)[0] - pts.at(-1)[0], res.at(-1)[1] - pts.at(-1)[1]) > 4) res.push(pts.at(-1)); else res[res.length - 1] = pts.at(-1);
    }
    // per point: province river rules, width, valley kind
    const P = res.map(p => {
      shape.regionAt(p[0], p[1], look);
      const pv = PROVINCES[L.seeds[look.id[0]].prov];
      const w = p[4] ? riverWidth(p[2], R.trunk) : clamp(1.1 * Math.sqrt(p[2] * 4) + 2, 4, 40);
      return { x: p[0], z: p[1], acc: p[2], F: p[3], wet: !!p[4], w, pv, cellK: p[5] };
    });
    // grade along the line (from the filled heights over ±160 m) → fast or slow water, valley kind
    for (let i = 0; i < P.length; i++) {
      // big rivers judge their grade over a longer stretch (±500 m): the plan grid's bumps are not their rapids
      const hw = P[i].w > 40 ? 25 : 8, a = P[Math.max(0, i - hw)], b = P[Math.min(P.length - 1, i + hw)];
      const dist = Math.max(20, (Math.min(P.length - 1, i + hw) - Math.max(0, i - hw)) * 20);
      const g = Math.max(0, (Math.max(0, a.F) - Math.max(0, b.F)) / dist), rv = P[i].pv.river || {};      // the sea floor is not part of the grade
      const p = P[i];
      // a big river (> 40 m) is fast water only on mountain grades: elsewhere it cuts itself a broad, gentle valley
      p.fast = g > (p.w > 40 ? 0.03 : 0.012);
      p.grade = g;
      // a trunk river below mountain grades sits in a broad flat valley it cuts itself (see the surface below), except
      // where its province braids it on a flat glacial floor
      if (R.trunk && p.wet && g < 0.08 && !rv.canyon) p.fast = false;
      p.valley = !p.wet ? 'wash' : R.trunk && !rv.canyon && g < 0.08 && !(rv.braided && g < 0.008) ? 'flat' : rv.canyon ? 'canyon' : rv.uvalley && p.w > 7 && g < 0.06 ? 'u' : rv.braided && g < 0.02 && p.w > 9 ? 'braided' : p.fast ? 'v' : 'flat';
      p.style = !p.wet ? 'desert_wash' : (p.fast ? rv.fast : rv.slow) || 'lowland';
      p.meander = (!!rv.meander || (R.trunk && !rv.canyon)) && g < 0.004 && p.wet;      // W1b: trunks meander on their floodplains
      p.falls = !!rv.falls;
    }
    // meanders: a lateral swing that grows from nothing at the ends
    { let phase = r() * 6.28, along = 0;
      const total = (P.length - 1) * 20;
      for (let i = 1; i < P.length - 1; i++) {
        const p = P[i];
        along += 20;
        const lambda = 11 * p.w + 90;
        phase += (20 / lambda) * 6.283 * (0.8 + 0.4 * nzm.n2(p.x / 3000, p.z / 3000));
        // meandering lowland rivers swing wide; every other river wanders gently, in bends that grow with its width (S2c)
        const A = (p.meander ? Math.min(2.6 * p.w + 20, 170) : Math.min(0.7 * p.w + 10, 40) * (0.6 + 0.4 * nzm.n2(p.z / 1700, p.x / 1700)) * (opts.H ? 1 - smooth(0.004, 0.015, p.grade) : 1)) * smooth(0, 500, along) * smooth(0, 500, total - along);
        const dx = P[i + 1].x - P[i - 1].x, dz = P[i + 1].z - P[i - 1].z, l = Math.hypot(dx, dz) || 1;
        const off = A * Math.sin(phase);
        p.mx = -dz / l * off; p.mz = dx / l * off;
      }
      for (const p of P) if (p.mx !== undefined) { p.x += p.mx; p.z += p.mz; }
    }
    // W1: on the world grid, a river that is not on a flat floodplain settles onto its valley's floor: each point slides
    // sideways to the lowest ground within ~a channel width (sub-cell: the grid sampled between cells), the slide
    // smoothed along the river. The cell path's smoothing and wander could leave a steep river running along its
    // valley's side, with the true floor beside it lower than its water (a river perched above a gully).
    if (opts.H && P.length > 6) {
      const Hs = (x, z) => { const fx = clamp(x / cell - 0.5, 0, n - 1.001), fz = clamp(z / cell - 0.5, 0, n - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v; };
      const off = new Float64Array(P.length), nx = new Float64Array(P.length), nzz = new Float64Array(P.length);
      for (let i = 1; i < P.length - 1; i++) {
        const p = P[i], dx = P[i + 1].x - P[i - 1].x, dz = P[i + 1].z - P[i - 1].z, l = Math.hypot(dx, dz) || 1;
        nx[i] = -dz / l; nzz[i] = dx / l;
        const wgt = smooth(0.002, 0.008, p.grade); if (wgt <= 0) continue;
        const R = Math.min(64, cell + p.w * 0.8 + 10); let best = Hs(p.x, p.z), bo = 0;
        for (let t = -4; t <= 4; t++) { if (!t) continue; const o = R * t / 4, h = Hs(p.x + nx[i] * o, p.z + nzz[i] * o) + Math.abs(o) * 0.002; if (h < best - 0.05) { best = h; bo = o; } }
        off[i] = bo * wgt;
      }
      for (let i = 1; i < P.length - 1; i++) { let s2 = 0, c2 = 0; for (let k = Math.max(1, i - 4); k <= Math.min(P.length - 2, i + 4); k++) { s2 += off[k]; c2++; } const o = s2 / c2; P[i].x += nx[i] * o; P[i].z += nzz[i] * o; }
    }
    // the province's river style shapes the width (smoothed along the river, so a change of style never steps it):
    // braided wide and shallow, canyon rivers narrow and deep, lowland meanders a little wider
    { const fac = P.map(p => (p.valley === 'braided' ? 1.5 : p.valley === 'canyon' ? 0.6 : p.meander ? 1.1 : 1));
      for (let i = 0; i < P.length; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 8); k <= Math.min(P.length - 1, i + 8); k++) { s += fac[k]; c++; } if (P[i].wet) P[i].w = Math.min(260, P[i].w * s / c); }
    }
    // the surface: from the mouth up; never climbs downstream; held to the style's grade unless it may fall
    const m = P.length;
    let endS;
    if (R.end === 'sea') endS = 0.05;
    else if (R.end === 'lake' && R.endLake >= 0) endS = lakes[R.endLake].level;
    else if (R.end === 'join') { const J = surfAt.get(R.into.reach); const jp = J && nearestPt(J, P[m - 1].x, P[m - 1].z); endS = jp ? jp.y : P[m - 1].F - 0.5; }
    else endS = P[m - 1].F - 0.5;
    P[m - 1].y = endS;
    for (let i = m - 2; i >= 0; i--) {
      const p = P[i], nxt = P[i + 1];
      const ds = Math.hypot(p.x - nxt.x, p.z - nxt.z) || 20;
      const nat = p.F - 0.4;
      const trunk = R.trunk && p.wet && p.valley === 'flat';
      const lim = nxt.y + (trunk ? TRUNK_GRADE : MAX_GRADE[p.valley]) * ds;
      if (nat > lim) {
        // a trunk river cuts a valley up to TRUNK_CUT deep at a gentle grade; where the land climbs faster, its water
        // climbs with it as rapids (the fall line: boats stop there, a portage)
        if (trunk) p.y = Math.max(lim, nat - TRUNK_CUT);
        else if (p.falls && p.wet && nat - lim > 15) { p.y = nat; falls.push({ x: (p.x + nxt.x) / 2, z: (p.z + nxt.z) / 2, top: nat, bottom: nxt.y, w: p.w, dir: [(nxt.x - p.x) / ds, (nxt.z - p.z) / ds], i }); p.fallHere = true; }
        else p.y = Math.max(lim, nat - MAX_CUT[p.valley]);
      } else p.y = nat;            // lower than downstream is mended by the pass below (by lowering, never by lifting)
    }
    // and downstream: water never climbs — a river leaving a drained basin cuts its gorge down to the basin floor
    // never above the broad ground it runs over (a river is never carried on a wall), then never climbing downstream
    for (const p of P) { const k = p.cellK; if (k < 0 || k >= N || lake[k] >= 0 || sea[k]) continue; const top = Math.max(H[k], 0) + 0.3; if (p.y > top) p.y = top; }      // (not in a lake or the sea: there the water is the lake's)
    for (let i = 1; i < m; i++) if (P[i].y > P[i - 1].y) P[i].y = P[i - 1].y;
    for (const p of P) if (p.y < 0.02) p.y = 0.02;            // rivers run down to the sea, never below it
    // W1: every step where the water drops 6 m+ between two points (20 m) is a waterfall, whatever the province —
    // a hanging side valley meeting a deep trunk canyon, a river leaving a tableland (recorded for the waterfall
    // system, plan step 8)
    // W1b (lead: "136 small falls on seed 1"): a chain of steps close together (3 m+ in 20 m, no more than 200 m apart,
    // over at most 300 m) is ONE waterfall: the whole drop is taken at the chain's head and the water below runs nearly
    // level in the gorge the fall has cut back (the carving lowers the bed with it: lowering water never perches it);
    // a chain dropping less than 6 m stays as rapids. Each fall records its height, width and flow (plan step 8).
    if (opts.H) {
      falls.length = f0; for (const p of P) p.fallHere = false;
      let i = 0;
      while (i < m - 1) {
        if (!(P[i].y - P[i + 1].y > 3 && P[i].wet)) { i++; continue; }
        let a = i, b = i;
        for (let k = i + 1; k < m - 1 && k <= b + 10 && k - a <= 15; k++) if (P[k].y - P[k + 1].y > 3 && P[k].wet) b = k;
        const top = P[a].y, bottom = P[b + 1].y, D = top - bottom;
        if (D >= 6) {
          for (let k = a + 1; k <= b; k++) P[k].y = bottom + (b + 1 - k) * 0.04;
          const p0 = P[a], q0 = P[a + 1], ds = Math.hypot(q0.x - p0.x, q0.z - p0.z) || 20;
          falls.push({ x: (p0.x + q0.x) / 2, z: (p0.z + q0.z) / 2, top, bottom: q0.y, h: +(top - q0.y).toFixed(1), w: p0.w, q: +p0.acc.toFixed(1), dir: [(q0.x - p0.x) / ds, (q0.z - p0.z) / ds], i: a, steps: b - a + 1 });
          p0.fallHere = true;
        }
        i = b + 1;
      }
    }
    // rapids: where the WATER itself drops fast (over ±80 m of its path: 0.9% on a big river, 1.2% on a small one)
    { const along = [0]; for (let i = 1; i < m; i++) along.push(along[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
      for (let i = 0; i < m; i++) { const a = Math.max(0, i - 4), b = Math.min(m - 1, i + 4); P[i].rapid = P[i].wet && (P[a].y - P[b].y) / Math.max(20, along[b] - along[a]) > (P[i].w > 30 ? 0.009 : 0.012); } }
    // depth from the width and the valley: braided shallow, canyons deep, big lowland rivers deep enough for boats
    { const d0 = P.map(p => !p.wet ? 0.9 : p.valley === 'braided' ? clamp(0.45 + 0.004 * p.w, 0.5, 1.1) : p.valley === 'canyon' ? clamp(1 + 0.08 * p.w, 1.5, 9)
        : p.valley === 'v' ? clamp(0.5 + 0.035 * p.w, 0.6, 2.5) : Math.max(clamp(0.6 + 0.05 * p.w, 0.7, 8), R.trunk ? Math.min(8, 1.5 + 0.04 * p.w) : 0,
          // W1b: a gentle river 16 m+ wide is deep enough for a small boat (no 30 m river 1.4 m deep)
          p.w >= 16 && p.grade < 0.004 && !p.fast ? Math.min(6, 1.7 + 0.025 * p.w) : 0));
      for (let i = 0; i < m; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 4); k <= Math.min(m - 1, i + 4); k++) { s += d0[k]; c++; } P[i].d = P[i].wet ? Math.min(d0[i] * 1.25, s / c) : 0.9; }
    }
    // C1 (research §4: "a carved plunge pool below, with depth roughly proportional to drop × √flow"): below every fall
    // the river widens into a pool and its bed deepens, over the first ~5 points (~100 m) past the foot. It is the river's
    // own width and depth, so the carving (G and the fine ground), realm.waterAt (wading / swimming), the ribbons and
    // the map all have the same pool. The water surface is the river's (the gorge level below the fall).
    if (opts.H) for (let fi = f0; fi < falls.length; fi++) {
      const f = falls[fi], h = f.h ?? f.top - f.bottom, q = Math.max(0.1, f.q ?? 1), foot = f.i + 1;
      const half = clamp(0.3 * f.w + 0.55 * Math.sqrt(h * q), f.w * 0.5 + 3, 32), depth = clamp(Math.max(1 + 0.012 * h * Math.sqrt(q), (POOL_DEEP + 0.04) * half), 2, 12);
      f.pool = { r: +half.toFixed(1), d: +depth.toFixed(1) };
      // centred where the water lands: thrown out from the lip by its flow (the sheet in js/water3d.js does the same)
      const c = foot + Math.round(fallV0(f.w, q) * Math.sqrt(2 * h / 9.81) / 20);
      for (let k = foot; k <= c + 3; k++) {
        const p = P[k]; if (!p || !p.wet) break;
        const g = Math.max(k < c ? 0.4 : 0, [1, 0.8, 0.4, 0.12][Math.abs(k - c)] ?? 0);
        p.w = Math.max(p.w, lerp(p.w, half * 2, g)); p.d = Math.max(p.d, lerp(p.d, depth, g)); p.pool = 1;
      }
      f.pool.at = Math.min(c, m - 1) - f.i;
    }
    surfAt.set(R.id, P);
    R.P = P;
    if (R.end === 'join') { const J = surfAt.get(R.into.reach); R.joinAt = J ? nearestIdx(J, P[m - 1].x, P[m - 1].z) : -1; }
  }

  // boats (S2): navigable stretches for the realm's default boat, turn-around spots (harbour basins at the mouths, pools
  // at the head of navigation, at confluences and every few km, wide bends, lakes on the trunks) widened into the
  // channels, so the carving and the near water draw them
  const spots = [], riverLakes = [];
  planBoats({ seq, reaches, lakes, spots, riverLakes, H, n, cell, r, S, lake, sea });

  for (const R of seq) {
    const P = R.P, m = P.length;
    // split into runs of one style (short runs merge into the one before)
    const runs = [];
    for (let i = 0; i < m; i++) {
      const key = P[i].style + '|' + (P[i].wet ? 1 : 0);
      if (!runs.length || runs.at(-1).key !== key || (i > 0 && P[i - 1].fallHere)) runs.push({ key, from: i, to: i });
      else runs.at(-1).to = i;
    }
    for (let k = 1; k < runs.length; k++) if (runs[k].to - runs[k].from < 12 && !P[runs[k].from - 1]?.fallHere) { runs[k - 1].to = runs[k].to; runs.splice(k, 1); k--; }
    for (const run of runs) {
      const a = Math.max(0, run.from - (run.from > 0 && !P[run.from - 1].fallHere ? 1 : 0)), b = run.to;   // share the joint point
      if (b - a < 1) continue;
      const pts = P.slice(a, b + 1);
      const p0 = P[run.from];
      rivers.push({
        id: 'r' + rivers.length, reach: R.id, i0: a, style: p0.style, wet: p0.wet, valley: p0.valley,
        pts: pts.map(p => { const o = { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(3), w: +p.w.toFixed(2), d: +p.d.toFixed(2), v: VALLEYS.indexOf(p.valley) }; if (p.rapid) o.r = 1; if (p.pool) o.pool = 1; return o; }),
        end: run.to === m - 1 ? R.end : 'style', length: (b - a) * 20,
        ...(run.to === m - 1 && R.harbourDepth ? { harbourDepth: R.harbourDepth, harbourRim: R.harbourRim } : {}),      // R6: a harbour basin's depth, its rim
      });
    }
  }
  const reachInfo = reaches.map(R => ({ id: R.id, end: R.end, n: R.P ? R.P.length : 0, into: R.into && R.joinAt >= 0 ? { reach: R.into.reach, i: R.joinAt } : null, lake: R.end === 'lake' ? R.endLake : -1, fromLake: R.fromLake, trunk: R.trunk ? R.trunk.rank : -1, wet: kind[R.cells[0]] === 2 }));
  for (const R of reaches) delete R.P;
  for (const f of falls) { f.top = +f.top.toFixed(2); f.bottom = +f.bottom.toFixed(2); f.h ??= +(f.top - f.bottom).toFixed(1); f.w = +f.w.toFixed(1); }

  // oases: low, flat spots in the dunes away from rivers (per province feature count, spaced)
  const oases = [];
  // (searched on a ~64 m copy of the grid: the world grid's 16 m cells make the hollow test far too slow)
  ((n, cell, N, H, sea, lake, kind, regionOf) => { const want = {};
    for (const s of L.seeds) if (s.inside) { const k = PROVINCES[s.prov].features?.oasis; if (k) want[s.id] = k; }
    const cand = [];
    const rad = Math.max(2, Math.round(700 / cell));
    for (let j = rad; j < n - rad; j += 2) for (let i = rad; i < n - rad; i += 2) {
      const k = j * n + i; if (sea[k] || lake[k] >= 0 || kind[k] === 2) continue;
      // a hollow: no lower ground than ~4 m below within ~700 m (the spring rises where the ground is low), clear of salt pans
      let low = true; for (let dj = -rad; dj <= rad && low; dj += 2) for (let di = -rad; di <= rad; di += 2) { const m = (j + dj) * n + i + di; if (H[m] < H[k] - 4 || (lake[m] >= 0 && Math.abs(dj) + Math.abs(di) < rad)) { low = false; break; } }
      if (!low) continue;
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, rg = regionOf(k);
      if (want[rg]) cand.push({ x, z, region: rg, h: H[k] });
    }
    for (let t = cand.length - 1; t > 0; t--) { const u = Math.floor(r() * (t + 1)); [cand[t], cand[u]] = [cand[u], cand[t]]; }
    const count = {};
    for (const c of cand) {
      if ((count[c.region] || 0) >= want[c.region]) continue;
      if (oases.some(q2 => Math.hypot(q2.x - c.x, q2.z - c.z) < 2200)) continue;
      count[c.region] = (count[c.region] || 0) + 1;
      oases.push({ id: 'oasis' + oases.length, x: c.x, z: c.z, r: 40 + r() * 55, level: 0, region: c.region });
    }
    // every desert that wants an oasis gets at least one: its lowest open ground, clear of salt pans and rivers
    // cells with a lake within rr cells (a square window), worked out once (two passes) instead of per cell
    let nearLake = null;
    const rr = Math.max(2, Math.round(500 / cell));
    for (const id of Object.keys(want)) {
      if (count[id]) continue;
      if (!nearLake) {
        const row = new Uint8Array(N); nearLake = new Uint8Array(N);
        for (let j = 0; j < n; j++) { let last = -1e9; for (let i = 0; i < n; i++) { if (lake[j * n + i] >= 0) last = i; if (i - last <= rr) row[j * n + i] = 1; } last = 1e9; for (let i = n - 1; i >= 0; i--) { if (lake[j * n + i] >= 0) last = i; if (last - i <= rr) row[j * n + i] = 1; } }
        for (let i = 0; i < n; i++) { let last = -1e9; for (let j = 0; j < n; j++) { if (row[j * n + i]) last = j; if (j - last <= rr) nearLake[j * n + i] = 1; } last = 1e9; for (let j = n - 1; j >= 0; j--) { if (row[j * n + i]) last = j; if (last - j <= rr) nearLake[j * n + i] = 1; } }
      }
      let best = -1;
      for (let k = 0; k < N; k++) {
        if (sea[k] || lake[k] >= 0 || kind[k] === 2 || (best >= 0 && H[k] >= H[best])) continue;
        const i = k % n, j = (k - i) / n; if (i < 3 || j < 3 || i > n - 4 || j > n - 4) continue;
        if (nearLake[k]) continue;
        if (String(regionOf(k)) === id) best = k;
      }
      if (best >= 0) { const i = best % n, j = (best - i) / n; oases.push({ id: 'oasis' + oases.length, x: (i + 0.5) * cell, z: (j + 0.5) * cell, r: 45 + r() * 50, level: 0, region: +id }); }
    }
  })(...coarseOf(n, cell, H, sea, lake, kind, regionOf));

  const D = {
    size: S, grid: { n, cell, H, F, sea, lake, acc, rec, kind, prov, provIds },
    rivers, lakes, oases, falls, reaches: reachInfo, spots, riverLakes,
    stats: { rivers: rivers.length, wet: rivers.filter(r2 => r2.wet).length, washes: rivers.filter(r2 => !r2.wet).length, lakes: lakes.filter(l => !l.dry).length, saltflats: lakes.filter(l => l.dry).length, oases: oases.length, falls: falls.length, km: Math.round(rivers.reduce((a, r2) => a + r2.length, 0) / 1000), trunks: new Set(reachInfo.filter(q2 => q2.trunk >= 0).map(q2 => q2.trunk)).size, spots: spots.length, maxWidth: Math.round(rivers.reduce((a, r2) => (r2.wet ? r2.pts.reduce((b, p) => Math.max(b, p.w), a) : a), 0)) },
  };
  return waterIndex(D);
}

/** Douglas-Peucker on a closed ring (split at its two farthest-apart points). */
function simplifyRing(ring, tol) {
  const n = ring.length; let a = 0, b = 0, far = -1;
  for (let i = 0; i < n; i++) { const d = (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2; if (d > far) { far = d; b = i; } }
  const keep = new Uint8Array(n); keep[a] = keep[b] = 1;
  const seg = (i0, i1) => {           // indices along the ring from i0 to i1 (wrapping)
    const st = [[i0, i1]];
    while (st.length) {
      const [p, q] = st.pop(); const len = (q - p + n) % n; if (len < 2) continue;
      const [x0, z0] = ring[p], [x1, z1] = ring[q], dx = x1 - x0, dz = z1 - z0, ll = Math.hypot(dx, dz) || 1;
      let best = -1, bi = -1;
      for (let t = 1; t < len; t++) { const i = (p + t) % n, d = Math.abs((ring[i][0] - x0) * dz - (ring[i][1] - z0) * dx) / ll; if (d > best) { best = d; bi = i; } }
      if (best > tol) { keep[bi] = 1; st.push([p, bi], [bi, q]); }
    }
  };
  seg(a, b); seg(b, a);
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(ring[i]);
  return out.length >= 3 ? out : ring;
}

/** A ~64 m copy of the grid for searches (mean height; sea / lake / river if any fine cell is). */
function coarseOf(n, cell, H, sea, lake, kind, regionOf) {
  const f = Math.max(1, Math.round(64 / cell));
  if (f === 1) return [n, cell, n * n, H, sea, lake, kind, regionOf];
  const m = Math.floor(n / f), M = m * m, Hc = new Float32Array(M), sc = new Uint8Array(M), lc = new Int32Array(M).fill(-1), kc = new Uint8Array(M);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    let sh = 0; const q = j * m + i;
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const k = (j * f + b) * n + i * f + a; sh += H[k]; if (sea[k]) sc[q] = 1; if (lake[k] >= 0) lc[q] = lake[k]; if (kind[k] === 2) kc[q] = 2; }
    Hc[q] = sh / (f * f);
  }
  const rOf = q => { const i = q % m, j = (q - i) / m; return regionOf((j * f + (f >> 1)) * n + i * f + (f >> 1)); };
  return [m, cell * f, M, Hc, sc, lc, kc, rOf];
}

/** Long bars along a braided bed (cheap value noise, -1..1, stretched one way). */
function barNoise(x, z) {
  const u = x / 38 + z / 61, v = z / 13 - x / 29;
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const h = (a, b) => { let t = Math.imul(a, 374761393) + Math.imul(b, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 2147483648 - 1; };
  const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  return (h(i, j) * (1 - su) + h(i + 1, j) * su) * (1 - sv) + (h(i, j + 1) * (1 - su) + h(i + 1, j + 1) * su) * sv;
}

/** The carving and lookup functions over found water (also rebuilt from transferred data in a worker). */
export function waterIndex(D) {
  // the lakes' cells on the world grid (W1) when there is one, so salt flats and lake levels are the drawn basin's own
  const LG = D.fine || D.grid;
  const S = D.size, { n, cell, lake } = LG, rivers = D.rivers, oases = D.oases, lakes = D.lakes;
  // ------------------------------------------------------------------ the carving index (segments in 256 m buckets)
  const segs = [];      // [x0, z0, x1, z1, y0, y1, w0, w1, d0, d1, valley, wet]
  for (const rv of rivers) for (let i = 0; i < rv.pts.length - 1; i++) { const a = rv.pts[i], b = rv.pts[i + 1]; segs.push([a.x, a.z, b.x, b.z, a.y, b.y, a.w / 2, b.w / 2, a.d, b.d, a.v, rv.wet ? 1 : 0]); }
  const SEG = new Float64Array(segs.length * 12); segs.forEach((s, i) => SEG.set(s, i * 12));
  const B = 256, nb = Math.ceil(S / B) + 1;
  const buckets = new Map();
  for (let si = 0; si < segs.length; si++) {
    const s = segs[si], reach = reachOf(s[10], Math.max(s[6], s[7])) + Math.max(s[6], s[7]) * (s[10] === 1 ? 3.2 : 1) + 30 + BANK_MAX;
    const i0 = Math.floor((Math.min(s[0], s[2]) - reach) / B), i1 = Math.floor((Math.max(s[0], s[2]) + reach) / B);
    const j0 = Math.floor((Math.min(s[1], s[3]) - reach) / B), j1 = Math.floor((Math.max(s[1], s[3]) + reach) / B);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = j * 100000 + i; let a = buckets.get(key); if (!a) buckets.set(key, a = []); a.push(si); }
  }
  for (const [k, a] of buckets) buckets.set(k, Int32Array.from(a));
  const oasisIdx = oases;
  // R6 (owner 2026-12-11: from high above the harbour basin's round edge showed through the water as a lighter ring):
  // a basin was the river's channel widened to 150–340 m and dug to its own depth (-7 m), a dark round pool with a
  // steep wall, and between it and the open sea (-3.5 … -4.5 m on seed 1) the old coast stayed as a shallow lip
  // (-0.6 m): a pale ring. A basin's bed is now a gentle bowl at the coast's own sea depth (HARBOUR_DEPTH), rising
  // smoothly to its shore, and the lip is opened into a fan out to sea. Basin segments: both ends at sea level (R5:
  // only harbour basins lie exactly at 0), wet. Applied to the world grid (carveGrid) and the fine ground (carve).
  const isHarb = o2 => SEG[o2 + 4] === 0 && SEG[o2 + 5] === 0 && SEG[o2 + 11] === 1;
  // each basin's seaward end: which way the open sea lies round it (24 directions, from the world grid's sea cells
  // 1.5 basin half-widths out, softened): toward the sea the bowl stays deep to its edge and the lip opens out
  const harbs = [];
  { let o = 0; for (const rv of rivers) { const n2 = rv.pts.length - 1; if (n2 > 0 && isHarb(o + (n2 - 1) * 12)) { const e = o + (n2 - 1) * 12, x = SEG[e + 2], z = SEG[e + 3], w = SEG[e + 7], raw = new Float32Array(24);
    const seaAt = (px, pz) => { if (!LG.sea) return 0; const i = Math.floor(px / cell), j = Math.floor(pz / cell); return i < 0 || j < 0 || i >= n || j >= n ? 1 : LG.sea[j * n + i] ? 1 : 0; };
    for (let k = 0; k < 24; k++) { const an = k / 24 * Math.PI * 2; raw[k] = (seaAt(x + Math.cos(an) * w * 1.5, z + Math.sin(an) * w * 1.5) + seaAt(x + Math.cos(an) * w * 2.2, z + Math.sin(an) * w * 2.2)) / 2; }
    const sw = new Float32Array(24); for (let k = 0; k < 24; k++) sw[k] = (raw[(k + 23) % 24] + 2 * raw[k] + raw[(k + 1) % 24]) / 4;
    harbs.push({ x, z, w, sw, dh: rv.harbourDepth || HARBOUR_DEPTH, rim: rv.harbourRim || null }); } o += Math.max(0, n2) * 12; } }
  const harbKeys = new Set();        // the buckets a basin segment reaches (every other point skips the bowl at once)
  for (const [k, a] of buckets) for (const si of a) if (isHarb(si * 12)) { harbKeys.add(k); break; }
  for (const H of harbs) { const R = H.w * 2.6; for (let j = Math.floor((H.z - R) / B); j <= Math.floor((H.z + R) / B); j++) for (let i = Math.floor((H.x - R) / B); i <= Math.floor((H.x + R) / B); i++) harbKeys.add(j * 100000 + i); }
  function harbourBowl(x, z, h) {
    if (!harbs.length || !harbKeys.has(Math.floor(z / B) * 100000 + Math.floor(x / B))) return h;
    // the nearest basin end and how much the sea lies in this direction from it
    let H = null, hd = Infinity; for (const o of harbs) { const d = Math.hypot(x - o.x, z - o.z) / o.w; if (d < hd) { hd = d; H = o; } }
    if (!H || hd > 3.2) return h;
    // inside the basin: the wide part only (the river narrowing upstream keeps its own channel — and its boats' depth)
    let bq = Infinity, inRiver = false;
    scan(x, z, (o2, d, t) => {
      const w = SEG[o2 + 6] + (SEG[o2 + 7] - SEG[o2 + 6]) * t;
      if (!isHarb(o2)) { if (SEG[o2 + 11] && d < w) inRiver = true; return; }      // the river coming in keeps its channel
      if (w < 0.55 * H.w) return; const q = d / Math.max(1, w); if (q < bq) bq = q;
    });
    let sea = 0, rim = 0;
    if (H) { let an = Math.atan2(z - H.z, x - H.x) / (Math.PI * 2) * 24; an = (an + 24) % 24; const k = Math.floor(an), f = an - k; sea = (H.sw[k] * (1 - f) + H.sw[(k + 1) % 24] * f) * (1 - smooth(1.6, 2.6, hd)); if (H.rim) rim = H.rim[k] * (1 - f) + H.rim[(k + 1) % 24] * f; }
    if (bq < 1) {
      if (h >= 0.5) return h;
      // a bowl rising to its shore — to the natural floor just past its rim (a shelf, the sea), to 0 where land is;
      // toward the open sea it stays deep to the edge (no lip, no ring)
      const B = -lerp(H.dh, Math.max(rim, H.dh * sea), smooth(0.35, 1, bq)) - 0.03;
      return inRiver ? Math.min(B, h) : B;
    }
    // just outside, toward the sea: the old coast's shallow lip lowered, out to where the sea floor is its own
    if (sea > 0.01 && h < 0.3 && hd < 2.6) { const tgt = lerp(-H.dh, h, smooth(1.0, 2.4, hd)); return Math.min(h, lerp(h, tgt, sea)); }
    return h;
  }

  // the levels of the oasis ponds come from the ground around them (set by realm.js once the shape can carve: see fixOases)

  const nearOut = { d: 0, w: 0, s: 0, depth: 0, valley: 0, wet: 1, t: 0, seg: -1 };
  /** Every segment near the point: the nearest one (its distance, half-width, surface…) and the lowest valley over all. */
  function scan(x, z, cb) {
    const a = buckets.get(Math.floor(z / B) * 100000 + Math.floor(x / B));
    if (!a) return;
    for (let q2 = 0; q2 < a.length; q2++) {
      const o2 = a[q2] * 12;
      const x0 = SEG[o2], z0 = SEG[o2 + 1], dx = SEG[o2 + 2] - x0, dz = SEG[o2 + 3] - z0;
      const ll = dx * dx + dz * dz || 1;
      let t = ((x - x0) * dx + (z - z0) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = x0 + dx * t - x, pz = z0 + dz * t - z;
      cb(o2, Math.sqrt(px * px + pz * pz), t);
    }
  }
  function near(x, z) {
    let best = 1e9;
    nearOut.seg = -1;
    scan(x, z, (o2, d, t) => {
      const w = SEG[o2 + 6] + (SEG[o2 + 7] - SEG[o2 + 6]) * t;
      if (d - w < best) { best = d - w; nearOut.d = d; nearOut.w = w; nearOut.t = t; nearOut.seg = o2; }
    });
    let od = 1e9;
    for (const oa of oasisIdx) { if (Math.abs(x - oa.x) > oa.r * 2.2 + 400 || Math.abs(z - oa.z) > oa.r * 2.2 + 400) { const d = Math.hypot(x - oa.x, z - oa.z) - oa.r * 1.6; if (d < od) od = d; continue; } const d = oasisShore(oa, x, z); if (d < od) od = d; }
    if (nearOut.seg < 0 && od > 1e8) return null;
    if (nearOut.seg >= 0) {
      const o2 = nearOut.seg, t = nearOut.t;
      nearOut.s = SEG[o2 + 4] + (SEG[o2 + 5] - SEG[o2 + 4]) * t;
      nearOut.depth = SEG[o2 + 8] + (SEG[o2 + 9] - SEG[o2 + 8]) * t;
      nearOut.valley = SEG[o2 + 10]; nearOut.wet = SEG[o2 + 11];
      // R7: the channel's direction and the nearest point of its centre line (bridges square to the flow: js/network.js)
      { const ddx = SEG[o2 + 2] - SEG[o2], ddz = SEG[o2 + 3] - SEG[o2 + 1], l = Math.hypot(ddx, ddz) || 1; nearOut.tx = ddx / l; nearOut.tz = ddz / l; nearOut.cx = SEG[o2] + ddx * t; nearOut.cz = SEG[o2 + 1] + ddz * t; }
    } else { nearOut.d = 1e9; nearOut.w = 0; }
    nearOut.oasis = od;
    if (od < nearOut.d - nearOut.w) { nearOut.d = od + 1e-3; nearOut.w = 0; }
    return nearOut;
  }
  /** The valley a channel cuts at distance d from its centre line (half-width w), relative to its surface. */
  // lo = the detail asked for (sampling spacing × 2): a canyon wall is never narrower than the spacing can draw, or a
  // wall crossing the grid at a slant becomes a saw-tooth fence at mid distance (2 m – 4 m ground keeps the full 7:1)
  function valleyRise(v, d, w, lo = 2) {
    const e = d - w - 3;
    switch (VALLEYS[v]) {
      case 'flat': {      // a floodplain as wide as the river (rising ~1:170), a terrace step, a terrace, then the banks
        const f = flatParts(w);
        if (e < f.fp) return 0.3 + e * 0.006;
        const top = 0.3 + f.fp * 0.006;
        if (e < f.fp + 10) return top + f.step * smooth(0, 10, e - f.fp);
        return top + f.step + (e - f.fp - 10) * 0.012;
      }
      case 'braided': return 0.3 + Math.max(0, e - w * 2.2) * 0.06;
      case 'v': return 0.3 + e * 0.55;
      case 'u': { const fl = 90 + w * 4; return 0.3 + (e < fl ? e * 0.01 : (e - fl) * (e - fl) / 260 + fl * 0.01); }
      // S2c: the wall keeps its steepness at every distance (a gentler far wall made far canyons wider and lowered their
      // rims by up to ~900 m); its rock bands melt into one clean slope where the spacing cannot draw them
      case 'canyon': { const fl = Math.max(40, w * 2.5), k = 7; return e < fl ? 0.4 + e * 0.02 : 0.4 + fl * 0.02 + strata((e - fl) * k, 11, clamp(1.25 * lo * k / 11, 0.2, 1)); }
      case 'wash': return 0.4 + e * 0.05;
    }
    return 0.3 + e * 0.05;
  }
  function bedAt(v, d, w, s, depth, wet, x = 0, z = 0) {
    if (VALLEYS[v] === 'braided') return s - 0.45 + 0.42 * (d / Math.max(1, w * 3.2)) + 0.55 * barNoise(x, z) * smooth(w * 0.12, w * 0.45, d);      // the main channel down the middle stays open      // a wide gravel bed; bars split the water into channels
    const u = Math.min(1, d / Math.max(0.5, w));
    const deep = depth * (1 - Math.pow(u, bedPow(w * 2)));
    // (C1: a plunge pool — deeper than POOL_DEEP × its half-width, which no river is — keeps steep sides, no shelf)
    return s - (wet && w * 2 >= SHELF_W && depth < POOL_DEEP * w ? Math.min(deep, 0.05 + SHELF * (w - d)) : deep) + (wet ? 0 : 0.6);
  }
  const lakeLevelAt = (x, z) => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell);
    if (i < 0 || j < 0 || i >= n || j >= n) return null;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const id = lake[jj * n + ii]; if (id >= 0 && lakes[id].dry) return lakes[id].level;
    }
    return null;
  };
  function carve(h, x, z, nr, lo = 2) { return harbourBowl(x, z, carve0(h, x, z, nr, lo)); }
  function carve0(h, x, z, nr, lo = 2) {
    const h0 = h;
    // salt flats: a dead-flat crust where a dry pit would hold water
    const salt = lakeLevelAt(x, z);
    if (salt !== null && h < salt + 1.5) h = salt - 0.25 + 0.06 * Math.max(0, h - salt + 1.5) / 1.5;
    if (!nr) return h;
    // oasis bowls
    for (const oa of oasisIdx) {
      if (Math.hypot(x - oa.x, z - oa.z) > oa.r * 1.7 + 160 + BANK_MAX) continue;
      const e = oasisShore(oa, x, z), t = Math.max(0, 1 + e / oa.r);          // 0 at the middle, 1 at the shore
      const bowl = e < 0 ? oa.level - 2.4 * (1 - t * t) : oa.level + 0.35 + Math.min(e, 160) * 0.06 + bankRise(Math.max(0, e - 160));
      if (e < 4) h = bowl; else h = Math.min(h, bowl);
    }
    if (nr.seg < 0 || nr.w === 0) return h;            // no channel nearer than an oasis pool
    // every valley near the point (the lowest wins: two valleys meeting stay continuous). W1: on the world grid the
    // valleys are already cut into G (carveGrid, then re-filled so no dry hollow lies below a river beside it): here
    // only the channels' own water (the deeper bed wins) — cutting the valleys again would undo that re-fill
    let low = h, deep = Infinity;
    const valleysCut = !!D.fine;
    scan(x, z, (o2, d, t) => {
      const w = SEG[o2 + 6] + (SEG[o2 + 7] - SEG[o2 + 6]) * t, v = SEG[o2 + 10];
      const reach = reachOf(v, w), past = d - w - reach;
      if (past > BANK_MAX) return;
      const s = SEG[o2 + 4] + (SEG[o2 + 5] - SEG[o2 + 4]) * t;
      // inside any wet channel's water: its bed (where two channels' water overlaps, the deeper bed wins: a side
      // river's shallow bed never rises inside a big river's pool at a confluence)
      if (d < w && SEG[o2 + 11] && v !== 1) { const b = bedAt(v, d, w, s, SEG[o2 + 8] + (SEG[o2 + 9] - SEG[o2 + 8]) * t, 1, x, z); if (b < deep) deep = b; }
      if (valleysCut) return;
      const target = d < w ? -1e9 : past <= 0 ? s + valleyRise(v, d, w, lo) : s + valleyRise(v, w + reach, w, lo) + bankRise(past);
      if (target < low) low = target;
    });
    // another (lower) river's valley may not dig the ground away from under this channel's banks: the carved part
    // stops at a 1:3 shoulder falling from the nearest river's edge (natural ground — a cliff — is never raised)
    if (low < h && nr.w > 0) {
      const dd = nr.d - (nr.valley === 1 ? nr.w * 3.2 : nr.w + 3);
      if (dd > 0 && dd < 200) { const sh = nr.s + 0.4 - 0.35 * dd, f = 1 - smooth(100, 200, dd); if (sh > low) low = Math.min(h, lerp(low, sh, f)); }
    }
    h = low;
    // the channel itself and its banks follow the NEAREST river exactly (dug or filled), fading out over 25 m
    const { d, w, s, depth, valley, wet } = nr;
    const bank = valley === 1 ? w * 3.2 : w + 3;
    // (where the land beside the channel is already under the channel's own surface — a channel crossing a lake or the
    // sea — its banks are never built up out of the water: that drew a straight dyke across the water, S2c)
    if (d < bank) return Math.min(deep, valley === 1 && d >= w ? Math.min(h, bedAt(valley, d, w, s, depth, wet, x, z)) : (d < w ? bedAt(valley, d, w, s, depth, wet, x, z) : h0 < s - 0.2 ? Math.min(h, s + 0.3 * (d - w) / 3 + 0.05) : s + 0.3 * (d - w) / 3 + 0.05));
    const edge = s + 0.4;
    if (h < edge && h0 >= s - 0.2) h = lerp(edge, h, smooth(bank, bank + 25, d));
    return Math.min(h, deep);
  }

  /** W1: the channels and valleys cut into the WORLD grid G (n × n, cell m) in place, then the water level per cell.
   *  Each river segment's strip of cells gets that segment's valley; the lowest valley wins (meeting valleys stay
   *  continuous); the nearest channel then sets the banks exactly (dug or filled) and keeps a 1:3 shoulder, so another
   *  river's valley never digs away the ground beside it. A channel narrower than a cell is not dug into the grid (the
   *  fine ground cuts it exactly): its cells sit at the water's edge. Returns { W, touched }: W the water surface per
   *  cell where a channel's water covers the cell centre (NaN elsewhere; lakes and the sea are added by the caller). */
  function carveGrid(G, gn, gcell) {
    const NN = gn * gn, T = new Float32Array(NN).fill(Infinity), best = new Float32Array(NN).fill(Infinity), bseg = new Int32Array(NN).fill(-1), bd = new Float32Array(NN), bt = new Float32Array(NN);
    const nseg = SEG.length / 12;
    for (let si = 0; si < nseg; si++) {
      const o2 = si * 12, x0 = SEG[o2], z0 = SEG[o2 + 1], x1 = SEG[o2 + 2], z1 = SEG[o2 + 3], v = SEG[o2 + 10];
      const wmax = Math.max(SEG[o2 + 6], SEG[o2 + 7]), R = reachOf(v, wmax) + wmax * (v === 1 ? 3.2 : 1) + 30 + BANK_MAX;
      const dx = x1 - x0, dz = z1 - z0, ll = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - R) / gcell)), i1 = Math.min(gn - 1, Math.floor((Math.max(x0, x1) + R) / gcell));
      const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - R) / gcell)), j1 = Math.min(gn - 1, Math.floor((Math.max(z0, z1) + R) / gcell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * gcell, z = (j + 0.5) * gcell;
        let t = ((x - x0) * dx + (z - z0) * dz) / ll;
        if (t < -0.6 || t > 1.6) continue;              // the strip of this segment (with overlap round bends)
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = x0 + dx * t - x, pz = z0 + dz * t - z, d = Math.sqrt(px * px + pz * pz);
        const w = SEG[o2 + 6] + (SEG[o2 + 7] - SEG[o2 + 6]) * t, reach = reachOf(v, w), past = d - w - reach;
        if (past > BANK_MAX) continue;
        const k = j * gn + i, sf = SEG[o2 + 4] + (SEG[o2 + 5] - SEG[o2 + 4]) * t;
        const target = d < w ? -1e9 : past <= 0 ? sf + valleyRise(v, d, w, gcell) : sf + valleyRise(v, w + reach, w, gcell) + bankRise(past);
        if (target < T[k]) T[k] = target;
        if (d - w < best[k]) { best[k] = d - w; bseg[k] = o2; bd[k] = d; bt[k] = t; }
      }
    }
    const W = new Float32Array(NN).fill(NaN);
    let touched = 0;
    for (let k = 0; k < NN; k++) {
      const o2 = bseg[k]; if (o2 < 0) continue;
      touched++;
      const h0 = G[k], t = bt[k], d = bd[k];
      const w = SEG[o2 + 6] + (SEG[o2 + 7] - SEG[o2 + 6]) * t, sf = SEG[o2 + 4] + (SEG[o2 + 5] - SEG[o2 + 4]) * t;
      const depth = SEG[o2 + 8] + (SEG[o2 + 9] - SEG[o2 + 8]) * t, v = SEG[o2 + 10], wet = SEG[o2 + 11];
      let low = Math.min(h0, T[k] === -1e9 ? h0 : T[k]);
      // the shoulder: no other valley digs under this channel's banks
      if (low < h0) { const dd = d - (v === 1 ? w * 3.2 : w + 3); if (dd > 0 && dd < 200) { const sh = sf + 0.4 - 0.35 * dd, f = 1 - smooth(100, 200, dd); if (sh > low) low = Math.min(h0, lerp(low, sh, f)); } }
      let h = low;
      const bank = v === 1 ? w * 3.2 : w + 3, narrow = w < gcell * 0.75;
      if (d < bank) {
        if (h0 < sf - 0.2 && d >= w) h = Math.min(h, sf + 0.3 * (d - w) / 3 + 0.05);          // crossing a lake or the sea
        else if (d < w) h = narrow ? Math.min(h, sf + 0.05) : bedAt(v, d, w, sf, depth, wet, (k % gn + 0.5) * gcell, (Math.floor(k / gn) + 0.5) * gcell);
        else h = sf + 0.3 * (d - w) / 3 + 0.05;
      } else { const edge = sf + 0.4; if (h < edge && h0 >= sf - 0.2) h = lerp(edge, h, smooth(bank, bank + 25 + gcell, d)); }
      // the rim: no dry cell within two cells of a wet channel's bank lies below its water (a river never runs along a
      // ridge with a deeper gully or canyon beside it that it could spill into: owner 2026-12-10, "a river perched
      // above a deeper canyon"); not where the channel crosses a lake or the sea
      if (wet && sf > 0.5 && d >= w && d < bank + 2 * gcell && lake[k] < 0 && h0 >= sf - 0.2) h = Math.max(h, sf + 0.3 + 0.03 * (d - w));
      G[k] = h;
      if (wet && d < (v === 1 ? w * 2.2 : w) && h < sf) W[k] = sf;
    }
    // R6: the harbour basins' bowls and their openings to the sea (cells round each basin segment and end)
    const boxes = [];
    for (let si = 0; si < nseg; si++) { const o2 = si * 12; if (isHarb(o2)) boxes.push([Math.min(SEG[o2], SEG[o2 + 2]), Math.min(SEG[o2 + 1], SEG[o2 + 3]), Math.max(SEG[o2], SEG[o2 + 2]), Math.max(SEG[o2 + 1], SEG[o2 + 3]), Math.max(SEG[o2 + 6], SEG[o2 + 7]) * 1.3]); }
    for (const H of harbs) boxes.push([H.x, H.z, H.x, H.z, H.w * 2.6]);
    const done = boxes.length ? new Uint8Array(NN) : null;      // each cell once (the lip's lowering is not idempotent)
    for (const [bx0, bz0, bx1, bz1, R] of boxes) {
      const SEGB = [bx0, bz0, bx1, bz1];
      const i0 = Math.max(0, Math.floor((SEGB[0] - R) / gcell)), i1 = Math.min(gn - 1, Math.floor((SEGB[2] + R) / gcell));
      const j0 = Math.max(0, Math.floor((SEGB[1] - R) / gcell)), j1 = Math.min(gn - 1, Math.floor((SEGB[3] + R) / gcell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * gn + i; if (done[k]) continue; done[k] = 1; G[k] = harbourBowl((i + 0.5) * gcell, (j + 0.5) * gcell, G[k]); }
    }
    return { W, touched };
  }

  return Object.assign(D, { near, carve, carveGrid });
}

function nearestPt(P, x, z) { let b = null, bd = 1e18; for (const p of P) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
function nearestIdx(P, x, z) { let b = -1, bd = 1e18; for (let i = 0; i < P.length; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; }

/** How much room to turn a channel point gives (m, the radius of water at least `draft` deep): half its deep width,
 *  limited by how far along the river that width lasts. */
export function turnRoom(P, c, draft = DEFAULT_BOAT.draft) {
  const cw = (p => (p ? clearWidth(p.w, p.d, draft) : 0));
  const w0 = cw(P[c]);
  let k = 0;
  while (k < 20 && cw(P[c - k - 1]) >= w0 * 0.8 && cw(P[c + k + 1]) >= w0 * 0.8) k++;
  return Math.min(w0 * 0.48, 20 * k + 8);
}

/** Navigable stretches for the default boat, and the turn-around spots on them (widened into the channel where the
 *  river is too narrow to turn in), plus a broad lake on each trunk that has none. Changes the reaches' points. */
function planBoats({ seq, reaches, lakes, spots, riverLakes, H, n, cell, r, lake }) {
  const B = DEFAULT_BOAT, NEED = B.turn + B.beam + 4;                 // a turning circle and the beam, 2 m spare each side
  const clear = p => clearWidth(p.w, p.d, B.draft);
  const navOK = p => p.wet && !p.rapid && !p.fallHere && p.d >= B.draft + 0.2 && clear(p) >= B.beam + 4;
  /** Widen (and deepen) the channel round point c over ±k points: full size over the middle, easing out. */
  const bulge = (P, c, k, W, D) => { for (let i = Math.max(0, c - k); i <= Math.min(P.length - 1, c + k); i++) { const f = 1 - smooth(0.35, 1, Math.abs(i - c) / (k + 1)); P[i].w = Math.max(P[i].w, lerp(P[i].w, W, f)); P[i].d = Math.max(P[i].d, lerp(P[i].d, D, f)); } };
  const placed = [];
  const addSpot = (kind, R, i, extra = {}) => { const p = R.P[i]; const s = { id: kind + spots.length, kind, reach: R.id, i, x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: 0, ...extra }; spots.push(s); placed.push([s, R]); return s; };
  const pool = (R, c, kind, extra) => { if (2 * turnRoom(R.P, c) < NEED + 4) bulge(R.P, c, 5, Math.max(64, R.P[c].w * 1.4), 3.8); return addSpot(kind, R, c, extra); };
  const live = seq.filter(R => R.P);
  for (const R of live) for (const p of R.P) p.nav = navOK(p);
  const stretchesOf = P => { const st = []; for (let i = 0; i < P.length;) { if (!P[i].nav) { i++; continue; } let j = i; while (j + 1 < P.length && P[j + 1].nav) j++; if (j - i >= 40) st.push([i, j]); i = j + 1; } return st; };
  const joinsOf = new Map();
  for (const R of live) if (R.end === 'join' && R.joinAt >= 0) { if (!joinsOf.has(R.into.reach)) joinsOf.set(R.into.reach, []); joinsOf.get(R.into.reach).push(R); }
  const Hat = (x, z) => { const i = clamp(Math.floor(x / cell), 0, n - 1), j = clamp(Math.floor(z / cell), 0, n - 1); return H[j * n + i]; };

  // a broad lake on every trunk that does not already run through one: where the river crosses the flattest open
  // ground (least drop, least ground standing above it beside the lake), the channel swells to 260–480 m and its
  // surface lies level
  const lakeTrunks = new Set(live.filter(R => R.trunk && (R.fromLake >= 0 || R.end === 'lake')).map(R => R.trunk.rank));
  for (const R of live) {
    if (!R.trunk || R.end !== 'sea' || lakeTrunks.has(R.trunk.rank)) continue;
    const P = R.P, WL = 260 + 220 * r(), LEN = 80, joins = (joinsOf.get(R.id) || []).map(T => T.joinAt);
    let best = null;
    for (const [a, b] of stretchesOf(P)) {
      for (let s = a + Math.max(30, Math.floor((b - a) * 0.2)); s + LEN < b - Math.max(20, Math.floor((b - a) * 0.15)); s += 8) {
        const e = s + LEN;
        if (joins.some(j => j > s - 40 && j < e + 12)) continue;
        let fall = false, rough = 0;
        for (let i = s - 30; i <= e; i++) if (P[i].fallHere || !P[i].nav) { fall = true; break; }
        if (fall) continue;
        for (let i = s; i <= e; i += 8) {
          const p = P[i], q = P[Math.min(P.length - 1, i + 1)], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, o = WL / 2 + 120;
          for (const sg of [-1, 1]) rough += Math.max(0, Hat(p.x - dz / l * o * sg, p.z + dx / l * o * sg) - p.y - 6);
        }
        const score = (P[s].y - P[e].y) * 4 + rough / 10;
        if (!best || score < best.score) best = { s, e, score };
      }
    }
    if (!best || best.score > 400) continue;
    const { s, e } = best, level = P[e].y, top = P[s - 30].y;
    for (let i = s - 30; i < s; i++) P[i].y = Math.min(P[i].y, level + (top - level) * (s - i) / 30);
    for (let i = s; i <= e; i++) { const f = Math.pow(Math.sin(Math.PI * (i - s) / (e - s)), 0.5); P[i].y = level; P[i].w = Math.max(P[i].w, lerp(P[i].w, WL, f)); P[i].d = Math.max(P[i].d, lerp(P[i].d, 6.5, f)); }
    const c = (s + e) >> 1;
    riverLakes.push({ id: 'rlake' + riverLakes.length, reach: R.id, x: +P[c].x.toFixed(1), z: +P[c].z.toFixed(1), level: +level.toFixed(2), w: Math.round(WL), length: (e - s) * 20, trunk: R.trunk.rank });
    addSpot('lake', R, c, { riverLake: riverLakes.length - 1 });
    lakeTrunks.add(R.trunk.rank);
  }

  const lakeDone = new Set();
  for (const R of live) {
    const P = R.P, m = P.length, joins = joinsOf.get(R.id) || [];
    for (const [a, b] of stretchesOf(P)) {
      const at = [];                // spot indices on this stretch
      for (const [s, R2] of placed) if (R2 === R && s.i >= a && s.i <= b) at.push(s.i);
      // a harbour basin at a mouth on the sea: the channel opens out over its last ~260 m
      if (R.end === 'sea' && b >= m - 3) {
        const Wh = clamp(2.2 * P[Math.max(a, m - 15)].w, 150, 340), i0 = Math.max(a, m - 14);
        for (let i = i0; i < m; i++) { const f = smooth(0, 1, (i - i0) / 10); P[i].w = Math.max(P[i].w, lerp(P[i].w, Wh, f)); P[i].d = Math.max(P[i].d, lerp(P[i].d, 5.5, f)); }
        // R5 (harbour stripes: the basin was the river 0.05-1 m over the sea, drawn see-through over the sea's own
        // 16 m-stepped edge): the basin lies AT sea level — the sea draws it (js/surface.js: still water over a river at
        // sea level) — and the river comes down to it smoothly over the ~400 m above (never climbing downstream)
        for (let i = i0; i < m; i++) P[i].y = 0;            // (rivers otherwise stop at 0.02: a point at 0 is a basin)
        for (let k = 1; k <= HARBOUR_RAMP && i0 - k >= 0; k++) P[i0 - k].y *= smooth(0, 1, k / HARBOUR_RAMP);
        at.push(addSpot('harbour', R, Math.max(a, m - 4)).i);
        // R6: the basin's depth = the open sea's own floor just off its mouth (the median under water 1.5–2.5 basin
        // half-widths out), so it neither shows as a dark pool on a shallow coast nor a pale disc on a steep one
        { const e = P[m - 1], hw = Wh / 2, ds = [];
          for (let k = 0; k < 32; k++) { const an = k / 32 * Math.PI * 2; for (const f of [1.5, 2, 2.5]) { const h = Hat(e.x + Math.cos(an) * hw * f, e.z + Math.sin(an) * hw * f); if (h < -0.3) ds.push(-h); } }
          ds.sort((u, v) => u - v);
          R.harbourDepth = +clamp(ds.length >= 6 ? ds[ds.length >> 1] : HARBOUR_DEPTH, 2.5, 14).toFixed(2);
          // and the natural floor just past its rim, 24 ways round (0 = land): the bowl's edge meets it (a basin that
          // rose to 0 beside a shelf 1 m under water drew a pale ring)
          R.harbourRim = Array.from({ length: 24 }, (_, k) => { const an = k / 24 * Math.PI * 2; let v = 0; for (const f of [1.1, 1.3]) v += Math.max(0, -Hat(e.x + Math.cos(an) * hw * f, e.z + Math.sin(an) * hw * f)); return +Math.min(R.harbourDepth, v / 2).toFixed(1); }); }
      }
      // a pit lake at the stretch's end (the river runs into it): the lake is the turning place
      if (R.end === 'lake' && b >= m - 3 && R.endLake >= 0 && !lakeDone.has(R.endLake)) {
        lakeDone.add(R.endLake);
        const lk = lakes[R.endLake]; let bestK = -1, bestD = 0;
        for (let k = 0; k < n * n; k++) {
          if (lake[k] !== lk.id) continue;
          const i = k % n, j = (k - i) / n; let inner = true;
          for (let dj = -1; dj <= 1 && inner; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n || lake[jj * n + ii] !== lk.id) { inner = false; break; } }
          if (inner && lk.level - H[k] > bestD) { bestD = lk.level - H[k]; bestK = k; }
        }
        if (bestK >= 0) { const i = bestK % n, j = (bestK - i) / n; spots.push({ id: 'lake' + spots.length, kind: 'lake', reach: R.id, i: m - 1, lake: lk.id, x: (i + 0.5) * cell, z: (j + 0.5) * cell, y: +lk.level.toFixed(2), r: Math.round(cell * 0.9) }); }
      }
      // the head of navigation: a pool to turn in (unless the river comes out of a lake there)
      if (!(a === 0 && R.fromLake >= 0)) at.push(pool(R, Math.min(b, a + 4), 'pool', { head: 1 }).i);
      // confluences with rivers big enough to matter
      for (const T of joins) {
        const j = T.joinAt; if (j < a + 3 || j > b - 3) continue;
        const tl = T.P.at(-1);
        if (!(tl.nav || tl.w >= 12) || at.some(q => Math.abs(q - j) < 12)) continue;
        at.push(pool(R, j, 'confluence').i);
      }
      // every ~3 km at least one: a wide bend where the river is wide enough, else a pool
      at.sort((x, y) => x - y);
      let last = b;
      for (let i = b; i >= a; i--) {
        if (at.some(q => Math.abs(q - i) < 8)) { last = i; continue; }
        if (last - i < 150 || i - a < 60) continue;
        if (2 * turnRoom(P, i) >= NEED + 4) {
          let bi = i, bk = -1;
          for (let k = Math.max(a + 2, i - 25); k <= i; k++) { const p0 = P[k - 2], p1 = P[k], p2 = P[Math.min(m - 1, k + 2)]; const t = Math.abs((p1.x - p0.x) * (p2.z - p1.z) - (p1.z - p0.z) * (p2.x - p1.x)); if (t > bk) { bk = t; bi = k; } }
          if (2 * turnRoom(P, bi) >= NEED + 4) addSpot('bend', R, bi); else pool(R, bi, 'pool');
          at.push(bi); last = bi; i = bi;
        } else { pool(R, i, 'pool'); at.push(i); last = i; }
      }
    }
  }
  // the spots' water level and room (after every widening)
  for (const [s, R] of placed) { const P = R.P; s.y = +P[s.i].y.toFixed(2); s.r = Math.round(turnRoom(P, s.i)); }
}

/** One lake's cells (dilated by one) traced into a ring of cell corners: the boundary edges between lake and dry cells,
 *  oriented with the lake on the left, chained into loops; the longest loop is the outline (the Water Kit lake polygon). */
function outline(lake, n, cell, id, list = null) {
  let i0 = n, i1 = 0, j0 = n, j1 = 0;
  const cellsOf = list || Array.from({ length: n * n }, (_, k) => k);
  for (const k of cellsOf) if (lake[k] === id) { const i = k % n, j = (k - i) / n; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  i0 -= 2; j0 -= 2; i1 += 2; j1 += 2;
  const W = i1 - i0 + 1, Hh = j1 - j0 + 1, m = new Uint8Array(W * Hh);
  const raw = (i, j) => i >= 0 && j >= 0 && i < n && j < n && lake[j * n + i] === id;
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    // dilated by one (8 neighbours): no two parts touching only at a corner, which the tracing below would join
    // into the wrong loop (common on the 16 m world grid: a quarter of a lake's cells fell outside its outline)
    let f = 0;
    for (let dj = -1; dj <= 1 && !f; dj++) for (let di = -1; di <= 1; di++) if (raw(i + i0 + di, j + j0 + dj)) { f = 1; break; }
    m[j * W + i] = f;
  }
  const get = (i, j) => (i < 0 || j < 0 || i >= W || j >= Hh ? 0 : m[j * W + i]);
  // W1b: a corner where two parts of the lake touch only diagonally has TWO edges leaving it; a map of one next corner
  // per corner lost one of them and the trace ran into the wrong loop (a fifth of a big lake's cells fell outside its
  // outline). Every edge is kept; at such a corner the trace turns toward the lake (hugging the part it is on), and
  // the loop holding the most area is the outline (islands are inner loops).
  const next = new Map();                 // corner key -> next corner keys (lake on the left)
  const K = (x, y) => y * (W + 1) + x;
  const add = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    if (!get(i, j)) continue;
    if (!get(i, j - 1)) add(K(i + 1, j), K(i, j));          // top edge, heading west
    if (!get(i, j + 1)) add(K(i, j + 1), K(i + 1, j + 1));  // bottom edge, heading east
    if (!get(i - 1, j)) add(K(i, j), K(i, j + 1));          // left edge, heading south
    if (!get(i + 1, j)) add(K(i + 1, j + 1), K(i + 1, j));  // right edge, heading north
  }
  const xy = k => [k % (W + 1), Math.floor(k / (W + 1))];
  const usedE = new Set();
  let best = [], bestA = 0;
  for (const [s0, outs] of next) for (const first of outs) {
    if (usedE.has(s0 * 4e6 + first)) continue;
    const loop = [s0]; let a = s0, b = first;
    for (let g = 0; g < 4 * next.size + 4; g++) {
      usedE.add(a * 4e6 + b);
      if (b === s0) break;
      loop.push(b);
      const opts = next.get(b); if (!opts) break;
      let c = opts[0];
      if (opts.length > 1) {
        // turn toward the lake (left, with the lake on the left): the most counter-clockwise turn not yet walked
        const [ax, ay] = xy(a), [bx, by] = xy(b), dx = bx - ax, dy = by - ay;
        let bs = -9;
        for (const o of opts) { if (usedE.has(b * 4e6 + o)) continue; const [ox, oy] = xy(o), ex = ox - bx, ey = oy - by; const sc = dx * ey - dy * ex; if (sc > bs) { bs = sc; c = o; } }
      }
      a = b; b = c;
    }
    let ar = 0; for (let q = 0; q < loop.length; q++) { const [x1, y1] = xy(loop[q]), [x2, y2] = xy(loop[(q + 1) % loop.length]); ar += x1 * y2 - x2 * y1; }
    if (Math.abs(ar) > bestA) { bestA = Math.abs(ar); best = loop; }
  }
  const pts = best.map(k => [k % (W + 1), Math.floor(k / (W + 1))]);
  const out = [];
  for (let q = 0; q < pts.length; q++) {
    const a = pts[(q + pts.length - 1) % pts.length], b = pts[q], c = pts[(q + 1) % pts.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push([(b[0] + i0) * cell, (b[1] + j0) * cell]);
  }
  // round the staircase (closed corner cutting, three rounds), pushed out half a cell so the water reaches its shore
  let ring = out;
  for (let k = 0; k < 3 && ring.length >= 3; k++) {
    const nx = [];
    for (let q = 0; q < ring.length; q++) { const A = ring[q], B = ring[(q + 1) % ring.length]; nx.push([A[0] * 0.75 + B[0] * 0.25, A[1] * 0.75 + B[1] * 0.25], [A[0] * 0.25 + B[0] * 0.75, A[1] * 0.25 + B[1] * 0.75]); }
    ring = nx;
  }
  // W1: on the world grid (16 m) a big lake's ring has thousands of points, and the Water Kit measures the shore per
  // vertex (a 7 km² lake froze the page for over a minute): simplified to ~1.2 cells (Douglas-Peucker, closed; the ground clips the water anyway)
  if (ring.length > 64) ring = simplifyRing(ring, Math.max(cell * 1.2, 12));
  // outward along each point's normal (the side away from the lake, found from the ring's turning direction)
  let area = 0; for (let q = 0; q < ring.length; q++) { const A = ring[q], B = ring[(q + 1) % ring.length]; area += A[0] * B[1] - B[0] * A[1]; }
  const sgn = area > 0 ? 1 : -1;
  return ring.map((p, q) => {
    const A = ring[(q + ring.length - 1) % ring.length], B = ring[(q + 1) % ring.length];
    const tx = B[0] - A[0], tz = B[1] - A[1], l = Math.hypot(tx, tz) || 1;
    const push = cell * (cell < 40 ? 0.9 : -0.5);      // W1: on the world grid, out past the simplified shore
    return [+(p[0] + sgn * tz / l * push).toFixed(1), +(p[1] - sgn * tx / l * push).toFixed(1)];
  });
}
