// Farhaul — slot containers: the bag, crates, sacks, vehicle cargo (docs/haulroad.md §5.4). PURE helpers that change the
// slot array they are given (the sim hands them its own copy). A slot is { item, n } or null.
//
//   newSlots(size)                         an empty container
//   count(slots, id) / free(slots)         items held / empty slots
//   room(data, slots, id)                  how many more of id fit
//   add(data, slots, id, n)                → how many did NOT fit (tops up stacks first, then empty slots)
//   remove(slots, id, n)                   all-or-nothing: false (nothing taken) when there are fewer than n
//   split(data, slots, i, n?)              half (or n) of slot i into the first empty slot → { ok, reason, to }
//   moveSlot(data, from, i, to, j, n?)     drag: into an empty slot, onto the same item (merge), or swap two stacks
//   quickMove(data, from, i, to)           send slot i's stack into another container wherever it fits → moved
//   sortSlots(data, slots)                 merge stacks, then order by kind and name → false if it would not fit
import { itemOf, stackMax, displayName, KIND_ORDER } from './items.js';

export const newSlots = size => Array.from({ length: size }, () => null);
export const count = (slots, id) => slots.reduce((n, s) => n + (s && s.item === id ? s.n : 0), 0);
export const free = slots => slots.reduce((n, s) => n + (s ? 0 : 1), 0);
const okIndex = (slots, i) => Number.isInteger(i) && i >= 0 && i < slots.length;

export function room(data, slots, id) {
  const max = stackMax(data, id);
  let n = 0;
  for (const s of slots) n += s ? (s.item === id ? Math.max(0, max - s.n) : 0) : max;
  return n;
}

export function add(data, slots, id, n) {
  const max = stackMax(data, id);
  let left = n;
  if (!max) return left;
  for (const s of slots) {
    if (!left) break;
    if (s && s.item === id && s.n < max) { const k = Math.min(left, max - s.n); s.n += k; left -= k; }
  }
  for (let i = 0; i < slots.length && left; i++) {
    if (!slots[i]) { const k = Math.min(left, max); slots[i] = { item: id, n: k }; left -= k; }
  }
  return left;
}

export function remove(slots, id, n) {
  if (count(slots, id) < n) return false;
  let left = n;
  // smallest stacks first, so full stacks stay full
  const order = slots.map((s, i) => i).filter(i => slots[i]?.item === id).sort((a, b) => slots[a].n - slots[b].n || b - a);
  for (const i of order) {
    if (!left) break;
    const k = Math.min(left, slots[i].n);
    slots[i].n -= k; left -= k;
    if (!slots[i].n) slots[i] = null;
  }
  return true;
}

export function split(data, slots, i, n = null) {
  if (!okIndex(slots, i) || !slots[i]) return { ok: false, reason: 'emptySlot' };
  const s = slots[i];
  if (s.n < 2) return { ok: false, reason: 'cannotSplit' };
  const k = n == null ? Math.floor(s.n / 2) : Math.floor(n);
  if (!(k >= 1 && k < s.n)) return { ok: false, reason: 'badAmount' };
  const to = slots.findIndex(x => !x);
  if (to < 0) return { ok: false, reason: 'containerFull' };
  slots[to] = { item: s.item, n: k };
  s.n -= k;
  return { ok: true, to };
}

export function moveSlot(data, from, i, to, j, n = null) {
  if (!okIndex(from, i) || !okIndex(to, j)) return { ok: false, reason: 'badSlot' };
  const src = from[i];
  if (!src) return { ok: false, reason: 'emptySlot' };
  if (from === to && i === j) return { ok: true, moved: 0 };
  const want = n == null ? src.n : Math.floor(n);
  if (!(want >= 1 && want <= src.n)) return { ok: false, reason: 'badAmount' };
  const dst = to[j];
  const max = stackMax(data, src.item);
  if (!dst) {
    const k = Math.min(want, max);
    to[j] = { item: src.item, n: k };
    src.n -= k;
    if (!src.n) from[i] = null;
    return { ok: true, moved: k };
  }
  if (dst.item === src.item) {
    const k = Math.min(want, max - dst.n);
    if (k <= 0) return { ok: false, reason: 'stackFull' };
    dst.n += k; src.n -= k;
    if (!src.n) from[i] = null;
    return { ok: true, moved: k };
  }
  // two different items: only whole stacks swap
  if (want !== src.n) return { ok: false, reason: 'slotTaken' };
  from[i] = dst; to[j] = src;
  return { ok: true, moved: src.n, swapped: true };
}

export function quickMove(data, from, i, to) {
  if (!okIndex(from, i) || !from[i]) return 0;
  const s = from[i];
  const left = add(data, to, s.item, s.n);
  const moved = s.n - left;
  s.n = left;
  if (!s.n) from[i] = null;
  return moved;
}

export function sortSlots(data, slots) {
  const totals = new Map();
  for (const s of slots) if (s) totals.set(s.item, (totals.get(s.item) || 0) + s.n);
  const kindRank = id => { const k = KIND_ORDER.indexOf(itemOf(data, id)?.kind); return k < 0 ? KIND_ORDER.length : k; };
  const ids = [...totals.keys()].sort((a, b) => kindRank(a) - kindRank(b) || displayName(data, a).localeCompare(displayName(data, b)) || a.localeCompare(b));
  const packed = [];
  for (const id of ids) {
    const max = stackMax(data, id) || 1;
    for (let left = totals.get(id); left > 0; left -= max) packed.push({ item: id, n: Math.min(left, max) });
  }
  // only when a stack limit was tuned down below what is held: sorting would need more slots, so leave it as it is
  if (packed.length > slots.length) return false;
  slots.fill(null);
  packed.forEach((s, k) => { slots[k] = s; });
  return true;
}
