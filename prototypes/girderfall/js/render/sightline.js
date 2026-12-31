// Pure sight-line checks for the camera (no three.js: the unit tests load this).

/** Does the sight line from the eye `o` ([x, y, z]) to `at` pass close to a lamp post (8 m tall at p.x, p.z) near the camera? */
export function nearPost(o, at, p, { gap = 1.2, reach = 30, top = 8.6 } = {}) {
  const dx = at.x - o[0], dy = at.y - o[1], dz = at.z - o[2], len = Math.hypot(dx, dy, dz), flat = dx * dx + dz * dz;
  if (Math.hypot(p.x - o[0], p.z - o[2]) < gap * 2 && o[1] < top + 2) return true;                 // the camera stands beside it
  if (flat < 1e-9 || len < 1e-6) return false;
  const t = Math.max(0, Math.min(1, ((p.x - o[0]) * dx + (p.z - o[2]) * dz) / flat));             // nearest point of the line to the post, seen from above
  if (t * len > reach) return false;
  return Math.hypot(o[0] + dx * t - p.x, o[2] + dz * t - p.z) < gap && o[1] + dy * t < top;
}
