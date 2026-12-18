// House Kit — town walls, keeps and castles (owner 2026-11-30: "Also missing: Keeps and castles and walls. We built this
// for Thousandvale (walls around villages) which was OK except they were always a boring circle. I would rather have a
// dwarf-fortress type of generator"). Pure (no three.js, no DOM): numbers in data/castle.json + what the wall must enclose
// + a seed → parts on the kit's atlas (world frame), oriented collision boxes, gates, the wall walk, towers, stairs and a
// footprint a town planner can use. js/housekit.js draws it: hk.castle(spec) or build({ walls: [...], castles: [...] }).
//
//   import { describeCastle, CASTLE } from '<path>/housekit/js/castle.js';
//   const c = describeCastle({
//     seed: 7, style: 'town',                      // palisade | town | castle | ruin (data/castle.json styles)
//     enclose: { boxes: [houseBox…], points: [[x, z]…] },   // what the town wall goes round (or `polygon: [[x, z]…]`)
//     roads: [{ pts: [[x, z]…], width, draw }],     // every road crossing the wall gets a gatehouse; draw: a track outside
//     keep: { at, shape, roof, buildings } | true | false,  // an inner bailey with a keep (at: omitted = the highest clear spot)
//     wall: true,                                  // false: just the keep and its bailey (a lone castle)
//     stone: 'ashlar-grey',                        // data/styles.json stones (else culture's stone, else the style's)
//     track: ['mud', '#8e7c66'],                   // the approach / road tracks' top [atlas look, tint] (default warm cobbles)
//   }, CASTLE, styles, { groundAt });
//   c.parts    kit parts in the WORLD frame — kit.addParts(sink, c.parts)
//   c.houses   inner bailey buildings [{ house, ctx, parts, look, smoke }] (house frame, like describeLayout's houses)
//   c.boxes    [{ kind, at, w, d, yaw, y0, y1, r? }] — walls, towers (r: a round tower's radius), gate jambs and leaves,
//              the keep; gate openings, stairs and breaches are walkable
//   c.gates    [{ at, facing, ring, width, opening }] — at = the spot just outside, facing out; opening = the passage box
//   c.walkTop  [[[x, y, z]…]] the wall walk, one line per stretch between towers (stepping with the ground)
//   c.stairs   [{ pts: [[x, y, z] foot, [x, y, z] top], width }] steps up to the walk / the keep's door
//   c.towers   [{ at, r, round, y0, y1, ring }]
//   c.footprint{ line, outer, inner } — the wall's centre line and its outside / inside edges (houses go in `inner`)
//   c.keep     { at, facing, shape, roof, bailey: [[x, z]…], door } | null
const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';
const FILE = new URL('../data/castle.json', import.meta.url);
export const CASTLE = IS_NODE
  ? JSON.parse((await import('node:fs')).readFileSync(FILE, 'utf8'))
  : await (await fetch(FILE)).json();
// the kit's styles (for the bailey's houses): the browser passes kit.S; node reads the file
const NODE_STYLES = IS_NODE ? JSON.parse((await import('node:fs')).readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8')) : null;

import { houseRecord, houseBoxes, houseBox } from './layout.js';
import { describeHouse, describeProp, rng, pickWeighted } from './describe.js';
import { stoneDef, restoneParts } from './stones.js';
import { towerTop, placeTop } from './tower-tops.js';            // R9 (2026-12-18): weapon tops on grid towers
/** castle parts painted in a stone's trim (data/styles.json stones) instead of its wall stone */
const TRIM_TAGS = ['keep pilaster', 'keep course', 'keep lintel'];

const TAU = Math.PI * 2, PI = Math.PI;
const r3 = v => Math.round(v * 1000) / 1000;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** the yaw that lays a box's (or prism's) local x along (dx, dz) — the kit's turn about +y */
const yawOf = (dx, dz) => Math.atan2(-dz, dx);
/** a local point (x along, z across) of a frame turned by `facing` → world (layout.js toWorld, the house turn) */
function toW(at, facing, lx, lz) { const c = Math.cos(facing), s = Math.sin(facing); return [at[0] + lx * c + lz * s, at[1] - lx * s + lz * c]; }
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = isObj(v) && isObj(a?.[k]) ? merge(a[k], v) : v; return o; }

/** A style with its `base` folded in (the ruin is the castle with a `ruin` block). */
export function castleStyle(id, C = CASTLE) {
  const s = C.styles[id];
  if (!s) throw new Error(`housekit castle: no style "${id}" (${Object.keys(C.styles).join(' / ')})`);
  return s.base ? { ...merge(castleStyle(s.base, C), s), id } : { ...s, id };
}

// ---------------------------------------------------------------- plane geometry
/** Is (x, z) inside the polygon [[x, z]…]? */
export function insidePoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function segHit(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u, p: [a[0] + rx * t, a[1] + rz * t] } : null;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
  return [Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t), [a[0] + dx * t, a[1] + dz * t]];
}
/** corners of an oriented box (the kit's collider format), grown by `m` metres */
export function boxCorners(b, m = 0) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), hw = b.w / 2 + m, hd = b.d / 2 + m;
  // local x → world (c, −s), local z → world (s, c) (layout.js insideBox turns the other way)
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [b.at[0] + x * c + z * s, b.at[1] - x * s + z * c]);
}
/** Do two oriented boxes (the kit's collider format) overlap in plan, with `m` metres to spare? */
export function boxesOverlap(a, b, m = 0) {
  const A = boxCorners(a, m / 2), B = boxCorners(b, m / 2);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const p = P[i], q = P[(i + 1) % 4], ax = -(q[1] - p[1]), az = q[0] - p[0];
    const pa = A.map(v => v[0] * ax + v[1] * az), pb = B.map(v => v[0] * ax + v[1] * az);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
const area = poly => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** A closed polygon moved out by d (in by −d) along its corner bisectors (mitre capped). */
export function offsetPoly(poly, d) {
  const n = poly.length, ccw = area(poly) > 0 ? 1 : -1;
  return poly.map((p, i) => {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
    const n0 = norm([(p[1] - a[1]) * ccw, -(p[0] - a[0]) * ccw]), n1 = norm([(b[1] - p[1]) * ccw, -(b[0] - p[0]) * ccw]);
    const m = norm([n0[0] + n1[0], n0[1] + n1[1]]), k = Math.max(0.5, m[0] * n0[0] + m[1] * n0[1]);
    return [r3(p[0] + m[0] * d / k), r3(p[1] + m[1] * d / k)];
  });
}
function norm(v) { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; }
/** sample points round an oriented box grown by `pad`, about every `step` metres */
function boxRing(b, pad, step = 1) {
  const C = boxCorners(b, pad), out = [];
  for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4], n = Math.max(1, Math.ceil(dist(p, q) / step)); for (let k = 0; k < n; k++) out.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); }
  return out;
}

// ---------------------------------------------------------------- the ring: an outline that hugs what it encloses
/**
 * Push corners out from the middle until every point is inside: an edge between two free corners moves out (both ends
 * scaled about the middle); next to a fixed corner (a gatehouse) a new corner is put in at the point instead. Points
 * outside an edge between two fixed corners (under a gate) are returned as conflicts.
 */
function enforce(V, c, pts, iters = 400) {
  const P = pts.map(p => ({ a: Math.atan2(p[1] - c[1], p[0] - c[0]), d: Math.hypot(p[0] - c[0], p[1] - c[1]), p }));
  const conflicts = new Set();
  for (let it = 0; it < iters; it++) {
    let moved = false, inserted = false;
    const ang = V.map(v => Math.atan2(v.z - c[1], v.x - c[0]));
    for (const p of P) {
      let i = V.length - 1;
      for (let k = 0; k < V.length; k++) if (ang[k] <= p.a) i = k;
      const j = (i + 1) % V.length;
      const ax = V[i].x - c[0], az = V[i].z - c[1], ex = V[j].x - V[i].x, ez = V[j].z - V[i].z;
      const den = Math.cos(p.a) * ez - Math.sin(p.a) * ex;
      if (Math.abs(den) < 1e-9) continue;
      const sd = (ax * ez - az * ex) / den;
      if (sd >= p.d + 0.01) continue;
      if (V[i].fixed && V[j].fixed) { conflicts.add(p.p); continue; }
      if (V[i].fixed || V[j].fixed) {
        const rr = p.d + 0.6;
        V.splice(j === 0 ? V.length : j, 0, { x: c[0] + Math.cos(p.a) * rr, z: c[1] + Math.sin(p.a) * rr, fixed: false, gate: null });
        inserted = true; break;
      }
      const f = Math.min(1.6, Math.max(1.002, (p.d + 0.05) / Math.max(0.1, sd)));
      for (const v of [V[i], V[j]]) { v.x = c[0] + (v.x - c[0]) * f; v.z = c[1] + (v.z - c[1]) * f; }
      moved = true;
    }
    if (inserted) { sortRing(V, c); continue; }
    if (!moved) break;
  }
  return [...conflicts];
}
/** Free corners closer than `gap` to the next one are dropped while everything stays inside (towers would overlap). */
function tidyRing(V, c, pts, gap) {
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < V.length && V.length > 5; i++) {
    const v = V[i], nb = [V[(i + V.length - 1) % V.length], V[(i + 1) % V.length]];
    if (v.fixed || !nb.some(o => dist([v.x, v.z], [o.x, o.z]) < gap)) continue;
    const W = V.filter((_, k) => k !== i), poly = W.map(o => [o.x, o.z]);
    if (pts.every(p => insidePoly(poly, ...p))) { V.splice(i, 1); i--; }
  }
}
const sortRing = (V, c) => V.sort((a, b) => Math.atan2(a.z - c[1], a.x - c[0]) - Math.atan2(b.z - c[1], b.x - c[0]));

/**
 * The town wall's line round a cloud of points that must be inside: one corner per angle step at the farthest point
 * that way, pushed out at random (jitter) and up the slope (high ground), smoothed, straight runs merged, then pushed
 * out again until nothing is outside. Returns { c, V: [{ x, z }] } anticlockwise (seen with +x right, +z up).
 */
export function outlineRing(pts, O, R, g = null, minEdge = 10) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const c = [(x0 + x1) / 2, (z0 + z1) / 2];
  const maxD = Math.max(8, ...pts.map(p => dist(p, c)));
  const N = Math.max(16, Math.min(120, Math.round(TAU * maxD / O.step)));
  const r = new Array(N).fill(0);
  for (const p of pts) {
    const a = Math.atan2(p[1] - c[1], p[0] - c[0]), d = dist(p, c), k0 = Math.round((a + PI) / TAU * N);
    for (let k = k0 - 1; k <= k0 + 1; k++) { const i = ((k % N) + N) % N, θ = -PI + i * TAU / N; let da = Math.abs(a - θ) % TAU; if (da > PI) da = TAU - da; if (da <= 1.5 * TAU / N) r[i] = Math.max(r[i], d * Math.cos(Math.min(da, 1.2))); }
  }
  const mean = r.filter(v => v > 0).reduce((s, v, _, A) => s + v / A.length, 0) || maxD;
  for (let i = 0; i < N; i++) if (!r[i]) r[i] = mean * 0.6;
  // up the slope: each corner may slide outward onto higher ground; then a random push out (never in)
  for (let i = 0; i < N; i++) {
    const θ = -PI + i * TAU / N, ux = Math.cos(θ), uz = Math.sin(θ);
    if (g && O.highGround > 0) {
      let best = 0, bs = -Infinity;
      for (let k = 0; k <= O.highGround; k += 1) { const s = g(c[0] + ux * (r[i] + k), c[1] + uz * (r[i] + k)) * O.highPull - k * 0.1; if (s > bs + 1e-6) { bs = s; best = k; } }
      r[i] += best;
    }
    r[i] += R() * O.jitter * O.slack;
  }
  for (let s = 0; s < O.smooth; s++) { const o = r.slice(); for (let i = 0; i < N; i++) r[i] = (o[(i + N - 1) % N] + 2 * o[i] + o[(i + 1) % N]) / 4; }
  const V = r.map((d, i) => { const θ = -PI + i * TAU / N; return { x: c[0] + Math.cos(θ) * d, z: c[1] + Math.sin(θ) * d }; });
  enforce(V, c, pts);
  simplifyRing(V, O.simplify, minEdge);
  enforce(V, c, pts);
  return { c, V };
}
/** Drop corners that sit within `tol` of a straight run, and corners that make a run shorter than `minEdge`. */
function simplifyRing(V, tol, minEdge) {
  for (;;) {
    if (V.length <= 5) return;
    let best = -1, bs = Infinity;
    for (let i = 0; i < V.length; i++) {
      if (V[i].fixed) continue;
      const a = V[(i + V.length - 1) % V.length], b = V[(i + 1) % V.length], p = [V[i].x, V[i].z];
      const dev = segDist(p, [a.x, a.z], [b.x, b.z])[0], short = Math.min(dist(p, [a.x, a.z]), dist(p, [b.x, b.z])) < minEdge;
      const s = short ? dev - 1000 : dev;
      if (s < bs) { bs = s; best = i; }
    }
    if (best < 0 || bs >= tol) return;
    V.splice(best, 1);
  }
}

// ---------------------------------------------------------------- parts (world frame) and colliders
function sinkOf() {
  const parts = [], boxes = [];
  const P = {
    parts, boxes,
    box(w, h, d, x, y, z, yaw, m, t, tag, extra) { if (w <= 0 || h <= 0 || d <= 0) return; parts.push({ s: 'box', w: r3(w), h: r3(h), d: r3(d), p: [r3(x), r3(y), r3(z)], r: [0, r3(yaw), 0], m, t, tag, ...extra }); },
    /** a box from y0 to y1 */
    col(w, y0, y1, d, x, z, yaw, m, t, tag, extra) { P.box(w, y1 - y0, d, x, (y0 + y1) / 2, z, yaw, m, t, tag, extra); },
    cyl(rt, rb, y0, y1, n, x, z, m, t, tag, extra) { if (y1 - y0 <= 0) return; parts.push({ s: 'cyl', rt: r3(rt), rb: r3(rb), h: r3(y1 - y0), n, p: [r3(x), r3((y0 + y1) / 2), r3(z)], m, t, tag, ...extra }); },
    cone(rb, h, n, x, y0, z, yaw, m, t, tag, extra) { parts.push({ s: 'cone', rb: r3(rb), h: r3(h), n, p: [r3(x), r3(y0 + h / 2), r3(z)], r: [0, r3(yaw), 0], m, t, tag, ...extra }); },
    quad(w, h, x, y, z, yaw, m, t, tag) { parts.push({ s: 'quad', w: r3(w), h: r3(h), p: [r3(x), r3(y), r3(z)], r: [0, r3(yaw), 0], m, t, tag }); },
    blob(rad, x, y, z, m, t, tag, sc) { parts.push({ s: 'blob', rad: r3(rad), p: [r3(x), r3(y), r3(z)], m, t, tag, ...(sc ? { sc } : {}) }); },
    /** an outline [[u, y]…] stood along (ux, uz) from `at`, `thick` across, `off` metres to the outside (+normal) */
    prism(pts, thick, at, yaw, m, t, tag, extra) {
      const clean = [];
      for (const [u, y] of pts) { const q = [r3(u), r3(y)], l = clean[clean.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) clean.push(q); }
      while (clean.length > 3 && clean[0][0] === clean.at(-1)[0] && clean[0][1] === clean.at(-1)[1]) clean.pop();
      if (clean.length < 3) return;
      parts.push({ s: 'prism', pts: clean, h: r3(thick), p: [r3(at[0]), 0, r3(at[1])], r: [-PI / 2, r3(yaw), 0], m, t, tag, ...extra });
    },
    collide(kind, at, w, d, yaw, y0, y1, extra) { boxes.push({ kind, at: [r3(at[0]), r3(at[1])], w: r3(w), d: r3(d), yaw: r3(yaw), y0: r3(y0), y1: r3(y1), ...extra }); },
  };
  return P;
}

