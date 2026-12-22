// Railbloom — playing together, end to end in node: the real room server on real sockets, and the page's own line to it
// (js/client/net-host.js createRemoteHost) feeding the page's own mirror (js/client/mirror.js), exactly as the browser
// does (lessons rule 35: server events tested through a real server). Two players: host a region (separate money), join
// by code, both get the region; land bought by one is owned for the other; building on another's land is refused with
// the sim's reason until it is shared; gifts move money between purses; a shared-money room has one purse; a dropped
// line comes back into the same seat and money; the region is saved and comes back after a restart; frames are
// rate-limited; the host hands over; a region hosted from a device save; a full room says so. Also the byte counts of a
// busy town's day messages (what goes over the wire, deflate included).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../server/main.mjs';
import { createRemoteHost, pack, unpack, validate, cleanCode, cleanName, PROTOCOL } from '../js/client/net-host.js';
import { createMirror } from '../js/client/mirror.js';
import { createSim } from '../js/sim/sim.js';
import { N, PARCEL, PN } from '../js/sim/worldgen.js';
import { scriptTown } from '../tools/play-town.mjs';
import { loadData, loadTuning } from './setup.mjs';

const WebSocket = createRequire(new URL('../server/package.json', import.meta.url))('ws');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 8000, what = 'a condition') { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await wait(20); } throw new Error('timed out waiting for ' + what); }

const wireIn = ws => ws?._socket?.bytesRead ?? 0;

const data = loadData(), T = loadTuning();
/** One page: the remote host + the mirror, wired the way the page wires them. */
function page(url, name) {
  const P = { name, mirror: createMirror({ tuning: T, data }), rooms: [], snaps: 0, says: [], refused: [], errs: [], sock: null };
  // the page's current socket, so a test can read the bytes that crossed the wire or cut the line
  class WS extends WebSocket { constructor(...a) { super(...a); P.sock = this; } }
  P.host = createRemoteHost({ url, data, tuning: T, WebSocketImpl: WS,
    onSnap: (s) => { P.snaps++; P.mirror.applySnap(s); }, onChanges: (c) => P.mirror.applyChanges(c), onError: (w) => P.errs.push(w), onRoom: (r) => P.rooms.push(r) });
  P.host.on('say', m => P.says.push(m.text));
  P.host.on('refused', m => P.refused.push(m.why));
  P.money = () => P.mirror.money(P.host.pid);
  return P;
}
/** A dry, buyable land tile (no water tile trait), away from `not`. */
function landTile(M, not = []) {
  let best = -1, bs = -1;
  for (const p of M.world.parcels) {
    if (p.trait === 'water' || M.parcels[p.id].owner || not.includes(p.id)) continue;
    let dry = 0; for (let z = p.pz * PARCEL; z < (p.pz + 1) * PARCEL; z++) for (let x = p.px * PARCEL; x < (p.px + 1) * PARCEL; x++) if (!M.world.water[z * N + x]) dry++;
    if (dry > bs) { bs = dry; best = p.id; }
  }
  return best;
}
/** A short straight street inside a land tile, on dry ground. */
function streetIn(M, pi) {
  const px = (pi % PN) * PARCEL, pz = Math.floor(pi / PN) * PARCEL;
  for (let z = pz + 4; z < pz + PARCEL - 4; z++) {
    const path = []; for (let x = px + 4; x < px + 14; x++) if (!M.world.water[z * N + x]) path.push([x, z]); else break;
    if (path.length >= 8) return path;
  }
  return null;
}

let srv, dir, url;
const pages = [];
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'railbloom-net-'));
  srv = await startServer({ port: 0, saves: dir, build: 'test', quiet: true, redeem: null, tuning: { dayMs: 60 } });
  url = `ws://127.0.0.1:${srv.port}/ws`;
});
test.after(async () => { for (const P of pages) { try { P.host.leave(); } catch { /* gone */ } } await srv?.stop(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* windows */ } });

