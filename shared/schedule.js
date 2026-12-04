// Schedule Kit — townsfolk's days (K5, 2026-12-04). Pure: no three.js, no DOM, no Math.random — the same file runs in a
// page, in node tests and on a game server, and the same town + seed + day + minute gives the same answer everywhere
// (so a multiplayer game sends nothing for its townsfolk: every client works out where each one is from the clock).
//
//   const town   = createTown(src)                               // anchors + lots (+ boxes / roads, or your own route())
//   const roster = makeRoster(town, DATA, { seed, count })       // who lives here: jobs from the lots, homes, roles
//   const ctx    = { town, data: DATA, rate, weather, season }   // rate = game minutes per real second
//   planDay(npc, day, ctx)            → { blocks, segs }  the day as stays / walks / rounds (cached)
//   whereAt(npc, day, minute, ctx)    → { x, z, heading, moving, act, label, clip, anchor, lot, inside, … }
//   const life = createTownLife({ town, data, roster, rate, … })  // a game's runtime: near people on the Crowd Kit,
//   life.update(dt, { day, minute, focus: [x, z] })              // far ones placed coarsely a few per frame
//   life.find(id) / life.who(x, z, r) / life.atLot(lotId) / life.isOpen(lotId) / life.staffed(lotId) / life.stats()
//
// Conventions: positions [x, z] in metres; minutes from midnight; `day` an integer (day 0 = DATA.firstDay, a Monday by
// default); heading looks along (sin h, cos h) — the Crowd Kit's and Oathwild's. House Kit anchors face the other way
// (they look along −sin, −cos), so an anchor's heading here is its facing + π.
// Data: shared/schedule-data.js (activities, jobs, roles, weather, seasons). README: schedulekit/README.md.
import { createCrowd } from './crowd.js';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const TAU = Math.PI * 2;
const r2 = v => Math.round(v * 100) / 100;

