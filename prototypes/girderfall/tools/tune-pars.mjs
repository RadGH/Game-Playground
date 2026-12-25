// Girderfall — budgets and star lines for the jobs of chapters 2 and later, from what the test plans spend
// (tests/solutions.mjs, played through the real physics): the budget leaves room for a clumsier plan, two stars
// allow a third more than the plan, three stars a little more than the plan. Chapter 1 keeps its hand-set numbers.
//   node prototypes/girderfall/tools/tune-pars.mjs [id ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playJob, tools } from '../tests/helpers.mjs';
import { SOLUTIONS } from '../tests/solutions.mjs';
const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'levels.json');
const text = () => readFileSync(FILE, 'utf8'), only = process.argv.slice(2), up = (v, s = 50) => Math.ceil(v / s) * s;
let src = text(); const book = JSON.parse(src); let bad = 0;
for (const job of book.jobs) {
  if (job.chapter === 'first' || (only.length && !only.includes(job.id))) continue;
  const r = await playJob({ ...job, budget: 1e7 }, SOLUTIONS[job.id], { maxSeconds: 60 });
  if (!r.won) { console.log(`${job.id}: the plan does NOT win`); bad++; continue; }
  // (never more than the whole kit costs, plus crane time where there is a crane: the kit is the real limit then)
  const kit = Object.entries(job.tools).reduce((n, [id, c]) => n + c * tools[id].price, 0) + (job.site.cranes || job.site.vehicles ? 10000 : 0);
  const spent = r.spent, budget = Math.min(kit, up(spent * 1.7 + 300, 100)), p0 = Math.min(budget > spent + 100 ? budget - 100 : budget, up(spent * 1.35 + 100)), par = [p0, Math.min(p0, up(spent * 1.1 + 50))];
  job.budget = budget; job.par = par;
  console.log(`${job.id.padEnd(14)} plan $${Math.round(spent)} in ${Math.round(r.seconds)} s -> budget $${budget}, two stars $${par[0]}, three $${par[1]}`);
}
writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3]'));
if (bad) process.exit(1);
