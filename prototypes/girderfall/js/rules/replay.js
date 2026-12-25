// Girderfall — how a replay is paced (owner's bug #327: "The replays are very slow"). Pure: the page plays the recorded
// frames by this plan, node tests check it. Real speed overall; slow motion only round the two big moments (the first
// blast, cut or dropped load, and the first hard crash a little after it); it starts just before the first thing
// breaks and stops a few seconds after the last big moment, never longer than `most` seconds of the job.
//   frames: [{ t, events: [{ type, ... }] }] in time order.
const BIG = e => e.type === 'boom' || e.type === 'ropeCut' || e.type === 'craneLoose';
const CRASH = e => e.type === 'burst' || (e.type === 'impact' && e.power > 0.6) || (e.type === 'fracture' && e.size[0] * e.size[1] * e.size[2] > 1.5);
const STARTS = e => BIG(e) || e.type === 'break' || e.type === 'fracture';

export function replayPlan(frames, { most = 22, tail = 3.5 } = {}) {
  const first = frames.find(f => f.events.some(STARTS)) || frames[0];
  const from = Math.max(0, first.t - 0.7);
  const t0 = frames.find(f => f.events.some(BIG))?.t ?? first.t, t1 = frames.find(f => f.t > t0 + 1.2 && f.events.some(CRASH))?.t;
  const slow = [[t0 - 0.15, t0 + 0.9]]; if (t1 != null) slow.push([t1 - 0.25, t1 + 0.7]);
  const lastBig = [...frames].reverse().find(f => f.events.some(e => BIG(e) || CRASH(e)))?.t ?? first.t;
  return { from, slow, end: Math.min(frames[frames.length - 1].t + 0.6, lastBig + tail, from + most) };
}
/** How fast the replay runs at job time t: 1 (real speed) or `slowmo` inside a slow window, times the 1x / 2x choice. */
export const replayRate = (plan, t, slowmo, speed = 1) => (plan.slow.some(([a, b]) => t >= a && t <= b) ? slowmo : 1) * speed;
/** How long the replay takes to watch (s). */
export function replayLength(plan, slowmo, speed = 1) {
  let t = plan.from, n = 0; const dt = 1 / 60;
  while (t < plan.end && n < 1e6) { t += dt * replayRate(plan, t, slowmo, speed); n++; }
  return n * dt;
}
