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
  const stats = { builds: 0, bounded: 0, ms: 0 };
  let stamp = 0, rebuilt = 0;
  const buckets = Array.from({ length: RING }, () => []);
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

  // R10: the search reads two per-cell tables made once per grid version and side (was: a function call per neighbour) —
  // closed (1 = this side cannot stand there), step / diag (a straight / diagonal step's cost, a raider's wall surcharge in)
  const masks = new Map();
  function maskFor(side) {
    const ver = grid.version + ':' + grid.gateVersion + ':' + grid.openVersion;
    let m = masks.get(side);
    if (m && m.ver === ver) return m;
    if (!m) { m = { closed: new Uint8Array(N), step: new Uint16Array(N), diag: new Uint16Array(N), ver: '' }; masks.set(side, m); }
    for (let q = 0; q < N; q++) {
      const cl = shut(q, side); m.closed[q] = cl ? 1 : 0;
      const c = grid.cost(q), R = side === 'raiders' && (block[q] & 12) ? RAID : 0;
      m.step[q] = cl ? 0 : c + R; m.diag[q] = cl ? 0 : Math.round(14 * c / 10) + R;
    }
    m.ver = ver;
    return m;
  }
  const needMark = new Int32Array(N);
  let needStamp = 0;
  /** A field to the goals. need (R10): the cells the field is for (where an order's people stand): once they are all reached
   *  the search goes on only `slack` further (160 m of open ground) and stops — an order across a corner of the map no
   *  longer walks all 160,000 cells. Cells past it are UNREACHED. Without need (an army sent anywhere): the whole map. */
  function build(goals, side, need = null, slack = 400) {
    const dist = new Uint32Array(N).fill(UNREACHED);
    const { closed, step, diag } = maskFor(side);
    for (const b of buckets) b.length = 0;
    let pending = 0;
    for (const c of goals) if (c >= 0 && c < N && !closed[c] && dist[c] !== 0) { dist[c] = 0; buckets[0].push(c); pending++; }
    let left = 0, limit = 0x0FFFFFFF;
    if (need && need.length) { needStamp++; for (const c of need) if (c >= 0 && c < N && needMark[c] !== needStamp) { needMark[c] = needStamp; left++; } }
    let d = 0;
    while (pending > 0 && d <= limit) {
      const b = buckets[d % RING];
      while (b.length) {
        const c = b.pop(); pending--;
        if (dist[c] !== d) continue;           // a stale entry: settled cheaper already
        if (left > 0 && needMark[c] === needStamp) { needMark[c] = 0; if (--left === 0) limit = d + slack; }
        const i = c % nx, j = (c - i) / nx;
        for (let k = 0; k < 8; k++) {
          const ii = i + DI[k], jj = j + DJ[k];
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const q = jj * nx + ii;
          if (closed[q]) continue;
          if (k >= 4 && (closed[j * nx + ii] || closed[jj * nx + i])) continue;    // no cutting a blocked corner
          const ndi = d + (k < 4 ? step[q] : diag[q]);
          if (ndi < dist[q]) { dist[q] = ndi; buckets[ndi % RING].push(q); pending++; }
        }
      }
      d++;
    }
    // (cells settled past the limit were never popped: those still waiting keep their tentative cost — fine, they are only
    // ever read as "a way there", and an unfinished cell beyond the limit is not on anyone's way)
    return dist;
  }

  /** Still good? A players' field only cares about walls and buildings; an enemy field also about gates shutting. */
  const fresh = f => f.version === grid.version && (f.side === 'players' || f.side === 'raiders' || f.gv === grid.gateVersion);
  const api = {
    field(goals, key = null, side = 'players', need = null) {
      const k = (key ?? goals.join(',')) + '|' + side;
      let f = cache.get(k);
      // (R10: a field searched only as far as its first callers stand serves a later caller only if it reaches him too —
      // else it is searched again for both; a caller who wants the whole map gets the whole map)
      if (f && fresh(f) && f.need && (!need || need.some(c => c >= 0 && f.dist[c] === UNREACHED))) need = need ? [...new Set([...f.need, ...need])] : null;
      else if (f && fresh(f)) { f.used = ++stamp; return f; }
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const dist = build(goals, side, need);
      f = { key: k, base: key, side, goals: [...goals], need: need ? [...need] : null, dist, version: grid.version, gv: grid.gateVersion, at: now ? now() : 0, used: ++stamp, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
      stats.builds++; stats.ms += f.ms; if (need) stats.bounded++;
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
      if (rebuilt >= perStep) return f; rebuilt++; return api.field(f.goals, f.base, f.side, f.need);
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
    stats,
    clear() { cache.clear(); },
  };
  return api;
}