/** ground over a rectangle (u along, v across a frame) → [min, max] */
function groundSpan(g, at, ux, uz, u0, u1, v0, v1, step = 1) {
  let lo = Infinity, hi = -Infinity;
  const nu = Math.max(1, Math.ceil((u1 - u0) / step)), nv = Math.max(1, Math.ceil((v1 - v0) / step));
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) {
    const u = lerp(u0, u1, i / nu), v = lerp(v0, v1, k / nv), y = g(at[0] + ux * u + uz * v, at[1] + uz * u - ux * v);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return [lo, hi];
}
const groundDisc = (g, x, z, r) => { let lo = g(x, z), hi = lo; for (let i = 0; i < 12; i++) for (const k of [0.5, 1]) { const y = g(x + Math.cos(i * TAU / 12) * r * k, z + Math.sin(i * TAU / 12) * r * k); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };
/** a style's tower radius (a timber tower's half size) */
const towerR = st => (st.kind === 'palisade' ? st.tower.size / 2 : st.tower.r);
const qUp = (v, q) => Math.ceil(v / q - 1e-6) * q;

// ---------------------------------------------------------------- a ring of wall: towers, runs, gatehouses, stairs
/**
 * nodes: [{ x, z, gate: index|null }] anticlockwise; gates: [{ at, f (facing out), road }]. Builds every part into P and
 * returns { towers, walk, stairs, gates }.
 */
function buildRing(nodes, gates, st, ctx, ringName) {
  const { P, g, R } = ctx, W = st.wall, T = st.tower, palisade = st.kind === 'palisade', ruin = st.ruin || null;
  const n = nodes.length, out = { towers: [], walk: [], stairs: [], gates: [] };
  // each corner's tower: round or square, turned to the bisector of its two runs
  for (let i = 0; i < n; i++) {
    const v = nodes[i], a = nodes[(i + n - 1) % n], b = nodes[(i + 1) % n];
    const d0 = norm([v.x - a.x, v.z - a.z]), d1 = norm([b.x - v.x, b.z - v.z]), t = norm([d0[0] + d1[0], d0[1] + d1[1]]);
    v.out = norm([t[1], -t[0]]);                                         // outward (anticlockwise ring: right of the run)
    v.yaw = yawOf(t[0], t[1]);
    if (v.gate != null) { v.round = gates[v.gate].round; v.yaw = gates[v.gate].yawX; }
    else v.round = !palisade && R() < T.round;
    v.half = palisade ? T.size / 2 : v.round ? T.r : T.r * 0.92;
    v.sides = palisade ? 4 : T.sides;
  }
  const lat = palisade ? W.thick / 2 + W.rails.d : W.thick / 2 + W.base.out;
  /** how far a run may reach into a tower along dir with its corners still 0.2 m inside it */
  const reach = (v, dir) => {
    if (v.round) { const rin = v.half * Math.cos(PI / v.sides) - 0.25; return Math.max(0, Math.sqrt(Math.max(0, rin * rin - lat * lat)) - 0.05); }
    const δ = yawOf(dir[0], dir[1]) - v.yaw, c = Math.cos(δ), s = Math.sin(δ), lim = v.half - 0.2;
    for (let r = v.half; r > 0; r -= 0.05) { if ([lat, -lat].every(l => Math.abs(r * c - l * s) <= lim && Math.abs(r * s + l * c) <= lim)) return r; }
    return 0;
  };
  const surface = (v, dir) => {
    if (v.round) return v.half;
    const δ = yawOf(dir[0], dir[1]) - v.yaw; return Math.min(v.half * 1.42, v.half / Math.max(Math.abs(Math.cos(δ)), Math.abs(Math.sin(δ))));
  };
  const runs = [];
  for (let i = 0; i < n; i++) {
    const a = nodes[i], b = nodes[(i + 1) % n];
    if (a.gate != null && a.gate === b.gate) continue;                // the gatehouse spans this one
    const dir = norm([b.x - a.x, b.z - a.z]), ra = reach(a, dir), rb = reach(b, [-dir[0], -dir[1]]);
    const A = [a.x + dir[0] * ra, a.z + dir[1] * ra], B = [b.x - dir[0] * rb, b.z - dir[1] * rb], L = dist(A, B);
    const sk0 = surface(a, dir) - ra, sk1 = surface(b, [-dir[0], -dir[1]]) - rb;
    if (L - sk0 - sk1 < 0.4) { runs.push({ i, a, b, skip: true }); continue; }
    const run = (palisade ? palisadeRun : stoneRun)(ctx, st, A, B, sk0, sk1);
    Object.assign(run, { i, a, b, A, B, L, sk0, sk1, dir });
    runs.push(run);
    out.walk.push(...run.walk);
  }
  // towers: as tall as the wall beside them plus `up`
  for (let i = 0; i < n; i++) {
    const v = nodes[i]; if (v.gate != null) continue;
    const adj = runs.filter(r => !r.skip && (r.a === v || r.b === v)).map(r => (r.a === v ? r.top0 : r.top1));
    const [lo, hi] = groundDisc(g, v.x, v.z, v.half * (1 + (T.batter || 0)));
    const top = Math.max(hi + W.h, ...adj) + T.up;
    const t = (palisade ? timberTower : stoneTower)(ctx, st, v, lo, hi, top, ringName);
    out.towers.push(t);
  }
  // gatehouses
  for (const G of gates) out.gates.push((palisade ? timberGate : stoneGate)(ctx, st, G, nodes, ringName, out.towers));
  // steps up inside: beside every gate and at every `every`-th tower
  const S = st.stairs;
  runs.forEach((run, k) => {
    if (run.skip) return;
    const byGate = run.a.gate != null || run.b.gate != null, every = k % S.every === 0;
    if (!byGate && !every) return;
    const s = stairsUp(ctx, st, run, run.a.gate != null ? 0 : 1) || stairsUp(ctx, st, run, run.a.gate != null ? 1 : 0);
    if (s) out.stairs.push(s);
  });
  return out;
}

/** a stone run between two towers: stepped wall body, base course, parapet with merlons, walk; ruins break it */
function stoneRun(ctx, st, A, B, sk0, sk1) {
  const { P, g, R } = ctx, W = st.wall, ruin = st.ruin;
  const L = dist(A, B), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, yaw = yawOf(ux, uz), nx = uz, nz = -ux;
  const at = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
  const lat = W.thick / 2 + W.base.out, nP = Math.max(1, Math.ceil(L / W.stepLen)), pieces = [];
  for (let i = 0; i < nP; i++) {
    const u0 = L * i / nP, u1 = L * (i + 1) / nP;
    const [lo, hi] = groundSpan(g, A, ux, uz, u0, u1, -lat, lat);
    const p = { u0, u1, lo, hi, top: qUp(hi + W.h, W.stepQ), bot: lo - W.down, state: 'whole', jag: null };
    if (ruin) {
      if (i > 0 && i < nP - 1 && nP > 3 && R() < ruin.gap) p.state = 'gap';
      else if (R() < ruin.broken) { p.state = 'broken'; p.top = Math.max(hi + 1.4, p.top - W.h * lerp(ruin.drop[0], ruin.drop[1], R())); p.jag = [R(), R(), R()].map(v => (v - 0.5) * 1.6); }
    }
    pieces.push(p);
  }
  // body + base course: one piece per unbroken stretch (no joints to flicker)
  const groups = [];
  for (const p of pieces) { if (p.state === 'gap') { groups.push(null); continue; } const l = groups[groups.length - 1]; if (l) l.push(p); else groups.push([p]); }
  for (const grp of groups) {
    if (!grp) continue;
    const top = [], bot = [], base = [], bb = [];
    for (const p of grp) {
      if (p.jag) { const m = (p.u0 + p.u1) / 2; top.push([p.u0, p.top + p.jag[0]], [lerp(p.u0, m, 0.6), p.top + p.jag[1]], [lerp(m, p.u1, 0.4), p.top - Math.abs(p.jag[2])], [p.u1, p.top + p.jag[0] * 0.5]); }
      else top.push([p.u0, p.top], [p.u1, p.top]);
      bot.push([p.u0, p.bot], [p.u1, p.bot]);
      base.push([p.u0, p.hi + W.base.h], [p.u1, p.hi + W.base.h]);
    }
    const mid = at(0, 0);
    P.prism([...top, ...bot.reverse()], W.thick, mid, yaw, W.look, W.tint, 'wall body', { top: W.walk });
    P.prism([...base, ...grp.map(p => [[p.u0, p.bot], [p.u1, p.bot]]).flat().reverse()], W.thick + 2 * W.base.out, mid, yaw, W.base.look, W.base.tint, 'wall base');
  }
  // parapet (outer face flush with the wall's) + merlons, over whole pieces only
  const Pa = W.parapet, M = W.merlon, off = W.thick / 2 - Pa.d / 2;
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const top = run.flatMap(p => [[p.u0, p.top + Pa.h], [p.u1, p.top + Pa.h]]), bot = run.flatMap(p => [[p.u0, p.top], [p.u1, p.top]]).reverse();
    P.prism([...top, ...bot], Pa.d, at(0, off), yaw, W.look, Pa.tint, 'parapet', { top: W.walk });
    run = [];
  };
  for (const p of pieces) { if (p.state === 'whole') run.push(p); else flush(); }
  flush();
  const pitch = M.w + M.gap;
  for (let u = sk0 + 0.15 + M.w / 2; u <= L - sk1 - 0.15 - M.w / 2; u += pitch) {
    const p = pieces.find(q => u >= q.u0 && u <= q.u1);
    if (!p || p.state !== 'whole') continue;
    // never astride a step (it would float over the lower piece)
    const i = pieces.indexOf(p), prev = pieces[i - 1], next = pieces[i + 1];
    if ((u - M.w / 2 < p.u0 && prev && prev.top !== p.top) || (u + M.w / 2 > p.u1 && next && next.top !== p.top)) continue;
    if ((u - M.w / 2 < p.u0 && prev && prev.state !== 'whole') || (u + M.w / 2 > p.u1 && next && next.state !== 'whole')) continue;
    if (ruin && R() < ruin.merlonLoss) continue;
    const [x, z] = at(u, off);
    P.col(M.w, p.top + Pa.h, p.top + Pa.h + M.h, Pa.d, x, z, yaw, W.look, Pa.tint, 'merlon');
  }
  // colliders: one per standing piece; breaches are open
  for (const p of pieces) {
    if (p.state === 'gap') continue;
    const [x, z] = at((p.u0 + p.u1) / 2, 0);
    P.collide('wall', [x, z], p.u1 - p.u0, W.thick + 2 * W.base.out, yaw, p.bot, p.top + (p.state === 'whole' ? Pa.h + M.h : 1));
  }
  // ruins: rubble in each breach and at the foot of broken pieces, ivy on the outside
  if (ruin) for (const p of pieces) {
    if (p.state !== 'whole') for (let k = 0; k < (p.state === 'gap' ? ruin.rubble : Math.ceil(ruin.rubble / 2)); k++) {
      const u = lerp(p.u0, p.u1, R()), v = (R() - 0.5) * (W.thick + 3), [x, z] = at(u, v), rad = 0.35 + R() * 0.55;
      P.blob(rad, x, g(x, z) + rad * 0.25, z, R() < 0.5 ? W.look : W.base.look, W.tint, 'rubble', [1, 0.6, 1]);
    }
    if (p.state !== 'gap' && R() < ruin.ivy) {
      const u = lerp(p.u0 + 0.8, p.u1 - 0.8, R()), h = 1.6 + R() * Math.max(0.5, p.top - p.hi - 3), [x, z] = at(u, W.thick / 2 + 0.03);
      P.quad(1.4 + R() * 1.4, h, x, p.hi + h / 2 + 0.2, z, Math.atan2(nx, nz), 'ivy', '#ffffff', 'ivy');
    }
  }
  // the walk: a line along the middle of the walkway, split at breaches and broken pieces
  const walk = [];
  let line = [];
  const wv = -Pa.d / 2;
  for (const p of pieces) {
    if (p.state !== 'whole') { if (line.length > 1) walk.push(line); line = []; continue; }
    const u0 = Math.max(p.u0, sk0), u1 = Math.min(p.u1, L - sk1);
    if (u1 <= u0) continue;
    for (const u of [u0, u1]) { const [x, z] = at(u, wv); line.push([r3(x), r3(p.top), r3(z)]); }
  }
  if (line.length > 1) walk.push(line);
  return { pieces, walk, top0: pieces[0].top, top1: pieces[nP - 1].top, walkY: u => (pieces.find(q => u >= q.u0 - 1e-6 && u <= q.u1 + 1e-6) || pieces[0]).top, ux, uz, yaw, at };
}

/** a timber run: pointed stakes each on its own ground, two rails, a plank walkway on posts behind */
function palisadeRun(ctx, st, A, B, sk0, sk1) {
  const { P, g, R } = ctx, W = st.wall, ruin = st.ruin;
  const L = dist(A, B), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, yaw = yawOf(ux, uz), nx = uz, nz = -ux;
  const at = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
  const nP = Math.max(1, Math.ceil(L / W.stepLen)), pieces = [], Wk = W.walk, rail = W.rails;
  for (let i = 0; i < nP; i++) {
    const u0 = L * i / nP, u1 = L * (i + 1) / nP;
    const [lo, hi] = groundSpan(g, A, ux, uz, u0, u1, -(W.thick / 2 + Wk.w + 0.3), W.thick / 2);
    const p = { u0, u1, lo, hi, top: hi + W.h, deck: qUp(hi + W.h - Wk.below, W.stepQ), state: ruin && i > 0 && i < nP - 1 && R() < ruin.gap ? 'gap' : 'whole' };
    pieces.push(p);
  }
  const sd = W.thick, r0 = sd / 2;
  let maxTop = -Infinity;
  for (let u = Math.max(r0, sk0 - r0); u <= L - Math.max(r0, sk1 - r0) + 1e-6; u += sd * 0.88) {                // (stakes touch: no daylight between them)
    const p = pieces.find(q => u >= q.u0 - 1e-6 && u <= q.u1 + 1e-6); if (!p || p.state === 'gap') continue;
    const [x, z] = at(u, 0), [lo, hi] = groundDisc(g, x, z, r0);
    const top = hi + W.h + (R() - 0.5) * W.vary, rr = r0 * (0.96 + R() * 0.12);
    P.cyl(rr, rr, lo - W.down, top, W.sides, x, z, W.look, W.tint, 'stake');
    P.cone(rr, W.tip, W.sides, x, top, z, 0, W.look, W.tint, 'stake tip');
    p.stakeTop = Math.max(p.stakeTop ?? -Infinity, top + W.tip); maxTop = Math.max(maxTop, top);
  }
  for (const p of pieces) {
    if (p.state === 'gap') continue;
    const len = p.u1 - p.u0, mid = (p.u0 + p.u1) / 2;
    for (const h of rail.at) { const [x, z] = at(mid, -(W.thick / 2 + rail.d / 2)); P.box(len, rail.h, rail.d, x, p.lo + h, z, yaw, W.look, rail.tint, 'rail'); }
    // the walkway: planks on a post at its far edge, at the stepped deck height
    const [dx, dz] = at(mid, -(W.thick / 2 + rail.d + Wk.w / 2));
    P.box(len, 0.14, Wk.w, dx, p.deck - 0.07, dz, yaw, Wk.look, Wk.tint, 'walkway', { top: [Wk.look, Wk.tint] });
    const [px, pz] = at(p.u0 + Wk.post, -(W.thick / 2 + rail.d + Wk.w - Wk.post / 2));
    P.col(Wk.post, g(px, pz) - 0.3, p.deck - 0.14, Wk.post, px, pz, yaw, W.look, rail.tint, 'walk post');
    P.collide('post', [px, pz], Wk.post, Wk.post, yaw, g(px, pz) - 0.3, p.deck);
    const [cx, cz] = at(mid, 0);
    P.collide('wall', [cx, cz], len, W.thick + 2 * rail.d, yaw, p.lo - W.down, p.stakeTop ?? p.top);
  }
  const walk = [];
  let line = [];
  for (const p of pieces) {
    if (p.state === 'gap') { if (line.length > 1) walk.push(line); line = []; continue; }
    const u0 = Math.max(p.u0, sk0), u1 = Math.min(p.u1, L - sk1);
    if (u1 <= u0) continue;
    for (const u of [u0, u1]) { const [x, z] = at(u, -(W.thick / 2 + rail.d + Wk.w / 2)); line.push([r3(x), r3(p.deck), r3(z)]); }
  }
  if (line.length > 1) walk.push(line);
  const top = Math.max(maxTop, pieces[0].top);
  return { pieces, walk, top0: top, top1: top, walkY: u => (pieces.find(q => u >= q.u0 - 1e-6 && u <= q.u1 + 1e-6) || pieces[0]).deck, ux, uz, yaw, at, palisade: true };
}

