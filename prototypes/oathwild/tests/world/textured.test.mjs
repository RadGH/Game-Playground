// No untextured models (lessons rule 77, owner 2026-11-26 after flat dark-green kit pines showed up beside the hero on a
// phone: "Where did these low poly mvp trees come from? Unacceptable. We had trees figured out and yet these were added
// without textures. No longer allow any new models of any type in the game oathwild unless they have textures.").
//
//  1. Every world tree is drawn by the storybook renderer (trees.js: bark picture + painted leaf tufts) — never through
//     world.js instance() as the flat vertex-coloured kit tree (kit-props.js oak() / pine() / birch()).
//  2. Trees do not hang in the camera's face: the lowest needles / leaves / strands of every grown tree are >= 5 m up.
//  3. Every art.json row is textured: status "ready" (a fal body, or a GLB that carries pictures), or one of the kit /
//     placeholder rows that existed on 2026-11-26 (GRANDFATHERED — the list only shrinks), or `textured: true`.
//     kit-props.js may not grow new flat-colour builders either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { buildStoryTree } = await import('../../../../treekit/js/build.js');
const { TREE_SPECIES } = await import('../../js/world/scatter.js');
const { KIT_IDS } = await import('../../js/client/render/kit-props.js');

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const PLAYGROUND = new URL('../../../../', import.meta.url);

// every untextured row / kit builder that existed on 2026-11-26. Remove an id when it gets a textured model; never add one.
const GRANDFATHERED = new Set([
  // art.json rows not "ready" on 2026-11-26
  'hill-ogre', 'fen-harpy', 'shade-double', 'turret', 'palisade-wall', 'palisade-corner', 'haystack', 'signpost', 'stone-wall-low', 'woodpile', 'crate', 'tent-small', 'crate-stack', 'ruin-tower', 'barrow-entrance', 'rock-small', 'rock-medium', 'rock-large', 'boulder', 'rock-cluster', 'rock-slab', 'cliff-chunk', 'boulder-mossy', 'oak-a', 'oak-b', 'pine-a', 'pine-b', 'birch', 'willow', 'marsh-tree', 'dead-tree', 'stump-a', 'stump-b', 'log', 'log-hollow', 'mushrooms', 'mushroom-giant', 'reeds', 'bog-plant', 'bush-a', 'bush-b', 'bush-c', 'fern', 'goblin-hut', 'trough', 'boardwalk', 'shrine-bell',
  // kit-props.js builders on 2026-11-26 (most only stand in when a GLB fails to load)
  'pumpkins', 'gravestone-a', 'gravestone-b', 'gravestone-c', 'grave-fence', 'sarcophagus', 'rubble', 'ruin-wall', 'ruin-arch', 'ruin-pillar', 'statue-broken', 'standing-stone-a', 'standing-stone-b', 'druid-stone', 'shrine-respawn', 'waystone', 'road-marker', 'druid-altar', 'antler-totem', 'wicker-effigy', 'spirit-pool', 'tent-large', 'bedroll', 'campfire', 'banner-village', 'banner-bandit', 'goblin-totem', 'spike-barricade', 'junk-pile', 'cage', 'stolen-goods', 'fish-rack', 'rowboat', 'chest-common', 'chest-rare', 'chest-epic', 'loot-sack', 'barrel-open', 'well', 'market-stall', 'cart', 'lamp-post', 'anvil', 'fence-rail', 'wheelbarrow', 'scarecrow-post', 'wanted-board', 'palisade-gate', 'bridge-wood', 'bridge-stone', 'smithy', 'watermill', 'watchtower', 'lookout', 'hag-hut',
]);

