// Fauna Kit — the large animals no model covers, built in code (pure: plain arrays + a bone list; tools overhaul T6,
// 2026-12-16). The fal.ai set (Round 3) drew every other large animal; the seal (no legs to walk on) and the monkey
// (long arms, a long tail, a flat face) were left "needs a paid model" as risky for the four-leg rig. Here they are,
// the free way, built like js/camel.js: smooth lofted bodies, painted in colour regions over the kit's brush picture,
// the light baked in, skinned to our free four-leg rig's bone names (quad_rig) so every tool that reads that rig works.
//   seal   — harbour seal, 1.6 m: one seamless body from the hind end to the nose, fore flippers with claws, the two hind
//            flippers (on the hind "leg" bones), big wet eyes, whisker pads and whiskers, spotted coat. It does not walk
//            on the gait: js/wild-motion.js humps it along (the body's wave), rests it, lifts head and tail (banana).
//   monkey — a long-tailed monkey, 0.42 m at the shoulder: a flat face with a muzzle, forward eyes under a brow,
//            round ears, hands and feet with fingers and toes, the tail held in a question mark; walks on the gait with
//            primate knees (elbows back, knees forward: `poles`).
// Faces +Z, left = +X, feet / belly on y = 0, metres.
//
//   import { buildWild, WILD } from '<playground>/faunakit/js/wild.js';
//   const w = buildWild('seal', { look: 'harbour', seed: 1, quality: 'high' })
//   → { arrays, bones, colors: { a, b, c }, triangles, hip, h, kind, look, label }   (three.js: loadAnimal('seal_code'))
import { MeshData, loft, oval, bez, sstep, mix3 } from './geo.js';
import { makeRng, hex, jitter, clamp } from './rng.js';

/** Per kind: label, real sizes, looks (a = main coat, b = light / belly, c = marks / face skin, d = hands, nose…). */
export const WILD = {
  seal: {
    label: 'Harbour seal', real: 'about 1.6 m nose to hind flippers, 0.45 m high lying down', h: 0.45, hip: 0.22,
    looks: {
      harbour: { label: 'Spotted grey', a: '#8d908c', b: '#cfcabd', c: '#3b3d3c', d: '#2b2a28' },
      dark: { label: 'Dark grey', a: '#5d5955', b: '#9a9286', c: '#2c2a28', d: '#211f1d', rings: true },
      pup: { label: 'White pup', a: '#ece6d8', b: '#f5f0e5', c: '#cfc6b4', d: '#3a3632', pup: true },
    },
  },
  monkey: {
    label: 'Monkey', real: 'about 0.42 m at the shoulder, 0.45 m body and a 0.6 m tail', h: 0.42, hip: 0.44,
    looks: {
      brown: { label: 'Brown', a: '#8a6a48', b: '#c3a57e', c: '#d49a86', d: '#4b3a30' },
      golden: { label: 'Golden', a: '#c48a2c', b: '#efcb72', c: '#4a3428', d: '#3a2a22', ring: true },
      pied: { label: 'Black and white', a: '#242120', b: '#eeece6', c: '#4a4442', d: '#2a2624', ring: true, mantle: true, tipTail: true },
    },
  },
};

