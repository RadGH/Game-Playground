// Shared helpers for the Knockabout sim tests (node --test). Not a test file itself.
import { createMatch } from '../js/sim/match.js';

export const DT = 1 / 60;

/** A match with no intro, ready to fight. Fighters can be placed by hand with place(). */
export function quickMatch(opts = {}) {
  const m = createMatch(Object.assign({
    arena: 'the-ring', mode: 'versus', seed: 7,
    players: [{ pid: 1 }, { pid: 2 }],
  }, opts, { tuning: Object.assign({}, opts.tuning || {}, { rules: Object.assign({ introSecs: 0.02 }, (opts.tuning || {}).rules || {}) }) }));
  run(m, 3);
  m.events.length = 0;
  return m;
}

export const F = (m, pid) => m.fighters.find((f) => f.pid === pid);

/** Put a fighter at (x, z) on the floor, facing yaw. */
export function place(m, pid, x, z, yaw = 0, y = 0) { F(m, pid).spawn([x, y, z], yaw); }

/** Step n frames. `inputs` = { pid: input | (frame) => input }. */
export function run(m, n, inputs = {}) {
  for (let i = 0; i < n; i++) {
    for (const [pid, inp] of Object.entries(inputs)) m.input(+pid, typeof inp === 'function' ? inp(i) : inp);
    m.step(DT);
  }
}

/** Drain events, optionally only one kind. */
export function drain(m, kind) {
  const ev = m.events.splice(0);
  return kind ? ev.filter((e) => e.e === kind) : ev;
}

/** Walk-toward input for pid a to stay `dist` from pid b. */
export function chase(m, a, b, dist = 1.0) {
  return () => {
    const p = F(m, a).torso.position, q = F(m, b).torso.position;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    return d > dist ? { mx: dx / d, mz: dz / d } : {};
  };
}
