// The district generator: same seed → same city; nothing built on a road; start and extraction are open ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCityMap, DISTRICTS } from '../../js/sim/citymap.js';
import { makeWorld, lotAt } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';

for (const district of Object.keys(DISTRICTS)) test(`${district}: repeatable, roads clear, start + extraction open`, () => {
  const a = makeCityMap({ seed: 42, district }), b = makeCityMap({ seed: 42, district });
  assert.deepEqual(a.lots, b.lots);
  assert.ok(a.lots.length > 40, 'lots ' + a.lots.length);
  const W = makeWorld(a);
  for (const [x, z, w, d] of a.roads) for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) assert.equal(lotAt(W, i + 0.5, j + 0.5), null, `building on road at ${i},${j}`);
  for (const p of [a.start, a.extract]) for (let dz = -1.5; dz <= 1.5; dz += 0.5) for (let dx = -1.5; dx <= 1.5; dx += 0.5) assert.equal(lotAt(W, p.x + dx, p.z + dz), null);
  // lots never overlap each other
  const seen = new Set();
  for (const l of a.lots) for (let j = l.z; j < l.z + l.d; j++) for (let i = l.x; i < l.x + l.w; i++) { const k = i + ',' + j; assert.ok(!seen.has(k), 'overlap ' + k); seen.add(k); }
  assert.ok(a.edges.length >= 4);
  // the start reaches the extraction and every road end through the streets
  const F = makeFlow(W); updateFlow(F, W, [a.start]);
  assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), 'extraction cut off from the start');
  for (const e of a.edges) assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `road end ${e.x},${e.z} cut off`);
});
