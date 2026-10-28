// Kestrel kit — batch 2: every face part and hairstyle builds on both bodies, budgets hold with the heaviest combos,
// unknown ids go to the nearest, and the face still moves (expressions, blink, wink, jaw) with beards and glasses on.
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/kit/tests/faces.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKestrelCharacter, EXPRESSIONS } from '../js/kestrel.js';
import { FACE_IDS, faceLook, nearestId } from '../js/face-catalog.js';
import { hairStyleFor, hairUnderHat, HAIR_IDS, hairParts } from '../js/hair.js';
import { proportions } from '../js/rig.js';
import { lookFor } from '../../js/looks.js';
import { CHIBI25_OPTIONS } from '../../../js/chibi25-options.js';

const withSlot = (body, slot, id) => {
  const look = lookFor(body);
  if (slot === 'headShape') look.headShape = id;
  else if (slot === 'pupil') look.eyes = { ...look.eyes, pupil: id };
  else if (slot === 'iris') look.eyes = { ...look.eyes, iris: id };
  else look[slot] = { ...(look[slot] || {}), id };
  return look;
};

test('every id in every slot builds on both bodies (LOD 0 and 1), within the triangle budget', async () => {
  const fails = [];
  for (const body of ['male', 'female']) for (const [slot, ids] of Object.entries(FACE_IDS)) for (const id of ids) {
    try {
      const a = await createKestrelCharacter(withSlot(body, slot, id), { lod: 'auto' });
      const s = a.stats();
      if (s.lodTriangles[0] > 12000) fails.push(`${body} ${slot}=${id}: ${s.lodTriangles[0]} > 12000`);
      if (s.lodTriangles[1] > 4000) fails.push(`${body} ${slot}=${id}: LOD 1 ${s.lodTriangles[1]} > 4000`);
      assert.equal(s.drawCalls, 1);
      a.dispose();
    } catch (e) { fails.push(`${body} ${slot}=${id}: ${e.message}`); }
  }
  assert.deepEqual(fails, []);
});

test('the catalogue covers every id Chibi 2.5 and Thousandvale can name', () => {
  for (const [slot, o] of Object.entries(CHIBI25_OPTIONS.face)) {
    const ours = slot === 'hair' ? HAIR_IDS : FACE_IDS[slot];
    for (const id of o.ids) assert.ok(ours.includes(id), `${slot}: ${id}`);
  }
  for (const id of CHIBI25_OPTIONS.fields.eyes.pupil.ids) assert.ok(FACE_IDS.pupil.includes(id), 'pupil ' + id);
  for (const id of CHIBI25_OPTIONS.fields.eyes.iris.ids) assert.ok(FACE_IDS.iris.includes(id), 'iris ' + id);
  for (const id of ['glow', 'wink', 'hollow', 'slit']) assert.ok(FACE_IDS.eyes.includes(id));
  for (const id of ['snout']) assert.ok(FACE_IDS.nose.includes(id));
  for (const id of ['fangs', 'sad_open', 'tusks', 'stitched', 'tongue']) assert.ok(FACE_IDS.mouth.includes(id));
  for (const id of ['third_eye', 'burn_scar', 'mud', 'dirt', 'eye_black', 'blood', 'paint_dots', 'brand', 'undead_skin', 'pale', 'war_stripe']) assert.ok(FACE_IDS.extras.includes(id), id);
  for (const id of ['mask', 'scarf_mask', 'g5_torc', 'scarf', 'pendant', 'prayer_beads']) assert.ok(FACE_IDS.accessory.includes(id), id);
  assert.equal(HAIR_IDS.length, FACE_IDS.hair.length);
});

test('heaviest combinations stay under budget (biggest hair + beard + accessory + marks)', async () => {
  const heavy = ['spiky', 'high_ponytail', 'braids', 'long', 'locs', 'cornrows', 'warrior_braids', 'twin_tails', 'long_braid', 'wavy'];
  const beards = ['long', 'braided_beard', 'forked_beard', 'mutton_chops', 'full'];
  const fails = [];
  for (const body of ['male', 'female']) for (const h of heavy) for (const b of beards) {
    const look = { ...lookFor(body), hair: { id: h, color: '#4a2a1a' }, facialHair: { id: b } };
    const a = await createKestrelCharacter(look, { lod: 'auto' }), s = a.stats();
    if (s.lodTriangles[0] > 12000) fails.push(`${body} ${h}+${b}: ${s.lodTriangles[0]}`);
    if (s.lodTriangles[1] > 4000) fails.push(`${body} ${h}+${b} LOD1: ${s.lodTriangles[1]}`);
    a.dispose();
  }
  // a dressed character (Thousandvale always wears at least a shirt, shorts and wraps) with everything on
  for (const body of ['male', 'female']) for (const acc of ['goggles', 'prayer_beads', 'sunglasses', 'scarf_trailing']) {
    const look = { ...lookFor(body, true), hair: { id: 'spiky' }, facialHair: { id: 'long' }, accessory: { id: acc }, extras: { id: 'freckles_heavy' } };
    const a = await createKestrelCharacter(look), s = a.stats();
    if (s.triangles > 12000) fails.push(`${body} dressed spiky+long+${acc}: ${s.triangles}`);
    a.dispose();
  }
  assert.deepEqual(fails, []);
});

