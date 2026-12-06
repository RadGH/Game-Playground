// Helmet / cape / face cover toggles (owner F12 2026-12-03, Tabard preset v3): Settings sends act 'display'; the server
// keeps it in the hero's look (everyone near redraws it: the look rides in the unit info) and in its saved preset; the
// look carries only what differs from the default, old looks load with everything shown; odd values are dropped.
// node --test prototypes/oathwild/tests/net/display.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup } from './harness.mjs';
import { PROTOCOL, ACTS, cleanLook, parseFrame, DISPLAY_DEFAULT } from '../../js/net/protocol.js';
import { charPreset, lookFromPreset, displayOfLook } from '../../js/game/tabard-look.js';
import { normalizePreset, DISPLAY_DEFAULT as TABARD_DEFAULT } from '../../../../avatar-3d/tabard/js/preset.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';

const DATA = { items: JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')) };

test('the protocol knows act display; the look keeps only booleans that differ from the default', () => {
  assert.deepEqual(DISPLAY_DEFAULT, TABARD_DEFAULT, 'same defaults as Tabard');
  assert.ok(ACTS.display);
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'display', helm: false, face: true })).msg);
  assert.ok(parseFrame(JSON.stringify({ t: 'act', a: 'display', helm: 'no' })).bad, 'a string is not a toggle');
  const L = cleanLook({ body: 'male', showHelm: false, showCape: true, faceOpen: 'yes' });
  assert.equal(L.showHelm, false); assert.ok(!('showCape' in L), 'default left out'); assert.ok(!('faceOpen' in L), 'junk dropped');
  assert.deepEqual(displayOfLook(cleanLook({ body: 'female' })), TABARD_DEFAULT, 'an old look: everything shown, covers closed');
  // preset <-> look
  const p = normalizePreset({ body: 'male', showCape: false, faceOpen: true });
  const look = lookFromPreset(p);
  assert.deepEqual([look.showCape, look.faceOpen, 'showHelm' in look], [false, true, false]);
  assert.deepEqual([charPreset({ look }, DATA).showCape, charPreset({ look }, DATA).faceOpen], [false, true]);
});

test('a hero hides the helmet and opens the face cover: everyone near gets the new look, the saved preset follows', async () => {
  const env = await setup();
  const ann = env.client('Ann');
  await ann.send({ t: 'hello', v: PROTOCOL, device: 'dev-ann-00000001' });
  const def = classDef(env.rules, 'warrior');
  const preset = normalizePreset({ body: 'male', name: 'Ann' });
  await ann.send({ t: 'charNew', name: 'Ann', cls: 'warrior', background: 'farmhand', attributes: suggestedSpread(env.rules, def.primary.slice(0, 3)), look: { body: 'male' }, preset });
  const made = ann.last('chars').made;
  await ann.send({ t: 'worldNew', name: 'Ann world', public: true });
  const code = ann.last('worlds').made;
  await ann.send({ t: 'join', code, char: made });
  const bea = await env.player('Bea', { code });
  env.run(0.5);
  const annId = ann.last('enter').you;
  const lookOf = c => { let L = null; for (const m of c.box) for (const u of [...(m.add || []), ...(m.units || [])]) if (u?.id === annId && u.look) L = u.look; return L; };
  assert.equal(displayOfLook(lookOf(bea)).showHelm, true);
  await ann.send({ t: 'act', a: 'display', helm: false });
  await ann.send({ t: 'act', a: 'display', face: true });
  env.run(0.5);
  assert.deepEqual(displayOfLook(lookOf(bea)), { showHelm: false, showCape: true, faceOpen: true }, 'Bea sees Ann without a helmet');
  const me = ann.last('me').char;
  assert.equal(me.look.showHelm, false); assert.equal(me.preset.showHelm, false); assert.equal(me.preset.faceOpen, true);
  assert.equal(me.look.body, 'male', 'the rest of the look is kept');
  await ann.send({ t: 'act', a: 'display', helm: true });
  env.run(0.5);
  assert.ok(!('showHelm' in ann.last('me').char.look), 'back to the default: left out of the look');
});

