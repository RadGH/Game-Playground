// Oathwild's trees: BIG storybook trees (owner 2026-11-24: "Think big fantasy RPGs, trees 10-15 times taller than you …
// Big trees better" and "no small leaves — see Thousandvale"). Sizes are data in treekit/data/species.json (read by
// js/world/scatter.js TREE_SPECIES; trunk + crown MEASURED from the drawn tree), so the trunk a player walks round on the
// server is the trunk drawn here. The tree itself is the Tree Kit's storybook builder (treekit/js/build.js: a few big
// leaf clumps, the same tree at every distance), drawn instanced: per tile, per species and look, one bark mesh + one
// leaf mesh + one tuft mesh sharing the same instance matrices.
//
//   const trees = await createTrees({ trees: scattered.trees, tileGroup(x, z) → the world tile group there, cell, quality })
//   trees.stats → { trees, meshes, triangles }
// The builder, the tufts and the materials are the Tree Kit's (treekit/, one copy; numbers in treekit/data/species.json);
// every tree bends in the ONE wind (./wind.js) on the graphics card — trunks from the base, branches, leaf flutter.
import * as THREE from 'three';
// the Tree Kit's one door (treekit/js/kit.js — the same one any other game uses)
import { buildStoryTree, tuftAtlas, treeMaterials, treeTint, createFallingLeaves, makeLeafPiles } from '../../../../../treekit/js/kit.js';
import { STORY_TREES } from './story-trees-data.js';
import { TREE_SPECIES, UNDERSTORY_SPECIES } from '../../world/scatter.js';
import { wind } from './wind.js';
// trees, saplings and shrubs share one renderer (one leaf look for the whole world); understory has no collider
const SPECIES = { ...TREE_SPECIES, ...UNDERSTORY_SPECIES };

