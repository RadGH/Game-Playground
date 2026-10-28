// Kestrel kit in Thousandvale (batch 1): Chibi 2 looks on the Kestrel body — every game clip, holds, grips, gear, budgets.
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/kit/tests/tv.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKestrelCharacter } from '../js/kestrel.js';
import { kestrelLookFromChibi, formForChibi, garmentsForChibi, RACE_K } from '../js/from-chibi.js';
import { itemRule, stretchPoint } from '../js/hold-scale.js';
import { CHIBI2_MOUNT_ANIMS } from '../../../js/chibi2-motion.js';
import { CHIBI2_DUAL_ANIMS, CHIBI2_ANGLE_ANIMS, CHIBI2_REVIVE_ANIMS } from '../../../js/chibi2-motion-dual.js';
import { CHIBI2_PROF_ANIMS } from '../../../js/chibi2-motion-prof.js';
import { CHIBI2_REST_ANIMS } from '../../../js/chibi2-motion-rest.js';
import { kestrelRate } from '../../../../prototypes/thousandvale/js/client/kestrel-body.js';
import { charsMode } from '../../../../prototypes/thousandvale/js/client/chars-mode.js';

// Thousandvale's list (js/client/actors.js CHIBI_ANIMS)
const GAME = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead', 'swim', 'sitGround', 'drink', 'cheer', 'bowGreet', 'point', 'dance', ...CHIBI2_MOUNT_ANIMS, ...CHIBI2_DUAL_ANIMS, ...CHIBI2_ANGLE_ANIMS, ...CHIBI2_REVIVE_ANIMS, ...CHIBI2_PROF_ANIMS, ...CHIBI2_REST_ANIMS];
const base = { body: { height: 0.5, width: 0.5, skin: '#e0b090', race: 'human' }, headShape: 'round', hair: { id: 'short', color: '#553322' }, eyes: { id: 'round', color: '#335' }, facialHair: { id: 'goatee' }, top: { id: 'tunic', color: '#6a5a3a' }, bottom: { id: 'pants', color: '#3a3a3a' }, shoes: { id: 'boots', color: '#3a2a1a' } };
const look = extra => kestrelLookFromChibi({ ...base, ...extra });
const W = (id, color = '#c8ccd6') => ({ id, color });
const at = (a, name) => a.group.getObjectByName(name).getWorldPosition(new THREE.Vector3());

test('switch and rate rule (pure)', () => {
  assert.equal(charsMode('?chars=kestrel'), 'kestrel');
  assert.equal(charsMode('?a=1&chars=kestrel&b'), 'kestrel');
  assert.equal(charsMode(''), null);
  assert.equal(charsMode('?chars=kestrel-fable'), null);
  // a Kestrel walk covering 1.4 m in 1.05 s at rate 1, asked for Chibi's (2.0 m in 1.05 s): faster, so the feet stay planted
  assert.ok(Math.abs(kestrelRate(1, 'walk', 1.4) - 2.0 / 1.4) < 1e-9);
  assert.equal(kestrelRate(1.3, 'idle', 0), 1.3);
});

test('look rules: form, clothes, races', () => {
  assert.equal(formForChibi({ facialHair: { id: 'full' }, hair: { id: 'ponytail' } }), 'masc');
  assert.equal(formForChibi({ facialHair: { id: 'none' }, hair: { id: 'ponytail' } }), 'fem');
  assert.equal(formForChibi({ body: { form: 'fem' }, facialHair: { id: 'full' } }), 'fem');
  assert.equal(formForChibi({ hair: { id: 'short' } }), 'masc');
  const robe = garmentsForChibi({ top: { id: 'trim_robe', color: '#2a3a8a' }, bottom: { id: 'none' }, shoes: { id: 'slippers', color: '#222' } });
  // batch 4: every id passes through to the clothes catalogue (no stand-in shirt / trousers / boots)
  assert.deepEqual([robe.top.id, robe.top.color, robe.bottom, robe.shoes.id], ['trim_robe', '#2a3a8a', undefined, 'slippers']);
  for (const r of ['human', 'elf', 'dwarf', 'halfling']) assert.ok(RACE_K[r], r);
  assert.ok(look({ body: { ...base.body, race: 'dwarf' } }).body.raceK.scale < 0.8);
});

