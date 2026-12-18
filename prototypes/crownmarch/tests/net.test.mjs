// Crownmarch R4 — the room server end to end in node: real sockets, the real sim. The protocol's checks (an old page is told
// to reload; bad frames dropped), a game made and joined by its code, the unit stream decoded the way the page decodes it
// (your people always, others only near your view, the corner map's dots), events routed (your numbers only to you),
// commands for your own town only unless a friend shares theirs, seat tokens and rejoin (the same browser, or the same
// account on another device), the session list and the public list, the host's tools (pause, save now, kick, end, bots),
// the caretaker for a player away, autosave and a server restart that carries every world on, and the graceful restart
// (Linux only: Windows has no SIGTERM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { startServer } from '../server/main.mjs';
import { PROTOCOL, validate, cleanCode, cleanName } from '../js/net/protocol.js';
import { createReader, createViewer, encodeShots, decodeShots } from '../js/net/snap.js';
import { diff, patch } from '../js/net/diff.js';
import { FLAG } from '../js/sim/sim.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 8000, what = 'a condition') { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await wait(25); } throw new Error('timed out waiting for ' + what); }

/** A page's line to the server: the messages it got, the unit stream decoded like the page does it. */
function client(port, { token = null, ticket = null, grid = null } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const C = { ws, msgs: [], last: {}, bins: 0, bytes: 0, reader: grid ? createReader(grid) : null, frame: null, blips: null, born: new Map(), evs: [], refN: 0, waits: new Map(), closed: null };
  ws.on('message', (d, isBin) => {
    C.bytes += d.length;
    if (isBin) { C.bins++; if (C.reader) { const f = C.reader.read(new Uint8Array(d)); if (f?.kind === 'units') C.frame = f; else if (f?.kind === 'blips') C.blips = f.list; } return; }
    const m = JSON.parse(d.toString());
    C.msgs.push(m); C.last[m.t] = m;
    if (m.t === 'ev') { for (const [id, kind, seat, index] of m.born) C.born.set(id, { id, kind, seat, index }); C.evs.push(...m.ev); }
    if (m.t === 'full') C.evs.push(...m.ev);
    if (m.t === 'res') { const w = C.waits.get(m.ref); if (w) { C.waits.delete(m.ref); w(m.res); } }
  });
  ws.on('close', (code, why) => { C.closed = { code, why: String(why) }; });
  C.send = m => ws.send(JSON.stringify(m));
  C.ask = m => new Promise(r => { const ref = ++C.refN; C.waits.set(ref, r); C.send({ ...m, ref }); });
  C.open = () => new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
  C.hello = async () => { await C.open(); C.send({ t: 'hello', v: PROTOCOL, ...(token ? { token } : {}), ...(ticket ? { ticket } : {}) }); return (await until(() => C.last.welcome, 4000, 'welcome')); };
  C.got = (t, f = () => true) => C.msgs.find(m => m.t === t && f(m));
  C.close = () => ws.close();
  return C;
}
/** Fake games.radgh.com tickets: 'acct-<id>' is the account <id>. */
const redeem = async t => (/^acct-/.test(t) ? { id: t.slice(5), username: 'u' + t.slice(5) } : null);

let srv, dir;
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'crownmarch-net-'));
  srv = await startServer({ port: 0, saves: dir, build: 'test', quiet: true, redeem });
});
test.after(async () => { await srv?.stop(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* windows */ } });

