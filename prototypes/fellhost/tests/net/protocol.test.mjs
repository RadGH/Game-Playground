// Fellhost online: the wire checks — frame validation, rate limits, room codes, declared companies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrame, createBuckets, cleanCode, newCode, cleanName, cleanCompany, CODE_ALPHABET, MAX_FRAME, RATES } from '../../js/net/protocol.js';

test('frames: known types and fields pass; anything else is dropped with a reason', () => {
  assert.ok(parseFrame(JSON.stringify({ t: 'hello', v: 1, name: 'Ada' })).msg);
  assert.ok(parseFrame(JSON.stringify({ t: 'order', group: 2, order: 'charge', x: 4, z: -3 })).msg);
  assert.ok(parseFrame(JSON.stringify({ t: 'hero', x: 1, z: 2, yaw: 0.5, seq: 9 })).msg);
  assert.ok(parseFrame(JSON.stringify({ t: 'cast', spell: 'chain', ax: 3, az: 4 })).msg);
  const bad = o => parseFrame(typeof o === 'string' ? o : JSON.stringify(o)).bad;
  assert.equal(bad('not json'), 'json');
  assert.equal(bad([1, 2]), 'shape');
  assert.equal(bad({ t: 'nuke' }), 'type');
  assert.equal(bad({ t: 'hero', x: 1, z: 2, yaw: 0, hp: 999 }), 'field:hp');
  assert.equal(bad({ t: 'hero', x: 'a', z: 2, yaw: 0 }), 'number:x');
  assert.equal(bad({ t: 'hero', x: 1e9, z: 2, yaw: 0 }), 'number:x');
  assert.equal(bad({ t: 'hero', x: 1, yaw: 0 }), 'missing:z');
  assert.equal(bad({ t: 'order', group: 1, order: 'dance' }), 'order');
  assert.equal(bad({ t: 'cast', spell: 'meteor' }), 'spell');
  assert.equal(bad({ t: 'create', mode: 'arena' }), 'mode');
  assert.equal(bad({ t: 'hello', v: 1, name: 'x'.repeat(41) }), 'long:name');
  assert.equal(bad({ t: 'join', company: [1] }), 'object:company');
  assert.equal(bad('x'.repeat(MAX_FRAME + 1)), 'size');
});

test('rate limits: a burst, then the per-second rate; types do not share a bucket', () => {
  let t = 0;
  const b = createBuckets(() => t);
  const [rate, burst] = RATES.cast;
  let ok = 0; for (let k = 0; k < 50; k++) if (b.take('cast')) ok++;
  assert.equal(ok, burst, 'a full burst, then nothing');
  assert.ok(b.take('hero'), 'another type still goes');
  t += 1000; ok = 0; for (let k = 0; k < 50; k++) if (b.take('cast')) ok++;
  assert.equal(ok, rate, 'one second later: the rate');
  // hero moves at 10 a second never hit the limit
  const h = createBuckets(() => t); let dropped = 0;
  for (let k = 0; k < 200; k++) { t += 100; if (!h.take('hero')) dropped++; }
  assert.equal(dropped, 0);
});

test('room codes: four letters, none that look like 1 or 0', () => {
  for (const ch of 'ILO') assert.ok(!CODE_ALPHABET.includes(ch));
  let s = 7; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) { const c = newCode(rand); assert.equal(c.length, 4); assert.equal(cleanCode(c.toLowerCase()), c); }
  assert.equal(cleanCode('AB1D'), null);
  assert.equal(cleanCode('ABLD'), null, 'L is not in the alphabet');
  assert.equal(cleanCode(' ab-cd '), 'ABCD');
  assert.equal(cleanName('  <b>Bran</b>  the   Bold '), 'bBran/b the Bold');
  assert.equal(cleanName('   '), null);
});

test('a declared company: known player troops only, whole numbers, capped', () => {
  const troops = { spearman: { side: 'player' }, bowman: { side: 'player' }, reaver: { side: 'foe' } };
  assert.deepEqual(cleanCompany({ troops: { spearman: 250.7, bowman: 200, reaver: 50, dragon: 9 } }, troops, 300).troops, { spearman: 250, bowman: 50 });
  assert.equal(cleanCompany({ troops: { reaver: 5 } }, troops), null);
  assert.equal(cleanCompany(null, troops), null);
});
