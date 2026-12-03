// Larkfield — the shop rules behind the detailed shop screen (PLAN §2.12, §3.21). PURE. The screen shows ONLY numbers
// that came from here: view() rows carry today's price and the reason a row is greyed; quote() says exactly what a buy /
// sell / buy back would do; apply() does exactly what quote() said (lessons rule 64 — the test checks it op by op);
// undo() puts coins and bag back exactly; maxFor() names the limit (coins, bag, stock, what you hold).
//
// ctx = { save, data, clock, player, playerId, farmLevel?, absDay }   (world.js builds it; save.purse is the farm purse)
//   isOpen(data, shopId, clock)                  → { open, why?, closingSoon, opens?, closes? }
//   buyPrice(ctx, shopId, item)                  today's asking price (seed price / item price, deals off)
//   dealsToday(ctx, shopId)                      → [{ item, off }] seeded per shop per day
//   view(ctx, shopId, tab)                       the `ui shop` view (protocol bottom comment)
//   quote(ctx, op) / apply(ctx, op) / undo(ctx) / maxFor(ctx, op)
//     op = { op: 'buy' | 'sell' | 'buyback', shop, item?, q?, n?, lines?: [{ item, q?, n }], id? }
import { itemOf, room, free, count, add, take, newBag, hasTag } from './items.js';
import { unitPrice, saleValue, recordSale, sellable, indexOf, book } from './economy.js';
import { weekdayOf, daysPerSeason } from './clock.js';
import { createRng, hashSeed } from './rng.js';
import { TIERS, upgradePrice } from './tools.js';
import { hayPrice } from './animals.js';

const hhmm = h => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const NAME = (data, id) => itemOf(data, id)?.name || id;
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const cap = s => s[0].toUpperCase() + s.slice(1);

export function isOpen(data, shopId, clock) {
  const s = data.shops?.[shopId]; if (!s) return { open: false, why: 'No such shop' };
  const wd = weekdayOf(clock.day), h = clock.minute / 60, H = s.hours;
  const close = H.short?.[wd] ?? H.close;
  if (!H.days.includes(wd)) return { open: false, why: `Closed today`, closingSoon: false };
  if (h < H.open) return { open: false, why: `Opens at ${hhmm(H.open)}`, opens: H.open, closingSoon: false };
  if (h >= close) return { open: false, why: `Closed at ${hhmm(close)}`, closingSoon: false };
  return { open: true, closingSoon: close - h <= 0.5, closes: close };
}

/** Why a stock row can't be bought yet (null = it can). */
export function lockedWhy(ctx, row) {
  const { save, data, player, clock } = ctx, u = row.unlock, it = itemOf(data, row.item);
  if (!it) return 'Not in stock';
  const plants = it.plants && data.crops[it.plants];
  if (u?.farmLevel && (save.farmLevel?.level ?? 1) < u.farmLevel) return `Farm Level ${u.farmLevel}`;
  if (u?.day && ctx.absDay + 1 < u.day) return `From spring ${u.day}`;
  if (u?.project && !save.projects?.[u.project]?.done && !save.stateLayer?.open?.includes(u.project)) return 'After a town project';
  if (u?.skill && (player?.skills?.[u.skill[0]]?.level ?? 1) < u.skill[1]) return `${cap(u.skill[0])} ${u.skill[1]}`;
  if (u?.date) { const d = SEASON_ORDER.indexOf(u.date.season) * daysPerSeason(data) + u.date.day; if ((ctx.absDay % (4 * daysPerSeason(data))) + 1 < d && ctx.absDay < 4 * daysPerSeason(data)) return `From ${u.date.season} ${u.date.day}`; }
  if (it.effect?.tool) {
    // a tool upgrade: the tier above the one you have; one order at a time; ready the next morning
    const have = TIERS.indexOf(player?.tools?.[it.effect.tool] || ''), want = TIERS.indexOf(it.effect.tier);
    if ((save.toolOrders || []).some(o => o.player === ctx.playerId && o.tool === it.effect.tool)) return 'Ready tomorrow';
    if (have >= want) return 'You have it';
    if (have < want - 1) return have < 0 ? 'Needs the tool first' : `Needs the ${TIERS[want - 1]} one first`;
  }
  if (ctx.lockedExtra) { const why = ctx.lockedExtra(row, it); if (why) return why; }
  if (plants && !plants.seasons.includes(clock.season)) {
    const next = SEASON_ORDER.find(s => plants.seasons.includes(s));
    return u?.season && SEASON_ORDER.indexOf(u.season) > SEASON_ORDER.indexOf(clock.season) ? `From ${u.season}` : `Sold in ${next}`;
  }
  if (it.needs?.building === 'barn_or_coop' && !save.buildings?.some(b => /coop|barn/.test(b.kind))) return 'Needs a barn or coop';
  if (it.needs?.building && it.needs.building !== 'barn_or_coop' && !save.buildings?.some(b => b.kind.includes(it.needs.building))) return `Needs a ${it.needs.building}`;
  if (it.effect?.bagSlots && player && player.bag.length >= it.effect.bagSlots) return 'You have one';
  if (it.needs?.item === 'backpack' && player && player.bag.length < 36) return 'Needs the Backpack first';
  return null;
}

