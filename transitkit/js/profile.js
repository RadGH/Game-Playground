// Transit Kit — the height profile of a track and what it means on the ground. Pure (no three.js, no DOM).
//
// ONE profile decides where a track is a tunnel, a bridge, a cutting or an embankment; meshes, costs, tile checks and
// the trains all read it (lessons rule 22: drawn == measured).
//
//   trackProfile(samples, { groundAt, waterAt, maxGrade, clear, deck, waterClear, startY, endY, underground, minSpan,
//                           levelStart, levelEnd })
//     → { y: Float32Array, ground: Float32Array, water: Float32Array (surface or NaN), kind: string[], spans, grade, ok, why }
//   rasterizeTrack(samples, halfWidth = 0.6, kinds?) → { tiles: [[tx, tz]…], kinds: [...] }   (sorted by tz, then tx)
//   trackCost(profile, rates) → { track, bridge, tunnel, total, lengths: { ground, bridge, tunnel } }
//   shapeGround(tracks, opts) → { heightAt(x, z, h), touches(x0, z0, x1, z1) }   ground pressed to cuttings / embankments

export const SPAN_KINDS = ['ground', 'cut', 'fill', 'bridge', 'tunnel'];
const SURFACE = new Set(['ground', 'cut', 'fill']);

/** Water at a point: a number is the water's surface height, true = water at the ground's height, anything else = dry. */
function waterLevel(w, g) {
  if (w === true) return g;
  if (typeof w === 'number' && isFinite(w)) return w;
  return NaN;
}

/**
 * Fit heights to a target with every step within ±G·ds, staying as close to the target as it can: each too-steep step
 * is split half and half between its two ends (sweeps in both directions, alternating) — so a hill near one end only
 * bends the track near that hill. Solved on a ~1-tile grid first, then refined at full resolution. `pinA` / `pinB`
 * keep the first / last height fixed.
 */
function fitGrade(t, s, G, { pinA = false, pinB = false } = {}) {
  const relax = (y, ss, iters, fixA, fixB) => {
    const n = y.length;
    for (let it = 0; it < iters; it++) {
      let worst = 0;
      const pass = i => {
        const lim = G * (ss[i + 1] - ss[i]), d = y[i + 1] - y[i], over = Math.abs(d) - lim;
        if (over <= 1e-9) return;
        worst = Math.max(worst, over);
        const sg = Math.sign(d);
        const a = (i === 0 && fixA), b = (i + 1 === n - 1 && fixB);
        if (a && b) return;
        if (a) y[i + 1] -= sg * over; else if (b) y[i] += sg * over; else { y[i] += sg * over / 2; y[i + 1] -= sg * over / 2; }
      };
      if (it % 2) for (let i = n - 2; i >= 0; i--) pass(i); else for (let i = 0; i < n - 1; i++) pass(i);
      if (worst < 1e-5) break;
    }
  };
  const n = t.length, L = s[n - 1];
  // coarse: about one point per tile
  const m = Math.max(2, Math.min(n, Math.round(L) + 1));
  const cs = new Float64Array(m), cy = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    cs[k] = L * k / (m - 1);
    // average of the target over this coarse cell
    let sum = 0, cnt = 0;
    for (let i = 0; i < n; i++) if (Math.abs(s[i] - cs[k]) <= L / (m - 1) / 2 + 1e-9) { sum += t[i]; cnt++; }
    cy[k] = cnt ? sum / cnt : t[Math.min(n - 1, Math.round(k * (n - 1) / (m - 1)))];
  }
  if (pinA) cy[0] = t[0];
  if (pinB) cy[m - 1] = t[n - 1];
  relax(cy, cs, 6000, pinA, pinB);
  // fine: start from the coarse fit, pulled toward the target where the target is already gentle
  const y = new Float64Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    while (k < m - 2 && cs[k + 1] < s[i]) k++;
    const f = (s[i] - cs[k]) / (cs[k + 1] - cs[k] || 1);
    y[i] = cy[k] + (cy[k + 1] - cy[k]) * Math.max(0, Math.min(1, f));
  }
  if (pinA) y[0] = t[0];
  if (pinB) y[n - 1] = t[n - 1];
  relax(y, s, 400, pinA, pinB);
  return y;
}

