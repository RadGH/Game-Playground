// The first-room pack: every class at level 1 clears it with a draught or two (lead review 2026-12-06; tests/pack-sim.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSim } from './pack-sim.mjs';

test('pack balance: a level-1 hero of every class clears the first room\'s pack, a draught or two at most', async () => {
  const r = await runSim(12);
  for (const [cls, v] of Object.entries(r)) {
    assert.ok(v.won >= 10, `${cls} won only ${v.won} of ${v.of}`);
    assert.ok(v.potions <= 2, `${cls} needed ${v.potions} draughts on average`);
  }
});
