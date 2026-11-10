// Expansion 1 M8 Rustwild through the REAL server (server/main.mjs on a spare port) with real WebSocket clients made by
// the game's own js/net/client.js: three players in a County room. Ann drives one of the gate garage's Scrapper Buggies
// to Redcut Camp and circles it (dodging the turrets' slow shots), Bo rides on the buggy's gun, Cy is far away in the
// county. The room runs the raiders: Ann and Bo get their snapshots and shots, Cy does not. Ann's own seat has no gun
// (refused); Bo's hits take the camp apart; when it is cleared Ann and Bo are paid the whole amount each (+ level 1),
// Cy nothing. Run: node --test prototypes/roverlands/tests/combat-net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';
import { RUST_SITES } from './rustwild-sites.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8568, WS = `ws://127.0.0.1:${PORT}/ws`;
const VEH = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8')).vehicles.filter(v => ['trail_jeep', 'raider_buggy', 'tank'].includes(v.id));
const Q = [0, 0, 0, 1];
const REDCUT = RUST_SITES.rustwild.camps[0];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(15); } }

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-rust-'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify(RUST_SITES)); writeFileSync(join(dir, 'veh.json'), JSON.stringify(VEH));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'rusttest'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json'), ROVERLANDS_TEST_VEHICLES: join(dir, 'veh.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands rusttest on'), 8000, 'server start');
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

test('the Rustwild online: the room runs the raiders for the players near them; a buggy and its gunner clear Redcut Camp and both are paid, a far player nothing', async () => {
  const a = await client({ name: 'Ann', device: 'device-rust-ann-000001', create: { mode: 'county', seed: 7 } });
  const b = await client({ name: 'Bo', device: 'device-rust-bo-0000002', code: a.room.code });
  const c = await client({ name: 'Cy', device: 'device-rust-cy-0000003', code: a.room.code });
  await a.wait('room', m => m.players.length === 3);
  a.send({ t: 'start' });
  for (const n of [a, b, c]) { const camps = await n.wait('job', m => m.id === 'combat' && m.k === 'camps'); assert.equal(camps.list.length, 5); }
  // the gate garage's machines: 1 + 2 Scrapper Buggies, 3 the Trail Jeep
  const ents = (b.last.ents || (await b.wait('ents'))).list;
  const bug = ents.find(e => e.id === 1);
  assert.equal(bug.kind, 'raider_buggy'); assert.equal(ents.find(e => e.id === 3).kind, 'trail_jeep');
  const bp = bug.pose.p;
  a.send({ t: 'pos', me: { p: [bp[0] + 1, bp[1], bp[2]], yaw: 0 } }); b.send({ t: 'pos', me: { p: [bp[0] - 1, bp[1], bp[2]], yaw: 0 } });
  c.send({ t: 'pos', me: { p: [-900, 30, 900], yaw: 0 } });
  await sleep(100);
  a.send({ t: 'seat', id: 1, seat: 0 }); b.send({ t: 'seat', id: 1, seat: 2 });
  await a.wait('ents', m => { const e = m.list.find(x => x.id === 1); return e && e.seats[0] === a.you && e.seats[2] === b.you; });
  // Ann drives round Redcut Camp, 60 m out, 14 m/s (the turrets' slow shots land where she was)
  let ang = 0, driving = true;
  const drive = async () => {
    while (driving) {
      ang += 0.23 * 0.05 * 4;
      const x = REDCUT.x + Math.sin(ang) * 60, z = REDCUT.z + Math.cos(ang) * 60;
      a.send({ t: 'pos', me: { p: [x, 31, z], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [x, 31, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] });
      await sleep(50);
    }
  };
  const loop = drive();
  let g = null;
  try {
  // the raiders wake: Ann and Bo get their snapshots and shots; Cy, far away, gets neither
  await a.wait('job', m => m.k === 'foes' && m.c === 0, 6000);
  await b.wait('job', m => m.k === 'foes' && m.c === 0, 6000);
  await a.wait('job', m => m.k === 'vhp' && m.veh === 1 && m.max === 260, 6000);
  await b.wait('job', m => m.k === 'shot', 8000);
  // (everyone got one picture of every camp when the drive started; after that, nothing for the far player)
  assert.ok(!c.got.some(m => m.t === 'job' && m.k === 'shot'), 'no shots for the far player');
  assert.ok(c.got.filter(m => m.t === 'job' && m.k === 'foes').length <= 5, 'no running snapshots for the far player');
  assert.ok(a.got.filter(m => m.t === 'job' && m.k === 'foes').length > 10, 'running snapshots for the driver');
  // Ann's own seat has no gun
  a.send({ t: 'job', id: 'combat', step: 'hit', veh: 1, to: 1 });
  assert.equal((await a.wait('deny', m => m.what === 'job')).why, 'That seat has no gun.');
  // Bo shoots: 2 turrets, then the generator (ids 1, 2, 0), at the gun's rate
  g = [a, b, c].map(n => n.gold());
  for (const id of [1, 2, 0]) {
    for (let k = 0; k < 120; k++) {
      b.send({ t: 'job', id: 'combat', step: 'hit', veh: 1, to: id });
      await sleep(150);
      if (b.got.some(m => m.t === 'job' && m.k === 'foe' && m.fid === id && m.dead)) break;
    }
  }
  const cleared = await b.wait('job', m => m.k === 'cleared', 8000);
  assert.equal(cleared.camp, 'camp_redcut'); assert.equal(cleared.level, 1);
  await a.wait('job', m => m.k === 'cleared', 4000);
  } finally { driving = false; await loop; }
  await sleep(300);
  const got = [a, b, c].map((n, k) => n.gold() - g[k]);
  assert.deepEqual(got, [170 + 200, 170 + 200, 0], 'the driver and the gunner the whole clear + level 1; the far player nothing');
  assert.ok(!b.got.some(m => m.t === 'job' && m.k === 'vhp' && m.veh === 1 && m.wreck), 'circling dodged it: never wrecked');
  // everyone in the county hears the camp is cleared (the map shows it grey)
  const row = (await c.wait('job', m => m.k === 'camps' && m.list[0].state === 'cleared')).list[0];
  assert.ok(row.back > Date.now() - 60_000);
  for (const n of [a, b, c]) n.close();
});
