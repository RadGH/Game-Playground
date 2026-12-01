// Crowd Kit — speed budget, in its own file so node runs it in a fresh process (no other test's garbage in the way).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd } from '../../shared/crowd.js';

test('perf: 1,000 agents step in under 2 ms (median of 30 steps)', () => {
  const c = createCrowd({ seed: 12, bounds: { x: 0, z: 0, r: 70 } });
  for (let i = 0; i < 1000; i++) c.add({ x: (i % 40) * 2.2 - 44, z: Math.floor(i / 40) * 2.2 - 27, r: 0.4, speed: 2 }).wander({ radius: 6, pause: 2 });
  for (let i = 0; i < 200; i++) c.step(1 / 30);   // warm up (the engine compiles the hot loops first)
  // the best of three rounds' medians (other test files run at the same time and share the processor)
  let best = Infinity, worst = 0;
  for (let round = 0; round < 3; round++) {
    const t = [];
    for (let i = 0; i < 30; i++) { const t0 = performance.now(); c.step(1 / 30); t.push(performance.now() - t0); }
    t.sort((a, b) => a - b); best = Math.min(best, t[15]); worst = Math.max(worst, t[29]);
  }
  console.log(`# perf: 1000 agents — median ${best.toFixed(2)} ms, worst ${worst.toFixed(2)} ms a step`);
  assert.ok(best < 2, `median ${best.toFixed(2)} ms`);
});
