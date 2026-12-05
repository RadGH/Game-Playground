// Planet Kit — multiplayer (M5): the codec, delta rows, drawing others between snapshots (also across the planet → moon
// boundary and through a teleport), interest tiers by distance and height, the hub's checks, and a real local server
// with two real clients.
//   node --test planetkit/tests/net.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makeSystem } from '../js/sim/system.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { quantise, dequantise, diffRecord, applyRow, createInterp, tierFor, TIER, worldFingerprint, parseFrame, PROTOCOL, worldOf } from '../js/netcodec.js';
import { createHub } from '../server/hub.mjs';
import { startServer } from '../server/server.mjs';
import { createNet } from '../js/net.js';

const sys = makeSystem(BODIES);
const R = sys.planet.R, RM = sys.moon.R;
const FP = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, makePlanetPass }).fp;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ship = (p, v = [0, 0, 0], extra = {}) => ({ mode: 'ship', body: 'planet', p, v, q: [0, 0, 0, 1], throttle: 0, lift: 0, landed: false, ...extra });
const walker = (p, extra = {}) => ({ mode: 'walk', body: 'planet', p, heading: 0.5, speed: 1.6, ...extra });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 3000) { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await wait(20); } throw new Error('timed out'); }

test('codec: a state survives quantising (cm, cm/s, pose, heading, flags)', () => {
  const s = ship([R + 123.456789, -4567.891, 98765.4321], [1234.567, -0.004, 7.891], { q: [0.1, 0.2, 0.3, Math.sqrt(1 - 0.14)], throttle: 0.73, lift: -1, landed: true, afloat: true });
  const d = dequantise(quantise(s));
  for (let k = 0; k < 3; k++) { near(d.p[k], s.p[k], 0.005, 'p'); near(d.v[k], s.v[k], 0.005, 'v'); }
  for (let k = 0; k < 4; k++) near(d.q[k], s.q[k], 1e-4, 'q');
  assert.equal(d.body, 'planet'); assert.equal(d.mode, 'ship'); near(d.throttle, 0.73, 0.005, 'throttle');
  assert.equal(d.lift, -1); assert.ok(d.landed && d.afloat && d.engine);
  const w = dequantise(quantise(walker([1, 2, RM], { body: 'moon', heading: 7, speed: 5.2, run: true, swim: true })));
  assert.equal(w.body, 'moon'); assert.equal(w.mode, 'walk'); assert.ok(w.run && w.swim && !w.wade && !w.air);
  near(w.heading, 7 - 2 * Math.PI, 0.001, 'heading wraps to −π…π'); near(w.speed, 5.2, 0.005, 'speed');
});

test('delta rows: nothing changed → nothing sent; moves send small differences; a body change sends it whole', () => {
  const a = quantise(ship([R + 100, 0, 0], [10, 0, 0]));
  assert.equal(diffRecord(a, quantise(ship([R + 100, 0, 0], [10, 0, 0]))), null);
  const b = quantise(ship([R + 100.5, 0, 0], [10, 0, 0]));
  const row = diffRecord(a, b);
  assert.deepEqual(row, { p: [50, 0, 0] });
  assert.deepEqual(applyRow(a, row), b);
  const m = quantise({ ...ship([1000, 0, RM + 5000], [0, 0, 0]), body: 'moon' });
  const whole = diffRecord(b, m);
  assert.equal(whole.k, 1); assert.deepEqual(applyRow(b, whole), m);
  // a long random flight: the receiver always ends where the sender is, to the centimetre
  let sent = null, got = null, cur = ship([R + 50, 10, 10], [0, 0, 0]);
  for (let i = 0; i < 500; i++) {
    cur = { ...cur, p: cur.p.map((x, k) => x + Math.sin(i * (k + 1)) * 30), v: cur.v.map((x, k) => x + Math.cos(i + k) * 2), throttle: (i % 10) / 10, body: i > 400 ? 'moon' : 'planet' };
    if (i > 400) cur.p = cur.p.map(x => (Math.abs(x) > RM * 3 ? x / 3 : x));
    const Q = quantise(cur), r = diffRecord(sent, Q);
    if (r) { got = applyRow(got, JSON.parse(JSON.stringify(r))); sent = Q; }
    assert.deepEqual(got, Q);
  }
});

