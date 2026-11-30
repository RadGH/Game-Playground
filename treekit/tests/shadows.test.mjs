// Tree Kit round 4 (2026-11-30, owner: "the shadows are a bit too strong … too many shadows even at the tops of the
// trees"): the soft leaf shadow is wired into three.js's own lights chunk, the tufts look for their shadow toward the
// sun, and crown normals follow the whole canopy (a crown lights as one soft volume). Pictures: tests/shadow-shots.mjs.
//   node --test treekit/tests/shadows.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const T = await import('../js/tufts.js');
const { buildStoryTree } = await import('../js/build.js');
const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };

test('a leaf in shadow keeps some sun and gets the scattered fill; the ground keeps full shadows', () => {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const out = T.softLeafLights(chunk, 0.5, 0.2);
  assert.ok(T.LEAF_SHADOW > 0.3 && T.LEAF_SHADOW < 0.9, 'softened, never black, never shadowless');
  assert.match(out, /directionalLightShadow\.shadowIntensity \* 0\.500,/, 'the sun shadow on a leaf is scaled');
  assert.ok(!/directionalLightShadow\.shadowIntensity,/.test(out), 'no full-strength sun shadow left in the leaf chunk');
  assert.match(out, /irradiance \+= directionalLights\[ 0 \]\.color \* 0\.200/, 'the scattered fill is added');
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, chunk, "three.js's own chunk (the ground, bark) is untouched");
  assert.equal(T.softLeafLights('no shadow here'), 'no shadow here', 'an unknown chunk is left as it was');
});

test('softLeafShadow adds to a material without losing its earlier hooks, and keys its program', () => {
  const m = new THREE.MeshStandardMaterial(); let ran = 0;
  m.onBeforeCompile = () => { ran++; };
  m.customProgramCacheKey = () => 'base';
  T.softLeafShadow(m, 0.5);
  const shader = { fragmentShader: 'x\n#include <lights_fragment_begin>\ny', vertexShader: '', uniforms: {} };
  m.onBeforeCompile(shader, null);
  assert.equal(ran, 1);
  assert.ok(!shader.fragmentShader.includes('#include <lights_fragment_begin>'));
  assert.match(shader.fragmentShader, /shadowIntensity \* 0\.500/);
  assert.match(m.customProgramCacheKey(), /^base\|tk-soft/);
});

test('crown tufts light as one volume: lower tufts face down and outward, upper ones up', () => {
  const t = buildStoryTree('oak', { seed: 4, lod: 1, tufts: atlas });
  const g = t.tufts, pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const cy = t.plan.canopy.c.y;
  let up = 0, nUp = 0, low = 0, nLow = 0;
  for (let i = 0; i < pos.count; i += 4) {
    if (pos.getY(i) > cy + t.plan.canopy.H * 0.4) { up += nor.getY(i); nUp++; }
    if (pos.getY(i) < cy - t.plan.canopy.H * 0.4) { low += nor.getY(i); nLow++; }
  }
  assert.ok(nUp > 10 && nLow > 3, `tufts above (${nUp}) and below (${nLow}) the middle`);
  assert.ok(up / nUp > 0.6, `the top of the crown faces the sky (${(up / nUp).toFixed(2)})`);
  assert.ok(low / nLow < up / nUp - 0.4, `the underside faces lower than the top (${(low / nLow).toFixed(2)})`);
  assert.ok(T.CANOPY_BEND > 0 && T.CANOPY_BEND < 1);
});

test('the shadow lookup moves toward the sun by about a tuft', () => {
  assert.ok(T.TUFT_SUN_REACH >= 0.8 && T.TUFT_SUN_REACH <= 1.6, 'far enough to clear its own card, not through the crown');
});
