// House Kit — settlement presets (2026-12-01, js/settlement.js + data/settlements.json): every preset plans at several
// seeds with a whole road network, every anchor reachable on foot from a road and never inside a building, patrols
// walkable, vehicles fit their streets, drives and bays; the checks themselves catch a blocked road, a buried anchor and
// a fenced-in one; the farming village and farmstead hold what the owner asked for.
//   node --test housekit/tests/settlement.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlement, checkSettlement, settlementList, isOpen } from '../js/settlement.js';
import { roadIssues, roadKeepOut } from '../js/roads.js';
import { boxesOverlap } from '../js/layout.js';
import { TRADE_PROPS } from '../js/trades.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json'), PRESETS = J('../data/settlements.json');
const IDS = settlementList(PRESETS).map(p => p.id);
const SEEDS = { 'farming-village': [1, 2, 3], farmstead: [1, 2, 3], 'market-town': [1, 2], 'frontier-outpost': [1, 2, 3], 'frontier-town': [1, 2], 'frontier-camp': [1, 2], 'hearth-village': [1, 2, 3], 'stockade-fort': [1, 2], 'guild-town': [1, 2] };
const plans = {};
const planOf = (id, seed) => (plans[id + seed] ||= planSettlement(id, S, PRESETS, { seed }));

test('the four presets are there', () => {
  assert.deepEqual(IDS.sort(), ['farming-village', 'farmstead', 'frontier-camp', 'frontier-outpost', 'frontier-town', 'guild-town', 'hearth-village', 'market-town', 'stockade-fort']);
});

test('every preset at every seed: roads all joined, every anchor reachable and outside buildings, patrols walkable, vehicles fit', () => {
  const bad = [];
  for (const id of IDS) for (const seed of SEEDS[id]) {
    const P = planOf(id, seed);
    const ri = roadIssues(P.layout);
    if (ri.length) bad.push(`${id} #${seed}: stray roads ${JSON.stringify(ri)}`);
    const c = checkSettlement(P, S);
    for (const i of c.issues) bad.push(`${id} #${seed}: ${JSON.stringify(i)}`);
    assert.ok(c.reached > 1000, `${id}: the walk grid reached ${c.reached} cells`);
  }
  assert.deepEqual(bad.slice(0, 20), []);
});

test('same preset + seed = the same place; another seed changes the houses but not the map', () => {
  const a = planSettlement('farming-village', S, PRESETS, { seed: 4 }), b = planSettlement('farming-village', S, PRESETS, { seed: 4 }), c = planSettlement('farming-village', S, PRESETS, { seed: 5 });
  assert.deepEqual(JSON.stringify(a.anchors), JSON.stringify(b.anchors));
  assert.deepEqual(JSON.stringify(a.layout.boxes), JSON.stringify(b.layout.boxes));
  assert.notEqual(JSON.stringify(a.layout.houses.map(h => h.look)), JSON.stringify(c.layout.houses.map(h => h.look)));
  assert.deepEqual(a.lots.map(l => l.at), c.lots.map(l => l.at));
});

test('anchors: typed (anchorTypes), named, unique ids, hours that make sense; lots list their anchors', () => {
  const TYPES = new Set(Object.keys(PRESETS.anchorTypes).filter(k => !k.startsWith('_')));
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  for (const id of IDS) {
    const P = planOf(id, 1), ids = new Set();
    for (const a of P.anchors) {
      assert.ok(TYPES.has(a.type), `${id}: anchor type ${a.type}`);
      assert.ok(a.name && a.name.length > 2 && !/undefined|null/.test(a.name), `${id}: name ${a.name}`);
      assert.ok(!ids.has(a.id), `${id}: duplicate id ${a.id}`); ids.add(a.id);
      assert.ok(a.at.every(Number.isFinite) && Number.isFinite(a.facing), `${id}: ${a.id} position`);
      if (a.hours) { assert.ok(a.hours.open >= 0 && a.hours.open <= 24 && a.hours.close >= 0 && a.hours.close <= 24, `${id}: ${a.id} hours`); for (const d of a.hours.days || []) assert.ok(DAYS.includes(d), `${id}: ${a.id} day ${d}`); }
      if (a.vehicle) assert.ok(PRESETS.vehicles[a.vehicle], `${id}: ${a.id} vehicle ${a.vehicle}`);
      if (a.type === 'patrol') assert.ok(a.route.length >= 2, `${id}: ${a.id} route`);
    }
    for (const l of P.lots) for (const aid of l.anchors) assert.ok(ids.has(aid), `${id}: lot ${l.id} lists ${aid}`);
    // the Codex row: stalls, workyards, stables and patrols in the market town and the outpost
    if (id === 'market-town' || id === 'frontier-outpost') for (const t of ['stall', 'work', 'stable', 'patrol', 'door']) assert.ok(P.anchors.some(a => a.type === t), `${id}: a ${t} anchor`);
  }
});

