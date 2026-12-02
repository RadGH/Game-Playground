// B1 — the sky: dark hours per season, the sun's arc, 8 moon phases with the full moon on day 15 (PLAN §2.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunDirection, moonPhase, moonDirection, nightness, timeName, darkHours, isDark } from '../../js/sim/sky.js';
import { data } from './helpers.mjs';

test('dark hours per season: longer nights in winter, shortest in summer', () => {
  const h = Object.fromEntries(['spring', 'summer', 'autumn', 'winter'].map(s => [s, darkHours(s, data)]));
  assert.ok(h.summer < h.spring && h.spring < h.autumn && h.autumn < h.winter, JSON.stringify(h));
  assert.ok(h.summer >= 4 && h.winter <= 10, JSON.stringify(h));
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    assert.equal(isDark(12 * 60, s, data), false, s + ' noon');
    assert.equal(isDark(1500, s, data), true, s + ' 01:00');
  }
  assert.equal(nightness(17 * 60, 'winter', data), 0);
  assert.ok(nightness(19 * 60, 'winter', data) > 0.99);
  assert.equal(nightness(19 * 60, 'summer', data), 0);
  assert.ok(nightness(360, 'spring', data) > 0.3 && nightness(360, 'spring', data) < 0.8);   // first light at 06:00
});

test('the sun rises east at 06:00, peaks south at 13:00 at the season angle, sets west', () => {
  const rise = sunDirection(360, 'spring', data), noon = sunDirection(780, 'spring', data), set = sunDirection(20 * 60, 'spring', data);
  assert.ok(Math.abs(rise.elevation) < 0.01 && rise.dir[0] > 0.99);
  assert.ok(Math.abs(noon.elevation - 55) < 1e-6 && noon.dir[2] > 0.5);
  assert.ok(Math.abs(set.elevation) < 0.01 && set.dir[0] < -0.99);
  assert.ok(Math.abs(sunDirection(780, 'winter', data).elevation - 30) < 1e-6);
  assert.ok(Math.abs(sunDirection(780, 'summer', data).elevation - 68) < 1e-6);
  assert.equal(sunDirection(23 * 60, 'spring', data).up, false);
  for (const m of [400, 700, 900, 1100]) { const d = sunDirection(m, 'autumn', data).dir; assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9); }
});

test('8 moon phases a season, full on day 15, new on day 1', () => {
  assert.equal(moonPhase(15, data).name, 'full'); assert.ok(moonPhase(15, data).light > 0.999);
  assert.equal(moonPhase(1, data).name, 'new'); assert.ok(moonPhase(1, data).light < 0.001);
  const names = new Set(); for (let d = 1; d <= 28; d++) names.add(moonPhase(d, data).name);
  assert.equal(names.size, 8);
  for (let d = 1; d < 15; d++) assert.ok(moonPhase(d + 1, data).light >= moonPhase(d, data).light);   // waxing
  // the full moon is up all night (over the farm pond at midnight), the new moon is not
  assert.ok(moonDirection(1440, 15, data).up && moonDirection(1440, 15, data).light > 0.9);
  assert.equal(moonDirection(1440, 1, data).light, 0);
});

test('time names follow the season dusk', () => {
  assert.equal(timeName(380, 'spring', data), 'dawn');
  assert.equal(timeName(9 * 60, 'spring', data), 'morning');
  assert.equal(timeName(15 * 60, 'spring', data), 'day');
  assert.equal(timeName(18 * 60, 'winter', data), 'evening');
  assert.equal(timeName(18 * 60, 'summer', data), 'day');
  assert.equal(timeName(1500, 'summer', data), 'night');
});