test('drawing others: halfway between snapshots, the far side of a body change, no blend through a teleport, a capped carry-on', () => {
  const I = createInterp({ moonState: t => sys.moonState(t), maxExtrap: 0.25 });
  I.push(10, dequantise(quantise(ship([R + 1000, 0, 0], [100, 0, 0]))));
  I.push(10.1, dequantise(quantise(ship([R + 1010, 0, 0], [100, 0, 0]))));
  near(I.sample(10.05).p[0], R + 1005, 0.02, 'halfway');
  near(I.sample(10.2).p[0], R + 1020, 0.02, 'carried on along its velocity');
  near(I.sample(20).p[0], R + 1035, 0.02, 'capped at 0.25 s');
  // a teleport: 500 km in 0.1 s → the newer state, never a point in between
  I.push(10.2, dequantise(quantise(ship([R + 1000, 500000, 0], [0, 0, 0]))));
  const s = I.sample(10.15);
  near(s.p[1], 500000, 0.01, 'teleport: no midpoint');

  // planet → moon at the sphere of influence: the drawn world position is smooth through the change
  const J = createInterp({ moonState: t => sys.moonState(t) });
  const t0 = 1000, mA = sys.moonState(t0), u = [0.6, 0.8, 0];
  const soi = sys.moon.soi, vRel = [-200, 0, 0];
  const worldAt = t => { const m = sys.moonState(t); return [0, 1, 2].map(k => m.pos[k] + u[k] * (soi + 10) + vRel[k] * (t - t0)); };   // riding along with the moon, drifting 200 m/s
  const snaps = [];
  for (let i = 0; i <= 10; i++) {
    const t = t0 + i * 0.05, w = worldAt(t), m = sys.moonState(t);
    const onMoon = i >= 5;
    const st = onMoon ? { mode: 'ship', body: 'moon', p: [0, 1, 2].map(k => w[k] - m.pos[k]), v: [0, 1, 2].map(k => m.vel[k] + vRel[k] - m.vel[k]), q: [0, 0, 0, 1] }
      : { mode: 'ship', body: 'planet', p: w, v: [0, 1, 2].map(k => m.vel[k] + vRel[k]), q: [0, 0, 0, 1] };
    snaps.push(st); J.push(t, dequantise(quantise(st)));
  }
  void mA; void snaps;
  let prev = null;
  for (let t = t0; t <= t0 + 0.5; t += 0.01) {
    const s2 = J.sample(t), w = worldAt(t);
    assert.ok(dist(s2.world, w) < 0.5, `world position at ${(t - t0).toFixed(2)} s is ${dist(s2.world, w).toFixed(3)} m off`);
    if (prev) assert.ok(dist(s2.world, prev) < 20, 'no jump between frames');   // ~1.1 km/s × 10 ms ≈ 11 m
    prev = s2.world;
  }
  assert.equal(J.sample(t0 + 0.3).body, 'moon');
});

