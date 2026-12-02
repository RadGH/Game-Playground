// B13 — farm animals (PLAN §2.8): buildings ordered and built overnight (upgrades over the old one), animals that need
// room and arrive the next morning, contentment by care (animals.* tuning), products by tier with the Large version,
// grazing, hay and the silo, births, selling; and a coop with two hens through the real world, egg to bag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as An from '../../js/sim/animals.js';
import { createRng } from '../../js/sim/rng.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

const ranch = () => ({ buildings: [], animals: [], ranch: An.newRanch() });
const night = (s, opts = {}, d = data) => An.animalNight(s, d, { day: opts.day ?? 40, weather: 'clear', season: 'summer', rng: createRng(opts.seed ?? 1), ...opts });

test('the nine animals and the buildings they live in; every kind can be housed and bought', () => {
  for (const k of ['chicken', 'duck', 'rabbit', 'cow', 'goat', 'sheep', 'pig', 'horse', 'bees']) {
    assert.ok(data.animals[k], k);
    assert.ok(An.homeKinds(data, k).length >= 1, k);
    const p = data.animals[k].product;
    if (p) { assert.ok(data.items[p.id], p.id); if (p.big) assert.ok(data.items[p.big.id], p.big.id); }
    if (data.animals[k].price) assert.equal(data.items['animal_' + k].effect.animal, k);
  }
  assert.deepEqual(An.homeKinds(data, 'rabbit'), ['big_coop', 'deluxe_coop']);
  assert.deepEqual(An.homeKinds(data, 'cow'), ['barn', 'big_barn', 'deluxe_barn']);
  for (const [id] of Object.entries(data.buildings).filter(([k]) => !k.startsWith('_'))) assert.equal(data.items['build_' + id].effect.building, id);
});

test('buildings: ordered today, built tonight; an upgrade goes up over the old one; reasons a row is greyed', () => {
  const s = ranch();
  assert.equal(An.lockedBuilding(s, data, 'big_coop'), 'Needs the coop first');
  const o = An.orderBuilding(s, data, 'coop', { day: 30 });
  assert.equal(An.lockedBuilding(s, data, 'coop', s.buildOrders), 'Being built tonight');
  An.unorder(s, o); assert.equal(s.buildOrders.length, 0);
  An.orderBuilding(s, data, 'coop', { day: 30 });
  const r = night(s, { day: 30 });
  assert.equal(r.built[0].kind, 'coop'); assert.equal(s.buildings.length, 1);
  assert.equal(An.lockedBuilding(s, data, 'coop'), 'Your farm has one');
  assert.equal(An.lockedAnimal(s, data, 'cow', { absDay: 50 }), 'Needs a barn');
  assert.equal(An.lockedAnimal(s, data, 'chicken', { absDay: 10 }), 'From summer 1');
  for (let i = 0; i < 4; i++) An.orderAnimal(s, data, 'chicken', { day: 31 });
  assert.equal(An.lockedAnimal(s, data, 'chicken', { pending: s.animalOrders, absDay: 31 }), 'No room: the building is full');
  night(s, { day: 31 });
  assert.equal(s.animals.length, 4); assert.ok(s.animals.every(a => a.adult && a.home === 'coop_1'));
  An.orderBuilding(s, data, 'big_coop', { day: 32 }); night(s, { day: 32 });
  assert.equal(s.buildings.length, 1); assert.equal(s.buildings[0].kind, 'big_coop');
  assert.equal(An.lockedAnimal(s, data, 'rabbit', { absDay: 33 }), null, 'room for rabbits now');
  An.orderBuilding(s, data, 'bee_hive', { day: 33 }); night(s, { day: 33 });
  assert.ok(s.animals.some(a => a.kind === 'bees'), 'a hive comes with its colony');
});

const coopWith = (n = 1, extra = {}) => { const s = ranch(); s.buildings.push({ id: 'coop_1', kind: 'coop', built: 0, out: false, raise: false, hopper: 0, water: -1, ...extra }); for (let i = 0; i < n; i++) s.animals.push(An.newAnimal(data, 'chicken', 'coop_1', 0, i)); return s; };