/** a flight of steps up the inside face of a run to its walk; from = 0 starts by the run's first tower */
function stairsUp(ctx, st, run, from) {
  const { P, g } = ctx, W = st.wall, S = st.stairs, pal = !!run.palisade;
  const v = pal ? -(W.thick / 2 + W.rails.d + W.walk.w + S.w / 2) : -(W.thick / 2 + S.w / 2 - 0.05);
  const sgn = from === 0 ? 1 : -1, uStart = from === 0 ? run.sk0 + 0.6 : run.L - run.sk1 - 0.6;
  const gAt = u => { const a = run.at(u, v - S.w / 2), b = run.at(u, v + S.w / 2), c = run.at(u, v); return Math.max(g(...a), g(...b), g(...c)); };
  // where the flight lands decides its height: walk out until the steps reach the walk
  const g0 = gAt(uStart);
  let nSteps = 0, yTop = 0;
  for (let k = 1; k < 80; k++) { const uEnd = uStart + sgn * k * S.tread; yTop = run.walkY(uEnd); if ((yTop - g0) / k <= S.rise) { nSteps = k; break; } }
  const uEnd = uStart + sgn * nSteps * S.tread;
  if (!nSteps || (from === 0 ? uEnd > run.L - run.sk1 - 0.3 : uEnd < run.sk0 + 0.3)) return null;
  const top = [], bot = [];
  let y = g0, lo = Infinity;
  for (let k = 0; k < nSteps; k++) {
    const ua = uStart + sgn * k * S.tread, ub = ua + sgn * S.tread, gm = Math.max(gAt(ua), gAt(ub));
    y = k === nSteps - 1 ? yTop : Math.max(y, gm + 0.12, g0 + (yTop - g0) * (k + 1) / nSteps);
    y = Math.min(y, yTop);
    top.push([ua, y], [ub, y]);
    lo = Math.min(lo, g(...run.at(ua, v)), g(...run.at(ub, v)));
  }
  bot.push([uEnd, lo - 0.4], [uStart, lo - 0.4]);
  P.prism([...top, ...bot], S.w, run.at(0, v), run.yaw, S.look, S.tint, 'stairs', { top: [S.look, S.tint] });
  const [fx, fz] = run.at(uStart, v), [tx, tz] = run.at(uEnd, v);
  return { pts: [[r3(fx), r3(g0), r3(fz)], [r3(tx), r3(yTop), r3(tz)]], width: S.w };
}

/** slits on the faceted round tower face nearest `dir`, at heights hs */
function towerSlits(P, v, r, sides, hs, dir) {
  const want = Math.atan2(dir[0], dir[1]);                             // cylTris puts its corners at (sin a, cos a)
  const k = Math.round((want / TAU) * sides - 0.5), a = (k + 0.5) / sides * TAU, d = r * Math.cos(PI / sides) + 0.03;
  for (const h of hs) P.quad(0.28, 1.3, v.x + Math.sin(a) * d, h, v.z + Math.cos(a) * d, a, 'iron', '#1d1915', 'slit');
}

/** a stone tower (round with a batter and a corbel ring, or square), open battlements or a roof; ruins lose their top */
function stoneTower(ctx, st, v, lo, hi, top, ring, extraUp = 0, noRoof = false) {
  const { P, R } = ctx, T = st.tower, W = st.wall, M = W.merlon, ruin = st.ruin;
  const bot = lo - W.down;
  let t = top + extraUp, broken = false;
  if (ruin && R() < ruin.towerBroken) { broken = true; t = Math.max(hi + W.h * 0.5, t - (T.up + W.h * 0.4) * (0.4 + R() * 0.6)); }
  const roofed = !broken && R() < T.roof && !noRoof, bo = T.band.out, half = v.half;
  if (v.round) {
    const r = half;
    P.cyl(r, r * (1 + T.batter), bot, hi + T.batterH, T.sides, v.x, v.z, T.look, T.tint, 'tower batter');
    P.cyl(r, r, bot, broken ? t : t - 0.05, T.sides, v.x, v.z, T.look, T.tint, 'tower', { top: W.walk });
    if (!broken) {
      P.cyl(r + bo, r + bo, t - T.band.h, t, T.sides, v.x, v.z, T.look, T.tint, 'tower band', { top: W.walk });
      if (roofed) P.cone(r + bo + T.overhang, T.roofH, T.sides, v.x, t, v.z, 0, T.roofLook, T.roofTint, 'tower roof', { under: 'planks' });
      else {
        const rr = r + bo - W.parapet.d / 2, k = Math.max(6, Math.floor(TAU * rr / (M.w + M.gap)));
        for (let i = 0; i < k; i++) {
          if (ruin && R() < ruin.merlonLoss) continue;
          const a = i / k * TAU;
          P.col(M.w, t, t + M.h, W.parapet.d, v.x + Math.cos(a) * rr, v.z + Math.sin(a) * rr, yawOf(-Math.sin(a), Math.cos(a)), T.look, T.tint, 'merlon');
        }
      }
    } else for (let i = 0; i < 4; i++) { const a = R() * TAU, rr = r * 0.7; P.blob(0.5 + R() * 0.4, v.x + Math.cos(a) * rr, t + 0.2, v.z + Math.sin(a) * rr, T.look, T.tint, 'rubble', [1, 0.7, 1]); }
    const hs = []; for (let k = 0; k < T.slits; k++) hs.push(lerp(hi + 2.4, (broken ? t : t - T.band.h) - 1.4, (k + 0.5) / T.slits));
    towerSlits(P, v, r, T.sides, hs.filter(h => h < (broken ? t - 1 : t)), v.out);
    P.collide('tower', [v.x, v.z], 2 * r * 0.8, 2 * r * 0.8, 0, bot, t + (roofed ? T.roofH : broken ? 0.5 : M.h), { r: r3(r * (1 + T.batter)) });
  } else {
    const s = 2 * half, y = v.yaw;
    P.col(s * (1 + T.batter), bot, hi + T.batterH, s * (1 + T.batter), v.x, v.z, y, T.look, T.tint, 'tower batter');
    P.col(s, bot, broken ? t : t - 0.05, s, v.x, v.z, y, T.look, T.tint, 'tower', { top: W.walk });
    if (!broken) {
      P.col(s + 2 * bo, t - T.band.h, t, s + 2 * bo, v.x, v.z, y, T.look, T.tint, 'tower band', { top: W.walk });
      if (roofed) P.cone((s / 2 + bo + T.overhang) * Math.SQRT2, T.roofH, 4, v.x, t, v.z, y + PI / 4, T.roofLook, T.roofTint, 'tower roof', { under: 'planks' });
      else rimMerlons(P, [v.x, v.z], y, s / 2 + bo, W.parapet.d, t, M, T.look, T.tint, ruin, R);
    }
    // slits on the face that looks out
    const fc = Math.cos(y), fs = Math.sin(y), faces = [[0, -1], [0, 1], [1, 0], [-1, 0]].map(([lx, lz]) => [lx * fc + lz * fs, -lx * fs + lz * fc]);
    const f = faces.reduce((b, q) => (q[0] * v.out[0] + q[1] * v.out[1] > b[0] * v.out[0] + b[1] * v.out[1] ? q : b));
    for (let k = 0; k < T.slits; k++) { const h = lerp(hi + 2.4, (broken ? t : t - T.band.h) - 1.4, (k + 0.5) / T.slits); if (h < t - 1) P.quad(0.28, 1.3, v.x + f[0] * (half + 0.03), h, v.z + f[1] * (half + 0.03), Math.atan2(f[0], f[1]), 'iron', '#1d1915', 'slit'); }
    P.collide('tower', [v.x, v.z], s * (1 + T.batter), s * (1 + T.batter), y, bot, t + (roofed ? T.roofH : M.h));
  }
  return { at: [r3(v.x), r3(v.z)], r: r3(half), round: v.round, y0: r3(bot), y1: r3(t), ring, roofed, broken };
}
/** merlons round the rim of a square top (half = outer half-size), corners counted once */
function rimMerlons(P, at, yaw, half, d, y, M, look, tint, ruin, R, skipCorner = 0) {
  if (!M || M.w <= 0.05) return;
  const pitch = M.w + M.gap;
  for (const side of [0, 1, 2, 3]) {
    const along = side < 2, sgn = side % 2 ? 1 : -1, lim = along ? half : half - d;
    const n = Math.max(1, Math.floor((2 * lim - M.w) / pitch) + 1), span = (n - 1) * pitch;
    for (let k = 0; k < n; k++) {
      const u = -span / 2 + k * pitch;
      if (skipCorner && Math.abs(u) > half - skipCorner) continue;
      if (ruin && R() < ruin.merlonLoss) continue;
      const lx = along ? u : sgn * (half - d / 2), lz = along ? sgn * (half - d / 2) : u, [x, z] = toW(at, yaw, lx, lz);
      P.col(along ? M.w : d, y, y + M.h, along ? d : M.w, x, z, yaw, look, tint, 'merlon');
    }
  }
}

/** a timber tower: plank-walled base, corner posts, an overhanging platform with a plank rail, a roof on the posts */
function timberTower(ctx, st, v, lo, hi, top, ring, noRoof = false) {
  const { P, R } = ctx, T = st.tower, W = st.wall, s = T.size, y = v.yaw, bot = lo - W.down;
  const floor = top - T.rail, ov = 0.45, roofed = R() < T.roof && !noRoof;
  P.col(s, bot, floor - 0.25, s, v.x, v.z, y, T.look, T.tint, 'tower');
  P.col(s + 2 * ov, floor - 0.25, floor, s + 2 * ov, v.x, v.z, y, T.look, T.frameTint, 'tower deck', { top: [T.look, T.tint] });
  // the platform rail: four plank walls, front / back full width, the sides between them
  const H = s / 2 + ov, d = 0.14;
  for (const [lx, lz, w, dd] of [[0, -H + d / 2, 2 * H, d], [0, H - d / 2, 2 * H, d], [-H + d / 2, 0, d, 2 * H - 2 * d], [H - d / 2, 0, d, 2 * H - 2 * d]]) {
    const [x, z] = toW([v.x, v.z], y, lx, lz); P.col(w, floor, floor + T.rail, dd, x, z, y, T.look, T.tint, 'tower rail');
  }
  const postTop = roofed ? floor + T.clear : floor + T.rail;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [x, z] = toW([v.x, v.z], y, sx * (s / 2 - T.post / 2 + 0.06), sz * (s / 2 - T.post / 2 + 0.06));
    P.col(T.post, bot, floor - 0.25, T.post, x, z, y, 'timber', T.frameTint, 'tower post');
    const [ux, uz] = toW([v.x, v.z], y, sx * (H - d - T.post / 2), sz * (H - d - T.post / 2));
    P.col(T.post, floor, postTop, T.post, ux, uz, y, 'timber', T.frameTint, 'tower post');
  }
  if (roofed) P.cone((H + T.overhang) * Math.SQRT2, T.roofH, 4, v.x, postTop, v.z, y + PI / 4, T.roofLook, T.roofTint, 'tower roof', { under: 'planks' });
  P.collide('tower', [v.x, v.z], s + 0.12, s + 0.12, y, bot, postTop + (roofed ? T.roofH : 0));
  return { at: [r3(v.x), r3(v.z)], r: r3(s / 2), round: false, y0: r3(bot), y1: r3(postTop), ring, roofed, broken: false };
}

/** where a gatehouse's flank towers stand (local x across the road) */
function gateFlank(st) {
  const G = st.gate, T = st.tower;
  // (the towers stand beside the passage: a round tower's batter must not reach into it)
  return st.kind === 'palisade' ? G.width / 2 + G.jamb + T.size / 2 : G.width / 2 + G.jamb + T.r * (1 + T.batter) + 0.1;
}

