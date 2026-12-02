// B8 — forestry and firewood (PLAN §2.7): chop by tier, stumps, regrowth, the woodpile (split, season, bundles), the
// stove and its warm start, seasonal bundle prices, lightning on fruit trees; and the whole loop through the real world
// (a woodlot tree felled with the context message, its trunk stops blocking, logs split, a warm night).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../js/sim/forest.js';
import { createRng } from '../../js/sim/rng.js';
import { unitPrice, newPrices } from '../../js/sim/economy.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

const oak = (stage = 'mature', key = 't10_20') => ({ key, species: 'oak', stage, at: [1, 2] });
const fell = (forest, tree, ctx) => { let r; for (let i = 0; i < 20; i++) { r = F.chop(forest, tree, ctx); if (!r.ok || r.felled) break; } return r; };

test('every Tree Kit species in the bake maps to a wood row; the old oak never falls', () => {
  for (const s of ['oak', 'gnarled_oak', 'beech', 'maple', 'birch', 'silver_birch', 'aspen', 'poplar', 'willow', 'pine', 'fir', 'spruce', 'larch', 'apple', 'pear', 'plum', 'cherry', 'dead_snag', 'dead_pine', 'ancient_oak']) assert.ok(F.woodOf(data, s), s);
  for (const [id, r] of Object.entries(data.trees)) if (!id.startsWith('_') && !r.never) { assert.ok(data.items[r.log]?.tags.includes('log'), r.log); if (r.seed) assert.equal(data.items[r.seed].kind, 'tree_seed'); }
  const r = F.chop(F.newForest(), { key: 'a', species: 'ancient_oak', stage: 'ancient', at: [0, 0] }, { data, tier: 'master' });
  assert.equal(r.ok, false);
});

test('swings by tier (tools.axeSwings.*), young trees half, logs / seed / XP / stump', () => {
  const rng = createRng(3);
  for (const [tier, n] of [['basic', 8], ['sturdy', 5], ['master', 3]]) {
    const f = F.newForest(); let swings = 0, r;
    do { r = F.chop(f, oak(), { data, tier, day: 4, rng }); swings++; } while (r.ok && !r.felled);
    assert.equal(swings, n, tier);
    assert.equal(r.items.find(i => i.item === 'log_oak').n, 6);
    assert.equal(r.xp, 6);
    assert.equal(F.treeState(f, 't10_20'), 'stump');
    assert.equal(f.stumps.t10_20.size, 'big');
  }
  assert.equal(F.axeSwings(withTune(data, 'tools.axeSwings.basic', 11), 'basic'), 11);
  assert.equal(F.axeSwings(data, 'basic', 'young'), 4);
  const f = F.newForest();
  const y = fell(f, oak('young'), { data, tier: 'basic', day: 1, rng, perks: ['woodsman', 'seedkeeper'] });
  assert.equal(y.items.find(i => i.item === 'log_oak').n, 4, 'young: half (3) + Woodsman');
  assert.ok(y.items.some(i => i.item === 'acorn'), 'Seedkeeper always drops a seed');
  // progress is per day: tomorrow's swings start again
  const g = F.newForest();
  F.chop(g, oak(), { data, tier: 'basic', day: 1, rng }); F.forestNight(g, { data, day: 1 });
  assert.equal(g.hits.t10_20, undefined);
  // ancient trees need the Master axe
  assert.equal(F.chop(F.newForest(), oak('ancient'), { data, tier: 'sturdy', day: 1 }).why, 'Needs a Master axe');
});

test('stumps: big needs Sturdy; a forest spot regrows a sapling after forest.respawnDays, the farm never does', () => {
  const f = F.newForest(), rng = createRng(1);
  fell(f, oak(), { data, tier: 'basic', day: 10, rng });
  assert.equal(F.clearStump(f, 't10_20', { data, tier: 'basic', day: 10 }).why, 'Needs a Sturdy axe');
  const c = F.clearStump(f, 't10_20', { data, tier: 'sturdy', day: 10 });
  assert.deepEqual(c.items, [{ item: 'log_oak', q: 0, n: 1 }]);
  assert.equal(c.xp, 2);
  for (let d = 10; d < 23; d++) F.forestNight(f, { data, day: d });
  assert.equal(F.treeState(f, 't10_20'), 'gone', 'not before 14 days');
  F.forestNight(f, { data, day: 23 });
  assert.equal(F.treeState(f, 't10_20'), 'regrowing');
  assert.equal(f.regrow.t10_20.stage, 'sapling');
  for (let d = 24; d < 24 + 10; d++) F.forestNight(f, { data, day: d });
  assert.equal(f.regrow.t10_20.stage, 'young');
  // the farm: nothing regrows unless you plant
  const g = F.newForest();
  fell(g, { ...oak(), farm: true }, { data, tier: 'basic', day: 1, rng });
  F.clearStump(g, 't10_20', { data, tier: 'sturdy', day: 1 });
  for (let d = 1; d < 40; d++) F.forestNight(g, { data, day: d });
  assert.equal(F.treeState(g, 't10_20'), 'gone');
  // a shorter respawn moves it
  const h = F.newForest();
  fell(h, oak(), { data, tier: 'basic', day: 1, rng }); F.clearStump(h, 't10_20', { data, tier: 'sturdy', day: 1 });
  for (let d = 1; d <= 3; d++) F.forestNight(h, { data: withTune(data, 'forest.respawnDays', 3), day: d });
  assert.equal(F.treeState(h, 't10_20'), 'regrowing');
  // a planted acorn grows seed → sapling → young → mature by the row's days
  const p = F.newForest();
  assert.equal(F.plantTree(p, 'acorn', [5, 5], { data, day: 0 }).ok, true);
  assert.equal(F.plantTree(p, 'acorn', [6, 5], { data, day: 0 }).ok, false, 'too close');
  for (let d = 0; d < 7 + 10 + 28; d++) F.forestNight(p, { data, day: d });
  assert.equal(p.planted[0].stage, 'mature');
});

