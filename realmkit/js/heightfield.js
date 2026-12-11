// Realm Kit — ONE world heightfield G, built in physical order (W1; docs/realmkit-research.md §1, §10).
//
//   const W = buildHeightfield({ brief, seed, F, L, look, onStage })
//     → { N, cell, S, G (Float32 N², metres), rainGrid (Float32 N², 0..2: rain per cell for the rivers), timings }
//
// The order (each step only reads what the steps before it made — nothing is stamped on afterwards):
//   1. base + uplift: the fields' crust and smooth mountain mass (js/fields.js), the ranges' crests (warped ridged noise
//      × mass), the tablelands' caprock steps, volcano cones, and each province's own relief at this grid's detail
//      (dunes, slot canyons and buttes, karst towers, granite domes… — the shapes that must SURVIVE are stamped here,
//      BEFORE erosion, as hard rock or with no erosion at all);
//   2. erosion: pits filled (priority flood), then stream power (Braun & Willett, implicit, from the outlets up) with
//      the rain the fields give, rock hardness per cell (the tablelands' caprock and the hard-rock provinces barely
//      wear, so escarpments, mesas, canyon walls and buttes stay SHARP; owner 2026-12-10: "steep cliffs and edges are a
//      good thing and shouldn't always be smoothed"), and deposit-only scree aprons at the foot of soft walls;
//   3. basins: the eroded ground drains everywhere except real lakes — a pit big enough for a lake keeps its bed (the
//      lake fills it to its spill height in js/water.js); every smaller pit is filled flat (no puddle holes, no
//      unreachable mounds in hollows).
// Rivers, lakes, the carving of channels and valleys into G and the water-level field come next (js/water.js
// findWater + carveWorld, then fillWorld).
import { clamp, smooth } from './noise.js';
import { PROVINCES } from './provinces.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