test('every world tree goes through the storybook renderer, never the flat kit tree', () => {
  const src = read('../../js/client/render/world.js');
  // the scatter's trees (and hand-placed trees) are handed to createTrees in full …
  const call = src.match(/createTrees\(\{\s*trees:\s*\[([^\]]*)\]/);
  assert.ok(call, 'world.js hands its trees to createTrees');
  assert.match(call[1], /scattered\.trees/, 'the scattered trees go to createTrees');
  assert.doesNotMatch(call[1], /scattered\.trees[^,]*filter/, 'no tree is filtered out of the storybook renderer (a thinned tree used to come back as a kit pine)');
  // … and nothing that reads the tree list is ever drawn with instance() (the vertex-colour kit path)
  for (const m of src.matchAll(/\binstance\(([^;]*)\);/g)) assert.doesNotMatch(m[1], /trees|placedTrees/, `instance(${m[1].slice(0, 60)}…) draws trees with the untextured kit`);
  // the instancer refuses a tree id outright, so a new caller fails loudly in the browser too
  assert.match(src, /function instGeo[\s\S]{0,400}TREE_SPECIES\[id\]\)\s*throw/, 'instGeo throws on a tree id');
  // a hand-placed tree prop (placements.props art = a tree) is routed to the storybook list too
  assert.match(src, /if \(TREE_SPECIES\[id\]\) \{ placedTrees\.push/, 'place() hands tree props to the storybook renderer');
});

test('no grown tree hangs leaves in the camera\'s face (lowest leaves >= 5 m as drawn)', () => {
  const atlas = { cell: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }) };
  for (const [id, sp] of Object.entries(TREE_SPECIES)) {
    for (const lod of [0, 1, 2]) {
      const t = buildStoryTree(sp.story, { seed: 11, lod, tufts: atlas });
      const k = sp.h / t.height;
      let low = Infinity;
      if (t.tufts) { const p = t.tufts.getAttribute('position').array, s = t.tufts.getAttribute('aSize').array; for (let i = 0; i < s.length; i++) low = Math.min(low, p[i * 3 + 1] - s[i] / 2); }
      if (t.foliage) { const p = t.foliage.getAttribute('position').array; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]); }
      if (low === Infinity) continue;   // a dead tree has no leaves
      // small trees (fruit, blossom, yew — Tree Kit round 3) are walked under: leaves above head height (the near fade does the rest)
      assert.ok(low * k >= (sp.small ? 2.4 : 5), `${id} (${sp.story}) lod ${lod}: lowest leaves at ${(low * k).toFixed(1)} m — the hero's camera looks through them`);
    }
  }
});

function glbHasPictures(file) {
  const b = fs.readFileSync(new URL(file, PLAYGROUND));
  if (b.readUInt32LE(0) !== 0x46546c67) return false;   // 'glTF'
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  return (json.images || []).length > 0 && (json.textures || []).length > 0;
}

test('every art row is textured (ready GLB with pictures / fal body), grandfathered, or says textured: true', () => {
  const art = JSON.parse(read('../../data/art.json'));
  const rows = [];
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.id && typeof v.status === 'string') rows.push(v); for (const [k, x] of Object.entries(v)) if (k !== '_doc') walk(x); } };
  walk(art);
  assert.ok(rows.length > 100, `${rows.length} art rows`);
  const bad = [];
  for (const r of rows) {
    if (r.textured === true || GRANDFATHERED.has(r.id)) continue;
    if (r.status === 'deprecated') { if (r.file) bad.push(`${r.id}: deprecated but still names ${r.file}`); continue; }   // fal scenery dropped 2026-11-30: never drawn
    if (r.status !== 'ready') { bad.push(`${r.id}: status "${r.status}" (untextured stand-in)`); continue; }
    if (r.file && /\.glb$/i.test(r.file) && !glbHasPictures(r.file)) bad.push(`${r.id}: ${r.file} has no texture`);
  }
  assert.deepEqual(bad, [], 'untextured models (lessons rule 77)');
});

test('the flat-colour scenery kit does not grow (new models come textured)', () => {
  const extra = KIT_IDS.filter(id => !GRANDFATHERED.has(id));
  assert.deepEqual(extra, [], 'new kit-props builders are flat vertex colour — make a textured model instead (lessons rule 77)');
});