// ------------------------------------------------------------------------------------------------ clock + hashing
/** '07:30' → 450; a number passes through. */
export function hm(s) { if (typeof s === 'number') return s; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); }
/** 450 → '07:30' (any minute, wraps a day). */
export function clockText(m) { const t = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
/** The weekday of a day number ('mon'…). */
export const dayName = (day, data = null) => DAYS[(((day + DAYS.indexOf(data?.firstDay || 'mon')) % 7) + 7) % 7];
/** The season of a day number (data.seasonDays days a season, spring first) unless the game says. */
export const seasonOf = (day, data = null) => SEASONS[Math.floor((((day % (4 * (data?.seasonDays || 28))) + 4 * (data?.seasonDays || 28)) % (4 * (data?.seasonDays || 28))) / (data?.seasonDays || 28))];

/**
 * Is something with these hours open at minute m (0-1440) on weekday d? hours = the House Kit's { open, close, days }
 * in HOURS (close < open = past midnight; days = the days it OPENS: a saloon open Fri 11:00–01:00 is open at 00:30 on Sat).
 * No hours = always open.
 */
export function openAt(hours, m, d = null) {
  if (!hours) return true;
  const o = (hours.open ?? 0) * 60, c = (hours.close ?? 24) * 60;
  const dayOk = x => !x || !hours.days || hours.days.includes(x);
  if (c > o) return m >= o && m < c && dayOk(d);
  if (m >= o) return dayOk(d);
  if (m < c) return dayOk(d ? DAYS[(DAYS.indexOf(d) + 6) % 7] : null);
  return false;
}

/** 32-bit hash of anything printable (FNV-1a + a final mix). */
export function hash(...xs) {
  let h = 2166136261 >>> 0;
  for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x2f; h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
const r01 = (...xs) => hash(...xs) / 4294967296;
function pickW(list, w, u) { let tot = 0; for (const x of list) tot += w(x); let t = u * tot; for (const x of list) { t -= w(x); if (t <= 0) return x; } return list[list.length - 1]; }

// ------------------------------------------------------------------------------------------------ the town
/**
 * A town the planner can use. src:
 *   anchors  [{ id, type, name?, lot?, at:[x,z], facing?, hours?, route?, elevated? }]   (House Kit settlement shape)
 *   lots     [{ id, label?, role, kind?, hours?, staff?, anchors:[ids] }]
 *   patrols  [{ id, name?, pts, hours, elevated? }]                                       (optional)
 *   bounds   [x0, z0, x1, z1]
 *   and EITHER route(fromXZ, toXZ) → [[x,z]…] (the game's own path finder)
 *   OR boxes [{ at, w, d, yaw, y0? }] (House Kit colliders) + circles [{ x, z, r }] + roads [{ pts:[[x,z]…] }]: the kit
 *      builds a walk grid (0.5 m, colliders grown by a person's 0.3 m) and a way-point graph over it.
 * Returns { anchors, anchor(id), lots, lot(id), patrols, byType, route(aId, bId), free(x, z), obstacles, issues, … }.
 */
export function createTown(src) {
  const anchors = src.anchors.filter(a => !a.elevated).map(a => ({ ...a }));
  const A = new Map(anchors.map(a => [a.id, a]));
  const lots = (src.lots || []).map(l => ({ ...l, anchors: (l.anchors || []).filter(id => A.has(id)) }));
  const L = new Map(lots.map(l => [l.id, l]));
  const byType = {};
  for (const a of anchors) (byType[a.type] ||= []).push(a);
  const patrols = (src.patrols || []).filter(p => !p.elevated && p.pts?.length > 1).map(p => ({ ...p, id: p.id || anchors.find(a => a.type === 'patrol' && a.name === p.name)?.id || p.name }));
  const issues = [];
  const T = {
    id: src.id || 'town', label: src.label || src.id || 'Town', bounds: src.bounds, anchors, lots, patrols, byType, issues,
    anchor: id => A.get(id) || null, lot: id => L.get(id) || null,
    /** a lot's anchors (optionally only these types, in this order of preference) */
    lotAnchors(lotId, types = null) {
      const l = L.get(lotId); if (!l) return [];
      const list = l.anchors.map(id => A.get(id)).filter(Boolean);
      if (!types) return list;
      const out = []; for (const t of types) for (const a of list) if (a.type === t && !out.includes(a)) out.push(a);
      return out;
    },
    doorOf(lotId) { return T.lotAnchors(lotId, ['door', 'home'])[0] || T.lotAnchors(lotId)[0] || null; },
    isOpen(lotId, day, minute, data = null) { const l = L.get(lotId); return !!l && openAt(l.hours, ((minute % 1440) + 1440) % 1440, dayName(day, data)); },
    boxes: src.boxes || [], circles: src.circles || [],
  };
  T.obstacles = obstaclesOf(T.boxes, T.circles);
  // the walk grid (also when a game routes itself: free() keeps social spots out of walls)
  const grid = src.boxes || src.circles ? walkGrid(src.bounds, src.boxes || [], src.circles || []) : null;
  T.grid = grid;
  T.free = (x, z) => (grid ? grid.free(x, z) : true);
  const cache = new Map();
  if (src.route) {
    T.routeXZ = src.route;
    T.route = (a, b) => {
      if (a === b) return null;
      const k = a + '|' + b; let r = cache.get(k);
      if (r === undefined) { const pa = A.get(a), pb = A.get(b); const pts = pa && pb ? src.route(pa.at, pb.at) : null; r = pts && pts.length ? packPath(pts, pa.at, pb.at) : null; cache.set(k, r); }
      return r;
    };
  } else {
    const nav = buildNav(T, grid, src.roads || [], issues);
    T.nav = nav;
    T.route = (a, b) => {
      if (a === b) return null;
      const k = a + '|' + b; let r = cache.get(k);
      if (r === undefined) { r = nav.route(a, b); cache.set(k, r); }
      return r;
    };
    T.routeXZ = (from, to) => nav.routeXZ(from, to);
  }
  T.reachable = (a, b) => a === b || !!T.route(a, b);
  return T;
}

/** A House Kit settlement plan (housekit/js/settlement.js planSettlement) → createTown's src. */
export function townFromSettlement(P, extra = {}) {
  const L = P.layout;
  const roads = [...L.roads.streets.map(s => ({ pts: s.pts, width: s.width })), ...(P.desc.drives || []).map(d => ({ pts: d.pts, width: d.width ?? 3.4 }))];
  return {
    id: P.id, label: P.label, bounds: P.bounds, anchors: P.anchors, patrols: P.patrols,
    lots: P.lots.map(l => ({ ...l, kind: l.kind || kindOfHouse(L, l.house) })),
    boxes: L.boxes.filter(b => (b.y0 ?? 0) < 2.2 && b.kind !== 'lantern'), roads, ...extra,
  };
}
function kindOfHouse(L, id) { const h = id && (L.houses || []).find(x => (x.house?.id ?? x.id) === id); return (h?.house ? h.house.kind : h?.kind) || null; }

// still things for the Crowd Kit: square boxes as they are, a turned box as a row of circles along its long side
function obstaclesOf(boxes, circles) {
  const out = [];
  for (const b of boxes) {
    const q = ((b.yaw % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2), square = q < 0.01 || q > Math.PI / 2 - 0.01;
    if (square) { const turned = Math.round(b.yaw / (Math.PI / 2)) % 2 !== 0; out.push({ x: b.at[0], z: b.at[1], w: turned ? b.d : b.w, d: turned ? b.w : b.d }); continue; }
    const long = Math.max(b.w, b.d), short = Math.min(b.w, b.d), r = short / 2, n = Math.max(1, Math.ceil(long / short));
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (let i = 0; i < n; i++) {
      const t = -long / 2 + r + (long - 2 * r) * (n === 1 ? 0.5 : i / (n - 1));
      // local (lx across = w, lz along = d) → world: the inverse of insideBox's turn
      const lx = b.w >= b.d ? t : 0, lz = b.w >= b.d ? 0 : t;
      out.push({ x: b.at[0] + lx * c + lz * s, z: b.at[1] - lx * s + lz * c, r });
    }
  }
  for (const c of circles) out.push({ x: c.x, z: c.z, r: c.r });
  return out;
}

// ---- the walk grid: 0.5 m cells, every collider grown by a person's 0.3 m (as the House Kit's checkSettlement)
function walkGrid(bounds, boxes, circles, step = 0.5, R = 0.3) {
  const [x0, z0, x1, z1] = bounds, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const blocked = new Uint8Array(nx * nz);
  const cellOf = (x, z) => { const i = Math.floor((x - x0) / step), k = Math.floor((z - z0) / step); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i; };
  for (const b of boxes) {
    const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), hw = b.w / 2 + R, hd = b.d / 2 + R, ext = Math.hypot(hw, hd);
    const i0 = Math.max(0, Math.floor((b.at[0] - ext - x0) / step)), i1 = Math.min(nx - 1, Math.floor((b.at[0] + ext - x0) / step));
    const k0 = Math.max(0, Math.floor((b.at[1] - ext - z0) / step)), k1 = Math.min(nz - 1, Math.floor((b.at[1] + ext - z0) / step));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const ox = x0 + (i + 0.5) * step - b.at[0], oz = z0 + (k + 0.5) * step - b.at[1];
      if (Math.abs(ox * c - oz * s) <= hw && Math.abs(ox * s + oz * c) <= hd) blocked[k * nx + i] = 1;
    }
  }
  for (const q of circles) {
    const R2 = (q.r + R) ** 2, e = q.r + R;
    for (let k = Math.max(0, Math.floor((q.z - e - z0) / step)); k <= Math.min(nz - 1, Math.floor((q.z + e - z0) / step)); k++)
      for (let i = Math.max(0, Math.floor((q.x - e - x0) / step)); i <= Math.min(nx - 1, Math.floor((q.x + e - x0) / step)); i++) {
        const dx = x0 + (i + 0.5) * step - q.x, dz = z0 + (k + 0.5) * step - q.z; if (dx * dx + dz * dz < R2) blocked[k * nx + i] = 1;
      }
  }
  const free = (x, z) => { const c = cellOf(x, z); return c >= 0 && !blocked[c]; };
  /** can a person walk straight from a to b (the grid along the line)? */
  const los = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (step * 0.5)); for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; if (!free(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; };
  /** the nearest free spot within maxR metres (spiral over cells), or null */
  const nearestFree = (x, z, maxR = 3) => {
    if (free(x, z)) return [x, z];
    const ci = Math.floor((x - x0) / step), ck = Math.floor((z - z0) / step), n = Math.ceil(maxR / step);
    let best = null, bd = Infinity;
    for (let k = ck - n; k <= ck + n; k++) for (let i = ci - n; i <= ci + n; i++) {
      if (i < 0 || k < 0 || i >= nx || k >= nz || blocked[k * nx + i]) continue;
      const px = x0 + (i + 0.5) * step, pz = z0 + (k + 0.5) * step, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; best = [px, pz]; }
    }
    return best && bd <= maxR * maxR ? best : null;
  };
  return { x0, z0, nx, nz, step, blocked, cellOf, free, los, nearestFree };
}

