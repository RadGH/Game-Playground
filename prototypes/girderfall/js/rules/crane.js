// Girderfall — aiming a wrecking ball. Pure (the sim swings by it, the page draws the path from it).
// The crane puts its hook straight above the target, a drag line hauls the ball back along the arc, and lets go: the
// ball comes down the arc and meets the target at the bottom of its swing, at its fastest. Nothing is left to chance:
// the swing never goes wider than it was pulled back.
//   crane  { at: [x, z], height (of the hook), reach (furthest the hook goes out), near (closest), ball (diameter) }
//   swingPlan(crane, target [x, y, z], normal [x, y, z] of the face hit, power 0..1, gravity)
//     -> { ok, why } or { ok: true, at, pivot, len (hook to the ball's middle), back [x, z] (the way it is pulled),
//          theta (rad), wind (where the ball is let go), speed (m/s at the target), angle, radius (of the hook) }
export const POWERS = [{ id: 'soft', name: 'Soft', power: 0.25 }, { id: 'firm', name: 'Firm', power: 0.6 }, { id: 'hard', name: 'Hard', power: 1 }];
export const MIN_ROPE = 3;

export function swingPlan(c, target, normal = [0, 0, 0], power = 1, g = 9.81) {
  const r = (c.ball || 1.8) / 2, near = c.near ?? 4;
  const at = [target[0], Math.max(target[1], r + 0.2), target[2]];
  const dx = at[0] - c.at[0], dz = at[2] - c.at[1], d = Math.hypot(dx, dz);
  if (d > c.reach + 0.3) return { ok: false, why: 'The crane cannot reach that far' };
  if (d < near) return { ok: false, why: 'Too close to the crane' };
  const len = c.height - at[1];
  if (len < MIN_ROPE + r) return { ok: false, why: 'Too high for this crane' };
  // pulled back the way the face looks (so the ball comes at it square); a top face: back toward the crane
  let bx = normal[0], bz = normal[2]; const bl = Math.hypot(bx, bz);
  if (bl < 0.35) { bx = -dx / d; bz = -dz / d; } else { bx /= bl; bz /= bl; }
  const theta = (22 + 43 * Math.max(0, Math.min(1, power))) * Math.PI / 180;
  // R7: a pull-back that runs through the crane's own mast turns aside just enough to miss it (the ball used to jam there)
  if (near >= 3) {
    const L = len * Math.sin(theta), clear = r + 1.6, miss = (x, z) => { const t = Math.max(0, Math.min(L, -dx * x - dz * z)); return Math.hypot(dx + x * t, dz + z * t); };
    for (let k = 1; miss(bx, bz) < clear && k <= 16; k++) { const a = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 10 * Math.PI / 180, x = bx * Math.cos(a) - bz * Math.sin(a), z = bx * Math.sin(a) + bz * Math.cos(a); if (miss(x, z) >= clear) { bx = x; bz = z; } }
  }
  const wind = [at[0] + bx * len * Math.sin(theta), c.height - len * Math.cos(theta), at[2] + bz * len * Math.sin(theta)];
  return { ok: true, why: '', at, pivot: [at[0], c.height, at[2]], len, back: [bx, bz], theta, wind, speed: Math.sqrt(2 * g * len * (1 - Math.cos(theta))), angle: Math.atan2(dz, dx), radius: d, period: 2 * Math.PI * Math.sqrt(len / g) };
}
/** A point of the swing: a = +theta at the pull-back, 0 at the target, -theta at the far end. */
export const arcPoint = (p, a) => [p.pivot[0] + p.back[0] * p.len * Math.sin(a), p.pivot[1] - p.len * Math.cos(a), p.pivot[2] + p.back[1] * p.len * Math.sin(a)];

/** Which way to turn a crane so its jib tip moves the way the player pressed AS SEEN ON SCREEN (R4, report #329: "Crane
 *  is inverted. Left arrow rotates to the right"). `dir` -1 = left, 1 = right on screen; `angle` the jib's angle (rad,
 *  tip at [cos, sin] x radius in x / z); `right` the camera's right vector [x, y, z]. Returns the slew to send. */
export function slewForScreen(dir, angle, right) {
  const along = -Math.sin(angle) * right[0] + Math.cos(angle) * right[2];   // how far a positive slew moves the tip to the right
  return dir * (along < 0 ? -1 : 1);
}
