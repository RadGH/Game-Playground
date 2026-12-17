// Crownmarch — flow fields on the 4 m grid: one Dijkstra from a set of goal cells out over the whole map, then every
// unit heading there reads its way downhill. Hundreds of units cost one field, not hundreds of searches (PLAN
// "Performance budget": pathing by cached flow fields). Pure.
//
//   const F = createFlows(grid)
//   const f = F.field(goalCells)        cached by its goal set; rebuilt when the grid changed (a wall, a gate, a felled tree)
//   f.dist[c]                           cost to the nearest goal (UNREACHED when there is no way)
//   F.next(f, c)                        the neighbour one step closer (no corner cutting), -1 at a goal or with no way
//   F.waypoint(f, x, z, r)              the farthest cell down the field a body of radius r can walk to in a straight line
//   F.pathLength(f, c)                  metres along the field from c to the goal (the walked distance)
//
// Costs are integers (10 a straight step on open ground, 14 a diagonal; wading and woods cost more — grid.js COST), so
// the search is a bucket queue (Dial's algorithm): every cell is settled once, ~10 ms for the whole 160,000-cell map.
// R2: walls and gates are just blocked cells (BLOCK.BUILD / BLOCK.GATE), so a shut gate reroutes every field on its
// next use; open fields for other sides come with per-side gate rules.
export const UNREACHED = 0xFFFFFFFF;
const RING = 64;      // bucket ring size: larger than the dearest single step (22)

export function createFlows(grid, { max = 24 } = {}) {
  const { nx, nz, N, block } = grid;
  const cache = new Map();      // key → field
  let stamp = 0;
  const buckets = Array.from({ length: RING }, () => []);
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

  function build(goals) {
    const dist = new Uint32Array(N).fill(UNREACHED);
    for (const b of buckets) b.length = 0;
    let pending = 0;
    for (const c of goals) if (c >= 0 && c < N && block[c] === 0 && dist[c] !== 0) { dist[c] = 0; buckets[0].push(c); pending++; }
    let d = 0;
    while (pending > 0) {
      const b = buckets[d % RING];
      while (b.length) {
        const c = b.pop(); pending--;
        if (dist[c] !== d) continue;           // a stale entry: settled cheaper already
        const i = c % nx, j = (c - i) / nx;
        for (let k = 0; k < 8; k++) {
          const ii = i + DI[k], jj = j + DJ[k];
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const q = jj * nx + ii;
          if (block[q]) continue;
          if (k >= 4 && (block[j * nx + ii] || block[jj * nx + i])) continue;    // no cutting a blocked corner
          const nd = d + (k < 4 ? 10 : 14) * grid.cost(q) / 10;
          const ndi = Math.round(nd);
          if (ndi < dist[q]) { dist[q] = ndi; buckets[ndi % RING].push(q); pending++; }
        }
      }
      d++;
      if (d > 0x0FFFFFFF) break;
    }
    return dist;
  }

  const api = {
    field(goals, key = null) {
      const k = key ?? goals.join(',');
      let f = cache.get(k);
      if (f && f.version === grid.version) { f.used = ++stamp; return f; }
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const dist = build(goals);
      f = { key: k, goals: [...goals], dist, version: grid.version, used: ++stamp, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
      cache.set(k, f);
      if (cache.size > max) { let old = null; for (const v of cache.values()) if (!old || v.used < old.used) old = v; cache.delete(old.key); }
      return f;
    },
    /** A field made before the grid changed is rebuilt (same goals). */
    fresh(f) { return f.version === grid.version ? f : api.field(f.goals, f.key); },
    next(f, c) {
      if (c < 0 || f.dist[c] === 0 || f.dist[c] === UNREACHED) return -1;
      const i = c % nx, j = (c - i) / nx;
      let best = -1, bd = f.dist[c];
      for (let k = 0; k < 8; k++) {
        const ii = i + DI[k], jj = j + DJ[k];
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const q = jj * nx + ii;
        if (block[q]) continue;
        if (k >= 4 && (block[j * nx + ii] || block[jj * nx + i])) continue;
        if (f.dist[q] < bd) { bd = f.dist[q]; best = q; }
      }
      return best;
    },
    /** From (x, z): follow the field up to `look` cells and return the farthest one reachable in a straight line. */
    waypoint(f, x, z, r = 0.45, look = 10) {
      let c = grid.cellAt(x, z);
      if (c < 0) return null;
      if (block[c]) { const w = grid.nearestWalkable(c, 3); if (w < 0) return null; const [cx, cz] = grid.centre(w); return { x: cx, z: cz, cell: w, goal: f.dist[w] === 0 }; }
      let best = null;
      for (let s = 0; s < look; s++) {
        const n = api.next(f, c);
        if (n < 0) break;
        c = n;
        const [cx, cz] = grid.centre(c);
        if (grid.sight(x, z, cx, cz, r)) best = { x: cx, z: cz, cell: c, goal: f.dist[c] === 0 };
        else if (best) break;
        else { best = { x: cx, z: cz, cell: c, goal: f.dist[c] === 0 }; break; }
      }
      return best;
    },
    pathLength(f, c) {
      let m = 0;
      for (let guard = 0; guard < 100000; guard++) {
        const n = api.next(f, c); if (n < 0) break;
        const [a, b] = [grid.ij(c), grid.ij(n)];
        m += (a[0] !== b[0] && a[1] !== b[1] ? Math.SQRT2 : 1) * grid.cell;
        c = n;
      }
      return m;
    },
    get size() { return cache.size; },
    clear() { cache.clear(); },
  };
  return api;
}
