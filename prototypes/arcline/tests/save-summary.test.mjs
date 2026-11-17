import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeSaves } from '../js/save-summary.js';

test('the save choice shows when Arcline itself says the worlds were played, and what is in them', () => {
  const worlds = { v: 2, worlds: [
    { name: 'Paxessa', lastPlayed: 5000, regions: { a: { founded: true, name: 'Solsol Fold', population: 1200, day: 410 }, b: { founded: true, name: 'Torvax', population: 300, day: 90 }, c: {} } },
    { name: 'Old', lastPlayed: 1000, regions: {} } ] };
  const d = describeSaves({ worlds: JSON.stringify(worlds) });
  assert.equal(d.playedAt, 5000);
  assert.equal(d.lines[0], 'Paxessa: 2 cities, 1,500 people (biggest: Solsol Fold, day 410)');
  assert.equal(d.lines[1], 'Old: 0 cities, 0 people');
});
test('no worlds or a broken index say so, with no made-up time', () => {
  assert.deepEqual(describeSaves({}), { playedAt: 0, lines: ['No saved worlds'] });
  assert.deepEqual(describeSaves({ worlds: '{bad' }), { playedAt: 0, lines: ['No saved worlds'] });
});
