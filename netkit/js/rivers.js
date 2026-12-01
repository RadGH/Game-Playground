// Net Kit — rivers: where rain gathers on the ground, running only downhill, meandering where the land is flat, wider
// the further they run and the more streams join them; a bed + banks carve a terrain can apply; fords where shallow.
// Pure. The drainage is World Build's (worldbuild/js/water.js: priority flood, rain gathered, streams traced) on the
// terrain's coarse grid; the lines are then smoothed, meandered and measured here.
//
//   planRivers(T, { seed, count, tributaries, threshold }) → [river]
//     river = { id, name, kind: 'river' | 'stream' | 'moat' | 'channel', pts: [[x, z]…] (source → mouth), s: [m along],
//               surface: [y] (never rises downstream), width: [m], depth: [m], flow, mouth: 'edge' | 'river', joins }
//   riverAt(rivers, x, z)   → { river, i, t, d (from the centre line), half, surface, depth, width } of the nearest one, or null
//   carveRivers(T, rivers)  lowers the fine grid into each bed (and banks it up where the land beside is lower than the
//                            water), returns the water-surface grid (NaN = dry) for drawing water
//   fordable(river, i)      shallow and narrow enough to wade here

import { priorityFlood, accumulate, traceStreams } from '../../worldbuild/js/water.js';
import { makeNoise2D, smoothLine, simplify, evenPoints, segDist, rngFor, clamp, makeGrid } from '../../worldbuild/js/core.js';

const r2 = v => Math.round(v * 100) / 100;
export const RIVER = {
  bankDrop: 0.9,      // water surface this far under the ground it was traced on
  width: [1.4, 0.16, 34],    // width = a + b·sqrt(cells drained), at most c m
  depth: [0.3, 0.065, 2.6],  // depth = a + b·width, at most c m
  meander: 0.9,       // meander swing = this × width (× how flat the land is), at most 22 m
  wave: 11,           // one meander every wave × width metres (at least 60 m)
  bank: [5, 0.45],    // the bank slope runs a + b·width metres out from the water's edge
  freeboard: 0.4,     // banks stand at least this far over the water
  ford: { depth: 0.75, width: 12 },
};

/** The rivers of a terrain. */
export function planRivers(T, { seed = T.seed ?? 1, count = 2, tributaries = 3, threshold = null, names = null } = {}) {
  const M = T.coarse, { nx, nz } = M, N = nx * nz;
  const outlets = [];
  for (let i = 0; i < nx; i++) for (const k of [0, nz - 1]) outlets.push([k * nx + i, M.H[k * nx + i]]);
  for (let k = 1; k < nz - 1; k++) for (const i of [0, nx - 1]) outlets.push([k * nx + i, M.H[k * nx + i]]);
  const F = priorityFlood(M, outlets);
  const rn = makeNoise2D(seed + 5);
  const acc = accumulate(M, F, j => 1 + 0.4 * rn((j % nx) / 9, Math.floor(j / nx) / 9));
  // enough water to be a river: a share of the biggest catchment, so every map gets rivers of its own size
  let top = 0; for (let j = 0; j < N; j++) if (acc[j] > top) top = acc[j];
  const thr = threshold ?? Math.max(60, top * 0.035);
  const { streams } = traceStreams(M, F, acc, { threshold: thr, stop: () => false, maxStreams: 60, minCells: 18 });
  // the main stems (reach the edge) first, then their tributaries
  const mains = streams.filter(s => s.mouth !== 'river').slice(0, count);
  const kept = [...mains];
  const owner = new Int32Array(N).fill(-1);
  mains.forEach((s, i) => s.cells.forEach(c => { owner[c] = i; }));
  for (const s of streams) {
    if (kept.length >= mains.length + tributaries) break;
    if (s.mouth !== 'river' || kept.includes(s)) continue;
    const end = s.cells[s.cells.length - 1];
    if (owner[end] < 0 || s.cells.length < 30) continue;
    kept.push(s); const id = kept.length - 1; s.cells.forEach(c => { if (owner[c] < 0) owner[c] = id; });
  }
  const R = rngFor(seed, 'rivers');
  const rivers = [];
  kept.forEach((s, idx) => {
    const cx = j => M.minX + (j % nx) * M.cell, cz = j => M.minZ + Math.floor(j / nx) * M.cell;
    const raw = s.cells.map(j => [cx(j), cz(j)]);
    const lvl = s.cells.map(j => F.filled[j]), accs = s.cells.map(j => acc[j]);
    rivers.push(shapeRiver(T, { id: 'river' + (idx + 1), raw, lvl, accs, mouth: s.mouth === 'river' ? 'river' : 'edge', phase: R() * Math.PI * 2, kind: idx < mains.length ? 'river' : 'stream', name: names?.[idx] }));
  });
  // tributaries end ON their river's line, at or above its water there; then nothing rises downstream
  for (const r of rivers) if (r.mouth === 'river') {
    let best = null;
    for (const o of rivers) if (o !== r && o.kind === 'river') { const h = nearestOn(o, r.pts[r.pts.length - 1][0], r.pts[r.pts.length - 1][1]); if (!best || h.d < best.d) best = { ...h, o }; }
    if (!best) continue;
    r.joins = best.o.id;
    r.pts[r.pts.length - 1] = [r2(best.x), r2(best.z)];
    r.surface[r.surface.length - 1] = Math.max(r.surface[r.surface.length - 1], best.surface);
    for (let i = r.surface.length - 2; i >= 0; i--) r.surface[i] = Math.max(r.surface[i], r.surface[i + 1] + 0.002);
    // the main river is at least as wide below the join as the stream it took
    const w = r.width[r.width.length - 1];
    for (let i = best.i; i < best.o.width.length; i++) best.o.width[i] = r2(Math.max(best.o.width[i], Math.sqrt(best.o.width[i] ** 2 + w * w)));
    best.o.depth = best.o.width.map((ww, i) => Math.max(best.o.depth[i], depthOf(ww)));
    recount(r);
  }
  return rivers;
}