test('the woodpile: split by maul tier, green → seasoned after forest.seasonDays (Seasoner 4), bundles, capacity', () => {
  const pile = F.newWoodpile();
  const s = F.splitLog(pile, 'log_oak', { data, tier: 'basic', day: 30 });
  assert.equal(s.pieces, 5); assert.equal(s.swings, 4); assert.equal(s.xp, 1);
  assert.equal(F.splitLog(F.newWoodpile(), 'log_birch', { data, tier: 'master', day: 30 }).swings, 1);
  assert.equal(F.maulSwings(withTune(data, 'tools.maulSwings.basic', 6)), 6);
  F.splitLog(pile, 'log_oak', { data, day: 30 });
  assert.deepEqual(F.pileView(pile, 31, data), { seasoned: 0, drying: 10, ready: 37, capacity: 400, total: 10, steps: 1 });
  assert.equal(F.pileView(pile, 37, data).seasoned, 10);
  assert.equal(F.pileView(pile, 34, data, ['seasoner']).seasoned, 10, 'Seasoner: 4 days');
  assert.equal(F.pileView(pile, 31, withTune(data, 'forest.seasonDays', 1)).seasoned, 10);
  assert.equal(F.takeBundle(structuredClone(pile), data, 31, { seasoned: true }).ok, false);
  const b = F.takeBundle(pile, data, 37, { seasoned: true });
  assert.deepEqual(b, { ok: true, item: 'bundle_hardwood_seasoned' });
  assert.equal(F.pileTotal(pile), 0);
  // a dead tree is already seasoned
  F.splitLog(pile, 'log_dead', { data, day: 50 });
  assert.equal(F.pileView(pile, 50, data).seasoned, 4);
  // full is full
  const full = { capacity: 8, batches: [] };
  F.splitLog(full, 'log_oak', { data, day: 1 });
  assert.equal(F.splitLog(full, 'log_oak', { data, day: 1 }).why, 'The woodpile is full');
  assert.equal(F.splitLog(full, 'radish', { data, day: 1 }).ok, false);
});

test('the stove: 6 seasoned or 10 green a night (heat.*), Warm house and kindling burn less, a cold night costs nothing', () => {
  const pile = { capacity: 400, batches: [{ wood: 'oak', n: 20, day: 0 }, { wood: 'pine', n: 20, day: 50 }] };
  assert.deepEqual(F.stoveNight(pile, 52, data), { warm: true, used: { seasoned: 6 } });
  assert.deepEqual(F.stoveNight(pile, 52, data, { perks: ['warm_house'] }), { warm: true, used: { seasoned: 5 } });
  assert.deepEqual(F.stoveNight(pile, 52, data, { kindling: true }), { warm: true, used: { seasoned: 3 } });
  assert.deepEqual(F.stoveNight(pile, 52, withTune(data, 'heat.seasonedPerNight', 2)), { warm: true, used: { seasoned: 2 } });
  const green = { capacity: 400, batches: [{ wood: 'pine', n: 12, day: 50 }] };
  assert.deepEqual(F.stoveNight(green, 52, data), { warm: true, used: { green: 10 } });
  assert.equal(F.stoveNight(green, 52, data).warm, false);
  assert.equal(F.stoveNight(green, 52, withTune(data, 'heat.greenPerNight', 2)).warm, true);
  assert.equal(F.stoveNight({ capacity: 400, batches: [] }, 1, data, { lit: false }).warm, false);
});

