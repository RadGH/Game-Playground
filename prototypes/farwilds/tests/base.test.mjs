// Far Wilds — the player's base (owner report 362): js/rules/base.js on data/base.json. node --test prototypes/farwilds/tests/base.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules/base.js';
import { packSave, unpackSave } from '../js/rules/save.js';
import { gatherState, addMats, countOf } from '../js/rules/gather.js';
import { bootFarWilds } from '../js/rules/boot.js';
import { recipesAt } from '../js/rules/craft.js';

const { D } = await bootFarWilds({ seed: 7 });
const H = 3600e3, T0 = 1.8e12;
const flat = (o = {}) => ({ start: [0, 0], ground: () => 10, water: () => null, towns: [{ name: 'Hearthstead', x: 0, z: 0, R: 60 }], roads: [], stones: [], dungeons: [], foes: [], hero: null, ...o });
const hero = (n = 500, gold = 5000) => { const char = { id: 'hero', name: 'Bram', gold, fw: { cls: 'warrior', land: 'v1' } }; addMats(char.fw, { wood0: n, ore0: n, herb0: n, crystal0: n, hide0: n }); return char; };
const based = (n, ctx = flat()) => { const c = hero(n); R.found(D, c.fw, c, 500, 500, ctx, { now: T0 }); return c; };
const put = (c, k, x, z, f = 0, ctx = flat()) => { const w = { k, x: 500 + x, z: 500 + z, f }; const why = R.placeRefusal(D, c.fw, c, w, ctx); assert.equal(why, null, `${k}: ${why}`); return R.place(D, c.fw, c, w, ctx); };
const why = (c, k, x, z, f = 0, ctx = flat(), o) => R.placeRefusal(D, c.fw, c, { k, x: 500 + x, z: 500 + z, f }, ctx, o);

test('the data is whole: groups, names, costs, stations that exist, pens and animals', () => {
  const G = new Set(D.base.groups.map(g => g.id));
  for (const [k, p] of Object.entries(D.base.pieces)) {
    assert.ok(G.has(p.group), k); assert.ok(p.name && p.text, k); assert.equal(p.size.length, 3, k);
    assert.ok(Object.keys(p.cost).every(m => R.KINDS.includes(m)), k);
    if (p.station) assert.ok(D.crafting.stations[p.station] && recipesAt(D, p.station).length, k);
    if (p.pen) for (const a of D.base.farm.pens[p.pen].kinds) assert.ok(D.base.farm.kinds[a], a);
    if (p.shape) assert.ok(p.shape.door < p.shape.w - 1 && p.shape.w <= p.size[0], k);
  }
  assert.deepEqual(new Set(Object.values(D.base.pieces).map(p => p.station).filter(Boolean)), new Set(Object.keys(D.crafting.stations)), 'every station can be built');
});

test('the beacon stone: what refuses it, what it costs, and it costs once', () => {
  const c = hero(), at = (x, z, o) => R.foundRefusal(D, c.fw, c, x, z, flat(o));
  assert.match(at(80, 0), /Hearthstead/);
  assert.match(at(500, 500, { water: () => 11 }), /wet/);
  assert.match(at(500, 500, { ground: x => x * 0.5 }), /steep/);
  assert.match(at(500, 500, { roads: [{ pts: [400, 503, 10, 0, 600, 503, 10, 0] }] }), /road/);
  assert.match(at(500, 500, { stones: [{ x: 510, z: 500 }] }), /waystone/);
  assert.match(at(500, 500, { dungeons: [{ x: 510, z: 500 }] }), /dungeon/);
  assert.match(at(500, 500, { foes: [{ x: 505, z: 500 }] }), /Monsters/);
  assert.match(at(500, 500, { inside: true }), /open ground/);
  const poor = hero(2); assert.match(R.foundRefusal(D, poor.fw, poor, 500, 500, flat()), /materials/); assert.equal(R.found(D, poor.fw, poor, 500, 500, flat()), null);
  assert.equal(at(500, 500), null);
  const wood = countOf(c.fw, 'wood'), r = R.found(D, c.fw, c, 500, 500, flat(), { now: T0 });
  assert.ok(r.first); assert.equal(c.fw.base.owner, 'hero'); assert.equal(countOf(c.fw, 'wood'), wood - D.base.beacon.cost.wood);
  R.found(D, c.fw, c, 700, 500, flat()); assert.equal(countOf(c.fw, 'wood'), wood - D.base.beacon.cost.wood, 'a move is free'); assert.equal(c.fw.base.x, 700);
});