test('hand items: the grip zone keeps a hand size, the rest stretches', () => {
  const r = itemRule('blade');
  assert.ok(Math.abs(stretchPoint(r, 0, 0.05, 0)[1] - 0.05 * r.a) < 1e-9);
  assert.ok(stretchPoint(r, 0, -0.5, 0)[1] < -0.5);
  assert.deepEqual(stretchPoint(itemRule('bow'), 0, 0, 0.4), [0, 0, 0.4 * itemRule('bow').u]);
});

test('every game clip on a Kestrel body, sword + shield + cape: budgets, grips, holds', async () => {
  const a = await createKestrelCharacter(look({ held: W('fh_longsword'), offhand: W('fh_heater_shield', '#833'), cape: W('travel_cloak', '#2a4a8a'), decor: W('pauldrons', '#777') }), { anims: GAME });
  const s = a.stats();
  assert.equal(s.drawCalls, 1);
  assert.ok(s.bones <= 70, `${s.bones} bones`);
  assert.ok(s.gearTriangles > 300, `gear built (${s.gearTriangles})`);
  assert.ok(s.triangles <= 15000, `${s.triangles} triangles with gear (the outfit allowance, CONTRACT §5)`);
  assert.deepEqual([a.hold.right, a.hold.left], ['blade', 'shield']);
  for (const n of ['gripR', 'gripL', 'handR', 'handL', 'head', 'hips', 'chest']) assert.ok(a.group.getObjectByName(n)?.isBone, n);
  for (const n of ['handR', 'gripR']) assert.ok(a.parts[n] && !a.parts[n].isBone, n + ' is the Chibi-axes frame');
  for (const name of GAME) {
    a.setAnim(name, 0, true); a.update(0.05); a.update(0.05);
    assert.equal(a.anim, name, name + ' resolves');
    a.group.updateMatrixWorld(true);
    for (const f of ['footL', 'footR']) assert.ok(Number.isFinite(at(a, f).y), name + ' finite');
  }
  // a one-shot goes back to idle; a hands-free clip puts the sword away
  a.setAnim('attack', 0, true); for (let i = 0; i < 30; i++) a.update(0.1);
  assert.equal(a.anim, 'idle');
  a.setAnim('wave', 0); for (let i = 0; i < 8; i++) a.update(0.1);
  assert.ok(a.group.getObjectByName('gripR').scale.x < 0.05, 'wave is hands-free');
  a.setAnim('idle', 0); a.update(0.2);
  assert.ok(a.group.getObjectByName('gripR').scale.x > 0.9, 'back in hand');
  a.dispose();
});

test('feet stay above the ground sitting; two hands meet on a two-hander', async () => {
  const a = await createKestrelCharacter(look({ held: W('fh_greatsword'), offhand: W('none') }), { anims: ['idle', 'ready', 'guard', 'sitGround', 'sitHold'] });
  assert.equal(a.hold.twoHand, true);
  for (const n of ['sitGround', 'sitHold']) {
    a.setAnim(n, 0, true); a.update(0.01); a.freeze(2); a.update(0.01); a.group.updateMatrixWorld(true);
    for (const f of ['footL', 'footR']) assert.ok(at(a, f).y > 0.05, `${n} ${f} ${at(a, f).y.toFixed(3)}`);
    a.freeze(null);
  }
  for (const n of ['ready', 'guard']) {
    a.setAnim(n, 0, true); a.update(0.01); a.freeze(0.4); a.update(0.01); a.group.updateMatrixWorld(true);
    const m = a.parts.gripR.matrixWorld.clone().invert(), l = at(a, 'gripL').applyMatrix4(m);
    assert.ok(Math.hypot(l.x, l.z) < 0.03, `${n}: left fist ${Math.hypot(l.x, l.z).toFixed(3)} m off the hilt`);
    a.freeze(null);
  }
  a.dispose();
});

test('race proportions and the same look again is a cache hit', async () => {
  const d = await createKestrelCharacter(look({ body: { ...base.body, race: 'dwarf' } }), { anims: ['idle'] });
  const h = await createKestrelCharacter(look({}), { anims: ['idle'] });
  assert.ok(d.metrics().height < h.metrics().height * 0.82);
  const h2 = await createKestrelCharacter(look({}), { anims: ['idle'] });
  assert.equal(h2.stats().cacheHit, true);
  for (const x of [d, h, h2]) x.dispose();
});
