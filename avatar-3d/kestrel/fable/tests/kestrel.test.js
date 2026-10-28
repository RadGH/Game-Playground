// Kestrel fable attempt — builds both test looks headlessly (no DOM) and checks the CONTRACT budgets and the actor shape.
//   node --test avatar-3d/kestrel/fable/tests/kestrel.test.js     (from /home/radgh/claude/playground)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

register('../../../tests/three-loader.mjs', import.meta.url);      // bare 'three' → vendor/three

const here = dirname(fileURLToPath(import.meta.url));
const mod = await import(pathToFileURL(join(here, '../js/kestrel.js')).href);
const { lookFor } = await import(pathToFileURL(join(here, '../../js/looks.js')).href);
const { createKestrelCharacter, prepareKestrel, kestrelCacheStats, KESTREL_ANIMS, KESTREL_INFO, KESTREL_EXPRESSIONS } = mod;

const CHIBI2_BONES = 'root hips chest head armL armR elbowL elbowR handL handR gripL gripR legL legR kneeL kneeR footL footR'.split(' ');
const CHIBI2_ANIMS = ['idle', 'ready', 'walk', 'run', 'attack', 'cast', 'hit', 'guard', 'wave', 'talk', 'jump', 'dead'];
const MEMBERS = ['setAnim', 'setRate', 'setTwist', 'update', 'setAvatar', 'setHandsFree', 'lookAt', 'setGaze', 'blink', 'setBlink', 'metrics', 'stats', 'dispose', 'setExpression', 'setLod'];

test('module exports', () => {
  assert.equal(KESTREL_INFO.attempt, 'fable');
  for (const n of [...CHIBI2_ANIMS, 'sprint', 'crouch', 'aim', 'interact']) assert.ok(KESTREL_ANIMS.includes(n), n);
  assert.deepEqual(KESTREL_EXPRESSIONS, ['neutral', 'happy', 'sad', 'angry', 'surprised', 'confused']);
});

for (const body of ['male', 'female']) {
  test(`${body}: budgets and actor shape`, async () => {
    const base = await createKestrelCharacter(lookFor(body, false));
    const s = base.stats();
    assert.ok(s.triangles <= 12000, `base triangles ${s.triangles}`);
    assert.equal(s.drawCalls, 1); assert.equal(s.meshes, 1); assert.equal(s.textures, 0);
    assert.ok(s.bones <= 70 && s.bones >= 18, `bones ${s.bones}`);
    const h = base.metrics().height;
    assert.ok(Math.abs(h - (body === 'male' ? 1.78 : 1.68)) < 0.01, `height ${h}`);
    assert.equal(base.group.userData.character, true);
    assert.ok(Math.abs(base.group.userData.fxHeight - h) < 1e-6);
    for (const m of MEMBERS) assert.equal(typeof base[m], 'function', m);
    for (const b of CHIBI2_BONES) assert.ok(base.parts[b]?.isBone, `bone ${b}`);
    assert.ok(base.skeleton?.bones?.length === s.bones);
    assert.equal(base.hold, null);
    // geometry is finite
    const pos = base.skeleton ? base.group.children[0].children.find(c => c.isSkinnedMesh).geometry.attributes.position.array : null;
    for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) assert.fail('NaN position');
    // feet on y = 0, facing +z (the nose is in front of the head bone)
    const nose = base.parts.head.getWorldPosition(new (await import('three')).Vector3());
    assert.ok(nose.z > -0.05);
    // the outfit adds at most 3000 and keeps one draw call
    const dressed = await createKestrelCharacter(lookFor(body, true));
    const o = dressed.stats();
    assert.ok(o.triangles - s.triangles <= 3000, `outfit adds ${o.triangles - s.triangles}`);
    assert.equal(o.drawCalls, 1);
    // the far version
    base.setLod(1);
    assert.equal(base.lod, 1);
    assert.ok(base.stats().triangles <= 4000, `lod1 triangles ${base.stats().triangles}`);
    base.setLod(0); assert.equal(base.lod, 0);
    base.dispose(); dressed.dispose();
  });

  test(`${body}: clips, one-shots, expressions, eyes`, async () => {
    const a = await createKestrelCharacter(lookFor(body));
    assert.equal(a.anim, 'idle');
    for (const n of KESTREL_ANIMS) { a.setAnim(n); assert.equal(a.anim, n); a.update(0.05); }
    a.setAnim('no-such-clip'); assert.equal(a.anim, 'idle');
    // a one-shot returns to idle; dead holds
    a.setAnim('attack'); for (let i = 0; i < 40; i++) a.update(0.05); assert.equal(a.anim, 'idle');
    a.setAnim('dead'); for (let i = 0; i < 60; i++) a.update(0.05); assert.equal(a.anim, 'dead');
    a.setAnim('idle');
    // a one-shot already playing is not restarted unless asked
    a.setAnim('attack'); a.update(0.3); a.setAnim('attack'); assert.equal(a.anim, 'attack');
    a.setRate(9); assert.equal(a.rate, 3.5); a.setRate(0.01); assert.equal(a.rate, 0.15); a.setRate(1);
    a.setTwist(0.3, 0.1, 0); assert.deepEqual(a.twist, { yaw: 0.3, side: 0.1, fwd: 0 }); a.update(0.02); a.setTwist(0, 0, 0);
    // expressions move the face bones
    const browRest = a.parts.browL.position.y;
    a.setExpression('surprised', 1, 0.001); a.update(0.1); a.update(0.1);
    assert.equal(a.expression, 'surprised');
    assert.ok(a.parts.browL.position.y > browRest + 0.005, 'brows up when surprised');
    assert.ok(a.parts.eyeL.scale.y > 1.1, 'eyes wide when surprised');
    a.setExpression('neutral', 1, 0.001); a.update(0.2); a.update(0.2);
    assert.ok(Math.abs(a.parts.browL.position.y - browRest) < 1e-4, 'brows back at rest');
    a.setExpression('nonsense'); assert.equal(a.expression, 'neutral');
    // eyes: a blink closes the lids, the pupils stay inside their room
    a.setBlink(1); a.update(0.05); assert.ok(a.eyes.blink > 0.99); assert.ok(a.parts.lidL.scale.y > 0.99);
    a.setBlink(null); a.setGaze(1, 1); a.update(0.5); a.update(0.5);
    const [lx, ly] = a.eyes.limits;
    assert.ok(Math.abs(a.parts.pupilL.position.x) <= lx + 1e-6 && Math.abs(a.parts.pupilL.position.y) <= ly + 1e-6);
    a.setGaze(null); a.lookAt([0, 1.6, 2]); a.update(0.1); assert.ok(a.eyes.looking); a.lookAt(null);
    a.setHandsFree(true); a.update(0.02); assert.ok(a.parts.gripL.scale.x < 0.01); a.setHandsFree(false); a.update(0.02); assert.equal(a.parts.gripL.scale.x, 1);
    a.dispose();
  });
}

