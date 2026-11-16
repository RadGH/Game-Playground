import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeSaves } from '../js/sim/save-summary.js';

test('the save choice lists every slot with stats, newest first, and the newest play time', () => {
  const a = { name: 'Rad', credits: 12400.4, savedAt: 2000, playTime: 5 * 3600e3, quest: { chapter: 2 }, visited: [1, 2, 3], ship: { name: 'Sparrow' }, hangar: [{}] };
  const b = { name: 'Alt', credits: 300, savedAt: 1000, playTime: 20 * 60e3, ship: { name: 'Gnat' }, hangar: [] };
  const d = describeSaves({ slots: JSON.stringify({ 'voidwright.slot.0': JSON.stringify(b), 'voidwright.slot.2': JSON.stringify(a) }) });
  assert.equal(d.playedAt, 2000);
  assert.match(d.lines[0], /^Slot 3 · Rad: Sparrow \+ 1 more ship, 12,400 credits, chapter 3, 3 systems visited, 5\.0 h played$/);
  assert.match(d.lines[1], /Slot 1 · Alt: Gnat, 300 credits, chapter 1, .*20 min played/);
});
test('no saves or broken saves say so instead of failing', () => {
  assert.deepEqual(describeSaves({}).lines, ['No saved games']);
  assert.deepEqual(describeSaves({ slots: '{"voidwright.slot.1":"{broken"}' }).lines, ['No saved games']);
});
