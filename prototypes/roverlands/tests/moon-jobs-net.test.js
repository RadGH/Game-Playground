// Expansion 1 M12 Moon Work through the REAL server (server/main.mjs on a spare port) with real WebSocket clients made
// by the game's own js/net/client.js: three players land on the Moon together (ROVERLANDS_TEST_HOOKS opens the trip;
// their saved profiles already hold the launch, as the real rocket gives it). Ann drives a Crater Crawler, Bo rides in
// the other seat, Cy stands across the Moon. Three samples into the bin (everyone on the Moon sees the bin fill and the
// rocks go dark), then the Sample Drop: Ann and Bo are paid the whole amount each and both get level 1; Cy nothing.
// Run: node --test prototypes/roverlands/tests/moon-jobs-net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';
import { arrival } from '../js/game/space.js';
import { sampleRocks, samplePay, flat } from '../js/game/jobs/moon.js';
import { newProfile } from '../js/game/profile.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8581, WS = `ws://127.0.0.1:${PORT}/ws`;
const COUNTY = JSON.parse(readFileSync(new URL('./m7-sites.json', import.meta.url), 'utf8'));
const MOON = JSON.parse(readFileSync(new URL('./moon-sites.json', import.meta.url), 'utf8'));
const JOBS = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const PAY = JOBS.jobs.find(j => j.id === 'moon').pay;
const Q = [0, 0, 0, 1];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(15); } }
const DEV = { Ann: 'device-moon-ann-000001', Bo: 'device-moon-bo-0000002', Cy: 'device-moon-cy-0000003' };

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-moon-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify({ ...COUNTY, moon: MOON }));
  // their saved profiles: the rocket launched (the Moon Work job is revealed by it)
  const rows = {};
  for (const d of Object.values(DEV)) { const p = newProfile(null); p.ach = { launch_rocket: 1, orbit: 1 }; p.seen.jobs = ['moon']; rows['dev:' + d] = { rover: p }; }
  writeFileSync(join(dir, 'data', 'profiles.json'), JSON.stringify(rows));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'moontest'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json'), ROVERLANDS_TEST_HOOKS: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands moontest on'), 8000, 'server start');
});
test.after(() => { for (const n of OPEN) { try { n.close(); } catch { /* closed */ } } proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

async function client(opts) {
  const net = await connect({ online: true, url: WS, name: 'P', look: { race: 'human', seed: 3 }, ...opts });
  const got = [];
  net.on('msg', m => got.push(m)); net.on('room', m => got.push(m));
  net.got = got;
  net.wait = (t, pred = () => true, ms) => until(() => got.slice().reverse().find(m => m.t === t && pred(m)), ms, t);
  net.gold = () => (got.slice().reverse().find(m => m.t === 'profile') || net.last.profile)?.profile.gold;
  net.prof = () => (got.slice().reverse().find(m => m.t === 'profile') || net.last.profile)?.profile;
  OPEN.add(net);
  return net;
}

test('Moon Work online: three friends land together; a sample run seen by all, paid to the driver + passenger, not to a friend far off', async () => {
  const a = await client({ name: 'Ann', device: DEV.Ann, create: { mode: 'county', seed: 7 } });
  const b = await client({ name: 'Bo', device: DEV.Bo, code: a.room.code });
  const c = await client({ name: 'Cy', device: DEV.Cy, code: a.room.code });
  await a.wait('room', m => m.players.length === 3);
  a.send({ t: 'start' });
  await a.wait('room', m => m.phase === 'play');
  // all three to the Moon (the trip is opened by the test hooks; the M11 rocket path is tests/space-room.test.js)
  [a, b, c].forEach((n, k) => n.send({ t: 'go', place: 'moon', at: arrival('moon', k).map(v => v ?? 0) }));
  for (const n of [a, b, c]) await n.wait('go', m => m.place === 'moon');
  // arriving on the Moon, each is sent the job's picture: every sample glowing
  for (const n of [a, b, c]) { const r = await n.wait('job', m => m.id === 'moon' && m.k === 'rocks'); assert.ok(r.list.every(([, on]) => on === 1)); }
  const ents = (await a.wait('ents', m => m.list.some(e => e.kind === 'moon_rover'))).list;
  const rv = ents.filter(e => e.kind === 'moon_rover').sort((p, q) => p.id - q.id)[0];
  const rp = rv.pose.p;
  a.send({ t: 'pos', me: { p: [rp[0] + 1, 2, rp[2]], yaw: 0 } }); b.send({ t: 'pos', me: { p: [rp[0] - 1, 2, rp[2]], yaw: 0 } });
  c.send({ t: 'pos', me: { p: [-900, 30, -900], yaw: 0 } });
  await sleep(80);
  a.send({ t: 'seat', id: rv.id, seat: 0 }); b.send({ t: 'seat', id: rv.id, seat: 1 });
  await a.wait('ents', m => { const e = m.list.find(x => x.id === rv.id); return e && e.seats[0] === a.you && e.seats[1] === b.you; });
  const drive = (x, z) => a.send({ t: 'pos', me: { p: [x, 5, z], yaw: 0, seat: [rv.id, 0] }, ents: [{ id: rv.id, p: [x, 5, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] });
  const rocks = sampleRocks(MOON, 7).filter(r => ['rille_bend', 'bright_pit'].includes(MOON.samples[r.site].id)).slice(0, 3);
  for (const [i, r] of rocks.entries()) {
    drive(r.x + 2, r.z); await sleep(60);
    a.send({ t: 'job', id: 'moon', step: 'grab', veh: rv.id, n: r.id });
    // everyone on the Moon sees the bin fill and the rock go dark
    for (const n of [a, b, c]) await n.wait('job', m => m.k === 'bins' && m.list.find(x => x.veh === rv.id)?.samples.length === i + 1);
    await c.wait('job', m => m.k === 'rocks' && m.list.find(([id]) => id === r.id)?.[1] === 0);
    await sleep(1050);                     // the arm's pace (one grab a second)
  }
  const g0 = [a.gold(), b.gold(), c.gold()];
  drive(MOON.drop.x + 2, MOON.drop.z); await sleep(60);
  a.send({ t: 'job', id: 'moon', step: 'drop', veh: rv.id });
  const d = await a.wait('job', m => m.k === 'delivered');
  const expect = rocks.reduce((s, r) => s + samplePay(PAY, { km: flat(MOON.samples[r.site], MOON.drop) / 1000, rarity: MOON.samples[r.site].rarity }), 0);
  assert.equal(d.gold, expect);
  assert.deepEqual(d.by.slice().sort(), [a.you, b.you].sort());
  const lvl = JOBS.jobs.find(j => j.id === 'moon').levels[0].pay;
  await until(() => a.gold() === g0[0] + expect + lvl && b.gold() === g0[1] + expect + lvl, 8000, 'both paid in full');
  await until(() => a.prof().jobs?.moon?.done?.includes(1) && b.prof().jobs?.moon?.done?.includes(1), 8000, 'level 1 for both');
  await sleep(200);
  assert.equal(c.gold(), g0[2], 'Cy, across the Moon, gets nothing');
  // a friend still in the County hears nothing of the Moon's jobs
  const dd = await client({ name: 'Di', device: 'device-moon-di-0000004', code: a.room.code });
  await sleep(400);
  assert.equal(dd.got.filter(m => m.t === 'job' && m.id === 'moon').length, 0);
});
