// Expansion 1 M6 Farming through the REAL server (server/main.mjs on a spare port) with real WebSocket clients made by
// the game's own js/net/client.js: three players in a County room on the farm belt. Ann drives the farm's tractor with
// the mower down and the produce trailer behind, Bo rides in the buddy seat, Cy stands a kilometre away. One cut step:
// everyone in the county sees the same cells change and the trailer fill; Ann and Bo are paid the whole batch each, Cy
// nothing. A newcomer gets the farm as it is now. Run: node --test prototypes/roverlands/tests/farming-net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';
import { fieldsFrom, cellAt, createFarm, ST } from '../js/game/jobs/farming.js';
import { FARM_SITES } from './farm-sites.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8559, WS = `ws://127.0.0.1:${PORT}/ws`;
const VEH = [{ id: 'tractor', name: 'Furrowline Tractor', seats: [{}, {}] }, { id: 'seed_drill', name: 'Seed Drill', seats: [] }, { id: 'water_bowser', name: 'Water Bowser', seats: [] },
  { id: 'produce_trailer', name: 'Produce Trailer', seats: [] }, { id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }];
const Q = [0, 1, 0, 0];
const FIELDS = fieldsFrom(FARM_SITES);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(15); } }

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-farm-'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify(FARM_SITES)); writeFileSync(join(dir, 'veh.json'), JSON.stringify(VEH));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'farmtest'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json'), ROVERLANDS_TEST_VEHICLES: join(dir, 'veh.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands farmtest on'), 8000, 'server start');
});
test.after(() => { for (const n of OPEN) { try { n.close(); } catch { /* closed */ } } proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

async function client(opts) {
  const net = await connect({ online: true, url: WS, name: 'P', look: { race: 'human', seed: 3 }, ...opts });
  const got = [];
  net.on('msg', m => got.push(m)); net.on('room', m => got.push(m));
  net.got = got;
  net.wait = (t, pred = () => true, ms) => until(() => got.slice().reverse().find(m => m.t === t && pred(m)), ms, t);
  net.gold = () => (got.slice().reverse().find(m => m.t === 'profile') || net.last.profile)?.profile.gold;
  OPEN.add(net);
  return net;
}

test('farming online: one cut step seen by everyone, paid to the driver + the passenger, not to a player far away', async () => {
  const a = await client({ name: 'Ann', device: 'device-farm-ann-000001', create: { mode: 'county', seed: 7 } });
  const b = await client({ name: 'Bo', device: 'device-farm-bo-0000002', code: a.room.code });
  const c = await client({ name: 'Cy', device: 'device-farm-cy-0000003', code: a.room.code });
  await a.wait('room', m => m.players.length === 3);
  a.send({ t: 'start' });
  // starting the drive sends each player the farm: every cell ripe, field 1 open
  for (const n of [a, b, c]) { const full = await n.wait('job', m => m.k === 'full'); assert.deepEqual(full.farm.rle, [ST.GROWN, full.farm.n]); assert.equal(full.open, 1); }
  // the farm's machines are parked in the yard for everyone (fixtures): tractor 5 + the produce trailer 6
  const ents = (b.last.ents || (await b.wait('ents'))).list;
  const tractor = ents.find(e => e.id === 5), trailer = ents.find(e => e.id === 6);
  assert.equal(tractor.kind, 'tractor'); assert.equal(trailer.kind, 'produce_trailer'); assert.ok(tractor.pose);
  // Ann gets in, Bo climbs into the buddy seat, Cy is a kilometre away
  const tp = tractor.pose.p;
  a.send({ t: 'pos', me: { p: [tp[0] + 1, tp[1], tp[2]], yaw: 0 } }); b.send({ t: 'pos', me: { p: [tp[0] - 1, tp[1], tp[2]], yaw: 0 } });
  c.send({ t: 'pos', me: { p: [0, 30, 0], yaw: 0 } });
  await sleep(80);
  a.send({ t: 'seat', id: 5, seat: 0 }); b.send({ t: 'seat', id: 5, seat: 1 });
  await a.wait('ents', m => { const e = m.list.find(x => x.id === 5); return e && e.seats[0] === a.you && e.seats[1] === b.you; });
  a.send({ t: 'act', id: 5, what: 'mower', on: true });
  await c.wait('act', m => m.id === 5 && m.what === 'mower' && m.on);
  // drive to the corner of field 1, trailer in tow, and cut a 5 x 5 block
  const f = FIELDS[0], cells = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) cells.push(f.base + j * f.cols + i);
  const mid = cellAt(FIELDS, cells[12]);
  a.send({ t: 'pos', me: { p: [mid.x, 29, mid.z], yaw: 0, seat: [5, 0] }, ents: [{ id: 5, p: [mid.x, 29, mid.z], q: Q }, { id: 6, p: [mid.x, 29, mid.z + 5], q: Q }] });
  await c.wait('state', m => m.ents?.[5]?.p[0] === mid.x);
  const g = [a, b, c].map(n => n.gold());
  a.send({ t: 'job', id: 'farming', step: 'cut', veh: 5, to: 6, cells });
  // everyone in the county (Cy too) sees the same 25 cells go, and the trailer fill
  for (const n of [a, b, c]) {
    const m = await n.wait('job', x => x.k === 'cells' && x.st === ST.CUT);
    assert.deepEqual(m.cells.slice().sort((x, y) => x - y), cells.slice().sort((x, y) => x - y));
    assert.equal((await n.wait('job', x => x.k === 'veh' && x.veh === 6)).load, 25);
  }
  // 25 cells = 2 batches of 10 at 12 gold: Ann and Bo +24 each, Cy nothing
  await a.wait('profile', m => m.why === 'Farming · Crop cut'); await b.wait('profile', m => m.why === 'Farming · Crop cut');
  await sleep(150);
  assert.deepEqual([a, b, c].map(n => n.gold() - 0).map((x, k) => x - g[k]), [24, 24, 0]);
  // a newcomer gets the farm as it is now (and can draw it from the snapshot)
  const d = await client({ name: 'Di', device: 'device-farm-di-0000004', code: a.room.code });
  d.send({ t: 'job', id: 'farming', step: 'sync' });          // (what the page does: the first picture may come before we listen)
  const full = await d.wait('job', m => m.k === 'full');
  const copy = createFarm({ fields: FIELDS, seed: 7 }); assert.ok(copy.load(full.farm, 0));
  assert.ok(cells.every(id => copy.state(id) === ST.CUT)); assert.equal(copy.counts(f).cut, 25);
  assert.deepEqual(full.veh.find(r => r[0] === 6).slice(0, 3), [6, 25, 150]);
  // a cell far from the tractor is refused, and nothing is paid for it
  const farCells = [f.base + f.count - 1];
  a.send({ t: 'job', id: 'farming', step: 'cut', veh: 5, to: 6, cells: farCells });
  assert.match((await a.wait('deny', m => m.what === 'job')).why, /not where your machine is/);
  for (const n of [a, b, c, d]) n.close();
});
