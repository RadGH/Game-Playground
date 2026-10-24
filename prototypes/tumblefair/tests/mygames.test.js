// Round 10 (reports #28 "I want to see my like history", #29 "my play count"): the "My games" screen. The room writes
// each finished minigame and each rating into the player's profile; `mygames` reads it back; it follows an account.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots, DATA } from './helpers.js';
import { createProfiles } from '../js/sim/profiles.js';
import { cleanLook } from '../../thousandvale/js/sim/looks.js';
import { RATE_REASONS, validate } from '../js/shared/protocol.js';
import { GAMES } from '../js/games/metas.js';
import { myGamesRows, myGamesTotals } from '../js/client/mygames.js';

test('profiles: played() counts, rated() keeps the latest 👍/👎 + reasons, history() newest first; junk refused', () => {
  let t = 1000, n = 0;
  const P = createProfiles({ cosmetics: DATA.cosmetics, cleanLook, randomToken: () => 'tok' + (++n), now: () => t });
  const p = P.create();
  assert.deepEqual(P.history(p.token), []);
  P.played(p.token, 'coinstorm'); t += 10; P.played(p.token, 'coinstorm'); t += 10; P.played(p.token, 'stack-attack');
  P.rated(p.token, 'coinstorm', 1, ['funny', 'close']); P.rated(p.token, 'coinstorm', -1, ['long']);
  assert.equal(P.played(p.token, '../etc'), false); assert.equal(P.rated(p.token, 'coinstorm', 2, []), false); assert.equal(P.played('nobody', 'coinstorm'), false);
  const h = P.history(p.token);
  assert.deepEqual(h.map(r => r.id), ['stack-attack', 'coinstorm']);
  assert.deepEqual(h[1], { id: 'coinstorm', n: 2, last: 1010, v: -1, why: ['long'] });
  assert.equal(h[0].v, 0);
});

test('a real match: plays and ratings land in the profile; mygames answers; a sign-in carries them over', () => {
  const w = world({ seed: 5 });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  const guest = withBots(w.phone()); guest.send({ t: 'join', code: host.room.code });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 2 });
  host.send({ t: 'start' });
  assert.ok(w.run(10 * 60 * 1000, () => host.phase === 'results'), 'a minigame finished');
  const game = host.last.phase.game;
  host.send({ t: 'rate', game, v: 1, why: 'funny,again,notareason' });
  assert.equal(validate({ t: 'mygames' }), null, 'mygames is a known message');
  host.send({ t: 'mygames' });
  const mine = host.last.mygames.list;
  assert.equal(mine.length, 1); assert.equal(mine[0].id, game); assert.equal(mine[0].n, 1); assert.equal(mine[0].v, 1);
  assert.deepEqual(mine[0].why, ['funny', 'again']);
  guest.send({ t: 'mygames' });
  assert.equal(guest.last.mygames.list[0].n, 1); assert.equal(guest.last.mygames.list[0].v, 0, 'the guest did not rate it');
  // the profile is what an account takes over on first sign-in, so the history goes with it
  const { profile } = w.profiles.signIn('u42', host.token);
  assert.equal(w.profiles.history(profile.token)[0].id, game);
});

test('the screen: rows filtered and sorted, unknown reason ids and unknown games skipped, totals', () => {
  const ids = Object.keys(GAMES).slice(0, 3);
  const list = [{ id: ids[0], n: 5, last: 10, v: 1, why: ['funny', 'fun'] }, { id: ids[1], n: 1, last: 30, v: -1, why: ['long'] }, { id: ids[2], n: 2, last: 20, v: 0, why: [] }, { id: 'gone-game', n: 9, last: 99 }];
  const rows = myGamesRows(list, { games: GAMES, reasons: RATE_REASONS });
  assert.deepEqual(rows.map(r => r.id), [ids[1], ids[2], ids[0]], 'recent first; a removed game is not shown');
  assert.deepEqual(rows[2].why, ['Made us laugh'], "an old reason id ('fun') is dropped");
  assert.deepEqual(myGamesRows(list, { games: GAMES, reasons: RATE_REASONS, sort: 'most' }).map(r => r.n), [5, 2, 1]);
  assert.deepEqual(myGamesRows(list, { games: GAMES, reasons: RATE_REASONS, filter: 'up' }).map(r => r.id), [ids[0]]);
  assert.deepEqual(myGamesRows(list, { games: GAMES, reasons: RATE_REASONS, filter: 'none' }).map(r => r.id), [ids[2]]);
  assert.deepEqual(myGamesTotals(list, GAMES), { plays: 8, tried: 3, of: Object.keys(GAMES).length, up: 1, down: 1 });
});
