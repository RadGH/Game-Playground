// Vehicles at work (PLAN §2.6): attachments go through the SAME tile verbs as the hand tools (a 3-wide pass == three
// hand passes, byte for byte), the hoppers and the tank empty as they work, crates pack / load / sell from a load, and
// the fleet speaks the protocol's `drive` ops with plain refusals. Also: the game's vehicle rows match the Vehicle Kit's
// sockets (lessons rule 22: what is drawn and what is driven come from one source).
//   node --test prototypes/larkfield/tests/sim/vehicle-work.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data } from './helpers.mjs';
import * as V from '../../js/sim/vehicle.js';
import * as Cr from '../../js/sim/crates.js';
import { createFarm, tileCentre, idx, VERBS, GROUND, ARRAY_NAMES } from '../../js/sim/farm.js';
import { newBag, add, count } from '../../js/sim/items.js';
import { validate } from '../../js/net/protocol.js';
import { modelSpec } from '../../../../vehiclekit/js/spec.js';

const ctx = { data, season: 'spring', minute: 600, day: 1, weatherKind: 'clear', farmingLevel: 1 };
/** a tractor centred on tile (i, j) facing +z (rows of increasing j), driven `metres` with the attachment down */
function pass(farm, kind, i, j, metres, setup = () => {}) {
  const c = tileCentre(farm, i, j), v = V.newVehicle(data, 'tractor', { at: [c[0], 0, c[2]], yaw: 0 });
  assert.ok(V.fitImplement(v, data, kind).ok);
  setup(v);
  v.lowered = true;
  const env = { data, farm, ctx, vehicles: [v], bodies: [], trailers: {}, mow: () => 1 };
  const worked = [];
  for (let t = 0; t < 40 && v.pos[2] - c[2] < metres; t += V.DT) { const r = V.stepVehicle(v, { mx: 0, mz: 1, mode: 'point' }, env); if (r.worked) worked.push(r.worked); }
  return { v, worked };
}
const field = farm => farm.layout.field;

test('the tiller tills a 3-wide strip, exactly what three hand passes give; the wide tiller 5; lowered it crawls at a row a half second', () => {
  for (const [kind, w] of [['tiller', 3], ['wide_tiller', 5]]) {
    const A = createFarm({ seed: 3, data }), B = createFarm({ seed: 3, data });
    const [fi, fj] = field(A), i0 = fi + 8, j0 = fj + 4;
    const { v, worked } = pass(A, kind, i0, j0, 12);
    const tiles = worked.flatMap(w => w.tiles);
    const cols = new Set(tiles.map(t => t[0]));
    assert.equal(cols.size, w, `${kind}: ${w} columns`);
    assert.ok(tiles.length >= w * 9, `${kind}: ${tiles.length} tiles`);
    assert.equal(new Set(tiles.map(t => t.join())).size, tiles.length, 'each tile once a pass');
    for (const [i, j] of tiles) VERBS.till(B, i, j, { ...ctx, implement: true });
    for (const n of ARRAY_NAMES) assert.deepEqual(A[n], B[n], `${kind}: ${n} same as hand passes`);
    assert.ok(v.speed <= 1 / data.tuning['tractor.rowSeconds'].value + 1e-6, 'lowered: a row every tractor.rowSeconds');
  }
});

