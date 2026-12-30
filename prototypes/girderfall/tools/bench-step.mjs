// Girderfall R7 — what one physics step costs in the worst seconds of the heavy jobs, and what the bookkeeping round it
// costs (stats, poses, extras: sent to the page). node prototypes/girderfall/tools/bench-step.mjs [id ...]
import { jobs, newSim, siteOf } from '../tests/helpers.mjs';
import { playJob } from '../tests/helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from '../tests/solutions.mjs';
const over = Object.fromEntries(process.argv.slice(2).filter(a => a.includes('=')).map(a => { const [k, v] = a.split('='); return [k, Number(v)]; })), args = process.argv.slice(2).filter(a => !a.includes('='));   // (tuning=number tries a value)
const ids = args.length ? args : ['tower', 'mill', 'stad-park', 'sky-fall', 'power-off', 'down-supertall', 'mach-fleet'];
for (const id of ids) {
  const job = jobs.find(j => j.id === id), plan = BLAST_SOLUTIONS[id] || SOLUTIONS[id], t = [], side = []; let n = 0, most = 0;
  const r = await playJob({ ...job, budget: 1e7 }, plan, { maxSeconds: 12, over, onSim: sim => { const s0 = sim.step; sim.step = () => { const a = performance.now(); s0(); const b = performance.now(); t.push(b - a); most = Math.max(most, sim.state.awakeJoints || 0); if (++n % 2 === 0) { sim.poses(); sim.extras(); if (n % 12 === 0) { sim.stats(); void sim.counts; } side.push(performance.now() - b); } }; } });
  const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)];
  let worst = 0, sum = 0; for (let i = 0; i < t.length; i++) { sum += t[i]; if (i >= 60) sum -= t[i - 60]; worst = Math.max(worst, sum); }
  console.log(`${id.padEnd(16)} step median ${q(t, .5).toFixed(2)}  p95 ${q(t, .95).toFixed(2)}  p99 ${q(t, .99).toFixed(2)}  max ${Math.max(...t).toFixed(1)} ms; busiest second ${worst.toFixed(0)} ms of work; bookkeeping p95 ${q(side, .95).toFixed(2)} max ${Math.max(...side).toFixed(1)} ms; ${r.won ? 'won' : 'NOT won'}, most joints awake ${most}`);
}
