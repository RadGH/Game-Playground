// B11 — cooking (PLAN §2.11): every recipe's ingredients exist and can be had, matching (specific first, never twice,
// lowest quality first), stove / Cottage kitchen / campfire limits, dish quality, XP, the clock, the perks, eating
// (energy, one buff a day, a warm start's first meal), the buffs' effects, and the TV show teaching its dish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../js/sim/cooking.js';
import { createRng } from '../../js/sim/rng.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { newBag, add, count, hasTag } from '../../js/sim/items.js';
import { maxEnergy } from '../../js/sim/energy.js';
import { data, withTune } from './helpers.mjs';

const player = (stuff, extra = {}) => { const bag = newBag(data); for (const [id, n, q = 0] of stuff) add(bag, data, id, q, n); return { bag, recipes: [], skills: {}, perks: {}, energy: 50, max: 100, ...extra }; };

test('every recipe is a dish item, and every ingredient is something a player can get', () => {
  const rows = C.recipeRows(data);
  assert.ok(rows.length >= 48, `${rows.length} recipes`);
  const ids = Object.keys(data.items).filter(k => !k.startsWith('_'));
  for (const [id, r] of rows) {
    assert.equal(data.items[id]?.kind, 'dish', id);
    assert.equal(data.items[id].base, r.sell, id);
    if (r.buff) assert.ok(data.recipes._buffs[r.buff], `${id} buff ${r.buff}`);
    for (const n of r.needs) {
      const ok = n.item ? !!data.items[n.item] : n.any ? n.any.every(x => data.items[x]) : n.tags ? n.tags.some(t => ids.some(x => hasTag(data, x, t) && data.items[x].kind !== 'dish')) : ids.some(x => hasTag(data, x, n.tag) && data.items[x].kind !== 'seed');
      assert.ok(ok, `${id}: ${JSON.stringify(n)}`);
    }
  }
  for (const s of ['flour', 'sugar', 'oil', 'salt', 'butter', 'yeast', 'rice', 'oats', 'cocoa', 'tea', 'lemon']) assert.ok(data.shops.general.stock.some(x => x.item === s), s);
});

test('matching: specific needs first, an item never counts twice, lowest quality used first', () => {
  const p = player([['spinach', 1, 2], ['spinach', 1, 0], ['carrot', 1]]);
  const m = C.matchNeeds(p.bag, data, data.recipes.garden_salad);
  assert.equal(m.ok, true);
  assert.deepEqual(m.take.map(t => [t.item, t.q]), [['spinach', 0], ['carrot', 0]]);
  const one = player([['spinach', 1]]);
  assert.equal(C.matchNeeds(one.bag, data, data.recipes.garden_salad).ok, false, 'one spinach is not a salad and its vegetable');
  assert.equal(C.matchNeeds(player([['egg', 1], ['milk', 1]]).bag, data, data.recipes.omelette).missing[0].tag, 'vegetable');
});