test('the seeder plants from its hopper (and spreads compost on the same pass); the waterer waters from its tank', () => {
  const f = createFarm({ seed: 5, data }), [fi, fj] = field(f), i0 = fi + 8, j0 = fj + 4;
  pass(f, 'tiller', i0, j0, 10);
  const seed = Object.keys(data.items).find(k => data.items[k].plants === 'radish');
  const { v, worked } = pass(f, 'seeder', i0, j0 - 1, 10, v => { add(v.implement.seeds, data, seed, 0, 20); add(v.implement.seeds, data, 'compost', 0, 5); });
  const planted = worked.flatMap(w => w.tiles);
  assert.ok(planted.length >= 20, `${planted.length} tiles planted`);
  assert.equal(count(v.implement.seeds, seed), 0, 'the hopper emptied');
  assert.ok(planted.every(([i, j]) => f.crop[idx(f, i, j)]), 'a crop on every planted tile');
  assert.equal(count(v.implement.seeds, 'compost'), 0, 'compost spread on the first tiles');
  const out = pass(f, 'waterer', i0, j0 - 2, 10, v => { v.implement.tank = 12; });
  const watered = out.worked.flatMap(w => w.tiles);
  assert.equal(watered.length, 12, 'one tank unit a tile, then it stops');
  assert.equal(out.v.implement.tank, 0);
  assert.ok(out.worked.some(w => w.why?.includes('tank is empty')));
  assert.ok(V.refillTank(out.v, data, true, 3).ok && out.v.implement.tank === data.implements.waterer.tank, 'refills in refillSeconds at the pond');
  assert.equal(V.refillTank(out.v, data, false, 3).why, 'Park by the pond or the well');
});

test('the harvester takes a ripe strip into its hopper; the mower turns grass to hay and cuts weeds', () => {
  const f = createFarm({ seed: 7, data }), [fi, fj] = field(f), i0 = fi + 12, j0 = fj + 3;
  pass(f, 'tiller', i0, j0, 8);
  const seed = Object.keys(data.items).find(k => data.items[k].plants === 'radish');
  pass(f, 'seeder', i0, j0 - 1, 8, v => add(v.implement.seeds, data, seed, 0, 99));
  let before = 0; for (let k = 0; k < f.crop.length; k++) if (f.crop[k]) { f.growth[k] = 250; before++; }     // ripe
  const { v, worked } = pass(f, 'harvester', i0, j0 - 2, 8);
  const got = worked.flatMap(w => w.items).reduce((n, it) => n + it.n, 0);
  const left = f.crop.reduce((n, c) => n + (c ? 1 : 0), 0), cut = worked.flatMap(w => w.tiles).length;
  assert.ok(cut >= 9 && before - left === cut, `${cut} of ${before} ripe tiles harvested`);
  assert.ok(got >= cut && count(v.implement.hopper, 'radish') === got, `${got} radishes in the hopper`);
  const g = createFarm({ seed: 9, data }), [gi, gj] = field(g);
  const m = pass(g, 'mower', gi + 6, gj + 2, 6);
  assert.ok(m.v.implement.hay >= 15, `hay ${m.v.implement.hay}`);
});

test('crates: pack from the bag, carry one, load into the bed (8 spaces), Load all by the shed, sell from the load', () => {
  const S = Cr.createCrates(), bag = newBag(data, 24);
  add(bag, data, 'radish', 1, 99); add(bag, data, 'radish', 2, 30);
  const r = Cr.pack(S, bag, data, { item: 'radish', at: [0, 0, 0] });
  assert.ok(r.ok && count(bag, 'radish') === 0);
  assert.deepEqual(S.list.map(c => c.n), [24, 24, 24, 24, 3, 24, 6], 'one kind and quality a crate, 24 each');
  assert.equal(Cr.crateCap(data, ['crate_packer']), 36);
  const truck = V.newVehicle(data, 'pickup', { id: 'p' });
  assert.ok(Cr.pickUp(S, 'c1', 'me').ok); assert.equal(Cr.pickUp(S, 'c2', 'me').why, 'Your arms are full');
  assert.ok(Cr.load(S, 'c1', truck, data).ok);
  const all = Cr.loadAll(S, truck, data, [0, 0], 8);
  assert.equal(all.n, 6, 'the rest by the shed');
  assert.equal(S.list.filter(c => c.in?.vehicle === 'p').length, 7);
  Cr.pack(S, (add(bag, data, 'carrot', 0, 48), bag), data, { item: 'carrot', at: [1, 0, 1] });
  const more = Cr.loadAll(S, truck, data, [1, 1], 3);
  assert.equal(more.n, 1, 'one space left of eight'); assert.equal(Cr.load(S, S.list.at(-1).id, truck, data).why, 'The bed is full');
  const load = Cr.loadOf(S, ['p']);
  assert.deepEqual(load.find(x => x.item === 'radish' && x.q === 1), { item: 'radish', q: 1, n: 99, crates: 5 });
  assert.equal(Cr.takeFromLoad(S, ['p'], 'radish', 1, 50), 50);
  assert.equal(Cr.loadOf(S, ['p']).find(x => x.item === 'radish' && x.q === 1).n, 49);
  assert.equal(Cr.CARRY_WALK, 0.7);
});

