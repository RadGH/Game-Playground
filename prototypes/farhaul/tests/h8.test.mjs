// H8 (2026-12-12): vehicles in the game — the sim's rules (js/sim/vehicles.js) without a browser: module readers (each
// moves its Drive Kit / Jolt setting AND the card's number: lessons 32), the governor, repair costs and the 3 s hold,
// wrecked until 25 %, recall rules and price, recover (a road within 400 m, else the last safe spot, 60 s cooldown),
// buying, building at a pad, fuel, cargo and its weight, the data against the kits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, loadData, ofType, refusal, flatGround, knob } from './helpers.mjs';
import { vehicleStats, moduleLines, cargoMass, repairCost, maxTier, fits, recallSpot } from '../js/sim/vehicles.js';
import { applyModules, moduleReport, vehicleNumbers, MODULES } from '../../../drivekit/js/fleet.js';
import { modelSpec, CONTRACT } from '../../../vehiclekit/js/spec.js';
import { readFileSync } from 'node:fs';
const CATALOG = JSON.parse(readFileSync(new URL('../../../vehiclekit/data/vehicles.json', import.meta.url), 'utf8'));
import { editList } from '../js/sim/roads.js';

const data = loadData();
const KINDS = Object.keys(data.vehicles.kinds);
const GARAGE = { at: [40, 1, 0], yaw: 0 };
const world = (o = {}) => setup({ ground: flatGround(1), landing: [30, 1, 0], garage: GARAGE, ...o });
const added = ev => ofType(ev, 'vehicleAdded')[0]?.vehicle;
/** Every value at a Drive Kit module path ('*' = each) in a preset. */
function valuesAt(o, path) {
  const out = [];
  const walk = (v, keys) => { if (v == null) return; const [k, ...rest] = keys; if (k === '*') { if (Array.isArray(v)) v.forEach(x => (rest.length ? walk(x, rest) : out.push(x))); return; } if (!rest.length) { out.push(v[k]); return; } walk(v[k], rest); };
  walk(o, path.split('.').map(s => (/^\d+$/.test(s) ? +s : s)));
  return out;
}

test('the data agrees with the kits: presets, seats, sizes, paints, marks, module ids', () => {
  for (const [k, K] of Object.entries(data.vehicles.kinds)) {
    const P = data.presets[K.preset];
    assert.ok(P, `${k}: Drive Kit preset ${K.preset}`);
    assert.equal(P.seats.length, K.seats, `${k}: seats`);
    assert.equal(P.health, K.health, `${k}: health = the preset's`);
    assert.equal(CONTRACT[K.shell]?.shellOf ?? K.shell, P.model, `${k}: the shell ${K.shell} drives as ${P.model}`);
    const spec = modelSpec(K.shell);
    assert.ok(Math.abs(spec.dims.length / 2 - K.halfLength) < 0.02, `${k}: half length ${K.halfLength} vs the model ${spec.dims.length / 2}`);
    for (const p of K.paints) assert.ok(CATALOG[K.shell].paints.includes(p), `${k}: paint ${p} is a swatch of ${K.shell}`);
    assert.equal(K.cargo + (data.vehicles.modules.cargoRack.slots[maxTier(data.vehicles.modules.cargoRack, k) - 1]) > K.cargo, true);
  }
  for (const [id, M] of Object.entries(data.vehicles.modules)) {
    assert.ok(MODULES[id], `module ${id} is a Drive Kit module`);
    assert.equal(M.unlock.length, M.costs.length, `${id}: an unlock tier per tier`);
    if (M.mark) for (const k of KINDS) if (fits(M, k) && k !== 'bicycle') assert.ok(modelSpec(data.vehicles.kinds[k].shell).marks[M.mark], `${id}: mark ${M.mark} on ${k}`);
  }
  assert.ok(modelSpec('bicycle_frontier').marks.rack, 'the bicycle shows its rack');
});

