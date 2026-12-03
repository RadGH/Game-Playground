// Larkfield — paths for townsfolk and the bots (PLAN §5.2: "a coarse 2 m A* inside a region + the road graph between
// regions"). PURE: the caller hands in the baked nav grids and the road graph.
//
//   const N = createNav({ map, graph, navTile, state, cross })   graph = data/world/nav/roads.json; navTile(tx, tz) → Uint8Array(128²);
//                             cross(x0, z0, x1, z1) → true where a step between two cell centres hits something the nav
//                             grid was baked without (js/world/dressing.js: the farm's fences, props and trees)
//   N.cellAt(x, z)            the 2 m cell's code: 0 blocked, 1 ground, 2 road, 3 shallow water, 4 deep, 5 steep
//   N.passable(x, z)          a body can be in that cell (ground, road, shallow; not in a locked area)
//   N.gridPath(a, b, { maxNodes })   A* over the 2 m grid (8 ways, no corner cutting, roads cheaper) → [[x, z]…] | null
//   N.roadPath(a, b)          Dijkstra over the road graph from the node nearest a to the node nearest b → [[x, z]…]
//   N.path(a, b)              short hops on the grid; longer trips: grid to the nearest road node, the roads, grid off
// Points are [x, z] world metres.

export const NAV = { blocked: 0, ground: 1, road: 2, shallow: 3, deep: 4, steep: 5 };

export function createNav({ map, graph, navTile, state = null, cross = null }) {
  const B = map.bounds, TILE = map.baked.tile, N = TILE / 2, cache = new Map();
  const tile = (tx, tz) => { const k = tx + ',' + tz; if (!cache.has(k)) cache.set(k, navTile(tx, tz)); return cache.get(k); };
  const gi = x => Math.floor((x - B.minX) / 2), GX = (B.maxX - B.minX) / 2, GZ = (B.maxZ - B.minZ) / 2;
  const cellXY = (i, k) => [B.minX + i * 2 + 1, B.minZ + k * 2 + 1];
  function code(i, k) {
    if (i < 0 || k < 0 || i >= GX || k >= GZ) return NAV.blocked;
    const x = B.minX + i * 2, z = B.minZ + k * 2, tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), g = tile(tx, tz);
    if (!g) return NAV.blocked;
    return g[(k - (tz * TILE - B.minZ) / 2) * N + (i - (tx * TILE - B.minX) / 2)];
  }
  const ok = (i, k) => { const c = code(i, k); if (c !== NAV.ground && c !== NAV.road && c !== NAV.shallow) return false; if (state) { const [x, z] = cellXY(i, k); if (state.lockedAt(x, z)) return false; } return true; };
  const cellAt = (x, z) => code(gi(x), Math.floor((z - B.minZ) / 2));
  const passable = (x, z) => ok(gi(x), Math.floor((z - B.minZ) / 2));

  function gridPath(a, b, { maxNodes = 60000 } = {}) {
    const si = gi(a[0]), sk = Math.floor((a[1] - B.minZ) / 2), ei = gi(b[0]), ek = Math.floor((b[1] - B.minZ) / 2);
    if (!ok(ei, ek)) return null;
    const key = (i, k) => k * GX + i, open = [[0, si, sk]], g = new Map([[key(si, sk), 0]]), from = new Map();
    const h = (i, k) => Math.hypot(i - ei, k - ek) * 0.8;            // roads cost 0.8 a cell: the heuristic stays admissible
    let n = 0;
    while (open.length && n++ < maxNodes) {
      let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q;
      const [, i, k] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (i === ei && k === ek) {
        const out = []; let c = key(i, k);
        while (c !== undefined) { const ii = c % GX, kk = (c - ii) / GX; out.push(cellXY(ii, kk)); c = from.get(c); }
        out.reverse(); out[0] = [a[0], a[1]]; out[out.length - 1] = [b[0], b[1]];
        return out;
      }
      const gc = g.get(key(i, k));
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nk = k + dk;
        if (!ok(ni, nk) || (di && dk && (!ok(i + di, k) || !ok(i, k + dk)))) continue;
        if (cross) { const p = cellXY(i, k), q = cellXY(ni, nk); if (cross(p[0], p[1], q[0], q[1])) continue; }
        const c = code(ni, nk), step = (di && dk ? Math.SQRT2 : 1) * (c === NAV.road ? 0.8 : c === NAV.shallow ? 2 : 1), ng = gc + step, nkey = key(ni, nk);
        if (ng < (g.get(nkey) ?? Infinity)) { g.set(nkey, ng); from.set(nkey, key(i, k)); open.push([ng + h(ni, nk), ni, nk]); }
      }
    }
    return null;
  }
  // ---- the road graph
  const adj = graph.nodes.map(() => []);
  for (const [a, b, d] of graph.edges) { adj[a].push([b, d]); adj[b].push([a, d]); }
  const nearestNode = p => { let best = 0, bd = Infinity; graph.nodes.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = i; } }); return best; };
  function roadPath(a, b) {
    const s = nearestNode(a), e = nearestNode(b), dist = new Float64Array(graph.nodes.length).fill(Infinity), prev = new Int32Array(graph.nodes.length).fill(-1), done = new Uint8Array(graph.nodes.length);
    dist[s] = 0;
    for (;;) {
      let u = -1, ud = Infinity; for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < ud) { ud = dist[i]; u = i; }
      if (u < 0 || u === e) break;
      done[u] = 1;
      for (const [v, d] of adj[u]) { const [x, z] = graph.nodes[v]; if (state && state.lockedAt(x, z)) continue; if (ud + d < dist[v]) { dist[v] = ud + d; prev[v] = u; } }
    }
    if (!Number.isFinite(dist[e])) return null;
    const out = []; for (let v = e; v >= 0; v = prev[v]) out.push(graph.nodes[v]);
    return out.reverse();
  }
  function path(a, b) {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 180) { const p = gridPath(a, b); if (p) return p; }
    const r = roadPath(a, b); if (!r) return null;
    const head = gridPath(a, r[0], { maxNodes: 20000 }) || [a, r[0]], tail = gridPath(r[r.length - 1], b, { maxNodes: 20000 }) || [r[r.length - 1], b];
    return [...head, ...r.slice(1, -1), ...tail];
  }
  return { cellAt, passable, gridPath, roadPath, path, nearestNode };
}

