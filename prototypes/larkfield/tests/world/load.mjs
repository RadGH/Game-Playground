// Test helper: the baked valley read from data/world/ with fs (the game reads the same files over fetch / in the Worker).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { createWalk } from '../../js/world/walk.js';
import { createNav } from '../../js/world/nav.js';
import { createPlaces } from '../../js/world/places.js';
import { createStateLayer } from '../../js/world/state-layer.js';

const D = new URL('../../data/world/', import.meta.url), DI = new URL('../../data/interiors/', import.meta.url);
export const J = u => JSON.parse(readFileSync(u, 'utf8'));
export const MAP = J(new URL('map.json', D)), TOWNS = J(new URL('towns.json', D)), PLACES = J(new URL('places.json', D)), LAYER = J(new URL('state-layer.json', D));
export const INTERIORS = Object.fromEntries(readdirSync(DI).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), J(new URL(f, DI))]));
const bytes = f => { const u = new URL(f, D); if (!existsSync(u)) return null; const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const terrain = createTerrain(MAP, (tx, tz) => bytes(`tiles/${tx}_${tz}.wbt`));
export const scatterOf = (tx, tz) => { const u = new URL(`scatter/${tx}_${tz}.json`, D); return existsSync(u) ? J(u) : null; };
export const places = createPlaces({ places: PLACES, towns: TOWNS, interiors: INTERIORS, heightAt: terrain.heightAt });
/** every furnished building once (aliases such as `general` and the homes share their building's plan) */
export const furnished = (() => { const seen = new Set(), out = []; for (const id of places.ids()) { const p = PLACES[id]; if (!p?.interior || p.aliasOf) continue; const k = p.settlement + ':' + p.lot; if (seen.has(k)) continue; const I = places.interiorOf(id); if (I) { seen.add(k); out.push(I); } } return out; })();
/** a walk over a state layer (open = every project done, or a list of projects) */
export function world({ open = [] } = {}) {
  const state = createStateLayer(LAYER);
  for (const p of open === 'all' ? [...new Set(Object.values(LAYER.sites).map(s => s.project))] : open) state.openProject(p);
  const walk = createWalk({ terrain, towns: TOWNS, scatterOf, state, interiors: furnished });
  const nav = createNav({ map: MAP, graph: J(new URL('nav/roads.json', D)), navTile: (tx, tz) => { const b = bytes(`nav/${tx}_${tz}.bin`); return b ? new Uint8Array(b) : null; }, state });
  return { state, walk, nav };
}
