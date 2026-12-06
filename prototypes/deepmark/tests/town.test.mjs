// Deepmark round D2 — Millbridge, its trade and the way down and back. Pure (node):
//   node --test prototypes/deepmark/tests/town.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { planTown, townPrint, lineDist } from '../js/rules/town.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { stockFor, priceToBuy, priceToSell, buy, sell, draughtPrice, buyDraught, heal, gambleKinds, gamblePrice, gambleOdds, gamble, questRewards, fitsHero, wantsBase } from '../js/rules/shop.js';
import { ensureTrip, acceptQuest, afterDescent, claimQuest, questState } from '../js/rules/journey.js';
import { buyPrice, sellPrice } from '../../oathwild/js/game/gear.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { itemSlot, slotOpen } from '../js/rules/slots.js';
import { boxesOverlap } from '../../../housekit/js/layout.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const TOWN = J('../data/town.json'), STYLES = J('../../../housekit/data/styles.json');
const { rules, D } = await bootDeepmark({ seed: 7 });
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const hero = (cls = 'warrior', level = 1, name = 'Tester') => {
  const c = createHero(rules, D, { cls, name }, makeRng(3));
  c.dm.worldSeed = 7;
  if (level > 1) gainXp(rules, D, c, rules.data.levels.xpToReach[level - 1] - (c.xp || 0));
  ensureTrip(c, TOWN);
  return c;
};
const walkOf = P => createTownWalk({ bounds: P.walkBounds, boxes: P.layout.boxes, circles: P.biome.colliders, groundAt: P.groundAt, water: P.wet, decks: P.layout.bridges });

test('the town: same world seed → the same Millbridge, another seed → another', () => {
  const a = planTown(TOWN, 7, STYLES), b = planTown(TOWN, 7, STYLES), c = planTown(TOWN, 8, STYLES);
  assert.equal(townPrint(a), townPrint(b));
  assert.notEqual(townPrint(a), townPrint(c));
  for (const id of ['inn', 'smithy', 'chapel', 'mill']) assert.ok(a.layout.houses.some(h => h.house.kind === id), id);
  assert.ok(a.layout.houses.length >= 12, 'streets lined with houses');
  assert.ok(a.layout.boxes.some(b2 => b2.kind === 'cellar-door') && a.layout.boxes.some(b2 => b2.kind === 'waystone'));
  assert.ok(a.biome.trees.length > 10, 'a wood round the town');
});

test('the town: nothing grows on a street, the stream, a house or a named person\'s spot', () => {
  const P = planTown(TOWN, 7, STYLES);
  for (const t of P.biome.trees) {
    assert.ok(lineDist(P.stream.pts, t.x, t.z) > P.stream.width / 2, `tree in the stream at ${t.x},${t.z}`);
    for (const r of P.roads) assert.ok(lineDist(r.pts, t.x, t.z) > r.w / 2, `tree on a street at ${t.x},${t.z}`);
  }
  for (const p of P.people) for (const t of P.biome.trees) assert.ok(Math.hypot(t.x - p.x, t.z - p.z) > 3, p.id);
});

test('the walk: every way in reaches the cellar door, the bridge carries you over the stream, the people can be reached', () => {
  for (const seed of [7, 8, 123]) {
    const P = planTown(TOWN, seed, STYLES), W = walkOf(P);
    const cf = P.cellar.facing || 0, door = { x: P.cellar.at[0] - Math.sin(cf) * 2.6, z: P.cellar.at[1] - Math.cos(cf) * 2.6 };
    for (const [k, a] of Object.entries(P.arrive)) {
      const s = W.standAt(a.at[0], a.at[1]);
      assert.ok(Math.hypot(s.x - a.at[0], s.z - a.at[1]) < 3, `${seed} ${k}: the arrival spot is open ground`);
      const p = W.path(s, door);
      assert.ok(p, `${seed}: ${k} → the cellar door`);
      for (const n of P.people) assert.ok(W.path(s, W.standAt(n.x, n.z)), `${seed}: ${k} → ${n.id}`);
    }
    const midStream = [P.stream.x, 0];
    assert.ok(W.walkable(midStream[0], 0) && W.y(midStream[0], 0) > 0.5, 'on the bridge, above the water');
    assert.ok(!W.walkable(midStream[0], 8), 'the stream itself is not walked');
  }
});

