#!/usr/bin/env node
// R2's long check: an empire bot (js/sim/bot.js) builds a town from the wagon for N game minutes in the real sim (node,
// no page), every command the way a player sends it; any error stops the run. Prints the town's story and its numbers.
//   node prototypes/crownmarch/tools/empire-bot.mjs [--mins 30] [--seats 1] [--json out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
import { createSim, STEP } from '../js/sim/sim.js';
import { createEmpireBot } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

export async function runEmpireBot({ mins = 30, seats = 1, seed = 3, instant = false, every = 60 } = {}) {
  await loadMarchKits();
  const kinds = read('../data/units.json'); delete kinds._doc;
  const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v));
  const S = createSim({ march: buildMarch(read('../data/march.json')), kinds, tuning, seed, data: read('../data/buildings.json'), ages: read('../data/ages.json') });
  const bots = [];
  for (let s = 0; s < seats; s++) { const seat = S.addSeat({ name: 'Bot ' + (s + 1), empire: true }); bots.push(createEmpireBot(S, seat, { instant })); }
  const W = S.works, rows = [], events = {}, t0 = Date.now();
  let worstStep = 0, steps = Math.round(mins * 60 / STEP);
  for (let k = 0; k < steps; k++) {
    for (const b of bots) b.step();
    const a = performance.now(); S.step(); worstStep = Math.max(worstStep, performance.now() - a);
    for (const ev of S.drain()) events[ev.t] = (events[ev.t] || 0) + 1;
    if (k % Math.round(every / STEP) === 0 || k === steps - 1) {
      const e = W.empire(0), B = [...W.town.buildings.values()].filter(b => b.seat === 0);
      const tiers = [0, 0, 0]; for (const b of B) if (b.house && !b.site) tiers[b.house.tier]++;
      rows.push({ min: Math.round(S.time / 6) / 10, gold: e.gold, wood: e.wood, food: e.food, people: e.people, happy: e.happy, age: e.age, houses: e.houses, tiers, buildings: B.length, sites: B.filter(b => b.site).length, units: S.units.filter(u => !u.dead).length, rations: e.rations, tax: e.tax });
    }
  }
  return { secs: (Date.now() - t0) / 1000, worstStepMs: Math.round(worstStep * 10) / 10, rows, events, log: bots[0].log, last: rows[rows.length - 1], fires: events['fire+'] || 0 };
}

if ((process.argv[1] || '').split(String.fromCharCode(92)).join('/').endsWith('tools/empire-bot.mjs')) {
  const r = await runEmpireBot({ mins: +flag('--mins', 30), seats: +flag('--seats', 1) });
  for (const row of r.rows) console.log(JSON.stringify(row));
  console.log(r.log.join('\n'));
  console.log(JSON.stringify({ secs: r.secs, worstStepMs: r.worstStepMs, fires: r.fires, events: r.events }));
  if (flag('--json', null)) writeFileSync(flag('--json'), JSON.stringify(r, null, 1));
}