// ---- the way-point graph: every anchor, road centre lines every 6 m and patrol corners, joined where a person can walk
// straight (≤ 22 m); a part cut off from the roads (a yard behind a fence gap) is joined by a grid search (its corners
// become way-points). Routes = Dijkstra on the graph, then pulled straight (a way-point is skipped when the next is in view).
function buildNav(T, G, roads, issues) {
  const nodes = [], idOf = new Map();
  const addNode = (x, z, key = null) => { const p = G.nearestFree(x, z, 3) || [x, z]; nodes.push({ x: p[0], z: p[1], key, adj: [] }); if (key) idOf.set(key, nodes.length - 1); return nodes.length - 1; };
  for (const a of T.anchors) addNode(a.at[0], a.at[1], a.id);
  for (const r of roads) for (let k = 0; k < r.pts.length - 1; k++) {
    const a = r.pts[k], b = r.pts[k + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let i = (k ? 1 : 0); i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (G.free(x, z)) addNode(x, z); }
  }
  for (const p of T.patrols) for (const q of p.pts) if (G.free(q[0], q[1])) addNode(q[0], q[1]);
  const link = (i, j) => { const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z); nodes[i].adj.push(j, d); nodes[j].adj.push(i, d); };
  const N0 = nodes.length;
  // spatial buckets so the pair test is near-only
  const B = new Map(), cs = 22, key = (x, z) => Math.floor(x / cs) * 100003 + Math.floor(z / cs);
  nodes.forEach((n, i) => { const k = key(n.x, n.z); let l = B.get(k); if (!l) B.set(k, l = []); l.push(i); });
  for (let i = 0; i < N0; i++) {
    const a = nodes[i], cx = Math.floor(a.x / cs), cz = Math.floor(a.z / cs);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of B.get((cx + dx) * 100003 + cz + dz) || []) {
      if (j <= i) continue; const b = nodes[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) <= cs && G.los(a.x, a.z, b.x, b.z)) link(i, j);
    }
  }
  // parts: the one holding most road points is the town; join every other part to it through the grid
  let comp = [];
  const flood = () => { comp = new Array(nodes.length).fill(-1); let c = 0; for (let s = 0; s < nodes.length; s++) { if (comp[s] >= 0) continue; const st = [s]; comp[s] = c; while (st.length) { const u = st.pop(), adj = nodes[u].adj; for (let q = 0; q < adj.length; q += 2) if (comp[adj[q]] < 0) { comp[adj[q]] = c; st.push(adj[q]); } } c++; } return c; };
  const nc = flood();
  if (nc > 1) {
    const size = new Array(nc).fill(0); for (let i = 0; i < nodes.length; i++) size[comp[i]] += nodes[i].key ? 1 : 3;   // road points weigh more
    const main = size.indexOf(Math.max(...size));
    for (let c = 0; c < nc; c++) {
      if (c === main || !comp.includes(c)) continue;
      const before = nodes.length;
      if (joinByGrid(G, nodes, comp, c, main, link)) {
        for (let i = 0; i < comp.length; i++) if (comp[i] === c) comp[i] = main;
        for (let i = before; i < nodes.length; i++) comp[i] = main;
      } else {
        // walled in: those anchors stay unreachable (route() returns null) and are reported
        for (let i = 0; i < nodes.length; i++) if (comp[i] === c) { nodes[i].isolated = true; if (nodes[i].key) issues.push({ what: 'anchor not reachable', anchor: nodes[i].key }); }
      }
    }
  }
  // Dijkstra per source node, cached
  const n = nodes.length, trees = new Map();
  function tree(s) {
    let t = trees.get(s); if (t) return t;
    const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = [[0, s]];
    dist[s] = 0;
    while (heap.length) {
      const [d, u] = heapPop(heap); if (d > dist[u]) continue;
      const adj = nodes[u].adj;
      for (let q = 0; q < adj.length; q += 2) { const v = adj[q], nd = d + adj[q + 1]; if (nd < dist[v]) { dist[v] = nd; prev[v] = u; heapPush(heap, [nd, v]); } }
    }
    t = { dist, prev }; trees.set(s, t); return t;
  }
  function pathNodes(s, e) {
    if (nodes[s].isolated || nodes[e].isolated) return null;
    const { dist, prev } = tree(s); if (!Number.isFinite(dist[e])) return null;
    const out = []; for (let v = e; v >= 0; v = prev[v]) { out.push(v); if (v === s) break; }
    return out.reverse();
  }
  function pull(pts) {
    // string-pulling: from each kept point, jump to the furthest later point in straight view
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !G.los(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  function route(a, b) {
    const s = idOf.get(a), e = idOf.get(b); if (s == null || e == null) return null;
    const ns = pathNodes(s, e); if (!ns) return null;
    const pts = ns.map(i => [nodes[i].x, nodes[i].z]);
    const pa = T.anchor(a).at, pb = T.anchor(b).at;
    return packPath(pull(pts), pa, pb);
  }
  function nearestNode(x, z) { let best = -1, bd = Infinity; for (let i = 0; i < n; i++) { if (nodes[i].isolated) continue; const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2; if (d < bd && G.los(x, z, nodes[i].x, nodes[i].z)) { bd = d; best = i; } } return best; }
  function routeXZ(from, to) {
    const s = nearestNode(from[0], from[1]), e = nearestNode(to[0], to[1]); if (s < 0 || e < 0) return null;
    const ns = pathNodes(s, e); if (!ns) return null;
    return pull([[from[0], from[1]], ...ns.map(i => [nodes[i].x, nodes[i].z]), [to[0], to[1]]]);
  }
  return { nodes, route, routeXZ, count: n };
}
function joinByGrid(G, nodes, comp, from, main, link) {
  // breadth-first over the grid from every node of part `from` until a cell holding a node of the main part
  const { nx, nz, step, x0, z0, blocked } = G, target = new Int32Array(nx * nz).fill(-1), prev = new Int32Array(nx * nz).fill(-2);
  const q = [];
  for (let i = 0; i < nodes.length; i++) {
    const c = G.cellOf(nodes[i].x, nodes[i].z); if (c < 0) continue;
    if (comp[i] === main) target[c] = i; else if (comp[i] === from && prev[c] === -2) { prev[c] = -1; q.push(c); nodes[i]._cell = c; }
  }
  let hit = -1;
  for (let h = 0; h < q.length && hit < 0; h++) {
    const c = q[h], i = c % nx, k = (c - i) / nx;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue; const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const cc = kk * nx + ii; if (blocked[cc] || prev[cc] !== -2) continue;
      if (di && dk && (blocked[k * nx + ii] || blocked[kk * nx + i])) continue;   // no squeezing past a corner
      prev[cc] = c; if (target[cc] >= 0) { hit = cc; break; } q.push(cc);
    }
  }
  if (hit < 0) return false;
  const cells = []; for (let c = hit; c >= 0; c = prev[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map(c => [x0 + (c % nx + 0.5) * step, z0 + (Math.floor(c / nx) + 0.5) * step]);
  // keep only the corners (a point stays when the one after next is out of view)
  const keep = [0]; let i = 0;
  while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 1); while (j + 1 < pts.length && G.los(pts[i][0], pts[i][1], pts[j + 1][0], pts[j + 1][1])) j++; keep.push(j); i = j; }
  let last = -1; for (let i = 0; i < comp.length && last < 0; i++) if (comp[i] === from && nodes[i]._cell === cells[0]) last = i;
  if (last < 0) last = comp.indexOf(from);
  for (let k = 1; k < keep.length - 1; k++) { const p = pts[keep[k]]; nodes.push({ x: p[0], z: p[1], key: null, adj: [] }); link(last, nodes.length - 1); last = nodes.length - 1; }
  link(last, target[hit]);
  for (const n of nodes) delete n._cell;
  return true;
}
function heapPush(h, v) { h.push(v); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function heapPop(h) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } } return top; }
// a path as flat numbers + running lengths (exact anchor points at both ends)
function packPath(pts, a, b) {
  const P = pts.map(p => [p[0], p[1]]);
  if (a) P[0] = [a[0], a[1]];
  if (b) P[P.length - 1] = [b[0], b[1]];
  const clean = [P[0]]; for (let i = 1; i < P.length; i++) { const l = clean[clean.length - 1]; if (Math.hypot(P[i][0] - l[0], P[i][1] - l[1]) > 0.05) clean.push(P[i]); }
  if (clean.length === 1) clean.push(clean[0]);
  const xs = new Float32Array(clean.length * 2), cum = new Float32Array(clean.length);
  for (let i = 0; i < clean.length; i++) { xs[i * 2] = clean[i][0]; xs[i * 2 + 1] = clean[i][1]; if (i) cum[i] = cum[i - 1] + Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]); }
  return { xs, cum, len: cum[cum.length - 1] };
}
/** a point at distance d along a packed path (+ the heading there) */
function along(p, d, out) {
  const { xs, cum } = p, n = cum.length;
  if (d <= 0 || n < 2) { out.x = xs[0]; out.z = xs[1]; out.h = n > 1 ? Math.atan2(xs[2] - xs[0], xs[3] - xs[1]) : 0; return out; }
  if (d >= cum[n - 1]) { out.x = xs[(n - 1) * 2]; out.z = xs[(n - 1) * 2 + 1]; out.h = Math.atan2(xs[(n - 1) * 2] - xs[(n - 2) * 2], xs[(n - 1) * 2 + 1] - xs[(n - 2) * 2 + 1]); return out; }
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1), ax = xs[lo * 2], az = xs[lo * 2 + 1], bx = xs[hi * 2], bz = xs[hi * 2 + 1];
  out.x = ax + (bx - ax) * f; out.z = az + (bz - az) * f; out.h = Math.atan2(bx - ax, bz - az); return out;
}