test('wire: codes, names, message checks, binary packing', () => {
  assert.equal(cleanCode('ab-cd'), 'ABCD'); assert.equal(cleanCode('abc'), null); assert.equal(cleanCode('ABIO'), null);
  assert.equal(cleanName('  Ann <b>  x  '), 'Ann b x');
  assert.equal(validate({ t: 'cmd', cmd: { type: 'buy', parcel: 3 }, ref: 1 }), null);
  assert.equal(validate({ t: 'cmd', cmd: { type: 'buy' } }), 'field:ref');
  assert.equal(validate({ t: 'speed', s: 'fast' }), 'field:s');
  assert.equal(validate({ t: 'join', code: 'ABCD', extra: 1 }), 'extra:extra');
  assert.equal(validate({ t: 'create', save: new Uint8Array(4) }), 'extra:save', 'a save only rides on a binary frame');
  assert.equal(validate({ t: 'create', save: new Uint8Array(4) }, { binary: true }), null);
  const o = { t: 'chg', a: new Uint8Array([1, 2, 3]), b: new Float32Array([1.5, -2]), c: { d: new Int32Array([-7, 9, 11]) }, e: [1, 'x'] };
  const u = unpack(pack(o));
  assert.deepEqual([...u.a], [1, 2, 3]); assert.deepEqual([...u.b], [1.5, -2]); assert.deepEqual([...u.c.d], [-7, 9, 11]); assert.deepEqual(u.e, [1, 'x']);
  assert.ok(u.b instanceof Float32Array && u.c.d instanceof Int32Array);
  // a node Buffer at an odd offset still unpacks
  const raw = pack(o), odd = Buffer.alloc(raw.length + 3); odd.set(raw, 3);
  assert.deepEqual([...unpack(new Uint8Array(odd.buffer, odd.byteOffset + 3, raw.length)).c.d], [-7, 9, 11]);
});

