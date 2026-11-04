import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { SkinBuilder } = await import('../js/chibi2-geometry.js');
const { createChibi2Character } = await import('../js/chibi2.js');

test('M11 cloth, leather, metal, wood, hair, stone and skin use separate atlas bands without extra draw calls', () => {
  const bone = new THREE.Bone(); bone.userData.index = 0; bone.updateMatrixWorld(true);
  const builder = new SkinBuilder({ v26: true, textures: true, byName: { root: bone } });
  const names = [['cloth', 0], ['leather', 1], ['wood', 3], ['hair', 4], ['stone', 5], ['skin', 6]];
  for (const [name] of names) builder.add(new THREE.BoxGeometry(), 'root', '#777777', { surface: name });
  builder.add(new THREE.BoxGeometry(), 'root', '#aaaaaa', { metal: true });
  const parts = builder.finish();
  assert.equal(parts.length, 2, 'surface classes remain merged into the two material buckets');
  const cloth = parts.find(part => part.name === 'cloth'), metal = parts.find(part => part.name === 'metal');
  assert.equal(cloth.material.map.image.width, 8); assert.equal(cloth.material.map.image.height, 56);
  assert.equal(metal.material.map.image.height, 56);
  const classes = cloth.geometry.attributes.surfaceClass.array;
  for (const [name, code] of names) assert.ok(classes.includes(code), `${name} atlas band ${code}`);
  assert.ok(metal.geometry.attributes.surfaceClass.array.every(value => value === 2), 'metal material uses the metal atlas band');
  assert.ok(cloth.geometry.attributes.skinMask.array.includes(1), 'skin stays marked for the shader map bypass');
  assert.ok(cloth.geometry.attributes.uv, 'high graphics retains per-surface UVs');
  let shader = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>' };
  cloth.material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('vSkinMask = skinMask'), 'vertex mask reaches the varying');
  assert.ok(shader.fragmentShader.includes('diffuseColor.rgb / max(sampledDiffuseColor.rgb'), 'skin shader bypass is injected at the map include');
  assert.ok(shader.fragmentShader.includes('mix(diffuseColor.rgb, diffuseColor.rgb / max(sampledDiffuseColor.rgb'), 'a skin mask of one restores the untextured vertex color');
  assert.ok(shader.fragmentShader.includes('roughnessFactor = mix(roughnessFactor, 0.7, vSkinMask)'), 'skin gets its own roughness');
  for (const part of parts) { part.geometry.dispose(); part.material.map?.dispose(); part.material.dispose(); }
});

test('M11 Human Wayfarer skin vertices use the skin band while tunic vertices use cloth', async () => {
  const data = JSON.parse(readFileSync(new URL('../data/chibi2-presets.json', import.meta.url)));
  const look = data.presets.find(row => row.id === 'wayfarer').avatar, trace = [];
  const actor = await createChibi2Character(look, { v25: true, v26: true, trace });
  for (const side of ['L', 'R']) {
    const hand = trace.filter(part => part.tag === 'body' && part.bone === 'hand' + side);
    assert.ok(hand.length >= 2 && hand.every(part => part.surface === 'skin'), `hand${side} is skin-masked`);
  }
  assert.ok(trace.some(part => part.tag === 'body' && part.bone.startsWith('arm') && part.surface == null), 'the Wayfarer tunic remains textured cloth');
  const mask = []; actor.group.traverse(o => { if (o.isSkinnedMesh) mask.push(...o.geometry.attributes.skinMask.array); });
  assert.ok(mask.includes(1) && mask.includes(0), 'the merged renderer mesh keeps both skin and cloth classifications');
  actor.dispose();
});
