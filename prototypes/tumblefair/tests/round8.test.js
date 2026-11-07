// Round 8 (2026-10-22, the owner's live reports): "Holiday only" games, and the season it picks out of season.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { GAMES } from '../js/games/index.js';
import { effectiveSeason, SEASON_IDS, seasonByDate } from '../js/shared/seasons.js';

test('"Holiday games only": every vote offers only holiday minigames while there are enough of them', () => {
  const w = world({ seed: 11 });                                   // the fake clock is January 1 1970: the Winter Fair by date since M6 (2026-11-07)
  const host = withBots(w.phone()); host.send({ t: 'create' });
  const b = withBots(w.phone()); b.send({ t: 'join', code: host.room.code });
  host.send({ t: 'opt', key: 'holiday', value: 'only' }); host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 3 });
  assert.equal(host.room.opts.holiday, 'only');
  assert.equal(host.room.season, seasonByDate(new Date(0)) || SEASON_IDS[0], '"only" = the date\'s holiday, else the first one');
  host.send({ t: 'start' });
  const votes = [];
  assert.ok(w.run(20 * 60 * 1000, () => { const p = host.last.phase; if (p?.phase === 'vote' && !votes.includes(p)) votes.push(p); return host.got.some(m => m.t === 'phase' && m.phase === 'final'); }));
  assert.ok(votes.length >= 2);
  for (const v of votes) for (const id of v.options) assert.ok(GAMES[id].meta.season, `${id} is a holiday game`);
});

test('"only" with too few holiday games fills the vote with regular ones', () => {
  const s0 = seasonByDate(new Date(0)) || SEASON_IDS[0];            // the season "only" picks on the fake clock
  const holiday = Object.keys(GAMES).filter(id => GAMES[id].meta.season === s0), regular = Object.keys(GAMES).filter(id => !GAMES[id].meta.season);
  const w = world({ seed: 12 });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  host.send({ t: 'opt', key: 'holiday', value: 'only' }); host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'shortlist', value: 3 });
  host.send({ t: 'opt', key: 'pool', value: [holiday[0], ...regular.slice(0, 5)] });
  host.send({ t: 'start' });
  assert.ok(w.run(60 * 1000, () => host.last.phase?.phase === 'vote' || host.last.phase?.phase === 'intro'));
  const p = host.last.phase;
  if (p.phase === 'vote') { assert.ok(p.options.includes(holiday[0]), 'the holiday game is offered first'); assert.ok(p.options.some(id => !GAMES[id].meta.season), 'filled with regular ones'); }
});

test('effectiveSeason: "only" is the date\'s holiday, else the first one', () => {
  assert.equal(effectiveSeason('only', new Date(2026, 9, 20)), 'halloween');
  assert.equal(effectiveSeason('only', new Date(2026, 3, 2)), SEASON_IDS[0]);
  assert.equal(effectiveSeason('auto', new Date(2026, 3, 2)), null);
});
