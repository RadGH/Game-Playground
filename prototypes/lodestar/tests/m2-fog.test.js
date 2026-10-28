// Fog of war rules (PLAN §0.10): three states from sensor range; smoke and darkness block sight; seen stays seen.
// M2 wrote these against its stand-in; since M3 the rule lives in the sim (js/world/fog.js, worked out in the
// worker every balance.sight.every ticks) and these tests point there. Same rules, same assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sightAt, FOG_NEVER, FOG_SEEN, FOG_LIVE, createFog } from '../js/world/fog.js';
import { createGrid } from '../js/world/grid.js';
import { loadData } from '../tools/lib-data.mjs';
import { createSim } from '../js/sim/index.js';

const data = loadData();
const sight = { ...data.balance.sight, close: 0 };

function field(q = 64) {
  const g = createGrid(q * 4, q * 4);
  return { g, fog: createFog(g, { rules: { gas: { blindAt: sight.smokeBlocks } } }) };
}
const live = (f, qx, qy) => f.g.fog[qy * f.g.QW + qx];

test('outside every sensor circle a cell is never live; inside (clear, daytime) it is', () => {
  const f = field();
  f.fog.update([{ x: 128, y: 128, r: 40 }], { daylight: 255, sight });
  for (let qy = 0; qy < 64; qy++) for (let qx = 0; qx < 64; qx++) {
    const d = Math.hypot(qx * 4 + 2 - 128, qy * 4 + 2 - 128);
    assert.equal(live(f, qx, qy), d <= 40 ? FOG_LIVE : FOG_NEVER, `q ${qx},${qy} d ${d.toFixed(1)}`);
  }
});

test('smoke over a cell hides it — even a lit one at noon', () => {
  const f = field(); const q = 32 * 64 + 32;
  f.g.gasDensity[q] = sight.smokeBlocks; f.g.light[q] = 255;
  f.fog.update([{ x: 128, y: 128, r: 60 }], { daylight: 255, sight });
  assert.notEqual(f.g.fog[q], FOG_LIVE);
  assert.equal(f.g.fog[q + 1], FOG_LIVE, 'the cell beside it is clear');
  f.g.gasDensity[q] = sight.smokeBlocks - 1;
  f.fog.update([{ x: 128, y: 128, r: 60 }], { daylight: 255, sight });
  assert.equal(f.g.fog[q], FOG_LIVE, 'thin smoke does not blind');
});

test('at night only lit spots are live; seen stays seen (greyed), never back to static', () => {
  const f = field();
  f.fog.update([{ x: 128, y: 128, r: 60 }], { daylight: 255, sight });
  const lit = 30 * 64 + 30, dark = 34 * 64 + 34;
  f.g.light[lit] = sight.litAbove;
  f.fog.update([{ x: 128, y: 128, r: 60 }], { daylight: sight.darkBelow - 1, sight });
  assert.equal(f.g.fog[lit], FOG_LIVE);
  assert.equal(f.g.fog[dark], FOG_SEEN, 'dark ground inside the circle is seen-before, not live');
  f.fog.update([], { daylight: 255, sight });
  assert.equal(f.g.fog[lit], FOG_SEEN, 'out of every circle: remembered');
});

test('odd knobs: smokeBlocks 37, litAbove 201 and darkBelow 9 are what the rule reads', () => {
  const s2 = { smokeBlocks: 37, darkBelow: 9, litAbove: 201, close: 0 };
  assert.equal(sightAt({ inSensor: true, gas: 36, light: 0, daylight: 255 }, s2), true);
  assert.equal(sightAt({ inSensor: true, gas: 37, light: 0, daylight: 255 }, s2), false);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 200, daylight: 8 }, s2), false);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 201, daylight: 8 }, s2), true);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 0, daylight: 9 }, s2), true, 'daylight 9 is not night when darkBelow is 9');
  assert.equal(sightAt({ inSensor: false, gas: 0, light: 255, daylight: 255 }, s2), false);
  assert.equal(sightAt({ inSensor: true, close: true, gas: 255, light: 0, daylight: 0 }, s2), true, 'a sensor always sees its own close ring');
});

test('in the sim: the HQ sensor makes its circle live by day, nothing outside it, and the fog is the world field', () => {
  const sim = createSim(data, { seed: 5, size: 'small' });
  const g = sim.world.g, hq = sim.world.meta.hq, r = data.buildings.list.find((b) => b.id === 'hq').sight;
  let inside = 0;
  for (let q = 0; q < g.fog.length; q++) {
    const x = (q % g.QW) * 4 + 2, y = Math.floor(q / g.QW) * 4 + 2;
    const d = Math.hypot(x - hq.x, y - hq.y);
    if (d > r + 4) assert.notEqual(g.fog[q], FOG_LIVE, `live outside radius at ${x},${y}`);
    if (g.fog[q] === FOG_LIVE) inside++;
  }
  assert.ok(inside > 1000, 'most of the sensor circle is live by day');
  // thick smoke inside the circle: after the next fog pass that spot is not live
  sim.smoke(hq.x + 60, hq.y, 12);
  for (let i = 0; i < data.balance.sight.every; i++) sim.step();
  assert.notEqual(g.fog[g.qIdx(hq.x + 60, hq.y)], FOG_LIVE, 'smoke hides it');
});
