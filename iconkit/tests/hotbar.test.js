// T5 (tools overhaul): Icon Kit Ability pictures tab — search, families and the hotbar preview.   node --test iconkit/tests/hotbar.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { abilityGroups, fillHotbar, HOTBAR_SLOTS, BACKDROPS } from '../js/hotbar.js';

const data = JSON.parse(readFileSync(new URL('../data/abilities.json', import.meta.url)));

test('every painted picture is in one family group, and its file is there', () => {
  const groups = abilityGroups(data);
  assert.equal(groups.reduce((n, g) => n + g.icons.length, 0), data.icons.length);
  assert.ok(data.icons.length >= 200);
  for (const i of data.icons) assert.ok(existsSync(new URL('../' + i.file, import.meta.url)), i.file);
});
test('search by words and a family', () => {
  const fire = abilityGroups(data, { family: 'fire' });
  assert.equal(fire.length, 1); assert.ok(fire[0].icons.every(i => i.family === 'fire'));
  const heal = abilityGroups(data, { q: 'heal' }).flatMap(g => g.icons);
  assert.ok(heal.length > 0 && heal.every(i => `${i.name} ${i.id} ${i.tags.join(' ')}`.toLowerCase().includes('heal')));
  assert.equal(abilityGroups(data, { q: 'zzzz-nothing' }).length, 0);
});
test('a new hotbar holds ten different pictures; a kept one keeps its slots and drops unknown ids', () => {
  const bar = fillHotbar(null, data.icons, 3);
  assert.equal(bar.length, HOTBAR_SLOTS); assert.equal(new Set(bar).size, HOTBAR_SLOTS);
  assert.deepEqual(fillHotbar(null, data.icons, 3), bar, 'same seed, same bar');
  const kept = fillHotbar([bar[0], 'gone', '', ...bar.slice(3)], data.icons);
  assert.equal(kept[0], bar[0]); assert.equal(kept[1], ''); assert.equal(kept[2], '');
});
test('backdrops are real game pictures that exist', () => {
  for (const b of BACKDROPS) assert.ok(existsSync(new URL(b.file, new URL('../js/', import.meta.url))), b.file);
});
