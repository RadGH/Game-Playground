// Realm Kit — where boats can go: the navigable rivers of a realm as routes a game can sail (README "Boats").
//
//   const net = realm.boatRoutes({ beam: 6, draft: 1.2, turn: 25, margin: 2 })    (cached per boat)
//   net.routes    [{ id, reach, i0, i1, pts: [{ x, z, y, w, d, clear }], length, up: end, down: end, river, trunk }]
//                 a stretch of one river the boat can sail, listed upstream → downstream; `clear` = the width (m) of
//                 water at least `draft` deep there (the boat needs beam + 2 × margin); end = { kind: 'sea' | 'join'
//                 (into another river) | 'lake' | 'source' | 'edge' | 'rapids' | 'falls' | 'shallows', … }
//   net.links     [{ a: [route, 'up'|'down'], b: [route, 'up'|'down'] | null, kind: 'join' | 'lake' | 'sea', i?, lake?, length }]
//   net.spots     turn-around spots on the routes: [{ id, kind: 'harbour' | 'pool' | 'bend' | 'confluence' | 'lake',
//                 x, z, y (water level), route, i, room (m: radius of deep enough water), fits (this boat can turn) }]
//   net.portages  [{ id, kind: 'falls' | 'rapids', x, z, y, to: { x, z, y } | null, drop (m), length (m), below, above }]
//                 where navigation breaks: carry the boat from (x, z) up to `to` (the next route upstream), if any
//   net.fromSea   Map route id → { down, up } metres of sailing from the sea (Infinity: not reachable by water)
//   net.furthest  { route, end, x, z, y, km } the furthest point a boat can sail to from the sea
//   net.path(routeId, end = 'up') → legs from the sea: [{ route, from, to } | { lake, from: [x, z], to: [x, z] }]
//   net.stats     { routes, km, kmFromSea, spots: {kind: n}, portages, furthestKm }
import { clearWidth, turnRoom } from './water.js';

