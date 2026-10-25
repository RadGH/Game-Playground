// The referee's rules (js/net/room-core.js), played in memory on a pretend clock: seats and the 6 m rule, the driver
// owning their vehicle, own/give, bumps going to the owner only, broken objects told once, the flag from its site to
// home (and dropped when thrown out or leaving), the run clock starting when a vehicle leaves the home ring, best times
// per seed + site, host handover, a leaving owner's bodies going to the host, reset, sandbox spawning, kicking, pins,
// ratings reaching the insights log without names, and a dropped player getting their seat back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomCore, dist, vehicleTable } from '../js/net/room-core.js';
import { GONE_RUN_MS, GONE_LOBBY_MS, MAX_SPAWNED_EACH } from '../js/net/protocol.js';

const SITES = {
  home: { x: 0, z: 0, r: 20 },
  flags: [{ id: 'f1', x: 400, z: 0, name: 'Red Rock Gap' }, { id: 'f2', x: -300, z: 300, name: 'Bog End' }],
  pads: [{ x: 5, z: 0, yaw: 0, vehicle: 'trail_jeep' }, { x: 10, z: 0, yaw: 0, vehicle: 'dirtbike' }, { x: 200, z: 200, yaw: 0, vehicle: 'trail_jeep' }],
};
const VEHICLES = [{ id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }, { id: 'dirtbike', name: 'Dirtbike', seats: [{}, {}] }];
const Q = [0, 0, 0, 1];

function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), reports = [], bests = opts.bests || {};
  const core = createRoomCore({ code: 'ABCD', mode: 'flag', seed: 7, flagId: 'f1', now: () => t, sites: SITES, vehicles: VEHICLES, bests, report: (k, d) => reports.push({ kind: k, ...d }),
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, reports, bests, inbox,
    advance: ms => { t += ms; },
    msgs: (pid, type) => (inbox.get(pid) || []).filter(m => !type || m.t === type),
    last: (pid, type) => { const L = R.msgs(pid, type); return L[L.length - 1] || null; },
    clear: () => inbox.clear(),
    join: (name, extra = {}) => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'elf', seed: 1 }, ...extra }).pid,
    at: (pid, x, z, y = 0, extra = {}) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0, ...extra } }),
    drive: (pid, id, x, z) => core.message(pid, { t: 'pos', me: { p: [x, 1, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, 1, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }),
    ent: id => core.ents.get(id),
  };
  return R;
}
function started(opts) { const R = room(opts); const a = R.join('Ann'); R.core.message(a, { t: 'start' }); return { R, a }; }

test('vehicleTable reads vehicles.json shapes; dist ignores unknown heights', () => {
  assert.deepEqual(vehicleTable(VEHICLES), { trail_jeep: { name: 'Trail Jeep', seats: 3 }, dirtbike: { name: 'Dirtbike', seats: 2 } });
  assert.deepEqual(vehicleTable({ vehicles: [{ id: 'x', seats: 2 }] }), { x: { name: 'x', seats: 2 } });
  assert.equal(dist([0, null, 0], [3, 100, 4]), 5);
  assert.equal(dist([0, 0, 0], [0, 3, 4]), 5);
});

test('the room makes one parked vehicle per pad (ids 1..N, owner = host, idle) and tells a newcomer everything', () => {
  const R = room();
  const a = R.join('Ann');
  assert.equal(R.core.host, a);
  assert.deepEqual([...R.core.ents.values()].map(e => [e.id, e.kind, e.owner, e.idle, e.seats.length]), [[1, 'trail_jeep', a, true, 3], [2, 'dirtbike', a, true, 2], [3, 'trail_jeep', a, true, 3]]);
  const types = R.msgs(a).map(m => m.t);
  for (const t of ['room', 'ents', 'state', 'broken']) assert.ok(types.includes(t), t);
  assert.equal(R.last(a, 'room').you, a);
  assert.equal(R.last(a, 'room').phase, 'lobby');
  assert.deepEqual(R.last(a, 'room').sites.flags.map(f => f.name), ['Red Rock Gap', 'Bog End']);
});

