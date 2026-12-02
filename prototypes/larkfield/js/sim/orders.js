// Larkfield — the orders board at the post office (PLAN §2.12). PURE. Townsfolk pin orders: a person, 1–6 of one thing
// the farm can make this season (sometimes a quality floor), 3–7 days to fill it; they pay econ.orderMulMin..Max × its
// value (the 'order' buyer in economy.js) plus friendship. Three on the board (four with Regulars); new ones post
// overnight; expired ones come down. Delivered into the board's drop box.
//
//   boardSize(perks)                          3 (+1 Regulars)
//   postOrders(save, data, { absDay, season, rng, perks, people })   step 11: expire, then fill the board → [new orders]
//   orderQuote(save, data, order, bag, ctx)   what delivering pays now → { ok, why?, coins, friendship, take: [{ item, q, n }] }
//   deliver(save, data, orderId, player, ctx) → { ok, why?, coins, friendship, person, items }
import { itemOf, take, count } from './items.js';
import { unitPrice } from './economy.js';

export const boardSize = (perks = []) => 3 + (perks.includes('regulars') ? 1 : 0);

/** What a person might ask for this season: crops in season, fish, wild finds and animal products the farm can have. */
export function wantable(data, season, { farmLevel = 1, hasAnimals = false } = {}) {
  const out = [];
  for (const [id, c] of Object.entries(data.crops || {})) {
    if (id.startsWith('_') || c.cover || !c.seasons?.includes(season) || !itemOf(data, id)) continue;
    const seed = Object.values(data.shops?.feed_seed?.stock || []).find(r => r.item === c.seed?.id);
    if (seed?.unlock?.farmLevel && seed.unlock.farmLevel > farmLevel) continue;
    if (!seed && !data.shops?.nursery?.stock?.some(r => r.item === c.seed?.id)) continue;
    out.push(id);
  }
  for (const [id, f] of Object.entries(data.fish || {})) if (f && f.seasons?.includes(season) && f.diff <= 45 && itemOf(data, id)) out.push(id);
  for (const [id, f] of Object.entries(data.forage || {})) if (!id.startsWith('_') && f.seasons?.includes(season) && (f.weight ?? 1) >= 1 && itemOf(data, id)) out.push(id);
  if (hasAnimals) for (const id of ['egg', 'milk', 'duck_egg', 'goat_milk', 'wool', 'honey']) if (itemOf(data, id)) out.push(id);
  return out;
}

export function postOrders(save, data, { absDay = 0, season = 'spring', rng, perks = [], people = null, farmLevel = 1, hasAnimals = false } = {}) {
  save.orders ||= [];
  save.orders = save.orders.filter(o => o.due >= absDay + 1);              // expired orders come down
  const who = (people || Object.keys(data.people || {}).filter(k => !k.startsWith('_')));
  const pool = wantable(data, season, { farmLevel, hasAnimals });
  const made = [];
  while (save.orders.length < boardSize(perks) && pool.length && who.length) {
    const item = rng.pick(pool), base = itemOf(data, item).base || 1;
    const n = base >= 150 ? 1 : base >= 80 ? rng.int(1, 3) : rng.int(2, 6);
    const o = { id: `ord_${absDay}_${save.orders.length}_${item}`, person: rng.pick(who), item, n, q: rng.chance(0.25) ? 1 : 0, roll: Math.round(rng.next() * 100) / 100, friendship: rng.int(15, 30), posted: absDay + 1, due: absDay + 1 + rng.int(3, 7) };
    if (save.orders.some(x => x.item === o.item)) { pool.splice(pool.indexOf(item), 1); continue; }
    save.orders.push(o); made.push(o);
  }
  return made;
}

/** Delivering pays the 'order' buyer's price for each item handed in (at the quality given, never below the floor). */
export function orderQuote(save, data, o, bag, { prices }) {
  if (!o) return { ok: false, why: 'No such order' };
  const have = bag.filter(s => s && s.item === o.item && s.q >= o.q).reduce((a, s) => a + s.n, 0);
  if (have < o.n) return { ok: false, why: o.q ? `Needs ${o.n} Good or better` : `Needs ${o.n}`, have };
  // the lowest qualities that meet the floor go first
  const picks = [], slots = bag.filter(s => s && s.item === o.item && s.q >= o.q).sort((a, b) => a.q - b.q);
  let left = o.n;
  for (const s of slots) { if (!left) break; const k = Math.min(left, s.n); picks.push({ item: s.item, q: s.q, n: k }); left -= k; }
  const coins = picks.reduce((a, p) => a + unitPrice({ data, prices }, p.item, p.q, { buyer: 'order', orderRoll: o.roll }) * p.n, 0);
  return { ok: true, coins, friendship: o.friendship, take: picks };
}

export function deliver(save, data, orderId, player, ctx) {
  const o = (save.orders || []).find(x => x.id === orderId);
  const q = orderQuote(save, data, o, player.bag, ctx);
  if (!q.ok) return q;
  for (const p of q.take) take(player.bag, p.item, p.n, p.q);
  save.orders.splice(save.orders.indexOf(o), 1);
  save.purse += q.coins;
  return { ok: true, coins: q.coins, friendship: q.friendship, person: o.person, items: q.take };
}

/** The journal's request rows for the board's orders. */
export const orderRows = (save, data, bag, absDay, prices) => (save.orders || []).map(o => {
  const q = orderQuote(save, data, o, bag, { prices });
  return { id: o.id, from: o.person, kind: 'order', item: o.item, n: o.n, q: o.q, reward: { coins: q.ok ? q.coins : Math.round((itemOf(data, o.item)?.base || 0) * o.n * 1.3), friendship: o.friendship, item: null }, daysLeft: o.due - absDay, fresh: o.posted === absDay, ready: q.ok, have: count(bag, o.item) };
});
