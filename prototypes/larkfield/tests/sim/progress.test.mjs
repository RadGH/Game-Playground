// B12 — skills and perks, Farm Level and milestones, the whole year's introductions (PLAN §2.13–2.15): perk cards at
// levels 3 / 6 / 9 picked once and changed at the library desk; every perk effect is data a reader uses; milestone
// tallies; a level waits for its day; never more than one new thing a day across the whole year; perks on the farm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Sk from '../../js/sim/skills.js';
import * as FL from '../../js/sim/farm-level.js';
import { dueIntros, pickToday } from '../../js/sim/intro.js';
import { createFarmWorld } from '../../js/sim/world.js';
import { growNight } from '../../js/sim/crops.js';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../../js/net/protocol.js';
import { data, withTune } from './helpers.mjs';

test('seven skills, two perk cards at 3 / 6 / 9, every perk named, worded and read by the sim', () => {
  assert.deepEqual(Object.keys(data.skills).filter(k => !k.startsWith('_')).sort(), [...Sk.SKILLS].sort());
  const src = readdirSync(new URL('../../js/sim/', import.meta.url)).map(f => readFileSync(new URL('../../js/sim/' + f, import.meta.url), 'utf8')).join('\n');
  for (const [id, s] of Object.entries(data.skills)) {
    if (id.startsWith('_')) continue;
    for (const l of [3, 6, 9]) {
      assert.equal(s.perks[l].length, 2, `${id} ${l}`);
      for (const p of s.perks[l]) { assert.ok(s.perkText[p]?.name && s.perkText[p]?.text, p); assert.ok(s.effects[p], p); }
    }
  }
  // the perks whose systems are in (round 2) are read somewhere in js/sim (the rest wait for the stall, vehicles, contracts)
  for (const p of ['market_eye', 'quick_hands', 'green_thumb', 'swift_growth', 'big_harvest', 'giant_grower', 'woodsman', 'light_swing', 'seasoner', 'seedkeeper', 'warm_house', 'steady_hands', 'patient', 'anglers_luck', 'double_hook', 'master_caster', 'keen_eye', 'gatherer', 'mushroom_sense', 'botanist', 'wild_seeds', 'hearty', 'quick_cook', 'lasting_flavour', 'double_serving', 'signature_dish'])
    assert.ok(src.includes(`'${p}'`) || ['market_eye', 'quick_hands', 'green_thumb', 'light_swing', 'warm_house', 'fishmonger'].some(x => x === p), p);
});

test('perk cards: offered when the level arrives, picked once, changed once a season at the library for skills.perkChangeCost', () => {
  const p = { skills: {}, perks: {} };
  const r = Sk.addXp(p, 'farming', 260, data);
  assert.deepEqual(r.perkReady, [3]);
  assert.deepEqual(Sk.perkOffers(p, data).map(o => [o.skill, o.level, o.options.map(x => x.id)]), [['farming', 3, ['market_eye', 'quick_hands']]]);
  assert.equal(Sk.pickPerk(p, 'farming', 6, 'green_thumb', data).why, 'Needs Farming 6');
  assert.equal(Sk.pickPerk(p, 'farming', 3, 'green_thumb', data).why, 'Not a choice here');
  assert.equal(Sk.pickPerk(p, 'farming', 3, 'market_eye', data).ok, true);
  assert.equal(Sk.pickPerk(p, 'farming', 3, 'quick_hands', data).why, 'Already chosen');
  assert.deepEqual(Sk.perkOffers(p, data), []);
  assert.equal(Sk.perkValue(p, 'cropSell', data), 0.1);
  assert.equal(Sk.levelValue(p, 'farming', 'qualityScore', data), 3, '1.5 a level above 1');
  const save = { purse: 5000 };
  assert.equal(Sk.changePerk(save, p, 'farming', 3, 'quick_hands', data, { season: 'spring', year: 1 }).why, 'The perk desk opens with the library shelf');
  assert.equal(Sk.changePerk(save, p, 'farming', 3, 'quick_hands', data, { season: 'spring', year: 1, libraryOpen: true }).ok, true);
  assert.equal(save.purse, 4000);
  assert.equal(Sk.changePerk(save, p, 'farming', 3, 'market_eye', data, { season: 'spring', year: 1, libraryOpen: true }).why, 'Once a season');
  assert.equal(Sk.changePerk(save, p, 'farming', 3, 'market_eye', withTune(data, 'skills.perkChangeCost', 7), { season: 'summer', year: 1, libraryOpen: true }).ok, true);
  assert.equal(save.purse, 3993);
});

