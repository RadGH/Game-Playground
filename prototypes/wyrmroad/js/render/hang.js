// Things that HANG (R5, lead 2026-12-16: "hip props sway with the hips at a fixed offset — give them a proper hang"):
// a focus, censer, tome or lantern worn at the hip, and the belt lantern of the story scenes. Each hangs from a point
// that rides with the hip bone and swings under it as a damped pendulum in two planes (forward / back and side to side),
// pushed by how that point speeds up, slows down and turns — so a walk sets it swaying, a roll flings it, a stop lets it
// settle back to straight down. It never takes the hip's own tilt (a prop pinned to the pelvis rocked with every step).
// Pure maths (no three.js): the caller gives the hang point in world space and the body's facing each frame.
//
//   const sw = createSwing({ length: 0.25 })
//   sw.step(dt, [x, y, z], yaw) → { fwd, side }   radians: tip toward the body's front (+) / its left side (+)
//   sw.reset()                                  next step starts at rest (a body pulled from the pool, a teleport)

const G = 9.81;

/** A two-plane damped pendulum driven by its hang point's acceleration (body frame: +z ahead, +x its left). */
export function createSwing({ length = 0.25, damping = 3.2, max = 1.0, push = 1 } = {}) {
  let last = null, vel = null, fwd = 0, side = 0, wf = 0, ws = 0;
  const acc = [0, 0, 0];
  return {
    get angles() { return { fwd, side }; },
    reset() { last = null; vel = null; fwd = side = wf = ws = 0; },
    step(dt, p, yaw = 0) {
      if (!(dt > 0)) return { fwd, side };
      dt = Math.min(dt, 1 / 20);
      if (!last) { last = [p[0], p[1], p[2]]; vel = [0, 0, 0]; return { fwd, side }; }
      const v = [(p[0] - last[0]) / dt, (p[1] - last[1]) / dt, (p[2] - last[2]) / dt];
      last = [p[0], p[1], p[2]];
      // a jump in place (a teleport, a respawn): start again at rest
      if (Math.hypot(v[0], v[1], v[2]) > 25) { vel = [0, 0, 0]; fwd = side = wf = ws = 0; return { fwd, side }; }
      for (let i = 0; i < 3; i++) { const a = (v[i] - vel[i]) / dt; acc[i] += (a - acc[i]) * Math.min(1, dt * 30); vel[i] = v[i]; }
      // the point's acceleration in the body's frame: forward (+z) and left (+x)
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const aF = acc[0] * s + acc[2] * c, aS = acc[0] * c - acc[2] * s;
      const g = G + Math.max(-G * 0.6, acc[1]);            // falling feels lighter, a bounce heavier
      // θ'' = −(g/L) sin θ − (a/L) cos θ − c θ'   (a point that speeds up forward leaves the weight behind)
      wf += (-(g / length) * Math.sin(fwd) - push * (aF / length) * Math.cos(fwd) - damping * wf) * dt;
      ws += (-(g / length) * Math.sin(side) - push * (aS / length) * Math.cos(side) - damping * ws) * dt;
      fwd = Math.max(-max, Math.min(max, fwd + wf * dt));
      side = Math.max(-max, Math.min(max, side + ws * dt));
      return { fwd, side };
    },
  };
}
