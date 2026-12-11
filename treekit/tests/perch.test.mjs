// Tree Kit S7 — perches on top of the leaves (js/perch.js): birds sit where they can be seen, not inside the crown.
//   node --test treekit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree } = await import('../js/build.js');
const { crownPerches } = await import('../js/perch.js');
const ROW = { leaf: 0, needle: 1, autumn: 2, blossom: 3 };
const atlas = { cell: (k, i) => ({ u0: i * 0.25, v0: (ROW[k] ?? 0) * 0.25, u1: i * 0.25 + 0.25, v1: (ROW[k] ?? 0) * 0.25 + 0.25 }) };

test('perches sit on the crown crests: on top of the leaves (nothing over them), the highest at the crown top, spread apart', () => {
  for (const id of ['oak', 'maple', 'birch', 'pine', 'spruce', 'willow', 'apple', 'krummholz']) {
    const t = buildStoryTree(id, { seed: 3, lod: 1, tufts: atlas });
    const P = crownPerches(t, { count: 6 });
    assert.ok(P.length >= 2, `${id}: ${P.length} perches`);
    const g = t.tufts || t.foliage, pos = g.getAttribute('position');
    let top = -1e9; for (let i = 0; i < pos.count; i++) top = Math.max(top, pos.getY(i));
    // nothing of the crown over a perch: no tuft centre within 0.6 m sideways is higher (the bird is on top, seen from above and the side)
    for (const [x, y, z] of P) {
      assert.ok(Number.isFinite(x + y + z));
      for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i) - x, pos.getZ(i) - z) < 0.6) assert.ok(pos.getY(i) <= y + 1e-6, `${id}: leaves over the perch at ${y.toFixed(2)} m`);
    }
    // the highest perch is at or above the highest tuft's centre (on the leaves, not under them)
    assert.ok(Math.max(...P.map(p => p[1])) >= top, `${id}: highest perch ${Math.max(...P.map(p => p[1])).toFixed(2)} under the top tuft ${top.toFixed(2)}`);
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) assert.ok(Math.hypot(P[a][0] - P[b][0], P[a][2] - P[b][2]) >= 1.4, `${id}: two perches on one spot`);
  }
});

test('a tree with no leaves perches on its trunk top; the same tree gives the same perches', () => {
  const snag = buildStoryTree('dead_snag', { seed: 2, lod: 1, tufts: atlas });
  const P = crownPerches(snag); assert.ok(P.length >= 1);
  const a = crownPerches(buildStoryTree('oak', { seed: 5, lod: 1, tufts: atlas })), b = crownPerches(buildStoryTree('oak', { seed: 5, lod: 1, tufts: atlas }));
  assert.deepEqual(a, b);
});
