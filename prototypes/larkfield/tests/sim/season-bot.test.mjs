// B7 — the season bot through the real sim (PLAN §2.12 balance targets, §9 "Bots"): an average player earns ~18,000 in
// spring (± 25 %) on several seeds and never gets stuck; the idle player stays under 20 %; the same seed gives the same
// season. The full report: node prototypes/larkfield/tools/season-bot.mjs <seed> → test-results/larkfield/season-<seed>.json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSeason, TARGET_SPRING } from '../../tools/season-bot.mjs';
import { data } from './helpers.mjs';

test('an average player earns ~18,000 by spring 28 (± 25 %) on 3 seeds, never stuck', () => {
  for (const seed of [1, 2, 3]) {
    const r = runSeason({ seed, bot: 'farmer', data });
    assert.ok(r.earned >= TARGET_SPRING * 0.75 && r.earned <= TARGET_SPRING * 1.25, `seed ${seed}: earned ${r.earned}`);
    assert.equal(r.perDay.length, 28);
    for (const d of r.perDay) assert.ok(d.coins >= 0, `day ${d.day}: coins ${d.coins}`);
    assert.ok(r.perDay.slice(-7).every(d => d.tiles > 0));
    assert.ok(r.farmLevel >= 3, `Farm Level ${r.farmLevel}`);
  }
});

test('the idle player stays under 20 % of the target; the same seed gives the same season', () => {
  const idle = runSeason({ seed: 2, bot: 'idle', data });
  assert.ok(idle.earned < TARGET_SPRING * 0.2, `idle earned ${idle.earned}`);
  assert.ok(idle.earned > 0, 'but it does earn something');
  const a = runSeason({ seed: 5, bot: 'farmer', data, days: 10 }), b = runSeason({ seed: 5, bot: 'farmer', data, days: 10 });
  assert.deepEqual(a, b);
});