/** Min-heap of cell ids by key. */
export function heap(cap) {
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

/** Priority flood (Barnes et al. 2014) from the grid's edge and the sea: every cell raised to the height water would
 *  have to climb to leave it (eps > 0: a tiny rise per step, so flats drain). Returns the filled heights. */
export function priorityFill(H, n, eps = 0, isOutlet = null) {
  const N = n * n, F = new Float32Array(N), done = new Uint8Array(N);
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < N; k++) { const v = H[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const hp = bucketQueue(N, lo, hi + 50), OFF8 = DI.map((di, d) => di + DJ[d] * n);
  for (let k = 0; k < N; k++) {
    const i = k % n, j = (k - i) / n;
    if (i === 0 || j === 0 || i === n - 1 || j === n - 1 || (isOutlet && isOutlet(k))) { F[k] = H[k]; done[k] = 2; }
  }
  // only the outlets on the front (beside a cell still to flood) go in the heap: the open sea's inside never needs to
  for (let k = 0; k < N; k++) {
    if (done[k] !== 2) continue;
    const i = k % n, j = (k - i) / n; let front = false;
    for (let d = 0; d < 8 && !front; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii >= 0 && jj >= 0 && ii < n && jj < n && !done[jj * n + ii]) front = true; }
    if (front) hp.push(k, F[k]);
  }
  // W1b (load time): cells raised to the water's level (pits and flats) go through a plain queue, not the heap (Barnes
  // et al. 2014, "improved" variant): on a grid with many small hollows most cells never touch the heap
  const pit = new Int32Array(N); let ph = 0, pt = 0;
  while (pt > ph || hp.size) {
    const k = pt > ph ? pit[ph++] : hp.pop(), i = k % n, j = (k - i) / n, fk = F[k], inner = i > 0 && j > 0 && i < n - 1 && j < n - 1;
    for (let d = 0; d < 8; d++) {
      let q;
      if (inner) q = k + OFF8[d];
      else { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; q = jj * n + ii; }
      if (done[q]) continue;
      done[q] = 1; const v = fk + (eps ? eps * (d < 4 ? 1 : 1.414) : 0);
      if (H[q] > v) { F[q] = H[q]; hp.push(q, F[q]); } else { F[q] = v; pit[pt++] = q; }
    }
    if (ph === pt) ph = pt = 0;
  }
  return F;
}

/** A queue of cell ids by height in 5 mm buckets, first in first out within one (W1b, load time: a priority flood pops
 *  heights that never go down, so the next bucket is found by walking forward — no heap; 4M cells ~3× faster). A fill
 *  through it is within 5 mm of the exact one. Keys above hi go in the last bucket. */
export function bucketQueue(cap, lo, hi, Q = 0.005) {
  const B = Math.max(2, Math.ceil((hi - lo) / Q) + 2), head = new Int32Array(B).fill(-1), tail = new Int32Array(B), next = new Int32Array(cap);
  let n = 0, cur = 0;
  return {
    get size() { return n; },
    push(id, k) { let b = Math.floor((k - lo) / Q); b = b < 0 ? 0 : b >= B ? B - 1 : b; if (b < cur) cur = b; next[id] = -1; if (head[b] < 0) head[b] = id; else next[tail[b]] = id; tail[b] = id; n++; },
    pop() { while (head[cur] < 0) cur++; const id = head[cur]; head[cur] = next[id]; n--; return id; },
  };
}

/** Province weights on a coarse grid (pn², bilinear in between): up to 4 provinces per coarse cell. */
export function provinceGrid(L, look, provWeights, S, pn) {
  const ids = Object.keys(PROVINCES), ix = Object.fromEntries(ids.map((id, i) => [id, i]));
  const P = new Uint8Array(pn * pn * 4), Wt = new Float32Array(pn * pn * 4), region = new Int32Array(pn * pn);
  const o = { n: 0, id: new Int32Array(4), b: new Float64Array(4), wx: 0, wz: 0 }, pw = { n: 0, prov: new Array(4), w: new Float64Array(4) };
  const cell = S / pn;
  for (let j = 0; j < pn; j++) for (let i = 0; i < pn; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * pn + i;
    look(x, z, o); region[k] = o.id[0];
    const q = provWeights(x, z, pw, o);
    for (let t = 0; t < 4; t++) { P[k * 4 + t] = t < q.n ? ix[q.prov[t]] : 255; Wt[k * 4 + t] = t < q.n ? q.w[t] : 0; }
  }
  return { pn, cell, P, Wt, region, ids };
}

export function buildHeightfield({ brief, seed, F, L, shape, onStage = null, base = null, rows = null, region = null }) {
  const S = brief.size, N = brief.grid, cell = S / N, NN = N * N;
  const t = {}; let t0 = now();
  const stage = name => { const t1 = now(); t[name] = Math.round(t1 - t0); t0 = t1; onStage?.(name, t[name]); };
  const lo = 2 * cell;                                         // the finest wave this grid holds
  // province weights (coarse: the plan grid), bilinear per world cell
  const pn = Math.min(brief.plan, N);
  const PG = region || provinceGrid(L, shape.look, shape.provWeights, S, pn);
  stage('provinces');
  // rows = [j0, j1]: only those rows of the first stage (a worker's share); base = { G, E, rain }: the first stage
  // already done (assembled from the workers' rows)
  const [r0, r1] = rows || [0, N];
  const RR = (r1 - r0) * N;
  const G = base ? base.G : new Float32Array(rows ? RR : NN), E = base ? base.E : new Float32Array(rows ? RR : NN), rainG = base ? base.rain : new Float32Array(rows ? RR : NN);
  const LB = base ? base.lakeBias : new Float32Array(rows ? RR : NN);
  const P = { n: 0, prov: new Array(16), w: new Float64Array(16) };
  // the slow, smooth parts of the base on a 64 m lattice over these rows (W1b: load time; js/shape.js prepare)
  if (!base && shape.prepare) { const st = Math.max(cell, 64), ex = 2 * st; shape.prepare(-ex, r0 * cell - ex, st, Math.ceil((S + 2 * ex) / st) + 1, Math.ceil(((r1 - r0) * cell + 2 * ex) / st) + 1); }
  if (!base) for (let j = r0; j < r1; j++) {
    const z = (j + 0.5) * cell;
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * cell, k = (j - r0) * N + i;
      const fx = clamp(x / PG.cell - 0.5, 0, pn - 1.001), fz = clamp(z / PG.cell - 0.5, 0, pn - 1.001);
      const ci = Math.floor(fx), cj = Math.floor(fz), u = fx - ci, v = fz - cj;
      P.n = 0;
      for (let c = 0; c < 4; c++) {
        const kk = (cj + (c >> 1)) * pn + ci + (c & 1), wc = (c & 1 ? u : 1 - u) * (c >> 1 ? v : 1 - v);
        if (wc <= 0) continue;
        for (let q = 0; q < 4; q++) {
          const pi = PG.P[kk * 4 + q]; if (pi === 255) break;
          const w = PG.Wt[kk * 4 + q] * wc; if (w <= 1e-4) continue;
          const id = PG.ids[pi];
          let f = -1; for (let s2 = 0; s2 < P.n; s2++) if (P.prov[s2] === id) { f = s2; break; }
          if (f < 0) { P.prov[P.n] = id; P.w[P.n++] = w; } else P.w[f] += w;
        }
      }
      // 1. base + uplift (the same formula as the far view past the edge: shape.baseAt)
      G[k] = shape.baseAt(x, z, lo, P);
      // rock hardness → how easily it wears (0..1)
      const m = F.massAt(x, z), tb = shape.baseTable;
      let hard = 1 - 0.35 * smooth(300, 1500, m);                    // crystalline cores of the ranges wear slower
      hard *= 1 - 0.92 * tb.cap * smooth(-0.5, 0.6, (tb.h - 40) / 200);   // the tablelands' caprock: hard
      for (const vo of L.volcanoes) if (Math.hypot(x - vo.x, z - vo.z) < vo.r) hard *= 0.6;
      let ero = 0, ws = 0;
      for (let s2 = 0; s2 < P.n; s2++) { ero += P.w[s2] * (PROVINCES[P.prov[s2]].erosion ?? 1); ws += P.w[s2]; }
      E[k] = hard * (ws > 0 ? ero / ws : 1);
      let lb = 0; for (let s2 = 0; s2 < P.n; s2++) { const kd = PROVINCES[P.prov[s2]].relief.kind; if (kd === 'kettles' || kd === 'marsh') lb += 2 * P.w[s2]; }
      LB[k] = lb;
      rainG[k] = F.rainAt(x, z);
    }
  }
  if (!base) shape.done?.();
  stage('uplift');
  if (rows) return { G, E, rain: rainG, lakeBias: LB, region: PG };
  // the sea level, exactly: the fields set it from an estimate (before the provinces' relief); here the share of the
  // realm under the sea is made what the brief / preset asked for by one shift of the whole ground (the far view and
  // baseAt take the same shift: shape.setSeaShift)
  let seaShift = 0;
  if (F.P.sea >= 0.02) {
    // W1b: the share that counts is the SEA — below 0 and joined to the edge (a low basin shut in by land is not sea:
    // judged by the share below 0 alone, a world could end up with an inland sea as its "sea" and almost no coast)
    const st = Math.max(1, Math.floor(N / 256)), m = Math.ceil(N / st), hs = new Float32Array(m * m);
    for (let j = 0, t = 0; j < m; j++) for (let i = 0; i < m; i++, t++) hs[t] = G[Math.min(N - 1, j * st) * N + Math.min(N - 1, i * st)];
    const q = new Int32Array(m * m), seen = new Uint8Array(m * m);
    const seaShare = lvl => {
      seen.fill(0); let qh = 0, qt = 0;
      for (let i = 0; i < m; i++) for (const k of [i, (m - 1) * m + i, i * m, i * m + m - 1]) if (!seen[k] && hs[k] < lvl) { seen[k] = 1; q[qt++] = k; }
      while (qh < qt) { const k = q[qh++], i = k % m, j = (k - i) / m;
        for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= m || jj >= m) continue; const c = jj * m + ii; if (!seen[c] && hs[c] < lvl) { seen[c] = 1; q[qt++] = c; } } }
      return qt / (m * m);
    };
    let lo = -3000, hi = 3000;
    for (let it = 0; it < 26; it++) { const mid = (lo + hi) / 2; if (seaShare(mid) < F.P.sea) lo = mid; else hi = mid; }
    seaShift = -Math.round(hi * 100) / 100;
    if (Math.abs(seaShift) > 0.01) for (let k = 0; k < NN; k++) G[k] += seaShift;
  }
  shape.setSeaShift?.(seaShift);
  // W1b: no dust of islets — land smaller than the preset's minIsland (km²) sinks under the sea (an island cut by the
  // realm's edge counts at four times its size: it goes on past the edge)
  if (F.P.sea >= 0.02) sinkIslets(G, N, cell, (F.P.minIsland ?? 1) * 1e6);
  // 2. erosion (in place) and 3. basins
  const eo = {};
  erodeWorld(G, N, cell, E, rainG, { ...(brief.erosion === false ? { iterations: 0 } : (brief.erosion || {})), lakes: brief.lakes ?? 1, lakeBias: LB, deltas: brief.deltas ?? 3, out: eo });
  // and once more after erosion (deltas, coves cut by the rain): no land of a few cells standing alone in the sea
  if (F.P.sea >= 0.02) sinkIslets(G, N, cell, Math.min(F.P.minIsland ?? 1, 0.25) * 1e6);
  stage('erosion');
  // rain per cell for the rivers: the fields' moisture as water (deserts ~0.05, soaked slopes ~1.9)
  for (let k = 0; k < NN; k++) { const m = rainG[k]; rainG[k] = 0.05 + 2.2 * Math.pow(m, 1.5); }
  return { N, cell, S, G, rainGrid: rainG, region: PG, timings: t, seaShift, deltas: eo.deltas || [] };
}

