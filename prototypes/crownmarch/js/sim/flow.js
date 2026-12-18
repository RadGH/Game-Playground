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
const RING = 512;     // bucket ring size: larger than the dearest single step (22; a raider's step into a wall 22 + RAID)
/** R3: what a step through one of the players' walls, gates or buildings costs a raider (the foes' waves): about 30
 *  cells of walking round — they go round a wall when there is a way, and break through when there is none. */
export const RAID = 300;

export function createFlows(grid, { max = 24, perStep = 1, now = null, settle = 8 } = {}) {
  const { nx, nz, N, block } = grid;
  const pass = grid.gatePass || new Uint8Array(N);
  /** Blocked for this side? The players' side walks through its own unlocked gates (shut or open: they open as it comes). */
  // raiders (R3): only rock, water and trees stop them; the players' walls, gates and buildings are dear to cross (they break them)
  // (only the players' own walls — grid.owner, set by town.js — not the Keep's or the trader towns')
  const shut = (q, side) => side === 'raiders' ? (block[q] & 3) !== 0 || ((block[q] & 12) !== 0 && !(grid.owner && grid.owner[q] > 0)) : block[q] !== 0 && !(side === 'players' && block[q] === 8 && pass[q] === 1);
  const cache = new Map();      // key → field
  let stamp = 0, rebuilt = 0;
  const buckets = Array.from({ length: RING }, () => []);
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

  function build(goals, side) {
    const dist = new Uint32Array(N).fill(UNREACHED);
    for (const b of buckets) b.length = 0;
    let pending = 0;
    for (const c of goals) if (c >= 0 && c < N && !shut(c, side) && dist[c] !== 0) { dist[c] = 0; buckets[0].push(c); pending++; }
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
          if (shut(q, side)) continue;
          if (k >= 4 && (shut(j * nx + ii, side) || shut(jj * nx + i, side))) continue;    // no cutting a blocked corner
          const nd = d + (k < 4 ? 10 : 14) * grid.cost(q) / 10 + (side === 'raiders' && (block[q] & 12) ? RAID : 0);
          const ndi = Math.round(nd);
          if (ndi < dist[q]) { dist[q] = ndi; buckets[ndi % RING].push(q); pending++; }
        }
      }
      d++;
      if (d > 0x0FFFFFFF) break;
    }
    return dist;
  }

  /** Still good? A players' field only cares about walls and buildings; an enemy field also about gates shutting. */
  const fresh = f => f.version === grid.version && (f.side === 'players' || f.side === 'raiders' || f.gv === grid.gateVersion);
  const api = {
    field(goals, key = null, side = 'players') {
      const k = (key ?? goals.join(',')) + '|' + side;
      let f = cache.get(k);
      if (f && fresh(f)) { f.used = ++stamp; return f; }
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const dist = build(goals, side);
      f = { key: k, base: key, side, goals: [...goals], dist, version: grid.version, gv: grid.gateVersion, at: now ? now() : 0, used: ++stamp, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
      cache.set(k, f);
      if (cache.size > max) { let old = null; for (const v of cache.values()) if (!old || v.used < old.used) old = v; cache.delete(old.key); }
      return f;
    },
    /** A field made before the grid changed is rebuilt (same goals) — R4: at most `perStep` rebuilds a sim step (a whole-map
     *  field is ~10–25 ms; eight towns laying walls at once made a step of several): the rest walk their old field one step more. */
    fresh(f) {
      if (fresh(f)) return f;
      // (R4) only walls / buildings changed (not a gate this side cares about): a field is rebuilt at most every `settle` s —
      // sixteen towns building kept every army's field stale all the time; a few seconds' old field still leads round
      // the old walls, and the crowd's wall boxes keep bodies out of the new ones meanwhile
      if (now && (f.side === 'players' || f.side === 'raiders' || f.gv === grid.gateVersion) && now() - (f.at || 0) < settle) return f;
      if (rebuilt >= perStep) return f; rebuilt++; return api.field(f.goals, f.base, f.side);
    },
    /** The sim's step begins (the rebuild budget starts again). */
    tick() { rebuilt = 0; },
    next(f, c) {
      if (c < 0 || f.dist[c] === 0 || f.dist[c] === UNREACHED) return -1;
      const i = c % nx, j = (c - i) / nx;
      let best = -1, bd = f.dist[c];
      for (let k = 0; k < 8; k++) {
        const ii = i + DI[k], jj = j + DJ[k];
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const q = jj * nx + ii;
        if (shut(q, f.side)) continue;
        if (k >= 4 && (shut(j * nx + ii, f.side) || shut(jj * nx + i, f.side))) continue;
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