/** a stone gatehouse: two flank towers, an arched passage block with battlements, open leaves, a raised portcullis */
function stoneGate(ctx, st, Gt, nodes, ring, towers) {
  const { P, g, R } = ctx, G = st.gate, W = st.wall, T = st.tower, ruin = st.ruin, f = Gt.f, c = Gt.at;
  const fo = gateFlank(st), hw = G.width / 2, gd = G.depth;
  const L = (lx, lz) => toW(c, f, lx, lz);
  const [lo, hi] = groundSpan(g, c, Math.cos(f), -Math.sin(f), -fo, fo, -gd / 2, gd / 2);
  const road = Math.max(...[-gd / 2, 0, gd / 2].flatMap(z => [-hw, 0, hw].map(x => g(...L(x, z)))));
  const bot = lo - W.down, topY = qUp(hi + W.h + G.up, W.stepQ), apex = road + G.height, spring = apex - hw;
  // the block: jambs and an arch cut out, outline across the road (x) and up (y), deep along the road
  const prof = [[-fo, bot], [-hw, bot], [-hw, spring]];
  for (let k = 1; k < 12; k++) { const a = PI - k / 12 * PI; prof.push([hw * Math.cos(a), spring + hw * Math.sin(a)]); }
  prof.push([hw, spring], [hw, bot], [fo, bot], [fo, topY], [-fo, topY]);
  P.prism(prof, gd, c, f, W.look, W.tint, 'gate block', { top: W.walk });
  // flank towers, a touch taller
  const flank = nodes.filter(v => v.gate === Gt.index);
  for (const v of flank) { const [tl, th] = groundDisc(g, v.x, v.z, v.half); towers.push(stoneTower(ctx, st, v, tl, th, topY, ring, G.towerUp)); }
  // battlements on both faces between the towers
  const M = W.merlon, pitch = M.w + M.gap, lim = fo - T.r * 0.9;
  for (const sz of [-1, 1]) for (let x = -lim + M.w / 2; x <= lim - M.w / 2 + 1e-6; x += pitch) {
    if (ruin && R() < ruin.merlonLoss) continue;
    const [px, pz] = L(x, sz * (gd / 2 - W.parapet.d / 2)); P.col(M.w, topY, topY + M.h, W.parapet.d, px, pz, f, W.look, W.parapet.tint, 'merlon');
  }
  // open leaves against the passage sides, the portcullis raised into the arch, a banner over the arch
  if (!(ruin && R() < ruin.leafLoss)) for (const sx of [-1, 1]) {
    const [x, z] = L(sx * (hw - 0.09), gd / 2 - 0.4 - hw / 2);
    P.col(0.14, road + 0.02, spring - 0.05, hw, x, z, f, 'door', G.leafTint, 'gate leaf');
    P.collide('gate leaf', [x, z], 0.14, hw, f, road, spring);
  }
  for (let b = 0; b < G.bars; b++) {
    const x = -hw + 0.25 + (G.width - 0.5) * b / Math.max(1, G.bars - 1), yt = spring + Math.sqrt(Math.max(0, hw * hw - x * x)) - 0.05;
    const [px, pz] = L(x, -gd / 2 + 0.7); P.col(0.12, spring - 0.6, yt, 0.12, px, pz, f, 'iron', G.barTint, 'portcullis');
  }
  { const [px, pz] = L(0, -gd / 2 + 0.7); P.col(G.width - 0.2, spring - 0.55, spring - 0.4, 0.14, px, pz, f, 'iron', G.barTint, 'portcullis'); }
  if (topY - apex > G.banner.h * 0.6 + 0.6) { const bh = Math.min(G.banner.h, topY - apex - 0.6), [px, pz] = L(0, -gd / 2 - 0.04); P.quad(G.banner.w, bh, px, apex + 0.3 + bh / 2, pz, f + PI, 'cloth', G.banner.tint, 'banner'); }
  // colliders: the jambs (the towers have their own); the opening is open
  for (const sx of [-1, 1]) { const [x, z] = L(sx * (hw + fo) / 2, 0); P.collide('gate', [x, z], fo - hw, gd, f, bot, topY + M.h); }
  const [ox, oz] = L(0, -gd / 2 - 2.5);
  return { at: [r3(ox), r3(oz)], facing: r3(f + PI), ring, width: G.width, centre: [r3(c[0]), r3(c[1])], opening: { kind: 'gate opening', at: [r3(c[0]), r3(c[1])], w: G.width, d: gd, yaw: r3(f), y0: r3(road), y1: r3(spring) } };
}

/** a timber gate: two timber towers, a plank fighting deck over the opening, plank leaves swung open */
function timberGate(ctx, st, Gt, nodes, ring, towers) {
  const { P, g, R } = ctx, G = st.gate, W = st.wall, T = st.tower, f = Gt.f, c = Gt.at, hw = G.width / 2, fo = gateFlank(st), gd = G.depth;
  const L = (lx, lz) => toW(c, f, lx, lz);
  const road = Math.max(...[-gd / 2, gd / 2].flatMap(z => [-hw, hw].map(x => g(...L(x, z)))));
  const deck = road + G.height;
  for (const v of nodes.filter(v => v.gate === Gt.index)) { const [tl, th] = groundDisc(g, v.x, v.z, v.half * 1.2); towers.push(timberTower(ctx, st, v, tl, th, Math.max(deck + T.rail + 0.6, th + W.h + T.up), ring)); }
  // the deck between the towers (a beam front and back, planks on top), with a plank breastwork outside
  const span = 2 * (fo - T.size / 2) + 0.3;
  P.col(span, deck, deck + G.deck, gd, ...L(0, 0), f, 'planks', W.walk.tint, 'gate deck', { top: ['planks', W.walk.tint] });
  for (const sz of [-1, 1]) P.col(span, deck - 0.4, deck, 0.3, ...L(0, sz * (gd / 2 - 0.15)), f, 'timber', W.rails.tint, 'gate beam');
  P.col(span, deck + G.deck, deck + G.deck + T.rail, 0.14, ...L(0, -gd / 2 + 0.07), f, T.look, T.tint, 'gate rail');
  // jambs: a timber post each side, from the ground to the deck
  for (const sx of [-1, 1]) {
    const [x, z] = L(sx * (hw + G.jamb / 2), 0), [jl] = groundDisc(g, x, z, G.jamb);
    P.col(G.jamb, jl - W.down, deck, gd, x, z, f, 'timber', T.frameTint, 'gate post');
    P.collide('gate', [x, z], G.jamb, gd, f, jl - W.down, deck);
    if (!(st.ruin && R() < st.ruin.leafLoss)) {
      const [lx, lz] = L(sx * (hw - 0.08), gd / 2 + hw / 2 - 0.2);
      P.col(0.12, road + 0.05, deck - 0.45, hw, lx, lz, f, 'door', G.leafTint, 'gate leaf');
      P.collide('gate leaf', [lx, lz], 0.12, hw, f, road, deck - 0.45);
    }
  }
  const [ox, oz] = L(0, -gd / 2 - 2.5);
  return { at: [r3(ox), r3(oz)], facing: r3(f + PI), ring, width: G.width, centre: [r3(c[0]), r3(c[1])], opening: { kind: 'gate opening', at: [r3(c[0]), r3(c[1])], w: G.width, d: gd, yaw: r3(f), y0: r3(road), y1: r3(deck) } };
}

// ---------------------------------------------------------------- gates into a ring
/** Where roads cross the ring: [{ at, out: unit vector out of the ring, road }] (a road that ends inside is carried on). */
function roadCrossings(V, c, roads, minGap) {
  const ring = V.map(v => [v.x, v.z]), hits = [];
  roads.forEach((rd, ri) => {
    let pts = rd.pts || [rd.from, rd.to];
    const found = [];
    const scan = P2 => { for (let k = 0; k < P2.length - 1; k++) for (let i = 0; i < ring.length; i++) { const h = segHit(P2[k], P2[k + 1], ring[i], ring[(i + 1) % ring.length]); if (h) { const d = norm([P2[k + 1][0] - P2[k][0], P2[k + 1][1] - P2[k][1]]), sgn = Math.sign(d[0] * (h.p[0] - c[0]) + d[1] * (h.p[1] - c[1])) || 1; found.push({ at: h.p, out: [d[0] * sgn, d[1] * sgn], road: ri, seg: k }); } } };
    scan(pts);
    if (!found.length && pts.length > 1 && !rd.inside) {            // (a street of the town's own network stays inside: no gate)
      // both ends inside (a street that stops short of the wall): carry each end on out of the ring
      for (const e of [[pts[1], pts[0]], [pts[pts.length - 2], pts[pts.length - 1]]]) {
        const d = norm([e[1][0] - e[0][0], e[1][1] - e[0][1]]);
        scan([e[1], [e[1][0] + d[0] * 2000, e[1][1] + d[1] * 2000]]);
      }
      for (const h of found) h.extended = true;
    }
    for (const h of found) if (!hits.some(o => dist(o.at, h.at) < minGap)) hits.push(h);
  });
  return hits;
}
/** Put a gatehouse at each crossing: its two flank towers become fixed ring corners, square to the road. */
function insertGates(V, c, hits, st, R, pts = null) {
  const fo = gateFlank(st), T = st.tower, clear = towerR(st) * 2 + 1.5;
  const gates = [];
  hits.forEach((h, gi) => {
    const f = Math.atan2(-h.out[0], -h.out[1]);                        // a house-style facing: its front (−z) looks out
    if (pts) {
      // slide the gatehouse out along its road until everything beside it is behind its inner face
      const reachX = fo + towerR(st) * 2, back = (st.gate.depth || 4) / 2 + 0.5, lx = Math.cos(f), lz = -Math.sin(f), ix = Math.sin(f), iz = Math.cos(f);
      for (let k = 0; k < 60; k++) {
        const at = [h.at[0] + h.out[0] * k, h.at[1] + h.out[1] * k];
        if (pts.every(p => { const dx = p[0] - at[0], dz = p[1] - at[1]; return Math.abs(dx * lx + dz * lz) > reachX || dx * ix + dz * iz >= back; })) { h.at = at; break; }
      }
    }
    const A = toW(h.at, f, -fo, 0), B = toW(h.at, f, fo, 0);
    const aA = Math.atan2(A[1] - c[1], A[0] - c[0]), aB = Math.atan2(B[1] - c[1], B[0] - c[0]);
    const lo = Math.min(aA, aB), hi = Math.max(aA, aB), wrap = hi - lo > PI;
    for (let i = V.length - 1; i >= 0; i--) {
      const v = V[i]; if (v.fixed) continue;
      const a = Math.atan2(v.z - c[1], v.x - c[0]), between = wrap ? a <= lo || a >= hi : a >= lo && a <= hi;
      if (between || dist([v.x, v.z], A) < clear || dist([v.x, v.z], B) < clear) V.splice(i, 1);
    }
    V.push({ x: A[0], z: A[1], fixed: true, gate: gi }, { x: B[0], z: B[1], fixed: true, gate: gi });
    gates.push({ index: gi, at: h.at, f, road: h.road, out: h.out, yawX: f, round: st.kind !== 'palisade' && R() < T.round, seg: h.seg, extended: !!h.extended });
  });
  sortRing(V, c);
  return gates;
}
/** Long runs get towers along them (every spacing[0]..spacing[1] m). */
function addSpacingTowers(V, st, R) {
  const [s0, s1] = st.tower.spacing, out = [];
  for (let i = 0; i < V.length; i++) {
    const a = V[i], b = V[(i + 1) % V.length];
    out.push(a);
    if (a.gate != null && a.gate === b.gate) continue;
    // as many towers as keep every gap between spacing[0] and spacing[1] (the count picked at random when several do)
    const L = dist([a.x, a.z], [b.x, b.z]), lo = Math.max(0, Math.ceil(L / s1) - 1), hi = Math.max(lo, Math.floor(L / s0) - 1);
    const m = lo + Math.floor(R() * (hi - lo + 1));
    for (let k = 1; k <= m; k++) out.push({ x: lerp(a.x, b.x, k / (m + 1)), z: lerp(a.z, b.z, k / (m + 1)), fixed: false, gate: null, spaced: true });
  }
  V.length = 0; V.push(...out);
}