export function boatRoutes(realm, { beam = 6, draft = 1.2, turn = 25, margin = 2 } = {}) {
  const W = realm.water, R = W.reaches || [];
  // each reach's points by index (the rivers are its runs of one style, sharing their joint points)
  const P = R.map(r => new Array(r.n));
  for (const rv of W.rivers) { if (!rv.wet || !P[rv.reach]) continue; rv.pts.forEach((p, k) => { P[rv.reach][rv.i0 + k] = p; }); }
  const need = beam + 2 * margin, room = turn + beam + 2 * margin;
  const ok = p => p && !p.r && p.d >= draft + 0.2 && clearWidth(p.w, p.d, draft) >= need;
  const dropAt = (pts, i) => (pts[i] && pts[i + 1] ? pts[i].y - pts[i + 1].y : 0);
  const cause = (pts, i) => (!pts[i] ? 'shallows' : pts[i].r ? 'rapids' : dropAt(pts, i - 1) > 1.5 || dropAt(pts, i) > 1.5 ? 'falls' : 'shallows');
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  const routes = [], byReach = new Map();
  R.forEach((r, ri) => {
    const pts = P[ri]; if (!pts || !r.wet) return;
    for (let i = 0; i < pts.length;) {
      if (!ok(pts[i])) { i++; continue; }
      let j = i; while (j + 1 < pts.length && ok(pts[j + 1]) && dropAt(pts, j) <= 1.5) j++;
      if (j - i >= 2) {
        const seg = pts.slice(i, j + 1).map(p => ({ x: p.x, z: p.z, y: p.y, w: p.w, d: p.d, clear: +clearWidth(p.w, p.d, draft).toFixed(1) }));
        const along = [0]; for (let k = 1; k < seg.length; k++) along.push(along[k - 1] + dist(seg[k], seg[k - 1]));
        const up = i === 0 ? (r.fromLake >= 0 ? { kind: 'lake', lake: r.fromLake } : { kind: 'source' }) : { kind: cause(pts, i - 1) };
        const atEnd = j >= pts.length - 2;
        const down = !atEnd ? { kind: cause(pts, j + 1) } : r.end === 'sea' ? { kind: 'sea' } : r.end === 'join' && r.into ? { kind: 'join', reach: r.into.reach, i: r.into.i } : r.end === 'lake' ? { kind: 'lake', lake: r.lake } : { kind: 'edge' };
        const rt = { id: 'boat' + routes.length, reach: ri, i0: i, i1: j, pts: seg, along, length: Math.round(along.at(-1)), up, down, trunk: r.trunk };
        routes.push(rt);
        if (!byReach.has(ri)) byReach.set(ri, []); byReach.get(ri).push(rt);
      }
      i = j + 1;
    }
  });
  const find = (reach, i) => (byReach.get(reach) || []).find(rt => i >= rt.i0 - 1 && i <= rt.i1 + 1);

  // the graph: route ends are nodes; a route joins its two ends; joins, lakes and the sea connect them
  const links = [];
  const lakeEnds = new Map();
  for (const rt of routes) {
    if (rt.down.kind === 'sea') links.push({ a: [rt, 'down'], b: null, kind: 'sea', length: 0 });
    if (rt.down.kind === 'join') { const B = find(rt.down.reach, rt.down.i); if (B) links.push({ a: [rt, 'down'], b: [B, 'at'], i: Math.max(0, Math.min(B.pts.length - 1, rt.down.i - B.i0)), kind: 'join', length: 0 }); }
    for (const e of ['up', 'down']) if (rt[e].kind === 'lake') { const L = rt[e].lake; if (!lakeEnds.has(L)) lakeEnds.set(L, []); lakeEnds.get(L).push([rt, e]); }
  }
  for (const [L, ends] of lakeEnds) for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) {
    const pa = ends[a][1] === 'up' ? ends[a][0].pts[0] : ends[a][0].pts.at(-1), pb = ends[b][1] === 'up' ? ends[b][0].pts[0] : ends[b][0].pts.at(-1);
    links.push({ a: ends[a], b: ends[b], kind: 'lake', lake: L, length: Math.round(dist(pa, pb)) });
  }

  // sailing distance from the sea (Dijkstra over route ends; a join enters the other river part way along)
  const D = new Map(routes.map(rt => [rt.id, { down: Infinity, up: Infinity }])), prev = new Map();
  const q = [];
  const relax = (rt, end, d, leg, fromKey) => { const o = D.get(rt.id); if (d < o[end] - 1e-6) { o[end] = d; prev.set(rt.id + ':' + end, { leg, fromKey }); q.push([d, rt, end]); } };
  for (const l of links) if (l.kind === 'sea') relax(l.a[0], 'down', 0, null, null);
  const adj = new Map();
  const addAdj = (key, f) => { if (!adj.has(key)) adj.set(key, []); adj.get(key).push(f); };
  for (const l of links) {
    if (l.kind === 'join') {
      const [A] = l.a, [B] = l.b, i = l.i;
      // from B at index i to A's down end, and back
      addAdj(B.id + ':down', d => relax(A, 'down', d + (B.along.at(-1) - B.along[i]), { route: B.id, from: B.pts.length - 1, to: i }, B.id + ':down'));
      addAdj(B.id + ':up', d => relax(A, 'down', d + B.along[i], { route: B.id, from: 0, to: i }, B.id + ':up'));
      addAdj(A.id + ':down', d => { relax(B, 'down', d + (B.along.at(-1) - B.along[i]), { route: B.id, from: i, to: B.pts.length - 1 }, A.id + ':down'); relax(B, 'up', d + B.along[i], { route: B.id, from: i, to: 0 }, A.id + ':down'); });
    }
    if (l.kind === 'lake') {
      const [A, ea] = l.a, [B, eb] = l.b;
      const pa = ea === 'up' ? A.pts[0] : A.pts.at(-1), pb = eb === 'up' ? B.pts[0] : B.pts.at(-1);
      addAdj(A.id + ':' + ea, d => relax(B, eb, d + l.length, { lake: l.lake, from: [pa.x, pa.z], to: [pb.x, pb.z] }, A.id + ':' + ea));
      addAdj(B.id + ':' + eb, d => relax(A, ea, d + l.length, { lake: l.lake, from: [pb.x, pb.z], to: [pa.x, pa.z] }, B.id + ':' + eb));
    }
  }
  while (q.length) {
    let bi = 0; for (let k = 1; k < q.length; k++) if (q[k][0] < q[bi][0]) bi = k;
    const [d, rt, end] = q.splice(bi, 1)[0];
    if (d > D.get(rt.id)[end] + 1e-6) continue;
    const other = end === 'down' ? 'up' : 'down';
    relax(rt, other, d + rt.length, { route: rt.id, from: end === 'down' ? rt.pts.length - 1 : 0, to: end === 'down' ? 0 : rt.pts.length - 1 }, rt.id + ':' + end);
    for (const f of adj.get(rt.id + ':' + end) || []) f(d);
  }
  let furthest = null;
  for (const rt of routes) for (const end of ['up', 'down']) {
    const d = D.get(rt.id)[end]; if (!isFinite(d)) continue;
    if (!furthest || d > furthest.d) { const p = end === 'up' ? rt.pts[0] : rt.pts.at(-1); furthest = { route: rt.id, end, x: p.x, z: p.z, y: p.y, d }; }
  }
  if (furthest) { furthest.km = +(furthest.d / 1000).toFixed(2); delete furthest.d; }
  /** The legs from the sea to a route's end (each leg a stretch of one route, from → to point index, or a lake crossing). */
  function path(routeId, end = 'up') {
    const legs = []; let key = routeId + ':' + end;
    for (let g = 0; g < 100000; g++) { const p = prev.get(key); if (!p || !p.leg) break; legs.push(p.leg); key = p.fromKey; }
    return legs.reverse();
  }

  // turn-around spots on the routes, and whether THIS boat fits
  const spots = [];
  for (const s of W.spots || []) {
    let rt = null, i = -1;
    if (s.kind === 'lake' && s.lake !== undefined) { const e = lakeEnds.get(s.lake); rt = e?.[0]?.[0] || find(s.reach, s.i); i = rt ? (e?.[0]?.[1] === 'up' ? 0 : rt.pts.length - 1) : -1; }
    else { rt = find(s.reach, s.i); i = rt ? Math.max(0, Math.min(rt.pts.length - 1, s.i - rt.i0)) : -1; }
    if (!rt) continue;
    const r = s.lake !== undefined ? s.r : turnRoom(P[s.reach], s.i, draft);
    spots.push({ id: s.id, kind: s.kind, x: s.x, z: s.z, y: s.y, route: rt.id, i, room: Math.round(r), fits: 2 * r >= room, ...(s.riverLake !== undefined ? { riverLake: s.riverLake } : {}) });
  }
  // portages: where a route's upper end is rapids or falls; to the next route up the same river within 3 km
  const portages = [];
  for (const rt of routes) {
    if (rt.up.kind !== 'rapids' && rt.up.kind !== 'falls') continue;
    const pts = P[rt.reach], above = (byReach.get(rt.reach) || []).filter(o => o.i1 < rt.i0).sort((a, b) => b.i1 - a.i1)[0];
    const near = above && rt.i0 - above.i1 <= 150 ? above : null;
    const top = near ? pts[near.i1] : null, foot = pts[rt.i0];
    let len = 0; for (let k = near ? near.i1 : rt.i0; k < rt.i0; k++) if (pts[k] && pts[k + 1]) len += dist(pts[k], pts[k + 1]);
    portages.push({ id: 'portage' + portages.length, kind: rt.up.kind, x: foot.x, z: foot.z, y: foot.y, to: top ? { x: top.x, z: top.z, y: top.y } : null, drop: top ? +(top.y - foot.y).toFixed(1) : null, length: near ? Math.round(len) : null, below: rt.id, above: near?.id || null });
  }
  const kinds = {}; for (const s of spots) if (s.fits) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
  const stats = { routes: routes.length, km: +(routes.reduce((a, r) => a + r.length, 0) / 1000).toFixed(1), kmFromSea: +(routes.filter(r => isFinite(D.get(r.id).down) || isFinite(D.get(r.id).up)).reduce((a, r) => a + r.length, 0) / 1000).toFixed(1), spots: kinds, portages: portages.length, furthestKm: furthest?.km ?? 0 };
  return { routes, links, spots, portages, fromSea: D, furthest, path, stats, boat: { beam, draft, turn, margin } };
}