test('interest tiers: by distance AND height, across the planet and the moon', () => {
  const t = 0, at = (alt, ang = 0) => [(R + alt) * Math.cos(ang), 0, (R + alt) * Math.sin(ang)];
  const g = (alt, metres) => ({ body: 'planet', mode: 'walk', p: at(alt, metres / (R + alt)) });
  assert.equal(tierFor(g(0, 0), g(0, 800), sys, t), TIER.near, 'ground, 800 m');
  assert.equal(tierFor(g(0, 0), g(0, 10000), sys, t), TIER.mid, 'ground, 10 km');
  assert.equal(tierFor(g(0, 0), g(0, 200000), sys, t), TIER.far, 'ground, 200 km');
  assert.equal(tierFor(g(0, 0), g(0, 1500000), sys, t), TIER.blip, 'ground, 1,500 km: a map dot');
  assert.equal(tierFor(g(50000, 0), g(50000, 6000), sys, t), TIER.near, 'two ships at 50 km, 6 km apart');
  assert.equal(tierFor(g(50000, 0), g(50000, 100000), sys, t), TIER.mid, 'two ships at 50 km, 100 km apart');
  assert.equal(tierFor(g(0, 0), g(0, 100000), sys, t), TIER.far, 'the same 100 km on the ground is further');
  assert.equal(tierFor(g(100000, 0), g(100000, 2500000), sys, t), TIER.far, 'two ships in orbit see each other anywhere');
  // the moon: distance measured with the moon where the clock puts it
  const m = sys.moonState(500).pos, mu = m.map(v => v / Math.hypot(...m));
  const onMoon = { body: 'moon', mode: 'walk', p: mu.map(v => -v * RM) };           // the side facing the planet
  const besideIt = { body: 'moon', mode: 'walk', p: mu.map(v => -v * RM + 300) };
  assert.equal(tierFor(onMoon, besideIt, sys, 500), TIER.near);
  assert.equal(tierFor(onMoon, g(0, 0), sys, 500), TIER.blip, 'a walker on Ossel and one on Tellmor: dots');
  const orbitOverMoon = { body: 'planet', mode: 'ship', p: [0, 1, 2].map(k => m[k] - mu[k] * (RM + 80000)) };
  assert.equal(tierFor(orbitOverMoon, { body: 'moon', mode: 'ship', p: mu.map(v => -v * (RM + 80000)) }, sys, 500), TIER.near, 'a planet-frame ship and a moon-frame ship at the same spot');
  assert.notEqual(tierFor(orbitOverMoon, { body: 'moon', mode: 'ship', p: mu.map(v => -v * (RM + 80000)) }, sys, 500 + 3600), TIER.near, 'an hour later the moon has moved on');
});

test('the message checker drops unknown types, unknown fields and bad numbers', () => {
  assert.ok(parseFrame('{"t":"st","p":[1,2,3]}').msg);
  assert.equal(parseFrame('{"t":"nope"}').bad, 'type');
  assert.equal(parseFrame('{"t":"st","zz":1}').bad, 'field:zz');
  assert.equal(parseFrame('{"t":"st","p":[1,"x",3]}').bad, 'array:p');
  assert.equal(parseFrame('{"t":"st","p":[1,2,3,4]}').bad, 'array:p');
  assert.equal(parseFrame('nope').bad, 'json');
});

// ---------------------------------------------------------------- the hub on a fake clock
function fakeHub() {
  let clock = 1e6;
  const hub = createHub({ sys, fingerprint: FP, now: () => clock, rand: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() });
  const client = () => {
    const got = [];
    const h = hub.accept({ send: s => got.push(JSON.parse(s)) });
    const say = m => h.message(JSON.stringify(m));
    return { h, got, say, last: t => [...got].reverse().find(m => m.t === t), all: t => got.filter(m => m.t === t) };
  };
  return { hub, client, tick: (n = 1) => { for (let i = 0; i < n; i++) { clock += 50; hub.step(); } }, get clock() { return clock; } };
}
const hello = c => c.say({ t: 'hello', v: PROTOCOL, name: 'Bo', fp: FP });

