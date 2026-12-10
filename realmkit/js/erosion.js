// Realm Kit — erosion on the plan grid: rivers of rain cut the broad shape into gullies, spurs and valley floors.
//
//   const C = erodeGrid(H, n, cell, { weight, iterations })   → Float32Array(n * n): metres to add to the broad shape
//
// H is the broad shape sampled at the plan cell centres (shape.macroAt). The result is a CORRECTION, not a new height:
// shape.js adds it back smoothly (a cubic B-spline over the cells), so heightAt stays a function of (x, z) that any
// worker answers from the same grid, and the fine detail (rock bands, slot canyons, dunes…) still rides on top.
//
// How (stream power, Braun & Willett 2013, the implicit form, no uplift):
//   1. pits are filled (priority flood with a tiny slope) so every cell drains to the sea or the realm's edge;
//   2. a few rounds of: each cell drains to its steepest lower neighbour; the rain area gathered downhill (A, m²);
//      each cell is lowered towards the cell it drains into by  h = (h + F·h_down) / (1 + F),  F = K·w·√A / distance,
//      worked from the outlets up (so a whole valley follows its mouth in one round). Big valleys cut deep and flat,
//      ridges (A small) barely move: the network grows dendritic gullies and leaves spurs between them;
//   3. talus aprons: cut cells at the foot of walls steeper than scree rests at get a fan back (deposit only: crests and
//      rims are never lowered, so sharp edges stay sharp);
//   4. the correction = eroded − original (only the cutting; filled pits stay pits: the water finds them as lakes),
//      limited by how much relief there is to cut, smoothed over one cell.
// w (weight, 0..1 per cell) says where the land erodes: high where there is local relief (mountains, high hills),
// times the province's own "erosion" (dunes, marsh, canyonlands, karst, inselbergs 0: they keep their own shapes), and
// none near cliff borders (shape.js erode).
// Same input → the same output (no randomness; plain loops in a fixed order).

/** Min-heap of cell ids by key (Float64). */
function heap(cap) {
  const ids = new Int32Array(cap), keys = new Float64Array(cap); let n = 0;
  return {
    get size() { return n; },
    push(id, k) { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= k) break; ids[i] = ids[p]; keys[i] = keys[p]; i = p; } ids[i] = id; keys[i] = k; },
    pop() {
      const top = ids[0], id = ids[--n], k = keys[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && keys[c + 1] < keys[c]) c++; if (keys[c] >= k) break; ids[i] = ids[c]; keys[i] = keys[c]; i = c; }
      ids[i] = id; keys[i] = k; return top;
    },
  };
}

const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];

/** The lowest value within r cells (a square window; two passes). */
export function minFilter(V, n, r) {
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = Infinity; const a = Math.max(0, i - r), b = Math.min(n - 1, i + r); for (let k = a; k <= b; k++) { const v = V[j * n + k]; if (v < m) m = v; } tmp[j * n + i] = m; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = Infinity; const a = Math.max(0, j - r), b = Math.min(n - 1, j + r); for (let k = a; k <= b; k++) { const v = tmp[k * n + i]; if (v < m) m = v; } out[j * n + i] = m; }
  return out;
}
/** Local relief: how far each cell stands above the lowest ground within r cells (separable min filter). */
export function localRelief(H, n, r) {
  const tmp = new Float32Array(n * n), lo = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 1e9; const a = Math.max(0, i - r), b = Math.min(n - 1, i + r); for (let k = a; k <= b; k++) { const v = H[j * n + k]; if (v < m) m = v; } tmp[j * n + i] = m; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 1e9; const a = Math.max(0, j - r), b = Math.min(n - 1, j + r); for (let k = a; k <= b; k++) { const v = tmp[k * n + i]; if (v < m) m = v; } lo[j * n + i] = H[j * n + i] - Math.max(m, 0); }
  return lo;
}