/** Grade-limit a height list: forward then backward clamp (each pass alone keeps every step within ±grade·ds). */
function limit(t, s, G, backwardFirst) {
  const n = t.length, y = Float64Array.from(t);
  const fwd = () => { for (let i = 1; i < n; i++) { const d = G * (s[i] - s[i - 1]); y[i] = Math.min(y[i - 1] + d, Math.max(y[i - 1] - d, y[i])); } };
  const bwd = () => { for (let i = n - 2; i >= 0; i--) { const d = G * (s[i + 1] - s[i]); y[i] = Math.min(y[i + 1] + d, Math.max(y[i + 1] - d, y[i])); } };
  if (backwardFirst) { bwd(); fwd(); } else { fwd(); bwd(); }
  return y;
}

/**
 * The track's heights along its samples and the kind of each stretch.
 *  - the ground (minus `underground` for a metro), lightly smoothed, then limited to `maxGrade` in both directions
 *    (the average of a forward-first and a backward-first pass, so a hill gets the same treatment on both sides);
 *  - over water the track is raised to surface + deck + waterClear, and the rise spreads out at the grade;
 *  - startY / endY pin the ends (joining an existing track), their reach limited by the grade;
 *  - levelStart / levelEnd (tiles, default 0): a run-out — that much of an open end stays on the ground (room for a
 *    platform) and the rest of the line makes up the height: a longer ramp, a higher bridge. Ignored at a pinned end,
 *    over water, and on a line too short to hold it;
 *  - kind per sample: ground above the track by more than `clear` = tunnel, below by more than `clear` or water = bridge,
 *    otherwise cut / fill / ground; spans shorter than `minSpan` are merged into their neighbours (no 2 m tunnels), and a
 *    bridge over water always runs on to dry land (`abut` tiles past the water) before it ends, and a tunnel's mouths
 *    move in to where the hill is `cover` above the track (a portal needs rock over it; the approach is a deep cutting).
 */