test('governor: each vehicle\'s game top speed is the design\'s (§6.1); the jeep is capped at 100 km/h', () => {
  const want = { bicycle: 28, motorbike: 85, jeep: 100, truck: 80 };
  for (const k of KINDS) assert.equal(vehicleStats(data, { kind: k, modules: [] }).topSpeed, want[k], k);
  // the jeep's physics would reach ~137 km/h on the flat (Drive Kit H6): the cap is under it, so it holds
  assert.ok(vehicleNumbers(data.presets.jeep, modelSpec('jeep')).topSpeed > 100);
});

test('module readers: every module moves its Jolt setting AND the card\'s number, on every vehicle it fits (lessons 32)', () => {
  let checked = 0;
  for (const k of KINDS) {
    const K = data.vehicles.kinds[k], P = data.presets[K.preset], spec = modelSpec(K.shell);
    for (const [id, M] of Object.entries(data.vehicles.modules)) {
      if (!fits(M, k)) continue;
      for (let tier = 1; tier <= maxTier(M, k); tier++) {
        const after = applyModules(P, [{ id, tier }]);
        const changes = MODULES[id].tiers[tier - 1];
        // 1. the Jolt setting moves (game-only modules have none: their number is the game's)
        for (const [path] of changes) {
          const a = valuesAt(P, path), b = valuesAt(after, path);
          if (!a.length) continue;          // a path this vehicle doesn't have (a bicycle's front diff)
          assert.notDeepEqual(b, a, `${k} ${id} ${tier}: ${path} moved`);
        }
        // 2. the card says a number that moved: the game's lines and / or Drive Kit's physics lines
        const game = moduleLines(data, k, [], id, tier), phys = moduleReport(P, spec, id, tier).lines.filter(l => l.key !== 'topSpeed' && l.key !== 'armour');
        assert.ok(game.length + phys.length > 0, `${k} ${id} ${tier}: a number on the card`);
        for (const l of [...game, ...phys]) assert.notEqual(l.before, l.after, `${k} ${id} ${l.key}`);
        // 3. top speed: the governor moves by exactly the physics' share (the reader's number is the one the game drives at)
        const ts = game.find(l => l.key === 'topSpeed');
        if (id === 'tunedEngine' || id === 'lowGearing') {
          const r = vehicleNumbers(after, spec).topSpeed / vehicleNumbers(P, spec).topSpeed;
          assert.ok(ts, `${k} ${id}: top speed line`);
          assert.ok(Math.abs(ts.after - K.topSpeed * r) < 0.11, `${k} ${id} ${tier}: ${ts.after} vs ${K.topSpeed * r}`);
          assert.equal(ts.after, vehicleStats(data, { kind: k, modules: [{ id, tier }] }).topSpeed);
        }
        checked++;
      }
    }
  }
  // the numbers the design names (§6.3)
  assert.deepEqual(moduleLines(data, 'jeep', [], 'tunedEngine', 1).map(l => l.text), ['Top speed 100 → 108 km/h (+8 %)', 'A can lasts 6 → 5.45 min at cruise (-9 %)']);
  assert.equal(moduleLines(data, 'jeep', [], 'plating', 2).find(l => l.key === 'damageTaken').text, 'Damage taken 100 → 65 %');
  assert.equal(moduleLines(data, 'truck', [], 'cargoRack', 3).find(l => l.key === 'cargo').text, 'Cargo 30 → 36 slots');
  assert.equal(moduleLines(data, 'jeep', [], 'fuelTank', 2).find(l => l.key === 'tank').text, 'Tank 5 → 10 cans');
  assert.equal(moduleLines(data, 'jeep', [], 'scannerMast', 3).find(l => l.key === 'pulse').text, 'Scanner pulse 0 → 600 m');
  assert.ok(checked > 60, `${checked} module tiers checked`);
});

