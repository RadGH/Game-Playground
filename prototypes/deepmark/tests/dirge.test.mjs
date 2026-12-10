// Deepmark round D10 — the Sunken Herald's dirge ring is fair to a mage (lead: "herald dirge ring vs the mage"; lessons 39 /
// 92): every dirge is marked well before it lands (≥ 1.2 s), its ring leaves a safe middle and a safe outside, it never takes
// more than 40 % of a hero's full health in one blow, and a mage at the depth's recommended level beats the herald at least
// half the time at depths 30 and 40 (round D10: 2/6 and 3/6 before — her losses were its pools, now 3 s and no poison carried).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { dirgeFight } from './dirge-sim.mjs';

const { rules, D } = await bootDeepmark({ seed: 7 });

test('the dirge: marked ≥ 1.2 s, a ring with a safe middle and outside, never over 40 % of full health (mage, cleric; depths 21, 30)', () => {
  let seen = 0;
  for (const cls of ['mage', 'cleric']) for (const depth of [21, 30]) for (const seed of [1, 2, 3]) {
    const r = dirgeFight(rules, D, depth, cls, { seed });
    for (const d of r.dirges) {
      seen++;
      assert.ok(d.windup >= 1.2, `${cls} ${depth}: marked ${d.windup} s before it lands`);
      assert.ok(d.inner >= 2 && d.radius - d.inner >= 4, `${cls} ${depth}: a ring ${d.inner}-${d.radius} m (safe inside and outside)`);
      assert.ok(d.share <= 0.4, `${cls} ${depth}: one dirge took ${d.share} of full health`);
    }
  }
  assert.ok(seen >= 6, `dirges seen: ${seen}`);
});

test('a mage beats the herald at least half the time at depths 30 and 40 (6 fights each)', () => {
  for (const depth of [30, 40]) {
    const won = [1, 2, 3, 4, 5, 6].filter(seed => dirgeFight(rules, D, depth, 'mage', { seed }).won).length;
    assert.ok(won >= 3, `depth ${depth}: mage won ${won}/6`);
  }
});
