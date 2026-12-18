// House Kit — the space a house really takes (pure, no three.js). Owner 2026-11-30: "there is potential clipping
// between houses, especially the corners of the roofs". A house's walls are its collider, but its roof eaves, gable
// overhangs, bargeboards, jetty, chimney, dormers, sign and floor beams reach past them. These helpers turn the parts
// describeHouse() makes into solids (convex point sets with their face / edge directions) so a planner can keep two
// houses' REAL volumes apart and a test can prove no two houses' roofs cut into each other.
//
//   partSolids(parts)            → [{ tag, pts:[[x,y,z]…], axes, edges }] in the house frame (kit wall pieces are left
//                                  out: they stand inside the wall footprint, which wallSolid() covers)
//   wallSolid(h)                 → the walls as one box (footprint, plinth to eaves; a jetty's upper storeys included)
//   houseReach(h, parts)         → { x0, x1, z0, z1, y1 } the house-frame ground footprint of everything (eaves included)
//   reachBox(h, parts, grow)     → that footprint as a layout box { at, w, d, yaw } (planners test it with boxesOverlap)
//   toWorldSolid(s, h)           → a solid moved into the world by the house's at / facing
//   solidsMeet(a, b, eps)        → do two convex solids overlap by more than eps metres (3D separating axes)?
//   crossesParty(h, parts, tol)  → the parts of a house that reach past a declared party wall (h.party: [-1] / [1] / both)

const r3 = v => Math.round(v * 1000) / 1000;

/** turn v by the part's Euler angles (three.js order 'YXZ': z first, then x, then y) */
function rot([x, y, z], r) {
  if (!r) return [x, y, z];
  const [a, b, c] = r;
  if (c) { const C = Math.cos(c), S = Math.sin(c); [x, y] = [x * C - y * S, x * S + y * C]; }
  if (a) { const C = Math.cos(a), S = Math.sin(a); [y, z] = [y * C - z * S, y * S + z * C]; }
  if (b) { const C = Math.cos(b), S = Math.sin(b); [x, z] = [x * C + z * S, -x * S + z * C]; }
  return [x, y, z];
}
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(k => k / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** One part → a solid in the house frame, or null (kit wall pieces). */
export function partSolid(p) {
  const sc = p.sc || [1, 1, 1], pos = p.p || [0, 0, 0];
  const place = v => { const q = rot([v[0] * sc[0], v[1] * sc[1], v[2] * sc[2]], p.r); return [q[0] + pos[0], q[1] + pos[1], q[2] + pos[2]]; };
  const dir = v => unit(rot([v[0] * sc[0], v[1] * sc[1], v[2] * sc[2]], p.r));
  const boxOf = (hx, hy, hz) => {
    const pts = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(place([sx * hx, sy * hy, sz * hz]));
    const axes = [dir([1, 0, 0]), dir([0, 1, 0]), dir([0, 0, 1])];
    return { tag: p.tag, pts, axes, edges: axes };
  };
  if (p.s === 'box') return boxOf(p.w / 2, p.h / 2, p.d / 2);
  if (p.s === 'cyl' || p.s === 'cone') { const R = Math.max(p.rt ?? 0, p.rb ?? 0); return boxOf(R, p.h / 2, R); }
  if (p.s === 'blob') return boxOf(p.rad, p.rad * 0.8, p.rad);
  if (p.s === 'sphere') return boxOf(p.rad, p.rad, p.rad);                     // R9 (a dome: its whole sphere, a little generous)
  if (p.s === 'torus') return boxOf(p.R + p.rad, p.rad, p.R + p.rad);
  if (p.s === 'quad') return boxOf(p.w / 2, p.h / 2, 0.01);
  if (p.s === 'tri') {
    const pts = p.pts.map(v => v.slice()), e = [0, 1, 2].map(i => unit(pts[(i + 1) % 3].map((k, j) => k - pts[i][j])));
    const n = unit(cross(e[0], e[1]));
    return { tag: p.tag, pts, axes: [n, ...e.map(d => unit(cross(n, d)))], edges: e };
  }
  if (p.s === 'prism') {
    const h = p.h / 2, pts = [];
    for (const [x, z] of p.pts) for (const y of [-h, h]) pts.push(place([x, y, z]));
    const edges = [dir([0, 1, 0])], axes = [dir([0, 1, 0])];
    for (let i = 0; i < p.pts.length; i++) {
      const a = p.pts[i], b = p.pts[(i + 1) % p.pts.length];
      edges.push(dir([b[0] - a[0], 0, b[1] - a[1]]));
      axes.push(dir([-(b[1] - a[1]), 0, b[0] - a[0]]));
    }
    return { tag: p.tag, pts, axes, edges };
  }
  return null;                                                  // 'kit': a Kenney wall piece (inside the wall footprint)
}
export function partSolids(parts) { const out = []; for (const p of parts) { const s = partSolid(p); if (s) out.push(s); } return out; }

/** The walls as one box in the house frame: the footprint (a jettied front included), plinth to the wall plate. */
export function wallSolid(h, S) {
  const C = S?.cell ?? 3, jd = h.jetty && h.storeys > 1 ? (S?.jetty?.depth ?? 0.6) : 0, top = h.floorY + h.storeys * C;
  return partSolid({ s: 'box', w: h.w, h: top - h.baseY, d: h.d + jd, p: [0, (top + h.baseY) / 2, -jd / 2], tag: 'walls' });
}

/** Everything a house is, as solids in the house frame: its walls box + every drawn part but the wall pieces. */
export function houseSolids(h, parts, S = null) { return [wallSolid(h, S), ...partSolids(parts)]; }

/** The house-frame ground footprint of every solid (roof eaves, overhangs, signs, jetty included) and the top. */
export function houseReach(h, parts, S = null) {
  let x0 = -h.w / 2, x1 = h.w / 2, z0 = -h.d / 2, z1 = h.d / 2, y1 = -Infinity;
  for (const s of houseSolids(h, parts, S)) for (const [x, y, z] of s.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y1 = Math.max(y1, y); }
  return { x0: r3(x0), x1: r3(x1), z0: r3(z0), z1: r3(z1), y1: r3(y1) };
}

/** That footprint as a layout box (planners: boxesOverlap against another house's). `grow` metres all round. */
export function reachBox(h, parts, grow = 0, S = null) {
  const R = houseReach(h, parts, S), lx = (R.x0 + R.x1) / 2, lz = (R.z0 + R.z1) / 2, c = Math.cos(h.facing), s = Math.sin(h.facing);
  return { at: [r3(h.at[0] + lx * c + lz * s), r3(h.at[1] - lx * s + lz * c)], w: r3(R.x1 - R.x0 + 2 * grow), d: r3(R.z1 - R.z0 + 2 * grow), yaw: r3(h.facing), reach: R };
}

/** A house-frame solid → world (turned by facing about +y, moved to at). */
export function toWorldSolid(s, h) {
  const c = Math.cos(h.facing), sn = Math.sin(h.facing);
  const P = ([x, y, z]) => [h.at[0] + x * c + z * sn, y, h.at[1] - x * sn + z * c], D = ([x, y, z]) => [x * c + z * sn, y, -x * sn + z * c];
  const pts = s.pts.map(P);
  const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])));
  return { tag: s.tag, pts, axes: s.axes.map(D), edges: s.edges.map(D), lo, hi };
}

