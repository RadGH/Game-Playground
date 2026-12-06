// Fellhost online: the rooms and the shared overworld, in memory with a fake clock (no sockets). Seats, host hand-over,
// sleeping phones, empty rooms, full rooms, quick join, a band meeting two friends, interest management, restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadRules } from '../../js/rules.js';
import { makeTuning } from '../../../../shared/tune.js';
import { createHub } from '../../js/net/hub.js';
import { LOBBY_AWAY_MS, MATCH_AWAY_MS, MAX_SEATS, CELL, CODE_ALPHABET } from '../../js/net/protocol.js';
import { decodeWorld, offline } from '../../js/net/client.js';

const R = await loadRules();
const T = makeTuning(JSON.parse(await readFile(new URL('../../data/tuning.json', import.meta.url), 'utf8')));

function world() {
  let t = 1e6;
  const hub = createHub({ troops: R.troops, W: R.world, T, now: () => t, seed: 42 });
  const clients = [];
  function client(name, token = null) {
    const c = { got: [], name };
    c.conn = hub.accept({ send: s => c.got.push(JSON.parse(s)) });
    c.send = m => c.conn.message(JSON.stringify(m));
    c.last = k => [...c.got].reverse().find(m => m.t === k || m[0] === k);
    c.send({ t: 'hello', v: 1, name, token: token || undefined });
    c.token = c.last('welcome').token; c.pid = c.last('welcome').you;
    clients.push(c);
    return c;
  }
  const advance = ms => { const n = Math.round(ms / 50); for (let k = 0; k < n; k++) { t += 50; hub.step(); } };
  return { hub, client, advance, setTime: v => { t = v; }, get t() { return t; } };
}

test('rooms: a code without look-alikes; host leaves → the next seat by join order is host', () => {
  const w = world();
  const a = w.client('Ada'), b = w.client('Bran'), c = w.client('Cai');
  a.send({ t: 'create', mode: 'skirmish', public: false });
  const code = a.last('room').code;
  assert.match(code, new RegExp(`^[${CODE_ALPHABET}]{4}$`));
  b.send({ t: 'join', code: code.toLowerCase() });
  c.send({ t: 'join', code });
  assert.equal(c.last('room').host, a.pid);
  b.send({ t: 'rooms' });
  assert.ok(!b.last('rooms').list.some(r => r.code === code), 'invite-only rooms are not listed');
  a.send({ t: 'leave' });
  assert.equal(c.last('room').host, b.pid, 'Bran joined before Cai');
  assert.deepEqual(c.last('room').seats.map(s => s.name), ['Bran', 'Cai']);
  b.send({ t: 'join', code: 'ZZZZ' });
  assert.match(b.last('err').why, /No room/);
});

test('a sleeping phone keeps its seat: 5 minutes in a lobby, 90 s in a match; rejoining by token keeps it', () => {
  const w = world();
  const a = w.client('Ada'), b = w.client('Bran');
  a.send({ t: 'create', mode: 'skirmish', public: true });
  const code = a.last('room').code;
  b.send({ t: 'join', code });
  b.conn.close();
  assert.equal(a.last('room').seats.find(s => s.name === 'Bran').away, true);
  w.advance(LOBBY_AWAY_MS - 1000);
  assert.equal(a.last('room').seats.length, 2, 'still seated after 4:59');
  const b2 = w.client('Bran', b.token);
  assert.equal(b2.pid, b.pid, 'same player');
  assert.equal(b2.last('room').code, code);
  assert.equal(a.last('room').seats.find(s => s.name === 'Bran').away, false);
  // in a match: 90 s
  a.send({ t: 'start' });
  assert.ok(a.last('start') && b2.last('start'));
  // keep the match on for the whole wait (since #276 a skirmish can end by rout at ~80 s, before the 90 s seat rule)
  for (const B of w.hub.rooms.get(code).battles.values()) B.host.b.result = () => null;
  b2.conn.close();
  w.advance(MATCH_AWAY_MS - 2000);
  assert.equal(a.last('room').seats.length, 2);
  w.advance(4000);
  assert.equal(a.last('room').seats.length, 1, 'gone after 90 s');
  // the bots took Bran's slot: his groups are AI now
  const B = [...w.hub.rooms.get(code).battles.values()][0];
  const slot = B.host.setup.slots.find(s => s.name === 'Bran');
  assert.ok(slot.bot && slot.pid == null);
  assert.ok(slot.groups.every(g => B.host.b.groups[g].ai));
});