test('placing: every refusal a player can meet', () => {
  const c = based();
  assert.match(why(hero(), 'bed', 5, 5), /beacon stone first/);
  assert.match(why(c, 'bed', 0, 1), /beacon/);
  assert.match(why(c, 'bed', 0, -3.6), /portal/);
  assert.match(why(c, 'bed', 40, 0), /Too far/);
  assert.match(why(c, 'bed', 8, 8, 0, flat({ water: () => 12 })), /wet/);
  assert.match(why(c, 'cottage', 12, 0, 0, flat({ ground: x => x * 0.5 })), /steep/);
  assert.match(why(c, 'bed', 8, 8, 0, flat({ hero: { x: 508, z: 508 } })), /standing in the way/);
  put(c, 'cottage', 12, 0);
  assert.match(why(c, 'cottage', 13, 3), /cottage is in the way/);
  assert.match(why(c, 'forge', 12, 0.5), /outside/);
  assert.match(why(c, 'bed', 15.5, 0), /wall/);
  assert.match(why(c, 'table', 12, -1.9), /doorway/);
  assert.match(why(c, 'barrels', 12, -4.6), /doorway/);
  put(c, 'tent', -10, 0);
  assert.match(why(c, 'shelves', -10, 1), /tall/);
  put(c, 'forge', 0, 12); assert.match(why(c, 'forge', 0, -14), /one already/);
  const poor = based(12); assert.match(why(poor, 'cottage', 12, 0), /materials/);
  assert.equal(why(c, 'bed', 13.9, 1.6, Math.PI), null);
});

test('a yard on a slope is terraces: close pieces share a level, two levels keep room for the bank', () => {
  const slope = flat({ ground: x => 10 + (x - 500) * 0.2 }), c = based(500, slope), b = c.fw.base;
  const a = put(c, 'hut', 13, 0, 0, slope); assert.ok(a.y > b.y + 1, 'its own level up the hill');
  const w = { k: 'hut', x: 513, z: 508, f: 0 }; assert.equal(R.levelFor(D, b, w, slope).y, a.y, 'a close neighbour shares it');
  let last = 0; for (let x = 6; x < 13; x += 0.25) { const L = R.levelFor(D, b, { k: 'henyard', x: 500 + x, z: 512, f: 0 }, slope); if (L.y != null) last++; else assert.match(L.why, /steps|steep/); } assert.ok(last > 3);
  assert.match(why(c, 'cottage', 0, 15, 0, flat({ ground: x => 10 + (x - 500) * 0.7 })), /steep/);
  assert.match(why(c, 'bench', 0, 15, 0, flat({ ground: x => 10 + (x - 500) * 0.7 })), /uneven/);
});

test('a rug lies under furniture, fences meet end to end, a hero may stand inside a shelter being set', () => {
  const c = based(); put(c, 'cottage', 12, 0);
  put(c, 'rug', 12, 0.5); put(c, 'round-table', 12, 0.5); assert.match(why(c, 'armchair', 12.4, 0.5), /table/);
  put(c, 'fence', -8, -10); assert.equal(why(c, 'fence', -5, -10), null); assert.match(why(c, 'fence', -7, -10), /fence/);
  assert.equal(why(c, 'cottage', -14, 5, 0, flat({ hero: { x: 486, z: 505 } })), null);
});

test('everything comes back when a piece is taken: the very materials and the gold', () => {
  const c = hero(0); addMats(c.fw, { wood0: 14, wood2: 60, ore0: 60, herb0: 4, hide1: 9 });
  R.found(D, c.fw, c, 500, 500, flat(), { now: T0 });
  const before = { ...gatherState(c.fw).mats }, gold = c.gold;
  const hut = put(c, 'hut', 12, 0), bed = put(c, 'bed', 13, 1), out = put(c, 'forge', -10, 8);
  assert.ok(hut.paid.wood0 && hut.paid.wood2, 'paid from two tiers'); assert.equal(c.gold, gold - 60);
  const got = R.takeBack(D, c.fw, c, hut.id); assert.deepEqual(got.pieces.map(p => p.id), [hut.id, bed.id], 'the bed inside comes with it');
  R.takeBack(D, c.fw, c, out.id);
  assert.deepEqual(gatherState(c.fw).mats, before); assert.equal(c.gold, gold); assert.equal(c.fw.base.pieces.length, 0);
  assert.equal(R.takeBack(D, c.fw, c, 99), null);
});

