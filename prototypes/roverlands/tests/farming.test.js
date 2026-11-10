// Expansion 1 M6 Farming: the pure field rules (js/game/jobs/farming.js) and the job referee in the room
// (js/net/jobs-core.js inside js/net/room-core.js), on a pretend clock. The sites are the real Wayfare County farm belt
// (seed 7) copied in, so these tests do not build the world.
//   - fields: nearest the yard first, cells, crops, the work strip, the same seed = the same farm
//   - one cell's life: grown -> cut -> planted -> watered -> grown (and nothing out of order)
//   - the referee: pay in batches to everyone in the job vehicle or within 30 m (each the whole amount), not to a
//     player far away; a cell you are nowhere near refused; a field your level has not opened refused; the bowser's
//     tank; the hopper / trailer filling; selling at the market paying by load + distance; levels 1 -> 2 -> 3 in order
//   - every upgrade changes the play (wider strip, more water, faster growing, a bigger trailer)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fieldsFrom, cellAt, cellsUnder, createFarm, farmRules, openFields, levelForField, sellPoints, waterPoints, yardVehicles, deliveryPay,
  goalMet, goalText, totalCells, growFor, ST, CELL, GROW_MS, FIELD_CROPS } from '../js/game/jobs/farming.js';
import { createJobsCore, REFEREES } from '../js/net/jobs-core.js';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { jobTable, levelDone } from '../js/game/jobs/registry.js';
import { validate } from '../js/net/protocol.js';
import { FARM_SITES } from './farm-sites.js';

const JOBS = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const ACH = JSON.parse(readFileSync(new URL('../data/achievements.json', import.meta.url), 'utf8'));
const T = jobTable(JOBS), FARMING = T.get('farming');
const VEHICLES = [{ id: 'tractor', name: 'Furrowline Tractor', seats: [{}, {}] }, { id: 'seed_drill', name: 'Seed Drill', seats: [] }, { id: 'water_bowser', name: 'Water Bowser', seats: [] },
  { id: 'produce_trailer', name: 'Produce Trailer', seats: [] }, { id: 'harvester', name: 'Goldline Harvester', seats: [{}, {}] }, { id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }];
const FIELDS = fieldsFrom(FARM_SITES);
const Q = [0, 1, 0, 0];

// ------------------------------------------------------------------------------------------------------- pure rules
test('fields: the plots nearest the yard first, whole cells, a crop each, ids that never overlap', () => {
  assert.equal(FIELDS.length, 10);
  assert.equal(FIELDS[0].id, 'plot_7', 'field 1 is the plot nearest the farm yard');
  const d = f => Math.hypot(f.x - FARM_SITES.farms.yard.x, f.z - FARM_SITES.farms.yard.z);
  for (let k = 1; k < FIELDS.length; k++) assert.ok(d(FIELDS[k]) >= d(FIELDS[k - 1]));
  assert.deepEqual(FIELDS.map(f => f.crop), FIELD_CROPS.slice(0, 10));
  assert.deepEqual(FIELDS.slice(0, 5).map(f => f.crop), ['wheat', 'wheat', 'carrot', 'pumpkin', 'sunflower']);
  let base = 0;
  for (const f of FIELDS) {
    assert.equal(f.base, base); base += f.count;
    assert.equal(f.count, f.cols * f.rows); assert.ok(f.cols * CELL <= f.w && f.rows * CELL <= f.h, 'cells inside the plot');
  }
  assert.equal(totalCells(FIELDS), base);
  const c = cellAt(FIELDS, FIELDS[2].base + FIELDS[2].cols + 3);
  assert.equal(c.f.n, 3); assert.equal(c.i, 3); assert.equal(c.j, 1);
  assert.ok(Math.abs(c.x - (FIELDS[2].x0 + 14)) < 1e-9 && Math.abs(c.z - (FIELDS[2].z0 + 6)) < 1e-9);
  assert.equal(cellAt(FIELDS, base), null); assert.equal(cellAt(FIELDS, -1), null); assert.equal(cellAt(FIELDS, 1.5), null);
  assert.deepEqual(fieldsFrom({}), []); assert.deepEqual(fieldsFrom({ farms: { plots: [] } }), []);
  // the same sites always give the same fields (order does not depend on the input order)
  assert.deepEqual(fieldsFrom({ ...FARM_SITES, farms: { ...FARM_SITES.farms, plots: FARM_SITES.farms.plots.slice().reverse() } }), FIELDS);
});

