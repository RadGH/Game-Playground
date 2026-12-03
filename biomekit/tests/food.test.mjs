// Biome Kit — food and goods (js/food.js, 2026-12-02, Larkfield A7): every dish, staple and farm good in the game has a
// look and builds under 250 triangles, textured, a dish fits in two hands (≤ 0.4 m), standing on the table.
//   node --test biomekit/tests/food.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const F = await import('../js/food.js');
const { gameData, ids, checkGeometry } = await import('./small-props-check.mjs');

test('every dish, staple and farm good in the game has a look row', () => {
  const items = gameData('items.json'), recipes = gameData('recipes.json');
  const want = new Set();
  if (items) for (const [k, v] of Object.entries(items)) if (['dish', 'staple', 'product'].includes(v?.kind)) want.add(k);
  if (recipes) for (const k of ids(recipes)) want.add(k);
  for (const id of want) assert.ok(F.foodList().includes(id), `no look for "${id}"`);
  assert.ok(F.foodList().length >= 79);
  assert.throws(() => F.foodGeometry('no_such_dish'));
});

test('≤ 250 triangles, finite, uv in the atlas, fits in two hands, stands on the table', () => {
  for (const id of F.foodList()) {
    const s = checkGeometry(F.foodGeometry(id), id, 250);
    assert.ok(s.max <= 0.4 && s.max >= 0.03, `${id}: ${s.max.toFixed(3)} m`);
    assert.ok(s.minY > -0.01 && s.minY < 0.02, `${id}: stands at ${s.minY.toFixed(3)}`);
  }
  const h = id => checkGeometry(F.foodGeometry(id), id, 250).y;
  assert.ok(h('milk_large') > h('milk') && h('fried_egg') < 0.04, 'a churn stands taller than a bottle; a fried egg lies flat');
});

test('no two rows the same', () => {
  const rows = F.foodList().map(id => JSON.stringify(F.FOOD_LOOKS.items[id]));
  assert.equal(new Set(rows).size, rows.length);
});