test('contentment: unfed −20, no water −10, petted +10, out on a fair day +8, the drift above 50; tuning moves each', () => {
  const s = coopWith(1); night(s, { day: 5 });
  assert.equal(s.animals[0].content, 20, 'unfed and dry: 50 − 20 − 10');
  const t = coopWith(1, { hopper: 1, water: 5 }); An.care(t, data, t.animals[0].id, 'pet'); night(t, { day: 5 });
  assert.equal(t.animals[0].content, 57, '50 + 10, drifting 3 above 50');
  const u = coopWith(1, { hopper: 1, water: 5 }); An.care(u, data, u.animals[0].id, 'pet'); night(u, { day: 5 }, withTune(data, 'animals.pet', 30));
  assert.equal(u.animals[0].content, 77);
  const g = coopWith(1, { out: true }); night(g, { day: 5, weather: 'clear' });
  assert.equal(g.animals[0].content, 55, 'grazed and drank outside, +8 for the fair day, drift −3');
  const r = coopWith(1, { out: true, hopper: 1, water: 5 }); night(r, { day: 5, weather: 'rain' });
  assert.equal(r.animals[0].content, 45, 'left out in the rain −5');
  const h = coopWith(1, { out: true, hopper: 1, water: 5 }); night(h, { day: 5, weather: 'rain', perks: ['herder'] });
  assert.equal(h.animals[0].content, 50, 'Herder: they went in by themselves');
});

test('products: an egg a day once fed, its tier from contentment, a Large egg at 70+, never piling up; milk needs the ranch kit', () => {
  const s = coopWith(1, { hopper: 2, water: 5 });
  s.animals[0].content = 75;
  night(s, { day: 5 });
  assert.deepEqual(s.animals[0].ready, [{ item: 'egg_large', q: 2, n: 1 }]);
  s.buildings[0].hopper = 1; s.buildings[0].water = 6;
  night(s, { day: 6 });
  assert.equal(s.animals[0].ready.length, 1, 'one waits; no pile');
  const c = An.care(s, data, s.animals[0].id, 'collect', { player: { tools: {} } });
  assert.equal(c.ok, true); assert.equal(c.items[0].item, 'egg_large'); assert.equal(c.xp, 2);
  const b = ranch(); b.buildings.push({ id: 'barn_1', kind: 'barn', hopper: 1, water: 9 }); b.animals.push(An.newAnimal(data, 'cow', 'barn_1', 0, 0));
  night(b, { day: 9 });
  assert.equal(An.care(b, data, b.animals[0].id, 'milk', { player: { tools: {} } }).why, 'Needs the ranch kit');
  assert.equal(An.care(b, data, b.animals[0].id, 'milk', { player: { tools: { ranch_kit: 'basic' } } }).items[0].item, 'milk');
  // a pig digs truffles only when let out on a dry day
  const p = ranch(); p.buildings.push({ id: 'big_barn_1', kind: 'big_barn', out: false, hopper: 2, water: 9 }); p.animals.push(An.newAnimal(data, 'pig', 'big_barn_1', 0, 0));
  night(p, { day: 9 }); assert.equal(p.animals[0].ready.length, 0);
  p.buildings[0].out = true; night(p, { day: 10 }); assert.equal(p.animals[0].ready[0].item, 'truffle');
});

test('hay and the silo; babies grow up; births need "Raise young", two happy adults and room (animals.birthChance)', () => {
  const s = coopWith(0);
  assert.equal(An.addHay(s, data, 10), 0, 'no silo, no hay store');
  s.buildings.push({ id: 'silo_2', kind: 'silo' });
  assert.equal(An.addHay(s, data, 300), 240);
  s.animals.push(An.newAnimal(data, 'chicken', 'coop_1', 0, 0), An.newAnimal(data, 'chicken', 'coop_1', 0, 1));
  assert.deepEqual(An.feedBuilding(s, data, 'coop_1'), { ok: true, n: 2 });
  assert.equal(s.ranch.hay, 238);
  assert.equal(An.feedBuilding(s, data, 'coop_1').why, 'Feed is full');
  for (const a of s.animals) a.content = 80;
  s.buildings[0].raise = true; s.buildings[0].water = 20;
  night(s, { day: 20 }, withTune(data, 'animals.birthChance', 1));
  assert.equal(s.animals.length, 3);
  const baby = s.animals[2];
  assert.equal(baby.adult, false);
  for (let d = 21; d < 21 + 7; d++) { s.buildings[0].hopper = 3; s.buildings[0].water = d; night(s, { day: d, rng: createRng(d) }); }
  assert.equal(baby.adult, true);
  const cow = An.newAnimal(data, 'cow', 'barn_1', 0, 0); cow.content = 70;
  assert.equal(An.sellValue(data, cow), 750 + 200);
  assert.equal(An.hayPrice(withTune(data, 'animals.hayPrice', 77)), 77);
});

