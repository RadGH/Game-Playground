// R10: the late-game numbers — ages that last, what a town costs to run, a fire service that scales, the Water Works,
// kinds an age has retired. (How the numbers were chosen: docs/feel-log.md R10; PLAN §14 G40–G46.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim/sim.js';
import { loadState } from '../js/sim/state.js';
import { placeCheck, retiredWhy } from '../js/sim/build.js';
import { servicesCost, checkAge } from '../js/sim/towns.js';
import { fireRadius, updateMaps } from '../js/sim/maps.js';
import { fireGaps, FIRE_SAVED } from '../js/sim/growth.js';
import { powerOut, updateGrids } from '../js/sim/utilities.js';
import { shortfalls, shortText, fireText, openMakers } from '../js/ui/short.js';
import { N, PARCEL, PN } from '../js/sim/worldgen.js';
import { loadData, loadTuning } from './setup.mjs';
import { scriptTown } from '../tools/play-town.mjs';

const fresh = (seed = 3, over = {}) => createSim({ data: loadData(), tuning: loadTuning(over), opts: { seed, kind: 'valley' } });
/** A scripted town grown for `days`, with money to spare. */
function town(days = 720) { const sim = fresh(); scriptTown(sim, 'p1'); for (let k = 0; k < days; k++) sim.day(); sim.S.players.p1.money = 5e7; return sim; }
/** The first spot in the town's land where a building may stand. → the command's result */
function placeAnywhere(sim, id) {
  const S = sim.S, t = S.towns[0];
  for (const pi of t.parcels) { const px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL; for (let z = pz; z < pz + PARCEL - 3; z++) for (let x = px; x < px + PARCEL - 3; x++) { const r = sim.command('p1', { type: 'place', id, x, z, rot: 0 }); if (r.ok) return r; } }
  return { ok: false, why: 'no room' };
}

test('the ages: each needs several times the research of the one before, and the calendar still brings them', () => {
  const A = loadData().ages.list;
  assert.deepEqual(A.map(a => a.research), [0, 6000, 60000, 160000]);
  assert.deepEqual(A.map(a => a.year), [2026, 2045, 2068, 2092], 'the calendar dates did not move');
  const sim = fresh(), S = sim.S;
  S.research = 48000; checkAge(S);
  assert.equal(S.age, 1, '48,000 research was the Neon Age before R10; now it is still the Smart Age');
  S.research = 60000; checkAge(S); assert.equal(S.age, 2);
  S.research = 0; S.day = (2092 - 2026) * 360; checkAge(S); assert.equal(S.age, 3, 'by the calendar');
});

test('a save already in a later age than its research would give keeps its age', () => {
  const sim = fresh(), S = sim.S;
  S.age = 3; S.research = 50000;                       // a region that reached the Neon Age at 48,000 before R10
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(JSON.parse(JSON.stringify(sim.save()))) });
  for (let k = 0; k < 60; k++) again.day();
  assert.equal(again.S.age, 3);
});

test('city services: nothing for a small town, more a head in a big one and in each later age', () => {
  const T = loadTuning();
  assert.equal(servicesCost(T, 0, 3000), 0);
  assert.equal(servicesCost(T, 3, T.servicesFreePop), 0, 'the first people are free in every age');
  const small = servicesCost(T, 0, 12000), tax = 12000 * T.taxPerResident * T.taxDefault / 10;
  assert.ok(small > 0 && small < tax * 0.12, `a Today town of 12,000 pays ${small} of about ${Math.round(tax)} in home taxes alone — under an eighth`);
  for (let a = 1; a <= 3; a++) assert.ok(servicesCost(T, a, 50000) > servicesCost(T, a - 1, 50000) * 1.2, `age ${a} costs more`);
  const perHead = p => servicesCost(T, 3, p) / (p - T.servicesFreePop);
  assert.ok(perHead(200000) > perHead(20000) * 1.25, 'a big city costs more a head');
  // even the dearest case leaves a town of homes and jobs in the black at the default tax
  const big = 250000, income = big * T.taxPerResident * 0.9 + big * 0.3 * T.taxPerShopJob * 0.9;
  assert.ok(servicesCost(T, 3, big) < income, 'a Neon Age city of 250,000 still pays its way');
  // old tuning (a server not yet updated) → no charge, no crash
  assert.equal(servicesCost({}, 2, 90000), 0);
});