// each species is built from two seeds, picked by spot, so a wood is not one tree; Low draws one (half the draw calls)
const LOOKS_BY_Q = { low: 1, medium: 2, high: 2 };
// shrub kinds differ only in size and tint: below High they share one group (draw calls on phones; environment round)
const SHRUB_AS = { shrub_tall: 'shrub', shrub_dry: 'shrub', shrub_berry: 'shrub' };
// trees are grouped in `cell`-metre blocks (bigger than the world's tiles: fewer, larger draws — a phone pays per draw)
export async function createTrees({ trees = [], tileGroup, cell = 128, quality = 'medium', root = null, foliage = 1, heightAt = null }) {
  const cheap = quality === 'low', LOOKS = LOOKS_BY_Q[quality] ?? 2;
  const lod = quality === 'high' ? 0 : quality === 'medium' ? 1 : 2;   // story-trees: 0 near-detail, 2 two cards a clump
  const mats = await treeMaterials({ cheap, wind });
  const built = new Map();             // `${species}#${look}` → { bark, foliage, height }
  const geoFor = (species, look) => {
    const k = `${species}#${look}`;
    if (!built.has(k)) built.set(k, buildStoryTree(species, { seed: 11 + look * 37, lod, tufts: tuftAtlas() }));
    return built.get(k);
  };
  const groups = new Map();
  for (const t of trees) {
    const sp = SPECIES[t.art];
    if (!sp || !STORY_TREES[sp.story]) continue;
    const story = quality !== 'high' && SHRUB_AS[sp.story] ? SHRUB_AS[sp.story] : sp.story;
    const look = Math.floor(Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1 * LOOKS);
    const k = `${Math.floor(t.x / cell)},${Math.floor(t.z / cell)}|${story}|${look}|${sp.shadow === false ? 0 : 1}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  let meshes = 0, triangles = 0, count = 0;
  for (const [k, items] of groups) {
    const [tile, species, look, shadow] = k.split('|');
    const shrub = species.startsWith('shrub') || STORY_TREES[species]?.form === 'bush';   // a bush's stems never show
    const g = geoFor(species, Number(look));
    const native = g.scaleHeight || g.height || STORY_TREES[species].h;
    const bark = shrub ? null : new THREE.InstancedMesh(g.bark, mats.barkFor(g.barkPicture), items.length);   // a shrub's stub never shows; each species its own bark (Tree Kit bark.picture)
    const leaf = g.foliage ? new THREE.InstancedMesh(g.foliage, mats.foliageFor ? mats.foliageFor(g) : mats.leaf, items.length) : null;   // Tree Kit round 3: fronds / curtains on the kit's card picture
    const tuft = g.tufts ? new THREE.InstancedMesh(g.tufts, mats.tuft.color, items.length) : null;
    if (tuft) tuft.customDepthMaterial = mats.tuft.depth;
    if (bark && mats.barkDepth) bark.customDepthMaterial = mats.barkDepth;
    if (leaf) leaf.customDepthMaterial = mats.foliageDepthFor ? mats.foliageDepthFor(g) : mats.leafDepth;
    items.forEach((t, i) => {
      const k2 = (t.h || SPECIES[t.art].h) / native;          // drawn exactly as tall as scatter.js says
      q.setFromAxisAngle(up, t.rot || 0); s.setScalar(k2); p.set(t.x, t.y - 0.15, t.z); m4.compose(p, q, s);
      bark?.setMatrixAt(i, m4); leaf?.setMatrixAt(i, m4); tuft?.setMatrixAt(i, m4);
      // every tree its own shade of its leaves (Tree Kit treeTint: same spot, same shade; no extra draw call)
      c.setRGB(...treeTint(t.x, t.z)); leaf?.setColorAt(i, c); tuft?.setColorAt(i, c);
    });
    for (const m of [bark, leaf, tuft]) {
      if (!m) continue;
      m.castShadow = shadow === '1'; m.receiveShadow = true;   // small clutter casts no shadow (cheaper, and no speckle)
      m.computeBoundingSphere(); m.name = `tree ${species}`;
      const [i, j] = tile.split(',').map(Number);
      tileGroup((i + 0.5) * cell, (j + 0.5) * cell).add(m); meshes++;
      triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * items.length;
    }
    count += items.length;
  }
  // leaves drifting down from the broadleaf trees near the player (Tree Kit round 3: one draw call, worked out on the
  // graphics card from the wind's clock; the trees they fall from are re-picked every few seconds as you move). Off on Low.
  // leaf litter: a carpet of fallen leaves round the foot of some broadleaf trees (walk-through, instanced; Medium and up)
  let litter = null;
  if (quality !== 'low' && root) {
    const spots = [];
    for (const t of trees) {
      const sp = SPECIES[t.art], st = sp && STORY_TREES[sp.story];
      if (!st || ['tiers', 'crown', 'snag', 'palm', 'fern', 'bush'].includes(st.form) || sp.story.startsWith('shrub') || (t.h || sp.h) < 8) continue;
      const hsh = Math.abs(Math.sin(t.x * 3.17 + t.z * 7.93) * 9301.17) % 1;
      if (hsh > 0.35 * Math.min(1.5, foliage)) continue;
      spots.push({ x: t.x + (hsh - 0.17) * 3, z: t.z + (hsh - 0.2) * 3, y: t.y + 0.02, r: Math.min(5, (sp.crown || 6) * 0.45), flat: true, rot: hsh * 40 });
    }
    // (heightAt: each leaf lies on the ground at its real size — report #210: metre-wide leaves on one flat plane hovered over slopes)
    if (spots.length) { litter = await makeLeafPiles(spots, { season: 'autumn', quality, wind, heightAt }); root.add(litter.group); }
  }
  const LEAVES_N = Math.round(({ low: 0, medium: 160, high: 260 }[quality] ?? 160) * Math.min(1.6, foliage));
  const leafy = LEAVES_N && root ? trees.filter(t => { const sp = SPECIES[t.art], st = sp && STORY_TREES[sp.story]; return st && !['tiers', 'crown', 'snag', 'palm', 'fern'].includes(st.form) && !sp.story.startsWith('shrub') && (t.h || sp.h) > 8; }) : [];
  const fall = leafy.length ? createFallingLeaves({ wind, sources: [], count: LEAVES_N, season: 'summer' }) : null;
  if (fall) root.add(fall.mesh);
  let pickAt = null, pickT = -99;
  return {
    /** wt = world seconds, at = the player (or camera) x / z: re-picks the trees leaves fall from when you have moved */
    update(wt, at) {
      if (!fall || !at || wt - pickT < 3 || (pickAt && Math.hypot(at.x - pickAt.x, at.z - pickAt.z) < 15)) return;
      pickT = wt; pickAt = { x: at.x, z: at.z };
      const near = leafy.filter(t => Math.abs(t.x - at.x) < 55 && Math.abs(t.z - at.z) < 55).slice(0, 40);
      fall.setSources(near.map(t => { const sp = SPECIES[t.art], h = t.h || sp.h; return { x: t.x, z: t.z, y0: t.y + h * 0.45, y1: t.y + h * 0.85, r: (sp.crown || h * 0.35) * 0.8, ground: t.y }; }));
    },
    stats: { trees: count, meshes, triangles: Math.round(triangles), fallingLeaves: LEAVES_N, litter: litter?.stats.piles || 0 },
  };
}