export function trackProfile(samples, {
  groundAt, waterAt = () => false, maxGrade = 0.03, clear = 0.25, deck = 0.1, waterClear = 0.12,
  startY, endY, underground = 0, minSpan = 1, abut = 0.3, smooth = 0.75, band = 0.03, cover = 0.45,
  levelStart = 0, levelEnd = 0,
} = {}) {
  const n = samples.length;
  const s = samples.map(p => p.s);
  const g = new Float32Array(n), wl = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = samples[i]; g[i] = groundAt(p.x, p.z); wl[i] = waterLevel(waterAt(p.x, p.z), g[i]); }
  const wet = i => !Number.isNaN(wl[i]);
  if (n < 2) return { y: Float32Array.from(g), ground: g, water: wl, kind: Array(n).fill('ground'), spans: n ? [{ kind: 'ground', s0: 0, s1: 0 }] : [], grade: 0, ok: true };

  // 1. target: the ground (or under it), light smoothing (prefix sums over ± smooth tiles)
  const t = new Float64Array(n);
  for (let i = 0; i < n; i++) t[i] = g[i] - underground;
  if (smooth > 0) {
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + t[i];
    const sm = new Float64Array(n);
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      while (s[lo] < s[i] - smooth) lo++;
      while (hi + 1 < n && s[hi + 1] <= s[i] + smooth) hi++;
      sm[i] = (pre[hi + 1] - pre[lo]) / (hi - lo + 1);
    }
    t.set(sm);
  }
  // 2. the grade-limited fit (pinned ends are held), then a strict clamp so the grade is never exceeded by rounding
  if (typeof startY === 'number') t[0] = startY;
  if (typeof endY === 'number') t[n - 1] = endY;
  const fit = fitGrade(t, s, maxGrade, { pinA: typeof startY === 'number', pinB: typeof endY === 'number' });
  const a = limit(fit, s, maxGrade, false), b = limit(fit, s, maxGrade, true);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = (a[i] + b[i]) / 2;
  // 2b. run-outs: an open end keeps to the ground for a platform's length; from there the line may only leave that
  //     height at the grade (the cone from the run-out's inner end)
  if (!underground) {
    const Ltot = s[n - 1];
    const hold = (len, rev) => {
      if (!(len > 0) || len * 2.5 > Ltot) return;
      const d = i => rev ? Ltot - s[i] : s[i], ix = j => rev ? n - 1 - j : j;
      let m = 0; while (m + 1 < n && d(ix(m + 1)) <= len) m++;
      for (let j = 0; j <= m; j++) if (wet(ix(j))) return;
      // the ground along the run-out, grade-limited from the open end inwards and back
      const gy = []; for (let j = 0; j <= m; j++) gy.push(t[ix(j)]);
      for (let j = 1; j <= m; j++) { const lim = maxGrade * Math.abs(d(ix(j)) - d(ix(j - 1))); gy[j] = Math.min(gy[j - 1] + lim, Math.max(gy[j - 1] - lim, gy[j])); }
      for (let j = 0; j <= m; j++) y[ix(j)] = gy[j];
      for (let j = m + 1; j < n; j++) { const lim = maxGrade * (d(ix(j)) - d(ix(m))); y[ix(j)] = Math.min(gy[m] + lim, Math.max(gy[m] - lim, y[ix(j)])); }
    };
    if (typeof startY !== 'number') hold(levelStart, false);
    if (typeof endY !== 'number') hold(levelEnd, true);
  }
  // 3. floors over water, spread at the grade (raise only: y = max(y, the cone under every floor))
  if (!underground) {
    for (let i = 0; i < n; i++) if (wet(i)) y[i] = Math.max(y[i], wl[i] + deck + waterClear);
    for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - maxGrade * (s[i] - s[i - 1]));
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - maxGrade * (s[i + 1] - s[i]));
  }
  // 3b. underground (metro): never closer than `cover` under the ground or a river bed, the dive spread at the grade
  if (underground) {
    const cover = Math.min(underground, clear + 0.1);
    for (let i = 0; i < n; i++) y[i] = Math.min(y[i], g[i] - cover);
    for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1] + maxGrade * (s[i] - s[i - 1]));
    for (let i = n - 2; i >= 0; i--) y[i] = Math.min(y[i], y[i + 1] + maxGrade * (s[i + 1] - s[i]));
  }
  // 4. pinned ends
  const L = s[n - 1];
  if (typeof startY === 'number') for (let i = 0; i < n; i++) y[i] = Math.min(startY + maxGrade * s[i], Math.max(startY - maxGrade * s[i], y[i]));
  if (typeof endY === 'number') for (let i = 0; i < n; i++) { const d = L - s[i]; y[i] = Math.min(endY + maxGrade * d, Math.max(endY - maxGrade * d, y[i])); }
  if (typeof startY === 'number') y[0] = startY;
  if (typeof endY === 'number') y[n - 1] = endY;

  // 5. kind per sample
  const kind = new Array(n);
  for (let i = 0; i < n; i++) {
    const d = g[i] - y[i];
    if (underground && d > clear) kind[i] = 'tunnel';
    else if (wet(i) && y[i] > wl[i]) kind[i] = 'bridge';
    else if (d > clear) kind[i] = 'tunnel';
    else if (d < -clear) kind[i] = 'bridge';
    else if (d > band) kind[i] = 'cut';
    else if (d < -band) kind[i] = 'fill';
    else kind[i] = 'ground';
  }
  // 6. tidy the spans
  const runs = () => {
    const out = [];
    for (let i = 0; i < n; i++) {
      if (out.length && out[out.length - 1].kind === kind[i]) out[out.length - 1].i1 = i;
      else out.push({ kind: kind[i], i0: i, i1: i });
    }
    return out;
  };
  const lenOf = r => (r.i1 < n - 1 ? (s[r.i1] + s[r.i1 + 1]) / 2 : s[n - 1]) - (r.i0 > 0 ? (s[r.i0 - 1] + s[r.i0]) / 2 : 0);
  const anyWet = r => { for (let i = r.i0; i <= r.i1; i++) if (wet(i)) return true; return false; };
  const paint = (r, k) => { for (let i = r.i0; i <= r.i1; i++) kind[i] = k; };
  // a. short tunnels become cuttings, short dry bridges embankments
  for (const r of runs()) {
    if (lenOf(r) >= minSpan) continue;
    if (r.kind === 'tunnel' && r.i0 > 0 && r.i1 < n - 1) paint(r, 'cut');
    if (r.kind === 'bridge' && !anyWet(r) && r.i0 > 0 && r.i1 < n - 1) paint(r, 'fill');
  }
  // b. a short break between two bridges (or two tunnels) joins them
  for (let pass = 0; pass < 2; pass++) {
    const rs = runs();
    for (let j = 1; j < rs.length - 1; j++) {
      const pr = rs[j - 1], nx = rs[j + 1], r = rs[j];
      if (pr.kind === nx.kind && (pr.kind === 'bridge' || pr.kind === 'tunnel') && r.kind !== pr.kind && lenOf(r) < minSpan) paint(r, pr.kind);
    }
  }
  // c. bridges over water run on to dry land, `abut` tiles past the last wet sample
  for (const r of runs()) {
    if (r.kind !== 'bridge' || !anyWet(r)) continue;
    let firstWet = r.i0, lastWet = r.i1;
    while (!wet(firstWet)) firstWet++;
    while (!wet(lastWet)) lastWet--;
    for (let i = r.i1 + 1; i < n && (wet(i) || s[i] - s[lastWet] < abut); i++) { if (wet(i)) lastWet = i; kind[i] = 'bridge'; }
    for (let i = r.i0 - 1; i >= 0 && (wet(i) || s[firstWet] - s[i] < abut); i--) { if (wet(i)) firstWet = i; kind[i] = 'bridge'; }
  }
  // d. a tunnel's mouths sit where the hill covers them by `cover` (a portal needs rock over it): the approach is a deep
  //    cutting until then; a hill that never gives that much cover is a cutting all the way
  for (const r of runs()) {
    if (r.kind !== 'tunnel') continue;
    let a = r.i0, b = r.i1;
    if (r.i0 > 0) while (a <= b && g[a] - y[a] < cover) kind[a++] = 'cut';
    if (r.i1 < n - 1) while (b >= a && g[b] - y[b] < cover) kind[b--] = 'cut';
  }
  for (const r of runs()) if (r.kind === 'tunnel' && r.i0 > 0 && r.i1 < n - 1 && lenOf(r) < minSpan) paint(r, 'cut');
  // spans with boundaries half way between samples
  const spans = runs().map(r => ({ kind: r.kind, s0: r.i0 > 0 ? (s[r.i0 - 1] + s[r.i0]) / 2 : 0, s1: r.i1 < n - 1 ? (s[r.i1] + s[r.i1 + 1]) / 2 : L, i0: r.i0, i1: r.i1 }));

  let grade = 0, why;
  for (let i = 1; i < n; i++) { const ds = s[i] - s[i - 1]; if (ds > 1e-9) grade = Math.max(grade, Math.abs(y[i] - y[i - 1]) / ds); }
  if (grade > maxGrade * 1.001) why = 'Too steep: the ends are ' + Math.round(grade * 1000) / 10 + '% apart in height (limit ' + Math.round(maxGrade * 1000) / 10 + '%)';
  for (let i = 0; i < n && !why; i++) if (!underground && wet(i) && y[i] < wl[i] + deck - 1e-6) why = 'The track would run into the water';
  return { y: Float32Array.from(y), ground: g, water: wl, kind, spans, grade, ok: !why, ...(why ? { why } : {}) };
}