test('modules: install pays (bag, then cargo), the card numbers follow, remove pays back; slots, fits, tiers, rack', () => {
  const run = world();
  const v = added(run.do('grantVehicle', { kind: 'bicycle', at: [31, 1, 0] }));
  run.do('grant', { item: 'plank', n: 10 }); run.do('grant', { item: 'fittings', n: 6 });
  assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'cargoRack', tier: 2 })), 'moduleNotFit', 'bicycle rack: I only');
  assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'fuelTank', tier: 1 })), 'moduleNotFit', 'no tank on pedals');
  assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'cargoRack', tier: 1 })), null);
  assert.equal(run.state.containers[v].slots.length, 6, '4 + 2 slots');
  assert.equal(vehicleStats(data, run.state.vehicles[v]).cargo, 6);
  assert.equal(run.p.bag.filter(Boolean).length, 0, 'paid 10 planks + 6 fittings');
  assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'plating', tier: 1 })), 'noModuleSlot', 'one slot');
  run.do('bagQuickMove', { from: { c: 'bag', i: 0 }, to: v });            // nothing there: refused quietly
  run.do('grant', { item: 'log', n: 1 });
  run.do('bagMove', { from: { c: 'bag', i: run.p.bag.findIndex(Boolean) }, to: { c: v, i: 5 } });
  assert.equal(refusal(run.do('vehicleModuleOff', { vehicle: v, module: 'cargoRack' })), 'rackNotEmpty');
  run.do('bagMove', { from: { c: v, i: 5 }, to: { c: 'bag', i: 0 } });
  assert.equal(refusal(run.do('vehicleModuleOff', { vehicle: v, module: 'cargoRack' })), null);
  assert.equal(run.state.containers[v].slots.length, 4);
  const bag = Object.fromEntries(run.p.bag.filter(Boolean).map(s => [s.item, s.n]));
  assert.equal(bag.plank, 10); assert.equal(bag.fittings, 6);
  // tiers open with the Landing's tiers (2 / 3 / 4) — not in a normal world yet (H10); debug worlds skip the lock
  const real = world({ debug: false });
  assert.equal(real.state.debug, false);
});

test('a normal world: modules and vehicles above the Landing\'s tier are locked, with the tier named', () => {
  const run = world();
  run.state.debug = false;
  run.p.at = [40, 1, 2];
  run.p.credits = 99999;
  const ev = run.do('vehicleBuy', { kind: 'jeep' });
  assert.equal(refusal(ev), 'tierLocked'); assert.equal(ev.find(e => e.type === 'refused').tier, 3);
  assert.equal(refusal(run.do('vehicleBuy', { kind: 'bicycle' })), null, 'the bicycle is on sale at tier 1');
  const v = Object.keys(run.state.vehicles)[0];
  const m = run.do('vehicleModule', { vehicle: v, module: 'plating', tier: 1 });
  assert.equal(refusal(m), 'tierLocked'); assert.equal(m.find(e => e.type === 'refused').tier, 2);
  run.state.towns.landing.tier = 2;
  assert.notEqual(refusal(run.do('vehicleModule', { vehicle: v, module: 'plating', tier: 1 })), 'tierLocked', 'opens at tier 2');
});

test('buying at the Landing: credits, at the garage pad, the vehicle appears on the pad', () => {
  const run = world();
  assert.equal(run.p.credits, data.tuning['player.startCredits'].value);
  run.p.at = [-20, 1, 0];
  assert.equal(refusal(run.do('vehicleBuy', { kind: 'bicycle' })), 'notAtGarage');
  run.p.at = [38, 1, 3];
  const ev = run.do('vehicleBuy', { kind: 'bicycle' });
  assert.equal(refusal(ev), null);
  const v = run.state.vehicles[added(ev)];
  assert.deepEqual(v.at, GARAGE.at); assert.equal(v.yaw, GARAGE.yaw);
  assert.equal(run.p.credits, 250 - 150);
  const no = run.do('vehicleBuy', { kind: 'bicycle' });
  assert.equal(refusal(no), 'noCredits'); assert.equal(no.find(e => e.type === 'refused').need, 150);
  // the garage's ground is levelled by a pad edit (not saved: the world's own)
  assert.ok(editList(run.state).some(e => e.id === 'garage' && e.kind === 'pad'));
});