// ------------------------------------------------------------------------------------------------ shared helpers
/** A smooth curve through rows [t, v0, v1, …] (Catmull-Rom between the rows) → t ↦ [v0, v1, …]. */
function profile(rows) {
  const n = rows.length;
  return t => {
    let i = 0; while (i < n - 2 && t > rows[i + 1][0]) i++;
    const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n - 1, i + 2)];
    const u = clamp((t - b[0]) / Math.max(1e-9, c[0] - b[0]), 0, 1), u2 = u * u, u3 = u2 * u;
    const out = [];
    for (let k = 1; k < b.length; k++) out.push(0.5 * (2 * b[k] + (-a[k] + c[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u3));
    return out;
  };
}
/** A path through points (Catmull-Rom), t 0..1. */
function through(pts) {
  const n = pts.length - 1;
  return t => {
    const f = Math.min(n - 1e-6, Math.max(0, t) * n), i = Math.floor(f), u = f - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    return [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
  };
}
const fract = x => x - Math.floor(x);
const h3 = (x, y, z, s) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453);
/** Soft round spots on a body (0 off, 1 on a spot): one jittered spot per cell of `size` metres, some cells empty. */
function spots(p, size, seed, fill = 0.6, rad = 0.38) {
  const q = [p[0] / size, p[1] / size, p[2] / size], c = q.map(Math.floor);
  let best = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const X = c[0] + dx, Y = c[1] + dy, Z = c[2] + dz;
    if (h3(X, Y, Z, seed) > fill) continue;
    const o = [X + h3(X, Y, Z, seed + 1), Y + h3(X, Y, Z, seed + 2), Z + h3(X, Y, Z, seed + 3)];
    const r = rad * (0.55 + 0.6 * h3(X, Y, Z, seed + 4));
    const d = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
    best = Math.max(best, sstep(r, r * 0.6, d));
  }
  return best;
}
/** Linear weights between bones placed along z: [[boneIndex, z]…] sorted by z. */
function alongZ(list) {
  return z => {
    if (z <= list[0][1]) return [[list[0][0], 1]];
    for (let i = 0; i < list.length - 1; i++) { const [b0, z0] = list[i], [b1, z1] = list[i + 1]; if (z <= z1) { const u = (z - z0) / (z1 - z0); return [[b0, 1 - u], [b1, u]]; } }
    return [[list[list.length - 1][0], 1]];
  };
}
/** An eye: a dark ball with an iris, a pupil and a glint, all painted (one closed shell, nothing stacked on it). */
function eye(md, c, r, look, { iris = '#3a2414', ball = '#141110', skin, pupil = 0.45, irisR = 0.8, glintAt = [0.35, 0.6, 0.72] } = {}) {
  const I = hex(iris), B = hex(ball), P = hex('#070606'), W = hex('#f4f2ec');
  const g = norm(glintAt), L = norm(look);
  md.with({ skin: () => skin, paint: ({ p }) => {
    if (!p) return { paint: [0, 0, 0, 1], col: B };
    const d = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
    const front = d[0] * L[0] + d[1] * L[1] + d[2] * L[2], gl = d[0] * g[0] + d[1] * g[1] + d[2] * g[2];
    const col = gl > 0.975 ? W : front > Math.cos(pupil * irisR) ? P : front > Math.cos(irisR) ? I : B;
    return { paint: [0, 0, 0, 1], col };
  } }, () => loft(md, {
    rings: 12, segs: 16, up: Math.abs(L[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    path: t => [c[0] - L[0] * r + 2 * r * L[0] * t, c[1] - L[1] * r + 2 * r * L[1] * t, c[2] - L[2] * r + 2 * r * L[2] * t],
    radius: t => { const k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)); return [r * k, r * k]; },
  }));
}
/** A Catmull-Rom path through points, walked at an even speed (rings evenly spaced however uneven the points are);
 *  .at = the fraction along it where each point is. */
function byLength(pts) {
  const raw = through(pts), N = 240, cum = [0], P = [raw(0)];
  for (let i = 1; i <= N; i++) { const p = raw(i / N), q = P[i - 1]; P.push(p); cum.push(cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
  const L = cum[N];
  const path = t => { const d = clamp(t, 0, 1) * L; let i = 1; while (i < N && cum[i] < d) i++; const u = (d - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]); return [0, 1, 2].map(k => P[i - 1][k] + (P[i][k] - P[i - 1][k]) * u); };
  const n = pts.length - 1, at = pts.map((_, j) => cum[Math.round(j / n * N)] / L);
  return { path, at, length: L };
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
/** Drop the triangles a closed-up end leaves with no area (a loft whose last ring shrinks to a point). */
function dropCollapsed(md) {
  const P = md.pos, I = md.idx, keep = [];
  const same = (a, b) => Math.abs(P[a * 3] - P[b * 3]) < 1e-7 && Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) < 1e-7 && Math.abs(P[a * 3 + 2] - P[b * 3 + 2]) < 1e-7;
  for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (same(a, b) || same(b, c) || same(a, c)) continue; keep.push(a, b, c); }
  md.idx = keep;
}
/** A limb: a tube through its joints (top hidden in the body), skinned top → joint 1 → joint 2 → foot. */
function limb(md, { pts, rad, bones: [b0, b1, b2, b3], rings, segs, paint }) {
  const { path, at: fr } = byLength(pts), tKnee = fr[2], tAnkle = fr[3];
  md.with({
    skin: (p, { t = 0 }) => { const w2 = sstep(tKnee - 0.08, tKnee + 0.06, t), w3 = sstep(tAnkle - 0.05, tAnkle + 0.05, t), w0 = sstep(0.24, 0.06, t); return [[b0, w0], [b1, (1 - w2) * (1 - w0)], [b2, w2 * (1 - w3)], [b3, w3]]; },
    paint,
  }, () => loft(md, { rings, segs, path, capStart: false, capEnd: false, radius: (t, a) => rad(t, a, fr) }));
}

