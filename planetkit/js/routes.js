// Planet Kit — roads that follow the land (M7, owner 2026-12-08: "roads are used realistically and follow terrain, not
// cutting over mountain tops which was an issue in Thousandvale before").
//
// Each road between two towns is ROUTED on the generated ground: the cheapest path on a ~700 m grid laid along the way
// from one town to the other (16 move directions, the Net Kit's own moves), where a step costs its length times:
//   slope     up to the tier's grade (Net Kit ROAD.tiers: highway 7 %, road 10 %, track 14 %, path 22 %) at no extra cost;
//             steeper — up to SWITCH × the grade — only by switchbacks (the step costs the zig-zag's length, ×1.3);
//             steeper still is a cliff: not allowed at all
//   height    a little more the higher it runs; above the snow line four times as much
//   crests    running ALONG a ridge costs double (crossing one at a saddle — a pass — costs only its own step)
//   water     the sea and lakes are walls; crossing a river costs a bridge (by the tier and the river's width), so a road
//             bridges where that is cheaper than the way round (the Net Kit then picks the bridge kind: js/crossings.js)
// The cells' heights are read lazily (only where the search goes) and remembered for every road.
// The path is smoothed, then every stretch still steeper than the tier's grade is laid out in switchbacks: legs across
// the slope, as many as the climb needs at the grade, the hairpin turns counted.
//
//   routeRoad(ctx, a, b, tier) → { pts (flat unit dirs), switchbacks, bridges, len } | null (no way at this tier)
//   roadReport(gen, roads)     → per tier: max / 95th-percentile grade, share of length on crests / above the snow line,
//                                switchbacks, summits crossed (tools + tests)
import { ROAD } from '../../netkit/js/roads.js';

export const ROUTE = { cell: 800, greedy: 1.2, margin: 6000, wide: 0.35, minWide: 9000, switch: 2.4, cliff: 0.42, hairpin: 1.3, snowPenalty: 8, crestPenalty: 2, crestRise: 30, maxCells: 12000 };
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]].map(([a, b]) => [a, b, Math.hypot(a, b)]);
export const TIERS = ROAD.tiers;
/** The snow line (m) at a latitude (|y| of the unit direction): high in the tropics, low near the poles. */
export const snowLine = lat => 4200 - 3600 * lat * lat;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function heap() {
  let pri = new Float64Array(1024), val = new Int32Array(1024), n = 0;
  return {
    get size() { return n; },
    push(p, v) {
      if (n >= pri.length) { const p2 = new Float64Array(pri.length * 2), v2 = new Int32Array(pri.length * 2); p2.set(pri); v2.set(val); pri = p2; val = v2; }
      let i = n++;
      while (i > 0) { const up = (i - 1) >> 1; if (pri[up] <= p) break; pri[i] = pri[up]; val[i] = val[up]; i = up; }
      pri[i] = p; val[i] = v;
    },
    pop() {
      const out = val[0], lp = pri[--n], lv = val[n];
      let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && pri[c + 1] < pri[c]) c++; if (pri[c] >= lp) break; pri[i] = pri[c]; val[i] = val[c]; i = c; }
      pri[i] = lp; val[i] = lv;
      return out;
    },
  };
}

