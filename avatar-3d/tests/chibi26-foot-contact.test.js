import test from 'node:test';
import assert from 'node:assert/strict';
// registers the three.js loader itself, so it runs under plain `npm run test:unit` too
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createChibi26Character } = await import('../js/chibi26.js');

const look = { body: { race: 'human', v: 2.6, form: 'masc' }, hair: { id: 'short' } };
const point = new THREE.Vector3();

function footMinY(actor, side) {
  let minY = Infinity;
  actor.group.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const indices = mesh.geometry.attributes.skinIndex, weights = mesh.geometry.attributes.skinWeight;
    for (let i = 0; i < indices.count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, best)) best = k;
      if (mesh.skeleton.bones[indices.getComponent(i, best)].name !== 'foot' + side) continue;
      mesh.getVertexPosition(i, point);
      mesh.localToWorld(point);
      minY = Math.min(minY, point.y);
    }
  });
  return minY;
}

test('2.6 walk and run sole vertices stay above ground and retain stance contact', async () => {
  const actor = await createChibi26Character(look, { anims: ['idle', 'walk', 'run'] });
  try {
    for (const clip of ['walk', 'run']) {
      actor.setAnim(clip, 0, true);
      const minima = { L: [], R: [] };
      for (let frame = 0; frame < 32; frame++) {
        actor.update(frame === 0 ? 0 : 0.03);
        actor.group.updateMatrixWorld(true);
        for (const side of ['L', 'R']) minima[side].push(footMinY(actor, side));
      }
      for (const side of ['L', 'R']) {
        assert.ok(minima[side].every(y => y >= -1e-5), `${clip} ${side} sole crossed the floor: ${minima[side]}`);
        assert.ok(minima[side].some(y => y <= 0.015), `${clip} ${side} never reached stance height: ${minima[side]}`);
      }
    }
  } finally {
    actor.dispose();
  }
});