/**
 * Join a road graph into ONE piece (the bake runs it, round 3; js/sim/ground.js does the same at load for older bakes):
 * while there is more than one connected piece, the closest node pair between a smaller piece and the biggest is linked
 * by a walked 2 m grid path (new nodes along it, edges named 'join'), or a straight 'join' edge if no path is found.
 * makeNav(graph) → a createNav over the same grids. Returns { nodes, edges, joins }.
 */
export function joinGraph(graph, makeNav) {
  const g = { nodes: graph.nodes.map(p => p.slice()), edges: graph.edges.map(e => e.slice()) };
  const nav = makeNav(g), joins = [];
  for (let guard = 0; guard < 40; guard++) {
    const adj = g.nodes.map(() => []); for (const [a, b] of g.edges) { adj[a].push(b); adj[b].push(a); }
    const comp = new Int32Array(g.nodes.length).fill(-1), size = []; let c = 0;
    for (let i = 0; i < g.nodes.length; i++) if (comp[i] < 0) { const st = [i]; comp[i] = c; size[c] = 0; while (st.length) { const u = st.pop(); size[c]++; for (const v of adj[u]) if (comp[v] < 0) { comp[v] = c; st.push(v); } } c++; }
    if (c < 2) break;
    const main = size.indexOf(Math.max(...size));
    let best = null;
    for (let i = 0; i < g.nodes.length; i++) if (comp[i] !== main) for (let j = 0; j < g.nodes.length; j++) if (comp[j] === main) {
      const d = Math.hypot(g.nodes[i][0] - g.nodes[j][0], g.nodes[i][1] - g.nodes[j][1]); if (!best || d < best.d) best = { d, i, j };
    }
    const p = nav.gridPath(g.nodes[best.i], g.nodes[best.j], { maxNodes: 200000 });
    if (!p) { g.edges.push([best.i, best.j, best.d, 'join']); joins.push({ ...best, straight: true }); continue; }
    let prev = best.i;
    for (const q of p.slice(1, -1)) { g.nodes.push([q[0], q[1]]); const k = g.nodes.length - 1; g.edges.push([prev, k, Math.hypot(q[0] - g.nodes[prev][0], q[1] - g.nodes[prev][1]), 'join']); prev = k; }
    g.edges.push([prev, best.j, Math.hypot(g.nodes[best.j][0] - g.nodes[prev][0], g.nodes[best.j][1] - g.nodes[prev][1]), 'join']);
    joins.push({ ...best, steps: p.length });
  }
  g.joins = joins;
  return g;
}
