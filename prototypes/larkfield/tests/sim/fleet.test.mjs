// The vehicles in the world (PLAN §2.6, round 3 L10 sim side): js/sim/world.js holds the fleet (js/sim/vehicle.js
// createFleet) and js/sim/garage.js — the drive ops through world.apply, driving through world.step (the driver's `in`),
// seated players carried at their seat, the never-hurt rule against a player on foot, a walker sliding round a parked
// car, the snapshot (s.d.vehicles / trailers / crates / garage, me.vehicle), the overnight rules (off the farm → home, on
// the farm lane → the verge, rain → mud), Garage → Bring it home, the hose, the log grapple, the harvester's hopper,
// crates packed / carried / loaded / sold from a load at a buyer's dock, shop deliveries, and the save round trip.
//   node --test prototypes/larkfield/tests/sim/fleet.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data } from './helpers.mjs';
import { createFarmWorld } from '../../js/sim/world.js';
import { boxesOf, clearance, vehicleSpec } from '../../js/sim/vehicle.js';
import * as Gar from '../../js/sim/garage.js';
import { tileAt, idx, GROUND, DEBRIS } from '../../js/sim/farm.js';
import { add, count, newBag } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { createSnapper, applyDelta } from '../../js/net/snap.js';

const world = (seed = 3, d = data) => { const w = createFarmWorld({ seed, data: d }); w.join('p1', { name: 'Robin' }); return w; };
const drive = (w, op, extra = {}) => w.apply('p1', { type: 'drive', op, ...extra });
const stick = (w, mx, mz, secs, act = false) => { for (let t = 0; t < secs; t += 0.05) w.step(0.05, [{ player: 'p1', seq: 1, mx, mz, act, held: false }]); };
const beside = (w, v, d = 1.4) => { const sp = vehicleSpec(data, v.kind); w.moveTo('p1', [v.pos[0] + Math.cos(v.yaw) * (sp.hw + d * 0.5), 0, v.pos[2] - Math.sin(v.yaw) * (sp.hw + d * 0.5)]); };
const sleep = w => { w.apply('p1', { type: 'ui', op: 'sleep' }); return w.endDay(); };
const place = (w, v, x, z, yaw = 0) => { v.pos = [x, w.ground.groundY(x, z), z]; v.yaw = yaw; v.speed = 0; };
const farmXZ = (w, lx, lz) => { const o = data.world.map.farm.origin; return [o[0] + lx, o[1] + lz]; };