test('in the world: order a coop at Hugo\'s, two hens at Ruben\'s, feed, water, pet — an egg next morning in the bag', () => {
  const w = createFarmWorld({ seed: 9, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, me = S.players.p1;
  S.clock = { year: 1, season: 'summer', day: 2, minute: 10 * 60 };   // Tuesday, summer 2
  S.farmLevel.level = 5; S.purse = 10000;
  const yard = () => w.apply('p1', { type: 'ui', op: 'open', shop: 'yard' }).events[0].view.rows;
  assert.equal(yard().find(r => r.item === 'build_coop').ok, true);
  assert.equal(yard().find(r => r.item === 'build_barn').why, 'Farm Level 6');
  assert.equal(w.apply('p1', { type: 'ui', op: 'buy', shop: 'yard', item: 'build_coop', n: 1 }).ok, true);
  assert.equal(yard().find(r => r.item === 'build_coop').why, 'Being built tonight');
  const pens = () => w.apply('p1', { type: 'ui', op: 'open', shop: 'pens' }).events[0].view.rows;
  assert.equal(pens().find(r => r.item === 'animal_chicken').why, 'Needs a coop');
  w.apply('p1', { type: 'ui', op: 'close' }); w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(S.buildings[0].kind, 'coop'); assert.equal(me.tools.ranch_kit, 'basic');
  S.clock = { ...S.clock, minute: 10 * 60 };
  assert.equal(pens().find(r => r.item === 'animal_chicken').ok, true);
  for (let i = 0; i < 2; i++) assert.equal(w.apply('p1', { type: 'ui', op: 'buy', shop: 'pens', item: 'animal_chicken', n: 1 }).ok, true);
  assert.equal(w.apply('p1', { type: 'ui', op: 'buy', shop: 'pens', item: 'hay', n: 4 }).ok, true);
  assert.equal(S.purse, 10000 - 4000 - 800 - 200);
  w.apply('p1', { type: 'ui', op: 'close' }); w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(S.animals.length, 2);
  const bid = S.buildings[0].id;
  assert.equal(w.apply('p1', { type: 'use', thing: 'building:' + bid, verb: 'feed' }).ok, true);
  assert.equal(count(me.bag, 'hay'), 2);
  assert.equal(w.apply('p1', { type: 'use', thing: 'building:' + bid, verb: 'refill' }).ok, true);
  for (const a of S.animals) assert.equal(w.apply('p1', { type: 'use', thing: 'animal:' + a.id, verb: 'pet' }).ok, true);
  assert.equal(w.apply('p1', { type: 'use', thing: 'animal:' + S.animals[0].id, verb: 'pet' }).why, 'Petted today');
  const sum = (w.apply('p1', { type: 'ui', op: 'sleep' }), w.endDay().summaries.p1);
  assert.equal(sum.animals.ready, 2);
  assert.ok(S.animals.every(a => a.content === 57));
  const snap = w.snapshot('p1');
  assert.equal(snap.animals.length, 2); assert.equal(snap.buildings[0].animals, 2);
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: snap }).ok, true);
  assert.equal(validate('down', { type: 'day', summary: sum }).ok, true);
  const got = w.apply('p1', { type: 'use', thing: 'animal:' + S.animals[0].id, verb: 'auto' });
  assert.equal(got.ok, true); assert.equal(count(me.bag, 'egg'), 1);
  assert.ok(S.farmLevel.milestones.first_animal && S.farmLevel.milestones.first_product);
  const purse = S.purse;
  assert.equal(w.apply('p1', { type: 'ui', op: 'sell_animal', id: S.animals[1].id }).ok, true);
  assert.equal(S.purse - purse, 200 + 70);
  assert.equal(S.animals.length, 1);
});