/** Land pieces (G ≥ 0, 4-connected) smaller than minArea m² go under the sea. */
function sinkIslets(G, n, cell, minArea) {
  const N = n * n, lab = new Uint8Array(N), q = new Int32Array(N), minC = minArea / (cell * cell);
  for (let k0 = 0; k0 < N; k0++) {
    if (lab[k0] || G[k0] < 0) continue;
    let qh = 0, qt = 0, edge = false; q[qt++] = k0; lab[k0] = 1;
    while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n; if (i === 0 || j === 0 || i === n - 1 || j === n - 1) edge = true;
      for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (!lab[m] && G[m] >= 0) { lab[m] = 1; q[qt++] = m; } } }
    if (qt * (edge ? 4 : 1) < minC) for (let t = 0; t < qt; t++) G[q[t]] = -2 - 0.02 * Math.min(200, G[q[t]]);
  }
}

/** Stream-power erosion on the whole grid, in place (see the header). E: erodibility 0..1 per cell; rain 0..1. */
export function erodeWorld(G, n, cell, E, rain, { iterations = 14, K = 0.05, m = 0.5, talus = 0.95, maxCut = 0.75, lakes = 1, lakeBias = null, deltas = 3, out = null } = {}) {
  const lakeMul = lakes;
  const N = n * n;
  for (let k = 0; k < N; k++) if (G[k] > 1.5 && E[k] > 0) {      // (W1b: not on the shore: its specks became islets)
    let x = Math.imul(k, 0x27d4eb2d) ^ 0x165667b1; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; G[k] += E[k] * 1.4 * ((x >>> 0) / 4294967296 - 0.5); }
  const H0 = Float32Array.from(G);
  // fill pits (a tiny rise across flats so everything drains); remember which pits are big enough to be lakes
  // the sea: below 0 AND joined to the grid's edge (as js/water.js finds it); a hollow below sea level inside the land
  // is a pit like any other (it fills, or keeps its water as a lake)
  const SE = new Float32Array(N);
  const seaMask = H => { SE.fill(1); const q = new Int32Array(N); let qh = 0, qt = 0;
    for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (H[k] < 0 && SE[k] > 0) { SE[k] = -1; q[qt++] = k; }
    while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n;
      for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (SE[m] > 0 && H[m] < 0) { SE[m] = -1; q[qt++] = m; } } } };
  seaMask(H0);
  const sea = k => SE[k] < 0;
  const hf = priorityFill(H0, n, 1e-3, sea);
  // a pit becomes a lake when it is big and deep enough (W1b: ~1 km², 4 m — the lead: "dozens of small lakes
  // everywhere"); in dry country only a big playa (2 km²) stays a closed basin (a salt flat); high in the mountains a
  // small deep hollow (0.06 km², 4 m) may stay a tarn — every other hollow is filled, so the rivers run through it
  const minLake = Math.max(6, Math.round(1e6 / (cell * cell))), minPlaya = Math.round(2e6 / (cell * cell)), minTarn = Math.max(6, Math.round(0.06e6 / (cell * cell)));
  const tarns = [], bigPits = [];
  // a basin bigger than a great lake (60 km² at 32 km) is not a lake: it fills as a broad plain tilted gently (0.25%)
  // toward its spill, so its rivers gather and leave by the low side (owner: "open plains ... where you see far")
  const maxLake = Math.round(60e6 * lakes * (n * cell / 32768) ** 2 / (cell * cell));
  const pitLake = new Uint8Array(N);
  { const seen = new Uint8Array(N), q = new Int32Array(N), pits = [];
    let landCells = 0; for (let k = 0; k < N; k++) if (SE[k] > 0) landCells++;
    for (let k0 = 0; k0 < N; k0++) {
      if (seen[k0] || hf[k0] - H0[k0] < 0.6) continue;
      let qh = 0, qt = 0, maxD = 0, wet = 0; q[qt++] = k0; seen[k0] = 1;
      while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n; maxD = Math.max(maxD, hf[k] - H0[k]); wet += rain[k];
        for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const qq = jj * n + ii; if (!seen[qq] && hf[qq] - H0[qq] >= 0.6) { seen[qq] = 1; q[qt++] = qq; } } }
      if (qt > maxLake) bigPits.push(q.slice(0, qt));
      else if (qt >= minLake && maxD >= 4 && (wet / qt >= 0.3 || qt >= minPlaya)) pits.push({ cells: q.slice(0, qt), score: Math.sqrt(maxD) * qt * (lakeBias ? 1 + lakeBias[k0] : 1) });
      else if (qt >= minTarn && maxD >= 4 && wet / qt >= 0.3 && hf[k0] > 1300) tarns.push({ cells: q.slice(0, qt), score: maxD * qt });
    }
    // a budget of lakes (W1b: about one per 150 km² of land, more where a province asks for lakes): the broadest basins
    // keep their water (big lakes); the rest fill, so the land drains in rivers as most land does; plus up to three tarns
    const budget = Math.max(2, Math.round(landCells * cell * cell / 150e6 * lakeMul));
    pits.sort((a, b) => b.score - a.score);
    tarns.sort((a, b) => b.score - a.score);
    for (const pt of [...pits.slice(0, budget), ...tarns.slice(0, Math.min(3, Math.round(3 * lakeMul)))]) for (const k of pt.cells) pitLake[k] = 1;
  }
  if (bigPits.length) {
    const tilt = priorityFill(H0, n, 0.0025 * cell, sea);
    for (const cells of bigPits) for (const k of cells) if (tilt[k] > hf[k]) hf[k] = tilt[k];
  }
  const h = Float64Array.from(hf);
  if (iterations > 0) {
    const { Kw, floorAt } = erodeSetup(hf, SE, E, n, cell, K, maxCut);
    // a lake's basin and two cells round it are left alone: its rim (the spill) holds
    for (let k = 0; k < N; k++) if (pitLake[k]) { const i = k % n, j = (k - i) / n; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n && jj < n) Kw[jj * n + ii] = 0; } }
    // the valleys are made on coarser copies first: most rounds at ~64 m cells (where rain carves dendritic valleys
    // and spurs between them, the S1 look), then a couple at 32 m and at the grid's own cells — and on those finer
    // copies only where a real channel flows (A ≥ ~0.15 km² of rain). Stream power alone on 16 m cells cuts every
    // hillside into straight one-cell slots side by side (no slope process to widen and gather them).
    const levels = [];
    for (let f = Math.max(1, Math.round(64 / cell)); f >= 1; f >>= 1) if (n / f >= 96) levels.push(f);
    if (!levels.length) levels.push(1);
    levels.forEach((f, li) => {
      const its = li === 0 ? Math.max(1, iterations - 2 * (levels.length - 1)) : 2;
      const Ac = f * cell >= 48 ? 0 : 0.15e6;
      if (f === 1) { streamPower(h, SE, n, cell, Kw, floorAt, rain, its, m, Ac); diffuse(h, n, Kw, K, floorAt, hf); return; }
      const mf = Math.floor(n / f), M2 = mf * mf, h2 = new Float64Array(M2), H2 = new Float32Array(M2), K2 = new Float32Array(M2), f2 = new Float32Array(M2), r2 = new Float32Array(M2);
      for (let j = 0; j < mf; j++) for (let i = 0; i < mf; i++) {
        let sh = 0, kmin = 1, fl = 0, rr = 0, hmin = 1e9; const q = j * mf + i;
        for (let bj = 0; bj < f; bj++) for (let bi = 0; bi < f; bi++) { const c = (j * f + bj) * n + i * f + bi; sh += h[c]; kmin = Math.min(kmin, Kw[c] ? Kw[c] / K : 0); fl += floorAt[c]; rr += rain[c]; hmin = Math.min(hmin, SE[c]); }
        const ff = f * f; h2[q] = sh / ff; K2[q] = K * kmin; f2[q] = fl / ff; r2[q] = rr / ff; H2[q] = hmin;
      }
      const h2a = Float64Array.from(h2);
      streamPower(h2, H2, mf, cell * f, K2, f2, r2, its, m, Ac);
      // the cut, back on the full grid (bilinear between the coarse cells' centres)
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const fx = Math.min(Math.max((i + 0.5) / f - 0.5, 0), mf - 1.001), fz = Math.min(Math.max((j + 0.5) / f - 0.5, 0), mf - 1.001);
        const i0 = Math.floor(fx), j0 = Math.floor(fz), u = fx - i0, v = fz - j0, q = j0 * mf + i0;
        const c = ((h2[q] - h2a[q]) * (1 - u) + (h2[q + 1] - h2a[q + 1]) * u) * (1 - v) + ((h2[q + mf] - h2a[q + mf]) * (1 - u) + (h2[q + mf + 1] - h2a[q + mf + 1]) * u) * v;
        const k = j * n + i; if (Kw[k] && c < 0) h[k] = Math.max(floorAt[k], h[k] + c);
      }
    });
    const diag = cell * Math.SQRT2;
    // scree aprons: deposit only, at the foot of soft walls steeper than loose rock rests at (crests never lowered)
    for (let pass = 0; pass < 2; pass++) {
      const add = new Float32Array(N);
      for (let k = 0; k < N; k++) {
        if (!Kw[k] || h[k] > hf[k] - 3) continue;
        const i = k % n, j = (k - i) / n; if (i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
        let ex = 0;
        for (let d = 0; d < 8; d++) { const q = (j + DJ[d]) * n + i + DI[d], ds = d < 4 ? cell : diag, e = h[q] - h[k] - talus * ds; if (e > ex) ex = e; }
        if (ex > 0) add[k] = Math.min(0.15 * ex * E[k], 0.6 * cell, hf[k] - h[k]);
      }
      for (let k = 0; k < N; k++) if (add[k]) h[k] += add[k];
    }
    // (the sea again after the deltas: a pocket of old sea shut in by a fan is a hollow to fill, not an outlet)
    // (the mouths from the drainage of the filled ground before erosion: mid-erosion the ground still has hollows that cut
    // the gathered water short)
    const dl = deltas ? buildDeltas(h, SE, n, cell, drainageOf(hf, SE, n, cell, rain), deltas) : [];
    if (out) out.deltas = dl;
    if (dl.length) seaMask(h);
  }
  // basins: lakes keep their beds (the original ground under the fill); everything else drains — the last rounds
  // (cuts brought up from coarser copies, soil creep, scree) can leave new small hollows, so a final fill (with a tiny
  // rise, so flats drain) takes them out
  for (let k = 0; k < N; k++) G[k] = pitLake[k] ? Math.min(H0[k], h[k]) : h[k];
  // islets in a lake (under 64 cells, ~0.016 km²) go under it: a one-cell knob standing out of a lake that is 2 m+
  // deep all round is drawn (smooth between cells) dipping under the water beside it, a dry hole in the lake
  { const out = new Uint8Array(N), q = new Int32Array(N); let qh = 0, qt = 0;
    for (let k = 0; k < N; k++) { const i = k % n, j = (k - i) / n; if (!pitLake[k] && (i === 0 || j === 0 || i === n - 1 || j === n - 1)) { out[k] = 1; q[qt++] = k; } }
    while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n;
      for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (!out[m] && !pitLake[m]) { out[m] = 1; q[qt++] = m; } } }
    const seen = new Uint8Array(N);
    for (let k0 = 0; k0 < N; k0++) {
      if (out[k0] || pitLake[k0] || seen[k0]) continue;
      qh = qt = 0; q[qt++] = k0; seen[k0] = 1; let lv = 0;
      while (qh < qt) { const k = q[qh++], i = k % n, j = (k - i) / n;
        for (let d = 0; d < 4; d++) { const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const m = jj * n + ii; if (pitLake[m]) lv = Math.max(lv, hf[m]); else if (!seen[m]) { seen[m] = 1; q[qt++] = m; } } }
      if (qt < 64) for (let t = 0; t < qt; t++) { const k = q[t]; pitLake[k] = 1; hf[k] = lv; }
    }
  }
  // a kept lake is at least 2 m deep everywhere it is water (W1b: no wide skim of water over a flat with the ground
  // showing through in specks); its rim and spill are untouched, so it still fills to the same level
  for (let k = 0; k < N; k++) if (pitLake[k]) { const lv = hf[k]; if (G[k] > lv - 2 - 0.5 * (lv - G[k])) G[k] = lv - 2 - 0.5 * Math.max(0, lv - G[k]); }
  const fin = priorityFill(G, n, 1e-3, k => SE[k] < 0 || pitLake[k] === 1);
  for (let k = 0; k < N; k++) if (!pitLake[k] && fin[k] > G[k]) G[k] = fin[k];
  return G;
}

