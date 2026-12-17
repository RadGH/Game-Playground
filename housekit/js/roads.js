// House Kit — the road network (pure, no three.js). Owner 2026-11-30, on the Market tab: "we should find a way to solve
// the stray roads problem. No stray roads. There should be a connection made." And: "Roads should have road hierarchy …
// a downtown/market strip, branch off smaller roads and even smaller alleyways."
//
// THE RULE (data/styles.json `roads`): every street end meets
//   - another street (a T or a crossing: the lower tier's lane stops at the higher one's edge, a paved patch fills the
//     angle, small fillets round the corners — no gap, no two slabs over each other),
//   - a market square / square, a bridge end, a gate (js/castle.js), or
//   - runs on to the plot's edge as an exit road (`bounds`, or `exits` points; with neither, `exitMargin` m past
//     everything the description holds),
//   - or leads to a place a game names (`stops`: a mill, a cabin's door),
//   - or is flagged `deadEnd` (true = its far end, 'start', 'both'): it ends in a paved turning circle, not abruptly.
// Every square gets a paved connector from its open edge to the nearest street. A bridge end that touches nothing gets a
// road on to the nearest street or the edge. Farm tracks already run to the nearest road (planFarm).
//
//   const net = connectRoads(desc, S, { bounds })    → { streets, squares, bridges, gates, exits, bounds, joins, drives }
//       streets: the description's streets (pts, width, tier filled in; ends extended / trimmed) + new connector lanes
//       ({ connector: true, houses: false }); joins: what each end met [{ street, end, kind, to }]
//   roadParts(net, S, g)       → world parts: lanes cut at junctions, T / crossing patches, fillets, turning circles
//   roadKeepOut(net, pad)      → layout boxes over every lane (tagged `street`): no plot, house or prop on a road
//   roadIssues(net | layout)   → every stray end, cut-off square, loose bridge end: [] when the network is whole
//   endKind(net, st, end)      → what one end meets ({ kind, to } or null)
// A game that passes its own road graph (Oathwild) opts out per street with `connect: false` and checks its own network
// with roadIssues({ streets, squares, bridges, gates, exits, bounds }).