test('the fleet speaks the drive ops: get in (driver first), change seat, hitch, attachments, load, sell at a dock, horn, get out', () => {
  const F = V.createFleet(data);
  const p = F.add('pickup', { id: 'p', at: [0, 0, 0], yaw: 0 }), t = F.addTrailer('trailer', { id: 't', at: [0, 0, -5.3], yaw: 0 });
  const tr = F.add('tractor', { id: 'tr', at: [20, 0, 0] });
  const ops = [];
  const op = (pid, m, c = {}) => { assert.equal(validate('up', { type: 'drive', ...m }).ok ?? true, true, JSON.stringify(m)); const r = F.op(pid, m, c); ops.push(r); return r; };
  assert.equal(op('a', { op: 'enter' }, { pos: [5, 0, 0] }).why, 'Walk up to a vehicle');
  assert.deepEqual(op('a', { op: 'enter' }, { pos: [1.4, 0, 0] }), { ok: true, vehicle: 'p', seat: 0, driver: true });
  assert.equal(op('b', { op: 'enter' }, { pos: [-1.4, 0, 0] }).seat, 1);
  assert.equal(op('c', { op: 'enter' }, { pos: [1.4, 0, 0] }).why, 'Every seat is taken');
  assert.equal(op('b', { op: 'seat', seat: 0 }).why, 'That seat is taken');
  assert.ok(op('a', { op: 'hitch' }).ok, 'hitched the trailer behind');
  assert.equal(F.trailers.t.hitchedTo, 'p');
  assert.equal(op('a', { op: 'implement', implement: 'tiller' }).why, 'Only the tractor takes attachments');
  assert.equal(op('a', { op: 'sell_load' }).why, "Park at a buyer's dock");
  Cr.pack(F.crates, (() => { const b = newBag(data, 4); add(b, data, 'radish', 0, 48); return b; })(), data, { item: 'radish', at: [0, 0, -2] });
  assert.equal(op('a', { op: 'load' }, { pos: [0, 0, 0], shedAt: [0, -2] }).n, 2);
  const sell = op('a', { op: 'sell_load' }, { dock: 'kettle' });
  assert.deepEqual(sell.load, [{ item: 'radish', q: 0, n: 48, crates: 2 }]); assert.equal(sell.shop, 'kettle');
  assert.equal(op('a', { op: 'horn' }).sound, 'horn.car');
  // driving: the passenger's stick does nothing, the driver's drives; the trailer follows
  F.step(1, { inputs: { a: { mx: 0, mz: 1 }, b: { mx: 1, mz: 0 } } });
  assert.ok(p.speed > 3 && Math.abs(p.pos[0]) < 0.05, 'the driver drives');
  assert.ok(Math.hypot(V.hitchWorld(p, V.vehicleSpec(data, 'pickup'))[0] - (t.pos[0]), 0) < 0.5 && t.pos[2] > -5.3, 'the trailer came along');
  assert.equal(op('a', { op: 'exit' }).why, 'Stop first');
  F.step(4, { inputs: { a: { mx: 0, mz: 0 } } });
  const out = op('a', { op: 'exit' });
  assert.ok(out.ok && out.at[0] > 0.9, 'out on the driver (left) side');
  // the tractor: fit, lower, raise, leave
  assert.ok(op('c', { op: 'enter' }, { pos: [21.3, 0, 0] }).ok);
  assert.equal(op('c', { op: 'implement', implement: 'seeder' }, { owned: ['tiller'] }).why, "You don't own that attachment");
  assert.ok(op('c', { op: 'implement', implement: 'tiller' }).ok && op('c', { op: 'lower' }).lowered);
  assert.equal(op('c', { op: 'raise' }).lowered, false);
  assert.ok(op('c', { op: 'implement' }).ok && !tr.implement);
  // the snapshot rows and the save round-trip
  const view = F.view([0, 0, 0], 60);
  assert.ok(view.vehicles.find(v => v.id === 'p').trailer === 't' && view.trailers[0].hitchedTo === 'p' && view.crates.length === 2);
  const G = V.createFleet(data, JSON.parse(JSON.stringify(F.export())));
  assert.deepEqual(G.export(), F.export(), 'the save round-trips');
  assert.ok(G.vehicles.every(v => v.seats.every(s => s == null)), 'nobody is left sitting in a loaded save');
});

