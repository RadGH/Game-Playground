// Eugene Drive — the mapped main lines joined into long runs, and a point along a run. Pure (node tests run it).
/** Join polylines whose ends meet (within 3 m) into long runs; → [{ pts: [[x, z, y]…], s: [distances] }]. */
export function joinRuns(lines, { tol = 3, min = 2500 } = {}) {
  const left = lines.map(p => p.slice());
  const runs = [];
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
  while (left.length) {
    let run = left.pop();
    for (let grew = true; grew;) {
      grew = false;
      for (let k = 0; k < left.length; k++) {
        const L = left[k];
        if (close(run[run.length - 1], L[0])) run = run.concat(L.slice(1));
        else if (close(run[run.length - 1], L[L.length - 1])) run = run.concat(L.slice().reverse().slice(1));
        else if (close(run[0], L[L.length - 1])) run = L.concat(run.slice(1));
        else if (close(run[0], L[0])) run = L.slice().reverse().concat(run.slice(1));
        else continue;
        left.splice(k, 1); grew = true; break;
      }
    }
    const s = [0];
    for (let i = 1; i < run.length; i++) s.push(s[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
    if (s[s.length - 1] >= min) runs.push({ pts: run, s, length: s[s.length - 1] });
  }
  return runs.sort((a, b) => b.length - a.length);
}
/** Position, height and heading at distance d along a run. */
export function along(run, d) {
  const { pts, s } = run;
  d = Math.max(0, Math.min(run.length, d));
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= d) lo = m; else hi = m; }
  const t = (d - s[lo]) / ((s[hi] - s[lo]) || 1), a = pts[lo], b = pts[hi];
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, h: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
