// Live report #52 (2026-11-22): "started a game early in solo, then couldn't join the group game; the Ready button did
// nothing." A friend who opened the room while the host was practising alone waited (no seat, "Watching this one")
// through every minigame of the practice match, and the host's only way out was to leave the room, which then played
// its empty minigame out for a minute with the friend unseated. Now:
//   * a solo practice that someone has joined goes back to the lobby after the minigame being played (or at the vote,
//     on the board), with everyone seated, so the group game starts from the lobby and Ready counts for everyone
//   * the host can stop it at once (the ☰ menu / the bar on their screen send `end`)
//   * the last seated person leaving a match with people waiting sends the room to the lobby straight away
//   * a match with CPU fairgoers is unchanged: the match goes on and the joiner is seated at the next minigame
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from './helpers.js';

const seatOf = P => P.room.members.find(m => m.pid === P.pid)?.seat;
/** A host alone starts a practice match (marathon, one minigame pool), and it reaches the minigame. */
function soloMatch(W, opts = {}) {
  const A = W.phone({ bot: false });
  W.run(100);
  A.send({ t: 'create' }); W.run(100);
  A.send({ t: 'opt', key: 'mode', value: opts.mode || 'marathon' }); A.send({ t: 'opt', key: 'rounds', value: 3 });
  if (opts.cpus) A.send({ t: 'opt', key: 'cpus', value: opts.cpus });
  if (opts.mode !== 'board') A.send({ t: 'opt', key: 'pool', value: ['letter-shot'] });
  A.send({ t: 'start' }); W.run(100);
  return A;
}
const join = (W, code) => { const B = W.phone({ bot: false }); W.run(100); B.send({ t: 'join', code }); W.run(200); return B; };
/** The new group game: the host starts it, both tap Ready in the intro and the minigame begins. */
function readyBoth(W, A, B) {
  A.send({ t: 'opt', key: 'mode', value: 'marathon' }); A.send({ t: 'opt', key: 'pool', value: ['letter-shot'] });
  A.send({ t: 'start' });
  assert.ok(W.run(20000, () => A.phase === 'intro'), 'the group game reaches its intro');
  const intro = A.last.phase;
  assert.deepEqual(intro.players.map(p => p.pid).sort(), [A.pid, B.pid].sort(), 'both people play the group game');
  B.send({ t: 'skip' }); W.run(100);
  assert.deepEqual(B.last.skips?.pids, [B.pid], "the joiner's Ready counts");
  A.send({ t: 'skip' });
  assert.ok(W.run(2000, () => A.phase === 'game' && B.phase === 'game'), 'everyone ready: the minigame starts at once');
}

test('#52 someone joins a solo practice: after that minigame everyone is in the lobby, seated, and Ready works', () => {
  const W = world();
  const A = soloMatch(W);
  assert.equal(A.phase, 'intro');
  const B = join(W, A.room.code);
  assert.equal(seatOf(B), null, 'mid-minigame the joiner waits');
  assert.equal(B.room.match.solo, true, 'the room says it is a solo practice (the waiting note and the host bar read it)');
  A.send({ t: 'skip' });
  assert.ok(W.run(200000, () => A.phase === 'results'), 'the practice minigame finishes');
  assert.ok(W.run(20000, () => A.phase !== 'results'));
  assert.equal(A.phase, 'lobby', 'no second practice minigame: back to the lobby');
  assert.equal(B.phase, 'lobby');
  assert.notEqual(seatOf(B), null, 'the joiner has a seat in the lobby');
  assert.equal(A.room.host, A.pid, 'the host is still the host');
  readyBoth(W, A, B);
});

test('#52 the host stops the practice at once (menu / bar), and the group game starts from the lobby', () => {
  const W = world();
  const A = soloMatch(W);
  const B = join(W, A.room.code);
  B.send({ t: 'end' }); W.run(100);
  assert.equal(A.phase, 'intro', 'only the host can end it');
  A.send({ t: 'end' }); W.run(100);
  assert.equal(A.phase, 'lobby'); assert.equal(B.phase, 'lobby');
  assert.notEqual(seatOf(B), null);
  readyBoth(W, A, B);
});

test('#52 the solo player leaves mid-minigame: the room goes to the lobby at once and the one waiting runs it', () => {
  const W = world();
  const A = soloMatch(W);
  const B = join(W, A.room.code);
  A.send({ t: 'leave' }); W.run(100);
  assert.equal(B.phase, 'lobby', 'no empty minigame played out');
  assert.equal(B.room.host, B.pid); assert.notEqual(seatOf(B), null);
  // the first player comes back to the same room: a seat in the lobby, and both play
  A.send({ t: 'join', code: B.room.code }); W.run(200);
  assert.notEqual(seatOf(A), null);
  readyBoth(W, B, A);
});

test('#52 board practice: a joiner during the board turns ends the practice at the vote', () => {
  const W = world();
  const A = soloMatch(W, { mode: 'board' });
  A.bot = true;                                          // rolls its own turns
  assert.ok(W.run(5000, () => A.phase === 'board'));
  const B = join(W, A.room.code);
  assert.ok(W.run(120000, () => A.phase !== 'board'), 'the board round ends');
  assert.equal(A.phase, 'lobby'); assert.equal(B.phase, 'lobby'); assert.notEqual(seatOf(B), null);
});

test('#52 unchanged with CPU fairgoers: the match goes on and the joiner gets a seat at the next minigame', () => {
  const W = world();
  const A = soloMatch(W, { cpus: 1 });
  assert.equal(A.room.match.solo, false);
  const B = join(W, A.room.code);
  A.send({ t: 'skip' });
  assert.ok(W.run(300000, () => A.phase === 'intro' && A.room.match.round === 2), 'the next minigame comes');
  assert.notEqual(seatOf(B), null, 'the joiner is seated in the same match');
  assert.deepEqual(A.last.phase.players.map(p => p.pid).sort(), A.room.members.filter(m => m.seat != null).map(m => m.pid).sort());
});
