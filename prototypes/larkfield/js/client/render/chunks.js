// Larkfield — the 64 m render chunks round the camera (PLAN §5.3 budget; Lead L2). A 5 × 5 ring is kept built round the
// camera's target (prefetched along a vehicle's velocity); at most ONE chunk is built per frame, so walking or driving
// never stalls a frame; chunks that leave a 7 × 7 ring are thrown away. What a chunk holds is up to `build(cx, cz)`
// (ground mesh, merged House Kit mesh, merged props, a Tree Kit forest block, crop instances…) — it returns a
// THREE.Object3D (or a promise of one) with an optional userData.dispose().
//
//   const ch = createChunks(parent, { size: 64, ring: 2, keep: 3, bounds, build })
//   ch.update(target [x, y, z], velocity [x, y, z])   once a frame  · ch.fill(target) → promise (loading: build the ring now)
//   ch.rebuild(cx, cz) → promise   build that chunk again (its trees changed) and swap it in when ready (no gap)
//   ch.stats → { built, building, dropped }
export function createChunks(parent, { size = 64, ring = 2, keep = 3, bounds = null, build }) {
  const built = new Map();
  let busy = false, dropped = 0;
  const key = (cx, cz) => cx + ',' + cz;
  const inBounds = (cx, cz) => !bounds || (cx * size < bounds[2] && (cx + 1) * size > bounds[0] && cz * size < bounds[3] && (cz + 1) * size > bounds[1]);
  function wanted(t, v = [0, 0, 0]) {
    const lead = 1.5;                                             // seconds of travel to look ahead
    const x = t[0] + v[0] * lead, z = t[2] + v[2] * lead, cx = Math.floor(x / size), cz = Math.floor(z / size);
    const out = [];
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) if (inBounds(cx + dx, cz + dz)) out.push([cx + dx, cz + dz, dx * dx + dz * dz]);
    return out.sort((a, b) => a[2] - b[2]);
  }
  async function make(cx, cz) {
    const o = await build(cx, cz);
    if (o) parent.add(o);
    built.set(key(cx, cz), o || null);
  }
  return {
    get stats() { return { built: built.size, building: busy, dropped }; },
    async rebuild(cx, cz) {
      const k = key(cx, cz);
      if (!built.has(k)) return;
      const o = await build(cx, cz);
      if (!built.has(k)) { o?.userData.dispose?.(); return; }      // dropped while it was building
      const old = built.get(k);
      if (old) { parent.remove(old); old.userData.dispose?.(); }
      if (o) parent.add(o);
      built.set(k, o || null);
    },
    async fill(t) { for (const [cx, cz] of wanted(t)) if (!built.has(key(cx, cz))) await make(cx, cz); },
    update(t, v) {
      const cx = Math.floor(t[0] / size), cz = Math.floor(t[2] / size);
      for (const [k, o] of built) {
        const [x, z] = k.split(',').map(Number);
        if (Math.abs(x - cx) > keep || Math.abs(z - cz) > keep) { if (o) { parent.remove(o); o.userData.dispose?.(); } built.delete(k); dropped++; }
      }
      if (busy) return;
      const next = wanted(t, v).find(([x, z]) => !built.has(key(x, z)));
      if (!next) return;
      busy = true;
      make(next[0], next[1]).finally(() => { busy = false; });
    },
  };
}
