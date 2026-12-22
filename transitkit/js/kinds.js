// Transit Kit — the kinds (data/kinds.json), loaded once in node, a worker or the page (top-level await).
//   import { KINDS, KIND_ORDER, kindOf } from './kinds.js';
//   kindOf('regional').speed → 120 (km/h)   ·   speeds in tiles / second: tilesPerSecond(kmh)

const url = new URL('../data/kinds.json', import.meta.url);
async function load() {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  const r = await fetch(url);
  return r.json();
}
const data = await load();
export const KINDS = data.kinds;
export const KIND_ORDER = data.order;
/** Track kinds (the six you can lay); freight is a train kind that runs on regional track. */
export const TRACK_KINDS = data.order.filter(k => data.kinds[k].track);
export const kindOf = k => KINDS[k] || KINDS.regional;
export const TILE_M = 16;
export const tilesPerSecond = kmh => kmh / 3.6 / TILE_M;
export const kmh = tps => tps * TILE_M * 3.6;