// ------------------------------------------------------------------------------------------------ who lives here
/** Which job a lot gives its staff (DATA.jobs, first match): by lot role, house kind or words in its id / label. */
export function jobFor(lot, data) {
  const words = `${lot.id} ${lot.label || ''} ${lot.kind || ''}`.toLowerCase();
  for (const j of data.jobs) {
    const m = j.match || {};
    if ((m.words || []).some(w => words.includes(w)) || (m.kinds || []).includes(lot.kind) || (m.roles || []).includes(lot.role)) return j;
  }
  return null;
}

/**
 * Shifts for a work window: a window over 12 h is split into shifts of ≤ 12 h (24 h places start at 06:00); staff go
 * round the shifts. Returns [{ from, to }] in minutes (to may pass 1440 = past midnight).
 */
export function shiftsFor(hours, staff) {
  let o = (hours?.open ?? 0) * 60, c = (hours?.close ?? 24) * 60;
  if (!hours) { o = 0; c = 1440; }
  if (c <= o) c += 1440;
  if (c - o >= 1440) { o = 360; c = 360 + 1440; }
  const len = c - o, n = Math.max(1, Math.min(Math.max(1, staff), Math.ceil(len / 720 - 1e-9)));
  const out = []; for (let i = 0; i < n; i++) out.push({ from: Math.round(o + len * i / n), to: Math.round(o + len * (i + 1) / n) });
  return out;
}

/**
 * The people of a town. Every lot with opening hours gets its staff (a job from DATA.jobs, shifts over long hours),
 * every market stall a trader on its market days, every ground-level patrol a guard per shift; homes are filled with
 * workers first (one a household), then residents from DATA.residents. A worker with no home left lives at work (above
 * the shop, a room at the inn, the barracks). count: the total wanted (jobs always kept); null = fill every home. jobs: false = residents only (a game whose
 * shops are run by its own named people — Oathwild).
 * → [{ id, label, role, job, work: { lot?, anchor?, patrol?, shift: { from, to }, days }, home, seed, speed, trait }]
 */
export function makeRoster(town, data, { seed = 1, count = null, jobs = true } = {}) {
  applyDefaultHours(town, data);
  const out = [], homes = [];
  for (const l of town.lots) if (l.role === 'home') { const door = town.doorOf(l.id); if (door) for (let k = 0; k < Math.max(1, l.staff ?? 2); k++) homes.push({ anchor: door.id, lot: l.id }); }
  const homeless = town.lots.filter(l => l.role === 'home' && !town.doorOf(l.id));
  if (homeless.length) town.issues.push({ what: 'home without a door', lots: homeless.map(l => l.id) });
  let hi = 0;
  const takeHome = (fallback) => (hi < homes.length ? homes[hi++].anchor : fallback);
  const add = (p) => {
    const n = out.length, s = hash(seed, town.id, n, p.role, p.job || '');
    const [w0, w1] = data.walk || [1.15, 1.45];
    const tr = r01(s, 'trait'), T = data.traits || {};
    let trait = null, acc = 0; for (const [k, t] of Object.entries(T)) { acc += t.chance || 0; if (tr < acc) { trait = k; break; } }
    const job = p.job ? data.jobs.find(j => j.id === p.job) : null;
    out.push({ id: `${town.id}-${n + 1}`, label: p.label, role: p.role, job: p.job || null, work: p.work || null, home: p.home, seed: s, speed: r2(w0 + r01(s, 'walk') * (w1 - w0)), trait, clips: job?.clips || null });
  };
  // jobs from lots
  if (jobs) for (const l of town.lots) {
    if (l.role === 'home' || !l.hours) continue;
    const job = jobFor(l, data); if (!job) continue;
    const staff = Math.max(1, l.staff ?? 1), shifts = shiftsFor(l.hours, staff);
    for (let k = 0; k < staff; k++) {
      const sh = shifts[k % shifts.length], home = takeHome(town.doorOf(l.id)?.id);
      if (!home) continue;
      add({ role: 'worker', job: job.id, label: `${job.label} (${l.label || l.id})`, work: { lot: l.id, shift: sh, days: l.hours.days || null, index: Math.floor(k / shifts.length) }, home });
    }
  }
  // market traders: one a stall, on the stall's days
  if (jobs) for (const a of town.byType.stall || []) {
    if (a.lot && town.lot(a.lot)?.hours) continue;    // a lot's own stall (a trading yard): its staff stand there
    const hours = a.hours || { open: 8, close: 16 };
    add({ role: 'worker', job: 'trader', label: `Trader (${a.name || a.id})`, work: { anchor: a.id, shift: shiftsFor(hours, 1)[0], days: hours.days || null, index: 0 }, home: takeHome(nearestOfType(town, a.at, 'door')?.id) });
  }
  // patrols: a guard each shift
  if (jobs) for (const p of town.patrols) {
    const pa = town.anchors.find(a => a.type === 'patrol' && (a.id === p.id || a.name === p.name)); if (!pa) continue;
    const shifts = shiftsFor(p.hours, 2);
    for (const sh of shifts) add({ role: 'worker', job: 'guard', label: `Guard (${p.name || p.id})`, work: { patrol: pa.id, anchor: pa.id, shift: sh, days: p.hours?.days || null, index: 0 }, home: takeHome(barracksOr(town, pa.at)) });
  }
  // watch posts with no tower staff: a watcher each in the day
  // residents
  const mix = data.residents || [['villager', 1]];
  const want = count == null ? Math.max(0, homes.length - hi) + out.length : count;
  let k = 0;
  while (out.length < want && homes.length) {
    const role = pickW(mix, x => x[1], r01(seed, town.id, 'resident', k))[0];
    const home = hi < homes.length ? homes[hi++].anchor : homes[k % homes.length].anchor;   // full houses: lodgers double up
    add({ role, label: data.roles[role]?.label || role, home });
    k++;
  }
  if (count != null && out.length > count) out.length = Math.max(count, out.filter(p => p.job).length);
  return out;
}
/** Lots with no hours get DATA.defaultHours by role (a home never has hours). Safe to run more than once. */
export function applyDefaultHours(town, data) {
  for (const l of town.lots) if (!l.hours && l.role !== 'home' && data.defaultHours?.[l.role]) { l.hours = data.defaultHours[l.role]; l.hoursDefault = true; }
  return town;
}
function nearestOfType(town, at, type) { let best = null, bd = Infinity; for (const a of town.byType[type] || []) { const d = Math.hypot(a.at[0] - at[0], a.at[1] - at[1]); if (d < bd) { bd = d; best = a; } } return best; }
function barracksOr(town, at) { const b = town.lots.find(l => /barrack|guard/.test(l.id)); return (b && town.doorOf(b.id)?.id) || nearestOfType(town, at, 'home')?.id || nearestOfType(town, at, 'door')?.id; }