test('O15 hair extras: the server keeps a worn extra (known id, colour), drops none / junk; Tabard and the server agree on the ids', async () => {
  const { HAIR_EXTRAS } = await import('../../js/net/protocol.js');
  const { HAIR_EXTRA_IDS } = await import('../../../../avatar-3d/tabard/js/preset.js');
  assert.deepEqual(HAIR_EXTRAS, HAIR_EXTRA_IDS.filter(x => x !== 'none'));
  const base = { body: 'female', hair: { id: 'long_braid', color: '#5a3a22' }, facialHair: { id: 'long_full' } };
  assert.deepEqual(cleanLook({ ...base, hairExtra: { id: 'beads', color: '#d9a441' } }).hairExtra, { id: 'beads', color: '#d9a441' });
  assert.equal(cleanLook({ ...base, hairExtra: { id: 'none', color: '#d9a441' } }).hairExtra, undefined);
  assert.equal(cleanLook({ ...base, hairExtra: { id: 'crown<script>' } }).hairExtra, undefined);
  assert.deepEqual(cleanLook({ ...base, hairExtra: { id: 'ribbon', color: 'red' } }).hairExtra, { id: 'ribbon', color: '#b8323a' });
  assert.equal(cleanLook(base).facialHair.id, 'long_full', 'any beard id, any body');
  // the preset round trip keeps it (the traveller other games offer)
  const L = lookFromPreset(normalizePreset({ body: 'female', hairExtra: { id: 'flower', color: '#7b4aa0' } }));
  assert.deepEqual(L.hairExtra, { id: 'flower', color: '#7b4aa0' });
});

test('O16 face variety: the server keeps several marks, face paint, lips, eye paint and age; drops junk; ids agree with Tabard', async () => {
  const P = await import('../../js/net/protocol.js'), T = await import('../../../../avatar-3d/tabard/js/preset.js');
  assert.deepEqual(P.FACE_MARKS, T.MARK_IDS); assert.deepEqual(P.MARK_KIND, T.MARK_KIND);
  assert.deepEqual(P.FACE_PAINTS, T.PAINT_IDS.filter(x => x !== 'none'));
  assert.deepEqual(P.EYE_PAINTS, T.EYE_PAINT_IDS.filter(x => x !== 'none'));
  assert.deepEqual(P.AGES, T.AGE_IDS.filter(x => x !== 'none'));
  const base = { body: 'male', hair: { id: 'short', color: '#3b2618' } };
  const L = cleanLook({ ...base, extras: { id: 'freckles', list: ['freckles', 'scar', 'freckles_nose', 'nope'] }, paint: { id: 'leaf', color: '#3d6b3a' },
    lips: { color: '#a8121e' }, eyePaint: { id: 'winged', color: '#2a6a6a' }, age: { id: 'older' } });
  assert.deepEqual(L.extras, { id: 'scar', list: ['scar', 'freckles_nose'] }, 'one per kind, the later wins');
  assert.deepEqual(L.paint, { id: 'leaf', color: '#3d6b3a' });
  assert.deepEqual(L.lips, { color: '#a8121e' });
  assert.deepEqual(L.eyePaint, { id: 'winged', color: '#2a6a6a' });
  assert.deepEqual(L.age, { id: 'older' });
  const junk = cleanLook({ ...base, extras: { id: 'scar' }, paint: { id: 'skull' }, lips: { color: 'red' }, eyePaint: { id: 'none' }, age: { id: 'ancient' } });
  assert.deepEqual(junk.extras, { id: 'scar' }, 'an old single mark stays');
  for (const k of ['paint', 'lips', 'eyePaint', 'age']) assert.equal(junk[k], undefined, k);
  // the hero's look ↔ its Tabard preset (v5) keeps them
  const back = lookFromPreset(charPreset({ name: 'Ann', look: L }));
  for (const k of ['extras', 'paint', 'lips', 'eyePaint', 'age']) assert.deepEqual(back[k], L[k], k);
});