test('protocol: names, codes, message checks', () => {
  assert.equal(cleanCode('ab-cd'), 'ABCD'); assert.equal(cleanCode('abc'), null); assert.equal(cleanCode('ABIO'), null);
  assert.equal(cleanName('  Ann <b>  ’s  '), 'Ann b ’s'); assert.equal(cleanName("Bryn's March", 24), "Bryn's March");
  assert.equal(validate({ t: 'order', ids: [1, 2], x: 1, z: 2 }), null);
  assert.equal(validate({ t: 'order', ids: [1], x: 'a', z: 2 }), 'field:x');
  assert.equal(validate({ t: 'order', ids: [1], x: 1, z: 2, evil: 1 }), 'extra:evil');
  assert.equal(validate({ t: 'cmd', msg: { t: 'build' } }), null);
  assert.equal(validate({ t: 'cmd', msg: { t: 'test' } }), 'msg', 'only the empire\'s own orders');
  assert.equal(validate({ t: 'coop', msg: { t: 'hire', hero: 1 } }), null);
  assert.equal(validate({ t: 'nope' }), 'type');
  // the town numbers travel as what changed
  const a = { gold: 1, hero: { life: 10, xp: 5 }, foes: null }, b = { gold: 1, hero: { life: 9, xp: 5 }, foes: { s: 2 } };
  const d = diff(a, b);
  assert.deepEqual(d, { hero: { $d: { life: 9 } }, foes: { s: 2 } });
  assert.deepEqual(patch(a, d), b);
  assert.equal(diff(b, b), null);
});

test('an old page is told to reload; bad frames are dropped and counted', async () => {
  const c = client(srv.port);
  await c.open();
  c.send({ t: 'hello', v: PROTOCOL - 1 });
  await until(() => c.last.err, 3000, 'the version error');
  assert.equal(c.last.err.code, 'version');
  assert.match(c.last.err.msg, /reload/i);
  const bad0 = srv.hub.status().bad;
  c.ws.send('{not json'); c.send({ t: 'order', ids: 'x' });
  await wait(100);
  assert.equal(srv.hub.status().bad, bad0 + 2);
  c.close();
});

