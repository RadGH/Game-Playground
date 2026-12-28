// Far Wilds F2 — the camera's boom against the town (lead's F1 review: the camera sat inside a market stall). Pure (no
// three.js: the node tests read it). js/client/camera.js sweeps it every frame.
//
//   boomClear(boxes, trunks, from {x,y,z}, dir {x,y,z} unit, want, groundAt?) → metres the camera may sit back from
//   `from` along `dir` before it would enter a collider box (Realm Kit towns: { x, z, w, d, yaw, y0, y1, r? }) or a trunk.
const MARGIN = 0.4, STEP = 0.25, MIN = 1.2;

/** How far back along `dir` (unit, 3D) from `from` the camera can sit before it enters a box or a trunk. */
export function boomClear(boxes, trunks, from, dir, want, groundAt = null) {
  for (let t = 0.7; t <= want; t += STEP) {
    const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
    for (const b of boxes) {
      if (y < b.y0 - MARGIN || y > b.y1 + MARGIN) continue;
      if (b.r) { if (Math.hypot(x - b.x, z - b.z) < b.r + MARGIN) return Math.max(MIN, t - STEP); continue; }
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = x - b.x, dz = z - b.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < b.w / 2 + MARGIN && Math.abs(lz) < b.d / 2 + MARGIN) return Math.max(MIN, t - STEP);
    }
    for (const [tx, tz, tr] of trunks) {
      if (groundAt && y - groundAt(tx, tz) > 6) continue;           // above a trunk: the crown is leaves, look through
      if (Math.hypot(x - tx, z - tz) < tr + MARGIN) return Math.max(MIN, t - STEP);
    }
  }
  return want;
}