test('the work strip: cells under a mower / drill / spray bar, any heading, a wider strip covers more', () => {
  const f = FIELDS[0], mid = cellAt(FIELDS, f.base + 7 * f.cols + 12);
  const along = cellsUnder(FIELDS, { x: mid.x, z: mid.z, fx: 0, fz: 1, hw: 1, hd: 0.45 });
  assert.ok(along.includes(mid.f.base + 7 * f.cols + 12));
  assert.ok(along.length >= 1 && along.length <= 4, 'a 2 m mower covers a cell or two: ' + along.length);
  const wide = cellsUnder(FIELDS, { x: mid.x, z: mid.z, fx: 0, fz: 1, hw: 6, hd: 0.45 });
  assert.ok(wide.length > along.length * 2, 'a 12 m bar covers several');
  // turned 90 degrees, the strip runs the other way
  const across = cellsUnder(FIELDS, { x: mid.x, z: mid.z, fx: 1, fz: 0, hw: 6, hd: 0.45 });
  const cols = new Set(across.map(id => cellAt(FIELDS, id).i)), rows = new Set(wide.map(id => cellAt(FIELDS, id).j));
  assert.equal(cols.size, 1); assert.equal(rows.size, 1);
  assert.deepEqual(cellsUnder(FIELDS, { x: 0, z: 0, hw: 3, hd: 1 }), [], 'nowhere near a field');
  // keep() filters
  assert.deepEqual(cellsUnder(FIELDS, { x: mid.x, z: mid.z, hw: 6, hd: 0.45 }, () => false), []);
});

test('one cell\'s life: grown -> cut -> planted -> watered -> grown; nothing out of order; seeded growing', () => {
  const farm = createFarm({ fields: FIELDS, seed: 7 }), ids = [0, 1, 2, 3];
  assert.ok(ids.every(id => farm.state(id) === ST.GROWN), 'a ripe belt to start');
  assert.deepEqual(farm.apply('plant', ids, 0), [], 'cannot plant a standing crop');
  assert.deepEqual(farm.apply('water', ids, 0), [], 'nor water it');
  assert.deepEqual(farm.apply('cut', ids, 0), ids);
  assert.deepEqual(farm.apply('cut', ids, 0), [], 'cut once');
  assert.deepEqual(farm.apply('water', ids, 0), [], 'bare soil is not watered');
  assert.deepEqual(farm.apply('plant', [0, 1, 2], 0), [0, 1, 2]);
  assert.deepEqual(farm.apply('water', [0, 1, 2, 3, 0, 0, 1], 1000), [0, 1, 2], 'only planted cells take water, each once (a repeated id is not watered, paid or taken from the tank twice)');
  assert.equal(farm.counts(FIELDS[0]).watered, 3); assert.equal(farm.counts(FIELDS[0]).replanted, 3);
  assert.deepEqual(farm.tick(1000 + GROW_MS * 0.8), [], 'not yet');
  assert.ok(farm.progress(0, 1000 + GROW_MS * 0.5) > 0.4 && farm.progress(0, 1000 + GROW_MS * 0.5) < 0.6);
  const ripe = farm.tick(1000 + GROW_MS * 1.2);
  assert.deepEqual(ripe.sort(), [0, 1, 2]);
  assert.equal(farm.state(0), ST.GROWN); assert.equal(farm.counts(FIELDS[0]).replanted, 3, 'a regrown cell keeps its replanted mark');
  farm.apply('cut', [0], 2_000_000); assert.equal(farm.counts(FIELDS[0]).replanted, 2, 'cutting clears it');
  // the grow time varies per cell (a field ripens in a wave) but the same seed + id is always the same
  const g = [0, 1, 2, 3, 4, 5].map(id => growFor(7, id, GROW_MS));
  assert.ok(new Set(g).size > 3); assert.ok(g.every(x => x >= GROW_MS * 0.88 && x <= GROW_MS * 1.12));
  assert.deepEqual(g, [0, 1, 2, 3, 4, 5].map(id => growFor(7, id, GROW_MS)));
  assert.notDeepEqual(g, [0, 1, 2, 3, 4, 5].map(id => growFor(8, id, GROW_MS)));
});

test('snapshot -> load gives the same farm (run lengths + time left to grow)', () => {
  const a = createFarm({ fields: FIELDS, seed: 3 });
  a.apply('cut', [...Array(300).keys()], 0); a.apply('plant', [...Array(200).keys()], 0); a.apply('water', [...Array(120).keys()], 10_000);
  const snap = a.snapshot(20_000);
  assert.ok(JSON.stringify(snap).length < 3000, 'small: ' + JSON.stringify(snap).length);
  const b = createFarm({ fields: FIELDS, seed: 3 });
  assert.ok(b.load(snap, 50_000));
  for (let id = 0; id < a.N; id++) { assert.equal(b.state(id), a.state(id)); assert.equal(b.again[id], a.again[id]); }
  // the copy ripens within 5 s of the original (time left is rounded to 5 s)
  const ra = a.tick(20_000 + GROW_MS * 1.2).sort((x, y) => x - y), rb = b.tick(50_000 + GROW_MS * 1.2).sort((x, y) => x - y);
  assert.deepEqual(rb, ra);
  assert.equal(b.load({ n: 5, rle: [] }, 0), false, 'a different farm is refused');
});