test('hub: fingerprint mismatch and the wrong version are refused with plain words', () => {
  const H = fakeHub(), c = H.client();
  c.say({ t: 'hello', v: PROTOCOL, name: 'X', fp: 'pk1-0000000000000000' });
  assert.equal(c.last('err').code, 'fingerprint'); assert.match(c.last('err').text, /world doesn't match/);
  assert.ok(c.h.closeAfter);
  c.say({ t: 'create' });
  assert.equal(c.last('err').code, 'hello', 'nothing works before a good hello');
  const d = H.client(); d.say({ t: 'hello', v: 99, fp: FP }); assert.equal(d.last('err').code, 'version');
});

test('hub: rooms by code, the room clock (no speed-up), warp refused, speed sanity, a reset allows one jump', () => {
  const H = fakeHub(), a = H.client(), b = H.client();
  hello(a); hello(b);
  a.say({ t: 'create', st: 5000 });
  const room = a.last('room');
  assert.match(room.code, /^[A-HJ-NP-Z]{4}$/); assert.equal(room.st, 5000);
  b.say({ t: 'join', code: room.code.toLowerCase() });
  assert.equal(b.last('room').players.length, 2);
  assert.equal(a.last('join').p.id, b.last('room').id);
  H.tick(20);
  near(H.hub.roomTime(H.hub.rooms.get(room.code)), 5001, 1e-9, 'one second of steps = one second of room time');
  b.say({ t: 'join', code: 'ZZZZ' }); assert.equal(b.last('err').code, 'no-room');

  const send = (c, st) => c.say({ t: 'st', ...diffRecord(null, quantise(st)) });
  send(a, ship([R + 100, 0, 0], [0, 0, 0], { warp: 4 }));
  a.say({ t: 'st', ...diffRecord(null, quantise(ship([R + 100, 0, 0]))), w: 4 });
  assert.equal(a.last('err').code, 'warp');
  send(a, ship([R + 100, 0, 0]));
  send(b, walker([R, 0, 300]));
  H.tick(1);
  assert.ok(b.last('s').e.some(r => r.i === room.id), 'b hears about a');
  // a jump of 50 km in 1 s at rest → refused, and the server says where it last accepted you
  H.tick(20);
  a.say({ t: 'st', k: 1, ...quantise(ship([R + 100, 50000, 0])) });
  assert.equal(a.last('err').code, 'refused'); assert.ok(a.last('err').last);
  a.say({ t: 'st', k: 1, ...quantise(ship([R + 100, 0, 0], [0, 0, 300000])) });
  assert.match(a.last('err').text, /Faster/);
  a.say({ t: 'st', k: 1, ...quantise(ship([R - 90000, 0, 0])) });
  assert.match(a.last('err').text, /outside/);
  // after a reset event the jump is fine (once); others hear the event
  a.say({ t: 'ev', e: 'reset' });
  assert.equal(b.last('ev').e, 'reset');
  const before = a.all('err').length;
  a.say({ t: 'st', k: 1, ...quantise(ship([R + 100, 50000, 0])) });
  assert.equal(a.all('err').length, before, 'jump accepted after a reset');
  a.say({ t: 'st', k: 1, ...quantise(ship([R + 100, 0, 0])) });
  assert.equal(a.last('err').code, 'refused', 'the free jump is used up');
  a.say({ t: 'ev', e: 'reset' }); assert.equal(a.last('err').code, 'reset', 'resets are rate-limited');
  // leaving
  b.say({ t: 'leave' }); assert.equal(a.last('leave').id, b.last('room').id);
});

test('hub: far players are heard about less often, dots only every 15 s, and a still player costs nothing', () => {
  const H = fakeHub(), [a, b, c, d] = [H.client(), H.client(), H.client(), H.client()];
  for (const x of [a, b, c, d]) hello(x);
  a.say({ t: 'create' }); const code = a.last('room').code;
  for (const x of [b, c, d]) x.say({ t: 'join', code });
  const ids = [a, b, c, d].map(x => x.last('room').id);
  const at = m => [R * Math.cos(m / R), 0, R * Math.sin(m / R)];
  const moving = [walker(at(0)), walker(at(500)), walker(at(10000)), walker(at(1500000))];   // a: near b, mid c, d a dot
  let k = 0;
  const sent = [null, null, null, null];
  const move = () => { k++; [a, b, c, d].forEach((x, i) => { const st = { ...moving[i], p: at([0, 500, 10000, 1500000][i] + k * 0.1) }; const Q = quantise(st), r = diffRecord(sent[i], Q); if (r) { x.say({ t: 'st', ...r }); sent[i] = Q; } }); };
  for (let i = 0; i < 40; i++) { move(); H.tick(1); }
  a.got.length = 0;
  for (let i = 0; i < 400; i++) { move(); H.tick(1); }   // 20 s
  const rowsFor = id => a.all('s').flatMap(s => s.e).filter(r => r.i === id).length;
  near(rowsFor(ids[1]), 400, 2, 'near: 20 a second');
  near(rowsFor(ids[2]), 100, 2, 'mid: 5 a second');
  assert.equal(rowsFor(ids[3]), 0, 'a dot is not in the snapshots');
  const dots = a.all('bl').flatMap(s => s.e).filter(r => r.i === ids[3]).length;
  assert.ok(dots >= 1 && dots <= 2, `dots in 20 s: ${dots}`);
  // the dot player is seen by nobody closely: told to send slowly
  assert.equal(d.last('rate').hz, 2);
  // still: nothing more is sent about b
  a.got.length = 0;
  for (let i = 0; i < 40; i++) H.tick(1);
  assert.equal(a.all('s').flatMap(s => s.e).filter(r => r.i === ids[1]).length, 0);
  const st = H.hub.status();
  assert.equal(st.rooms, 1); assert.equal(st.players, 4);
});

// ---------------------------------------------------------------- a real server, real sockets
test('real server: create, join by code, two clients see each other, warp and a wrong world refused, bandwidth counted', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const moonState = t => sys.moonState(t);
  const A = createNet({ url, name: 'Ana', colour: '#3f8fe0', fingerprint: FP, moonState });
  const B = createNet({ url, name: 'Bram', fingerprint: FP, moonState });
  try {
    const room = await A.create({ st: 1234 });
    assert.match(room.code, /^[A-Z]{4}$/);
    assert.equal(A.inviteLink(), `http://localhost:8401/planetkit/?room=${room.code}`);
    near(A.serverTime(), 1234, 0.5, 'the room clock starts at the host time');
    const joined = new Promise(r => A.on('join', r));
    const rb = await B.join(room.code);
    assert.equal(rb.players.length, 2);
    assert.equal((await joined).name, 'Bram');
    assert.ok(A.noWarp && B.noWarp);
    // A flies along x at 100 m/s, B stands 200 m away
    const t0 = Date.now();
    const pA = () => [R + 500 + (Date.now() - t0) / 10, 0, 0];
    const pump = setInterval(() => { A.send(ship(pA(), [100, 0, 0])); B.send(walker([R, 0, 200], { speed: 0 })); }, 16);
    const seen = await until(() => B.others().find(o => o.name === 'Ana'));
    await wait(600);
    const o = B.others().find(x => x.name === 'Ana');
    // drawn ~120 ms in the past (+ the trip): within ~40 m of where A is now at 100 m/s
    assert.ok(o.state.p[0] < pA()[0] && o.state.p[0] > pA()[0] - 40, `drawn at ${o.state.p[0] - R} vs now ${pA()[0] - R}`);
    assert.equal(o.tier, TIER.near); assert.equal(o.colour, '#3f8fe0'); assert.ok(seen);
    assert.ok(A.others().find(x => x.name === 'Bram'));
    // warp: the client refuses itself; a raw state with warp 25 is refused by the server
    const errs = [];
    A.on('error', e => errs.push(e.code));
    assert.equal(A.send({ ...ship(pA()), warp: 25 }), false);
    A._raw({ t: 'st', p: [0, 0, 0], w: 25 });
    await until(() => errs.filter(c => c === 'warp').length >= 2);
    // events reach the other side
    const ev = new Promise(r => B.on('event', r));
    A.event('landed', { soft: true });
    assert.equal((await ev).e, 'landed');
    // bandwidth: the server reports bytes per second to each page, and in /status
    await until(() => A.stats.server && A.stats.server.in > 0, 4000);
    assert.ok(A.stats.bytesOut > 0 && B.stats.bytesIn > 0);
    const status = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json();
    assert.equal(status.fingerprint, FP);
    assert.ok(status.list[0].players.every(p => p.inBps > 0 && p.wireOutBps > 0));
    clearInterval(pump);
    // leaving
    const left = new Promise(r => A.on('leave', r));
    B.leave();
    assert.equal((await left).name, 'Bram');
    // a page with a different world is refused
    const C = createNet({ url, name: 'Odd', fingerprint: 'pk1-deadbeefdeadbeef', moonState });
    await assert.rejects(C.create(), e => e.code === 'fingerprint');
    C.close();
  } finally { A.close(); B.close(); await srv.close(); }
});