test('seats: lobby refuses; 6 m rule; one per seat; the driver owns it; getting out keeps the last driver as owner', () => {
  const R = room();
  const a = R.join('Ann'), b = R.join('Bo');
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  assert.match(R.last(a, 'deny').why, /host to start/);
  R.core.message(a, { t: 'start' });
  R.at(a, 30, 0); R.at(b, 6, 2);
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  assert.match(R.last(a, 'deny').why, /closer/);
  R.core.message(b, { t: 'seat', id: 1, seat: 0 });
  assert.deepEqual(R.ent(1).seats, [b, null, null]);
  assert.equal(R.ent(1).owner, b); assert.equal(R.ent(1).idle, false);
  R.at(a, 6, -2);
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  assert.match(R.last(a, 'deny').why, /Someone is sitting/);
  R.core.message(a, { t: 'seat', id: 1, seat: 2 });
  assert.deepEqual(R.last(a, 'ents').list.find(e => e.id === 1).seats, [b, null, a]);
  // swap seats inside the same vehicle (no distance check needed)
  R.core.message(a, { t: 'seat', id: 1, seat: 1 });
  assert.deepEqual(R.ent(1).seats, [b, a, null]);
  R.core.message(b, { t: 'unseat' });
  assert.deepEqual(R.ent(1).seats, [null, a, null]);
  assert.equal(R.ent(1).owner, b, 'the last driver keeps it'); assert.equal(R.ent(1).idle, true);
  // the passenger takes the wheel: they own it now
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  assert.equal(R.ent(1).owner, a);
  assert.equal(R.ent(1).seats[1], null, 'moving seat frees the old one');
});

test('poses: only bodies you own are kept; state goes to everyone else, newest only, not back to the owner', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.at(a, 5, 1); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.clear();
  R.drive(a, 1, 6, 0); R.drive(a, 1, 7, 0);
  R.core.message(b, { t: 'pos', me: { p: [1, 1, 1], yaw: 0 }, ents: [{ id: 1, p: [99, 0, 99], q: Q }] });     // b does not own 1
  R.core.tick();
  const sb = R.last(b, 'state'), sa = R.last(a, 'state');
  assert.deepEqual(sb.ents[1].p, [7, 1, 0]);
  assert.deepEqual(sb.players[a].p, [7, 1, 0]);
  assert.equal(sb.players[b], undefined, 'not your own');
  assert.equal(sa.ents[1], undefined, 'not back to the owner');
  assert.deepEqual(sa.players[b].p, [1, 1, 1]);
  R.clear(); R.core.tick();
  assert.equal(R.last(b, 'state'), null, 'nothing new, nothing sent');
  // a newcomer gets the last pose at once
  const c = R.join('Cy');
  assert.deepEqual(R.last(c, 'state').ents[1].p, [7, 1, 0]);
});

test('bump goes to the owner only; break is kept once and told to everyone', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.clear();
  R.core.message(b, { t: 'bump', id: 1, j: [100, 0, 0], at: [5, 1, 0] });
  assert.deepEqual(R.last(a, 'bump'), { t: 'bump', id: 1, j: [100, 0, 0], at: [5, 1, 0], by: b });
  assert.equal(R.last(b, 'bump'), null);
  R.core.message(a, { t: 'bump', id: 1, j: [1, 0, 0], at: [5, 1, 0] });
  assert.equal(R.msgs(a, 'bump').length, 1, 'no bump to yourself');
  R.core.message(a, { t: 'break', obj: 42, dir: [1, 0, 0], speed: 9 });
  R.core.message(b, { t: 'break', obj: 42, dir: [1, 0, 0], speed: 9 });
  assert.equal(R.msgs(b, 'broken').length, 1);
  assert.deepEqual(R.last(b, 'broken').objs, [42]);
  const c = R.join('Cy');
  assert.deepEqual(R.last(c, 'broken').objs, [42], 'a newcomer hears everything broken so far');
});

