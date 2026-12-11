// Water Kit S7 (2026-12-11): painter's rule on the style colours, ice, the falls' foam pool, the sound levels.
//   node --test waterkit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { waterStyles, waterStyle, styleFor, KINDS, createWaterWorld, createWaterView, waterLevels, falloff } = await import('../js/kit.js');

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
test("painter's rule: no style colour is near-black, and dark water keeps a colour (never grey)", () => {
  for (const { id } of waterStyles()) {
    const s = waterStyle(id);
    for (const k of ['shallow', 'deep']) {
      const c = rgb(s[k]), v = Math.max(...c), chroma = (v - Math.min(...c)) / v;
      assert.ok(v >= 0.22, `${id}.${k} ${s[k]}: value ${v.toFixed(2)} under 0.22 (near-black)`);
      if (v < 0.4) assert.ok(chroma >= 0.25, `${id}.${k} ${s[k]}: a dark colour with too little colour in it (${chroma.toFixed(2)})`);
    }
  }
});

test('ice: frozen styles for still water, a winter look per kind, rivers keep flowing; standing on solid ice', () => {
  for (const id of ['frozen_lake', 'thin_ice', 'drift_ice', 'frozen_puddle']) assert.ok(waterStyle(id).ice > 0, id);
  for (const k of ['lake', 'pond', 'sea', 'puddle']) assert.ok(styleFor(k, 'meadow', { frozen: true }).ice > 0, k);
  assert.equal(styleFor('river', 'tundra', { frozen: true }).ice, 0);
  assert.equal(styleFor('lake', 'meadow').ice, 0, 'not frozen unless asked');
  for (const { id } of waterStyles()) assert.ok(waterStyle(id).ice >= 0 && waterStyle(id).ice <= 1, id);
  const W = createWaterWorld({ groundAt: () => 0 });
  W.add({ kind: 'lake', style: 'frozen_lake', level: 2, shape: { x: 0, z: 0, r: 20 } });
  const on = W.inWater(0, 2, 0), under = W.inWater(0, 0.5, 0);
  assert.ok(!on.wet && !on.wade && !on.swim && on.onIce, 'standing on the ice');
  assert.ok(!under.swim, 'never swimming in solid ice');
  W.setWaves('rolling');
  assert.equal(W.bodies[0].wave.waves, 0, 'ice never rolls');
  const T = createWaterWorld({ groundAt: () => 0 });
  T.add({ kind: 'pond', style: 'thin_ice', level: 2, shape: { x: 0, z: 0, r: 8 } });
  assert.ok(T.inWater(0, 1, 0).swim, 'thin ice is water: you go through it');
});

test('falls: a river over a drop gets a pool of white water at its foot (draw.js), none upstream', () => {
  const ground = (x, z) => (x < 0 ? 3 : 0) - 1.2 * Math.max(0, 1 - Math.abs(z) / 6);
  const surf = x => (x < -1 ? 2.6 : x > 1 ? -0.4 : 2.6 - 3 * (x + 1) / 2);
  const W = createWaterWorld({ groundAt: ground });
  W.add({ kind: 'river', style: 'mountain_stream', path: [[-30, 0], [-10, 0], [10, 0], [30, 0]], width: 8, surface: (x) => surf(x) });
  const v = createWaterView(W, { quality: 'medium' });
  const mesh = v.group.children.find(o => o.isMesh && o.geometry.getAttribute('aFoam'));
  const P = mesh.geometry.getAttribute('position'), F = mesh.geometry.getAttribute('aFoam');
  let below = 0, above = 0;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (Math.abs(z) > 3) continue; if (x > 1.5 && x < 5) below = Math.max(below, F.getX(i)); if (x < -6 && x > -20) above = Math.max(above, F.getX(i)); }
  assert.ok(below > 0.6, `foam at the foot ${below}`);
  assert.ok(above < 0.3, `foam upstream ${above}`);
});

test('sound: a river murmurs louder nearer, the falls roar by distance, the sea surfs, ice is silent', () => {
  assert.equal(falloff(2, 3, 40), 1); assert.equal(falloff(50, 3, 40), 0); assert.ok(falloff(20, 3, 40) > 0 && falloff(20, 3, 40) < 1);
  const W = createWaterWorld({ groundAt: (x, z) => (Math.abs(z) < 5 ? -1 : 1) });
  W.add({ kind: 'river', style: 'mountain_stream', path: [[-100, 0], [100, 0]], width: 8, surface: () => 0 });
  const near = waterLevels(W, 0, 2), far = waterLevels(W, 0, 35), none = waterLevels(W, 0, 300);
  assert.ok(near.murmur > far.murmur && far.murmur >= 0 && none.murmur === 0, JSON.stringify([near, far, none]));
  const roar = waterLevels(W, 0, 300, { falls: [{ x: 0, z: 320, strength: 0.8 }] });
  assert.ok(roar.roar > 0.5);
  const S = createWaterWorld({ groundAt: x => (x < 0 ? 1 : -3) });
  S.add({ kind: 'sea', style: 'temperate_sea', level: 0, bounds: [0, -100, 200, 100] });
  assert.ok(waterLevels(S, -5, 0).surf > 0.3);
  const I = createWaterWorld({ groundAt: () => -2 });
  I.add({ kind: 'lake', style: 'frozen_lake', level: 0, shape: { x: 0, z: 0, r: 40 } });
  assert.deepEqual(waterLevels(I, 0, 0), { murmur: 0, roar: 0, surf: 0 });
});