test('moving a shelter carries what is in it, turned with it', () => {
  const c = based(), hut = put(c, 'hut', 12, 0), bed = put(c, 'bed', 13.4, 0.8), wood = countOf(c.fw, 'wood');
  assert.ok(R.movePiece(D, c.fw, c, hut.id, { x: 488, z: 505, f: Math.PI / 2 }, flat()));
  const b = c.fw.base, [lx, lz] = R.toLocal([b.x + hut.x, b.z + hut.z], hut.f, b.x + bed.x, b.z + bed.z);
  assert.ok(Math.hypot(lx - 1.4, lz - 0.8) < 0.03); assert.equal(R.shelterAt(D, b, b.x + bed.x, b.z + bed.z), hut);
  assert.equal(countOf(c.fw, 'wood'), wood, 'free'); assert.equal(why(c, 'hut', -12, 5, hut.f, flat(), { move: hut.id }), null, 'its own old place is no obstacle');
});

test('moving the base: pieces keep their places, what does not fit comes back, animals always come along', () => {
  const c = based(), hut = put(c, 'hut', 12, 0), bed = put(c, 'bed', 13, 1), pen = put(c, 'pasture', -14, 0), wood = countOf(c.fw, 'wood');
  R.buyPair(D, c, pen, 'sheep', T0);
  const ctx = flat({ water: x => (x > 807 || x < 792 ? 20 : null) });
  const r = R.found(D, c.fw, c, 800, 500, ctx);
  assert.deepEqual(r.returned.map(p => p.id).sort(), [hut.id, bed.id]); assert.equal(countOf(c.fw, 'wood'), wood + 32 + 8);
  assert.deepEqual(c.fw.base.pieces.map(p => p.id), [pen.id]);
});

test('packing up, and a land made again, keep everything until the stone is set down', () => {
  const c = based(); put(c, 'hut', 12, 0);
  assert.equal(R.landCheck(c.fw), false); c.fw.land = 'v2';
  R.openPortal(c.fw, 1, 2, 0, 'x'); c.fw.land = 'v3'; assert.equal(R.portalOf(c.fw), null, 'a way back into a land that is gone closes');
  assert.equal(R.landCheck(c.fw), true); assert.equal(R.isPlaced(c.fw.base), false); assert.deepEqual(R.stationsOf(D, c.fw.base), []); assert.equal(R.shelterAt(D, c.fw.base, 512, 500), null);
  const r = R.found(D, c.fw, c, 900, 900, flat()); assert.equal(r.first, false); assert.equal(c.fw.base.pieces.length, 1);
});

test('stations: the base offers what stands there', () => {
  const c = based(); put(c, 'forge', 0, 12); put(c, 'workshop', 8, 8); assert.deepEqual(R.stationsOf(D, c.fw.base), ['forge', 'bench']);
});

test('animals: bought in pairs, one kind a pen, room and gold', () => {
  const c = based(), pen = put(c, 'pasture', -14, 0), yard = put(c, 'henyard', 14, 5);
  assert.match(R.buyRefusal(D, c, pen, 'hen'), /Not in this pen/); assert.equal(R.buyRefusal(D, c, yard, 'hen'), null);
  assert.match(R.buyRefusal(D, { gold: 3 }, pen, 'sheep'), /gold/);
  const g = c.gold; assert.ok(R.buyPair(D, c, pen, 'cow', T0)); assert.equal(c.gold, g - D.base.farm.kinds.cow.pair);
  assert.match(R.buyRefusal(D, c, pen, 'sheep'), /keeps cows/);
  R.buyPair(D, c, pen, 'cow', T0); assert.match(R.buyRefusal(D, c, pen, 'cow'), /No room/); assert.match(R.takeRefusal(D, c.fw, pen.id), /Animals/);
});

test('animals: fed they breed and grow, also while away; unfed nothing happens and nobody dies', () => {
  const c = based(), pen = put(c, 'pasture', -14, 0), K = D.base.farm.kinds.sheep;
  R.buyPair(D, c, pen, 'sheep', T0);
  R.tickPen(D, pen, T0 + 48 * H); assert.equal(pen.pen.list.length, 2); assert.match(R.penView(D, pen).why, /trough/);
  const herbs = countOf(c.fw, 'herb'); assert.equal(R.feed(D, c.fw, pen, 999, T0 + 48 * H), 60); assert.equal(countOf(c.fw, 'herb'), herbs - 60);
  const t1 = T0 + 48 * H; let r = R.tickPen(D, pen, t1 + (K.breedMinutes + 1) * 60e3);
  assert.equal(r.born, 1); assert.ok(pen.pen.list[2].grown < 0.05); assert.equal(R.penView(D, pen).young, 1);
  r = R.tickPen(D, pen, t1 + (K.breedMinutes + K.growMinutes + 2) * 60e3); assert.equal(r.grew, 1);
  R.tickPen(D, pen, t1 + 13 * 24 * H); const v = R.penView(D, pen); assert.ok(v.used <= v.room); assert.equal(pen.pen.feed, 0);
});

