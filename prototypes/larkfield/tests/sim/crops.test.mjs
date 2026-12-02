// B3 — crops over time (PLAN §2.3): all 45 rows (+ clover) are sound; a missed watering waits and never kills; rain
// waters every outdoor tile; a season change gives 3 days of grace; a new player's harvest is mostly Good; soil,
// fertiliser and the delights read their tuning keys (rule 32).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarm, VERBS, idx, GROUND, DEFAULT_LAYOUT, layoutOf } from '../../js/sim/farm.js';
import { growNight, soilNight, morningWater, seasonStart, isRipe, stageOf, qualityAt, cropList, harvestYield, STATE } from '../../js/sim/crops.js';
import { newBag, add, count } from '../../js/sim/items.js';
import { startTools } from '../../js/sim/tools.js';
import { createRng } from '../../js/sim/rng.js';
import { data, withTune } from './helpers.mjs';

const LAY = layoutOf(data), T = LAY.tilled, F = LAY.field;
const farmer = () => { const bag = newBag(data); add(bag, data, 'radish_seed', 0, 99); return { bag, tools: startTools(), can: { water: 9999, holds: 30 }, skills: {}, energy: 100 }; };
const ctx = (p, extra = {}) => ({ data, player: p, season: 'spring', minute: 480, day: 0, weatherKind: 'clear', farmingLevel: 1, ...extra });
const night = (f, d = data, extra = {}) => { const c = { data: d, season: 'spring', nextSeason: 'spring', weatherKind: 'clear', rng: createRng(1), ...extra }; const g = growNight(f, c); soilNight(f, c); return g; };

test('every crop row: 49 crops from the PLAN tables + clover, each with a seed item, a produce item and sane numbers', () => {
  const ids = cropList(data);
  assert.equal(ids.length, 50);
  for (const id of ids) {
    const c = data.crops[id];
    assert.ok(c.name && c.family && c.seasons.length && c.days > 0, id);
    assert.ok(data.items[c.seed.id]?.plants === id, `${id} seed item`);
    if (!c.cover) { assert.equal(data.items[id]?.base, c.sell, `${id} item base = sell`); assert.equal(c.xp, Math.max(1, Math.round(c.sell / 15))); }
    if (c.heirloom) assert.ok(data.items[c.heirloom.id], `${id} heirloom item`);
    assert.ok(c.yield[0] <= c.yield[1]);
    for (const s of c.seasons) assert.ok(['spring', 'summer', 'autumn', 'winter'].includes(s));
  }
  const by = s => ids.filter(id => data.crops[id].seasons[0] === s || data.crops[id].seasons.includes(s)).length;
  assert.ok(by('spring') >= 15 && by('summer') >= 13 && by('autumn') >= 12 && by('winter') >= 9);
});

test('a missed watering waits and never kills: 30 dry nights, then water → it grows on', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), k = idx(f, T[0], T[1]);
  VERBS.plant(f, T[0], T[1], ctx(p), 'radish_seed');
  for (let n = 0; n < 30; n++) night(f);
  assert.equal(f.crop[k] > 0, true); assert.equal(f.growth[k], 0); assert.equal(f.state[k], STATE.growing);
  for (let n = 0; n < 4; n++) { VERBS.water(f, T[0], T[1], ctx(p)); night(f); }
  assert.equal(isRipe(f, k, data), true);
  assert.ok(stageOf(f, k, data) === 4);
  // still there, still pickable, never killed by waiting
  const h = VERBS.harvest(f, T[0], T[1], ctx(p)); assert.equal(h.ok, true); assert.equal(h.items[0].item, 'radish');
  assert.equal(f.crop[k], 0); assert.equal(f.ground[k], GROUND.tilled);
});

