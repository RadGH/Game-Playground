// Owner 2026-11-07: every computer player is optional. Some minigames give a player who is ALONE a computer rival of
// their own (`meta.rival: true`). The room passes `rivals` (the lobby's "Rival when alone", default on) into create();
// with it off, a player alone plays the game with no rival, and the game still runs to the end and places them.
// With it on (and in every test that does not pass it) the game is exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../js/games/index.js';
import { simulateGame, hasCpu } from '../js/sim/cpu.js';
import { makeRng } from '../js/shared/rng.js';
import { OPTS } from '../js/sim/room.js';

test('the room option: on by default', () => { assert.equal(OPTS.rivals.def, true); assert.deepEqual(OPTS.rivals.values, [true, false]); });

const solo = (id, rivals) => GAMES[id].create({ seed: 5, rng: makeRng(5), players: [{ pid: 7, seat: 0, name: 'Solo' }], difficulty: 'normal', season: null, teams: false, ...(rivals === undefined ? {} : { rivals }) });
// what a phone is shown: init, and the state over the first 8 seconds (a rival may walk on after a countdown)
const look = g => { const out = [g.init()]; for (let k = 0; k < 160 && !g.over; k++) { if (g.bodies) for (const pid of g.bodies.keys()) g.input(pid, null); g.step(0.05); if (k % 10 === 0) out.push(g.state()); } return JSON.stringify(out); };

for (const id of Object.keys(GAMES).filter(id => GAMES[id].meta.rival)) test(`${id}: "Rival when alone" off removes the solo rival, and the game still plays out`, () => {
  assert.ok(GAMES[id].meta.min <= 1, 'a solo rival only makes sense in a game one person can play');
  assert.equal(look(solo(id, true)), look(solo(id, undefined)), 'rivals on = as before');
  assert.notEqual(look(solo(id, false)), look(solo(id, true)), 'rivals off changes what is drawn (the rival is gone)');
  if (!hasCpu(id)) return;
  for (const rivals of [true, false]) {
    const r = simulateGame({ id, seats: [{ skill: 'normal' }], seed: 3, extra: { rivals } });
    assert.deepEqual(r.result.order.flat(), r.pids, `rivals ${rivals}: the one player is placed`);
  }
});

test("a game that needs its rival (meta.rival 'needed') is not offered to a player alone with the switch off", async () => {
  const { world, withBots } = await import('./helpers.js');
  const needed = Object.keys(GAMES).filter(id => GAMES[id].meta.rival === 'needed');
  assert.ok(needed.length >= 1);
  for (const rivals of [true, false]) {
    const w = world({ seed: 4 }); const host = withBots(w.phone()); host.send({ t: 'create' });
    host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rivals', value: rivals });
    host.send({ t: 'opt', key: 'pool', value: [...needed, 'pin-the-tail', 'bumper-bash'] }); host.send({ t: 'start' });
    w.run(5000, () => host.phase === 'vote' || host.phase === 'intro');
    const offered = host.last.phase.options || [host.last.phase.game];
    if (rivals) assert.ok(offered.some(id => needed.includes(id)) || offered.length < 3);
    else assert.ok(offered.every(id => !needed.includes(id)), `offered ${offered}`);
  }
});
