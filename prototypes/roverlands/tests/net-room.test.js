// The real server (server/main.mjs) on a spare port, with real WebSocket clients made by the game's own js/net/client.js:
// creating + joining by code, seats, ownership handing over, bumps relayed to the owner only, a broken object told
// once, the flag taken -> carried -> captured, a leaving owner's bodies going to the host, a dropped line getting its
// seat back, the public list, the static allow-list, /status, and the solo loopback speaking the same protocol.
// Expansion 1 M2: two players in a County room — profiles by device, buy + summon, riding in a friend's summoned
// vehicle, a job step paying both, a player on the Moon told nothing of the county, and the profile kept across a
// dropped line, a brand-new connection from the same device, and the server's profiles.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';
import { resolveStatic } from '../server/static.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8555, ROOT = `http://127.0.0.1:${PORT}/`, WS = `ws://127.0.0.1:${PORT}/ws`;
const SITES = { home: { x: 0, z: 0, r: 20 }, flags: [{ id: 'f1', x: 300, z: 0, name: 'Far Rock' }], pads: [{ x: 5, z: 0, yaw: 0, vehicle: 'trail_jeep' }, { x: 9, z: 0, yaw: 0, vehicle: 'dirtbike' }] };
const VEH = [{ id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }, { id: 'dirtbike', name: 'Dirtbike', seats: [{}, {}] }];
const Q = [0, 0, 0, 1];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(15); } }

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-net-'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify(SITES)); writeFileSync(join(dir, 'veh.json'), JSON.stringify(VEH));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'nettest'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json'), ROVERLANDS_TEST_VEHICLES: join(dir, 'veh.json'), ROVERLANDS_TEST_HOOKS: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands nettest on'), 8000, 'server start');
});
test.after(() => { for (const n of OPEN) { try { n.close(); } catch { /* closed */ } } proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

/** A client that records every message. */
async function client(opts) {
  const net = await connect({ online: true, url: WS, name: 'P', look: { race: 'elf', seed: 3 }, ...opts });
  const got = [];
  net.on('msg', m => got.push(m)); net.on('room', m => got.push(m));
  net.got = got;
  net.lastOf = t => { for (let i = got.length - 1; i >= 0; i--) if (got[i].t === t) return got[i]; return null; };
  net.wait = (t, pred = () => true, ms) => until(() => got.slice().reverse().find(m => m.t === t && pred(m)), ms, t);
  net.ents = () => (net.lastOf('ents') || net.last.ents)?.list || [];       // net.last: what came while connect() was settling
  OPEN.add(net);
  return net;
}

test('status, health and the static allow-list', async () => {
  const s = await (await fetch(ROOT + 'status')).json();
  assert.equal(s.server, 'roverlands'); assert.equal(s.build, 'nettest');
  assert.equal(await (await fetch(ROOT + 'healthz')).text(), 'ok');
  assert.equal((await fetch(ROOT + 'prototypes/roverlands/server/main.mjs')).status, 404);
  assert.equal((await fetch(ROOT + 'prototypes/roverlands/package.json')).status, 404);
  assert.equal((await fetch(ROOT + 'prototypes/thousandvale/server/main.mjs')).status, 404);
  const r = await fetch(ROOT + 'vendor/rapier/rapier.mjs', { headers: { 'accept-encoding': 'br, gzip' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-encoding'), 'br');
  assert.ok(+r.headers.get('content-length') < 2_000_000, 'Rapier goes out squeezed');
  const root = '/x';
  assert.equal(resolveStatic(root, '/prototypes/roverlands/.data/x'), null);
  assert.equal(resolveStatic(root, '/prototypes/roverlands/../../etc/passwd'), null);
  assert.equal(resolveStatic(root, '/prototypes/roverlands/tests/a.js'), null);
  assert.ok(resolveStatic(root, '/prototypes/roverlands/js/net/client.js'));
});

test('two players: create, join by code, seats, ownership, bump relay, break dedupe, flag run, host handover, reconnect', async () => {
  const a = await client({ name: 'Ann', create: { mode: 'flag', public: true, seed: 7 } });
  assert.equal(a.room.phase, 'lobby'); assert.equal(a.room.host, a.you); assert.match(a.room.code, /^[A-Z]{4}$/);
  const list = await (await fetch(ROOT + 'rooms')).json();
  assert.ok(list.list.some(r => r.code === a.room.code && r.hostName === 'Ann'), 'listed in Find a game');
  const b = await client({ name: 'Bo', code: a.room.code });
  assert.equal(b.room.code, a.room.code); assert.notEqual(b.you, a.you);
  await a.wait('room', m => m.players.length === 2);
  assert.deepEqual(b.ents().map(e => [e.id, e.kind, e.owner]), [[1, 'trail_jeep', a.you], [2, 'dirtbike', a.you]]);
  await assert.rejects(client({ code: 'ZZZZ' }), /No room/);

  a.send({ t: 'start' });
  await b.wait('room', m => m.phase === 'play');
  await b.wait('flag', m => m.state === 'site');
  // b walks to the jeep and drives it: b owns it
  b.send({ t: 'pos', me: { p: [6, 0, 1], yaw: 0 } });
  b.send({ t: 'seat', id: 1, seat: 0 });
  await a.wait('ents', m => m.list[0].owner === b.you && m.list[0].seats[0] === b.you);
  // b's poses reach a as `state`, never echoed back to b
  b.send({ t: 'pos', me: { p: [8, 1, 0], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [8, 1, 0], q: Q, v: [1, 0, 0], w: [0, 0, 0] }] });
  const st = await a.wait('state', m => m.ents?.[1]);
  assert.deepEqual(st.ents[1].p, [8, 1, 0]); assert.ok(st.players[b.you]);
  assert.ok(!b.got.some(m => m.t === 'state' && m.ents?.[1]), 'not echoed to its owner');
  // a bumps the jeep: only b hears it
  a.send({ t: 'bump', id: 1, j: [500, 0, 0], at: [8, 1, 0] });
  const bump = await b.wait('bump');
  assert.deepEqual(bump.j, [500, 0, 0]); assert.equal(bump.by, a.you);
  await sleep(80); assert.equal(a.lastOf('bump'), null);
  // b's jeep crashes hard: everyone hears it; a (not the owner) cannot say so
  a.send({ t: 'crash', id: 1, v: [1, 0, 0] });
  b.send({ t: 'crash', id: 1, v: [14, -3, 0] });
  assert.deepEqual((await a.wait('crash')).v, [14, -3, 0]);
  assert.deepEqual((await b.wait('crash')).v, [14, -3, 0]);
  assert.equal(a.got.filter(m => m.t === 'crash').length, 1);
  // both break the same fence: told once
  a.send({ t: 'break', obj: 17, dir: [1, 0, 0], speed: 10 }); b.send({ t: 'break', obj: 17, dir: [1, 0, 0], speed: 10 });
  await a.wait('broken'); await sleep(100);
  assert.equal(a.got.filter(m => m.t === 'broken' && m.objs.includes(17)).length, 1);
  assert.equal(b.got.filter(m => m.t === 'broken' && m.objs.includes(17)).length, 1);
  // the run starts when b drives out of the home ring
  b.send({ t: 'pos', me: { p: [40, 1, 0], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [40, 1, 0], q: Q }] });
  await a.wait('run', m => m.phase === 'go');
  // flag: drive there, get out, take it, get back in, drive home
  b.send({ t: 'pos', me: { p: [299, 1, 0], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [299, 1, 0], q: Q }] });
  b.send({ t: 'unseat' });
  b.send({ t: 'pos', me: { p: [300, 0, 1], yaw: 0 } });
  b.send({ t: 'flag', act: 'take', p: [300, 0, 1] });
  await a.wait('flag', m => m.state === 'carried' && m.by === b.you);
  b.send({ t: 'seat', id: 1, seat: 0 });
  await b.wait('ents', m => m.list[0].seats[0] === b.you);
  b.send({ t: 'pos', me: { p: [3, 1, 0], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [3, 1, 0], q: Q }] });
  const cap = await a.wait('flag', m => m.state === 'captured');
  assert.equal(cap.time, undefined, 'a run of under 10 s records no time');
  const run = await b.wait('run', m => m.phase === 'done');
  assert.equal(run.best, null);
  // b's line drops: the room keeps b's seat; b comes back as the same player
  const pidB = b.you;
  b.drop();
  await a.wait('room', m => m.players.find(p => p.pid === pidB)?.on === false);
  await b.wait('room', m => m.players.find(p => p.pid === pidB)?.on === true, 6000);
  assert.equal(b.you, pidB);
  assert.equal(b.ents()[0].seats[0], pidB, 'seat kept');
  // pins are shared
  a.send({ t: 'pin', p: [12, 34] });
  assert.deepEqual((await b.wait('pin')).p, [12, 34]);
  // the host leaves: b is host and owns everything a had
  const aPid = a.you; a.close();
  const r2 = await b.wait('room', m => m.host === pidB && !m.players.some(p => p.pid === aPid));
  assert.ok(r2);
  await b.wait('ents', m => m.list.every(e => e.owner === pidB));
  b.close();
});

test('junk and too-fast messages are dropped without hurting the room', async () => {
  const a = await client({ name: 'Cy', create: { mode: 'sandbox', start: true } });
  assert.equal(a.room.phase, 'play');
  a.send({ t: 'seat', id: 'x' }); a.send({ t: 'wat' });
  for (let i = 0; i < 30; i++) a.send({ t: 'horn', id: 1 });
  a.send({ t: 'pos', me: { p: [0, 0, 0], yaw: 0 } });
  a.send({ t: 'spawn', kind: 'dirtbike', p: [2, 1, 2], yaw: 0 });
  const e = await a.wait('ents', m => m.list.length === 3);
  assert.equal(e.list[2].owner, a.you);
  const s = await (await fetch(ROOT + 'status')).json();
  assert.ok(s.bad >= 2 && s.limited >= 1, JSON.stringify(s));
  a.close();
});

test('solo: the loopback speaks the same protocol (create, start, seat, state, flag)', async () => {
  const net = await connect({ online: false, name: 'Solo', create: { mode: 'flag', seed: 7, start: true }, sites: SITES, vehicles: VEH });
  assert.equal(net.room.code, 'SOLO'); assert.equal(net.room.phase, 'play'); assert.equal(net.you, 1);
  const got = []; net.on('msg', m => got.push(m));
  net.send({ t: 'pos', me: { p: [5, 0, 0], yaw: 0 } });
  net.send({ t: 'seat', id: 1, seat: 0 });
  await until(() => got.find(m => m.t === 'ents' && m.list[0].seats[0] === 1), 1000, 'solo seat');
  net.send({ t: 'pos', me: { p: [30, 1, 0], yaw: 0, seat: [1, 0] }, ents: [{ id: 1, p: [30, 1, 0], q: Q }] });
  await until(() => got.find(m => m.t === 'run' && m.phase === 'go'), 1000, 'solo run');
  net.close();
});

test('co-op backbone: two players, profiles, buy + summon, shared pay, places, profile kept', async () => {
  const pay = async body => (await (await fetch(ROOT + 'internal/test/pay', { method: 'POST', body: JSON.stringify(body) })).json()).paid;
  const DEV_A = 'device-ann-0000000001', DEV_B = 'device-bo-00000000002';
  const a = await client({ name: 'Ann', device: DEV_A, create: { mode: 'county', seed: 7 } });
  assert.equal(a.room.mode, 'county');
  const b = await client({ name: 'Bo', device: DEV_B, code: a.room.code });
  // both see the same room: each other on the roster (in the county), the same parked vehicles
  const roster = await a.wait('room', m => m.players.length === 2);
  assert.deepEqual(roster.players.map(p => p.place), ['county', 'county']);
  assert.deepEqual(a.ents().map(e => e.id), b.ents().map(e => e.id));
  // each has their own profile: 200 gold and the Trail Jeep
  for (const n of [a, b]) { await until(() => n.lastOf('profile') || n.last.profile, 4000, 'profile'); const p = (n.lastOf('profile') || n.last.profile).profile; assert.equal(p.gold, 200); assert.deepEqual(p.owned.vehicles, ['trail_jeep']); }
  a.send({ t: 'start' });
  await b.wait('room', m => m.phase === 'play');
  a.send({ t: 'pos', me: { p: [0, 0, 0], yaw: 0 } }); b.send({ t: 'pos', me: { p: [4, 0, 4], yaw: 0 } });
  await b.wait('state', m => m.players?.[a.you]);
  // a job step by both of them: each gets the whole amount
  assert.deepEqual((await pay({ code: a.room.code, at: [1, 0, 1], gold: 300, why: 'Field sown' })).sort(), [a.you, b.you].sort());
  for (const n of [a, b]) assert.equal((await n.wait('profile', m => m.gold === 300)).profile.gold, 500);
  // a buys a dirtbike (only a hears about it) and calls it
  a.send({ t: 'buy', item: 'dirtbike' });
  const bought = await a.wait('profile', m => m.why === 'buy');
  assert.equal(bought.profile.gold, 150); assert.ok(bought.profile.owned.vehicles.includes('dirtbike'));
  await sleep(100); assert.ok(!b.got.some(m => m.t === 'profile' && m.why === 'buy'));
  a.send({ t: 'summon', vehicle: 'trail_jeep', p: [60, 1, 0] });
  assert.match((await a.wait('deny', m => m.what === 'summon')).why, /nearer/);
  a.send({ t: 'summon', vehicle: 'dirtbike', p: [3, 1, 0], yaw: 0 });
  const sum = await a.wait('summoned');
  const row = (await b.wait('ents', m => m.list.some(e => e.id === sum.id))).list.find(e => e.id === sum.id);
  assert.equal(row.kind, 'dirtbike'); assert.equal(row.owner, a.you); assert.deepEqual(row.pose.p, [3, 1, 0]);
  // a drives it, b climbs on the back
  a.send({ t: 'seat', id: sum.id, seat: 0 });
  b.send({ t: 'seat', id: sum.id, seat: 1 });
  await a.wait('ents', m => { const e = m.list.find(x => x.id === sum.id); return e && e.seats[0] === a.you && e.seats[1] === b.you; });
  // a job step far away, done WITH that bike: both riders are paid
  a.send({ t: 'pos', me: { p: [200, 1, 0], yaw: 0, seat: [sum.id, 0] }, ents: [{ id: sum.id, p: [200, 1, 0], q: Q }] });
  await b.wait('state', m => m.ents?.[sum.id]?.p[0] === 200);
  assert.deepEqual((await pay({ code: a.room.code, at: [900, 0, 900], vehicle: sum.id, gold: 25, why: 'Delivery' })).sort(), [a.you, b.you].sort());
  assert.equal((await b.wait('profile', m => m.why === 'Delivery')).profile.gold, 525);
  // b goes to the Moon (test hooks open it): told nothing of the county any more
  b.send({ t: 'unseat' });
  b.send({ t: 'go', place: 'moon', at: [0, 2, 0] });
  await b.wait('go', m => m.place === 'moon');
  assert.deepEqual(b.lastOf('ents').list, [], 'no county vehicles on the Moon');
  await a.wait('room', m => m.players.find(p => p.pid === b.you)?.place === 'moon');
  const mark = b.got.length;
  for (let i = 0; i < 5; i++) { a.send({ t: 'pos', me: { p: [210 + i, 1, 0], yaw: 0, seat: [sum.id, 0] }, ents: [{ id: sum.id, p: [210 + i, 1, 0], q: Q }] }); await sleep(60); }
  a.send({ t: 'break', obj: 33, dir: [1, 0, 0], speed: 8 });
  await a.wait('broken', m => m.objs.includes(33));
  await sleep(150);
  const after = b.got.slice(mark);
  assert.ok(!after.some(m => m.t === 'state' && (m.ents?.[sum.id] || m.players?.[a.you])), "a's bike and a are not sent to the Moon");
  assert.ok(!after.some(m => m.t === 'broken'), 'nor what a breaks');
  // back home: the county again, with the bike where a left it
  b.send({ t: 'go', place: 'county' });
  await b.wait('go', m => m.place === 'county');
  const full = await b.wait('state', m => m.full && m.ents?.[sum.id]);
  assert.equal(full.ents[sum.id].p[0], 214);
  // a dropped line comes back with the same profile
  const pidB = b.you, markR = b.got.length;
  b.drop();
  await until(() => b.got.slice(markR).some(m => m.t === 'profile' && m.profile.gold === 525), 6000, 'profile after reconnect');
  assert.equal(b.you, pidB, 'the same player');
  // a brand-new connection from b's device (a new tab: a new token) finds the same profile
  const code = a.room.code;
  b.close();
  const b2 = await client({ name: 'Bo', device: DEV_B, code });
  assert.notEqual(b2.you, null);
  await until(() => b2.lastOf('profile') || b2.last.profile, 4000, 'profile on a new connection');
  const p2 = (b2.lastOf('profile') || b2.last.profile).profile;
  assert.equal(p2.gold, 525); assert.deepEqual(p2.owned.vehicles, ['trail_jeep']);
  // and the server keeps it on disk (profiles.json, written within a couple of seconds)
  const file = join(dir, 'data', 'profiles.json');
  await until(() => { try { const j = JSON.parse(readFileSync(file, 'utf8')); return j['dev:' + DEV_A]?.rover?.gold === 175 && j['dev:' + DEV_B]?.rover?.gold === 525; } catch { return false; } }, 8000, 'profiles.json');
  assert.ok(existsSync(file));
  a.close(); b2.close();
});