test('city services are paid on payday, shown in the budget, and a save from before R10 takes them up', () => {
  const sim = town(900), S = sim.S;
  S.towns[0].pop > 8000 || assert.fail(`the scripted town has ${S.towns[0].pop} people`);
  const b = S.budget.p1, t = S.towns[0];
  assert.ok(b.services > 0 && t.month.services === b.services);
  assert.equal(b.net, b.income - b.upkeep - b.roads - b.services);
  assert.equal(t.month.net, t.month.income + t.month.grant - t.month.upkeep - t.month.services);
  assert.ok(S.log.some(l => l.what === 'City services' && l.amount === -b.services));
  assert.ok(b.services < b.income * 0.2, `Today: ${b.services} of ${b.income} — light`);
  const old = JSON.parse(JSON.stringify(sim.save()));
  for (const o of old.towns) { delete o.fire; delete o.month.services; } delete old.budget.p1.services;
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(old) });
  for (let k = 0; k < 31; k++) again.day();
  assert.ok(again.S.budget.p1.services > 0 && again.S.towns[0].fire, 'the old save pays services and counts its fire cover from its first payday');
});

test('kinds an age has retired: Coal after the Smart Age, Gas after the Green Age — refused with the reason, the old ones run on', () => {
  const sim = town(360), S = sim.S, D = S._D;
  const coal = placeAnywhere(sim, 'power_coal');
  assert.ok(coal.ok, coal.why);
  S.age = 1; assert.equal(retiredWhy(D, D.byId.power_coal, S.age), null, 'still built in the Smart Age');
  S.age = 2;
  const r = placeAnywhere(sim, 'power_coal');
  assert.equal(r.ok, false);
  const why = retiredWhy(D, D.byId.power_coal, 2);
  assert.match(why, /No longer built since the Green Age began/);
  assert.equal(placeCheck(S, 'p1', { id: 'power_coal', x: 5, z: 5 }).why, why, 'the ghost says the same as the command');
  assert.equal(retiredWhy(D, D.byId.power_gas, 2), null);
  assert.match(retiredWhy(D, D.byId.power_gas, 3), /Neon Age/);
  assert.equal(retiredWhy(D, D.byId.fire, 3), null, 'a kind with no last age is never retired');
  // the Coal Plant built before stands, makes power, and survives a save and load
  for (let k = 0; k < 40; k++) sim.day();
  const again = createSim({ data: loadData(), tuning: loadTuning(), state: loadState(JSON.parse(JSON.stringify(sim.save()))) });
  for (let k = 0; k < 31; k++) again.day();
  const b = again.S.buildings[coal.b];
  assert.ok(b && powerOut(again.S, b) === D.byId.power_coal.power, 'the old plant keeps running');
  // the guide's sums leave a retired kind out
  assert.ok(!openMakers(again.S, { buildings: loadData().buildings }, 'power', 1e9).some(d => d.id === 'power_coal'));
});

test('fire cover reaches farther in each age, and a Fire Headquarters more than twice a station', () => {
  const sim = fresh(), S = sim.S, D = S._D;
  const r = [0, 1, 2, 3].map(a => { S.age = a; return fireRadius(S, D.byId.fire); });
  assert.deepEqual(r.map(v => Math.round(v * 10) / 10), [14, 16.1, 18.2, 20.3]);
  S.age = 1; assert.ok(fireRadius(S, D.byId.fire_hq) > fireRadius(S, D.byId.fire) * 2);
  assert.equal(D.byId.fire_hq.age, 1); assert.ok(D.byId.fire_hq.cost > D.byId.fire.cost * 4, 'four stations stay the cheaper way; the headquarters is the one-building way');
});