export function dealsToday(ctx, shopId) {
  const s = ctx.data.shops[shopId];
  if (!s?.deals) return [];
  const r = createRng(hashSeed('deals', ctx.save.seed, ctx.absDay, shopId));
  const rows = s.stock.filter(row => !lockedWhy(ctx, row) && !itemOf(ctx.data, row.item)?.effect);
  const n = Math.min(rows.length, r.int(s.deals.perDay[0], s.deals.perDay[1]));
  return r.shuffle(rows).slice(0, n).map(row => ({ item: row.item, off: Math.round(r.range(s.deals.off[0], s.deals.off[1]) * 20) / 20 }));
}

export function listPrice(data, id) {
  const it = itemOf(data, id); if (!it) return 0;
  if (it.plants) return data.crops[it.plants]?.seed?.price ?? it.price ?? it.base * 2;
  if (it.effect?.tool) return upgradePrice(data, it.effect.tool, it.effect.tier);
  if (id === 'hay') return hayPrice(data);
  return it.price ?? it.base * 2;
}
export function buyPrice(ctx, shopId, id) {
  const deal = dealsToday(ctx, shopId).find(d => d.item === id);
  const p = listPrice(ctx.data, id);
  return { price: deal ? Math.max(1, Math.round(p * (1 - deal.off))) : p, was: deal ? p : null, deal: !!deal };
}

const buyerOf = shopId => 'shop:' + shopId;
const buysIt = (data, shopId, id) => { const b = data.shops[shopId]?.buys; return !!b && sellable(data, id) && b.tags.some(t => hasTag(data, id, t)); };

/** Seed facts the shop screen shows: profit per tile per day, whether it ripens before the season ends. */
export function seedFacts(ctx, id) {
  const { data, clock } = ctx, it = itemOf(data, id), c = it?.plants && data.crops[it.plants];
  if (!c) return it?.fert ? { ...it.fert } : machineFacts(data, it) || {};
  const per = daysPerSeason(data), left = per - clock.day;              // nights left in the season after today
  const ripeDay = clock.day + c.days;
  const inSeason = c.seasons.includes(clock.season);
  const lastSeasonIdx = (() => { let i = SEASON_ORDER.indexOf(clock.season), n = 0; while (n < 4 && c.seasons.includes(SEASON_ORDER[(i + 1) % 4])) { i++; n++; } return n; })();
  const nights = left + lastSeasonIdx * per;
  const harvests = c.cover ? 0 : !inSeason || c.days > nights ? 0 : 1 + (c.regrow ? Math.floor((nights - c.days) / c.regrow) : 0);
  const yieldAvg = (c.yield[0] + c.yield[1]) / 2 * (1 + (c.extraChance || 0));
  const seed = c.seed.price;
  const profit = harvests * c.sell * yieldAvg - seed;
  const span = c.regrow && harvests > 1 ? c.days + (harvests - 1) * c.regrow : c.days;
  return { days: c.days, regrow: c.regrow, sell: [0, 1, 2, 3].map(q => unitPrice(ctx, it.plants, q, { buyer: 'bin' })),
    profitPerDay: harvests ? Math.round((profit / span) * 10) / 10 : 0, profitSeason: harvests ? Math.round(profit) : 0, ripensInTime: harvests > 0,
    ripensOn: ripeDay <= per ? { season: clock.season, day: ripeDay } : null, seasons: c.seasons.slice(), harvests };
}

/**
 * A vehicle's or an attachment's numbers for the shop (data/vehicles.json, data/implements.json): seats, crate spaces,
 * top speed in km/h (rounded), how far off the road it goes, the strip it works (tiles), what it hitches to; where it
 * arrives (a vehicle or an attachment is driven over to the farm at once; the repair and the extension take the night).
 */
