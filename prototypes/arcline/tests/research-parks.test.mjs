// R&D and parks (owner 2026-11-17): research costs and prerequisites, the merchant route and the R&D route are one
// system (both screens agree, whichever way a tech was got), saves keep it (old saves start sensibly), techs unlock
// buildings, research effects reach the sim, and parks lift land value and pull newcomers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { item, cat, unlocked, lockText } from '../js/sim/catalog.js';
import { place, buildTurret } from '../js/sim/build.js';
import { solvePower, solveWater } from '../js/sim/networks.js';
import { tick, solveLandValue, appeal, monthBudget, parksNearHomes } from '../js/sim/city.js';
import { saveRegion, loadRegion } from '../js/sim/region.js';
import * as RS from '../js/sim/research.js';
import { TECHS, TECH_BY_ID, BRANCHES } from '../js/sim/research-data.js';
import { answer, shipView, goodOpen, goodsEffect, GOODS, ensureShips } from '../js/sim/ships.js';
import { statRows, keyLine, parkLift } from '../js/sim/arms.js';

const rich = r => { r.money = 500000; for (const k of ['metal', 'stone', 'crystal', 'steel', 'concrete', 'cells']) r.stock[k] = 2000; };
/** A merchant overhead selling `goods`. */
function merchant(r, goods) { ensureShips(r); const sh = { id: 900 + r.ships.passing.length, kind: 'merchant', cls: 'merchant', name: 'Test Ledger', title: 'Trader Test Ledger', came: r.day, leaves: r.day + 50, offer: { goods: [...goods] }, answered: false }; r.ships.passing.push(sh); return sh; }

test('the tree is well formed: ids unique, prerequisites exist and sit in an earlier or same tier, every branch used', () => {
  assert.equal(new Set(TECHS.map(t => t.id)).size, TECHS.length);
  for (const t of TECHS) {
    assert.ok(BRANCHES.some(b => b.id === t.branch), t.id);
    for (const n of t.needs) { assert.ok(TECH_BY_ID[n], `${t.id} needs ${n}`); assert.ok(TECH_BY_ID[n].tier <= t.tier, `${t.id}: ${n} is a later tier`); }
    assert.ok(t.days > 0 && t.cost.credits > 0, t.id);
    for (const u of [...(t.unlocks || []), ...Object.keys(t.early || {})]) assert.ok(item(u), `${t.id} unlocks unknown ${u}`);
  }
  for (const b of BRANCHES) assert.ok(TECHS.some(t => t.branch === b.id), b.id);
});

test('research costs credits + materials up front, takes its days, and cancelling gives everything back', () => {
  freshTuning(); const { r } = startCity(); rich(r);
  const t = TECH_BY_ID['rd-pumps'], m0 = r.money, s0 = r.stock.metal;
  assert.equal(RS.researchProblem(r, 'rd-pumps'), null);
  assert.ok(RS.startResearch(r, 'rd-pumps').ok);
  assert.equal(r.money, m0 - t.cost.credits); assert.equal(r.stock.metal, s0 - t.cost.metal);
  assert.match(RS.researchProblem(r, 'rd-drills'), /Finish or cancel Pressure Pumps/);
  assert.ok(RS.cancelResearch(r).ok);
  assert.equal(r.money, m0); assert.equal(r.stock.metal, s0);
  RS.startResearch(r, 'rd-pumps');
  tick(r, RS.daysFor(t) - 1); assert.equal(RS.has(r, 'rd-pumps'), false);
  tick(r, 1.01); assert.equal(RS.has(r, 'rd-pumps'), true);
  assert.equal(RS.ensureResearch(r).active, null);
  assert.equal(RS.techView(r, 'rd-pumps').state, 'done');
});

test('short of money or materials: it says what is missing, and nothing is paid', () => {
  freshTuning(); const { r } = startCity(); r.money = 1000; r.stock.metal = 10;
  const why = RS.researchProblem(r, 'rd-pumps');
  assert.match(why, /¢1,500 more/); assert.match(why, /50 more Metal/);
  assert.equal(RS.startResearch(r, 'rd-pumps').ok, false); assert.equal(r.money, 1000);
  assert.equal(RS.techView(r, 'rd-pumps').state, 'blocked');
  assert.deepEqual(RS.techView(r, 'rd-pumps').short.sort(), ['credits', 'metal']);
});

test('prerequisites and milestones gate research', () => {
  freshTuning(); const { r } = startCity(); rich(r);
  assert.match(RS.researchProblem(r, 'rd-grid'), /Needs Pressure Pumps first/);
  assert.equal(RS.techView(r, 'rd-grid').state, 'locked');
  r.research = { done: { 'rd-pumps': 0 } };
  assert.match(RS.researchProblem(r, 'rd-grid'), /milestone 1/);
  r.milestone = 1; assert.equal(RS.researchProblem(r, 'rd-grid'), null);
});

