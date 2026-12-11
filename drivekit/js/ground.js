// Drive Kit — the ground under a vehicle: a heightfield patch sampled from the host's ground, rebuilt as it travels.
//
//   const patch = createGroundPatch(world, source, { size: 256, spacing: 2 })
//   patch.at(x, z)            build synchronously around a world point (first placement, a teleport)
//   patch.follow(x, z, vx, vz, budgetMs)   each frame: when the vehicle is `rebuildAt` m from the centre, the next
//                             patch (centred a second ahead) is sampled a few rows a frame (budgetMs), then swapped in;
//                             if the vehicle gets close to the edge first, the rest is sampled at once
//   patch.centre, patch.body, patch.stats { builds, lastMs, rows, swaps, forced }
//   patch.dispose()
//
// `source.heightAt(x, z)` gives the ground height (Realm Kit: realm.groundAt, the finest drawn triangles at 2 m). The
// samples sit on the world's own 2 m lattice (the centre snapped to it), so they are the drawn mesh's corner heights.
// Optional `source.rows(x0, z0, step, n, j0, j1)` → heights of rows j0..j1-1 (n each, row-major) in one batch, when the
// host can do it cheaper than point by point (Realm Kit: its lattice, ~15× faster than groundAt per sample).
// Heights are stored relative to the world's origin (float precision far from 0).
const BAND = 8;
export function createGroundPatch(world, source, { size = 256, spacing = 2, rebuildAt = 56, edgeMargin = 28, lead = 1.0 } = {}) {
  const { J } = world;
  const N = Math.round(size / spacing) + 1;            // samples a side (129 at 256 m / 2 m)
  const half = (N - 1) * spacing / 2;
  const stats = { builds: 0, lastMs: 0, rows: 0, swaps: 0, forced: 0, samples: N * N };
  let body = null, centre = null;
  let job = null;                                       // { cx, cz, heights: Float32Array, row }
  const snap = v => Math.round(v / spacing) * spacing;

  function startJob(cx, cz) { job = { cx: snap(cx), cz: snap(cz), heights: new Float32Array(N * N), row: 0, ms: 0 }; }
  function work(budgetMs) {
    const t0 = performance.now();
    const x0 = job.cx - half, z0 = job.cz - half;
    while (job.row < N) {
      const j = job.row;
      if (source.rows) {
        // a batch of rows at once (Realm Kit: its prefiltered 2 m lattice shares samples between neighbours)
        const j1 = Math.min(N, j + BAND), r = source.rows(x0, z0, spacing, N, j, j1);
        job.heights.set(r.length === (j1 - j) * N ? r : r.subarray(0, (j1 - j) * N), j * N);
        job.row = j1;
      } else {
        const z = z0 + j * spacing, o = j * N;
        for (let i = 0; i < N; i++) job.heights[o + i] = source.heightAt(x0 + i * spacing, z);
        job.row++;
      }
      if (performance.now() - t0 > budgetMs) break;
    }
    job.ms += performance.now() - t0;
    return job.row >= N;
  }
  function swapIn() {
    const t0 = performance.now();
    const s = new J.HeightFieldShapeSettings();
    const oy = world.origin[1];
    s.mOffset.Set(0, 0, 0);
    s.mScale.Set(spacing, 1, spacing);
    s.mSampleCount = N;
    s.mBlockSize = 4;
    s.mBitsPerSample = 8;
    s.mHeightSamples.resize(N * N);
    const view = new Float32Array(J.HEAPF32.buffer, J.getPointer(s.mHeightSamples.data()), N * N);
    for (let k = 0; k < N * N; k++) view[k] = job.heights[k] - oy;
    const old = body;
    body = world.addStatic(s, [job.cx - half, world.origin[1], job.cz - half], [0, 0, 0, 1], { friction: 1 });
    body.userData = 'ground';
    if (old) world.removeBody(old);
    centre = [job.cx, job.cz];
    stats.builds++; stats.swaps++; stats.lastMs = job.ms + (performance.now() - t0); stats.rows = N;
    job = null;
  }
  const P = {
    N, spacing, half, stats,
    get body() { return body; }, get centre() { return centre; }, get building() { return !!job; },
    at(x, z) { startJob(x, z); work(Infinity); swapIn(); return P; },
    /** True when a new patch was swapped in this call. */
    follow(x, z, vx = 0, vz = 0, budgetMs = 2) {
      if (!centre) { P.at(x, z); return true; }
      const off = Math.max(Math.abs(x - centre[0]), Math.abs(z - centre[1]));
      if (!job && off > rebuildAt) {
        const sp = Math.hypot(vx, vz), k = Math.min(lead, 40 / Math.max(sp, 1e-3));
        startJob(x + vx * k, z + vz * k);
      }
      if (!job) return false;
      const nearEdge = off > half - edgeMargin;
      if (nearEdge) stats.forced++;
      if (work(nearEdge ? Infinity : budgetMs)) { swapIn(); return true; }
      return false;
    },
    /** The patch's height at a world point (bilinear over the samples; null outside). For checks. */
    dispose() { if (body) world.removeBody(body); body = null; job = null; },
  };
  return P;
}
