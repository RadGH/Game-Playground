// R9.10 "Just watch" (game-standards §1: a TV / big-screen join that takes no seat, and players who can switch between
// watching and playing): the room server's watch seats, through the real hub with fake sockets.
// node --test prototypes/wyrmroad/tests/net/watch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, playing, heroOf } from './harness.mjs';
import { validate, PROTOCOL } from '../../js/net/protocol.js';
import { MAX_WATCHERS } from '../../server/room.js';

test('protocol 8: join may ask to watch, `watch` switches', () => {
  assert.ok(PROTOCOL >= 8);
  assert.equal(validate({ t: 'join', code: 'ABCD', watch: true }), null);
  assert.equal(validate({ t: 'watch', on: false }), null);
  assert.notEqual(validate({ t: 'watch', on: 'yes' }), null);
});

test('a watcher takes no seat, is never host, never readied, and a full room can still be watched', () => {
  const env = setup();
  const hosts = ['A', 'B', 'C', 'D'].map(n => env.client(n));
  hosts[0].send({ t: 'create' });
  const code = hosts[0].room.code;
  for (const c of hosts.slice(1)) c.send({ t: 'join', code });
  hosts.forEach((c, i) => c.send({ t: 'me', hero: heroOf('warden', 'H' + i) }));
  const tv = env.client('TV');
  tv.send({ t: 'join', code, watch: true });
  assert.equal(tv.errs.length, 0, 'a full room takes a watcher');
  const R = env.room(code);
  assert.equal(R.seats.filter(s => !s.watch).length, 4);
  const w = R.seats.find(s => s.watch);
  assert.ok(w && !w.host && !w.hero);
  assert.equal(tv.room.seats.find(s => s.pid === tv.room.you).watch, true, 'the room message says this seat watches');
  // a watcher can't bring a hero while watching
  tv.send({ t: 'me', hero: heroOf('duelist', 'Tee') });
  assert.equal(tv.errs.at(-1)?.code, 'watching');
  // nor take a seat in a full room
  tv.send({ t: 'watch', on: false });
  assert.equal(tv.errs.at(-1)?.code, 'full');
  // the public list counts heroes and watchers apart
  R.opts.public = true;
  assert.deepEqual([R.listing().players, R.listing().watching], [4, 1]);
  // only so many watchers
  for (let i = 0; i < MAX_WATCHERS - 1; i++) env.client('W' + i).send({ t: 'join', code, watch: true });
  const extra = env.client('X'); extra.send({ t: 'join', code, watch: true });
  assert.equal(extra.errs.at(-1)?.code, 'full');
});

test('a watcher sees the chapter (start + snapshots) and no hero of its own; the fight runs without waiting for it', async () => {
  const env = setup();
  const { a, b, code, R } = await playing(env);
  const tv = env.client('TV');
  tv.send({ t: 'join', code, watch: true });
  assert.equal(tv.starts.length, 1, 'mid-chapter: the watcher gets the street as it is');
  assert.equal(tv.starts[0].heroId, null);
  await tv.load();
  let snaps = 0; const off = tv.net.on('s', () => { snaps++; });
  env.run(2);
  off();
  assert.ok(snaps > 10, 'snapshots reach the watcher');
  assert.equal(R.G.heroes.length, 2, 'no hero walks in for a watcher, even at the next fight');
  assert.ok(!R.loading);
  // a player switches to watching: their hero leaves the fight, the host passes on
  a.send({ t: 'watch', on: true });
  assert.ok(R.seats.find(s => s.pid === a.room.you).watch);
  assert.equal(R.G.heroes.find(h => h.pid === a.room.you).state, 'gone');
  assert.ok(R.seats.find(s => s.pid === b.room.you).host, 'the host moves to a player');
  // and back: a free seat, a hero brought again (walks in at the next fight)
  a.send({ t: 'watch', on: false });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann') });
  const seat = R.seats.find(s => s.pid === a.room.you);
  assert.ok(!seat.watch && seat.hero && seat.dropIn);
});

test('a room left with only watchers closes like an empty one', () => {
  const env = setup();
  const a = env.client('A'); a.send({ t: 'create' });
  const code = a.room.code;
  a.send({ t: 'me', hero: heroOf('warden', 'A') });
  const tv = env.client('TV'); tv.send({ t: 'join', code, watch: true });
  a.send({ t: 'leave' });
  env.run(61);
  assert.equal(env.hub.rooms.has(code), false);
});