/** How much rain gathers in each cell (m² × rain) on a filled grid: steepest descent of 8, from the outlets up. */
function drainageOf(F, SE, n, cell, rain) {
  const N = n * n, rec = new Int32Array(N), A = new Float64Array(N), diag = cell * Math.SQRT2;
  const OFF = [1, -1, n, -n, n + 1, -n + 1, n - 1, -n - 1];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; rec[k] = k;
    if (SE[k] < 0 || i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
    let best = 0;
    for (let d = 0; d < 8; d++) { const q = k + OFF[d], sl = (F[k] - F[q]) / (d < 4 ? cell : diag); if (sl > best) { best = sl; rec[k] = q; } }
  }
  const ndon = new Int32Array(N + 1), don = new Int32Array(N), stack = new Int32Array(N), st = new Int32Array(N);
  for (let k = 0; k < N; k++) if (rec[k] !== k) ndon[rec[k] + 1]++;
  for (let k = 0; k < N; k++) ndon[k + 1] += ndon[k];
  const fa = ndon.slice(0, N); for (let k = 0; k < N; k++) if (rec[k] !== k) don[fa[rec[k]]++] = k;
  let ns = 0;
  for (let k = 0; k < N; k++) { if (rec[k] !== k) continue; let sp = 0; st[sp++] = k; while (sp) { const c = st[--sp]; stack[ns++] = c; for (let e = ndon[c]; e < ndon[c + 1]; e++) st[sp++] = don[e]; } }
  for (let k = 0; k < N; k++) A[k] = cell * cell * (0.15 + rain[k]);
  for (let q = ns - 1; q >= 0; q--) { const k = stack[q], r = rec[k]; if (r !== k) A[r] += A[k]; }
  return { rec, A };
}

