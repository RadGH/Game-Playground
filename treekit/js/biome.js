// Tree Kit — biomes (round 3, 2026-11-30, owner: "Do some research about biomes IRL and mimic them with game art").
// Pure: no three.js. Research and sources: docs/research-biomes.md; the mixes: data/biomes.json.
//
// planBiome(id, { size, seed, season, density }) plants a square `size` metres across, centred on 0,0:
//   → { trees: [{ id, x, z, rot, h, state }], shrubs: [...], deadwood: [{ id, x, z, rot, h, state }], piles: [{ x, z, r, flat }],
//       season, snow, groundColor, label, counts }
//   trees     every age the biome mixes (sapling / young / mature / ancient / giant: giants are ancient trees drawn 1.5×
//             taller, with a clear ring round them), grouped the biome's way (random, clumps, grid rows, even spacing,
//             even-aged patches), never closer than their trunks allow
//   deadwood  fallen trees, stumps, logs of the biome's own species
//   piles     leaf piles and litter carpets (autumn wants many)
// Hand `trees` + `shrubs` + `deadwood` to kit.js makeForest (state rides along on each tree) and `piles` to makeLeafPiles.
//
// biomeList() → [{ id, label, season }]
import { BIOMES, SPECIES } from './species.js';
import { stateHeight } from './states.js';

const TAU = Math.PI * 2;
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const weighted = (r, obj) => {
  const ents = Object.entries(obj).filter(([id, w]) => w > 0 && (SPECIES[id] || ['sapling', 'young', 'mature', 'ancient', 'giant'].includes(id)));
  const total = ents.reduce((s, [, w]) => s + w, 0);
  let x = r() * total; for (const [id, w] of ents) { x -= w; if (x <= 0) return id; } return ents[0]?.[0];
};

export const biomeList = () => Object.entries(BIOMES.biomes).map(([id, b]) => ({ id, label: b.label, season: b.season }));

/** A crown's rough radius in metres for a species at height h (spacing). */
function crownOf(id, h) {
  const sp = SPECIES[id]; if (!sp) return 2;
  const own = sp.size?.height || 10, k = h / own;
  const R = sp.crown?.radius ?? (sp.crown?.frondLength ? sp.crown.frondLength : 2);
  return Math.max(0.8, R * k);
}

