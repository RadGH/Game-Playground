// H10 — towns and quotas (docs/haulroad.md §4.2, §12; checklist H10). The rules are the sim's (js/sim/towns.js):
//  - data: every tier's building sites are the House Kit preset's lots that open at that tier (the Landing = frontier-town,
//    villages = farming-village, the outpost = frontier-camp); every service stands on a lot (or a piece) of its preset;
//    every priced good is an item; the other towns' lists are the Landing's × 0.6;
//  - a full list starts its sites (3 at once, a stage every 45 s), the services open after the last stage (not before);
//  - hand-ins: from the bag at the board, from a vehicle of yours parked near it; partial deliveries; refusals in words;
//  - discount math (tier, the weekly ask's week, the exchange), sell bonuses (the Landing's logs, a village's hides);
//  - stock: buying uses it up, it refills the next game day, more stock at higher tiers;
//  - the weekly ask never takes anything (missed: credits, bag and list untouched); met: bonus + next week's discount;
//  - part sets open by the Landing's tier in a normal world (machines, steel tools, roads, vehicles, modules, materials);
//  - time jumps (catch-up) give the same town as small steps; old saves load; the clinic wakes you with no bed;
//  - the pacing check: every list takes 10-40 minutes of the best method at that tier (js/sim/pacing.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, loadData, ofType, refusal, knob } from './helpers.mjs';
import { add, count } from '../js/sim/bag.js';
import { listFor, buyUnit, sellUnit, buyTotal, discountOf, stockFull, marketOf, servicesOpen, tierDef } from '../js/sim/towns.js';
import { listMinutes } from '../js/sim/pacing.js';
import { exportSave, importSave } from '../js/sim/save.js';
import { itemOf } from '../js/sim/items.js';
import { REASON_TEXT } from '../js/sim/text.js';

const HK = JSON.parse(readFileSync(new URL('../../../housekit/data/settlements.json', import.meta.url), 'utf8'));
const MIN = 60000;

/** Where the towns stand in the tests: the Landing's board at the origin, each service 10 m apart along x. */
function placesFor(data) {
  const svc = kind => Object.fromEntries(data.towns.kinds[kind].tiers.flatMap(t => t.services || []).map((s, i) => [s, [10 + i * 10, 0, 0]]));
  return {
    landing: { kind: 'landing', name: 'The Landing', board: [0, 0, 0], services: svc('landing') },
    town2: { kind: 'village', name: 'Pine Ford', board: [2000, 0, 0], services: Object.fromEntries(Object.entries(svc('village')).map(([k, v]) => [k, [v[0] + 2000, 0, 0]])) },
    town1: { kind: 'outpost', name: 'Glass Camp', board: [-3000, 0, 0], services: Object.fromEntries(Object.entries(svc('outpost')).map(([k, v]) => [k, [v[0] - 3000, 0, 0]])) },
  };
}
function world({ debug = true, data = loadData() } = {}) {
  const run = setup({ data, debug, places: placesFor(data) });
  run.do('tick');
  return run;
}
const give = (run, g, n) => add(run.data, run.p.bag, g, n);
const stand = (run, at) => run.do('move', { at });
const svcAt = (run, town, s) => run.state.world.places[town].services[s];
/** Hand in a tier's whole list at the Landing. */
function fillList(run, town = 'landing') {
  const T = run.state.towns[town], need = listFor(run.data, T.kind, T.tier + 1);
  for (const [g, n] of Object.entries(need)) give(run, g, n - (T.given[g] || 0));
  stand(run, run.state.world.places[town].board);
  return run.do('townDeliver', { town, from: 'bag' });
}

