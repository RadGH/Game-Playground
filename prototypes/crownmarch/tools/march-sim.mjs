#!/usr/bin/env node
// The R1 march check without a browser: N workers at the Crossing ordered across the March, stepped until all stand.
// Prints how long it took, the closest two bodies ever came, how many gave up near their slot ("settled"), how many
// never got there, and the sim's cost a step.
//   node prototypes/crownmarch/tools/march-sim.mjs [--n 200] [--to -560,-560] [--from 150,140] [--secs 900] [--seed 3]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
await loadMarchKits();
import { createSim, STEP } from '../js/sim/sim.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const N = +flag('--n', 200), TO = flag('--to', '-560,-560').split(',').map(Number), FROM = flag('--from', '150,140').split(',').map(Number);
const SECS = +flag('--secs', 900), SEED = +flag('--seed', 3);

export function runMarch({ n = N, from = FROM, to = TO, secs = SECS, seed = SEED, spec = null, kinds = null } = {}) {
  spec ||= JSON.parse(readFileSync(join(HERE, '../data/march.json'), 'utf8'));
  kinds ||= JSON.parse(readFileSync(join(HERE, '../data/units.json'), 'utf8'));
  const M = buildMarch(spec);
  const S = createSim({ march: M, kinds, tuning: JSON.parse(readFileSync(join(HERE, '../data/tuning.json'), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)), seed });
  S.addSeat({});
  const ids = S.spawnGroup('worker', n, from[0], from[1], 0);
  const o = S.order(ids, to[0], to[1]);
  let minD = Infinity, steps = 0, overlapSteps = 0;
  const marks = {};      // seconds until half / 90 % / 99 % of the group stand
  const t0 = Date.now();
  const U = S.units;
  for (; steps < secs / STEP; steps++) {
    S.step();
    if (steps % 10 === 0) {
      // the closest pair this step (a fresh pass: no body inside another, ever)
      for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
        const dx = U[i].x - U[j].x; if (dx > 1.2 || dx < -1.2) continue;
        const d = Math.hypot(dx, U[i].z - U[j].z); if (d < minD) minD = d;
        if (d < U[i].r + U[j].r - 0.05) overlapSteps++;
      }
      const mv = S.stats().moving, done = 1 - mv / U.length;
      for (const q of [0.5, 0.9, 0.99]) if (done >= q && marks[q] == null) marks[q] = Math.round(steps * STEP);
      if (!mv) break;
    }
  }
  const ev = S.drain();
  const settled = ev.filter(e => e.t === 'settled'), cannot = ev.filter(e => e.t === 'cannot');
  const offSlot = U.map(u => Math.hypot(u.x - u.slot.x, u.z - u.slot.z));
  const blockedNow = U.filter(u => M.grid.blockedAt(u.x, u.z, 0)).length;
  return {
    units: U.length, slots: o?.slots.length, standing50: marks[0.5], standing90: marks[0.9], standing99: marks[0.99], walked: Math.round(o ? 0 : 0), fieldMs: o?.fieldMs, secs: Math.round(steps * STEP), stillMoving: S.stats().moving,
    minDist: Math.round(minD * 1000) / 1000, bodyDiameter: U[0].r * 2, overlapChecks: overlapSteps,
    settled: settled.length, settledWhy: settled.reduce((m, e) => (m[e.why] = (m[e.why] || 0) + 1, m), {}), settledFarthest: Math.max(0, ...settled.map(e => e.d)), cannot: cannot.length,
    onBlockedCell: blockedNow, maxOffSlot: Math.round(Math.max(...offSlot) * 10) / 10,
    msPerStep: Math.round((Date.now() - t0) / steps * 1000) / 1000,
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('march-sim.mjs')) console.log(JSON.stringify(runMarch(), null, 1));
