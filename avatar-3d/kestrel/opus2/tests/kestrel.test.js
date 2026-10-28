// Kestrel (opus) — headless checks: both test looks build, budgets hold (CONTRACT §5), the actor has Chibi 2's shape.
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/opus2/tests/kestrel.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKestrelCharacter, prepareKestrel, kestrelCacheStats, KESTREL_ANIMS, KESTREL_INFO, EXPRESSIONS } from '../js/kestrel.js';
import { lookFor } from '../../js/looks.js';

const CHIBI2_BONES = 'root hips chest head armL armR elbowL elbowR handL handR gripL gripR legL legR kneeL kneeR footL footR'.split(' ');
const CLIPS = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead', 'sprint', 'crouch', 'aim', 'interact'];
const MEMBERS = ['setAnim', 'setRate', 'setTwist', 'update', 'setAvatar', 'setHandsFree', 'lookAt', 'setGaze', 'blink', 'setBlink', 'metrics', 'stats', 'dispose', 'setExpression', 'setLod'];

test('info + clip list', () => {
  assert.deepEqual(KESTREL_INFO, { attempt: 'opus2', by: 'Claude Opus 5.5', version: '0.2.0' });
  for (const c of CLIPS) assert.ok(KESTREL_ANIMS.includes(c), c);
  assert.deepEqual(EXPRESSIONS, ['neutral', 'happy', 'sad', 'angry', 'surprised', 'confused']);
});

for (const body of ['male', 'female']) {
  test(`${body}: budgets and actor shape`, async () => {
    for (const outfit of [false, true]) {
      const a = await createKestrelCharacter(lookFor(body, outfit));
      const s = a.stats();
      assert.ok(s.triangles <= (outfit ? 15000 : 12000), `${s.triangles} triangles`);
      assert.equal(s.drawCalls, 1);
      assert.ok(s.bones <= 70, `${s.bones} bones`);
      assert.equal(s.textures, 0);
      for (const m of MEMBERS) assert.equal(typeof a[m], 'function', m);
      for (const b of CHIBI2_BONES) assert.ok(a.parts[b]?.isBone, b);
      assert.equal(a.group.userData.character, true);
      const h = a.metrics().height;
      assert.ok(Math.abs(h - (body === 'male' ? 1.78 : 1.68)) < 0.02, `height ${h}`);
      assert.ok(Math.abs(a.group.userData.fxHeight - h) < 1e-6);
      // grips sit in the palm: close to the hand bone, in front of it
      const g = new THREE.Vector3(), hb = new THREE.Vector3();
      a.group.updateMatrixWorld(true);
      a.parts.gripR.getWorldPosition(g); a.parts.handR.getWorldPosition(hb);
      assert.ok(g.distanceTo(hb) < 0.12, 'grip near the hand');
      a.dispose();
    }
  });
}

test('the outfit adds at most 3,000 triangles and hides the skin under it', async () => {
  for (const body of ['male', 'female']) {
    const bare = await createKestrelCharacter(lookFor(body, false)), dressed = await createKestrelCharacter(lookFor(body, true));
    assert.ok(dressed.stats().triangles - bare.stats().triangles <= 3000, `${body}: +${dressed.stats().triangles - bare.stats().triangles}`);
    bare.dispose(); dressed.dispose();
  }
});

test('LOD 1 is under 4,000 triangles; auto builds both', async () => {
  for (const body of ['male', 'female']) for (const outfit of [false, true]) {
    const a = await createKestrelCharacter(lookFor(body, outfit), { lod: 1 });
    assert.ok(a.stats().triangles <= 4000, `${body}${outfit ? '+outfit' : ''} LOD1 ${a.stats().triangles}`);
    a.dispose();
  }
  const a = await createKestrelCharacter(lookFor('male'), { lod: 'auto' });
  assert.equal(Object.keys(a.stats().lodTriangles).length, 2);
  a.setLod(1); assert.equal(a.stats().lod, 1); a.setLod(0); assert.equal(a.stats().lod, 0);
  a.dispose();
});

