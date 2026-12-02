// B7 + B15 — the season bot through the real sim (PLAN §2.12 balance targets, §7 round 2, §9 "Bots"): an average player
// earns ~18,000 in spring and ~45,000 in summer (± 25 %) on several seeds, reaches Farm Level 5 by spring 22 and 7 by
// summer 22, and never gets stuck; the lazy player (half the hand watering) reaches Farm Level 5 by summer 14; the idle
// player stays under 20 %; the same seed gives the same season. The full report:
//   node prototypes/larkfield/tools/season-bot.mjs <seed> → test-results/larkfield/season-<seed>.json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSeason, TARGET_SPRING, TARGET_SUMMER } from '../../tools/season-bot.mjs';
import { data } from './helpers.mjs';

const within = (v, t) => v >= t * 0.75 && v <= t * 1.25;

test('an average player: spring ~18,000 and summer ~45,000 (± 25 %), Farm Level 5 by spring 22 and 7 by summer 22, never stuck', () => {
  for (const seed of [1, 2, 3]) {
    const r = runSeason({ seed, bot: 'farmer', days: 56, data });
    assert.ok(within(r.spring, TARGET_SPRING), `seed ${seed}: spring ${r.spring}`);
    assert.ok(within(r.summer, TARGET_SUMMER), `seed ${seed}: summer ${r.summer}`);
    assert.ok(r.flSpring22 >= 5, `seed ${seed}: Farm Level ${r.flSpring22} on spring 22`);
    assert.ok(r.flSummer22 >= 7, `seed ${seed}: Farm Level ${r.flSummer22} on summer 22`);
    assert.equal(r.perDay.length, 56);
    for (const d of r.perDay) assert.ok(d.coins >= 0, `day ${d.day}: coins ${d.coins}`);
    assert.ok(r.perDay.slice(-7).every(d => d.tiles > 0));
    assert.ok(r.sprinklers > 0 && r.animals > 0, 'the farm grew: sprinklers and animals');
  }
});

test('the lazy player (half the watering) reaches Farm Level 5 by summer 14; the idle one stays under 20 %; same seed, same season', () => {
  for (const seed of [1, 2, 3]) {
    const lazy = runSeason({ seed, bot: 'lazy', days: 42, data });
    assert.ok(lazy.flSummer14 >= 5, `seed ${seed}: lazy Farm Level ${lazy.flSummer14} on summer 14`);
  }
  const idle = runSeason({ seed: 2, bot: 'idle', days: 56, data });
  assert.ok(idle.spring < TARGET_SPRING * 0.2, `idle spring ${idle.spring}`);
  assert.ok(idle.summer < TARGET_SUMMER * 0.2, `idle summer ${idle.summer}`);
  assert.ok(idle.spring > 0, 'but it does earn something');
  const a = runSeason({ seed: 5, bot: 'farmer', data, days: 10 }), b = runSeason({ seed: 5, bot: 'farmer', data, days: 10 });
  assert.deepEqual(a, b);
});
