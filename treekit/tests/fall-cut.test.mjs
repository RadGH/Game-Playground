// The falling tree's cut end (2026-12-29, Far Wilds report 352: "Cut trees have a hole in the bottom that was cut"). A
// (ferns are left out: a clump of fronds has no trunk to cut) A
// felled tree is its own standing trunk sliced at the stump (js/fall-fx.js sliceBark); the slice is closed with a face of
// growth rings sharing the bark's edge. Every species, every detail level, a clean and a broken cut:
//   nothing is left below the cut · no open edge at the cut · the faces look down (out of the trunk) and cover the trunk
//   node --test treekit/tests/fall-cut.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree } = await import('../js/build.js');
const { SPECIES } = await import('../js/species.js');
const { sliceBark } = await import('../js/fall-fx.js');

test('a sliced trunk is closed at the cut, for every species', () => {
  let n = 0;
  for (const id of Object.keys(SPECIES).filter(id => !/fern/.test(id))) for (const lod of [0, 1, 2]) {
    const t = buildStoryTree(id, { seed: 1, lod });
    if (!t.cut || !t.bark?.index) continue;
    for (const kind of ['cut', 'broken']) {
      const cut = t.cut[kind], s = sliceBark(t.bark.attributes, t.bark.index.array, cut, t.cut.wood), P = s.attributes.position.array, name = `${id} lod ${lod} ${kind}`;
      assert.ok(s.loops.length >= 1, `${name}: a face at the cut`);
      const biggest = Math.max(...s.loops.map(l => l.area)), r = t.plan.S.rB;
      assert.ok(biggest > 0.4 * r * r, `${name}: the face covers the trunk (${biggest.toFixed(3)} for a radius of ${r.toFixed(2)})`);
      const at = i => `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`, edges = new Map();
      for (let k = 0; k < s.index.length; k += 3) {
        const v = [0, 1, 2].map(q => s.index[k + q]);
        for (const i of v) assert.ok(P[i * 3 + 1] > cut - 1e-4, `${name}: a corner below the cut`);
        if (k >= s.faces) { const [a, b, c] = v.map(i => [P[i * 3], P[i * 3 + 2]]); assert.ok((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 1e-7, `${name}: a cut face looks up into the trunk`); }
        const K = v.map(at); if (new Set(K).size < 3) continue;
        for (let e = 0; e < 3; e++) { const a = K[e], b = K[(e + 1) % 3], q = a < b ? a + '|' + b : b + '|' + a; edges.set(q, (edges.get(q) || 0) + 1); }
      }
      const y = String(Math.round(Math.fround(cut) * 1e4));
      // a root or a buttress starts inside the trunk with an open end: an open edge there is behind the trunk's own face
      const [face] = s.loops, inFace = (x, z) => { let odd = false; face.rim.forEach(([ax, az], i) => { const [bx, bz] = face.rim[(i + 1) % face.rim.length]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd; }); return odd; };
      const open = [...edges].filter(([q, c]) => c === 1 && q.split('|').every(p => p.split(',')[1] === y)).filter(([q]) => { const [a, b] = q.split('|').map(p => p.split(',').map(v => v / 1e4)); return !inFace((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); });
      assert.ok(face.closed, `${name}: the trunk's face closes on itself`);
      assert.equal(open.length, 0, `${name}: ${open.length} open edges at the cut`);
      n++;
    }
  }
  assert.ok(n > 300, n + ' cuts');
});