// ------------------------------------------------------------------------------------------------ a day
// time specs: '07:30', 'start-1:30', 'end+0:15', 'min(06:30,start-1:30)', 'max(end+1:00,19:00)' (start / end = the
// work shift); minutes past the day's start time (DATA.dayStart, 03:30) belong to the night before (01:00 → 25:00)
function specTime(spec, sh, d0) {
  const s = String(spec).trim();
  const f = /^(min|max)\((.*)\)$/.exec(s);
  if (f) { const v = f[2].split(',').map(x => specTime(x, sh, d0)); if (v.some(x => x == null)) return null; return f[1] === 'min' ? Math.min(...v) : Math.max(...v); }
  const m = /^(start|end|dayStart)\s*([+-]\s*\d{1,2}:\d{2})?$/.exec(s);
  if (m) {
    const base = m[1] === 'dayStart' ? d0 : sh ? (m[1] === 'start' ? sh.from : sh.to) : null; if (base == null) return null;
    const off = m[2] ? (m[2].replace(/\s/g, '')[0] === '-' ? -1 : 1) * hm(m[2].replace(/[\s+-]/g, '')) : 0;
    return norm(base + off, d0);
  }
  return norm(hm(s), d0);
}
const norm = (t, d0) => { let v = t; while (v < d0) v += 1440; while (v >= d0 + 1440) v -= 1440; return v; };

/** The template a person follows on weekday wd: their role's (night shift / day off / weekday keys). */
function templateOf(npc, data, wd, workDay) {
  const R = data.roles[npc.role] || data.roles.villager;
  if (npc.role === 'worker' && !workDay) return dayTemplate(data.roles[R.off || 'villager'], wd, data);
  if (npc.role === 'worker' && isNight(npc.work?.shift)) return R.night;
  return dayTemplate(R, wd, data);
}
function dayTemplate(R, wd, data) {
  const D = R.days || {};
  if (D[wd]) return D[wd];
  for (const [k, v] of Object.entries(D)) if (k.includes(',') && k.split(',').includes(wd)) return v;
  if ((wd === 'sat' || wd === 'sun') && D.weekend) return D.weekend;
  return D.default || data.roles.villager.days.default;
}
const isNight = sh => !!sh && (sh.to > 1440 + 120 || sh.from >= 17 * 60);
/** Does this worker work on day `day` (their shift's days)? */
export function worksOn(npc, day, data) { if (!npc.work) return false; const d = npc.work.days; return !d || d.includes(dayName(day, data)); }

/**
 * The day's blocks for a person, in minutes from the start of `day` (dayStart … dayStart + 1440), the last block of the
 * day before carried in at the start (so a night shift and a late bed time run on). Each block: { t, act, opts }.
 */
export function dayBlocks(npc, day, ctx) {
  const { data } = ctx, d0 = hm(data.dayStart || '03:30');
  const one = (dd, off) => {
    const wd = dayName(dd, data), work = worksOn(npc, dd, data), sh = work ? npc.work.shift : null;
    const tpl = templateOf(npc, data, wd, work) || [];
    const season = typeof ctx.season === 'function' ? ctx.season(dd) : (ctx.season || seasonOf(dd, data));
    const S = data.seasons?.[season] || {}, Tr = (npc.trait && data.traits?.[npc.trait]) || {};
    const list = [];
    tpl.forEach(([spec, act, opts = null], i) => {
      let t = specTime(spec, sh, d0); if (t == null) return;
      const rel = /start|end/.test(String(spec));
      if (!rel && act !== 'work') {
        // the season and the person's habits move mornings and evenings (never a shift); a little jitter every day
        if (t < 600) t += (S.morning || 0) + (Tr.morning || 0);
        else if (t >= 17 * 60) t += (S.evening || 0) + (Tr.evening || 0);
        const j = data.jitter ?? 12; t += Math.round((r01(npc.seed, dd, i, 'j') * 2 - 1) * j);
      }
      list.push({ t: t + off, act, opts, i, day: dd });
    });
    return { list, win: sh ? [sh.from + off, sh.to + off] : null };
  };
  const prev = one(day - 1, -1440), cur = one(day, 0), wins = [prev.win, cur.win].filter(Boolean);
  // work wins: anything else inside a shift (or just before it starts) goes
  let all = [...prev.list, ...cur.list].filter(b => b.act === 'work' || !wins.some(([a, z]) => b.t >= a - 20 && b.t < z));
  all.sort((a, b) => a.t - b.t || (a.act === 'work' ? 1 : -1));
  // blocks closer than 15 minutes: the later one wins (a shift's start always stays)
  const tidy = [];
  for (const b of all) {
    const last = tidy[tidy.length - 1];
    if (last && b.t - last.t < 15) { if (last.act === 'work' && b.act !== 'work') continue; tidy.pop(); }
    tidy.push(b);
  }
  all = tidy;
  const W0 = d0;
  let k = -1; for (let i = 0; i < all.length; i++) if (all[i].t <= W0) k = i;
  const carry = k >= 0 ? { ...all[k], t: W0, carried: true } : { t: W0, act: 'sleep', opts: null, i: -1, day: day - 1 };
  return [carry, ...all.filter(b => b.t > W0 && b.t < W0 + 1440)];
}

/** Weather of a day (ctx.weather: a kind or day → kind). */
const weatherOf = (ctx, day) => (typeof ctx.weather === 'function' ? ctx.weather(day) : ctx.weather) || 'clear';

/**
 * Where each block happens, then the walks between them: the day as segments
 *   { kind: 'stay', t0, t1, act, anchor, at, heading, inside, clips, lot }
 *   { kind: 'walk', t0, t1, path, act (the block walked to), from, to }
 *   { kind: 'round', t0, t1, path, loop, act, anchor }          (a patrol / a stroll's walk: walked at the person's pace)
 * Walks leave early so the person arrives on time (when the block before is long enough). Cached per person and day.
 */
export function planDay(npc, day, ctx) {
  const wx = weatherOf(ctx, day), key = day + '|' + wx + '|' + (typeof ctx.season === 'string' ? ctx.season : '');
  const C = ctx._plans || (ctx._plans = new Map());
  let pc = C.get(npc.id); if (pc && pc.key === key) return pc.plan;
  const plan = buildPlan(npc, day, ctx, wx);
  C.set(npc.id, { key, plan });
  return plan;
}

