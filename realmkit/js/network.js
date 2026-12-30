// Realm Kit — roads, trails and towns (W3 + S3): the NETWORKS stage on the world heightfield (docs/realmkit-research.md
// §8, §10 step 4). Pure (Node, the workers): runs once inside generateRealm, after the water is carved and before
// anything is planted, and leaves plain data every part reads.
//
//   planNetworks(realm) → net        (generateRealm calls it; it also flattens the towns and road corridors into G)
//   net = {
//     towns:   [{ id, preset, x, z, yaw, level, R, B, gates: [{ x, z, ox, oz }], culture, pop, about }]
//     roads:   [{ id, tier: highway | road | track, width, pts: [x, z, y, flag, …] (flag 0 ground, 1 bridge deck, 2 ford) }]
//     trails:  [{ id, tier: trail | footpath, width, wear, pts: [x, z, y, flag, …] }]
//     bridges: [{ id, road, tier, kind, reasons, at, span, width (water), depth, spec (House Kit bridge description) }]
//     fords:   [{ id, road | trail, at, width, depth, surface }]
//     stats:   { towns, roadKm, trailKm, bridges, fords, maxGrade: { tier: grade }, maxCut, maxFill, ms }
//   }
//   createNetQuery(net, size) → q    the fast questions (heightAt, the cover, the trees and the ground detail ask them):
//     q.carve(h, x, z, lo)          the ground with the town plateaus, road corridors (flat across, embankments) and trails
//     q.at(x, z, out)               { road: distance to the nearest road's edge (m; < 0 on it), roadTier, trail (same),
//                                     town: 0..1 inside a town's plateau, deck: bridge deck height or NaN }
//     q.deckAt(x, z)                a bridge deck's walked height here, or null
//     q.segments()                  the drawn road + trail segments (the ground shader's per-pixel paint)
//
// How (owner 2026-12-10: "roads laid out similar to rivers, flowing terrain and choke points and besides water but only
// crossing with a bridge when necessary"; trails "between biomes that carve through brush and trees, cross water at low
// points … reach tiered mountains"; villages flattened; no rolling hills, steep cliffs kept):
//   1. a 64 m routing grid from the world grid: height, steepness, sea and lakes, every river rasterised with its width
//      and depth, distance to water;
//   2. settlements from the House Kit presets placed by fit (flat ground; a market town by a harbour or a big river, a
//      farming village near water on open land, a frontier outpost at a pass, farmsteads round the villages), only on
//      the land the roads can reach; each flattened into G (a smooth blend ring, never where a cliff would be cut);
//   3. roads: Galin-style cost A* (16 moves; grade cost past the class's limit, a hard limit beyond; rough side slopes;
//      sea and lakes closed; a river costs a crossing — a ford where shallow, a bridge by span; running along a river
//      costs; valleys beside water a little cheaper; an existing road cheap to share), hierarchical: highways between
//      market towns, roads between the other towns (a neighbourhood graph + whatever joins the rest), tracks from
//      farmsteads to the nearest road; then smoothed, the crossings found (Net Kit's chooseCrossing picks the kind) and
//      a profile under the class's grade (pinned to the bridge decks), cut into G as a flattened corridor with
//      embankments;
//   4. trails: Helbing's active walkers — trips between towns, passes, summits, scarp tops, lakes, falls, oases and
//      biome borders, in rounds, each step cheaper where earlier walkers wore the ground; the worn edges become
//      footpaths and trails (fords at low points, the road bridges shared).
import { loadJSON } from './provinces.js';
import { smooth, clamp, rng, subSeed } from './noise.js';
import { zoneAt } from './layout.js';
import { chooseCrossing } from '../../netkit/js/crossings.js';
import { BRIDGE_KINDS } from '../../housekit/js/bridge-data.js';

import { townKeep, keepDistance, CLEAR, FAR } from './towngrounds.js';
export const HK_PRESETS = await loadJSON(new URL('../../housekit/data/settlements.json', import.meta.url));

/** The road classes (widths in metres, grades as rise ÷ run). grade: the profile's limit; hard: no routing step past it. */
export const NET = {
  cell: 64,
  tiers: {
    highway: { width: 7, grade: 0.08, hard: 0.12, zig: 0.22, maxSlope: 0.55, rank: 5, netkit: 'highway', win: 8, bridge: 220, label: 'Highway' },
    road: { width: 5, grade: 0.12, hard: 0.18, zig: 0.38, maxSlope: 0.65, rank: 4, netkit: 'road', win: 6, bridge: 160, label: 'Road' },
    track: { width: 3.5, grade: 0.16, hard: 0.24, zig: 0.45, maxSlope: 0.75, rank: 3, netkit: 'track', win: 4, bridge: 160, label: 'Track' },
    // trails: no profile limit (they follow the ground, slightly flattened; switchbacks where the climb is steep); the
    // routing keeps them off cliffs (the fine ground's own steepness)
    trail: { width: 2.0, grade: 0.35, hard: 0.6, zig: 1.0, maxSlope: 1.1, rank: 2, netkit: 'path', win: 2, bridge: 12, label: 'Trail' },
    footpath: { width: 1.3, grade: 0.35, hard: 0.6, zig: 1.0, maxSlope: 1.1, rank: 1, netkit: 'path', win: 2, bridge: 12, label: 'Footpath' },
  },
  // zig: steeper routing steps than 'hard' are climbed by switchbacks (laid as zigzags into the line, js below)
  // the presets' footprint radius (m, middle to the far corner of the bounds) + the blend ring round the plateau
  blend: 80,
  step: 10,               // metres between profile points
  ford: { depth: 0.9, width: 40 },     // a road (track / trail) may wade water this shallow and narrow
};
export const TIER_ORDER = ['footpath', 'trail', 'track', 'road', 'highway'];
const TIER_OF_RANK = r => TIER_ORDER[r - 1];

// ---------------------------------------------------------------- the presets as sites
const PRESET_INFO = {};
for (const [id, P] of Object.entries(HK_PRESETS.presets)) {
  const [x0, z0, x1, z1] = P.bounds, R = Math.max(Math.hypot(x0, z0), Math.hypot(x1, z0), Math.hypot(x0, z1), Math.hypot(x1, z1));
  const gates = [];
  for (const r of (P.roads || []).filter(r => (r.opens ?? 1) <= 1)) for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {   // (H9: a growing town's gates are its first tier's road ends)
    let ox = 0, oz = 0;
    if (Math.abs(p[0] - x0) < 1) ox = -1; else if (Math.abs(p[0] - x1) < 1) ox = 1; else if (Math.abs(p[1] - z0) < 1) oz = -1; else if (Math.abs(p[1] - z1) < 1) oz = 1;
    if (ox || oz) gates.push({ lx: p[0], lz: p[1], ox, oz, main: r.tier === 'main' || gates.length < 2 });
  }
  PRESET_INFO[id] = { id, bounds: P.bounds, R: Math.round(R), culture: P.culture, label: P.label, gates };
}
export { PRESET_INFO };
const POP = { 'guild-town': 700, 'stockade-fort': 120, 'market-town': 900, 'farming-village': 260, 'hearth-village': 220, 'frontier-outpost': 80, farmstead: 9, 'frontier-town': 300, 'frontier-camp': 60 };
const ABOUT = { 'guild-town': 'a market town that grows', 'stockade-fort': 'a fort that grows', 'market-town': 'a market town', 'farming-village': 'a farming village', 'hearth-village': 'a village that grows', 'frontier-outpost': 'a frontier outpost', farmstead: 'a farmstead', 'frontier-town': 'a frontier town', 'frontier-camp': 'a frontier camp' };

/** A town's local point (the House Kit preset's frame, x east / z south before the turn) → world. */
export function townToWorld(t, lx, lz) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw); return [t.x + lx * c + lz * s, t.z - lx * s + lz * c]; }
/** World → the town's local frame. */
export function worldToTown(t, x, z) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw), dx = x - t.x, dz = z - t.z; return [dx * c - dz * s, dx * s + dz * c]; }

// ---------------------------------------------------------------- a small binary heap + A* on the routing grid
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]];
const MLEN = MOVES.map(([a, b]) => Math.hypot(a, b));
function makeSearch(n) {
  const NN = n * n, g = new Float64Array(NN), from = new Int32Array(NN), seen = new Uint32Array(NN), done = new Uint32Array(NN);
  let stamp = 0, hk = new Float64Array(1 << 16), hv = new Int32Array(1 << 16), hn = 0;
  const push = (k, v) => {
    if (hn >= hk.length) { const a = new Float64Array(hk.length * 2); a.set(hk); hk = a; const b = new Int32Array(hv.length * 2); b.set(hv); hv = b; }
    let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v;
  };
  const pop = () => {
    const v = hv[0], k = hk[--hn], vv = hv[hn]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = k; hv[i] = vv; return v;
  };
  /** starts: [node]; isGoal(node) → bool; cost(a, b, m) → metres-equivalent (Infinity: closed); h(node) → estimate. */
  return function search(starts, isGoal, cost, h, maxPop = 2e6) {
    stamp++; hn = 0;
    for (const s of starts) { g[s] = 0; from[s] = -1; seen[s] = stamp; push(h(s), s); }
    let pops = 0;
    while (hn) {
      const a = pop();
      if (done[a] === stamp) continue;
      done[a] = stamp;
      if (isGoal(a)) { const path = []; for (let k = a; k >= 0; k = from[k]) path.push(k); path.reverse(); return { path, cost: g[a], pops }; }
      if (++pops > maxPop) break;
      const ai = a % n, aj = (a - ai) / n;
      for (let m = 0; m < 16; m++) {
        const bi = ai + MOVES[m][0], bj = aj + MOVES[m][1];
        if (bi < 0 || bj < 0 || bi >= n || bj >= n) continue;
        const b = bj * n + bi; if (done[b] === stamp) continue;
        const c = cost(a, b, m); if (!(c < Infinity)) continue;
        const ng = g[a] + c;
        if (seen[b] === stamp && ng >= g[b]) continue;
        seen[b] = stamp; g[b] = ng; from[b] = a; push(ng + h(b), b);
      }
    }
    return null;
  };
}

// ---------------------------------------------------------------- polylines
function chaikin(P, rounds = 2) {
  let pts = P;
  for (let r = 0; r < rounds && pts.length > 2; r++) {
    const o = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    o.push(pts[pts.length - 1]);
    pts = o;
  }
  return pts;
}
function resample(P, step) {
  const out = [P[0]]; let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = step - acc;
    while (t <= L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += step; }
    acc = L - (t - step);
  }
  const e = P[P.length - 1], l = out[out.length - 1];
  if (Math.hypot(e[0] - l[0], e[1] - l[1]) > step * 0.35) out.push(e); else out[out.length - 1] = e;
  return out;
}
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;

