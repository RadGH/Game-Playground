// Round-2 follow-ups (helper B, 2026-12-02): what helper C's screens asked the sim for — s.d.friends (hearts, gifts this
// week, mood + reason, learned likes), the co-op ledger rows, `ui cook { recipe, n }` — and fruit picking from the farm's
// fruit trees, the reader of the lightning-struck flag (B14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../js/sim/forest.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { add, count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data } from './helpers.mjs';

const world = (seed = 5) => { const w = createFarmWorld({ seed, data, now: 0 }); w.join('p1', { name: 'Robin Vale' }); return w; };

test('s.d.friends: level, points into the heart, gifts this week, today\'s gift, the last gift, mood + reason, known likes', () => {
  const w = world();
  const S = w.save, me = S.players.p1;
  S.clock = { ...S.clock, minute: 11 * 60 };
  assert.deepEqual(w.snapshot('p1').friends, {}, 'nobody met yet');
  // a gift through the sim's own gift rule (talk.js / gifts.js), wherever they are standing now
  const person = Object.keys(data.people).find(k => !k.startsWith('_') && !data.people[k].arrives && data.people[k].gifts?.loved?.some(x => data.items[x]));
  const loved = data.people[person].gifts.loved.find(x => data.items[x]);
  add(me.bag, data, loved, 0, 2);
  const here = (w.dev?.({ op: 'people' })?.people || []).find(x => x.id === person);
  if (here) w.moveTo('p1', [here.meet?.[0] ?? here.pos[0], 0, here.meet?.[1] ?? here.pos[2]]);
  const g = w.apply('p1', { type: 'ui', op: 'gift', person, item: loved });
  assert.equal(g.ok, true, g.why);
  const f = w.snapshot('p1').friends[person];
  assert.ok(f, 'a record once given a gift');
  assert.ok(f.pts > 0 && f.level >= 0 && f.need > 0 && f.into >= 0);
  assert.equal(f.week, 1); assert.equal(f.giftToday, true);
  assert.equal(f.lastGift.item, loved); assert.equal(f.lastGift.tier, 'loved'); assert.deepEqual(f.lastGift.date, { season: S.clock.season, day: S.clock.day });
  assert.deepEqual(f.known.loved, [loved]);
  assert.ok(['cheerful', 'content', 'fine', 'low', 'cross'].includes(f.mood));
  assert.ok(Array.isArray(f.told));
  assert.equal(w.apply('p1', { type: 'ui', op: 'gift', person, item: loved }).why, 'One gift a day');
  // the hearts the sim scores are the hearts the snapshot shows (rule 64)
  assert.equal(f.level, me.friends[person].level);
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: w.snapshot('p1') }).ok, true);
});

test('co-op ledger rows: who earned and spent what this season; empty in solo', () => {
  const w = world(6);
  const S = w.save;
  assert.deepEqual(w.snapshot('p1').ledger, []);
  w.join('p2', { name: 'Sam Reed' });
  S.clock = { ...S.clock, minute: 10 * 60 };
  add(S.players.p1.bag, data, 'radish', 0, 10);
  assert.equal(w.apply('p1', { type: 'ui', op: 'ship', item: 'radish', q: 0, n: 10 }).ok, true);
  const purse = S.purse;
  const shop = Object.keys(data.shops).find(k => data.shops[k].sells?.includes?.('radish_seed') || JSON.stringify(data.shops[k]).includes('radish_seed'));
  const b = w.apply('p2', { type: 'ui', op: 'buy', shop, item: 'radish_seed', n: 2 });
  assert.equal(b.ok, true, b.why);
  const spent = purse - S.purse;
  w.apply('p1', { type: 'ui', op: 'close' }); w.apply('p2', { type: 'ui', op: 'close' });
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.apply('p2', { type: 'ui', op: 'sleep' });
  w.endDay();
  const rows = w.snapshot('p1').ledger;
  assert.deepEqual(rows.map(r => r.who), ['p1', 'p2']);
  assert.equal(rows[0].name, 'Robin Vale');
  assert.ok(rows[0].earned > 0, 'the bin paid p1 for the radishes'); assert.equal(rows[0].spent, 0);
  assert.equal(rows[1].spent, spent); assert.equal(rows[1].earned, 0);
  assert.deepEqual(w.snapshot('p2').ledger, rows, 'both players see the same rows');
});