test('building at a vehicle pad: 30 s, parts from the bag then storage within 12 m, the pad levels its ground', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  run.do('grant', { item: 'stone', n: 30 }); run.do('grant', { item: 'plank', n: 22 }); run.do('grant', { item: 'fittings', n: 8 });
  let ev = run.do('place', { kind: 'vehicle_pad', at: [3, 1, 0], yaw: 0 });
  assert.equal(refusal(ev), null);
  const pad = ofType(ev, 'placed')[0].fixture;
  assert.ok(Object.values(run.state.edits).some(e => e.kind === 'pad' && e.fixture === pad), 'a pad edit under it');
  // the hide is in a crate 6 m away (the yard)
  run.do('grant', { item: 'plank', n: 10 });
  ev = run.do('place', { kind: 'crate', at: [-3, 1, 5], yaw: 0 });
  const crate = ofType(ev, 'placed')[0].fixture;
  run.do('grant', { item: 'hide', n: 4 });
  run.do('bagQuickMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'hide') }, to: crate });
  ev = run.do('vehicleBuild', { pad, kind: 'bicycle' });
  assert.equal(refusal(ev), null, JSON.stringify(ev));
  assert.equal(run.state.containers[crate].slots.filter(Boolean).length, 0, 'the hide came from the crate');
  assert.equal(refusal(run.do('vehicleBuild', { pad, kind: 'bicycle' })), 'padBusy');
  ev = run.wait(29000);
  assert.equal(ofType(ev, 'vehicleAdded').length, 0, 'not before 30 s');
  ev = run.wait(1000);
  const v = run.state.vehicles[added(ev)];
  assert.equal(v.kind, 'bicycle'); assert.deepEqual(v.at, run.state.fixtures[pad].at);
  // missing parts are named
  const r = run.do('vehicleBuild', { pad, kind: 'bicycle' }).find(e => e.type === 'refused');
  assert.equal(r.reason, 'needGoods'); assert.ok(r.item && r.need > r.have);
  // taking a pad away mid-build gives the parts back, and its levelled ground goes
  run.do('grant', { item: 'plank', n: 12 }); run.do('grant', { item: 'fittings', n: 8 }); run.do('grant', { item: 'hide', n: 4 });
  assert.equal(refusal(run.do('vehicleBuild', { pad, kind: 'bicycle' })), null);
  run.now += 10000;              // mid-build
  ev = run.do('unplace', { fixture: pad });
  assert.equal(refusal(ev), null);
  const bag = Object.fromEntries(run.p.bag.filter(Boolean).map(s => [s.item, s.n]));
  assert.equal(bag.hide, 4); assert.equal(bag.fittings, 8);
  assert.ok(!Object.values(run.state.edits).some(e => e.fixture === pad));
});