const r3 = v => Math.round(v * 1000) / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = a => Math.hypot(a[0], a[1]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TIER_ORDER = ['market', 'main', 'street', 'lane', 'alley'];

/** A street's centre line [[x, z]…] (from / to or pts). */
export function streetLine(st) { return (st.pts || [st.from, st.to]).map(p => [p[0], p[1]]); }
/** A street's tier: its own, else market (market: true), else a connector lane, else 'street'. */
export function tierOf(st) { return st.tier || (st.market ? 'market' : st.connector ? 'lane' : 'street'); }
/** Its width: its own, else a market street's, else its tier's (a plain street: streetPlan.lane). */
export function widthOf(st, S) {
  if (st.width != null) return st.width;
  if (st.market) return S.streetPlan.marketStreet.width;
  const t = tierOf(st);
  return t === 'street' ? S.streetPlan.lane : S.roads.tiers[t]?.width ?? S.streetPlan.lane;
}
const rankOf = st => { const i = TIER_ORDER.indexOf(tierOf(st)); return i < 0 ? 2 : i; };   // (the hierarchy: market strip, main street, street, lane, alley)

/** Closest point of segment a-b to p: { d, q, t }. */
function segClosest(p, a, b) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2)), q = add(a, mul(ab, t));
  return { d: dist(p, q), q, t };
}
/** Closest point of a polyline: { d, q, seg, u (arc length), tan }. */
export function lineClosest(pts, p) {
  let best = null, s = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const L = dist(pts[k], pts[k + 1]), c = segClosest(p, pts[k], pts[k + 1]);
    if (!best || c.d < best.d) best = { d: c.d, q: c.q, seg: k, u: s + c.t * L, tan: unit(sub(pts[k + 1], pts[k])) };
    s += L;
  }
  return best;
}
const lineLength = pts => pts.reduce((s, p, k) => k ? s + dist(pts[k - 1], p) : 0, 0);
/** Ray o + dir·t against segment a-b: t (> 0) or null. */
function raySeg(o, d, a, b) {
  const e = sub(b, a), den = crs(d, e);
  if (Math.abs(den) < 1e-9) return null;
  const ao = sub(a, o), t = crs(ao, e) / den, s = crs(ao, d) / den;
  return t > 1e-6 && s >= -1e-6 && s <= 1 + 1e-6 ? t : null;
}
/** A square's corners (its at, size [w, d], yaw — the house frame: local x across, z along, turned by yaw). */
function rectCorners(sq, grow = 0) {
  const [w, d] = sq.size, c = Math.cos(sq.yaw || 0), s = Math.sin(sq.yaw || 0);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => { const lx = sx * (w / 2 + grow), lz = sz * (d / 2 + grow); return [sq.at[0] + lx * c + lz * s, sq.at[1] - lx * s + lz * c]; });
}
function inRect(sq, p, grow = 0) {
  const c = Math.cos(sq.yaw || 0), s = Math.sin(sq.yaw || 0), ox = p[0] - sq.at[0], oz = p[1] - sq.at[1];
  const lx = ox * c - oz * s, lz = ox * s + oz * c;
  return Math.abs(lx) <= sq.size[0] / 2 + grow && Math.abs(lz) <= sq.size[1] / 2 + grow;
}
function rayPoly(o, d, P) { let best = null; for (let i = 0; i < P.length; i++) { const t = raySeg(o, d, P[i], P[(i + 1) % P.length]); if (t != null && (best == null || t < best)) best = t; } return best; }
/** Distance along the ray to where it leaves the bounds box [x0, z0, x1, z1] (o inside), or null. */
function rayBounds(o, d, B) {
  let t = Infinity;
  if (d[0] > 1e-9) t = Math.min(t, (B[2] - o[0]) / d[0]); else if (d[0] < -1e-9) t = Math.min(t, (B[0] - o[0]) / d[0]);
  if (d[1] > 1e-9) t = Math.min(t, (B[3] - o[1]) / d[1]); else if (d[1] < -1e-9) t = Math.min(t, (B[1] - o[1]) / d[1]);
  return Number.isFinite(t) && t > 1e-6 ? t : null;
}
const onBounds = (B, p, tol = 0.6) => !!B && (p[0] <= B[0] + tol || p[0] >= B[2] - tol || p[1] <= B[1] + tol || p[1] >= B[3] - tol);

const endPt = (st, e) => st.pts[e ? st.pts.length - 1 : 0];
/** The way out of a street's end (unit). */
const endDir = (st, e) => e ? unit(sub(st.pts[st.pts.length - 1], st.pts[st.pts.length - 2])) : unit(sub(st.pts[0], st.pts[1]));
const deadAt = (st, e) => st.deadEnd === 'both' || (st.deadEnd === 'start' ? e === 0 : st.deadEnd ? e === 1 : false);

/** What one end of a street meets: { kind: junction / square / bridge / gate / exit / deadEnd, to } or null (a stray end). */
export function endKind(net, st, e) {
  const p = endPt(st, e);
  for (const o of net.streets) {
    if (o === st) continue;
    const c = lineClosest(o.pts, p);
    if (c && c.d <= o.width / 2 + 0.05) return { kind: 'junction', to: o.id };
  }
  for (const sq of net.squares || []) if (inRect(sq, p, 0.6)) return { kind: 'square', to: sq.id };
  for (const b of net.bridges || []) for (const q of [b.a, b.b]) if (dist(p, q) <= Math.max(1.5, (b.width ?? 3) / 2 + 0.3)) return { kind: 'bridge', to: b.id ?? null };
  for (const g of net.gates || []) for (const q of [g.at, g.centre, g.inner].filter(Boolean)) if (dist(p, q) <= Math.max(2.5, (g.width ?? 4))) return { kind: 'gate', to: g.id ?? null };
  if (onBounds(net.bounds, p)) return { kind: 'exit', to: null };
  // a lane may lead to a place: a landmark's door, a cabin, a mill (net.stops [{ at, r, id }], a game's own)
  for (const q of net.stops || []) if (dist(p, q.at || q) <= (q.r ?? 6)) return { kind: 'stop', to: q.id ?? null };
  for (const x of net.exits || []) if (dist(p, x.at || x) <= 2) return { kind: 'exit', to: null };
  if (deadAt(st, e)) return { kind: 'deadEnd', to: null };
  return null;
}