test('a new farm: Abel\'s hatchback in a garage bay, broken until Pike\'s fixes it; the snapshot carries vehicles, trailers, crates, the garage and me.vehicle', () => {
  const w = world();
  const h = w.fleet.vehicles.find(v => v.kind === 'hatchback');
  assert.ok(h && h.broken, 'the old hatchback stands there broken');
  const bays = Gar.garageBays(data, w.farm);
  assert.equal(Gar.bayOf(bays, h), 0, 'in the first bay');
  const s = w.snapshot('p1');
  for (const k of ['vehicles', 'trailers', 'crates', 'garage']) assert.ok(k in s, k);
  assert.equal(s.vehicles[0].id, h.id); assert.equal(s.vehicles[0].broken, true);
  assert.equal(s.garage.bays.length, 2); assert.equal(s.garage.vehicles[0].home, true);
  assert.equal(s.me.vehicle, null);
  beside(w, h);
  const r = drive(w, 'enter');
  assert.equal(r.ok, false); assert.match(r.why, /Pike's/);
  // every drive op the client may send passes the protocol
  for (const op of ['enter', 'exit', 'seat', 'hitch', 'unhitch', 'implement', 'lower', 'raise', 'load', 'sell_load', 'horn', 'grab', 'drop', 'empty', 'fill', 'wash', 'home']) assert.ok(validate('up', { type: 'drive', op, vehicle: 'pickup' }).ok, op);
  // the snapshot deltas carry trailers as a list (gone ids too)
  const snap = createSnapper(); let st = null;
  const t = w.giveImplement('trailer');
  st = applyDelta(st, snap.next(w.snapshot('p1')).d, true);
  assert.ok(st.trailers.some(x => x.id === t));
  delete w.fleet.trailers[t];
  const d = snap.next(w.snapshot('p1')); st = applyDelta(st, d.d, d.full);
  assert.ok(!st.trailers.some(x => x.id === t), 'a trailer gone from the farm leaves the client state');
});

test('the day-3 intro brings the bicycle (a gift); a fixed vehicle drives with the stick, carries its driver and stops for a farmer on foot', () => {
  const w = world(4);
  for (let k = 0; k < 3; k++) sleep(w);
  assert.ok(w.fleet.vehicles.some(v => v.kind === 'bicycle'), 'the bicycle came with Calvin\'s day-3 gift');
  const h = w.fleet.vehicles.find(v => v.kind === 'hatchback'); delete h.broken;
  beside(w, h);
  const e = drive(w, 'enter');
  assert.ok(e.ok && e.driver, JSON.stringify(e));
  assert.deepEqual(w.snapshot('p1').me.vehicle, { id: h.id, seat: 0, driver: true });
  const z0 = h.pos[2];
  stick(w, 0, 1, 2);
  assert.ok(h.pos[2] - z0 > 4, `it drove (${(h.pos[2] - z0).toFixed(1)} m)`);
  const p = w.save.players.p1.pos;
  assert.ok(Math.hypot(p[0] - h.pos[0], p[2] - h.pos[2]) < 1.5, 'the driver rides at the seat');
  assert.equal(drive(w, 'exit').ok, false, 'Stop first');
  stick(w, 0, 0, 3);
  const x = drive(w, 'exit');
  assert.ok(x.ok, x.why);
  assert.deepEqual(w.snapshot('p1').me.vehicle, null);
  // a second farmer on foot straight ahead: full gas at them (Classic), never closer than stopGap (contact never happens)
  w.join('p2', { name: 'Sam' });
  const b0 = Gar.garageBays(data, w.farm)[0]; place(w, h, b0.at[0], b0.at[1], 0);      // back in its bay, the yard ahead clear
  const [ax, az] = [h.pos[0], h.pos[2] + 22];
  w.moveTo('p2', [ax, 0, az]);
  beside(w, h); assert.ok(drive(w, 'enter').ok);
  w.apply('p1', { type: 'ui', op: 'settings', id: 'driving', value: 'classic' });     // Classic: no steering round them — it must stop
  let closest = Infinity;
  for (let t = 0; t < 8; t += 0.05) {
    w.step(0.05, [{ player: 'p1', seq: 2, mx: 0, mz: 1, act: false, held: false }]);
    const q = w.save.players.p2.pos;
    closest = Math.min(closest, clearance(boxesOf(h, { data, trailers: w.fleet.trailers }), q[0], q[2], 0.35));
  }
  assert.ok(closest >= data.tuning['vehicles.stopGap'].value - 0.05, `closest ${closest.toFixed(2)} m`);
  assert.ok(closest < 3, `it drove right up to them (${closest.toFixed(2)} m) and stopped`);
  stick(w, 0, 0, 3); assert.ok(drive(w, 'exit').ok);
  // a walker who walks into the parked car slides round it
  const sp = vehicleSpec(data, h.kind);
  w.moveTo('p1', [h.pos[0], 0, h.pos[2] - sp.hl - 3]);
  stick(w, 0, 1, 2.5);
  const q = w.save.players.p1.pos;
  assert.ok(clearance(boxesOf(h, { data, trailers: {} }), q[0], q[2], 0.35) >= -0.02, 'never inside a parked car');
});

test('overnight: a vehicle left off the farm comes home (a journal line), one on the farm lane moves to the verge; rain muddies what stands outside; the hose washes it; Bring it home', () => {
  const w = world(5);
  const pk = w.giveVehicle('pickup'), jp = w.giveVehicle('jeep');
  const town = data.world.map.spawn.town;
  place(w, pk, town[0] + 4, town[1] + 30);
  const [lx, lz] = farmXZ(w, 60, 0); place(w, jp, lx, lz, Math.PI / 2);
  assert.ok(Gar.onRoad(w.ground, jp.pos[0], jp.pos[2], w.farm), 'the jeep stands on the farm lane');
  w.dev({ op: 'weather', kind: 'rain', when: 'today' });
  const r = sleep(w);
  assert.ok(Gar.bayOf(Gar.garageBays(data, w.farm), pk) >= 0 || Gar.onFarm(w.farm, pk.pos[0], pk.pos[2]), 'the pickup is home');
  assert.ok(r.summaries.p1.notes.some(n => n.key === 'vehicle_home' && /pickup/i.test(n.text)), 'a journal line says so');
  assert.ok(!Gar.onRoad(w.ground, jp.pos[0], jp.pos[2], w.farm), 'the jeep was moved off the lane');
  assert.ok(Gar.onFarm(w.farm, jp.pos[0], jp.pos[2]) && Math.hypot(jp.pos[0] - lx, jp.pos[2] - lz) < 12, 'to the verge beside it');
  assert.ok(w.save.log.some(l => l.key === 'vehicle_verge'));
  assert.ok(jp.mud >= data.tuning['vehicles.mudRain'].value, `mud after rain ${jp.mud}`);
  // the hose by the garage washes it
  w.moveTo('p1', [jp.pos[0] + 2, 0, jp.pos[2]]);
  assert.equal(drive(w, 'wash').ok, false, 'not by the hose');
  assert.ok(drive(w, 'home', { vehicle: jp.id }).ok, 'Garage → Bring it home');
  assert.ok(Gar.bayOf(Gar.garageBays(data, w.farm), jp) >= 0 || Math.hypot(jp.pos[0] - Gar.garageBays(data, w.farm)[0].at[0], jp.pos[2] - Gar.garageBays(data, w.farm)[0].at[1]) < 40);
  w.moveTo('p1', [jp.pos[0] + 2.5, 0, jp.pos[2]]);
  assert.ok(drive(w, 'wash').ok); assert.equal(jp.mud, 0);
  assert.equal(drive(w, 'home', { vehicle: pk.id }).ok, false, 'home already');
  // driving off-road in the wet muddies it; Settings → mud off keeps it clean
  w.dev({ op: 'weather', kind: 'rain', when: 'today' });
  beside(w, pk); assert.ok(drive(w, 'enter').ok);
  stick(w, 0, 1, 3); stick(w, 0, 0, 3);
  assert.ok(pk.mud > 0, `mud ${pk.mud}`);
  w.apply('p1', { type: 'ui', op: 'settings', value: { mud: false } });
  const m0 = pk.mud; stick(w, 1, 0, 3); stick(w, 0, 0, 3);
  assert.equal(pk.mud, m0, 'mud off: no more mud');
  // Classic driving is a setting the sim reads
  assert.ok(w.apply('p1', { type: 'ui', op: 'settings', id: 'driving', value: 'classic' }).ok);
  assert.equal(w.snapshot('p1').me.driving, 'classic');
});

test('the log grapple picks up the farm\'s fallen logs and stumps (4 in the cradle) and drops them by the chopping block; the block splits from that pile', () => {
  const w = world(6);
  const tr = w.giveVehicle('tractor'); w.giveImplement('log_grapple');
  beside(w, tr); assert.ok(drive(w, 'enter').ok);
  assert.equal(drive(w, 'grab').ok, false, 'no grapple fitted');
  assert.ok(drive(w, 'implement', { implement: 'log_grapple' }).ok);
  assert.equal(drive(w, 'implement', { implement: 'harvester' }).ok, false, 'not owned');
  // a fallen log and a stump on the farm grid right behind the grapple
  const f = w.farm, sp = vehicleSpec(data, 'tractor');
  const gz = tr.pos[2] + sp.mount[2] - 1, [ti, tj] = tileAt(f, tr.pos[0], gz);
  const logK = idx(f, ti, tj), stumpK = idx(f, ti + 1, tj);
  f.debris[logK] = DEBRIS.indexOf('log'); f.ground[logK] = GROUND.debris;
  f.debris[stumpK] = DEBRIS.indexOf('stump_small'); f.ground[stumpK] = GROUND.debris;
  const g1 = drive(w, 'grab'), g2 = drive(w, 'grab');
  assert.ok(g1.ok && g2.ok, `${g1.why} ${g2.why}`);
  assert.equal(tr.implement.logs, 2);
  assert.equal(f.debris[logK], 0); assert.equal(f.debris[stumpK], 0);
  assert.ok(w.tiles().patch.length, 'the cleared tiles go out');
  assert.equal(drive(w, 'grab').ok, false, 'nothing else in reach');
  assert.equal(drive(w, 'drop').ok, false, 'not by the chopping block');
  const block = data.world.places.farmhouse.anchors['farmhouse.chopping-block'].at;
  place(w, tr, block[0] + 4, (block[2] ?? block[1]) + 3);
  const d = drive(w, 'drop');
  assert.ok(d.ok && d.to === 'pile' && d.n === 2, JSON.stringify(d));
  assert.equal(w.snapshot('p1').garage.logPile, 2);
  stick(w, 0, 0, 1); assert.ok(drive(w, 'exit').ok);
  w.save.players.p1.tools.maul ||= 'basic';
  w.moveTo('p1', [block[0], 0, (block[2] ?? block[1]) + 1]);
  const sp2 = w.apply('p1', { type: 'use', thing: 'chopping_block', verb: 'split' });
  assert.ok(sp2.ok, sp2.why);
  assert.equal(w.snapshot('p1').garage.logPile, 1, 'split from the pile (the bag had no logs)');
});

test('the harvester\'s hopper empties into the shipping bin, or packed in crates onto a trailer beside it', () => {
  const w = world(7);
  const tr = w.giveVehicle('tractor'); w.giveImplement('harvester');
  beside(w, tr); assert.ok(drive(w, 'enter').ok);
  assert.ok(drive(w, 'implement', { implement: 'harvester' }).ok);
  assert.equal(drive(w, 'empty').ok, false, 'empty hopper');
  add(tr.implement.hopper, data, 'radish', 0, 30);
  const [bx, bz] = farmXZ(w, data.world.map.farm.bin[0], data.world.map.farm.bin[1]);
  place(w, tr, bx + 5, bz + 2);
  const e = drive(w, 'empty');
  assert.ok(e.ok && e.to === 'bin' && e.n === 30, JSON.stringify(e));
  assert.equal(w.save.bin.find(x => x.item === 'radish').n, 30);
  // beside a trailer away from the bin: crates on the trailer
  add(tr.implement.hopper, data, 'radish', 0, 30);
  place(w, tr, bx + 40, bz + 10);
  const tid = w.giveImplement('trailer'), t = w.fleet.trailers[tid];
  t.pos = [tr.pos[0] + 3.5, tr.pos[1], tr.pos[2]];
  const e2 = drive(w, 'empty');
  assert.ok(e2.ok && e2.to === tid, JSON.stringify(e2));
  const aboard = w.fleet.crates.list.filter(c => c.in?.vehicle === tid);
  assert.equal(aboard.reduce((n, c) => n + c.n, 0), 30); assert.equal(aboard.length, 2, '24 + 6');
  assert.equal(w.snapshot('p1').trailers.find(x => x.id === tid).crates, 2);
});

test('crates: pack by the bin, carry one (walk 70 %), load the pickup, sell the load at a buyer\'s dock — and the save keeps it all', () => {
  const w = world(8);
  const pk = w.giveVehicle('pickup');
  const p = w.save.players.p1;
  add(p.bag, data, 'radish', 1, 30);
  const [bx, bz] = farmXZ(w, data.world.map.farm.bin[0], data.world.map.farm.bin[1]);
  w.moveTo('p1', [bx + 1, 0, bz + 1]);
  const pack = w.apply('p1', { type: 'use', thing: 'packing', verb: 'load', item: 'radish' });
  assert.ok(pack.ok, pack.why); assert.equal(pack.crates.length, 2);
  assert.equal(count(p.bag, 'radish'), 0);
  const c0 = w.fleet.crates.list[0];
  w.moveTo('p1', [c0.at[0] + 0.5, 0, c0.at[2]]);
  assert.ok(w.apply('p1', { type: 'use', thing: 'crate:' + c0.id, verb: 'pick_up' }).ok);
  assert.equal(w.snapshot('p1').me.carrying, c0.id);
  const a = w.save.players.p1.pos.slice(); stick(w, 1, 0, 1);
  const carried = Math.hypot(w.save.players.p1.pos[0] - a[0], w.save.players.p1.pos[2] - a[2]);
  assert.ok(carried < 0.75 * data.tuning['move.jog'].value * 1.05, `carrying walks slower (${carried.toFixed(2)} m/s)`);
  place(w, pk, w.save.players.p1.pos[0] + 4, w.save.players.p1.pos[2]);
  w.moveTo('p1', [pk.pos[0] - 3.2, 0, pk.pos[2]]);
  const ld = w.apply('p1', { type: 'use', thing: 'vehicle:' + pk.id, verb: 'load' });
  assert.ok(ld.ok, ld.why);
  // Load all: the driver by the bin loads the other crate
  beside(w, pk); assert.ok(drive(w, 'enter').ok);
  place(w, pk, bx + 3, bz + 4);
  const la = drive(w, 'load'); assert.ok(la.ok, la.why);
  assert.equal(w.snapshot('p1').vehicles.find(v => v.id === pk.id).crates, 2);
  assert.equal(drive(w, 'sell_load').ok, false, 'not at a dock');
  // the general store's door: a buyer's dock
  const door = data.world.map.shopDoors.general_store.at;
  place(w, pk, door[0], door[1] + 6);
  w.dev({ op: 'minute', minute: 600 });
  const sl = drive(w, 'sell_load');
  assert.ok(sl.ok, sl.why);
  const view = sl.events[0].view;
  assert.ok(view.load.some(l => l.item === 'radish' && l.n === 30), 'the Sell tab lists the load');
  const purse = w.save.purse;
  const sold = w.apply('p1', { type: 'ui', op: 'sell', shop: sl.events[0].id, item: 'radish', q: 1, n: 30, value: 'load' });
  assert.ok(sold.ok, sold.why);
  assert.ok(w.save.purse > purse, 'paid');
  assert.equal(w.fleet.crates.list.filter(c => c.in?.vehicle === pk.id).length, 0, 'the crates are gone with the goods');
  assert.equal(count(p.bag, 'radish'), 0, 'nothing went into the bag');
  // the save keeps vehicles, trailers, crates, attachments and the broken flag
  w.giveImplement('trailer'); w.giveImplement('tiller');
  stick(w, 0, 0, 1); drive(w, 'exit');
  const save = JSON.parse(JSON.stringify(w.export()));
  const w2 = createFarmWorld({ save, data });
  assert.deepEqual(w2.fleet.vehicles.map(v => [v.id, v.kind, !!v.broken]), w.fleet.vehicles.map(v => [v.id, v.kind, !!v.broken]));
  assert.deepEqual(Object.keys(w2.fleet.trailers), Object.keys(w.fleet.trailers));
  assert.deepEqual(w2.save.implements, ['tiller']);
});

test('Pike\'s sells vehicles and attachments (items.json + shops.json): a vehicle is driven over at once into a free garage bay, an attachment is owned at once, the repair and the extension take the night; Undo takes it back', () => {
  const w = world(9);
  w.save.purse = 200000; w.save.farmLevel = { ...w.save.farmLevel, level: 9 };
  w.dev({ op: 'minute', minute: 600 });
  const door = data.world.map.shopDoors.pikes.at; w.moveTo('p1', [door[0], 0, door[1] + 2]);
  assert.ok(w.apply('p1', { type: 'ui', op: 'open', shop: 'pikes' }).ok);
  const view = w.apply('p1', { type: 'ui', op: 'open', shop: 'pikes', tab: 'buy' });
  const rows = view.events?.find(e => e.op === 'shop')?.view?.rows || [];
  const pk = rows.find(r => r.item === 'vehicle_pickup');
  assert.ok(rows.length, 'the shop view'); {
    assert.equal(pk.section, 'vehicles'); assert.equal(pk.price, 12000);
    assert.deepEqual([pk.facts.seats, pk.facts.crates, pk.facts.speed], [2, 8, 65], 'seats, crates, km/h in numbers');
    assert.equal(rows.find(r => r.item === 'att_tiller').facts.width, 3);
  }
  const buy = item => w.apply('p1', { type: 'ui', op: 'buy', shop: 'pikes', item, n: 1 });
  const b1 = buy('vehicle_pickup');
  assert.ok(b1.ok, b1.why);
  const pickup = w.fleet.vehicles.find(v => v.kind === 'pickup');
  assert.ok(pickup, 'the pickup is on the farm at once');
  assert.equal(Gar.bayOf(Gar.garageBays(data, w.farm), pickup), 1, 'in the free garage bay (the hatchback has the first)');
  const again = buy('vehicle_pickup'); assert.equal(again.ok, false); assert.match(again.why, /have one/);
  const ti = buy('att_tiller'); assert.equal(ti.ok, false); assert.match(ti.why, /tractor/);
  assert.ok(buy('vehicle_tractor').ok);
  const tr = w.fleet.vehicles.find(v => v.kind === 'tractor');
  assert.ok(tr, 'the tractor arrives: no bay left, so the yard behind them');
  assert.ok(buy('att_tiller').ok); assert.ok(w.save.implements.includes('tiller'));
  const wide = buy('att_wide_tiller'); assert.ok(wide.ok, wide.why);
  assert.ok(buy('att_trailer').ok); assert.ok(Object.values(w.fleet.trailers).some(t => t.kind === 'trailer'));
  // Undo takes the trailer back (nobody moved it)
  assert.ok(w.apply('p1', { type: 'ui', op: 'undo', shop: 'pikes' }).ok);
  assert.ok(!Object.values(w.fleet.trailers).some(t => t.kind === 'trailer'), 'Undo took the trailer back');
  w.save.clock = { ...w.save.clock, day: 8 };                       // the repair is on offer from spring 6 (a Monday: Pike's is shut on Sundays)
  const b2 = buy('car_fix'), b3 = buy('garage_extension');
  assert.ok(b2.ok && b3.ok, `${b2.why} ${b3.why}`);
  assert.match(buy('car_fix').why, /tomorrow/);
  w.apply('p1', { type: 'ui', op: 'close' });
  const r = sleep(w);
  assert.ok(!w.fleet.vehicles.find(v => v.kind === 'hatchback').broken, 'fixed');
  assert.equal(Gar.garageBays(data, w.farm, w.save.garageExtension).length, 4, 'four bays');
  assert.ok(r.summaries.p1.notes.some(n => n.key === 'vehicle_fixed'));
});

test('the garage bays: a pickup drives straight in from the farm lane to each bay (no tree in the way), and a rig wedged against trees front and back is nudged clear', () => {
  const w = world(12);
  const pk = w.giveVehicle('pickup');
  const h = w.fleet.vehicles.find(v => v.kind === 'hatchback'); h.pos = [h.pos[0] + 300, h.pos[1], h.pos[2]];        // out of the way
  w.save.vehicleOrders = [];
  for (const bay of Gar.garageBays(data, w.farm, true)) {
    for (const v of w.fleet.vehicles) v.seats = v.seats.map(() => null);
    place(w, pk, bay.at[0], bay.at[1] + 14, Math.PI);                  // on the lane, nose to the barn
    beside(w, pk); assert.ok(drive(w, 'enter').ok);
    for (let t = 0; t < 30 && Math.hypot(pk.pos[0] - bay.at[0], pk.pos[2] - bay.at[1]) > 1; t += 0.05) { const d = Math.hypot(pk.pos[0] - bay.at[0], pk.pos[2] - bay.at[1]), k = Math.max(0.12, Math.min(1, d / 10)); w.step(0.05, [{ player: 'p1', seq: 1, mx: (bay.at[0] - pk.pos[0]) * 0.3 * k, mz: -k, act: false, held: false }]); }
    stick(w, 0, 0, 2);
    assert.ok(Math.hypot(pk.pos[0] - bay.at[0], pk.pos[2] - bay.at[1]) < 1.2, `into bay at ${bay.at.map(Math.round)}: stopped at ${pk.pos.map(Math.round)}`);
    drive(w, 'exit');
  }
  // wedged: a walk that blocks everything but where it stands (trees nose and tail) → after 1.5 s of pushing it is put clear
  const W = w.ground.walk(), at = [pk.pos[0], pk.pos[2]];
  const fakeWalk = { ...W, blockedAt: (x, z, r) => { const d = Math.hypot(x - at[0], z - at[1]); return d > 2.2 && d < 5 ? 'thing' : W.blockedAt(x, z, r); } };
  const was = w.ground.walk; w.ground.walk = () => fakeWalk;
  try {
    for (const v of w.fleet.vehicles) v.seats = v.seats.map(() => null);
    beside(w, pk, 0.5); const e = drive(w, 'enter'); assert.ok(e.ok, JSON.stringify(e));
    const p0 = pk.pos.slice();
    stick(w, 0, -1, 3);
    assert.ok(Math.hypot(pk.pos[0] - p0[0], pk.pos[2] - p0[2]) > 0.3, `nudged clear (moved ${Math.hypot(pk.pos[0] - p0[0], pk.pos[2] - p0[2]).toFixed(2)} m)`);
  } finally { w.ground.walk = was; }
});

test('a pickup parked overlapping a tree (an old save) can always back out: moves that do not make the overlap worse are allowed', () => {
  const w = world(13);
  const pk = w.giveVehicle('pickup');
  const o = data.world.map.farm.origin, tree = data['farm-dressing'].trees.find(t => t.id === 'oak' && t.h === 22);
  const tx = o[0] + tree.at[0], tz = o[1] + tree.at[1];
  place(w, pk, tx - 2.2, tz, Math.PI / 2);                           // facing east, its nose over the trunk
  beside(w, pk); assert.ok(drive(w, 'enter').ok);
  const p0 = pk.pos.slice();
  stick(w, -1, 0, 1.2);                                                // west: back out
  assert.ok(Math.hypot(pk.pos[0] - p0[0], pk.pos[2] - p0[2]) > 0.8, `it backs out (${Math.hypot(pk.pos[0] - p0[0], pk.pos[2] - p0[2]).toFixed(2)} m)`);
});
void newBag;