/** Deltas (W1b, owner: "big rivers ... deltas and harbours at the sea"): at the biggest river mouths (up to
 *  `count`, 5 km apart; the drainage of the last stream-power round) the sea floor in front of the mouth is built up
 *  into a low fan of land (lobed, ~1–2.5 km out by the river's size, 1.4 m at the mouth falling under the sea at its
 *  rim), cut by three distributary arms open to the sea (the river's water spreads into them). In place on h. */
function buildDeltas(h, SE, n, cell, { A }, count) {
  const N = n * n, mouths = [];
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
    const k = j * n + i; if (SE[k] < 0) continue;
    let toSea = false; for (let d = 0; d < 8; d++) if (SE[k + DI[d] + DJ[d] * n] < 0) { toSea = true; break; }
    if (toSea && A[k] > 2.5e7) mouths.push(k);
  }
  mouths.sort((a, b) => A[b] - A[a]);
  const picked = [];
  for (const k of mouths) {
    if (picked.length >= count * 4) break;
    const x = k % n, z = (k - x) / n;
    if (x * cell < 1500 || z * cell < 1500 || (n - x) * cell < 1500 || (n - z) * cell < 1500) continue;
    if (picked.some(q => Math.hypot(q % n - x, Math.floor(q / n) - z) * cell < 5000)) continue;
    picked.push(k);
  }
  const made = [];
  for (const k of picked) {
    if (made.length >= count) break;
    const ci = k % n, cj = (k - ci) / n;
    const Rm = Math.min(2600, Math.max(1000, 1300 * Math.pow(A[k] / 1e8, 0.4))), Rc = Math.ceil(Rm * 1.25 / cell);
    // seaward: toward the sea cells round the mouth
    let dx = 0, dz = 0;
    for (let b = -Rc; b <= Rc; b += 3) for (let a = -Rc; a <= Rc; a += 3) { const ii = ci + a, jj = cj + b; if (ii < 0 || jj < 0 || ii >= n || jj >= n || SE[jj * n + ii] >= 0) continue; const l = Math.hypot(a, b) || 1; dx += a / l; dz += b / l; }
    const dl = Math.hypot(dx, dz); if (dl < 1) continue; dx /= dl; dz /= dl;
    // only where the mouth opens on the sea (half the fan's half-disc open water): a river at the head of a narrow inlet
    // would fill the whole inlet
    { let sc = 0, tc = 0; for (let b = -Rc; b <= Rc; b += 2) for (let a = -Rc; a <= Rc; a += 2) { const ii = ci + a, jj = cj + b; if (ii < 0 || jj < 0 || ii >= n || jj >= n || a * dx + b * dz < 0 || Math.hypot(a, b) * cell > Rm) continue; tc++; if (SE[jj * n + ii] < 0) sc++; } if (sc < 0.45 * tc) continue; }
    made.push({ x: Math.round((ci + 0.5) * cell), z: Math.round((cj + 0.5) * cell), r: Math.round(Rm), dir: [+dx.toFixed(3), +dz.toFixed(3)] });
    const hs = (Math.imul(k, 0x9e3779b1) >>> 0) / 4294967296 * 6.283;
    const lobe = ang => 1 + 0.16 * Math.sin(3 * ang + hs) + 0.1 * Math.sin(5 * ang + 2 * hs) + 0.06 * Math.sin(9 * ang + 3 * hs);
    const arms = [-0.62 + 0.2 * Math.sin(hs), 0.04 * Math.cos(hs), 0.6 + 0.2 * Math.cos(2 * hs)];
    for (let b = -Rc; b <= Rc; b++) for (let a = -Rc; a <= Rc; a++) {
      const ii = ci + a, jj = cj + b; if (ii < 1 || jj < 1 || ii >= n - 1 || jj >= n - 1) continue;
      const q = jj * n + ii, px = a * cell, pz = b * cell, along = px * dx + pz * dz, side = -px * dz + pz * dx;
      if (along < -cell) continue;
      const r = Math.hypot(px, pz), ang = Math.atan2(side, Math.max(1, along));
      if (Math.abs(ang) > 1.45) continue;
      const rr = r / (Rm * lobe(ang) * (1 - 0.25 * Math.abs(ang) / 1.45));
      if (rr >= 1.15) continue;
      // the fan: land (a marshy flat) near the mouth, under the sea toward its rim
      if (SE[q] < 0) { const t = 1.4 - 2.8 * Math.pow(rr, 1.6); if (t > h[q]) h[q] = t; }
      // the arms: open water from the mouth across the fan to the sea (the middle one wider), wandering a little
      for (let t = 0; t < 3; t++) {
        const aa = arms[t] + 0.12 * Math.sin(r / 260 + t * 2 + hs), ex = Math.cos(aa) * dx - Math.sin(aa) * dz, ez = Math.sin(aa) * dx + Math.cos(aa) * dz;
        const al = px * ex + pz * ez, sd = Math.abs(-px * ez + pz * ex), wd = (t === 1 ? 2.2 : 1.3) * cell * (1 + 0.6 * Math.min(1, r / Rm));
        if (al > cell && sd < wd && rr < 1.15 && SE[q] < 0) { const t2 = -1.6 - 1.2 * (1 - sd / wd); if (h[q] > t2) h[q] = t2; }
      }
    }
  }
  return made;
}