test('two players in one world: seats, the stream, routing, commands, sharing, rejoin, the lists', async () => {
  const A = client(srv.port);
  const wa = await A.hello();
  A.send({ t: 'create', name: 'Test March', pname: 'Ann', public: true, role: 'both' });
  const room = await until(() => A.last.room, 8000, 'the room');
  assert.equal(room.you, 0); assert.equal(room.host, 0); assert.equal(room.seats.length, 1);
  assert.ok(A.got('full'), 'the world as it stands');
  const R = srv.hub.rooms.get(room.code), S = R.S;
  A.reader = createReader(S.grid);
  A.send({ t: 'view', x: S.march.places.crossing.at[0], z: S.march.places.crossing.at[1], r: 80 });
  // the second player joins by the code, as a hero only
  const B = client(srv.port); B.reader = createReader(S.grid);
  await B.hello();
  B.send({ t: 'join', code: room.code.toLowerCase(), pname: 'Bryn', role: 'hero' });
  await until(() => B.last.room?.you === 1, 8000, 'Bryn\'s seat');
  B.send({ t: 'view', x: 0, z: 0, r: 60 });              // looking far from the Crossing
  await until(() => A.last.room?.seats.length === 2, 4000, 'Ann hears of Bryn');
  assert.equal(S.seats.length, 2); assert.ok(S.works.emp(0) && S.heroes.of(0)); assert.ok(!S.works.emp(1) && S.heroes.of(1));
  await until(() => A.frame && B.frame && A.blips && B.blips, 8000, 'unit frames and the corner map');
  await wait(600);
  // Ann sees her wagon and hero and Bryn's hero (all at the Crossing); Bryn, looking away, gets his own hero only + dots
  const kinds = C => [...C.born.values()].map(u => `${u.kind}@${u.seat}`).sort();
  assert.ok(kinds(A).includes('wagon@0') && kinds(A).includes('warrior@0') && kinds(A).includes('warrior@1'), kinds(A).join());
  assert.ok(kinds(B).includes('warrior@1'));
  assert.ok(!kinds(B).includes('wagon@0'), 'not sent what is far from your view');
  assert.ok(B.blips.length > 0, 'but it is on the corner map');
  // positions decoded within 2.5 cm of the sim's
  const hb = S.heroes.of(1), at = B.born.get(hb.id).index * 10;
  assert.ok(Math.abs(B.frame.buf[at] - hb.x) < 0.6 && Math.abs(B.frame.buf[at + 1] - hb.z) < 0.6, 'Bryn\'s hero where the sim has him');
  // routed: the town numbers go to their seat only
  assert.ok(A.evs.some(e => e.t === 'emp' && e.seat === 0) && !A.evs.some(e => e.t === 'emp' && e.seat === 1));
  assert.ok(B.evs.some(e => e.t === 'emp' && e.seat === 1 && (e.e || e.d)?.heroOnly));
  // commands: your own town; a friend's only once shared
  const wagon = S.units.find(u => u.kind === 'wagon' && u.seat === 0);
  let r = await B.ask({ t: 'cmd', seat: 0, msg: { t: 'unpack' } });
  assert.equal(r.ok, false); assert.match(r.reason, /not shared/);
  const o0 = await B.ask({ t: 'order', ids: [wagon.id], x: wagon.x + 10, z: wagon.z });
  assert.equal(o0, null, 'nobody\'s orders but your own');
  assert.equal((await A.ask({ t: 'coop', msg: { t: 'share', to: 1, on: true } })).ok, true);
  r = await B.ask({ t: 'order', ids: [wagon.id], x: wagon.x + 12, z: wagon.z + 4 });
  assert.ok(r?.ids?.includes(wagon.id), 'a shared wagon takes Bryn\'s order');
  // hire Bryn: needs Ann's town hall
  r = await A.ask({ t: 'coop', msg: { t: 'hire', hero: 1 } });
  assert.match(r.reason, /town hall/);
  // chat and a mark reach everyone
  A.send({ t: 'chat', text: 'Hello <there>' }); A.send({ t: 'mark', x: 10, z: 20 });
  await until(() => B.got('chat') && B.got('mark'), 3000, 'chat and the mark');
  assert.equal(B.got('chat').text, 'Hello there'); assert.equal(B.got('chat').name, 'Ann');
  // Bryn closes his tab and comes back with the same token: the same seat, the same hero
  const tokenB = B.last.welcome.token;
  B.close();
  await until(() => A.last.room?.seats[1] && !A.last.room.seats[1].online, 4000, 'Bryn shown away');
  const B2 = client(srv.port, { token: tokenB }); B2.reader = createReader(S.grid);
  await B2.hello();
  B2.send({ t: 'join', code: room.code, pname: 'Bryn', role: 'empire' });
  await until(() => B2.last.room, 6000, 'Bryn back');
  assert.equal(B2.last.room.you, 1, 'the same seat'); assert.equal(S.seats.length, 2, 'no new seat');
  // the session list: Bryn's games (by token)
  B2.send({ t: 'mine' });
  const mine = await until(() => B2.last.mine, 3000, 'your games');
  assert.ok(mine.list.some(g => g.code === room.code && g.you.seat === 1 && g.you.name === 'Bryn'));
  // the public list
  const C = client(srv.port); await C.hello();
  C.send({ t: 'games' });
  const pub = await until(() => C.last.games, 3000, 'open games');
  assert.ok(pub.list.some(g => g.code === room.code && g.players === 2 && g.names.includes('Ann')));
  // the same person on another device, signed in: the account finds the seat
  const D1 = client(srv.port, { ticket: 'acct-77' }); await D1.hello(); await until(() => D1.got('account'), 3000, 'account');
  D1.send({ t: 'join', code: room.code, pname: 'Cass' });
  await until(() => D1.last.room, 6000, 'Cass in'); const cassSeat = D1.last.room.you; assert.equal(cassSeat, 2);
  D1.close();
  const D2 = client(srv.port, { ticket: 'acct-77' }); await D2.hello(); await until(() => D2.got('account'), 3000, 'account 2');
  D2.send({ t: 'join', code: room.code });
  await until(() => D2.last.room, 6000, 'Cass on her phone');
  assert.equal(D2.last.room.you, cassSeat, 'signed in on another device: the same seat');
  for (const c of [A, B2, C, D2]) c.close();
});

