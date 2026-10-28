// M1 data checks: the material table compiles, refers only to itself, and fits the cell byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData, ROOT } from '../tools/lib-data.mjs';
import { compileMaterials, SHADES } from '../js/world/materials.js';

test('every material row is valid and every reference resolves', () => {
  const d = loadData();
  const M = compileMaterials(d.materials);
  assert.ok(M.count <= 256);
  for (const m of d.materials.list) {
    assert.equal(m.colors.length, 3, `${m.id} has three colours`);
    for (const c of m.colors) assert.match(c, /^#[0-9a-f]{6}$/i);
    assert.ok(SHADES.includes(m.shade), `${m.id} shade`);
    if (m.ignite) assert.ok(m.ignite <= d.materials.fire.igniteTop - d.materials.ambient, `${m.id} ignite fits the temperature byte`);
    if (m.ore) assert.ok(m.amt && m.amt[0] <= m.amt[1] && m.amt[1] <= 255, `${m.id} amount fits`);
  }
  // the order is fixed: the first rows never move (saves store the index)
  assert.deepEqual(d.materials.list.slice(0, 4).map((m) => m.id), ['soil', 'grass', 'dry_grass', 'tree']);
});

test('the ignite gain makes one calm side neighbour light a cell in exactly `ignite` ticks', () => {
  const d = loadData();
  const M = compileMaterials(d.materials);
  for (let i = 0; i < M.count; i++) {
    if (!M.flammable[i]) continue;
    const ticks = Math.ceil((M.igniteAt[i] - M.ambient) / M.gain[i]);
    assert.equal(ticks, M.igniteTicks[i], M.list[i].id);
  }
});

test('no banned names in the M1 data', () => {
  const banned = ['ember', 'veil', 'muster', 'hearthstone', 'horde', 'alliance', 'mythic', 'keystone', 'delve', 'renown', 'exalted'];
  for (const f of ['data/materials.json', 'data/mapgen.json']) {
    const text = readFileSync(ROOT + f, 'utf8').toLowerCase();
    for (const b of banned) assert.ok(!new RegExp(`\\b${b}`).test(text), `${f} contains "${b}"`);
  }
});
