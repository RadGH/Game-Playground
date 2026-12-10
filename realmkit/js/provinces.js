// Realm Kit — the province registry: the huge biome families a realm is cut into (data/provinces.json).
// A game adds or replaces one with registerProvince(id, def) before it generates; every rule that reads a province
// reads it from here, so a new one works everywhere (layout, relief, rivers, biomes, the views).
//
//   PROVINCES                    id → definition (see data/provinces.json "_about")
//   registerProvince(id, def)    add / replace (def is checked: climate, alt, relief.kind, bands)
//   provinceList()               [{ id, label, tier, sea }]
//   bandBiome(prov, alt, patch)  the Biome Kit biome at that altitude (patch 0..1 picks among a band's 'cover')
import { RELIEF_KINDS } from './relief.js';

export async function loadJSON(url) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined' && typeof self === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(url, 'utf8'));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`realmkit: could not load ${url} (${r.status})`);
  return r.json();
}

const DATA = await loadJSON(new URL('../data/provinces.json', import.meta.url));
export const PROVINCES = {};

export function registerProvince(id, def) {
  const need = (ok, what) => { if (!ok) throw new Error(`realmkit: province "${id}" ${what}`); };
  need(def && typeof def === 'object', 'is not an object');
  need(Array.isArray(def.alt) && def.alt.length === 2, 'needs alt: [min, max] metres');
  need(def.climate?.temp && def.climate?.moist, 'needs climate: { temp: [a, b], moist: [a, b] }');
  need(RELIEF_KINDS.includes(def.relief?.kind), `needs relief.kind, one of ${RELIEF_KINDS.join(', ')}`);
  need(Array.isArray(def.bands) && def.bands.length && !def.bands.at(-1).below, 'needs bands ending with one without "below"');
  PROVINCES[id] = { id, tier: 1, weight: 1, rain: 1, rock: 'granite', river: {}, features: {}, snowline: 2500, ...def };
  return PROVINCES[id];
}
for (const [id, def] of Object.entries(DATA.provinces)) registerProvince(id, def);

export const provinceList = () => Object.values(PROVINCES).map(p => ({ id: p.id, label: p.label, tier: p.tier, sea: !!p.sea }));

/** The Biome Kit biome a province wears at an altitude. patch 0..1 is a slow noise (km-wide patches) that picks
 *  between a band's covers by weight, so a lowland is meadow here and broadleaf wood there. */
export function bandBiome(P, alt, patch = 0.5) {
  for (const b of P.bands) {
    if (b.below !== undefined && alt >= b.below) continue;
    if (b.biome) return b.biome;
    let sum = 0; for (const [, w] of b.cover) sum += w;
    let t = patch * sum;
    for (const [id, w] of b.cover) { if (t < w) return id; t -= w; }
    return b.cover.at(-1)[0];
  }
  return P.bands.at(-1).biome;
}