export function machineFacts(data, it) {
  const e = it?.effect; if (!e) return null;
  const OFF = { no: 'roads only', light: 'farm tracks and dry grass', yes: 'anywhere', tracks: 'farm tracks', trails: 'narrow trails' };
  const v = data.vehicles?.[e.vehicle || e.vehicleFix];
  if (v) return { seats: v.seats, crates: v.crates, speed: Math.round(v.speed * 3.6), offroad: OFF[v.offroad] || null, ...(e.vehicleFix ? { arrives: 'tomorrow' } : { arrives: 'now' }) };
  const m = data.implements?.[e.implement];
  if (m) return { ...(m.width ? { width: m.width } : {}), ...(m.crates ? { crates: m.crates } : {}), ...(m.logs ? { logs: m.logs } : {}), ...(m.tank ? { tank: m.tank } : {}), ...(m.hopper ? { hopper: m.hopper } : {}),
    ...(m.seeds ? { seeds: m.seeds.total } : {}), hitches: (m.hitches || []).map(k => data.vehicles?.[k]?.name || k), arrives: 'now' };
  if (e.garage) return { bays: 2, arrives: 'tomorrow' };
  return null;
}

function trend(ctx, id) {
  const h = ctx.save.prices?.history?.[id];
  if (!h || h.length < 2) return 0;
  const d = h[h.length - 1] - h[h.length - 2];
  return Math.abs(d) < 0.01 ? 0 : d > 0 ? 1 : -1;
}

export function view(ctx, shopId, tab = 'buy') {
  const { save, data, player } = ctx, s = data.shops[shopId], open = isOpen(data, shopId, ctx.clock);
  const deals = dealsToday(ctx, shopId);
  let rows = [];
  if (tab === 'buy') {
    rows = s.stock.map(row => {
      const why = !open.open ? open.why : lockedWhy(ctx, row);
      const bp = buyPrice(ctx, shopId, row.item);
      return { item: row.item, ...(row.section ? { section: row.section } : {}), price: bp.price, ...(bp.was ? { was: bp.was, deal: true } : {}), ok: !why, ...(why ? { why } : {}), stock: row.perDay ?? null, facts: seedFacts(ctx, row.item), trend: 0, limit: why ? { max: 0, why: 'locked' } : maxFor(ctx, { op: 'buy', shop: shopId, item: row.item }) };
    });
  } else if (tab === 'sell') {
    const seen = new Set();
    for (const slot of player.bag) {
      if (!slot) continue;
      const key = slot.item + ':' + slot.q; if (seen.has(key)) continue; seen.add(key);
      const ok = buysIt(data, shopId, slot.item);
      const have = count(player.bag, slot.item, slot.q);
      rows.push({ item: slot.item, q: slot.q, have, n: have, price: ok ? unitPrice(ctx, slot.item, slot.q, { buyer: buyerOf(shopId) }) : 0, ok: ok && open.open,
        bin: sellable(data, slot.item) ? unitPrice(ctx, slot.item, slot.q, { buyer: 'bin' }) : null, best: bestBuyer(ctx, slot.item, slot.q), allCoins: ok ? saleValue(ctx, slot.item, slot.q, have, { buyer: buyerOf(shopId) }).coins : null, limit: { max: have, why: 'have' },
        ...(!ok ? { why: sellable(data, slot.item) ? `${s.name.split(' ').slice(-1)[0] === 'Store' ? 'The store' : 'They'} don't buy that` : "Can't be sold" } : !open.open ? { why: open.why } : {}), facts: {}, trend: trend(ctx, slot.item) });
    }
  } else if (tab === 'buyback') {
    rows = (player.visit?.shop === shopId ? player.visit.sold : []).map(l => ({ id: l.id, item: l.item, q: l.q, n: l.n, price: Math.round(l.coins / Math.max(1, l.n)), allCoins: l.coins, ok: open.open && save.purse >= l.coins, ...(save.purse < l.coins ? { why: 'Not enough coins' } : {}), facts: {}, trend: 0 }));
  }
  const price14 = {};
  for (const r of rows) if (save.prices?.history?.[r.item]) price14[r.item] = save.prices.history[r.item].map(x => Math.round((itemOf(data, r.item)?.base || 0) * x));
  const lvl = player.friends?.[s.keeper]?.level ?? 0;
  return { shop: shopId, name: s.name, keeper: s.keeper, hours: { open: s.hours.open, close: s.hours.short?.[weekdayOf(ctx.clock.day)] ?? s.hours.close, closingSoon: !!open.closingSoon }, open: open.open, ...(open.open ? {} : { why: open.why }),
    line: ctx.line || '', friend: { hearts: lvl, off: 0 }, tab, deals, rows, basket: [], purse: save.purse, bagFree: free(player.bag), price14 };
}