test('the host\'s tools: pause, save now, bots, kick (no way back), end', async () => {
  const H = client(srv.port); await H.hello();
  H.send({ t: 'create', name: 'Hosted', pname: 'Host', bots: 2, botRole: 'both', care: 'bot', public: false });
  const room = await until(() => H.last.room, 8000, 'the room');
  assert.equal(room.seats.length, 3); assert.ok(room.seats[1].bot && room.seats[2].bot);
  const R = srv.hub.rooms.get(room.code);
  const P = client(srv.port); await P.hello();
  P.send({ t: 'join', code: room.code, pname: 'Pat' }); await until(() => P.last.room, 6000, 'Pat');
  // only the host may
  P.send({ t: 'pause', on: true }); await wait(150); assert.equal(R.paused, false);
  H.send({ t: 'pause', on: true }); await until(() => R.paused, 2000, 'paused');
  const t0 = R.S.time; await wait(400); assert.equal(R.S.time, t0, 'the world waits while paused');
  H.send({ t: 'pause', on: false }); await until(() => !R.paused && R.S.time > t0, 3000, 'it carries on');
  H.send({ t: 'save' }); await until(() => H.got('saved'), 4000, 'saved'); assert.ok(srv.store.has(room.code));
  H.send({ t: 'bot', add: 'hero' }); await until(() => H.last.room.seats.length === 4, 3000, 'a bot hero');
  H.send({ t: 'bot', remove: 1 }); await until(() => H.last.room.seats[1].open && !H.last.room.seats[1].bot, 3000, 'bot removed, seat open');
  // a newcomer may take the open seat
  const Q = client(srv.port); await Q.hello();
  Q.send({ t: 'join', code: room.code, pname: 'Quin', take: 1 }); await until(() => Q.last.room, 6000, 'Quin');
  assert.equal(Q.last.room.you, 1, 'took the empty seat');
  // kick Pat: told, cannot come back
  const pSeat = P.last.room.you;
  H.send({ t: 'kick', seat: pSeat });
  await until(() => P.got('kicked'), 3000, 'Pat told');
  const P2 = client(srv.port, { token: P.last.welcome.token }); await P2.hello();
  P2.send({ t: 'join', code: room.code }); await until(() => P2.last.err, 3000, 'refused');
  assert.match(P2.last.err.msg, /sent you out/);
  // end: everyone told, the world gone
  H.send({ t: 'end' }); await until(() => Q.got('ended'), 4000, 'ended');
  await until(() => !srv.hub.rooms.has(room.code), 2000, 'closed');
  assert.equal(srv.store.has(room.code), false);
  const Z = client(srv.port); await Z.hello(); Z.send({ t: 'join', code: room.code }); await until(() => Z.last.err, 3000, 'no such game');
  for (const c of [H, Q, P2, Z]) c.close();
});

test('a player away gets the caretaker (care: bot) and the "While you were away" card back; the world pauses when everybody has left', async () => {
  const A = client(srv.port); await A.hello();
  A.send({ t: 'create', name: 'Care', pname: 'Ann', care: 'bot' });
  const room = await until(() => A.last.room, 8000, 'room');
  const R = srv.hub.rooms.get(room.code);
  const B = client(srv.port); await B.hello(); B.send({ t: 'join', code: room.code, pname: 'Bo' }); await until(() => B.last.room, 6000, 'Bo');
  const tokenB = B.last.welcome.token;
  B.close();
  await until(() => !R.roomInfo().seats[1].online, 3000, 'Bo away');
  R.owners[1].seen -= 61000;                 // a minute away (the clock is the server's own)
  await until(() => R.bots.get(1)?.care, 4000, 'the caretaker');
  assert.ok(R.bots.get(1).eb && R.bots.get(1).eb.care, 'it looks after the town (spends nothing)');
  const B2 = client(srv.port, { token: tokenB }); await B2.hello(); B2.send({ t: 'join', code: room.code });
  await until(() => B2.last.room, 6000, 'Bo back');
  assert.ok(!R.bots.has(1), 'the caretaker steps aside');
  // R10: the "While you were away" card (what the helper did, the town then and now) instead of a line
  const card = await until(() => B2.last.away, 3000, 'while you were away');
  assert.equal(card.care, true); assert.ok(card.helper && card.then && card.now, 'the helper work and the town then and now');
  assert.ok(R.S.timeline.list().some(e => e.k === 'away' && e.s === 1) && R.S.timeline.list().some(e => e.k === 'back' && e.s === 1), 'away and back on the timeline');
  // everybody leaves: the world waits
  A.close(); B2.close();
  await until(() => R.size === 0, 3000, 'empty');
  const t = R.S.time; await wait(300);
  assert.equal(R.S.time, t, 'nobody here: the world waits (owner D7)');
});

