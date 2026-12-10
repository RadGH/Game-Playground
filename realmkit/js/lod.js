// Realm Kit — which ground pieces to draw this frame (pure: no three.js; tests run it in Node).
//
//   const lod = createLod({ center: [cx, cz], rootSize, maxLevel, K, far, range(level, i, j) → [minH, maxH] })
//   lod.select([x, y, z], ready) → { draw: [node], want: [node] (most urgent first) }
//   node: { key, level, i, j, x0, z0, size }
//   morphRange(level) → [start, end] metres (the same numbers the ground shader morphs by)
//
// The rule (CDLOD): a piece of size s splits when the camera is closer than K·s to its box. Its children slide onto
// its surface over the far part of their own range, reaching it exactly where the parent would take over — so a split
// or a merge never changes the picture. A piece splits only once all four children are built (no holes, ever).
export const MORPH_START = 0.68;

export function createLod({ center, rootSize, maxLevel, K = 2.4, far = 90000, range }) {
  const ox = center[0] - rootSize / 2, oz = center[1] - rootSize / 2;
  const sizeOf = l => rootSize / 2 ** l;
  const nodes = new Map();
  const get = (level, i, j) => {
    const key = `${level}:${i}:${j}`;
    let n = nodes.get(key);
    if (!n) { const size = sizeOf(level); n = { key, level, i, j, size, x0: ox + i * size, z0: oz + j * size }; nodes.set(key, n); if (nodes.size > 200000) nodes.clear(); }
    return n;
  };
  function boxDist(n, c) {
    const [lo, hi] = n.range || (n.range = range(n.level, n.i, n.j, n));
    const dx = Math.max(n.x0 - c[0], 0, c[0] - (n.x0 + n.size));
    const dz = Math.max(n.z0 - c[2], 0, c[2] - (n.z0 + n.size));
    const dy = Math.max(lo - c[1], 0, c[1] - hi);
    return Math.hypot(dx, dy, dz);
  }
  function morphRange(level) {
    if (level === 0) return [1e9, 2e9];
    const end = K * sizeOf(level - 1);
    return [end * MORPH_START, end];
  }
  const kids = n => [get(n.level + 1, n.i * 2, n.j * 2), get(n.level + 1, n.i * 2 + 1, n.j * 2), get(n.level + 1, n.i * 2, n.j * 2 + 1), get(n.level + 1, n.i * 2 + 1, n.j * 2 + 1)];
  function select(cam, ready) {
    const draw = [], want = [];
    // a piece is COVERED when it is built, or all its children are covered: what may be drawn in
    // its place. A piece splits only when its children are covered, and a piece that is not built is stood in for by
    // its covered children — so the ground is never missing for a frame (2026-12-10: a purged coarse piece left the
    // whole view empty for a few frames on phones).
    const cov = new Map();
    // (stops at the first child that is not covered, so an unbuilt area costs one chain of first children)
    const covered = (n) => {
      if (ready(n.key)) return true;
      if (n.level >= maxLevel) return false;
      let v = cov.get(n.key);
      if (v === undefined) { v = kids(n).every(covered); cov.set(n.key, v); }
      return v;
    };
    const visit = (n) => {
      const d = boxDist(n, cam);
      if (d > far) return;
      let ch = null;
      if (n.level < maxLevel && d < K * n.size) {
        ch = kids(n);
        if (ch.every(c => covered(c))) { for (const c of ch) visit(c); return; }
        for (const c of ch) if (!ready(c.key)) { c.pri = boxDist(c, cam) / c.size; want.push(c); }
      }
      if (ready(n.key)) { draw.push(n); return; }
      n.pri = -1; want.push(n);
      // not built (purged, or not yet): finer built pieces stand in for it
      if (n.level < maxLevel && (ch ||= kids(n)).every(c => covered(c))) for (const c of ch) visit(c);
    };
    visit(get(0, 0, 0));
    want.sort((a, b) => a.pri - b.pri);
    return { draw, want };
  }
  return { select, morphRange, sizeOf, get, origin: [ox, oz], setRange(key, lo, hi) { const n = nodes.get(key); if (n) n.range = [lo, hi]; } };
}
