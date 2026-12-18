// Crownmarch — a short-range search on the 4 m grid for one unit's errand (a worker to a site, a tree, a drop-off; a
// fire crew to a fire). Flow fields (flow.js) are for armies heading one way; an errand is one body to one of a few cells
// a short walk away, so A* in a window is far cheaper than a whole-map field. Same moves as the fields: 8 directions,
// no cutting a blocked corner, the side's gates (grid.passable). Pure.
//
//   findPath(grid, from, goals, { side, maxNodes }) → [cells from the first step to the goal] | null
//   ringCells(grid, i0, j0, w, d, side)             the walkable cells round a footprint (where a worker stands to build)
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

/** A* from cell `from` to the nearest of `goals` (an array or Set of cells). → the cell path (without `from`), [] when
 *  already there, null when there is no way within maxNodes. */
export function findPath(grid, from, goals, { side = 'players', maxNodes = 40000 } = {}) {
  const goalSet = goals instanceof Set ? goals : new Set(goals);
  if (from < 0 || !goalSet.size) return null;
  if (goalSet.has(from)) return [];
  const { nx } = grid;
  const pass = c => grid.passable ? grid.passable(c, side) : grid.walkable(c);
  // heuristic: octile distance to the nearest goal (goal sets are small: a ring round a building)
  const gl = [...goalSet].map(c => [c % nx, (c - (c % nx)) / nx]);
  const h = c => {
    const i = c % nx, j = (c - i) / nx;
    let best = Infinity;
    for (const [gi, gj] of gl) { const di = Math.abs(gi - i), dj = Math.abs(gj - j); const d = 10 * (di + dj) - 6 * Math.min(di, dj); if (d < best) best = d; }
    return best;
  };
  const g = new Map([[from, 0]]), came = new Map();
  // a binary heap of [f, cell]
  const heap = [[h(from), from]];
  const push = e => { heap.push(e); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  let seen = 0;
  while (heap.length && seen < maxNodes) {
    const [, c] = pop(); seen++;
    if (goalSet.has(c)) {
      const out = [c]; let k = c;
      while (came.has(k) && came.get(k) !== from) { k = came.get(k); out.push(k); }
      return out.reverse();
    }
    const gc = g.get(c), i = c % nx, j = (c - i) / nx;
    for (let d = 0; d < 8; d++) {
      const q = grid.idx(i + DI[d], j + DJ[d]);
      if (q < 0 || !pass(q)) continue;
      if (d >= 4 && (!pass(grid.idx(i + DI[d], j)) || !pass(grid.idx(i, j + DJ[d])))) continue;
      const ng = gc + (d < 4 ? 10 : 14) * (grid.cost ? grid.cost(q) : 10) / 10;
      if (ng < (g.get(q) ?? Infinity)) { g.set(q, ng); came.set(q, c); push([ng + h(q), q]); }
    }
  }
  return null;
}

/** The walkable cells round a footprint (its 8-neighbourhood ring) for a side. */
export function ringCells(grid, i0, j0, w, d, side = 'players', grow = 1) {
  const out = [];
  for (let j = j0 - grow; j < j0 + d + grow; j++) for (let i = i0 - grow; i < i0 + w + grow; i++) {
    if (i >= i0 && i < i0 + w && j >= j0 && j < j0 + d) continue;
    const c = grid.idx(i, j);
    if (c >= 0 && (grid.passable ? grid.passable(c, side) : grid.walkable(c))) out.push(c);
  }
  return out;
}