test('autosave and a server restart: every world carries on where it was, everyone in the same seat', async () => {
  const dir2 = mkdtempSync(join(tmpdir(), 'crownmarch-restart-'));
  let s1 = await startServer({ port: 0, saves: dir2, build: 'test', quiet: true, redeem });
  const A = client(s1.port); await A.hello();
  A.send({ t: 'create', name: 'Restart', pname: 'Ann', bots: 1 });
  const room = await until(() => A.last.room, 8000, 'room');
  const R1 = s1.hub.rooms.get(room.code);
  // a town hall, an order, some time
  const S = R1.S, E = S.works.emp(0).E;
  const c = S.march.places.crossing.at, [ci, cj] = S.grid.ij(S.grid.cellAt(c[0] + 40, c[1] + 10));
  let hall = null;
  for (let k = 0; k < 30 && !hall; k++) for (let m = 0; m < 30 && !hall; m++) if (S.works.town.check(E, 0, 'townhall', ci + k, cj + m).ok) hall = S.works.town.place(E, 0, 'townhall', ci + k, cj + m);
  S.works.completeSite(hall);
  await until(() => S.time > 3, 8000, 'time passes');
  const tokenA = A.last.welcome.token, time1 = S.time, units1 = S.units.length, bots1 = R1.bots.size;
  await s1.stop();                          // the graceful path: everything saved, sockets closed as "restart"
  await until(() => A.closed, 3000, 'closed');
  assert.equal(A.closed.code, 1012);
  assert.ok(A.got('restart'), 'told it is a restart');
  const s2 = await startServer({ port: 0, saves: dir2, build: 'test', quiet: true, redeem });
  const A2 = client(s2.port, { token: tokenA }); await A2.hello();
  A2.send({ t: 'join', code: room.code });
  await until(() => A2.last.room, 10000, 'back in');
  assert.equal(A2.last.room.you, 0);
  assert.equal(A2.last.room.host, 0, 'still the host: a restart is not being away');
  const R2 = s2.hub.rooms.get(room.code);
  assert.ok(R2.S.time >= time1 - 0.06 && R2.S.time < time1 + 2, `time carried on (${time1} → ${R2.S.time})`);
  assert.ok(R2.S.units.length >= units1);
  assert.ok([...R2.S.works.town.buildings.values()].some(b => b.kind === 'townhall' && b.seat === 0 && !b.site), 'the town hall stands');
  assert.equal(R2.bots.size, bots1, 'the bot players are back');
  await until(() => A2.got('full')?.ev.some(e => e.t === 'b+' && e.b.kind === 'townhall'), 3000, 'the page gets the town');
  // the session list survives the restart (the index)
  A2.send({ t: 'mine' }); const mine = await until(() => A2.last.mine, 3000, 'mine');
  assert.ok(mine.list.some(g => g.code === room.code));
  A2.close(); await s2.stop();
  try { rmSync(dir2, { recursive: true, force: true }); } catch { /* windows */ }
});

