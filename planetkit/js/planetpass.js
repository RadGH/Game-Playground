// Planet Kit — the planet pass (PLAN.md §2.3): once per seed, on a coarse grid over the whole sphere (~10 km cells),
// work out where the big rivers run (water flowing downhill to the sea), where towns stand and which roads join them.
// Pure and repeatable (no Math.sin / cos / random): the page, every worker and a server get the same rivers and towns.
// The generator then carves the river channels into the ground and tints rivers, roads and towns into the far ground
// colour; the near ground (js/near.js) draws water, roads and houses on exactly the same lines.
//
//   const pass = makePlanetPass(gen, { homeDir })     // homeDir: a town is placed near here (the launch site)
//   pass.rivers  [{ id, pts (unit dirs, flat array), width[], surface[] (water level, m above sea), acc, joins }]
//   pass.towns   [{ id, dir, preset, seed, radius, base (ground height), pop, river: bool, coast: bool, home? }]
//   pass.roads   [{ id, a, b (town ids), pts (unit dirs, flat array), width }]
//   pass.riverNear(dir) → null | { d (m), width, surface, depth, t: [x, y, z] (closest point, metres from the centre) }
//   pass.roadNear(dir)  → null | { d, width, road }
//   pass.townNear(dir)  → null | { town, d }
import { FACES, cubePoint, cubeToFace, faceDir } from './sphere.js';
import { makeNoise3, subSeed } from './noise.js';

const N_GRID = 96;                  // cells along a face for the drainage (≈ 9.8 km at the middle of a face)
const N_BUCKET = 1024;              // cells along a face for the near-feature lookup (≈ 1.2 km)
const RIVER_ACC = 26;               // cells draining into a cell before it is a river (≈ 2,500 km²)
const STEP = 300;                   // metres between river / road points after refining
export const PRESETS = { 'market-town': 110, 'farming-village': 100, 'frontier-outpost': 85, farmstead: 65 };

/** Heap of [key, value] by smallest key. */
function heap() {
  const k = [], v = [];
  return {
    get size() { return k.length; },
    push(key, val) { k.push(key); v.push(val); let i = k.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= k[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; } },
    pop() {
      const out = v[0], lk = k.pop(), lv = v.pop();
      if (k.length) { k[0] = lk; v[0] = lv; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < k.length && k[l] < k[m]) m = l; if (r < k.length && k[r] < k[m]) m = r; if (m === i) break; [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m; } }
      return out;
    },
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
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
  const isRiver = c => hb[c] > 0 && acc[c] >= RIVER_ACC;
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
        const ac = acc[P.cells[k]] + (acc[P.cells[k + 1]] - acc[P.cells[k]]) * t;
        acc1.push(ac); width.push(8 + 4 * Math.sqrt(ac)); cellAt.push(k);
      }
    }
    const last = dirOf(P.cells[P.cells.length - 1]);
    pts.push(...last); const al = acc[P.cells[P.cells.length - 1]]; acc1.push(al); width.push(8 + 4 * Math.sqrt(Math.max(al, acc1[acc1.length - 1] || 1))); cellAt.push(P.cells.length - 1);
    rivers.push({ id: P.id, pts, width, acc: acc[P.cells[P.cells.length - 2]] || 0, surface: null, join: P.join, cellAt, cells: P.cells });
  }
  // water level: the ground along the line (moderate detail) less a bank, never rising downstream, 0 at the sea
  const h3 = [0, 0, 0];
  for (const r of rivers) {
    const np = r.pts.length / 3, L = new Array(np);
    let lo = Infinity;
    for (let k = 0; k < np; k++) {
      gen.heights(r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2], 40, h3);
      lo = Math.min(lo, h3[0] - 1.2);
      L[k] = Math.max(0, lo);
    }
    r.surface = L;
  }
  // a tributary meets its river at the same level: lower the main river from the join on, if needed
  for (let pass = 0; pass < 3; pass++) for (const r of rivers) {
    if (!r.join) continue;
    const m = rivers.find(x => x.id === r.join.path); if (!m) continue;
    const endL = r.surface[r.surface.length - 1];
    // the main river's point at the joined cell
    const k0 = m.cellAt.indexOf(r.join.at);
    if (k0 < 0) continue;
    const startL = Math.min(m.surface[k0], endL);
    r.surface[r.surface.length - 1] = startL;
    for (let k = k0; k < m.surface.length; k++) { m.surface[k] = Math.min(m.surface[k], k === k0 ? startL : m.surface[k - 1]); }
  }
  for (const r of rivers) { r.depth = r.width.map(w => 1.4 + 0.035 * w); delete r.cellAt; }

  // ---- towns: flat land by a river or the coast, apart from each other
  const towns = [];
  const nearRiverCell = c => { for (let k = 0; k < 8; k++) if (owner[nb[c * 8 + k]] >= 0) return true; return owner[c] >= 0; };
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
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      cubePoint(fu.f, fu.u + di * BS, fu.v + dj * BS, cp);
      const k = keyOf(cp);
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
  // a town that could not be moved clear of every river is dropped
  for (let k = towns.length - 1; k >= 0; k--) { const t = towns[k], rv = riverNear(t.dir); if (rv && rv.d < t.radius + rv.width / 2 + 120 && !t.home) towns.splice(k, 1); }
  towns.forEach((t, k) => { t.id = k; t.seed = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0; });
  const towns0 = towns.slice();
  // ---- roads: each town to its two nearest (within 160 km) over land, gently bent
  const roads = [], have = new Set();
  const nRoad = makeNoise3(subSeed(seed, 'roads'));
  for (const a of towns0) {
    const near = towns0.filter(b => b !== a).map(b => [Math.acos(Math.min(1, dot(a.dir, b.dir))) * R, b]).filter(([dd]) => dd < 160000).sort((x, y) => x[0] - y[0]).slice(0, 2);
    for (const [dist, b] of near) {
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
        if (prev !== null && Math.abs(h3[0] - prev) / (dist / m) > 0.22) { ok = false; break; }
        prev = h3[0];
        pts.push(...p);
      }
      if (!ok) continue;
      have.add(key);
      roads.push({ id: roads.length, a: a.id, b: b.id, pts, width: a.preset === 'market-town' && b.preset === 'market-town' ? 7 : 5 });
    }
  }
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
      const [dd, , p] = segNear(r.pts, k, q);
      if (!best || dd < best.d) best = { d: dd, width: r.width, road: r.id, t: p };
    }
    return best;
  }
  function townNear(q) {
    const L = townBuckets.get(keyOf(q)); if (!L) return null;
    let best = null;
    for (const id of L) { const t = towns[id]; const dd = Math.acos(Math.min(1, dot(q, t.dir))) * R; if (!best || dd < best.d) best = { town: t, d: dd }; }
    return best;
  }
  const stats = { ms: Date.now() - t0, rivers: rivers.length, riverKm: Math.round(rivers.reduce((s, r) => s + r.pts.length / 3, 0) * STEP / 1000), towns: towns.length, roads: roads.length, buckets: buckets.size };
  return { rivers, towns, roads, riverNear, roadNear, townNear, stats, n };
}
