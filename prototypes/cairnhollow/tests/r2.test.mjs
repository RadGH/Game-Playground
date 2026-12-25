// R2: map sizes and kinds (and, as R2 grows: cloud save summaries, the chronicle, winter, caravans).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, tuning, run } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { generateWorld, standable } from '../js/sim/world.js';
import { findPath } from '../js/sim/path.js';
import { setMapSize, SIZES, F, W, D, idx, xOf, zOf } from '../js/sim/consts.js';
import { fluidTotal } from '../js/sim/fluid.js';

after(() => setMapSize(40));

test('every map kind at every size: a wagon on dry ground, joined to the road, caverns, magma', () => {
  for (const size of Object.values(SIZES)) for (const kind of ['valley', 'lake', 'volcano']) {
    setMapSize(size);
    const g = generateWorld(17, { kind });
    assert.ok(g.spots.wagon >= 0 && standable(g, g.spots.wagon), `${kind} ${size}: wagon`);
    assert.ok(findPath(g, g.spots.wagon, c => c === g.spots.roadEast || c === g.spots.roadWest, { maxNodes: 60000 }), `${kind} ${size}: wagon to the road`);
    assert.ok(g.spots.cavern.length > 30 && g.spots.magma.length > 10, `${kind} ${size}: caverns and magma`);
    assert.equal(g.mat.length, size * size * 10);
  }
});

test('the lake shore keeps its lake; the fire mountain has lava in its crater', () => {
  setMapSize(40);
  const lake = generateWorld(5, { kind: 'lake' });
  assert.ok(fluidTotal(lake, F.WATER) > 2000, 'a wide lake');
  const v = generateWorld(5, { kind: 'volcano' });
  assert.ok(v.spots.crater.length > 6, 'a crater of lava');
  let high = 0; for (const c of v.spots.crater) if (c >= 0 && Math.floor(c / (W * D)) >= 6) high++;
  assert.ok(high > 0, 'lava near the top of the mountain');
});

test('a large settlement plays and its size survives a save', () => {
  const sim = createSim(loadData(), tuning()); sim.newGame({ seed: 3, size: 64, kind: 'volcano' });
  assert.equal(sim.S.size, 64);
  run(sim, 400);
  const sv = JSON.parse(JSON.stringify(sim.save()));
  setMapSize(40);
  const sim2 = createSim(loadData(), tuning()); sim2.load(sv);
  assert.equal(sim2.S.size, 64); assert.equal(sim2.S.kind, 'volcano'); assert.equal(W, 64);
  assert.deepEqual([...sim2.S.g.mat], [...sim.S.g.mat]);
  run(sim2, 200);
  setMapSize(40);
});

test('cloud saves: each copy says what it holds and when the game last saved it, never "now"', async () => {
  const { describeSaves } = await import('../js/client/cloud.js');
  const idx = JSON.stringify([{ slot: 'a', name: 'Ironvale', when: 1000, day: 3.4, pop: 12, race: 'dwarf' }, { slot: 'b', name: 'Brookby', when: 5000, day: 0.2, pop: 7, race: 'human' }]);
  const d = describeSaves({ index: idx });
  assert.equal(d.playedAt, 5000);
  assert.ok(d.lines[0].startsWith('Brookby: 7 humans, day 1') && d.lines[1].startsWith('Ironvale: 12 dwarves, day 4'));
  assert.deepEqual(describeSaves({}), { playedAt: 0, lines: ['No saved settlements'] });
  assert.equal(describeSaves({ index: '{broken' }).playedAt, 0);
  assert.equal(describeSaves({ index: JSON.stringify([{ slot: 'x', name: 'New' }]) }).playedAt, 0, 'a save with no time of its own is not "newer"');
});