export function planBiome(id, { size = 120, seed = 1, season = null, density = 1 } = {}) {
  const B = BIOMES.biomes[id];
  if (!B) throw new Error(`treekit: no biome "${id}" (biomeList() lists them)`);
  const r = rngOf(seed * 7919 + 17), half = size / 2, ha = (size * size) / 10000;
  const hk = B.heightK ?? 1.6;
  const trees = [], shrubs = [], deadwood = [], piles = [];
  const placed = [];   // { x, z, r } trunks + crowns already standing
  const free = (x, z, rr) => placed.every(p => Math.hypot(p.x - x, p.z - z) > (p.r + rr) * 0.55);
  const n = Math.round((B.density || 40) * ha * density);
  // where trees may go, the biome's way
  const spots = [];
  if (B.grouping === 'grid') {
    const s = B.spacing || 10;
    for (let x = -half + s / 2; x < half; x += s) for (let z = -half + s / 2; z < half; z += s) spots.push([x + (r() - 0.5) * 1, z + (r() - 0.5) * 1]);
  } else if (B.grouping === 'clumps' || B.grouping === 'patches') {
    const centres = Math.max(2, Math.round(n / (B.grouping === 'clumps' ? 4 : 14)));
    const cs = Array.from({ length: centres }, () => [(r() - 0.5) * size, (r() - 0.5) * size]);
    const spread = B.grouping === 'clumps' ? 12 : 28;
    for (let i = 0; i < n * 3; i++) { const c = cs[i % centres], a = r() * TAU, d = Math.sqrt(r()) * spread; spots.push([c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]); }
  } else if (B.grouping === 'even') {
    const s = Math.sqrt((size * size) / Math.max(1, n));
    for (let x = -half + s / 2; x < half; x += s) for (let z = -half + s / 2; z < half; z += s) spots.push([x + (r() - 0.5) * s * 0.6, z + (r() - 0.5) * s * 0.6]);
  } else for (let i = 0; i < n * 4; i++) spots.push([(r() - 0.5) * size, (r() - 0.5) * size]);
  // big trees first (giants claim their clear ring), then the rest
  const want = [];
  for (let i = 0; i < Math.min(n, spots.length); i++) want.push({ sp: weighted(r, B.species), age: weighted(r, B.sizes) || 'mature' });
  const rank = { giant: 0, ancient: 1, mature: 2, young: 3, sapling: 4 };
  want.sort((a, b) => rank[a.age] - rank[b.age]);
  let si = 0;
  for (const w of want) {
    const sp = SPECIES[w.sp]; if (!sp) continue;
    const giant = w.age === 'giant', state = giant ? 'ancient' : w.age;
    const h = (sp.size?.height || 10) * hk * stateHeight(state) * (giant ? 1.45 : 1) * (0.88 + r() * 0.24);
    const cr = crownOf(w.sp, h) * (giant ? B.giantRing || 1.2 : 1);
    for (let tries = 0; tries < 6 && si < spots.length; tries++, si++) {
      const [x, z] = spots[si];
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      const need = state === 'sapling' ? cr * 0.4 : cr;
      if (!free(x, z, need)) continue;
      placed.push({ x, z, r: need });
      const isBush = sp.form === 'bush' || sp.form === 'bamboo';
      (isBush ? shrubs : trees).push({ id: w.sp, x, z, rot: r() * TAU, h, state, ...(giant ? { giant: true } : {}) });
      si++; break;
    }
  }
  // shrubs anywhere free (under crowns is fine: only trunks matter)
  const shrubN = Math.round((B.shrubCount || 0) * ha * density);
  for (let i = 0; i < shrubN; i++) {
    const id2 = weighted(r, B.shrubs || {}); if (!id2) break;
    const sp = SPECIES[id2], h = (sp.size?.height || 1.5) * (sp.form === 'bamboo' ? 1.6 : 1.1) * (0.8 + r() * 0.4);
    const x = (r() - 0.5) * size, z = (r() - 0.5) * size;
    if (trees.some(t => Math.hypot(t.x - x, t.z - z) < 1.5 + (t.h > 8 ? 1 : 0))) continue;
    shrubs.push({ id: id2, x, z, rot: r() * TAU, h, state: 'mature' });
  }
  // ground: deadwood of the biome's own big species, leaf piles and litter
  const big = Object.keys(B.species).filter(k => SPECIES[k] && !['bush', 'bamboo', 'fern', 'palm'].includes(SPECIES[k].form));
  for (const [kind, per] of Object.entries(B.ground || {})) {
    const m = Math.round(per * ha * density);
    for (let i = 0; i < m; i++) {
      const x = (r() - 0.5) * size, z = (r() - 0.5) * size;
      if (kind === 'leaf_pile' || kind === 'litter') { piles.push({ x, z, r: kind === 'litter' ? 2.5 + r() * 3 : 0.8 + r() * 0.9, flat: kind === 'litter', rot: r() * TAU }); continue; }
      const sp = big[Math.floor(r() * big.length)]; if (!sp) break;
      const h = (SPECIES[sp].size?.height || 10) * hk * (0.85 + r() * 0.3);
      if (!free(x, z, kind === 'fallen' ? 2.5 : 1)) continue;
      placed.push({ x, z, r: kind === 'fallen' ? 2.5 : 1 });
      deadwood.push({ id: sp, x, z, rot: r() * TAU, h, state: kind });
    }
  }
  const ssn = season || B.season || 'summer';
  return { id, label: B.label, trees, shrubs, deadwood, piles, season: ssn, snow: ssn === 'winter' ? (B.snow ?? 0.7) : 0, groundColor: B.groundColor || '#6f8a3c',
    counts: { trees: trees.length, shrubs: shrubs.length, deadwood: deadwood.length, piles: piles.length } };
}
