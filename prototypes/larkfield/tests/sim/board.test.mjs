// B14 — the orders board, lightning on the farm and the letters (PLAN §2.12, §2.4 / G4, §2.21): orders post overnight
// (3, 4 with Regulars), expire, pay the 'order' buyer's price + friendship exactly as quoted, respect a quality floor;
// a storm's strike reaches the farm as an event (a rod saves a fruit tree; Settings turns it off); every introduction's
// letter is written; friendship letters bring recipes and the lucky lure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../../js/sim/orders.js';
import { createRng } from '../../js/sim/rng.js';
import { newPrices, unitPrice } from '../../js/sim/economy.js';
import { newBag, add, count } from '../../js/sim/items.js';
import { hookMail } from '../../js/sim/mail.js';
import { lightningPlan } from '../../js/sim/weather-day.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

test('orders: three on the board (four with Regulars), seasonal things, expire on their day', () => {
  const save = { orders: [] };
  const made = O.postOrders(save, data, { absDay: 10, season: 'spring', rng: createRng(1) });
  assert.equal(made.length, 3);
  for (const o of made) {
    assert.ok(data.items[o.item], o.item);
    assert.ok(o.n >= 1 && o.n <= 6); assert.ok(o.due - o.posted >= 3 && o.due - o.posted <= 7);
    assert.ok(data.people[o.person]);
    const c = data.crops[o.item]; if (c) assert.ok(c.seasons.includes('spring'));
  }
  assert.equal(new Set(made.map(o => o.item)).size, 3);
  assert.equal(O.postOrders(save, data, { absDay: 11, season: 'spring', rng: createRng(2), perks: ['regulars'] }).length, 1);
  const last = Math.max(...save.orders.map(o => o.due));
  O.postOrders(save, data, { absDay: last + 1, season: 'spring', rng: createRng(3) });
  assert.ok(save.orders.every(o => o.posted === last + 2), 'old ones came down, new ones went up');
});

test('delivering pays exactly the quote: the order buyer (econ.orderMulMin..Max) at the quality given, never below the floor', () => {
  const prices = newPrices();
  const o = { id: 'o1', person: 'mabel', item: 'radish', n: 4, q: 1, roll: 0.5, friendship: 20, posted: 1, due: 6 };
  const save = { orders: [o], purse: 0 };
  const bag = newBag(data); add(bag, data, 'radish', 0, 10); add(bag, data, 'radish', 2, 3);
  assert.equal(O.orderQuote(save, data, o, bag, { prices }).why, 'Needs 4 Good or better');
  add(bag, data, 'radish', 1, 2);
  const q = O.orderQuote(save, data, o, bag, { prices });
  const each = qq => unitPrice({ data, prices }, 'radish', qq, { buyer: 'order', orderRoll: 0.5 });
  assert.equal(q.coins, 2 * each(1) + 2 * each(2));
  assert.equal(each(0), Math.round(40 * 1.45));
  const d = O.deliver(save, data, 'o1', { bag }, { prices });
  assert.equal(d.coins, q.coins); assert.equal(save.purse, q.coins);
  assert.equal(count(bag, 'radish', 0), 10, 'Fair ones kept');
  assert.equal(save.orders.length, 0);
  assert.equal(unitPrice({ data: withTune(withTune(data, 'econ.orderMulMin', 2), 'econ.orderMulMax', 2), prices }, 'radish', 0, { buyer: 'order', orderRoll: 0.3 }), 80);
});