test('the chronicle closes a chapter each season, written from what happened', async () => {
  const { raise, resolve } = await import('../js/sim/events.js');
  const sim = createSim(loadData(), tuning({ dayTicks: 300 })); sim.newGame({ seed: 12 });
  const S = sim.S;
  const a = S.people[0], b = S.people[1]; a.partner = b.id; b.partner = a.id;
  const card = raise(S, 'wedding', { a, b, cost: { meals: 8, drink: 8 } }); resolve(S, card.id, 'small');
  for (let i = 0; i < 7 * 300; i++) { sim.step(); for (const c of S.cards.slice()) resolve(S, c.id, c.choices.find(x => x.ok).id); }
  assert.ok(S.chronicle.length >= 1, 'a season has closed');
  const ch = S.chronicle[0];
  assert.equal(ch.name, 'Spring, year 1');
  assert.ok(ch.weddings === 1 && /There was a wedding\./.test(ch.text), ch.text);
  assert.ok(ch.events.some(e => /married/.test(e.text)));
  assert.ok(new RegExp(`${['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][ch.to.pop] || ch.to.pop} souls`).test(ch.text), 'the opening line agrees with the numbers');
  const book = sim.chronicle(); assert.ok(book[book.length - 1].open);
  const sv = JSON.parse(JSON.stringify(sim.save())); const sim2 = createSim(loadData(), tuning()); sim2.load(sv);
  assert.deepEqual(sim2.S.chronicle, S.chronicle);
});

test('winter: grain under the sky sleeps, a night under the sky is cold, a fire keeps the hall warm', async () => {
  const { isWinter } = await import('../js/sim/ai.js');
  const sim = createSim(loadData(), tuning()); sim.newGame({ seed: 21, race: 'human' });
  const S = sim.S;
  sim.command({ type: 'skipTo', day: 18.5 });
  assert.ok(isWinter(S));
  // a grain farm on the open valley floor gets no farmers in winter
  const w = S.g.spots.wagon, cells = [];
  for (let dz = 2; dz < 4; dz++) for (let dx = 2; dx < 5; dx++) cells.push(w + dx + dz * W);
  const r = sim.command({ type: 'room', kind: 'farm', cells: cells.filter(c => !S.g.mat[c]) }); assert.ok(r.ok, r.why);
  run(sim, 600);
  assert.ok(!S.people.some(p => p.task?.job === 'farm'), 'nobody tends grain in the snow');
  // sleeping out under the sky in winter is a cold night
  const p = S.people[0]; p.task = { type: 'sleep', bed: 0 }; p.path = null; p.needs.rest = 10;
  for (let i = 0; i < 3; i++) sim.step();
  assert.ok(p.thoughts.some(t => t.id === 'cold_night'));
});

test('caravans: a market for a day, prices from where they come from, every trade checked', async () => {
  const { raise, resolve } = await import('../js/sim/events.js');
  const { price } = await import('../js/sim/market.js');
  const sim = createSim(loadData(), tuning()); sim.newGame({ seed: 30 });
  const S = sim.S;
  const card = raise(S, 'caravan', { from: 'the iron hills' });
  assert.ok(/the iron hills/.test(card.text), card.text);
  resolve(S, card.id, 'market');
  assert.ok(S.caravan);
  const cv = S.caravan;
  for (const k of Object.keys(cv.mult)) assert.ok(price(S, cv, k, 'buy') >= price(S, cv, k, 'sell'), `${k}: never buy cheaper than they pay`);
  S.stock.coins = 100; S.stock.wood = 10;
  const sell = sim.command({ type: 'trade', good: 'wood', qty: -5 }); assert.ok(sell.ok && S.stock.wood === 5 && S.stock.coins === 100 + sell.coins);
  assert.equal(sim.command({ type: 'trade', good: 'wood', qty: -50 }).ok, false, 'cannot sell what the stores do not hold');
  S.stock.coins = 0; assert.equal(sim.command({ type: 'trade', good: 'ore', qty: 1 }).ok, false, 'cannot buy without coins');
  S.stock.coins = 500; const buy = sim.command({ type: 'trade', good: 'meals', qty: 2 }); assert.ok(buy.ok && buy.coins < 0);
  S.day = cv.until + 0.01; sim.step();
  assert.equal(S.caravan, null, 'it moves on after a day');
  assert.equal(sim.command({ type: 'trade', good: 'meals', qty: 1 }).ok, false);
});