test('reconnect: the server drops a socket mid-room → the page comes back by itself, same id, seen again', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const moonState = t => sys.moonState(t);
  const A = createNet({ url, name: 'Ana', fingerprint: FP, moonState });
  const B = createNet({ url, name: 'Bram', fingerprint: FP, moonState });
  let pump = null;
  try {
    const room = await A.create({ st: 50 });
    const rb = await B.join(room.code);
    const idA = room.id;
    let x = 0;
    pump = setInterval(() => { x += 1; A.send(ship([R + 500 + x, 0, 0], [60, 0, 0])); B.send(walker([R, 0, 200], { speed: 0 })); }, 16);
    await until(() => B.others().find(o => o.id === idA) && A.others().find(o => o.id === rb.id));
    const log = [];
    A.on('reconnecting', e => log.push(['reconnecting', e]));
    const back = new Promise(r => A.on('reconnected', r));
    const away = new Promise(r => B.on('away', r));
    const closed = new Promise(r => A.on('close', r));
    // kill A's socket on the server side (the first one it accepted), as a dropped Wi-Fi would
    [...srv.wss.clients][0].terminate();
    assert.equal((await away).id, idA, 'B hears A went away (its seat is kept)');
    const r = await Promise.race([back, closed.then(() => { throw new Error('gave up instead of reconnecting'); }), wait(8000).then(() => { throw new Error('no reconnect in 8 s'); })]);
    assert.equal(r.id, idA, 'same seat, same id'); assert.equal(r.code, room.code);
    assert.equal(log[0][0], 'reconnecting'); assert.equal(log[0][1].attempt, 1); assert.equal(log[0][1].inMs, 1000);
    assert.ok(A.room && A.open && !A.reconnecting);
    // both see each other again: A's latest state was sent again, A was sent B whole
    await until(() => { const o = B.players.get(idA); return o && !o.away && o.latest && Math.abs(o.latest.p[0] - (R + 500 + x)) < 200; }, 3000);
    await until(() => A.others().find(o => o.id === rb.id), 3000);
    assert.equal(srv.hub.status().list[0].players.length, 2, 'still two in the room (no second seat)');
    // a server restart (close code 1012) also starts the retries (on whichever page that socket was)
    const again = new Promise(res => A.on('reconnecting', res));
    for (const w of srv.wss.clients) { w.close(1012, 'restart'); break; }
    await Promise.race([again, until(() => B.reconnecting, 3000)]);
  } finally { clearInterval(pump); A.close(); B.close(); await srv.close(); }
});

