// Cut faces close their bark (owner 2026-11-30: "Recurring problem with stumps is their top cut doesn't match the bark so
// it is see through … the problem also exists on the sideways logs"). A cut face used to be a regular polygon at 0.98 ×
// the radius while the bark rim is fluted, twisted and jagged: open slivers between them. Now the face's rim IS the bark
// tube's end ring. Checked here by welding the mesh and counting open edges (an edge used by one triangle only):
//   log    — the whole log is closed (bark + both cut ends): no open edge at all;
//   stump  — no open edge in the top fifth out at the bark wall (the cut and the bark round it); the buried foot and
//            the root buttresses' starts inside the trunk may stay open (nobody can see them).
//   node --test treekit/tests/cut-faces.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree } = await import('../js/build.js');
const { SPECIES } = await import('../js/species.js');

function openEdges(g) {
  const P = g.attributes.position.array, I = g.index.array, key = new Map(), id = i => {
    const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    if (!key.has(k)) key.set(k, key.size); return key.get(k);
  };
  const pos = []; for (let i = 0; i < P.length / 3; i++) pos[id(i)] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const edges = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const v = [id(I[t]), id(I[t + 1]), id(I[t + 2])];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;   // a collapsed triangle (a ring with zero radius)
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], e = a < b ? a + '_' + b : b + '_' + a; edges.set(e, (edges.get(e) || 0) + 1); }
  }
  return [...edges].filter(([, n]) => n === 1).map(([e]) => e.split('_').map(Number).map(i => pos[i]));
}
const ids = Object.keys(SPECIES).filter(id => !['palm', 'fern', 'bamboo'].some(x => (SPECIES[id].form || '').includes(x)));

test('logs: bark and both cut ends close (no open edge)', () => {
  const bad = [];
  for (const id of ids) for (const lod of [0, 1, 2]) {
    const t = buildStoryTree(id, { seed: 3, lod, state: 'log' });
    const n = openEdges(t.bark).length;
    if (n) bad.push(`${id} lod ${lod}: ${n}`);
  }
  assert.deepEqual(bad, []);
});

test('stumps: the cut top meets the bark all round (no open edge near the top)', () => {
  const bad = [];
  for (const id of ids) for (const lod of [0, 1, 2]) for (const seed of [1, 3]) {
    const t = buildStoryTree(id, { seed, lod, state: 'stump' });
    const P = t.bark.attributes.position.array; let top = -Infinity;
    for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
    // root buttresses start INSIDE the trunk (open ends you can't see): only edges out at the bark wall count
    const wall = t.plan.S.rB * 0.85, out = q => Math.hypot(q[0], q[2]) > wall;
    const n = openEdges(t.bark).filter(([a, b]) => a[1] > top * 0.8 && b[1] > top * 0.8 && (out(a) || out(b))).length;
    if (n) bad.push(`${id} lod ${lod} seed ${seed}: ${n}`);
  }
  assert.deepEqual(bad, []);
});

test('felled trunks (V2 felling): the cut at the foot meets the bark all round', () => {
  const bad = [];
  for (const id of ids) for (const lod of [0, 1, 2]) {
    const t = buildStoryTree(id, { seed: 1, lod, state: 'felled' });
    // the trunk lies along +x from the cut at x ≈ 0: the cut face and the bark round it, out at the bark wall
    const r0 = t.plan.S.rB, len = t.plan.h * 0.8;
    const atFoot = q => q[0] < len * 0.04 && Math.hypot(q[1] - r0 * 0.88, q[2]) > r0 * 0.4;
    const n = openEdges(t.bark).filter(([a, b]) => atFoot(a) && atFoot(b)).length;
    if (n) bad.push(`${id} lod ${lod}: ${n}`);
  }
  assert.deepEqual(bad, []);
});