test('ui cook { recipe, n } cooks n in one message (validated 1–20)', () => {
  assert.equal(validate('up', { type: 'ui', op: 'cook', recipe: 'garden_salad', n: 3 }).ok, true);
  assert.equal(validate('up', { type: 'ui', op: 'cook', recipe: 'garden_salad', n: 21 }).ok, false);
  assert.equal(validate('up', { type: 'ui', op: 'cook', recipe: 'garden_salad', n: 0 }).ok, false);
  const w = world(7), me = w.save.players.p1;
  const [rid, row] = Object.entries(data.recipes).find(([k, r]) => !k.startsWith('_') && r.slots?.every?.(s => s.item && data.items[s.item])) || [];
  if (!rid) return;   // every recipe uses tags: covered by cooking.test
  me.recipes.push(rid);
  for (const s of row.slots) add(me.bag, data, s.item, 0, (s.n || 1) * 5);
  w.apply('p1', { type: 'use', thing: 'stove', verb: 'auto' });
  const before = count(me.bag, rid);
  const r = w.apply('p1', { type: 'ui', op: 'cook', recipe: rid, n: 3 });
  assert.equal(r.ok, true, r.why);
  assert.ok(count(me.bag, rid) - before >= 3);
});

test('fruit trees: one a day in season up to 3, pick them all, nothing out of season, a struck tree bears nothing that season', () => {
  const o = data.world.map.farm.origin, apple = data['farm-dressing'].trees.find(t => t.id === 'apple');
  const at = [o[0] + apple.at[0], o[1] + apple.at[1]], key = F.treeKey(...at);
  const tree = { key, species: 'apple', stage: 'mature', at };
  const ctx = (season, day, year = 1) => ({ data, season, day, year, absDay: (year - 1) * 112 + ['spring', 'summer', 'autumn', 'winter'].indexOf(season) * 28 + day - 1 });
  const f = F.newForest();
  assert.equal(F.fruitOn(f, { ...tree, species: 'oak' }, ctx('autumn', 1)), null, 'an oak is not a fruit tree');
  assert.equal(F.fruitOn(f, tree, ctx('summer', 9)).n, 0);
  assert.equal(F.fruitOn(f, tree, ctx('summer', 9)).why, 'Fruits in autumn');
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 1)).n, 1);
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 2)).n, 2);
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 9)).n, 3, 'up to fruitCap waiting');
  assert.deepEqual(F.pickFruit(f, tree, ctx('autumn', 9)).items, [{ item: 'apple', q: 0, n: 3 }]);
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 9)).why, 'Picked today: more tomorrow');
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 10)).n, 1);
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 9, 3)).q, 2, 'a tier a year');
  // lightning (B14) takes this season's fruit; next year's autumn is whole again
  const hit = F.lightningStrike(f, { at, trees: [tree], rods: [], on: true, season: 'autumn', year: 1, data });
  assert.equal(hit.kind, 'fruit_tree');
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 20)).n, 0);
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 20)).why, 'Lightning took its fruit this season');
  assert.equal(F.fruitOn(f, tree, ctx('autumn', 3, 2)).n, 3);

  // through the real world: the farm's apple tree, picked with the context button, the struck flag read by the sim
  const w = world(8), S = w.save, me = S.players.p1;
  S.clock = { year: 1, season: 'autumn', day: 4, minute: 9 * 60 };
  w.moveTo('p1', [at[0] + 10, 0, at[1]]);
  assert.equal(w.apply('p1', { type: 'use', thing: 'tree:' + key, verb: 'harvest' }).why, 'Too far away');
  w.moveTo('p1', [at[0] + 1.5, 0, at[1]]);
  const snap = w.snapshot('p1');
  assert.deepEqual(snap.forest.fruit.find(x => x.key === key), { key, at, item: 'apple', n: 3, q: 0 });
  const got = w.apply('p1', { type: 'use', thing: 'tree:' + key, verb: 'auto' });
  assert.equal(got.ok, true, got.why);
  assert.equal(count(me.bag, 'apple'), 3);
  assert.equal(S.forest.felled[key], undefined, 'auto on a fruiting tree picks, never chops');
  assert.equal(w.snapshot('p1').forest.fruit.find(x => x.key === key), undefined);
  S.clock = { ...S.clock, day: 5 };
  S.forest.struck[key] = { season: 'autumn', year: 1, fruit: true };
  assert.equal(w.apply('p1', { type: 'use', thing: 'tree:' + key, verb: 'harvest' }).why, 'Lightning took its fruit this season');
  assert.equal(validate('down', { type: 's', t: 0, ack: 0, d: w.snapshot('p1') }).ok, true);
});