test('upgrades change the play, levels open fields, the market pays by load and distance', () => {
  const base = farmRules([]);
  assert.deepEqual(base, { drillScale: 1, waterCap: 120, growMs: GROW_MS, trailerCap: 150, hopperCap: 200 });
  assert.equal(farmRules(['farm_wide_drill']).drillScale, 2);
  assert.equal(farmRules(['farm_big_tank']).waterCap, 240);
  assert.equal(farmRules(['farm_quick_grow']).growMs, GROW_MS / 2);
  assert.equal(farmRules(['farm_tall_sides']).trailerCap, 225);
  for (const u of FARMING.upgrades) assert.notDeepEqual(farmRules([u.id]), base, u.id + ' changes something');
  assert.equal(openFields(FARMING, [1]), 1); assert.equal(openFields(FARMING, [1, 2]), 2); assert.equal(openFields(FARMING, [1, 2, 3, 4, 5]), 10);
  assert.equal(levelForField(FARMING, 3), 3); assert.equal(levelForField(FARMING, 7), 5);
  assert.ok(FARMING.levels.every(l => l.need && l.pay > 0 && l.fields >= 1), 'every level has a goal the referee checks and a pay');
  assert.ok(FARMING.levels.at(-1).fields <= FIELDS.length, 'level 5 opens no more fields than the county has');
  const sp = sellPoints(FARM_SITES);
  assert.deepEqual(sp.map(s => s.id), ['marrow_flats_market', 'port_lindell_depot'], 'the market + Port Lindell, not every depot');
  assert.equal(waterPoints(FARM_SITES).length, 1);
  const yard = yardVehicles(FARM_SITES);
  assert.deepEqual(yard.map(v => v.kind), ['tractor', 'seed_drill', 'tractor', 'water_bowser', 'tractor', 'produce_trailer']);
  const Y = FARM_SITES.farms.yard;
  for (const v of yard) assert.ok(Math.abs(v.x - Y.x) <= Y.hx && Math.abs(v.z - Y.z) <= Y.hz, v.kind + ' parked inside the yard');
  assert.equal(deliveryPay(FARMING.steps, 100, 0), 300);
  assert.equal(deliveryPay(FARMING.steps, 100, 1.5), 300 + 300);
  assert.ok(deliveryPay(FARMING.steps, 150, 1.2) > deliveryPay(FARMING.steps, 150, 0.4), 'further pays more');
});

test('level goals: each kind met only when its share is done, with a progress line', () => {
  const farm = createFarm({ fields: FIELDS, seed: 1 }), f1 = FIELDS[0], N = f1.count;
  const need1 = FARMING.levels[0].need, ctx = prog => ({ prog, fields: FIELDS, farm, open: 1, now: 0 });
  assert.equal(goalMet(need1, ctx({ fields: { 1: { cut: N, plant: N, water: Math.floor(N * 0.69) } } })), false);
  assert.equal(goalMet(need1, ctx({ fields: { 1: { cut: N, plant: N, water: Math.ceil(N * 0.7) } } })), true);
  assert.match(goalText(need1, ctx({ fields: { 1: { cut: N * 0.35, plant: 0, water: 0 } } })), /Field 1: cut 50% · planted 0% · watered 0%/);
  assert.equal(goalMet(FARMING.levels[1].need, ctx({ full: 1 })), true);
  assert.equal(goalMet(FARMING.levels[2].need, ctx({ sold: { carrot: 200 } })), false);
  assert.equal(goalMet(FARMING.levels[2].need, ctx({ sold: { carrot: 260 } })), true);
  const L4 = FARMING.levels[3].need, loads = (n, city, at = 0, part = 0.8) => Array.from({ length: n }, () => ({ at, city, part }));
  assert.equal(goalMet(L4, { ...ctx({ loads: loads(3, 'port_lindell') }), now: 60_000 }), true);
  assert.equal(goalMet(L4, { ...ctx({ loads: loads(3, 'marrow_flats') }), now: 60_000 }), false, 'the wrong town');
  assert.equal(goalMet(L4, { ...ctx({ loads: loads(3, 'port_lindell') }), now: 1801_000 }), false, 'too long ago');
  assert.equal(goalMet(L4, { ...ctx({ loads: loads(3, 'port_lindell', 0, 0.3) }), now: 1000 }), false, 'loads too small');
  const L5 = FARMING.levels[4].need, all = { prog: {}, fields: FIELDS, farm, open: 2, now: 0 };
  assert.equal(goalMet(L5, all), false, 'a ripe belt nobody replanted does not count');
  for (const f of FIELDS.slice(0, 2)) { const ids = Array.from({ length: Math.ceil(f.count * 0.6) }, (_, k) => f.base + k); farm.apply('cut', ids, 0); farm.apply('plant', ids, 0); farm.apply('water', ids, 0); }
  assert.equal(goalMet(L5, all), true); assert.match(goalText(L5, all), /2 \/ 2/);
});