// ------------------------------------------------------------------ quotes (and apply does exactly what a quote said)
const linesOf = op => (op.lines?.length ? op.lines : [{ item: op.item, q: op.q ?? 0, n: op.n ?? 1, id: op.id }]).map(l => ({ item: l.item, q: l.q ?? 0, n: Math.max(0, l.n ?? 1) | 0, id: l.id }));

/** Work an op through on copies of the purse and bag → the quote (never changes anything). */
function work(ctx, op, { bag, purse }) {
  const { data, save, player } = ctx, shopId = op.shop, s = data.shops?.[shopId];
  const items = [];
  let coins = 0;
  const fail = (why, limit) => ({ ok: false, why, coins, items, ...(limit ? { limit } : {}) });
  if (!s) return fail('No such shop');
  const open = isOpen(data, shopId, ctx.clock);
  if (!open.open) return fail(open.why);
  const effects = [], glut = [], buyback = [];
  for (const l of linesOf(op)) {
    if (op.op === 'buy') {
      const row = s.stock.find(r => r.item === l.item);
      if (!row) return fail('Not sold here');
      const why = lockedWhy(ctx, row); if (why) return fail(why);
      if (l.n < 1) return fail('Pick how many');
      const it = itemOf(data, l.item), { price } = buyPrice(ctx, shopId, l.item), cost = price * l.n;
      if (it.effect) { if (l.n !== 1) return fail('Just the one'); effects.push({ ...it.effect, item: l.item }); if (it.effect.bagSlots > bag.length) bag.push(...newBag(data, it.effect.bagSlots - bag.length)); }
      else {
        if (room(bag, data, l.item, 0) < l.n) return fail('Bag is full', { why: 'bag' });
        add(bag, data, l.item, 0, l.n);
      }
      if (purse + coins - cost < 0) return fail('Not enough coins', { why: 'coins' });
      coins -= cost; items.push({ item: l.item, q: 0, n: l.n, each: price });
    } else if (op.op === 'sell') {
      if (!buysIt(data, shopId, l.item)) return fail(sellable(data, l.item) ? "They don't buy that" : "Can't be sold");
      if (l.n < 1) return fail('Pick how many');
      if (count(bag, l.item, l.q) < l.n) return fail(`You have ${count(bag, l.item, l.q)}`, { why: 'have' });
      const extra = glut.filter(g => g.item === l.item).reduce((a, g) => a + g.n, 0);
      const ctx2 = extra ? { ...ctx, prices: { ...ctx.prices, glut: { ...ctx.prices.glut, [l.item]: (ctx.prices.glut[l.item] || 0) + extra } } } : ctx;
      const v = saleValue(ctx2, l.item, l.q, l.n, { buyer: buyerOf(shopId) });
      take(bag, l.item, l.n, l.q);
      coins += v.coins; items.push({ item: l.item, q: l.q, n: -l.n, each: v.unit, coins: v.coins }); glut.push({ item: l.item, n: l.n });
    } else if (op.op === 'buyback') {
      const sold = player.visit?.shop === shopId ? player.visit.sold.find(x => (l.id ? x.id === l.id : x.item === l.item && x.q === (l.q ?? 0))) : null;
      if (!sold) return fail('Nothing to buy back');
      if (room(bag, data, sold.item, sold.q) < sold.n) return fail('Bag is full', { why: 'bag' });
      if (purse + coins - sold.coins < 0) return fail('Not enough coins', { why: 'coins' });
      add(bag, data, sold.item, sold.q, sold.n);
      coins -= sold.coins; items.push({ item: sold.item, q: sold.q, n: sold.n }); glut.push({ item: sold.item, n: -sold.n }); buyback.push(sold.id);
    } else return fail('Unknown deal');
  }
  return { ok: true, coins, items, effects, glut, buyback, after: { purse: purse + coins, bagFree: free(bag) } };
}

const cloneBag = bag => bag.map(s => (s ? { ...s } : null));
export function quote(ctx, op) {
  const w = work(ctx, op, { bag: cloneBag(ctx.player.bag), purse: ctx.save.purse });
  const id = `q-${op.op}-${hashSeed(JSON.stringify(op), ctx.save.purse, ctx.absDay).toString(36)}`;
  const out = { id, op: op.op, coins: w.coins, items: w.items.map(({ item, q, n }) => ({ item, q, n })), ok: w.ok, ...(w.ok ? {} : { why: w.why }), after: w.after || { purse: ctx.save.purse, bagFree: free(ctx.player.bag) } };
  if (op.op !== 'buyback' && !op.lines?.length) out.limit = maxFor(ctx, op);
  return out;
}

