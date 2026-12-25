// Cairnhollow — finding a way (A* on the 3D grid, pure).
//   findPath(g, from, isGoal, { treeAt, maxNodes, heuristicTo }) → [cells from the first step to the goal] | null
//   reachMap(g, from, treeAt, limit) → Map cell → steps (a flood: what one person can reach)
import { N, W, D, xOf, yOf, zOf } from './consts.js';
import { steps } from './world.js';

class Heap {
  constructor() { this.a = []; this.p = []; }
  push(v, pr) { const a = this.a, p = this.p; a.push(v); p.push(pr); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (p[j] <= pr) break; a[i] = a[j]; p[i] = p[j]; i = j; } a[i] = v; p[i] = pr; }
  pop() { const a = this.a, p = this.p, top = a[0], lv = a.pop(), lp = p.pop(); if (a.length) { let i = 0; const n = a.length; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; let mp = lp; if (l < n && p[l] < mp) { m = l; mp = p[l]; } if (r < n && p[r] < mp) m = r; if (m === i) break; a[i] = a[m]; p[i] = p[m]; i = m; } a[i] = lv; p[i] = lp; } return top; }
  get size() { return this.a.length; }
}
let gScore = new Float32Array(N), came = new Int32Array(N), seen = new Uint32Array(N);
const fit = () => { if (gScore.length !== N) { gScore = new Float32Array(N); came = new Int32Array(N); seen = new Uint32Array(N); stamp = 1; } };
let stamp = 1;

export function findPath(g, from, isGoal, { treeAt = null, maxNodes = 6000 * (N / 16000), to = -1 } = {}) {
  if (from < 0) return null;
  fit();
  if (isGoal(from)) return [];
  stamp++; if (stamp > 4e9) { seen.fill(0); stamp = 1; }
  const h = to >= 0 ? (i => { const dx = Math.abs(xOf(i) - xOf(to)), dz = Math.abs(zOf(i) - zOf(to)), dy = Math.abs(yOf(i) - yOf(to)); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz) + dy * 1.5; }) : () => 0;
  const open = new Heap();
  seen[from] = stamp; gScore[from] = 0; came[from] = -1;
  open.push(from, h(from));
  const out = [];
  let n = 0;
  while (open.size && n++ < maxNodes) {
    const c = open.pop();
    if (isGoal(c)) { const path = []; let k = c; while (k !== from && k >= 0) { path.push(k); k = came[k]; } return path.reverse(); }
    const gc = gScore[c];
    for (const [j, cost] of steps(g, c, treeAt, out)) {
      const ng = gc + cost;
      if (seen[j] === stamp && gScore[j] <= ng) continue;
      seen[j] = stamp; gScore[j] = ng; came[j] = c;
      open.push(j, ng + h(j));
    }
  }
  return null;
}

/** Every cell reachable from `from` within `limit` steps. */
export function reachMap(g, from, treeAt = null, limit = 4000) {
  const dist = new Map([[from, 0]]), q = [from], out = [];
  while (q.length && dist.size < limit) {
    const c = q.shift(), d = dist.get(c);
    for (const [j] of steps(g, c, treeAt, out)) if (!dist.has(j)) { dist.set(j, d + 1); q.push(j); }
  }
  return dist;
}
export const _sizes = { W, D };