test('round D3: the strongbox by the inn, the enchanter\'s table and the road out stand clear of every fence and house, and every way in reaches them', () => {
  const clash = (a, b) => boxesOverlap(a, b, 0.05);
  for (const seed of [1, 7, 8, 99, 123, 4242, 31337]) {
    const P = planTown(TOWN, seed, STYLES), W = walkOf(P);
    const box = P.layout.boxes.find(b => b.kind === 'strongbox'), table = P.layout.boxes.find(b => b.kind === 'enchanting-table');
    assert.ok(box && table, `${seed}: both pieces are built`);
    for (const piece of [box, table]) for (const b of P.layout.boxes) {
      if (b === piece || !/^(house|fence|yard|lantern|well|marketstall|farmgate)/.test(b.kind || '')) continue;
      assert.ok(!clash(piece, b), `${seed}: ${piece.kind} runs into ${b.kind} at ${b.at}`);
    }
    const f = P.stash.facing, front = W.standAt(P.stash.at[0] - Math.sin(f) * 1.3, P.stash.at[1] - Math.cos(f) * 1.3);
    assert.ok(Math.hypot(front.x - P.stash.at[0], front.z - P.stash.at[1]) < 2.2, `${seed}: the strongbox's front is open ground`);
    const odile = P.people.find(n => n.id === 'enchanter');
    for (const [k, a] of Object.entries(P.arrive)) {
      const s = W.standAt(a.at[0], a.at[1]);
      assert.ok(W.path(s, front), `${seed}: ${k} → the strongbox`);
      assert.ok(W.path(s, W.standAt(odile.x, odile.z)), `${seed}: ${k} → Odile`);
      assert.ok(W.path(s, W.standAt(P.road.at[0], P.road.at[1])), `${seed}: ${k} → the road to the Mill Fields`);
    }
  }
});

test('the smith: Oathwild\'s prices, gold in and out, a rack of pieces for open slots', () => {
  const c = hero('mage');
  const stock = stockFor(rules, D, TOWN, c);
  assert.equal(stock.length, TOWN.shop.stock);
  assert.deepEqual(stockFor(rules, D, TOWN, c).map(i => i.id), stock.map(i => i.id), 'same trip → same rack');
  for (const it of stock) {
    assert.ok(slotOpen(D, itemSlot(it) === 'ring2' ? 'ring' : itemSlot(it), c.level), `${it.name}: closed slot`);
    assert.ok(['normal', 'magic'].includes(it.rarity), it.rarity);
    assert.equal(priceToBuy(rules, c, it), buyPrice(rules, c, it));
    assert.ok(priceToBuy(rules, c, it) > priceToSell(rules, c, it), 'never sells back for more than it costs');
  }
  c.gold = 0;
  assert.equal(buy(rules, D, TOWN, c, stock[0].id).ok, false, 'no gold, no sale');
  c.gold = 1000;
  const price = priceToBuy(rules, c, stock[0]);
  const r = buy(rules, D, TOWN, c, stock[0].id);
  assert.ok(r.ok); assert.equal(c.gold, 1000 - price);
  assert.ok(!stockFor(rules, D, TOWN, c).some(i => i.id === stock[0].id), 'bought pieces leave the rack');
  const got = sellPrice(rules, c, r.item), g0 = c.gold;
  assert.ok(sell(rules, c, r.item.id).ok); assert.equal(c.gold, g0 + got);
  afterDescent(c, TOWN, {});
  assert.notDeepEqual(stockFor(rules, D, TOWN, c).map(i => i.name), stock.map(i => i.name), 'a new rack after a trip down');
});

test('draughts and the healer: prices by level, a carry limit, the flask filled for nothing', () => {
  const c = hero('warrior');
  assert.equal(draughtPrice(TOWN, c), TOWN.shop.draught);
  const c5 = hero('warrior', 5);
  assert.equal(draughtPrice(TOWN, c5), TOWN.shop.draught + 4 * TOWN.shop.draughtPerLevel);
  c.gold = 10000;
  const t = ensureTrip(c, TOWN);
  assert.equal(t.draughts, TOWN.draughts.start);
  while (buyDraught(TOWN, c).ok);
  assert.equal(t.draughts, TOWN.shop.maxDraughts);
  const h = { hp: 10, maxHp: 100, mp: 0, maxMp: 30, potion: { left: 0, max: 2 } };
  const r = heal(c, TOWN, { hero: h });
  assert.equal(h.hp, 100); assert.equal(h.potion.left, 2); assert.equal(r.healed, 90);
});

