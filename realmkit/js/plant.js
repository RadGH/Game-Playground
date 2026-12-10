// Realm Kit — where the trees stand. Pure (the workers run it): one square tile at a time, the same trees every
// time, from the biome at each spot (its tree list and density), the forest stands and clearings (js/surface.js),
// never on water, rock, snow, a river bed or a steep face.
//
//   plantTile(realm, tx, tz, size = 128) → { trees: Float32Array [x, y, z, height, turn, kind] per tree, kinds: [key] }
//   kind key: 'species|state|season'
// Heights follow the owner's rule (lessons 74): a grown tree is 18–27 m (10–15× a person), conifers to ~32 m, and the
// thick of a wood has giants of 35–50 m.
import { loadJSON } from './provinces.js';
import { getBiome } from './surface.js';
import { hash2 } from './noise.js';

const TK = await loadJSON(new URL('../../treekit/data/species.json', import.meta.url));
export const TREE_SPECIES = TK.species;
const SPACING = 5.5;

function pick(weights, u) {
  let sum = 0; for (const k in weights) sum += weights[k];
  let t = u * sum; for (const k in weights) { if (t < weights[k]) return k; t -= weights[k]; }
  return Object.keys(weights)[0];
}

export function plantTile(realm, tx, tz, size = 128) {
  const so = realm.newSurfaceOut();
  const out = [], kinds = [], kindIx = new Map();
  const n = Math.round(size / SPACING), seed = realm.seed | 0;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const gi = Math.round(tx / SPACING) + a, gj = Math.round(tz / SPACING) + b;
    const u1 = hash2(gi, gj, seed), u2 = hash2(gi, gj, seed + 1), u3 = hash2(gi, gj, seed + 2), u4 = hash2(gi, gj, seed + 3);
    if (u1 > 0.6) continue;                                   // most cells hold nothing (max ~200 trees a hectare)
    const x = (gi + 0.15 + 0.7 * u2) * SPACING, z = (gj + 0.15 + 0.7 * u3) * SPACING;
    if (x < 0 || z < 0 || x > realm.size || z > realm.size) continue;
    const h = realm.heightAt(x, z, 4);
    const e = 1.5, hx = realm.heightAt(x + e, z, 4) - h, hz = realm.heightAt(x, z + e, 4) - h;
    const steep = 1 - 1 / Math.hypot(hx / e, 1, hz / e);
    realm.surfaceAt(x, z, h, steep, so);
    if (so.trees <= 0 || so.water > h - 0.3 || steep > 0.3) continue;
    // chance by density: trees a hectare ÷ ~200 candidates a hectare
    if (u1 / 0.6 > so.trees / 200) continue;
    const B = getBiome(so.biome), T = B.trees;
    if (!T?.species || !Object.keys(T.species).length) continue;
    const id = pick(T.species, u4);
    const sp = TREE_SPECIES[id]; if (!sp) continue;
    const u5 = hash2(gi, gj, seed + 4), u6 = hash2(gi, gj, seed + 5);
    let state = 'mature', mul = 1;
    if (T.sizes) { state = pick(T.sizes, u5); if (state === 'sapling' || state === 'young') mul = state === 'young' ? 0.6 : 0.3; else if (state === 'ancient') mul = 1.35; }
    else if (u5 < 0.18) { state = 'young'; mul = 0.6; }
    const giant = so.trees > 60 && u6 < 0.015 && state !== 'sapling' && !/dead|bush|fern/.test(id);
    const base = Math.max(5, Math.min(32, (sp.size?.height || 10) * 1.6));
    const height = (giant ? Math.min(50, base * 1.75) : base * mul) * (0.85 + 0.3 * u6);
    if (giant) state = 'ancient';
    const season = T.season || 'summer';
    const key = `${id}|${state === 'ancient' || state === 'young' ? 'mature' : state}|${season}`;
    let k = kindIx.get(key); if (k === undefined) { k = kinds.length; kindIx.set(key, k); kinds.push(key); }
    out.push(x, h, z, height, u2 * Math.PI * 2, k);
  }
  return { trees: Float32Array.from(out), kinds };
}
