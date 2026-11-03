import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const { createChibi2Character } = await import('../js/chibi2.js');
const { createChibi26Character } = await import('../js/chibi26.js');

test('M10 2.6 expression and talking controls move the jaw without adding meshes', async () => {
  const actor = await createChibi26Character({ body: { race: 'human', form: 'fem' }, eyes: { id: 'round', rot: 20 } });
  const drawCalls = actor.stats().meshes, jaw = actor.parts.jaw, mouth = actor.parts.mouth;
  assert.equal(actor.setExpression('surprised', 0.8), true);
  assert.equal(actor.setMouthShape('ah', 1), true);
  actor.update(1 / 60);
  assert.ok(Math.abs(jaw.rotation.x) > 0);
  assert.ok(mouth.scale.y > 1);
  assert.ok(mouth.position.z > actor.metrics().headHeight * 0.4, 'mouth anchor stays on the face surface');
  assert.ok(Math.abs(actor.parts.eyeL.rotation.z + 20 * Math.PI / 180) < 1e-6, 'expression update preserves the eye tilt dial');
  assert.equal(actor.stats().meshes, drawCalls);
  assert.equal(actor.setMouthShape('not-a-phoneme'), false);
  const legacy = await createChibi2Character({ body: { v: 2.5 } }, { v25: true });
  assert.equal(legacy.setExpression('happy'), false);
  legacy.dispose(); actor.dispose();
});
