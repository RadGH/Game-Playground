// Planet Kit — bridges where the planet pass's roads cross its rivers (PLAN.md §2.3 "Rivers and roads": a planet pass,
// then the Net Kit per region with the pass's rivers and roads pinned). The Net Kit picks each bridge (its chooser +
// the House Kit's bridge kinds) on the planet's own ground; the House Kit draws it in a flat frame laid at the crossing.
//
// The pure half (no three.js: node, a worker or the page):
//   planCrossings(gen) → [crossing]   every place a pass road meets a pass river:
//     { id, dir (unit), road, roadK, roadWidth, tier, river, riverK, width, depth, surface (m above sea), angle (deg,
//       90 = square across), roadDir / riverDir (unit tangents at dir; riverDir points downstream) }
//   planCrossingRegion(gen, crossing, { size, cell, spacing, S }) → plain data (see the end of the function; road.pts =
//     [[x, y (the road's top), z, drawn ground y | null]…] round the deck, road.deck = [i0, i1] its ends, road.deckSeg):
//     a ~640 m square frame at the crossing, its ground sampled from the frame's drawn ground (Net Kit terrainFrom),
//     the pass rivers through it and the pass road through it pinned (road ends = ways out at the square's edge), Net
//     Kit planNetwork({ pinned }); returns the bridge (kind, why, House Kit spec, the walked deck line), the graded road
//     near it (ramps where the deck stands above the bank) and timings. ~0.5–0.7 s, so the page runs it in a worker.
//
// The drawing half:
//   const crossings = createCrossings({ THREE, scene, gen, quality, finestSpacing, houseKit })
//     houseKit: optional promise of a House Kit (towns.ready) so the one kit is shared; else it makes its own
//   await crossings.warm(renderer, camera, scene)      every shader the bridges will show, before they show (rule 29)
//   crossings.update(cam, sunDir, now)                 camera planet-centred; plans + builds the bridges within reach
//   crossings.near(dir) → true where a built bridge's deck covers the road (lines.js stops its own ribbon there)
//   crossings.roadLevel(dir) → null | the road's height (m above sea) on a bridge's graded approach ramp
//   crossings.version   bumps whenever a bridge shows or goes (lines.js rebuilds its ribbons then)
//   crossings.stats     { crossings, planned, built, visible, planMs, buildMs }
import { makeFrame } from './frame.js';
import { worldQuery } from './data.js';
import { planNetwork, NET } from '../../netkit/js/network.js';
import { terrainFrom } from '../../netkit/js/terrain.js';
import { drawnWidth } from './planetpass.js';

const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined' && typeof self === 'undefined';
async function loadJSON(rel) {
  const url = new URL(rel, import.meta.url);
  if (IS_NODE) return JSON.parse((await import('node:fs')).readFileSync(url, 'utf8'));
  const r = await fetch(url); if (!r.ok) throw new Error(`planetkit crossings: could not load ${url} (${r.status})`);
  return r.json();
}
const HK_STYLES = await loadJSON('../../housekit/data/styles.json');
const HK_PRESETS = await loadJSON('../../housekit/data/settlements.json');