test('own and give: idle bodies can be taken, a driven one cannot; only the owner gives', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.core.message(b, { t: 'own', id: 2 });
  assert.equal(R.ent(2).owner, b, 'idle: taken');
  R.at(a, 5, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.core.message(b, { t: 'own', id: 1 });
  assert.equal(R.ent(1).owner, a); assert.match(R.last(b, 'deny').why, /driving/);
  R.core.message(a, { t: 'give', id: 2, to: a });
  assert.equal(R.ent(2).owner, b, 'not yours to give');
  R.core.message(b, { t: 'give', id: 2, to: a });
  assert.equal(R.ent(2).owner, a);
  R.core.message(a, { t: 'give', id: 1, to: b });
  assert.equal(R.ent(1).owner, a, 'a driven vehicle stays with its driver');
});

test('Flag Run: clock starts when a driven vehicle leaves home; take on foot within 3 m; ride home in a vehicle; capture; best per seed+site', () => {
  const bests = {};
  const { R, a } = started({ bests });
  assert.equal(R.last(a, 'run').phase, 'pick');
  assert.deepEqual(R.last(a, 'flag'), { t: 'flag', state: 'site', site: 'f1', p: [400, null, 0] });
  R.at(a, 5, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.drive(a, 1, 10, 0);
  assert.equal(R.core.run.phase, 'pick', 'still inside the ring');
  R.advance(1000); R.drive(a, 1, 30, 0);
  assert.equal(R.last(a, 'run').phase, 'go');
  const t0 = R.last(a, 'run').startedAt;
  // still in the jeep near the flag: not allowed
  R.advance(40_000); R.drive(a, 1, 399, 0);
  R.core.message(a, { t: 'flag', act: 'take', p: [399, 1, 0] });
  assert.match(R.last(a, 'deny').why, /Get out/);
  R.core.message(a, { t: 'unseat' });
  R.at(a, 396, 0);
  R.core.message(a, { t: 'flag', act: 'take', p: [396, 0, 0] });
  assert.match(R.last(a, 'deny').why, /closer/);
  R.at(a, 398, 1);
  R.core.message(a, { t: 'flag', act: 'take', p: [398, 0, 1] });
  assert.equal(R.core.flag.state, 'carried'); assert.equal(R.last(a, 'flag').by, a);
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.advance(30_000);
  R.drive(a, 1, 15, 0);                                      // inside the home ring, in the jeep: captured
  assert.equal(R.core.flag.state, 'captured');
  const run = R.last(a, 'run');
  assert.equal(run.phase, 'done'); assert.equal(run.time, 70_000); assert.equal(run.startedAt, t0);
  assert.equal(bests['7:f1'], 70_000); assert.equal(run.best, 70_000); assert.deepEqual(run.times, [70_000]);
  assert.ok(R.reports.some(r => r.kind === 'run' && r.ms === 70_000 && r.site === 'f1'));
  // reset: a new run on the same site, everything back to its pad
  R.core.message(a, { t: 'reset' });
  assert.equal(R.core.flag.state, 'site'); assert.equal(R.core.run.phase, 'pick');
  assert.deepEqual(R.ent(1).seats, [null, null, null]); assert.equal(R.ent(1).pose, null);
  assert.ok(R.last(a, 'reset'));
});

test('the flag drops where the carrier is thrown out or leaves; a dropped flag can be picked up again', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.at(a, 400, 1); R.core.message(a, { t: 'flag', act: 'take', p: [400, 0, 1] });
  R.core.message(a, { t: 'seat', id: 3, seat: 0 });          // pad 3 is 200,200: too far
  R.at(a, 201, 200); R.core.message(a, { t: 'seat', id: 3, seat: 0 });
  assert.deepEqual(R.ent(3).seats[0], a);
  R.drive(a, 3, 150, 150);
  R.core.message(a, { t: 'unseat', thrown: 1 });
  assert.equal(R.core.flag.state, 'dropped'); assert.deepEqual(R.core.flag.p, [150, 1, 150]);
  R.at(b, 151, 150); R.core.message(b, { t: 'flag', act: 'take', p: [151, 0, 150] });
  assert.equal(R.core.flag.by, b);
  R.at(b, 100, 100);
  R.core.leave(b);
  assert.equal(R.core.flag.state, 'dropped'); assert.deepEqual(R.core.flag.p, [100, 0, 100]);
  // a plain drop by the carrier
  R.at(a, 100, 101); R.core.message(a, { t: 'flag', act: 'take', p: [100, 0, 101] });
  R.core.message(a, { t: 'flag', act: 'drop', p: [101, 0, 101] });
  assert.equal(R.core.flag.state, 'dropped'); assert.deepEqual(R.core.flag.p, [101, 0, 101]);
});