test('data: sites = the House Kit lots of each tier; services stand on their preset; goods priced are items; other towns ×0.6', () => {
  const data = loadData();
  for (const [kind, K] of Object.entries(data.towns.kinds)) {
    const P = HK.presets[K.preset]; assert.ok(P, `${kind}: preset ${K.preset}`);
    assert.equal(P.tiers, K.tiers.length, `${kind}: ${K.tiers.length} tiers like the preset`);
    const lots = new Set(P.lots.map(l => l.id)), props = new Set((P.props || []).map(p => p[0]));
    assert.ok(lots.has(K.board), `${kind}: the board stands at ${K.board}`);
    assert.ok(P.lots.find(l => l.id === K.board).anchors?.some(a => a.type === 'notice' || a.type === 'work'), `${kind}: its board lot has a notice spot`);
    for (const t of K.tiers) {
      const want = P.lots.filter(l => (l.opens ?? 1) === t.tier).map(l => l.id).sort();
      if (t.tier > 1) assert.deepEqual([...t.sites].sort(), want, `${kind} tier ${t.tier}: sites = the lots that open then`);
      for (const s of t.services || []) {
        const S = data.towns.services[s]; assert.ok(S, `${kind}: service ${s}`);
        assert.ok(S.lot ? lots.has(S.lot) : props.has(S.prop), `${kind}: ${s} stands on ${S.lot || S.prop}`);
        if (S.lot && t.tier > 1) assert.ok(t.sites.includes(S.lot), `${kind} tier ${t.tier}: ${s} is one of the tier's sites`);
        for (const v of S.vehicles || []) assert.ok(data.vehicles.kinds[v], v);
      }
    }
  }
  for (const g of Object.keys(data.towns.prices)) assert.ok(itemOf(data, g), `priced ${g} is an item`);
  for (const m of Object.values(data.towns.market)) for (const g of [...m.buys, ...m.sells]) assert.ok(data.towns.prices[g] != null, `market ${g} has a price`);
  for (const S of Object.values(data.towns.services)) for (const g of [...(Array.isArray(S.market?.sells) ? S.market.sells : []), ...(Array.isArray(S.market?.buys) ? S.market.buys : [])]) assert.ok(data.towns.prices[g] != null, `${S.name}: ${g} has a price`);
  // the other towns: the Landing's list for the same tier × 0.6
  assert.deepEqual(listFor(data, 'village', 2), { log: 60, stone: 36, iron_ore: 12 });
  assert.deepEqual(listFor(data, 'outpost', 3), { plank: 180, stone_block: 90, iron_bar: 48, hide: 12 });
  assert.equal(listFor(data, 'village', 4), null, 'villages stop at tier 3');
  for (const k of ['noTown', 'noService', 'serviceClosed', 'townBuilding', 'nothingWanted', 'vehicleTooFar', 'notSold', 'notBought', 'noStock']) assert.ok(REASON_TEXT[k], k);
});

test('a full list starts its sites: 3 at once, a stage every 45 s; services open after the last stage, not before', () => {
  const run = world();
  const L = () => run.state.towns.landing;
  // a part of the list: counted, nothing starts
  give(run, 'log', 30); stand(run, [0, 0, 0]);
  let ev = run.do('townDeliver', { town: 'landing', from: 'bag' });
  assert.deepEqual(ofType(ev, 'delivered')[0].list, { log: 30 });
  assert.equal(L().given.log, 30); assert.equal(L().build, null);
  // too far from the board
  give(run, 'stone', 5); stand(run, [20, 0, 0]);
  assert.equal(refusal(run.do('townDeliver', { town: 'landing', from: 'bag' })), 'tooFar');
  // the rest: the list is full, four sites, three go up at once, the fourth waits
  ev = fillList(run);
  const b = ofType(ev, 'townBuilding')[0];
  assert.deepEqual(b.sites, ['workshop', 'mill-shed', 'home-4', 'home-5']);
  assert.equal(ofType(ev, 'siteStarted').length, 3);
  assert.equal(L().tier, 1); assert.equal(L().build.tier, 2); assert.deepEqual(L().given, {});
  assert.equal(count(run.p.bag, 'log'), 0, 'the list took exactly what it needed');
  const t0 = run.now, stage = 45000;
  const st = id => L().build?.sites[id]?.stage;
  run.now = t0 + stage - 1; run.do('tick'); assert.equal(st('workshop'), 1);
  run.now = t0 + stage; ev = run.do('tick'); assert.equal(st('workshop'), 2); assert.ok(ofType(ev, 'siteStage').length >= 3);
  run.now = t0 + 3 * stage; run.do('tick'); assert.equal(st('workshop'), 4); assert.equal(st('home-5'), undefined, 'the fourth waits');
  // a service that is not finished is closed
  stand(run, svcAt(run, 'landing', 'workshop'));
  assert.equal(refusal(run.do('townBuy', { town: 'landing', service: 'workshop', item: 'fittings', n: 1 })), 'serviceClosed');
  // stage 5 = finished: three done at 180 s, the fourth starts then
  run.now = t0 + 4 * stage; ev = run.do('tick');
  assert.equal(ofType(ev, 'siteDone').length, 3); assert.equal(st('home-5'), 1); assert.equal(L().build.sites['home-5'].startedAt, t0 + 4 * stage);
  assert.equal(L().tier, 1, 'not reached until the last site is finished');
  run.now = t0 + 8 * stage - 1; run.do('tick'); assert.equal(L().tier, 1); assert.equal(st('home-5'), 4);
  run.now = t0 + 8 * stage; ev = run.do('tick');
  assert.equal(L().tier, 2); assert.equal(L().build, null);
  assert.deepEqual(ofType(ev, 'tierDone').map(e => [e.tier, e.name]), [[2, 'Camp']]);
  assert.deepEqual(ofType(ev, 'serviceOpened').map(e => e.service), ['workshop', 'mill-shed']);
  // now open
  run.do('grantCredits', { n: 500 });
  ev = run.do('townBuy', { town: 'landing', service: 'workshop', item: 'fittings', n: 2 });
  assert.equal(ofType(ev, 'bought').length, 1, JSON.stringify(ev));
  // the tier took about 4-8 minutes (design §12.1): 4 sites → two rounds of 3 minutes
  assert.equal((8 * stage) / MIN, 6);
});

