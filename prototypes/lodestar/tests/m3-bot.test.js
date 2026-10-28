// M3 bot (PLAN M3 tests): bot v1 reaches 500 copper bars on 20 seeds, playing only through §3.3 commands; and the
// whole economy is deterministic — the same seed and the same orders give the same hash after 20 bot minutes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runBot } from '../tools/bot.mjs';
import { loadData } from '../tools/lib-data.mjs';

const data = loadData();
const SEEDS = Array.from({ length: 20 }, (_, i) => (i + 1) * 101 + 7); // the seeds tools/balance.mjs reports on

test('bot v1 reaches 500 copper bars on 20 seeds (small map)', { timeout: 900_000 }, () => {
  const misses = [];
  for (const seed of SEEDS) {
    const r = runBot({ seed, size: 'small', data });
    if (!r.reached) misses.push(`${seed}: ${r.bars} bars`);
  }
  assert.deepEqual(misses, [], 'every seed reached 500 bars');
});

test('determinism: same seed + same orders = same hash after 20 bot minutes; another seed differs', { timeout: 300_000 }, () => {
  const cap = { minutes: 20, goal: 1e9, data };
  const a = runBot({ seed: 4242, ...cap }), b = runBot({ seed: 4242, ...cap }), c = runBot({ seed: 4243, ...cap });
  assert.equal(a.ticks, 20 * 60 * 20);
  assert.ok(a.produced.copper_ore > 0 && a.deliveries > 0, 'the economy was running');
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, c.hash);
});