test('a town that has outgrown its stations is counted, told how many to add, and adding them closes the gap', () => {
  const sim = town(900), S = sim.S, D = S._D, t = S.towns[0];
  // the scripted town has one station: clear it so the whole town is out of reach
  for (const b of Object.values(S.buildings)) if (b.kind === 'fire') sim.command('p1', { type: 'clear', rect: [b.x, b.z, b.x + b.w - 1, b.z + b.d - 1] });
  updateGrids(S); updateMaps(S); fireGaps(S);
  assert.ok(t.fire.all > 50 && t.fire.open === t.fire.all, `nothing is covered: ${t.fire.open} of ${t.fire.all}`);
  const plan = t.fire.add.find(a => a.id === 'fire');
  assert.ok(plan && plan.n >= 1 && plan.n <= 4 && plan.cost === plan.n * D.byId.fire.cost, JSON.stringify(t.fire.add));
  const ft = fireText(t, D, 7);
  assert.match(ft.text, new RegExp(`^No fire station reaches ${t.fire.open.toLocaleString('en-US')} of ${t.name}'s ${t.fire.all.toLocaleString('en-US')} buildings \\(7 burnt down in the last year\\) — add ${plan.n} Fire Stations? \\(₡`));
  assert.ok(!/undefined|NaN/.test(ft.text));
  // do what the line says: a station at (or beside) the spot, until the line goes quiet
  let built = 0;
  for (let k = 0; k < 6 && t.fire.at && t.fire.open > t.fire.all * 0.1; k++) {
    const [x0, z0] = t.fire.at; let ok = false;
    for (let r = 0; r <= 9 && !ok; r++) for (let dz = -r; dz <= r && !ok; dz++) for (let dx = -r; dx <= r && !ok; dx++) ok = Math.max(Math.abs(dx), Math.abs(dz)) === r && sim.command('p1', { type: 'place', id: 'fire', x: x0 + dx, z: z0 + dz, rot: 0 }).ok;
    assert.ok(ok, 'room for a station near the spot');
    built++;
    for (let d = 0; d < 30; d++) sim.day();
  }
  assert.ok(built >= 1 && built <= plan.n + 1, `built ${built}, the line said ${plan.n}`);
  assert.ok(t.fire.open <= t.fire.all * 0.1, `${t.fire.open} of ${t.fire.all} still out of reach`);
  assert.equal(fireText({ ...t, fire: { all: 100, open: 0, add: [] } }, D), null, 'a covered town has no line');
  // what "out of reach" means is the rule fires burn by
  const mine = Object.values(S.buildings).filter(b => b.town === t.id), safe = mine.filter(b => S.maps.fire[b.z * N + b.x] > FIRE_SAVED).length;
  assert.equal(mine.length - safe, t.fire.open);
});

test('the Water Works: opens in the Smart Age, on a shore, and the guide picks it for a big shortage', () => {
  const data = loadData(), D = { buildings: data.buildings }, W = data.buildings.list.find(b => b.id === 'water_works'), pump = data.buildings.list.find(b => b.id === 'water_pump');
  assert.ok(W.shore && W.age === 1 && W.water >= pump.water * 8 && W.model === 'water_works');
  const sim = fresh(), S = sim.S;
  assert.match(placeCheck(S, 'p1', { id: 'water_works', x: 5, z: 5 }).why, /Opens in the Smart Age/);
  const M = (age, use) => ({ age, towns: [{ id: 0, name: 'Pinewood', owner: 'p1', pop: 150000, reach: 90000 }], grids: [{ towns: [0], power: { supply: 1, use: 0 }, water: { supply: 900, use } }] });
  const big = shortfalls(M(1, 9000), D, 'p1')[0];
  assert.equal(big.best.def.id, 'water_works'); assert.equal(big.best.n, 2);
  assert.match(shortText(big), /Pinewood is 8,100 kL short of water — add 2 Water Workss? on a shore, or \d+ Water Towers/);
  assert.equal(shortfalls(M(1, 2500), D, 'p1')[0].best.def.id, 'water_pump', 'a small gap is still a few pumps');
  assert.equal(shortfalls(M(0, 9000), D, 'p1')[0].best.def.id, 'water_pump', 'Today has no Water Works');
});

test('every placed building has a model kind and a far block; new kinds sit in a tool row group', async () => {
  const data = loadData(), groups = new Set(data.buildings.groups.map(g => g.id));
  const blocks = (await import('node:fs')).readFileSync(new URL('../js/render/blocks.js', import.meta.url), 'utf8'), heights = (await import('node:fs')).readFileSync(new URL('../js/render/heights.js', import.meta.url), 'utf8');
  const kit = (await import('node:fs')).readFileSync(new URL('../../../citykit/js/kit/ages.js', import.meta.url), 'utf8');
  for (const id of ['water_works', 'fire_hq']) {
    const d = data.buildings.list.find(b => b.id === id);
    assert.ok(groups.has(d.group));
    assert.ok(new RegExp(`\\b${d.model}: \\{ label`).test(kit), `${id}: City Kit kind`);
    assert.ok(new RegExp(`\\b${id}: \\{ h:`).test(blocks) && new RegExp(`\\b${id}: [\\d.]+`).test(heights), `${id}: far block and height`);
  }
});