test('a time jump gives the same town as small steps (sites, tier, services)', () => {
  const a = world(), b = world();
  fillList(a); fillList(b);
  const t0 = a.now;
  for (let t = 0; t <= 9 * MIN; t += 1000) { a.now = t0 + t; a.do('tick'); }
  b.now = t0 + 9 * MIN; b.do('tick');
  assert.deepEqual(a.state.towns.landing, b.state.towns.landing);
  // tier 3: eight sites, three rounds
  fillList(a); const t1 = a.now;
  a.now = t1 + 12 * 45000 - 1; a.do('tick'); assert.equal(a.state.towns.landing.tier, 2);
  a.now = t1 + 12 * 45000; const ev = a.do('tick'); assert.equal(a.state.towns.landing.tier, 3);
  assert.deepEqual(ofType(ev, 'serviceOpened').map(e => e.service), ['garage', 'fuel-stop', 'survey-office', 'haulers-depot']);
});

test('hand in from a vehicle parked near the board; too far is refused; nothing wanted is refused', () => {
  const run = world();
  run.do('grantVehicle', { kind: 'jeep', at: [12, 0, 0], yaw: 0 });
  const v = Object.keys(run.state.vehicles)[0];
  const cargo = () => run.state.containers[v].slots;          // (each command returns a new state)
  add(run.data, cargo(), 'log', 100); add(run.data, cargo(), 'stone', 60); add(run.data, cargo(), 'plank', 10);
  stand(run, [1, 0, 0]);
  let ev = run.do('townDeliver', { town: 'landing', from: v });
  assert.deepEqual(ofType(ev, 'delivered')[0].list, { log: 100, stone: 60 });
  assert.equal(count(cargo(), 'plank'), 10, 'what the list does not take stays in the cargo');
  assert.equal(refusal(run.do('townDeliver', { town: 'landing', from: v })), 'nothingWanted');
  run.state.vehicles[v].at = [60, 0, 0]; run.state.containers[v].at = [60, 0, 0];
  add(run.data, cargo(), 'iron_ore', 20);
  assert.equal(refusal(run.do('townDeliver', { town: 'landing', from: v })), 'vehicleTooFar');
  run.state.vehicles[v].at = [20, 0, 0];
  ev = run.do('townDeliver', { town: 'landing', from: v });
  assert.equal(ofType(ev, 'townBuilding').length, 1);
  // while it builds, the list is closed
  give(run, 'plank', 5);
  assert.equal(refusal(run.do('townDeliver', { town: 'landing', from: 'bag' })), 'townBuilding');
});