test('rejoining mid-battle: the page gets the battle again and the whole state on the next frame line', () => {
  const w = world();
  const a = w.client('Ada'), b = w.client('Bran');
  a.send({ t: 'create', mode: 'skirmish', perSide: 120 });
  b.send({ t: 'join', code: a.last('room').code });
  a.send({ t: 'start' });
  w.advance(3000);
  b.conn.close();
  w.advance(10000);
  const b2 = w.client('Bran', b.token);
  w.advance(100);
  const st = b2.last('start'), full = b2.last('full');
  assert.ok(st && st.tick > 0, 'the battle again, at its current tick');
  assert.ok(full && full.state.tick >= st.tick);
  assert.equal(st.setup.slots.find(s => s.pid === b.pid).name, 'Bran', 'his own slot');
});

test('an empty match ends; a full room still lets a joiner in (as a watcher, then the next seat); quick join always gets a room', () => {
  const w = world();
  const host = w.client('Host');
  host.send({ t: 'create', mode: 'world', public: true });
  const code = host.last('room').code;
  const others = [];
  for (let k = 1; k < MAX_SEATS; k++) { const c = w.client('P' + k); c.send({ t: 'join', code }); others.push(c); }
  const late = w.client('Late');
  late.send({ t: 'join', code });
  assert.equal(late.last('room').watching, true, 'in, watching');
  others[0].send({ t: 'leave' });
  assert.equal(late.last('room').watching, false, 'and seated when one left');
  assert.ok(late.last('room').seats.some(s => s.name === 'Late'));
  // quick join with the only public room full: a new public room
  const q = w.client('Quick');
  q.send({ t: 'join' });
  assert.ok(q.last('room') && q.last('room').code !== code);
  // everyone leaves → the room is gone
  for (const c of [host, late, ...others.slice(1)]) c.send({ t: 'leave' });
  assert.ok(!w.hub.rooms.has(code));
  // everyone drops (no leave) → gone after 90 s
  const z = w.client('Zed'); z.send({ t: 'create', mode: 'world' }); const zc = z.last('room').code;
  z.conn.close(); w.advance(MATCH_AWAY_MS + 1000);
  assert.ok(!w.hub.rooms.has(zc), 'an empty match ends');
});

test('shared overworld: a band meets two friends riding together; one battle with both; result back; the band shrinks', () => {
  const w = world();
  const a = w.client('Ada'), b = w.client('Bran'), far = w.client('Far');
  const company = { troops: { spearman: 40, bowman: 20 } };
  a.send({ t: 'create', mode: 'world', public: false, company });
  const code = a.last('room').code, room = w.hub.rooms.get(code);
  b.send({ t: 'join', code, company });
  far.send({ t: 'join', code, company });
  const band = room.world.st.parties[0];
  band.fighting = false; band.wait = 0;
  const pa = room.world.players.get(a.pid), pb = room.world.players.get(b.pid), pf = room.world.players.get(far.pid);
  Object.assign(pa, { x: band.x + 2, z: band.z }); Object.assign(pb, { x: band.x + 5, z: band.z + 3 }); Object.assign(pf, { x: -band.x, z: -band.z });
  if (Math.hypot(pf.x - band.x, pf.z - band.z) < 60) { pf.x = band.x + 200; pf.z = band.z; }
  w.advance(500);
  const sa = a.last('start'), sb = b.last('start');
  assert.ok(sa && sb && sa.battle === sb.battle, 'one battle for both');
  assert.equal(far.last('start'), undefined, 'the far friend is not pulled in');
  assert.deepEqual(sa.setup.slots.filter(s => s.pid).map(s => s.pid).sort(), [a.pid, b.pid].sort());
  const foeN = sa.setup.groups.filter(g => g.side === 1).reduce((x, g) => x + g.count, 0);
  assert.equal(foeN, Object.values(band.troops).reduce((x, y) => x + y, 0), 'the band as it is (no bot fill in the overworld)');
  assert.ok(pa.busy && pb.busy);
  // the world view is not sent to someone in a battle; the far friend still gets theirs
  const before = a.got.length; w.advance(1000);
  assert.ok(!a.got.slice(before).some(m => m[0] === 'w'));
  assert.ok(far.last('w'));
  // end it: most of the foes fall
  const B = room.battles.get(sa.battle);
  for (const s of B.host.b.soldiers) if (s.side === 1) B.host.b.damage(s.i, 1e6, 'test');
  w.advance(300);
  const res = a.last('result');
  assert.ok(res && res.result.winner === 0, 'won');
  assert.ok(res.mine.troops.spearman > 0);
  assert.ok(!room.world.st.parties.includes(band), 'the beaten band is gone');
  assert.ok(!pa.busy && !pb.busy);
});

