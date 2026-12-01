// Biome Styles — the pure maths behind walking the ranger round a biome and the two hero cameras (third person, first
// person). No three.js, no DOM: tested in node (tests/play.test.mjs).
//
// Smoothness rules (owner: jittery cameras are a recurring bug — lessons rule 51, H3):
//   • every follow eases with 1 - exp(-k·dt) (dampK) — the same result at 30, 60 or 144 frames a second;
//   • the hero moves first, then the camera, in the same frame, from the same positions;
//   • nothing here rounds a position to a pixel or a grid.

/** The share of the gap a follow closes this frame: 1 - e^(-k·dt). Frame-rate independent. */
export const dampK = (k, dt) => 1 - Math.exp(-k * Math.max(0, dt));
/** Ease `cur` toward `target` at rate k (per second). */
export const damp = (cur, target, k, dt) => cur + (target - cur) * dampK(k, dt);
/** An angle into -π..π. */
export const wrapAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
/** Ease an angle toward another the short way round. */
export const dampAngle = (cur, target, k, dt) => cur + wrapAngle(target - cur) * dampK(k, dt);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A stick reading with a round dead zone, rescaled so just past the dead zone is ~0 and the rim is 1. */
export function deadzone(x, y, dz = 0.18) {
  const m = Math.hypot(x, y);
  if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m;
  return [x * k, y * k];
}

/**
 * Keys held → { fwd, side, run }: fwd +1 = away from the camera (W / ↑), side +1 = to the camera's right (D / →).
 * A diagonal is no faster than straight on. `keys` is a Set of KeyboardEvent.code values.
 */
export function keyMove(keys) {
  const on = (...c) => c.some(k => keys.has(k));
  let fwd = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0);
  let side = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0);
  const m = Math.hypot(fwd, side); if (m > 1) { fwd /= m; side /= m; }
  return { fwd, side, run: on('ShiftLeft', 'ShiftRight') };
}

/**
 * A gamepad (standard mapping) → { fwd, side, lookX, lookY, runPress, swapPress }. Left stick moves (up = forward),
 * right stick looks, a click of the left stick (button 10) toggles running, Y / triangle (button 3) swaps the view.
 */
export function padRead(axes = [], buttons = [], dz = 0.18) {
  const [lx, ly] = deadzone(axes[0] || 0, axes[1] || 0, dz), [rx, ry] = deadzone(axes[2] || 0, axes[3] || 0, dz);
  const b = i => !!(buttons[i] && (buttons[i].pressed || buttons[i].value > 0.5));
  return { fwd: -ly, side: lx, lookX: rx, lookY: ry, runPress: b(10), swapPress: b(3) };
}

/**
 * The camera looks along yaw (0 = toward -z). fwd / side (camera-relative) → a world direction (x, z), length ≤ 1.
 * Camera right at yaw 0 is +x (lessons rule 55d: check A / D on screen).
 */
export function moveWorld(fwd, side, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  // forward (−sin yaw, −cos yaw), right (cos yaw, −sin yaw)
  return [-s * fwd + c * side, -c * fwd - s * side];
}
/** The yaw a direction (x, z) faces, in the same convention (yaw 0 = toward -z). */
export const yawOf = (x, z) => Math.atan2(-x, -z);

/**
 * Push a circle of radius r at (x, z) out of every collider circle { x, z, r } it overlaps (a slide along trunks and
 * rocks, not a stop). A few passes settle a spot between two colliders. Returns [x, z].
 */
export function pushOut(x, z, r, cols, passes = 6) {
  // all overlaps push at once (summed), so two rocks pressing from opposite sides squeeze the body out sideways
  // instead of passing it back and forth
  for (let p = 0; p < passes; p++) {
    let sx = 0, sz = 0, n = 0;
    for (const c of cols) {
      const dx = x - c.x, dz = z - c.z, R = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-6) { sx += R; n++; continue; }
      sx += dx / d * (R - d); sz += dz / d * (R - d); n++;
    }
    if (!n) break;
    x += sx; z += sz;
  }
  return [x, z];
}

