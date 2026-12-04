// The shop's sorting and "sell by rarity" (owner report #243, 2026-12-02: "sell by rarity, and sorting in the shop").
// Pure: the shop window (js/client/ui/win-shop.js) and the server's many-at-once sale (server/world.js 'sell' with
// `items`) both read it, so what the button promises is what is sold.
//
//   SORTS                                  the sort choices, in the order the window shows them
//   sortItems(items, how, priceOf, itemOf) a new array sorted by `how` (stable; ties keep the bag's order); itemOf
//                                          reads the item out of a shop row ({ item, price })
//   sellBatch(bag, rarity, { keep })       the bag items "Sell all <rarity>" sells: never quest goods, rare finds
//                                          (unique / set / legendary) or anything `keep(item)` says to keep (an upgrade)
//   rarityCounts(bag)                      [{ r, n }] for the rarities that can be sold in bulk and are in the bag
export const SORTS = [
  { id: 'new', label: 'Newest' },
  { id: 'rarity', label: 'Rarity' },
  { id: 'price', label: 'Price' },
  { id: 'kind', label: 'Kind' },
  { id: 'name', label: 'Name' },
];
// rarest first when sorting by rarity
const RANK = { quest: 7, unique: 6, set: 5, legendary: 4, rare: 3, magic: 2, normal: 1 };
/** The rarity of a bag item as the window colours it (win-bag.js rarityOf, kept pure here). */
export const rarityOf = it => (it?.quest || it?.type === 'quest' ? 'quest' : it?.setId ? 'set' : it?.isUnique || it?.uniqueId ? 'unique' : it?.rarity || 'normal');
// rarities that bulk selling may touch: never a rare find (they ask one by one, #222) nor quest goods
export const BULK = ['normal', 'magic', 'rare'];
export const BULK_WORD = { normal: 'common', magic: 'magic', rare: 'rare' };

export function sortItems(items = [], how = 'new', priceOf = () => 0, itemOf = x => x) {
  const list = items.map((x, i) => ({ it: itemOf(x), x, i }));
  const kind = it => `${it.type || ''}:${it.slot || it.subtype || it.baseKey || ''}`;
  const by = {
    new: (a, b) => b.i - a.i,                                   // the bag adds to the end: newest first
    rarity: (a, b) => (RANK[rarityOf(b.it)] || 0) - (RANK[rarityOf(a.it)] || 0) || priceOf(b.x) - priceOf(a.x),
    price: (a, b) => priceOf(b.x) - priceOf(a.x),
    kind: (a, b) => kind(a.it).localeCompare(kind(b.it)) || (RANK[rarityOf(b.it)] || 0) - (RANK[rarityOf(a.it)] || 0),
    name: (a, b) => String(a.it.name || '').localeCompare(String(b.it.name || '')),
  }[how] || (() => 0);
  return list.sort((a, b) => by(a, b) || a.i - b.i).map(e => e.x);
}

export function sellBatch(bag = [], rarity, { keep = () => false } = {}) {
  if (!BULK.includes(rarity)) return [];
  return bag.filter(it => rarityOf(it) === rarity && !it.quest && it.type !== 'quest' && !keep(it));
}

export function rarityCounts(bag = []) {
  const n = {};
  for (const it of bag) { const r = rarityOf(it); if (BULK.includes(r)) n[r] = (n[r] || 0) + 1; }
  return BULK.filter(r => n[r]).map(r => ({ r, n: n[r] }));
}