test('the unit stream: a viewer sends only changes, hides what leaves the view, and the reader rebuilds the snapshot', async () => {
  const { makeSim } = await import('./setup.mjs');
  const { S } = makeSim({ hero: true, T: { waves: 0 } });
  const V = createViewer(S.grid), Rd = createReader(S.grid);
  const c = S.march.places.crossing.at, view = { x: c[0], z: c[1], r: 80 };
  const f1 = V.frame(S, { tick: 0, view, mine: s => s === 0 });
  const r1 = Rd.read(f1.bin);
  assert.ok(f1.born.length >= 2);
  const quiet = V.frame(S, { tick: 1, view, mine: s => s === 0 });
  assert.ok(quiet.bin.length < 16, `nothing moved: a tiny frame (${quiet.bin.length} bytes)`);
  const h = S.heroes.of(0);
  S.order([h.id], c[0] + 40, c[1], { mode: 'move' });
  for (let k = 0; k < 40; k++) S.step();
  const f3 = V.frame(S, { tick: 2, view, mine: s => s === 0 }), r3 = Rd.read(f3.bin);
  const o = S.units.indexOf(h) * 10;
  assert.ok(Math.abs(r3.buf[o] - h.x) <= 0.05 && Math.abs(r3.buf[o + 1] - h.z) <= 0.05, 'the hero where the sim has him');
  // a foe walks out of the view: hidden with one byte
  const id = S.spawn('goblin_pup', c[0] + 10, c[1] + 10, -3);
  V.frame(S, { tick: 3, view, mine: s => s === 0 });
  const u = S.unit(id); u.x = u.px = c[0] + 600;
  const f5 = V.frame(S, { tick: 4, view, mine: s => s === 0 }); const r5 = Rd.read(f5.bin);
  assert.ok(r5.buf[S.units.indexOf(u) * 10 + 7] & FLAG.gone, 'hidden on the page');
  assert.ok(V.blips(S, { mine: s => s === 0 }).length > 3, 'on the corner map instead');
  void r1;
  // missiles in flight: 12-14 bytes each, back as the sim's own shot events (the target by its index)
  const shots = [{ t: 'shot', k: 'boulder', a: [c[0], c[1]], b: [c[0] + 30.04, c[1] - 12.5], fly: 1.37, to: h.id, y: 8 }, { t: 'shot', k: 'arrow', a: [c[0] + 1, c[1]], b: [c[0], c[1] + 9], fly: 0.3, to: 'b4' }];
  const bin = encodeShots(shots, S.grid, id => S.units.findIndex(u => u.id === id));
  assert.ok(bin.length <= 3 + 2 * 15, `${bin.length} bytes for two shots`);
  const back = decodeShots(bin, S.grid);
  assert.equal(back[0].k, 'boulder'); assert.ok(Math.abs(back[0].b[0] - shots[0].b[0]) < 0.06 && Math.abs(back[0].fly - 1.37) < 0.02 && back[0].y === 8);
  assert.equal(back[0].toIndex, S.units.indexOf(h)); assert.equal(back[1].toIndex, -1);
});

// Windows has no SIGTERM: kill() ends the process at once, so the graceful path can only be checked on Linux (the droplet)
test('graceful restart: SIGTERM saves every world and closes sockets as "restarting"', { skip: process.platform === 'win32' && 'Windows has no SIGTERM (kill ends the server at once)' }, async () => {
  const dir3 = mkdtempSync(join(tmpdir(), 'crownmarch-sig-'));
  const port = 18730 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ['server/main.mjs', '--port', String(port), '--host', '127.0.0.1', '--build', 'test', '--saves', dir3], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
  await until(async () => { try { return (await fetch(`http://127.0.0.1:${port}/healthz`)).ok; } catch { return false; } }, 15000, 'the server');
  const A = client(port); await A.hello(); A.send({ t: 'create', name: 'Sig' }); const room = await until(() => A.last.room, 8000, 'room');
  child.kill('SIGTERM');
  await until(() => A.closed, 5000, 'the restart notice');
  assert.equal(A.closed.code, 1012);
  assert.ok(existsSync(join(dir3, 'rooms', room.code + '.json.gz')), 'saved on the way down');
});