test('rain waters every outdoor tilled tile at 06:00; snow only winter crops', () => {
  const f = createFarm({ seed: 1, data }), p = farmer();
  for (let i = 0; i < 3; i++) VERBS.plant(f, T[0] + i, T[1], ctx(p), 'radish_seed');
  assert.equal(morningWater(f, 'all', data), 9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.equal(f.watered[idx(f, T[0] + i, T[1] + j)] & 1, 1);
  night(f); for (let i = 0; i < 3; i++) assert.equal(f.growth[idx(f, T[0] + i, T[1])], 1);
  assert.equal(morningWater(f, 'winter', data), 0);                  // radishes are not winter crops
});

test('a season change gives 3 days of grace for ripe crops, then they go spent; clearing gives Compost', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), k = idx(f, T[0], T[1]);
  VERBS.plant(f, T[0], T[1], ctx(p), 'radish_seed'); f.growth[k] = 4;
  night(f, data, { season: 'spring', nextSeason: 'summer' });         // the last night of spring
  for (let d = 1; d <= 3; d++) { assert.equal(f.state[k], STATE.growing, `summer ${d}`); assert.equal(isRipe(f, k, data), true); if (d < 3) night(f, data, { season: 'summer', nextSeason: 'summer' }); }
  night(f, data, { season: 'summer', nextSeason: 'summer' });
  assert.equal(f.state[k], STATE.spent);
  assert.equal(VERBS.harvest(f, T[0], T[1], ctx(p, { season: 'summer' })).why, 'Past its season: clear it');
  const c = VERBS.clear(f, T[0], T[1], ctx(p)); assert.equal(c.ok, true); assert.equal(count(p.bag, 'compost'), 1);
  // rule 32: crops.graceDays is read
  const g = createFarm({ seed: 1, data }), k2 = idx(g, T[0], T[1]); VERBS.plant(g, T[0], T[1], ctx(p), 'radish_seed');
  night(g, withTune(data, 'crops.graceDays', 0), { nextSeason: 'summer' }); assert.equal(g.state[k2], STATE.spent);
});

test('a new player (every day watered, Farming 1, soil 60, no feed) harvests mostly Good', () => {
  const tally = [0, 0, 0, 0];
  for (let seed = 1; seed <= 12; seed++) {
    const f = createFarm({ seed, data }), p = farmer();
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { VERBS.till(f, F[0] + i, F[1] + j, ctx(p)); VERBS.plant(f, F[0] + i, F[1] + j, ctx(p), 'radish_seed'); }
    for (let d = 0; d < 4; d++) { for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) VERBS.water(f, F[0] + i, F[1] + j, ctx(p)); night(f); }
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) tally[qualityAt(f, idx(f, F[0] + i, F[1] + j), ctx(p))]++;
  }
  const n = tally.reduce((a, b) => a + b);
  assert.ok(tally[1] / n > 0.6, `Good ${tally}`); assert.equal(tally[3], 0);
  // a careless player (watered half the nights) lands mostly Fair; Prize feed + Farming 10 → Fine / Prize
  const f = createFarm({ seed: 5, data }), k = idx(f, T[0], T[1]), p = farmer();
  VERBS.plant(f, T[0], T[1], ctx(p), 'radish_seed'); f.nights[k] = 8; f.care[k] = 4;
  assert.ok(qualityAt(f, k, ctx(p)) <= 1);
  f.care[k] = 8; f.fert[k] = 3; f.soil[k] = 95;
  assert.ok(qualityAt(f, k, ctx(p, { farmingLevel: 10 })) >= 2);
  // rule 32: quality weights and bands are read
  f.fert[k] = 0; f.soil[k] = 60;
  assert.equal(qualityAt(f, k, ctx(p, { data: withTune(data, 'quality.good', 99) })), 0);
  assert.equal(qualityAt(f, k, ctx(p, { data: withTune(withTune(data, 'quality.waterWeight', 60), 'quality.random', 0) })), 2);
  assert.equal(qualityAt(f, k, ctx(p, { data: withTune(withTune(data, 'quality.soilWeight', 60), 'quality.random', 0) })), 2);
  assert.equal(qualityAt(f, k, ctx(p, { data: withTune(withTune(data, 'quality.levelWeight', 40), 'quality.random', 0) })), 3);
  assert.equal(qualityAt(f, k, ctx(p, { data: withTune(withTune(data, 'quality.random', 0), 'quality.prize', 56) })), 3);
});

