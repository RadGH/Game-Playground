// R320 (2026-12-12, owner: "The dirtbike and bicycle are super weak. Dirtbikes can go up steep hills but in this game
// they struggle at just 10 degree incline. I can walk faster than the bicycle."): the two-wheelers' climbing and speed
// targets on straight slopes (tools/climb.mjs, a 6 m rounded toe, full throttle, no steering).
//   node --test drivekit/tests/r320.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { topSpeed, climb } from '../tools/climb.mjs';
import { WALKER_SPEEDS } from '../../realmkit/js/controls.js';

const RUN = WALKER_SPEEDS.run * 3.6;            // Realm Kit's walker runs at 30.6 km/h
const f = n => n.toFixed(1);

test('bicycle: faster than a runner on the flat, a quick spin-up, 10° at ≥ 10 km/h, 15° slowly', async () => {
  const t = await topSpeed('bicycle', { surface: 'paved', mark: RUN });
  assert.ok(t.top >= 35 && t.top <= 44, `top speed on a flat road ${f(t.top)} km/h (35–44)`);
  assert.ok(t.top > RUN + 4, `clearly faster than running (${f(t.top)} vs ${f(RUN)} km/h)`);
  assert.ok(t.tMark !== null && t.tMark < 10, `passes running speed within 10 s (${t.tMark && f(t.tMark)} s)`);
  const g = await topSpeed('bicycle', { surface: 'grass', mark: 20 });
  assert.ok(g.tMark < 4.5, `0 → 20 km/h on grass in under 4.5 s (${f(g.tMark)} s)`);
  const c5 = await climb('bicycle', 5, { surface: 'grass' });
  assert.ok(c5.made && c5.steady > RUN / 2, `5° (8.7 %) at ${f(c5.steady)} km/h`);
  for (const s of ['paved', 'grass']) {
    const c10 = await climb('bicycle', 10, { surface: s });
    assert.ok(c10.made && !c10.fell && c10.steady >= 10, `10° (17.6 %) on ${s}: steady ${f(c10.steady)} km/h (≥ 10)`);
    const c15 = await climb('bicycle', 15, { surface: s });
    assert.ok(c15.made && !c15.fell && c15.steady >= 4, `15° (26.8 %) on ${s}: steady ${f(c15.steady)} km/h (slowly, ≥ 4)`);
  }
});

test('motorbike: 85–100 km/h on the flat, ≥ 15 km/h up 20° from rest, 30° from rest and from a short run-up', async () => {
  const t = await topSpeed('motorbike', { surface: 'paved', mark: 60 });
  assert.ok(t.top >= 85 && t.top <= 100, `top speed ${f(t.top)} km/h (85–100)`);
  for (const s of ['dirt', 'grass']) {
    const c20 = await climb('motorbike', 20, { surface: s });
    assert.ok(c20.made && !c20.fell && c20.steady >= 15, `20° (36 %) from rest on ${s}: steady ${f(c20.steady)} km/h (≥ 15)`);
    assert.ok(c20.wheelie < 15, `no wheelie on 20° ${s} (${f(c20.wheelie)}°)`);
    const c30 = await climb('motorbike', 30, { surface: s, runup: 20 });
    assert.ok(c30.made && !c30.fell && c30.slow >= 10, `30° (58 %) from a 20 m run-up on ${s}: never below ${f(c30.slow)} km/h (≥ 10)`);
    const c30r = await climb('motorbike', 30, { surface: s });
    assert.ok(c30r.made && !c30r.fell, `30° from rest on ${s} (${f(c30r.steady)} km/h)`);
  }
});