export const CROSSING = {
  size: 640,          // the region square (m): wide enough for the widest pass river, its banks and the ramps
  cell: 4,            // its ground grid (m): rivers are 28 m+ wide, banks are smooth (the generator's carve)
  small: { under: 20, size: 320, cell: 2 },   // a brook or stream under 20 m: half the square, a 2 m grid (its banks are a few metres)
  reach: { low: 1500, medium: 2000, high: 2200 },   // bridges are built within this of the camera
  ahead: 600,         // ... and planned this much earlier
  fadeS: 0.6,         // seconds a bridge takes to fade in (dithered)
  maxSide: 400,       // the Net Kit looks this far along the road for the far bank (pass rivers are wide; roads meet some at a slant)
  drawnMargin: 3,     // (the most) lines.js draws a river's water wider than the pass width (drawnWidth): bridges span THAT water
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at3 = (pts, k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];
const lerp3 = (a, b, t) => nrm([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
const r2 = v => Math.round(v * 100) / 100;
const segDist2 = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return { d: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t }; };

/** Every place a pass road meets a pass river. Pure; same pass → the same list. */
export function planCrossings(gen, { pass = gen.features } = {}) {
  if (!pass) return [];
  const R = gen.R, byId = new Map(pass.rivers.map(r => [r.id, r])), out = [];
  for (const rd of pass.roads) {
    const np = rd.pts.length / 3;
    for (let k = 0; k < np - 1; k++) {
      const a = at3(rd.pts, k), b = at3(rd.pts, k + 1), L = Math.acos(Math.min(1, dot(a, b))) * R, m = Math.max(1, Math.ceil(L / 60));
      const cand = new Set();
      for (let s = 0; s <= m; s++) {
        const rv = pass.riverNear(lerp3(a, b, s / m));
        if (rv && rv.d < rv.width / 2 + 400) for (let j = Math.floor(rv.k) - 1; j <= Math.floor(rv.k) + 1; j++) cand.add(rv.river * 65536 + j);
      }
      if (!cand.size) continue;
      // the tangent plane at a (metres): both segments are a few hundred metres, flat enough to meet in
      let E = crs([0, 1, 0], a); if (dot(E, E) < 1e-12) E = [1, 0, 0]; E = nrm(E); const N = crs(a, E);
      const P = p => { const s = 1 / dot(p, a), v = [p[0] * s - a[0], p[1] * s - a[1], p[2] * s - a[2]]; return [dot(v, E) * R, dot(v, N) * R]; };
      const A = P(a), B = P(b);
      for (const key of [...cand].sort((x, y) => x - y)) {
        const r = byId.get(Math.floor(key / 65536)), j = key % 65536;
        if (!r || j < 0 || j >= r.pts.length / 3 - 1) continue;
        const ra = at3(r.pts, j), rb = at3(r.pts, j + 1), C = P(ra), D = P(rb);
        const ex = B[0] - A[0], ez = B[1] - A[1], fx = D[0] - C[0], fz = D[1] - C[1], den = ex * fz - ez * fx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((C[0] - A[0]) * fz - (C[1] - A[1]) * fx) / den, u = ((C[0] - A[0]) * ez - (C[1] - A[1]) * ex) / den;
        if (t < 0 || t > 1 || u < 0 || u >= 1) continue;
        const dir = lerp3(a, b, t), lr = (arr) => arr[j] + (arr[j + 1] - arr[j]) * u;
        if (out.some(c => c.road === rd.id && c.river === r.id && Math.acos(Math.min(1, dot(c.dir, dir))) * R < 40)) continue;
        // tangents at the crossing (in the plane of the ground there)
        const tan = (p, q) => { const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], o = dot(v, dir); return nrm([v[0] - dir[0] * o, v[1] - dir[1] * o, v[2] - dir[2] * o]); };
        const roadDir = tan(a, b), riverDir = tan(ra, rb);
        const base = `x${rd.id}-${r.id}-${k}`, twin = out.filter(o => o.id === base || o.id.startsWith(base + '.')).length;   // (a meander can cross one road segment twice)
        out.push({
          id: twin ? `${base}.${twin}` : base, dir, road: rd.id, roadK: k + t, roadWidth: rd.width, tier: rd.tier || (rd.width >= 7 ? 'highway' : 'road'),
          river: r.id, riverK: j + u, width: r2(lr(r.width)), depth: r2(lr(r.depth)), surface: r2(lr(r.surface)),
          angle: r2(Math.acos(Math.min(1, Math.abs(dot(roadDir, riverDir)))) * 180 / Math.PI), roadDir, riverDir,
        });
      }
    }
  }
  return out;
}

/** The local y where the sphere at `level` (m above sea) meets the frame's vertical line at (x, z) (as lines.js does). */
export function levelY(F, x, z, level) {
  const R = F.gen.R, p = F.toWorld(x, 0, z), pu = dot(p, F.U), pp = dot(p, p), rr = R + level;
  return -pu + Math.sqrt(Math.max(0, pu * pu - pp + rr * rr));
}
/** The height above sea (m) of a local point. */
const levelOf = (F, x, y, z) => { const P = F.toWorld(x, y, z); return Math.sqrt(dot(P, P)) - F.gen.R; };

/** House Kit culture of the pass town nearest a direction (its settlement preset's culture). */
function cultureNear(pass, dir) {
  let best = null;
  for (const t of pass.towns) { const c = dot(t.dir, dir); if (!best || c > best.c) best = { c, t }; }
  return best ? HK_PRESETS.presets?.[best.t.preset]?.culture ?? null : null;
}

/**
 * Plan one crossing's region with the Net Kit (pinned: the pass rivers + the pass road; the Net Kit chooses and fits
 * the bridge). Pure; plain data out (structured-clone safe), so it runs in a worker.
 */
export function planCrossingRegion(gen, crossing, { size = null, cell = null, spacing = 0.5, S = HK_STYLES, pass = gen.features, grown = false } = {}) {
  const small = crossing.width < CROSSING.small.under;
  size ??= small ? CROSSING.small.size : CROSSING.size; cell ??= small ? CROSSING.small.cell : CROSSING.cell;
  const t0 = now(), R = gen.R, h = size / 2;
  const F = makeFrame(gen, crossing.dir, { spacing });
  const loc = d => { const l = F.toLocal([d[0] * R, d[1] * R, d[2] * R]); return [l[0], l[2]]; };
  const inside = (p, pad) => Math.abs(p[0]) <= h + pad && Math.abs(p[1]) <= h + pad;
  const far = Math.cos((h * 1.6 + 700) / R);
  // ---- the pass rivers through the square (to 80 m past its edge: the carve reaches in), as Net Kit rivers
  const rivers = [];
  for (const r of pass.rivers) {
    const np = r.pts.length / 3;
    let any = false; for (let k = 0; k < np && !any; k++) any = dot(at3(r.pts, k), crossing.dir) > far;
    if (!any) continue;
    let run = null;
    const flush = () => { if (run && run.pts.length >= 2) rivers.push(run); run = null; };
    for (let k = 0; k < np - 1; k++) {
      const a = at3(r.pts, k), b = at3(r.pts, k + 1), pa = loc(a), pb = loc(b), m = Math.max(1, Math.ceil(Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / 20));
      for (let s = 0; s < m || (k === np - 2 && s === m); s++) {
        const t = s / m, p = loc(lerp3(a, b, t));
        if (!inside(p, 80)) { flush(); continue; }
        const li = arr => arr[k] + (arr[k + 1] - arr[k]) * t;
        run ||= { id: `pass-river-${r.id}-${rivers.length}`, name: null, kind: 'river', pts: [], surface: [], width: [], depth: [], s: [], mouth: 'edge', joins: null, flow: 0, passRiver: r.id };
        const level = li(r.surface);
        run.pts.push([r2(p[0]), r2(p[1])]); run.width.push(r2(drawnWidth(li(r.width)))); run.depth.push(r2(li(r.depth)));   // (width: the water as drawn — lines.js draws it this much wider)
        run.surface.push(levelY(F, p[0], p[1], level));
      }
    }
    flush();
  }
  for (const r of rivers) {
    // never rising downstream (the flat frame's curvature lifts the middle of the square by a few cm: keep it level)
    for (let i = 0; i < r.surface.length; i++) r.surface[i] = r2(i ? Math.min(r.surface[i], r.surface[i - 1]) : r.surface[i]);
    r.s = [0]; for (let i = 1; i < r.pts.length; i++) r.s.push(r2(r.s[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]))); r.length = r.s[r.s.length - 1];
  }
  // ---- the pass road through the square: the run that holds the crossing, cut at the square's edge (6 m in)
  const rd = pass.roads.find(q => q.id === crossing.road);
  const edge = h - 6, dense = [];
  {
    const np = rd.pts.length / 3;
    for (let k = 0; k < np - 1; k++) {
      const a = at3(rd.pts, k), b = at3(rd.pts, k + 1), pa = loc(a), pb = loc(b), m = Math.max(1, Math.ceil(Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / 16));
      for (let s = 0; s < m; s++) dense.push(loc(lerp3(a, b, s / m)));
    }
    dense.push(loc(at3(rd.pts, np - 1)));
  }
  let i0 = 0; for (let i = 1; i < dense.length; i++) if (Math.hypot(...dense[i]) < Math.hypot(...dense[i0])) i0 = i;
  const inEdge = p => Math.abs(p[0]) <= edge && Math.abs(p[1]) <= edge;
  const cutAt = (p, q) => { let lo = 0, hi = 1; for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (inEdge([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m])) lo = m; else hi = m; } return [p[0] + (q[0] - p[0]) * lo, p[1] + (q[1] - p[1]) * lo]; };
  let lo = i0, hi = i0;
  while (lo > 0 && inEdge(dense[lo - 1])) lo--;
  while (hi < dense.length - 1 && inEdge(dense[hi + 1])) hi++;
  const line = dense.slice(lo, hi + 1);
  if (lo > 0) line.unshift(cutAt(dense[lo], dense[lo - 1]));
  if (hi < dense.length - 1) line.push(cutAt(dense[hi], dense[hi + 1]));
  const pts = line.map(p => [r2(p[0]), r2(p[1])]).filter((p, i, A) => i === 0 || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 0.5);
  // (a track or a footpath meets a river — 28 m and more — on a proper road bridge: the Net Kit would put a timber
  // trestle 100+ m long over an estuary; brooks and streams keep the way's own tier: fords, stepping stones, footbridges)
  const own = crossing.tier || (rd.width >= 7 ? 'highway' : 'road');
  const tier = crossing.width >= 28 && (own === 'track' || own === 'path') ? 'road' : own;
  const exits = [pts[0], pts[pts.length - 1]].map((p, i) => ({ id: 'exit' + (i + 1), kind: 'exit', name: 'Edge ' + (i + 1), at: p, y: 0, radius: 0, river: null }));
  const culture = cultureNear(pass, crossing.dir);
  // ---- the ground: the frame's drawn ground (the generator's carved channel), sampled into the Net Kit's grids
  const T = terrainFrom({ groundAt: F.groundAt, bounds: [-h, -h, h, h], cell, coarse: 8, seed: hashId(crossing.id) });
  const tGround = now() - t0;
  const net = planNetwork({ seed: hashId(crossing.id), terrain: T, layouts: false, S, pinned: { rivers, exits, roads: [{ id: 'pass-road-' + rd.id, tier, width: rd.width, pts }], culture, maxSide: CROSSING.maxSide } });
  const tNet = now() - t0 - tGround;
  // ---- the bridge for THIS crossing (the one nearest the square's middle on the pass road)
  const c = net.crossings.slice().sort((p, q) => Math.hypot(...p.at) - Math.hypot(...q.at))[0] || null;
  const road = net.roads[0];
  // a span that ran out of road at the square's edge (a road running along a river): again in a square twice the size
  if (c && !grown && [c.spec.a, c.spec.b].some(p => [pts[0], pts[pts.length - 1]].some(e => Math.hypot(p[0] - e[0], p[1] - e[1]) < 15))) return planCrossingRegion(gen, crossing, { size: size * 2, cell, spacing, S, pass, grown: true });
  let approach = null;
  if (c && road) {
    // the graded road round the deck, out to where it settles back onto the drawn ground (y = the road's top)
    const ia = road.pts.findIndex(p => Math.abs(p[0] - c.spec.a[0]) < 0.02 && Math.abs(p[1] - c.spec.a[1]) < 0.02);
    const ib = road.pts.findIndex(p => Math.abs(p[0] - c.spec.b[0]) < 0.02 && Math.abs(p[1] - c.spec.b[1]) < 0.02);
    const [j0, j1] = ia < ib ? [ia, ib] : [ib, ia];
    // (the road's top is NET.lift over its graded line, fading to nothing over the last 4 m before any deck end: it meets the deck flush)
    const deckEnds = road.pts.filter((p, i) => road.deckSeg[i] || road.deckSeg[i - 1]);
    const liftAt = i => NET.lift * Math.min(1, Math.min(...deckEnds.map(q => Math.hypot(q[0] - road.pts[i][0], q[1] - road.pts[i][1]))) / 4);
    const yOf = i => { const g = F.groundAt(road.pts[i][0], road.pts[i][1]); return { g, y: Math.max(g + 0.06, road.y[i] + liftAt(i)) }; };
    const over = i => { const { g, y } = yOf(i); return y > g + 0.08; };
    let s0 = j0, s1 = j1;
    while (s0 > 0 && (over(s0 - 1) || j0 - s0 < 3)) s0--;
    while (s1 < road.pts.length - 1 && (over(s1 + 1) || s1 - j1 < 3)) s1++;
    s0 = Math.max(0, s0 - 1); s1 = Math.min(road.pts.length - 1, s1 + 1);
    const P = [];
    for (let i = s0; i <= s1; i++) { const { g, y } = i > j0 && i < j1 ? { g: NaN, y: road.y[i] } : yOf(i); P.push([r2(road.pts[i][0]), r2(road.deckSeg[i] || road.deckSeg[i - 1] ? road.y[i] : y), r2(road.pts[i][1]), Number.isNaN(g) ? null : r2(g)]); }
    // deckSeg[k]: segment k → k+1 is a deck (this bridge's, or another bridge's on the same road in a big square)
    approach = { pts: P, deck: [j0 - s0, j1 - s0], deckSeg: road.deckSeg.slice(s0, s1).map(Boolean), width: road.width };
  }
  const water = c ? levelY(F, c.at[0], c.at[1], crossing.surface) : null;
  return {
    id: crossing.id, dir: crossing.dir, spacing, size, cell,
    bridge: c && { kind: c.kind, label: c.label, reasons: c.reasons, spec: c.spec, deck: c.deck, width: c.bridgeWidth ?? c.spec.width, length: c.length, at: c.at, surface: c.surface, waterY: water && r2(water), depth: c.depth, riverWidth: c.width, culture: c.culture },
    road: approach,
    rivers: rivers.map(r => ({ id: r.id, pts: r.pts, width: r.width, depth: r.depth, surface: r.surface })),
    roadLine: pts, tier, culture,
    issues: net.issues.map(i => `${i.rule}: ${i.text}`),
    ms: { ground: Math.round(tGround), net: Math.round(tNet), total: Math.round(now() - t0), netSteps: net.time },
  };
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
function hashId(s) { let x = 2166136261; for (const ch of String(s)) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); } return (x >>> 0) % 1000003 + 1; }

