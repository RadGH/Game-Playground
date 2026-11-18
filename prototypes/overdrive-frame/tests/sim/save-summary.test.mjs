// The "which save?" lines: real stats per side, the game's own last-played time, and empty/broken saves handled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeSaves } from '../../js/save-summary.js';

test('describe: stats lines and the game-written time', () => {
  const save = { v: 2, callsign: 'Gale', credits: 12000, xp: 30000, played: 7, playedAt: 1700000000000, grades: { a: 'A', b: 'S' }, items: [{ rarity: 'rare' }, { rarity: 'common' }], builds: [{}, {}], mats: { scrap: 40, alloy: 3, exotic: 1 } };
  const d = describeSaves({ save: JSON.stringify(save) });
  assert.equal(d.playedAt, 1700000000000);
  assert.ok(d.lines.some(l => l.includes('Gale') && l.includes('12,000')));
  assert.ok(d.lines.some(l => l.includes('best grade S')));
  assert.ok(d.lines.some(l => l.includes('2 parts (1 rare')));
});
test('describe: no time recorded → 0 (never "Newer"); empty and broken saves', () => {
  assert.equal(describeSaves({ save: JSON.stringify({ v: 1, credits: 5 }) }).playedAt, 0);
  assert.deepEqual(describeSaves({}), { playedAt: 0, lines: ['No pilot saved'] });
  assert.deepEqual(describeSaves({ save: '{oops' }), { playedAt: 0, lines: ['No pilot saved'] });
});
