// Crownmarch R2 — the empire bot (js/sim/bot.js) builds a town from the wagon through the same commands a player
// sends, in the real sim: no errors, the town grows (huts into Houses by the Copper Age), people fed. The 30-minute run
// is tools/empire-bot.mjs (numbers in agent/crownmarch-checklist.md "R2 results").
//   node --test prototypes/crownmarch/tests/bot.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runEmpireBot } from '../tools/empire-bot.mjs';

test('the empire bot: wagon → town hall → streets of houses in 8 game minutes, nobody starving, no errors', { timeout: 120000 }, async () => {
  const r = await runEmpireBot({ mins: 8 });
  const last = r.last;
  assert.equal(last.age, 4, 'the Copper Age');
  assert.ok(last.houses >= 8, `${last.houses} houses`);
  assert.ok(last.tiers[2] >= 6, `${last.tiers[2]} grown into Houses`);
  assert.ok(last.people >= 400, `${last.people} people`);
  assert.ok(last.food > 0, 'fed');
  assert.ok(r.events.built >= 20, `${r.events.built} buildings finished`);
  assert.ok((r.events.wood || 0) > 10, 'wood chopped and carried home');
});