// =====================================================================================================================
// The drawing half

const DITHER = 'if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;';
/** Give a material a dithered fade (uFade 0 … 1) under its own program key (one program for every bridge). */
function withFade(m, key) {
  const base = m.onBeforeCompile, u = { value: 0 };
  m.userData.uFade = u;
  m.onBeforeCompile = (sh, r) => {
    if (base) base.call(m, sh, r);
    sh.uniforms.uFade = u;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <clipping_planes_fragment>', DITHER + '\n#include <clipping_planes_fragment>');
  };
  const k0 = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (k0 ? k0() : '') + '|' + key;
  return m;
}

/** The earth fill under a ramp that stands above the drawn ground: its top just under the road, sides 1:1.5 down. */
export function embankment(F, approach) {
  const P = approach?.pts; if (!P || P.length < 2) return null;
  const pos = [], idx = [], half = approach.width / 2 + 0.3;
  let seg = 0;
  for (let i = 0; i < P.length; i++) {
    const [x, y, z, g] = P[i];
    if (i > 0 && (approach.deckSeg ? approach.deckSeg[i - 1] : i === approach.deck[1])) seg = 0;   // (no fill across a deck: it is one straight segment)
    if (g == null || y - g < 0.12) { seg = 0; continue; }
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[2] - a[2]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx, top = y - 0.04, drop = y - g, toe = half + drop * 1.5;
    const base = pos.length / 3;
    for (const s of [-1, 1]) {
      const tx2 = x + nx * toe * s, tz2 = z + nz * toe * s;
      pos.push(tx2, F.groundAt(tx2, tz2) - 0.3, tz2, x + nx * half * s, top, z + nz * half * s);
    }
    // ring: 0 toeL, 1 edgeL, 2 toeR, 3 edgeR
    if (seg) { const p = base - 4; idx.push(p, base, p + 1, p + 1, base, base + 1, p + 1, base + 1, p + 3, p + 3, base + 1, base + 3, p + 3, base + 3, p + 2, p + 2, base + 3, base + 2); }
    seg = 1;
  }
  if (!idx.length) return null;
  return { pos: new Float32Array(pos), idx };
}