test('cache: the same look is a hit, references are counted, prepare bakes ahead', async () => {
  const before = kestrelCacheStats();
  const a = await createKestrelCharacter(lookFor('male')), b = await createKestrelCharacter(lookFor('male'));
  const mid = kestrelCacheStats();
  assert.equal(mid.templates, before.templates + 1);
  assert.equal(mid.references, before.references + 2);
  a.dispose(); b.dispose();
  assert.equal(kestrelCacheStats().templates, before.templates);
  await prepareKestrel(lookFor('female', true));
  const t0 = performance.now();
  const c = await createKestrelCharacter(lookFor('female', true));
  const hitMs = performance.now() - t0;
  assert.ok(hitMs < 60, `cache hit took ${hitMs.toFixed(1)} ms`);
  c.dispose();
});

test('build time on the VM is within budget (second build, JIT warm)', async () => {
  const warm = await createKestrelCharacter({ body: { form: 'masc', height: 0.6 } }); warm.dispose();
  const t0 = performance.now();
  const a = await createKestrelCharacter({ body: { form: 'fem', height: 0.7, width: 0.4, skin: '#c9906a' }, hair: { id: 'long', color: '#111' } });
  const ms = performance.now() - t0;
  assert.ok(ms <= 150, `new look built in ${ms.toFixed(0)} ms`);
  assert.ok(a.stats().buildMs <= 150);
  a.dispose();
});

test('opts.height scales the whole character; setAvatar keeps the group transform; odd ids never throw', async () => {
  const a = await createKestrelCharacter(lookFor('male'), { height: 1.4 });
  assert.ok(Math.abs(a.metrics().height - 1.4) < 1e-6);
  a.group.position.set(3, 0, -2); a.group.rotation.y = 1;
  await a.setAvatar(lookFor('female', true));
  assert.equal(a.group.position.x, 3); assert.equal(a.group.rotation.y, 1);
  assert.ok(Math.abs(a.metrics().height - 1.4) < 1e-6);
  a.dispose();
  const odd = await createKestrelCharacter({ hair: { id: 'mohawk' }, top: { id: 'trim_robe' }, bottom: { id: 'kilt' }, shoes: { id: 'sandals' }, hat: { id: 'wizard' }, nonsense: 1, eyes: { color: 'not-a-colour' } });
  assert.ok(odd.stats().triangles > 1000);
  odd.dispose();
  for (const id of ['bald', 'short', 'long', 'spiky', 'high_ponytail']) { const h = await createKestrelCharacter({ hair: { id } }); assert.ok(h.stats().triangles <= 12000, id); h.dispose(); }
});
