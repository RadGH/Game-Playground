// Larkfield — crates and loads (PLAN §2.6 "Crates and selling from a vehicle"). PURE. A crate holds one item at one
// quality, up to vehicles.crateSize items (24; 36 with the Crate packer perk). A crate is on the ground (`at`), in
// someone's arms (`held`, walk 70 %) or in a vehicle's / trailer's slot (`in: { vehicle, slot }`). Packing takes items
// out of the bag; selling from a load takes them out of the crates (empty crates go back to the packing shed's stack).
//
//   crateCap(data, perks)                          items a crate holds
//   createCrates(saved?) → store { list, next }    the farm's crates (save.crates)
//   pack(store, bag, data, { item, q, at, perks, max }) → { ok, crates: [ids], why? }   fills crates from the bag
//   pickUp(store, id, who) / putDown(store, who, at) / held(store, who)
//   slotsOf(data, holder)                          crate spaces of a vehicle or trailer ({ kind, ... } with data rows)
//   load(store, id, holder, data) → { ok, slot, why? }   into the first free slot (from the ground or the arms)
//   loadAll(store, holder, data, near [x, z], radius = 6) → { ok, n, why? }   every ground crate near the packing shed
//   unload(store, holder, slot, at) → { ok, id }
//   loadOf(store, holderIds) → [{ item, q, n, crates }]   what is aboard (merged), for the buyer's Sell tab
//   takeFromLoad(store, holderIds, item, q, n) → taken  (sold: items leave the crates; empty crates are dropped)
//   view(store, near?, radius?)                    the snapshot rows
import { tune } from './clock.js';
import { take, count } from './items.js';

export const CARRY_WALK = 0.7;
export const crateCap = (data, perks = []) => tune(data, 'vehicles.crateSize', 24) + (perks.includes('crate_packer') ? 12 : 0);
export const createCrates = (saved = null) => ({ list: saved?.list ? saved.list.map(c => ({ ...c })) : [], next: saved?.next || 1 });
const byId = (S, id) => S.list.find(c => c.id === id) || null;
export const held = (S, who) => S.list.find(c => c.held === who) || null;

export function pack(S, bag, data, { item, q = null, at = [0, 0, 0], perks = [], max = 99 } = {}) {
  const cap = crateCap(data, perks), made = [];
  if (!item) return { ok: false, crates: [], why: 'Pick what to pack' };
  let have = count(bag, item, q);
  if (!have) return { ok: false, crates: [], why: 'None in your bag' };
  // one crate per quality, full crates first
  while (have > 0 && made.length < max) {
    const slot = bag.find(s => s && s.item === item && (q == null || s.q === q));
    if (!slot) break;
    const qq = slot.q, n = Math.min(cap, count(bag, item, qq));
    take(bag, item, n, qq);
    const c = { id: 'c' + S.next++, item, q: qq, n, at: [at[0] + made.length * 0.7, at[1] || 0, at[2]] };
    S.list.push(c); made.push(c.id); have -= n;
  }
  return { ok: made.length > 0, crates: made };
}

export function pickUp(S, id, who) {
  const c = byId(S, id); if (!c) return { ok: false, why: 'No crate here' };
  if (held(S, who)) return { ok: false, why: 'Your arms are full' };
  if (c.held) return { ok: false, why: 'Someone is carrying it' };
  delete c.at; delete c.in; c.held = who;
  return { ok: true };
}
export function putDown(S, who, at) { const c = held(S, who); if (!c) return { ok: false, why: 'Not carrying a crate' }; delete c.held; c.at = at.slice(); return { ok: true, id: c.id }; }

/** crate spaces: a vehicle's bed (data.vehicles[kind].bed.slots) or a trailer's (data.implements[kind].crates) */
export function slotsOf(data, holder) {
  const v = data?.vehicles?.[holder.kind]; if (v) return v.bed?.slots || 0;
  return data?.implements?.[holder.kind]?.crates || 0;
}
const inHolder = (S, hid) => S.list.filter(c => c.in?.vehicle === hid);
export function load(S, id, holder, data) {
  const c = byId(S, id); if (!c) return { ok: false, why: 'No crate here' };
  const cap = slotsOf(data, holder); if (!cap) return { ok: false, why: "It can't carry crates" };
  const used = new Set(inHolder(S, holder.id).map(x => x.in.slot));
  let slot = 0; while (used.has(slot)) slot++;
  if (slot >= cap) return { ok: false, why: 'The bed is full' };
  delete c.at; delete c.held; c.in = { vehicle: holder.id, slot };
  return { ok: true, slot };
}
export function loadAll(S, holder, data, near, radius = 6) {
  const cands = S.list.filter(c => c.at && Math.hypot(c.at[0] - near[0], c.at[2] - near[1]) <= radius);
  if (!cands.length) return { ok: false, n: 0, why: 'No crates by the shed' };
  let n = 0, why = null;
  for (const c of cands) { const r = load(S, c.id, holder, data); if (!r.ok) { why = r.why; break; } n++; }
  return { ok: n > 0, n, why: n ? undefined : why };
}
export function unload(S, holder, slot, at) {
  const c = inHolder(S, holder.id).find(x => x.in.slot === slot) || inHolder(S, holder.id).at(-1);
  if (!c) return { ok: false, why: 'Nothing aboard' };
  delete c.in; c.at = at.slice();
  return { ok: true, id: c.id };
}
export function loadOf(S, ids) {
  const out = new Map();
  for (const c of S.list) if (c.in && ids.includes(c.in.vehicle)) { const k = c.item + ':' + c.q; const r = out.get(k) || { item: c.item, q: c.q, n: 0, crates: 0 }; r.n += c.n; r.crates++; out.set(k, r); }
  return [...out.values()];
}
export function takeFromLoad(S, ids, item, q, n) {
  let left = n;
  for (const c of S.list.filter(c => c.in && ids.includes(c.in.vehicle) && c.item === item && c.q === q).sort((a, b) => a.n - b.n)) {
    const k = Math.min(left, c.n); c.n -= k; left -= k; if (!left) break;
  }
  S.list = S.list.filter(c => c.n > 0);
  return n - left;
}
export function view(S, near = null, radius = 60) {
  return S.list.filter(c => !near || !c.at || Math.hypot(c.at[0] - near[0], c.at[2] - near[2]) <= radius)
    .map(c => ({ id: c.id, item: c.item, q: c.q, n: c.n, ...(c.at ? { at: c.at.map(v => Math.round(v * 100) / 100) } : {}), ...(c.in ? { in: c.in } : {}), ...(c.held ? { held: c.held } : {}) }));
}