test('two players: host, join by code, land, refusals, sharing, gifts, speed, drop and rejoin, host hand-over', async () => {
  const A = page(url, 'Ann'), B = page(url, 'Bo'); pages.push(A, B);
  const made = await A.host.newGame({ seed: 3, kind: 'valley', name: 'Silver Valley', pname: 'Ann', shared: false, speedBy: 'host', public: true });
  assert.ok(made.ok, made.why);
  const code = A.host.room().code;
  assert.ok(cleanCode(code), 'a four-letter code');
  assert.equal(A.host.pid, 'p1'); assert.equal(A.host.room().host, 'p1');
  const joined = await B.host.join(code.toLowerCase(), { pname: 'Bo' });
  assert.ok(joined.ok, joined.why);
  assert.equal(B.host.pid, 'p2');
  assert.ok(A.mirror.ready && B.mirror.ready, 'both have the region');
  assert.equal(A.mirror.seed, B.mirror.seed);
  await until(() => A.mirror.players.p2 && A.host.room().players.length === 2, 4000, 'A hears of Bo');
  assert.equal(A.mirror.players.p2.name, 'Bo');
  assert.equal(B.mirror.players.p1.name, 'Ann');
  assert.equal(A.money(), T.startMoney); assert.equal(B.money(), T.startMoney);
  assert.ok(A.says.some(s => /Bo joined/.test(s)));

  // the public list and "your regions"
  const list = await B.host.list();
  assert.ok(list.some(g => g.code === code && g.players === 2 && g.names.includes('Ann')));
  const mineB = await B.host.mine();
  assert.ok(mineB.some(g => g.code === code && g.you.pid === 'p2'));

  // Ann buys a land tile: Bo sees it owned
  const pi = landTile(A.mirror);
  const bought = await A.host.command({ type: 'buy', parcel: pi });
  assert.ok(bought.ok, bought.why);
  await until(() => B.mirror.parcels[pi].owner === 'p1', 4000, 'Bo sees the land owned');
  await until(() => B.mirror.players.p1.money === T.startMoney - bought.cost, 4000, 'Bo sees Ann pay');
  assert.equal(A.money(), T.startMoney - bought.cost);
  // the second to try can't buy it
  const twice = await B.host.command({ type: 'buy', parcel: pi });
  assert.equal(twice.ok, false); assert.match(twice.why, /already owns/);

  // Bo can't build on Ann's land …
  const path = streetIn(A.mirror, pi);
  assert.ok(path, 'a street fits');
  const no = await B.host.command({ type: 'road', kind: 1, path });
  assert.equal(no.ok, false); assert.match(no.why, /Ann owns this land/);
  // … until Ann shares all her land with him
  const shared = await A.host.command({ type: 'share', parcel: 'all', who: 'p2', on: true });
  assert.ok(shared.ok, shared.why);
  await until(() => B.mirror.parcels[pi].access.includes('p2'), 4000, 'Bo sees the share');
  const yes = await B.host.command({ type: 'road', kind: 1, path });
  assert.ok(yes.ok, yes.why);
  const i0 = path[0][1] * N + path[0][0];
  await until(() => A.mirror.road[i0] === 1, 4000, 'Ann sees Bo\'s street');
  assert.equal(B.mirror.road[i0], 1);
  await until(() => A.mirror.players.p2.money === T.startMoney - yes.cost, 4000, 'Bo paid for his street');

  // a gift: both purses change, both pages see it
  const before = [A.mirror.players.p1.money, A.mirror.players.p2.money];
  const gift = await A.host.command({ type: 'gift', to: 'p2', amount: 50000 });
  assert.ok(gift.ok, gift.why);
  await until(() => B.mirror.players.p2.money === before[1] + 50000 && B.mirror.players.p1.money === before[0] - 50000, 4000, 'the gift on Bo\'s page');
  assert.equal(A.mirror.players.p2.money, before[1] + 50000);
  const tooMuch = await B.host.command({ type: 'gift', to: 'p1', amount: 1e12 });
  assert.equal(tooMuch.ok, false);

  // speed: only the host here (Bo is told at once); the host's speed runs both pages' days together
  B.host.setSpeed(2);
  assert.ok(B.refused.some(w => /Only the host/.test(w)));
  const d0 = A.mirror.day;
  A.host.setSpeed(4);
  await until(() => A.mirror.day >= d0 + 30 && B.mirror.day >= d0 + 30, 15000, 'a month passes on both pages');
  A.host.setSpeed(0);
  await until(() => A.host.room().speed === 0 && B.host.room().speed === 0, 4000, 'paused');
  await wait(150);
  assert.equal(A.mirror.day, B.mirror.day, 'both pages on the same day');
  for (let i = 0; i < N * N; i += 97) assert.equal(A.mirror.road[i], B.mirror.road[i]);
  assert.deepEqual(A.mirror.parcels, B.mirror.parcels);
  // the host lets anyone set the speed: now Bo may
  A.host.opt('speedBy', 'anyone');
  await until(() => B.host.room().options.speedBy === 'anyone', 4000, 'the option reaches Bo');
  B.host.setSpeed(1);
  await until(() => A.host.room().speed === 1, 4000, 'Bo set the speed');
  A.host.setSpeed(0);
  await until(() => B.host.room().speed === 0, 4000, 'paused again');

  // a data view through the room
  const lv = await B.host.map('lv');
  assert.ok(lv instanceof Uint8Array && lv.length === N * N);

  // Bo's line drops (a phone asleep): he comes back by himself into the same seat with the same money
  const moneyB = B.money(), snaps = B.snaps;
  B.sock.terminate();
  await until(() => B.snaps > snaps && B.host.state === 'open', 8000, 'Bo back in');
  assert.equal(B.host.pid, 'p2'); assert.equal(B.money(), moneyB);
  assert.equal(B.host.room().players.length, 2, 'no extra seat');

  // the room's save, kept by a player
  const sv = await B.host.save();
  assert.ok(sv && sv.worldSave && sv.parcels[pi].owner === 'p1');

  // Ann leaves: Bo is the host now
  A.host.leave();
  await until(() => B.host.room().host === 'p2', 4000, 'Bo is the host');
  assert.ok(B.says.some(s => /Ann left/.test(s)));
  B.host.leave();
});

