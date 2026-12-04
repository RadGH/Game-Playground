// How far an aimed exploding ball (Fireball) flies, from the camera's pitch. Pure (no three.js): Node tests use it.
//
// Report #257 (owner 2026-12-04): Fireball's range should go further when the camera tilts down. The crosshair's ray
// meets the ground a few metres in front of you when the over-the-shoulder camera looks down, so the ball burst
// almost at your feet. Now the throw follows the pitch like a thrown ball: looking about level it goes to the spell's
// full range, looking down it still goes a good way, and it never lands closer than what the crosshair points at.
// A foe under the crosshair is still hit where it stands (the caller skips this then).
//
//   pitchReach(pitch, { level, down, near, far })  → metres: `far` at `level` (or above), `near` at `down`, linear between
//   reachAt(point, from, dir, pitch, range, opts)  → [x, y, z]: the point pushed out along `dir` to the pitch's reach

/** Pitch (radians, + looks down) → metres. `far` is capped by the caller at the spell's own range. */
export const REACH = Object.freeze({ level: 0.1, down: 1.1, near: 14, far: 30 });

export function pitchReach(pitch, { level = REACH.level, down = REACH.down, near = REACH.near, far = REACH.far } = {}) {
  const k = Math.max(0, Math.min(1, ((pitch || 0) - level) / Math.max(1e-6, down - level)));
  return far - (far - near) * k;
}

/**
 * The landing point for an exploding ball: what the crosshair points at, pushed out along `dir` (from `from`, the
 * hero's feet) to at least the pitch's reach, and never past `range` (the spell's own — the server clamps the same).
 * point: [x, y, z] (y is left for the caller to re-ground), from: { x, z }, dir: { x, z } (unit).
 */
export function reachAt(point, from, dir, pitch, range, opts = {}) {
  const dx = point[0] - from.x, dz = point[2] - from.z, d = Math.hypot(dx, dz);
  const want = Math.min(range, Math.max(d, pitchReach(pitch, { ...opts, far: Math.min(range, opts.far ?? REACH.far) })));
  if (want <= d + 1e-6) return point;
  const ux = d > 0.3 ? dx / d : dir.x, uz = d > 0.3 ? dz / d : dir.z;
  return [from.x + ux * want, point[1], from.z + uz * want];
}
