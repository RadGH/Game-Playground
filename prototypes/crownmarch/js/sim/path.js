// Crownmarch — a short-range search on the 4 m grid for one unit's errand (a worker to a site, a tree, a drop-off; a
// fire crew to a fire). Flow fields (flow.js) are for armies heading one way; an errand is one body to one of a few cells
// a short walk away, so A* in a window is far cheaper than a whole-map field. Same moves as the fields: 8 directions,
// no cutting a blocked corner, the side's gates (grid.passable). Pure.
//
//   findPath(grid, from, goals, { side, maxNodes }) → [cells from the first step to the goal] | null
//   ringCells(grid, i0, j0, w, d, side)             the walkable cells round a footprint (where a worker stands to build)
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

/** A* from cell `from` to the nearest of `goals` (an array or Set of cells). → the cell path (without `from`), [] when
 *  already there, null when there is no way within maxNodes.
 *  (R4: the same search on typed arrays kept per grid — a stamp says which scores belong to this search — instead of Maps
 *  and arrays of pairs: ~5× faster, the same paths; the room server runs many towns' errands at once.) */
const SCRATCH = new WeakMap();
function scratch(grid) {
  let s = SCRATCH.get(grid);
  if (!s) { s = { g: new Float64Array(grid.N), came: new Int32Array(grid.N), stamp: new Uint32Array(grid.N), run: 0, hf: new Float64Array(65536), hc: new Int32Array(65536) }; SCRATCH.set(grid, s); }
  return s;
}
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
  const S = scratch(grid), G = S.g, came = S.came, stamp = S.stamp;
  if (++S.run >= 0xFFFFFFFF) { stamp.fill(0); S.run = 1; }
  const run = S.run;
  const gOf = c => (stamp[c] === run ? G[c] : Infinity);
  stamp[from] = run; G[from] = 0; came[from] = -1;
  // a binary heap of (f, cell) in two typed arrays (the same sifting as before: the same order on ties)
  let hf = S.hf, hc = S.hc, n = 0;
  const push = (f, c) => {
    if (n >= hf.length) { const f2 = new Float64Array(hf.length * 2); f2.set(hf); const c2 = new Int32Array(hc.length * 2); c2.set(hc); S.hf = hf = f2; S.hc = hc = c2; }
    hf[n] = f; hc[n] = c; let k = n++;
    while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; const tf = hf[p]; hf[p] = hf[k]; hf[k] = tf; const tc = hc[p]; hc[p] = hc[k]; hc[k] = tc; k = p; }
  };
  const pop = () => {
    const top = hc[0]; n--;
    if (n > 0) {
      hf[0] = hf[n]; hc[0] = hc[n]; let k = 0;
      for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < n && hf[l] < hf[m]) m = l; if (r < n && hf[r] < hf[m]) m = r; if (m === k) break; const tf = hf[m]; hf[m] = hf[k]; hf[k] = tf; const tc = hc[m]; hc[m] = hc[k]; hc[k] = tc; k = m; }
    }
    return top;
  };
  push(h(from), from);
  let seen = 0;
  while (n > 0 && seen < maxNodes) {
    const c = pop(); seen++;
    if (goalSet.has(c)) {
      const out = [c]; let k = c;
      while (came[k] >= 0 && came[k] !== from) { k = came[k]; out.push(k); }
      return out.reverse();
    }
    const gc = G[c], i = c % nx, j = (c - i) / nx;
    for (let d = 0; d < 8; d++) {
      const q = grid.idx(i + DI[d], j + DJ[d]);
      if (q < 0 || !pass(q)) continue;
      if (d >= 4 && (!pass(grid.idx(i + DI[d], j)) || !pass(grid.idx(i, j + DJ[d])))) continue;
      const ng = gc + (d < 4 ? 10 : 14) * (grid.cost ? grid.cost(q) : 10) / 10;
      if (ng < gOf(q)) { stamp[q] = run; G[q] = ng; came[q] = c; push(ng + h(q), q); }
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