// ------------------------------------------------------------------------------------------------ the seal
const SEAL_BONES = [
  ['root', null, [0, 0, 0]],
  ['hips', 'root', [0, 0.17, -0.42]],
  ['spine_1', 'hips', [0, 0.2, -0.16]],
  ['spine_2', 'spine_1', [0, 0.215, 0.1]],
  ['spine_3', 'spine_2', [0, 0.22, 0.32]],
  ['neck', 'spine_3', [0, 0.25, 0.47]],
  ['head', 'neck', [0, 0.29, 0.57]],
  ['tail_1', 'hips', [0, 0.13, -0.6]], ['tail_2', 'tail_1', [0, 0.11, -0.68]], ['tail_3', 'tail_2', [0, 0.1, -0.74]], ['tail_4', 'tail_3', [0, 0.1, -0.8]],
  // fore flippers on the fore leg chain (shoulder, wrist, tip); hind flippers on the hind leg chain
  ['leg_fl_1', 'spine_3', [0.13, 0.15, 0.3]], ['leg_fl_2', 'leg_fl_1', [0.2, 0.06, 0.36]], ['leg_fl_3', 'leg_fl_2', [0.25, 0.02, 0.43]],
  ['leg_fr_1', 'spine_3', [-0.13, 0.15, 0.3]], ['leg_fr_2', 'leg_fr_1', [-0.2, 0.06, 0.36]], ['leg_fr_3', 'leg_fr_2', [-0.25, 0.02, 0.43]],
  ['leg_bl_1', 'hips', [0.04, 0.11, -0.66]], ['leg_bl_2', 'leg_bl_1', [0.06, 0.1, -0.8]], ['leg_bl_3', 'leg_bl_2', [0.09, 0.1, -0.95]],
  ['leg_br_1', 'hips', [-0.04, 0.11, -0.66]], ['leg_br_2', 'leg_br_1', [-0.06, 0.1, -0.8]], ['leg_br_3', 'leg_br_2', [-0.09, 0.1, -0.95]],
];

