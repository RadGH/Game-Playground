// Far Wilds C2: writes the Realm Kit data for the Salt Barrens + Gloamwood look round (own biomes, province bands,
// the gloom ground-cover tone). Run once: node prototypes/farwilds/tools/c2-kitdata.mjs  (safe to run more than once)
import { readFileSync, writeFileSync } from 'node:fs';
const B = new URL('../../../realmkit/data/biomes.json', import.meta.url), P = new URL('../../../realmkit/data/provinces.json', import.meta.url);
const bj = JSON.parse(readFileSync(B, 'utf8')), pj = JSON.parse(readFileSync(P, 'utf8'));
const pale = '#efe9dc';
bj._far_wilds_c2 = '(2026-12-28, Far Wilds C2) the Salt Barrens up close: salt pans with crust polygons (Biome Kit salt_crust) and crusted shallows, a stone forest of pale pillars, stone trees (Tree Kit stone_tree) and fallen stone logs, salt dunes with bones; the Gloamwood: blight oaks, blight snags and gloom willows (Tree Kit), grey-violet grass (coverTone gloom). Used only by the salt-barrens and gloamwood provinces.';
bj.coverTone = { _about: 'Far Wilds C2: a multiplier on a Biome Kit ground-cover mix wherever a realm draws it (its plants and the ground painted under them). Gloom: grey-violet instead of straw yellow.', gloom: [0.78, 0.66, 1.0] };
Object.assign(bj.biomes, {
  salt_pan: {
    label: 'Salt pan',
    ground: { surface: 'dirt', second: 'sand', mix: 0.22, color: '#ebe6db' },
    trees: { species: { stone_tree: 1 }, density: 0.25, season: 'summer' },
    grass: { density: 0, dry: 1, height: 0.3 },
    cover: { mix: 'desert', dens: 0 },
    rockSet: 'desert_sandstone',
    rocks: [
      { kind: 'crystal_cluster', per: 7, size: [0.5, 1.2], tone: '#fffaf0', cluster: [2, 5], spread: 2.5 },
      { kind: 'shard', per: 1.5, size: [0.8, 1.8], tone: pale },
      { kind: 'stone', per: 6, size: [0.3, 0.6], tone: pale, cluster: [1, 3], spread: 2 },
      { kind: 'pebble', per: 30, size: [0.12, 0.25], tone: pale, cluster: [3, 8], spread: 1.5 },
    ],
    props: [
      { kind: 'salt_crust', per: 70, size: [2.6, 4.6] },
      { kind: 'puddle_ring', per: 6, size: [1.4, 2.4], tone: '#bfdcd8' },
      { kind: 'bone_scatter', per: 3, size: [0.9, 1.4] },
      { kind: 'beast_skull', per: 0.35, size: [1.6, 2.8], landmark: true },
    ],
  },
  salt_stone_forest: {
    label: 'Salt stone forest',
    ground: { surface: 'dirt', second: 'gravel', mix: 0.35, color: '#d3cbbb' },
    trees: { species: { stone_tree: 0.8, dead_snag: 0.2 }, sizes: { young: 0.25, mature: 0.55, ancient: 0.2 }, density: 7, season: 'summer' },
    grass: { density: 0.06, dry: 1, height: 0.4 },
    cover: { mix: 'scrubland', dens: 0.3 },
    rockSet: 'desert_sandstone',
    rocks: [
      { kind: 'hoodoo', per: 2.4, size: [5, 9], tone: '#e8e1d2', cluster: [1, 3], spread: 9 },
      { kind: 'rock_spire', per: 0.5, size: [8, 14], tone: '#e2dacb' },
      { kind: 'standing_stone', per: 1.2, size: [3, 5], tone: '#ebe4d6', cluster: [1, 3], spread: 6 },
      { kind: 'petrified_log', per: 7, size: [3, 7], tone: '#dcd4c4', cluster: [1, 3], spread: 6 },
      { kind: 'crystal_cluster', per: 4, size: [0.6, 1.3], tone: '#fffaf0', cluster: [2, 4], spread: 3 },
      { kind: 'stone', per: 12, size: [0.3, 0.7], tone: pale },
      { kind: 'pebble', per: 20, size: [0.12, 0.25], tone: pale, cluster: [3, 8], spread: 1.5 },
    ],
    props: [
      { kind: 'salt_crust', per: 22, size: [2.4, 4] },
      { kind: 'bone_scatter', per: 2, size: [0.9, 1.3] },
      { kind: 'lichen_patch', per: 6, size: [0.8, 1.4] },
      { kind: 'dry_grass', per: 14, size: [0.4, 0.7], tone: '#d2c9b0' },
    ],
  },
  salt_dunes: {
    label: 'Salt dunes',
    ground: { surface: 'sand', second: 'dirt', mix: 0.2, color: '#e7dfcf' },
    trees: { species: {}, density: 0 },
    grass: { density: 0, dry: 1, height: 0.3 },
    cover: { mix: 'desert', dens: 0 },
    rockSet: 'desert_sandstone',
    rocks: [
      { kind: 'crystal_cluster', per: 2, size: [0.5, 1], tone: '#fffaf0' },
      { kind: 'pebble', per: 10, size: [0.12, 0.22], tone: pale, cluster: [3, 6], spread: 1.5 },
    ],
    props: [
      { kind: 'sand_ripple', per: 30, size: [1.4, 2.2] },
      { kind: 'salt_crust', per: 10, size: [2.4, 3.6] },
      { kind: 'beast_skull', per: 0.6, size: [1.6, 3], landmark: true },
      { kind: 'ribcage', per: 0.4, size: [5, 9], landmark: true },
      { kind: 'bone_scatter', per: 3, size: [0.9, 1.3] },
    ],
  },
  gloam_wood: {
    label: 'Gloam wood',
    ground: { surface: 'forest_floor', second: 'ash', mix: 0.4, color: '#4f4256' },
    trees: { species: { blight_oak: 0.5, blight_snag: 0.3, gloom_willow: 0.2 }, sizes: { young: 0.3, mature: 0.5, ancient: 0.2 }, density: 40, season: 'summer', shrubs: { heather: 0.5, fern_clump: 0.5 }, shrubCount: 30 },
    grass: { density: 0.45, dry: 0, height: 0.6 },
    cover: { mix: 'gloom', dens: 0.8 },
    rockSet: 'swamp_slate',
    rocks: [
      { kind: 'cracked_boulder', per: 2, size: [1.4, 2.8] },
      { kind: 'stone', per: 8, size: [0.3, 0.6] },
      { kind: 'pebble', per: 15, size: [0.12, 0.25], cluster: [3, 8], spread: 1.5 },
    ],
    props: [
      { kind: 'thorn_bramble', per: 30, size: [1.5, 3.2], cluster: [1, 4], spread: 4 },
      { kind: 'glowcap', per: 18, size: [0.3, 0.6], cluster: [2, 5], spread: 2 },
      { kind: 'mushroom_ring', per: 3, size: [0.9, 1.5] },
      { kind: 'bone_scatter', per: 3, size: [0.9, 1.3] },
      { kind: 'skull_totem', per: 0.4, size: [0.9, 1.1] },
      { kind: 'root_mat', per: 8, size: [0.9, 1.5] },
    ],
  },
  gloam_hills: {
    label: 'Gloam hills',
    ground: { surface: 'grass', second: 'gravel', mix: 0.35, color: '#6b6074' },
    trees: { species: { blight_snag: 0.5, blight_oak: 0.3, gloom_willow: 0.2 }, sizes: { young: 0.4, mature: 0.6 }, density: 4, season: 'summer', shrubs: { heather: 0.7, gorse: 0.3 }, shrubCount: 70 },
    grass: { density: 0.55, dry: 0, height: 0.5 },
    cover: { mix: 'gloom', dens: 0.9 },
    rockSet: 'swamp_slate',
    rocks: [
      { kind: 'standing_stone', per: 1, size: [2.5, 4.2], cluster: [1, 4], spread: 6 },
      { kind: 'cairn', per: 1.5, size: [0.9, 1.6] },
      { kind: 'cracked_boulder', per: 3, size: [1.4, 3] },
      { kind: 'slab', per: 1, size: [1.2, 2.2] },
      { kind: 'pebble', per: 20, size: [0.12, 0.25], cluster: [3, 8], spread: 1.5 },
    ],
    props: [
      { kind: 'gravestone', per: 1, size: [0.9, 1.3], cluster: [2, 4], spread: 3 },
      { kind: 'glowcap', per: 6, size: [0.3, 0.5] },
      { kind: 'lichen_patch', per: 6, size: [0.8, 1.4] },
    ],
  },
  gloam_marsh: {
    label: 'Gloam marsh',
    ground: { surface: 'mud', second: 'forest_floor', mix: 0.35, color: '#433f4a' },
    trees: { species: { gloom_willow: 0.5, blight_snag: 0.5 }, sizes: { young: 0.3, mature: 0.5, ancient: 0.2 }, density: 14, season: 'summer', shrubs: { fern_clump: 1 }, shrubCount: 30 },
    grass: { density: 0.35, dry: 0, height: 0.6 },
    cover: { mix: 'gloom', dens: 0.7 },
    rockSet: 'swamp_slate',
    rocks: [
      { kind: 'mossy_boulder', per: 1.5, size: [1, 2] },
      { kind: 'stone', per: 8, size: [0.3, 0.6] },
    ],
    props: [
      { kind: 'gravestone', per: 8, size: [0.8, 1.4], cluster: [3, 7], spread: 6, landmark: true },
      { kind: 'reeds', per: 70, size: [1.3, 2.2], cluster: [3, 7], spread: 4 },
      { kind: 'puddle_ring', per: 30, size: [1.2, 1.8] },
      { kind: 'glowcap', per: 10, size: [0.3, 0.5] },
      { kind: 'bone_scatter', per: 5, size: [0.9, 1.3] },
    ],
  },
});
writeFileSync(B, JSON.stringify(bj, null, 2) + '\n');
const sb = pj.provinces ? pj.provinces['salt-barrens'] : pj['salt-barrens'];
const gw = pj.provinces ? pj.provinces.gloamwood : pj.gloamwood;
sb.relief = { kind: 'rolling', amp: 18, wave: 1400, fine: 2 };
sb.bands = [{ below: 3, biome: 'salt_pan' }, { below: 900, cover: [['salt_pan', 0.45], ['salt_stone_forest', 0.35], ['salt_dunes', 0.2]] }, { biome: 'salt_stone_forest' }];
sb._c2 = 'Far Wilds C2: own Realm Kit biomes (salt pan, salt stone forest, salt dunes) instead of the bare salt flat; a little more relief (dunes and ridges).';
gw.bands = [{ below: 3, biome: 'gloam_marsh' }, { below: 24, biome: 'gloam_marsh' }, { below: 1000, cover: [['gloam_wood', 0.5], ['gloam_hills', 0.35], ['gloam_marsh', 0.15]] }, { biome: 'gloam_hills' }];
gw._c2 = 'Far Wilds C2: own Realm Kit biomes (gloam wood, gloam hills, gloam marsh) with the Tree Kit blight oak, blight snag and gloom willow and grey-violet grass.';
writeFileSync(P, JSON.stringify(pj, null, 1) + '\n');
console.log('ok');