// ------------------------------------------------------------------------------------------------------- the referee
function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'FARM', mode: 'county', seed: 7, now: () => t, sites: FARM_SITES, vehicles: VEHICLES, shop: {}, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, advance: ms => { t += ms; }, get now() { return t; },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    clear: () => inbox.clear(),
    join: name => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid,
    prof: pid => core.players.get(pid).profile,
    gold: pid => core.players.get(pid).profile.gold,
    on: (pid, x, z) => core.message(pid, { t: 'pos', me: { p: [x, 30, z], yaw: 0 } }),
    /** pid drives vehicle `id` (seat 0) to (x, z), with `tow` (ids) right behind it */
    drive(pid, id, x, z, tow = []) {
      core.message(pid, { t: 'pos', me: { p: [x, 30, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, 30, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }, ...tow.map(k => ({ id: k, p: [x, 30, z + 5], q: Q, v: [0, 0, 0], w: [0, 0, 0] }))] });
    },
    sit(pid, id, seat = 0) { const e = core.ents.get(id), at = e.pose ? e.pose.p : [(opts.sites || FARM_SITES).pads[e.pad].x, 0, (opts.sites || FARM_SITES).pads[e.pad].z]; R.on(pid, at[0] + 1, at[2]); core.message(pid, { t: 'seat', id, seat }); },
    job: (pid, step, extra = {}) => core.message(pid, { t: 'job', id: 'farming', step, ...extra }),
    /** work cells with a machine: drive over them a few at a time (each batch at the cells' middle), time passing */
    sweep(pid, step, drive, tool, ids, { tow = [], to = null } = {}) {
      // a few cells at a time, in 4 x 4 blocks (a machine works what is under it, not a whole 100 m row at once)
      const blocks = new Map();
      for (const id of ids) { const c = cellAt(FIELDS, id), key = `${c.f.n}:${(c.i / 4) | 0}:${(c.j / 4) | 0}`; if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(id); }
      for (const part of blocks.values()) {
        const c = part.map(id => cellAt(FIELDS, id));
        const x = c.reduce((a, q) => a + q.x, 0) / c.length, z = c.reduce((a, q) => a + q.z, 0) / c.length;
        R.drive(pid, drive, x, z, tow);
        R.job(pid, step, { veh: tool, cells: part, ...(to != null ? { to } : {}) });
        R.advance(1000);
      }
    },
  };
  return R;
}
/** a w x h block of field n's cells from column i0, row j0 */
const block = (n, i0, j0, w, h) => { const f = FIELDS[n - 1], out = []; for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) out.push(f.base + j * f.cols + i); return out; };
const fieldIds = (n, share = 1) => { const f = FIELDS[n - 1]; return Array.from({ length: Math.ceil(f.count * share) }, (_, k) => f.base + k); };
// fixture ids (no pads in these sites): 1 tractor + 2 seed drill, 3 tractor + 4 bowser, 5 tractor + 6 produce trailer
const TR1 = 1, DRILL = 2, TR2 = 3, BOWSER = 4, TR3 = 5, TRAILER = 6;

test('protocol: the job message', () => {
  assert.equal(validate({ t: 'job', id: 'farming', step: 'cut', veh: 3, cells: [1, 2, 3], to: 6 }), null);
  assert.equal(validate({ t: 'job', id: 'farming', step: 'sync' }), null);
  assert.equal(validate({ t: 'job', id: 'farming', step: 'cut', cells: Array(401).fill(1) }), 'field:cells');
  assert.equal(validate({ t: 'job', id: 'farming', step: 'cut', gold: 999 }), 'extra:gold');
  assert.ok(Object.keys(REFEREES).includes('farming'));     // (M9 added skydive)
});

