// B4 — items, prices and the shop (PLAN §2.12): quote() == apply() for every op; undo restores coins and items exactly;
// Max names its limit; daily prices stay in their band; the bin stays steady; every shop has its row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { view, quote, apply, undo, maxFor, isOpen, dealsToday, seedFacts, buyPrice } from '../../js/sim/shop.js';
import { newPrices, unitPrice, saleValue, stepPrices, shipBin, qualityMul, buyerMul, glutMul, recordSale } from '../../js/sim/economy.js';
import { newBag, add, count, free, take, room } from '../../js/sim/items.js';
import { createRng } from '../../js/sim/rng.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

const mkCtx = (over = {}) => {
  const save = { seed: 7, purse: 1240, ledger: [], farmLevel: { level: 2 }, projects: {}, buildings: [], prices: newPrices() };
  const player = { bag: newBag(data), friends: {} };
  add(player.bag, data, 'radish', 1, 30); add(player.bag, data, 'radish', 2, 5); add(player.bag, data, 'dandelion', 0, 3);
  const ctx = { save, data, prices: save.prices, player, playerId: 'p1', clock: { year: 1, season: 'spring', day: 5, minute: 600 }, absDay: 4, ...over };
  return ctx;
};
const snap = ctx => JSON.stringify({ purse: ctx.save.purse, bag: ctx.player.bag, glut: ctx.prices.glut, sold: ctx.player.visit?.sold || [] });
const strip = q => { const { id, limit, done, undo, label, ...rest } = q; return rest; };

test('every shop in the PLAN table has a row with hours, a keeper and a lot; stock items exist', () => {
  const ids = ['general', 'feed_seed', 'pens', 'pikes', 'yard', 'nursery', 'tackle', 'tailor', 'kettle', 'bakery', 'inn', 'sawmill', 'market', 'creamery', 'halt'];
  for (const id of ids) {
    const s = data.shops[id]; assert.ok(s, id);
    assert.ok(s.name && s.keeper && s.lot && s.hours.days.length && s.hours.open < s.hours.close, id);
    for (const r of s.stock) assert.ok(data.items[r.item], `${id}: ${r.item}`);
  }
  assert.ok(data.shops.feed_seed.stock.length >= 25 && data.shops.general.stock.length >= 15);
  for (const st of ['flour', 'sugar', 'oil', 'salt', 'butter', 'yeast', 'rice', 'oats', 'cocoa', 'tea']) assert.ok(data.shops.general.stock.some(r => r.item === st), st);
});

test('hours: open, closed day, opens at, Wednesday half day, closing soon', () => {
  const c = (day, minute) => ({ year: 1, season: 'spring', day, minute });
  assert.equal(isOpen(data, 'feed_seed', c(1, 600)).open, true);
  assert.equal(isOpen(data, 'feed_seed', c(7, 600)).why, 'Closed today');                 // Sunday
  assert.equal(isOpen(data, 'feed_seed', c(1, 400)).why, 'Opens at 07:00');
  assert.equal(isOpen(data, 'general', c(3, 13 * 60 + 5)).why, 'Closed at 13:00');         // Wednesday half day
  assert.equal(isOpen(data, 'general', c(2, 17 * 60 + 40)).closingSoon, true);
});

