// Expansion 1 M7 through the REAL server (server/main.mjs on a spare port) with real WebSocket clients made by the
// game's own js/net/client.js: a fire call in a County room. Ann takes the call and drives the Marrow Flats fire truck,
// Bo rides on its water cannon, Cy stands a kilometre away. Everyone in the county sees the fire; Bo's water puts it
// out; Ann and Bo are paid the whole amount each, Cy nothing; a newcomer is told about the fires burning now.
// Run: node --test prototypes/roverlands/tests/jobs-m7-net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8571, WS = `ws://127.0.0.1:${PORT}/ws`;
const SITES = JSON.parse(readFileSync(new URL('./m7-sites.json', import.meta.url), 'utf8'));
const Q = [0, 0, 0, 1];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(15); } }

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-m7-'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify(SITES));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'm7test'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands m7test on'), 8000, 'server start');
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

test('a fire call online: everyone sees it, the crew (driver + cannon) paid the whole amount each, a far player nothing', async () => {
  const a = await client({ name: 'Ann', device: 'device-m7-ann-0000001', create: { mode: 'county', seed: 7 } });
  const b = await client({ name: 'Bo', device: 'device-m7-bo-00000002', code: a.room.code });
  const c = await client({ name: 'Cy', device: 'device-m7-cy-00000003', code: a.room.code });
  await a.wait('room', m => m.players.length === 3);
  a.send({ t: 'start' });
  const ents = (await until(() => b.last.ents?.list.some(e => e.kind === 'fire_truck') && b.last.ents, 8000, 'the parked fire trucks')).list;
  const truck = ents.filter(e => e.kind === 'fire_truck').sort((p, q) => p.pose.p[0] - q.pose.p[0])[0];
  const tp = truck.pose.p;
  a.send({ t: 'pos', me: { p: [tp[0] + 1, tp[1], tp[2]], yaw: 0 } }); b.send({ t: 'pos', me: { p: [tp[0] - 1, tp[1], tp[2]], yaw: 0 } });
  c.send({ t: 'pos', me: { p: [1300, 30, -1300], yaw: 0 } });
  await sleep(80);
  // Ann takes the call: the whole county hears about the fire
  a.send({ t: 'job', id: 'fire', step: 'start' });
  const call = await a.wait('job', m => m.id === 'fire' && m.k === 'call');
  assert.equal(call.fire.kind, 'hay');
  for (const n of [b, c]) assert.ok((await n.wait('job', m => m.id === 'fire' && m.k === 'fires' && m.list.length === 1)).list[0].id === call.fire.id);
  // Ann drives, Bo takes the cannon
  a.send({ t: 'seat', id: truck.id, seat: 0 }); b.send({ t: 'seat', id: truck.id, seat: 2 });
  await until(() => { const e = a.last.ents?.list.find(x => x.id === truck.id); return e && e.seats[0] === a.you && e.seats[2] === b.you; }, 8000, 'the crew seated');
  const f = call.fire, at = [f.x + 18, f.y, f.z];
  a.send({ t: 'pos', me: { p: at, yaw: 0, seat: [truck.id, 0] }, ents: [{ id: truck.id, p: at, q: Q }] });
  await c.wait('state', m => m.ents?.[truck.id]?.p[0] === at[0]);
  const g = [a, b, c].map(n => n.gold());
  for (let k = 0; k < 40; k++) {
    b.send({ t: 'job', id: 'fire', step: 'spray', veh: truck.id, p: [f.x, f.y, f.z], n: 40 });
    await sleep(110);
    if (a.got.some(m => m.t === 'job' && m.k === 'out')) break;
  }
  const out = await c.wait('job', m => m.id === 'fire' && m.k === 'out');
  assert.equal(out.fire.id, f.id);
  await a.wait('profile', m => /Firefighting/.test(m.why || '')); await b.wait('profile', m => /Firefighting/.test(m.why || ''));
  await sleep(150);
  const got = [a, b, c].map((n, k) => n.gold() - g[k]);
  assert.ok(got[0] >= out.gold && got[1] >= out.gold, `crew paid: ${got}`);
  assert.equal(got[2], 0, 'the far player: nothing');
  // a newcomer is told what is burning now (nothing) and its tank
  const d = await client({ name: 'Di', device: 'device-m7-di-00000004', code: a.room.code });
  d.send({ t: 'job', id: 'fire', step: 'sync' });
  assert.deepEqual((await d.wait('job', m => m.id === 'fire' && m.k === 'fires')).list, []);
  assert.ok(await d.wait('job', m => m.id === 'fire' && m.k === 'tank' && m.veh === truck.id));
  for (const n of [a, b, c, d]) n.close();
});
