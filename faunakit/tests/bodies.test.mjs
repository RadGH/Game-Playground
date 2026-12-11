// Bodies built elsewhere and handed in (draw.js bodiesFor / hasBody / handBody, Realm Kit S3c): bodiesFor names exactly
// the bodies makeFlock, createFlock and makeCritter draw, and a group made after handBody uses the handed body (it builds
// none of its own). The hand-off goes through structuredClone, as from a worker. prepareKinds runs without a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
await import('three');
const { birdMesh } = await import('../js/birds.js');
const { critterMesh } = await import('../js/critters.js');
const { bodiesFor, hasBody, handBody, makeFlock, makeCritter, prepareKinds } = await import('../js/draw.js');
const { createFlock } = await import('../js/flocking.js');

// a worker's answer: the mesh arrays + measures, structured-cloned; the triangle count marked so its use can be seen
const fromWorker = (n, mark) => {
  const m = n.type === 'bird' ? birdMesh(n.spec, n.quality) : critterMesh(n.spec, n.quality);
  const msg = structuredClone({ arrays: { ...m.arrays }, wingSpan: m.wingSpan, height: m.height, tilt: m.tilt, flyNeck: m.flyNeck, measure: m.measure ? { length: m.measure.length } : null });
  msg.arrays.triangles = mark;
  return msg;
};

test('makeFlock / createFlock / makeCritter draw the handed bodies', () => {
  const cases = [
    { type: 'bird', kind: 'duck', make: o => makeFlock({ kind: 'duck', count: 6, area: { x: 0, z: 0, r: 8 }, water: { y: 0 }, ...o }), looks: 2, mark: 11111 },
    { type: 'bird', kind: 'gull', make: o => createFlock({ kind: 'gull', count: 5, bounds: { x: 0, z: 0, r: 40 }, heightAt: () => 0, autoUpdate: false, ...o }), looks: 1, mark: 22222 },
    { type: 'critter', kind: 'rabbit', make: o => makeCritter('rabbit', { count: 4, area: { x: 0, z: 0, r: 5 }, ...o }), looks: 2, mark: 33333 },
    { type: 'critter', kind: 'midges', make: o => makeCritter('midges', { count: 20, area: { x: 0, z: 0, r: 3 }, ...o }), looks: 2, mark: 44444 },   // tiny: always the Low body
  ];
  for (const c of cases) {
    const opts = { seed: 4242 + c.mark % 97, looks: c.looks, quality: 'medium' };
    const need = bodiesFor(c.type, c.kind, opts);
    assert.equal(need.length, c.looks, `${c.kind}: one body per look`);
    for (const n of need) { assert.equal(hasBody(n.key), false, `${c.kind}: not built yet`); handBody(n, fromWorker(n, c.mark)); assert.ok(hasBody(n.key)); }
    const g = c.make(opts), st = g.stats();
    const count = st.birds ?? st.animals;
    assert.equal(st.triangles, c.mark * count, `${c.kind}: drew the handed body (${st.triangles} = ${c.mark} × ${count})`);
    g.dispose();
  }
});

test('prepareKinds makes the fits and materials without a page; unknown kinds are skipped', () => {
  prepareKinds({ birds: ['crow', 'heron', 'nope'], critters: ['frog', 'nope'] });
  // after it, a crow look's spec is ready (cheap) and its body still names one key per look
  const t0 = performance.now(); const need = bodiesFor('bird', 'crow', { seed: 3, looks: 2 }); const ms = performance.now() - t0;
  assert.equal(need.length, 2); assert.ok(ms < 5, `bodiesFor after prepareKinds is quick (${ms.toFixed(2)} ms)`);
});