/** Where and how hard the rain may cut: K × erodibility × "is there relief to cut" (local relief on a 4× coarser grid,
 *  ~1.6 km round), and the lowest each cell may go (a share of that relief), so a valley never sinks into a trench. */
function erodeSetup(hf, H0, E, n, cell, K, maxCut) {
  const N = n * n;
  const c4 = Math.max(1, Math.round(64 / cell)), m4 = Math.ceil(n / c4);
  const lo4 = new Float32Array(m4 * m4).fill(1e9);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, q = Math.floor(j / c4) * m4 + Math.floor(i / c4); if (hf[k] < lo4[q]) lo4[q] = hf[k]; }
  const R = Math.max(2, Math.round(1600 / (cell * c4)));
  const tmp = new Float32Array(m4 * m4), rel = new Float32Array(m4 * m4);
  for (let j = 0; j < m4; j++) for (let i = 0; i < m4; i++) { let mm = 1e9; for (let a = Math.max(0, i - R); a <= Math.min(m4 - 1, i + R); a++) mm = Math.min(mm, lo4[j * m4 + a]); tmp[j * m4 + i] = mm; }
  for (let j = 0; j < m4; j++) for (let i = 0; i < m4; i++) { let mm = 1e9; for (let a = Math.max(0, j - R); a <= Math.min(m4 - 1, j + R); a++) mm = Math.min(mm, tmp[a * m4 + i]); rel[j * m4 + i] = Math.max(mm, 0); }
  // the square min filter leaves flat-topped blocks with straight edges: blurred (three box passes, ~R cells) and read
  // smoothly, or erosion that reaches this floor prints its squares as straight steps across the hills
  const B = Math.max(1, Math.round(R * 0.6));
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < m4; j++) { let acc = 0; const row = j * m4; for (let i = -B; i < m4 + B; i++) { const ii = Math.min(m4 - 1, Math.max(0, i)); acc += rel[row + ii]; if (i - 2 * B - 1 >= -B) acc -= rel[row + Math.min(m4 - 1, Math.max(0, i - 2 * B - 1))]; if (i - B >= 0 && i - B < m4) tmp[row + i - B] = acc / (2 * B + 1); } }
    for (let i = 0; i < m4; i++) { let acc = 0; for (let j = -B; j < m4 + B; j++) { const jj = Math.min(m4 - 1, Math.max(0, j)); acc += tmp[jj * m4 + i]; if (j - 2 * B - 1 >= -B) acc -= tmp[Math.min(m4 - 1, Math.max(0, j - 2 * B - 1)) * m4 + i]; if (j - B >= 0 && j - B < m4) rel[(j - B) * m4 + i] = acc / (2 * B + 1); } }
  }
  const floorAt = new Float32Array(N), Kw = new Float32Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    const fx = Math.min(Math.max((i + 0.5) / c4 - 0.5, 0), m4 - 1.001), fz = Math.min(Math.max((j + 0.5) / c4 - 0.5, 0), m4 - 1.001);
    const i0 = Math.floor(fx), j0 = Math.floor(fz), u = fx - i0, v = fz - j0, q = j0 * m4 + i0;
    const rl = (rel[q] * (1 - u) + rel[q + 1] * u) * (1 - v) + (rel[q + m4] * (1 - u) + rel[q + m4 + 1] * u) * v;
    const relief = Math.max(0, hf[k] - rl);
    floorAt[k] = hf[k] - maxCut * relief * E[k];
    Kw[k] = H0[k] <= 0 ? 0 : K * E[k] * smooth(4, 60, relief);
  }
  return { Kw, floorAt };
}

