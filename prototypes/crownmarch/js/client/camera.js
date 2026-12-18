// Crownmarch — the strategy camera: a point on the ground it looks at, a turn, a distance; the angle tips toward the
// horizon as you zoom in. The maths is pure (node tests: tests/camera.test.mjs) and the page applies it to a three.js
// camera. W is screen north at every turn (game standards §1): "up the screen" is the camera's forward, flattened.
//
//   const cam = createCamState({ x, z, yaw, dist }, limits)
//   forwardOf(yaw) / rightOf(yaw)            ground directions of screen up / screen right
//   pan(cam, right, up)                      move the look point by metres along screen right / screen up
//   turn(cam, da)  zoom(cam, factor, at?)    turn about the look point / zoom (toward a ground point: it stays put)
//   eyeOf(cam, groundY) → [x, y, z]          where the camera stands
//   project(cam, groundY, fov, aspect, p) → [sx, sy, depth] in -1..1 (sy up), null behind the camera
//   rayOf(cam, groundY, fov, aspect, sx, sy) → { o, d }      rayGround(ray, heightAt) → [x, y, z] | null

export function forwardOf(yaw) { return [Math.sin(yaw), -Math.cos(yaw)]; }
export function rightOf(yaw) { return [Math.cos(yaw), Math.sin(yaw)]; }

export function createCamState({ x = 0, z = 0, yaw = 0, dist = 70 } = {}, limits = {}) {
  return { x, z, yaw, dist, lim: { minDist: 22, maxDist: 300, pitch: 54, pitchClose: 40, bounds: 780, ...limits } };
}
/** The angle down (radians): steep far out, flatter close in. */
export function pitchOf(cam) {
  if (cam.pitchDeg != null) return cam.pitchDeg * Math.PI / 180;      // a fixed angle (the title's view)
  const L = cam.lim, t = Math.max(0, Math.min(1, (cam.dist - L.minDist) / Math.max(1, L.maxDist - L.minDist)));
  const k = Math.sqrt(t);
  return (L.pitchClose + (L.pitch - L.pitchClose) * k) * Math.PI / 180;
}
export function clampCam(cam) {
  const L = cam.lim, b = L.bounds;
  cam.x = Math.max(-b, Math.min(b, cam.x)); cam.z = Math.max(-b, Math.min(b, cam.z));
  cam.dist = Math.max(L.minDist, Math.min(L.maxDist, cam.dist));
  cam.yaw = Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw));
  return cam;
}
export function pan(cam, right, up) {
  const [fx, fz] = forwardOf(cam.yaw), [rx, rz] = rightOf(cam.yaw);
  cam.x += rx * right + fx * up; cam.z += rz * right + fz * up;
  return clampCam(cam);
}
export function turn(cam, da) { cam.yaw += da; return clampCam(cam); }
/** Zoom by `factor` (> 1 = out); with `at` ([x, z] on the ground) the point under the cursor stays under it. */
export function zoom(cam, factor, at = null) {
  const before = cam.dist;
  cam.dist = Math.max(cam.lim.minDist, Math.min(cam.lim.maxDist, cam.dist * factor));
  if (at) { const k = 1 - cam.dist / before; cam.x += (at[0] - cam.x) * k; cam.z += (at[1] - cam.z) * k; }
  return clampCam(cam);
}
export function eyeOf(cam, groundY = 0) {
  const p = pitchOf(cam), [fx, fz] = forwardOf(cam.yaw), h = Math.cos(p) * cam.dist;
  return [cam.x - fx * h, groundY + Math.sin(p) * cam.dist, cam.z - fz * h];
}

// ---------------------------------------------------------------- a small camera model (the same as three.js's)
function basis(cam, groundY) {
  const e = eyeOf(cam, groundY), t = [cam.x, groundY, cam.z];
  let f = [t[0] - e[0], t[1] - e[1], t[2] - e[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
  // right = f × up(0,1,0) ; up = right × f
  let r = [-f[2], 0, f[0]]; const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { e, f, r, u };
}
/** Screen position of world point p: [sx, sy, depth] with sx right, sy up in -1..1; null behind the camera. */
export function project(cam, groundY, fovDeg, aspect, p) {
  const { e, f, r, u } = basis(cam, groundY);
  const d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
  const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z <= 0.01) return null;
  const x = d[0] * r[0] + d[1] * r[1] + d[2] * r[2], y = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  const k = 1 / Math.tan(fovDeg * Math.PI / 360);
  return [x * k / (z * aspect), y * k / z, z];
}
/** The ray through screen point (sx, sy) in -1..1. */
export function rayOf(cam, groundY, fovDeg, aspect, sx, sy) {
  const { e, f, r, u } = basis(cam, groundY);
  const t = Math.tan(fovDeg * Math.PI / 360);
  const d = [f[0] + r[0] * sx * t * aspect + u[0] * sy * t, f[1] + r[1] * sx * t * aspect + u[1] * sy * t, f[2] + r[2] * sx * t * aspect + u[2] * sy * t];
  const l = Math.hypot(...d);
  return { o: e, d: d.map(v => v / l) };
}
/** Where a ray first meets the ground (marched, then refined): [x, y, z] or null. */
export function rayGround({ o, d }, heightAt, maxT = 4000) {
  let prev = 0, step = 2;
  for (let t = 0; t < maxT; t += step) {
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
    if (y <= heightAt(x, z)) {
      let a = prev, b = t;
      for (let k = 0; k < 18; k++) { const m = (a + b) / 2; const mx = o[0] + d[0] * m, my = o[1] + d[1] * m, mz = o[2] + d[2] * m; if (my <= heightAt(mx, mz)) b = m; else a = m; }
      return [o[0] + d[0] * b, o[1] + d[1] * b, o[2] + d[2] * b];
    }
    prev = t;
    step = Math.max(1, Math.min(8, (y - heightAt(x, z)) * 0.5));
  }
  return null;
}