function buildPlan(npc, day, ctx, wx) {
  const { town, data } = ctx, d0 = hm(data.dayStart || '03:30'), rate = ctx.rate ?? data.rate ?? 1;
  const mPerMin = npc.speed / rate;                  // metres walked per game minute
  const raw = dayBlocks(npc, day, ctx);
  const blocks = [];
  raw.forEach((b, i) => {
    const end = i + 1 < raw.length ? raw[i + 1].t : d0 + 1440;
    // a shift, or a block marked { ontime: true } (home before the day turns): earlier stops give way so they arrive in time
    resolveBlock(npc, b, end, ctx, wx).forEach((r, k) => { r.ontime = k === 0 && (b.act === 'work' || !!b.opts?.ontime); blocks.push(r); });
  });
  // segments
  const segs = [];
  let cur = blocks[0];
  segs.push(stay(cur, d0, true));
  const from = c => (c.round ? c.round.endAnchor : c.anchor?.id);
  for (let i = 1; i < blocks.length; i++) {
    const b = blocks[i];
    let last = segs[segs.length - 1], path = null, travel = 0;
    for (;;) {
      last = segs[segs.length - 1];
      const same = b.anchor && cur.anchor && b.anchor.id === cur.anchor.id && !b.round && !cur.round;
      path = !same && cur.anchor && b.anchor ? town.route(from(cur), b.anchor.id) : null;
      travel = path ? path.len / mPerMin : 0;
      // on time for work (or an 'ontime' block): a leisure stop that leaves too little time to get there is given up
      if (!b.ontime || last.t0 + 3 <= b.t - travel || last.work || last.first) break;
      segs.pop(); if (segs[segs.length - 1].kind === 'walk') segs.pop();
      cur = segs[segs.length - 1].block;
    }
    const same = b.anchor && cur.anchor && b.anchor.id === cur.anchor.id && !b.round && !cur.round;
    if (same) { last.t1 = b.t; segs.push(stay(b, b.t)); cur = b; continue; }
    if (!path) { last.t1 = b.t; segs.push(stay(b, b.t)); if (b.anchor && cur.anchor) b.lost = true; cur = b; continue; }
    // leave early so as to arrive on time — but never walk off a shift before it ends
    const depart = last.work ? Math.max(last.t0 + 3, b.t) : Math.max(last.t0 + 3, b.t - travel);
    last.t1 = depart;
    segs.push({ kind: 'walk', t0: depart, t1: depart + travel, path, act: b.act, label: b.label, from: from(cur), to: b.anchor.id });
    segs.push(stay(b, depart + travel));
    cur = b;
  }
  segs[segs.length - 1].t1 = d0 + 1440;
  // a stay that ended up shorter than nothing (late arrival): drop it and let the walk run on
  const out = [];
  for (const s of segs) { if (s.t1 - s.t0 > 0.01 || s === segs[segs.length - 1]) out.push(s); }
  for (let i = 1; i < out.length; i++) out[i].t0 = Math.max(out[i].t0, out[i - 1].t0);
  for (let i = 0; i < out.length - 1; i++) out[i].t1 = out[i + 1].t0;
  for (const s of out) if (s.kind !== 'walk' && s.round) { s.kind = 'round'; s.path = s.round.path; s.loop = s.round.loop; s.mPerMin = mPerMin * (s.round.pace || 1); s.pause = s.round.pause || 0; }
  return { day, weather: wx, blocks, segs: out, t0: d0, t1: d0 + 1440 };

  function stay(b, t0, first = false) {
    return { kind: 'stay', t0, t1: t0, block: b, first, act: b.act, label: b.label, anchor: b.anchor?.id || null, at: b.at, heading: b.heading, inside: b.inside, clips: b.clips, lot: b.lot || null, round: b.round || null, work: b.act === 'work' };
  }
}

/** A block → one or more concrete visits: { t, act, label, anchor, at, heading, inside, clips, lot, round? } */
function resolveBlock(npc, b, end, ctx, wx) {
  const { town, data } = ctx;
  let act = b.act;
  const swap = { ...(data.weather?.[wx]?.swap || {}) };
  const season = typeof ctx.season === 'function' ? ctx.season(b.day) : (ctx.season || seasonOf(b.day, data));
  Object.assign(swap, data.seasons?.[season]?.swap || {});
  if (swap[act] && act !== 'work') act = swap[act];
  const minute = ((b.t % 1440) + 1440) % 1440, wd = dayName(b.day + Math.floor(b.t / 1440), data);
  // work
  if (act === 'work') {
    const W = npc.work, job = data.jobs.find(j => j.id === npc.job) || {};
    if (W.patrol) {
      const pa = town.anchor(W.patrol), pts = pa?.route || town.patrols.find(p => p.id === W.patrol)?.pts;
      if (pa && pts) {
        const closed = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 2;
        const path = packPath(pts);
        return [{ t: b.t, act, label: job.label ? `${job.label}: on the round` : 'On the round', anchor: pa, at: pa.at, heading: hd(pa), inside: false, clips: ['walk'], round: { path, loop: closed, endAnchor: pa.id, pause: 0 } }];
      }
    }
    const a = W.anchor ? town.anchor(W.anchor) : workAnchor(npc, W, job, town);
    if (!a) return [{ t: b.t, act: 'home', ...placeOf(town.anchor(npc.home), data.activities.home, npc, b, null) }];
    const inside = job.inside === 'door' ? a.type === 'door' || a.type === 'home' : !!job.inside;
    return [{ t: b.t, act, label: job.label ? `${job.label}: working` : 'Working', anchor: a, at: a.at, heading: hd(a), inside, clips: clipsAt(a, job, data), lot: W.lot || a.lot || null }];
  }
  const A = data.activities[act] || data.activities.home;
  // visits: shopping, errands and strolls go to a few places in the block
  const span = end - b.t, visits = A.visits ? Math.max(1, Math.min(A.visits, Math.floor(span / (A.minutes || 45)))) : 1;
  const out = [], used = new Set();
  for (let v = 0; v < visits; v++) {
    const t = b.t + Math.round(span * v / visits), m = ((t % 1440) + 1440) % 1440;
    const pick = pickPlace(npc, act, A, b, v, m, wd, used, ctx, t);
    if (!pick) {
      const F = A.fallback && data.activities[A.fallback];
      if (F && v === 0) { const p2 = pickPlace(npc, A.fallback, F, b, v, m, wd, used, ctx, t); if (p2) { out.push({ t, act: A.fallback, ...p2 }); continue; } }
      if (v === 0) out.push({ t, act: 'home', ...placeOf(town.anchor(npc.home), data.activities.home, npc, b, null) });
      break;
    }
    used.add(pick.anchor.id);
    out.push({ t, act, ...pick });
  }
  return out;
}
const hd = a => (a.facing ?? 0) + Math.PI;
function placeOf(a, A, npc, b, lot) {
  if (!a) return { anchor: null, at: [0, 0], heading: 0, inside: true, clips: A?.clips || ['idle'], label: A?.label || '' };
  return { anchor: a, at: a.at, heading: hd(a), inside: !!A?.inside, clips: A?.clips || ['idle'], label: A?.label || '', lot: lot || a.lot || null };
}
function workAnchor(npc, W, job, town) {
  const list = town.lotAnchors(W.lot, job.anchors || ['work', 'door']);
  const any = list.length ? list : town.lotAnchors(W.lot);
  if (!any.length) return null;
  return any[(W.index || 0) % any.length];
}
function clipsAt(a, job, data) {
  const name = `${a.name || ''} ${a.id}`.toLowerCase();
  for (const [w, clips] of Object.entries(data.workClips || {})) if (name.includes(w)) return clips;
  return job.clips || ['idle'];
}