test('seasoned bundles fetch more in autumn and winter (forest.autumnMul / winterMul); the sawmill pays the full log price', () => {
  const prices = newPrices();
  const at = season => unitPrice({ data, prices: { ...prices, season } }, 'bundle_hardwood_seasoned', 0, { buyer: 'bin' });
  assert.equal(at('spring'), 240);
  assert.equal(at('autumn'), Math.round(240 * 1.4));
  assert.equal(at('winter'), Math.round(240 * 1.8));
  assert.equal(unitPrice({ data, prices: { ...prices, season: 'winter' } }, 'bundle_hardwood_green', 0, { buyer: 'bin' }), 140, 'green never gets the bonus');
  assert.equal(unitPrice({ data: withTune(data, 'forest.winterMul', 2.5), prices: { ...prices, season: 'winter' } }, 'bundle_light_seasoned', 0, { buyer: 'bin' }), 425);
  assert.equal(unitPrice({ data, prices }, 'log_oak', 0, { buyer: 'bin' }), 42, '70 % of the sawmill');
  assert.equal(unitPrice({ data, prices }, 'log_oak', 0, { buyer: 'shop:sawmill' }), 60);
});

test('lightning (B14): a fruit tree loses its season\'s fruit; a rod within weather.rodRadius saves it; the setting turns it off', () => {
  const trees = [{ key: 'tA', species: 'apple', at: [0, 0] }, { key: 'tO', species: 'oak', at: [30, 0] }];
  const f = F.newForest();
  const hit = F.lightningStrike(f, { at: [1, 1], trees, rods: [], on: true, season: 'summer', year: 1, data });
  assert.deepEqual([hit.hit, hit.kind, hit.lostFruit], [true, 'fruit_tree', true]);
  assert.equal(f.struck.tA.season, 'summer');
  const saved = F.lightningStrike(F.newForest(), { at: [1, 1], trees, rods: [[5, 5]], data });
  assert.equal(saved.kind, 'rod');
  assert.equal(F.lightningStrike(F.newForest(), { at: [1, 1], trees, rods: [[5, 5]], data: withTune(data, 'weather.rodRadius', 2) }).kind, 'fruit_tree');
  assert.equal(F.lightningStrike(F.newForest(), { at: [1, 1], trees, on: false, data }).kind, 'ground');
  assert.equal(F.lightningStrike(F.newForest(), { at: [29, 0], trees, data }).kind, 'tree');
  assert.equal(F.lightningStrike(F.newForest(), { at: [100, 100], trees, data }).kind, 'ground');
});

test('in the world: fell a woodlot tree, its trunk stops blocking, split the logs, a lit stove gives a warm start', () => {
  const w = createFarmWorld({ seed: 8, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const G = w.ground;
  const t = G.trees(-264, 90, 12).find(x => x.stage === 'mature' && x.species === 'oak');
  assert.ok(t, 'an oak in the woodlot');
  assert.equal(G.fits(t.at[0], t.at[1], 0.3), false, 'its trunk blocks');
  const stand = G.standAt(t.at[0] + 1.6, t.at[1]);
  w.moveTo('p1', [stand[0], 0, stand[1]]);
  let r;
  for (let i = 0; i < 8; i++) { r = w.apply('p1', { type: 'use', thing: 'tree:' + t.key, verb: 'chop' }); assert.equal(r.ok, true, r.why); }
  assert.equal(r.felled, true);
  const me = () => w.save.players.p1;
  assert.equal(count(me().bag, 'log_oak'), 6);
  assert.ok(me().skills.forestry.xp >= 6);
  assert.equal(G.fits(t.at[0], t.at[1], 0.3), true, 'a felled tree no longer blocks');
  const snap = w.snapshot('p1');
  assert.ok(snap.forest.stumps.some(s => s.key === t.key));
  for (const m of [{ type: 's', t: 0, ack: 0, d: snap }]) assert.equal(validate('down', m).ok, true);
  for (const e of w.events()) assert.equal(validate('down', e).ok, true, JSON.stringify(e));
  // the stump: a Basic axe can't take a big one
  assert.equal(w.apply('p1', { type: 'use', thing: 'stump:' + t.key, verb: 'clear' }).why, 'Needs a Sturdy axe');
  // split needs the maul (Amos leaves it on spring 7)
  assert.equal(w.apply('p1', { type: 'use', thing: 'woodpile', verb: 'split' }).why, 'Needs a splitting maul');
  me().tools.maul = 'basic';
  for (let i = 0; i < 6; i++) assert.equal(w.apply('p1', { type: 'use', thing: 'woodpile', verb: 'split' }).ok, true);
  assert.equal(count(me().bag, 'log_oak'), 0);
  assert.equal(snapAfter(w).woodpile.drying, 30);
  // a week later it is seasoned; light the stove, sleep: warm start (+20 max)
  for (let d = 0; d < 7; d++) { w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay(); }
  assert.equal(snapAfter(w).woodpile.seasoned, 30);
  assert.equal(w.apply('p1', { type: 'use', thing: 'stove', verb: 'open' }).ok, true);
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(snapAfter(w).woodpile.seasoned, 24);
  assert.equal(me().max, 120);
  assert.equal(me().energy, 120);
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  assert.equal(me().max, 100, 'a cold night: no bonus, nothing lost');
});
const snapAfter = w => w.snapshot('p1');