export function createCrossings({ THREE, scene, gen, quality = 'medium', finestSpacing = 0.5, houseKit = null, worker = true, planRegion = null }) {
  const R = gen.R, reach = CROSSING.reach[quality] || CROSSING.reach.medium;
  const group = new THREE.Group(); group.name = 'crossings'; scene.add(group);
  const stats = { crossings: 0, planned: 0, built: 0, visible: 0, planMs: 0, buildMs: 0 };
  const api = { update, warm, near, roadLevel, deckLevel, colliders, stats, group, dispose, version: 0, list: null, state: null };
  let list = null; const S = new Map(); api.state = S;
  let hk = null;
  const hkReady = (houseKit ? Promise.resolve(houseKit) : import('../../housekit/js/housekit.js').then(m => m.createHouseKit({ quality: quality === 'low' ? 'low' : 'medium' })))
    .then(k => { hk = k; return k; }, err => { console.warn('planetkit crossings: House Kit not loaded —', err?.message || err); return null; });
  api.ready = hkReady;
  let atlasMaterial = null;
  const buildReady = import('../../housekit/js/build.js').then(m => { atlasMaterial = m.atlasMaterial; }).catch(err => console.warn('planetkit crossings: House Kit builder not loaded —', err?.message || err));
  let warmed = false;
  const bridgeMat = () => { const img = hk.kit.texture.image; return withFade(atlasMaterial(hk.kit.texture, [img.width, img.height], hk.kit.A), 'pk-crossing-fade'); };
  const earthMat = () => withFade(new THREE.MeshLambertMaterial({ color: 0x6e5d42, side: THREE.DoubleSide }), 'pk-crossing-earth');

  // ---- planning: a worker of our own (crossworker.js), the caller's planRegion, or on the page one at a time
  let W = null; const pending = new Map();
  if (!planRegion && worker && typeof Worker !== 'undefined') {
    try {
      W = new Worker(new URL('./crossworker.js?w' + worldQuery(), import.meta.url), { type: 'module' });
      W.onmessage = e => { const m = e.data; if (m.type === 'region') got(m.id, m.data); else if (m.type === 'error') { console.warn('planetkit crossings: planning failed for', m.id, m.error); const s = S.get(m.id); if (s) s.failed = true; pending.delete(m.id); } };
      W.onerror = e => { console.warn('planetkit crossings: worker failed —', e.message || e); W = null; };
    } catch (err) { W = null; }
  }
  function request(s) {
    if (pending.has(s.c.id) || s.data || s.failed) return;
    pending.set(s.c.id, true);
    const opts = { spacing: finestSpacing };
    if (planRegion) Promise.resolve(planRegion(s.c, opts)).then(d => got(s.c.id, d), err => { s.failed = true; pending.delete(s.c.id); console.warn('planetkit crossings:', err); });
    else if (W) W.postMessage({ type: 'region', id: s.c.id, crossing: s.c, opts });
    else { const d = planCrossingRegion(gen, s.c, opts); got(s.c.id, d); }
  }
  function got(id, d) { pending.delete(id); const s = S.get(id); if (!s) return; s.data = d; stats.planned++; stats.planMs = d?.ms?.total ?? 0; if (!d?.bridge) s.failed = true; }

  function start() {
    if (!gen.features) return false;
    list = planCrossings(gen); api.list = list; stats.crossings = list.length;
    for (const c of list) { const F = makeFrame(gen, c.dir, { spacing: finestSpacing }); S.set(c.id, { c, F, centre: F.toWorld(0, 0, 0), data: null, built: null, fade: 0 }); }
    return true;
  }

  function build(s) {
    const t0 = performance.now(), d = s.data;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.name = 'crossing ' + s.c.id;
    const res = hk.bridge(d.bridge.spec, { shadows: false });
    const mat = bridgeMat(), meshes = [];
    for (const m of res.group.children) { m.material = mat; meshes.push(m); }
    g.add(res.group);
    const E = embankment(s.F, d.road); let emat = null;
    if (E) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(E.pos, 3)); geo.setIndex(E.idx); geo.computeVertexNormals();
      emat = earthMat(); const em = new THREE.Mesh(geo, emat); meshes.push(em); g.add(em);
    }
    g.traverse(o => { o.frustumCulled = false; });
    group.add(g);
    s.built = { group: g, res, mats: [mat, emat].filter(Boolean), meshes };
    s.fade = 0; api.version++; stats.built++;
    stats.buildMs = Math.round(performance.now() - t0);
  }
  function unbuild(s) {
    if (!s.built) return;
    group.remove(s.built.group); s.built.res.dispose(); for (const m of s.built.meshes) m.geometry.dispose(); for (const m of s.built.mats) m.dispose();
    s.built = null; s.fade = 0; api.version++; stats.built--;
  }

  let last = null;
  function update(cam, sunDir, t) {
    if (!list && !start()) return;
    const dt = last == null ? 0 : Math.min(0.25, Math.max(0, t - last)); last = t;
    let visible = 0, builtOne = false;
    for (const s of S.values()) {
      const d = Math.hypot(s.centre[0] - cam[0], s.centre[1] - cam[1], s.centre[2] - cam[2]);
      if (d < reach + CROSSING.ahead) request(s);
      const want = d < reach && s.data?.bridge && hk && atlasMaterial && warmed;
      if (want && !s.built && !builtOne) { build(s); builtOne = true; }       // (one a frame)
      if (s.built) {
        s.fade = want ? Math.min(1, s.fade + dt / CROSSING.fadeS) : Math.max(0, s.fade - dt / CROSSING.fadeS);
        if (!want && s.fade <= 0 && d > reach * 1.15) { unbuild(s); continue; }
        for (const m of s.built.mats) m.userData.uFade.value = s.fade;
        s.built.group.visible = s.fade > 0;
        s.built.group.matrix.fromArray(s.F.matrixElements(cam)); s.built.group.matrixWorldNeedsUpdate = true;
        if (s.fade > 0) visible++;
      }
    }
    stats.visible = visible;
  }

  /** The built bridge (if any) whose deck covers the road at a direction; with its local point. */
  function hitDeck(dir, pad) {
    for (const s of S.values()) {
      if (!s.built || s.fade <= 0) continue;
      const b = s.data.bridge;
      if (Math.acos(Math.min(1, dot(dir, s.c.dir))) * R > b.length / 2 + 400) continue;
      const l = s.F.toLocal([dir[0] * R, dir[1] * R, dir[2] * R]);
      // a deck is straight in plan (a → b): covered = beside that line, between its ends (the road runs on up to them)
      const A = b.spec.a, B = b.spec.b, dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz || 1, t = ((l[0] - A[0]) * dx + (l[2] - A[1]) * dz) / L2;
      if (t <= 0 || t >= 1) continue;
      if (Math.abs((l[0] - A[0]) * dz - (l[2] - A[1]) * dx) / Math.sqrt(L2) <= b.width / 2 + pad) return true;
    }
    return false;
  }
  /** The deck's walked height (m above sea) where a built bridge's deck is under a direction, else null — the walked
   *  centre line describeBridge gives (the drawn walking surface), across its width. */
  function deckLevel(dir) {
    for (const s of S.values()) {
      if (!s.built || s.fade <= 0) continue;
      const b = s.data.bridge, D = b.deck;
      if (!D || D.length < 2 || Math.acos(Math.min(1, dot(dir, s.c.dir))) * R > b.length / 2 + 60) continue;
      const l = s.F.toLocal([dir[0] * R, dir[1] * R, dir[2] * R]);
      let best = null;
      for (let i = 0; i < D.length - 1; i++) { const q = segDist2(l[0], l[2], [D[i][0], D[i][2]], [D[i + 1][0], D[i + 1][2]]); if (!best || q.d < best.d) best = { d: q.d, t: q.t, i }; }
      if (!best || best.d > b.width / 2 + 0.05) continue;
      const A = D[best.i], B2 = D[best.i + 1];
      if ((best.i === 0 && best.t <= 0) || (best.i === D.length - 2 && best.t >= 1)) continue;   // past an end: the road / ground
      const y = A[1] + (B2[1] - A[1]) * best.t;
      return levelOf(s.F, l[0], y, l[2]);
    }
    return null;
  }
  /** The built bridges' drawn parts to walk round (parapets, posts, piers) near a point, as boxes for js/walk.js. */
  function colliders(p, r = 4) {
    const out = [], dir = p.map(v => v / Math.hypot(p[0], p[1], p[2]));
    for (const s of S.values()) {
      if (!s.built || s.fade <= 0 || !s.built.res?.boxes) continue;
      if (Math.acos(Math.min(1, dot(dir, s.c.dir))) * R > s.data.bridge.length / 2 + r + 40) continue;
      const l = s.F.toLocal(p);
      for (const bx of s.built.res.boxes) {
        const ext = Math.max(bx.w, bx.d) / 2 + r;
        if (Math.abs(bx.at[0] - l[0]) > ext || Math.abs(bx.at[1] - l[2]) > ext) continue;
        // the box in the bridge frame: centre, turned by yaw about up; as planet-centred axes
        const c = Math.cos(bx.yaw), sn = Math.sin(bx.yaw);
        const ax = [c, 0, -sn], az = [sn, 0, c];
        const W = v => [s.F.E[0] * v[0] + s.F.U[0] * v[1] + s.F.S[0] * v[2], s.F.E[1] * v[0] + s.F.U[1] * v[1] + s.F.S[1] * v[2], s.F.E[2] * v[0] + s.F.U[2] * v[1] + s.F.S[2] * v[2]];
        out.push({ kind: 'box', c: s.F.toWorld(bx.at[0], (bx.y0 + bx.y1) / 2, bx.at[1]), E: W(ax), U: [...s.F.U], S: W(az), half: [bx.w / 2, (bx.y1 - bx.y0) / 2, bx.d / 2], of: bx.kind });
      }
    }
    return out;
  }
  /** true where a built bridge's deck covers the road (so the road ribbon stops there). */
  function near(dir) { return hitDeck(dir, 0.3); }
  /** The road's height (m above sea) on a built bridge's approach where it stands above the drawn ground, else null. */
  function roadLevel(dir) {
    for (const s of S.values()) {
      if (!s.built || s.fade <= 0 || !s.data.road) continue;
      const P = s.data.road.pts;
      if (Math.acos(Math.min(1, dot(dir, s.c.dir))) * R > 600) continue;
      const l = s.F.toLocal([dir[0] * R, dir[1] * R, dir[2] * R]);
      let best = null;
      for (let i = 0; i < P.length - 1; i++) { const q = segDist2(l[0], l[2], [P[i][0], P[i][2]], [P[i + 1][0], P[i + 1][2]]); if (!best || q.d < best.d) best = { d: q.d, y: P[i][1] + (P[i + 1][1] - P[i][1]) * q.t, x: P[i][0] + (P[i + 1][0] - P[i][0]) * q.t, z: P[i][2] + (P[i + 1][2] - P[i][2]) * q.t }; }
      if (best && best.d <= s.data.road.width / 2 + 1) return levelOf(s.F, best.x, best.y, best.z);
    }
    return null;
  }

  async function warm(renderer, camera, sc = scene) {
    await Promise.all([hkReady, buildReady]);
    const { warmShaders } = await import('../../shared/shader-warm.js');
    const tmp = new THREE.Group();
    const res = hk.bridge({ a: [0, 0], b: [14, 0], ya: 1, yb: 1, kind: 'stone', width: 5, base: -2, water: 0 }, { shadows: false });
    const bm = bridgeMat(), em = earthMat(); bm.userData.uFade.value = 0.5; em.userData.uFade.value = 0.5;
    for (const m of res.group.children) m.material = bm;
    tmp.add(res.group);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); eg.computeVertexNormals();
    tmp.add(new THREE.Mesh(eg, em));
    tmp.traverse(o => { o.frustumCulled = false; });
    tmp.position.set(0, 0, -50);
    sc.add(tmp); tmp.updateMatrixWorld(true);
    const out = await warmShaders(renderer, tmp, { camera, scene: sc, into: ['screen'], shadows: false });
    sc.remove(tmp); res.dispose(); eg.dispose(); bm.dispose(); em.dispose();
    warmed = true;
    return out;
  }
  function dispose() { for (const s of S.values()) unbuild(s); W?.terminate(); scene.remove(group); }
  return api;
}
