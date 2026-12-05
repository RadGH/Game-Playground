// Planet Kit — the ship's door and gangway (M6). Pure: no three.js (the ship model, the walker, the tests use it).
// Ship model space (js/shipmodel.js): metres, y up, nose +z, +x = the pilot's left (the hatch side), feet on y = 0.
//
// The hatch door (the painted door's own triangles, cut out of the hull) swings open on its brass hinge; then a
// telescoping gangway of four steel planks, stowed flat under the hatch step, swings down and slides out until its tip
// rests on the ground (or the water) beside the ship. The walking surface is ONE function (rampY) used both to build
// the planks (their top faces) and to stand the walker on them — drawn == measured.
//
//   const fit = fitRamp(groundY)          groundY(x, z) → model y of what the tip would rest on (ground / water)
//                                         → { angle (rad below level), st (each plank's slide-out), length, tip: [x, y, z] }
//   gangwayPose(u, fit) → { door (rad), theta (the planks' turn about z at the pivot), slide (0..1 of st) }   u: 0 shut … 1 open
//   rampY(fit, x, z) → model y of the walking surface at (x, z) with the gangway open (null off it); the step too
//   stepOutPath(fit, outY) → model points from inside the door, over the step, down the planks, onto the ground
//   toWorld(q, rel, p) / toModel(q, rel, w)   the ship's quaternion [x, y, z, w] + its body-relative position

export const GANGWAY = {
  pivot: [2.36, 1.55, 1.0],     // the planks' hinge: the outer edge of the hatch step, just under it
  planks: 4, len: 0.9, thick: 0.05, width: 0.8, narrow: 0.04, overlap: 0.08,
  stMin: 0.2,                   // each plank slides out at least this far (m)
  angleBest: 0.46,              // ~26°: the slope it prefers
  angleMin: 0.04, angleMax: 1.2,
  door: { hinge: [1.6, 0.45], open: 1.75, box: { x: [1.4, 2.1], y: [1.95, 3.55], z: [0.35, 1.65] } },   // hinge (x, z): vertical axis
  doorway: { x: 1.865, y: [2.05, 3.45], z: [0.45, 1.55], r: 0.3 },
  step: { top: 1.85, x: [1.364, 2.364], z: [0.6, 1.4] },
  floor: 2.05,                  // the doorway's sill
  hull: { c: [0, 2.75, -0.3], half: [1.7, 1.65, 6.45] },   // the walker's box round the hull (feet under it: blocked)
};
const G = GANGWAY;
const maxSt = () => G.len - G.overlap;

/** the planks' full length when each slides out by st */
export const rampLength = st => G.len + (G.planks - 1) * st;

/** a point on the open gangway: s along it (from the pivot), yl across (up = the walking side) → model [x, y] */
function along(angle, s, yl) {
  const c = Math.cos(angle), n = Math.sin(angle);
  return [G.pivot[0] + s * c + yl * n, G.pivot[1] - s * n + yl * c];
}
/** which plank's top is the walking surface at s (the top plank wherever planks overlap) */
function plankAt(st, s) {
  for (let k = 0; k < G.planks; k++) if (s <= k * st + G.len + 1e-9) return k;
  return G.planks - 1;
}
/** the tip of the walking surface (top of the last plank, at its end) */
export function rampTip(angle, st) {
  const L = rampLength(st), xy = along(angle, L, -G.thick * (G.planks - 1));
  return [xy[0], xy[1], G.pivot[2]];
}

