// A friend's own hero model (owner 2026-12-10): the name table, who gets the look, what he shows, and that the file is
// part of the game (js/client/render/guest-model.js, data/guest-models.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const table = JSON.parse(readFileSync(ROOT + 'data/guest-models.json', 'utf8'));
const mod = await import('../../js/game/guest-names.js');

test('the table: one row, both names, a model file that exists inside Oathwild', () => {
  assert.equal(table.models.length, 1);
  const row = table.models[0];
  assert.deepEqual(row.names.map(n => n.toLowerCase()).sort(), ['scottishstump', 'stubbar']);
  assert.ok(!row.model.startsWith('/') && !row.model.includes('..'), 'a path inside the game folder (it ships with it)');
  assert.ok(existsSync(ROOT + row.model), row.model);
  assert.ok(statSync(ROOT + row.model).size > 100000, 'a real model file');
  assert.ok(row.grip === 'auto' || Number.isFinite(row.grip));
});

test('who gets the look: either name in any case, trimmed; nobody else', async () => {
  mod.setGuestModels(table);
  for (const n of ['Stubbar', 'stubbar', 'STUBBAR', ' ScottishStump ', 'scottishstump']) assert.equal(mod.guestFor(n)?.id, 'scottishstump', n);
  for (const n of ['Stubbart', 'Scottish Stump', 'Stub', '', null, undefined]) assert.equal(mod.guestFor(n), null, String(n));
});

test('what he shows: only what a hand holds (weapons, shields, tools) — no armour, capes or hats', () => {
  const items = { items: { sword_arming: { slot: 'mainhand' }, shield_heater: { slot: 'offhand' }, cuirass_bulwark: { slot: 'chest' }, cape_x: { slot: 'back' }, helm_x: { slot: 'head' }, boots_x: { slot: 'feet' } } };
  assert.deepEqual(mod.heldOnly(['cuirass_bulwark', 'sword_arming', 'cape_x', 'helm_x', 'shield_heater', 'boots_x', 'unknown'], items), ['sword_arming', 'shield_heater']);
  assert.deepEqual(mod.heldOnly(null, items), []);
});
