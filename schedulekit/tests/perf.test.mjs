// Schedule Kit — speed budget (its own file: node runs it in a fresh process).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlement } from '../../housekit/js/settlement.js';
import { createTown, townFromSettlement, makeRoster, createTownLife, planDay } from '../../shared/schedule.js';
import DATA from '../../shared/schedule-data.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const STYLES = J('../../housekit/data/styles.json'), PRESETS = J('../../housekit/data/settlements.json');

test('perf: town + 200 people planned under 1 s; a frame of 200 people under 1 ms (median), 100 under 0.6 ms', () => {
  const t0 = performance.now();
  const P = planSettlement('market-town', STYLES, PRESETS, { seed: 3 });
  const town = createTown(townFromSettlement(P));
  const roster = makeRoster(town, DATA, { seed: 3, count: 200 });
  for (const p of roster) planDay(p, 0, { town, data: DATA, rate: DATA.rate });
  const setup = performance.now() - t0;
  console.log(`# setup (plan the settlement, the walk graph, 200 people's days): ${setup.toFixed(0)} ms`);
  assert.ok(setup < 1000, `setup ${setup.toFixed(0)} ms`);   // generous: shared CPU while other suites run
  for (const n of [100, 200]) {
    const life = createTownLife({ town, data: DATA, roster: roster.slice(0, n), rate: DATA.rate, near: 45 });
    let minute = 8 * 60;
    for (let i = 0; i < 200; i++) { minute += DATA.rate / 30; life.update(1 / 30, { day: 0, minute, focus: [0, 0] }); }   // warm up
    let best = Infinity;
    for (let round = 0; round < 3; round++) {
      const t = [];
      for (let i = 0; i < 60; i++) { minute += DATA.rate / 30; const a = performance.now(); life.update(1 / 30, { day: 0, minute, focus: [0, 0] }); t.push(performance.now() - a); }
      t.sort((a, b) => a - b); best = Math.min(best, t[30]);
    }
    const st = life.stats();
    console.log(`# ${n} people: median ${best.toFixed(3)} ms a frame (${st.near} near on the Crowd Kit, ${st.inside} inside)`);
    assert.ok(best < (n === 200 ? 1 : 0.6), `${n} people: ${best.toFixed(3)} ms`);
  }
});