/**
 * A street end that meets a bridge runs ONTO the deck's end (Deepmark #285, "bridge does not connect to road": the high
 * street stopped 1.5 m short of the bridge, a strip of grass between road and deck). endKind accepts an end up to
 * max(1.5, width / 2 + 0.3) m off; here the end point is moved onto the bridge end itself when the street comes in along
 * the bridge's line (within 30°), so the road leads straight onto the deck. Returns the gap closed (m) or 0.
 */
function snapToBridge(net, st, e, id) {
  const br = (net.bridges || []).find(b => (b.id ?? null) === id);
  if (!br) return 0;
  const p = endPt(st, e), [q, o] = dist(p, br.a) <= dist(p, br.b) ? [br.a, br.b] : [br.b, br.a];
  const g = dist(p, q);
  if (g < 0.02) return 0;
  const axis = unit(sub(o, q)), d = endDir(st, e);              // the street's end heading should run along the deck
  if (dot(axis, d) < Math.cos(Math.PI / 6)) return 0;
  st.pts = e ? [...st.pts.slice(0, -1), [q[0], q[1]]] : [[q[0], q[1]], ...st.pts.slice(1)];
  return r3(g);
}

/** Bounds round everything a description holds, `m` metres out (the plot's edge when the game gives none). */
function autoBounds(desc, streets, m) {
  const P = streets.flatMap(st => st.pts);
  for (const sq of [...(desc.markets || []), ...(desc.squares || [])]) P.push(...rectCorners({ at: sq.at || [0, 0], size: sq.size || [26, 20], yaw: sq.yaw || 0 }));
  for (const f of desc.farms || []) P.push(...rectCorners({ at: f.at, size: f.size, yaw: f.yaw || 0 }));
  for (const b of desc.bridges || []) P.push(b.a, b.b);
  for (const h of desc.houses || []) P.push(h.at);
  if (!P.length) return null;
  return [Math.min(...P.map(p => p[0])) - m, Math.min(...P.map(p => p[1])) - m, Math.max(...P.map(p => p[0])) + m, Math.max(...P.map(p => p[1])) + m];
}

/**
 * Make a description's roads one connected network (see the top of this file). Returns the network; the description
 * is not changed. `bounds` [x0, z0, x1, z1] = the plot's edge (desc.bounds wins); exits [[x, z]…] (desc.exits).
 */