test('host handover and a leaving owner\'s bodies going to the host; a dropped player keeps their seat for 90 s', () => {
  const { R, a } = started();
  const b = R.join('Bo'), c = R.join('Cy');
  R.at(b, 5, 0); R.core.message(b, { t: 'seat', id: 1, seat: 0 });
  R.core.message(b, { t: 'own', id: 2 });
  R.core.leave(a);
  assert.equal(R.core.host, b, 'next player is host');
  assert.equal(R.ent(3).owner, b, 'the old host\'s bodies go to the new host');
  // b's line drops: the jeep they drive waits for them, the idle bike goes to someone who is here
  R.core.disconnect(b);
  assert.equal(R.core.host, c);
  assert.equal(R.ent(1).owner, b); assert.deepEqual(R.ent(1).seats, [b, null, null]);
  assert.equal(R.ent(2).owner, c);
  R.advance(GONE_RUN_MS - 1000); R.core.tick();
  const back = R.core.join({ token: 'tok-Bo-0000000000000' });
  assert.equal(back.pid, b); assert.ok(back.back);
  assert.deepEqual(R.ent(1).seats, [b, null, null], 'seat kept');
  // gone too long: their seat and bodies go
  R.core.disconnect(b);
  R.advance(GONE_RUN_MS + 1000); R.core.tick();
  assert.equal(R.core.players.has(b), false);
  assert.deepEqual(R.ent(1).seats, [null, null, null]);
  assert.equal(R.ent(1).owner, c); assert.equal(R.ent(1).idle, true);
});

test('lobby keeps a dropped player for 5 minutes', () => {
  const R = room();
  const a = R.join('Ann'), b = R.join('Bo');
  R.core.disconnect(b);
  R.advance(GONE_LOBBY_MS - 1000); R.core.tick();
  assert.ok(R.core.players.has(b));
  R.advance(2000); R.core.tick();
  assert.ok(!R.core.players.has(b));
  assert.ok(R.core.players.has(a));
});

test('sandbox: spawn gives a new id owned by the spawner; limited per player; refused in Flag Run', () => {
  const { R, a } = started();
  R.at(a, 0, 0);
  R.core.message(a, { t: 'spawn', kind: 'dirtbike', p: [3, 1, 3], yaw: 0 });
  assert.match(R.last(a, 'deny').why, /Sandbox/);
  const S = room({ mode: 'sandbox' });
  const p = S.join('Pat'); S.core.message(p, { t: 'start' }); S.at(p, 0, 0);
  S.core.message(p, { t: 'spawn', kind: 'nope', p: [3, 1, 3], yaw: 0 });
  assert.match(S.last(p, 'deny').why, /Unknown/);
  for (let i = 0; i < MAX_SPAWNED_EACH + 1; i++) S.core.message(p, { t: 'spawn', kind: 'dirtbike', p: [3 + i, 1, 3], yaw: 0 });
  const mine = [...S.core.ents.values()].filter(e => e.spawnedBy === p);
  assert.equal(mine.length, MAX_SPAWNED_EACH, 'the oldest empty one went away');
  assert.ok(mine.every(e => e.owner === p && e.id > SITES.pads.length));
  assert.equal(S.core.flag, null, 'no flag in sandbox');
});

