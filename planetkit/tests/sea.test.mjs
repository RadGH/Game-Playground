// The sea as numbers (js/seawave.js): the Water Kit's waves, the same for the ship and the drawn water (M3.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { waveHG as kitWave } from '../../waterkit/js/bodies.js';
import { waveHG, seaAt, seaKey, frameOfKey, seaLook, toFrame } from '../js/seawave.js';
import { makeEnv } from '../js/sim/env.js';
import { makeMoonGen } from '../js/moongen.js';

const gen = makePlanetGen(BODIES.planet);

test('the sim wave is the Water Kit wave (its own sine, the same sums) to 1e-9 m', () => {
  for (const look of [{ waves: 0.12, wavelength: 9 }, { waves: 0.28, wavelength: 16 }, { waves: 0.45, wavelength: 22 }]) {
    for (let i = 0; i < 400; i++) {
      const x = i * 37.3 - 7000, z = i * 21.1 - 4000, t = i * 0.731;
      const a = waveHG(x, z, t, look, 0.6), b = kitWave(x, z, t, look, 0.6);
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(a[k] - b[k]) < 1e-9);
    }
  }
});

test('the sea surface: a kit sea style, lifted by its swell, waves fade in the shallows; the same every time', () => {
  // a point on the open sea
  let d = null;
  for (let k = 0; k < 500 && !d; k++) { const q = [Math.sin(k * 0.7), Math.cos(k * 1.3), Math.sin(k * 0.3 + 1)], l = Math.hypot(...q), u = q.map(v => v / l); if (gen.heightAt(u, 50) < -60) d = u; }
  assert.ok(d, 'found open sea');
  const s1 = seaAt(gen, d, 12.5), s2 = seaAt(gen, d, 12.5);
  assert.deepEqual(s1, s2);
  assert.ok(['tropical_lagoon', 'temperate_sea', 'northern_sea'].includes(s1.look.id), s1.look.id);
  assert.ok(s1.level >= 0 && s1.level <= 2 * s1.look.waves + 1e-9, 'never below sea level, never over twice the swell');
  // the frame: the point lies in its tile's frame near y = 0 (the sphere bends away slowly)
  const F = frameOfKey(seaKey(d), gen.R), q = toFrame(F, d.map(v => v * gen.R));
  assert.ok(Math.hypot(q[0], q[2]) < 11000 && q[1] <= 0 && q[1] > -100, JSON.stringify(q));   // a ~15 km tile: the sphere drops under 100 m at its corners
  assert.equal(seaLook(gen, seaKey(d)).id, s1.look.id);
  // waves fade in the last 1.5 m of depth
  const shallow = seaAt(gen, d, 12.5, { depth: 0 });
  assert.equal(shallow.level, s1.look.waves);
});

test('the ship floats on the same surface the sea is drawn with', () => {
  const env = makeEnv(BODIES, gen, makeMoonGen(BODIES.moon));
  let d = null;
  for (let k = 0; k < 500 && !d; k++) { const q = [Math.cos(k * 0.9), Math.sin(k * 0.4), Math.cos(k * 0.2 + 2)], l = Math.hypot(...q), u = q.map(v => v / l); if (gen.heightAt(u, 4) < -20) d = u; }
  for (const t of [0, 3.3, 47.1]) assert.equal(env.water('planet', d, t), seaAt(gen, d, t).level);
});