export function connectRoads(desc, S, { bounds = null } = {}) {
  const R = S.roads;
  const streets = (desc.streets || []).map((st, i) => ({ ...st, id: st.id || 'street' + (i + 1), pts: streetLine(st), width: widthOf(st, S), tier: tierOf(st) }));
  const squares = [...(desc.markets || []), ...(desc.squares || [])].map((m, i) => ({ id: m.id || 'market' + (i + 1), at: m.at || [0, 0], size: m.size || S.market.size, yaw: m.yaw || 0, shops: m.shops ?? S.market.shops }));
  const bridges = (desc.bridges || []).map((b, i) => ({ id: 'bridge' + (i + 1), a: b.a, b: b.b, width: b.width ?? S.bridges?.[b.kind || 'wood']?.width ?? 3.2, road: b.road }));
  const B = desc.bounds || bounds || autoBounds(desc, streets, R.exitMargin);
  const net = { streets, squares, bridges, gates: [], exits: desc.exits || [], bounds: B, joins: [] };
  // forward along the ray from an end: the nearest street centre line, square edge or the plot's edge
  const castRay = (o, d, self) => {
    let best = null;
    for (const s2 of net.streets) {
      if (s2 === self) continue;
      for (let k = 0; k < s2.pts.length - 1; k++) { const t = raySeg(o, d, s2.pts[k], s2.pts[k + 1]); if (t != null && (!best || t < best.t)) best = { t, kind: 'junction', to: s2.id }; }
    }
    for (const sq of net.squares) { const t = rayPoly(o, d, rectCorners(sq)); if (t != null && (!best || t < best.t)) best = { t, kind: 'square', to: sq.id }; }
    if (B) { const t = rayBounds(o, d, B); if (t != null && (!best || t < best.t)) best = { t, kind: 'exit', to: null }; }
    return best;
  };
  // the nearest point of another street (ahead: only one at least ~70° off straight back along `dir`; never its own run-on)
  const nearestStreet = (p, self, dir = null) => { let best = null; for (const s2 of net.streets) { if (s2 === self || (self && s2.runOn === self.id)) continue; const c = lineClosest(s2.pts, p); if (!c || (dir && c.d > 1e-6 && dot(unit(sub(c.q, p)), dir) < 0.3)) continue; if (!best || c.d < best.d) best = { ...c, to: s2.id }; } return best; };
  const order = [...streets].sort((a, b) => rankOf(a, S) - rankOf(b, S));
  for (const st of order) {
    if (st.connect === false) continue;
    for (const e of [0, 1]) {
      const met = endKind(net, st, e);
      if (met?.kind === 'bridge') { const g = snapToBridge(net, st, e, met.to); if (g) met.snapped = g; }
      if (met) { net.joins.push({ street: st.id, end: e, ...met }); continue; }
      const o = endPt(st, e), d = endDir(st, e);
      // a stub just past a crossing (it crosses another street within `reach` of its end and then stops): trimmed back
      // to the crossing, so it is a T; else run on to whatever is ahead
      let trim = null;
      const Ls = lineLength(st.pts);
      for (const s2 of net.streets) {
        if (s2 === st) continue;
        for (let k = 0; k < st.pts.length - 1; k++) for (let q = 0; q < s2.pts.length - 1; q++) {
          const a = st.pts[k], b = st.pts[k + 1], dd = unit(sub(b, a)), t = raySeg(a, dd, s2.pts[q], s2.pts[q + 1]);
          if (t == null || t > dist(a, b)) continue;
          const u = lineLength(st.pts.slice(0, k + 1)) + t, stub = e ? Ls - u : u;
          if (stub > 0.3 && stub < Math.min(12, Ls / 3) && (!trim || stub < trim.stub)) trim = { stub, at: add(a, mul(dd, t)), k, to: s2.id };
        }
      }
      const ahead = castRay(o, d, st);
      if (trim && (!ahead || ahead.kind === 'exit' || trim.stub < ahead.t)) {
        if (e) { st.pts = [...st.pts.slice(0, trim.k + 1), trim.at]; } else { st.pts = [trim.at, ...st.pts.slice(trim.k + 1)]; }
        net.joins.push({ street: st.id, end: e, kind: 'junction', to: trim.to, trimmed: r3(trim.stub) });
        continue;
      }
      if (deadAt(st, e)) { net.joins.push({ street: st.id, end: e, kind: 'deadEnd', to: null }); continue; }
      // (a connector only to a street ahead of or beside the end — never back along the street itself)
      let nb0 = nearestStreet(o, st, d);
      if (nb0 && nb0.d > R.reach) nb0 = null;
      if (ahead && (ahead.t <= R.reach || !nb0)) {
        // (the run-on is a road of its own, same tier and width, with no houses: the street's houses stay where it was laid)
        const p = add(o, mul(d, ahead.t + (ahead.kind === 'square' ? 0.3 : 0)));
        const on = { id: `${st.id}-on${e}`, tier: st.tier, width: st.width, houses: false, runOn: st.id, ...(st.surface ? { surface: st.surface } : {}), pts: [o, p] };
        net.streets.push(on);
        net.joins.push({ street: st.id, end: e, kind: 'junction', to: on.id, runOn: on.id }, { street: on.id, end: 1, kind: ahead.kind, to: ahead.to, extended: r3(ahead.t) });
        continue;
      }
      // nothing ahead (or only a far edge): a connector lane to the nearest street ahead
      const nb = nb0;
      if (nb) {
        const c = { id: `${st.id}-link${e}`, tier: 'lane', connector: true, houses: false, pts: [o, nb.q], width: Math.min(st.width, S.roads.tiers.lane.width) };
        net.streets.push(c);
        net.joins.push({ street: st.id, end: e, kind: 'junction', to: c.id, connector: c.id });
      } else net.joins.push({ street: st.id, end: e, kind: null, to: null });
    }
  }
  // squares: a paved connector from the open edge (front first) to the street ahead of it, or the nearest street
  const EDGE = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };
  for (const sq of net.squares) {
    const open = ['front', 'left', 'right', 'back'].filter(k => !sq.shops.includes(k));
    if (!open.length) open.push('front');
    const c = Math.cos(sq.yaw), s = Math.sin(sq.yaw), W = ([lx, lz]) => [sq.at[0] + lx * c + lz * s, sq.at[1] - lx * s + lz * c];
    let best = null;
    for (const k of open) {
      const [nx, nz] = EDGE[k], mid = W([nx * sq.size[0] / 2, nz * sq.size[1] / 2]), n = unit(sub(W([nx, nz]), W([0, 0])));
      let hit = null;
      for (const s2 of net.streets) for (let q = 0; q < s2.pts.length - 1; q++) { const t = raySeg(mid, n, s2.pts[q], s2.pts[q + 1]); if (t != null && t <= R.reach && (!hit || t < hit.t)) hit = { t, to: s2.id }; }
      if (hit && (!best || hit.t < best.t)) best = { ...hit, mid, n, edge: k };
    }
    if (!best) {
      const k = open[0], [nx, nz] = EDGE[k], mid = W([nx * sq.size[0] / 2, nz * sq.size[1] / 2]), nb = nearestStreet(mid, null);
      if (nb) best = { t: nb.d, mid, n: unit(sub(nb.q, mid)), to: nb.to, edge: k, q: nb.q };
      else if (B) { const n = unit(sub(W([nx, nz]), W([0, 0]))), t = rayBounds(mid, n, B); if (t) best = { t, mid, n, to: null, edge: k, exit: true }; }
    }
    if (!best || best.t < 0.05) continue;
    const end = best.q || add(best.mid, mul(best.n, best.t));
    const cn = { id: `${sq.id}-way`, tier: 'lane', connector: true, houses: false, square: sq.id, edge: best.edge, pts: [add(best.mid, mul(best.n, -0.3)), end], width: R.square, surface: S.market.surfaces[S.market.surface] };
    net.streets.push(cn);
    net.joins.push({ street: cn.id, end: 0, kind: 'square', to: sq.id }, { street: cn.id, end: 1, kind: best.exit ? 'exit' : 'junction', to: best.to });
  }
  // a bridge end that touches no street: a road on from it. A drive the description lays up to the end counts as its
  // road (Deepmark #285: its country roads are drives, and a lane was laid from each deck end over them — one straight
  // across a wiggling road, one back over the deck itself); the road on never turns back across its own bridge (the
  // nearest street must lie ahead of the end)
  const drives = net.drives = (desc.drives || []).filter(dv => dv.pts?.length > 1).map(dv => ({ pts: dv.pts, width: dv.width ?? 3.4 }));
  for (const br of net.bridges) for (const [p, q] of [[br.a, br.b], [br.b, br.a]]) {
    if (br.road === false) continue;   // the game lays its own path to this bridge (Wyrmroad's Fenmere causeway, 2026-12-17)
    const touch = [...net.streets, ...drives].some(st => [0, 1].some(e => dist(endPt(st, e), p) <= Math.max(1.5, br.width / 2 + 0.3)) || lineClosest(st.pts, p).d <= st.width / 2 + 0.3);
    if (touch) continue;
    const d = unit(sub(p, q)), ahead = castRay(p, d, null), nb = nearestStreet(p, null, d);
    const to = ahead && (ahead.t <= R.reach || !nb) ? add(p, mul(d, ahead.t)) : nb ? nb.q : null;
    if (!to) continue;
    net.streets.push({ id: `${br.id}-road${net.streets.length}`, tier: 'lane', connector: true, houses: false, bridge: br.id, pts: [p, to], width: Math.min(br.width + 0.6, S.roads.tiers.lane.width) });
  }
  // (a straight street run on stays one straight line: points in line with their neighbours are dropped)
  for (const st of net.streets) {
    const P = [st.pts[0]];
    for (let k = 1; k < st.pts.length - 1; k++) { const a = P[P.length - 1], b = st.pts[k], c = st.pts[k + 1]; if (Math.abs(crs(unit(sub(b, a)), unit(sub(c, b)))) > 1e-4 || dot(sub(b, a), sub(c, b)) < 0) P.push(b); }
    P.push(st.pts[st.pts.length - 1]);
    st.pts = P.map(p => [r3(p[0]), r3(p[1])]);
  }
  return net;
}