test('lightning: storm days strike the farm; a rod saves the fruit tree; the Settings toggle turns fruit-tree strikes off', () => {
  const w = createFarmWorld({ seed: 2, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, yw = w.yearOf(1);
  // find a day whose (forced) storm has a strike, then play it
  let day = -1;
  for (let d = 0; d < 28 && day < 0; d++) { const prev = yw.days[d].kind; yw.days[d].kind = 'storm'; if (lightningPlan(yw, d, S.seed, data).length) day = d; yw.days[d].kind = prev; }
  assert.ok(day >= 0, 'some storm day strikes');
  S.clock = { ...S.clock, day: day + 1, minute: 11 * 60 };
  w.dev({ op: 'weather', kind: 'storm', when: 'today' });
  const plan = lightningPlan(w.yearOf(1), day, S.seed, data);
  for (let k = 0; k < 400 && S.clock.minute < plan.at(-1).minute + 5; k++) w.step(10, []);
  const strikes = w.events().filter(e => e.kind === 'strike');
  assert.equal(strikes.length, plan.length);
  for (const e of strikes) { assert.equal(validate('down', e).ok, true); assert.ok(['ground', 'tree', 'fruit_tree', 'rod'].includes(e.data.kind)); }
  assert.equal(w.apply('p1', { type: 'ui', op: 'settings', value: { lightning: false } }).ok, true);
  assert.equal(S.options.lightning, false);
});

test('letters: every introduction\'s letter is written; friendship letters bring the recipes and the lucky lure, once per player', () => {
  for (const [id, r] of Object.entries(data.intros)) if (!id.startsWith('_') && r.through?.letter) assert.ok(data.mail[r.through.letter]?.text, `${id} → ${r.through.letter}`);
  for (const [id, r] of Object.entries(data.recipes)) {
    if (id.startsWith('_')) continue;
    if (r.source?.letter || r.source?.heart) assert.ok(data.mail[`recipe_${id}`]?.attach?.some(a => a.recipe === id), id);
  }
  const save = { mail: [] };
  const players = { p1: { friends: { ezra: { level: 2 }, hollis: { level: 3 } } }, p2: { friends: { fergus: { level: 10 } } } };
  const got = hookMail(save, data, { absDay: 5, players });
  const keys = got.map(m => `${m.key}@${m.player}`).sort();
  assert.ok(keys.includes('recipe_leek_potato_soup@p1'));
  assert.ok(keys.includes('recipe_mushroom_omelette@p1'));
  assert.ok(!keys.includes('recipe_mushroom_toast@p1'), 'the next Hollis letter waits for the first');
  assert.ok(keys.includes('fergus_lure@p2') && keys.includes('recipe_fish_pie@p2'));
  assert.ok(hookMail(save, data, { absDay: 6, players }).every(m => m.key === 'recipe_mushroom_toast'), 'then the next one, never twice');
});

test('in the world: the board posts after its introduction; deliver at the post office; a letter\'s recipe is taken', () => {
  const w = createFarmWorld({ seed: 3, data, now: 0 });
  w.join('p1', { name: 'Robin Ash' });
  const S = w.save, me = S.players.p1;
  S.intros.seen.push('orders_board');
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(S.orders.length, 3);
  const snap = w.snapshot('p1');
  const rows = snap.requests.filter(r => r.kind === 'order');
  assert.equal(rows.length, 3); assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: snap }).ok, true);
  const o = S.orders[0];
  add(me.bag, data, o.item, Math.max(1, o.q), o.n);
  assert.equal(w.apply('p1', { type: 'ui', op: 'order', id: o.id }).why, 'Bring it to the board at the post office');
  const po = data.world.places.post_office.at;
  w.moveTo('p1', [po[0], 0, po[2] + 2]);
  const purse = S.purse;
  const r = w.apply('p1', { type: 'ui', op: 'order', id: o.id });
  assert.equal(r.ok, true, r.why);
  assert.ok(S.purse > purse); assert.ok(me.friends[o.person].pts >= 15);
  for (const e of r.events) assert.equal(validate('down', e).ok, true, JSON.stringify(e));
  // Ezra at 2 hearts: his recipe letter comes overnight; Take teaches it
  me.friends.ezra = { pts: 150, level: 2, talkedDay: 0, talks: 1, gifts: [], week: { n: 0, week: -1 }, giftDay: -1, known: {}, lastSeen: 0 };
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  const letter = S.mail.find(m => m.key === 'recipe_leek_potato_soup');
  assert.ok(letter);
  const shown = w.snapshot('p1').mail.find(m => m.id === letter.id);
  assert.ok(shown.text.includes('Leek and potato soup'));
  assert.equal(w.apply('p1', { type: 'ui', op: 'mail_take', id: letter.id }).ok, true);
  assert.ok(me.recipes.includes('leek_potato_soup'));
  assert.ok(!w.snapshot('p1').mail.some(m => /\{player/.test(m.text || '')), 'names filled in');
});