test('quote() == apply() for buy, sell, multi-line and buy back; apply refuses exactly what quote refuses', () => {
  const ops = [
    { op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: 20 },
    { op: 'buy', shop: 'feed_seed', item: 'lettuce_seed', n: 3 },
    { op: 'buy', shop: 'general', item: 'flour', n: 2 },
    { op: 'sell', shop: 'feed_seed', item: 'radish', q: 1, n: 12 },
    { op: 'sell', shop: 'general', item: 'dandelion', q: 0, n: 3 },
    { op: 'buy', shop: 'feed_seed', lines: [{ item: 'radish_seed', n: 5 }, { item: 'spinach_seed', n: 5 }] },
    { op: 'sell', shop: 'feed_seed', lines: [{ item: 'radish', q: 1, n: 10 }, { item: 'radish', q: 2, n: 5 }] },
    { op: 'buy', shop: 'feed_seed', item: 'tomato_seed', n: 1 },                             // summer: refused
    { op: 'buy', shop: 'feed_seed', item: 'cauliflower_seed', n: 1 },                       // Farm Level 3: refused
    { op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: 500 },                          // coins
    { op: 'sell', shop: 'feed_seed', item: 'dandelion', q: 0, n: 1 },                       // the Feed & Seed buys crops only
    { op: 'buy', shop: 'general', item: 'backpack', n: 1 },
  ];
  for (const op of ops) {
    const ctx = mkCtx(); ctx.save.purse = op.item === 'backpack' ? 5000 : ctx.save.purse;
    const q = quote(ctx, op), before = snap(ctx);
    assert.equal(snap(ctx), before, 'quote changes nothing');
    const r = apply(ctx, op);
    assert.deepEqual(strip(r), strip(q), JSON.stringify(op));
    if (q.ok) {
      assert.equal(ctx.save.purse, q.after.purse); assert.equal(free(ctx.player.bag), q.after.bagFree);
      for (const it of q.items) if (it.item !== 'backpack') assert.ok(count(ctx.player.bag, it.item) >= Math.max(0, it.n));
    } else { assert.equal(snap(ctx), before, 'a refused deal changes nothing'); assert.ok(q.why, 'refusals say why'); }
    assert.equal(validate('down', { type: 'ui', op: 'quote', id: q.id, quote: q }).ok, true);
  }
  const ctx = mkCtx();
  assert.equal(quote(ctx, ops[7]).why, 'From summer');
  assert.equal(quote(ctx, ops[8]).why, 'Farm Level 3');
  assert.equal(quote(ctx, ops[9]).why, 'Not enough coins');
  assert.equal(quote(ctx, ops[10]).why, "They don't buy that");
  const bp = mkCtx(); bp.save.purse = 5000; apply(bp, ops[11]); assert.equal(bp.player.bag.length, 36);
  assert.equal(quote(bp, ops[11]).why, 'You have one');
});

test('undo restores coins, bag, the week\'s glut and the buy-back list exactly; buy back returns what was paid', () => {
  const ctx = mkCtx(), s0 = snap(ctx);
  apply(ctx, { op: 'sell', shop: 'feed_seed', item: 'radish', q: 1, n: 12 });
  const s1 = snap(ctx);
  apply(ctx, { op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: 20 });
  assert.equal(undo(ctx).ok, true); assert.equal(snap(ctx), s1);
  assert.equal(undo(ctx).ok, true); assert.equal(snap(ctx), s0);
  assert.equal(undo(ctx).why, 'Nothing to undo');
  // buy back: exactly the coins received, the items back, the glut back
  const b = mkCtx(), purse0 = b.save.purse, bag0 = JSON.stringify(b.player.bag);
  const sold = apply(b, { op: 'sell', shop: 'feed_seed', item: 'radish', q: 2, n: 5 });
  const line = view(b, 'feed_seed', 'buyback').rows[0];
  assert.equal(line.allCoins, sold.coins); assert.match(sold.label, /^Sold 5 Radish for \d+$/); assert.equal(sold.undo, true);
  const back = apply(b, { op: 'buyback', shop: 'feed_seed', id: line.id });
  assert.equal(back.ok, true); assert.equal(b.save.purse, purse0); assert.equal(JSON.stringify(b.player.bag), bag0);
  assert.deepEqual(view(b, 'feed_seed', 'buyback').rows, []);
  assert.equal(b.prices.glut.radish || 0, 0);
});

test('Max names its limit: coins, bag, what you hold, one upgrade', () => {
  const ctx = mkCtx();
  assert.deepEqual(maxFor(ctx, { op: 'buy', shop: 'feed_seed', item: 'radish_seed' }), { max: Math.floor(1240 / buyPrice(ctx, 'feed_seed', 'radish_seed').price), why: 'coins' });
  ctx.save.purse = 1e6;
  const m = maxFor(ctx, { op: 'buy', shop: 'feed_seed', item: 'radish_seed' }); assert.equal(m.why, 'bag'); assert.equal(m.max, room(ctx.player.bag, data, 'radish_seed', 0));
  assert.deepEqual(maxFor(ctx, { op: 'sell', shop: 'feed_seed', item: 'radish', q: 1 }), { max: 30, why: 'have' });
  assert.deepEqual(maxFor(ctx, { op: 'buy', shop: 'general', item: 'backpack' }), { max: 1, why: 'one' });
  // buying Max really fits: the quote for max is ok, max + 1 is refused with the named reason
  const q = quote(ctx, { op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: m.max }); assert.equal(q.ok, true);
  assert.equal(quote(ctx, { op: 'buy', shop: 'feed_seed', item: 'radish_seed', n: m.max + 1 }).why, 'Bag is full');
});

