// Planet Kit — the planet pass (PLAN.md §2.3): once per seed, on a coarse grid over the whole sphere (~10 km cells),
// work out where the big rivers run (water flowing downhill to the sea), where towns stand and which roads join them.
// Pure and repeatable (no Math.sin / cos / random): the page, every worker and a server get the same rivers and towns.
// The generator then carves the river channels into the ground and tints rivers, roads and towns into the far ground
// colour; the near ground (js/near.js) draws water, roads and houses on exactly the same lines.
//
//   const pass = makePlanetPass(gen, { homeDir })     // homeDir: a town is placed near here (the launch site)
//   pass.rivers  [{ id, kind ('river' | 'stream' | 'brook'), pts (unit dirs, flat array), width[], depth[], surface[]
//                  (water level, m above sea, never rising downstream), acc, join (null | { path, k } the bigger water it
//                  runs into — k: that river's point index | { lake }), from (null | { lake }: it drains that lake) }]
//                  Every channel is one list: rivers (≥ 28 m, from ~2,500 km² of land), streams (8–28 m) and brooks
//                  (3–8 m, from ~400 km²). Width and depth grow downstream; a brook that becomes a river keeps one line.
//   pass.lakes   [{ id, dir (its lowest point), level (m above sea), depth (m, the carved bed's deepest), area (m²),
//                  river (the id of the river that drains it), inflows [river ids], box: { E, N, G, n, sdf } }]
//                  Each lake lies in the bottom of a basin the drainage filled, on the river through it; its shore
//                  follows the ground (the land under its level, grown from the lowest point), with a small wobble.
//   pass.towns   [{ id, dir, preset, seed, radius, base (ground height), pop, river: bool, coast: bool, home? }]
//   pass.roads   [{ id, a, b (town ids), pts (unit dirs, flat array), width, tier ('highway' | 'road' | 'track' | 'path') }]
//   pass.riverNear(dir) → null | { d (m), width, surface, depth, t: [x, y, z] (closest point, metres from the centre), river, k }
//   pass.lakeNear(dir)  → null | { lake, d (m to the shore, negative inside), level, depth (the carved depth there, 0 outside) }
//                         (null further than LAKE.reach from any shore)
//   pass.roadNear(dir)  → null | { d, width, road }
//   pass.townNear(dir)  → null | { town, d }
import { FACES, cubePoint, cubeToFace, faceDir } from './sphere.js';
import { makeNoise3, subSeed } from './noise.js';
import { routeRoad } from './routes.js';
import { passLandmarks } from './landmarks.js';

const N_GRID = 96;                  // cells along a face for the drainage (≈ 9.8 km at the middle of a face)
const N_BUCKET = 1024;              // cells along a face for the near-feature lookup (≈ 1.2 km)
const RIVER_ACC = 26;               // cells draining into a cell before it is a river (≈ 2,500 km²)
const STREAM_ACC = 6;               // ... before it is a brook (≈ 600 km²): brooks and streams are the narrower channels
const STEP = 300;                   // metres between river / road points after refining
export const PRESETS = { 'market-town': 110, 'farming-village': 100, 'frontier-outpost': 85, farmstead: 65 };
/** Channel width (m) from the cells draining into it: brooks 3 m at the head, streams up to 28 m, then rivers 8 + 4√acc. */
export const widthOf = acc => acc >= RIVER_ACC ? 8 + 4 * Math.sqrt(acc) : 3 + (8 + 4 * Math.sqrt(RIVER_ACC) - 3) * Math.max(0, (acc - STREAM_ACC) / (RIVER_ACC - STREAM_ACC)) ** 2;
/** Water depth (m) in the middle of a channel this wide: a brook is ankle to knee deep, a river 2–7 m. */
export const depthOf = w => w >= 28 ? 1.4 + 0.035 * w : 0.25 + 0.045 * w + Math.max(0, w - 20) * 0.12;
/** The kind of a channel this wide. */
export const kindOf = w => w >= 28 ? 'river' : w >= 8 ? 'stream' : 'brook';
/** The width the near water ribbon is drawn (js/lines.js) — a little wider than the channel, so it meets the banks. */
export const drawnWidth = w => w + Math.min(3, 0.8 + w * 0.08);
export const LAKE = {
  max: 16,            // lakes at most (the deepest basins first)
  basin: 25,          // a basin the drainage filled at least this deep (m) on its ~10 km grid
  apart: 40000,       // metres between lakes at least
  G: 100,             // the lake's own grid (m): its shore is grown on it from the lowest point
  half: 55,           // grid points from the middle to the edge (an 11 km square)
  pad: 9,             // the lake keeps this many grid points off its square's edge (room for its shore band)
  areas: [9e6, 3.5e6, 1.4e6],  // target areas (m²), tried in turn when a bigger one spills over a pass
  maxArea: 22e6,
  reach: 700,         // lakeNear answers this far from the shore
  ramp: 240,          // metres from the shore to the full carved depth
};

/** Squared distance (in grid steps) from every point of an n × n grid to the nearest point where mask === want
 *  (exact, two passes of the lower-envelope method). */
function edt(mask, want) {
  const n = Math.round(Math.sqrt(mask.length)), INF = 1e20, D = new Float64Array(mask.length);
  for (let i = 0; i < D.length; i++) D[i] = mask[i] === want ? 0 : INF;
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = () => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) f[i] = D[j * n + i]; line(); for (let i = 0; i < n; i++) D[j * n + i] = d[i]; }
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) f[j] = D[j * n + i]; line(); for (let j = 0; j < n; j++) D[j * n + i] = d[j]; }
  return D;
}