test('discount math: buy = sell × 2.5 × (1 − discount); tier, the ask\'s week and the exchange add up; sell bonuses', () => {
  const data = loadData();
  const T = (kind, tier, extra = {}) => ({ kind, tier, given: {}, build: null, stock: {}, stockDay: -1, ask: null, bonusWeek: null, ...extra });
  assert.equal(buyUnit(data, T('landing', 1), 'trading-post', 'log', 0), 7.5);
  assert.equal(buyUnit(data, T('landing', 2), 'trading-post', 'log', 0), 7.13);            // 3 × 2.5 × 0.95 = 7.125
  assert.equal(buyTotal(data, T('landing', 2), 'trading-post', 'log', 3, 0), 22);          // 21.375 rounds up
  assert.equal(buyUnit(data, T('landing', 3), 'trading-post', 'iron_bar', 0), 20.25);      // 9 × 2.5 × 0.9
  assert.equal(discountOf(data, T('landing', 5), 'exchange', 0), 0.25);                    // 20 % + the exchange's 5 %
  // the weekly ask met: +5 % during the next week only (a week = 7 days × 40 min)
  const week = 7 * 40 * MIN;
  const t = T('landing', 2, { bonusWeek: 1 });
  assert.equal(discountOf(data, t, 'trading-post', 0), 0.05);
  assert.ok(Math.abs(discountOf(data, t, 'trading-post', week + 1) - 0.1) < 1e-9);
  assert.equal(discountOf(data, t, 'trading-post', 2 * week + 1), 0.05);
  // sell: the Landing's Camp pays 10 % more for logs; a village 25 % more for hides; the camp for Lumite
  assert.equal(sellUnit(data, T('landing', 1), 'log'), 3);
  assert.equal(sellUnit(data, T('landing', 2), 'log'), 3.3);
  assert.equal(sellUnit(data, T('village', 1), 'hide'), 10);
  assert.equal(sellUnit(data, T('outpost', 1), 'lumite'), 50);
  // a knob moves it (lessons 32)
  assert.equal(buyUnit(knob(data, { 'town.buyMarkup': 3 }), T('landing', 1), 'trading-post', 'log', 0), 9);
  // the market by tier: a tier-1 Landing buys raw goods and planks only
  const m1 = marketOf(data, T('landing', 1), 'trading-post');
  assert.ok(m1.buys.includes('plank') && !m1.buys.includes('iron_bar'));
  assert.ok(marketOf(data, T('landing', 2), 'trading-post').buys.includes('iron_bar'));
  assert.equal(marketOf(data, T('landing', 5), 'exchange').sells.length, Object.keys(data.towns.prices).length);
  // steel tools at the outfitter only from the Camp
  assert.ok(!marketOf(data, T('landing', 1), 'outfitter').sells.includes('steel_axe'));
  assert.ok(marketOf(data, T('landing', 2), 'outfitter').sells.includes('steel_axe'));
});

test('buy and sell in the sim: credits, bag, refusals; the stock runs out and refills the next game day', () => {
  const run = world();
  const tp = svcAt(run, 'landing', 'trading-post');
  stand(run, tp);
  const credits0 = run.p.credits;
  let ev = run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'hide', n: 2 });
  assert.equal(ofType(ev, 'bought')[0].paid, 40); assert.equal(run.p.credits, credits0 - 40); assert.equal(count(run.p.bag, 'hide'), 2);
  assert.equal(refusal(run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'iron_bar', n: 1 })), 'notSold');
  give(run, 'log', 10);
  ev = run.do('townSell', { town: 'landing', service: 'trading-post', item: 'log', n: 10 });
  assert.equal(ofType(ev, 'sold')[0].got, 30); assert.equal(count(run.p.bag, 'log'), 0);
  assert.equal(refusal(run.do('townSell', { town: 'landing', service: 'trading-post', item: 'log', n: 1 })), 'needGoods');
  give(run, 'iron_bar', 1);
  assert.equal(refusal(run.do('townSell', { town: 'landing', service: 'trading-post', item: 'iron_bar', n: 1 })), 'notBought');
  // the stock: 100 stone a day at tier 1
  const full = stockFull(run.data, run.state.towns.landing, 'stone');
  assert.equal(full, 100);
  run.do('grantCredits', { n: 5000 });
  ev = run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'stone', n: 50 });
  assert.equal(ofType(ev, 'bought').length, 1);
  run.do('bagDrop', { i: run.p.bag.findIndex(s => s?.item === 'stone') });
  run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'stone', n: 50 });
  run.do('bagDrop', { i: run.p.bag.findIndex(s => s?.item === 'stone') });
  assert.equal(refusal(run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'stone', n: 1 })), 'noStock');
  // the next game day (40 min of play): full again
  run.now = 40 * MIN; run.do('tick');
  ev = run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'stone', n: 50 });
  assert.equal(ofType(ev, 'bought').length, 1, JSON.stringify(ev));
  // more stock at a higher tier (× 1.25 at the Camp)
  run.do('grantTown', { town: 'landing', tier: 2 });
  assert.equal(stockFull(run.data, run.state.towns.landing, 'stone'), 125);
  // too far from the service
  stand(run, [tp[0] + 30, 0, 0]);
  assert.equal(refusal(run.do('townBuy', { town: 'landing', service: 'trading-post', item: 'stone', n: 1 })), 'tooFar');
});