test('a merchant sells the same tech: buying it is researching it, both screens agree, and it is never sold twice', () => {
  freshTuning(); const { r } = startCity({ comms: true }); rich(r); r.milestone = 2;
  const t0 = buildTurret(r, 'tur-pulse', 30, 30); assert.ok(t0.ok, t0.why);
  const sh = merchant(r, ['mk2-pulse', 'rd-pumps']);
  const v = shipView(r, sh), c = v.choices.find(x => x.choice === 'mk2-pulse');
  assert.equal(c.unlocks, 'Unlocks: Pulse Gun Mk II (R&D)');
  assert.equal(v.choices.find(x => x.choice === 'rd-pumps').unlocks, 'Unlocks: Pressure Pumps (R&D)');
  // the R&D card says merchants sell it, and that one is overhead now
  assert.ok(RS.techView(r, 'mk2-pulse').merchant.overhead);
  assert.ok(answer(r, sh.id, 'mk2-pulse').ok);
  assert.equal(RS.has(r, 'mk2-pulse'), true);
  const tv = RS.techView(r, 'mk2-pulse'); assert.equal(tv.state, 'done'); assert.equal(tv.how, 'merchant');
  assert.equal(RS.researchProblem(r, 'mk2-pulse'), 'Already researched');
  assert.equal(goodsEffect(r, 'mk', 'pulse'), 2);
  assert.equal(r.turrets[0].tier, 2, 'the standing Pulse Gun is refitted');
  assert.equal(goodOpen(r, GOODS.find(g => g.id === 'mk2-pulse')), false);
  // researched in R&D: merchants stop offering it, and an offer still on screen can't be bought again
  RS.completeTech(r, 'rd-pumps');
  assert.equal(goodOpen(r, GOODS.find(g => g.id === 'rd-pumps')), false);
  const again = answer(r, sh.id, 'rd-pumps'); assert.equal(again.ok, false);
});

test('a merchant selling what you are researching: the research stops and is refunded', () => {
  freshTuning(); const { r } = startCity({ comms: true }); rich(r);
  const m0 = r.money, s0 = r.stock.metal;
  RS.startResearch(r, 'rd-pumps');
  const sh = merchant(r, ['rd-pumps']), g = GOODS.find(x => x.id === 'rd-pumps');
  assert.ok(answer(r, sh.id, 'rd-pumps').ok);
  assert.equal(RS.ensureResearch(r).active, null);
  assert.equal(r.stock.metal, s0, 'the materials came back');
  assert.ok(Math.abs(r.money - (m0 - Math.round(TECH_BY_ID['rd-pumps'].cost.credits * T.rdMerchantShare / 100) * 100)) < 1, 'only the merchant price was paid');
  assert.ok(g.credits < TECH_BY_ID['rd-pumps'].cost.credits, 'cheaper than researching');
});

test('every merchant tech is cheaper in credits than researching it', () => {
  freshTuning();
  for (const t of TECHS.filter(x => x.merchant !== false)) {
    const g = GOODS.find(x => x.id === t.id); assert.ok(g, `${t.id} has a merchant good`); assert.ok(g.tech);
    assert.ok(g.credits < t.cost.credits, `${t.id}: merchant ¢${g.credits} ≥ research ¢${t.cost.credits}`);
  }
});

test('saves keep research; an old save starts with nothing researched but its merchant parts count', () => {
  freshTuning(); const { r } = startCity(); rich(r);
  RS.completeTech(r, 'rd-pumps'); RS.startResearch(r, 'rd-drills'); RS.completeTech(r, 'pol-lean'); RS.setPolicy(r, 'pol-lean', true);
  const back = loadRegion(saveRegion(r));
  assert.equal(RS.has(back, 'rd-pumps'), true); assert.equal(RS.ensureResearch(back).active.id, 'rd-drills'); assert.equal(RS.isPolicyOn(back, 'pol-lean'), true);
  // an old save: no research field at all, a Mk II part bought before R&D existed
  const old = saveRegion(r); delete old.research; old.ships = { ...old.ships, goods: { 'mk2-arc': 3 } };
  const o = loadRegion(old);
  assert.equal(RS.has(o, 'rd-pumps'), false);
  assert.equal(RS.has(o, 'mk2-arc'), true);
  assert.equal(RS.researchView(o).done, 1);
  assert.equal(RS.techView(o, 'mk2-arc').how, 'merchant');
});