// ================================================================= the plan
export function planNetworks(realm, { onStage = null } = {}) {
  const t0 = performance.now(), T = {};
  const mark = k => { T[k] = Math.round(performance.now() - t0 - Object.values(T).reduce((a, b) => a + b, 0)); onStage?.(k, T[k]); };
  const { shape, water, world } = realm, S = realm.size, seed = realm.seed;
  const { N, cell: GC, G, sea, lake } = world;
  const C = Math.max(NET.cell, S / 512), n = Math.round(S / C), NN = n * n, f = C / GC;
  const lakeWet = id => id >= 0 && !world.lakes[id]?.dry;
  const R = rng(subSeed(seed, 'networks'));
  const cx = k => ((k % n) + 0.5) * C, cz = k => (Math.floor(k / n) + 0.5) * C;
  const nodeOf = (x, z) => clamp(Math.floor(z / C), 0, n - 1) * n + clamp(Math.floor(x / C), 0, n - 1);

  // ------------------------------------------------ 1. the routing grid
  const H = new Float32Array(NN), slope = new Float32Array(NN), wet = new Uint8Array(NN);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let s = 0, cnt = 0, w = 0, sl = 0;
    const gi0 = Math.floor(i * f), gj0 = Math.floor(j * f), gi1 = Math.min(N, Math.floor((i + 1) * f)), gj1 = Math.min(N, Math.floor((j + 1) * f));
    for (let b = gj0; b < gj1; b++) for (let a = gi0; a < gi1; a++) {
      const q = b * N + a, h = G[q]; s += h; cnt++;
      if (sea[q] || lakeWet(lake[q])) w = 1;
      if (a + 1 < N) sl = Math.max(sl, Math.abs(G[q + 1] - h)); if (b + 1 < N) sl = Math.max(sl, Math.abs(G[q + N] - h));
    }
    H[k] = s / Math.max(1, cnt); slope[k] = sl / GC; wet[k] = w;
  }
  // rivers: every wet river point marks the nodes its water covers (width, depth, can it be waded)
  const rivW = new Float32Array(NN), rivD = new Float32Array(NN), rivS = new Float32Array(NN).fill(NaN), rivFord = new Uint8Array(NN).fill(1);
  for (const rv of water.rivers) {
    if (!rv.wet) continue;
    const canyon = rv.valley === 'canyon';
    for (let p = 0; p < rv.pts.length; p++) {
      const P = rv.pts[p], w = P.w * (rv.valley === 'braided' ? 1.6 : 1), half = w / 2 + C * 0.35;
      const i0 = Math.floor((P.x - half) / C), i1 = Math.floor((P.x + half) / C), j0 = Math.floor((P.z - half) / C), j1 = Math.floor((P.z + half) / C);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const k = j * n + i;
        if (Math.hypot((i + 0.5) * C - P.x, (j + 0.5) * C - P.z) > half + C * 0.36) continue;
        if (w > rivW[k]) { rivW[k] = w; rivS[k] = P.y; }
        rivD[k] = Math.max(rivD[k], P.d || 1);
        if (canyon || P.r || (P.d || 1) > NET.ford.depth || w > NET.ford.width) rivFord[k] = 0;
      }
    }
  }
  // distances (in nodes) to water, to big rivers and to the sea / lakes: breadth-first from each
  const bfs = (isSrc, max) => {
    const D = new Uint8Array(NN).fill(255), q = new Int32Array(NN); let qh = 0, qt = 0;
    for (let k = 0; k < NN; k++) if (isSrc(k)) { D[k] = 0; q[qt++] = k; }
    while (qh < qt) { const k = q[qh++], d = D[k]; if (d >= max) continue; const i = k % n, j = (k - i) / n;
      for (let m = 0; m < 8; m++) { const ii = i + MOVES[m][0], jj = j + MOVES[m][1]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const b = jj * n + ii; if (D[b] !== 255) continue; D[b] = d + 1; q[qt++] = b; } }
    return D;
  };
  const dRiver = bfs(k => rivW[k] > 0, 60), dBig = bfs(k => rivW[k] >= 25, 60), dStill = bfs(k => wet[k] === 1, 60);
  mark('net-grid');

  // ------------------------------------------------ the land the roads can reach (the biggest piece)
  // (by the track's limits and the same 16 moves the routing takes: whatever a track can reach)
  const roadT = NET.tiers.track;
  const passable = (a, b, m) => {
    if (wet[b] || slope[b] > roadT.maxSlope) return false;
    return Math.abs(H[b] - H[a]) / (MLEN[m] * C) <= roadT.zig;
  };
  const comp = new Int32Array(NN).fill(-1), compSize = [];
  { const q = new Int32Array(NN);
    for (let s0 = 0; s0 < NN; s0++) {
      if (comp[s0] >= 0 || wet[s0] || slope[s0] > roadT.maxSlope) continue;
      const id = compSize.length; let qh = 0, qt = 0; q[qt++] = s0; comp[s0] = id;
      while (qh < qt) { const a = q[qh++], ai = a % n, aj = (a - ai) / n;
        for (let m = 0; m < 16; m++) { const bi = ai + MOVES[m][0], bj = aj + MOVES[m][1]; if (bi < 0 || bj < 0 || bi >= n || bj >= n) continue; const b = bj * n + bi; if (comp[b] >= 0 || !passable(a, b, m)) continue; comp[b] = id; q[qt++] = b; } }
      compSize.push(qt);
    } }
  // every piece of 60 km²+ gets towns (a piece walled off by a range or tableland cliffs has its own roads; pieces are
  // joined wherever a road can be found between them)
  // H0: a brief with its own town counts (small realms) gives towns to pieces of a fifth of the realm or 60 km²
  const BR = realm.brief || {}, TB = BR.towns || null;
  const MINP = (TB ? Math.min(60e6, 0.2 * S * S) : 60e6) / (C * C), bigComp = compSize.map(s => s >= MINP);
  let landNodes = 0; compSize.forEach((s, i) => { if (bigComp[i]) landNodes += s; });
  const landKm2 = landNodes * C * C / 1e6;

  // ------------------------------------------------ 2. settlements
  const so = realm.newSurfaceOut();
  const passes = (realm.features || []).filter(f => f.kind === 'pass');
  const harbours = (realm.boatRoutes ? realm.boatRoutes().spots : []).filter(s => s.kind === 'harbour');
  const oases = water.oases || [];
  /** How well a preset's plateau fits at (x, z): flat inside, gentle in the blend ring, dry, clear of rivers and cliffs. */
  function siteFit(x, z, Rr, maxRange, loose = false) {
    const B = NET.blend, RB = Rr + B, ci = Math.floor(x / GC), cj = Math.floor(z / GC), rr = Math.ceil((RB + GC) / GC);
    let sum = 0, cnt = 0, mn = 1e9, mx = -1e9;
    for (let b = -rr; b <= rr; b += 1) for (let a = -rr; a <= rr; a += 1) {
      const i = ci + a, j = cj + b; if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) return null;
      const d = Math.hypot((i + 0.5) * GC - x, (j + 0.5) * GC - z); if (d > RB + GC) continue;
      const q = j * N + i; if (sea[q] || lake[q] >= 0) { why.water = (why.water || 0) + 1; return null; }
      if (d <= Rr + GC) { const h = G[q]; sum += h; cnt++; if (h < mn) mn = h; if (h > mx) mx = h; }
    }
    if (mx - mn > maxRange) { why.range = (why.range || 0) + 1; return null; }
    const level = sum / cnt;
    // the blend ring: off the plateau by at most half its own range at the edge, then 1 : 6 outward (no cliff cut, no
    // wall of fill), and no cliff inside it
    for (let b = -rr; b <= rr; b++) for (let a = -rr; a <= rr; a++) {
      const i = ci + a, j = cj + b, d = Math.hypot((i + 0.5) * GC - x, (j + 0.5) * GC - z); if (d > RB) continue;
      const q = j * N + i;
      if (Math.abs(G[q] - level) > 0.16 * Math.max(0, d - Rr) + 0.5 * maxRange) { why.ring = (why.ring || 0) + 1; return null; }
      if (!loose && (Math.abs(G[q + 1] - G[q]) > 0.45 * GC || Math.abs(G[q + N] - G[q]) > 0.45 * GC)) { why.cliff = (why.cliff || 0) + 1; return null; }
    }
    const nr = water.near(x, z);
    if (nr && nr.seg >= 0 && nr.d - nr.w < RB + (loose ? 0 : 25)) { why.river = (why.river || 0) + 1; return null; }
    if (nr && nr.oasis !== undefined && nr.oasis < RB + 60) { why.oasis = (why.oasis || 0) + 1; return null; }
    return { level, range: mx - mn };
  }
  const cand = [];
  const STEP = Math.max(1, Math.round(256 / C)), EDGE = TB ? Math.min(1400, 0.04 * S) : 1400;
  for (let j = 0; j < n; j += STEP) for (let i = 0; i < n; i += STEP) {
    const k = j * n + i, x = cx(k), z = cz(k);
    if (x < EDGE || z < EDGE || x > S - EDGE || z > S - EDGE || !(comp[k] >= 0 && bigComp[comp[k]]) || wet[k] || rivW[k] > 0) continue;
    let mn = 1e9, mx = -1e9;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const q = clamp(j + b, 0, n - 1) * n + clamp(i + a, 0, n - 1); mn = Math.min(mn, H[q]); mx = Math.max(mx, H[q]); }
    if (mx - mn > 40) continue;
    cand.push({ k, x, z, h: H[k] });
  }
  const towns = [], siteStats = {}, why = {}, GAP = BR.townGap ?? 3500;
  const tooClose = (x, z, kind) => towns.some(t => { const d = Math.hypot(t.x - x, t.z - z); return kind === 'farmstead' || t.preset === 'farmstead' ? d < (t.R + 600) : d < GAP; });
  const COUNTS = {
    'market-town': Math.max(1, Math.round(landKm2 / 240)),
    'frontier-outpost': Math.min(passes.length, Math.max(1, Math.round(landKm2 / 300))),
    'farming-village': Math.max(1, Math.round(landKm2 / 110)),
    farmstead: Math.max(2, Math.round(landKm2 / 45)),
  };
  // H0: brief.towns { kind | short name: count | { count, zone, near } } — the zone (js/layout.js zones) a kind must
  // stand in, the province it wants to be near
  const SHORT = { market: 'market-town', village: 'farming-village', outpost: 'frontier-outpost', farmstead: 'farmstead' };
  const SPEC = {};
  // C5 (Far Wilds): more slots of a kind, each with its own zone / preset / culture: a key 'kind#tag' (e.g.
  // 'frontier-outpost#salt') is placed like its kind after the four usual kinds, in the brief's order; a spec's
  // `culture` is the town's own House Kit culture (record `look`; js/townbuild.js plans it with it), `bare: true` lets a
  // desert / ash / salt zone's bare ground take a town (the usual kinds refuse ground more than 40 % bare)
  const EXTRA = [];
  if (TB) for (const [k0, v] of Object.entries(TB)) {
    const [base, tag] = k0.split('#'), k = SHORT[base] || base;
    if (!(k in COUNTS)) continue;
    const o = typeof v === 'number' ? { count: v } : { ...v };
    if (tag) { EXTRA.push({ key: k0, kind: k, count: Math.max(0, Math.round(o.count ?? 1)), spec: o }); continue; }
    COUNTS[k] = Math.max(0, Math.round(o.count ?? COUNTS[k])); SPEC[k] = o;
  }
  const L0 = realm.L;
  const provDist = (id, x, z) => { let b = Infinity; for (const sd of L0.seeds) if (sd.prov === id) b = Math.min(b, Math.hypot(sd.x - x, sd.z - z) - 0.5 * L0.step); return Math.max(0, b); };
  const MAXR = { 'market-town': 13, 'farming-village': 11, 'frontier-outpost': 16, farmstead: 8, 'frontier-town': 11 };
  const groundOf = (x, z) => { realm.surfaceAt(x, z, shape.macroAt(x, z), 0, so); const w = so.w; return { sand: w[3], bare: w[5] + w[6] + w[7], grass: w[0] + 0.6 * w[1] + 0.4 * w[4], biome: so.biome, trees: so.trees }; };
  const nearest = (arr, x, z) => arr.reduce((b, p) => Math.min(b, Math.hypot(p.x - x, p.z - z)), Infinity);
  function score(kind, c, spec = SPEC[kind]) {
    const k = c.k, dw = Math.min(dRiver[k], dStill[k]) * C, gr = groundOf(c.x, c.z);
    if (gr.bare > 0.4 && !spec?.bare) return -1e9;
    const hPen = c.h / 700;
    if (kind === 'market-town') {
      let s = (nearest(harbours, c.x, c.z) < 2500 ? 7 : 0) + (dBig[k] * C < 1600 ? 4 : 0) + (dStill[k] * C < 1500 ? 2 : 0) + (dw < 1000 ? 1.5 : 0);
      return s + gr.grass - 3 * gr.sand - hPen;
    }
    if (kind === 'farming-village') {
      const oa = nearest(oases, c.x, c.z);
      let s = (dw < 1300 ? 3 : dw < 2600 ? 1 : 0) + 2 * gr.grass - 4 * gr.sand * (oa < 1600 ? 0.2 : 1) + (oa < 1600 ? 3 : 0);
      return s - hPen;
    }
    if (kind === 'frontier-outpost' && (spec?.zone || spec?.near)) {
      const dp = nearest(passes, c.x, c.z), near = spec.near;
      return 4 + (dp < 3200 ? 2 - dp / 1600 : 0) - (near ? provDist(near, c.x, c.z) / 500 : 0) - gr.sand - hPen;
    }
    if (kind === 'frontier-outpost') {
      const dp = nearest(passes, c.x, c.z);
      return dp < 3200 ? 6 - dp / 700 - gr.sand : -1e9;
    }
    // farmstead: open farmland near a village or a town
    const dt = towns.filter(t => t.preset !== 'farmstead').reduce((b, t) => Math.min(b, Math.hypot(t.x - c.x, t.z - c.z)), Infinity);
    return (TB ? (dt > 0.3 * GAP && dt < 2.5 * GAP ? 2.5 : 0) : (dt > 1200 && dt < 5500 ? 2.5 : 0)) + 3 * gr.grass - 5 * gr.sand + (dw < 1500 ? 1 : 0) - hPen - (gr.trees > 50 ? 1 : 0);
  }
  // H0: the start town (brief.start { at: [x, z] (the middle), within: 300 m, preset, name }) first: every routing node
  // within reach, the flattest fit nearest the spot; the plateau's allowed unevenness grows until one fits
  if (BR.start) {
    const st0 = BR.start, kind = st0.preset || 'farming-village', P = PRESET_INFO[kind], at = st0.at || [S / 2, S / 2], within = st0.within ?? 300;
    const near = [];
    const r0 = Math.ceil(within / C) + 1, i0 = Math.floor(at[0] / C), j0 = Math.floor(at[1] / C);
    for (let b = -r0; b <= r0; b++) for (let a = -r0; a <= r0; a++) {
      const i = i0 + a, j = j0 + b; if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const k = j * n + i, x = cx(k), z = cz(k), d = Math.hypot(x - at[0], z - at[1]);
      if (d > within || wet[k] || rivW[k] > 0) continue;
      near.push({ k, x, z, d, h: H[k] });
    }
    const st = siteStats.start = { want: 1, cand: near.length, unfit: 0 };
    let done = null;
    for (const mult of [1, 1.5, 2, 3, 4.5]) {
      let best = null, bs = -1e9;
      for (const c of near) {
        const fit = siteFit(c.x, c.z, P.R, MAXR[kind] * mult); if (!fit) { st.unfit++; continue; }
        const gr = groundOf(c.x, c.z), sc = -fit.range / MAXR[kind] - c.d / within * 1.5 + gr.grass - 2 * gr.sand - (gr.bare > 0.4 ? 3 : 0) + 0.05 * R();
        if (sc > bs) { bs = sc; best = { c, fit }; }
      }
      if (best) { done = best; st.mult = mult; break; }
      st.why = { ...why };
    }
    // F1 (Far Wilds): `start.always` — a game whose start must be a town on every seed. When no candidate fits even at
    // 4.5 × the usual unevenness (a hilly middle), the least uneven dry spot is taken anyway (no range, ring or cliff
    // limit; still never in water) and flattened like any other town. Briefs without it never reach this.
    if (!done && st0.always) {
      let best = null, bs = Infinity;
      for (const c of near) {
        const fit = siteFit(c.x, c.z, P.R, Infinity, true); if (!fit) continue;
        const sc = fit.range + c.d / within * 8;
        if (sc < bs) { bs = sc; best = { c, fit }; }
      }
      if (best) { done = best; st.mult = 'always'; st.range = r1(best.fit.range); }
    }
    if (done) {
      const { c, fit } = done;
      towns.push({ id: 'town' + towns.length, preset: kind, x: r1(c.x), z: r1(c.z), yaw: 0, level: r2(fit.level), R: P.R, B: NET.blend, culture: P.culture, pop: POP[kind], node: c.k, about: 'the start town', start: true, ...(st0.name ? { name: String(st0.name) } : {}), ...(st0.tier ? { tier: st0.tier } : {}) });
    }
  }
  const SLOTS = [...['market-town', 'frontier-outpost', 'farming-village', 'farmstead'].map(kind => ({ key: kind, kind, count: COUNTS[kind], spec: SPEC[kind] })), ...EXTRA];
  for (const { key, kind, count, spec } of SLOTS) {
    // H10: a kind's spec may name another House Kit preset to stand in its slot (Farhaul: the outpost is the frontier camp)
    // and the tier it is planned at; the slot's kind stays on the record (t.kind) for names and labels
    const pid = spec?.preset && PRESET_INFO[spec.preset] ? spec.preset : kind, tier0 = spec?.tier ?? null;
    const P = PRESET_INFO[pid], zoneWant = spec?.zone;
    const scored = cand.filter(c => !zoneWant || zoneAt(L0, c.x, c.z)?.id === zoneWant).map(c => ({ c, s: score(kind, c, spec) + 0.3 * R() })).filter(o => o.s > -1e8).sort((a, b) => b.s - a.s);
    let placed = 0; const st = siteStats[key] = { want: count, cand: scored.length, close: 0, unfit: 0 };
    // (H0: a brief with its own counts lets a kind's plateau take rougher ground, step by step, before giving up)
    for (const mult of TB ? [1, 1.5, 2, 3] : [1]) for (const { c } of scored) {
      if (placed >= count) break;
      if (tooClose(c.x, c.z, kind)) { if (mult === 1) st.close++; continue; }
      const fit = siteFit(c.x, c.z, P.R, MAXR[kind] * mult);
      if (!fit) { if (mult === 1) st.unfit++; continue; }
      if (mult > 1) st.mult = mult;
      towns.push({ id: 'town' + towns.length, preset: pid, x: r1(c.x), z: r1(c.z), yaw: 0, level: r2(fit.level), R: P.R, B: NET.blend, culture: P.culture, pop: POP[pid] ?? POP[kind], node: c.k, about: ABOUT[pid] ?? ABOUT[kind], ...(pid !== kind ? { kind } : {}), ...(tier0 ? { tier: tier0 } : {}), ...(spec?.culture ? { culture: spec.culture, look: spec.culture } : {}), ...(key !== kind ? { slot: key } : {}) });
      placed++;
    }
  }
  mark('net-towns');

  // ------------------------------------------------ the main graph: a relative-neighbourhood graph of the towns + joins
  const hubs = towns.filter(t => t.preset !== 'farmstead');
  const links = [];
  for (let a = 0; a < hubs.length; a++) for (let b = a + 1; b < hubs.length; b++) {
    const A = hubs[a], B = hubs[b], d = Math.hypot(A.x - B.x, A.z - B.z);
    let ok = d < 16000;
    for (let c = 0; c < hubs.length && ok; c++) { if (c === a || c === b) continue; const Cc = hubs[c]; if (Math.max(Math.hypot(Cc.x - A.x, Cc.z - A.z), Math.hypot(Cc.x - B.x, Cc.z - B.z)) < d) ok = false; }
    if (ok) links.push({ a: A, b: B, d });
  }
  // the turn of each town: its main street toward its nearest neighbour (farmsteads: toward the nearest hub)
  for (const t of towns) {
    let best = null, bd = Infinity;
    for (const o of (t.preset === 'farmstead' ? hubs : hubs.filter(o => o !== t))) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d < bd) { bd = d; best = o; } }
    t.yaw = best ? r2(Math.atan2(-(best.z - t.z), best.x - t.x)) : 0;
    const P = PRESET_INFO[t.preset];
    t.gates = P.gates.map(g => { const [x, z] = townToWorld(t, g.lx, g.lz); const [ox0, oz0] = [g.ox * Math.cos(t.yaw) + g.oz * Math.sin(t.yaw), -g.ox * Math.sin(t.yaw) + g.oz * Math.cos(t.yaw)]; return { x: r1(x), z: r1(z), ox: r2(ox0), oz: r2(oz0) }; });
  }
  // the towns' ground closed to routing (a road comes in at a gate, never across the houses)
  const blocked = new Uint8Array(NN);
  for (const t of towns) {
    const [x0, z0, x1, z1] = PRESET_INFO[t.preset].bounds, r = Math.ceil((t.R + C) / C), ti = Math.floor(t.x / C), tj = Math.floor(t.z / C);
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const i = ti + a, j = tj + b; if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const [lx, lz] = worldToTown(t, (i + 0.5) * C, (j + 0.5) * C);
      if (lx > x0 - 14 && lx < x1 + 14 && lz > z0 - 14 && lz < z1 + 14) blocked[j * n + i] = 1;
    }
  }
  /** The routing node just outside a gate (and its connector line). */
  for (const t of towns) for (const g of t.gates) {
    let node = -1;
    for (let d = 30; d <= 200 && node < 0; d += 15) { const k = nodeOf(g.x + g.ox * d, g.z + g.oz * d); if (!blocked[k] && !wet[k] && rivW[k] === 0) node = k; }
    g.node = node;
  }

  // ------------------------------------------------ 3. roads
  const search = makeSearch(n);
  const roadRank = new Uint8Array(NN);                // the best road class through each node (0 none)
  const edgeTier = new Map();                         // node pair → rank
  const ekey = (a, b) => a < b ? a * NN + b : b * NN + a;
  const nearStill = k => dStill[k] <= 1;
  // cells the check on the drawn ground closed to walkers (a cliff band the routing grid could not see; trails below)
  const trailShut = new Uint8Array(NN);
  // the grid's steepness over each node and its neighbours (a trail's smoothed line wanders into the next block)
  const slopeD = new Float32Array(NN);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < n && jj < n) m = Math.max(m, slope[jj * n + ii]); } slopeD[j * n + i] = m; }
  function roadCost(tier) {
    const T2 = NET.tiers[tier], gm = T2.grade, hard = T2.hard, ms = T2.maxSlope, isTrail = T2.rank <= 2;
    return (a, b, m) => {
      if (wet[b] || blocked[b]) return Infinity;
      if (m >= 8) {                     // a knight's move: the two cells it passes between must be open too
        const ai = a % n, aj = (a - ai) / n, dx = MOVES[m][0], dz = MOVES[m][1];
        const m1 = (aj + Math.floor(dz / 2)) * n + ai + Math.floor(dx / 2), m2 = (aj + Math.ceil(dz / 2)) * n + ai + Math.ceil(dx / 2);
        if (wet[m1] || wet[m2] || blocked[m1] || blocked[m2]) return Infinity;
      }
      if (slope[b] > ms) return Infinity;
      // a trail never climbs a face: the grid's steepness here, and the cells the check on the drawn ground closed (below)
      if (isTrail && (slopeD[b] > 1.45 || trailShut[b])) return Infinity;
      const L = MLEN[m] * C, g = Math.abs(H[b] - H[a]) / L;
      let c;
      if (g > hard) {
        // switchbacks: the road zigzags across the slope at its own grade — the line grows by g ÷ grade, plus the
        // hairpins' price
        if (!(g <= T2.zig)) return Infinity;
        c = L * (g / gm) * 1.7 + L * 3 * (1 + Math.max(0, slope[b] - 0.25) * 4);
      } else
      // Galin: cheap while gentle, steeply dearer past ¾ of the class's grade (the profile then needs no deep cut)
        c = L * (1 + 1.2 * (g / gm) ** 2 + (g > 0.75 * gm ? 14 * ((g - 0.75 * gm) / gm) ** 2 : 0) + 2.5 * Math.max(0, slope[b] - 0.25));
      const onRoad = roadRank[a] && roadRank[b];
      if (rivW[b] > 0 && !onRoad) {
        if (rivW[a] > 0) c += L * 6;                                     // along a river: never
        else {
          const w = rivW[b], fordOk = rivFord[b] && (isTrail ? w <= 60 && rivD[b] <= 1.1 : T2.rank <= 3 ? true : tier === 'road' && w <= 25 && rivD[b] <= 0.6);
          if (fordOk) c += isTrail ? 40 + w : 120 + 3 * w;
          else if (w > T2.bridge) return Infinity;
          else c += isTrail ? 150 + 20 * w : 300 + 15 * w;
        }
      }
      if (!isTrail && dRiver[b] >= 1 && dRiver[b] <= 5 && rivW[b] === 0) c *= 0.86;     // beside water, in the valley
      if (nearStill(b)) c *= 1.5;
      if (roadRank[b]) c *= isTrail ? 0.55 : 0.45;
      if (isTrail && wear) c *= Math.max(0.3, 1 / (1 + 0.4 * wear[b]));
      return c;
    };
  }
  let wear = null;
  const hFor = (goal, k = 0.8) => { const gi = goal % n, gj = (goal - gi) / n; return a => { const ai = a % n, aj = (a - ai) / n; return Math.hypot(ai - gi, aj - gj) * C * k; }; };
  const addPath = (path, tier) => {
    const rk = NET.tiers[tier].rank;
    for (let i = 0; i < path.length; i++) { if (roadRank[path[i]] < rk) roadRank[path[i]] = rk; if (i) { const e = ekey(path[i - 1], path[i]); if ((edgeTier.get(e) || 0) < rk) edgeTier.set(e, rk); } }
  };
  const gateToward = (t, x, z) => { let best = null, bd = -2; for (const g of t.gates) { if (g.node < 0) continue; const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, d = (g.ox * dx + g.oz * dz) / l; if (d > bd) { bd = d; best = g; } } return best; };
  const connector = [];       // [gate, tier] — the short straight piece from a gate to its routing node
  const usedGate = new Set();
  const linkRoad = (A, B, tier) => {
    const ga = gateToward(A, B.x, B.z), gb = gateToward(B, A.x, A.z); if (!ga || !gb) return false;
    for (const t of [tier, tier === 'highway' ? 'road' : 'track']) {
      const r = search([ga.node], k => k === gb.node, roadCost(t), hFor(gb.node));
      if (r) { addPath(r.path, t); for (const g of [ga, gb]) { const key = g.node + ':' + g.x; if (!usedGate.has(key)) { usedGate.add(key); connector.push([g, t]); } } return true; }
    }
    return false;
  };
  links.sort((p, q) => p.d - q.d);
  const uf = new Map(hubs.map(t => [t.id, t.id]));
  const find = id => { while (uf.get(id) !== id) id = uf.get(id); return id; };
  for (const L2 of links) {
    const tier = L2.a.preset === 'market-town' && L2.b.preset === 'market-town' ? 'highway' : 'road';
    if (linkRoad(L2.a, L2.b, tier)) uf.set(find(L2.a.id), find(L2.b.id));
  }
  // join what is left apart: nearest pairs between the groups (on one piece of land a road is always found; across
  // pieces only where one can be)
  const tried = new Set();
  for (let guard = 0; guard < hubs.length * 3; guard++) {
    const groups = new Map(); for (const t of hubs) { const r = find(t.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
    if (groups.size <= 1) break;
    let best = null;
    const GL = [...groups.values()];
    for (let a = 0; a < GL.length; a++) for (let b = a + 1; b < GL.length; b++) for (const t of GL[a]) for (const o of GL[b]) {
      const key = t.id + '|' + o.id; if (tried.has(key)) continue;
      const d = Math.hypot(t.x - o.x, t.z - o.z) * (comp[t.node] === comp[o.node] ? 1 : 3); if (!best || d < best.d) best = { a: t, b: o, d, key };
    }
    if (!best) break;
    tried.add(best.key);
    if (linkRoad(best.a, best.b, 'road')) uf.set(find(best.b.id), find(best.a.id));
  }
  // a town left alone on its piece with no road to anyone is not kept (a piece of one town has nowhere to go)
  { const size = new Map(); for (const t of hubs) size.set(find(t.id), (size.get(find(t.id)) || 0) + 1);
    for (const t of [...hubs]) if (size.get(find(t.id)) === 1 && hubs.length > 1) { towns.splice(towns.indexOf(t), 1); hubs.splice(hubs.indexOf(t), 1); } }
  // farmsteads: a track to the nearest road (any node of it)
  for (const t of towns.filter(o => o.preset === 'farmstead')) {
    let ok = false;
    const gs = [...t.gates].filter(g => g.node >= 0).sort((p, q) => { const near = g => { const i = g.node % n, j = (g.node - i) / n; let b = 1e9; for (let r = 1; r < 40 && b === 1e9; r++) for (let d = -r; d <= r; d++) for (const [a2, b2] of [[i + d, j - r], [i + d, j + r], [i - r, j + d], [i + r, j + d]]) { if (a2 < 0 || b2 < 0 || a2 >= n || b2 >= n) continue; if (roadRank[b2 * n + a2] >= 3) b = Math.min(b, r); } return b; }; return near(p) - near(q); });
    for (const g of gs.slice(0, 1)) {
      const r = search([g.node], k => roadRank[k] >= 3 && k !== g.node, roadCost('track'), () => 0, 60000);
      if (r) { addPath(r.path, 'track'); connector.push([g, 'track']); ok = true; }
    }
    if (!ok) towns.splice(towns.indexOf(t), 1);
  }
  // brief.gateRoads (small realms): a gate no road was laid to gets a track out to the nearest road, so the town's
  // paved street never stops dead in the grass at its edge (Farhaul H0 look: "a paved square floating beside the Landing")
  if (BR.gateRoads) for (const t of towns) {
    if (t.preset === 'farmstead') continue;
    for (const g of t.gates) {
      if (g.node < 0 || usedGate.has(g.node + ':' + g.x)) continue;
      const r = search([g.node], k => roadRank[k] >= 3 && k !== g.node, roadCost('track'), () => 0, 40000);
      if (r) { addPath(r.path, 'track'); usedGate.add(g.node + ':' + g.x); connector.push([g, 'track']); }
    }
  }
  mark('net-roads');

  // ------------------------------------------------ chains: the road graph walked into polylines
  function chains(edges) {
    const adj = new Map();
    for (const [e, rk] of edges) { const a = Math.floor(e / NN), b = e % NN; for (const [p, q] of [[a, b], [b, a]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push([q, rk]); } }
    const ends = new Set(connector.map(([g]) => g.node));
    const junction = k => { const l = adj.get(k); return !l || l.length !== 2 || l[0][1] !== l[1][1] || ends.has(k); };
    const seenE = new Set(), out = [];
    const walk = (s, first) => {
      const nodes = [s]; let prev = s, cur = first[0]; const rk = first[1];
      seenE.add(ekey(s, cur));
      for (;;) {
        nodes.push(cur);
        if (junction(cur)) break;
        const nx = adj.get(cur).find(([q]) => q !== prev && !seenE.has(ekey(cur, q)));
        if (!nx) break;
        seenE.add(ekey(cur, nx[0])); prev = cur; cur = nx[0];
      }
      out.push({ nodes, rank: rk });
    };
    for (const [k, l] of adj) if (junction(k)) for (const e of l) if (!seenE.has(ekey(k, e[0]))) walk(k, e);
    for (const [k, l] of adj) for (const e of l) if (!seenE.has(ekey(k, e[0]))) walk(k, e);      // closed loops
    return out;
  }
  const roadChains = chains(edgeTier);

  // ------------------------------------------------ the towns flattened into G (a plateau at the site's mean height, a
  // smooth ring out to the ground; siteFit kept cliffs out of it), before the profiles read the ground
  const B = NET.blend;
  for (const t of towns) {
    const RB = t.R + B, ci = Math.floor(t.x / GC), cj = Math.floor(t.z / GC), rr = Math.ceil(RB / GC) + 1;
    for (let b = -rr; b <= rr; b++) for (let a = -rr; a <= rr; a++) {
      const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const d = Math.hypot((i + 0.5) * GC - t.x, (j + 0.5) * GC - t.z); if (d > RB) continue;
      const q = j * N + i, w = 1 - smooth(t.R, RB, d);
      G[q] += (t.level - G[q]) * w;
    }
  }
  // ------------------------------------------------ polylines, crossings, profiles
  const bridges = [], fords = [];
  const nearCopy = (x, z) => { const nr = water.near(x, z); return nr && nr.seg >= 0 ? { d: nr.d, w: nr.w, s: nr.s, depth: nr.depth, valley: nr.valley, wet: nr.wet } : null; };
  const stillLevel = (x, z) => {
    const i = Math.floor(x / GC), j = Math.floor(z / GC); let lv = -Infinity;
    for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const q = jj * N + ii; if (sea[q]) lv = Math.max(lv, 0); else if (lakeWet(lake[q])) lv = Math.max(lv, world.lakes[lake[q]].level); }
    return lv;
  };
  const nearestTown = (x, z) => towns.reduce((b, t) => (!b || Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z) ? t : b), null);
  let maxCut = 0, maxFill = 0, deepCut = 0, roadPts = 0; const worst = {};
  /** R7 (owner report 305: "These bridges are nonsensical. Bridges should attempt to align at 90 degrees to the water,
   *  and minimize distance"): the router's line crossed a river wherever its grid path met it, at whatever angle, and a
   *  low floodplain made the deck run on and on (spans 2-4 × the water's width, up to 295 m, a tenth of them under 60° to
   *  the flow). Now every crossing looks along the river (roads ±140 m, highways ±200, trails ±60) for the place to
   *  cross: SQUARE to the flow there (the deck runs straight across, with a straight lead onto it on each bank) and as
   *  SHORT as the banks allow (the same dry-bank rule the deck uses), the approach bending to meet it — the cheapest by
   *  span (a bridge metre costs 12 road metres, 6 on a trail) plus the road's extra length. The legs must stay dry,
   *  off closed ground (towns) and within the class's slope; otherwise the crossing stays where it was. */
  function squareCrossings(P, Tt, isTrail) {
    const step = NET.step;
    const wetNr = (x, z) => { const nr = water.near(x, z); return nr && nr.seg >= 0 && nr.wet && nr.d < (nr.valley === 1 ? nr.w * 2.6 : nr.w) + 0.5 ? nr : null; };
    const runs = [];
    for (let i = 0; i < P.length; i++) if (wetNr(P[i][0], P[i][1])) { const last = runs[runs.length - 1]; if (last && i - last.i1 <= 2) last.i1 = i; else runs.push({ i0: i, i1: i }); }
    if (!runs.length) return P;
    const R = isTrail ? 60 : Tt.rank >= 5 ? 200 : 140, back = Math.round((isTrail ? 40 : 90) / step), K = isTrail ? 6 : 12, lead = isTrail ? 4 : 12;
    const gAt = (x, z) => shape.heightAt(x, z, 8);
    const len = (U, V) => Math.hypot(V[0] - U[0], V[1] - U[1]);
    for (let r = runs.length - 1; r >= 0; r--) {
      const { i0, i1 } = runs[r];
      const ia = Math.max(0, i0 - back), ib = Math.min(P.length - 1, i1 + back), A = P[ia], B = P[ib];
      const mid = P[(i0 + i1) >> 1], nr0 = wetNr(mid[0], mid[1]); if (!nr0 || nr0.tx === undefined) continue;
      const s = nr0.s, reach = Math.max(R, nr0.w * 4);
      // the line as routed: its length A → B and its deck (the dry-bank rule build() uses)
      let a = i0 - 1, b = i1 + 1;
      while (a > 0 && i0 - a < 8 && gAt(P[a][0], P[a][1]) < s + 0.3) a--;
      while (b < P.length - 1 && b - i1 < 8 && gAt(P[b][0], P[b][1]) < s + 0.3) b++;
      a = Math.max(0, a); b = Math.min(P.length - 1, b);
      let path = 0, span0 = 0;
      for (let i = ia; i < ib; i++) { const l = len(P[i], P[i + 1]); path += l; if (i >= a && i < b) span0 += l; }
      let best = { cost: path + span0 * K, pts: null };
      const origG = Math.max(Math.abs(gAt(A[0], A[1]) - gAt(P[a][0], P[a][1])) / Math.max(1, len(A, P[a])), Math.abs(gAt(B[0], B[1]) - gAt(P[b][0], P[b][1])) / Math.max(1, len(B, P[b])));
      const legOk = (U, V) => {
        const L = len(U, V); if (L < 1) return true;
        for (let t = 0; t <= L; t += 5) { const x = U[0] + (V[0] - U[0]) * t / L, z = U[1] + (V[1] - U[1]) * t / L, k = nodeOf(x, z); if (wetNr(x, z) || blocked[k] || wet[k]) return false; }
        return Math.abs(gAt(V[0], V[1]) - gAt(U[0], U[1])) / L <= Math.max(Tt.hard, origG + 0.02);       // (no steeper than the class allows or the routed line already climbed)
      };
      const tryAt = (cx, cz, tx, tz, w, sv) => {
        const nx = -tz, nz = tx, sa = Math.sign((A[0] - cx) * nx + (A[1] - cz) * nz) || 1;
        if (Math.sign((B[0] - cx) * nx + (B[1] - cz) * nz) !== -sa) return;          // A and B on the two banks here
        const bank = sg => { for (let d = w * 0.6; d < w * 4 + 80; d += 2.5) { const x = cx + nx * d * sg, z = cz + nz * d * sg; if (!wetNr(x, z) && gAt(x, z) >= sv + 0.3) return d + 1; } return null; };
        const da = bank(sa); if (da === null) return; const db = bank(-sa); if (db === null) return;
        const span = da + db; if (span * K >= best.cost) return;
        const E1 = [cx + nx * da * sa, cz + nz * da * sa], E2 = [cx - nx * db * sa, cz - nz * db * sa];
        const E1o = [E1[0] + nx * lead * sa, E1[1] + nz * lead * sa], E2o = [E2[0] - nx * lead * sa, E2[1] - nz * lead * sa];
        const cost = len(A, E1o) + lead * 2 + span + len(E2o, B) + span * K;
        if (cost >= best.cost) return;
        if (!legOk(A, E1o) || !legOk(E2o, B) || !legOk(E1o, E1) || !legOk(E2, E2o)) return;
        best = { cost, pts: [A, E1o, E1, E2, E2o, B] };
      };
      tryAt(nr0.cx, nr0.cz, nr0.tx, nr0.tz, nr0.w, s);
      for (const dir of [1, -1]) {
        let cx = nr0.cx, cz = nr0.cz, tx = nr0.tx, tz = nr0.tz;
        for (let o = 15; o <= reach; o += 15) {
          const q = water.near(cx + tx * 15 * dir, cz + tz * 15 * dir); if (!q || q.seg < 0 || !q.wet || q.tx === undefined) break;
          cx = q.cx; cz = q.cz; tx = q.tx; tz = q.tz;
          tryAt(cx, cz, tx, tz, q.w, q.s);
        }
      }
      if (!best.pts) continue;
      // the banks are points of the line, so build() lays the deck from bank to bank exactly (not to the next 10 m point)
      const [, E1o, E1, E2, E2o] = best.pts, n = Math.max(1, Math.ceil(len(E1, E2) / step));
      const deck = []; for (let k = 1; k < n; k++) deck.push([E1[0] + (E2[0] - E1[0]) * k / n, E1[1] + (E2[1] - E1[1]) * k / n]);
      // (the bends where the legs leave the routed line are rounded too: two points further out are part of the curve)
      const ja = Math.max(0, ia - 2), jb = Math.min(P.length - 1, ib + 2);
      const seg = resample(chaikin([P[ja], A, E1o, E1], 2), step).concat(deck, resample(chaikin([E2, E2o, B, P[jb]], 2), step));
      P = P.slice(0, ja).concat(seg, P.slice(jb + 1));
    }
    return P;
  }
  /** A polyline of [x, z] → the road / trail record: crossings, profile, flags. */
  function build(id, tier, pl, kindOf) {
    const Tt = NET.tiers[tier], isTrail = Tt.rank <= 2, step = NET.step;
    let P = resample(pl, step);
    P = switchbacks(P, Tt);
    P = squareCrossings(P, Tt, isTrail);
    const M = P.length;
    const ys = new Float64Array(M), flag = new Uint8Array(M), pin = new Float64Array(M).fill(NaN), ground = new Float64Array(M);
    const wetAt = new Array(M);
    for (let i = 0; i < M; i++) {
      ground[i] = shape.heightAt(P[i][0], P[i][1], 8);
      const nr = nearCopy(P[i][0], P[i][1]);
      wetAt[i] = nr && nr.wet && nr.d < (nr.valley === 1 ? nr.w * 2.6 : nr.w) + 0.5 ? nr : null;
    }
    // crossings: runs of wet points (gaps of one dry point join)
    const runs = [];
    for (let i = 0; i < M; i++) if (wetAt[i]) { const last = runs[runs.length - 1]; if (last && i - last.i1 <= 2) last.i1 = i; else runs.push({ i0: i, i1: i }); }
    const recs = [];
    for (const rn of runs) {
      let width = 0, depth = 0, s = -Infinity;
      for (let i = rn.i0; i <= rn.i1; i++) if (wetAt[i]) { width = Math.max(width, wetAt[i].w * 2); depth = Math.max(depth, wetAt[i].depth); s = Math.max(s, wetAt[i].s); }
      // walk out to dry bank above the water on both sides
      let a = rn.i0 - 1, b = rn.i1 + 1;
      while (a > 0 && rn.i0 - a < 8 && ground[a] < s + 0.3) a--;
      while (b < M - 1 && b - rn.i1 < 8 && ground[b] < s + 0.3) b++;
      a = Math.max(0, a); b = Math.min(M - 1, b);
      const span = Math.max(width + 4, Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]));
      const fordOk = depth <= (isTrail ? 1.1 : NET.ford.depth) && width <= (isTrail ? 60 : tier === 'track' ? NET.ford.width : tier === 'road' ? 25 : 0) && (isTrail || tier !== 'road' || depth <= 0.6);
      const mid = P[(rn.i0 + rn.i1) >> 1];
      if (fordOk) {
        for (let i = rn.i0; i <= rn.i1; i++) flag[i] = 2;
        const fd = { id: 'ford' + fords.length, [isTrail ? 'trail' : 'road']: id, tier, at: [r1(mid[0]), r1(mid[1])], width: r1(width), depth: r2(depth), surface: r2(s) };
        fords.push(fd); recs.push(fd.id);
        continue;
      }
      const near = nearestTown(mid[0], mid[1]);
      const rise = Math.max(0, Math.min(ground[a], ground[b]) - s);
      const ch = chooseCrossing({ width, depth, tier: Tt.netkit, culture: near?.culture || 'market-town', rise, span });
      const K = BRIDGE_KINDS[ch.kind];
      let ya = ground[a], yb = ground[b];
      const wetKind = ch.kind === 'ford' || ch.kind === 'stepping';
      if (!wetKind) {
        const clear = { footbridge: 0.8, wood: 1.3, covered: 1.4, trestle: 1.3, stone: 1.7, humpback: 1.5, viaduct: 2.2, culvert: 1.3, 'flat-timber': 1.1, 'flat-stone': 1.5, 'long-trestle': 1.5, 'multi-arch': 2.65, 'wide-road': 2.3 }[ch.kind] ?? 1.5;
        const need = s + clear, m0 = (ya + yb) / 2;
        if (m0 < need) { ya += need - m0; yb += need - m0; }
        const L = Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]), gl = Math.max(Tt.grade, 0.06) * L, dy = yb - ya;
        if (Math.abs(dy) > gl) { if (dy > 0) ya = yb - gl; else yb = ya - gl; }
      }
      for (let i = a; i <= b; i++) { flag[i] = 1; pin[i] = ya + (yb - ya) * (i - a) / Math.max(1, b - a); }
      const width2 = ['stepping', 'footbridge'].includes(ch.kind) ? (K?.width ?? 1.5) : Math.max(K?.width ?? (ch.kind === 'stone' ? 4.2 : 3.2), Tt.width + 0.6);
      const spec = { a: [r2(P[a][0]), r2(P[a][1])], b: [r2(P[b][0]), r2(P[b][1])], ya: r2(ya), yb: r2(yb), kind: ch.kind, width: r2(width2), base: r2(s - depth - 0.25), water: r2(s), seed: (seed * 131 + bridges.length) >>> 0 };
      if (ch.kind === 'culvert') spec.hole = r2(Math.max(1.2, width + 0.4));
      const br = { id: 'bridge' + bridges.length, [isTrail ? 'trail' : 'road']: id, tier, kind: ch.kind, reasons: ch.reasons, at: [r1(mid[0]), r1(mid[1])], span: r1(span), width: r1(width), depth: r2(depth), surface: r2(s), culture: near?.culture || null, spec };
      bridges.push(br); recs.push(br.id);
    }
    // the profile: the ground smoothed along the way, kept off any still water's level, under the class's grade,
    // pinned to the bridge decks (relaxed toward the smoothed ground, then clamped both ways, several rounds)
    const win = Tt.win, sm = new Float64Array(M);
    for (let i = 0; i < M; i++) { let s = 0, w = 0; for (let k = -win; k <= win; k++) { const q = clamp(i + k, 0, M - 1), wt = 1 - Math.abs(k) / (win + 1); s += ground[q] * wt; w += wt; } sm[i] = s / w; }
    for (let i = 0; i < M; i++) {
      const lv = stillLevel(P[i][0], P[i][1]); if (lv > -Infinity) sm[i] = Math.max(sm[i], lv + 0.6);
      if (flag[i] === 0) { const nr = nearCopy(P[i][0], P[i][1]); if (nr && nr.wet && nr.d - nr.w < 40) sm[i] = Math.max(sm[i], nr.s + 0.35); }
      if (flag[i] === 2) sm[i] = ground[i];
    }
    // inside a town's plateau the road IS at its level (it meets the House Kit street at the gate)
    for (let i = 0; i < M; i++) if (flag[i] === 0) for (const t of towns) if (Math.hypot(P[i][0] - t.x, P[i][1] - t.z) < t.R + 6) pin[i] = t.level;
    if (isTrail) for (let i = 0; i < M; i++) ys[i] = Number.isNaN(pin[i]) ? sm[i] : pin[i];
    else {
      for (let i = 0; i < M; i++) ys[i] = Number.isNaN(pin[i]) ? sm[i] : pin[i];
      // (each pair by its own spacing: the last piece of a line is shorter than the step)
      const gd = new Float64Array(M); for (let i = 1; i < M; i++) gd[i] = Tt.grade * 0.995 * Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      for (let it = 0; it < 60; it++) {
        if (it) for (let i = 0; i < M; i++) if (Number.isNaN(pin[i])) ys[i] += 0.5 * (sm[i] - ys[i]);
        for (let i = 1; i < M; i++) if (Number.isNaN(pin[i])) ys[i] = clamp(ys[i], ys[i - 1] - gd[i], ys[i - 1] + gd[i]);
        for (let i = M - 2; i >= 0; i--) if (Number.isNaN(pin[i])) ys[i] = clamp(ys[i], ys[i + 1] - gd[i + 1], ys[i + 1] + gd[i + 1]);
      }
      // (where two pins are too far apart in height for the grade, the last pass leaves a steeper step: one even slope)
    }
    // a deep gully on the road's grade: a dry viaduct (or a timber trestle near a timber town) instead of an embankment
    // over ~10 m high (the ends where the fill comes back under ~4 m)
    if (!isTrail) for (let i = 0; i < M; i++) {
      if (flag[i] !== 0 || ys[i] - ground[i] < 10) continue;
      let a = i, b = i; while (a > 0 && flag[a - 1] === 0 && ys[a - 1] - ground[a - 1] > 4) a--; while (b < M - 1 && flag[b + 1] === 0 && ys[b + 1] - ground[b + 1] > 4) b++;
      a = Math.max(0, a - 1); b = Math.min(M - 1, b + 1);
      if (b - a < 2) continue;
      let lo = Infinity; for (let k = a; k <= b; k++) { lo = Math.min(lo, ground[k]); flag[k] = 1; }
      const mid = P[(a + b) >> 1], near = nearestTown(mid[0], mid[1]), timber = ['timber-village', 'forest-hold', 'fishing-hamlet'].includes(near?.culture);
      const span = Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]), hgt = Math.max(ys[a], ys[b]) - lo;
      const kind = timber && tier !== 'highway' && span <= 60 ? 'trestle' : 'viaduct', K = BRIDGE_KINDS[kind];
      const spec = { a: [r2(P[a][0]), r2(P[a][1])], b: [r2(P[b][0]), r2(P[b][1])], ya: r2(ys[a]), yb: r2(ys[b]), kind, width: r2(Math.max(K?.width ?? 4.2, Tt.width + 0.6)), base: r2(lo - 0.3), water: r2(lo - 0.3), seed: (seed * 131 + bridges.length) >>> 0 };
      const br = { id: 'bridge' + bridges.length, road: id, tier, kind, dry: true, reasons: [`A gully ${Math.round(hgt)} m deep on the road's grade: a ${kind === 'viaduct' ? 'stone viaduct' : 'timber trestle'} instead of a high embankment.`], at: [r1(mid[0]), r1(mid[1])], span: r1(span), width: 0, depth: 0, surface: r2(lo), culture: near?.culture || null, spec };
      bridges.push(br); recs.push(br.id);
      i = b;
    }
    if (!isTrail) for (let i = 0; i < M; i++) { roadPts++; if (flag[i] === 0 && ground[i] - ys[i] > 20) deepCut++; }      // (the share of road in cuttings over 20 m)
    for (let i = 0; i < M; i++) if (flag[i] === 0) { const dd = ys[i] - ground[i]; if (dd > maxFill) { maxFill = dd; worst.fill = [id, tier, i, M, r1(P[i][0]), r1(P[i][1])]; } if (-dd > maxCut) { maxCut = -dd; worst.cut = [id, tier, i, M, r1(P[i][0]), r1(P[i][1])]; } }
    const pts = [];
    for (let i = 0; i < M; i++) pts.push(r1(P[i][0]), r1(P[i][1]), r2(ys[i]), flag[i]);
    return { id, tier, width: Tt.width, pts, crossings: recs, ...kindOf };
  }
  /** Switchbacks (owner: "steep cliffs are good … route around or use switchbacks"): where the ground along the line
   *  climbs faster than the class's grade over ~80 m, that stretch is relaid as a zigzag across it — legs at most a
   *  little steeper than the grade, hairpins rounded — so the profile needs no deep cut. Legs keep off water. */
  function switchbacks(P0, Tt) {
    const trail = Tt.rank <= 2, M0 = P0.length, gr = P0.map(p => shape.heightAt(p[0], p[1], trail ? 4 : 16)), W = trail ? 3 : 8, gm = Tt.grade;
    const steep = new Uint8Array(M0);
    for (let i = 0; i + W < M0; i++) if (Math.abs(gr[i + W] - gr[i]) / (W * NET.step) > gm * 1.05) for (let k = i; k <= i + W; k++) steep[k] = 1;
    const out = []; let i = 0;
    while (i < M0) {
      if (!steep[i]) { out.push(P0[i]); i++; continue; }
      let j = i; while (j + 1 < M0 && steep[j + 1]) j++;
      // one climb (or descent) at a time: a stretch over a crest or through a hollow splits at its top / bottom
      { const dir = Math.sign(gr[Math.min(j, i + 3)] - gr[i]) || 1; let ext = i;
        for (let k = i + 1; k <= j; k++) { if ((gr[k] - gr[ext]) * dir > 0) ext = k; else if ((gr[ext] - gr[k]) * dir > 4) break; }
        if (ext > i + 2 && ext < j) j = ext; }
      const a = P0[i], b = P0[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), rise = Math.abs(gr[j] - gr[i]);
      const need = rise / (gm * 0.9);
      if (L < (trail ? 12 : 30) || need <= L * 1.1) { for (let k = i; k <= j; k++) out.push(P0[k]); i = j + 1; continue; }
      // legs at least ~32 m apart along the line (room for a hairpin), as wide as the climb needs (to 160 m each side)
      const gap = Tt.rank <= 2 ? 12 : 32, legs = Math.max(2, Math.floor(L / gap)), A = Math.min(Tt.rank <= 2 ? 90 : 160, Math.max(Tt.rank >= 5 ? 45 : Tt.rank <= 2 ? 10 : 30, 1.08 * Math.sqrt(Math.max(0, need * need - L * L)) / (2 * legs)));
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, vx = -uz, vz = ux;
      // the side that keeps the legs dry (try both, then a narrower zigzag)
      let zz = null;
      for (const amp of [A, -A, A * 0.6, -A * 0.6]) {
        const pts = [a];
        for (let k = 1; k < legs; k++) { const u = L * k / legs, o = (k % 2 ? 1 : -1) * amp; pts.push([a[0] + ux * u + vx * o, a[1] + uz * u + vz * o]); }
        pts.push(b);
        const dry = pts.every(p => { const k = nodeOf(p[0], p[1]); return !wet[k] && !blocked[k] && rivW[k] === 0 && p[0] > 0 && p[1] > 0 && p[0] < S && p[1] < S; });
        if (dry) { zz = pts; break; }
      }
      if (!zz) { for (let k = i; k <= j; k++) out.push(P0[k]); i = j + 1; continue; }
      // hairpins rounded at the corners only (Chaikin halves an alternating zigzag's width each pass)
      const round = [zz[0]];
      for (let k = 1; k < zz.length - 1; k++) { const c = zz[k], p0 = zz[k - 1], p1 = zz[k + 1]; round.push([c[0] + (p0[0] - c[0]) * 0.14, c[1] + (p0[1] - c[1]) * 0.14], [c[0] + (p0[0] - c[0]) * 0.03 + (p1[0] - c[0]) * 0.03, c[1] + (p0[1] - c[1]) * 0.03 + (p1[1] - c[1]) * 0.03], [c[0] + (p1[0] - c[0]) * 0.14, c[1] + (p1[1] - c[1]) * 0.14]); }
      round.push(zz[zz.length - 1]);
      out.push(...resample(round, NET.step).slice(0, -1));
      i = j;                          // (b itself goes in next)
    }
    return resample(out, NET.step);
  }
  const nodeXY = k => [cx(k), cz(k)];
  const roads = [];
  for (const ch of roadChains) {
    const tier = TIER_OF_RANK(ch.rank);
    roads.push(build('road' + roads.length, tier, chaikin(ch.nodes.map(nodeXY), 2)));
  }
  for (const [g, tier] of connector) {
    const town = towns.find(t => t.gates.includes(g)); if (!town) continue;
    const rk = roadRank[g.node] || NET.tiers[tier].rank, t2 = TIER_OF_RANK(Math.max(NET.tiers.track.rank, Math.min(rk, NET.tiers.highway.rank)));
    roads.push(build('road' + roads.length, t2, [[g.x, g.z], [g.x + g.ox * 12, g.z + g.oz * 12], nodeXY(g.node)], { town: town.id }));
  }
  mark('net-profiles');

  // ------------------------------------------------ 4. trails: active walkers between the places people go
  const pois = [];
  const dryNear = (x, z, r = 6) => { const k0 = nodeOf(x, z), i0 = k0 % n, j0 = (k0 - i0) / n; let best = -1, bd = Infinity;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const i = i0 + a, j = j0 + b; if (i < 0 || j < 0 || i >= n || j >= n) continue; const k = j * n + i; if (wet[k] || blocked[k] || rivW[k] > 0 || slope[k] > NET.tiers.trail.maxSlope || slopeD[k] > 1.45) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = k; } }
    return best; };
  const addPoi = (kind, x, z, w, r = 6) => { const k = dryNear(x, z, r); if (k >= 0 && comp[k] >= 0) pois.push({ kind, k, x: cx(k), z: cz(k), w }); };
  for (const t of towns) { const g = t.gates.find(q => q.node >= 0); if (g) pois.push({ kind: 'town', k: g.node, x: cx(g.node), z: cz(g.node), w: t.preset === 'farmstead' ? 1 : t.preset === 'market-town' ? 4 : 2.5 }); }
  for (const f of realm.features || []) {
    if (f.kind === 'pass') addPoi('pass', f.x, f.z, 3);
    else if (f.kind === 'summit') addPoi('summit', f.x, f.z, 1.5, 8);
    else if (f.kind === 'scarp' && f.toward) { const l = Math.hypot(...f.toward) || 1; addPoi('scarp', f.x + f.toward[0] / l * 350, f.z + f.toward[1] / l * 350, 1.5, 6); }
    else if (f.kind === 'waterfall' || f.kind === 'oasis') addPoi(f.kind, f.x, f.z, 1.5, 8);
    else if (f.kind === 'lake') addPoi('lake', f.x, f.z, 1.2, 14);
  }
  for (const pr of Object.values(realm.L.pairs || {})) {
    const A = realm.L.seeds[pr.a], B = realm.L.seeds[pr.b];
    if (!A?.inside || !B?.inside || A.sea || B.sea || A.prov === B.prov || pr.kind === 'cliff') continue;
    if (R() < 0.5) addPoi('border', (A.x + B.x) / 2, (A.z + B.z) / 2, 1, 4);
  }
  // the pieces of land a walker can cross (by the trail's own rules): trips
  // only within one piece, so no search is spent proving a trip impossible
  const tcomp = new Int32Array(NN).fill(-1);
  { const cost0 = roadCost('trail'), q = new Int32Array(NN); let id = 0;
    for (const P2 of pois) {
      if (tcomp[P2.k] >= 0) continue;
      let qh = 0, qt = 0; q[qt++] = P2.k; tcomp[P2.k] = id;
      while (qh < qt) { const a = q[qh++], ai = a % n, aj = (a - ai) / n;
        for (let m = 0; m < 16; m++) { const bi = ai + MOVES[m][0], bj = aj + MOVES[m][1]; if (bi < 0 || bj < 0 || bi >= n || bj >= n) continue; const b = bj * n + bi; if (tcomp[b] >= 0 || !(cost0(a, b, m) < Infinity)) continue; tcomp[b] = id; q[qt++] = b; } }
      id++;
    } }
  const trips = [];
  for (let a = 0; a < pois.length; a++) for (let b = a + 1; b < pois.length; b++) {
    const A = pois[a], B = pois[b], d = Math.hypot(A.x - B.x, A.z - B.z);
    if (d < 700 || d > 9000 || (A.kind === 'town' && B.kind === 'town') || tcomp[A.k] !== tcomp[B.k]) continue;
    trips.push({ a: A, b: B, wgt: A.w * B.w / (d / 1000) });
  }
  trips.sort((p, q) => q.wgt - p.wgt);
  const chosen = new Set();
  for (const P2 of pois) { const t = trips.filter(q => q.a === P2 || q.b === P2).sort((p, q) => q.wgt - p.wgt)[0]; if (t) chosen.add(t); }
  for (const t of trips) { if (chosen.size >= Math.max(40, Math.round(landKm2 / 14))) break; chosen.add(t); }
  const tripList = [...chosen];
  wear = new Float32Array(NN);
  const ROUNDS = 2;                   // (two rounds already merge the walkers onto shared trunks; a third cost ~0.5 s for little)
  let lastPaths = [];
  const walk = t => search([t.a.k], k => k === t.b.k, roadCost('trail'), hFor(t.b.k, 0.8), 40000);
  for (let round = 0; round < ROUNDS; round++) {
    lastPaths = [];
    for (const t of tripList) {
      const r = walk(t);
      lastPaths.push(r ? r.path : null);
      if (r) for (const k of r.path) wear[k] += 1;
    }
    if (round < ROUNDS - 1) for (let k = 0; k < NN; k++) wear[k] *= 0.6;
  }
  // the worn paths → trails; then a check on the drawn ground: where a trail would climb a face steeper than ~48° (a
  // cliff band the routing grid could not see), the nodes there are closed to walkers and the trips through them walked
  // again (up to three times) — the trail finds the way round the band
  let trails = [];
  const nB = bridges.length, nF = fords.length;
  for (let check = 0; check < 4; check++) {
    bridges.length = nB; fords.length = nF;
    const trailEdges = new Map();
    for (const path of lastPaths) if (path) for (let i = 1; i < path.length; i++) { const e = ekey(path[i - 1], path[i]); if (edgeTier.has(e)) continue; trailEdges.set(e, (trailEdges.get(e) || 0) + 1); }
    // worn by several walkers → a trail; once → a footpath
    const trailRank = new Map(); for (const [e, c] of trailEdges) trailRank.set(e, c >= 2 ? NET.tiers.trail.rank : NET.tiers.footpath.rank);
    trails = [];
    for (const ch of chains(trailRank)) {
      if (ch.nodes.length < 2) continue;
      const tier = TIER_OF_RANK(ch.rank);
      let wsum = 0; for (const k of ch.nodes) wsum += wear[k];
      trails.push(build('trail' + trails.length, tier, chaikin(ch.nodes.map(nodeXY), 2), { wear: r1(wsum / ch.nodes.length) }));
    }
    if (check === 3) break;
    const shut = new Set();
    for (const t of trails) for (let i = 4; i < t.pts.length; i += 4) {
      if (t.pts[i + 3] || t.pts[i - 1]) continue;
      const L = Math.hypot(t.pts[i] - t.pts[i - 4], t.pts[i + 1] - t.pts[i - 3]);
      if (L > 1 && Math.abs(t.pts[i + 2] - t.pts[i - 2]) / L > 1.1) { const k = nodeOf(t.pts[i], t.pts[i + 1]), ki = k % n, kj = (k - ki) / n; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = ki + a, jj = kj + b; if (ii >= 0 && jj >= 0 && ii < n && jj < n) shut.add(jj * n + ii); } }
    }
    if (!shut.size) break;
    for (const k of shut) trailShut[k] = 1;
    tripList.forEach((t, q) => { const path = lastPaths[q]; if (path && path.some(k => shut.has(k))) { const r = walk(t); lastPaths[q] = r ? r.path : null; } });
  }
  mark('net-trails');

  // ------------------------------------------------ the road corridors cut into G (the towns went in before the profiles)
  const corr = new Map();                // world cell → [weight, height]: the strongest road pull on each cell, applied once
  for (const rd of roads) {
    const hw = rd.width / 2, p = rd.pts;
    for (let i = 0; i + 4 < p.length; i += 4) {
      if (p[i + 3] === 1 || p[i + 7] === 1 || p[i + 3] === 2 || p[i + 7] === 2) continue;
      const ax = p[i], az = p[i + 1], ay = p[i + 2], bx = p[i + 4], bz = p[i + 5], by = p[i + 6];
      const reach = hw + 30, i0 = Math.floor((Math.min(ax, bx) - reach) / GC), i1 = Math.floor((Math.max(ax, bx) + reach) / GC), j0 = Math.floor((Math.min(az, bz) - reach) / GC), j1 = Math.floor((Math.max(az, bz) + reach) / GC);
      const dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        if (ii < 0 || j < 0 || ii >= N || j >= N) continue;
        const q = j * N + ii; if (sea[q] || lake[q] >= 0) continue;
        const x = (ii + 0.5) * GC, z = (j + 0.5) * GC;
        let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z), y = ay + (by - ay) * t;
        const sh = clamp(3 + 1.5 * Math.abs(G[q] - y), 4, 30), w = 1 - smooth(hw + GC * 0.5, hw + GC * 0.5 + sh, d);
        if (w <= 0) continue;
        const o = corr.get(q); if (!o || w > o[0]) corr.set(q, [w, y]);
      }
    }
  }
  for (const [q, [w, y]] of corr) {
    const ii = q % N, j = (q - ii) / N, x = (ii + 0.5) * GC, z = (j + 0.5) * GC;
    if (dRiver[nodeOf(x, z)] <= 1) { const nr = water.near(x, z); if (nr && nr.seg >= 0 && nr.wet && nr.d < nr.w + GC) continue; }   // the river's own banks stay
    G[q] += (y - G[q]) * w;
  }
  mark('net-carve');

  // ------------------------------------------------ the record
  const lenOf = r => { let L = 0; for (let i = 4; i < r.pts.length; i += 4) L += Math.hypot(r.pts[i] - r.pts[i - 4], r.pts[i + 1] - r.pts[i - 3]); return L; };
  const maxGrade = {};
  for (const r of [...roads, ...trails]) for (let i = 4; i < r.pts.length; i += 4) {
    if (r.pts[i + 3] || r.pts[i - 1]) continue;
    const L = Math.hypot(r.pts[i] - r.pts[i - 4], r.pts[i + 1] - r.pts[i - 3]); if (L < 1) continue;
    const g = Math.abs(r.pts[i + 2] - r.pts[i - 2]) / L; if (g > (maxGrade[r.tier] || 0)) maxGrade[r.tier] = r2(g * 1000) / 1000;
  }
  for (const t of towns) { delete t.node; for (const g of t.gates) delete g.node; }
  // brief.townClearing 'built': what each town keeps clear (js/towngrounds.js), part of the world's data
  if (BR.townClearing === 'built') for (const t of towns) t.keep = townKeep(t, seed, HK_PRESETS);
  const stats = {
    towns: towns.length, byPreset: Object.fromEntries(Object.keys(PRESET_INFO).map(k => [k, towns.filter(t => t.preset === k).length])),
    roads: roads.length, roadKm: r1(roads.reduce((a, r) => a + lenOf(r), 0) / 1000), trails: trails.length, trailKm: r1(trails.reduce((a, r) => a + lenOf(r), 0) / 1000),
    sites: siteStats, unfitWhy: why, bridges: bridges.length, fords: fords.length, maxGrade, maxCut: r1(maxCut), maxFill: r1(maxFill), deepCut: roadPts ? +(deepCut / roadPts).toFixed(4) : 0, worst, trips: tripList.length, pois: pois.length, ms: T,
  };
  return { version: 1, towns, roads, trails, bridges, fords, stats };
}

