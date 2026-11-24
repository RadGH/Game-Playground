// node --test prototypes/oathwild/tests/rules/drift.test.mjs
//
// The DRIFT GUARD (copied from Thousandvale's idea, tests/C/drift.test.mjs). Oathwild imports
// Farhold's maths and Farhold/Emberveil/Thousandvale data by path; those games are live and keep
// changing. Every number Oathwild relies on is pinned here, so a change over there turns this red
// and names what moved, instead of silently changing Oathwild's balance. To accept a change: read
// it, decide, then run `node prototypes/oathwild/tools/pin-drift.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules } from './setup.mjs';
import { probe } from './drift-probe.mjs';

const pins = JSON.parse(readFileSync(new URL('./drift-pins.json', import.meta.url), 'utf8'));
const now = probe(rules);

for (const key of Object.keys(now)) {
  test(`borrowed ${key} unchanged since pinned`, () => {
    const a = pins[key], b = now[key];
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      assert.deepEqual(changed, [], `${key}: these moved in the borrowed games — review, then re-pin (tools/pin-drift.mjs)`);
    } else assert.deepEqual(b, a);
  });
}

test('nothing Oathwild uses is missing from the borrowed data', () => {
  const missing = [...Object.entries(now.monsters), ...Object.entries(now.bases)].filter(([, v]) => v === 'missing').map(([k]) => k);
  assert.deepEqual(missing, []);
});