/** Lengths of each kind (ground counts cuttings and embankments too). */
export function spanLengths(profile) {
  const out = { ground: 0, bridge: 0, tunnel: 0, cut: 0, fill: 0, surface: 0 };
  for (const sp of profile.spans) out[sp.kind] += sp.s1 - sp.s0;
  out.surface = out.ground + out.cut + out.fill;
  return out;
}

/**
 * The price of a profile. rates: per tile of each kind ({ track, bridge, tunnel }, optional cut / fill; a kinds.json
 * `cost` object fits). Cuttings and embankments cost `cut` / `fill` when given, else `track`.
 */
export function trackCost(profile, rates = {}) {
  const l = spanLengths(profile), base = rates.track ?? rates.ground ?? 0;
  const track = l.ground * base + l.cut * (rates.cut ?? base) + l.fill * (rates.fill ?? base);
  const bridge = l.bridge * (rates.bridge ?? base), tunnel = l.tunnel * (rates.tunnel ?? base);
  return { track, bridge, tunnel, total: track + bridge + tunnel, lengths: { ground: l.surface, bridge: l.bridge, tunnel: l.tunnel } };
}

const RANK = { ground: 5, fill: 4, cut: 3, bridge: 2, tunnel: 1 };
/**
 * The tiles a track's corridor covers (every tile whose square comes within halfWidth of the centre line), each with
 * the span kind that matters most there: a surface kind (ground > fill > cut) beats bridge beats tunnel — so a tile
 * marked 'tunnel' has nothing on the surface, a tile marked 'bridge' only a deck overhead.
 */