function buildSeal({ quality = 'high', look = 'harbour', seed = 1 } = {}) {
  const Q = { high: 1, medium: 0.7, low: 0.45 }[quality] || 1, R = n => Math.max(5, Math.round(n * Q));
  const rng = makeRng(seed), K = WILD.seal, LK = K.looks[look] || K.looks.harbour;
  const colors = { a: jitter(hex(LK.a), rng, 0.05), b: hex(LK.b), c: hex(LK.c) };
  const DARK = hex(LK.d), CLAW = hex('#2a2420'), WHISK = hex(LK.pup ? '#d8d2c6' : '#d9d5cc'), NOSE = hex(LK.pup ? '#4a4440' : '#1f1d1c');
  const BI = Object.fromEntries(SEAL_BONES.map((b, i) => [b[0], i]));
  const md = new MeshData();
  // the body: one tube from the hind end (t 0) to the nose (t 1). Rows: t, half-width, half-height, centre y.
  const Z0 = -0.72, LEN = 1.5, zAt = t => Z0 + LEN * t;
  const P = profile([
    [0.0, 0.06, 0.055, 0.115], [0.08, 0.115, 0.1, 0.13], [0.22, 0.2, 0.175, 0.178], [0.42, 0.25, 0.212, 0.212],
    [0.58, 0.232, 0.2, 0.214], [0.7, 0.18, 0.162, 0.226], [0.775, 0.142, 0.13, 0.25], [0.83, 0.13, 0.122, 0.28],
    [0.885, 0.126, 0.118, 0.296], [0.93, 0.1, 0.088, 0.286], [0.965, 0.088, 0.074, 0.278], [1.0, 0.07, 0.06, 0.274],
  ]);
  const shape = t => {
    const [w, h, y] = P(t);
    const tip = t > 0.955 ? Math.max(0.42, Math.sqrt(Math.max(0, 1 - ((t - 0.955) / 0.045) ** 2))) : 1;   // ends on a flat nose pad   // a round nose
    return [w * tip, h * tip, y];
  };
  const bodyPt = (t, a) => { const [w, h, y] = shape(t); const sa = Math.sin(a), ca = Math.cos(a); return [ca * w * pad(t, sa), y + sa * h * (sa < 0 ? 0.93 : 1), zAt(t)]; };
  // whisker pads: the muzzle's lower sides swell a little
  const pad = (t, sa) => 1 + 0.16 * sstep(0.925, 0.95, t) * sstep(0.995, 0.97, t) * sstep(0.45, -0.1, sa);
  const skinBody = alongZ([[BI.tail_1, -0.62], [BI.hips, -0.42], [BI.spine_1, -0.16], [BI.spine_2, 0.1], [BI.spine_3, 0.32], [BI.neck, 0.47], [BI.head, 0.6]]);
  const coat = (p, t, sa, ca) => {
    if (t > 0.955 && sa < -0.15 && sa > -0.55 && Math.abs(ca) < 0.55) return { paint: [0, 0, 0, 1], col: DARK };      // mouth line
    if (t > 0.992 && p) { const r = Math.hypot(p[0], p[1] - shape(1)[2]); if (r < 0.02 && Math.abs(Math.abs(p[0]) - 0.009) < 0.0055 && p[1] - shape(1)[2] > -0.004) return { paint: [0, 0, 0, 1], col: NOSE }; return { paint: mix3(0.3, 0.55) }; }   // the nose pad, two nostril slits
    const belly = sstep(-0.05, -0.65, sa);
    const face = sstep(0.9, 0.96, t) * 0.5;                      // the muzzle a little lighter
    if (LK.pup) return { paint: mix3(Math.max(belly * 0.6, face), sstep(0.93, 0.97, t) * 0.5) };
    let sp = spots(p, LK.rings ? 0.09 : 0.075, seed * 7 + 3, LK.rings ? 0.45 : 0.62, LK.rings ? 0.42 : 0.34);
    if (LK.rings) sp = sp * (1 - spots(p, 0.09, seed * 7 + 3, 0.45, 0.24));   // pale rings: the spot's middle open
    sp *= (1 - belly * 0.6) * sstep(0.97, 0.9, t);
    const whiskerDots = t > 0.935 && t < 0.975 && sa < 0.35 && sa > -0.2 && Math.abs(ca) > 0.6 ? (Math.sin(t * 900) * Math.sin(sa * 40) > 0.55 ? 1 : 0) : 0;
    return { paint: mix3(Math.max(belly * 0.9, face), Math.max(sp * 0.92, whiskerDots * 0.8)) };
  };
  // rings closer together toward the head (the face needs them, the plain back does not): t = T(u)
  const T = u => u + 0.21 * Math.sin(Math.PI * u) * (1 - 0.35 * u);
  md.with({ skin: p => skinBody(p[2]), paint: ({ p, t = 0, sa = 0, ca = 0 }) => coat(p || [0, 0, 0], T(t), sa, ca) }, () => loft(md, {
    rings: R(50), segs: R(30), uScale: 4, vScale: 6, path: u => { const [, , y] = shape(T(u)); return [0, y, zAt(T(u))]; },
    radius: (u, a) => { const t = T(u), [w, h] = shape(t), sa = Math.sin(a); return [w * pad(t, sa), h * (sa < 0 ? 0.93 : 1)]; },
  }));
  // eyes: big, dark and wet, on the upper sides of the head looking forward and out
  for (const s of [1, -1]) {
    const t = 0.905, q = bodyPt(t, s > 0 ? 0.24 : Math.PI - 0.24);
    const n = norm([q[0], (q[1] - shape(t)[2]) * 0.8, 0.5]);
    const r = 0.023, c = [q[0] - n[0] * r * 0.35, q[1] - n[1] * r * 0.35, q[2] - n[2] * r * 0.35];
    eye(md, c, r, [s * 0.55, 0.12, 0.83], { skin: [[BI.head, 1]], iris: '#2a1a10', ball: '#0e0c0b', pupil: 0.62, irisR: 0.75, glintAt: [s * 0.2, 0.75, 0.62] });
    // the ear: a small dark hole behind the eye (a shallow dark dimple, painted)
    const e = bodyPt(0.845, s > 0 ? 0.55 : Math.PI - 0.55);
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: DARK }) }, () => oval(md, [e[0] * 0.93, e[1] - 0.002, e[2]], [0.007, 0.007, 0.006], { rings: 6, segs: 8 }));
    // whiskers: a few pale bristles from each pad, out and a little back and down
    for (let i = 0; i < 4; i++) {
      const tt = 0.94 + i * 0.008, o = bodyPt(tt, s > 0 ? 0.05 - i * 0.07 : Math.PI - 0.05 + i * 0.07);
      const dir = norm([s * 1, -0.18 - i * 0.06, -0.25 + i * 0.12]), len = 0.085 - i * 0.008;
      const root = [o[0] - dir[0] * 0.006, o[1] - dir[1] * 0.006, o[2] - dir[2] * 0.006];
      md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: WHISK }) }, () => loft(md, {
        rings: 6, segs: 4, capStart: true, capEnd: true,
        path: t => [root[0] + dir[0] * len * t, root[1] + dir[1] * len * t - 0.012 * t * t, root[2] + dir[2] * len * t],
        radius: t => { const r = 0.0016 * (1 - 0.6 * t); return [r, r]; },
      }));
    }
  }
  // fore flippers: flat paddles from the chest sides, resting on the ground beside it, five dark claws
  for (const s of [1, -1]) {
    const key = s > 0 ? 'fl' : 'fr', B1 = BI[`leg_${key}_1`], B2 = BI[`leg_${key}_2`], B3 = BI[`leg_${key}_3`];
    const pts = [[s * 0.09, 0.14, 0.24], [s * 0.14, 0.085, 0.27], [s * 0.18, 0.048, 0.31], [s * 0.2, 0.034, 0.355], [s * 0.205, 0.032, 0.38]];
    const path = through(pts);
    md.with({
      skin: (p, { t = 0 }) => { const w2 = sstep(0.3, 0.5, t), w3 = sstep(0.65, 0.85, t), w0 = sstep(0.18, 0.02, t); return [[BI.spine_3, w0], [B1, (1 - w2) * (1 - w0)], [B2, w2 * (1 - w3)], [B3, w3]]; },
      paint: ({ t = 0, sa = 0 }) => ({ paint: mix3(sa < 0 ? 0.5 : 0.15, t > 0.35 && !LK.pup ? 0.35 * sstep(0.35, 0.7, t) : 0) }),
    }, () => loft(md, {
      rings: R(14), segs: R(12), path, up: [s * 0.35, 1, 0],
      radius: t => { const w = 0.036 + 0.036 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) ** 0.6, th = 0.03 - 0.016 * t; return [t > 0.93 ? w * Math.sqrt(Math.max(0.05, 1 - ((t - 0.93) / 0.07) ** 2)) : w, th]; },
    }));
    // claws at the tip, fanned across the flipper's width
    const tip = path(0.9), tan = norm([pts[4][0] - pts[2][0], pts[4][1] - pts[2][1], pts[4][2] - pts[2][2]]);
    const side = norm([tan[2] * 1, 0, -tan[0] * 1]);
    for (let i = 0; i < 5; i++) {
      const u = (i - 2) / 2, base = [tip[0] + side[0] * u * 0.036, tip[1] + 0.003, tip[2] + side[2] * u * 0.036 - Math.abs(u) * 0.01];
      md.with({ skin: () => [[B3, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: CLAW }) }, () => loft(md, {
        rings: 5, segs: 6, capStart: false, path: t => [base[0] + tan[0] * (0.03 * t - 0.008), base[1] + 0.006 - 0.014 * t - 0.006 * t * t, base[2] + tan[2] * (0.03 * t - 0.008)],
        radius: t => { const r = 0.0055 * (1 - 0.7 * t); return [r, r * 0.8]; },
      }));
    }
  }
  // hind flippers: two fans pointing back, held up off the ground a little, five digits each (darker ridges)
  for (const s of [1, -1]) {
    const key = s > 0 ? 'bl' : 'br', B1 = BI[`leg_${key}_1`], B2 = BI[`leg_${key}_2`], B3 = BI[`leg_${key}_3`];
    const pts = [[s * 0.025, 0.115, -0.6], [s * 0.04, 0.11, -0.68], [s * 0.06, 0.1, -0.8], [s * 0.088, 0.1, -0.92], [s * 0.1, 0.104, -0.985]];
    const path = through(pts);
    md.with({
      skin: (p, { t = 0 }) => { const w2 = sstep(0.3, 0.5, t), w3 = sstep(0.65, 0.85, t), w0 = sstep(0.2, 0.04, t); return [[BI.tail_1, w0], [B1, (1 - w2) * (1 - w0)], [B2, w2 * (1 - w3)], [B3, w3]]; },
      paint: ({ t = 0, ca = 0 }) => {
        const digit = Math.cos(ca * Math.PI * 2.5) > 0.55 && t > 0.45 ? 1 : 0;
        return { paint: mix3(0.1, LK.pup ? 0.2 : Math.max(0.35 * sstep(0.3, 0.8, t), digit * 0.55)) };
      },
    }, () => loft(md, {
      rings: R(16), segs: R(14), path, up: [s * 0.6, 1, 0],
      radius: (t, a) => {
        let w = 0.028 + 0.062 * sstep(0.25, 0.95, t), th = 0.03 - 0.02 * sstep(0.2, 0.9, t);
        // a scalloped trailing edge: the webs between the digits fall a little short of the toes
        th *= 1 - 0.4 * sstep(0.9, 1, t);
        if (t > 0.8) w *= Math.max(0.22, Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)));
        return [w, th];
      },
    }));
  }
  dropCollapsed(md);
  const arrays = md.finish({ shadeTop: 1.12, shadeBottom: 0.66, crease: 0.14, weld: true }).arrays();
  return { arrays, bones: SEAL_BONES, colors, triangles: arrays.triangles, hip: K.hip, h: K.h, kind: 'seal', look, label: K.label };
}

