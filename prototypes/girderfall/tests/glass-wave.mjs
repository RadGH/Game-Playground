// R5 (owner 12-25: "most all the glass breaks instantly. To be realistic it should travel in a wave"): when the panes of
// a falling high-rise break, measured from the sim's own events. Prints, per job, how many panes broke, the busiest
// tenth of a second (share of all), and the time from the first 10 % to 90 % of them.
//   node prototypes/girderfall/tests/glass-wave.mjs [id ...]
import { jobs, playJob } from './helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from './solutions.mjs';
export async function glassTimes(job, plan) {
  const times = [], log = []; let slabs = null;
  await playJob(job, plan, { maxSeconds: 30, onSim: sim => { sim.state.glassLog = log; const step = sim.step; sim.step = () => { const E0 = sim.state.events, n0 = E0.length; step(); const E = sim.state.events; for (let i = E === E0 ? n0 : 0; i < E.length; i++) if (E[i].type === 'shatter') times.push(sim.time); if (sim.state.steps % 120 === 0) slabs = bigSlabs(sim); }; } });
  return Object.assign(times, { log, slabs });
}
export const hist = t => { const h = {}; for (const x of t) { const k = Math.floor(x * 2) / 2; h[k] = (h[k] || 0) + 1; } return Object.entries(h).filter(([, n]) => n >= 10).map(([k, n]) => `${k}:${n}`).join(' '); };
/** Whole flat pieces lying in the rubble (owner #R5-8): concrete over 25 m2 that has left its place. */
export const bigSlabs = sim => { let n = 0, seg = 0; for (const pc of sim.state.pieces.values()) { if (pc.m !== 'concrete') continue; const s = [...pc.size].sort((a, b) => a - b), p = sim.pieceAt(pc.id)?.at; if (!p || (pc.home && Math.hypot(p[0] - pc.home[0], p[1] - pc.home[1], p[2] - pc.home[2]) < 2)) continue; if (pc.tag === 'segment') seg++; else if (s[1] * s[2] > 25 && s[0] < s[1] * 0.05) n++; } return { slabs: n, segments: seg }; };
export function spread(times) {
  const t = [...times].sort((a, b) => a - b), n = t.length; if (!n) return { n: 0 };
  let peak = 0; for (let i = 0, j = 0; i < n; i++) { while (t[i] - t[j] > 0.1) j++; peak = Math.max(peak, i - j + 1); }
  return { n, peak: peak / n, p10_90: t[Math.floor(n * 0.9)] - t[Math.floor(n * 0.1)], first: t[0], last: t[n - 1] };
}
if (import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['sky-harbour', 'sky-crown', 'sky-fall'];
  for (const id of ids) { const job = jobs.find(j => j.id === id); const tt = await glassTimes(job, BLAST_SOLUTIONS[id] || SOLUTIONS[id]), s = spread(tt), why = {}; for (const [, w] of tt.log) why[w] = (why[w] || 0) + 1; s.why = why; s.hist = hist(tt); s.left = tt.slabs; console.log(id.padEnd(14), JSON.stringify(s, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v)); }
}
