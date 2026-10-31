// The budget is 5 ms a tick on a phone. This VM is faster than a phone, so the bar here is the same 5 ms, measured in the
// worst case we can build: the camera in the busiest part of town, L0 and L1 full, through a rush hour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, ticksFor } from './helpers.js';

function measure(sim, ticks, each = null) {
  const times = new Float64Array(ticks);
  for (let i = 0; i < ticks; i++) {
    const cmds = each ? each(i) : [];
    const a = performance.now();
    sim.tick(cmds);
    times[i] = performance.now() - a;
    sim.drainEvents();
  }
  const sorted = [...times].sort((x, y) => x - y);
  return { avg: times.reduce((x, y) => x + y, 0) / ticks, p99: sorted[Math.floor(ticks * 0.99)], max: sorted[ticks - 1] };
}

test('300 residents tick well inside 5 ms, background and with the camera in the busiest street', () => {
  const quiet = newSim(1);
  measure(quiet, 500);
  const bg = measure(quiet, ticksFor(quiet, 1));
  const busy = newSim(1);
  busy.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }]);
  measure(busy, 500);
  const fg = measure(busy, ticksFor(busy, 1));
  const lv = [0, 1, 2].map(l => busy.state.people.filter(p => p.lv === l).length);
  const fmt = r => `${r.avg.toFixed(3)} ms average, ${r.p99.toFixed(3)} p99, ${r.max.toFixed(2)} worst`;
  console.log(`[oddhaven] tick, background: ${fmt(bg)}`);
  console.log(`[oddhaven] tick, camera in town (levels ${lv}): ${fmt(fg)}`);
  assert.ok(bg.avg < 5 && fg.avg < 5);
  assert.ok(fg.p99 < 5, `p99 ${fg.p99}`);
});