test('the farm yard: three tractors and their implements parked for anyone; the farm sent on joining', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  assert.deepEqual([...R.core.ents.values()].map(e => e.kind), ['tractor', 'seed_drill', 'tractor', 'water_bowser', 'tractor', 'produce_trailer']);
  const row = R.last(a, 'ents').list.find(e => e.id === TR1);
  assert.ok(row.pose && row.pose.p.length === 3, 'a parked machine with no pad carries its pose');
  const full = R.last(a, 'job', 'full');
  assert.equal(full.id, 'farming'); assert.equal(full.farm.n, totalCells(FIELDS)); assert.deepEqual(full.farm.rle, [0, totalCells(FIELDS)]); assert.equal(full.open, 1);
  assert.match(R.last(a, 'job', 'prog').text, /^Field 1: cut 0%/);
  // a room in the old world has no farm: no fixtures, no referee
  const S = room({ mode: 'sandbox', sites: { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [] } }); const s = S.join('Sam'); S.core.message(s, { t: 'start' });
  assert.equal(S.core.ents.size, 0); assert.equal(S.msgs(s, 'job').length, 0);
  // reset parks them again, same ids
  R.core.reset?.();
});

test('co-op pay: the driver and a passenger in the job vehicle get every batch, a helper within 30 m too, a far player nothing', () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo'), c = R.join('Cy'), d = R.join('Di');
  R.core.message(a, { t: 'start' });
  R.sit(a, TR3, 0); R.sit(b, TR3, 1);
  R.core.message(a, { t: 'act', id: TR3, what: 'mower', on: true });
  const ids = block(1, 0, 0, 5, 5), mid = cellAt(FIELDS, ids[12]);
  R.on(c, 500, 500);                      // far away on foot
  R.on(d, mid.x + 20, mid.z);             // walking beside the field
  R.drive(a, TR3, mid.x, mid.z, [TRAILER]);
  const g0 = [a, b, c, d].map(R.gold);
  R.job(a, 'cut', { veh: TR3, cells: ids, to: TRAILER });
  // 25 cells = 2 whole batches of 10 (12 gold each); the 5 left over carry to the next message
  assert.deepEqual([a, b, c, d].map(R.gold).map((g, k) => g - g0[k]), [24, 24, 0, 24]);
  assert.equal(R.last(b, 'profile').why, 'Farming · Crop cut');
  R.drive(a, TR3, mid.x, mid.z, [TRAILER]);
  R.job(a, 'cut', { veh: TR3, cells: block(1, 5, 0, 1, 5), to: TRAILER });
  assert.equal(R.gold(a) - g0[0], 36, 'the carried 5 + 5 more = one more batch');
  // the crop went into the trailer, and everyone in the county saw the cells go
  assert.equal(R.core.jobs.get('farming').veh.get(TRAILER).load, 30);
  assert.deepEqual(R.last(c, 'job', 'veh'), { t: 'job', id: 'farming', k: 'veh', veh: TRAILER, load: 30, cap: 150, water: 0, wcap: 0, crop: 'wheat' });
  assert.ok(R.msgs(c, 'job', 'cells').some(m => m.st === ST.CUT && m.cells.length === 25));
  assert.ok(R.msgs(c, 'job', 'cells').every(m => m.cells.length <= 400), 'cell news in small batches');
});