test('the shop view: rows from the rules, greyed rows carry a reason, seed facts, deals; it speaks the protocol', () => {
  const ctx = mkCtx(), v = view(ctx, 'feed_seed', 'buy');
  assert.equal(validate('down', { type: 'ui', op: 'shop', id: 'feed_seed', view: v }).ok, true);
  for (const r of v.rows) { assert.equal(typeof r.price, 'number'); if (!r.ok) assert.ok(r.why, r.item); assert.equal(r.price, buyPrice(ctx, 'feed_seed', r.item).price); }
  const radish = v.rows.find(r => r.item === 'radish_seed');
  assert.equal(radish.facts.days, 4); assert.equal(radish.facts.ripensInTime, true); assert.deepEqual(radish.facts.ripensOn, { season: 'spring', day: 9 });
  assert.deepEqual(radish.facts.sell, [40, 50, 60, 80]);
  assert.equal(v.rows.find(r => r.item === 'tomato_seed').why, 'From summer');
  const late = mkCtx({ clock: { year: 1, season: 'spring', day: 26, minute: 600 }, absDay: 25 });
  assert.equal(seedFacts(late, 'cauliflower_seed').ripensInTime, false);                  // 12 days from spring 26
  assert.equal(seedFacts(late, 'carrot_seed').ripensInTime, false);                       // spring + autumn, not summer
  assert.equal(seedFacts(mkCtx({ clock: { year: 1, season: 'spring', day: 24, minute: 600 }, absDay: 23 }), 'radish_seed').ripensInTime, true);
  assert.equal(seedFacts(mkCtx({ clock: { year: 1, season: 'spring', day: 25, minute: 600 }, absDay: 24 }), 'radish_seed').ripensInTime, false);
  const d = dealsToday(ctx, 'feed_seed'); assert.ok(d.length >= 1 && d.length <= 3);
  for (const x of d) { assert.ok(x.off >= 0.15 && x.off <= 0.3); const r = v.rows.find(y => y.item === x.item); assert.ok(r.was > r.price); }
  assert.deepEqual(dealsToday(ctx, 'feed_seed'), dealsToday(mkCtx(), 'feed_seed'));    // seeded per day
  const sell = view(ctx, 'feed_seed', 'sell');
  assert.equal(sell.rows.find(r => r.item === 'radish' && r.q === 1).price, unitPrice(ctx, 'radish', 1, { buyer: 'shop:feed_seed' }));
  assert.match(sell.rows.find(r => r.item === 'dandelion').why, /don't buy/);
  const closed = view(mkCtx({ clock: { year: 1, season: 'spring', day: 7, minute: 600 } }), 'feed_seed', 'buy');
  assert.ok(closed.rows.every(r => !r.ok && r.why === 'Closed today'));
});

test('prices: one function, quality × index × buyer × glut; the bin stays steady; daily index stays in its band', () => {
  const ctx = mkCtx();
  assert.equal(unitPrice(ctx, 'radish', 0), 40); assert.equal(unitPrice(ctx, 'radish', 3), 80);
  assert.equal(unitPrice(ctx, 'radish', 0, { buyer: 'stall' }), 52);
  assert.equal(unitPrice({ ...ctx, data: withTune(data, 'econ.stallMul', 2) }, 'radish', 0, { buyer: 'stall' }), 80);
  assert.equal(unitPrice({ ...ctx, data: withTune(data, 'quality.mul.prize', 3) }, 'radish', 3), 120);
  assert.equal(unitPrice({ ...ctx, data: withTune(data, 'quality.mul.good', 1.5) }, 'radish', 1), 60);
  assert.equal(unitPrice({ ...ctx, data: withTune(data, 'quality.mul.fine', 2) }, 'radish', 2), 80);
  for (const [k, b] of [['econ.hallMul', 'hall'], ['econ.contractMul', 'contract'], ['econ.depotMul', 'depot']]) assert.equal(buyerMul(b, withTune(data, k, 2.5)), 2.5, k);
  assert.equal(buyerMul('order', withTune(withTune(data, 'econ.orderMulMin', 2), 'econ.orderMulMax', 3), { orderRoll: 0.5 }), 2.5);
  assert.equal(buyerMul('shop:tackle', data), 1.1);
  // glut: econ.glutPer10 per 10 sold this week (1 % here; 3 % in the game since round 2), floor 70 %, never for the depot; Monday resets
  recordSale(ctx.prices, 'radish', 100);
  assert.equal(unitPrice({ ...ctx, data: withTune(data, 'econ.glutPer10', 0.01) }, 'radish', 0), 36);
  assert.equal(glutMul(ctx.prices, data, 'radish'), 0.7); assert.equal(unitPrice(ctx, 'radish', 0, { buyer: 'depot' }), 46);
  recordSale(ctx.prices, 'radish', 900); assert.equal(glutMul(ctx.prices, data, 'radish'), 0.7);
  assert.equal(glutMul(ctx.prices, withTune(data, 'econ.glutFloor', 0.5), 'radish'), 0.5);
  assert.equal(glutMul({ glut: { radish: 50 } }, withTune(data, 'econ.glutPer10', 0.05), 'radish'), 0.75);
  stepPrices(ctx.prices, data, { rng: createRng(1), season: 'spring', newWeek: true }); assert.deepEqual(ctx.prices.glut, {});
  // a whole year of nights: every index in [0.75, 1.40], the average near 1 (the bin stays steady)
  const p = newPrices(), r = createRng(9), seen = [];
  for (let d = 0; d < 112; d++) { stepPrices(p, data, { rng: r, season: ['spring', 'summer', 'autumn', 'winter'][Math.floor(d / 28)], newWeek: d % 7 === 6, day: d }); seen.push(p.index.radish, p.index.pumpkin); }
  assert.ok(seen.every(x => x >= 0.75 && x <= 1.4));
  const avg = seen.reduce((a, b) => a + b) / seen.length; assert.ok(Math.abs(avg - 1) < 0.06, `average index ${avg}`);
  assert.ok(Math.max(...seen) - Math.min(...seen) > 0.05, 'prices do move');
  assert.equal(p.history.radish.length, 14);
  // squash is wanted in winter (+0.10)
  const w = newPrices(), rw = createRng(2); for (let d = 0; d < 28; d++) stepPrices(w, data, { rng: rw, season: 'winter' });
  assert.ok(w.index.squash > 1.03, `winter squash ${w.index.squash}`);
  // rule 32: the index knobs are read
  const q = newPrices(); stepPrices(q, withTune(withTune(data, 'econ.indexNoise', 0), 'econ.indexPull', 1), { rng: createRng(1), season: 'winter', items: ['squash'] }); assert.equal(q.index.squash, 1.1);
  const lo = newPrices(); lo.index.radish = 0.5; stepPrices(lo, withTune(data, 'econ.indexMin', 0.9), { rng: createRng(1), season: 'spring', items: ['radish'] }); assert.ok(lo.index.radish >= 0.9);
  const hi = newPrices(); hi.index.radish = 2; stepPrices(hi, withTune(data, 'econ.indexMax', 1.05), { rng: createRng(1), season: 'spring', items: ['radish'] }); assert.ok(hi.index.radish <= 1.05);
});

test('the shipping bin pays the same as the shop says the bin pays', () => {
  const ctx = mkCtx();
  const quoted = saleValue(ctx, 'radish', 1, 24, { buyer: 'bin' }).coins + saleValue({ ...ctx, prices: { ...ctx.prices, glut: { radish: 24 } } }, 'radish', 2, 6, { buyer: 'bin' }).coins;
  const r = shipBin(ctx, [{ item: 'radish', q: 1, n: 24 }, { item: 'radish', q: 2, n: 6 }]);
  assert.equal(r.total, quoted); assert.equal(r.lines.length, 2);
  assert.equal(r.lines[0].coins, saleValue(mkCtx(), 'radish', 1, 24, { buyer: 'bin' }).coins); assert.ok(r.lines[0].coins < 24 * 50 && r.lines[0].coins > 24 * 48); assert.equal(ctx.prices.glut.radish, 30);
  assert.equal(qualityMul(2, data), 1.5);
});