const widthOf = a => clamp(RIVER.width[0] + RIVER.width[1] * Math.sqrt(a), 1.2, RIVER.width[2]);
const depthOf = w => Math.min(RIVER.depth[2], RIVER.depth[0] + RIVER.depth[1] * w);

/** Smooth a D8 cell path into a river line: simplify, round, meander where flat, then carry levels and widths onto it. */
function shapeRiver(T, { id, raw, lvl, accs, mouth, phase, kind, name }) {
  // arc length along the raw cell path
  const rs = [0]; for (let i = 1; i < raw.length; i++) rs.push(rs[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = rs[rs.length - 1] || 1;
  const smooth = smoothLine(evenPoints(simplify(raw, 3), 24, 6), 4);
  const out = [], meta = [];
  let s0 = 0;
  for (let i = 0; i < smooth.length; i++) {
    const p = smooth[i], q = smooth[Math.min(smooth.length - 1, i + 1)], o = smooth[Math.max(0, i - 1)];
    const f = clamp(p.s / (smooth[smooth.length - 1].s || 1), 0, 1), k = f * (raw.length - 1), k0 = Math.floor(k), k1 = Math.min(raw.length - 1, k0 + 1), t = k - k0;
    const a = accs[k0] * (1 - t) + accs[k1] * t, w = widthOf(a);
    // flat land meanders; a steep valley runs straight
    const drop = Math.abs(lvl[Math.max(0, k0 - 3)] - lvl[Math.min(raw.length - 1, k0 + 3)]) / (6 * T.coarse.cell);
    const flat = clamp(1 - drop / 0.03, 0, 1), amp = Math.min(22, RIVER.meander * w * flat) * smoothEnds(f);
    const lam = Math.max(60, RIVER.wave * w), tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
    const off = amp * Math.sin(phase + 2 * Math.PI * p.s / lam);
    out.push([r2(p.x - tz / tl * off), r2(p.z + tx / tl * off)]);
    meta.push({ lvl: lvl[k0] * (1 - t) + lvl[k1] * t, w });
  }
  const r = { id, name: name || null, kind, pts: out, surface: [], width: [], depth: [], s: [], mouth, joins: null, flow: r2(accs[accs.length - 1] * T.coarse.cell * T.coarse.cell) };
  // water surface: under the ground the drainage ran on, never rising downstream; widths never shrink downstream
  let surf = Infinity, wmax = 0;
  for (let i = 0; i < out.length; i++) {
    surf = Math.min(surf - (i ? 0.002 : 0), meta[i].lvl - RIVER.bankDrop);
    wmax = Math.max(wmax, meta[i].w);
    r.surface.push(r2(surf)); r.width.push(r2(wmax)); r.depth.push(r2(depthOf(wmax)));
  }
  // round the surface DOWN to 2 cm steps keeps it monotone (r2 could round a later value up)
  for (let i = 1; i < r.surface.length; i++) if (r.surface[i] > r.surface[i - 1]) r.surface[i] = r.surface[i - 1];
  recount(r);
  return r;
}
const smoothEnds = f => clamp(f / 0.08, 0, 1) * clamp((1 - f) / 0.04, 0, 1);
function recount(r) { r.s = [0]; for (let i = 1; i < r.pts.length; i++) r.s.push(r2(r.s[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]))); r.length = r.s[r.s.length - 1]; }

/** The nearest point of one river's centre line to (x, z), with its water there. */
export function nearestOn(r, x, z) {
  let best = null;
  const loop = r.closed ? r.pts.length : r.pts.length - 1;
  for (let i = 0; i < loop; i++) {
    const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], { d, t } = segDist(x, z, a[0], a[1], b[0], b[1]);
    if (!best || d < best.d) best = { d, i, t, x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t };
  }
  const j = Math.min(r.pts.length - 1, best.i + 1) % r.pts.length, lerp = (A) => A[best.i] + ((A[j] ?? A[best.i]) - A[best.i]) * best.t;
  return { ...best, surface: lerp(r.surface), width: lerp(r.width), depth: lerp(r.depth), half: lerp(r.width) / 2 };
}

