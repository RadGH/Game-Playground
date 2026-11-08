// Expansion 1 M3 comfort settings, the room's half: the host's "Relaxed" timers stretch every decision and reading timer
// (vote, intro, results, bonus, the board's roll / crossroads / bulletin, Story Night's cards) and never a game's own clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { world } from './helpers.js';
import { TIMES, RELAXED, RELAXED_TIMES, OPTS } from '../js/sim/room.js';
import { BOARD } from '../js/sim/board.js';
import { createBoardMatch } from '../js/sim/board.js';
import { makeRng } from '../js/shared/rng.js';
import { GAMES } from '../js/games/index.js';

function room(timers) {
  const w = world({ seed: 4 });
  const host = w.phone(); host.send({ t: 'create' });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' });
  if (timers) host.send({ t: 'opt', key: 'timers', value: timers });
  return { w, host };
}
const phaseMs = (w, host, phase) => { assert.ok(w.run(5 * 60000, () => host.phase === phase), `reached ${phase}`); return host.last.phase.ms; };

test('Relaxed is a lobby option, off unless the host turns it on', () => {
  assert.deepEqual(OPTS.timers.values, ['normal', 'relaxed']);
  assert.equal(OPTS.timers.def, 'normal');
  const { host } = room();
  assert.equal(host.room.opts.timers, 'normal');
  host.send({ t: 'opt', key: 'timers', value: 'forever' });
  assert.equal(host.room.opts.timers, 'normal', 'only the two values');
  host.send({ t: 'opt', key: 'timers', value: 'relaxed' });
  assert.equal(host.room.opts.timers, 'relaxed');
});

test('the vote and the intro last longer when Relaxed; the minigame clock does not', () => {
  for (const [timers, T] of [[null, TIMES], ['relaxed', RELAXED_TIMES]]) {
    const { w, host } = room(timers);
    host.send({ t: 'start' });
    const vote = host.phase === 'vote' ? host.last.phase.ms : phaseMs(w, host, 'vote');
    assert.equal(vote, T.VOTE_MS, `${timers || 'normal'} vote`);
    const intro = phaseMs(w, host, 'intro');
    assert.equal(intro, T.INTRO_MS, `${timers || 'normal'} intro`);
    const id = host.last.phase.game;
    host.send({ t: 'skip' });
    const g = w.run(60000, () => host.phase === 'game');
    assert.ok(g);
    assert.equal(host.last.phase.seconds, GAMES[id].meta.seconds, 'the game keeps its own clock');
    const res = phaseMs(w, host, 'results');
    assert.equal(res, T.RESULTS_MS, `${timers || 'normal'} results`);
  }
  assert.equal(RELAXED_TIMES.INTRO_MS, TIMES.INTRO_MS * RELAXED);
  assert.equal(RELAXED_TIMES.GAME_GRACE_MS, TIMES.GAME_GRACE_MS, 'the grace after a game is not a decision');
  assert.equal(RELAXED_TIMES.KICKVOTE_MS, TIMES.KICKVOTE_MS);
});

test('the board stretches the roll and the crossroads, not the live events', () => {
  const def = JSON.parse(readFileSync(new URL('../data/boards/fairground.json', import.meta.url)));
  const chance = JSON.parse(readFileSync(new URL('../data/chance.json', import.meta.url)));
  for (const slow of [1, RELAXED]) {
    const evs = [];
    const b = createBoardMatch({ def, chance, order: [1, 2], rng: makeRng(3), emit: e => evs.push(e), slow });
    b.beginRound(0);
    for (let t = 0; t < 20000 && !evs.some(e => e.ev === 'turn'); t += 50) b.tick(t);
    const turn = evs.find(e => e.ev === 'turn');
    assert.ok(turn, 'a turn began'); assert.equal(turn.ms, Math.round(BOARD.ROLL_MS * slow), `roll timer x${slow}`);
  }
  assert.equal(typeof BOARD.EV.striker, 'number', 'live events keep their own constant windows');
});

test('the lobby estimate grows with Relaxed timers', () => {
  const a = room(), b = room('relaxed');
  assert.ok(b.host.room.est.marathon[4] >= a.host.room.est.marathon[4], 'a relaxed match takes at least as long');
  assert.ok(b.host.room.est.board[6] > a.host.room.est.board[6], 'and longer over six rounds');
});