test('host options, kicking (host and vote), pins, names kept unique', () => {
  const R = room();
  const a = R.join('Ann'), b = R.join('Ann', { token: 'tok-Ann-second-000000' }), c = R.join('Cy'), d = R.join('Di');
  assert.equal(R.core.players.get(b).name, 'Ann 2');
  R.core.message(b, { t: 'opt', key: 'mode', value: 'sandbox' });
  assert.match(R.last(b, 'deny').why, /Only the host/);
  R.core.message(a, { t: 'opt', key: 'mode', value: 'sandbox' });
  R.core.message(a, { t: 'opt', key: 'public', value: true });
  R.core.message(a, { t: 'opt', key: 'flagId', value: 'f2' });
  assert.deepEqual([R.core.opts.mode, R.core.opts.public, R.core.opts.flagPick], ['sandbox', true, 'f2']);
  assert.equal(R.core.listing().mode, 'sandbox');
  R.core.message(c, { t: 'pin', p: [10, 20] });
  assert.deepEqual(R.last(a, 'pin'), { t: 'pin', pid: c, p: [10, 20] });
  // vote: 3 others can vote on d; two votes is a majority
  R.core.message(b, { t: 'votekick', pid: d });
  assert.ok(R.core.players.has(d));
  R.core.message(c, { t: 'votekick', pid: d });
  assert.ok(!R.core.players.has(d)); assert.ok(R.msgs(d, 'kicked').length);
  assert.ok(R.core.join({ token: 'tok-Di-0000000000000', name: 'Di' }).err, 'kicked stays out');
  R.core.message(a, { t: 'kick', pid: c });
  assert.ok(!R.core.players.has(c));
  assert.deepEqual(R.last(a, 'pin'), { t: 'pin', pid: c, p: null }, 'their pin goes with them');
});

test('spectators get the stream but never a seat, the flag or a pose', () => {
  const { R, a } = started();
  const w = R.join('Tv', { spectate: true });
  assert.equal(R.core.host, a);
  R.core.message(w, { t: 'pos', me: { p: [5, 0, 0], yaw: 0 } });
  R.core.message(w, { t: 'seat', id: 1, seat: 0 });
  assert.match(R.last(w, 'deny').why, /Watchers/);
  R.drive(a, 1, 5, 0); R.core.tick();
  assert.ok(R.last(w, 'state').players[a]);
  assert.ok(R.last(w, 'room').players.find(p => p.pid === w).spec);
});

test('ratings go to the insights log with reasons checked and no names', () => {
  const { R, a } = started();
  R.core.message(a, { t: 'rate', what: 'trail_jeep', up: false, reasons: ['floaty', 'grippy', 'buggy'], note: 'bounces\u0000 a lot' });
  const r = R.reports.find(x => x.kind === 'rate');
  assert.deepEqual([r.vehicle, r.v, r.why, r.note], ['trail_jeep', -1, ['floaty', 'buggy'], 'bounces a lot']);
  assert.ok(!JSON.stringify(R.reports).includes('Ann'));
  assert.ok(!JSON.stringify(R.reports).includes('tok-'));
});

test('a drive of 5 s or more is logged as "played" for that vehicle', () => {
  const { R, a } = started();
  R.at(a, 5, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.advance(65_000); R.core.message(a, { t: 'unseat' });
  assert.deepEqual(R.reports.filter(r => r.kind === 'played').map(r => [r.vehicle, r.seconds]), [['trail_jeep', 65]]);
});

test('crash: only the owner may say its vehicle crashed; everyone (owner too) hears it', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.clear();
  R.core.message(b, { t: 'crash', id: 1, v: [10, 0, 0] });
  assert.equal(R.last(a, 'crash'), null, 'b does not own 1');
  R.core.message(a, { t: 'crash', id: 1, v: [10, -2, 0] });
  assert.deepEqual(R.last(b, 'crash'), { t: 'crash', id: 1, v: [10, -2, 0] });
  assert.deepEqual(R.last(a, 'crash'), { t: 'crash', id: 1, v: [10, -2, 0] });
});

