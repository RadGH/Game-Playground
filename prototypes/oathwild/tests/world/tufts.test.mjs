// Fluffy leaf tufts (treekit/js/tufts.js, owner 2026-11-24 "trees look bad compared to Thousandvale"): every
// leafy species gets a full crown of tufts at EVERY detail level (Low used to draw two flat cards per clump), the
// crown counts in the tree's height (so trees.js scales it to scatter.js's size), and no bare sky shows through a clump.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
// the tree builder imports 'three' as a browser would; the playground's loader maps it to vendor/three in node
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree, storyPlan } = await import('../../../../treekit/js/build.js');
const { STORY_TREES } = await import('../../js/client/render/story-trees-data.js');
const { TREE_SPECIES } = await import('../../js/world/scatter.js');

const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };   // the picture is painted in the browser; geometry needs only cells
const used = [...new Set(Object.values(TREE_SPECIES).map(s => s.story))];

test('every leafy species in the game draws tufts at every detail level', () => {
  for (const name of used) {
    const leafy = STORY_TREES[name].form !== 'snag';
    for (const lod of [0, 1, 2]) {
      const t = buildStoryTree(name, { seed: 11, lod, tufts: atlas });
      if (!leafy) { assert.equal(t.tufts, null, `${name}: a dead tree has no leaves`); continue; }
      assert.ok(t.tufts, `${name} lod ${lod}: no tufts`);
      const quads = t.tufts.index.count / 6;
      const plan = storyPlan(name, 11);
      // a forked crown's small side masses are not drawn far away (Tree Kit round 3: the main masses carry the outline)
      const clumps = plan.clumps.filter(c => !(c.side && lod >= 2)).length || plan.tiers.length;
      assert.ok(quads >= clumps * 4, `${name} lod ${lod}: only ${quads} tufts for ${clumps} clumps / tiers`);
    }
  }
});

test('a tuft is big against its clump (no sparse crown) and the crown counts in the height', () => {
  for (const name of used.filter(n => STORY_TREES[n].form === 'round')) {
    const t = buildStoryTree(name, { seed: 11, lod: 2, tufts: atlas });
    const size = t.tufts.getAttribute('aSize').array, plan = storyPlan(name, 11);
    const minR = Math.min(...plan.clumps.map(c => c.r));
    assert.ok(Math.min(...size) >= minR * 0.45, `${name}: tufts too small to close the crown`);
    const old = buildStoryTree(name, { seed: 11, lod: 0 });          // the card tree's height: sizes must not jump
    assert.ok(Math.abs(t.height - old.height) / old.height < 0.12, `${name}: height ${t.height.toFixed(1)} vs ${old.height.toFixed(1)}`);
  }
});
