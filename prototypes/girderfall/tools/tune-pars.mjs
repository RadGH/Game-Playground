// Girderfall — budgets and star lines for the jobs of chapters 2 and later, from what the test plans spend
// (tests/solutions.mjs, played through the real physics): the budget leaves room for a clumsier plan, two stars
// allow a third more than the plan, three stars a little more than the plan. Chapter 1 keeps its hand-set numbers.
// R2: a job with a machine on site has two plans, the machines and explosives only (BLAST_SOLUTIONS). Both must win;
// the budget leaves room for the dearer one, two stars are in reach of both, three stars of the cheaper.
//   node prototypes/girderfall/tools/tune-pars.mjs [id ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playJob, tools } from '../tests/helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from '../tests/solutions.mjs';
const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'levels.json');
const text = () => readFileSync(FILE, 'utf8'), only = process.argv.slice(2), up = (v, s = 50) => Math.ceil(v / s) * s;
let src = text(); const book = JSON.parse(src); let bad = 0;
for (const job of book.jobs) {
  if (job.chapter === 'first' || (only.length && !only.includes(job.id))) continue;
  const plans = [['plan', SOLUTIONS[job.id]], ...(BLAST_SOLUTIONS[job.id] && BLAST_SOLUTIONS[job.id] !== SOLUTIONS[job.id] ? [['explosives', BLAST_SOLUTIONS[job.id]]] : [])], spends = [];
  for (const [way, plan] of plans) {
    const r = await playJob({ ...job, budget: 1e7 }, plan, { maxSeconds: 60 });
    if (!r.won) { console.log(`${job.id}: the ${way} does NOT win`); bad++; continue; }
    spends.push(r.spent); console.log(`${job.id.padEnd(14)} ${way.padEnd(10)} $${Math.round(r.spent)} in ${Math.round(r.seconds)} s`);
  }
  if (spends.length < plans.length) continue;
  // (never more than the whole kit costs, plus machine / crane time where there is one: the kit is the real limit then)
  const kit = Object.entries(job.tools).reduce((n, [id, c]) => n + c * tools[id].price, 0) + (job.site.cranes || job.site.vehicles ? 10000 : 0);
  const lo = Math.min(...spends), hi = Math.max(...spends), budget = Math.min(kit, up(hi * 1.7 + 300, 100));
  const p0 = Math.min(budget > hi + 100 ? budget - 100 : budget, Math.max(up(lo * 1.35 + 100), up(hi * 1.1 + 50))), par = [p0, Math.min(p0, up(lo * 1.1 + 50))];
  job.budget = budget; job.par = par;
  console.log(`${job.id.padEnd(14)} -> budget $${budget}, two stars $${par[0]}, three $${par[1]}`);
}
if (process.env.GF_PART) writeFileSync(process.env.GF_PART, JSON.stringify(Object.fromEntries(book.jobs.filter(j => only.includes(j.id)).map(({ id, budget, par, parTime, timeFloor, fewTools }) => [id, { budget, par, parTime, timeFloor, fewTools }]))));   // (one of several at once: tools/tune.mjs puts them together)
else writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3]'));
if (bad) process.exit(1);