/** Every stray end, cut-off square and loose bridge end of a network (or a layout's `roads`). [] = connected. */
export function roadIssues(netOrLayout) {
  const net = netOrLayout.roads && !netOrLayout.streets ? netOrLayout.roads : netOrLayout;
  const out = [];
  for (const st of net.streets) for (const e of [0, 1]) if (!endKind(net, st, e)) out.push({ what: 'stray end', street: st.id, end: e, at: endPt(st, e).map(r3) });
  for (const sq of net.squares || []) {
    const P = rectCorners(sq), touch = net.streets.some(st => [0, 1].some(e => inRect(sq, endPt(st, e), 0.6)) || P.some((a, i) => { const b = P[(i + 1) % 4]; for (let k = 0; k <= 8; k++) { const p = add(a, mul(sub(b, a), k / 8)); if (lineClosest(st.pts, p).d <= st.width / 2 + 0.3) return true; } return false; }));
    if (!touch) out.push({ what: 'square cut off', square: sq.id, at: sq.at });
  }
  for (const br of net.bridges || []) for (const p of [br.a, br.b]) {
    const touch = [...net.streets, ...(net.drives || [])].some(st => [0, 1].some(e => dist(endPt(st, e), p) <= Math.max(1.5, (br.width ?? 3) / 2 + 0.3)) || lineClosest(st.pts, p).d <= st.width / 2 + 0.3);
    if (!touch) out.push({ what: 'bridge end', bridge: br.id, at: p });
  }
  return out;
}