// ------------------------------------------------------------------------------------------------ the monkey
function monkeyBones() {
  return [
    ['root', null, [0, 0, 0]],
    ['hips', 'root', [0, 0.43, -0.2]],
    ['spine_1', 'hips', [0, 0.425, -0.08]],
    ['spine_2', 'spine_1', [0, 0.415, 0.04]],
    ['spine_3', 'spine_2', [0, 0.4, 0.16]],
    ['neck', 'spine_3', [0, 0.43, 0.25]],
    ['head', 'neck', [0, 0.49, 0.3]],
    ['tail_1', 'hips', [0, 0.45, -0.27]], ['tail_2', 'tail_1', [0, 0.62, -0.36]], ['tail_3', 'tail_2', [0, 0.73, -0.55]], ['tail_4', 'tail_3', [0, 0.66, -0.74]],
    ['leg_fl_1', 'spine_3', [0.075, 0.37, 0.17]], ['leg_fl_2', 'leg_fl_1', [0.08, 0.2, 0.13]], ['leg_fl_3', 'leg_fl_2', [0.075, 0.035, 0.17]],
    ['leg_fr_1', 'spine_3', [-0.075, 0.37, 0.17]], ['leg_fr_2', 'leg_fr_1', [-0.08, 0.2, 0.13]], ['leg_fr_3', 'leg_fr_2', [-0.075, 0.035, 0.17]],
    ['leg_bl_1', 'hips', [0.07, 0.4, -0.2]], ['leg_bl_2', 'leg_bl_1', [0.085, 0.22, -0.11]], ['leg_bl_3', 'leg_bl_2', [0.075, 0.045, -0.2]],
    ['leg_br_1', 'hips', [-0.07, 0.4, -0.2]], ['leg_br_2', 'leg_br_1', [-0.085, 0.22, -0.11]], ['leg_br_3', 'leg_br_2', [-0.075, 0.045, -0.2]],
  ];
}

