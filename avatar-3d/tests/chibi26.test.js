import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const { createChibi2Character } = await import('../js/chibi2.js');
const { createChibi26Character } = await import('../js/chibi26.js');
const { metrics } = await import('../js/chibi26-metrics.js');
const { v2Looks, hashActor } = await import('../../tools/chibi2-v2-baseline.mjs');

test('M0 2.5 hashes are stable and 2.6 stub builds the exact 2.5 actor', async () => {
  const expected = JSON.parse(readFileSync(new URL('./fixtures/chibi25-hashes.json', import.meta.url)));
  const looks = await v2Looks();
  assert.equal(Object.keys(expected).length, Object.keys(looks).length);
  for (const [key, look] of Object.entries(looks)) {
    const a = await createChibi2Character(look, { v25: true });
    assert.equal(hashActor(a), expected[key], key);
    const b = await createChibi26Character(look);
    assert.equal(hashActor(b), expected[key], `2.6 stub: ${key}`);
    assert.ok(b.stats().meshes >= 1 && b.stats().meshes <= 2);
    a.dispose(); b.dispose();
  }
});

test('M0 fit metrics are finite, in metres, and keep contact points at the feet', async () => {
  const actor = await createChibi2Character({ body: { v: 2.5 } });
  const m = metrics(actor);
  assert.ok(m.height > 0);
  for (const key of ['hipHeight', 'eyeHeight', 'shoulderWidth', 'armReach', 'legLength']) assert.ok(Number.isFinite(m[key]), key);
  assert.equal(m.footSoles.left[1], 0);
  assert.equal(m.footSoles.right[1], 0);
  actor.dispose();
});