// ---------------------------------------------------------------- drawing
/** A paved strip a → b, `width` across, top `lift` over the ground, one piece (the kit's lane / path shape). */
export function stripPart(a, b, width, g, top, tag, lift = 0.05, side = '#b8b0a4') {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 0.01, n = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
  const at = u => [a[0] + dx * u / L, a[1] + dz * u / L];
  const prof = [...us.map(u => [r3(u), r3(g(...at(u)) + lift)]), ...us.slice().reverse().map(u => [r3(u), r3(g(...at(u)) - 0.4)])];
  return { s: 'prism', m: 'fieldstone', t: side, top, pts: prof, h: r3(width), p: [r3(a[0]), 0, r3(a[1])], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag, ab: [[r3(a[0]), r3(a[1])], [r3(b[0]), r3(b[1])]] };
}
/** A flat paved polygon (convex, world [x, z] corners) on the ground: a fan of triangles at the lane's height. */
function patch(P, g, top, lift, tag) {
  const out = [], Y = p => [r3(p[0]), r3(g(p[0], p[1]) + lift), r3(p[1])];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[0], b = P[i], c = P[i + 1];
    if (Math.abs(crs(sub(b, a), sub(c, a))) < 1e-4) continue;
    out.push({ s: 'tri', m: top[0], t: top[1], pts: [Y(a), Y(b), Y(c)], p: [r3((a[0] + b[0] + c[0]) / 3), 0, r3((a[1] + b[1] + c[1]) / 3)], tag });
  }
  return out;
}

