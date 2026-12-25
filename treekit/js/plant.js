// Tree Kit — plant many trees cheaply: one bark + one leaf-card + one tuft draw per (block, tree, look), instanced, the
// way Oathwild's js/client/render/trees.js draws a world. js/kit.js `makeForest` is the door other games use.
//
//   const forest = await plantTrees(list, { lod, cheap, wind, looks, species, shadows, cell, vary })
//     list    [{ id, x, z, y?, rot?, h }]   id = a species id, h = metres tall as drawn
//     lod     0 near (High) · 1 middle (Medium) · 2 far (Low)       cheap = Lambert lighting (Low)
//     looks   how many seeds per species (2 = the game's Medium/High, 1 = Low: half the draw calls)
//     cell    0 = one block for the whole list; else trees are grouped in cell × cell metre blocks (each block is
//             culled on its own when off screen — more draw calls, but only the blocks in view are drawn)
//     vary    0..1 — every tree its own shade of its leaf colour (per-instance colour, free: no extra draw call)
//     species { id: parts } to draw instead of data/species.json (the page's unsaved edits)
//   forest.group (add it to a scene)   forest.stats → { trees, meshes, triangles, shadowMeshes }   forest.dispose()
//
//   groupTrees(list, { looks, cell }) → Map('<block>|<id>|<look>' → trees)   (pure: tools/perf.mjs counts draws with it)
//   treeTint(x, z, vary) → [r, g, b]   the shade a tree standing at x, z gets (same spot, same shade, every run)
import * as THREE from 'three';
import { buildStoryTree } from './build.js';
import { tuftAtlas } from './tufts.js';
import { treeMaterials } from './materials.js';

const LOOK_SEED = look => 11 + look * 37;      // the game's seeds (Oathwild trees.js)
const hash = (x, z, k = 0) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453) % 1;
export const lookOf = (x, z, n) => Math.floor(hash(x, z) * n);
export const lookSeed = LOOK_SEED;

/**
 * Each tree's own shade (multiplies its leaf colour): a little lighter or darker, a little warmer or cooler, so a wood
 * of one species is not a wall of copies. vary 1 = ±12 % light, ±10 % warm; 0 = all the same.
 */
export function treeTint(x, z, vary = 1) {
  const lit = (hash(x, z, 1) * 2 - 1) * 0.12 * vary, warm = (hash(x, z, 2) * 2 - 1) * 0.1 * vary;
  return [(1 + lit) * (1 + warm), (1 + lit), (1 + lit) * (1 - warm * 1.2)];
}

export function groupTrees(list, { looks = 2, cell = 0, season = 'summer' } = {}) {
  const groups = new Map();
  for (const t of list) {
    const block = cell > 0 ? `${Math.floor(t.x / cell)},${Math.floor(t.z / cell)}` : '0,0';
    // state + season ride along in the key (a stump and an oak are different meshes); plain trees keep the old key
    const ss = (t.state && t.state !== 'mature') || (t.season || season) !== 'summer' ? `|${t.state || 'mature'}|${t.season || season}` : '';
    const k = `${block}|${t.id}|${lookOf(t.x, t.z, looks)}${ss}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  return groups;
}

export async function plantTrees(list, { lod = 1, cheap = false, wind = null, looks = 2, species = null, shadows = true, cell = 0, vary = 1, season = 'summer', bareWinter = false } = {}) {
  const mats = await treeMaterials({ cheap, wind });
  const group = new THREE.Group(); group.name = 'treekit forest';
  const built = new Map(), geos = [];
  const geoFor = (id, look, state = 'mature', ssn = season) => {
    const k = id + '#' + look + '#' + state + '#' + ssn + (bareWinter ? '#bare' : '');
    if (!built.has(k)) {
      const t = buildStoryTree(id, { seed: LOOK_SEED(look), lod, tufts: tuftAtlas(), species: species?.[id] || null, state, season: ssn, bareWinter });
      for (const g of [t.bark, t.foliage, t.tufts]) if (g) geos.push(g);
      built.set(k, t);
    }
    return built.get(k);
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  let meshes = 0, triangles = 0, shadowMeshes = 0;
  for (const [k, items] of groupTrees(list, { looks, cell, season })) {
    const [, id, look, st, ssn] = k.split('|');
    const g = geoFor(id, +look, st || 'mature', ssn || season);
    const parts = [[g.bark, mats.barkFor(g.barkPicture), mats.barkDepth, false], [g.foliage, mats.foliageFor(g), mats.foliageDepthFor(g), true], [g.tufts, mats.tuft.color, mats.tuft.depth, true]];
    for (const [geo, mat, depth, leafy] of parts) {
      if (!geo) continue;
      const m = new THREE.InstancedMesh(geo, mat, items.length);
      if (depth) m.customDepthMaterial = depth;
      items.forEach((t, i) => {
        q.setFromAxisAngle(up, t.rot || 0); s.setScalar(t.h / (g.scaleHeight || g.height)); p.set(t.x, (t.y || 0) - 0.15, t.z); m4.compose(p, q, s); m.setMatrixAt(i, m4);
        if (leafy && vary > 0) m.setColorAt(i, c.setRGB(...treeTint(t.x, t.z, vary)));
      });
      m.castShadow = shadows; m.receiveShadow = true; m.computeBoundingSphere(); m.name = 'tree ' + id;
      group.add(m); meshes++; if (shadows) shadowMeshes++;
      triangles += (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * items.length;
    }
  }
  return {
    group, built,
    stats: { trees: list.length, meshes, shadowMeshes, triangles: Math.round(triangles) },
    dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); for (const m of group.children) m.dispose?.(); },
  };
}
