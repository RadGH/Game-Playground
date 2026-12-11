// Tree Kit — no stretched triangles at the foot of a tree (owner 2026-11-30, the Elder grove on an iPhone: "This big
// tree has a very large outstretching triangle in the roots at the bottom"). Every species × age/state × seed × detail
// level is built and its bark near the ground is scanned:
//   1. nothing at ground level reaches past the roots (or, with no roots, past the fluted foot) — the bug's buried trunk
//      ring stuck out to 1.6× the roots on an ancient elder oak;
//   2. no long thin triangle lies flat along the ground (the wedges themselves);
//   3. nothing at the foot reaches past the crown.
//   node --test treekit/tests/roots.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { SPECIES } = await import('../js/species.js');
const { buildStoryTree, storyPlan, trunkRadiusAt } = await import('../js/build.js');
const { STATES } = await import('../js/states.js');
const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 0.25, v1: 0.25 }) };
const SEEDS = [1, 2, 7];
// standing trees with a trunk (bushes are many thin canes: no trunk foot to check); fallen trees and logs lie down
const STANDING = STATES.filter(s => !['fallen', 'log', 'felled'].includes(s));

/** The foot of one tree as numbers (own units): how far the bark reaches at ground level vs what may reach there. */
export function footOf(name, state, seed, lod) {
  const t = buildStoryTree(name, { seed, lod, tufts: atlas, state });
  const plan = storyPlan(name, seed, null, state);
  if (!t.bark || !plan.trunk) return null;
  const rB = plan.S.rB, band = Math.min(0.5, rB * 0.6);   // the ground band: below any stump top or sapling limb
  const reach = Math.max(0, ...plan.roots.map(r => r.reach + r.r));
  // roots, or the fluted foot at most 1.6× round (+5 cm: a thin sapling trunk leans a little off the middle)
  const allowed = Math.max(reach, trunkRadiusAt(plan, 0) * 1.6) * 1.1 + 0.05;
  const P = t.bark.attributes.position.array, I = t.bark.index ? t.bark.index.array : null;
  let far = 0, flat = 0;
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] < band) far = Math.max(far, Math.hypot(P[i], P[i + 2]));
  const n = I ? I.length : P.length / 3;
  for (let k = 0; k < n; k += 3) {
    const v = [0, 1, 2].map(j => (I ? I[k + j] : k + j) * 3);
    if (v.some(o => Math.abs(P[o + 1]) > band)) continue;   // only triangles lying in the ground band...
    const e1 = [P[v[1]] - P[v[0]], P[v[1] + 1] - P[v[0] + 1], P[v[1] + 2] - P[v[0] + 2]], e2 = [P[v[2]] - P[v[0]], P[v[2] + 1] - P[v[0] + 1], P[v[2] + 2] - P[v[0] + 2]];
    const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    if (Math.abs(ny) < 0.7 * Math.hypot(nx, ny, nz)) continue;   // ...and lying FLAT (a wall going down is fine)
    for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; flat = Math.max(flat, Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2])); }
  }
  return { far, allowed, flat, rB, foot: trunkRadiusAt(plan, 0), crown: plan.S.crownR || 0 };
}

test('no tree foot reaches past its roots, lies a long flat wedge on the ground, or reaches past its crown', () => {
  const bad = [];
  let n = 0;
  for (const name of Object.keys(SPECIES)) {
    if (['bush', 'bamboo'].includes(SPECIES[name].form)) continue;
    for (const state of STANDING) for (const seed of SEEDS) for (const lod of [0, 1, 2]) {
      const f = footOf(name, state, seed, lod); if (!f) continue;
      n++;
      const id = `${name} ${state} seed ${seed} lod ${lod}`;
      if (f.far > f.allowed) bad.push(`${id}: reaches ${f.far.toFixed(2)} at the ground, roots/foot allow ${f.allowed.toFixed(2)}`);
      // a wide flared foot (swamp cypress) has wide flat faces of its own; a wedge is longer than the foot is wide
      if (f.flat > Math.max(f.rB * 2.5, f.foot * 1.4)) bad.push(`${id}: a flat triangle ${(f.flat / f.rB).toFixed(1)} trunk-widths long on the ground`);
      if (f.crown && f.far > Math.max(f.crown, f.rB * 4)) bad.push(`${id}: the foot reaches ${f.far.toFixed(1)}, past the crown ${f.crown.toFixed(1)}`);
    }
  }
  assert.ok(n > 500, `scanned ${n} trees`);
  assert.deepEqual(bad.slice(0, 400), [], `${bad.length} bad feet`);
});