export function erodeGrid(H0, n, cell, { weight = null, iterations = 20, K = 0.06, m = 0.5, talus = 0.95, maxCut = 0.7 } = {}) {
  const N = n * n;
  const h = new Float64Array(N);
  // 1. fill pits (a tiny rising slope across flats, so every cell has a lower neighbour)
  { const done = new Uint8Array(N), hp = heap(N);
    for (let k = 0; k < N; k++) { const i = k % n, j = (k - i) / n; if (H0[k] <= 0 || i === 0 || j === 0 || i === n - 1 || j === n - 1) { h[k] = H0[k]; done[k] = 1; hp.push(k, h[k]); } }
    while (hp.size) {
      const k = hp.pop(), i = k % n, j = (k - i) / n;
      for (let d = 0; d < 8; d++) {
        const ii = i + DI[d], jj = j + DJ[d]; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const q = jj * n + ii; if (done[q]) continue;
        done[q] = 1; h[q] = Math.max(H0[q], h[k] + 1e-3 * (d < 4 ? 1 : 1.414)); hp.push(q, h[q]);
      }
    }
  }
  const hf = Float64Array.from(h);                 // the filled start (the cut is measured from it)
  const w = weight || new Float32Array(N).fill(1);
  const relief = localRelief(H0, n, Math.max(4, Math.round(1600 / cell)));
  const floorAt = new Float64Array(N);             // never cut deeper than a share of the relief there is
  for (let k = 0; k < N; k++) floorAt[k] = hf[k] - maxCut * relief[k] * w[k];
  const rec = new Int32Array(N), dist = new Float64Array(N), A = new Float64Array(N);
  const ndon = new Int32Array(N + 1), don = new Int32Array(N), stack = new Int32Array(N), st = new Int32Array(N);
  const cellA = cell * cell, diag = cell * Math.SQRT2;
  // pits (the lakes to come) and two cells round them are left alone: their rims hold, so mountain tarns stay
  const Kw = new Float64Array(N); for (let k = 0; k < N; k++) Kw[k] = K * w[k];
  for (let k = 0; k < N; k++) {
    if (hf[k] - H0[k] < 0.6) continue;
    const i = k % n, j = (k - i) / n;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < n && jj < n) Kw[jj * n + ii] = 0; }
  }
  for (let it = 0; it < iterations; it++) {
    // 2a. receivers: the steepest lower neighbour (outlets drain to themselves)
    for (let k = 0; k < N; k++) {
      const i = k % n, j = (k - i) / n;
      rec[k] = k; dist[k] = cell;
      if (H0[k] <= 0 || i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
      let best = 0, hk = h[k];
      for (let d = 0; d < 8; d++) {
        const q = (j + DJ[d]) * n + i + DI[d], ds = d < 4 ? cell : diag, s = (hk - h[q]) / ds;
        if (s > best) { best = s; rec[k] = q; dist[k] = ds; }
      }
    }
    // 2b. the order from the outlets up (donor lists, then a walk from every outlet)
    ndon.fill(0);
    for (let k = 0; k < N; k++) if (rec[k] !== k) ndon[rec[k] + 1]++;
    for (let k = 0; k < N; k++) ndon[k + 1] += ndon[k];
    const fillAt = Int32Array.from(ndon.subarray(0, N));
    for (let k = 0; k < N; k++) if (rec[k] !== k) don[fillAt[rec[k]]++] = k;
    let ns = 0;
    for (let k = 0; k < N; k++) {
      if (rec[k] !== k) continue;
      let sp = 0; st[sp++] = k;
      while (sp) { const c = st[--sp]; stack[ns++] = c; for (let e = ndon[c]; e < ndon[c + 1]; e++) st[sp++] = don[e]; }
    }
    // 2c. rain area gathered downhill (from the tops down to the outlets)
    for (let k = 0; k < N; k++) A[k] = cellA;
    for (let t = ns - 1; t >= 0; t--) { const k = stack[t], r = rec[k]; if (r !== k) A[r] += A[k]; }
    // 2d. the implicit cut, outlets first
    for (let t = 0; t < ns; t++) {
      const k = stack[t], r = rec[k]; if (r === k || Kw[k] === 0) continue;
      const F = Kw[k] * Math.pow(A[k], m) / dist[k];
      let v = (h[k] + F * h[r]) / (1 + F);
      if (v < floorAt[k]) v = floorAt[k];
      if (v < h[r] + 1e-4) v = Math.min(h[k], h[r] + 1e-4);    // still drains (the floor can hold it above its outlet)
      h[k] = v;
    }
  }
  // 3. talus aprons: a cut cell at the foot of a wall steeper than loose rock rests at gets some of it back as a scree
  //    fan. Deposit only — nothing is taken off the wall above, so crests, rims and cliff edges stay as sharp as they were
  //    (owner 2026-12-10). Worked into a separate array, so the order of the loop does not matter.
  for (let pass = 0; pass < 2; pass++) {
    const add = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      if (!Kw[k] || h[k] > hf[k] - 4) continue;
      const i = k % n, j = (k - i) / n; if (i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
      let ex = 0;
      for (let d = 0; d < 8; d++) { const q = (j + DJ[d]) * n + i + DI[d], ds = d < 4 ? cell : diag, e = h[q] - h[k] - talus * ds; if (e > ex) ex = e; }
      if (ex > 0) add[k] = Math.min(0.18 * ex * w[k], 30, hf[k] - h[k]);
    }
    for (let k = 0; k < N; k++) if (add[k]) h[k] += add[k];
  }
  // 4. the correction: what was cut (and the aprons laid down), measured against the original ground; one cell of smoothing
  const C = new Float32Array(N);
  for (let k = 0; k < N; k++) C[k] = hf[k] > H0[k] + 0.5 ? Math.min(0, h[k] - H0[k]) : h[k] - hf[k];      // a filled pit keeps its floor unless cut below it
  const S = new Float32Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let s = 0, ws = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const kw = (di ? 1 : 2) * (dj ? 1 : 2); s += kw * C[jj * n + ii]; ws += kw;
    }
    S[j * n + i] = s / ws;
  }
  return S;
}

/** The correction anywhere (smooth: a uniform cubic B-spline over the cell centres; fades out past the realm's edge). */
export function makeErosionLookup(C, n, cell) {
  const S = n * cell, FADE = 1500;
  const b0 = t => (1 - t) ** 3 / 6, b1 = t => (3 * t ** 3 - 6 * t * t + 4) / 6, b2 = t => (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, b3 = t => t ** 3 / 6;
  const wx = new Float64Array(4), wz = new Float64Array(4);
  return function erosionAt(x, z) {
    if (!C) return 0;
    const out = Math.max(-x, -z, x - S, z - S);
    if (out > FADE) return 0;
    const fx = Math.min(Math.max(x / cell - 0.5, 0), n - 1), fz = Math.min(Math.max(z / cell - 0.5, 0), n - 1);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    wx[0] = b0(u); wx[1] = b1(u); wx[2] = b2(u); wx[3] = b3(u);
    wz[0] = b0(v); wz[1] = b1(v); wz[2] = b2(v); wz[3] = b3(v);
    let s = 0;
    for (let b = 0; b < 4; b++) {
      const jj = Math.min(Math.max(j + b - 1, 0), n - 1) * n;
      let r = 0;
      for (let a = 0; a < 4; a++) r += wx[a] * C[jj + Math.min(Math.max(i + a - 1, 0), n - 1)];
      s += wz[b] * r;
    }
    return out > 0 ? s * (1 - out / FADE) : s;
  };
}
