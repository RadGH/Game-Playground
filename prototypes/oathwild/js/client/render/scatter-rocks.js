// Oathwild's scattered rocks, drawn by the Biome Kit (K8, 2026-12-04). The scatter (js/world/scatter.js) still decides
// WHERE every rock is and its collision radius `r` (the server's colliders are unchanged); this draws each one as the
// Biome Kit's rock for that spot: the decor id is a generic shape (ROCK_SHAPE), the region + biome pick a Biome Kit
// biome (ROCK_BIOME), and the kit's rockFor() turns the two into a rock kind, its painted stone, moss and snow — mossy
// granite in the woods, pale shore rock on the coast, dark slate in the marsh.
//
//   ROCK_SHAPE[art]                         the generic shape a scatter decor id draws as ('boulder', 'slab', …)
//   await createScatterRocks({ T, items, tileGroup, quality, view }) → { stats }
//     items = the scatter's decor rows whose art is in ROCK_SHAPE. Sized so the drawn rock's outline at body height is
//     the collider the server uses (r): what you bump into is what you see (lessons rule 22); sat on the lowest ground
//     under its footprint (rule 25: nothing floats). Instanced per 256 m block, kind, look and stone. The shaders are
//     compiled (renderer.compileAsync) BEFORE the rocks join the world, so they never stall a frame when they show.
//   ?oldrocks=1 keeps the old flat-colour kit rocks (before / after pictures, frame-time checks).
import * as THREE from 'three';
import { buildProps, loadKitTextures, rockFor, propFootprint, seat, LOOKS } from '../../../../../biomekit/js/kit.js';

/** Scatter decor id → the Biome Kit's generic rock shape (biomekit/data/rocks.json `shapes`). */
export const ROCK_SHAPE = Object.freeze({ 'rock-small': 'stone', 'rock-medium': 'boulder', boulder: 'boulder', 'boulder-mossy': 'mossy', 'rock-large': 'split', 'rock-slab': 'slab', 'cliff-chunk': 'outcrop', 'rock-cluster': 'cluster' });
/** Oathwild's ground (T.biomeAt) in each region → the Biome Kit biome whose rocks it wears. */
export const ROCK_BIOME = Object.freeze({
  default: { meadow: 'meadow', wildgrass: 'hills', forest: 'temperate_deciduous', marsh: 'fen', shore: 'beach', rock: 'mountain_rock' },
  thornmere_wilds: { meadow: 'moor', wildgrass: 'moor', forest: 'temperate_mixed', marsh: 'fen', shore: 'beach', rock: 'mountain_rock' },
  ashfield: { meadow: 'moor', wildgrass: 'moor', forest: 'autumn_deciduous', marsh: 'haunted_marsh', shore: 'beach', rock: 'mountain_rock' },
});
export const useKitRocks = () => typeof location === 'undefined' || !new URLSearchParams(location.search).has('oldrocks');

const TILE = 128;
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** The Biome Kit item for one scatter rock (pure: the tests call it too). */
export function rockItem(T, d, { looks = LOOKS } = {}) {
  const shape = ROCK_SHAPE[d.art]; if (!shape) return null;
  const table = ROCK_BIOME[T.regionAt?.(d.x, d.z)] || ROCK_BIOME.default;
  const biome = table[T.biomeAt(d.x, d.z)] || table.meadow;
  const R = rockFor(biome, shape, { x: d.x, z: d.z });
  const look = Math.floor(hash(d.x * 0.37, d.z * 0.41) * looks) % looks;
  // the size whose drawn outline (at body height) reaches exactly the scatter's radius; walk-through stones keep their
  // own little variety (nothing collides with them)
  const unit = propFootprint(R.kind, look, 1);
  const reach = d.solid ? d.r : d.r * (d.scale || 1);
  const size = reach / unit.reach, F = propFootprint(R.kind, look, size);
  const s = seat((x, z) => T.heightAt(x, z), d.x, d.z, F.reach * 0.9, R.kind === 'slab' || R.kind === 'scree_patch' ? 'slope' : 'upright');
  return { kind: R.kind, x: d.x, y: s.y, z: d.z, rot: d.rot || 0, size, scale: F.scale, look, normal: s.normal, tone: R.tone, stone: R.stone, moss: d.art === 'boulder-mossy' ? Math.max(0.9, R.moss) : R.moss, snow: R.snow, b: biome, solid: !!d.solid, reach: F.reach };
}

export async function createScatterRocks({ T, items, tileGroup, quality = 'medium', view = null }) {
  const stats = { rocks: 0, meshes: 0, blocks: 0, compileMs: 0 };
  if (!items.length) return { stats };
  await loadKitTextures();
  // fewer looks on lower settings: fewer draw calls (each kind x look x stone is one draw per block)
  const looks = quality === 'low' ? 1 : quality === 'medium' ? 2 : 3;
  const blocks = new Map();
  for (const d of items) {
    const it = rockItem(T, d, { looks }); if (!it) continue;
    const k = `${Math.floor(d.x / (TILE * 2))},${Math.floor(d.z / (TILE * 2))}`;
    (blocks.get(k) || blocks.set(k, []).get(k)).push(it);
    stats.rocks++;
  }
  const built = [], holder = new THREE.Group();
  for (const [k, list] of blocks) {
    const b = buildProps(list, { quality });
    b.group.name = 'scatter rocks (Biome Kit) ' + k;
    built.push([k, b]); holder.add(b.group);
    stats.meshes += b.stats.meshes; stats.blocks++;
  }
  // warm-up: compile the rock materials (one shader program for every painted stone) against the real scene's lights
  // before any rock joins the world, so showing them never stalls a frame
  const r = view?.renderer, cam = view?.camera, scene = view?.scene;
  if (r?.compileAsync && cam && scene) {
    const t0 = performance.now();
    try { await Promise.race([r.compileAsync(holder, cam, scene), new Promise(res => setTimeout(res, 4000))]); } catch { /* a warm-up only */ }
    stats.compileMs = Math.round(performance.now() - t0);
  }
  for (const [k, b] of built) {
    const [i, j] = k.split(',').map(Number);
    tileGroup((i + 1) * TILE * 2 - TILE, (j + 1) * TILE * 2 - TILE).add(b.group);   // the block's middle tile
  }
  return { stats };
}
