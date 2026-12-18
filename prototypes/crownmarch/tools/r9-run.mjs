#!/usr/bin/env node
// R9: a bot empire to the Bright Age (age 20) on the real economy — the R5 run (tools/r5-run.mjs) to the full ladder:
// the age timeline, research (the tech lines too), power (plants built ahead of need, cuts), every unlock of ages 13–20
// built or trained (the collector), the wonders fired, worst step, errors. Default: the R5 conditions (no war bands, no
// quests or random events: what the economy alone takes); --normal = the full game at Normal (war bands, events).
//   node prototypes/crownmarch/tools/r9-run.mjs [--mins 360] [--seed 3] [--normal] [--json out.json]
import { writeFileSync } from 'node:fs';
import { runR5 } from './r5-run.mjs';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const normal = args.includes('--normal');
const r = await runR5({ mins: +flag('--mins', 360), seed: +flag('--seed', 3), cap: 20, tour: +flag('--tour', 25), r7: normal, T: normal ? {} : { waves: 0, difficulty: 0 } });
const late = r.list.filter(x => x.age >= 13);
const out = { conditions: normal ? 'Normal, war bands and events' : 'economy (no war bands, quests or events)', secs: r.secs, gameMins: r.gameMins, worstStepMs: r.worstStepMs, worstAt: r.worstAt, slowSteps: r.slow,
  ages: r.ages, capAtMin: r.capAt == null ? null : Math.round(r.capAt / 6) / 10, researchedLevels: r.levels, powerCuts: r.power.filter(p => p.off).length,
  late: { total: late.length, reached: late.filter(x => x.at != null).length, missing: late.filter(x => x.at == null).map(x => `${x.name} (${x.age})`) },
  wonders: r.empireLog.filter(l => /fired at/.test(l)), hallsLost: r.hallsLost, fallen: r.fallen, errors: r.errors, last: r.last };
console.log(JSON.stringify(out, null, 1));
console.log(r.empireLog.slice(-20).join('\n'));
if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify({ ...out, rows: r.rows, list: r.list }, null, 1));
if (r.errors.length) process.exitCode = 1;