/** Choose where an activity happens: the `where` list of the activity (or the block's own), open places only. */
function pickPlace(npc, act, A, b, v, m, wd, used, ctx, t) {
  const { town, data } = ctx;
  const where = b.opts?.where || A.where || ['home'];
  const options = [];
  for (const w of where) {
    const [spec, weight = 1] = Array.isArray(w) ? w : [w, 1];
    const cands = candidates(spec, npc, m, wd, town, A).filter(a => !used.has(a.id));
    if (cands.length) options.push({ spec, weight, cands });
  }
  if (!options.length) return null;
  const u = r01(npc.seed, b.day, b.i, v, act);
  const o = pickW(options, x => x.weight, u);
  const home = town.anchor(npc.home)?.at || [0, 0];
  // nearer places are likelier (people shop where they live), never certain
  const a = pickW(o.cands, c => 1 / (1 + Math.hypot(c.at[0] - home[0], c.at[1] - home[1]) / 40), r01(npc.seed, b.day, b.i, v, 'a'));
  const lot = a.lot || null;
  const isDoor = a.type === 'door' || a.type === 'home';
  const inside = A.inside === 'door' ? isDoor : !!A.inside && isDoor;
  let at = a.at, heading = hd(a);
  // social spots: stand round it in a ring, facing in (people chat in a circle, not on one point)
  if (A.ring && !isDoor) {
    const ang = r01(npc.seed, b.day, b.i, v, 'ring') * TAU, rr = A.ring[0] + r01(npc.seed, 'rr', b.day, v) * (A.ring[1] - A.ring[0]);
    const p = [a.at[0] + Math.sin(ang) * rr, a.at[1] + Math.cos(ang) * rr];
    if (town.free(p[0], p[1])) { at = [r2(p[0]), r2(p[1])]; heading = Math.atan2(a.at[0] - p[0], a.at[1] - p[1]); }
  }
  return { anchor: a, at, heading, inside, clips: A.clips || ['idle'], label: A.label || act, lot };
}
function candidates(spec, npc, m, wd, town, A) {
  const [kind, arg] = String(spec).split(':');
  const openA = a => openAt(a.hours || (a.lot ? town.lot(a.lot)?.hours : null), m, wd) && (!A.stay || openAt(a.hours || (a.lot ? town.lot(a.lot)?.hours : null), (m + A.stay) % 1440, wd));
  const mine = new Set([npc.work?.lot].filter(Boolean));
  switch (kind) {
    case 'home': return [town.anchor(npc.home)].filter(Boolean);
    case 'type': return (town.byType[arg] || []).filter(a => openA(a) && (!a.lot || town.lot(a.lot)?.role !== 'home'));
    case 'open': case 'lot': case 'kind': {
      // lots by role (open:shop — open now and for the stay), by role whatever the hours (lot:inn needs it open too), by house kind
      const lots = town.lots.filter(l => !mine.has(l.id) && (kind === 'kind' ? l.kind === arg : l.role === arg) && l.hours && openAt(l.hours, m, wd) && (!A.stay || openAt(l.hours, (m + A.stay) % 1440, wd)));
      return lots.map(l => town.doorOf(l.id)).filter(Boolean);
    }
    case 'anchor': return [town.anchor(arg)].filter(a => a && openA(a));
    default: return [];
  }
}

/**
 * Where a person is at minute `minute` (0-1440 or any minute: it wraps into the right day) of day `day`.
 * → { x, z, heading, moving, act, label, clip, anchor, lot, inside, from, to, seg, dest }
 */
export function whereAt(npc, day, minute, ctx, out = {}) {
  const d0 = hm(ctx.data.dayStart || '03:30');
  let d = day, m = minute;
  while (m < d0) { m += 1440; d -= 1; }
  while (m >= d0 + 1440) { m -= 1440; d += 1; }
  const P = planDay(npc, d, ctx), S = P.segs;
  let lo = 0, hi = S.length - 1;
  while (lo < hi) { const k = (lo + hi + 1) >> 1; if (S[k].t0 <= m) lo = k; else hi = k - 1; }
  const s = S[lo];
  out.seg = s; out.from = s.t0; out.to = s.t1; out.act = s.act; out.label = s.label; out.lot = s.lot || null; out.day = d; out.minute = m;
  if (s.kind === 'walk') {
    const f = (m - s.t0) / Math.max(1e-6, s.t1 - s.t0);
    along(s.path, f * s.path.len, _p);
    out.x = _p.x; out.z = _p.z; out.heading = _p.h; out.moving = true; out.clip = 'walk'; out.inside = false; out.anchor = null; out.dest = s.to;
    out.label = 'Going: ' + (s.label || s.act);
    return out;
  }
  out.anchor = s.anchor; out.dest = s.anchor; out.inside = !!s.inside;
  if (s.kind === 'round') {
    let dist = (m - s.t0) * s.mPerMin; const L = s.path.len || 1;
    if (s.loop) dist %= L; else { dist %= 2 * L; if (dist > L) dist = 2 * L - dist; }
    along(s.path, dist, _p);
    out.x = _p.x; out.z = _p.z; out.heading = _p.h; out.moving = true; out.clip = 'walk';
    return out;
  }
  out.x = s.at[0]; out.z = s.at[1]; out.heading = s.heading; out.moving = false;
  const clips = s.clips || ['idle'];
  out.clip = clips.length === 1 ? clips[0] : clips[(hash(npc.seed, Math.round(s.t0)) + Math.floor(m / (ctx.data.clipMinutes || 6))) % clips.length];
  return out;
}
const _p = { x: 0, z: 0, h: 0 };

// ------------------------------------------------------------------------------------------------ the runtime
/**
 * A game's townsfolk, every frame. Near the focus (the camera / the hero) people are Crowd Kit agents: they walk
 * their planned route but step round each other and the hero, and catch up when they fall behind. Far away they are
 * just put where the plan says, a few each frame (time-sliced). Inside (asleep, at work in a shop) they are hidden.
 *   const life = createTownLife({ town, data, roster, rate, weather, season, near: 45, slices: 6, crowd: true })
 *   life.update(dt, { day, minute, focus: [x, z], hero: { x, z, r } })
 *   life.people → [{ npc, x, z, heading, moving, clip, act, label, inside, near, anchor, lot }]
 */
