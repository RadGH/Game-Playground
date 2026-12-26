// Girderfall R5 — play Act 2's test plans (both ways on a machine job) with an open budget and print what each does:
// won or not, the goals, money spent, time. For tuning the sites and the plans before tune-pars / tune-times.
//   node prototypes/girderfall/tools/try-act2.mjs [id ...]
import { jobs, playJob } from '../tests/helpers.mjs';
import { MACHINE_SOLUTIONS, BLAST_SOLUTIONS, SOLUTIONS } from '../tests/solutions.mjs';
const only = process.argv.slice(2);
for (const job of jobs.filter(j => j.act === 2 && (!only.length || only.includes(j.id)))) {
  const ways = job.site.vehicles ? [['machine', MACHINE_SOLUTIONS[job.id]], ['blast', BLAST_SOLUTIONS[job.id]]] : [['plan', SOLUTIONS[job.id]]];
  for (const [way, plan] of ways) {
    if (!plan) { console.log(`${job.id.padEnd(15)} ${way.padEnd(8)} NO PLAN`); continue; }
    const t0 = Date.now();
    try {
      const r = await playJob({ ...job, budget: 1e7, tools: Object.fromEntries(Object.entries(job.tools).map(([k, v]) => [k, v])) }, plan, { maxSeconds: 60 });
      const goals = r.verdict.goals.map(g => `${g.building}:${g.met ? 'ok' : g.failed ? 'WRECKED' : Math.round(g.value * 100) / 100}`).join(' ');
      console.log(`${job.id.padEnd(15)} ${way.padEnd(8)} ${r.won ? 'WON ' : 'no  '} $${Math.round(r.spent)} ${Math.round(r.seconds)}s sim ${Math.round((Date.now() - t0) / 1000)}s  ${goals}  used ${JSON.stringify(r.used)}`);
    } catch (e) { console.log(`${job.id.padEnd(15)} ${way.padEnd(8)} ERROR ${String(e.message).slice(0, 160)}`); }
  }
}
