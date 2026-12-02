// Larkfield — prices, buyers and the shipping bin (PLAN §2.12). PURE. Every coin a player gets for an item comes from
// ONE function, unitPrice() — the bin, a counter, the shop's Sell tab and the summary all read it (rule 33: each
// multiplier is applied in exactly one place; rule 64: the price shown is the price paid).
//
//   price today = base × qualityMul × index[item] × buyerMul × glut   (rounded to whole coins, per unit)
//   qualityMul(q, data)                    1 · quality.mul.good · .fine · .prize
//   BUYERS / buyerMul(buyer, data)         bin, counter 1.0 · stall econ.stallMul · hall · contract · depot · order ·
//                                          'shop:<id>' = that shop's counter (shops.json buys.mul, e.g. Fergus pays 1.1 for fish)
//   newPrices()                            { index: {}, glut: {}, history: {}, week }
//   indexOf(prices, data, item)            today's index (1.0 until it first steps)
//   glutMul(prices, data, item, extra)     1 % off per 10 sold this week (econ.glutPer10), floor econ.glutFloor
//   unitPrice(ctx, item, q, { buyer, sold })   one unit's price; `sold` = units of it already sold in this deal
//   saleValue(ctx, item, q, n, { buyer })  the coins for n units, glut stepping as they go → { coins, each: [] }
//   recordSale(prices, item, n, buyer)     counts toward the week's glut (never for the City Depot)
//   stepPrices(prices, data, { rng, season, week, demand })   the night's index step (econ.indexPull / indexNoise …)
//   sellable(data, item)                   can it be sold at all (base > 0, not a seed bag upgrade…)
//   shipBin(ctx, bin)                      the overnight bin sale → { lines: [{ item, q, n, coins }], total }
//   book(save, entry) / ledgerRows(save, since)   save.ledger lines (coins in / out per player) → the co-op [{ who, name, earned, spent }]
import { tune } from './clock.js';
import { itemOf, hasTag } from './items.js';
import { bundleSeasonMul } from './forest.js';

export const BUYERS = Object.freeze(['bin', 'counter', 'stall', 'hall', 'contract', 'depot', 'order', 'shop:<id>']);

export function qualityMul(q, data) {
  return [1, tune(data, 'quality.mul.good', 1.25), tune(data, 'quality.mul.fine', 1.5), tune(data, 'quality.mul.prize', 2)][q | 0] ?? 1;
}

/** The buyer's multiplier (PLAN §2.12 table). An order pays between econ.orderMulMin and orderMulMax (its own roll). */
export function buyerMul(buyer, data, { orderRoll = 0, item = null } = {}) {
  switch (buyer) {
    case 'stall': return tune(data, 'econ.stallMul', 1.3);
    case 'hall': return tune(data, 'econ.hallMul', 1.2);
    case 'contract': return tune(data, 'econ.contractMul', 1.5);
    case 'depot': return tune(data, 'econ.depotMul', 1.15);
    case 'order': { const a = tune(data, 'econ.orderMulMin', 1.3), b = tune(data, 'econ.orderMulMax', 1.6); return a + (b - a) * orderRoll; }
    default: {
      if (!buyer?.startsWith('shop:')) return 1;
      const b = data?.shops?.[buyer.slice(5)]?.buys;
      // a shop can pay more for some tags (the sawmill pays its full log price; the bin pays 70 % of it)
      const byTag = item && b?.tagMul ? Object.entries(b.tagMul).find(([t]) => hasTag(data, item, t)) : null;
      return byTag ? byTag[1] : (b?.mul ?? 1);
    }
  }
}
/** Shoppers through a Saturday stall in an hour (econ.stallPerHour) — the stall sim (round 4) reads it. */
export const stallPerHour = data => tune(data, 'econ.stallPerHour', 30);

export const newPrices = () => ({ index: {}, glut: {}, history: {}, week: 0 });
export const sellable = (data, id) => { const it = itemOf(data, id); return !!it && (it.base || 0) > 0 && it.kind !== 'upgrade'; };
const round2 = v => Math.round(v * 1000) / 1000;

export function indexOf(prices, data, id) {
  if (prices.index[id] != null) return prices.index[id];
  const fam = itemOf(data, id)?.family;
  return fam && prices.index['fam:' + fam] != null ? prices.index['fam:' + fam] : 1;
}

export function glutMul(prices, data, id, extra = 0) {
  const n = (prices.glut[id] || 0) + extra;
  return Math.max(tune(data, 'econ.glutFloor', 0.7), 1 - tune(data, 'econ.glutPer10', 0.01) * Math.floor(n / 10));
}