// ---------------------------------------------------------------- the keep
/** A keep (square donjon with pilasters, string courses, a corbelled parapet, bartizans; or a round one) facing f. */
function describeKeep(ctx, K, at, f, shape, roofKind) {
  const { P, g, R } = ctx, ruin = ctx.ruin;
  const s = K.size, h2 = s / 2, L = (lx, lz) => toW(at, f, lx, lz), lyaw = a => f + a;
  const pl = K.plinth, [lo, hi] = groundSpan(g, at, Math.cos(f), -Math.sin(f), -h2 - pl.out, h2 + pl.out, -h2 - pl.out - K.stairW, h2 + pl.out);
  const floor = hi + 0.3, bot = lo - pl.down, bodyTop = floor + K.storeys * K.storeyH, bandTop = bodyTop + 0.06;
  const Pa = K.parapet, M = K.merlon, roof = ruin ? 'flat' : roofKind;
  const res = { at: [r3(at[0]), r3(at[1])], facing: r3(f), shape, roof, top: r3(bandTop + Pa.h), stairs: [] };
  if (shape === 'round') {
    const r = h2, n = 24;
    P.cyl(r + pl.out * 0.4, r + pl.out, bot, hi + pl.h, n, at[0], at[1], pl.look, pl.tint, 'keep plinth');
    P.cyl(r, r, bot, bodyTop, n, at[0], at[1], K.look, K.tint, 'keep');
    for (let k = 1; k < K.storeys; k++) P.cyl(r + K.course, r + K.course, floor + k * K.storeyH - 0.11, floor + k * K.storeyH + 0.11, n, at[0], at[1], K.look, K.pilaster.tint, 'keep course');
    P.cyl(r + K.band.out, r + K.band.out, bodyTop - K.band.h, bandTop + Pa.h, n, at[0], at[1], K.look, K.tint, 'keep parapet', { top: [K.look, K.tint] });
    if (M && M.w > 0.05) { const rr = r + K.band.out - Pa.d / 2, k = Math.floor(TAU * rr / (M.w + M.gap)); for (let i = 0; i < k; i++) { if (ruin && R() < ruin.merlonLoss) continue; const a = i / k * TAU; P.col(M.w, bandTop + Pa.h, bandTop + Pa.h + M.h, Pa.d, at[0] + Math.cos(a) * rr, at[1] + Math.sin(a) * rr, yawOf(-Math.sin(a), Math.cos(a)), K.look, K.tint, 'merlon'); } }
    if (roof !== 'flat') {
      const dr = r + K.band.out - Pa.d - 0.6;
      P.cyl(dr, dr, bandTop + Pa.h - 0.2, bandTop + Pa.h + 1.8, n, at[0], at[1], K.look, K.tint, 'keep drum');
      P.cone(dr + 0.5, Math.min(K.roofH * 1.3, dr * 2.2), n, at[0], bandTop + Pa.h + 1.8, at[1], 0, K.roofLook, K.roofTint, 'keep roof', { under: 'planks' });
    }
    for (let k = 0; k < K.storeys; k++) for (let j = 0; j < 4; j++) {
      const a = (j + (k % 2) * 0.5) / 4 * TAU + f, top = k === K.storeys - 1, [ww, wh] = top ? K.windows.glass : K.windows.slit;
      if (k === 0 && Math.abs(Math.cos(a - f - PI)) > 0.7) continue;          // (the forebuilding's side)
      const k2 = Math.round(a / TAU * n - 0.5), aa = (k2 + 0.5) / n * TAU, d = r * Math.cos(PI / n) + 0.03;
      P.quad(ww, wh, at[0] + Math.sin(aa) * d, floor + k * K.storeyH + K.storeyH * 0.5, at[1] + Math.cos(aa) * d, aa, top ? 'glass' : 'iron', top ? '#ffffff' : '#1d1915', 'keep window');
    }
    // the forebuilding: a square stair tower at the front with the way in at ground level
    const fb = K.stairW + 2.4, fz = -(r + fb / 2 - 0.8), fTop = floor + K.storeyH + 3;
    const [fx, fzW] = L(0, fz), [flo] = groundSpan(g, [fx, fzW], Math.cos(f), -Math.sin(f), -fb / 2, fb / 2, -fb / 2, fb / 2);
    P.col(fb, flo - pl.down, fTop, fb, fx, fzW, f, K.look, K.tint, 'forebuilding', { top: [K.look, K.tint] });
    P.cone((fb / 2 + 0.4) * Math.SQRT2, 3, 4, fx, fTop, fzW, f + PI / 4, K.roofLook, K.roofTint, 'forebuilding roof', { under: 'planks' });
    const doorY = g(...L(0, fz - fb / 2)) + 0.05, [dx, dz] = L(0, fz - fb / 2 - 0.03);
    P.quad(K.door.w, K.door.h, dx, doorY + K.door.h / 2, dz, f + PI, 'door', '#ffffff', 'keep door');
    P.collide('keep', at, 2 * r * 0.8, 2 * r * 0.8, f, bot, bandTop + Pa.h + (roof !== 'flat' ? K.roofH : M?.h || 0), { r: r3(r + pl.out) });
    P.collide('forebuilding', [fx, fzW], fb, fb, f, flo - pl.down, fTop + 3);
    const [sx, sz] = L(0, fz - fb / 2 - 1.2);
    res.door = { at: [r3(sx), r3(sz)], y: r3(doorY), facing: r3(f + PI) };
    res.radius = r3(r + pl.out);
    res.box = { at, w: 2 * (r + pl.out), d: 2 * (r + pl.out) + fb, yaw: f };
    return res;
  }
  // square: plinth, body, pilasters, string courses, corbel band, parapet ring, merlons, bartizans, roof
  P.col(s + 2 * pl.out, bot, hi + pl.h, s + 2 * pl.out, at[0], at[1], f, pl.look, pl.tint, 'keep plinth', { top: [pl.look, pl.tint] });
  P.col(s, bot, bodyTop, s, at[0], at[1], f, K.look, K.tint, 'keep');
  const Pi = K.pilaster, po = h2 - Pi.w / 2 + Pi.out, mids = s >= 11;
  const pils = [[-po, -po], [po, -po], [po, po], [-po, po]];
  if (mids) pils.push([0, -po], [0, po], [-po, 0], [po, 0]);
  for (const [lx, lz] of pils) { const [x, z] = L(lx, lz); P.col(Pi.w, bot + 0.5, bodyTop - K.band.h, Pi.w, x, z, f, Pi.look, Pi.tint, 'keep pilaster'); }
  for (let k = 1; k < K.storeys; k++) P.col(s + 2 * K.course, floor + k * K.storeyH - 0.11, floor + k * K.storeyH + 0.11, s + 2 * K.course, at[0], at[1], f, Pi.look, Pi.tint, 'keep course');
  const B = h2 + K.band.out;
  P.col(2 * B, bodyTop - K.band.h, bandTop, 2 * B, at[0], at[1], f, K.look, K.tint, 'keep band', { top: [K.look, K.tint] });
  for (const [lx, lz, w, d] of [[0, -B + Pa.d / 2, 2 * B, Pa.d], [0, B - Pa.d / 2, 2 * B, Pa.d], [-B + Pa.d / 2, 0, Pa.d, 2 * B - 2 * Pa.d], [B - Pa.d / 2, 0, Pa.d, 2 * B - 2 * Pa.d]]) {
    const [x, z] = L(lx, lz); P.col(w, bandTop, bandTop + Pa.h, d, x, z, f, K.look, K.tint, 'keep parapet');
  }
  const bart = K.bartizans > 0 && !ruin;
  rimMerlons(P, at, f, B, Pa.d, bandTop + Pa.h, M, K.look, K.tint, ruin, R, bart ? 1.6 : 0);
  if (bart) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [x, z] = L(sx * (B - 0.5), sz * (B - 0.5)), br = 1.25 * K.bartizans;
    P.cone(br, 1.6, 12, x, bandTop - 1.4 - 1.6, z, 0, K.look, K.tint, 'bartizan corbel', { r: [PI, 0, 0] });
    P.cyl(br, br, bandTop - 1.4, bandTop + Pa.h + 1.8, 12, x, z, K.look, K.tint, 'bartizan');
    P.cone(br + 0.35, 2.8, 12, x, bandTop + Pa.h + 1.8, z, 0, K.roofLook, K.roofTint, 'bartizan roof', { under: 'planks' });
  }
  const inner = B - Pa.d;
  if (roof === 'pyramid') P.cone(inner * Math.SQRT2 * 0.98, K.roofH, 4, at[0], bandTop + 0.02, at[1], f + PI / 4, K.roofLook, K.roofTint, 'keep roof', { under: 'planks' });
  else if (roof === 'gable') { const rh = Math.min(K.roofH, inner * 1.2), yb = bandTop + 0.02; P.prism([[-inner * 0.98, yb], [inner * 0.98, yb], [0, yb + rh]], inner * 1.96, at, f, K.look, K.tint, 'keep roof', { top: [K.roofLook, K.roofTint] }); }
  else if (!ruin) {
    // a flat roof gets a little stair turret on the back corner
    const [x, z] = L(inner - 1.7, inner - 1.7);
    P.col(3, bandTop, bandTop + 3.2, 3, x, z, f, K.look, K.tint, 'stair turret');
    P.cone(2.0 * Math.SQRT2, 2.2, 4, x, bandTop + 3.2, z, f + PI / 4, K.roofLook, K.roofTint, 'stair turret roof', { under: 'planks' });
  }
  // windows: slits below, glazed windows with a lintel on the top storey (clear of the pilasters)
  const xs = mids ? [-s / 4, s / 4] : [0];
  for (let k = 0; k < K.storeys; k++) for (let fi = 0; fi < 4; fi++) {
    const a = fi * PI / 2, top = k === K.storeys - 1, [ww, wh] = top ? K.windows.glass : K.windows.slit;
    for (const x of xs) {
      if (fi === 0 && k <= 1 && x === xs[0]) continue;                 // the door bay and the stair below it
      const [px, pz] = toW(at, f + a, x, -(h2 + 0.03)), y = floor + k * K.storeyH + K.storeyH * 0.5;
      P.quad(ww, wh, px, y, pz, f + a + PI, top ? 'glass' : 'iron', top ? '#ffffff' : '#1d1915', 'keep window');
      if (top) { const [lx, lz] = toW(at, f + a, x, -(h2 + 0.12)); P.col(ww + 0.5, y + wh / 2 + 0.02, y + wh / 2 + 0.4, 0.24, lx, lz, f + a, Pi.look, Pi.tint, 'keep lintel'); }
    }
  }
  // the raised door on the first floor, a landing and a flight of steps down along the front
  const dxl = xs[0], yL = floor + K.storeyH, sw = K.stairW, zc = -(h2 + sw / 2 - 0.05);
  { const [px, pz] = toW(at, f, dxl, -(h2 + 0.03)); P.quad(K.door.w, K.door.h, px, yL + K.door.h / 2, pz, f + PI, 'door', '#ffffff', 'keep door'); }
  const xl = dxl - K.door.w / 2 - 0.4, xr = dxl + K.door.w / 2 + 0.4, tread = 0.34, rise = 0.3;
  const top = [[xl, yL], [xr, yL]];
  let x = xr, y = yL, lowG = Infinity;
  for (let k = 0; k < 60; k++) {
    const gx = Math.max(g(...L(x + tread / 2, zc - sw / 2)), g(...L(x + tread / 2, zc + sw / 2)));
    lowG = Math.min(lowG, gx);
    if (y - rise < gx + 0.08) break;
    y -= rise; top.push([x, y], [x + tread, y]); x += tread;
    if (x > po + Pi.w) break;                                          // (no further than the front's corner)
  }
  for (let xx = xl; xx <= x; xx += 1) lowG = Math.min(lowG, g(...L(xx, zc)));
  P.prism([...top, [x, lowG - 0.4], [xl, lowG - 0.4]], sw, L(0, zc), f, K.look, K.tint, 'keep stairs', { top: [K.look, K.pilaster.tint] });
  { const [fx, fz] = L(x, zc), [tx, tz] = L(dxl, zc); res.stairs.push({ pts: [[r3(fx), r3(g(fx, fz)), r3(fz)], [r3(tx), r3(yL), r3(tz)]], width: sw }); }
  P.collide('keep', at, s + 2 * pl.out, s + 2 * pl.out, f, bot, bandTop + Pa.h + (roof === 'pyramid' || roof === 'gable' ? K.roofH : 3.2));
  const [sx, sz] = L(x + 1.2, zc);
  res.door = { at: [r3(sx), r3(sz)], y: r3(g(sx, sz)), facing: r3(f + PI), raised: r3(yL) };
  res.radius = r3((h2 + pl.out) * Math.SQRT2);
  res.box = { at, w: s + 2 * pl.out, d: s + 2 * pl.out + 2 * sw, yaw: f };
  return res;
}

/** A packed-earth track along a polyline, following the ground (one piece per straight); top = [atlas look, tint]
 *  (the spec's `track`, 2026-12-09: a ruin's approach laid like the road it leaves, not the town's warm cobbles). */
function track(P, pts, width, g, tint = '#a89880', top = ['cobbles', '#b09c80']) {
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], L = dist(a, b); if (L < 0.3) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, n = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
    const prof = [...us.map(u => [u, g(a[0] + ux * u, a[1] + uz * u) + 0.04]), ...us.slice().reverse().map(u => [u, g(a[0] + ux * u, a[1] + uz * u) - 0.4])];
    P.prism(prof, width, a, yawOf(ux, uz), 'fieldstone', tint, 'track', { top });
  }
}

// ---------------------------------------------------------------- the whole thing
/**
 * See the top of this file. `C` = data/castle.json, `S` = data/styles.json (for the bailey's houses; node reads it).
 */
// ---------------------------------------------------------------- R9 (2026-12-18): modern walls — steel (tier 4), energy (tier 5)
/**
 * A modern run (castle.json kind 'modern'; grid walls only): a body that steps with the slope like a stone run, a sloped
 * glacis base on both faces, steel plates between ribs on both faces (plate), a steel cap, and on an energy wall glowing
 * light strips along both faces (strip.at = heights over the ground). One collider per stepped piece.
 */
function plateRun(ctx, st, A, B, sk0, sk1) {
  const { P, g } = ctx, W = st.wall;
  const L = dist(A, B), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, yaw = yawOf(ux, uz), nx = uz, nz = -ux;
  const at = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
  const Bo = W.thick / 2 + W.base.out, nP = Math.max(1, Math.ceil(L / W.stepLen)), pieces = [];
  for (let i = 0; i < nP; i++) {
    const u0 = L * i / nP, u1 = L * (i + 1) / nP, [lo, hi] = groundSpan(g, A, ux, uz, u0, u1, -Bo, Bo);
    pieces.push({ u0, u1, lo, hi, top: qUp(hi + W.h, W.stepQ), bot: lo - W.down });
  }
  // the body: one piece for the whole run (no joints to flicker)
  P.prism([...pieces.flatMap(p => [[p.u0, p.top], [p.u1, p.top]]), ...pieces.flatMap(p => [[p.u0, p.bot], [p.u1, p.bot]]).reverse()], W.thick, at(0, 0), yaw, W.look, W.tint, 'wall body', { top: W.walk });
  const Pl = W.plate, Rb = W.rib, Cp = W.cap, Sx = W.strip;
  for (const p of pieces) {
    const len = p.u1 - p.u0, mid = (p.u0 + p.u1) / 2, T = W.thick / 2, bh = p.hi + W.base.h;
    // the glacis: a sloped base across the wall (a profile pushed along this piece)
    const [gx, gz] = at(mid, 0);
    P.prism([[-Bo, p.bot], [Bo, p.bot], [Bo, p.hi + 0.25], [T, bh], [-T, bh], [-Bo, p.hi + 0.25]], len, [gx, gz], yawOf(nx, nz), W.base.look, W.base.tint, 'wall glacis', { top: [W.base.look, W.base.tint] });
    // plates between ribs on both faces, the cap
    const n = Math.max(1, Math.round(len / Pl.w)), pw = len / n, y0 = bh + 0.25, y1 = Math.min(p.top - Cp.h - 0.2, y0 + Pl.h);
    for (const sd of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const [x, z] = at(p.u0 + pw * (i + 0.5), sd * (T + Pl.t / 2));
        P.box(pw - Pl.inset, y1 - y0, Pl.t, x, (y0 + y1) / 2, z, yaw, Pl.look, Pl.tint, 'wall plate');
      }
      for (let i = 0; i <= n; i++) {
        if (i === 0 && p.u0 > 0.01) continue;                                  // (one rib on a seam: the piece before drew it)
        const [x, z] = at(Math.min(p.u1 - Rb.w / 2, Math.max(p.u0 + Rb.w / 2, p.u0 + pw * i)), sd * (T + Rb.t / 2));
        P.col(Rb.w, y0 - 0.2, y1 + 0.2, Rb.t, x, z, yaw, Rb.look, Rb.tint, 'wall rib');
      }
      if (Sx) for (const h of Sx.at) { const [x, z] = at(mid, sd * (T + Pl.t + 0.03)); P.box(len - 0.12, Sx.h, 0.06, x, p.hi + h, z, yaw, 'glow', Sx.tint, 'light strip'); }
    }
    P.col(len, p.top - Cp.h, p.top, W.thick + 2 * Cp.out, gx, gz, yaw, Cp.look, Cp.tint, 'wall cap', { top: W.walk });
    if (Sx?.top) P.col(len - 0.1, p.top, p.top + 0.08, 0.16, gx, gz, yaw, 'glow', Sx.tint, 'light strip');
    P.collide('wall', [gx, gz], len, 2 * Bo, yaw, p.bot, p.top);
  }
  const walk = [], line = [];
  for (const p of pieces) { const u0 = Math.max(p.u0, sk0), u1 = Math.min(p.u1, L - sk1); if (u1 <= u0) continue; for (const u of [u0, u1]) { const [x, z] = at(u, 0); line.push([r3(x), r3(p.top), r3(z)]); } }
  if (line.length > 1) walk.push(line);
  return { pieces, walk, top0: pieces[0].top, top1: pieces[nP - 1].top, walkY: u => (pieces.find(q => u >= q.u0 - 1e-6 && u <= q.u1 + 1e-6) || pieces[0]).top, ux, uz, yaw, at };
}

/** A modern grid tower: a square concrete shaft on a battered foot (steel) or a six-sided alloy shaft with glowing
 *  corner strips (energy), a steel band, a platform deck a weapon top stands on. → the tower record (y1 = the deck's top). */
function modernTower(ctx, st, v, lo, hi, top) {
  const { P } = ctx, T = st.tower, W = st.wall, bot = lo - W.down, half = v.half, deck = top + T.deck;
  if (T.shape === 'hex') {
    P.cyl(half * 0.92, half, bot, hi + T.batterH, 6, v.x, v.z, W.base.look, W.base.tint, 'tower batter');
    P.cyl(half * 0.86, half * 0.92, hi + T.batterH, top - T.band.h, 6, v.x, v.z, T.look, T.tint, 'tower');
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, rr = half * 0.89 + 0.03; P.col(0.1, hi + T.batterH + 0.4, top - T.band.h - 0.3, 0.1, v.x + Math.sin(a) * rr, v.z + Math.cos(a) * rr, a, 'glow', W.strip?.tint || '#6fe6ff', 'light strip'); }
  } else {
    P.cyl(half * Math.SQRT2 * 0.92, half * Math.SQRT2 * 1.0, bot, hi + T.batterH, 4, v.x, v.z, W.base.look, W.base.tint, 'tower batter', { r: [0, PI / 4, 0] });
    P.col(half * 1.3, hi + T.batterH, top - T.band.h, half * 1.3, v.x, v.z, 0, T.look, T.tint, 'tower');
    for (const [lx, lz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) P.quad(0.28, 1.4, v.x + lx * (half * 0.65 + 0.02), lerp(hi + T.batterH, top, 0.6), v.z + lz * (half * 0.65 + 0.02), Math.atan2(lx, lz), 'iron', '#1d1915', 'slit');
  }
  P.col(2 * half, top - T.band.h, top, 2 * half, v.x, v.z, 0, T.band.look, T.band.tint, 'tower band');
  const dw = 2 * half + 0.4;
  P.col(dw, top, deck, dw, v.x, v.z, 0, T.band.look, T.band.tint, 'tower deck', { top: W.walk });
  for (const [lx, lz, w, d] of [[0, -1, dw, 0.12], [0, 1, dw, 0.12], [-1, 0, 0.12, dw - 0.24], [1, 0, 0.12, dw - 0.24]]) P.col(w, deck, deck + 0.45, d, v.x + lx * (dw / 2 - 0.06), v.z + lz * (dw / 2 - 0.06), 0, T.band.look, T.band.tint, 'tower rail');
  if (W.strip) P.col(dw + 0.04, top + 0.06, top + 0.14, dw + 0.04, v.x, v.z, 0, 'glow', W.strip.tint, 'light strip');
  P.collide('tower', [v.x, v.z], dw, dw, 0, bot, deck + 0.45);
  return { at: [r3(v.x), r3(v.z)], r: r3(half), round: false, y0: r3(bot), y1: r3(deck), ring: 'grid', roofed: false, broken: false };
}