/** Heap of [key, value] by smallest key. */
function heap() {
  const k = [], v = [];
  return {
    get size() { return k.length; },
    get minKey() { return k[0]; },
    push(key, val) { k.push(key); v.push(val); let i = k.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= k[i]) break; const tk = k[p]; k[p] = k[i]; k[i] = tk; const tv = v[p]; v[p] = v[i]; v[i] = tv; i = p; } },
    pop() {
      const out = v[0], lk = k.pop(), lv = v.pop();
      if (k.length) { k[0] = lk; v[0] = lv; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < k.length && k[l] < k[m]) m = l; if (r < k.length && k[r] < k[m]) m = r; if (m === i) break; const tk = k[m]; k[m] = k[i]; k[i] = tk; const tv = v[m]; v[m] = v[i]; v[i] = tv; i = m; } }
      return out;
    },
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nrm = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function makePlanetPass(gen, { homeDir = null, n = N_GRID } = {}) {
  const R = gen.R, seed = gen.body.seed >>> 0;
  const t0 = Date.now();
  const cells = 6 * n * n;
  const dirs = new Float64Array(cells * 3), hb = new Float64Array(cells);
  const o3 = [0, 0, 0], d = [0, 0, 0];
  const idx = (f, i, j) => (f * n + j) * n + i;
  for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = idx(f, i, j);
    faceDir(f, -1 + (i + 0.5) * 2 / n, -1 + (j + 0.5) * 2 / n, d);
    dirs[c * 3] = d[0]; dirs[c * 3 + 1] = d[1]; dirs[c * 3 + 2] = d[2];
    gen.heights(d[0], d[1], d[2], 8000, o3); hb[c] = o3[2];
  }
  const dirOf = c => [dirs[c * 3], dirs[c * 3 + 1], dirs[c * 3 + 2]];
  // 8 neighbours per cell, across face seams too (a cube point just past the edge lands on the next face)
  const nb = new Int32Array(cells * 8);
  const cp = [0, 0, 0];
  for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let k = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      let ii = i + di, jj = j + dj, ff = f;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n) {
        cubePoint(f, -1 + (ii + 0.5) * 2 / n, -1 + (jj + 0.5) * 2 / n, cp);
        const q = cubeToFace(cp); ff = q.f;
        ii = Math.min(n - 1, Math.max(0, Math.floor((q.u + 1) / 2 * n))); jj = Math.min(n - 1, Math.max(0, Math.floor((q.v + 1) / 2 * n)));
      }
      nb[idx(f, i, j) * 8 + k++] = idx(ff, ii, jj);
    }
  }
  // ---- drainage: priority flood from the sea (every land cell drains to the sea), then flow accumulation
  const filled = new Float64Array(cells), recv = new Int32Array(cells).fill(-1), seen = new Uint8Array(cells), order = [];
  const H = heap();
  for (let c = 0; c < cells; c++) if (hb[c] <= 0) { seen[c] = 1; filled[c] = hb[c]; H.push(hb[c], c); }
  while (H.size) {
    const c = H.pop(); order.push(c);
    for (let k = 0; k < 8; k++) {
      const m = nb[c * 8 + k]; if (seen[m]) continue;
      seen[m] = 1; filled[m] = Math.max(hb[m], filled[c] + 0.01); recv[m] = c; H.push(filled[m], m);
    }
  }
  const acc = new Float64Array(cells);
  for (let k = order.length - 1; k >= 0; k--) { const c = order[k]; if (hb[c] <= 0) continue; acc[c] += 1; if (recv[c] >= 0) acc[recv[c]] += acc[c]; }

  // ---- rivers: cell paths from each head to the sea or to a bigger river
  const nRiver = makeNoise3(subSeed(seed, 'meander'));
  const isRiver = c => hb[c] > 0 && acc[c] >= STREAM_ACC;            // every channel: brooks, streams and rivers
  const hasUp = new Uint8Array(cells);
  for (let c = 0; c < cells; c++) if (isRiver(c) && recv[c] >= 0 && isRiver(recv[c])) hasUp[recv[c]] = 1;
  const owner = new Int32Array(cells).fill(-1), ownerAt = new Int32Array(cells).fill(-1);
  const paths = [];
  const heads = [];
  for (let c = 0; c < cells; c++) if (isRiver(c) && !hasUp[c]) heads.push(c);
  heads.sort((a, b) => filled[b] - filled[a]);
  // longest first: walk every head down; a path stops where it meets a cell an earlier path owns
  const byLen = heads.map(h => { let c = h, L = 0; while (c >= 0 && hb[c] > 0) { L++; c = recv[c]; } return [h, L]; }).sort((a, b) => b[1] - a[1]);
  for (const [h] of byLen) {
    const cs = []; let c = h, join = null;
    while (c >= 0) {
      if (owner[c] >= 0) { join = { path: owner[c], at: ownerAt[c] }; cs.push(c); break; }
      cs.push(c);
      if (hb[c] <= 0) break;
      c = recv[c];
    }
    if (cs.length < 3) continue;
    const id = paths.length;
    cs.forEach((cc, k) => { if (k < cs.length - (join ? 1 : 0) && owner[cc] < 0) { owner[cc] = id; ownerAt[cc] = k; } });
    paths.push({ id, cells: cs, join });
  }
  // refine: points every ~300 m between cell centres, bent by a smooth meander that is zero at each centre
  const rivers = [];
  for (const P of paths) {
    const pts = [], width = [], acc1 = [], cellAt = [];
    for (let k = 0; k < P.cells.length - 1; k++) {
      const a = dirOf(P.cells[k]), b = dirOf(P.cells[k + 1]);
      const seg = Math.acos(Math.min(1, dot(a, b))) * R;
      const m = Math.max(1, Math.round(seg / STEP));
      const side = nrm(crs(nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), a));
      const A = Math.min(seg * 0.22, 1600);
      for (let s = 0; s < m; s++) {
        const t = s / m;
        const base = nrm([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        const taper = 4 * t * (1 - t);
        const w = nRiver(base[0] * R / 2600, base[1] * R / 2600, base[2] * R / 2600) * 0.75 + nRiver(base[0] * R / 900, base[1] * R / 900, base[2] * R / 900) * 0.25;
        const off = w * A * taper / R;
        pts.push(...nrm([base[0] + side[0] * off, base[1] + side[1] * off, base[2] + side[2] * off]));
        // (the last stretch into a bigger channel keeps its own size: the cell it joins carries the other's water)
        const into = P.join && k === P.cells.length - 2;
        const ac = into ? acc[P.cells[k]] : acc[P.cells[k]] + (acc[P.cells[k + 1]] - acc[P.cells[k]]) * t;
        acc1.push(ac); width.push(widthOf(ac)); cellAt.push(k);
      }
    }
    const last = dirOf(P.cells[P.cells.length - 1]);
    pts.push(...last); const al = P.join ? acc[P.cells[P.cells.length - 2]] : acc[P.cells[P.cells.length - 1]]; acc1.push(al); width.push(widthOf(Math.max(al, acc1[acc1.length - 1] || 1))); cellAt.push(P.cells.length - 1);
    rivers.push({ id: P.id, pts, width, acc: acc[P.cells[P.cells.length - 2]] || 0, surface: null, join: P.join, cellAt, cells: P.cells });
  }
  // water level: the ground along the line (moderate detail) less a bank, never rising downstream, 0 at the sea
  const h3 = [0, 0, 0];
  for (const r of rivers) {
    const np = r.pts.length / 3, L = new Array(np);
    let lo = Infinity;
    const G0 = new Float64Array(np);
    for (let k = 0; k < np; k++) { gen.heights(r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2], 40, h3); G0[k] = h3[0]; }
    for (let k = 0; k < np; k++) { lo = Math.min(lo, G0[k] - 1.2); L[k] = Math.max(0, lo); }
    r.surface = L; r.ground = G0;
  }
  // a tributary meets its river at the same level: lower the main river from the join on, if needed
  for (const r of rivers) if (r.join) r.join.k = rivers[r.join.path].cellAt.indexOf(r.join.at);
  for (let pass = 0; pass < 3; pass++) for (const r of rivers) {
    if (!r.join) continue;
    const m = rivers[r.join.path], k0 = r.join.k;
    if (k0 < 0) continue;
    const endL = r.surface[r.surface.length - 1];
    const startL = Math.min(m.surface[k0], endL);
    r.surface[r.surface.length - 1] = startL;
    for (let k = k0; k < m.surface.length; k++) { m.surface[k] = Math.min(m.surface[k], k === k0 ? startL : m.surface[k - 1]); }
  }

  // ---- lakes: in the bottom of the deepest basins the drainage filled, on the river that runs through each
  const tL = Date.now();
  const lakes = makeLakes();
  // (M7) crater lakes from the world plan (js/landmarks.js): round lakes in calderas, drawn and carved like the others
  for (const cl of gen.plan?.craterLakes || []) lakes.push(roundLake(cl, lakes.length));
  const tL1 = Date.now();
  // the rivers stop at a lake's shore (one point into the water) and a new one leaves it from the outlet
  if (lakes.length) clipRivers();
  const tL2 = Date.now();
  for (const r of rivers) {
    r.depth = r.width.map(depthOf);
    let w = r.width[0]; for (let k = 1; k < r.width.length - 1; k++) w = Math.max(w, r.width[k]);   // (its widest point before its mouth)
    r.kind = kindOf(w);
    delete r.cellAt; delete r.ground; delete r.cells; if (r.join) { delete r.join.at; }
  }

  function makeLakes() {
    const out = [];
    // basins: groups of land cells the flood lifted more than 5 m, at least LAKE.basin deep somewhere
    const comp = new Int32Array(cells).fill(-1), basins = [];
    const wet = c => hb[c] > 0 && filled[c] - hb[c] > 5;
    for (let c = 0; c < cells; c++) {
      if (comp[c] >= 0 || !wet(c)) continue;
      const q = [c]; comp[c] = basins.length; let mx = 0, vol = 0;
      for (let i = 0; i < q.length; i++) {
        const x = q[i]; mx = Math.max(mx, filled[x] - hb[x]); vol += filled[x] - hb[x];
        for (let k = 0; k < 8; k++) { const m = nb[x * 8 + k]; if (comp[m] < 0 && wet(m)) { comp[m] = basins.length; q.push(m); } }
      }
      basins.push({ id: basins.length, mx, vol, seed: null });
    }
    // each basin's lowest point on a channel through it
    rivers.forEach(r => {
      const np = r.pts.length / 3;
      for (let k = 0; k < np; k++) {
        const b = comp[r.cells[r.cellAt[k]]]; if (b < 0 || r.surface[k] < 3) continue;
        const B = basins[b];
        if (!B.seed || r.ground[k] < B.seed.g - 1e-9) B.seed = { g: r.ground[k], dir: [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], cell: r.cells[r.cellAt[k]] };
      }
    });
    const byCell = new Map();          // coarse cell → the rivers through it
    rivers.forEach((r, ri) => { for (const c of r.cells) { let L = byCell.get(c); if (!L) byCell.set(c, L = []); if (L[L.length - 1] !== ri) L.push(ri); } });
    const cand = basins.filter(B => B.mx >= LAKE.basin && B.seed && B.seed.g > 3).sort((a, b) => b.vol - a.vol || a.id - b.id);
    const nWob = makeNoise3(subSeed(seed, 'lakes'));
    const n1 = LAKE.half * 2 + 1, G = LAKE.G;
    for (const B of cand) {
      if (out.length >= LAKE.max) break;
      if (out.some(l => dot(l.dir, B.seed.dir) > Math.cos(LAKE.apart / R))) continue;
      const U = B.seed.dir; let E = crs([0, 1, 0], U); if (dot(E, E) < 1e-12) E = [1, 0, 0]; E = nrm(E); const N = crs(U, E);
      // the ground on the lake's grid, read only where the flood reaches
      const g = new Float64Array(n1 * n1).fill(NaN);
      const gAt = i => { if (Number.isNaN(g[i])) { const x = (i % n1 - LAKE.half) * G / R, z = (Math.floor(i / n1) - LAKE.half) * G / R; const p = nrm([U[0] + E[0] * x + N[0] * z, U[1] + E[1] * x + N[1] * z, U[2] + E[2] * x + N[2] * z]); gen.heights(p[0], p[1], p[2], G, h3); g[i] = h3[0]; } return g[i]; };
      let lake = null;
      {
        // grow from the middle by the lowest ground first; once the area is reached, the level is the highest point
        // taken, and every lower point still joined to it is taken too (pockets below the level). One growth serves
        // every target area (it takes points in the same order): the biggest that closes before it spills wins.
        const queued = new Uint8Array(n1 * n1), Hq = heap(), order = [], stops = [];
        const s0 = LAKE.half * n1 + LAKE.half; Hq.push(gAt(s0), s0); queued[s0] = 1;
        let level = -Infinity, ti = LAKE.areas.length - 1;
        const levels = [];
        while (Hq.size && ti >= 0) {
          while (ti >= 0 && order.length * G * G >= LAKE.areas[ti] && Hq.minKey >= level) { stops[ti] = order.length; levels[ti] = level; ti--; }
          if (ti < 0) break;
          const c = Hq.pop(), ci = c % n1, cj = Math.floor(c / n1);
          if (ci < LAKE.pad || cj < LAKE.pad || ci >= n1 - LAKE.pad || cj >= n1 - LAKE.pad || g[c] <= 1 || order.length * G * G > LAKE.maxArea) break;
          order.push(c); level = Math.max(level, g[c]);
          for (let q = 0; q < 4; q++) { const m = c + (q === 0 ? 1 : q === 1 ? -1 : q === 2 ? n1 : -n1); if (!queued[m]) { queued[m] = 1; Hq.push(gAt(m), m); } }
        }
        let pick = -1; for (let t = 0; t < LAKE.areas.length; t++) if (stops[t] != null) { pick = t; break; }
        if (pick < 0) continue;
        let count = stops[pick]; level = levels[pick];
        // the rivers' points near the lake, on its grid (nearest grid point)
        const near = [], ring = new Set([B.seed.cell]);
        for (let s2 = 0; s2 < 2; s2++) for (const c of [...ring]) for (let k = 0; k < 8; k++) ring.add(nb[c * 8 + k]);
        const which = new Set(); for (const c of ring) for (const ri of byCell.get(c) || []) which.add(ri);
        for (const ri of [...which].sort((a, b) => a - b)) {
          const r = rivers[ri];
          const np = r.pts.length / 3; let run = null;
          for (let k = 0; k < np; k++) {
            const q = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], c = dot(q, U);
            let node = -1;
            if (c > 0.99) { const i = Math.round((dot(q, E) / c) * R / G) + LAKE.half, j = Math.round((dot(q, N) / c) * R / G) + LAKE.half; if (i >= 0 && j >= 0 && i < n1 && j < n1) node = j * n1 + i; }
            if (node >= 0) { run ||= { r, nodes: new Int32Array(np).fill(-1) }; run.nodes[k] = node; }
          }
          if (run) near.push(run);
        }
        // every river must reach the lake at its level: where one arrives lower (it runs in a cut below the land), the
        // lake is lowered to it (and shrinks to the land under that level), again until they agree
        const inL = new Uint8Array(n1 * n1);
        const setMask = () => { inL.fill(0); for (let i = 0; i < count; i++) inL[order[i]] = 1; };
        setMask();
        for (let it = 0; it < 5 && count >= 40; it++) {
          let low = level;
          for (const { r, nodes } of near) for (let k = 1; k < nodes.length; k++) if (nodes[k] >= 0 && inL[nodes[k]] && !(nodes[k - 1] >= 0 && inL[nodes[k - 1]])) low = Math.min(low, arrival(r, k, level));
          if (low >= level - 0.05) break;
          level = low; count = 0; while (count < order.length && g[order[count]] <= level) count++;
          setMask();
        }
        let gmin = Infinity; for (let i = 0; i < count; i++) gmin = Math.min(gmin, g[order[i]]);
        if (level - gmin < 2 || count < 40) continue;
        // the lake's signed distance to its shore on the grid (m; negative inside), half a grid step out from the last point taken
        const dIn = edt(inL, 0), dOut = edt(inL, 1), sdf = new Float32Array(n1 * n1);
        for (let i = 0; i < sdf.length; i++) sdf[i] = inL[i] ? -(Math.sqrt(dIn[i]) - 0.5) * G : (Math.sqrt(dOut[i]) - 0.5) * G;
        lake = { id: out.length, dir: U.slice(), level: Math.round(level * 100) / 100, depth: Math.round(Math.min(25, Math.max(3, 0.6 * (level - gmin) + 2)) * 10) / 10, area: count * G * G, river: null, inflows: [], box: { E, N, G, n: n1, sdf }, cosBox: Math.cos((LAKE.half * G * 1.5) / R) };
      }
      if (lake) out.push(lake);
    }
    // the shore wobbles a little (two octaves of noise, ≤ ~30 m), so it is never the grid's
    for (const l of out) l.wob = q => nWob(q[0] * R / 320, q[1] * R / 320, q[2] * R / 320) * 22 + nWob(q[0] * R / 110 + 17.3, q[1] * R / 110, q[2] * R / 110) * 8;
    return out;
  }

  /** Lift a river's water toward a level downstream (a lake's, a river's it joins) — never above its own ground less
   *  1.2 m (the bank every river keeps), never rising downstream: the higher of its own level and the running lowest of
   *  min(level, ground − 1.2). A river running into a lake keeps a lower bank (0.3 m): it meets the lake's level. */
  /** The level a river reaches a lake with (at point k, the first in the water), lifted toward the lake's level over
   *  the stretch below its last point still above that level, never closer than 0.3 m to its own ground. */
  function arrival(r, k, lv) { const s = lakeRaise(r, k, lv); return s[k - 1]; }
  function lakeRaise(r, end, lv) {
    const out = r.surface.slice(0, end + 1);
    let k0 = end; while (k0 > 0 && r.surface[k0] < lv) k0--;
    let lo = lv;
    for (let k = k0; k <= end; k++) { lo = Math.min(lo, r.ground[k] - 0.3); out[k] = Math.max(r.surface[k], lo); }
    return out;
  }
  function raiseTo(r, lv, bank = 1.2) {
    let lo = Infinity;
    r.surface = r.surface.map((s, k) => { lo = Math.min(lo, lv, r.ground[k] - bank); return Math.max(s, lo); });
  }
  function roundLake(cl, id) {
    const U = cl.dir; let E = crs([0, 1, 0], U); E = nrm(dot(E, E) < 1e-12 ? [1, 0, 0] : E); const N = crs(U, E);
    const G = LAKE.G, n1 = LAKE.half * 2 + 1, sdf = new Float32Array(n1 * n1);
    for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) sdf[j * n1 + i] = Math.hypot(i - LAKE.half, j - LAKE.half) * G - cl.radius;
    return { id, dir: U.slice(), level: cl.level, depth: cl.depth, area: Math.round(Math.PI * cl.radius * cl.radius), river: null, inflows: [], box: { E, N, G, n: n1, sdf }, cosBox: Math.cos((LAKE.half * G * 1.5) / R), crater: true, wob: () => 0 };
  }
  function clipRivers() {
    const inside = q => { const l = lakeNear(q); return l && l.d < 0 ? l.lake : null; };
    const plan = new Map();                      // river id → { cut: [first k of the lake stretch, ...], outflow }
    const born = [];
    const queue = rivers.slice();
    while (queue.length) {
      const r = queue.shift();
      const np = r.pts.length / 3, lk = new Array(np);
      let any = false;
      for (let k = 0; k < np; k++) lk[k] = inside([r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]]);
      if (r.from) for (let k = 0; k < np && lk[k]; k++) lk[k] = null;          // (a lake's own outflow starts in it)
      for (let k = 0; k < np; k++) if (lk[k]) any = true;
      if (!any) continue;
      const firstIn = lk.findIndex(Boolean); let lastIn = np - 1; while (!lk[lastIn]) lastIn--;
      const lakeA = lk[firstIn], lakeB = lk[lastIn];
      const sub = (a, b) => ({ pts: r.pts.slice(a * 3, (b + 1) * 3), width: r.width.slice(a, b + 1), surface: r.surface.slice(a, b + 1), ground: r.ground.slice(a, b + 1) });
      const P = { keepTo: firstIn, outFrom: lastIn < np - 1 ? lastIn : -1, outId: -1, lakeA, lakeB };
      // the stretch past the lake (from its last point in the water): a new river draining the lake
      if (P.outFrom >= 0 && np - P.outFrom >= 3) {
        const o = { id: rivers.length + born.length, ...sub(P.outFrom, np - 1), acc: r.acc, join: r.join && { ...r.join }, from: { lake: lakeB.id }, cellAt: [], cells: [] };
        P.outId = o.id; born.push(o); queue.push(o);
        // leaves at the lake's level and falls gently (0.5 m a point) while its ground allows (0.3 m under it), else
        // as its ground falls (1.2 m under it, as every river)
        { const L = lakeB.level; let lo = L, hi = L; o.surface = o.surface.map((s, k) => { if (k) { lo = Math.max(0, Math.min(lo, o.ground[k] - 1.2)); hi = Math.min(hi, o.ground[k] - 0.3); } return Math.max(lo, Math.min(L - 0.5 * k, hi)); }); }   // (its first point lies in the lake: not its ground)
        lakeB.river ??= o.id;
      }
      // the stretch before the lake (to its first point in the water)
      if (firstIn >= 2) {
        Object.assign(r, sub(0, firstIn)); r.join = { lake: lakeA.id };
        { const n = r.surface.length, s2 = lakeRaise(r, n - 2, lakeA.level); s2.push(Math.min(s2[n - 2], lakeA.level)); r.surface = s2; }   // meets the lake at its level
        lakeA.inflows.push(r.id);
      } else { r.pts = []; }                      // it rose in the lake: only its outflow is left
      plan.set(r.id, P);
    }
    rivers.push(...born);
    // tributaries of a cut river now join the part they ran into (or the lake where that part was dropped)
    for (const r of rivers) for (let hop = 0; hop < 8; hop++) {
      if (!r.join || r.join.path == null) break;
      const P = plan.get(r.join.path); if (!P) break;
      const k = r.join.k;
      if (k >= 0 && k < P.keepTo) break;
      if (P.outId >= 0 && k >= P.outFrom) { r.join = { path: P.outId, at: null, k: k - P.outFrom }; continue; }   // (that part may have been cut at a lake too)
      r.join = { lake: (P.lakeA || P.lakeB).id };
      raiseTo(r, (P.lakeA || P.lakeB).level);
      break;
    }
    // a tributary meets its river at that river's level (raised before a lake, capped after one)
    for (let it = 0; it < 4; it++) for (const r of rivers) {
      if (!r.pts.length || !r.join || r.join.path == null || r.join.k < 0) continue;
      const m = rivers[r.join.path]; if (!m.pts.length) continue;
      const lv = m.surface[Math.min(m.surface.length - 1, r.join.k)], n = r.surface.length;
      if (r.surface[n - 1] < lv) raiseTo(r, lv);
      r.surface[n - 1] = Math.min(r.surface[n - 1], lv);
    }
    // drop the emptied rivers and number them again (ids = places in the list)
    const keep = rivers.filter(r => r.pts.length >= 6), map = new Map(keep.map((r, i) => [r.id, i]));
    for (const r of keep) { r.id = map.get(r.id); if (r.join?.path != null) { if (map.has(r.join.path)) r.join.path = map.get(r.join.path); else r.join = null; } }
    for (const l of lakes) { l.inflows = l.inflows.filter(i => map.has(i)).map(i => map.get(i)); l.river = map.has(l.river) ? map.get(l.river) : null; }
    rivers.length = 0; rivers.push(...keep);
  }

  // ---- towns: flat land by a river or the coast, apart from each other
  const towns = [];
  const big = c => owner[c] >= 0 && acc[c] >= RIVER_ACC;              // (a town's site is chosen by the big rivers; brooks are everywhere)
  const nearRiverCell = c => { for (let k = 0; k < 8; k++) if (big(nb[c * 8 + k])) return true; return big(c); };
  const nearLake = (d, m) => lakes.some(l => dot(l.dir, d) > Math.cos((Math.sqrt(l.area) * 0.9 + m) / R));
  const nearCoast = c => { for (let k = 0; k < 8; k++) if (hb[nb[c * 8 + k]] <= 0) return true; return false; };
  const cand = [];
  for (let c = 0; c < cells; c++) {
    if (!(hb[c] > 15 && hb[c] < 1100)) continue;
    let rough = 0; for (let k = 0; k < 8; k++) rough = Math.max(rough, Math.abs(hb[nb[c * 8 + k]] - hb[c]));
    if (rough > 260) continue;
    const river = nearRiverCell(c), coast = nearCoast(c);
    const score = (river ? 2 : 0) + (coast ? 1.2 : 0) + (1 - rough / 260) + ((c * 2654435761) >>> 0) / 4294967296 * 0.6;
    cand.push([score, c, river, coast]);
  }
  cand.sort((a, b) => b[0] - a[0]);
  const taken = new Uint8Array(cells);
  const block = (c, r) => { const q = [c]; taken[c] = 1; for (let s = 0; s < r; s++) { const nq = []; for (const x of q) for (let k = 0; k < 8; k++) { const m = nb[x * 8 + k]; if (!taken[m]) { taken[m] = 1; nq.push(m); } } q.push(...nq); } };
  const pick = (dir, preset, extra = {}) => {
    const id = towns.length;
    const town = { id, dir, preset, seed: (seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0, radius: PRESETS[preset], base: 0, pop: 0, river: false, coast: false, ...extra };
    town.pop = { 'market-town': 900, 'farming-village': 300, 'frontier-outpost': 160, farmstead: 30 }[preset];
    towns.push(town);
    return town;
  };
  if (homeDir) pick(homeDir.slice(), 'market-town', { home: true });
  for (const [, c, river, coast] of cand) {
    if (towns.length >= 120) break;
    if (taken[c]) continue;
    const d0 = dirOf(c);
    if (homeDir && dot(d0, homeDir) > Math.cos(30000 / R)) continue;
    if (nearLake(d0, 2500)) continue;
    const preset = hb[c] > 650 ? 'frontier-outpost' : river && acc[c] > 80 ? 'market-town' : towns.length % 4 === 3 ? 'farmstead' : 'farming-village';
    pick(d0, preset, { river, coast });
    block(c, 3);
  }
  // nearest point on a line segment (metres, planet-centred)
  const segNear = (pts, k, q) => {
    const ax = pts[k * 3] * R, ay = pts[k * 3 + 1] * R, az = pts[k * 3 + 2] * R;
    const bx = pts[k * 3 + 3] * R - ax, by = pts[k * 3 + 4] * R - ay, bz = pts[k * 3 + 5] * R - az;
    const qx = q[0] * R - ax, qy = q[1] * R - ay, qz = q[2] * R - az;
    const L2 = bx * bx + by * by + bz * bz || 1;
    const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / L2));
    const dx = qx - bx * t, dy = qy - by * t, dz = qz - bz * t;
    return [Math.sqrt(dx * dx + dy * dy + dz * dz), t, [ax + bx * t, ay + by * t, az + bz * t]];
  };
  // ---- the lookup: every line and town listed in the ~1 km buckets it is near
  const buckets = new Map();
  const keyOf = q => { const fu = cubeToFace(q); const i = Math.min(N_BUCKET - 1, Math.max(0, Math.floor((fu.u + 1) / 2 * N_BUCKET))), j = Math.min(N_BUCKET - 1, Math.max(0, Math.floor((fu.v + 1) / 2 * N_BUCKET))); return (fu.f * N_BUCKET + j) * N_BUCKET + i; };
  const BS = 2 / N_BUCKET;
  const add = (q, item) => {
    const fu = cubeToFace(q);
    const i0 = Math.floor((fu.u + 1) / 2 * N_BUCKET), j0 = Math.floor((fu.v + 1) / 2 * N_BUCKET);
    const inner = i0 >= 1 && j0 >= 1 && i0 < N_BUCKET - 1 && j0 < N_BUCKET - 1;   // (away from a face's edge the 3 × 3 keys are plain sums)
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      let k;
      if (inner) k = (fu.f * N_BUCKET + j0 + dj) * N_BUCKET + i0 + di;
      else { cubePoint(fu.f, fu.u + di * BS, fu.v + dj * BS, cp); k = keyOf(cp); }
      let L = buckets.get(k); if (!L) { L = []; buckets.set(k, L); }
      if (L[L.length - 1] !== item) L.push(item);
    }
  };
  rivers.forEach((r, ri) => { const np = r.pts.length / 3; for (let k = 0; k < np - 1; k++) add([r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], ri * 65536 + k); });
  // towns stand beside rivers, never in them: move each one off the channel (its edge 150 m from the bank)
  for (const t of towns) {
    for (let it = 0; it < 4; it++) {
      const rv = riverNear(t.dir); if (!rv) break;
      const want = t.radius + rv.width / 2 + 150; if (rv.d >= want) break;
      let p = [t.dir[0] * R - rv.t[0], t.dir[1] * R - rv.t[1], t.dir[2] * R - rv.t[2]]; let pl = Math.hypot(...p);
      if (pl < 1) { p = nrm(crs([0, 1, 0], t.dir)); pl = 1; }                       // right on the line: step off sideways
      t.dir = nrm([rv.t[0] + p[0] / pl * want * 1.05, rv.t[1] + p[1] / pl * want * 1.05, rv.t[2] + p[2] / pl * want * 1.05]);
      t.river = true;
    }
  }
  // a town that could not be moved clear of every river (or that stands by a lake's shore) is dropped
  for (let k = towns.length - 1; k >= 0; k--) {
    const t = towns[k], rv = riverNear(t.dir);
    // (and no lake's shore within its reach: a worker works out a town's ground without the lakes — js/towns.js miniFeatures)
    let E = crs([0, 1, 0], t.dir); E = nrm(dot(E, E) < 1e-12 ? [1, 0, 0] : E); const N = crs(t.dir, E), rr = t.radius * 1.5 / R;
    const lake = lakes.length && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => lakeNear(nrm([t.dir[0] + (E[0] * a + N[0] * b) * rr, t.dir[1] + (E[1] * a + N[1] * b) * rr, t.dir[2] + (E[2] * a + N[2] * b) * rr])));
    // (M7) and a town whose own ground lies at or under the sea at full detail (a coast the coarse grid saw as land)
    gen.heights(t.dir[0], t.dir[1], t.dir[2], 4, h3);
    if (((rv && rv.d < t.radius + rv.width / 2 + 120) || lake || (gen.plan && h3[0] < 2)) && !t.home) towns.splice(k, 1);
  }
  towns.forEach((t, k) => { t.id = k; t.seed = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0; });
  const towns0 = towns.slice();
  // ---- roads: each town to its two nearest (within 160 km) over land, gently bent
  const roads = [], have = new Set();
  const nRoad = makeNoise3(subSeed(seed, 'roads'));
  // the tier by who it joins: market town ↔ market town a highway, a farmstead or an outpost at either end a track,
  // the link to a town's second-nearest one step humbler (a road becomes a track, a track a footpath);
  // then a footpath from each town to its third-nearest town within 70 km (where no road joins them)
  const tierOf = (a, b) => a.preset === 'market-town' && b.preset === 'market-town' ? 'highway' : [a, b].some(t => t.preset === 'farmstead' || t.preset === 'frontier-outpost') ? 'track' : 'road';
  const WIDTH = { highway: 7, road: 5, track: 3.5, path: 2 };
  const links = [];
  for (const a of towns0) {
    const near = towns0.filter(b => b !== a).map(b => [Math.acos(Math.min(1, dot(a.dir, b.dir))) * R, b]).filter(([dd]) => dd < 160000).sort((x, y) => x[0] - y[0]);
    near.slice(0, 2).forEach(([dist, b], i) => { const t = tierOf(a, b); links.push([a, b, dist, i === 0 || t === 'highway' ? t : t === 'road' ? 'track' : 'path']); });   // (the link to the second-nearest is one step humbler)
  }
  for (const a of towns0) {
    const near = towns0.filter(b => b !== a).map(b => [Math.acos(Math.min(1, dot(a.dir, b.dir))) * R, b]).filter(([dd]) => dd < 70000).sort((x, y) => x[0] - y[0]);
    if (near[2]) links.push([a, near[2][1], near[2][0], 'path']);
  }
  // (M7, with the world plan) every road is ROUTED on the ground: js/routes.js (grades by tier, switchbacks, passes,
  // bridges where cheaper than the way round, never over a summit or along a crest)
  const routed = !!gen.plan, tRoads = Date.now();
  let routeCells = 0;
  for (let [a, b, dist, tier] of links) {
    if (routed) {
      const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`; if (have.has(key)) continue;
      // a road whose climbs need cuttings or embankments over ~35 m is tried again one tier humbler (steeper allowed), else none
      let r = null;
      for (const t2 of [tier, ...(tier === 'highway' ? ['road', 'track'] : tier === 'road' ? ['track'] : tier === 'track' ? ['path'] : [])]) {
        r = routeRoad({ gen, R, riverNear, lakeNear: lakes.length ? lakeNear : null }, a, b, t2);
        if (r) routeCells += r.cells;
        if (r && Math.max(r.cut, r.fill) <= 35 && r.len <= dist * 2.4) { r.tier = t2; break; }
        const unreachable = !r; r = null;
        if (unreachable) break;                                         // (no way at all — water between: a steeper tier will not find one)
      }
      if (!r) continue;                                                 // (no way at any tier, or a long way round: no road)
      tier = r.tier;
      have.add(key);
      roads.push({ id: roads.length, a: a.id, b: b.id, pts: r.pts, y: r.y, cut: r.cut, fill: r.fill, width: WIDTH[tier], tier, switchbacks: r.switchbacks, bridges: r.bridges, len: Math.round(r.len) });
      continue;
    }
    {
      const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`; if (have.has(key)) continue;
      const m = Math.max(2, Math.round(dist / 400));
      const side = nrm(crs(nrm([b.dir[0] - a.dir[0], b.dir[1] - a.dir[1], b.dir[2] - a.dir[2]]), a.dir));
      const pts = []; let ok = true, prev = null;
      for (let s = 0; s <= m; s++) {
        const t = s / m;
        const base = nrm([a.dir[0] + (b.dir[0] - a.dir[0]) * t, a.dir[1] + (b.dir[1] - a.dir[1]) * t, a.dir[2] + (b.dir[2] - a.dir[2]) * t]);
        const off = nRoad(base[0] * R / 7000, base[1] * R / 7000, base[2] * R / 7000) * Math.min(2500, dist * 0.08) * 4 * t * (1 - t) / R;
        const p = nrm([base[0] + side[0] * off, base[1] + side[1] * off, base[2] + side[2] * off]);
        gen.heights(p[0], p[1], p[2], 200, h3);
        if (h3[0] < 2) { ok = false; break; }
        const lk = lakes.length ? lakeNear(p) : null; if (lk && lk.d < WIDTH[tier] + 60) { ok = false; break; }   // (round a lake, never through it)
        if (prev !== null && Math.abs(h3[0] - prev) / (dist / m) > 0.22) { ok = false; break; }
        prev = h3[0];
        pts.push(...p);
      }
      if (!ok) continue;
      have.add(key);
      roads.push({ id: roads.length, a: a.id, b: b.id, pts, width: WIDTH[tier], tier });
    }
  }
  const roadMs = Date.now() - tRoads;
  roads.forEach((r, ri) => { const np = r.pts.length / 3; for (let k = 0; k < np - 1; k++) add([r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], -(1 + ri * 65536 + k)); });
  // town ground: the height the town stands at (fine detail), off any river channel
  for (const t of towns) { gen.heights(t.dir[0], t.dir[1], t.dir[2], 4, h3); t.base = h3[0]; }

  const townBuckets = new Map();
  for (const t of towns) { const fu = cubeToFace(t.dir); for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { cubePoint(fu.f, fu.u + di * BS, fu.v + dj * BS, cp); const k = keyOf(cp); let L = townBuckets.get(k); if (!L) { L = []; townBuckets.set(k, L); } if (!L.includes(t.id)) L.push(t.id); } }

  function riverNear(q) {
    const L = buckets.get(keyOf(q)); if (!L) return null;
    let best = null;
    for (const it of L) {
      if (it < 0) continue;
      const r = rivers[Math.floor(it / 65536)], k = it % 65536;
      const [dd, t, p] = segNear(r.pts, k, q);
      if (!best || dd < best.d) best = { d: dd, width: r.width[k] + (r.width[k + 1] - r.width[k]) * t, surface: r.surface[k] + (r.surface[k + 1] - r.surface[k]) * t, depth: r.depth[k] + (r.depth[k + 1] - r.depth[k]) * t, t: p, river: r.id, k: k + t };
    }
    return best;
  }
  function roadNear(q) {
    const L = buckets.get(keyOf(q)); if (!L) return null;
    let best = null;
    for (const it of L) {
      if (it >= 0) continue;
      const v = -it - 1, r = roads[Math.floor(v / 65536)], k = v % 65536;
      const [dd, tt, p] = segNear(r.pts, k, q);
      if (!best || dd < best.d) best = { d: dd, width: r.width, road: r.id, t: p, y: r.y ? r.y[k] + (r.y[k + 1] - r.y[k]) * tt : null };
    }
    return best;
  }
  function townNear(q) {
    const L = townBuckets.get(keyOf(q)); if (!L) return null;
    let best = null;
    for (const id of L) { const t = towns[id]; const dd = Math.acos(Math.min(1, dot(q, t.dir))) * R; if (!best || dd < best.d) best = { town: t, d: dd }; }
    return best;
  }
  /** The lake whose shore is nearest (within LAKE.reach): signed metres to it (negative inside), its level and the carved depth there. */
  function lakeNear(q) {
    let best = null;
    for (const l of lakes) {
      const c = dot(q, l.dir); if (c < l.cosBox) continue;
      const { E, N, G, n: n1, sdf } = l.box;
      // the lake's grid is laid flat on the plane touching its lowest point (from the centre: q / (q·U))
      const x = (dot(q, E) / c) * R / G + LAKE.half, z = (dot(q, N) / c) * R / G + LAKE.half;
      const i = Math.floor(x), j = Math.floor(z);
      if (i < 0 || j < 0 || i >= n1 - 1 || j >= n1 - 1) continue;
      const fx = x - i, fz = z - j, o = j * n1 + i;
      const s = (sdf[o] * (1 - fx) + sdf[o + 1] * fx) * (1 - fz) + (sdf[o + n1] * (1 - fx) + sdf[o + n1 + 1] * fx) * fz;
      if (s > LAKE.reach + 40) continue;
      const d = s + l.wob(q);
      if (d > LAKE.reach || (best && d >= best.d)) continue;
      best = { lake: l, d, level: l.level, depth: d < 0 ? l.depth * smoothstep(0, LAKE.ramp, -d) : 0 };
    }
    return best;
  }
  const kinds = {}; for (const r of rivers) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
  const tiers = {}; for (const r of roads) tiers[r.tier] = (tiers[r.tier] || 0) + 1;
  const stats = { ms: Date.now() - t0, rivers: rivers.length, kinds, riverKm: Math.round(rivers.reduce((s, r) => s + r.pts.length / 3, 0) * STEP / 1000),
    lakes: lakes.length, lakeMs: tL1 - tL, clipMs: tL2 - tL1, lakeKm2: Math.round(lakes.reduce((s, l) => s + l.area, 0) / 1e6), towns: towns.length, roads: roads.length, tiers, buckets: buckets.size };
  stats.routeCells = routeCells; stats.roadMs = roadMs; stats.switchbacks = roads.reduce((a, r) => a + (r.switchbacks || 0), 0);
  const out = { rivers, lakes, towns, roads, riverNear, roadNear, townNear, lakeNear, stats, n };
  if (gen.plan) passLandmarks(gen, out);           // (M7) the waterfall and the gorge, from the rivers
  return out;
}