/** ctx: { gen, R, riverNear, lakeNear }. a, b: { dir } (towns). */
export function routeRoad(ctx, a, b, tierId) {
  const { gen, R } = ctx, tier = TIERS[tierId] || TIERS.road, g = tier.grade, C = ROUTE.cell;
  const span = Math.acos(Math.min(1, dot(a.dir, b.dir))) * R;
  // a flat grid along the way: x from a to b, y across
  const M = nrm([a.dir[0] + b.dir[0], a.dir[1] + b.dir[1], a.dir[2] + b.dir[2]]);
  let X = [b.dir[0] - a.dir[0], b.dir[1] - a.dir[1], b.dir[2] - a.dir[2]]; const xm = dot(X, M); X = nrm([X[0] - M[0] * xm, X[1] - M[1] * xm, X[2] - M[2] * xm]);
  const Y = crs(M, X);
  const half = span / 2 + ROUTE.margin, wide = Math.max(ROUTE.minWide, span * ROUTE.wide);
  const nx = Math.ceil(half * 2 / C) + 1, ny = Math.ceil(wide * 2 / C) + 1;
  if (nx * ny > 400000) return null;
  const dirOf = (i, j) => nrm([M[0] * R + X[0] * (i * C - half) + Y[0] * (j * C - wide), M[1] * R + X[1] * (i * C - half) + Y[1] * (j * C - wide), M[2] * R + X[2] * (i * C - half) + Y[2] * (j * C - wide)]);
  const hs = new Float32Array(nx * ny).fill(NaN), wet = new Float32Array(nx * ny).fill(-1);
  const h3 = [0, 0, 0];
  const H = c => { let v = hs[c]; if (v !== v) { const d = dirOf(c % nx, Math.floor(c / nx)); gen.heights(d[0], d[1], d[2], 300, h3); v = h3[0]; const lk = ctx.lakeNear?.(d); if (lk && lk.d < 80) v = -1; hs[c] = v; } return v; };
  const W = c => { let v = wet[c]; if (v < 0) { const rv = ctx.riverNear(dirOf(c % nx, Math.floor(c / nx))); v = rv && rv.d < rv.width / 2 + C * 0.5 ? rv.width : 0; wet[c] = v; } return v; };
  const crest = c => {
    const i = c % nx, j = Math.floor(c / nx); if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1) return false;
    const h = H(c), r = ROUTE.crestRise;
    // a crest: higher than the ground on both sides along one of two axes
    return (h - H(c - 1) > r && h - H(c + 1) > r) || (h - H(c - nx) > r && h - H(c + nx) > r);
  };
  const cell = d => { const x = dot(d, X) * R + half, y = dot(d, Y) * R + wide; return Math.min(ny - 1, Math.max(0, Math.round(y / C))) * nx + Math.min(nx - 1, Math.max(0, Math.round(x / C))); };
  const s0 = cell(a.dir), s1 = cell(b.dir);
  const i1 = s1 % nx, j1 = Math.floor(s1 / nx);
  const G = new Float64Array(nx * ny).fill(Infinity), from = new Int32Array(nx * ny).fill(-1), sb = new Uint8Array(nx * ny);
  const open = heap(); G[s0] = 0; open.push(0, s0);
  const lat = Math.abs(M[1]), snow = snowLine(lat);
  const heur = c => Math.hypot(c % nx - i1, Math.floor(c / nx) - j1) * C * ROUTE.greedy;   // (a little greedy: far fewer cells searched)
  let seen = 0, found = false;
  while (open.size) {
    const c = open.pop();
    if (c === s1) { found = true; break; }
    if (++seen > ROUTE.maxCells) break;
    const i = c % nx, j = Math.floor(c / nx), hc = H(c), gc = G[c];
    const cr = crest(c);
    for (const [di, dj, len] of MOVES) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const n2 = jj * nx + ii, h2 = H(n2);
      if (h2 < 6 && n2 !== s1) continue;                                 // sea / lake (and the shore flats by it): a wall
      // a long (knight's) move must not jump a strip of water: the cells it passes over are dry too
      if (len > 1.5) { const ia = i + Math.trunc(di / 2), ja = j + Math.trunc(dj / 2), ib = i + Math.round(di / 2), jb = j + Math.round(dj / 2); if (H(ja * nx + ia) < 6 || H(jb * nx + ib) < 6) continue; }
      const dd = len * C, slope = Math.abs(h2 - hc) / dd;
      let f = 1, zig = 0;
      if (slope > g) { if (slope > Math.min(g * ROUTE.switch, ROUTE.cliff)) continue; f = slope / g * ROUTE.hairpin; zig = 1; }   // switchbacks, or a cliff
      const top = Math.max(hc, h2);
      f *= 1 + Math.max(0, top - 400) / 3000;
      if (top > snow) f *= ROUTE.snowPenalty;
      if (cr && crest(n2)) f *= ROUTE.crestPenalty;                     // along a ridge, not over it
      let cost = dd * f;
      const w = W(n2); if (w > 0 && !(W(c) > 0)) cost += tier.cross * 2.5 + w * 10;   // a bridge (once per crossing): cheaper than a long way round
      const ng = gc + cost;
      if (ng < G[n2]) { G[n2] = ng; from[n2] = c; sb[n2] = zig; open.push(ng + heur(n2), n2); }
    }
  }
  if (!found) return null;
  // the path, start to end
  const cells = []; for (let c = s1; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  let bridges = 0; for (let k = 1; k < cells.length; k++) if (W(cells[k]) > 0 && !(W(cells[k - 1]) > 0)) bridges++;
  // smoothed (two rounds of corner cutting) in grid metres, then points every ~300 m
  let P = cells.map(c => [(c % nx) * C, Math.floor(c / nx) * C]);
  P[0] = [dot(a.dir, X) * R + half, dot(a.dir, Y) * R + wide]; P[P.length - 1] = [dot(b.dir, X) * R + half, dot(b.dir, Y) * R + wide];
  const toDir0 = ([x, y]) => nrm([M[0] * R + X[0] * (x - half) + Y[0] * (y - wide), M[1] * R + X[1] * (x - half) + Y[1] * (y - wide), M[2] * R + X[2] * (x - half) + Y[2] * (y - wide)]);
  const P0 = P.map(p => p.slice()), dryAt = ([x, y]) => { const d = toDir0([x, y]); gen.heights(d[0], d[1], d[2], 300, h3); return h3[0] > 2; };
  for (let r = 0; r < 2 && P.length > 2; r++) { const Q = [P[0]]; for (let k = 0; k < P.length - 1; k++) { const p = P[k], q = P[k + 1]; if (k > 0) Q.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]); if (k < P.length - 2) Q.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); } Q.push(P[P.length - 1]); P = Q; }
  if (!P.every(dryAt)) P = P0;                                    // (a cut corner over a bay: keep the cells' own path)
  const toDir = ([x, y]) => nrm([M[0] * R + X[0] * (x - half) + Y[0] * (y - wide), M[1] * R + X[1] * (x - half) + Y[1] * (y - wide), M[2] * R + X[2] * (x - half) + Y[2] * (y - wide)]);
  const even = [P[0]]; let acc = 0;
  for (let k = 1; k < P.length; k++) {
    const p = P[k - 1], q = P[k], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let t = 300 - acc; t < L; t += 300) even.push([p[0] + (q[0] - p[0]) * t / L, p[1] + (q[1] - p[1]) * t / L]);
    acc = (acc + L) % 300;
  }
  even.push(P[P.length - 1]);
  // switchbacks: a stretch still steeper than the grade becomes legs across the slope (hairpins at their ends)
  const hAt = ([x, y]) => { const d = toDir([x, y]); gen.heights(d[0], d[1], d[2], 40, h3); return h3[0]; };
  const out = [even[0]]; let switchbacks = 0;
  const eh = even.map(hAt);                                        // (each point's ground once)
  for (let k = 1; k < even.length; k++) {
    const p = even[k - 1], q = even[k], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dh = Math.abs(eh[k] - eh[k - 1]);
    if (dh / L <= g * 0.92) { out.push(q); continue; }
    const need = dh / (g * 0.85), n = Math.max(2, Math.ceil(need / Math.max(L, 120))), legLen = need / n;
    const amp = Math.sqrt(Math.max(0, legLen * legLen - (L / n) ** 2)) / 2;
    // the legs run along the contour there (across the slope, whichever way the road itself goes)
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, gx = hAt([mx + 40, my]) - hAt([mx - 40, my]), gy = hAt([mx, my + 40]) - hAt([mx, my - 40]), gl = Math.hypot(gx, gy) || 1;
    const ax = -gy / gl, ay = gx / gl;
    for (let m = 1; m <= n; m++) {
      const t = m / n, sgn = m === n ? 0 : (m % 2 ? 1 : -1);
      out.push([p[0] + (q[0] - p[0]) * t + ax * amp * sgn, p[1] + (q[1] - p[1]) * t + ay * amp * sgn]);
    }
    switchbacks += n - 1;
  }
  const pts = []; for (const p of out) pts.push(...toDir(p));
  // never over the sea: a road whose line still dips into water anywhere is not built (the caller tries a humbler tier)
  for (let k = 0; k < pts.length / 3; k++) { gen.heights(pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2], 200, h3); if (h3[0] < 1.5) { const rv = ctx.riverNear([pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]]); if (!rv || rv.d > rv.width / 2 + 600) return null; } }
  const prof = gradeProfile(gen, pts, g, R);
  let len = 0; for (let k = 1; k < out.length; k++) len += Math.hypot(out[k][0] - out[k - 1][0], out[k][1] - out[k - 1][1]);
  return { pts, y: prof.y, cut: prof.cut, fill: prof.fill, switchbacks, bridges, len, cells: seen };
}