test('animals: the same however the time is cut up; never past the room', () => {
  const run = cuts => { const c = based(), pen = put(c, 'pasture', -14, 0); R.buyPair(D, c, pen, 'goat', T0); R.feed(D, c.fw, pen, 60, T0); for (const t of cuts) R.tickPen(D, pen, T0 + t); return pen.pen; };
  const a = run([20 * H]), b = run(Array.from({ length: 777 }, (_, i) => 20 * H * (i + 1) / 777)); a.t = b.t = 0; assert.deepEqual(a, b); assert.equal(a.list.length, 8);
  const c = based(), pen = put(c, 'pasture', -14, 0); R.buyPair(D, c, pen, 'goat', T0); R.tickPen(D, pen, T0 - 9 * H); assert.equal(pen.pen.t, T0 - 9 * H, 'a clock set back is taken as it is');
});

test('animals: sold for gold or taken for hides, grown ones only', () => {
  const c = based(), pen = put(c, 'pasture', -14, 0), K = D.base.farm.kinds.sheep; R.buyPair(D, c, pen, 'sheep', T0);
  pen.pen.list[1].grown = 0.5; assert.equal(R.sellAnimal(D, c, pen, 2, T0), 0);
  const g = c.gold, h = countOf(c.fw, 'hide'); assert.equal(R.sellAnimal(D, c, pen, 1, T0), K.sell); assert.equal(c.gold, g + K.sell);
  pen.pen.list[0].grown = 1; assert.equal(R.takeAnimal(D, c.fw, pen, 2, T0), K.hides); assert.equal(countOf(c.fw, 'hide'), h + K.hides); assert.equal(pen.pen.kind, null);
  const y = put(c, 'henyard', 14, 5); R.buyPair(D, c, y, 'hen', T0); assert.equal(R.takeAnimal(D, c.fw, y, 1, T0), 0, 'a hen has no hide');
});

test('the farm pays its feed and no more than a modest wage', () => {
  const herb = D.homestead.trader.buy;
  for (const [k, K] of Object.entries(D.base.farm.kinds)) {
    const T = Object.values(D.base.farm.pens).find(p => p.kinds.includes(k)), n = Math.floor(T.room / K.room), adults = n - 1;
    const pairs = Math.floor(adults / 2), perHour = pairs * 60 / K.breedMinutes, food = n * K.eats * herb, wage = perHour * K.sell - food;
    assert.ok(wage > 0 && wage < 45, `${k}: ${wage.toFixed(1)} gold an hour a pen`);
    assert.ok(K.pair > K.sell * 2, `${k}: buying a pair to sell it again loses gold`); assert.ok(K.hides * herb < K.sell, `${k}: hides are for crafting, not a better price`);
  }
});

test('the town portal: when it refuses, and the way back outlives the game', () => {
  assert.match(R.portalRefusal({ fighting: true }), /fighting/); assert.match(R.portalRefusal({ moving: 'glide' }), /solid ground/); assert.match(R.portalRefusal({ atHome: true }), /home/);
  assert.ok(R.portalRefusal({ dead: true })); assert.equal(R.portalRefusal({}), null); assert.equal(R.portalRefusal({ atHome: true, open: true }), null);
  const c = based(), p = put(c, 'henyard', 14, 5); R.buyPair(D, c, p, 'hen', T0); R.openPortal(c.fw, 4321.123, -77, 1.2, 'The High Cold');
  const s = unpackSave(JSON.stringify(packSave({ char: c, seed: 1, at: [1, 2] })));
  assert.deepEqual(s.char.fw.base, c.fw.base); assert.deepEqual(R.portalOf(s.char.fw).back, [4321.12, -77, 1.2]);
  assert.equal(R.closePortal(s.char.fw).from, 'The High Cold'); assert.equal(R.portalOf(s.char.fw), null);
});

test('an old save has no base and nothing breaks', () => {
  const fw = { cls: 'warrior' }; assert.equal(R.baseState(fw), null); assert.equal(R.isPlaced(null), false); assert.equal(R.landCheck(fw), false); assert.equal(R.portalOf(fw), null); assert.equal('base' in fw, false);
});