// ================================================================= the fast questions
const TIER_IDX = Object.fromEntries(TIER_ORDER.map((t, i) => [t, i]));
/** Shoulder (embankment) width for a height difference dh: 1 : 1.5 cut and fill, 3 m at least. */
const shoulder = dh => clamp(2.5 + 1.5 * Math.abs(dh), 3, 30);
export function createNetQuery(net, size) {
  const QC = 32, qn = Math.ceil(size / QC) + 1;
  // segments: ax az ay bx bz by hw tierIdx flag(0 ground, 1 bridge, 2 ford) trail(0/1)
  const SEGS = [];
  for (const [list, trail] of [[net.roads, 0], [net.trails, 1]]) for (const r of list) {
    const p = r.pts;
    for (let i = 0; i + 4 < p.length; i += 4) SEGS.push(p[i], p[i + 1], p[i + 2], p[i + 4], p[i + 5], p[i + 6], r.width / 2, TIER_IDX[r.tier], p[i + 3] === 1 && p[i + 7] === 1 ? 1 : (p[i + 3] === 2 || p[i + 7] === 2) ? 2 : (p[i + 3] === 1 || p[i + 7] === 1) ? 3 : 0, trail);
  }
  const SEG = Float32Array.from(SEGS), ns = SEG.length / 10;
  // cell → segments whose reach (half-width + the widest embankment) touches it, as offsets into one list
  const counts = new Uint32Array(qn * qn + 1);
  const cellsOf = (s, cb) => {
    const o = s * 10, reach = SEG[o + 6] + (SEG[o + 9] ? 4 : 32);
    const i0 = Math.max(0, Math.floor((Math.min(SEG[o], SEG[o + 3]) - reach) / QC)), i1 = Math.min(qn - 1, Math.floor((Math.max(SEG[o], SEG[o + 3]) + reach) / QC));
    const j0 = Math.max(0, Math.floor((Math.min(SEG[o + 1], SEG[o + 4]) - reach) / QC)), j1 = Math.min(qn - 1, Math.floor((Math.max(SEG[o + 1], SEG[o + 4]) + reach) / QC));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cb(j * qn + i);
  };
  for (let s = 0; s < ns; s++) cellsOf(s, c => counts[c + 1]++);
  for (let c = 0; c < qn * qn; c++) counts[c + 1] += counts[c];
  const list = new Uint32Array(counts[qn * qn]), fill = counts.slice(0, qn * qn);
  for (let s = 0; s < ns; s++) cellsOf(s, c => { list[fill[c]++] = s; });
  const towns = net.towns.map(t => ({ ...t, RB: t.R + t.B, c: Math.cos(t.yaw), s: Math.sin(t.yaw), dist: null }));
  const decks = net.bridges.map(b => { const s = b.spec, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1]; return { ax: s.a[0], az: s.a[1], dx, dz, L2: dx * dx + dz * dz, ya: s.ya, yb: s.yb, hw: s.width / 2, wet: b.kind === 'ford' || b.kind === 'stepping' }; });

  const best = { w: 0, y: 0 };
  /** The strongest road / trail pull at a point for ground height h (sets best.w, best.y). */
  function pull(x, z, h, lo) {
    best.w = 0;
    const i = Math.floor(x / QC), j = Math.floor(z / QC);
    if (i < 0 || j < 0 || i >= qn || j >= qn) return;
    const c = j * qn + i, e = counts[c + 1];
    for (let k = counts[c]; k < e; k++) {
      const o = list[k] * 10, fl = SEG[o + 8];
      if (fl === 1) continue;                                   // a bridge deck: the river under it stays the river
      const trail = SEG[o + 9];
      if (trail && lo > 8) continue;
      const ax = SEG[o], az = SEG[o + 1], dx = SEG[o + 3] - ax, dz = SEG[o + 4] - az, ll = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t - x, pz = az + dz * t - z, d = Math.sqrt(px * px + pz * pz), hw = SEG[o + 6];
      const y = SEG[o + 2] + (SEG[o + 5] - SEG[o + 2]) * t;
      let w;
      if (trail) w = 0.6 * (1 - smooth(hw, hw + 1.5, d));
      else { const sh = shoulder(h - y); if (d > hw + sh) continue; w = 1 - smooth(hw, hw + sh, d); }
      if (w > best.w) { best.w = w; best.y = y; }
    }
  }
  return {
    towns, ns,
    /** The ground with the towns' plateaus, the road corridors and (near) the trails. */
    carve(h, x, z, lo = 2) {
      for (const t of towns) {
        const dx = x - t.x, dz = z - t.z; if (dx > t.RB || dx < -t.RB || dz > t.RB || dz < -t.RB) continue;
        const d = Math.sqrt(dx * dx + dz * dz); if (d >= t.RB) continue;
        h += (t.level - h) * (1 - smooth(t.R, t.RB, d));
      }
      pull(x, z, h, lo);
      if (best.w > 0) h += (best.y - h) * best.w;
      return h;
    },
    /** What is here: distances to the nearest road's and trail's edge (m, < 0 on it), the town share (its whole circle),
     *  and what a town keeps clear: built 0..1 (= the town share unless brief.townClearing is 'built') and builtD, metres
     *  to the nearest built thing (1e9: no such map here). */
    at(x, z, out = { road: 1e9, roadTier: '', trail: 1e9, town: 0 }) {
      out.road = 1e9; out.trail = 1e9; out.town = 0; out.built = 0; out.builtD = 1e9; out.roadTier = '';
      const i = Math.floor(x / QC), j = Math.floor(z / QC);
      if (i >= 0 && j >= 0 && i < qn && j < qn) {
        const c = j * qn + i, e = counts[c + 1];
        for (let k = counts[c]; k < e; k++) {
          const o = list[k] * 10;
          const ax = SEG[o], az = SEG[o + 1], dx = SEG[o + 3] - ax, dz = SEG[o + 4] - az, ll = dx * dx + dz * dz || 1;
          let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(ax + dx * t - x, az + dz * t - z) - SEG[o + 6];
          if (SEG[o + 9]) { if (d < out.trail) out.trail = d; }
          else if (d < out.road) { out.road = d; out.roadTier = TIER_ORDER[SEG[o + 7]]; }
        }
      }
      for (const t of towns) {
        const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d >= t.RB) continue;
        const k = 1 - smooth(t.R - 10, t.R + 25, d);
        out.town = Math.max(out.town, k);
        if (!t.keep) { out.built = Math.max(out.built, k); continue; }
        const m = (t.dist ||= keepDistance(t.keep))(dx * t.c - dz * t.s, dx * t.s + dz * t.c);
        if (m < FAR) { out.builtD = Math.min(out.builtD, m); out.built = Math.max(out.built, 1 - smooth(CLEAR.grass[0], CLEAR.grass[1], m)); }
      }
      return out;
    },
    /** A bridge deck's walked height at a point (the deck line between its ends), or null. */
    deckAt(x, z) {
      for (const b of decks) {
        if (b.wet) continue;
        let t = ((x - b.ax) * b.dx + (z - b.az) * b.dz) / b.L2; if (t < 0 || t > 1) continue;
        const d = Math.hypot(b.ax + b.dx * t - x, b.az + b.dz * t - z); if (d > b.hw) continue;
        return b.ya + (b.yb - b.ya) * t;
      }
      return null;
    },
    /** The drawn segments (ground + fords; decks left out) for the per-pixel paint: Float32 [ax, az, bx, bz, hw, tier] each. */
    segments() {
      const out = [];
      for (let s = 0; s < ns; s++) { const o = s * 10; if (SEG[o + 8] === 1) continue; out.push(SEG[o], SEG[o + 1], SEG[o + 3], SEG[o + 4], SEG[o + 6], SEG[o + 7]); }
      return Float32Array.from(out);
    },
  };
}
