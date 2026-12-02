// Larkfield — building a world source's pieces through the kits' doors (Lead L3): the House Kit town (one merged mesh
// per 64 m chunk, ONE atlas material), Tree Kit forests (instanced, per 64 m block) and the water surfaces. The kits
// are never forked here: anything a building needs (cutaway tags, night windows, era pieces) is added in housekit/ by
// helper A (A2) and read from the build result.
//
//   await buildTown(src, { quality }) → { group, stats, houses, boxes, windowUniform } | null
//   await buildTrees(src, { quality, wind }) → { group, stats } | null
//   buildWater(src, water) → THREE.Group of water meshes (aDepth per vertex from src.water[].depthAt)
import * as THREE from 'three';
import { createHouseKit } from '../../../../../housekit/js/housekit.js';
import { makeForest } from '../../../../../treekit/js/kit.js';

let HK = null;
export async function houseKit(quality) {
  if (!HK) HK = createHouseKit({ quality: quality === 'high' ? 'medium' : quality });
  return HK;
}

export async function buildTown(src, { quality = 'medium' } = {}) {
  if (!src.town) return null;
  const hk = await houseKit(quality);
  const town = hk.build(src.town, { groundAt: src.heightAt, chunk: 64 });
  town.group.name = 'town';
  // A2 adds the night-window mask (uHkNight) to the kit's material; until then there is no window number to drive
  const windowUniform = hk.material?.userData?.uHkNight || null;
  return { group: town.group, stats: town.stats, houses: town.houses, boxes: town.boxes, windowUniform, kit: hk };
}

export async function buildTrees(src, { quality = 'medium', wind = null } = {}) {
  if (!src.trees?.length) return null;
  const list = src.trees.map(t => ({ id: t.id, x: t.x, z: t.z, y: t.y ?? src.heightAt(t.x, t.z), h: t.h, rot: t.rot }));
  const f = await makeForest(list, { quality: quality === 'high' ? 'medium' : 'low', wind, shadows: quality !== 'low', cell: 64 });
  f.group.name = 'trees';
  return { group: f.group, stats: f.stats };
}

/** Ponds as discs (the bake's water polygons later): a fan of rings so aDepth can follow the bed. */
export function buildWater(src, water) {
  const g = new THREE.Group(); g.name = 'water';
  for (const w of src.water || []) {
    if (w.kind !== 'pond') continue;
    const geo = new THREE.CircleGeometry(w.r + 1.2, 48, 0, Math.PI * 2);
    // more rings so the depth (and the shore darkening) follows the bed
    const rings = new THREE.RingGeometry(0.01, w.r + 1.2, 48, 8);
    rings.rotateX(-Math.PI / 2).translate(w.x, w.level, w.z);
    geo.dispose();
    const pos = rings.getAttribute('position'), depth = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) depth[i] = Math.max(0, w.depthAt(pos.getX(i), pos.getZ(i)));
    rings.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
    g.add(water.mesh(rings));
  }
  return g;
}