test('a refused jump heals by itself: the page resends whole, then sends a reset, and the server takes the new place', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
  const A = createNet({ url: `ws://127.0.0.1:${srv.port}/ws`, name: 'Ana', fingerprint: FP, moonState: t => sys.moonState(t) });
  let pump = null;
  try {
    await A.create({ st: 10 });
    let st = ship([R + 100000, 0, 0], [0, 0, 2246]);
    pump = setInterval(() => A.send(st), 16);
    await until(() => srv.hub.status().list[0]?.players[0]?.body === 'planet', 3000);
    // jump 50 km sideways with no reset first, then stand still (a landed ship sends nothing new on its own)
    st = ship([R + 2, 50000, 0], [0, 0, 0], { landed: true });
    const errs = []; A.on('error', e => errs.push(e.code));
    await until(() => errs.includes('refused'), 3000);
    const P = () => srv.hub.rooms.values().next().value.players.get(1);
    await until(() => P().accepted && Math.abs(P().accepted.st.p[1] - 50000) < 1, 6000);
    assert.ok(P().strikes >= 1);
  } finally { clearInterval(pump); A.close(); await srv.close(); }
});

test('the fingerprint: same world → same text; any seed change, a moved river / town or a missing pass → different (refused)', () => {
  const gen = makePlanetGen(BODIES.planet), pass = makePlanetPass(gen);
  const a = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, pass });            // the page's way: its own pass
  assert.equal(a.fp, FP, 'a precomputed pass gives the same fingerprint as the server building its own');
  assert.equal(a.heights.length, 16); assert.ok(a.heights.some(h => h !== 0));
  assert.match(a.pass, /^r[0-9]+,/); assert.ok(pass.rivers.length > 10 && pass.towns.length > 10);
  assert.equal(worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, makePlanetPass }).fp, FP, 'cached: same again');
  const b = worldFingerprint({ ...BODIES, moon: { ...BODIES.moon, seed: BODIES.moon.seed + 1 } }, { makePlanetGen, makeMoonGen, pass });
  assert.notEqual(b.fp, FP);
  // the planet pass changed (a town moved ~1 km, a river widened, a lake raised, a road dropped) → a different world
  const moved = { ...pass, towns: pass.towns.map((t, i) => (i === 3 ? { ...t, dir: [t.dir[0] + 2e-3, t.dir[1], t.dir[2]] } : t)) };
  const wider = { ...pass, rivers: pass.rivers.map((r, i) => (i === 0 ? { ...r, width: [r.width[0] + 5, ...r.width.slice(1)] } : r)) };
  const lake = { ...pass, lakes: pass.lakes.map((l, i) => (i === 0 ? { ...l, level: l.level + 1 } : l)) };
  const road = { ...pass, roads: pass.roads.slice(1) };
  for (const [what, p] of [['town', moved], ['river', wider], ['lake', lake], ['road', road]]) {
    const fp = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, pass: p }).fp;
    assert.notEqual(fp, FP, what);
    const H = fakeHub(), c = H.client(); c.say({ t: 'hello', v: PROTOCOL, name: 'X', fp });
    assert.equal(c.last('err')?.code, 'fingerprint', `a page with a different ${what} is refused`);
  }
  assert.notEqual(worldFingerprint(BODIES, { makePlanetGen, makeMoonGen }).fp, FP, 'no pass at all → refused');
  void worldOf;
});

