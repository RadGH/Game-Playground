// Biome Kit — measure every Tree Kit species' DRAWN trunk at each age, so a tree's collider is the trunk you see
// (owner 2026-11-30: "bears walking into trees … the massive trees especially, their trunks are really big").
// Writes data/trunk-ages.json: { species: { state: share of height } } — the drawn radius where a walker meets the
// trunk: the root flare 0.4 m up (an ancient trunk flares out several metres there), never less than the radius 1 m
// up. data/trunks.json (the grown tree, 1 m up) stays what spaces trees when they are planted, so layouts don't move.
// Run after changing the Tree Kit's trunks or ages:  node biomekit/tools/measure-trunk-ages.mjs
// tests/trunks.test.mjs re-measures the trees a few biomes plant and fails if a collider is smaller than the drawn trunk.
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree, trunkRadiusAt } = await import('../../treekit/js/build.js');
const { SPECIES } = await import('../../treekit/js/species.js');
const { stateHeight } = await import('../../treekit/js/states.js');

export const FOOT_Y = 0.4, BODY_Y = 1;
const STUB = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };
const AGES = ['sapling', 'young', 'mature', 'ancient', 'bare', 'dead', 'stump', 'stump_broken'];
const out = { _doc: 'Drawn trunk radius as a share of the tree\'s height, per age (state): max(radius 0.4 m up — the root flare, radius 1 m up). Measured by tools/measure-trunk-ages.mjs (seed 11, middle detail). planBiome colliders use it (trunkOf(id, h, state)).' };
let n = 0;
for (const [id, sp] of Object.entries(SPECIES)) {
  if (!sp || typeof sp !== 'object' || !sp.size) continue;
  const row = {};
  for (const state of AGES) {
    try {
      const t = buildStoryTree('measure', { seed: 11, lod: 1, tufts: STUB, species: sp, state });
      // planted heights run from the species height up to ~3x it (heightK 1.6 x a giant's 1.45 x 1.24 variety): a fixed
      // 0.4 m sits lower on a taller trunk, deeper in its flare, so keep the largest share over that range
      let best = 0;
      for (const scale of [1, 2, 3]) {
        const h = (sp.size.height || 10) * stateHeight(state) * scale;
        const k = h / (t.scaleHeight || t.height);   // a stump / snag scales with its grown tree (Tree Kit plant.js)
        best = Math.max(best, Math.max(trunkRadiusAt(t.plan, FOOT_Y / k), trunkRadiusAt(t.plan, BODY_Y / k)) * k / h);
      }
      if (best > 0) row[state] = Math.ceil(best * 10000) / 10000;
    } catch (e) { /* a shape with no trunk at that age (a bush) */ }
  }
  if (Object.keys(row).length) { out[id] = row; n++; }
}
const lines = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
fs.writeFileSync(new URL('../data/trunk-ages.json', import.meta.url), '{\n' + lines.join(',\n') + '\n}\n');
console.log(`trunk-ages.json: ${n} species`);
