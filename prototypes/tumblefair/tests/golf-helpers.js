// Shared bits for the golf minigame tests (putt-party, haunted-hole, chip-in). Not a test file itself.
// puttBot: a player that looks ahead with the real physics (golf-kit simulatePutt, the same aim help the sim applies),
// picks the shot that ends nearest the cup, then aims with the stick, holds A for the right number of ticks and lets go.
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { simulatePutt, puttSpeed, charge, assistYaw, clearLine, powerFor } from '../js/games/golf-kit.js';
import { ST } from '../js/games/golf-putt.js';

/** The best putt from (x, z) on hole H at course time t: { yaw, k } (k = ticks to hold A). `sloppy` (0..1) misses on purpose. */
export function bestPutt(H, L, x, z, t, sloppy = 0) {
  const course = { ...H.course, cup: H.course.cup || { x: H.cup.x, z: H.cup.z, r: L.cupR, cap: L.cap } };
  const kMax = Math.round(L.period / 2 / DT);
  let best = null;
  // a clear, flat-ish straight line: just roll it the distance (cheap); otherwise look ahead over a sweep of shots
  if (!sloppy && !(H.course.spinners || []).length && !(H.course.slopes || []).length && clearLine(course, x, z, H.cup.x, H.cup.z)) {
    const yaw = Math.atan2(H.cup.x - x, H.cup.z - z), want = powerFor(Math.hypot(H.cup.x - x, H.cup.z - z) + 0.15, L.max);
    let k = 1; while (k < kMax && charge((k + 1) * DT, L.period) <= want) k++;
    const lo = charge(k * DT, L.period), hi = charge((k + 1) * DT, L.period);
    if (Math.abs(hi - want) < Math.abs(lo - want) && k < kMax) k++;
    const r = simulatePutt(course, x, z, yaw, puttSpeed(charge(k * DT, L.period), L.max), t, 10);
    if (r.in || Math.hypot(r.x - H.cup.x, r.z - H.cup.z) < 0.8) return { d: r.in ? -1 : 0, yaw, k };
  }
  const tryShot = (yaw, k, aim) => {
    const r = simulatePutt(course, x, z, aim, puttSpeed(charge(k * DT, L.period), L.max), t + (k + 1) * DT, 8);
    const d = r.in ? -1 + k * 0.001 : Math.hypot(r.x - H.cup.x, r.z - H.cup.z);
    if (!best || d < best.d) best = { d, yaw, k };
  };
  const sweep = yaw => { const aim = assistYaw(course, x, z, yaw, [H.cup], L.help); for (let k = 1; k <= kMax; k++) tryShot(yaw, k, aim); };
  for (let a = 0; a < 36; a++) sweep(a * Math.PI * 2 / 36);
  const y0 = best.yaw;
  for (let s = -4; s <= 4; s++) if (s) sweep(y0 + s * 1.25 * Math.PI / 180);
  if (sloppy) best = { ...best, yaw: best.yaw + sloppy * 0.5, k: Math.max(1, best.k - 2) };
  return best;
}
/** A bot for every pid in `pids`: returns () => { pid: input }. */
export function puttBot(g, pids, { sloppy = 0 } = {}) {
  const plan = new Map(), L = g.init().level;
  return () => {
    const out = {}, H = g._debug.hole();
    for (const pid of pids) {
      const s = g._debug.player(pid);
      if (!H || g._debug.phase() !== 'play' || s.st !== ST.aim || !s.ball.still) { plan.delete(pid); out[pid] = { mx: 0, mz: 0, b: 0 }; continue; }
      let p = plan.get(pid);
      if (!p) { p = { ...bestPutt(H, L, s.ball.x, s.ball.z, g._debug.t(), sloppy), n: 0 }; plan.set(pid, p); }
      const mx = Math.sin(p.yaw), mz = Math.cos(p.yaw);
      if (p.n < p.k) { p.n++; out[pid] = { mx, mz, b: IN.A }; }
      else { out[pid] = { mx, mz, b: 0 }; plan.delete(pid); }
    }
    return out;
  };
}
