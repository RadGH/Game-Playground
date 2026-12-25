// Girderfall — how a replay is paced (owner's bug #327: "The replays are very slow"), and since R4 that it shows the
// WHOLE run (owner 12-25: "sometimes replays don't match what happened"). Pure: the page plays the recorded frames by
// this plan, node tests check it.
//   Real speed overall; slow motion only round the two big moments (the first blast, cut or dropped load, and the first
//   hard crash a little after it). It starts just before the first thing breaks; a machine that drove in before that is
//   shown fast (the lead). It ends when the site has gone still (never cut while things still fall): after `most`
//   seconds of the job it runs fast instead of stopping, so a long collapse is seen to the end in a few seconds.
//   frames: [{ t, events: [{ type, ... }], moving?, extras? }] in time order (`moving`: bodies awake in that frame).
const BIG = e => e.type === 'boom' || e.type === 'ropeCut' || e.type === 'craneLoose';
const CRASH = e => e.type === 'burst' || (e.type === 'impact' && e.power > 0.6) || (e.type === 'fracture' && e.size[0] * e.size[1] * e.size[2] > 1.5);
const STARTS = e => BIG(e) || e.type === 'break' || e.type === 'fracture';
const DRIVING = f => (f.extras?.vehicles || []).some(v => v.throttle || v.steer || v.work || v.busy);
export const LEAD_MOST = 40;            // s of machine driving shown before the first break, at most
export const FAST_WATCH = 6;            // the fast part (lead, and the tail past `most`) takes about this long to watch

export function replayPlan(frames, { most = 22, tail = 3.5 } = {}) {
  const first = frames.find(f => f.events.some(STARTS)) || frames[0], last = frames[frames.length - 1].t;
  const from = Math.max(0, first.t - 0.7);
  const t0 = frames.find(f => f.events.some(BIG))?.t ?? first.t, t1 = frames.find(f => f.t > t0 + 1.2 && f.events.some(CRASH))?.t;
  const slow = [[t0 - 0.15, t0 + 0.9]]; if (t1 != null) slow.push([t1 - 0.25, t1 + 0.7]);
  const lastBig = [...frames].reverse().find(f => f.events.some(e => BIG(e) || CRASH(e)))?.t ?? first.t;
  // still moving: the last frame with more than a couple of bodies awake (old recordings have no count: the big moments decide)
  const lastMove = [...frames].reverse().find(f => (f.moving ?? 0) > 2)?.t ?? 0;
  const end = Math.min(last + 0.6, Math.max(lastBig + tail, lastMove + 0.6));
  const drove = frames.find(f => f.t < from && DRIVING(f))?.t;
  const lead = drove == null ? from : Math.max(drove - 0.3, from - LEAD_MOST, 0);
  const fastFrom = from + most;
  return { from, lead, slow, end, fastFrom, fast: Math.max(3, (end - fastFrom) / FAST_WATCH), leadFast: Math.max(3, (from - lead) / FAST_WATCH) };
}
/** How fast the replay runs at job time t: 1 (real speed), `slowmo` inside a slow window, fast in the lead and the
 *  long tail; times the 1x / 2x choice. */
export const replayRate = (plan, t, slowmo, speed = 1) => (plan.slow.some(([a, b]) => t >= a && t <= b) ? slowmo : t < plan.from ? plan.leadFast ?? 1 : t > (plan.fastFrom ?? Infinity) ? plan.fast : 1) * speed;
/** How long the replay takes to watch (s). */
export function replayLength(plan, slowmo, speed = 1) {
  let t = plan.lead ?? plan.from, n = 0; const dt = 1 / 60;
  while (t < plan.end && n < 1e6) { t += dt * replayRate(plan, t, slowmo, speed); n++; }
  return n * dt;
}

/** Plays recorded frames by a plan: every frame is handed out once, in order, none skipped (the page draws them).
 *  `start()` gives the frames before the replay starts (to be put in place at once), `step(dt)` the frames now due, and
 *  `rest()` whatever is left when the replay is skipped or ends, so the picture always ends on the run's last frame. */
export function replayCursor(frames, plan, { slowmo = 0.35, speed = 1 } = {}) {
  const c = { i: 0, t: plan.lead ?? plan.from, last: plan.lead ?? plan.from, speed, plan };
  c.start = () => { const out = []; while (c.i < frames.length && frames[c.i].t < c.t) out.push(frames[c.i++]); return out; };
  c.rate = () => replayRate(plan, c.t, slowmo, c.speed);
  c.step = dt => { const rate = c.rate(); c.t += dt * rate; const out = []; while (c.i < frames.length && frames[c.i].t <= c.t) out.push(frames[c.i++]); return { frames: out, rate }; };
  c.rest = () => { const out = frames.slice(c.i); c.i = frames.length; return out; };
  c.done = () => c.t >= plan.end;
  return c;
}