test('opening hours: a day shop, a saloon open past midnight, a market only on its days', () => {
  assert.equal(isOpen({ open: 8, close: 19 }, 12), true);
  assert.equal(isOpen({ open: 8, close: 19 }, 19), false);
  assert.equal(isOpen({ open: 11, close: 1 }, 0.5), true);
  assert.equal(isOpen({ open: 11, close: 1 }, 5), false);
  assert.equal(isOpen({ open: 7, close: 13, days: ['sat', 'sun'] }, 9, 'tue'), false);
  assert.equal(isOpen({ open: 7, close: 13, days: ['sat', 'sun'] }, 9, 'sat'), true);
  assert.equal(isOpen(null, 3), true);
});

test('farming village: the shops, services and homes the owner asked for, roads for cars and a truck', () => {
  const P = planOf('farming-village', 1), lot = id => P.lots.find(l => l.id === id);
  for (const id of ['general-store', 'seed-shop', 'garage', 'clinic', 'saloon', 'town-hall', 'fuel-station', 'feed-store']) assert.ok(lot(id), id);
  const homes = P.lots.filter(l => l.role === 'home' && !l.auto);
  assert.ok(homes.length >= 8, 'homes');
  for (const h of homes) {
    const mine = P.anchors.filter(a => a.lot === h.id).map(a => a.type);
    for (const t of ['home', 'parking', 'mail', 'work']) assert.ok(mine.includes(t), `${h.id}: ${t}`);
    assert.ok(P.desc.drives.some(d => d.id === h.id + '-drive'), `${h.id}: a driveway`);
  }
  assert.ok(P.anchors.filter(a => a.type === 'stall').length >= 6, 'market stalls');
  assert.ok(P.anchors.some(a => a.type === 'fuel' && a.vehicle === 'truck'), 'a truck fills up');
  assert.ok(P.anchors.some(a => a.type === 'deliver' && a.vehicle === 'truck'), 'a truck at the feed dock');
  const kinds = new Set(P.desc.props.map(p => p.kind));
  for (const k of ['fuel-pump', 'fuel-canopy', 'mailbox', 'loading-dock', 'notice-board']) assert.ok(kinds.has(k), k);
  const main = P.layout.roads.streets.find(s => s.id === 'main-street');
  assert.ok(main.width >= 2 * PRESETS.vehicles.truck[1] + 1, 'the main street takes two trucks side by side');
  assert.ok(P.vehicles.ways.some(w => w.id === 'main-street' && w.twoWay));
});