/** Choose the slope and slide so the tip rests on what groundY says is there (the nearest to ~26° that reaches). */
export function fitRamp(groundY) {
  let best = null;
  for (let a = G.angleMin; a <= G.angleMax + 1e-9; a += 0.02) {
    // the slide that puts the tip on the ground at this slope (a few rounds: the ground under the tip moves with it)
    let st = maxSt();
    for (let it = 0; it < 10; it++) {
      const tip = rampTip(a, st), gy = groundY(tip[0], tip[2]);
      const drop = G.pivot[1] - gy - G.thick * (G.planks - 1) * Math.cos(a);       // what the planks' length must fall
      const L = drop / Math.sin(a);
      st = Math.min(maxSt(), Math.max(G.stMin, (L - G.len) / (G.planks - 1)));
    }
    const tip = rampTip(a, st), err = Math.abs(tip[1] - groundY(tip[0], tip[2]));
    const cost = err * 4 + Math.abs(a - G.angleBest);
    if (!best || cost < best.cost) best = { cost, angle: a, st, err };
  }
  const tip = rampTip(best.angle, best.st);
  return { angle: best.angle, st: best.st, length: rampLength(best.st), tip, err: best.err };
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** u: 0 shut … 1 open. The door first, then the planks swing down (inward-flat → out at the slope), then they slide. */
export function gangwayPose(u, fit) {
  const door = smooth(0, 0.35, u) * G.door.open;
  const swing = smooth(0.22, 0.75, u), slide = smooth(0.7, 1, u);
  // stowed: the planks point inward (−x) under the step, walking side down (turn π); open: turn 2π − angle
  const theta = Math.PI + swing * (Math.PI - (fit?.angle ?? G.angleBest));
  return { door, swing, slide, theta, st: slide * (fit?.st ?? 0) };
}

/** Model y of the walking surface at (x, z) with the gangway open — the planks or the hatch step — else null. */
export function rampY(fit, x, z) {
  if (!fit) return null;
  const dz = Math.abs(z - G.pivot[2]);
  if (x >= G.step.x[0] && x <= G.step.x[1] && z >= G.step.z[0] && z <= G.step.z[1]) return G.step.top;
  const c = Math.cos(fit.angle), n = Math.sin(fit.angle);
  let s = (x - G.pivot[0]) / c, k = 0;
  for (let it = 0; it < 3; it++) { k = plankAt(fit.st, s); s = (x - G.pivot[0] + G.thick * k * n) / c; }
  if (s < 0 || s > rampLength(fit.st) + 1e-6) return null;
  k = plankAt(fit.st, s);
  if (dz > (G.width - G.narrow * k) / 2) return null;
  return along(fit.angle, s, -G.thick * k)[1];
}

/** The step-out walk in model points: inside the door → the sill → down onto the step → the planks → past the tip
 *  onto the ground. outY(x, z) = model y where the feet stand off the gangway (ground, or swimming in water). */
export function stepOutPath(fit, outY) {
  const z = G.pivot[2], pts = [[1.45, G.floor, z], [1.97, G.floor, z], [2.07, G.step.top, z], [2.3, G.step.top, z]];
  const L = fit.length, n = Math.max(2, Math.ceil(L / 0.15));
  for (let i = 0; i <= n; i++) {
    const s = 0.04 + (L - 0.04) * i / n, k = plankAt(fit.st, s), xy = along(fit.angle, s, -G.thick * k);
    pts.push([xy[0], xy[1], z]);
  }
  const tip = fit.tip, off = [tip[0] + 0.7, 0, z];
  off[1] = outY(off[0], z);
  pts.push(off);
  return pts;
}

/** where a walker leaves the gangway (and comes back to it): 0.7 m out from the tip */
export const rampFoot = fit => [fit.tip[0] + 0.7, fit.tip[1], G.pivot[2]];

// ---------------------------------------------------------------- the ship's frame
export function qrot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
export const toWorld = (q, rel, p) => { const r = qrot(q, p); return [rel[0] + r[0], rel[1] + r[1], rel[2] + r[2]]; };
export const toModel = (q, rel, w) => qrot([-q[0], -q[1], -q[2], q[3]], [w[0] - rel[0], w[1] - rel[1], w[2] - rel[2]]);

/** A path's length and the point at a distance along it (with the segment's direction). */
export function pathLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return L; }
export function pathAt(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= l || i === pts.length - 1) { const t = l ? Math.min(1, Math.max(0, d / l)) : 1; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dir: [b[0] - a[0], b[2] - a[2]], i }; }
    d -= l;
  }
  const p = pts[pts.length - 1]; return { p: p.slice(), dir: [1, 0], i: pts.length - 1 };
}

// ---------------------------------------------------------------- the painted door inside the hull mesh
// (the hull's profile, from tools/ship/ship_build.py: a triangle is the hull's when all its corners lie on it)
const CY = 2.75, SX = 1.12;
const HULL = [[0.82, -5.55], [1.12, -5.35], [1.34, -4.6], [1.48, -3.2], [1.52, -1.2], [1.48, 0.8], [1.38, 2.6], [1.16, 4.1], [1.04, 4.6], [0.88, 5.08], [0.72, 5.42], [0.54, 5.72], [0.37, 5.95], [0.2, 6.1]].map(([r, z]) => [r * 1.1, z]);
function hullR(z) { for (let i = 0; i < HULL.length - 1; i++) { const [r0, z0] = HULL[i], [r1, z1] = HULL[i + 1]; if (z0 <= z && z <= z1) return r0 + (r1 - r0) * (z - z0) / (z1 - z0); } return 0; }
const onHull = p => Math.abs(Math.hypot(p[0] / SX, p[1] - CY) - hullR(p[2])) < 0.01;
/** Is this triangle (three [x, y, z]) part of the painted hatch door (door, window, hinge)? */
export function isDoorTriangle(a, b, c) {
  const B = G.door.box, m = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
  if (m[0] < B.x[0] || m[0] > B.x[1] || m[1] < B.y[0] || m[1] > B.y[1] || m[2] < B.z[0] || m[2] > B.z[1]) return false;
  return !(onHull(a) && onHull(b) && onHull(c));
}