test('shared money: one purse for everyone, no gifts; the host removes a player; a full room says so', async () => {
  const C = page(url, 'Cy'), D = page(url, 'Di'), E = page(url, 'Ed'); pages.push(C, D, E);
  assert.ok((await C.host.newGame({ seed: 11, kind: 'valley', pname: 'Cy', shared: true, seats: 2 })).ok);
  const code = C.host.room().code;
  assert.ok((await D.host.join(code, { pname: 'Di' })).ok);
  assert.equal(C.mirror.options.sharedMoney, true);
  assert.equal(C.money(), T.startMoneyShared); assert.equal(D.money(), T.startMoneyShared);
  const pi = landTile(C.mirror);
  const r = await D.host.command({ type: 'buy', parcel: pi });
  assert.ok(r.ok, r.why);
  await until(() => C.money() === T.startMoneyShared - r.cost, 4000, 'Cy sees the shared purse pay');
  assert.equal(D.money(), T.startMoneyShared - r.cost);
  const g = await C.host.command({ type: 'gift', to: 'p2', amount: 10 });
  assert.equal(g.ok, false); assert.match(g.why, /shared/);
  // two seats: a third player is told the room is full
  const full = await E.host.join(code, { pname: 'Ed' });
  assert.equal(full.ok, false); assert.match(full.why, /full/);
  // the host removes Di: she is out and stays out
  let kicked = false; D.host.on('kicked', () => { kicked = true; });
  C.host.kick('p2');
  await until(() => kicked, 4000, 'Di removed');
  const back = await D.host.join(code, { pname: 'Di' });
  assert.equal(back.ok, false); assert.match(back.why, /removed/);
  C.host.leave(); D.host.leave(); E.host.leave();
});

test('host a region from a device save (a town already built)', async () => {
  const sim = createSim({ data, tuning: T, opts: { seed: 5, kind: 'valley' } });
  scriptTown(sim);
  for (let d = 0; d < 60; d++) sim.day();
  const F = page(url, 'Fay'), G = page(url, 'Gus'); pages.push(F, G);
  const r = await F.host.load(sim.save(), { pname: 'Fay', name: 'Fay\'s valley', shared: false });
  assert.ok(r.ok, r.why);
  assert.equal(F.host.pid, 'p1', 'the one who hosts takes the save\'s own seat');
  assert.equal(F.mirror.towns.length, sim.S.towns.length);
  assert.equal(F.mirror.towns[0].owner, 'p1');
  assert.equal(F.money(), sim.purse('p1'));
  assert.ok((await G.host.join(F.host.room().code, { pname: 'Gus' })).ok);
  assert.equal(G.host.pid, 'p2'); assert.equal(G.money(), T.startMoney);
  assert.equal(Object.keys(G.mirror.buildings).length, Object.keys(sim.S.buildings).length);
  F.host.leave(); G.host.leave();
});

test('a busy town: bytes per day on the wire, and the room comes back after a restart', async () => {
  const A = page(url, 'Ann'), B = page(url, 'Bo'); pages.push(A, B);
  assert.ok((await A.host.newGame({ seed: 3, kind: 'valley', pname: 'Ann' })).ok);
  const code = A.host.room().code;
  // the town the scripted mayor builds (streets, power, water, dense zones), on the room's own sim
  const room = srv.hub.rooms.get(code);
  assert.ok((await B.host.join(code, { pname: 'Bo' })).ok);
  scriptTown(room.sim, 'p1');
  // two months of days at ×1 (dayMs 60 here): what Bo's socket received a day, deflate included, and the biggest day
  let chgN = 0, maxFrame = 0, lastIn = 0;
  const origChanges = B.mirror.applyChanges;
  B.mirror.applyChanges = c => { chgN++; const w = wireIn(B.sock); maxFrame = Math.max(maxFrame, w - lastIn); lastIn = w; origChanges(c); };
  async function measure(label) {
    chgN = 0; maxFrame = 0; lastIn = wireIn(B.sock);
    const in0 = lastIn, day0 = B.mirror.day;
    A.host.setSpeed(1);
    await until(() => B.mirror.day >= day0 + 60, 20000, 'two months');
    A.host.setSpeed(0);
    await wait(200);
    const days = B.mirror.day - day0, bytes = wireIn(B.sock) - in0, perDay = Math.round(bytes / days);
    console.log(`${label} (${B.mirror.towns[0].pop} people, ${Object.keys(B.mirror.buildings).length} buildings): ${days} days, ${chgN} change frames, ${bytes} bytes on the wire → ${perDay} B a day (${perDay * 2} B/s at ×1, 2 days a second); biggest frame ${maxFrame} B (a month's end: traffic map + feed)`);
    return perDay;
  }
  const growing = await measure('a new town growing');
  assert.ok(growing < 8000, `a growing town's day costs ${growing} bytes on the wire`);
  for (let d = 0; d < 720; d++) room.sim.day();          // two years on, server side (fast)
  A.host.setSpeed(1); await until(() => B.mirror.day > room.S.day - 2, 8000, 'caught up'); A.host.setSpeed(0); await wait(150);
  assert.ok(B.mirror.towns[0].pop > 1000, 'a busy town: ' + B.mirror.towns[0].pop + ' people');
  const busy = await measure('the same town two years on');
  assert.ok(busy < 8000, `a busy town's day costs ${busy} bytes on the wire`);
  B.mirror.applyChanges = origChanges;
  console.log(`server: average change frame before deflate ${srv.hub.status().avgChgBytes} B`);
  // the snapshot a joiner gets
  const s1 = B.snaps;
  B.sock.terminate();
  await until(() => B.snaps > s1, 8000, 'Bo back');
  console.log(`joining this town: ${wireIn(B.sock)} bytes on the wire (snapshot, deflated)`);

  // a restart: the region is saved and comes back with its land, money and seats
  const moneyA = A.money(), owner = A.mirror.parcels.map(p => p.owner).join(), tokenA = A.host.token, dayA = A.mirror.day;
  A.host.leave(); B.host.leave();
  await wait(100);
  await srv.stop();
  srv = await startServer({ port: 0, saves: dir, build: 'test', quiet: true, redeem: null, tuning: { dayMs: 60 } });
  url = `ws://127.0.0.1:${srv.port}/ws`;
  const A2 = page(url, 'Ann'); pages.push(A2);
  A2.host.token = tokenA;
  const back = await A2.host.join(code, { pname: 'Ann' });
  assert.ok(back.ok, back.why);
  assert.equal(A2.host.pid, 'p1', 'the same seat after a restart');
  assert.equal(A2.money(), moneyA);
  assert.equal(A2.mirror.parcels.map(p => p.owner).join(), owner);
  assert.equal(A2.mirror.day, dayA);
  assert.equal(A2.host.room().players.length, 2, 'Bo\'s seat is kept');
  A2.host.leave();
});