test('the weekly ask never takes anything: missed = nothing changes; met = bonus credits and next week\'s discount', () => {
  const run = world();
  run.do('grantTown', { town: 'landing', tier: 2 });
  let ev = run.do('tick');
  const L = () => run.state.towns.landing;
  assert.ok(L().ask, 'the ask starts at the Camp'); assert.equal(L().ask.week, 0);
  // carry goods the ask wants, never hand them in: a week passes
  for (const [g, n] of Object.entries(L().ask.needs)) give(run, g, n);
  const bag = JSON.stringify(run.p.bag), credits = run.p.credits, given = JSON.stringify(L().given);
  const week = 7 * 40 * MIN;
  run.now = week; ev = run.do('tick');
  assert.equal(ofType(ev, 'askMissed').length, 1);
  assert.equal(JSON.stringify(run.p.bag), bag, 'the bag is untouched'); assert.equal(run.p.credits, credits, 'no credits taken');
  assert.equal(JSON.stringify(L().given), given); assert.equal(L().bonusWeek, null, 'no discount lost or gained');
  assert.equal(discountOf(run.data, L(), 'trading-post', run.now), 0.05, 'the tier discount stays');
  assert.equal(L().ask.week, 1, 'a new ask for the new week');
  // meet the new one (the list of tier 3 takes its share first: keep the list closed by building)
  L().build = { tier: 3, queue: [], sites: { garage: { stage: 1, startedAt: run.now, done: false } }, startedAt: run.now };
  for (const [g, n] of Object.entries(L().ask.needs)) give(run, g, n);
  stand(run, [0, 0, 0]);
  const c0 = run.p.credits;
  ev = run.do('townDeliver', { town: 'landing', from: 'bag' });
  const met = ofType(ev, 'askMet')[0];
  assert.ok(met, JSON.stringify(ev)); assert.equal(met.bonus, 200); assert.equal(run.p.credits, c0 + 200);
  assert.equal(L().bonusWeek, 2);
  assert.equal(discountOf(run.data, L(), 'trading-post', run.now), 0.05, 'not this week');
  assert.ok(Math.abs(discountOf(run.data, L(), 'trading-post', 2 * week) - 0.1) < 1e-9, 'next week: +5 %');
  assert.equal(refusal(run.do('townDeliver', { town: 'landing', from: 'bag' })), 'townBuilding', 'a met ask takes nothing more');
});

