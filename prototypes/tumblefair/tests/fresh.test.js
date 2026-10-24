// NEW / UPDATED badges (round 12): 24 h by the clock, or until a game has been played RULE.plays times (within
// RULE.maxDays), and the room hands them out with each vote and in the room message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshBadges, RULE, FRESH } from '../js/games/fresh.js';
import { GAMES } from '../js/games/index.js';
import { world, withBots } from './helpers.js';

const T = Date.UTC(2026, 9, 24, 12), H = 3600e3;
const table = { a: { added: new Date(T).toISOString() }, b: { added: '2026-09-01T00:00:00Z', updated: new Date(T).toISOString(), what: 'x' }, c: { added: '2026-09-01T00:00:00Z' } };

test('the clock rule: a day; the play rule: until it has been played enough, never past maxDays', () => {
  assert.deepEqual(freshBadges(T + 2 * H, () => null, table), { a: 'new', b: 'updated' });
  assert.deepEqual(freshBadges(T + 30 * H, () => null, table), {}, 'no counts: only the clock');
  assert.deepEqual(freshBadges(T + 30 * H, () => RULE.plays - 1, table), { a: 'new', b: 'updated' }, 'not played enough yet');
  assert.deepEqual(freshBadges(T + 30 * H, () => RULE.plays, table), {});
  assert.deepEqual(freshBadges(T + (RULE.maxDays + 1) * 24 * H, () => 0, table), {}, 'never past maxDays');
  assert.deepEqual(freshBadges(T - H, () => 0, table), { }, 'not before its time (b was added long ago, its update is in the future)');
});

test('every game in the table exists and every date parses', () => {
  for (const [id, f] of Object.entries(FRESH)) {
    assert.ok(GAMES[id], `fresh.js names ${id}`);
    for (const k of ['added', 'updated']) if (f[k]) assert.ok(Number.isFinite(Date.parse(f[k])), `${id}.${k}`);
  }
});

test('rooms pass the badges on: in the room message and on the vote cards they apply to', () => {
  const F = Object.fromEntries(Object.keys(GAMES).map((id, i) => [id, i % 2 ? 'new' : 'updated']));
  const w = world({ seed: 3, fresh: F });
  const host = withBots(w.phone()); host.send({ t: 'create' }); const p = withBots(w.phone()); p.send({ t: 'join', code: host.room.code });
  assert.deepEqual(host.room.fresh, F);
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); for (const x of w.phones) x.bot = false; host.send({ t: 'start' });
  const v = host.last.phase;
  assert.equal(v.phase, 'vote');
  for (const id of v.options) assert.equal(v.fresh[id], F[id]);
});
