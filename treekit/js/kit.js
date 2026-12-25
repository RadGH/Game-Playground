// Tree Kit — the ONE door for any game (README "Use it in another game"). Everything a game needs to put big,
// textured, wind-bent trees in a three.js scene, without reaching into the kit's other files:
//
//   import { makeTree, makeForest, createWind, QUALITY, speciesList } from '<playground>/treekit/js/kit.js';
//   const wind = createWind({ strength: 0.3 });                         // tick it: wind.update(dt) every frame
//   const oak = await makeTree('oak', { height: 21, seed: 4, quality: 'medium', wind });   // → THREE.Group, origin at the foot
//   const wood = await makeForest([{ id: 'oak', x: 0, z: 0, h: 21 }, …], { quality: 'low', wind });
//   scene.add(oak, wood.group);
//
// Needs: an import map with "three" (the playground's vendor/three), and the playground folder beside it (the kit reads
// highdef-3d's bark and leaf pictures). Nothing here imports a game. Oathwild draws its world through this file too.
//
//   QUALITY            { high, medium, low } → { lod, cheap, looks } — the three detail levels (see README "Numbers")
//   speciesList()      → [{ id, label, form, height }]   every tree in data/species.json (height in its own units)
//   makeTree(id, o)    one tree (plain meshes, not instanced). o: seed, height (metres; default = its own size),
//                      quality, wind, shadows, species (a parts object to draw instead of the saved one), tint [r,g,b]
//                      → THREE.Group; userData = { id, height, radius, trunkRadius, triangles, dispose() }
//   makeTreeLOD(id, o) the same tree at all three levels in a THREE.LOD (o.distances, default [0, 60, 150] m)
//   makeForest(list, o) many trees, instanced. list: [{ id, x, z, y?, rot?, h }]. o: quality, wind, shadows, cell
//                      (block size in metres, 0 = one block), vary (0..1 colour difference between trees), looks
//                      → { group, stats: { trees, meshes, shadowMeshes, triangles }, dispose() }
//   treeTint(x, z, vary) the per-tree shade makeForest gives a tree at x, z (for a game that instances by itself)
//   preloadTrees(quality) loads the bark / leaf pictures before the first tree (optional)
//   createWind, WIND_PRESETS, WEATHER_WIND, applyTreeWind, WIND_GLSL   the ONE wind (js/wind.js)
//   createWeather(scene, o)  the ONE weather drawn round the camera (js/weather-fx.js): rain that leans and gusts with the
//                      wind, splashes and crowns, veils, mist, spray, wet ground, puddles with reflections, drips, wet trees
//   weatherNumbers, easeWetness, puddleMask, WEATHER_QUALITY, qualityTier, createLightning   its pure side (js/weather.js)
//   buildStoryTree, tuftAtlas, treeMaterials   the lower level, for a game that groups trees its own way (Oathwild)
//   createForestLod, treeBand   near / far / unseen trees for a game's own instanced forest (js/forest-lod.js, Oathwild P3)
//   FELLING (V2 2026-12-10, README 'Felling'): createTreeEdits, treeId, parseTreeId, piecesOf (js/edits.js: the world-edits
//                      list every tree source filters through), createFelling, treeHp, breakEnergy, trunkDiameter,
//                      woodHardness, leafColours, restAngle, fallState, fallStep (js/fell.js: chop / impact rules, the
//                      hinge fall), createFallFx (js/fall-fx.js: the fall, leaves, chips, shake drawn)
import * as THREE from 'three';
import { SPECIES } from './species.js';
import { buildStoryTree } from './build.js';
import { tuftAtlas } from './tufts.js';
import { treeMaterials } from './materials.js';
import { plantTrees, treeTint, lookSeed, lookOf, groupTrees } from './plant.js';
import { stateHeight } from './states.js';
export { STATES, SEASONS, LIVING_STATES, DEADWOOD, STATE_LABEL, SEASON_LABEL, stateHeight, stateSpecies, seasonLeaves, isEvergreen } from './states.js';
export { cardAtlas } from './cards.js';
export { configureTufts } from './tufts.js';
export { createFallingLeaves, makeLeafPile, makeLeafPiles } from './effects.js';
export { planBiome, biomeList } from './biome.js';
export { planOrchard, ORCHARD_SPECIES } from './orchard.js';

export { createWind, WIND_PRESETS, WEATHER_WIND, applyTreeWind, WIND_GLSL } from './wind.js';
export { createWeather, createPrecipitation, wetGroundMaterial, DEBRIS } from './weather-fx.js';
export { weatherNumbers, easeWetness, wetTarget, puddleMask, WEATHER_KINDS, WEATHER_QUALITY, QUALITY_NAMES, qualityTier, createLightning, flashAt, bumpAt, rainVelocity, snowDrift, debrisVelocity } from './weather.js';
export { buildStoryTree, storyPlan, trunkRadiusAt } from './build.js';
export { createForestLod, treeBand } from './forest-lod.js';
export { createTreeEdits, treeId, parseTreeId, piecesOf, tilesOf, EDITS_FORMAT } from './edits.js';
export { createFelling, treeHp, breakEnergy, trunkDiameter, woodHardness, leafColours, isShrubby, restAngle, fallState, fallStep, fallTime, WOOD } from './fell.js';
export { createFallFx } from './fall-fx.js';
export { stumpCut } from './build.js';
export { tuftAtlas } from './tufts.js';
export { crownPerches } from './perch.js';
export { treeMaterials, BARK_PICTURES } from './materials.js';
export { SPECIES, gameKinds } from './species.js';
export { treeTint, lookSeed, lookOf, groupTrees };