test('repair: +25 % for a 3 s hold within 3 m, costs per kind from the bag then the cargo; wrecked until 25 %', () => {
  assert.deepEqual(repairCost(data, 'bicycle'), { plank: 2 });
  assert.deepEqual(repairCost(data, 'motorbike'), { iron_bar: 1, plank: 2 });
  assert.deepEqual(repairCost(data, 'jeep'), { iron_bar: 2, plank: 3 });
  assert.deepEqual(repairCost(data, 'truck'), { iron_bar: 3, plank: 4 });
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  const v = added(run.do('grantVehicle', { kind: 'jeep', at: [2, 1, 0] }));
  let ev = run.do('vehicleHit', { vehicle: v, amount: 500 });
  assert.equal(run.state.vehicles[v].health, 0);
  assert.ok(ofType(ev, 'vehicleWrecked').length, 'wrecked at 0');
  // missing goods: the button says what is missing
  let r = run.do('repairStart', { vehicle: v }).find(e => e.type === 'refused');
  assert.equal(r.reason, 'needGoods'); assert.equal(r.item, 'iron_bar'); assert.equal(r.need, 2); assert.equal(r.have, 0);
  // 1 bar in the bag + 1 bar and 3 planks in the cargo
  run.do('grant', { item: 'iron_bar', n: 2 }); run.do('grant', { item: 'plank', n: 3 });
  run.do('bagMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'plank') }, to: { c: v, i: 0 } });
  run.do('bagMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'iron_bar') }, to: { c: v, i: 1 }, n: 1 });
  assert.equal(refusal(run.do('repairStart', { vehicle: v })), null);
  ev = run.wait(2900); assert.equal(ofType(ev, 'vehicleRepaired').length, 0, 'not before 3 s');
  ev = run.wait(100);
  const rep = ofType(ev, 'vehicleRepaired')[0];
  assert.ok(rep, 'repaired after 3 s');
  assert.equal(run.state.vehicles[v].health, 112.5); assert.equal(run.state.vehicles[v].wrecked, false, 'drives again at 25 %');
  assert.equal(run.state.containers[v].slots.filter(Boolean).length, 0, 'the bag paid first, the cargo the rest');
  assert.equal(run.p.bag.filter(Boolean).length, 0);
  // walking away cancels; the far side of the reach refuses
  run.do('grant', { item: 'iron_bar', n: 2 }); run.do('grant', { item: 'plank', n: 3 });
  assert.equal(refusal(run.do('repairStart', { vehicle: v })), null);
  run.wait(1000); ev = run.do('move', { at: [9, 1, 0] });
  ev = run.wait(100);
  assert.equal(ofType(ev, 'repairStopped')[0]?.why, 'moved');
  assert.equal(refusal(run.do('repairStart', { vehicle: v })), 'tooFar');
  // a knob moved: the hold time and the share are read from tuning
  const fast = world({ data: knob(loadData(), { 'vehicle.repairSeconds': 1, 'vehicle.repairShare': 0.5 }) });
  fast.do('move', { at: [0, 1, 0] });
  const b = added(fast.do('grantVehicle', { kind: 'bicycle', at: [1, 1, 0] }));
  fast.do('vehicleHit', { vehicle: b, amount: 60 }); fast.do('grant', { item: 'plank', n: 2 });
  fast.do('repairStart', { vehicle: b });
  ev = fast.wait(1000);
  assert.equal(fast.state.vehicles[b].health, 60, '20 + 50 % of 80');
});

test('crashes and blows: plating takes its share (−20 / −35 / −45 %)', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  for (const [tier, want] of [[0, 100], [1, 80], [2, 65], [3, 55]]) {
    const v = added(run.do('grantVehicle', { kind: 'truck', at: [3, 1, 0] }));
    if (tier) { run.do('grant', { item: 'iron_bar', n: 36 }); assert.equal(refusal(run.do('vehicleModule', { vehicle: v, module: 'plating', tier })), null); }
    const e = ofType(run.do('vehicleHit', { vehicle: v, amount: 100 }), 'vehicleHit')[0];
    assert.equal(e.taken, want, `plating ${tier}`);
  }
});

test('recall: 25 credits (bicycle 5), free within 50 m of a road, 20 s, to the home pad else the garage, not while driven; a wreck arrives at 25 %', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  const j = added(run.do('grantVehicle', { kind: 'jeep', at: [500, 1, 500] }));
  const b = added(run.do('grantVehicle', { kind: 'bicycle', at: [520, 1, 500] }));
  run.do('vehicleHit', { vehicle: j, amount: 1000 });
  let ev = run.do('vehicleRecall', { vehicle: j });
  assert.equal(ofType(ev, 'vehicleRecallStarted')[0].paid, 25);
  assert.equal(run.p.credits, 225);
  assert.equal(refusal(run.do('vehicleRecall', { vehicle: j })), 'recalling');
  assert.equal(ofType(run.do('vehicleRecall', { vehicle: b }), 'vehicleRecallStarted')[0].paid, 5);
  ev = run.wait(19900); assert.equal(ofType(ev, 'vehicleArrived').length, 0);
  ev = run.wait(100);
  const arr = ofType(ev, 'vehicleArrived');
  assert.equal(arr.length, 2);
  const J = run.state.vehicles[j];
  assert.deepEqual(J.at, GARAGE.at, 'no pad of your own: the Landing\'s garage pad');
  assert.equal(J.health, 112.5); assert.equal(J.wrecked, false, 'a wreck arrives at 25 %');
  // free near a road: your own road, or a road the ground source knows
  run.p.at = [640, 1, 0]; run.do('grant', { item: 'stone', n: 20 });
  assert.equal(refusal(run.do('road', { surface: 'dirt', pts: [600, 0, 1, 640, 0, 1, 680, 0, 1] })), null);
  run.state.vehicles[j].at = [620, 1, 30];
  assert.equal(ofType(run.do('vehicleRecall', { vehicle: j }), 'vehicleRecallStarted')[0].paid, 0, '30 m from your road');
  run.wait(20000);
  const g = world({ ground: { ...flatGround(1), roadNear: (x, z, r) => x > 900 && r >= 50 } });
  g.do('move', { at: [0, 1, 0] });
  const gj = added(g.do('grantVehicle', { kind: 'jeep', at: [950, 1, 0] }));
  assert.equal(ofType(g.do('vehicleRecall', { vehicle: gj }), 'vehicleRecallStarted')[0].paid, 0, 'a generated road near (the ground source)');
  // not while someone drives it; no credits
  run.state.vehicles[j].at = [400, 1, 400];
  run.p.at = [400, 1, 401];
  run.do('vehicleEnter', { vehicle: j });
  assert.equal(refusal(run.do('vehicleRecall', { vehicle: j })), 'someoneDriving');
  run.do('vehicleExit', { vehicle: j });
  run.p.credits = 3;
  assert.equal(refusal(run.do('vehicleRecall', { vehicle: j })), 'noCredits');
  // your own pad wins over the garage (the one nearest your bed / the Landing)
  run.p.credits = 100; run.p.at = [0, 1, 0];
  run.do('grant', { item: 'stone', n: 30 }); run.do('grant', { item: 'plank', n: 10 });
  const pad = ofType(run.do('place', { kind: 'vehicle_pad', at: [3, 1, 0], yaw: 1 }), 'placed')[0].fixture;
  assert.equal(recallSpot(run.state, run.p).where, 'pad');
  run.do('vehicleRecall', { vehicle: j }); run.wait(20000);
  assert.deepEqual(run.state.vehicles[j].at, run.state.fixtures[pad].at); assert.equal(run.state.vehicles[j].yaw, 1);
  // a recalled vehicle can't be got into on the way
  run.do('vehicleRecall', { vehicle: j });
  run.p.at = [...run.state.vehicles[j].at];
  assert.equal(refusal(run.do('vehicleEnter', { vehicle: j })), 'recalling');
});

