// Farhaul — items, display names and stack limits (docs/haulroad.md §5.4). PURE.
// `data.items` is data/items.json. Every id shown to a player goes through displayName (lessons rule 2).
//
//   itemOf(data, id)            the row in data/items.json, or null
//   displayName(data, id, n)    "Log" / "Logs" (n ≠ 1 uses the plural)
//   stackMax(data, id)          how many fit in one slot (tuning stack.<kind>; tools, weapons, outfits, chips: 1)
//   isGood(data, id)            raw, refined, part or rare: what a sack takes when the world drops goods on death
//   beltSlotOf(data, id)        the tool-belt slot a tool lives in, or null
//   KIND_ORDER                  the order Sort puts kinds in
import { tune } from './tuning.js';

export const KIND_ORDER = ['tool', 'weapon', 'outfit', 'chip', 'ammo', 'rare', 'part', 'refined', 'raw'];
const STACKED = new Set(['raw', 'refined', 'part', 'rare', 'ammo']);
const GOODS = new Set(['raw', 'refined', 'part', 'rare']);

export const itemOf = (data, id) => (typeof id === 'string' && Object.hasOwn(data.items.items, id) ? data.items.items[id] : null);
export const allItemIds = data => Object.keys(data.items.items);

export function displayName(data, id, n = 1) {
  const it = itemOf(data, id);
  if (!it) return 'Unknown item';
  return n === 1 ? it.name : (it.plural || it.name);
}

export function stackMax(data, id) {
  const it = itemOf(data, id);
  if (!it) return 0;
  return STACKED.has(it.kind) ? Math.max(1, Math.floor(tune(data, `stack.${it.kind}`))) : 1;
}

export const isGood = (data, id) => GOODS.has(itemOf(data, id)?.kind);
export const beltSlotOf = (data, id) => itemOf(data, id)?.belt || null;
export const pileOf = (data, kind) => (typeof kind === 'string' && Object.hasOwn(data.items.piles, kind) ? data.items.piles[kind] : null);