test("the game's vehicle rows are the Vehicle Kit's: seats, hitch, mount, footprint and wheelbase (drawn == driven)", () => {
  const ART = { tractor: 'tractor_red' };
  for (const [k, row] of Object.entries(data.vehicles)) {
    if (k.startsWith('_') || row.look.kit !== 'vehiclekit') continue;
    const s = modelSpec(ART[k] || row.look.art), b = s.bounds;
    assert.deepEqual(row.seatPoints, s.sockets.seats.map(x => x.at), `${k} seats`);
    assert.equal(row.seats, s.sockets.seats.length, `${k} seat count`);
    assert.deepEqual(row.hitch, s.sockets.hitch, `${k} hitch`);
    assert.deepEqual(row.mount, s.sockets.mount || null, `${k} mount`);
    assert.ok(Math.abs(row.size[0] - (b.max[2] - b.min[2])) < 0.02 && Math.abs(row.size[1] - (b.max[0] - b.min[0])) < 0.02, `${k} footprint`);
    const zs = s.wheels.filter(w => !w.fixed).map(w => w.at[2]);
    assert.ok(Math.abs(row.wheelbase - (Math.max(...zs) - Math.min(...zs))) < 0.02, `${k} wheelbase`);
    assert.ok(Math.abs(row.rearAxle - Math.min(...zs)) < 0.02, `${k} back axle`);
    assert.equal(row.bed.slots, s.sockets.bed?.slots?.length || 0, `${k} crate spaces`);
    assert.equal(row.crates, row.bed.slots);
  }
  for (const [k, row] of Object.entries(data.implements)) {
    if (k.startsWith('_')) continue;
    const S = modelSpec(row.look.art).sockets;
    if (row.kind === 'trailer') { assert.equal(row.tongue, S.tongue[2]); assert.equal(row.axle, S.axle[2]); assert.equal(row.crates, S.bed.slots.length); }
    else { assert.equal(row.width, Math.round(S.bar.width)); assert.equal(row.bar, S.bar.z); assert.equal(!!row.front, !!S.front); }
  }
});

test('every vehicle and attachment the shop sells or the plan names has a row, and the data says what it is', () => {
  for (const k of ['bicycle', 'hatchback', 'pickup', 'jeep', 'horse', 'boxtruck', 'tractor']) assert.ok(data.vehicles[k], k);
  for (const k of ['tiller', 'wide_tiller', 'seeder', 'waterer', 'harvester', 'mower', 'trailer', 'log_grapple', 'snow_plough', 'livestock_trailer']) assert.ok(data.implements[k], k);
  for (const [k, r] of Object.entries(data.implements)) if (!k.startsWith('_') && r.kind === 'implement') for (const verb of r.verbs) assert.ok(VERBS[verb], `${k}: ${verb} is a farm verb`);
  assert.equal(GROUND.grass, GROUND.grass);
});
