// The pure flight maths of Fan of Knives' thrown knives (render/knife-fan.js draws them; tests/world/knife-fan.test.mjs
// checks them in node without three.js). Report #271.

/** The flight of one knife `t` s after the throw: metres out along its spoke and its size share (pure: tests). */
export function knifeFlight(t, { radius, seconds, fadeSeconds = 0.12 }) {
  const speed = radius / Math.max(0.05, seconds), d = Math.min(radius, speed * t), over = Math.max(0, t - radius / speed);
  const size = over > 0 ? Math.max(0, 1 - over / fadeSeconds) : Math.min(1, 0.4 + t * 12);
  return { d, size, gone: over > fadeSeconds };
}
/** The spokes of a fan: n headings spaced evenly round a full circle from `facing`. */
export const spokes = (n, facing = 0) => Array.from({ length: n }, (_, i) => facing + (i / n) * Math.PI * 2);