/** Where a street comes into another (it reaches J on o's centre line travelling along d): how far back its lane stops,
 *  the patch that fills the angle and the two fillets. */
function tPiece(st, o, J, d, S) {
  const c = lineClosest(o.pts, J), tA = c.tan;
  let nA = [-tA[1], tA[0]]; if (dot(nA, d) > 0) nA = mul(nA, -1);          // o's side the street comes from
  const ddn = -dot(d, nA);                                                   // > 0: how square it comes in
  if (ddn < 0.25) return null;                                               // (nearly parallel: no piece)
  const wa = o.width / 2, wb = st.width / 2, lft = [-d[1], d[0]];
  const sOf = sg => (wa - dot(sub(add(J, mul(lft, sg * wb)), c.q), nA)) / ddn;
  const sL = sOf(1), sR = sOf(-1), sCut = Math.max(sL, sR, 0);
  const QL = add(add(J, mul(lft, wb)), mul(d, -sL)), QR = add(add(J, mul(lft, -wb)), mul(d, -sR));
  const CL = add(add(J, mul(lft, wb)), mul(d, -sCut)), CR = add(add(J, mul(lft, -wb)), mul(d, -sCut));
  const f = Math.min(S.roads.fillet, wb);
  const fil = [];
  for (const [Q, sg] of [[QL, 1], [QR, -1]]) { const e = dot(tA, lft) * sg > 0 ? tA : mul(tA, -1); fil.push([Q, add(Q, mul(e, f)), add(Q, mul(d, -f))]); }
  return { sCut, patch: [CL, QL, QR, CR], fillets: fil };
}