export function rasterizeTrack(samples, halfWidth = 0.6, kinds = null) {
  const map = new Map();
  const add = (x, z, k) => {
    for (let tz = Math.floor(z - halfWidth); tz <= Math.floor(z + halfWidth); tz++) {
      for (let tx = Math.floor(x - halfWidth); tx <= Math.floor(x + halfWidth); tx++) {
        const dx = Math.max(tx - x, 0, x - (tx + 1)), dz = Math.max(tz - z, 0, z - (tz + 1));
        if (dx * dx + dz * dz > halfWidth * halfWidth) continue;
        const key = tx + ',' + tz, old = map.get(key);
        if (!old || RANK[k] > RANK[old.k]) map.set(key, { tx, tz, k });
      }
    }
  };
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], ka = kinds ? kinds[i] : 'ground';
    add(a.x, a.z, ka);
    if (i + 1 < samples.length) {
      const b = samples[i + 1], kb = kinds ? kinds[i + 1] : 'ground';
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let j = 1; j < steps; j++) { const f = j / steps; add(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, f < 0.5 ? ka : kb); }
    }
  }
  const list = [...map.values()].sort((p, q) => p.tz - q.tz || p.tx - q.tx);
  return { tiles: list.map(p => [p.tx, p.tz]), kinds: list.map(p => p.k) };
}

/**
 * Ground pressed to the tracks: the track bed is flat for `halfWidth` either side, then the ground may differ from the
 * bed by at most `slope` per tile of distance — embankments under fills, cuttings through rises, both blending back
 * into the land. Bridges and tunnels leave the ground alone (and no shaping reaches past a portal or a bridge end, so a
 * hill stays whole over its tunnel). tracks: [{ samples, ys, kinds }].
 * → heightAt(x, z, h) the ground's new height given its old one; touches(x0, z0, x1, z1) whether a box is affected.
 */
export function shapeGround(tracks, { halfWidth = 0.42, slope = 0.55, bed = 0.04, cell = 1 } = {}) {
  const pts = [];   // [x, z, y, hx, hz, lo, hi]   lo / hi: along-track limits (portal / bridge-end planes, as s)
  for (const t of tracks) {
    const n = t.samples.length;
    // surface runs and their limits
    let i = 0;
    while (i < n) {
      if (!SURFACE.has(t.kinds[i])) { i++; continue; }
      let j = i;
      while (j + 1 < n && SURFACE.has(t.kinds[j + 1])) j++;
      const lo = i > 0 ? (t.samples[i - 1].s + t.samples[i].s) / 2 : -Infinity;
      const hi = j < n - 1 ? (t.samples[j].s + t.samples[j + 1].s) / 2 : Infinity;
      for (let k = i; k <= j; k++) {
        const p = t.samples[k];
        pts.push({ x: p.x, z: p.z, y: t.ys[k] - bed, hx: Math.cos(p.heading), hz: Math.sin(p.heading), s: p.s, lo, hi });
      }
      i = j + 1;
    }
  }
  const reach = halfWidth + 0.6 / slope;
  const grid = new Map();
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of pts) {
    const key = Math.floor(p.x / cell) + ',' + Math.floor(p.z / cell);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(p);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const R = Math.ceil(reach / cell);
  function heightAt(x, z, h) {
    if (!pts.length || x < minX - reach || x > maxX + reach || z < minZ - reach || z > maxZ + reach) return h;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let best = null, bd = Infinity;
    const near = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const list = grid.get((cx + dx) + ',' + (cz + dz));
      if (!list) continue;
      for (const p of list) {
        const ox = x - p.x, oz = z - p.z, d = Math.hypot(ox, oz);
        if (d > reach) continue;
        const along = p.s + ox * p.hx + oz * p.hz;
        if (along < p.lo || along > p.hi) continue;
        near.push([p, d]);
        if (d < bd) { bd = d; best = p; }
      }
    }
    if (!best) return h;
    // the nearest bed point decides; other tracks nearby only clamp further where their cone is tighter
    let out = h;
    near.sort((a, b) => b[1] - a[1]);
    for (const [p, d] of near) { const w = Math.max(0, d - halfWidth) * slope; out = Math.min(p.y + w, Math.max(p.y - w, out)); }
    return out;
  }
  const touches = (x0, z0, x1, z1) => pts.length > 0 && x1 >= minX - reach && x0 <= maxX + reach && z1 >= minZ - reach && z0 <= maxZ + reach;
  return { heightAt, touches, reach };
}