/** Do two convex solids overlap by more than eps metres? (separating axes: both sets of face axes + edge crosses) */
export function solidsMeet(a, b, eps = 0.02) {
  if (a.lo && b.lo) for (let k = 0; k < 3; k++) if (a.hi[k] <= b.lo[k] + eps || b.hi[k] <= a.lo[k] + eps) return false;
  const test = ax => {
    const l = Math.hypot(...ax); if (l < 1e-6) return false;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of a.pts) { const v = (p[0] * ax[0] + p[1] * ax[1] + p[2] * ax[2]) / l; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const p of b.pts) { const v = (p[0] * ax[0] + p[1] * ax[1] + p[2] * ax[2]) / l; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    return a1 <= b0 + eps || b1 <= a0 + eps;
  };
  for (const ax of a.axes) if (test(ax)) return false;
  for (const ax of b.axes) if (test(ax)) return false;
  for (const ea of a.edges) for (const eb of b.edges) if (test(cross(ea, eb))) return false;
  return true;
}

/** The parts of a house that reach past one of its declared party walls (h.party: local x sides, -1 / 1) by > tol. */
export function crossesParty(h, parts, tol = 0.025, S = null) {
  const out = [];
  for (const side of h.party || []) for (const s of houseSolids(h, parts, S)) {
    const m = Math.max(...s.pts.map(p => p[0] * side));
    if (m > h.w / 2 + tol) out.push({ side, tag: s.tag, by: r3(m - h.w / 2) });
  }
  return out;
}

/** Two houses that share a party wall: the same facing and one's party side on the other's (their wall planes meet). */
export function partyPair(a, b, tol = 0.06) {
  if (Math.abs(Math.atan2(Math.sin(a.facing - b.facing), Math.cos(a.facing - b.facing))) > 0.01) return false;
  const c = Math.cos(a.facing), s = Math.sin(a.facing), dx = b.at[0] - a.at[0], dz = b.at[1] - a.at[1];
  const lx = dx * c - dz * s, lz = dx * s + dz * c, side = Math.sign(lx);
  return (a.party || []).includes(side) && (b.party || []).includes(-side) && Math.abs(Math.abs(lx) - (a.w + b.w) / 2) < tol && Math.abs(lz) < (a.d + b.d) / 2;
}

/**
 * Every place two houses' real volumes cut into each other: [{ a, b, tagA, tagB }] for houses that do not share a party
 * wall (roof eaves, chimneys, dormers, jetties, signs, walls — every solid), and [{ a, side, tag, by }] for a house whose
 * part reaches past its own party wall. houses = [{ house, parts }] (describeLayout's L.houses). Empty = no clipping.
 */
export function roofClashes(houses, S, { eps = 0.02, partyTol = 0.025 } = {}) {
  const W = houses.map(({ house: h, parts }) => {
    const sol = houseSolids(h, parts, S).map(s => toWorldSolid(s, h));
    const lo = [0, 1, 2].map(k => Math.min(...sol.map(s => s.lo[k]))), hi = [0, 1, 2].map(k => Math.max(...sol.map(s => s.hi[k])));
    return { h, sol, lo, hi };
  });
  const out = [];
  for (const { house: h, parts } of houses) for (const c of crossesParty(h, parts, partyTol, S)) out.push({ a: h.id, ...c });
  for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) {
    const A = W[i], B = W[j];
    if (A.hi[0] <= B.lo[0] || B.hi[0] <= A.lo[0] || A.hi[2] <= B.lo[2] || B.hi[2] <= A.lo[2]) continue;
    if (partyPair(A.h, B.h)) continue;                            // (each side is held to its own side of the wall above)
    let hit = null;
    for (const sa of A.sol) { for (const sb of B.sol) if (solidsMeet(sa, sb, eps)) { hit = [sa.tag, sb.tag]; break; } if (hit) break; }
    if (hit) out.push({ a: A.h.id, b: B.h.id, tagA: hit[0], tagB: hit[1] });
  }
  return out;
}