test('soil: harvest costs, rotation, fallow, clover; untended tilled ground reverts (not in winter; sooner in a dry spell)', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), k = idx(f, T[0], T[1]);
  VERBS.plant(f, T[0], T[1], ctx(p), 'radish_seed'); f.growth[k] = 4;
  VERBS.harvest(f, T[0], T[1], ctx(p)); assert.equal(f.soil[k], 50);          // roots −10
  VERBS.plant(f, T[0], T[1], ctx(p), 'radish_seed'); assert.equal(f.soil[k], 45);  // same family again −5
  f.growth[k] = 4; VERBS.harvest(f, T[0], T[1], ctx(p));
  add(p.bag, data, 'spinach_seed', 0, 5);
  VERBS.plant(f, T[0], T[1], ctx(p), 'spinach_seed'); assert.equal(f.soil[k], 40);  // 35 + 5 different family
  // clover tilled in
  const g = createFarm({ seed: 1, data }), kk = idx(g, T[0] + 1, T[1]); add(p.bag, data, 'clover_seed', 0, 2);
  VERBS.plant(g, T[0] + 1, T[1], ctx(p), 'clover_seed'); g.growth[kk] = 7;
  assert.equal(VERBS.harvest(g, T[0] + 1, T[1], ctx(p)).why, 'Till clover in to feed the soil');
  assert.equal(VERBS.till(g, T[0] + 1, T[1], ctx(p)).ok, true); assert.equal(g.soil[kk], 95);
  // untended
  const h = createFarm({ seed: 1, data }), e = idx(h, T[0] + 2, T[1] + 2);
  for (let d = 0; d < 2; d++) night(h); assert.equal(h.ground[e], GROUND.tilled);
  night(h); assert.equal(h.ground[e], GROUND.grass);
  const w = createFarm({ seed: 1, data }); for (let d = 0; d < 9; d++) night(w, data, { season: 'winter', nextSeason: 'winter' }); assert.equal(w.ground[e], GROUND.tilled);
  const dry = createFarm({ seed: 1, data }); night(dry, data, { weatherKind: 'drought' }); assert.equal(dry.ground[e], GROUND.grass);
  const long = createFarm({ seed: 1, data }); for (let d = 0; d < 3; d++) night(long, withTune(data, 'crops.untendedRevertDays', 6)); assert.equal(long.ground[e], GROUND.tilled);
  const dry2 = createFarm({ seed: 1, data }); night(dry2, withTune(data, 'crops.droughtRevertDays', 4), { weatherKind: 'drought' }); assert.equal(dry2.ground[e], GROUND.tilled);
  const fal = createFarm({ seed: 1, data }); night(fal, withTune(data, 'soil.fallowPerDay', 9)); assert.equal(fal.soil[e], 69);
  const rot = createFarm({ seed: 1, data }), r = idx(rot, T[0], T[1]); rot.lastFam[r] = 2;
  VERBS.plant(rot, T[0], T[1], ctx(p, { data: withTune(data, 'soil.rotationBonus', 20) }), 'radish_seed'); assert.equal(rot.soil[r], 80);
  const same = createFarm({ seed: 1, data }); same.lastFam[r] = 1;
  VERBS.plant(same, T[0], T[1], ctx(p, { data: withTune(data, 'soil.sameFamilyPenalty', 20) }), 'radish_seed'); assert.equal(same.soil[r], 40);
  const cl = createFarm({ seed: 1, data }); VERBS.plant(cl, T[0], T[1], ctx(p), 'clover_seed'); cl.growth[r] = 7;
  VERBS.till(cl, T[0], T[1], ctx(p, { data: withTune(data, 'soil.clover', 10) })); assert.equal(cl.soil[r], 70);
  assert.equal(createFarm({ seed: 1, data: withTune(data, 'soil.startNew', 33) }).soil[idx(f, 150, 150)], 33);
});

test('fertiliser slots: quality feed and growth feed, one of each per tile; grow feed shortens the days', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), k = idx(f, T[0], T[1]);
  add(p.bag, data, 'compost', 0, 3);
  assert.equal(VERBS.fertilise(f, T[0], T[1], ctx(p), 'compost').ok, true); assert.equal(f.soil[k], 70);
  assert.equal(VERBS.fertilise(f, T[0], T[1], ctx(p), 'compost').why, 'Already fed');
  assert.equal(VERBS.fertilise(f, T[0], T[1], ctx(p), 'radish').why, 'That is not a fertiliser');
  if (data.items.quick_grow) {
    add(p.bag, data, 'quick_grow', 0, 1); add(p.bag, data, 'cauliflower_seed', 0, 1);
    VERBS.fertilise(f, T[0], T[1], ctx(p), 'quick_grow'); VERBS.plant(f, T[0], T[1], ctx(p), 'cauliflower_seed');
    for (let d = 0; d < 9; d++) { VERBS.water(f, T[0], T[1], ctx(p)); night(f); }
    assert.equal(isRipe(f, k, data), true, 'cauliflower 12 days − 25 % = 9');
  }
});