test('a normal world: part sets open with the Landing\'s tier (machines, steel tools, roads, vehicles, modules, materials)', () => {
  const run = world({ debug: false });
  stand(run, [3, 0, 3]);
  give(run, 'plank', 50); give(run, 'stone', 50); give(run, 'iron_ore', 10);
  assert.equal(refusal(run.do('place', { kind: 'sawmill', at: [5, 0, 5], yaw: 0, patch: null })), 'tierLocked');
  assert.equal(refusal(run.do('road', { surface: 'dirt', pts: [0, 0, 0, 20, 0, 0] })), 'tierLocked');
  assert.equal(refusal(run.do('build', { at: [8, 0, 8], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'stone'] })), 'tierLocked');
  run.p.credits = 5000;
  stand(run, svcAt(run, 'landing', 'bike-rack'));
  assert.equal(ofType(run.do('vehicleBuy', { kind: 'bicycle', service: 'bike-rack' }), 'vehicleAdded').length, 1, 'the bike rack sells bicycles at tier 1');
  assert.equal(refusal(run.do('vehicleBuy', { kind: 'motorbike', service: 'bike-rack' })), 'notSold');
  stand(run, svcAt(run, 'landing', 'workshop'));
  assert.equal(refusal(run.do('vehicleBuy', { kind: 'motorbike', service: 'workshop' })), 'serviceClosed');
  // grow the Landing to the Camp for real: the list, then the sites
  fillList(run); run.now += 6 * MIN; run.do('tick');
  assert.equal(run.state.towns.landing.tier, 2);
  stand(run, [3, 0, 3]);
  const placed = run.do('place', { kind: 'sawmill', at: [5, 0, 5], yaw: 0, patch: null });
  assert.notEqual(refusal(placed), 'tierLocked');
  stand(run, svcAt(run, 'landing', 'workshop'));
  assert.equal(ofType(run.do('vehicleBuy', { kind: 'motorbike', service: 'workshop' }), 'vehicleAdded').length, 1);
  assert.equal(refusal(run.do('build', { at: [8, 0, 8], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'stone'] })), 'tierLocked', 'stone pieces wait for tier 3');
  assert.deepEqual(servicesOpen(run.data, run.state.towns.landing), ['trading-post', 'outfitter', 'bike-rack', 'workshop', 'mill-shed']);
});

test('the other towns grow on their own lists (×0.6) and pay their specialty', () => {
  const run = world();
  const V = () => run.state.towns.town2;
  assert.equal(V().tier, 1); assert.equal(V().kind, 'village');
  let ev = fillList(run, 'town2');
  assert.deepEqual(ofType(ev, 'townBuilding')[0].sites, ['feed-store', 'clinic', 'home-4', 'home-5']);
  run.now += 6 * MIN; ev = run.do('tick');
  assert.equal(V().tier, 2); assert.equal(run.state.towns.landing.tier, 1, 'the Landing did not grow');
  assert.deepEqual(ofType(ev, 'serviceOpened').map(e => e.service), ['feed-store']);
  give(run, 'hide', 4); stand(run, svcAt(run, 'town2', 'feed-store'));
  assert.equal(ofType(run.do('townSell', { town: 'town2', service: 'feed-store', item: 'hide', n: 4 }), 'sold')[0].got, 40);
  // the fuel station sells fuel cans from the start (its tier 1)
  stand(run, svcAt(run, 'town2', 'fuel-station'));
  run.do('grantCredits', { n: 100 });
  assert.equal(ofType(run.do('townBuy', { town: 'town2', service: 'fuel-station', item: 'fuel_can', n: 1 }), 'bought').length, 1);
});

test('saves: towns round-trip; a pre-H10 save ({ tier, given }) loads; the clinic wakes you once it is open', () => {
  const run = world();
  fillList(run); run.now += 60000; run.do('tick');
  const back = importSave(run.data, exportSave(run.state, { savedAt: 1 }));
  assert.deepEqual(back.towns, run.state.towns); assert.deepEqual(back.world.places, run.state.world.places);
  // an H8 save: the town was { tier, given }
  const old = JSON.parse(exportSave(run.state, { savedAt: 1 }));
  old.state.towns = { landing: { tier: 1, given: { log: 7 } } }; delete old.state.world.places;
  const s2 = importSave(run.data, JSON.stringify(old));
  const r2 = setup({ data: run.data }); r2.state = s2; r2.now = s2.clock.now; r2.do('tick');
  assert.equal(r2.state.towns.landing.tier, 1); assert.equal(r2.state.towns.landing.given.log, 7); assert.equal(r2.state.towns.landing.kind, 'landing');
  // the clinic: a tier-4 Landing wakes a player with no bed at its door
  run.do('grantTown', { town: 'landing', tier: 4 });
  run.do('die'); run.now += 9000;
  const woke = ofType(run.do('tick'), 'woke')[0];
  assert.equal(woke.where, 'clinic'); assert.deepEqual(woke.at, svcAt(run, 'landing', 'clinic'));
});