test('hub: a walker on Ossel rides along with it (not "too fast"), and a ship crossing into the moon\'s sphere is accepted', () => {
  const H = fakeHub(), a = H.client(); hello(a);
  a.say({ t: 'create', st: 100 });
  let sent = null;
  const send = st => { const Q = quantise(st), r = diffRecord(sent, Q); if (r) { a.say({ t: 'st', ...r }); sent = Q; } };
  for (let i = 0; i < 200; i++) { send({ mode: 'walk', body: 'moon', p: [RM + 2, i * 0.08, 0], heading: 0, speed: 1.6 }); H.tick(1); }
  assert.equal(a.all('err').length, 0);
  // a ship at the sphere's edge, 1 km/s inwards, switching frames as the sim does
  const room = H.hub.rooms.values().next().value, soi = sys.moon.soi;
  for (let i = 0; i < 40; i++) {
    const t = H.hub.roomTime(room), m = sys.moonState(t), rel = [soi + 500 - i * 50, 0, 0], v = [-1000, 0, 0];
    const st = rel[0] < soi ? { mode: 'ship', body: 'moon', p: rel, v, q: [0, 0, 0, 1] } : { mode: 'ship', body: 'planet', p: rel.map((x, k) => x + m.pos[k]), v: v.map((x, k) => x + m.vel[k]), q: [0, 0, 0, 1] };
    if (i === 0) a.say({ t: 'ev', e: 'reset' });
    send(st); H.tick(1);
  }
  assert.deepEqual(a.all('err').map(e => e.text), []);
});
