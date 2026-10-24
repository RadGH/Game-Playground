// A TV hosts the room (owner 2026-10-24): "host a lobby on my TV and anyone can see the code or scan to join and play,
// then go idle as the spectator TV screen". The TV owns the room (no seat, never waited for, keeps the room open);
// the first player to join is the host who sets the game up; when they go, the next player is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { TIMES } from '../js/sim/room.js';

function tvRoom(opts = {}) {
  const w = world({ seed: 4, ...opts });
  const tv = w.phone({ bot: false }); tv.send({ t: 'create', display: true, public: !!opts.public });
  return { w, tv, code: tv.room.code };
}
const me = (p, pid = p.pid) => p.room.members.find(m => m.pid === pid);

test('a TV makes the room: it owns it, takes no seat, is not the host; the first player is', () => {
  const { w, tv, code } = tvRoom({ public: true });
  assert.equal(tv.room.owner, tv.pid); assert.equal(tv.room.host, null);
  assert.equal(me(tv).display, true); assert.equal(me(tv).seat, null);
  assert.equal(tv.room.opts.public, true, 'hosted publicly');
  const a = withBots(w.phone()); a.send({ t: 'join', code });
  const b = withBots(w.phone()); b.send({ t: 'join', code });
  assert.equal(a.room.host, a.pid, 'the first to join runs the game');
  b.send({ t: 'opt', key: 'mode', value: 'marathon' });
  assert.notEqual(b.room.opts.mode, 'marathon', 'the second player cannot');
  a.send({ t: 'opt', key: 'mode', value: 'marathon' });
  assert.equal(b.room.opts.mode, 'marathon');
  tv.send({ t: 'opt', key: 'rounds', value: 3 });
  assert.equal(a.room.opts.rounds, 3, 'the TV may too, if it has a controller');
  // host goes: the next player takes over; the room and the TV stay
  a.close(); w.run(TIMES.GONE_LOBBY_MS + 2000);
  assert.equal(b.room.host, b.pid); assert.equal(b.room.owner, tv.pid);
});

test('the TV is never waited for: ready-up and votes are the players\' only; a match plays to the end and back', () => {
  const { w, tv, code } = tvRoom();
  const a = withBots(w.phone()); a.send({ t: 'join', code });
  const b = withBots(w.phone()); b.send({ t: 'join', code });
  a.send({ t: 'opt', key: 'mode', value: 'marathon' }); a.send({ t: 'opt', key: 'rounds', value: 2 });
  a.send({ t: 'start' });
  assert.ok(w.run(20 * 60e3, () => a.phase === 'final'), `stuck in ${a.phase}`);
  assert.equal(a.last.phase.standings.length, 2, 'the TV is not in the standings');
  assert.ok(w.run(60e3, () => a.phase === 'lobby'));
  assert.equal(tv.room.owner, tv.pid);
});

test('the room stays open with only the TV; a TV that blips keeps the room; players can\'t remove it', () => {
  const { w, tv, code } = tvRoom();
  const a = withBots(w.phone()); a.send({ t: 'join', code });
  a.send({ t: 'kick', pid: tv.pid }); a.send({ t: 'votekick', pid: tv.pid });
  assert.ok(a.room.members.some(m => m.pid === tv.pid), 'the TV can\'t be removed');
  a.close(); w.run(TIMES.GONE_LOBBY_MS + TIMES.EMPTY_MS + 5000);
  assert.ok(w.hub.rooms?.has?.(code) ?? true);
  const late = withBots(w.phone()); late.send({ t: 'join', code });
  assert.notEqual(late.last.err?.code, 'noroom', 'still open after everyone left');
  assert.equal(late.room.host, late.pid);
  // the TV's connection drops and comes back with the same token: still the owner
  const token = tv.token; tv.close();
  const tv2 = w.phone({ token, bot: false }); tv2.send({ t: 'join', code, display: true });
  assert.equal(tv2.room.owner, tv2.pid); assert.equal(tv2.pid, tv.pid);
});

test('unticked "first player runs the game": the TV keeps control and nobody else is host', () => {
  const w = world({ seed: 6 });
  const tv = w.phone({ bot: false }); tv.send({ t: 'create', display: true, guestHost: false });
  const code = tv.room.code, a = withBots(w.phone()); a.send({ t: 'join', code });
  assert.equal(a.room.host, null); assert.equal(a.room.guestHost, false);
  a.send({ t: 'opt', key: 'mode', value: 'marathon' });
  assert.notEqual(a.room.opts.mode, 'marathon', 'a player cannot change it');
  tv.send({ t: 'opt', key: 'mode', value: 'marathon' });
  assert.equal(a.room.opts.mode, 'marathon', 'the TV can');
  tv.send({ t: 'start' });
  assert.notEqual(a.phase, 'lobby', 'the TV starts it');
});