/** Every lane, junction patch, fillet and turning circle of a network, as world parts. */
export function roadParts(net, S, g, { culture = null } = {}) {
  const R = S.roads, lift = R.lift, parts = [];
  const surfOf = st => st.surface || (st.tier === 'street' && culture?.lane ? culture.lane : null) || R.tiers[st.tier]?.surface || culture?.lane || ['cobbles', '#d0c8bc'];
  const before = (a, b) => rankOf(a, S) < rankOf(b, S) || (rankOf(a, S) === rankOf(b, S) && net.streets.indexOf(a) < net.streets.indexOf(b));
  for (const st of net.streets) {
    if (st.lane === false) continue;
    const L = lineLength(st.pts), cuts = [], ext = [0, 0], top = surfOf(st);
    // the ends: a T into another street (this one stops at its edge), a corner (the other one runs on past its end), a
    // turning circle
    for (const e of [0, 1]) {
      const J = endPt(st, e), d = mul(endDir(st, e), 1);
      const o = net.streets.find(o2 => o2 !== st && lineClosest(o2.pts, J).d <= o2.width / 2 + 0.05);
      if (o) {
        const oEnd = [0, 1].find(k => dist(endPt(o, k), J) < 0.5);
        if (oEnd != null && before(st, o)) {                                 // both end here and this one wins: it runs on, o stops
          const sin = Math.abs(crs(d, endDir(o, oEnd)));
          if (sin > 0.25) ext[e] = Math.min(o.width, o.width / 2 / sin + 0.2);
          continue;
        }
        const T = tPiece(st, o, J, d, S);
        if (!T) continue;
        cuts.push(e ? [L - T.sCut, L + 1] : [-1, T.sCut]);
        parts.push(...patch(T.patch, g, top, lift, 'junction'));
        for (const F of T.fillets) parts.push(...patch(F, g, top, lift - 0.004, 'junction'));
        continue;
      }
      if (deadAt(st, e)) {
        const Rr = Math.max(R.turn, st.width * 0.9), back = Math.sqrt(Math.max(0, Rr * Rr - (st.width / 2) ** 2));
        cuts.push(e ? [L - back, L + 1] : [-1, back]);
        const a0 = Math.atan2(d[1], d[0]), half = Math.asin(Math.min(1, st.width / 2 / Rr)), poly = [];
        for (let i = 0; i <= 20; i++) { const a = a0 + Math.PI - half - (2 * Math.PI - 2 * half) * i / 20; poly.push(add(J, [Math.cos(a) * Rr, Math.sin(a) * Rr])); }
        parts.push(...patch(poly, g, top, lift, 'turning circle'));
      }
    }
    // crossings mid-way: the later / lower street is cut where the other passes through
    for (const o of net.streets) {
      if (o === st || !before(o, st) || o.lane === false) continue;
      let s0 = 0;
      for (let k = 0; k < st.pts.length - 1; k++) {
        const a = st.pts[k], b = st.pts[k + 1], dd = unit(sub(b, a)), Lk = dist(a, b);
        for (let q = 0; q < o.pts.length - 1; q++) {
          const t = raySeg(a, dd, o.pts[q], o.pts[q + 1]);
          if (t == null || t > Lk) continue;
          const u = s0 + t; if (u < 0.5 || u > L - 0.5) continue;
          const J = add(a, mul(dd, t));
          if ([0, 1].some(k2 => dist(endPt(o, k2), J) < 0.5)) continue;       // (o ends on this one: o's own T)
          const A = tPiece(st, o, J, dd, S), Bk = tPiece(st, o, J, mul(dd, -1), S);
          if (!A || !Bk) continue;
          cuts.push([u - A.sCut, u + Bk.sCut]);
          for (const T of [A, Bk]) { parts.push(...patch(T.patch, g, top, lift, 'crossing')); for (const F of T.fillets) parts.push(...patch(F, g, top, lift - 0.004, 'crossing')); }
        }
        s0 += Lk;
      }
    }
    // the lane: a strip per stretch between the cuts
    let s0 = 0;
    for (let k = 0; k < st.pts.length - 1; k++) {
      const a = st.pts[k], b = st.pts[k + 1], Lk = dist(a, b), dd = unit(sub(b, a));
      let lo = s0 - (k === 0 ? ext[0] : 0), hi = s0 + Lk + (k === st.pts.length - 2 ? ext[1] : 0);
      let spans = [[lo, hi]];
      for (const [c0, c1] of cuts) spans = spans.flatMap(([x0, x1]) => c1 <= x0 || c0 >= x1 ? [[x0, x1]] : [[x0, Math.min(x1, c0)], [Math.max(x0, c1), x1]].filter(([p, q]) => q - p > 0.05));
      for (const [x0, x1] of spans) parts.push(stripPart(add(a, mul(dd, x0 - s0)), add(a, mul(dd, x1 - s0)), st.width, g, top, st.connector ? 'connector' : 'lane', lift));
      s0 += Lk;
    }
  }
  return parts;
}

/** Layout boxes over every lane and turning circle (`pad` metres each side), tagged with the street's id. */
export function roadKeepOut(net, pad = 0.3, S = null) {
  const out = [];
  for (const st of net.streets) {
    for (let k = 0; k < st.pts.length - 1; k++) {
      const a = st.pts[k], b = st.pts[k + 1], L = dist(a, b); if (L < 0.05) continue;
      out.push({ at: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2)], w: r3(st.width + 2 * pad), d: r3(L), yaw: r3(Math.atan2(b[0] - a[0], b[1] - a[1])), street: st.id, road: true });
    }
    for (const e of [0, 1]) if (deadAt(st, e)) { const Rr = Math.max(S?.roads?.turn ?? 4.2, st.width * 0.9) + pad, J = endPt(st, e); out.push({ at: J, w: r3(2 * Rr), d: r3(2 * Rr), yaw: 0, street: st.id, road: true }); }
  }
  return out;
}