/** The road's own surface along its points: the ground (fine detail), then held to the grade both ways (cut where the
 *  ground rises too fast, embankment where it falls, a level deck over a river channel) — like the Net Kit's grading.
 *  The ground is then carved to it (js/planetgen.js carve), so the road you walk is this profile. */
export function gradeProfile(gen, pts, g, R) {
  const n = pts.length / 3, h3 = [0, 0, 0], y = new Float32Array(n), L = new Float32Array(n);
  for (let k = 0; k < n; k++) { gen.heights(pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2], 4, h3); y[k] = h3[0]; if (k) L[k] = Math.acos(Math.min(1, pts[k * 3] * pts[k * 3 - 3] + pts[k * 3 + 1] * pts[k * 3 - 2] + pts[k * 3 + 2] * pts[k * 3 - 1])) * R; }
  const h = Float32Array.from(y), lim = g * 0.98;
  for (let k = 1; k < n; k++) y[k] = Math.min(y[k - 1] + lim * L[k], Math.max(y[k - 1] - lim * L[k], y[k]));
  for (let k = n - 2; k >= 0; k--) y[k] = Math.min(y[k + 1] + lim * L[k + 1], Math.max(y[k + 1] - lim * L[k + 1], y[k]));
  let cut = 0, fill = 0; for (let k = 0; k < n; k++) { cut = Math.max(cut, h[k] - y[k]); fill = Math.max(fill, y[k] - h[k]); }
  return { y, cut: Math.round(cut * 10) / 10, fill: Math.round(fill * 10) / 10 };
}