test('refused: the wrong machine, a raised mower, cells you are nowhere near, a field your level has not opened', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  R.sit(a, TR1, 0);
  const near = block(1, 0, 0, 5, 2), c0 = cellAt(FIELDS, near[2]);
  R.drive(a, TR1, c0.x, c0.z, [DRILL]);
  const g = R.gold(a);
  R.job(a, 'cut', { veh: TR1, cells: near });
  assert.match(R.last(a, 'deny').why, /Lower the mower/);
  R.core.message(a, { t: 'act', id: TR1, what: 'mower', on: true });
  R.job(a, 'plant', { veh: TR1, cells: near }); assert.match(R.last(a, 'deny').why, /not the right machine/);
  R.advance(7000);
  // cells at the far end of the field (100 m away) while the tractor is here
  R.job(a, 'cut', { veh: TR1, cells: fieldIds(1).slice(-10) }); assert.match(R.last(a, 'deny').why, /not where your machine is/);
  // field 2 is level 2's
  const f2 = block(2, 0, 0, 5, 2), c2 = cellAt(FIELDS, f2[2]);
  R.drive(a, TR1, c2.x, c2.z); R.job(a, 'cut', { veh: TR1, cells: f2 });
  assert.match(R.last(a, 'deny').why, /Field 2 opens at farming level 2/);
  assert.equal(R.gold(a), g, 'nothing paid for any of it');
  assert.ok(f2.every(id => R.core.jobs.get('farming').farm.state(id) === ST.GROWN));
  // a passenger cannot work the field from the buddy seat; a watcher cannot at all
  const b = R.join('Bo'); R.sit(b, TR1, 1); R.job(b, 'cut', { veh: TR1, cells: near }); assert.match(R.last(b, 'deny').why, /Drive the machine/);
  // the seed drill only plants while its switch is on, and only for whoever tows it (owns it)
  R.drive(a, TR1, c0.x, c0.z, [DRILL]);
  R.job(a, 'cut', { veh: TR1, cells: near });
  R.advance(7000);
  R.drive(a, TR1, c0.x, c0.z, [DRILL]); R.job(a, 'plant', { veh: DRILL, cells: near }); assert.match(R.last(a, 'deny').why, /Switch the seed drill on/);
  R.core.message(a, { t: 'act', id: DRILL, what: 'door_sow', on: true });
  R.job(a, 'plant', { veh: DRILL, cells: near });
  assert.ok(near.every(id => R.core.jobs.get('farming').farm.state(id) === ST.PLANTED));
  // too much, too fast: one machine cannot cover more than ~40 cells a second (a burst of 160)
  const R3 = room(); const q = R3.join('Q'); R3.core.message(q, { t: 'start' });
  R3.sit(q, TR3); R3.core.message(q, { t: 'act', id: TR3, what: 'mower', on: true });
  const blk = block(1, 0, 0, 7, 7), cb = cellAt(FIELDS, blk[24]);
  let n = 0;
  for (let k = 0; k < 6; k++) { R3.drive(q, TR3, cb.x, cb.z); R3.job(q, 'cut', { veh: TR3, cells: blk.slice(k * 8, k * 8 + 8) }); }
  for (let k = 0; k < 4; k++) { const b2 = block(1, 8 + k * 4, 0, 4, 4), c = cellAt(FIELDS, b2[5]); R3.drive(q, TR3, c.x, c.z); R3.job(q, 'cut', { veh: TR3, cells: b2 }); }
  n = R3.core.jobs.get('farming').farm.counts(FIELDS[0]).cut;
  assert.ok(n <= 160 + 2, 'no more than the burst in no time: ' + n);
});

