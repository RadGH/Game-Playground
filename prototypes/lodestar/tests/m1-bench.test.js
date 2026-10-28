// M1 performance proxy (PLAN §1.4): the world rules stay within 4 ms a tick with 80 awake chunks,
// measured in node on the Normal map. This VM is not a phone; the number is reported in the README.
// Timing test: run it on its own or with --test-concurrency=1 (parallel test files share the CPU).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runBench } from '../tools/bench.mjs';

test('≤ 4 ms a tick (median) with 80 awake chunks of fire', () => {
  const r = runBench({ seed: 7, size: 'normal', chunks: 80, ticks: 150, blastEvery: 0 });
  assert.ok(r.awakeMin >= 80, `awake ${r.awakeMin}`);
  assert.ok(r.median <= 4, `median ${r.median} ms`);
});

test('stress (beyond the plan): 80 burning chunks AND a big blast every 4 ticks stays under 10 ms', () => {
  // five blasts a second on top of eighty fires is far past anything a raid does; this only guards
  // against the stress case getting much worse. The PLAN target is the test above.
  const r = runBench({ seed: 11, size: 'normal', chunks: 80, ticks: 150, blastEvery: 4 });
  console.log(`stress: median ${r.median} ms, p95 ${r.p95} ms, ${r.awakeMean} awake chunks`);
  assert.ok(r.median <= 10, `median ${r.median} ms`);
  assert.ok(r.debrisPeak <= 300);
});
