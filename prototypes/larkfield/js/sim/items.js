// Larkfield — items and the bag (PLAN §2.3 "Bag", §2.12). PURE. A bag is an array of slots: { item, q, n } | null
// (q = quality tier 0..3). Stacks of tuning bag.stack (or the item's own smaller `stack`); the same item at another
// quality is another stack.
//
//   itemOf(data, id)                         the row in data/items.json (or null)
//   stackMax(data, id)                       how many fit in one slot
//   count(bag, id, q?) / free(bag)           items held / empty slots
//   room(bag, data, id, q)                   how many more of (id, q) fit
//   add(bag, data, id, q, n)                 → how many did NOT fit (all-or-nothing callers check room() first)
//   take(bag, id, n, q?)                     → the slots taken [{ item, q, n }] (lowest quality first when q is null)
//   newBag(data, slots?)
import { tune } from './clock.js';

export const itemOf = (data, id) => (id && !id.startsWith('_') ? data?.items?.[id] || null : null);
export function stackMax(data, id) {
  const s = tune(data, 'bag.stack', 99), own = itemOf(data, id)?.stack;
  return Math.max(1, Math.min(s, own || s));
}
export const newBag = (data, slots = tune(data, 'bag.slots', 24)) => Array.from({ length: slots }, () => null);
export const free = bag => bag.reduce((n, s) => n + (s ? 0 : 1), 0);
export const count = (bag, id, q = null) => bag.reduce((n, s) => n + (s && s.item === id && (q == null || s.q === q) ? s.n : 0), 0);

export function room(bag, data, id, q = 0) {
  const max = stackMax(data, id);
  let n = 0;
  for (const s of bag) n += s ? (s.item === id && s.q === q ? max - s.n : 0) : max;
  return n;
}

export function add(bag, data, id, q = 0, n = 1) {
  const max = stackMax(data, id);
  let left = n;
  for (const s of bag) { if (!left) break; if (s && s.item === id && s.q === q && s.n < max) { const k = Math.min(left, max - s.n); s.n += k; left -= k; } }
  for (let i = 0; i < bag.length && left; i++) if (!bag[i]) { const k = Math.min(left, max); bag[i] = { item: id, q, n: k }; left -= k; }
  return left;
}

export function take(bag, id, n = 1, q = null) {
  const got = [];
  let left = n;
  const order = bag.map((s, i) => i).filter(i => bag[i] && bag[i].item === id && (q == null || bag[i].q === q)).sort((a, b) => bag[a].q - bag[b].q || a - b);
  for (const i of order) {
    if (!left) break;
    const s = bag[i], k = Math.min(left, s.n);
    s.n -= k; left -= k;
    const g = got.find(x => x.q === s.q); if (g) g.n += k; else got.push({ item: id, q: s.q, n: k });
    if (!s.n) bag[i] = null;
  }
  return got;
}

/** Tags of an item (with its kind); `any` matches every item. */
export const tagsOf = (data, id) => { const it = itemOf(data, id); return it ? [it.kind, ...(it.tags || [])] : []; };
export const hasTag = (data, id, tag) => tag === 'any' || tagsOf(data, id).includes(tag);