/** The river (or moat) nearest (x, z) and how far from its centre line: null when none is within `reach` m of its edge. */
export function riverAt(rivers, x, z, reach = 0) {
  let best = null;
  for (const r of rivers) {
    if (r.box && (x < r.box[0] - reach - 40 || x > r.box[2] + reach + 40 || z < r.box[1] - reach - 40 || z > r.box[3] + reach + 40)) continue;
    const h = nearestOn(r, x, z);
    if (h.d - h.half > reach) continue;
    if (!best || h.d - h.half < best.d - best.half) best = { ...h, river: r };
  }
  return best;
}
/** Bounding boxes speed riverAt up (call after the lines are final). */
export function boxRivers(rivers) { for (const r of rivers) { const xs = r.pts.map(p => p[0]), zs = r.pts.map(p => p[1]); r.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; } return rivers; }

const SHORE = 0.14;
export const bankOf = w => RIVER.bank[0] + RIVER.bank[1] * w;
export function fordable(r, i) { return r.depth[i] <= RIVER.ford.depth && r.width[i] <= RIVER.ford.width; }

/**
 * Carve every river into the fine grid: the bed (deepest in the middle, still under water at the edge), then a bank
 * that rises from the water's edge to the land; where the land beside is lower than the water it is banked up to
 * `freeboard` over it (the water never spills). Returns the water grid: surface height where there is water, else NaN.
 */
export function carveRivers(T, rivers) {
  const g = T.fine, W = makeGrid(g, Float32Array); W.data.fill(NaN);
  const best = new Float32Array(g.nx * g.nz).fill(Infinity), target = new Float32Array(g.nx * g.nz);
  const orig = Float32Array.from(g.data);
  for (const r of rivers) {
    const loop = r.closed ? r.pts.length : r.pts.length - 1;
    for (let i = 0; i < loop; i++) {
      const j2 = (i + 1) % r.pts.length, a = r.pts[i], b = r.pts[j2];
      const wmax = Math.max(r.width[i], r.width[j2]), reach = wmax / 2 + bankOf(wmax);
      const x0 = Math.min(a[0], b[0]) - reach, x1 = Math.max(a[0], b[0]) + reach, z0 = Math.min(a[1], b[1]) - reach, z1 = Math.max(a[1], b[1]) + reach;
      const i0 = Math.max(0, Math.floor((x0 - g.minX) / g.cell)), i1 = Math.min(g.nx - 1, Math.ceil((x1 - g.minX) / g.cell));
      const k0 = Math.max(0, Math.floor((z0 - g.minZ) / g.cell)), k1 = Math.min(g.nz - 1, Math.ceil((z1 - g.minZ) / g.cell));
      for (let k = k0; k <= k1; k++) for (let ii = i0; ii <= i1; ii++) {
        const x = g.minX + ii * g.cell, z = g.minZ + k * g.cell, { d, t } = segDist(x, z, a[0], a[1], b[0], b[1]);
        const w = r.width[i] + (r.width[j2] - r.width[i]) * t, half = w / 2, bank = bankOf(w);
        const rel = d / (half + bank);
        const j = k * g.nx + ii;
        if (rel > 1 || rel >= best[j]) continue;
        best[j] = rel;
        const surf = r.surface[i] + (r.surface[j2] - r.surface[i]) * t, dep = r.depth[i] + (r.depth[j2] - r.depth[i]) * t;
        if (d <= half) {
          const q = d / half;
          target[j] = surf - dep * (1 - 0.72 * q * q);
          W.data[j] = surf;
        } else {
          // the shore: from the bed's edge up to just over the water within the first SHORE of the bank, then on up to
          // the land (banked up to the freeboard where the land is lower) — dry bank never lies under the water's level
          const q = (d - half) / bank, land = Math.max(orig[j], surf + RIVER.freeboard), edge = surf - dep * 0.28;
          if (q <= SHORE) { target[j] = edge + (surf + 0.05 - edge) * (q / SHORE); W.data[j] = surf; }   // (the water reaches up the shore: no dry seam)
          else { const u = (q - SHORE) / (1 - SHORE), sm = u * u * (3 - 2 * u); target[j] = (surf + 0.05) * (1 - sm) + land * sm; }
        }
      }
    }
  }
  for (let j = 0; j < g.data.length; j++) if (best[j] <= 1) g.data[j] = target[j];

  return W;
}