test('quest rewards: every offered piece is wanted and wearable by the class, in a slot open at its level', () => {
  for (const cls of CLASSES) for (const lv of [1, 3, 6, 12]) {
    const c = hero(cls, lv, `${cls}${lv}`);
    const offers = questRewards(rules, D, TOWN, c);
    const items = offers.filter(o => o.kind === 'item');
    assert.ok(items.length >= 2 && items.length <= TOWN.quest.reward.choices, `${cls} ${lv}: ${items.length} pieces`);
    assert.ok(offers.some(o => o.kind !== 'item'), 'one plain option');
    const slots = items.map(o => itemSlot(o.item));
    assert.equal(new Set(slots).size, slots.length, 'each for a different slot');
    for (const { item } of items) {
      assert.ok(fitsHero(rules, D, c, item), `${cls} ${lv}: can wear ${item.name}`);
      assert.ok(wantsBase(rules, D, c, item.baseKey), `${cls} ${lv}: wants ${item.name}`);
    }
    assert.deepEqual(questRewards(rules, D, TOWN, c).map(o => o.id), offers.map(o => o.id), 'the same offer when asked again');
  }
});

test('the task: taken, finished by a cleared cellar, handed in once for one reward + its gold and experience', () => {
  const c = hero('rogue');
  assert.equal(questState(c, 'cellar'), 'none');
  assert.ok(acceptQuest(c, 'cellar').ok);
  assert.equal(afterDescent(c, TOWN, { died: true }).arrive, 'died');
  assert.equal(questState(c, 'cellar'), 'active', 'dying does not finish it');
  const back = afterDescent(c, TOWN, { cleared: true });
  assert.equal(back.arrive, 'back');
  assert.equal(questState(c, 'cellar'), 'done');
  const offers = questRewards(rules, D, TOWN, c), pick = offers.find(o => o.kind === 'item');
  const g0 = c.gold || 0, x0 = c.xp || 0, b0 = c.bag.length;
  const r = claimQuest(c, TOWN, offers, pick.id, (ch, n) => gainXp(rules, D, ch, n));
  assert.ok(r.ok);
  assert.equal(c.gold, g0 + TOWN.quest.reward.gold);
  assert.equal(c.xp, x0 + TOWN.quest.reward.xp);
  assert.equal(c.bag.length, b0 + 1);
  assert.equal(claimQuest(c, TOWN, offers, pick.id).ok, false, 'only once');
});

test('gambling: kinds your level has opened, the price climbs with level, never a plain piece, item level near yours', () => {
  const odds = gambleOdds(TOWN);
  assert.ok(Math.abs(odds.reduce((s, o) => s + o.share, 0) - 1) < 1e-9, 'odds add up to 1');
  assert.ok(odds.every(o => o.words && o.rarity !== 'normal'));
  const c1 = hero('warrior', 1), c8 = hero('warrior', 8);
  assert.ok(!gambleKinds(rules, D, TOWN, c1).some(k => k.slot === 'ring'), 'no rings before the ring slot opens');
  assert.ok(gambleKinds(rules, D, TOWN, c8).some(k => k.slot === 'necklace'));
  assert.ok(gamblePrice(TOWN, c8, 'weapon') > gamblePrice(TOWN, c1, 'weapon'));
  c8.gold = 1e6;
  const seen = {};
  const rng = makeRng(42);
  for (let i = 0; i < 300; i++) {
    const r = gamble(rules, D, TOWN, c8, 'chest', rng);
    assert.ok(r.ok, r.why);
    assert.equal(itemSlot(r.item), 'chest');
    assert.ok(r.item.ilvl >= 8 + TOWN.gamble.ilvl[0] && r.item.ilvl <= 8 + TOWN.gamble.ilvl[1], `ilvl ${r.item.ilvl}`);
    seen[r.item.rarity] = (seen[r.item.rarity] || 0) + 1;
  }
  assert.ok(!seen.normal, 'never plain');
  assert.ok(seen.magic > 180 && seen.rare > 25, JSON.stringify(seen));
  const c0 = hero('mage'); c0.gold = 1;
  assert.equal(gamble(rules, D, TOWN, c0, 'weapon', makeRng(1)).ok, false, 'no gold, no crate');
  assert.equal(c0.gold, 1);
});

test('the save: a hero written to the save and read back keeps the town, the task, the draughts and the bag', () => {
  const c = hero('druid');
  acceptQuest(c, 'cellar'); c.gold = 77; ensureTrip(c, TOWN).draughts = 6; ensureTrip(c, TOWN).flask = 1;
  const back = JSON.parse(JSON.stringify(c));
  assert.equal(back.dm.worldSeed, 7);
  assert.equal(questState(back, 'cellar'), 'active');
  assert.equal(back.dm.trip.draughts, 6); assert.equal(back.dm.trip.flask, 1); assert.equal(back.gold, 77);
  assert.equal(townPrint(planTown(TOWN, back.dm.worldSeed, STYLES)), townPrint(planTown(TOWN, c.dm.worldSeed, STYLES)), 'the same town after a reload');
});