test('pacing: every list takes 10-40 minutes of the best method at that tier', () => {
  const data = loadData(), out = [];
  for (const [kind, K] of Object.entries(data.towns.kinds)) for (let t = 2; t <= K.tiers.length; t++) {
    const r = listMinutes(data, kind, t, kind === 'landing' ? {} : { townMetres: data.towns.pacing.townMetres[kind] });
    out.push(`${kind} ${t}: ${r.minutes.toFixed(1)} min (active ${r.active.toFixed(1)}, machines ${r.machine.toFixed(1)}, haul ${(r.haul + r.far).toFixed(1)}, ${r.carrier})`);
    assert.ok(r.minutes >= 10 && r.minutes <= 40, `${kind} tier ${t}: ${r.minutes.toFixed(1)} min`);
    assert.ok(Number.isFinite(r.active), `${kind} tier ${t}: every good has a way`);
  }
  console.log('# pacing\n# ' + out.join('\n# '));
  // the model reads the game's numbers: a slower hand axe makes the first list longer
  const slow = listMinutes(knob(data, { 'tool.handAxe.swing': 1.8 }), 'landing', 2).minutes;
  assert.ok(slow > listMinutes(data, 'landing', 2).minutes + 1);
});

test('the realm: the Landing is the frontier town, two villages and the frontier camp grow; boards and doors stand in each town; an older save moves to the new start spots', async () => {
  const { generateRealm } = await import('../../../realmkit/js/realm.js');
  const { REALM_BRIEF, TOWN_LOOK } = await import('../js/brief.js');
  const { townPlaces } = await import('../js/places.js');
  const { landingSpot, garageSpot } = await import('../js/landing.js');
  const { moveToFrontier } = await import('../js/sim/world.js');
  const data = loadData();
  const realm = generateRealm(REALM_BRIEF, 1);
  assert.equal(realm.startTown().preset, 'frontier-town'); assert.equal(realm.startTown().tier, 1);
  const P = townPlaces(realm, data);
  const kinds = Object.values(P).map(p => p.kind).sort();
  assert.deepEqual(kinds, ['landing', 'outpost', 'village', 'village']);
  for (const [id, p] of Object.entries(P)) {
    const inTown = at => Math.hypot(at[0] - p.x, at[2] - p.z) < p.R;
    assert.ok(inTown(p.board), `${id}: the board stands in town`);
    assert.equal(realm.waterAt(p.board[0], p.board[2]), null, `${id}: the board is dry`);
    const all = data.towns.kinds[p.kind].tiers.flatMap(t => t.services || []);
    assert.deepEqual(Object.keys(p.services).sort(), [...all].sort(), `${id}: every service has a door`);
    for (const [s, at] of Object.entries(p.services)) assert.ok(inTown(at), `${id}: ${s} in town`);
  }
  const outpost = Object.values(P).find(p => p.kind === 'outpost');
  assert.ok(Math.hypot(outpost.x - 4096, outpost.z - 4096) > 3000, 'the camp is in the outer ring');
  // an H8 save (the Landing was a farming village): its player stood at the old start spot, its vehicle on the old pad
  const L = landingSpot(realm), G = garageSpot(realm, L, null), lt = P.landing;
  const run = setup({ data, landing: [L[0] + 90, L[1], L[2] + 40], garage: { at: [L[0] + 120, L[1], L[2]], yaw: 0 } });
  run.do('grantVehicle', { kind: 'jeep', at: [L[0] + 121, L[1], L[2] + 1], yaw: 0 });
  const s = run.state;
  s.players.p1.at = [lt.x + 5, lt.level, lt.z + 5];
  assert.ok(moveToFrontier(s, { look: TOWN_LOOK, landing: L, garage: G, town: { x: lt.x, z: lt.z, R: lt.R } }));
  assert.deepEqual(s.world.landing, L); assert.deepEqual(s.world.garage.at, G.at);
  assert.deepEqual(s.players.p1.at, L, 'a player standing in the new town wakes at the new start spot');
  assert.deepEqual(Object.values(s.vehicles)[0].at, G.at, 'the jeep on the old pad is on the new one');
  assert.equal(moveToFrontier(s, { look: TOWN_LOOK, landing: [0, 0, 0], garage: G }), false, 'only once');
});
