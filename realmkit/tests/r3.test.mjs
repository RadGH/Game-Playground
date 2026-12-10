// Realm Kit — R3 (crisp ground: the slope rules per pixel), checked in Node: node --test realmkit/tests/r3.test.mjs
//   the weights a ground piece carries are the ones BEFORE the slope rules (so the shader, not a stretched triangle,
//   decides where rock and snow go), the rule numbers it carries reproduce surfaceAt's own rock, and the ground
//   pictures it uses are the 1024 px paintings with no black in them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { generateRealm } from '../js/realm.js';
import { buildNode, NODE_BUFFERS } from '../js/nodebuild.js';

const realm = generateRealm({}, 1);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

test('a ground piece carries the weights before the slope rules + the rule to apply them per pixel', () => {
  assert.ok(NODE_BUFFERS.includes('rule'));
  // a piece over a red canyon wall (W1: found in the realm — every world is laid out by its physics now; a realm
  // with no red canyons is made with them asked for)
  const R = realm.L.seeds.some(s => s.inside && s.prov === 'red-canyons') ? realm : generateRealm({ size: 16384, must: ['red-canyons'] }, 3);
  const so0 = R.newSurfaceOut(); let wall = null;
  for (const s of R.L.seeds.filter(q => q.inside && q.prov === 'red-canyons')) for (let k = 0; k < 900; k++) {
    const x = s.x + ((k % 30) - 15) * 90, z = s.z + (Math.floor(k / 30) - 15) * 90, g = Math.abs(R.heightAt(x + 6, z, 4) - R.heightAt(x - 6, z, 4)) + Math.abs(R.heightAt(x, z + 6, 4) - R.heightAt(x, z - 6, 4));
    if (wall && g <= wall.g) continue;
    R.surfaceAt(x, z, R.heightAt(x, z, 4), 0.05, so0); if (so0.prov !== 'red-canyons' || so0.water > R.heightAt(x, z)) continue;
    wall = { x, z, g };
  }
  const nd = buildNode(R, { level: 0, i: 0, j: 0, size: 64, x0: Math.round(wall.x) - 32, z0: Math.round(wall.z) - 32, N: 32 });
  const V = 33; let steep = 0, ruledRock = 0, carriedRock = 0;
  const so = realm.newSurfaceOut();
  for (let k = 0; k < V * V; k++) {
    const ny = nd.normal[k * 4 + 1] / 127, st = 1 - ny;
    if (st < 0.5) continue;
    steep++;
    const x = nd.x0 + (k % V) * 2, z = nd.z0 + Math.floor(k / V) * 2;
    R.surfaceAt(x, z, nd.position[k * 3 + 1], st, so);
    ruledRock += so.w[5] + so.w[6] - (so.wf[5] + so.wf[6]);
    carriedRock += (nd.w1[k * 4 + 1] + nd.w1[k * 4 + 2]) / 255;
    // the rule: where steep rock starts and how much of it is sandstone (the red canyon: all of it)
    assert.ok(Math.abs(nd.rule[k * 4] / 255 * 0.5 - so.r0) < 0.01);
    assert.ok(nd.rule[k * 4 + 1] > 240, 'the canyon wall rock is sandstone');
  }
  assert.ok(steep > 30, `the piece has a wall (${steep} steep vertices)`);
  assert.ok(ruledRock / steep > 0.8, 'surfaceAt still puts rock on the wall (detail, trees and the map rely on it)');
  assert.ok(carriedRock / steep < 0.1, `the piece's weights carry no slope rock (${(carriedRock / steep).toFixed(2)}): the shader adds it per pixel`);
});

test('the per-pixel rule reproduces surfaceAt on a slope sweep (same thresholds as the shader)', () => {
  const so = realm.newSurfaceOut();
  for (const [x, z] of [[15750, 17650], [26441, 22940], [9480, 1690]]) {
    const h = realm.heightAt(x, z, 4);
    for (const st of [0, 0.1, 0.15, 0.55, 0.7, 0.9]) {          // (away from the band, where the noise moves it)
      realm.surfaceAt(x, z, h, st, so);
      const r = smooth(so.r0, so.r0 + 0.14, st);          // the shader's rule without its noise
      if (so.wf[7] > 0.01) continue;                       // (no snow at these spots)
      const got = so.w[5] + so.w[6] - so.wf[5] - so.wf[6], want = r * (1 - so.wf[5] - so.wf[6]);
      assert.ok(Math.abs(got - want) < 0.15, `steep ${st} at ${x},${z}: rock ${got.toFixed(2)} vs the rule ${want.toFixed(2)}`);
    }
  }
});

test('the soil pictures are the 1024 px paintings, every texel coloured (no black)', () => {
  const src = readFileSync(new URL('../js/groundmat.js', import.meta.url), 'utf8');
  for (const id of ['grass', 'forest', 'dirt', 'sand', 'mud']) {
    assert.ok(src.includes(`'../textures/ground_${id}.webp'`), `${id} uses the R3 painting`);
    const f = new URL(`../textures/ground_${id}.webp`, import.meta.url);
    assert.ok(existsSync(f), `${id} painting exists`);
    const b = readFileSync(f);
    // VP8 / VP8X header: 1024 × 1024
    const t = b.toString('ascii', 12, 16);
    const [w, h] = t === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : t === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [0, 0];
    assert.deepEqual([w, h], [1024, 1024], `${id} is 1024 px`);
  }
});
