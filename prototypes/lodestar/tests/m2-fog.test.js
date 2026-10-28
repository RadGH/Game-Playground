// M2 fog of war rules (PLAN §0.10): three states from sensor range; smoke and darkness block sight; seen stays seen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { updateFog, sightAt, FOG_NEVER, FOG_SEEN, FOG_LIVE } from '../js/console/stub/fog.js';
import { createStubSim } from '../js/console/stub/world.js';

const root = new URL('../', import.meta.url);
const data = JSON.parse(readFileSync(new URL('data/console.json', root)));
const sight = data.sight;

function field(q = 64) { return { qw: q, qh: q, gas: new Uint8Array(q * q), light: new Uint8Array(q * q), fog: new Uint8Array(q * q) }; }

test('outside every sensor circle a cell is never live; inside (clear, daytime) it is', () => {
  const f = field();
  updateFog(f.fog, { ...f, sensors: [{ x: 128, y: 128, r: 40 }], daylight: 255 }, sight);
  for (let qy = 0; qy < 64; qy++) for (let qx = 0; qx < 64; qx++) {
    const d = Math.hypot(qx * 4 + 2 - 128, qy * 4 + 2 - 128);
    assert.equal(f.fog[qy * 64 + qx], d <= 40 ? FOG_LIVE : FOG_NEVER, `q ${qx},${qy} d ${d.toFixed(1)}`);
  }
});

test('smoke over a cell hides it — even a lit one at noon', () => {
  const f = field(); const q = 32 * 64 + 32;
  f.gas[q] = sight.smokeBlocks; f.light[q] = 255;
  updateFog(f.fog, { ...f, sensors: [{ x: 128, y: 128, r: 60 }], daylight: 255 }, sight);
  assert.notEqual(f.fog[q], FOG_LIVE);
  assert.equal(f.fog[q + 1], FOG_LIVE, 'the cell beside it is clear');
  f.gas[q] = sight.smokeBlocks - 1;
  updateFog(f.fog, { ...f, sensors: [{ x: 128, y: 128, r: 60 }], daylight: 255 }, sight);
  assert.equal(f.fog[q], FOG_LIVE, 'thin smoke does not');
});

test('at night only lit cells are seen; a seen cell is remembered (seen-before), never forgotten', () => {
  const f = field(); const lit = 32 * 64 + 32, dark = 32 * 64 + 40;
  f.light[lit] = 255;
  const p = { ...f, sensors: [{ x: 128, y: 128, r: 60 }] };
  updateFog(f.fog, { ...p, daylight: 255 }, sight);
  assert.equal(f.fog[dark], FOG_LIVE);
  updateFog(f.fog, { ...p, daylight: sight.darkBelow - 1 }, sight);
  assert.equal(f.fog[lit], FOG_LIVE); assert.equal(f.fog[dark], FOG_SEEN);
  updateFog(f.fog, { ...p, sensors: [], daylight: 255 }, sight);
  assert.equal(f.fog[lit], FOG_SEEN, 'no sensor any more: last picture'); assert.equal(f.fog[dark], FOG_SEEN);
});

test('sight thresholds are the data values (odd knob)', () => {
  const s = { smokeBlocks: 37, darkBelow: 13, litAbove: 201 };
  assert.equal(sightAt({ inSensor: true, gas: 36, light: 0, daylight: 255 }, s), true);
  assert.equal(sightAt({ inSensor: true, gas: 37, light: 0, daylight: 255 }, s), false);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 200, daylight: 12 }, s), false);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 201, daylight: 12 }, s), true);
  assert.equal(sightAt({ inSensor: true, gas: 0, light: 0, daylight: 13 }, s), true);
});

test('stand-in world: nothing beyond the HQ sensor radius is ever live, and the forest fire\'s smoke blinds the sensor', () => {
  const sim = createStubSim({ seed: 11, cells: 1024, consoleData: data });
  for (let i = 0; i < 400; i++) sim.step();
  const { fog, gas, qw } = sim.peek(); const hq = sim.map.hq, r = data.sight.hqSensorRadius;
  let live = 0, smoked = 0;
  for (let q = 0; q < fog.length; q++) {
    const x = (q % qw) * 4 + 2, y = Math.floor(q / qw) * 4 + 2;
    if (Math.hypot(x - hq.x, y - hq.y) > r) assert.notEqual(fog[q], FOG_LIVE, `live outside radius at ${x},${y}`);
    if (fog[q] === FOG_LIVE) live++;
    if (gas[q] >= sight.smokeBlocks && Math.hypot(x - hq.x, y - hq.y) < r - 4) { smoked++; assert.notEqual(fog[q], FOG_LIVE); }
  }
  assert.ok(live > 1000, 'most of the sensor circle is live by day');
  assert.ok(smoked > 0, 'the fire puts thick smoke inside sensor range');
});

test('the stand-in world is pure and repeatable: same seed = same picture and fields', () => {
  const a = createStubSim({ seed: 5, cells: 1024, consoleData: data }), b = createStubSim({ seed: 5, cells: 1024, consoleData: data });
  for (let i = 0; i < 120; i++) { a.step(); b.step(); }
  assert.deepEqual(a.map.cells, b.map.cells); assert.deepEqual(a.peek().gas, b.peek().gas); assert.deepEqual(a.peek().fog, b.peek().fog);
  for (const f of ['js/console/stub/world.js', 'js/console/stub/fog.js', 'js/console/stub/materials.js']) {
    const src = readFileSync(new URL(f, root), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /Math\.random|Date\.|performance\.now|document\.|window\.|fetch\(/, `${f} must stay pure (§4.3)`);
  }
});

test('commands get plain-word refusals from the stand-in (the console never changes game state itself)', () => {
  const sim = createStubSim({ seed: 3, cells: 1024, consoleData: data });
  sim.step();
  sim.send({ t: 'drawWall', base: 'home', pts: [[1, 1], [9, 9]], closed: false });
  const fr = sim.step();
  const r = fr.events.find(e => e.e === 'refused');
  assert.ok(r && r.cmd === 'drawWall' && r.why.length > 10);
  sim.send({ t: 'build', base: 'home', type: null, x: 1, y: 1, rot: 0 });
  const paused = sim.flush();
  assert.equal(paused.tick, sim.tick, 'answering while paused does not move time');
  assert.ok(paused.events.some(e => e.e === 'refused' && e.cmd === 'build'));
});