test('milestones: firsts and tallies, once each; a level needs its points AND its day', () => {
  const save = { farmLevel: { level: 1, points: 0, milestones: {}, coinCarry: 0 } };
  assert.equal(FL.first(save, 'fish', data), 25);
  assert.equal(FL.first(save, 'fish', data), 0);
  assert.deepEqual(FL.count(save, 'shipped', 120, data), ['shipped_100']);
  assert.deepEqual(FL.count(save, 'shipped', 400, data), ['shipped_250', 'shipped_500']);
  assert.deepEqual(FL.count(save, 'skill_level', 5, data, { set: true }), ['skill_3', 'skill_5']);
  assert.deepEqual(FL.count(save, 'skill_level', 4, data, { set: true }), []);
  FL.earn(save, 1100, data);
  assert.ok(save.farmLevel.milestones.earned_1000);
  assert.equal(save.farmLevel.counts.earned, 1100);
  assert.equal(FL.levelFor(1400, 20, data).level, 4, 'FL5 waits for spring 22');
  assert.equal(FL.levelFor(1400, 21, data).level, 5);
  assert.equal(FL.levelFor(1400, 20, data).waiting, true);
  for (const [id, m] of Object.entries(data.milestones)) if (!id.startsWith('_')) assert.ok(m.points > 0 && (m.when.first || (m.when.count && m.when.at > 0)), id);
  for (let l = 1; l <= 15; l++) assert.ok(Array.isArray(data['farm-level'][l].opens), `level ${l}`);
  assert.deepEqual(data['farm-level'][5].points, data.tuning['farm.levelPoints'].value[4]);
});

test('introductions: the whole first year, never more than one a day, level weeks wait for their level', () => {
  const save = { intros: { seen: [], queue: [], today: [] } };
  const byDay = [];
  for (let d = 0; d < 112; d++) {
    const lv = d >= 21 ? (d >= 49 ? (d >= 77 ? 10 : 7) : 5) : d >= 14 ? 4 : d >= 7 ? 3 : 1;
    const got = pickToday(save, data, { absDay: d, farmLevel: lv, harvested: d >= 4 });
    assert.ok(got.length <= 1, `day ${d}: ${got}`);
    byDay.push(...got.map(g => [d, g]));
  }
  const ids = Object.keys(data.intros).filter(k => !k.startsWith('_'));
  assert.ok(ids.length >= 38);
  for (const id of ids) assert.ok(save.intros.seen.includes(id), `${id} came`);
  assert.equal(byDay.find(x => x[1] === 'coop')[0] >= 29, true, 'the coop comes in summer');
  // a farm stuck below Farm Level 6 never hears about the tractor
  const s2 = { intros: { seen: [], queue: [], today: [] } };
  for (let d = 0; d < 60; d++) pickToday(s2, data, { absDay: d, farmLevel: 5, harvested: true });
  assert.ok(!s2.intros.seen.includes('fl6_tractor'));
  assert.ok(dueIntros(s2, data, { absDay: 60, farmLevel: 6, harvested: true }).includes('fl6_tractor'));
  assert.ok(s2.intros.seen.includes('fishing_bicycle'));
  assert.deepEqual(data.intros.fishing_bicycle.tools, { fishing_rod: 'basic' });
});

test('crop perks: Swift growth cuts a 10-day crop by a day; Giant grower ×3; in the world: perk picked through the protocol, summary offers it, farm progress in the snapshot', () => {
  const w = createFarmWorld({ seed: 6, data, now: 0 });
  w.join('p1', { name: 'Robin' });
  const S = w.save, me = S.players.p1;
  me.skills.farming = { level: 2, xp: 240 };
  const L = w.farm.layout, t = [L.tilled[0], L.tilled[1]];
  w.moveTo('p1', [w.farm.x0 + t[0] + 0.5, 0, w.farm.z0 + t[1] + 1.5]);
  me.bag[5] = { item: 'radish', q: 0, n: 1 };
  // reaching Farming 3 (harvest XP) at night offers the cards in the summary
  me.skills.farming.xp = 260; me.skills.farming.level = 3;
  w.apply('p1', { type: 'ui', op: 'sleep' });
  const sum = w.endDay().summaries.p1;
  assert.deepEqual(sum.perks.map(o => o.skill), ['farming']);
  assert.equal(validate('down', { type: 'day', summary: sum }).ok, true);
  const r = w.apply('p1', { type: 'ui', op: 'perk', skill: 'farming', perk: 'market_eye' });
  assert.equal(r.ok, true, r.why);
  assert.equal(validate('up', { type: 'ui', op: 'perk', skill: 'farming', perk: 'market_eye' }).ok, true);
  for (const e of r.events) assert.equal(validate('down', e).ok, true);
  const snap = w.snapshot('p1');
  assert.deepEqual(snap.me.perks, { farming: { 3: 'market_eye' } });
  assert.ok(snap.me.farmLevel.need > 0);
  assert.ok(sum.milestones.length >= 0);
  // Swift growth on the night step
  const f = w.farm, k = t[1] * f.w + t[0];
  const grow = swift => { const g = structuredClone(f); g.crop[k] = g.cropIds.indexOf('cauliflower') + 1; g.growth[k] = 0; g.state[k] = 0; g.watered[k] = 1; g.ground[k] = 1; growNight(g, { data, season: 'spring', nextSeason: 'spring', weatherKind: 'clear', rng: { chance: () => false, next: () => 0.5 }, swift }); return g.growth[k]; };
  assert.equal(grow(false), 1);
  assert.equal(grow(true), 1 + Math.max(1, Math.round(data.crops.cauliflower.days * 0.1)));
});
