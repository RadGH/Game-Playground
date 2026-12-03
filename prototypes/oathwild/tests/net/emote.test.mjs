// Emotes (2026-12-03, Tabard's extra clips in the game): act 'emote' is relayed to everyone in the world as
// { t: 'emote', who, e } — only known emotes (js/game/emotes.js), one a second, never from a downed hero; the clip each
// names exists in Tabard's extra clips and the bare-hands kit has its per-clip file (the game fetches just those).
// node --test prototypes/oathwild/tests/net/emote.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setup } from './harness.mjs';
import { EMOTES, EMOTE } from '../../js/game/emotes.js';
import { EXTRA } from '../../../../avatar-3d/tabard/js/anims-catalog.js';
import { ACTS } from '../../js/net/protocol.js';
import { ACTIONS } from '../../js/client/input/bindings.js';

test('every emote names a Tabard extra clip with its own clip file; G opens the window; the act is in the protocol', () => {
  assert.ok(EMOTES.length >= 12);
  for (const e of EMOTES) {
    assert.ok(EXTRA[e.clip], `${e.id}: ${e.clip} is a Tabard extra clip`);
    const f = new URL(`../../../../avatar-3d/tabard/data/anims/chibi-${EXTRA[e.clip].kit}/${EXTRA[e.clip].src}.json`, import.meta.url);
    assert.ok(existsSync(f), `${e.id}: per-clip file ${f.pathname}`);
    assert.ok(e.label && !/_/.test(e.label), `${e.id}: plain label`);
  }
  assert.ok(ACTS.emote, 'protocol knows act emote');
  const b = ACTIONS.find(a => a[1] === 'emotes'); assert.ok(b && b[3].includes('KeyG'), 'G opens Emotes');
  // one owner per key (lessons rule 34)
  const keys = ACTIONS.flatMap(a => a[3]); assert.equal(new Set(keys).size, keys.length, 'no key bound twice');
});

test('a wave reaches everyone in the world; unknown emotes and spam are dropped', async () => {
  const env = await setup();
  const ann = await env.player('Ann');
  const bea = await env.player('Bea', { code: ann.code });
  env.run(0.5);
  const annId = ann.last('enter').you;
  await ann.send({ t: 'act', a: 'emote', e: 'wave' });
  const got = bea.all('emote');
  assert.equal(got.length, 1, 'Bea sees one emote');
  assert.deepEqual([got[0].who, got[0].e], [annId, 'wave']);
  assert.equal(ann.all('emote').length, 1, 'Ann sees her own wave too (her body plays it from the same event)');
  await ann.send({ t: 'act', a: 'emote', e: 'sit' });           // within a second: dropped
  await ann.send({ t: 'act', a: 'emote', e: 'moonwalk' });      // not an emote
  assert.equal(bea.all('emote').length, 1, 'spam and unknown emotes are dropped');
  env.run(1.2);
  await ann.send({ t: 'act', a: 'emote', e: 'sit' });
  assert.equal(bea.all('emote').at(-1).e, 'sit');
  assert.ok(EMOTE.sit.hold, 'sitting holds until the hero moves');
});
