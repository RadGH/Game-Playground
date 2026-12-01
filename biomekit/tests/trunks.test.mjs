// Biome Kit — every planted tree's collider holds the trunk the Tree Kit DRAWS for it (owner 2026-11-30: "bears walking
// into trees … the massive trees especially, their trunks are really big"). Builds each kind of tree a few biomes
// plant, at its real age and height (giants too), and checks the plan's collider ≥ the drawn radius 1 m up, and ≥ the
// root flare 0.4 m up (a walker's legs meet the flare first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { planBiome } = await import('../js/plan.js');
const { buildStoryTree, trunkRadiusAt } = await import('../../treekit/js/build.js');
const { SPECIES } = await import('../../treekit/js/species.js');
const STUB = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };

function drawn(id, state, h) {
  const t = buildStoryTree('check', { seed: 11, lod: 1, tufts: STUB, species: SPECIES[id], state });
  const k = h / (t.scaleHeight || t.height);
  return { body: trunkRadiusAt(t.plan, 1 / k) * k, foot: trunkRadiusAt(t.plan, 0.4 / k) * k };
}

test('every planted tree and stump collider is at least its drawn trunk (giants and ancient trees included)', () => {
  const seen = new Map();
  let checked = 0, giants = 0;
  for (const id of ['temperate_deciduous', 'temperate_rainforest', 'tropical_rainforest', 'savanna']) {
    for (const seed of [1, 4]) {
      const p = planBiome(id, { size: 110, seed, density: 1 });
      const col = new Map(p.colliders.filter(c => c.kind === 'tree' || c.kind === 'stump').map(c => [`${c.x},${c.z}`, c]));
      for (const t of [...p.trees, ...p.deadwood.filter(d => d.state === 'stump' || d.state === 'stump_broken')]) {
        const c = col.get(`${t.x},${t.z}`);
        if (!c) continue;                                   // a tiny sapling (no collider) or a lying log
        // one build per kind / age / size band (the trunk shape is the same; the height scales it)
        const key = `${t.id}|${t.state}|${t.giant ? 'g' : ''}|${Math.round(t.h / 3)}`;
        if (!seen.has(key)) seen.set(key, drawn(t.id, t.state, t.h));
        const d = seen.get(key);
        assert.ok(c.r >= d.body * 0.97, `${id}: a ${t.state}${t.giant ? ' giant' : ''} ${t.id} ${t.h.toFixed(1)} m tall — collider ${c.r.toFixed(2)} m, drawn trunk 1 m up ${d.body.toFixed(2)} m`);
        assert.ok(c.r >= d.foot * 0.9, `${id}: a ${t.state} ${t.id} — collider ${c.r.toFixed(2)} m, root flare ${d.foot.toFixed(2)} m`);
        checked++; if (t.giant) giants++;
      }
    }
  }
  assert.ok(checked > 100, `checked ${checked} trees`);
  assert.ok(giants > 0, 'a giant was checked');
});