/** Do exactly what quote() says, or nothing. Returns the same shape as quote (+ done). */
export function apply(ctx, op) {
  const q = quote(ctx, op);
  if (!q.ok) return { ...q, done: false };
  const { save, player, data } = ctx;
  const before = { purse: save.purse, bag: cloneBag(player.bag), glut: { ...ctx.prices.glut }, sold: (player.visit?.sold || []).map(x => ({ ...x })), bagLen: player.bag.length };
  const bag = cloneBag(player.bag);
  const w = work(ctx, op, { bag, purse: save.purse });
  player.bag.splice(0, player.bag.length, ...bag);
  save.purse += w.coins;
  for (const g of w.glut) { ctx.prices.glut[g.item] = Math.max(0, (ctx.prices.glut[g.item] || 0) + g.n); }
  if (!player.visit || player.visit.shop !== op.shop) player.visit = { shop: op.shop, sold: [], undo: [], n: 0 };
  const v = player.visit;
  if (op.op === 'sell') for (const it of w.items) v.sold.push({ id: `s${++v.n}`, item: it.item, q: it.q, n: -it.n, coins: it.coins });
  if (op.op === 'buyback') v.sold = v.sold.filter(x => !w.buyback.includes(x.id));
  v.undo.push(before);
  book(save, { day: ctx.absDay, player: ctx.playerId, coins: w.coins, op: op.op, shop: op.shop, items: q.items });
  return { ...q, done: true, undo: true, label: dealLabel(data, op.op, q), after: { purse: save.purse, bagFree: free(player.bag) } };
}
/** "Sold 12 Radish for 600" — the 10-second Undo chip's words. */
export function dealLabel(data, op, q) {
  const its = q.items.map(i => `${Math.abs(i.n)} ${NAME(data, i.item)}`).join(', ');
  return op === 'sell' ? `Sold ${its} for ${q.coins}` : op === 'buyback' ? `Bought back ${its} for ${-q.coins}` : `Bought ${its} for ${-q.coins}`;
}

/** Where an item fetches the most today among the counters that buy it (and the bin). */
export function bestBuyer(ctx, id, q) {
  let best = sellable(ctx.data, id) ? { price: unitPrice(ctx, id, q, { buyer: 'bin' }), where: 'bin' } : null;
  for (const [sid, s] of Object.entries(ctx.data.shops || {})) {
    if (sid.startsWith('_') || !buysIt(ctx.data, sid, id)) continue;
    const pr = unitPrice(ctx, id, q, { buyer: buyerOf(sid) });
    if (!best || pr > best.price) best = { price: pr, where: sid };
  }
  return best;
}

/** Put the purse, the bag, the week's glut and the buy-back list back exactly as before the last deal of this visit. */
export function undo(ctx) {
  const { save, player } = ctx, v = player.visit, before = v?.undo?.pop();
  if (!before) return { ok: false, why: 'Nothing to undo' };
  save.purse = before.purse;
  player.bag.splice(0, player.bag.length, ...before.bag);
  for (const k of Object.keys(ctx.prices.glut)) delete ctx.prices.glut[k];
  Object.assign(ctx.prices.glut, before.glut);
  v.sold = before.sold;
  if (save.ledger?.length) save.ledger.pop();
  return { ok: true, after: { purse: save.purse, bagFree: free(player.bag) } };
}

/** The most this op could do, and what stops more: 'coins' · 'bag' · 'stock' · 'have' (sell) · 'one' (an upgrade). */
export function maxFor(ctx, op) {
  const { data, player, save } = ctx, id = op.item;
  if (op.op === 'sell') return { max: count(player.bag, id, op.q ?? 0), why: 'have' };
  const it = itemOf(data, id); if (!it) return { max: 0, why: 'stock' };
  if (it.effect) return { max: 1, why: 'one' };
  const price = buyPrice(ctx, op.shop, id).price;
  const byCoins = price > 0 ? Math.floor(save.purse / price) : Infinity;
  const byBag = room(player.bag, data, id, 0);
  const row = data.shops[op.shop]?.stock.find(r => r.item === id);
  const byStock = row?.perDay ?? Infinity;
  const max = Math.max(0, Math.min(byCoins, byBag, byStock));
  return { max, why: max === byCoins ? 'coins' : max === byBag ? 'bag' : 'stock' };
}

export { cap };