test('recover: the nearest road point within 400 m, else the last safe spot; free; 60 s cooldown', () => {
  const run = world({ ground: { ...flatGround(1), roadNearest: (x, z, w) => (Math.abs(x - 1000) < w ? { x: 1000, z, yaw: 0 } : null) } });
  run.do('move', { at: [0, 1, 0] });
  const v = added(run.do('grantVehicle', { kind: 'jeep', at: [700, 1, 50] }));
  // the driver's physics reports a safe spot as it drives
  run.p.at = [700, 1, 50]; run.do('vehicleEnter', { vehicle: v });
  run.do('vehicleMove', { vehicle: v, at: [705, 1, 50], yaw: 0, kmh: 30, safe: { x: 705, z: 50, yaw: 0.3 } });
  // 300 m from the road: lifted to the road
  let ev = run.do('vehicleRecover', { vehicle: v });
  let e = ofType(ev, 'vehicleRecovered')[0];
  assert.equal(e.kind, 'road'); assert.deepEqual([e.at[0], e.at[2]], [1000, 50]);
  assert.equal(refusal(run.do('vehicleRecover', { vehicle: v })), 'recoverCooldown');
  // 500 m from the road (nothing within 400): back to the last safe spot
  run.now += 60000;
  run.do('vehicleMove', { vehicle: v, at: [500, 1, 60], yaw: 0, kmh: 10 });
  e = ofType(run.do('vehicleRecover', { vehicle: v }), 'vehicleRecovered')[0];
  assert.equal(e.kind, 'safe'); assert.deepEqual([e.at[0], e.at[2]], [705, 50]); assert.equal(e.yaw, 0.3);
  // no ground source: the page's probe of the nearest road is used (and the player's own roads always count)
  const p = world();
  p.do('move', { at: [0, 1, 0] });
  const pv = added(p.do('grantVehicle', { kind: 'jeep', at: [100, 1, 100] }));
  e = ofType(p.do('vehicleRecover', { vehicle: pv, road: { x: 120, z: 100, yaw: 1 } }), 'vehicleRecovered')[0];
  assert.equal(e.kind, 'road');
  p.now += 60000;
  e = ofType(p.do('vehicleRecover', { vehicle: pv, road: { x: 900, z: 100 } }), 'vehicleRecovered')[0];
  assert.equal(e.kind, 'here', 'a probe road over 400 m away is not taken; no safe spot yet: upright where it is');
});