/** The three detail levels. lod: how many pieces draw a tree (same silhouette and leaf size at all three);
 *  cheap: Lambert lighting; looks: seeds per species in a forest (1 halves the draw calls). */
export const QUALITY = Object.freeze({
  high: Object.freeze({ lod: 0, cheap: false, looks: 2 }),
  medium: Object.freeze({ lod: 1, cheap: false, looks: 2 }),
  low: Object.freeze({ lod: 2, cheap: true, looks: 1 }),
});
const Q = q => QUALITY[q] || (typeof q === 'number' ? Object.values(QUALITY)[q] : null) || QUALITY.medium;

export function speciesList() {
  return Object.entries(SPECIES).map(([id, sp]) => ({ id, label: sp.label, form: sp.form, height: sp.size?.height ?? 10 }));
}

export function preloadTrees(quality = 'medium', wind = null) {
  return treeMaterials({ cheap: Q(quality).cheap, wind });
}

/** Plain meshes of one built tree, scaled to `height` metres (THREE.Group, origin at the foot of the trunk). */
function meshesOf(t, mats, { height, shadows, tint }) {
  const group = new THREE.Group();
  const k = height ? height / (t.scaleHeight || t.height) : 1;
  for (const [geo, mat, depth, leafy] of [[t.bark, mats.barkFor(t.barkPicture), mats.barkDepth, false], [t.foliage, mats.foliageFor(t), mats.foliageDepthFor(t), true], [t.tufts, mats.tuft.color, mats.tuft.depth, true]]) {
    if (!geo) continue;
    // a tint goes on the leaves as a one-copy instanced mesh (the same shader as a forest's, so no extra program)
    const m = leafy && tint ? new THREE.InstancedMesh(geo, mat, 1) : new THREE.Mesh(geo, mat);
    if (m.isInstancedMesh) { m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color(...tint)); }
    if (depth) m.customDepthMaterial = depth;
    m.castShadow = shadows; m.receiveShadow = true;
    m.scale.setScalar(k); group.add(m);
  }
  return { group, k };
}

export async function makeTree(id, { seed = 1, height = 0, quality = 'medium', wind = null, shadows = true, species = null, tint = null, state = 'mature', season = 'summer' } = {}) {
  if (!species && !SPECIES[id]) throw new Error(`treekit: no tree "${id}" (speciesList() lists them)`);
  const q = Q(quality), mats = await treeMaterials({ cheap: q.cheap, wind });
  const t = buildStoryTree(id, { seed, lod: q.lod, tufts: tuftAtlas(), species, state, season });
  const { group, k } = meshesOf(t, mats, { height, shadows, tint });
  group.name = 'tree ' + id;
  const geos = [t.bark, t.foliage, t.tufts].filter(Boolean);
  group.userData = {
    id, state, season, height: t.height * k, radius: t.radius * k, trunkRadius: t.trunkRadius * k,
    triangles: Object.values(t.tris).reduce((a, b) => a + b, 0),
    dispose() { group.removeFromParent(); for (const g of geos) g.dispose(); },
  };
  return group;
}

export async function makeTreeLOD(id, { distances = [0, 60, 150], ...o } = {}) {
  const lod = new THREE.LOD(); lod.name = 'tree ' + id;
  const levels = [];
  for (const [i, q] of ['high', 'medium', 'low'].entries()) {
    // the same seed at every level: the same plan, so the silhouette does not jump when the level changes
    const g = await makeTree(id, { ...o, quality: q });
    lod.addLevel(g, distances[i] ?? i * 80); levels.push(g);
  }
  lod.userData = { id, height: levels[0].userData.height, radius: levels[0].userData.radius, dispose() { for (const g of levels) g.userData.dispose(); lod.removeFromParent(); } };
  return lod;
}

export async function makeForest(list, { quality = 'medium', wind = null, shadows = true, cell = 0, vary = 1, looks, species = null, season = 'summer', bareWinter = false } = {}) {
  for (const t of list) if (!species?.[t.id] && !SPECIES[t.id]) throw new Error(`treekit: no tree "${t.id}" (speciesList() lists them)`);
  const q = Q(quality);
  const list2 = list.map(t => (t.h ? t : { ...t, h: (SPECIES[t.id]?.size?.height ?? 10) * stateHeight(t.state || 'mature') }));
  return plantTrees(list2, { lod: q.lod, cheap: q.cheap, looks: looks ?? q.looks, wind, shadows, cell, vary, species, season, bareWinter });
}