/** a modern pier (a corner post, a tier joint): a concrete or alloy block, a steel cap, a glowing ring on an energy wall */
function modernPier(P, W, x, z, lo, hi, s, tag) {
  const top = qUp(hi + W.h + 0.4, W.stepQ);
  P.col(s, lo - W.down, top, s, x, z, 0, W.look, W.tint, tag, { top: W.walk });
  P.col(s + 0.3, top, top + W.cap.h + 0.1, s + 0.3, x, z, 0, W.cap.look, W.cap.tint, tag + ' cap', { top: [W.cap.look, W.cap.tint] });
  if (W.strip) P.col(s + 0.34, top - 0.5, top - 0.38, s + 0.34, x, z, 0, 'glow', W.strip.tint, 'light strip');
  P.collide('post', [x, z], s + 0.3, s + 0.3, 0, lo - W.down, top + W.cap.h + 0.1);
}

export function describeCastle(spec = {}, C = CASTLE, S = NODE_STYLES, { groundAt = null, quality = 'medium' } = {}) {
  if (C.styles[spec.style || 'town']?.gridOnly) throw new Error(`housekit castle: "${spec.style}" walls are laid on a grid only (describeGridFort)`);
  const seed = (spec.seed ?? 1) >>> 0, R = rng((seed * 2654435761) >>> 0 || 1);
  const g = groundAt || (() => spec.ground ?? 0);
  const st = castleStyle(spec.style || 'town', C);
  const P = sinkOf(), ctx = { P, g, R, ruin: st.ruin || null };
  // the stone (data/styles.json stones, js/stones.js): the spec's, else the style's (castle, ruin), else its culture's (a town wall); none = sandstone
  const stone = S ? stoneDef(S, spec.stone || st.stone || (spec.culture && S.cultures?.[spec.culture]?.stone)) : null;
  const out = { parts: P.parts, boxes: P.boxes, houses: [], gates: [], walkTop: [], stairs: [], towers: [], rings: [], footprint: null, keep: null, conflicts: [], style: st.id };
  const roads = (spec.roads || []).map(rd => ({ ...rd, pts: rd.pts || [rd.from, rd.to], width: rd.width ?? 5 }));
  const enc = spec.enclose || {};
  const avoidBoxes = [...(enc.boxes || []), ...(spec.avoid?.boxes || [])];
  const wantWall = spec.wall !== false, wantKeep = spec.keep === true || isObj(spec.keep) || (spec.keep == null && !wantWall);
  const O = { ...C.outline, ...(spec.outline || {}) };
  // the keep's style: the bailey's `inner` style (a town wall's keep is a castle), keeping the ruin
  let ks = st;
  if (st.bailey?.inner) ks = { ...castleStyle(st.bailey.inner, C), ...(st.ruin ? { ruin: st.ruin } : {}) };
  let keepRing = null;

  if (wantKeep) {
    const K = { ...ks.keep, ...(isObj(spec.keep) ? spec.keep.knobs || {} : {}) }, B = ks.bailey, kspec = isObj(spec.keep) ? spec.keep : {};
    const encPts = [...avoidBoxes.flatMap(b => boxCorners(b)), ...(enc.points || []), ...(spec.polygon || [])];
    let rb = B.radius * (kspec.scale ?? 1);
    // where: given, or the highest spot whose bailey keeps `clear` metres from every house and road
    let bc = kspec.at || null;
    const roadNear = (x, z) => Math.min(Infinity, ...roads.flatMap(rd => rd.pts.slice(0, -1).map((p, k) => segDist([x, z], p, rd.pts[k + 1])[0] - rd.width / 2)));
    if (!bc) {
      const PL = C.place, all = encPts.length ? encPts : [[0, 0]];
      let x0 = Math.min(...all.map(p => p[0])) - rb * 2, x1 = Math.max(...all.map(p => p[0])) + rb * 2, z0 = Math.min(...all.map(p => p[1])) - rb * 2, z1 = Math.max(...all.map(p => p[1])) + rb * 2;
      const mid = [(x0 + x1) / 2, (z0 + z1) / 2], reachR = rb * (1 + B.jitter) + towerR(ks) + PL.clear;
      let best = null;
      for (let x = x0; x <= x1; x += PL.grid) for (let z = z0; z <= z1; z += PL.grid) {
        if (roadNear(x, z) < reachR) continue;
        if (avoidBoxes.some(b => dist(b.at, [x, z]) < reachR + Math.hypot(b.w, b.d) / 2 && boxCorners(b).some(p => dist(p, [x, z]) < reachR) || insidePoly(boxCorners(b), x, z))) continue;
        const sc = g(x, z) - dist([x, z], mid) * PL.centrePull;
        if (!best || sc > best.sc) best = { sc, at: [x, z] };
      }
      bc = best ? best.at : [mid[0], mid[1]];
    }
    // the gate looks toward the nearest road (or the town's middle, or `toward`)
    let target = kspec.toward || null;
    if (!target && roads.length) { let bd = Infinity; for (const rd of roads) for (let k = 0; k < rd.pts.length - 1; k++) { const [d, p] = segDist(bc, rd.pts[k], rd.pts[k + 1]); if (d < bd) { bd = d; target = p; } } }
    if (!target && encPts.length) target = [encPts.reduce((s, p) => s + p[0], 0) / encPts.length, encPts.reduce((s, p) => s + p[1], 0) / encPts.length];
    if (!target || dist(target, bc) < 1) target = [bc[0], bc[1] - 30];
    const gdir = norm([target[0] - bc[0], target[1] - bc[1]]);
    const shape = kspec.shape || pickWeighted(K.shape, R), roofKind = kspec.roof || pickWeighted(K.roof, R);
    // the bailey: an irregular polygon round the keep, grown until the keep fits
    let ringOut = null, keepRes = null, Vb = null, gatesB = null, keepAt = null, kf = 0;
    for (let tries = 0; tries < 6; tries++, rb *= 1.12) {
      const sides = B.sides[0] + Math.floor(R() * (B.sides[1] - B.sides[0] + 1)), phase = R() * TAU;
      Vb = [];
      for (let i = 0; i < sides; i++) { const a = phase + (i + (R() - 0.5) * 0.5) * TAU / sides, rr = rb * (1 + (R() - 0.5) * 2 * B.jitter); Vb.push({ x: bc[0] + Math.cos(a) * rr, z: bc[1] + Math.sin(a) * rr, fixed: false, gate: null }); }
      sortRing(Vb, bc);
      const hits = roadCrossings(Vb, bc, [{ pts: [bc, [bc[0] + gdir[0] * rb * 4, bc[1] + gdir[1] * rb * 4]] }], 1);
      gatesB = insertGates(Vb, bc, hits.slice(0, 1), ks, R);
      // the keep stands back from the gate, its door toward it
      const back = rb * 0.22;
      keepAt = [bc[0] - gdir[0] * back, bc[1] - gdir[1] * back]; kf = Math.atan2(-gdir[0], -gdir[1]);
      const kr = (K.size / 2 + K.plinth.out) * Math.SQRT2 + ks.wall.thick / 2 + towerR(ks) + 1.5;
      const poly = Vb.map(v => [v.x, v.z]);
      const fits = Array.from({ length: 16 }, (_, i) => [keepAt[0] + Math.cos(i * TAU / 16) * kr, keepAt[1] + Math.sin(i * TAU / 16) * kr]).every(p => insidePoly(poly, ...p));
      if (fits || tries === 5) break;
    }
    addSpacingTowers(Vb, ks, R);
    const nodesB = Vb.map(v => ({ ...v }));
    const ringB = buildRing(nodesB, gatesB, ks, { ...ctx, ruin: ks.ruin }, 'bailey');
    keepRes = describeKeep({ ...ctx, ruin: ks.ruin }, K, keepAt, kf, shape, roofKind);
    const line = nodesB.map(v => [r3(v.x), r3(v.z)]);
    keepRing = { line, nodes: nodesB, centre: bc, style: ks, rb };
    out.rings.push({ kind: 'bailey', line });
    out.towers.push(...ringB.towers); out.walkTop.push(...ringB.walk); out.stairs.push(...ringB.stairs, ...keepRes.stairs);
    out.gates.push(...ringB.gates);
    // the yard: buildings with their backs to the curtain, a well, the way from the gate to the keep kept clear
    const W = ks.wall, innerPoly = offsetPoly(line, -(W.thick / 2 + (W.base?.out ?? W.rails?.d ?? 0) + (W.walk?.w ?? 0) + 0.4));
    const taken = [...P.boxes.filter(b => b.kind !== 'wall' && b.kind !== 'post'),                       // (the walls: innerPoly keeps clear of them)
      { at: keepRes.box.at, w: keepRes.box.w + 2, d: keepRes.box.d + 2, yaw: keepRes.box.yaw }];
    for (const s of ringB.stairs) { const [a, b] = s.pts, L = dist([a[0], a[2]], [b[0], b[2]]); taken.push({ at: [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2], w: L + 2, d: s.width + 1.5, yaw: yawOf(b[0] - a[0], b[2] - a[2]) }); }
    const gB = ringB.gates[0];
    if (gB) { const a = gB.centre, b = keepRes.door.at, L = dist(a, b); taken.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w: L + 4, d: 6, yaw: yawOf(b[0] - a[0], b[1] - a[1]) }); }
    const Sx = S;
    if (Sx) {
      const names = kspec.buildings || B.buildings || [];
      const edges = [];
      for (let i = 0; i < nodesB.length; i++) { const a = nodesB[i], b = nodesB[(i + 1) % nodesB.length]; if (a.gate != null && a.gate === b.gate) continue; edges.push([a, b]); }
      const start = Math.floor(R() * Math.max(1, edges.length));
      names.forEach((name, bi) => {
        const Bd = C.buildings[name]; if (!Bd) return;
        const { label, ...hs } = Bd;
        for (let e = 0; e < edges.length; e++) {
          const [a, b] = edges[(start + e) % edges.length], L = dist([a.x, a.z], [b.x, b.z]), d = norm([b.x - a.x, b.z - a.z]), n = [d[1], -d[0]];
          const f = Math.atan2(n[0], n[1]);
          let placed = false;
          const probe = houseRecord({ ...hs, at: [0, 0], facing: f }, Sx, { groundAt: () => 0 }).house;
          // along the run a metre at a time from its middle out, then a little further off the wall
          const ts = [];
          for (let k = 0; k <= L; k++) for (const sg of k ? [1, -1] : [1]) { const t = 0.5 + sg * k / L; if (t > 0 && t < 1) ts.push(t); }
          for (const extra of [0, 2, 4]) for (const t of ts) {
            if (placed) break;
            const off = W.thick / 2 + (W.base?.out ?? W.rails?.d ?? 0) + (W.walk?.w ?? 0) + probe.d / 2 + 0.8 + extra;
            const at = [a.x + (b.x - a.x) * t - n[0] * off, a.z + (b.z - a.z) * t - n[1] * off];
            const box = { at: [at[0] - n[0], at[1] - n[1]], w: probe.w, d: probe.d + 2, yaw: f };      // (+2 in front: the door kept clear)
            if (!boxCorners(box, 0.3).every(p => insidePoly(innerPoly, ...p))) continue;
            if (taken.some(o => boxesOverlap(o, box, 1))) continue;
            const rec = houseRecord({ ...hs, id: `bailey-${name}`, at: [r3(at[0]), r3(at[1])], facing: r3(f), seed: seed * 31 + bi * 7, ...(stone ? { stone: stone.id } : {}) }, Sx, { groundAt: g, id: `bailey-${name}`, quality });
            const d2 = describeHouse(rec.house, Sx, rec.ctx);
            out.houses.push({ house: rec.house, ctx: rec.ctx, parts: d2.parts, look: d2.look, smoke: d2.smoke.map(([x, y, z]) => { const [wx, wz] = toW(rec.house.at, rec.house.facing, x, z); return [r3(wx), y, r3(wz)]; }), name });
            P.boxes.push(...houseBoxes(rec.house, Sx).map(b2 => ({ ...b2, kind: b2.kind === 'house' ? 'bailey ' + name : b2.kind })));
            taken.push(box); placed = true;
          }
          if (placed) break;
        }
      });
      if (R() < B.well) for (let k = 0; k < 24; k++) {
        const a = R() * TAU, rr = rb * (0.2 + R() * 0.45), at = [bc[0] + Math.cos(a) * rr, bc[1] + Math.sin(a) * rr], box = { at, w: 2.2, d: 2.2, yaw: 0 };
        if (!boxCorners(box, 1).every(p => insidePoly(innerPoly, ...p)) || taken.some(o => boxesOverlap(o, box, 1.5))) continue;
        P.parts.push(...describeProp({ kind: 'well', at: [r3(at[0]), r3(at[1])], facing: 0 }, Sx, { groundAt: g }));
        const c = Sx.colliders.well, y = g(...at); P.collide('well', at, c[0], c[1], 0, y, y + c[2]);
        taken.push(box); break;
      }
    }
    // the way in: a track from the bailey gate to the nearest road (when nothing stands between)
    // (owner 2026-11-30: "On the inside wall, it also does not pass the inside gate … does not connect to the tower"):
    // the track runs from the keep's door, through the bailey gate's passage, out to the nearest street it can reach in
    // a straight line past no house — and stops at that street's edge (no slab over the lane)
    if (gB && kspec.approach !== false && roads.length) {
      const AW = C.outline.approach ?? 3.2, inward = norm([gB.centre[0] - gB.at[0], gB.centre[1] - gB.at[1]]), gdp = ks.gate.depth || 4;
      const inner = [gB.centre[0] + inward[0] * (gdp / 2 + 1.2), gB.centre[1] + inward[1] * (gdp / 2 + 1.2)];
      const door = keepRes.door.at;
      const cand = [];
      for (const rd of roads) for (let k = 0; k < rd.pts.length - 1; k++) {
        const a = rd.pts[k], b = rd.pts[k + 1], L = dist(a, b), n = Math.max(1, Math.ceil(L / 2));
        for (let i = 0; i <= n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; cand.push({ p, w: rd.width, d: dist(p, gB.at) }); }
      }
      cand.sort((x, y) => x.d - y.d);
      const ringPoly = keepRing.line;
      let path = null;
      for (const c of cand.slice(0, 400)) {
        const a = gB.at, L = c.d; if (L < 0.5) { path = { pts: [door, inner, gB.centre, a], width: AW, clear: true, to: c.p }; break; }
        const u = [(c.p[0] - a[0]) / L, (c.p[1] - a[1]) / L], e = [c.p[0] - u[0] * Math.max(0, c.w / 2 - 0.05), c.p[1] - u[1] * Math.max(0, c.w / 2 - 0.05)], Le = dist(a, e);
        const bx = { at: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], w: AW + 0.6, d: Le, yaw: yawOf(e[0] - a[0], e[1] - a[1]) };
        if (avoidBoxes.some(o => boxesOverlap(o, bx, 0.05))) continue;
        if (Array.from({ length: 9 }, (_, i) => [a[0] + (e[0] - a[0]) * (i + 1) / 10, a[1] + (e[1] - a[1]) * (i + 1) / 10]).some(q => insidePoly(ringPoly, ...q))) continue;
        path = { pts: [door, inner, gB.centre, a, e], width: AW, clear: true, to: c.p };
        break;
      }
      if (!path) path = { pts: [door, inner, gB.centre, gB.at], width: AW, clear: false };
      path.pts = path.pts.map(p => [r3(p[0]), r3(p[1])]);
      track(P, path.pts, path.width, g, undefined, spec.track);
      keepRes.approach = path;
    }
    out.keep = { ...keepRes, bailey: line, centre: [r3(bc[0]), r3(bc[1])], style: ks.id, buildings: out.houses.map(h => h.name) };
    delete out.keep.box;
  }

  if (wantWall) {
    // everything the wall goes round, grown by the slack
    const pts = [];
    for (const b of enc.boxes || []) pts.push(...boxRing(b, O.slack));
    for (const p of enc.points || []) for (let i = 0; i < 8; i++) pts.push([p[0] + Math.cos(i * TAU / 8) * O.slack, p[1] + Math.sin(i * TAU / 8) * O.slack]);
    if (spec.polygon) pts.push(...offsetPoly(spec.polygon, O.slack));
    if (keepRing) { const grow = towerR(keepRing.style) + O.slack * 0.6; const off = offsetPoly(keepRing.line, grow); for (let i = 0; i < off.length; i++) { const a = off[i], b = off[(i + 1) % off.length], n = Math.ceil(dist(a, b)); for (let k = 0; k < n; k++) pts.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } for (const v of keepRing.nodes) for (let i = 0; i < 12; i++) pts.push([v.x + Math.cos(i * TAU / 12) * grow, v.z + Math.sin(i * TAU / 12) * grow]); }
    if (!pts.length) for (let i = 0; i < 24; i++) pts.push([Math.cos(i * TAU / 24) * 30, Math.sin(i * TAU / 24) * 30]);
    const { c, V } = outlineRing(pts, O, R, groundAt, st.tower.spacing[0] / 2);           // (towers never closer than half the spacing)
    const tw = st.kind === 'palisade' ? st.tower.size : st.tower.r * 2;
    const hits = roadCrossings(V, c, roads, (gateFlank(st) + tw) * 2.2);
    const gates = insertGates(V, c, hits, st, R, pts);
    out.conflicts.push(...enforce(V, c, pts));
    tidyRing(V, c, pts, towerR(st) * 2 + 1.5);
    addSpacingTowers(V, st, R);
    const nodes = V.map(v => ({ ...v }));
    const ring = buildRing(nodes, gates, st, ctx, 'town');
    const line = nodes.map(v => [r3(v.x), r3(v.z)]);
    out.rings.push({ kind: 'town', line });
    out.towers.push(...ring.towers); out.walkTop.push(...ring.walk); out.stairs.push(...ring.stairs); out.gates.push(...ring.gates);
    const W = st.wall, half = W.thick / 2 + (W.base?.out ?? W.rails?.d ?? 0);
    out.footprint = { line, outer: offsetPoly(line, half + 0.5), inner: offsetPoly(line, -(half + (st.kind === 'palisade' ? W.walk.w + st.stairs.w : st.stairs.w) + 0.5)) };
    // roads drawn outside the wall: from each gate out along the road to its far end
    for (const G of gates) {
      const rd = roads[G.road]; if (!rd?.draw || G.extended) continue;
      const k = G.seg, pts2 = rd.pts, d = [pts2[k + 1][0] - pts2[k][0], pts2[k + 1][1] - pts2[k][1]], fwd = d[0] * G.out[0] + d[1] * G.out[1] > 0;
      const gd = out.gates.find(o => dist(o.centre, G.at) < 0.01);
      const startAt = gd ? toW(G.at, G.f, 0, -(st.gate.depth / 2)) : G.at;
      const tail = fwd ? pts2.slice(k + 1) : pts2.slice(0, k + 1).reverse();
      track(P, [startAt, ...tail], Math.min(rd.width, st.gate.width), g, undefined, spec.track);
    }
  } else if (keepRing) {
    const W = ks.wall, half = W.thick / 2 + (W.base?.out ?? W.rails?.d ?? 0);
    out.footprint = { line: keepRing.line, outer: offsetPoly(keepRing.line, half + 0.5), inner: offsetPoly(keepRing.line, -(half + 0.5)) };
  }
  if (stone) { const rp = restoneParts(P.parts, stone, TRIM_TAGS); P.parts.length = 0; P.parts.push(...rp); }
  out.stone = stone?.id || 'sandstone';
  out.stats = { parts: P.parts.length + out.houses.reduce((s, h) => s + h.parts.length, 0), boxes: P.boxes.length, towers: out.towers.length, gates: out.gates.length, houses: out.houses.length, wallLength: r3(out.rings.reduce((s, r) => s + r.line.reduce((a, p, i) => a + dist(p, r.line[(i + 1) % r.line.length]), 0), 0)) };
  return out;
}

