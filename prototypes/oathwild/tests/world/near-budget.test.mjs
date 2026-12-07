// P3b: only the nearest few people keep Tabard's full detail (js/client/render/near-budget.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEAR_BUDGET, nearBudgetOf, pickNear } from '../../js/client/render/near-budget.js';

test('the nearest `max` keep full detail, anyone within `always` m too, the rest go far', () => {
  const B = { max: 3, always: 10, slack: 2 };
  const ps = [25, 5, 14, 18, 22, 8, 28].map(d => ({ d, near: false }));
  const n = pickNear(ps, B);
  assert.deepEqual(ps.map(p => [p.d, p.near]), [[5, true], [8, true], [14, true], [18, false], [22, false], [25, false], [28, false]]);
  assert.equal(n, 3);
  const crowd = [2, 3, 4, 5, 6, 7].map(d => ({ d, near: false }));
  assert.equal(pickNear(crowd, B), 6, 'everyone close by stays near');
});
test('slack: a person already near keeps it for two more places (no swapping back and forth)', () => {
  const B = { max: 2, always: 0, slack: 2 };
  const ps = [{ d: 20, near: true }, { d: 15, near: false }, { d: 16, near: false }];
  pickNear(ps, B);
  assert.deepEqual(ps.map(p => p.near), [true, true, true]);
  const qs = [{ d: 20, near: true }, { d: 15, near: false }, { d: 16, near: false }, { d: 17, near: false }, { d: 18, near: false }];
  pickNear(qs, B);
  assert.equal(qs.find(p => p.d === 20).near, false, 'past max + slack it goes far');
});
test('tiers: Low fewest, High most; unknown = Medium; Oathwild uses it', () => {
  assert.ok(NEAR_BUDGET.low.max < NEAR_BUDGET.medium.max && NEAR_BUDGET.medium.max < NEAR_BUDGET.high.max);
  assert.equal(nearBudgetOf('ultra'), NEAR_BUDGET.medium);
  const src = readFileSync(new URL('../../js/client/render/actors.js', import.meta.url), 'utf8');
  assert.match(src, /pickNear\(/); assert.match(src, /setLodDistance\?\.\(/);
});