function buildMonkey({ quality = 'high', look = 'brown', seed = 1 } = {}) {
  const Q = { high: 1, medium: 0.7, low: 0.45 }[quality] || 1, R = n => Math.max(5, Math.round(n * Q));
  const rng = makeRng(seed), K = WILD.monkey, LK = K.looks[look] || K.looks.brown;
  const colors = { a: jitter(hex(LK.a), rng, 0.05), b: hex(LK.b), c: hex(LK.c) };
  const HAND = hex(LK.d), NAIL = hex('#2a2220');
  const bones = monkeyBones(), BI = Object.fromEntries(bones.map((b, i) => [b[0], i])), at = n => bones[BI[n]][2];
  const md = new MeshData();
  const ring = !!LK.ring, mantle = !!LK.mantle;
  // ---- the body: rump (t 0) to the chest (t 1), the back a little higher at the hips, a slim waist
  const B = profile([[0, 0.05, 0.05, 0.43], [0.12, 0.078, 0.08, 0.432], [0.35, 0.083, 0.084, 0.425], [0.55, 0.074, 0.078, 0.415], [0.8, 0.086, 0.094, 0.405], [0.93, 0.08, 0.088, 0.41], [1, 0.05, 0.055, 0.42]]);
  const bz0 = -0.29, bLen = 0.55;
  const skinBody = alongZ([[BI.hips, -0.2], [BI.spine_1, -0.08], [BI.spine_2, 0.04], [BI.spine_3, 0.16], [BI.neck, 0.25]]);
  const fur = (part, t, sa, ca) => {
    const belly = sstep(-0.15, -0.7, sa);
    let wb = belly * 0.85, wc = 0;
    if (mantle && part === 'body') wb = Math.max(wb, sstep(0.6, 0.3, Math.abs(sa)) * sstep(0.35, 0.65, t));   // a pale mantle down the flanks
    return { paint: mix3(wb, wc) };
  };
  md.with({ skin: p => skinBody(p[2]), paint: ({ t = 0, sa = 0, ca = 0 }) => fur('body', t, sa, ca) }, () => loft(md, {
    rings: R(24), segs: R(22), uScale: 3, vScale: 3,
    path: t => { const [, , y] = B(t); return [0, y, bz0 + bLen * t]; },
    radius: (t, a) => { const [w, h] = B(t); const e = t < 0.06 ? Math.sqrt(Math.max(0.08, t / 0.06)) : t > 0.95 ? Math.sqrt(Math.max(0.08, (1 - t) / 0.05)) : 1; return [w * e, h * e]; },
  }));
  // ---- the neck and head: a round skull, a flat face, a short muzzle; forward eyes under a brow; round ears
  const HC = [0, 0.505, 0.33], hr = 0.058;
  md.with({ skin: (p, { t = 0 }) => [[BI.spine_3, 1 - sstep(0.2, 0.7, t)], [BI.neck, sstep(0.2, 0.7, t) * (1 - sstep(0.75, 1, t))], [BI.head, sstep(0.75, 1, t)]], paint: ({ t = 0, sa = 0, ca = 0 }) => fur('neck', t, sa, ca) }, () => loft(md, {
    rings: R(10), segs: R(16), capEnd: false, capStart: false,
    path: bez([0, 0.41, 0.18], [0, 0.45, 0.24], [0, 0.48, 0.27], [HC[0], HC[1] - 0.012, HC[2] - 0.02]),
    radius: t => { const r = 0.08 - 0.03 * t; return [r * 0.95, r]; },
  }));
  // head: along z from the back of the skull to the face plane; the face is skin (c), ringed by pale fur on some looks
  const faceZ = HC[2] + hr * 0.82;
  const headSkin = [[BI.head, 1]];
  const facePaint = ({ p, t = 0, sa = 0, ca = 0 }) => {
    // the bare face: the front of the head below the brow, a heart shape round the eyes and muzzle
    const d = p ? norm([p[0] - HC[0], p[1] - HC[1] + 0.008, p[2] - HC[2]]) : [0, 0, 1];
    const face = sstep(0.5, 0.72, d[2] - Math.max(0, d[1] - 0.25) * 1.6) * sstep(0.62, 0.42, d[1]);
    const ringW = ring ? sstep(0.55, 0.7, t) * (1 - face) : 0;
    const cheek = sstep(-0.1, -0.6, sa) * 0.4;
    return { paint: mix3(Math.max(ringW, cheek), face) };
  };
  md.with({ skin: () => headSkin, paint: facePaint }, () => loft(md, {
    rings: R(18), segs: R(20), uScale: 1.5, vScale: 1.5,
    path: t => [0, HC[1] + 0.004 * t, HC[2] - hr * 0.95 + hr * 1.85 * t],
    radius: (t, a) => {
      const u = 2 * t - 1, sa = Math.sin(a);
      let k = Math.sqrt(Math.max(0, 1 - u * u)), w = hr * 1.04, h = hr;
      if (t > 0.62) k *= 1 - 0.32 * sstep(0.62, 1, t);              // the face: flattened toward the front
      if (sa < 0) h *= 0.92;
      w *= 1 + 0.12 * sstep(0.1, -0.5, sa) * sstep(0.3, 0.65, t);    // full cheeks
      return [w * k, h * k];
    },
  }));
  // brow ridge across above the eyes (bare skin, a shade darker)
  md.with({ skin: () => headSkin, paint: ({ sa = 0 }) => ({ paint: mix3(0, sa < -0.2 ? 0.8 : 0) }) }, () => loft(md, {
    rings: R(8), segs: R(10), path: t => [-0.042 + 0.084 * t, HC[1] + 0.022 + 0.004 * Math.sin(Math.PI * t), faceZ - 0.006 - 0.012 * Math.abs(2 * t - 1) ** 2],
    up: [0, 0, 1], radius: t => { const k = Math.sqrt(Math.max(0.04, Math.sin(Math.PI * t))); return [0.01 * k, 0.0065 * k]; },
  }));
  // muzzle: a soft rounded snout below the eyes, nostrils on top of its front, a mouth line
  const MZ = [0, HC[1] - 0.028, faceZ + 0.001];
  md.with({ skin: () => headSkin, paint: ({ t = 0, sa = 0, ca = 0 }) => {
    if (t > 0.86 && sa > 0.05 && sa < 0.6 && Math.abs(Math.abs(ca) - 0.3) < 0.14) return { paint: [0, 0, 0, 1], col: hex('#1c1614') };   // nostrils
    if (t > 0.55 && Math.abs(sa + 0.42) < 0.08) return { paint: [0, 0, 0, 1], col: hex('#2a1c18') };                                    // mouth
    return { paint: mix3(ring ? 0.3 * sstep(-0.2, -0.8, sa) : 0, 0.95) };
  } }, () => loft(md, {
    rings: R(10), segs: R(14), path: t => [MZ[0], MZ[1] - 0.004 * t, MZ[2] - 0.03 + 0.06 * t],
    radius: (t, a) => { const k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) ** 0.8; return [0.027 * k, 0.021 * k]; },
  }));
  for (const s of [1, -1]) {
    // eyes: close-set and forward, amber-brown iris, a round pupil, a glint
    eye(md, [s * 0.021, HC[1] + 0.009, faceZ - 0.007], 0.0108, [s * 0.12, 0.02, 1], { skin: headSkin, iris: LK.c === '#4a3428' ? '#6a3a14' : '#5a3418', ball: '#1a120e', pupil: 0.42, irisR: 0.95, glintAt: [s * 0.15 + 0.2, 0.6, 0.78] });
    // ears: round, set low on the sides of the skull, skin inside
    const E = [s * hr * 0.98, HC[1] + 0.004, HC[2] - 0.004];
    md.with({ skin: () => headSkin, paint: ({ sa = 0, t = 0 }) => ({ paint: mix3(0, 0.75 + 0.25 * sstep(0.3, 0.6, t)) }) }, () => loft(md, {
      rings: R(8), segs: R(14), up: [0, 1, 0], path: t => [E[0] + s * 0.012 * t, E[1], E[2] + 0.002],
      radius: (t, a) => { const k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)); return [0.006 + 0.018 * k, 0.006 + 0.02 * k]; },
      shift: (t, a) => [0, 0, Math.sin(a) > 0 ? 0 : 0],
    }));
  }
  // ---- arms and legs: elbows back, knees forward (primate), hands and feet flat on the ground with fingers and toes
  const limbPaint = fore => ({ t = 0, sa = 0, ca = 0 }) => ({ paint: mix3(sstep(0.1, 0.6, -ca * 0.5 + 0.2) * 0.5, 0) });
  for (const [key, s, fore] of [['fl', 1, true], ['fr', -1, true], ['bl', 1, false], ['br', -1, false]]) {
    const b1 = BI[`leg_${key}_1`], b2 = BI[`leg_${key}_2`], b3 = BI[`leg_${key}_3`];
    const J1 = at(`leg_${key}_1`), J2 = at(`leg_${key}_2`), J3 = at(`leg_${key}_3`);
    const top = [J1[0] * 0.75, J1[1] + 0.04, J1[2] + (fore ? 0.004 : 0)];
    const dl = norm([J3[0] - J2[0], J3[1] - J2[1], J3[2] - J2[2]]), end = [J3[0] + dl[0] * 0.03, J3[1] + dl[1] * 0.03, J3[2] + dl[2] * 0.03];
    const thick0 = fore ? 0.036 : 0.048, thick1 = fore ? 0.022 : 0.025;
    limb(md, {
      pts: [top, J1, J2, J3, end], bones: [fore ? BI.spine_3 : BI.hips, b1, b2, b3], rings: R(18), segs: R(12),
      rad: (t, a, fr) => { const k = fr[2], e = fr[3]; const r = t < k ? thick0 * (1 - 0.3 * sstep(fr[1] * 0.5, k, t)) : thick1 + (thick0 * 0.7 - thick1) * sstep(k + (e - k) * 0.45, k, t); const w = t > e ? 1 - 0.25 * sstep(e, 1, t) : 1; return [r * 0.92 * w, r * w]; },
      paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: mix3((mantle ? 0 : 0.35) * sstep(0.4, -0.6, s * ca), LK.mantle ? 0 : 0) }),
    });
    // the hand / foot: a flat padded palm, then four fingers (a thumb set back); feet are longer, heel down
    const len = fore ? 0.05 : 0.085, wid = fore ? 0.024 : 0.026;
    const C0 = fore ? [J3[0], 0.0165, J3[2] + 0.014] : [J3[0], 0.016, J3[2] + 0.02];
    md.with({ skin: () => [[b3, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: HAND }) }, () => loft(md, {
      rings: R(10), segs: R(12), path: t => [C0[0], C0[1] + 0.006 * Math.sin(Math.PI * t), C0[2] - len * 0.35 + len * t],
      radius: t => { const k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) ** 0.7; return [wid * k * (0.85 + 0.25 * t), 0.014 * k]; },
    }));
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) / 1.5, fx = C0[0] + u * wid * 0.62, fz = C0[2] + len * 0.55 - Math.abs(u) * 0.006, fl = (fore ? 0.026 : 0.03) * (1 - Math.abs(u) * 0.2);
      md.with({ skin: () => [[b3, 1]], paint: ({ t = 0 }) => ({ paint: [0, 0, 0, 1], col: t > 0.85 ? NAIL : HAND }) }, () => loft(md, {
        rings: 6, segs: 8, capStart: false, path: t => [fx + u * 0.006 * t, 0.012 - 0.004 * t, fz + fl * t],
        radius: t => { const r = 0.0062 * (1 - 0.3 * t) * (t > 0.85 ? Math.sqrt(Math.max(0.1, (1 - t) / 0.15)) : 1); return [r, r * 0.85]; },
      }));
    }
    // the thumb / big toe: out to the inner side, set back
    const tz = C0[2] + len * 0.05, tx = C0[0] - s * wid * 0.75;
    md.with({ skin: () => [[b3, 1]], paint: ({ t = 0 }) => ({ paint: [0, 0, 0, 1], col: t > 0.85 ? NAIL : HAND }) }, () => loft(md, {
      rings: 6, segs: 8, capStart: false, path: t => [tx - s * 0.012 * t, 0.012, tz + 0.02 * t],
      radius: t => { const r = 0.0068 * (1 - 0.3 * t) * (t > 0.85 ? Math.sqrt(Math.max(0.1, (1 - t) / 0.15)) : 1); return [r, r * 0.85]; },
    }));
  }
  // ---- the tail: up from the rump and back in a question mark, thin to the tip
  const tailPath = through([[0, 0.43, -0.25], [0, 0.5, -0.31], at('tail_2'), [0, 0.74, -0.47], at('tail_3'), [0, 0.7, -0.68], [0, 0.6, -0.76], [0, 0.52, -0.73]]);
  const tailSkin = t => { const f = Math.min(3, t * 4), i = Math.floor(f), u = f - i; return i >= 3 ? [[BI.tail_4, 1]] : [[BI['tail_' + (i + 1)], 1 - u], [BI['tail_' + (i + 2)], u]]; };
  md.with({ skin: (p, { t = 0 }) => [[BI.hips, sstep(0.08, 0, t)], ...tailSkin(t).map(([b, w]) => [b, w * (1 - sstep(0.08, 0, t))])], paint: ({ t = 0, sa = 0 }) => ({ paint: mix3(LK.tipTail ? sstep(0.62, 0.78, t) : sstep(-0.2, -0.8, sa) * 0.4, 0) }) }, () => loft(md, {
    rings: R(30), segs: R(10), path: tailPath,
    radius: t => { const r = 0.022 * (1 - 0.62 * t) + (LK.tipTail ? 0.012 * sstep(0.6, 0.85, t) * sstep(1, 0.9, t) : 0); const e = t > 0.96 ? Math.sqrt(Math.max(0, (1 - t) / 0.04)) : 1; return [r * e, r * e]; },
  }));
  dropCollapsed(md);
  const arrays = md.finish({ shadeTop: 1.12, shadeBottom: 0.68, crease: 0.12, weld: true }).arrays();
  return { arrays, bones, colors, triangles: arrays.triangles, hip: K.hip, h: K.h, kind: 'monkey', look, label: K.label };
}

/** Build one: kind 'seal' | 'monkey', { look, seed, quality }. */
export function buildWild(kind, opts = {}) {
  if (kind === 'seal') return buildSeal(opts);
  if (kind === 'monkey') return buildMonkey(opts);
  throw new Error('faunakit: no code-built animal ' + kind);
}
export const WILD_KINDS = Object.freeze(Object.keys(WILD));
