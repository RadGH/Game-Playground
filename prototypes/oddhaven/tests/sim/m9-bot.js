// A stand-in for a person with a phone: walks to what the prompt says and presses the button, through the same commands a browser sends. Shared by the node tests and the knob audit.
import { targetOf, stepName } from '../../js/sim/law.js';
export const realData = null;
/** Move a held person towards a point at a run. */
export function walkTo(sim, who, x, z, pace = 5.2) {
  const p = sim.state.people[who], H = p.hold, d = Math.hypot(x - H.x, z - H.z), m = Math.min(d, pace / 4), nx = d ? H.x + (x - H.x) / d * m : H.x, nz = d ? H.z + (z - H.z) / d * m : H.z;
  return { kind: 'pos', people: [[who, Math.round(nx * 100) / 100, Math.round(nz * 100) / 100, Math.atan2(x - H.x, z - H.z)]] };
}
/** One tick of a player officer on the call they hold. Returns false when they hold none. */
export function officerTick(sim, who, { how = 'ticket', pace = 14 } = {}) {
  const c = sim.context, p = sim.state.people[who], C = p.beat ? sim.state.law.calls.find(x => x.id === p.beat.id) : null;
  if (!C) { sim.tick(); return false; }
  const at = targetOf(c, C), st = stepName(c, C), cmds = [], H = p.hold, d = Math.hypot(at.x - H.x, at.z - H.z), reach = st === 'catch' ? 1.5 : 2.4;
  if (d > reach) cmds.push(walkTo(sim, who, at.x, at.z, pace));
  else if (st === 'pull') { const r = sim.state.live.find(q => q.driver === who); if (r && !r.siren) cmds.push({ kind: 'law', who, verb: 'lights' }); } else if (st !== 'stand') cmds.push({ kind: 'law', who, verb: 'step', how, q: 0.9 });
  sim.tick(cmds);
  return true;
}
/** One tick of a player at a rift: run at the nearest monster, hit it, burst when two are close, dodge what is coming at them, seal it at the end. */
export function fighterTick(sim, who, { dodge = true } = {}) {
  const c = sim.context, s = sim.state, p = s.people[who], H = p.hold, F = p.fg, cmds = [];
  if (!F || F.down) { sim.tick(); return; }
  const R = s.rifts.list.find(q => q.id === F.r); if (!R) { sim.tick(); return; }
  if (R.st === 'seal') { const d = Math.hypot(R.x - H.x, R.z - H.z); if (d > 2) cmds.push(walkTo(sim, who, R.x, R.z)); else if (s.t >= F.a) cmds.push({ kind: 'fight', who, verb: 'seal', q: 0.9 }); sim.tick(cmds); return; }
  if (!R.M.length) { sim.tick(); return; }
  let best = null, d = 1e9, threat = null;
  for (const M of R.M) { const e = Math.hypot(M.x - H.x, M.z - H.z); if (e < d) { d = e; best = M; } if (M.st === 'wind' && M.tg === who && M.t - s.t <= 1) threat = M; }
  if (dodge && threat && s.t >= F.d) cmds.push({ kind: 'fight', who, verb: 'dodge' });
  else if (s.t >= F.s && R.M.filter(M => Math.hypot(M.x - H.x, M.z - H.z) <= 3).length >= 2) cmds.push({ kind: 'fight', who, verb: 'skill' });
  else if (d <= c.k.rifts.basicReach - 0.2) { if (s.t >= F.a) cmds.push({ kind: 'fight', who, verb: 'hit' }); } else cmds.push(walkTo(sim, who, best.x, best.z));
  sim.tick(cmds);
}
