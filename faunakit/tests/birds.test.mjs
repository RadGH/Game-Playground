// Birds: same seed = same bird; nothing is NaN; folded wings lie against the body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIRDS, birdSpec, birdMesh } from '../js/birds.js';
import { PART } from '../js/geo.js';

test('same seed → the same bird; other seeds → other birds', () => {
  for (const k of Object.keys(BIRDS)) {
    const a = birdMesh(birdSpec(k, { seed: 42 }), 'medium').arrays, b = birdMesh(birdSpec(k, { seed: 42 }), 'medium').arrays;
    assert.deepEqual(a.position, b.position, k); assert.deepEqual(a.paint, b.paint, k);
    const specs = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(s => { const p = birdSpec(k, { seed: s }); return p.look + ':' + p.size.toFixed(3); }));
    assert.ok(specs.size > 2, `${k}: seeds give too few variations`);
  }
});

test('every kind, look and detail level: no NaN, triangles in budget, Low lighter than High', () => {
  for (const k of Object.keys(BIRDS)) for (let l = 0; l < BIRDS[k].looks.length; l++) {
    const hi = birdMesh(birdSpec(k, { seed: 3, look: l }), 'high'), lo = birdMesh(birdSpec(k, { seed: 3, look: l }), 'low');
    for (const arr of [hi.arrays.position, hi.arrays.normal, hi.arrays.fold, hi.arrays.shade, lo.arrays.position]) for (const v of arr) assert.ok(Number.isFinite(v), `${k}/${l}: NaN`);
    assert.ok(hi.arrays.triangles < 6000, `${k}: ${hi.arrays.triangles} triangles`);
    assert.ok(lo.arrays.triangles < hi.arrays.triangles * 0.75, `${k}: Low is not lighter`);
    assert.ok(hi.wingSpan > 0 && hi.height > 0);
  }
});

test('folded wings stay against the body (inside its width, not sticking out)', () => {
  for (const k of Object.keys(BIRDS)) {
    if (k === 'bat') continue;
    const spec = birdSpec(k, { seed: 5, look: 0 }), a = birdMesh(spec, 'medium').arrays;
    let maxBody = 0, maxFold = 0;
    for (let i = 0; i < a.vertices; i++) {
      const part = a.anim[i * 4];
      if (part === PART.body) maxBody = Math.max(maxBody, Math.abs(a.position[i * 3]));
      if (part === PART.wing) maxFold = Math.max(maxFold, Math.abs(a.fold[i * 3]));
    }
    assert.ok(maxFold <= maxBody * 1.25 + spec.len * 0.05, `${k}: folded wing ${maxFold.toFixed(3)} m out vs body ${maxBody.toFixed(3)} m`);
  }
});