export function createTownLife(opts) {
  const { town, data, roster } = opts;
  const ctx = { town, data, rate: opts.rate ?? data.rate ?? 1, weather: opts.weather || 'clear', season: opts.season || null };
  const near = opts.near ?? 45, slices = Math.max(1, opts.slices ?? 6), useCrowd = opts.crowd !== false;
  const crowd = useCrowd ? createCrowd({ seed: opts.seed ?? 7, obstacles: town.obstacles, bounds: town.bounds ? { minX: town.bounds[0], minZ: town.bounds[1], maxX: town.bounds[2], maxZ: town.bounds[3] } : null }) : null;
  const people = roster.map(npc => ({ npc, x: 0, z: 0, heading: 0, moving: false, clip: 'idle', act: '', label: '', inside: false, near: false, agent: null, anchor: null, lot: null, from: 0, to: 0, w: {} }));
  const byId = new Map(people.map(p => [p.npc.id, p]));
  let hero = null, slice = 0, lastT = null, ms = 0, frames = 0, clock = { day: 0, minute: 0 };
  const life = {
    ctx, people, crowd,
    setWeather(w) { ctx.weather = w; },
    setSeason(s) { ctx.season = s; },
    /** move everyone on: dt real seconds, the game clock (day + minute), the focus point */
    update(dt, { day, minute, focus = null, hero: h = null } = {}) {
      const t0 = performanceNow();
      clock = { day, minute };
      const T = day * 1440 + minute, jump = lastT == null || Math.abs(T - lastT) > 90;
      const pace = lastT == null || dt <= 0 ? 1 : Math.max(0.05, Math.abs(T - lastT) / dt / ctx.rate);   // how much faster than the plan the clock runs
      lastT = T;
      if (crowd && h) {
        if (!hero) hero = crowd.add({ x: h.x, z: h.z, r: h.r ?? 0.4, fixed: true, mass: Infinity });
        hero.x = h.x; hero.z = h.z; hero.px = h.x; hero.pz = h.z; hero.manual(0, 0);
      }
      const n = people.length, per = jump ? n : Math.ceil(n / slices);
      for (let k = 0; k < n; k++) {
        const p = people[k];
        const isNear = !!focus && Math.hypot(p.x - focus[0], p.z - focus[1]) < near;
        // far people: only their slice this frame (all of them after a jump in time)
        if (!isNear && !p.near && !jump && ((k + slice) % slices) !== 0 && per < n) continue;
        whereAt(p.npc, day, minute, ctx, p.w);
        const w = p.w;
        Object.assign(p, { heading: w.heading, moving: w.moving, clip: w.clip, act: w.act, label: w.label, inside: w.inside, anchor: w.anchor, lot: w.lot, from: w.from, to: w.to });
        const wantNear = useCrowd && !!focus && !w.inside && Math.hypot(w.x - focus[0], w.z - focus[1]) < near && pace < 25;
        if (wantNear) {
          if (!p.agent) { p.agent = crowd.add({ x: w.x, z: w.z, r: data.bodyR ?? 0.32, speed: p.npc.speed, data: p }); p.near = true; }
          const a = p.agent, gap = Math.hypot(w.x - a.x, w.z - a.z);
          if (jump || gap > 8) { a.x = a.px = a.rx = w.x; a.z = a.pz = a.rz = w.z; a.vx = a.vz = 0; }
          a.speed = p.npc.speed * pace * (gap > 1.2 ? 1.35 : 1.08);
          a.seek(w.x, w.z, { arrive: w.moving ? 0.3 : 0.6 });
        } else {
          if (p.agent) { crowd.remove(p.agent); p.agent = null; }
          p.near = false; p.x = w.x; p.z = w.z;
        }
      }
      slice = (slice + 1) % slices;
      if (crowd && crowd.agents.length) {
        crowd.update(Math.min(dt, 0.1));
        for (const p of people) if (p.agent) {
          const a = p.agent; p.x = a.rx; p.z = a.rz;
          const sp = Math.hypot(a.vx, a.vz);
          if (sp > 0.25) { p.heading = a.heading; if (!p.moving) { p.moving = true; p.clip = 'walk'; } }
          else if (p.moving && !p.w.moving) p.moving = false;
          p.speedNow = sp;
        }
      }
      ms += performanceNow() - t0; frames++;
    },
    find: id => byId.get(id) || null,
    /** people within r metres of (x, z) (not inside) */
    who(x, z, r = 5) { return people.filter(p => !p.inside && Math.hypot(p.x - x, p.z - z) <= r); },
    /** people whose current place is this anchor / this lot (inside or out) */
    atAnchor: id => people.filter(p => p.anchor === id && !p.moving),
    atLot: id => people.filter(p => p.lot === id && !p.moving),
    isOpen: lotId => town.isOpen(lotId, clock.day, clock.minute, data),
    staffed(lotId) { return people.some(p => p.npc.work?.lot === lotId && p.act === 'work' && !p.moving); },
    schedule: (id, day = clock.day) => { const p = byId.get(id); return p ? planDay(p.npc, day, ctx) : null; },
    stats() { return { people: people.length, near: people.filter(p => p.near).length, inside: people.filter(p => p.inside).length, walking: people.filter(p => p.moving).length, updateMs: frames ? ms / frames : 0, crowdMs: crowd ? crowd.stats().stepMs : 0 }; },
    resetStats() { ms = 0; frames = 0; },
    dispose() { if (crowd) for (const p of people) if (p.agent) crowd.remove(p.agent); },
  };
  return life;
}
const performanceNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ------------------------------------------------------------------------------------------------ checks
/**
 * The checks a game (or the tests) run on a town + roster for one day:
 *  - every template names known activities / time specs; every block resolves to a place;
 *  - every walk of the day has a route (everyone can reach every place they go);
 *  - (staff: true) every lot with hours has a staff member AT WORK (arrived, not walking) through its whole opening (sampled every
 *    15 minutes), on every day it opens;
 *  - same seed → the same plan.
 * → { ok, issues: [...] }
 */
export function checkDay(town, data, roster, { day = 0, rate = 1, weather = 'clear', season = null, step = 15, staff = true } = {}) {
  const ctx = { town, data, rate, weather, season }, issues = [...town.issues];
  for (const [id, R] of Object.entries(data.roles)) for (const [k, tpl] of Object.entries({ ...(R.days || {}), ...(R.night ? { night: R.night } : {}) })) for (const [spec, act] of tpl) {
    if (act !== 'work' && !data.activities[act]) issues.push({ what: 'unknown activity', role: id, key: k, act });
    if (specTime(spec, { from: 480, to: 1020 }, 240) == null) issues.push({ what: 'bad time', role: id, key: k, spec });
  }
  for (const npc of roster) {
    const P = planDay(npc, day, ctx);
    for (const b of P.blocks) if (b.lost) issues.push({ what: 'no way there', who: npc.id, to: b.anchor?.id });
    for (let i = 1; i < P.blocks.length; i++) { const a = P.blocks[i - 1].round ? P.blocks[i - 1].round.endAnchor : P.blocks[i - 1].anchor?.id, b = P.blocks[i].anchor?.id; if (a && b && a !== b && !town.route(a, b)) issues.push({ what: 'unreachable', who: npc.id, from: a, to: b }); }
    if (!town.anchor(npc.home)) issues.push({ what: 'no home', who: npc.id });
  }
  // staffed through opening hours
  const w = {};
  if (staff) for (const l of town.lots) {
    if (l.role === 'home' || !l.hours || !jobFor(l, data)) continue;
    const staff = roster.filter(p => p.work?.lot === l.id);
    for (let m = 0; m < 1440; m += step) {
      const wd = dayName(day, data);
      if (!openAt(l.hours, m, wd)) continue;
      // a place open past midnight is staffed by the day before's shift: look it up on the right plan day
      const ok = staff.some(p => { whereAt(p, day, m, ctx, w); return w.act === 'work' && !w.moving && (w.lot === l.id); });
      if (!ok) { issues.push({ what: 'not staffed', lot: l.id, at: clockText(m), day: wd }); break; }
    }
  }
  return { ok: !issues.length, issues };
}
