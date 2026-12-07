// Tabard far LOD (P2, 2026-12-05): the plain parts — tiers, options, the far mesh's vertex clustering — no three.js
// (tests/lod.test.js). js/lod.js is the rest.
export const LOD_TIERS = { low: { far: 25 }, medium: { far: 30 }, high: { far: 35 } };
export function lodOptions(o) {
  if (!o) return null;
  const base = typeof o === 'string' ? LOD_TIERS[o] : o;
  if (!base) return null;
  return { far: 30, band: 3, fade: 0.3, minProp: 0.05, cell: 0.025, ...base };
}

/**
 * Fewer triangles for a figure ~50-150 px tall: points of the same part closer than `cell` (m, a grid in bind space) and
 * on the same patch of the atlas (32 px buckets, so a seam between two painted islands stays a seam) become one point (the
 * first one's weights, picture place and colour; the mean position); triangles that collapse are dropped, and so are
 * duplicates. Vertex clustering: fast (a few ms a body), never moves a point more than one cell.
 */
export function simplify(P, cell) {
  const n = P.pos.length / 3, map = new Int32Array(n), key = new Map(), sum = [];
  let m = 0;
  for (let i = 0; i < n; i++) {
    // one number: 10 bits a grid axis (±12 m at 2.5 cm), 7 bits the part, 8 bits the atlas bucket (< 2^53)
    const gx = (Math.floor(P.pos[i * 3] / cell) + 512) & 1023, gy = (Math.floor(P.pos[i * 3 + 1] / cell) + 512) & 1023, gz = (Math.floor(P.pos[i * 3 + 2] / cell) + 512) & 1023;
    const bu = Math.min(15, Math.floor(P.uv[i * 2] * 16)), bv = Math.min(15, Math.floor(P.uv[i * 2 + 1] * 16));
    const k = ((gx * 1024 + gy) * 1024 + gz) * 32768 + (P.part[i] & 127) * 256 + bu * 16 + bv;
    let j = key.get(k);
    if (j === undefined) { j = m++; key.set(k, j); sum.push([i, 0, 0, 0, 0, 0]); }
    const s = sum[j]; s[1] += P.pos[i * 3]; s[2] += P.pos[i * 3 + 1]; s[3] += P.pos[i * 3 + 2]; s[4]++; if (P.sway) s[5] += P.sway[i];
    map[i] = j;
  }
  if (m > n * 0.9) return;                                      // nothing to gain
  const Q = { pos: new Array(m * 3), nor: new Array(m * 3), uv: new Array(m * 2), col: new Array(m * 3), si: new Array(m * 4), sw: new Array(m * 4), idx: [], part: new Array(m) };
  if (P.sway) Q.sway = new Array(m);                            // P3b: the sway weight follows the merged point (mean)
  for (let j = 0; j < m; j++) {
    const [i, x, y, z, c, w] = sum[j];
    Q.pos[j * 3] = x / c; Q.pos[j * 3 + 1] = y / c; Q.pos[j * 3 + 2] = z / c;
    if (Q.sway) Q.sway[j] = w / c;
    for (let q = 0; q < 3; q++) { Q.nor[j * 3 + q] = P.nor[i * 3 + q]; Q.col[j * 3 + q] = P.col[i * 3 + q]; }
    for (let q = 0; q < 4; q++) { Q.si[j * 4 + q] = P.si[i * 4 + q]; Q.sw[j * 4 + q] = P.sw[i * 4 + q]; }
    Q.uv[j * 2] = P.uv[i * 2]; Q.uv[j * 2 + 1] = P.uv[i * 2 + 1]; Q.part[j] = P.part[i];
  }
  const seen = new Set();
  for (let t = 0; t < P.idx.length; t += 3) {
    const a = map[P.idx[t]], b = map[P.idx[t + 1]], c = map[P.idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
    const k = (lo * 131072 + mid) * 131072 + hi;                // < 2^51 with fewer than 131072 points
    if (seen.has(k)) continue; seen.add(k);
    Q.idx.push(a, b, c);
  }
  Object.assign(P, Q);
}

// ---------------------------------------------------------------------------------------------------- far sway (P3b)
// The far mesh is one still copy of the body, so a cape or long hair froze in shape past the switch distance. Each far
// vertex now carries a sway weight (0 on the body, rising down a cape / long hair: swayWeight, hairSwayWeight) and the far
// material's vertex shader pushes weighted points by an offset the CPU works out once a frame per person (createSway):
// cape and hair trail behind the body's speed on a spring (they swing on past when the person stops or turns), lift a
// little, and flutter sideways faster the faster they go. No extra draw; one float attribute and a few shader lines.

/** Sway weight of a point `drop` m below the top of a hanging piece `len` m long (0 at the top, 1 at the hem). */
export function swayWeight(drop, len) {
  if (!(len > 0.02)) return 0;
  const t = Math.min(1, Math.max(0, drop / len));
  return t * t * (3 - 2 * t) * 0.35 + t * 0.65;                  // eased at the top: the seam at the shoulders stays put
}
/** Hair: points from 4 cm under the Head bone sway in proportion to how far down they hang (the same swing angle for
 *  a shoulder-length cut and a long braid: a tip 17 cm down trails ~0.1 m at a run, 50 cm down ~0.33 m). A crop above
 *  the jaw never moves. */
export function hairSwayWeight(drop) {
  return 0.85 * Math.min(1, Math.max(0, (drop - 0.04) / 0.45));
}
export const SWAY = {
  trail: 0.09,       // m of trail at the hem per m/s of speed
  max: 0.38,         // the most a hem trails (m)
  lift: 0.35,        // share of the trail that lifts the hem
  stiff: 38,         // spring pull toward where the speed puts the hem (1/s²)
  damp: 7.5,         // spring damping (1/s): a short swing on past when stopping
  flutter: 0.012,    // m of sideways flutter standing still …
  flutterRun: 0.014, // … plus this much per m/s (capped at 6 m/s)
  hz: 1.1,           // flutter beats a second standing …
  hzRun: 0.32,       // … plus this many per m/s
  backOnly: 0.85,    // walking backwards: this share of the forward trail is dropped (no cape through the legs)
};
/**
 * One person's sway. step(dt, x, z, fx, fz) with the body's world position and facing (unit, xz) → the state:
 * off = [x, y, z] world offset of a full-weight point, amp = sideways flutter (m), side = [x, z] unit sideways,
 * phase (radians), speed (m/s). A jump (teleport: > 4 m in a frame), a gap over 0.5 s or reset() restarts it with no swing.
 */
export function createSway(o = SWAY) {
  const st = { off: [0, 0, 0], amp: 0, side: [1, 0], phase: 0, speed: 0 };
  let px = null, pz = null, vx = 0, vz = 0, ox = 0, oz = 0, uvx = 0, uvz = 0;
  st.reset = () => { px = null; };
  st.step = (dt, x, z, fx, fz) => {
    if (!(dt > 0)) return st;
    if (px == null || dt > 0.5 || Math.hypot(x - px, z - pz) > 4) { px = x; pz = z; vx = vz = ox = oz = uvx = uvz = 0; st.off = [0, 0, 0]; st.speed = 0; return st; }
    // the speed, smoothed a little (a walk's footfalls never jerk the cape)
    const k = Math.min(1, dt * 10); vx += ((x - px) / dt - vx) * k; vz += ((z - pz) / dt - vz) * k; px = x; pz = z;
    let tx = -vx * o.trail, tz = -vz * o.trail;
    const fw = tx * fx + tz * fz; if (fw > 0) { tx -= fx * fw * o.backOnly; tz -= fz * fw * o.backOnly; }
    const L = Math.hypot(tx, tz); if (L > o.max) { tx *= o.max / L; tz *= o.max / L; }
    // a damped spring toward that trail, in steps of at most 1/60 s (steady at 20 frames a second too)
    const h = Math.min(dt, 0.1), n = Math.ceil(h / (1 / 60)), s = h / n;
    for (let i = 0; i < n; i++) {
      uvx += ((tx - ox) * o.stiff - uvx * o.damp) * s; uvz += ((tz - oz) * o.stiff - uvz * o.damp) * s;
      ox += uvx * s; oz += uvz * s;
    }
    const sp = Math.hypot(vx, vz);
    st.speed = sp;
    st.off = [ox, Math.hypot(ox, oz) * o.lift, oz];
    st.amp = o.flutter + o.flutterRun * Math.min(6, sp);
    st.side = [fz, -fx];
    st.phase = (st.phase + dt * 2 * Math.PI * (o.hz + o.hzRun * Math.min(6, sp))) % (2 * Math.PI * 64);
    return st;
  };
  return st;
}