test('level 1 -> 2 -> 3 in order: one wheat field cut, planted, watered (tank + refill) -> a full trailer sold -> field 3 opens', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  const F = R.core.jobs.get('farming'), N = FIELDS[0].count, ids = fieldIds(1, 0.72);
  // cut with tractor 3 + the produce trailer (it holds 150: the rest of the crop is lost — the tractor still cuts)
  R.sit(a, TR3); R.core.message(a, { t: 'act', id: TR3, what: 'mower', on: true });
  R.sweep(a, 'cut', TR3, TR3, ids, { tow: [TRAILER], to: TRAILER });
  assert.equal(F.veh.get(TRAILER).load, 150);
  assert.match(R.msgs(a, 'deny').map(m => m.why).join('|'), /trailer is full/);
  // plant with tractor 1 + the drill
  R.core.message(a, { t: 'unseat' }); R.sit(a, TR1);
  R.core.message(a, { t: 'act', id: DRILL, what: 'door_sow', on: true });
  R.sweep(a, 'plant', TR1, DRILL, ids, { tow: [DRILL] });
  // water with tractor 2 + the bowser: 120 cells, then dry, then refill at the yard's water point
  R.core.message(a, { t: 'unseat' }); R.sit(a, TR2);
  R.core.message(a, { t: 'act', id: BOWSER, what: 'door_spray', on: true });
  R.sweep(a, 'water', TR2, BOWSER, ids.slice(0, 150), { tow: [BOWSER] });
  assert.equal(F.veh.get(BOWSER).water, 0); assert.equal(F.farm.counts(FIELDS[0]).watered, 120);
  assert.match(R.last(a, 'deny').why, /tank is empty/);
  const wp = waterPoints(FARM_SITES)[0];
  R.job(a, 'refill', { veh: BOWSER }); assert.match(R.last(a, 'deny').why, /water point/, 'not at the water point yet');
  R.drive(a, TR2, wp.x, wp.z - 5, [BOWSER]); R.job(a, 'refill', { veh: BOWSER });
  assert.equal(F.veh.get(BOWSER).water, 120);
  assert.equal(R.prof(a).jobs.farming?.done?.length || 0, 0, 'not done yet');
  R.sweep(a, 'water', TR2, BOWSER, ids.slice(120), { tow: [BOWSER] });
  assert.equal(F.farm.counts(FIELDS[0]).watered, 240, 'a second tank');
  R.drive(a, TR2, wp.x, wp.z - 5, [BOWSER]); R.job(a, 'refill', { veh: BOWSER });
  R.sweep(a, 'water', TR2, BOWSER, ids, { tow: [BOWSER] });
  assert.ok(F.farm.counts(FIELDS[0]).watered >= 0.7 * N);
  assert.deepEqual(R.prof(a).jobs.farming.done, [1], 'level 1 done');
  const lv = R.msgs(a, 'profile').find(m => m.level === 1);
  assert.equal(lv.gold, 150); assert.equal(lv.first, true);
  assert.equal(R.last(a, 'job', 'prog').open, 2, 'field 2 opened'); assert.match(R.last(a, 'job', 'prog').text, /Full loads sold: 0 \/ 1/);
  // the crop grows back by itself
  R.advance(GROW_MS * 1.2); R.core.tick();
  assert.equal(F.farm.counts(FIELDS[0]).watered, 0); assert.ok(R.msgs(a, 'job', 'cells').some(m => m.st === ST.GROWN));
  // sell the full trailer: tow it to the market, tip it
  R.core.message(a, { t: 'unseat' }); R.sit(a, TR3);
  const mk = sellPoints(FARM_SITES)[0];
  R.job(a, 'sell', { veh: TRAILER }); assert.match(R.last(a, 'deny').why, /Tip the trailer/);
  R.core.message(a, { t: 'act', id: TRAILER, what: 'door_bed', on: true });
  R.job(a, 'sell', { veh: TRAILER }); assert.match(R.last(a, 'deny').why, /Sell at the Produce Market/, 'still at the farm');
  const before = R.gold(a);
  R.drive(a, TR3, mk.x, mk.z, [TRAILER]);
  R.core.message(a, { t: 'act', id: TRAILER, what: 'door_bed', on: true });
  R.job(a, 'sell', { veh: TRAILER });
  const sold = R.last(a, 'job', 'sold');
  assert.equal(sold.units, 150); assert.equal(sold.where, 'Marrow Flats Produce Market');
  assert.ok(sold.gold > 450, 'units x 3 + distance: ' + sold.gold);
  assert.equal(F.veh.get(TRAILER).load, 0);
  assert.deepEqual(R.prof(a).jobs.farming.done, [1, 2], 'a full load sold = level 2');
  assert.equal(R.gold(a) - before, sold.gold + FARMING.levels[1].pay);
  assert.equal(R.last(a, 'job', 'prog').open, 3);
  R.job(a, 'sell', { veh: TRAILER }); assert.match(R.last(a, 'deny').why, /Nothing to sell/);
  // field 3 (carrots) can be worked now
  const f3 = block(3, 0, 0, 5, 2), c3 = cellAt(FIELDS, f3[2]);
  R.drive(a, TR3, c3.x, c3.z, [TRAILER]); R.job(a, 'cut', { veh: TR3, cells: f3, to: TRAILER });
  assert.equal(F.veh.get(TRAILER).crop.carrot, 10);
});

test('the harvester cuts into its own hopper and sells straight from it; a friend riding along is paid too', () => {
  const R = room({ sites: { ...FARM_SITES, pads: [{ x: -1040, z: 976, yaw: 0, vehicle: 'harvester' }] } });
  const a = R.join('Ann'), b = R.join('Bo'); R.core.message(a, { t: 'start' });
  R.sit(a, 1, 0); R.sit(b, 1, 1);
  R.sweep(a, 'cut', 1, 1, fieldIds(1).slice(0, 60));
  const F = R.core.jobs.get('farming');
  assert.equal(F.veh.get(1).load, 60); assert.equal(F.veh.get(1).cap, 200);
  const mk = sellPoints(FARM_SITES)[0], ga = R.gold(a), gb = R.gold(b);
  R.drive(a, 1, mk.x + 5, mk.z); R.job(a, 'sell', { veh: 1 });
  const s = R.last(a, 'job', 'sold');
  assert.equal(R.gold(a) - ga, s.gold); assert.equal(R.gold(b) - gb, s.gold, 'each gets the whole amount');
});