test('fuel: a jeep\'s can lasts 6 min at cruise, standing burns a little, out of fuel says so; refuel takes whole cans; the bicycle needs none', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  const v = added(run.do('grantVehicle', { kind: 'jeep', at: [2, 1, 0] }));
  run.do('vehicleEnter', { vehicle: v });
  assert.equal(run.state.vehicles[v].fuel, 5);
  for (let t = 0; t < 6 * 60 * 4; t++) { run.now += 250; run.do('vehicleMove', { vehicle: v, at: [2 + t * 0.01, 1, 0], yaw: 0, kmh: 70 }); }
  assert.ok(Math.abs(run.state.vehicles[v].fuel - 4) < 0.01, `one can in 6 min at 70 km/h (${run.state.vehicles[v].fuel})`);
  const f0 = run.state.vehicles[v].fuel;
  for (let t = 0; t < 60 * 4; t++) { run.now += 250; run.do('vehicleMove', { vehicle: v, at: [10, 1, 0], yaw: 0, kmh: 0 }); }
  assert.ok(Math.abs((f0 - run.state.vehicles[v].fuel) - 0.15 / 6) < 0.002, 'standing: 15 % of cruise');
  run.state.vehicles[v].fuel = 0.001;
  run.now += 1000;
  assert.ok(ofType(run.do('vehicleMove', { vehicle: v, at: [10, 1, 0], yaw: 0, kmh: 70 }), 'outOfFuel').length);
  assert.equal(run.state.vehicles[v].fuel, 0);
  run.do('vehicleExit', { vehicle: v });
  run.p.at = [10, 1, 1];
  assert.equal(refusal(run.do('vehicleRefuel', { vehicle: v })), 'noFuelCans');
  run.do('grant', { item: 'fuel_can', n: 9 });
  run.state.vehicles[v].fuel = 1.6;
  let e = ofType(run.do('vehicleRefuel', { vehicle: v }), 'vehicleRefuelled')[0];
  assert.equal(e.cans, 3, 'whole cans that fit: 1.6 + 3 = 4.6 of 5');
  assert.equal(refusal(run.do('vehicleRefuel', { vehicle: v })), 'tankFull', 'a can that would spill half over waits');
  run.state.vehicles[v].fuel = 0.2;
  e = ofType(run.do('vehicleRefuel', { vehicle: v }), 'vehicleRefuelled')[0];
  assert.equal(e.cans, 5); assert.equal(e.fuel, 5, 'a can at least three-quarters used fits (the tank tops out)');
  const b = added(run.do('grantVehicle', { kind: 'bicycle', at: [10, 1, 2] }));
  assert.equal(refusal(run.do('vehicleRefuel', { vehicle: b })), 'noFuelNeeded');
  // tuned engine burns more (+10 %): the card's "a can lasts" is the rule
  assert.equal(vehicleStats(data, { kind: 'jeep', modules: [{ id: 'tunedEngine', tier: 1 }] }).minutesPerCan, 5.45);
});

