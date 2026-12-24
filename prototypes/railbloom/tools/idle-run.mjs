// R10: a saved region left alone — nobody builds, the clock runs. A line a year: the age, people, money, research and
// what fire did (started / put out by a station / burnt down). For the late-game numbers (docs/feel-log.md R10).
//   node tools/idle-run.mjs <save.json> [years=15] [--quiet] [--fire]
//   --fire: the one thing the mayor does is what the guide's fire line says — each month, in each town with more than a
//   tenth of its buildings out of reach, one more station on the spot the line flies to (Fire Station, or --hq)
import { readFileSync } from 'node:fs';
import { createSim } from '../js/sim/sim.js';
import { loadState } from '../js/sim/state.js';
import { loadData, loadTuning } from '../tests/setup.mjs';

export function idleRun(file, years = 15, { quiet = false, tuning = {}, fire = false, hq = false } = {}) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const sim = createSim({ data: loadData(), tuning: loadTuning(tuning), state: loadState(raw.save || raw) }), S = sim.S;
  const pid = S.order[0], rows = [], ageAt = {}, tot = { fire: 0, fireOut: 0, burnt: 0 }, built = {};
  const y0 = S._T.startYear + Math.floor(S.day / 360);
  for (let y = 0; y < years; y++) {
    const ev = { fire: 0, fireOut: 0, burnt: 0 };
    for (let d = 0; d < 360; d++) {
      sim.day();
      if (fire && S.day % 30 === 15) for (const t of S.towns) {
        if (!t.fire?.at || t.fire.open <= t.fire.all * 0.1) continue;
        const id = hq && t.fire.add.some(a => a.id === 'fire_hq') ? 'fire_hq' : 'fire', [x0, z0] = t.fire.at;
        search: for (let r = 0; r <= 9; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (sim.command(t.owner, { type: 'place', id, x: x0 + dx, z: z0 + dz, rot: 0 }).ok) { built[id] = (built[id] || 0) + 1; break search; }
        }
      }
      for (const e of sim.changes().events || []) { if (e.kind in ev) { ev[e.kind]++; tot[e.kind]++; } if (e.kind === 'age') ageAt[e.age] = S._T.startYear + Math.floor(S.day / 360) + '-' + (1 + Math.floor((S.day % 360) / 30)); }
    }
    const pop = S.towns.reduce((s, t) => s + t.pop, 0), b = S.budget?.[pid] || {};
    const row = { year: y0 + y + 1, age: S.age, pop, money: Math.round(sim.purse(pid)), income: b.income || 0, upkeep: (b.upkeep || 0) + (b.roads || 0) + (b.services || 0), net: Math.round(b.net || 0), rail: Math.round((S.railPay?.[pid]?.income || 0) - (S.railPay?.[pid]?.upkeep || 0)), research: S.research, perMonth: S.researchMonth, ...ev };
    rows.push(row);
    if (!quiet) console.log(`${row.year} age ${row.age} pop ${pop.toLocaleString('en-US')} money ₡${row.money.toLocaleString('en-US')} (tax +${row.income.toLocaleString('en-US')}, costs −${row.upkeep.toLocaleString('en-US')}, rail ${row.rail.toLocaleString('en-US')}) research ${row.research} (+${row.perMonth}) fires ${ev.fire} out ${ev.fireOut} burnt ${ev.burnt}`);
  }
  return { sim, rows, ageAt, tot, built };
}

if (process.argv[1] && /idle-run\.mjs$/.test(process.argv[1])) {
  const [file, years = 15] = process.argv.slice(2);
  const { ageAt, tot, built, sim } = idleRun(file, +years, { quiet: process.argv.includes('--quiet'), fire: process.argv.includes('--fire'), hq: process.argv.includes('--hq') });
  console.log('built', JSON.stringify(built), 'out of reach now', JSON.stringify(sim.S.towns.map(t => `${t.name} ${t.fire?.open}/${t.fire?.all}`)));
  console.log('ages at', JSON.stringify(ageAt), 'fires', JSON.stringify(tot), tot.fire ? `burnt ${Math.round(100 * tot.burnt / tot.fire)} %` : '');
}
