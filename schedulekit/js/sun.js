// Schedule Kit — the pure half of the 3D town (js/view3d.js): the clock's sun and the poses drawn from the people.
// No three.js (node tests: tests/view3d.test.mjs).

/** The sun at a minute of the day (pure; tests/view3d.test.mjs): direction (up = +y), how much day (0 night … 1). */
export function sunAt(minute) {
  const h = ((minute / 60) % 24 + 24) % 24, a = (h - 6) / 12 * Math.PI;          // 06:00 rises in the east, 18:00 sets west
  const y = Math.sin(a), x = -Math.cos(a), z = 0.35;
  const L = Math.hypot(x, y, z), day = Math.max(0, Math.min(1, (y + 0.08) / 0.3));
  return { dir: [x / L, y / L, z / L], day, height: y };
}
/** The poses folk3d draws from the Schedule Kit's people (inside = hidden). */
export const posesOf = people => people.map(p => ({ x: p.x, z: p.z, heading: p.heading, moving: !!p.moving, hidden: !!p.inside, speed: p.speed || 1.3 }));