test('upgrades in the room: wide drill reaches further, big tank waters twice as far, rich soil halves the wait, tall sides hold 225', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  const P = R.prof(a);
  // open level 2 so field 1 + 2 are both workable, and buy every upgrade
  levelDone(P, T, 'farming', 1); P.gold = 10_000;
  for (const u of FARMING.upgrades) R.core.message(a, { t: 'upgrade', id: u.id });
  assert.equal(P.jobs.farming.upgrades.length, 4);
  const F = R.core.jobs.get('farming'), ids = fieldIds(2, 0.9);
  R.sit(a, TR3); R.core.message(a, { t: 'act', id: TR3, what: 'mower', on: true });
  R.sweep(a, 'cut', TR3, TR3, ids, { tow: [TRAILER], to: TRAILER });
  assert.equal(F.veh.get(TRAILER).load, 225, 'tall sides');
  R.core.message(a, { t: 'unseat' }); R.sit(a, TR2);
  // (planting is just to get cells ready for water)
  for (const id of ids) F.farm.apply('plant', [id], R.now);
  R.core.message(a, { t: 'act', id: BOWSER, what: 'door_spray', on: true });
  R.sweep(a, 'water', TR2, BOWSER, ids, { tow: [BOWSER] });
  assert.equal(F.farm.counts(FIELDS[1]).watered, 240, 'big tank');
  // rich soil: ripe in about half the time
  R.advance(GROW_MS * 0.6); R.core.tick();
  assert.equal(F.farm.counts(FIELDS[1]).watered, 0, 'grown already');
  // wide drill: a cell 3 m beyond the plain drill's reach is still taken
  const f1 = FIELDS[0], from = cellAt(FIELDS, f1.base + 7 * f1.cols + 2);
  const far = f1.base + 7 * f1.cols + 6;                     // 16 m along the row
  F.farm.apply('cut', [far], R.now);
  R.core.message(a, { t: 'unseat' }); R.sit(a, TR1);
  R.core.message(a, { t: 'act', id: DRILL, what: 'door_sow', on: true });
  R.drive(a, TR1, from.x - 3, from.z, [DRILL]);
  R.core.message(a, { t: 'pos', me: { p: [from.x - 3, 30, from.z], yaw: 0, seat: [TR1, 0] }, ents: [{ id: TR1, p: [from.x - 3, 30, from.z], q: Q }, { id: DRILL, p: [from.x - 3, 30, from.z], q: Q }] });
  R.job(a, 'plant', { veh: DRILL, cells: [far] });
  assert.equal(F.farm.state(far), ST.PLANTED, 'reached with the wide drill');
  // without it (a fresh player, same spot) the same reach is refused
  const R2 = room(); const z = R2.join('Zed'); R2.core.message(z, { t: 'start' });
  const F2 = R2.core.jobs.get('farming'); F2.farm.apply('cut', [far], R2.now);
  R2.sit(z, TR1); R2.core.message(z, { t: 'act', id: DRILL, what: 'door_sow', on: true });
  R2.core.message(z, { t: 'pos', me: { p: [from.x - 3, 30, from.z], yaw: 0, seat: [TR1, 0] }, ents: [{ id: TR1, p: [from.x - 3, 30, from.z], q: Q }, { id: DRILL, p: [from.x - 3, 30, from.z], q: Q }] });
  R2.job(z, 'plant', { veh: DRILL, cells: [far] });
  assert.equal(F2.farm.state(far), ST.CUT);
});

test('jobs-core alone: batches carry per vehicle + step, a referee only hears its own place, unknown jobs ignored', () => {
  const sent = [], granted = [];
  const players = { 1: { pid: 1, place: 'county', seat: [9, 0], pos: [0, 0, 0], profile: { gold: 0, jobs: {} } }, 2: { pid: 2, place: 'moon', seat: null, pos: [0, 0, 0], profile: { gold: 0, jobs: {} } } };
  const heard = [];
  const J = createJobsCore({ jobs: T, sites: {}, seed: 1, now: () => 0, referees: { farming: api => ({ step: (pid, m) => { heard.push([pid, m.step]); api.pay({ pid, step: 'cut', count: 7, vehicle: 9 }); } }) },
    room: { player: pid => players[pid], ent: () => null, payees: () => [1], grant: (pid, g) => { granted.push([pid, g]); return g; }, jobDone: () => {}, send: (p, m) => sent.push(m), castIn: () => {}, deny: () => {} } });
  J.message(1, { t: 'job', id: 'farming', step: 'cut' });
  assert.deepEqual(granted, [], '7 cells: no batch yet');
  J.message(1, { t: 'job', id: 'farming', step: 'cut' });
  assert.deepEqual(granted, [[1, 12]], '14 cells: one batch, 4 carried');
  J.message(2, { t: 'job', id: 'farming', step: 'cut' });
  assert.equal(heard.length, 2, 'the Moon player is not heard by a county job');
  J.message(1, { t: 'job', id: 'fire', step: 'spray' });
  assert.equal(heard.length, 2, 'no referee for that job yet: ignored');
});
