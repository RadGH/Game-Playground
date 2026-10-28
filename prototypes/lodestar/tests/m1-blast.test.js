// M1 explosions and debris: flat ground (no height anywhere), broken centre, logs, caps, steam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, count, run, matOf, BURN } from './m1-helpers.js';
import { GAS_STEAM } from '../js/world/gas.js';

test('an explosion leaves no height: there is no height field anywhere in the world', () => {
  const w = blank('grass', 128);
  const keys = [...Object.keys(w), ...Object.keys(w.g)];
  assert.ok(!keys.some((k) => /height|elev|altitude|depth|crater/i.test(k)), keys.join(','));
  w.blast(64, 64, 10, 1);
  run(w, 40);
  // still no new keys after a blast
  assert.ok(!Object.keys(w.g).some((k) => /height|elev|altitude|depth/i.test(k)));
});

test('the centre of a blast is broken ground: rubble or scorched, never grass', () => {
  const w = blank('grass', 128);
  w.blast(64, 64, 12, 1);
  const r = 4;
  const ok = count(w, 64 - r, 64 - r, 64 + r, 64 + r, (c, x, y) => (x - 64) ** 2 + (y - 64) ** 2 <= r * r && ['rubble', 'scorched'].includes(matOf(w, c)));
  const all = count(w, 64 - r, 64 - r, 64 + r, 64 + r, (c, x, y) => (x - 64) ** 2 + (y - 64) ** 2 <= r * r);
  assert.equal(ok, all);
  assert.equal(matOf(w, w.g.get(64, 64)), 'rubble');
});

test('a blast flattens trees into burning logs', () => {
  const w = blank('tree', 128);
  w.blast(64, 64, 12, 1);
  const logs = count(w, 56, 56, 72, 72, (c) => matOf(w, c) === 'log');
  const burning = count(w, 56, 56, 72, 72, (c) => (c & BURN) !== 0);
  assert.ok(logs > 200, `logs ${logs}`);
  assert.ok(burning > 50, `burning ${burning}`);
});

test('the debris cap holds under 50 blasts at once (≤ 300 alive, ≤ 80 landings a second)', () => {
  const w = blank('grass', 512);
  for (let k = 0; k < 50; k++) w.blast(40 + (k % 10) * 45, 40 + Math.floor(k / 10) * 90, 14, 2);
  assert.ok(w.debris.alive <= 300, `alive ${w.debris.alive}`);
  assert.ok(w.debris.stats.refused > 0, 'the cap was reached');
  let peak = 0;
  for (let t = 0; t < 400; t++) { w.step(); peak = Math.max(peak, w.debris.alive); }
  assert.ok(peak <= 300);
  assert.ok(w.debris.stats.maxLandingsPerSecond <= 80, `landings ${w.debris.stats.maxLandingsPerSecond}`);
  assert.ok(w.debris.stats.landed > 0);
  assert.equal(w.debris.alive, 0, 'all debris came down');
});

test('odd knob: debris max 37 caps at 37', () => {
  const w = blank('grass', 256, (d) => { d.materials.debris.max = 37; });
  for (let k = 0; k < 10; k++) w.blast(30 + k * 20, 128, 12, 2);
  assert.equal(w.debris.alive, 37);
});

test('hot debris into water hisses into steam; cold debris on grass becomes rubble', () => {
  const w = blank('deep', 128);
  for (let k = 0; k < 10; k++) w.debris.spawn(64 + k * 0.3, 64, 0, 0, 0.2, w.M.id.rubble, true);
  run(w, 30);
  const q = (64 >> 2) * w.g.QW + (64 >> 2);
  assert.ok(w.g.gasDensity[q] > 0, 'steam above the splash');
  assert.equal(w.g.gasKind[q], GAS_STEAM);
  const g2 = blank('grass', 64);
  g2.debris.spawn(20.5, 20.5, 0, 0, 0.1, g2.M.id.rubble, false);
  run(g2, 20);
  assert.equal(matOf(g2, g2.g.get(20, 20)), 'rubble');
});

test('a blast over water throws up steam and leaves the water where it is', () => {
  const w = blank('shallow', 128);
  w.blast(64, 64, 10, 1);
  assert.equal(count(w, 0, 0, 127, 127, (c) => matOf(w, c) !== 'shallow'), 0, 'water does not move or change');
  run(w, 2);
  assert.equal(w.g.gasKind[(64 >> 2) * w.g.QW + (64 >> 2)], GAS_STEAM);
});