/** ONE unit's price today. ctx = { data, prices }. The depot pays flat: no index, no glut (PLAN §2.12). */
export function unitPrice(ctx, id, q = 0, { buyer = 'bin', sold = 0, orderRoll = 0 } = {}) {
  const { data, prices } = ctx, it = itemOf(data, id);
  if (!it || !sellable(data, id)) return 0;
  const flat = buyer === 'depot';
  const v = it.base * qualityMul(q, data) * (flat ? 1 : indexOf(prices, data, id)) * buyerMul(buyer, data, { orderRoll, item: id }) * (flat ? 1 : glutMul(prices, data, id, sold)) * bundleSeasonMul(data, id, prices.season) * (ctx.sellMul ? ctx.sellMul(id) : 1);   // a seller's perks (Market eye, Fishmonger…)
  return Math.max(1, Math.round(v));
}

/** n units in one deal: each unit counts toward the week's glut as it goes, so a big load costs a little more. */
export function saleValue(ctx, id, q, n, opts = {}) {
  const each = [];
  let coins = 0;
  for (let u = 0; u < n; u++) { const p = unitPrice(ctx, id, q, { ...opts, sold: u }); each.push(p); coins += p; }
  return { coins, each, unit: n ? Math.round(coins / n) : unitPrice(ctx, id, q, opts) };
}

export function recordSale(prices, id, n, buyer = 'bin') {
  if (buyer === 'depot') return;
  prices.glut[id] = (prices.glut[id] || 0) + n;
}

/** The night's step: index = clamp(index + pull × (target − index) + noise(±), min, max) for every sellable item that
 *  has ever been priced or is in `items`; target = 1 + season demand (crops.json demand) + this week's event demand. */
export function stepPrices(prices, data, { rng, season, newWeek = false, demand = {}, items = null, day = 0 } = {}) {
  const pull = tune(data, 'econ.indexPull', 0.35), noise = tune(data, 'econ.indexNoise', 0.06);
  const lo = tune(data, 'econ.indexMin', 0.75), hi = tune(data, 'econ.indexMax', 1.4);
  const ids = items || Object.keys(data.items || {}).filter(id => !id.startsWith('_') && sellable(data, id) && ['crop', 'forage', 'fish', 'product', 'dish', 'wood'].includes(itemOf(data, id).kind));
  for (const id of ids) {
    const cropDemand = data.crops?.[id]?.demand?.[season] || 0;
    const target = 1 + cropDemand + (demand[id] || 0);
    const cur = prices.index[id] ?? 1;
    const next = Math.min(hi, Math.max(lo, cur + pull * (target - cur) + noise * (rng.next() * 2 - 1)));
    prices.index[id] = round2(next);
    const h = prices.history[id] || (prices.history[id] = []);
    h.push(prices.index[id]); if (h.length > 14) h.shift();
  }
  if (newWeek) { prices.glut = {}; prices.week = (prices.week || 0) + 1; }
  prices.day = day;
  if (season) prices.season = season;
  return prices;
}

/** The overnight bin sale (step 2): every stack at today's prices (before the index steps). bin = [{ item, q, n, by }]. */
export function shipBin(ctx, bin) {
  const lines = [];
  let total = 0;
  for (const s of bin) {
    if (!s || !s.n) continue;
    const v = saleValue(ctx.sellMulFor ? { ...ctx, sellMul: id => ctx.sellMulFor(s.by, id) } : ctx, s.item, s.q, s.n, { buyer: 'bin' });
    recordSale(ctx.prices, s.item, s.n, 'bin');
    const line = lines.find(l => l.item === s.item && l.q === s.q && l.by === s.by);
    if (line) { line.n += s.n; line.coins += v.coins; } else lines.push({ item: s.item, q: s.q, n: s.n, coins: v.coins, by: s.by || null });
    total += v.coins;
  }
  return { lines, total };
}

/** One line in save.ledger (every coin in or out: shop deals, the bin per player, orders, animals sold). The co-op Farm
 *  tab's "who earned / spent what" reads it (ledgerRows); the newest LEDGER_MAX lines are kept. */
export const LEDGER_MAX = 1000;
export function book(save, entry) {
  if (!save.ledger) return;
  save.ledger.push(entry);
  if (save.ledger.length > LEDGER_MAX) save.ledger.splice(0, save.ledger.length - LEDGER_MAX);
}
/** The co-op ledger rows for days ≥ since: [{ who, name, earned, spent }] per player (only lines a player made). */
export function ledgerRows(save, since = 0) {
  const by = {};
  for (const l of save.ledger || []) {
    if (!l.player || l.day < since) continue;
    const r = (by[l.player] ||= { earned: 0, spent: 0 });
    if (l.coins > 0) r.earned += l.coins; else r.spent -= l.coins;
  }
  return Object.entries(save.players || {}).map(([who, p]) => ({ who, name: p.name, earned: by[who]?.earned || 0, spent: by[who]?.spent || 0 }));
}
