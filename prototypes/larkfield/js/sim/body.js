// Larkfield — one body moving over the walk check (PLAN §5.2 "Collision", §6.4). PURE and import-free, so the sim (the
// Worker / server) and the client's prediction move the farmer with the SAME function over the same js/world/walk.js
// (lessons rule 22: what is drawn and what is measured come from one source).
//
//   stepBody(W, pos, mx, mz, speed, dt, { r, canEnter }) → { pos: [x, y, z], wade, blocked, moved }
//     W         a js/world/walk.js createWalk(...) (or null: free walking, y kept)
//     pos       [x, y, z] now; mx, mz the stick (length ≤ 1; under 0.05 is standing still)
//     speed     m/s at full stick (move.jog × energy.tiredWalk — the caller's tuning)
//     r         the body's radius (0.35 a person)
//     canEnter  (x, z) → false where the ground is not loaded yet (the Worker streams tiles): stop there, never guess
// Shallow water is waded at half speed. The move is cut into ≤ 0.25 m steps so a fence or a wall corner is never
// jumped, and each step slides along what it meets (walk.move). A body that starts inside something (an old save, a
// placed position) walks out freely instead of sticking.
export const WADE_MUL = 0.5;
export const SUBSTEP = 0.25;

export function stepBody(W, pos, mx, mz, speed, dt, { r = 0.35, canEnter = null } = {}) {
  let x = pos[0], z = pos[2];
  const mag = Math.hypot(mx, mz);
  if (!W) {
    if (mag <= 0.05) return { pos: [x, pos[1], z], wade: false, blocked: false, moved: false };
    const v = speed * Math.min(1, mag) * dt;
    return { pos: [x + mx / mag * v, pos[1], z + mz / mag * v], wade: false, blocked: false, moved: true };
  }
  if (mag <= 0.05) return { pos: [x, W.groundY(x, z), z], wade: W.wadeAt(x, z), blocked: false, moved: false };
  const free = !!W.blockedAt(x, z, r);
  const v = speed * Math.min(1, mag) * (W.wadeAt(x, z) ? WADE_MUL : 1) * dt;
  const n = Math.max(1, Math.ceil(v / SUBSTEP)), sx = mx / mag * v / n, sz = mz / mag * v / n;
  let blocked = false;
  const x0 = x, z0 = z;
  for (let k = 0; k < n; k++) {
    if (canEnter && !canEnter(x + sx, z + sz)) { blocked = true; break; }
    if (free) { x += sx; z += sz; continue; }
    const m = W.move({ x, z }, sx, sz, { r });
    if (m.blocked) blocked = true;
    if (m.x === x && m.z === z) break;
    x = m.x; z = m.z;
  }
  return { pos: [x, W.groundY(x, z), z], wade: W.wadeAt(x, z), blocked, moved: x !== x0 || z !== z0 };
}