test('no clock, or a too-short run: the flag comes home but no time or best is recorded; taking the flag starts a clock that never started', () => {
  const bests = {};
  const { R, a } = started({ bests });
  // walk out on foot (no vehicle leaves home, so the clock has not started) and take the flag: the clock starts now
  R.at(a, 400, 1); R.core.message(a, { t: 'flag', act: 'take', p: [400, 0, 1] });
  assert.equal(R.core.run.phase, 'go');
  R.advance(3000); R.at(a, 2, 0);                                // home 3 s later: not a real run
  assert.equal(R.core.flag.state, 'captured');
  assert.equal(R.last(a, 'run').phase, 'done'); assert.equal(R.last(a, 'run').time, undefined);
  assert.deepEqual(bests, {}, 'no best from a 3 s run');
  assert.ok(R.reports.some(r => r.kind === 'run' && r.ms === null));
});

test('a home-pad vehicle whose first reported pose is already outside the ring starts the clock once driven', () => {
  const { R, a } = started();
  R.at(a, 5, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.drive(a, 1, 60, 0);                                          // the first pose it ever reports is outside (a teleport)
  assert.equal(R.core.run.phase, 'go');
  // the far pad (outside home, never inside) does not start one
  const S = started();
  S.R.at(S.a, 201, 200); S.R.core.message(S.a, { t: 'seat', id: 3, seat: 0 });
  S.R.drive(S.a, 3, 210, 200);
  assert.equal(S.R.core.run.phase, 'pick');
});

test('act: a seated rider flips a vehicle switch, everyone hears it, newcomers get the state in ents', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  const e = R.ent(1), pad = SITES.pads[e.pad ?? 0];
  R.at(a, pad.x, pad.z); R.at(b, pad.x + 1, pad.z);
  R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.clear();
  R.core.message(b, { t: 'act', id: 1, what: 'siren' });
  assert.equal(R.msgs(a, 'act').length, 0, 'not seated in it: ignored');
  R.core.message(a, { t: 'act', id: 1, what: 'siren', on: true });
  assert.equal(R.last(b, 'act').on, true, 'relayed to the others');
  assert.equal(R.last(a, 'act').what, 'siren', 'and back to the one who flipped it');
  const c = R.join('Cy');
  assert.equal(R.last(c, 'ents').list.find(x => x.id === 1).acts.siren, true, 'a newcomer sees it on');
});

test('cut: wheat cells are kept once, relayed to the others, and a newcomer gets the whole field state', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.clear();
  R.core.message(a, { t: 'cut', cells: [10, 11, 12] });
  R.core.message(a, { t: 'cut', cells: [12, 13] });
  assert.deepEqual(R.msgs(b, 'cut').map(m => m.cells), [[10, 11, 12], [13]], 'only new cells go out');
  assert.equal(R.msgs(a, 'cut').length, 0, 'not echoed to the cutter');
  const c = R.join('Cy');
  assert.deepEqual(R.last(c, 'cut').cells.sort((x, y) => x - y), [10, 11, 12, 13]);
});
test('a tumbling rider\'s rotation (rq) is a valid part of my position', async () => {
  const { isMe } = await import('../js/net/protocol.js');
  assert.ok(isMe({ p: [1, 2, 3], yaw: 0, a: 'rag', rq: [0, 0, 0, 1] }));
  assert.ok(!isMe({ p: [1, 2, 3], yaw: 0, rq: [0, 0, 5, 1] }));
});

test('act: a door can be opened by someone standing next to the vehicle, not from across the map', () => {
  const { R, a } = started();
  const b = R.join('Bo');
  R.core.message(a, { t: 'pos', me: { p: [5, 0, 0], yaw: 0 }, ents: [{ id: 1, p: [5, 0, 0], q: Q }] });
  R.at(b, 300, 300);
  R.clear();
  R.core.message(b, { t: 'act', id: 1, what: 'door_rear', on: true });
  assert.equal(R.msgs(a, 'act').length, 0, 'too far away');
  R.at(b, 7, 1);
  R.core.message(b, { t: 'act', id: 1, what: 'door_rear', on: true });
  assert.equal(R.last(a, 'act')?.on, true, 'standing by it: opens');
});
