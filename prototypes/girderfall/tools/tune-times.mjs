// Girderfall — the par time, the time floor and the "few explosives" line of every job (R5 scoring), from what the test
// plans do through the real physics (tests/solutions.mjs: both ways on a machine job). Budgets and star lines are NOT
// touched (tools/tune-pars.mjs sets those): only `parTime`, `timeFloor` and `fewTools`.
//   parTime   (s) the slower way's own time, plus 20 s to look and 2 s for each explosive placed, and a tenth more
//             (rounded up to 5 s): at par a run keeps 2/3 of the speed points, at half of it all of them
//   timeFloor (s) 0.6 x the quicker way's time: the leaderboard refuses anything faster (no run can beat the physics)
//   fewTools  the fewest explosives a plan used, a quarter more (at least 1): at or under it, the "few explosives" bonus
//   node prototypes/girderfall/tools/tune-times.mjs [id ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playJob } from '../tests/helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from '../tests/solutions.mjs';
import { SCORING } from '../js/rules/score.js';
const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'levels.json');
const only = process.argv.slice(2), up5 = v => Math.ceil(v / 5) * 5;
const book = JSON.parse(readFileSync(FILE, 'utf8'));
book.scoring = SCORING;                                            // (the leaderboard server scores with these same numbers)
for (const job of book.jobs) {
  if (only.length && !only.includes(job.id)) continue;
  const plans = [SOLUTIONS[job.id], ...(BLAST_SOLUTIONS[job.id] && BLAST_SOLUTIONS[job.id] !== SOLUTIONS[job.id] ? [BLAST_SOLUTIONS[job.id]] : [])], runs = [];
  for (const plan of plans) {
    const r = await playJob({ ...job, budget: 1e7 }, plan, { maxSeconds: 60 });
    if (!r.won) { console.log(`${job.id}: a plan does NOT win`); continue; }
    const ex = (r.used.charge || 0) + (r.used.cutter || 0) + (r.used.blast || 0);
    runs.push({ t: r.seconds, ex });
  }
  if (!runs.length) continue;
  job.parTime = up5(Math.max(...runs.map(r => r.t + 20 + 2 * r.ex)) * 1.1);
  job.timeFloor = Math.max(3, Math.floor(Math.min(...runs.map(r => r.t)) * 0.6));
  const ex = runs.map(r => r.ex).filter(n => n > 0);
  job.fewTools = ex.length ? Math.max(1, Math.ceil(Math.min(...ex) * 1.25)) : 1;
  console.log(`${job.id.padEnd(14)} ${runs.map(r => `${Math.round(r.t)} s / ${r.ex} explosives`).join(', ')} -> par ${job.parTime} s, floor ${job.timeFloor} s, few ${job.fewTools}`);
}
if (process.env.GF_PART) writeFileSync(process.env.GF_PART, JSON.stringify(Object.fromEntries(book.jobs.filter(j => only.includes(j.id)).map(({ id, budget, par, parTime, timeFloor, fewTools }) => [id, { budget, par, parTime, timeFloor, fewTools }]))));   // (one of several at once: tools/tune.mjs puts them together)
else writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3]'));