/** How the roads sit on the land, per tier (metres and fractions; grades over each ~100–300 m stretch, ground at 40 m). */
export function roadReport(gen, roads, { summits = [], pass = null } = {}) {
  const R = gen.R, h3 = [0, 0, 0], out = {};
  const hAt = d => { gen.heights(d[0], d[1], d[2], 40, h3); return h3[0]; };
  const side = (d, e, m) => nrm([d[0] + e[0] * m / R, d[1] + e[1] * m / R, d[2] + e[2] * m / R]);
  for (const r of roads) {
    const T = out[r.tier] ||= { roads: 0, km: 0, grades: [], over: 0, deckKm: 0, maxCutFill: 0, crestKm: 0, snowKm: 0, switchbacks: 0, bridges: 0, summits: 0, maxGrade: 0 };
    T.roads++; T.switchbacks += r.switchbacks || 0; T.bridges += r.bridges || 0; T.maxCutFill = Math.max(T.maxCutFill, r.cut || 0, r.fill || 0);
    const n = r.pts.length / 3, g = (TIERS[r.tier] || TIERS.road).grade;
    let prev = null, ph = 0, wasDeck = false;
    for (let k = 0; k < n; k++) {
      const d = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], h = hAt(d);
      if (!prev) { const rv0 = pass?.riverNear(d), tw0 = pass?.townNear(d); wasDeck = !!((rv0 && rv0.d < rv0.width / 2 + 140) || (tw0 && tw0.d < tw0.town.radius * 1.05)); }
      if (prev) {
        const L = Math.acos(Math.min(1, dot(prev, d))) * R; if (L < 1) { prev = d; ph = h; continue; }
        // a bridge span (over a river channel) and a town's streets are not the road's own ground: counted apart
        const rv = pass?.riverNear(d), tw = pass?.townNear(d);
        const deck = (rv && rv.d < rv.width / 2 + 140) || (tw && tw.d < tw.town.radius * 1.05);   // (a bridge and its ramps: the Net Kit grades those)
        if (deck || wasDeck) { T.deckKm += L / 1000; prev = d; ph = h; wasDeck = deck; continue; }
        const gr = Math.abs(h - ph) / L; T.grades.push(gr); T.km += L / 1000; if (gr > T.maxGrade) T.maxGrade = gr; if (gr > g * 1.0001) T.over++;
        // on a crest: the ground falls away on both sides across the road (100 m out) by more than 15 m
        const along = nrm([d[0] - prev[0], d[1] - prev[1], d[2] - prev[2]]), ac = nrm(crs(d, along));
        const l1 = hAt(side(d, ac, 100)), l2 = hAt(side(d, ac, -100));
        if (h - l1 > 15 && h - l2 > 15) T.crestKm += L / 1000;
        // (above the snow line — not counting the 3 km out of a town that itself stands above it: no road can avoid that)
        const fromEnd = Math.min(k, n - 1 - k) * L;
        if (h > snowLine(Math.abs(d[1])) && fromEnd > 3000) T.snowKm += L / 1000;
        for (const s of summits) if (Math.acos(Math.min(1, dot(s, d))) * R < 400) T.summits++;
      }
      prev = d; ph = h;
    }
  }
  for (const T of Object.values(out)) {
    const G = T.grades.sort((a, b) => a - b);
    T.p95 = +(G[Math.floor(G.length * 0.95)] || 0).toFixed(3); T.maxGrade = +T.maxGrade.toFixed(3);
    T.crestShare = +(T.crestKm / Math.max(1e-9, T.km)).toFixed(4); T.snowShare = +(T.snowKm / Math.max(1e-9, T.km)).toFixed(4);
    T.km = Math.round(T.km); T.deckKm = +T.deckKm.toFixed(1); T.crestKm = +T.crestKm.toFixed(1); T.snowKm = +T.snowKm.toFixed(1); T.segments = G.length; delete T.grades;
  }
  return out;
}