test('regrowers re-arm; trellis, giants, lucky doubles, heirlooms and volunteers read their chances', () => {
  const f = createFarm({ seed: 1, data }), p = farmer(), k = idx(f, T[0], T[1]);
  add(p.bag, data, 'strawberry_seed', 0, 1);
  VERBS.plant(f, T[0], T[1], ctx(p), 'strawberry_seed'); f.growth[k] = 8;
  assert.equal(VERBS.harvest(f, T[0], T[1], ctx(p)).ok, true); assert.equal(f.crop[k] > 0, true); assert.equal(f.growth[k], 4);
  for (let d = 0; d < 4; d++) { VERBS.water(f, T[0], T[1], ctx(p)); night(f); }
  assert.equal(isRipe(f, k, data), true);
  // giants: an always-watered ripe 3 × 3 of cabbage, chance 1 → a giant; chance 0 → never
  const giantFarm = chance => {
    const g = createFarm({ seed: 4, data }), gp = farmer(); add(gp.bag, data, 'cabbage_seed', 0, 9);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { VERBS.plant(g, T[0] + i, T[1] + j, ctx(gp), 'cabbage_seed'); }
    for (let d = 0; d < 11; d++) { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) VERBS.water(g, T[0] + i, T[1] + j, ctx(gp)); night(g, withTune(data, 'crops.giantChance', chance)); }
    return [g, gp];
  };
  const [g, gp] = giantFarm(1); assert.equal(g.giants.length, 1);
  const gh = VERBS.harvest(g, T[0] + 1, T[1] + 1, ctx(gp)); assert.equal(gh.giant, true); assert.ok(count(gp.bag, 'cabbage') >= 12);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) assert.equal(g.crop[idx(g, T[0] + i, T[1] + j)], 0);
  assert.equal(giantFarm(0)[0].giants.length, 0);
  // lucky doubles / heirlooms: chance 1 → always
  const y = (key, v) => { const h = createFarm({ seed: 2, data }), kk = idx(h, T[0], T[1]); VERBS.plant(h, T[0], T[1], ctx(farmer()), 'radish_seed'); h.growth[kk] = 4; return harvestYield(h, kk, ctx(farmer(), { data: withTune(withTune(data, 'crops.doubleChance', 0), key, v) })); };
  assert.equal(y('crops.doubleChance', 1).n, 2);
  assert.equal(y('crops.heirloomChance', 1).items[0].item, 'radish_heirloom');
  assert.equal(y('crops.heirloomChance', 0).items[0].item, 'radish');
  // volunteers at a season start
  const v = createFarm({ seed: 1, data });
  assert.equal(seasonStart(v, { data: withTune(data, 'crops.volunteerChance', 1), season: 'summer', rng: createRng(3) }), 9);
  assert.equal(seasonStart(createFarm({ seed: 1, data }), { data: withTune(data, 'crops.volunteerChance', 0), season: 'summer', rng: createRng(3) }), 0);
});

test('heatwave: watered once is thirsty (−3); watered again after 14:00 +2 on fruiting crops', () => {
  const f = createFarm({ seed: 1, data }), p = farmer();
  add(p.bag, data, 'tomato_seed', 0, 2);
  const a = idx(f, T[0], T[1]), b = idx(f, T[0] + 1, T[1]);
  const c = ctx(p, { season: 'summer', weatherKind: 'heatwave' });
  VERBS.plant(f, T[0], T[1], c, 'tomato_seed'); VERBS.plant(f, T[0] + 1, T[1], c, 'tomato_seed');
  VERBS.water(f, T[0], T[1], { ...c, minute: 480 }); VERBS.water(f, T[0] + 1, T[1], { ...c, minute: 480 });
  assert.equal(VERBS.water(f, T[0] + 1, T[1], { ...c, minute: 900 }).ok, true);
  night(f, data, { season: 'summer', nextSeason: 'summer', weatherKind: 'heatwave' });
  assert.equal(f.heat[a], -3); assert.equal(f.heat[b], 2);
});
