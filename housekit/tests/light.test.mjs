// T5 (tools overhaul): the review page's Day / Dusk / Night rows.   node --test housekit/tests/light.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHTS, LIGHT_IDS } from '../js/light.js';

test('three lights, each complete; day is the page as it was; night lights the windows', () => {
  assert.deepEqual(LIGHT_IDS, ['day', 'dusk', 'night']);
  for (const [id, L] of Object.entries(LIGHTS)) {
    assert.match(L.sky, /^#[0-9a-f]{6}$/, id); assert.equal(L.hemi.length, 3); assert.equal(L.sun.length, 2); assert.equal(L.sunDir.length, 3);
    assert.ok(L.sunDir[1] > 0, `${id}: the light comes from above`); assert.ok(L.night >= 0 && L.night <= 1 && L.hour >= 0 && L.hour < 24, id);
  }
  assert.equal(LIGHTS.day.sky, '#bcd3e2'); assert.deepEqual(LIGHTS.day.sunDir, [0.7, 1.4, 0.9]); assert.equal(LIGHTS.day.night, 0);
  assert.ok(LIGHTS.dusk.sun[1] < LIGHTS.day.sun[1] && LIGHTS.night.sun[1] < LIGHTS.dusk.sun[1], 'the sun dims');
  assert.equal(LIGHTS.night.night, 1);
});