test('cooking: the stove takes 3, the Cottage kitchen 5, a campfire 2 (campfire dishes only there); quality, XP, the clock', () => {
  const p = player([['flour', 3], ['egg', 2, 2], ['milk', 2, 0], ['rhubarb', 1], ['sugar', 1], ['butter', 1]], { recipes: ['rhubarb_crumble'] });
  assert.equal(C.cook(p, 'rhubarb_crumble', { data, kitchen: 'stove' }).why, 'Needs the Cottage kitchen');
  const r = C.cook(p, 'pancakes', { data, kitchen: 'stove' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dish, { item: 'pancakes', q: 1, n: 1 });
  assert.equal(r.xp, 15); assert.equal(r.minutes, 10); assert.equal(count(p.bag, 'flour'), 2);
  assert.equal(C.cook(p, 'pancakes', { data }).xp, 3);
  assert.equal(C.cook(p, 'rhubarb_crumble', { data, kitchen: 'kitchen' }).ok, true);
  assert.equal(C.cook(player([['trout', 1]], { recipes: ['campfire_trout'] }), 'campfire_trout', { data }).why, 'Cooked over a campfire');
  assert.equal(C.cook(player([['trout', 1]], { recipes: ['campfire_trout'] }), 'campfire_trout', { data, kitchen: 'campfire' }).ok, true);
  assert.equal(C.cook(player([['flour', 1]]), 'carrot_cake', { data }).why, "You don't know that one yet");
  assert.equal(C.cook(player([['egg', 1], ['oil', 1]]), 'fried_egg', { data: withTune(data, 'cook.minutes', 25) }).minutes, 25);
  assert.equal(C.cook(player([['egg', 1], ['oil', 1]]), 'fried_egg', { data, level: 8 }).dish.q, 1, 'Cooking 8: a tier better');
  assert.equal(C.cook(player([['egg', 1], ['oil', 1]]), 'fried_egg', { data, perks: ['quick_cook'], rng: createRng(1) }).minutes, 0);
  let two = 0;
  for (let i = 0; i < 200; i++) if (C.cook(player([['egg', 1], ['oil', 1]]), 'fried_egg', { data, perks: ['double_serving'], rng: createRng(i) }).dish.n === 2) two++;
  assert.ok(two > 20 && two < 65, `double serving ${two} / 200`);
  const view = C.cookView(data, player([['egg', 1], ['oil', 1]]));
  assert.equal(view.rows[0].id, 'fried_egg'); assert.equal(view.rows[0].ok, true);
  assert.ok(view.rows.find(r => r.id === 'pancakes').missing.length);
});

test('eating: energy by quality and Cooking level (Hearty +20 %), one buff a day, a warm start\'s first meal +50 %', () => {
  const p = player([], { skills: { cooking: { level: 1 } } });
  assert.equal(C.eatValue(data, p, 'pancakes', 0).energy, 70);
  assert.equal(C.eatValue(data, p, 'pancakes', 3).energy, Math.round(70 * 1.35));
  assert.equal(C.eatValue(data, { ...p, perks: { cooking: { 3: 'hearty' } } }, 'pancakes', 0).energy, 84);
  C.eat(p, 'hearty_stew', 0, data);
  assert.equal(p.buff.id, 'hard_worker');
  assert.equal(maxEnergy(p, data), 120);
  C.eat(p, 'porridge', 0, data);
  assert.equal(p.buff.id, 'steady', 'a new dish replaces the buff');
  assert.equal(C.buffValue(p, 'toolEnergy', data), -0.1);
  assert.equal(maxEnergy(p, data), 100);
  const w = player([], { warm: { extra: 0 } });
  assert.equal(C.eat(w, 'fried_egg', 0, data).energy, 45);
  assert.equal(C.eat(w, 'fried_egg', 0, data).energy, 30, 'only the first meal');
  assert.equal(C.tvRecipe(data, 1), 'veg_soup'); assert.equal(C.tvRecipe(data, 3), 'porridge');
});

test('in the world: the Wednesday show teaches a dish; cook at the stove; eat it; Steady eases the hoe; Market eye pays more at the bin', () => {
  const w = createFarmWorld({ seed: 4, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, me = S.players.p1;
  S.clock = { ...S.clock, day: 3, minute: 19 * 60 };                // Wednesday evening
  const tv = w.apply('p1', { type: 'ui', op: 'open', id: 'tv', value: 'cooking' }).events[0].view;
  assert.equal(tv.recipe, 'veg_soup');
  assert.ok(me.recipes.includes('veg_soup'));
  w.apply('p1', { type: 'ui', op: 'close' });
  add(me.bag, data, 'radish', 1, 3);
  const open = w.apply('p1', { type: 'use', thing: 'stove', verb: 'cook' }).events[0];
  assert.equal(open.op, 'cook'); assert.equal(open.view.slots, 3);
  assert.equal(open.view.rows.find(r => r.id === 'veg_soup').ok, true);
  const before = S.clock.minute;
  const c = w.apply('p1', { type: 'ui', op: 'cook', recipe: 'veg_soup' });
  assert.equal(c.ok, true, c.why);
  assert.equal(S.clock.minute, before + 10);
  assert.equal(count(me.bag, 'veg_soup'), 1); assert.equal(count(me.bag, 'radish'), 1);
  assert.equal(me.skills.cooking.xp, 15);
  me.energy = 10;
  assert.equal(w.apply('p1', { type: 'ui', op: 'eat', item: 'veg_soup' }).ok, true);
  assert.equal(me.energy, 10 + Math.round(50 * 1.1), 'a Good soup'); assert.equal(me.buff.id, 'warm');
  // Steady (porridge): the hoe costs 10 % less
  me.buff = { id: 'steady', until: 'day' }; me.energy = 100;
  const L = w.farm.layout, t = [L.field[0] + 2, L.field[1] + 2];
  w.moveTo('p1', [w.farm.x0 + t[0] + 0.5, 0, w.farm.z0 + t[1] + 1.5]);
  assert.equal(w.apply('p1', { type: 'use', tile: t, verb: 'till' }).ok, true);
  assert.equal(me.energy, 100 - 2 * 0.9);
  // Market eye: crops +10 % at the bin
  const plain = w.apply('p1', { type: 'use', thing: 'bin', verb: 'open' }).events[0].view.rows.find(r => r.item === 'radish').price;
  me.perks = { farming: { 3: 'market_eye' } };
  const eye = w.apply('p1', { type: 'use', thing: 'bin', verb: 'open' }).events[0].view.rows.find(r => r.item === 'radish').price;
  assert.equal(eye, Math.round(plain * 1.1));
  w.apply('p1', { type: 'ui', op: 'ship', item: 'radish', q: 1, n: 1 });
  const purse = S.purse;
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(S.purse - purse, eye, 'the bin pays what it showed');
});
