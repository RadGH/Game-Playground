#!/usr/bin/env node
// R10: what a long world keeps growing. One room on the real room code, N bot seats (empire + hero), run as fast as it goes
// for M game minutes; every `--every` game minutes a row: units in the list (and how many of them dead), orders kept, flow
// fields cached, the heap (after a full collection when node runs with --expose-gc), the save's size (JSON and gzipped)
// and how long writing it takes, the mean step. The before / after of R10's pruning, and the 6-hour world's save numbers.
//   node --expose-gc prototypes/crownmarch/tools/r10-grow.mjs [--seats 8] [--mins 60] [--every 10] [--json out.json]
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { data } from '../tests/setup.mjs';
import { buildMarch } from '../js/sim/march.js';
import { createRoom } from '../server/room.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEATS = +flag('--seats', 8), MINS = +flag('--mins', 60), EVERY = +flag('--every', 10), OUT = flag('--json', null), PACE = flag('--pace', null);
const M0 = buildMarch(data.spec);
let clock = 0;
const room = createRoom({ code: 'GROW', M0, data, now: () => clock, opts: { name: 'Grow', bots: SEATS, botRole: 'both', care: 'bot', ...(PACE ? { pace: PACE } : {}) } });
const S = room.S;
room.addStartBots();
// one page watching (the room runs only while someone is in it): seat 0's town
const page = { send: () => {}, bin: () => {}, kick: () => {} };
room.watch(page, 0);
page.view = { x: S.march.places.crossing.at[0], z: S.march.places.crossing.at[1], r: 160 };
const rows = [], r1 = v => Math.round(v * 10) / 10;
let stepSum = 0, stepN = 0, worst = 0;
const t0 = Date.now();
function row() {
  globalThis.gc?.();
  const t = performance.now(); const blob = room.save(); const json = JSON.stringify(blob); const gz = gzipSync(json, { level: 4 }); const ms = performance.now() - t;
  const dead = S.units.filter(u => u.dead).length;
  const r = { min: Math.round(S.time / 60), units: S.units.length, dead, alive: S.units.length - dead, byId: S.unitCount ? S.unitCount() : null, orders: S.orders.size, fields: S.flows.size, buildings: S.works.town.buildings.size,
    heapMB: r1(process.memoryUsage().heapUsed / 1048576), rssMB: r1(process.memoryUsage().rss / 1048576), saveKB: Math.round(json.length / 1024), gzKB: Math.round(gz.length / 1024), saveMs: Math.round(ms),
    stepMs: r1(stepSum / Math.max(1, stepN) * 10) / 10, worstMs: Math.round(worst), ages: [...S.works.empires.values()].map(e => e.E.age).join(' '), strength: S.foes.strength, wall: Math.round((Date.now() - t0) / 1000) };
  rows.push(r); console.log(JSON.stringify(r));
  stepSum = 0; stepN = 0; worst = 0;
}
row();
const steps = MINS * 60 * 20, every = EVERY * 60 * 20;
for (let k = 1; k <= steps; k++) {
  clock += 50;
  const a = performance.now(); room.step(); const ms = performance.now() - a;
  stepSum += ms; stepN++; if (ms > worst) worst = ms;
  if (k % every === 0) row();
}
if (OUT) writeFileSync(OUT, JSON.stringify({ seats: SEATS, mins: MINS, rows }, null, 1));