/** Keep (x, z) inside a square of half-size h round (cx, cz). */
export const keepIn = (x, z, h, cx = 0, cz = 0) => [clamp(x, cx - h, cx + h), clamp(z, cz - h, cz + h)];

/**
 * How far a third-person camera may sit from its pivot along `dir` (unit vector, pivot → camera) before it would be
 * inside a tree trunk / rock (colliders: vertical cylinders { x, z, r, h } standing on the ground) or under the
 * ground. Returns a distance ≤ max (never below `min`). `pad` keeps the lens that far off any surface.
 */
export function boomLength(pivot, dir, max, cols, groundAt, { pad = 0.25, min = 0.5, steps = 24, lift = 0.3 } = {}) {
  let best = max;
  const [px, py, pz] = pivot, [dx, dy, dz] = dir;
  // trunks and rocks: 2D ray against each circle grown by pad, hit counts only below the collider's top
  const hx = Math.hypot(dx, dz);
  if (hx > 1e-6) {
    const ux = dx / hx, uz = dz / hx;
    for (const c of cols) {
      const R = c.r + pad, ox = px - c.x, oz = pz - c.z;
      const b = ox * ux + oz * uz, cc = ox * ox + oz * oz - R * R;
      if (cc <= 0) continue;                         // pivot already inside (the hero brushing a trunk): ignore it
      const disc = b * b - cc; if (disc < 0) continue;
      const tH = -b - Math.sqrt(disc); if (tH < 0) continue;   // horizontal distance to the circle
      const t = tH / hx; if (t >= best) continue;
      const y = py + dy * t, base = groundAt ? groundAt(c.x, c.z) : 0;
      if (y <= base + (c.h ?? 3) + pad) best = t;
    }
  }
  // the ground: march out, stop where the lens would dip under it
  if (groundAt) {
    for (let i = 1; i <= steps; i++) {
      const t = best * i / steps, y = py + dy * t;
      if (y < groundAt(px + dx * t, pz + dz * t) + lift) {
        // step back to where it was still above (a fine search between the last two samples)
        let lo = best * (i - 1) / steps, hi = t;
        for (let j = 0; j < 6; j++) { const m = (lo + hi) / 2; if (py + dy * m < groundAt(px + dx * m, pz + dz * m) + lift) hi = m; else lo = m; }
        best = lo; break;
      }
    }
  }
  return Math.max(min, Math.min(max, best));
}

/**
 * The boom eases OUT slowly (k out) but comes IN at once when something is in the way — a camera that eases in would
 * sit inside the tree for a few frames. Returns the new length.
 */
export const boomFollow = (cur, want, dt, kOut = 4) => (want < cur ? want : damp(cur, want, kOut, dt));

/** Third-person camera offset from the pivot for yaw / pitch (pitch > 0 = above, looking down). Unit vector. */
export function orbitDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
}

/**
 * Keep animals apart: every pair closer than the sum of their radii is pushed apart, half each (a body marked
 * `fixed` — the hero — doesn't move, the other takes all of it). bodies: [{ x, z, r, fixed? }], changed in place.
 */
export function separate(bodies) {
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j], dx = b.x - a.x, dz = b.z - a.z, R = a.r + b.r, d2 = dx * dx + dz * dz;
    if (d2 >= R * R || (a.fixed && b.fixed)) continue;
    const d = Math.sqrt(d2) || 1e-3, push = R - d, nx = d2 > 1e-9 ? dx / d : 1, nz = d2 > 1e-9 ? dz / d : 0;
    const wa = a.fixed ? 0 : b.fixed ? 1 : 0.5, wb = 1 - wa;
    a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * wb; b.z += nz * push * wb;
  }
  return bodies;
}

/** First-person head bob for a walk phase (radians, 2 steps per cycle) and amount 0..1: [side, up] in metres. */
export const headBob = (phase, amount, size = 0.035) => [Math.sin(phase) * size * 0.55 * amount, -Math.abs(Math.cos(phase)) * size * amount + size * 0.5 * amount];