/** Stream power, implicit (Braun & Willett 2013), `iters` rounds in place on h: each cell drains to its steepest lower
 *  neighbour; the rain gathered (A, m² × rain) cuts it toward the cell below, from the outlets up. */
function streamPower(h, H0, n, cell, Kw, floorAt, rain, iters, m, Ac = 0) {
  const N = n * n;
  const rec = new Int32Array(N), dist = new Float32Array(N), A = new Float64Array(N);
  const ndon = new Int32Array(N + 1), don = new Int32Array(N), stack = new Int32Array(N), st = new Int32Array(N);
  const cellA = cell * cell, diag = cell * Math.SQRT2;
  const OFF = [1, -1, n, -n, n + 1, -n + 1, n - 1, -n - 1];
  for (let it = 0; it < iters; it++) {
    // receivers by Rho8 (Fairfield & Leymarie 1991): a diagonal's slope is judged over cell × (2 − r), r random per
    // cell and round. Plain D8 sends all the water on an even slope down parallel rows of cells, and erosion then cuts
    // straight, grid-aligned gullies side by side (a comb); Rho8 lets the flow wander and gather into branches.
    const salt = Math.imul(it + 1, 0x9e3779b1);
    for (let j = 0; j < n; j++) for (let i = 0, k = j * n; i < n; i++, k++) {
      rec[k] = k; dist[k] = cell;
      if (H0[k] <= 0 || i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
      let best = 0, bq = k, bd = cell; const hk = h[k];
      for (let d = 0; d < 4; d++) { const q = k + OFF[d], s = hk - h[q]; if (s > best) { best = s; bq = q; } }
      let hsh = Math.imul(k ^ salt, 0x85ebca6b); hsh ^= hsh >>> 13; hsh = Math.imul(hsh, 0xc2b2ae35); hsh ^= hsh >>> 16;
      const div = 2 - (hsh >>> 0) / 4294967296;
      for (let d = 4; d < 8; d++) { const q = k + OFF[d], s = (hk - h[q]) / div; if (s > best) { best = s; bq = q; bd = diag; } }
      rec[k] = bq; dist[k] = bd;
    }
    ndon.fill(0);
    for (let k = 0; k < N; k++) if (rec[k] !== k) ndon[rec[k] + 1]++;
    for (let k = 0; k < N; k++) ndon[k + 1] += ndon[k];
    const fa = ndon.slice(0, N);
    for (let k = 0; k < N; k++) if (rec[k] !== k) don[fa[rec[k]]++] = k;
    let ns = 0;
    for (let k = 0; k < N; k++) {
      if (rec[k] !== k) continue;
      let sp = 0; st[sp++] = k;
      while (sp) { const c = st[--sp]; stack[ns++] = c; for (let e = ndon[c]; e < ndon[c + 1]; e++) st[sp++] = don[e]; }
    }
    for (let k = 0; k < N; k++) A[k] = cellA * (0.15 + rain[k]);
    for (let q = ns - 1; q >= 0; q--) { const k = stack[q], r = rec[k]; if (r !== k) A[r] += A[k]; }
    const sq = m === 0.5;
    for (let q = 0; q < ns; q++) {
      const k = stack[q], r = rec[k]; if (r === k || Kw[k] === 0) continue;
      const Fk = Kw[k] * (sq ? Math.sqrt(A[k]) : Math.pow(A[k], m)) / dist[k];
      let v = (h[k] + Fk * h[r]) / (1 + Fk);
      if (v < floorAt[k]) v = floorAt[k];
      if (v < h[r] + 1e-4) v = Math.min(h[k], h[r] + 1e-4);
      h[k] = v;
    }
  }
}

/** Soil creep on the soft ground the rain cut (a few rounds of slope diffusion where the ground was lowered): the
 *  one-cell notches of the finest rounds open into small V valleys. Hard rock (low Kw) barely moves, so cliffs and
 *  caprock edges stay sharp; nothing rises above the ground it started from. */
function diffuse(h, n, Kw, K, floorAt, hf) {
  const N = n * n, t = new Float64Array(N);
  for (let pass = 0; pass < 3; pass++) {
    t.set(h);
    for (let j = 1; j < n - 1; j++) for (let i = 1, k = j * n + 1; i < n - 1; i++, k++) {
      const e = Kw[k] / K; if (e <= 0.05 || h[k] >= hf[k] - 0.5) continue;
      const avg = (t[k - 1] + t[k + 1] + t[k - n] + t[k + n]) * 0.25;
      h[k] = Math.min(hf[k], Math.max(floorAt[k], t[k] + 0.45 * e * (avg - t[k])));
    }
  }
}

/** The ground of the world grid anywhere inside it: Catmull-Rom between the cell centres, clamped to the four nearest
 *  values (no overshoot ring round a cliff foot, exact at every cell centre). */
export function makeGridLookup(G, n, cell) {
  const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  const at = (i, j) => G[(j < 0 ? 0 : j >= n ? n - 1 : j) * n + (i < 0 ? 0 : i >= n ? n - 1 : i)];
  return function gridAt(x, z) {
    const fx = x / cell - 0.5, fz = z / cell - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const r0 = cr(at(i - 1, j - 1), at(i, j - 1), at(i + 1, j - 1), at(i + 2, j - 1), u);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    const r1 = cr(at(i - 1, j), a, b, at(i + 2, j), u);
    const r2 = cr(at(i - 1, j + 1), c, d, at(i + 2, j + 1), u);
    const r3 = cr(at(i - 1, j + 2), at(i, j + 2), at(i + 1, j + 2), at(i + 2, j + 2), u);
    const val = cr(r0, r1, r2, r3, v);
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    return val < lo ? lo : val > hi ? hi : val;
  };
}