test('interest management: you see the cells around you, not the far side of the map', () => {
  const w = world();
  const a = w.client('Ada'), b = w.client('Bran');
  a.send({ t: 'create', mode: 'world' }); const room = w.hub.rooms.get(a.last('room').code);
  b.send({ t: 'join', code: room.code });
  const H = room.world.map.size / 2;
  Object.assign(room.world.players.get(a.pid), { x: -H + 20, z: -H + 20 });
  Object.assign(room.world.players.get(b.pid), { x: H - 20, z: H - 20 });
  w.advance(600);
  const v = decodeWorld(a.last('w'));
  assert.equal(v.players.length, 0, 'Bran is far away');
  for (const p of v.parties) assert.ok(Math.abs(p.x - v.you.x) < CELL * 2 + 1 && Math.abs(p.z - v.you.z) < CELL * 2 + 1);
  assert.ok(v.parties.length < room.world.st.parties.length || room.world.st.parties.every(p => Math.abs(p.x - v.you.x) < CELL * 2), 'not every band on the map');
  Object.assign(room.world.players.get(b.pid), { x: -H + 30, z: -H + 25 });
  w.advance(600);
  assert.equal(decodeWorld(a.last('w')).players.length, 1, 'now he is near');
  assert.ok(JSON.stringify(a.last('w')).length < 400, 'an overworld view is small');
});

test('restart: world rooms, seats and tokens come back; the shared clock goes on', () => {
  const w = world();
  const a = w.client('Ada');
  a.send({ t: 'create', mode: 'world', public: true });
  const code = a.last('room').code;
  w.advance(5000);
  const saved = JSON.parse(JSON.stringify(w.hub.save()));
  const w2 = world();
  w2.hub.load(saved);
  const a2 = w2.client('Ada', a.token);
  assert.equal(a2.pid, a.pid);
  assert.equal(a2.last('room').code, code);
  assert.equal(w2.hub.rooms.get(code).world.st.hour, w.hub.rooms.get(code).world.st.hour);
});

test('offline: the same interface with no server (the hub runs in the page)', async () => {
  const net = offline({ troops: R.troops, W: R.world, T, name: 'Solo' });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(net.status, 'offline');
  net.createRoom({ mode: 'skirmish', public: false, perSide: 80 });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(net.room.mode, 'skirmish');
  let events = 0; net.onEvents(ev => { events += ev.length; });
  net.start();
  await new Promise(r => setTimeout(r, 0));
  for (let k = 0; k < 600; k++) net.update(1 / 60);
  assert.ok(net.battle, 'a battle');
  assert.ok(net.battle.b.tick > 150, 'it runs: ' + net.battle.b.tick);
  assert.equal(net.battle.stats.drifts, 0);
  net.sendOrder(net.battle.me.groups[0], 'charge');
  for (let k = 0; k < 30; k++) net.update(1 / 60);
  assert.ok(events > 0, 'the order came back as a battle event');
  assert.equal(net.battle.b.groups[net.battle.me.groups[0]].order, 'charge');
  net.close();
});