/**
 * The House Kit build() step for `walls: [...]` (a wall round everything the description builds, gates where its streets
 * leave, optional keep) and `castles: [...]` (a lone keep and bailey, placed clear of the houses). L = describeLayout().
 */
export function describeWalls(desc, L, S, { groundAt = null, quality = 'medium', castle = CASTLE } = {}) {
  const boxes = L.houses.map(h => {
    const b = houseBox(h.house, S), yd = h.ctx?.yard?.d || 0;
    if (!yd) return b;
    // the house and its back yard (the fence runs round it): the box grows backwards by the yard's depth
    const f = h.house.facing; return { ...b, at: [b.at[0] + Math.sin(f) * yd / 2, b.at[1] + Math.cos(f) * yd / 2], d: b.d + yd };
  });
  // the layout's road network (js/roads.js: run-ons to the plot's edge included, so every street leaves through a gate)
  const net = L.roads, streets = net ? net.streets.map(st => ({ id: st.id, pts: st.pts, width: st.width, inside: !st.runOn && !net.joins.some(j => j.street === st.id && j.kind === 'exit') })) : (desc.streets || []).map(st => ({ pts: [st.from, st.to], width: st.width ?? 5 }));
  // (owner 2026-11-30: "There are some parts where the road touches the walls"): the wall keeps outline.roadClear m
  // off every lane edge of a street with houses (it crosses roads only at its gates)
  const RC = castle.outline.roadClear ?? 3, roadPts = [];
  if (net) for (const st of net.streets) {
    if (st.houses === false || st.runOn) continue;
    for (let k = 0; k < st.pts.length - 1; k++) {
      const a = st.pts[k], b = st.pts[k + 1], L2 = dist(a, b), n = Math.max(1, Math.ceil(L2 / 3)), u = [(b[0] - a[0]) / (L2 || 1), (b[1] - a[1]) / (L2 || 1)], off = st.width / 2 + RC;
      for (let i = 0; i <= n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; roadPts.push([p[0] - u[1] * off, p[1] + u[0] * off], [p[0] + u[1] * off, p[1] - u[0] * off]); }
    }
  }
  // gates as wide as the widest road through them (+ 0.8 m), on a copy of the style
  const widest = Math.max(0, ...streets.map(r => r.width));
  const wide = style => { const st = castle.styles[style]; if (!st?.gate || st.gate.width >= widest + 0.8) return castle; return { ...castle, styles: { ...castle.styles, [style]: { ...st, gate: { ...st.gate, width: Math.round((widest + 0.8) * 100) / 100 } } } }; };
  const out = [];
  (desc.walls || []).forEach((w, i) => out.push(describeCastle({ seed: (desc.seed ?? 1) * 101 + i, culture: desc.culture, ...w, enclose: { boxes: [...boxes, ...(w.enclose?.boxes || [])], points: [...roadPts, ...(w.enclose?.points || [])] }, roads: [...streets, ...(w.roads || [])] }, wide(w.style || 'town'), S, { groundAt, quality })));
  (desc.castles || []).forEach((w, i) => out.push(describeCastle({ seed: (desc.seed ?? 1) * 211 + i, culture: desc.culture, wall: false, keep: {}, ...w, avoid: { boxes }, roads: [...streets, ...(w.roads || [])] }, castle, S, { groundAt, quality })));
  return out;
}

/** names for a review page / a game's menu */
export const castleStyles = (C = CASTLE, { grid = false } = {}) => Object.entries(C.styles).filter(([k, s]) => !k.startsWith('_') && (grid || !s.gridOnly)).map(([id, s]) => ({ id, label: s.label, ...(s.gridOnly ? { gridOnly: true } : {}) }));

// ---------------------------------------------------------------- walls laid on a grid (builders and strategy games)
/**
 * Walls, gates and towers a player lays cell by cell on a square grid (Crownmarch, 2026-12-17: "walls drag along a line,
 * gates go into walls"). The same timber palisade / stone runs, towers and posts as a town wall, joined by the grid:
 * every straight chain of wall cells (east–west, north–south or either diagonal) is ONE run from cell centre to cell
 * centre, a free end reaches the cell's edge, corners and crossings get a post, a run stops at a gate's posts and at a
 * tower. A gate is one cell: two posts at the cell's edges, a beam across, and two leaves the game swings (their parts
 * come from gridGateLeaf, hinged at the posts). Pure; the same parts and colliders on a server.
 *
 *   describeGridFort({ style: 'palisade' | 'town' | 'castle', cell: 4, origin: [minX, minZ], seed,
 *     walls: [[i, j]…], gates: [{ i, j, axis: 'z' (the way through runs north–south) | 'x' }], towers: [[i, j]…] },
 *     CASTLE, styles, { groundAt })
 *   → { parts, boxes, runs: [{ a: [x, z], b: [x, z] }], posts: [[x, z]], gates: [{ i, j, at, axis, y, leaves: [{ hinge, w, h, closed, open }] }], towers }
 *   gridGateLeaf(style, w, h) → a leaf's parts in its own frame (hinge at the origin, the leaf along +x, from y = 0)
 */