test('farmstead: farmhouse, barn, silo, coop, tractor shed, open fenced fields, well, woodpile, shipping crate, a drive to the road', () => {
  const P = planOf('farmstead', 1), kinds = new Set(P.desc.props.map(p => p.kind));
  for (const k of ['silo', 'chicken-coop', 'hen-run', 'well', 'woodpile', 'shipping-bin', 'mailbox', 'drive-gate']) assert.ok(kinds.has(k), k);
  assert.ok(P.layout.houses.some(h => h.house.kind === 'barn') && P.layout.houses.some(h => h.house.kind === 'garage'), 'barn and shed');
  const fields = P.anchors.filter(a => a.type === 'field');
  assert.equal(fields.length, 2);
  for (const f of fields) {
    assert.ok(f.plot?.size?.[0] >= 20, 'an open plot');
    // nothing stands inside a field (it is left open for a game's crops)
    const c = Math.cos(f.plot.yaw), s = Math.sin(f.plot.yaw);
    const inField = P.layout.boxes.filter(b => b.kind !== 'fence' && b.kind !== 'scarecrow' && (() => { const dx = b.at[0] - f.plot.at[0], dz = b.at[1] - f.plot.at[1]; return Math.abs(dx * c - dz * s) < f.plot.size[0] / 2 - 0.5 && Math.abs(dx * s + dz * c) < f.plot.size[1] / 2 - 0.5; })());
    assert.deepEqual(inField.map(b => b.kind), []);
  }
  const drive = P.layout.roads.streets.find(s => s.id === 'farm-drive');
  assert.ok(drive && P.layout.roads.joins.some(j => j.street === 'farm-drive' && j.kind === 'junction'), 'the drive meets the county road');
  assert.ok(P.anchors.some(a => a.type === 'parking' && a.vehicle === 'tractor'));
  assert.ok(P.anchors.some(a => a.type === 'deliver' && a.vehicle === 'truck'));
});

test('nothing is built on a road, buildings never overlap', () => {
  for (const id of IDS) {
    const P = planOf(id, 2), roads = roadKeepOut(P.layout.roads, 0, S);
    const houses = P.layout.boxes.filter(b => /^house$/.test(b.kind));
    for (const b of houses) for (const r of roads) assert.ok(!boxesOverlap(b, r, 0.05), `${id}: house ${b.id} on road ${r.street}`);
    for (let i = 0; i < houses.length; i++) for (let k = i + 1; k < houses.length; k++) if (houses[i].id !== houses[k].id) assert.ok(!boxesOverlap(houses[i], houses[k], 0.02), `${id}: ${houses[i].id} and ${houses[k].id} overlap`);
    // a game's solid pieces (pumps, docks, troughs …) stand off the lanes too
    for (const b of P.layout.boxes.filter(b => TRADE_PROPS[b.kind])) for (const r of roads) assert.ok(!boxesOverlap(b, r, 0.05), `${id}: ${b.kind} on road ${r.street}`);
  }
});

test('the checks catch problems: a crate on the main street, an anchor inside a house, one fenced in', () => {
  const P = planSettlement('farming-village', S, PRESETS, { seed: 1 });
  const crate = { kind: 'crate', at: [30, 2.25], w: 2, d: 2, yaw: 0, y0: 0, y1: 1 };
  P.layout.boxes.push(crate);
  let c = checkSettlement(P, S);
  assert.ok(c.issues.some(i => i.what === 'vehicle hits something' && i.way === 'main-street'), 'the truck hits the crate');
  P.layout.boxes.pop();
  const house = P.layout.boxes.find(b => b.kind === 'house' && b.id === 'clinic');
  P.anchors.push({ id: 'test.buried', type: 'work', name: 'Buried', at: [...house.at], facing: 0 });
  // a ring of fence round a spot in the open
  const ring = [[60, 30], [64, 30], [64, 34], [60, 34]];
  ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; P.layout.boxes.push({ kind: 'fence', at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w: 0.2, d: 4.2, yaw: Math.atan2(q[0] - p[0], q[1] - p[1]), y0: 0, y1: 1 }); });
  P.anchors.push({ id: 'test.penned', type: 'chat', name: 'Penned', at: [62, 32], facing: 0 });
  c = checkSettlement(P, S);
  assert.ok(c.issues.some(i => i.anchor === 'test.buried' && i.what === 'anchor inside a building'));
  assert.ok(c.issues.some(i => i.anchor === 'test.penned' && i.what === 'anchor not reachable from a road'));
  // a road too narrow for its truck
  const P2 = planSettlement({ ...PRESETS.presets.farmstead, roads: PRESETS.presets.farmstead.roads.map(r => r.id === 'farm-drive' ? { ...r, width: 3 } : r) }, S, PRESETS, { seed: 1 });
  assert.ok(checkSettlement(P2, S).issues.some(i => i.what === 'too narrow' && i.way === 'farm-drive'));
});