test('a server restart closes with 1012 and pages come back by themselves', async () => {
  const A = page(url, 'Ann'); pages.push(A);
  assert.ok((await A.host.newGame({ seed: 7, pname: 'Ann' })).ok);
  const code = A.host.room().code, port = srv.port;
  let restart = 0; A.host.on('restart', () => restart++);
  const snaps = A.snaps;
  await srv.stop();
  await until(() => restart === 1, 4000, 'the 1012 close');
  srv = await startServer({ port, saves: dir, build: 'test', quiet: true, redeem: null, tuning: { dayMs: 60 } });
  await until(() => A.snaps > snaps, 15000, 'back in after the restart');
  assert.equal(A.host.room().code, code); assert.equal(A.host.pid, 'p1');
  A.host.leave();
});

test('frames are checked and rate-limited', async () => {
  const ws = new WebSocket(url);
  const got = [];
  ws.on('message', (d, isBin) => { if (!isBin) got.push(JSON.parse(d.toString())); });
  await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL - 1 }));
  await until(() => got.find(m => m.t === 'err' && m.code === 'version'), 3000, 'an old page is told to reload');
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL }));
  await until(() => got.find(m => m.t === 'welcome'), 3000, 'welcome');
  ws.send(JSON.stringify({ t: 'create', seed: 9, pname: 'Rate' }));
  await until(() => got.find(m => m.t === 'room'), 8000, 'a room');
  const bad0 = srv.hub.status().bad;
  ws.send('not json'); ws.send(JSON.stringify({ t: 'cmd', cmd: 'x', ref: 1 })); ws.send(JSON.stringify({ t: 'nope' }));
  for (let k = 0; k < 80; k++) ws.send(JSON.stringify({ t: 'cmd', cmd: { type: 'tax', town: 0, kind: 'r', value: 5 }, ref: 100 + k }));
  await until(() => got.filter(m => m.t === 'res').length >= 80, 6000, 'every request answered');
  const res = got.filter(m => m.t === 'res');
  const limited = res.filter(m => /Too many/.test(m.r.why || '')).length;
  assert.ok(limited >= 40, `${limited} of 80 refused as too fast`);
  assert.ok(srv.hub.status().limited >= 40);
  assert.equal(srv.hub.status().bad - bad0, 3, 'three bad frames dropped');
  ws.close();
});