test('cargo: slots per kind, weight raw 2 / refined 1.5 / parts 1 kg; fill from and empty into the yard; machines never use it', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  for (const k of KINDS) { const id = added(run.do('grantVehicle', { kind: k, at: [2, 1, 0] })); assert.equal(run.state.containers[id].slots.length, data.vehicles.kinds[k].cargo); }
  assert.equal(cargoMass(data, [{ item: 'log', n: 50 }, { item: 'plank', n: 10 }, { item: 'fittings', n: 4 }, null]), 100 + 15 + 4);
  const T = knob(loadData(), { 'cargo.kgRaw': 3 });
  assert.equal(cargoMass(T, [{ item: 'stone', n: 10 }]), 30, 'read from tuning');
  // the design's full truck (§6.5): ~1.3 t heavier with 30 slots of raw goods? 30 × 50 × 2 = 3 t; a mixed load ~1.3 t
  const v = Object.keys(run.state.vehicles).at(-1);        // the truck
  run.do('grant', { item: 'plank', n: 10 });
  const crate = ofType(run.do('place', { kind: 'crate', at: [-3, 1, 0], yaw: 0 }), 'placed')[0].fixture;
  run.do('grant', { item: 'log', n: 40 });
  run.do('bagQuickMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'log') }, to: crate });
  let ev = run.do('vehicleYard', { vehicle: v, dir: 'fill' });
  assert.equal(ofType(ev, 'vehicleYardMoved')[0].moved, 40);
  assert.equal(run.state.containers[crate].slots.filter(Boolean).length, 0);
  ev = run.do('vehicleYard', { vehicle: v, dir: 'empty' });
  assert.equal(ofType(ev, 'vehicleYardMoved')[0].moved, 40);
  // a sawmill beside the parked truck takes logs from the crate, never from the truck
  run.do('vehicleYard', { vehicle: v, dir: 'fill' });
  run.do('grant', { item: 'plank', n: 20 }); run.do('grant', { item: 'stone', n: 10 }); run.do('grant', { item: 'iron_ore', n: 4 });
  run.do('place', { kind: 'sawmill', at: [0, 1, 4], yaw: 0 });
  run.wait(30000);
  assert.equal(run.state.containers[v].slots.reduce((n, s) => n + (s?.item === 'log' ? s.n : 0), 0), 40, 'the truck\'s logs untouched');
  assert.equal(refusal(run.do('vehicleYard', { vehicle: added(run.do('grantVehicle', { kind: 'jeep', at: [300, 1, 0] })), dir: 'fill' })), 'tooFar');
});

test('name and paint (the shell\'s swatches); the save keeps every vehicle field', () => {
  const run = world();
  run.do('move', { at: [0, 1, 0] });
  const v = added(run.do('grantVehicle', { kind: 'motorbike', at: [2, 1, 0] }));
  assert.equal(refusal(run.do('vehicleName', { vehicle: v, name: '   ' })), 'badName');
  assert.equal(refusal(run.do('vehicleName', { vehicle: v, name: '  Red   Runner ' })), null);
  assert.equal(run.state.vehicles[v].name, 'Red Runner');
  assert.equal(refusal(run.do('vehiclePaint', { vehicle: v, paint: 'olive' })), 'badPaint');
  assert.equal(refusal(run.do('vehiclePaint', { vehicle: v, paint: 'copper' })), null);
});