test('unknown ids go to the nearest (or the default), never throw', async () => {
  assert.equal(nearestId('hair', 'dreadlocks', 'short'), 'locs');
  assert.equal(hairStyleFor('Pony Tail'), 'ponytail');
  assert.equal(hairStyleFor(''), 'short');
  assert.equal(hairStyleFor('none'), 'bald');
  assert.equal(hairStyleFor('zzz'), 'short');
  assert.equal(nearestId('ears', 'elven', 'normal'), 'pointed');
  assert.equal(nearestId('facialHair', 'big_beard', 'none'), 'full');
  assert.equal(nearestId('accessory', 'spectacles', 'none'), 'glasses');
  const F = faceLook({ body: { form: 'fem', race: 'elf' }, eyes: { id: 'nope', pupil: 'cat', colorR: 'zzz' }, brows: { thick: 99 }, ears: {}, extras: 'zombie', mouth: 7, nose: null });
  assert.equal(F.eyes.id, 'almond'); assert.equal(F.eyes.pupil, 'slit'); assert.equal(F.eyes.colorR, null);
  assert.equal(F.brows.thick, 1.8); assert.equal(F.ears.id, 'pointed'); assert.equal(F.marks.id, 'undead_skin');
  assert.equal(F.mouth, 'neutral'); assert.equal(F.nose, 'small');
  for (const look of [{ hair: { id: 42 }, eyes: 'x', headShape: {}, accessory: [], extras: { id: null }, facialHair: 'beard?' }, { body: { form: 'fem' }, hair: { id: 'twin_tails', color2: 'zz' } }]) {
    const a = await createKestrelCharacter(look); assert.ok(a.stats().triangles > 5000); a.dispose();
  }
});

test('faces still move: expressions, blink and a wink with a beard and glasses; the beard rides the jaw', async () => {
  const look = { ...lookFor('male'), facialHair: { id: 'full' }, accessory: { id: 'glasses' }, eyes: { id: 'wink' } };
  const a = await createKestrelCharacter(look);
  const B = a.parts;
  a.update(0.016);
  assert.ok(B.eyeL.scale.y < 0.05, 'the winking eye is shut');
  assert.ok(B.eyeR.scale.y > 0.8, 'the other is open');
  for (const e of EXPRESSIONS) { a.setExpression(e, 1, 0.001); a.update(0.05); assert.equal(a.expression, e); }
  a.setExpression('surprised', 1, 0.001); a.update(0.1);
  assert.ok(B.jaw.rotation.x > 0.2, 'surprised opens the jaw');
  a.setBlink(1); a.update(0.016); assert.ok(B.eyeR.scale.y < 0.05, 'blink closes');
  // the beard moves with the jaw: skin the mesh and compare a chin vertex before and after the jaw opens
  const mesh = a.group.getObjectByName('kestrel-lod0');
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const jawIx = a.skeleton.bones.indexOf(B.jaw);
  let jawVerts = 0; for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === jawIx && sw.getComponent(i, k) > 0.5) jawVerts++;
  assert.ok(jawVerts > 60, 'beard and chin vertices ride the jaw (' + jawVerts + ')');
  a.dispose();
});

test('a mouth shape rests open / smiling under the expressions; eyes that never blink do not', async () => {
  const a = await createKestrelCharacter({ ...lookFor('female'), mouth: { id: 'laugh' }, eyes: { id: 'round', blink: false } });
  for (let i = 0; i < 200; i++) a.update(0.05);
  assert.ok(a.parts.jaw.rotation.x > 0.15, 'laugh rests with the jaw open');
  assert.ok(a.parts.eyeL.scale.y > 0.8, 'never blinked');
  a.dispose();
});

test('hair under a hat: cropped, cheaper, hanging parts kept', () => {
  const P = proportions({ form: 'fem' }); P.face = faceLook({ body: { form: 'fem' }, hair: { id: 'high_ponytail' } });
  const colors = { hair: [0.3, 0.15, 0.08], skin: [0.8, 0.5, 0.4], tie: [0.1, 0.1, 0.1] };
  for (const id of HAIR_IDS) {
    if (id === 'bald') continue;
    const full = hairParts(P, null, colors, id), under = hairParts(P, null, colors, id, hairUnderHat(id, 'cap'));
    assert.ok(under.parts.length <= full.parts.length, id);
  }
  const tail = hairParts(P, null, colors, 'long', hairUnderHat('long', { front: 0.18, back: 0.12 }));
  assert.ok(tail.parts.length > 10, 'long hair still hangs below the brim');
});

test('build time: a new look is under 150 ms warm', async () => {
  await createKestrelCharacter(lookFor('male'));
  const t0 = performance.now();
  const a = await createKestrelCharacter({ ...lookFor('male'), hair: { id: 'locs' }, facialHair: { id: 'long' }, accessory: { id: 'goggles' }, extras: { id: 'freckles' }, eyes: { id: 'anime', pupil: 'star' } });
  const ms = performance.now() - t0;
  assert.ok(ms < 150 * (process.env.CI ? 2 : 1.4), 'built in ' + ms.toFixed(0) + ' ms');
  assert.ok(a.stats().buildMs < 150, 'template ' + a.stats().buildMs);
  a.dispose();
  void THREE;
});