test('R7 online: a hero takes a quest over the wire (protocol 4), its news goes to him alone; a town to defend is told to every page', async () => {
  const A = client(srv.port); await A.hello();
  A.send({ t: 'create', name: 'Quest March', pname: 'Ann', role: 'both' });
  const room = await until(() => A.last.room, 8000, 'the room');
  const S = srv.hub.rooms.get(room.code).S;
  const B = client(srv.port); await B.hello();
  B.send({ t: 'join', code: room.code, pname: 'Bryn', role: 'hero' });
  await until(() => B.last.room?.you === 1, 8000, 'Bryn\'s seat');
  // a townsperson's map quest, Bryn's hero beside him
  const g = S.quests.givers.find(o => !o.wander); g.quest = { type: 'map' }; g.ud = 1;
  const h = S.heroes.of(1); h.x = h.px = g.x + 2; h.z = h.pz = g.z; h.slot = { x: h.x, z: h.z };
  const r = await B.ask({ t: 'hero', msg: { t: 'quest', giver: g.id } });
  assert.ok(r.ok, r.reason);
  assert.ok(h.hd.bag.some(s => s?.id === 'quest_map'), 'the map is in his bag');
  await until(() => B.evs.some(e => e.t === 'quest' && e.seat === 1), 4000, 'his quest news');
  assert.ok(!A.evs.some(e => e.t === 'quest' && e.seat === 1), 'not sent to Ann');
  // his town numbers carry the quest log
  await until(() => B.evs.some(e => e.t === 'emp' && e.seat === 1 && JSON.stringify(e.e || e.d || {}).includes('"mine"')), 4000, 'the quest log in his numbers');
  // a town's defence: a banner line to every page
  const g2 = S.quests.givers.find(o => !o.wander && o !== g); g2.quest = { type: 'camp' }; g2.ud = 1;
  const a = S.heroes.of(0); a.x = a.px = g2.x + 2; a.z = a.pz = g2.z; a.slot = { x: a.x, z: a.z };
  assert.ok((await A.ask({ t: 'hero', msg: { t: 'quest', giver: g2.id } })).ok);
  for (const C of [A, B]) await until(() => C.evs.some(e => e.t === 'say' && e.kind === 'event' && /will be attacked/.test(e.title)), 4000, 'the banner line');
  await until(() => B.evs.some(e => e.t === 'campAttack'), 4000, 'the town\'s event');
  A.close(); B.close();
});

test('R8 online: the vote over the wire (the host\'s choice + a friend\'s, the average rounded down); the Iron Regent falls → every page gets the win with who did what', async () => {
  const A = client(srv.port); await A.hello();
  A.send({ t: 'create', name: 'Keep March', pname: 'Ann', role: 'both', difficulty: 4 });
  const room = await until(() => A.last.room, 8000, 'the room');
  const S = srv.hub.rooms.get(room.code).S;
  const B = client(srv.port); await B.hello();
  B.send({ t: 'join', code: room.code, pname: 'Bryn', role: 'hero' });
  await until(() => B.last.room?.you === 1, 8000, 'Bryn\'s seat');
  assert.equal(S.foes.level, 4, 'the host\'s New game choice is his vote');
  const r = await B.ask({ t: 'vote', level: 1 });
  assert.ok(r.ok, r.reason);
  assert.equal(S.foes.level, 2, '(4 + 1) / 2 rounded down');
  for (const C of [A, B]) await until(() => C.evs.some(e => e.t === 'vote' && e.seat === 1), 4000, 'the vote told to every page');
  // Bryn's hero strikes the last blow on the Iron Regent: every page gets the win, the same summary
  await until(() => S.foes.keep.boss != null, 4000, 'the Keep raised');
  const b = S.unit(S.foes.keep.boss), h = S.heroes.of(1);
  S.combat.die(b, h, 'killed');
  for (const C of [A, B]) await until(() => C.evs.some(e => e.t === 'victory'), 4000, 'the win');
  const va = A.evs.find(e => e.t === 'victory'), vb = B.evs.find(e => e.t === 'victory');
  assert.deepEqual(va.summary, vb.summary);
  assert.equal(va.summary.seats.length, 2);
  assert.equal(va.summary.seats[1].name, 'Bryn'); assert.equal(va.summary.seats[1].lastBlow, true);
  A.close(); B.close();
});