export function describeGridFort(spec = {}, C = CASTLE, S = NODE_STYLES, { groundAt = null } = {}) {
  const cell = spec.cell ?? 4, [ox, oz] = spec.origin ?? [0, 0];
  const g = groundAt || (() => spec.ground ?? 0);
  const R = rng(((spec.seed ?? 1) * 2654435761) >>> 0 || 1);
  const st0 = castleStyle(spec.style || 'palisade', C), pal = st0.kind === 'palisade', mod = st0.kind === 'modern';
  // a grid tower fills one cell: the style's tower made to fit it
  const st = merge(st0, { tower: mod ? { size: Math.min(st0.tower.size, cell * 0.85) } : pal ? { size: Math.min(st0.tower.size, cell * 0.92), roof: 1 } : { r: Math.min(st0.tower.r, cell * 0.46), round: 1, slits: 1 }, ...(spec.knobs || {}) });
  const runOf = mod ? plateRun : pal ? palisadeRun : stoneRun;
  const P = sinkOf(), ctx = { P, g, R, ruin: null };
  const W = st.wall, key = (i, j) => i + ',' + j;
  const walls = new Set((spec.walls || []).map(([i, j]) => key(i, j)));
  const gates = new Map((spec.gates || []).map(q => [key(q.i, q.j), q]));
  const towers = new Set((spec.towers || []).map(([i, j]) => key(i, j)));
  // R9: a tower entry [i, j, style, top, yaw] may carry a weapon top (js/tower-tops.js) turned by yaw (default 0: aiming +z)
  const tops = new Map((spec.towers || []).filter(t => t[3]).map(t => [key(t[0], t[1]), { top: t[3], yaw: t[4] || 0 }]));
  const solid = (i, j) => walls.has(key(i, j)) || gates.has(key(i, j)) || towers.has(key(i, j));
  const centre = (i, j) => [ox + (i + 0.5) * cell, oz + (j + 0.5) * cell];
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  /** do cells (i, j) and (i + di, j + dj) join with a run? (a gate only across its way; a diagonal only where no square step joins them) */
  const joined = (i, j, di, dj) => {
    if (!solid(i, j) || !solid(i + di, j + dj)) return false;
    if (!walls.has(key(i, j)) && !walls.has(key(i + di, j + dj))) return false;
    if (di && dj && (solid(i + di, j) || solid(i, j + dj))) return false;
    for (const [a, b] of [[i, j], [i + di, j + dj]]) { const q = gates.get(key(a, b)); if (q && (di && dj || (q.axis === 'x' ? dj === 0 : di === 0))) return false; }
    return true;
  };
  const links = (i, j) => { let n = 0; for (const [di, dj] of DIRS) { if (joined(i, j, di, dj)) n++; if (joined(i, j, -di, -dj)) n++; } return n; };
  const out = { parts: P.parts, boxes: P.boxes, runs: [], posts: [], gates: [], towers: [], style: st.id };
  // ---- the runs: every straight chain, from its first cell to its last
  const starts = [...walls, ...gates.keys(), ...towers].map(k => k.split(',').map(Number));
  for (const [i, j] of starts) for (const [di, dj] of DIRS) {
    if (!joined(i, j, di, dj) || (walls.has(key(i, j)) && joined(i - di, j - dj, di, dj))) continue;      // a gate or tower starts its own run
    let n = 1;
    while (walls.has(key(i + di * n, j + dj * n)) && joined(i + di * n, j + dj * n, di, dj)) n++;
    const L = Math.hypot(di, dj), ux = di / L, uz = dj / L;
    const end = (a, b, sgn) => {
      const [cx, cz] = centre(a, b), k = key(a, b);
      if (gates.has(k)) return [cx - sgn * ux * cell / 2, cz - sgn * uz * cell / 2];                  // to the gate's post
      if (walls.has(k) && links(a, b) === 1) return [cx + sgn * ux * cell * L / 2, cz + sgn * uz * cell * L / 2];   // a free end: to the cell's edge
      return [cx, cz];                                                                                  // a corner, a crossing, a tower
    };
    const A = end(i, j, -1), B = end(i + di * n, j + dj * n, 1);
    if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 0.5) continue;
    runOf(ctx, st, A, B, 0, 0);
    out.runs.push({ a: [r3(A[0]), r3(A[1])], b: [r3(B[0]), r3(B[1])] });
  }
  // ---- a wall cell on its own: a short run across it
  // (2026-12-17, Crownmarch R5: wall tiers) a cell whose neighbours are walls of ANOTHER style (spec.others) lies along them
  const others = spec.others || null, other = (i, j) => !!others?.has(key(i, j));
  for (const k of walls) {
    const [i, j] = k.split(',').map(Number);
    if (links(i, j)) continue;
    const [cx, cz] = centre(i, j);
    const ns = other(i, j - 1) || other(i, j + 1), ew = other(i - 1, j) || other(i + 1, j);
    const A = ns && !ew ? [cx, cz - cell / 2] : [cx - cell / 2, cz], B = ns && !ew ? [cx, cz + cell / 2] : [cx + cell / 2, cz];
    runOf(ctx, st, A, B, 0, 0);
    out.runs.push({ a: [r3(A[0]), r3(A[1])], b: [r3(B[0]), r3(B[1])] });
  }
  // ---- posts where runs meet at an angle (no two runs' ends showing their cut faces)
  for (const k of walls) {
    const [i, j] = k.split(',').map(Number);
    const dirs = []; for (const [di, dj] of DIRS) { if (joined(i, j, di, dj)) dirs.push([di, dj]); if (joined(i, j, -di, -dj)) dirs.push([-di, -dj]); }
    const straight = dirs.length === 2 && dirs[0][0] === -dirs[1][0] && dirs[0][1] === -dirs[1][1];
    if (dirs.length < 2 || straight) continue;
    const [cx, cz] = centre(i, j), [lo, hi] = groundDisc(g, cx, cz, 0.8);
    if (mod) modernPier(P, W, cx, cz, lo, hi, W.thick + 0.5, 'corner pier');
    else if (pal) {
      const r = W.thick * 0.75, top = hi + W.h + 0.5;
      P.cyl(r, r, lo - W.down, top, W.sides + 2, cx, cz, W.look, W.tint, 'corner post');
      P.cone(r, W.tip + 0.2, W.sides + 2, cx, top, cz, 0, W.look, W.tint, 'corner post tip');
      P.collide('post', [cx, cz], 2 * r, 2 * r, 0, lo - W.down, top + W.tip);
    } else {
      const s = W.thick + 0.5, top = qUp(hi + W.h + 0.4, W.stepQ);
      P.col(s, lo - W.down, top, s, cx, cz, 0, W.look, W.tint, 'corner pier', { top: W.walk });
      rimMerlons(P, [cx, cz], 0, s / 2, W.parapet.d, top, W.merlon, W.look, W.parapet?.tint || W.tint, null, R);
      P.collide('post', [cx, cz], s, s, 0, lo - W.down, top + W.merlon.h);
    }
    out.posts.push([r3(cx), r3(cz)]);
  }
  // ---- gates: posts at the cell's edges, a beam over the way, leaves for the game to swing
  for (const q of gates.values()) {
    const [cx, cz] = centre(q.i, q.j);
    const f = q.axis === 'x' ? -PI / 2 : 0;           // the frame's x runs along the wall (across the way): the kit's yaw, = three's rotation.y
    const L = (lx, lz) => toW([cx, cz], f, lx, lz);
    const [lo, hi] = groundDisc(g, cx, cz, cell / 2);
    const pw = mod ? st.gate.post : pal ? 0.5 : 0.9, half = cell / 2 - pw / 2;      // a post's width; its middle
    const H = pal ? Math.min(st.gate.height, W.h) : Math.min(st.gate.height, W.h - 0.6), top = hi + W.h + (pal ? 0.9 : 0.6);
    const road = g(cx, cz);
    for (const sx of [-1, 1]) {
      const [px, pz] = L(sx * half, 0);
      if (mod) { P.col(pw, lo - W.down, top, W.thick + 0.4, px, pz, f, W.look, W.tint, 'gate pier', { top: W.walk }); P.col(pw + 0.24, top, top + W.cap.h, W.thick + 0.64, px, pz, f, W.cap.look, W.cap.tint, 'gate pier cap'); const [ix, iz] = L(sx * (half - pw / 2 - 0.03), 0); if (W.strip) P.col(0.06, road + 0.3, road + H, 0.12, ix, iz, f, 'glow', W.strip.tint, 'light strip'); else P.col(0.08, road, road + 2.2, W.thick + 0.42, ix, iz, f, 'steel', '#efbf34', 'gate guard'); }
      else if (pal) { P.cyl(pw / 2, pw / 2, lo - W.down, top, W.sides + 2, px, pz, W.look, W.tint, 'gate post'); P.cone(pw / 2, W.tip + 0.2, W.sides + 2, px, top, pz, 0, W.look, W.tint, 'gate post tip'); }
      else { P.col(pw, lo - W.down, top, W.thick + 0.3, px, pz, f, W.look, W.tint, 'gate pier', { top: W.walk }); }
      P.collide('gate', [px, pz], pw, pal ? pw : W.thick + 0.3, f, lo - W.down, top);
    }
    // the beam over the way (a lintel / a fighting step), clear of the leaves
    const bh = pal ? 0.36 : 0.7;
    { const [bx, bz] = L(0, 0); P.col(cell - pw * 0.4, road + H + 0.15, road + H + 0.15 + bh, pal ? 0.42 : W.thick, bx, bz, f, pal ? 'timber' : mod ? W.cap.look : W.look, pal ? (W.rails?.tint || W.tint) : mod ? W.cap.tint : W.tint, 'gate beam'); if (mod && W.strip) P.col(cell - pw * 0.4 - 0.2, road + H + 0.1, road + H + 0.18, W.thick + 0.06, bx, bz, f, 'glow', W.strip.tint, 'light strip'); }
    const lw = half - pw / 2 - 0.04, lh = H - 0.1;
    const leaves = [-1, 1].map(sx => { const [hx, hz] = L(sx * (half - pw / 2), 0); return { hinge: [r3(hx), r3(hz)], side: sx, w: r3(lw), h: r3(lh), y: r3(road + 0.04),
      // closed: the leaf lies along the wall toward the other post; open: swung 90° to the inside (+z in the gate's frame)
      closed: r3(f + (sx < 0 ? 0 : PI)), open: r3(f + (sx < 0 ? 0 : PI) + (sx < 0 ? -PI / 2 : PI / 2)) }; });
    out.gates.push({ i: q.i, j: q.j, at: [r3(cx), r3(cz)], axis: q.axis || 'z', y: r3(road), top: r3(top), leaves, style: st.id });
  }
  // ---- towers (a watch tower on its cell)
  for (const k of towers) {
    const [i, j] = k.split(',').map(Number), [cx, cz] = centre(i, j);
    const v = { x: cx, z: cz, yaw: 0, half: pal || mod ? st.tower.size / 2 : st.tower.r, round: !pal && !mod, sides: pal ? 4 : st.tower.sides, out: [0, 1] };
    const [lo, hi] = groundDisc(g, cx, cz, v.half);
    const TP = tops.get(k), ttop = hi + W.h + st.tower.up;
    const t = mod ? modernTower(ctx, st, v, lo, hi, ttop) : pal ? timberTower(ctx, st, v, lo, hi, ttop, 'grid', !!TP) : stoneTower(ctx, st, v, lo, hi, ttop, 'grid', 0, !!TP);
    if (TP) {
      // the weapon top: on a modern tower's deck, a timber tower's platform floor, a stone tower's battlements
      const T = towerTop(TP.top), sc = spec.topScale ?? 1.5, y = mod ? t.y1 - 0.45 : pal ? ttop - st.tower.rail : t.y1 + 0.05, th = T.h * sc;
      P.parts.push(...placeTop(T.base, [cx, cz], y, TP.yaw, sc));
      if (spec.heads !== 'apart') P.parts.push(...placeTop(T.head, [cx, cz], y, TP.yaw, sc));
      P.collide('tower top', [cx, cz], Math.min(2 * T.r * sc, cell * 0.9), Math.min(2 * T.r * sc, cell * 0.9), 0, y, y + th);
      Object.assign(t, { top: TP.top, head: { at: [r3(cx), r3(y), r3(cz)], yaw: r3(TP.yaw), scale: sc, muzzle: T.muzzle.map(v => r3(v * sc)), h: r3(th) }, y1: r3(Math.max(t.y1, y + th)) });
    }
    out.towers.push(t);
  }
  return out;
}

/**
 * Grid walls of several styles in one description (2026-12-17, Crownmarch R5: wall and gate tiers — a palisade, a stone
 * town wall and a castle wall in one town). A wall / tower entry may carry its style as a third element ([i, j, 'town']),
 * a gate as `style`; the rest take spec.style. Each style's cells are laid by describeGridFort on their own (its runs join
 * only cells of its style; a run that meets another style ends at their shared edge), and where two styles meet a post of
 * the stronger stands on the edge (castle over town over palisade). One style: exactly describeGridFort.
 */
export function describeGridFortMixed(spec = {}, C = CASTLE, S = NODE_STYLES, opts = {}) {
  const def = spec.style || 'palisade', groups = new Map(), styleAt = new Map();
  const grp = st => { if (!groups.has(st)) groups.set(st, { walls: [], gates: [], towers: [] }); return groups.get(st); };
  for (const w of spec.walls || []) { const st = w[2] || def; grp(st).walls.push([w[0], w[1]]); styleAt.set(w[0] + ',' + w[1], st); }
  for (const q of spec.gates || []) { const st = q.style || def; grp(st).gates.push(q); styleAt.set(q.i + ',' + q.j, st); }
  for (const t of spec.towers || []) { const st = t[2] || def; grp(st).towers.push(t[3] ? [t[0], t[1], st, t[3], t[4] || 0] : [t[0], t[1]]); styleAt.set(t[0] + ',' + t[1], st); }
  if (groups.size <= 1) { const [st, G] = [...groups][0] || [def, { walls: [], gates: [], towers: [] }]; return describeGridFort({ ...spec, style: st, ...G }, C, S, opts); }
  const out = { parts: [], boxes: [], runs: [], posts: [], gates: [], towers: [], style: def };
  for (const [st, G] of groups) {
    const others = new Set([...styleAt].filter(([, s]) => s !== st).map(([k]) => k));
    const r = describeGridFort({ ...spec, style: st, ...G, others }, C, S, opts);
    for (const k of ['parts', 'boxes', 'runs', 'posts', 'gates', 'towers']) out[k].push(...r[k]);
  }
  // where two styles meet, a post of the stronger on the shared edge
  const RANK = { palisade: 0, town: 1, castle: 2, ruin: 2, steel: 3, energy: 4 }, cell = spec.cell ?? 4, [ox, oz] = spec.origin ?? [0, 0];
  const g = opts.groundAt || (() => spec.ground ?? 0), P = sinkOf(), R = rng(((spec.seed ?? 1) * 2654435761) >>> 0 || 1);
  for (const [k, st] of styleAt) {
    const [i, j] = k.split(',').map(Number);
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const o = styleAt.get((i + di) + ',' + (j + dj)); if (!o || o === st) continue;
      const strong = (RANK[o] ?? 0) > (RANK[st] ?? 0) ? o : st, T = castleStyle(strong, C), W = T.wall;
      const ex = ox + (i + 0.5 + di / 2) * cell, ez = oz + (j + 0.5 + dj / 2) * cell, [lo, hi] = groundDisc(g, ex, ez, 0.9);
      if (T.kind === 'modern') modernPier(P, W, ex, ez, lo, hi, W.thick + 0.6, 'tier pier');
      else if (T.kind === 'palisade') { const r = W.thick * 0.8, top = hi + W.h + 0.5; P.cyl(r, r, lo - W.down, top, W.sides + 2, ex, ez, W.look, W.tint, 'tier post'); P.cone(r, W.tip + 0.2, W.sides + 2, ex, top, ez, 0, W.look, W.tint, 'tier post tip'); P.collide('post', [ex, ez], 2 * r, 2 * r, 0, lo - W.down, top + W.tip); }
      else { const sz = W.thick + 0.6, top = qUp(hi + W.h + 0.4, W.stepQ); P.col(sz, lo - W.down, top, sz, ex, ez, 0, W.look, W.tint, 'tier pier', { top: W.walk }); rimMerlons(P, [ex, ez], 0, sz / 2, W.parapet.d, top, W.merlon, W.look, W.parapet?.tint || W.tint, null, R); P.collide('post', [ex, ez], sz, sz, 0, lo - W.down, top + W.merlon.h); }
      out.posts.push([r3(ex), r3(ez)]);
    }
  }
  out.parts.push(...P.parts); out.boxes.push(...P.boxes);
  return out;
}

/** One gate leaf of a grid gate (describeGridFort), in its own frame: the hinge at the origin, the leaf along +x, its foot at
 *  y = 0 — planks with two battens and a brace (palisade), or a studded oak door (stone). A game swings it about +y. */
export function gridGateLeaf(style = 'palisade', w = 1.6, h = 3.6, C = CASTLE) {
  const st = castleStyle(style, C), pal = st.kind === 'palisade', P = sinkOf(), tint = st.gate?.leafTint || '#a07850';
  if (st.kind === 'modern') {
    const G = st.gate, look = G.leafLook || 'iron';
    if (G.bars) {
      // an energy gate: a dark alloy frame round glowing bars (you see through it: a barrier of light)
      for (const x of [0.07, w - 0.07]) P.box(0.14, h, 0.16, x, h / 2, 0, 0, look, tint, 'gate leaf');
      for (const y of [0.12, h - 0.12]) P.box(w, 0.24, 0.16, w / 2, y, 0, 0, look, tint, 'gate leaf');
      for (let i = 1; i <= G.bars; i++) P.box(w - 0.14, 0.15, 0.08, w / 2, h * i / (G.bars + 1), 0, 0, 'glow', G.barTint, 'gate bar');
      P.box(0.06, h - 0.5, 0.18, w - 0.18, h / 2, 0, 0, 'glow', G.barTint, 'gate bar');
    } else {
      // a steel gate: a plate leaf, ribs, a striped kick band
      P.box(w, h, 0.16, w / 2, h / 2, 0, 0, look, tint, 'gate leaf');
      for (const y of [h * 0.3, h * 0.55, h * 0.8]) P.box(w * 0.96, 0.16, 0.08, w / 2, y, 0.11, 0, 'steel', '#5e646c', 'leaf rib');
      P.box(0.14, h * 0.96, 0.08, w - 0.1, h / 2, 0.11, 0, 'steel', '#5e646c', 'leaf rib');
      const n = Math.max(2, Math.round(w / 0.4));
      for (let i = 0; i < n; i++) P.box(w / n, 0.34, 0.06, w * (i + 0.5) / n, 0.3, 0.12, 0, 'steel', i % 2 ? '#2c2e32' : '#efbf34', 'leaf band');
    }
    return P.parts;
  }
  P.box(w, h, 0.14, w / 2, h / 2, 0, 0, 'door', tint, 'gate leaf', pal ? { top: ['planks', tint] } : undefined);
  for (const y of [h * 0.22, h * 0.78]) P.box(w * 0.94, 0.18, 0.08, w / 2, y, 0.11, 0, 'timber', '#7a5a3a', 'leaf batten');
  if (pal) { const L = Math.hypot(w * 0.8, h * 0.5); P.box(L, 0.14, 0.07, w / 2, h / 2, 0.12, 0, 'timber', '#7a5a3a', 'leaf brace'); P.parts.at(-1).r = [0, 0, r3(Math.atan2(h * 0.5, w * 0.8))]; }
  else for (const y of [h * 0.22, h * 0.78]) P.box(w * 0.96, 0.1, 0.05, w / 2, y, 0.16, 0, 'iron', '#2f3236', 'leaf strap');
  return P.parts;
}