test('techs unlock buildings: new parks need their tech, plans open buildings before their milestone', () => {
  freshTuning(); const { r } = startCity(); rich(r);
  assert.equal(unlocked(r, item('pk-garden')), false);
  assert.match(lockText(r, item('pk-garden')).text, /Research Hydroponic Landscaping/);
  assert.equal(lockText(r, item('pk-garden')).short, 'R&D');
  RS.completeTech(r, 'rd-gardens'); assert.equal(unlocked(r, item('pk-garden')), true);
  r.milestone = 1;
  assert.equal(unlocked(r, item('tur-arc')), false);
  assert.match(lockText(r, item('tur-arc')).text, /Arc Coil Plans in R&D opens it sooner/);
  RS.completeTech(r, 'rd-mortar'); RS.completeTech(r, 'rd-arc');
  assert.equal(unlocked(r, item('tur-arc')), true);
  assert.equal(unlocked(r, item('svc-power2')), false, 'other plans still closed');
});

test('research effects reach the sim: pumps, plants, upkeep, policies on the budget', () => {
  freshTuning(); const { r, x0, z0 } = startCity(); rich(r);
  solvePower(r); solveWater(r); const w0 = r.waterNet.supply;
  // the core's own water is not a pump: only Water Pumps get Pressure Pumps
  RS.completeTech(r, 'rd-pumps'); solveWater(r); assert.equal(r.waterNet.supply, w0);
  const b0 = monthBudget(r).upkeep.buildings;
  place(r, 'svc-park', x0 + 10, z0 + 6);
  const b1 = monthBudget(r).upkeep.buildings; assert.ok(b1 > b0);
  RS.completeTech(r, 'rd-upkeep'); assert.ok(Math.abs(monthBudget(r).upkeep.buildings - b1 * 0.9) < 1e-6);
  RS.completeTech(r, 'pol-green'); assert.equal(monthBudget(r).upkeep.policies, 0, 'a policy costs nothing until switched on');
  RS.setPolicy(r, 'pol-green', true); assert.equal(monthBudget(r).upkeep.policies, 60);
  assert.equal(RS.effect(r, 'parks'), 1.2);
  // the stat cards show the upgraded numbers
  assert.ok(statRows(r, item('svc-water')).some(([k, v]) => k === 'Water pumped' && v === '100'));
});

test('parks: every one has a recipe, a reach and a price; it lifts land value around it and pulls newcomers', () => {
  freshTuning(); const { r, x0, z0 } = startCity(); rich(r);
  const parks = cat().build.filter(e => e.cat === 'park');
  assert.ok(parks.length >= 12);
  const kit = readFileSync(new URL('../../../citykit/js/kit/parks.js', import.meta.url), 'utf8');
  for (const e of parks) { assert.ok(kit.includes(`'${e.recipe}'`), `${e.id}: no City Kit recipe`); assert.ok(e.cover?.leisure > 0 && e.upkeep > 0 && e.cost > 0, e.id); assert.ok(parkLift(r, e).lift > 0); assert.match(keyLine(r, e), /% value/); }
  const sizes = new Set(parks.map(e => e.size.join('x'))); for (const s of ['1x1', '2x1', '3x1', '2x2', '3x3', '4x4']) assert.ok(sizes.has(s), s);
  // a row of homes beside the road, then a park next to them
  for (let k = 0; k < 4; k++) r.lots.push({ n: 500 + k, id: 'zone-R-1', kind: 'zoned', zone: 'R', tier: 1, x: x0 + 12 + k, z: z0 + 4, w: 1, d: 1, people: 12, jobs: 0, power: -1, upkeep: 0, built: 0 });
  solveLandValue(r); const v0 = r.tiles.value[(z0 + 4) * r.size + x0 + 13], a0 = appeal(r).value;
  assert.equal(parksNearHomes(r), 0);
  assert.ok(place(r, 'pk-fountain', x0 + 13, z0 + 6).ok);
  solveLandValue(r);
  assert.ok(r.tiles.value[(z0 + 4) * r.size + x0 + 13] > v0 + 0.1, 'land value rose next to the fountain');
  assert.ok(parksNearHomes(r) > 0.3); assert.ok(appeal(r).value > a0, 'more newcomers');
  // the Green City Charter makes the same park lift more
  const v1 = r.tiles.value[(z0 + 4) * r.size + x0 + 13];
  RS.completeTech(r, 'pol-green'); RS.setPolicy(r, 'pol-green', true); solveLandValue(r);
  assert.ok(r.tiles.value[(z0 + 4) * r.size + x0 + 13] > v1);
});

test('the memorial raises reputation and only one can stand', () => {
  freshTuning(); const { r, x0, z0 } = startCity(); rich(r); r.milestone = 1;
  assert.ok(place(r, 'pk-memorial', x0 + 10, z0 + 6).ok);
  assert.equal(place(r, 'pk-memorial', x0 + 14, z0 + 6).ok, false);
  const rep0 = r.reputation; tick(r, 61); assert.ok(r.reputation > rep0);
});