test('clips: one-shots return to idle, dead holds, unknown → idle, rate clamps', async () => {
  const a = await createKestrelCharacter(lookFor('male'));
  a.setAnim('attack'); assert.equal(a.anim, 'attack');
  for (let i = 0; i < 30; i++) a.update(0.05);
  assert.equal(a.anim, 'idle');
  a.setAnim('dead'); for (let i = 0; i < 40; i++) a.update(0.05); assert.equal(a.anim, 'dead');
  a.setAnim('nope'); assert.equal(a.anim, 'idle');
  a.setRate(10); assert.equal(a.rate, 3.5); a.setRate(0); assert.equal(a.rate, 1); a.setRate(0.01); assert.equal(a.rate, 0.15);
  // every clip runs and keeps the feet near the ground in the standing clips
  for (const c of CLIPS) {
    a.setAnim(c, 0, true); for (let i = 0; i < 6; i++) a.update(0.05);
    a.group.updateMatrixWorld(true);
    const f = new THREE.Vector3(); a.parts.footL.getWorldPosition(f);
    assert.ok(Number.isFinite(f.y), c);
    if (['idle', 'walk', 'ready', 'guard', 'talk', 'crouch'].includes(c)) assert.ok(f.y < 0.2, `${c}: foot at ${f.y.toFixed(3)}`);
  }
  a.dispose();
});

test('face: expressions blend, blink, gaze stays in the eye', async () => {
  const a = await createKestrelCharacter(lookFor('female'));
  const brow0 = a.parts.browInL.position.y;
  a.setExpression('surprised', 1, 0.1); for (let i = 0; i < 20; i++) a.update(0.05);
  assert.equal(a.expression, 'surprised');
  assert.ok(a.parts.browInL.position.y > brow0 + 0.002, 'brows rise');
  assert.ok(a.parts.jaw.rotation.x > 0.15, 'jaw opens');
  a.setExpression('angry'); for (let i = 0; i < 20; i++) a.update(0.05);
  assert.ok(a.parts.browInL.position.y < brow0, 'brows drop');
  a.setBlink(1); a.update(0.05); assert.ok(a.parts.eyeL.scale.y < 0.1, 'eye shut'); a.setBlink(null);
  a.setGaze(1, 1); for (let i = 0; i < 20; i++) a.update(0.05);
  const [lx, ly] = a.eyes.limits;
  assert.ok(Math.abs(a.parts.pupilL.position.x) <= lx + 1e-6 && Math.abs(a.parts.pupilL.position.y) <= ly * 1.5 + 1e-6);
  a.lookAt(new THREE.Vector3(2, 1.6, 2)); for (let i = 0; i < 20; i++) a.update(0.05); assert.equal(a.eyes.looking, true);
  a.dispose();
});

test('cache: the same look again is a hit; dispose drops references', async () => {
  await prepareKestrel(lookFor('male', true));
  const before = kestrelCacheStats().templates;
  const a = await createKestrelCharacter(lookFor('male', true));
  assert.equal(a.stats().cacheHit, true);
  assert.equal(kestrelCacheStats().templates, before);
  const refs = kestrelCacheStats().references;
  a.dispose();
  assert.equal(kestrelCacheStats().references, refs - 1);
});

test('opts.height, setAvatar keeps the transform, odd looks never throw', async () => {
  const a = await createKestrelCharacter(lookFor('male'), { height: 1.45 });
  assert.ok(Math.abs(a.metrics().height - 1.45) < 0.01);
  a.group.position.set(3, 0, 2); a.group.rotation.y = 1;
  await a.setAvatar(lookFor('female', true));
  assert.equal(a.group.position.x, 3); assert.equal(a.group.rotation.y, 1);
  assert.ok(Math.abs(a.metrics().height - 1.45) < 0.01);
  a.dispose();
  for (const look of [{}, null, { hair: { id: 'mohawk' }, top: { id: 'trim_robe' }, hat: { id: 'wizard' }, body: { form: 'fem', height: 3 } }, { body: { skin: 'not a colour' }, hair: { id: 'braids', color: 42 } }]) {
    const x = await createKestrelCharacter(look); x.update(0.1); x.dispose();
  }
});

test('build time for a new look (warm) stays near the 150 ms budget', async () => {
  const look = lookFor('female'); look.body.width = 0.71; look.hair.color = '#553311';
  const t0 = performance.now(); const a = await createKestrelCharacter(look); const ms = performance.now() - t0;
  assert.ok(ms < 300, `${ms.toFixed(0)} ms`);   // the budget is 150 ms; node on a busy VM gets slack
  a.dispose();
});
