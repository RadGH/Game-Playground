// Biome Kit — forage and finds (js/forage.js, 2026-12-02, Larkfield A7): every forage item, dug find, lost thing and
// junk piece in the game has a look and builds under 150 triangles, textured, sized as found, standing on the ground.
//   node --test biomekit/tests/forage.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const F = await import('../js/forage.js');
const { gameData, ids, checkGeometry } = await import('./small-props-check.mjs');

test('every forage item, find, lost thing and junk in the game has a look row', () => {
  const forage = gameData('forage.json'), items = gameData('items.json'), fish = gameData('fish.json');
  const want = new Set();
  if (forage) {
    for (const k of ids(forage)) want.add(k);
    for (const k of forage._finds ?? []) want.add(k);
    for (const l of forage._lost ?? []) want.add(l.item);
  }
  if (items) for (const [k, v] of Object.entries(items)) if (['forage', 'find', 'lost', 'junk'].includes(v?.kind)) want.add(k);
  if (fish) for (const k of fish.junk_ids ?? []) want.add(k);
  for (const id of want) assert.ok(F.forageList().includes(id), `no look for "${id}"`);
  assert.ok(F.forageList().length >= 60);
  assert.throws(() => F.forageGeometry('no_such_thing'));
});

test('≤ 150 triangles, finite, uv in the atlas, small (≤ 1 m) and on the ground', () => {
  for (const id of F.forageList()) {
    const s = checkGeometry(F.forageGeometry(id), id, 150);
    assert.ok(s.max <= 1.0 && s.max >= 0.015, `${id}: ${s.max.toFixed(3)} m`);
    assert.ok(s.minY > -0.025 && s.minY < 0.03, `${id}: stands at ${s.minY.toFixed(3)}`);
  }
  // sizes against a person (rule 21): a mushroom a hand across, a coin a thumbnail, a branch and reeds long
  const size = id => checkGeometry(F.forageGeometry(id), id, 150).max;
  assert.ok(size('porcini') < 0.15 && size('old_coin') < 0.04 && size('snow_branch') > 0.4 && size('reed_cuttings') > 0.3);
});

test('looks differ: no two rows the same, every row a maker or raw parts', () => {
  const rows = F.forageList().map(id => JSON.stringify(F.FORAGE_LOOKS.items[id]));
  assert.equal(new Set(rows).size, rows.length);
  for (const id of F.forageList()) { const o = F.FORAGE_LOOKS.items[id]; assert.ok(o.make || o.parts, id); }
});
