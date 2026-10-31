// The road graph: distances, routes and points along a route, all from the town (town-api.md). Nothing here is saved:
// a route is rebuilt from its id, `${fromNode}>${toNode}`, so a save only ever holds ids. Same town, same routes
// (ties in the shortest-path search break on node order).

export function createRoads(town) {
  const nodes = town.nodes, N = nodes.length;
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = town.edges.map((e, i) => {
    const a = index.get(e.a), b = index.get(e.b);
    if (a === undefined || b === undefined) throw new Error(`town: edge ${e.id} names a node that does not exist`);
    const pts = e.points?.length >= 2 ? e.points : [[nodes[a].x, nodes[a].z], [nodes[b].x, nodes[b].z]];
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    return { i, id: e.id, a, b, pts, len: e.length || len, speed: e.speed || 14, oneWay: !!e.oneWay };
  });
  const out = Array.from({ length: N }, () => []);
  for (const e of edges) {
    out[e.a].push({ to: e.b, e, fwd: true });
    if (!e.oneWay) out[e.b].push({ to: e.a, e, fwd: false });
  }
  const degree = out.map(l => l.length);
  const trees = new Array(N).fill(null), routes = new Map();

  /** Shortest paths from one node, computed once (households repeat the same trips). */
  function tree(from) {
    if (trees[from]) return trees[from];
    const dist = new Float64Array(N).fill(Infinity), via = new Array(N).fill(null), done = new Uint8Array(N);
    const heap = [[0, from]];
    dist[from] = 0;
    const push = v => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (less(heap[i], heap[p])) { [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } else break; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } }
      return top;
    };
    while (heap.length) {
      const [d, u] = pop();
      if (done[u]) continue;
      done[u] = 1;
      for (const step of out[u]) {
        const nd = d + step.e.len;
        if (nd < dist[step.to]) { dist[step.to] = nd; via[step.to] = { from: u, e: step.e, fwd: step.fwd }; push([nd, step.to]); }
      }
    }
    return (trees[from] = { dist, via });
  }

  function distance(aId, bId) {
    const a = index.get(aId), b = index.get(bId);
    return tree(a).dist[b];
  }

  /** The route from one node to another, built once. */
  function route(aId, bId) {
    const id = `${aId}>${bId}`;
    let r = routes.get(id);
    if (r) return r;
    const a = index.get(aId), b = index.get(bId), t = tree(a);
    if (a === undefined || b === undefined || t.dist[b] === Infinity) return null;
    const legs = [];
    for (let n = b; n !== a; n = t.via[n].from) legs.push(t.via[n]);
    legs.reverse();
    let s = 0, seconds = 0;
    const steps = [], points = [[nodes[a].x, nodes[a].z]], cum = [0];
    for (const leg of legs) {
      const e = leg.e, end = leg.fwd ? e.b : e.a;
      steps.push({ key: e.i * 2 + (leg.fwd ? 1 : 0), edge: e.id, fwd: leg.fwd, start: s, len: e.len, speed: e.speed, endNode: end, junction: degree[end] > 2 });
      const pts = leg.fwd ? e.pts : [...e.pts].reverse();
      const scale = e.len / polyLen(pts);
      for (let k = 1; k < pts.length; k++) {
        const prev = points[points.length - 1];
        cum.push(cum[cum.length - 1] + Math.hypot(pts[k][0] - prev[0], pts[k][1] - prev[1]) * scale);
        points.push(pts[k]);
      }
      s += e.len;
      seconds += e.len / e.speed;
    }
    r = { id, from: aId, to: bId, steps, points, cum, length: s, seconds };
    routes.set(id, r);
    return r;
  }

  /** A route from its id, for loaded saves and the client. */
  function byId(id) {
    const hit = routes.get(id);
    if (hit) return hit;
    const cut = id.indexOf('>');
    const parse = v => (index.has(v) ? v : index.has(Number(v)) ? Number(v) : v);
    return route(parse(id.slice(0, cut)), parse(id.slice(cut + 1)));
  }

  /** The point `s` metres along a route, and its heading in radians. */
  function at(r, s) {
    const c = r.cum;
    if (r.points.length < 2) return { x: r.points[0][0], z: r.points[0][1], heading: 0 };
    let lo = 0, hi = c.length - 2;
    const q = Math.max(0, Math.min(r.length, s));
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= q) lo = m; else hi = m - 1; }
    const a = r.points[lo], b = r.points[lo + 1], f = c[lo + 1] > c[lo] ? (q - c[lo]) / (c[lo + 1] - c[lo]) : 0;
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  }

  return { distance, route, byId, at, edges, nodeIndex: index, degree, edgeById: id => edges.find(e => e.id === id) };
}

const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
function polyLen(pts) {
  let l = 0;
  for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return l || 1;
}
