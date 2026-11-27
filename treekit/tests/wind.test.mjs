// The ONE wind (js/wind.js): the weather's hook, holding, easing, gusts that ROLL downwind, and the uniforms the shaders
// read. (The shader side is checked in a real browser by tests/game-shots.mjs: the program count stays put — rule 29.)
//   node --test treekit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { createWind, WEATHER_WIND, WIND_PRESETS, WIND_GLSL, applyTreeWind } = await import('../js/wind.js');
const THREE = await import('three');

test('the weather sets the wind by kind; its own numbers win; the wind eases there instead of jumping', () => {
  const w = createWind({ seed: 2, strength: 0.2 });
  w.setFromWeather({ kind: 'storm' });
  assert.equal(w.target.strength, WEATHER_WIND.storm.strength);
  w.update(0.1);
  assert.ok(w.strength > 0.2 && w.strength < 0.5, `eases: ${w.strength}`);
  for (let i = 0; i < 400; i++) w.update(0.05);
  assert.ok(Math.abs(w.strength - 1.35) < 0.01, `arrives: ${w.strength}`);
  w.setFromWeather({ key: 'rain', wind: 0.9, angle: 1 });       // Farhold-style numbers (key + wind) work too
  assert.equal(w.target.strength, 0.9); assert.equal(w.target.gust, WEATHER_WIND.rain.gust); assert.equal(w.target.angle, 1);
});

test('hold pins the wind against the weather (sliders, tests, ?wind=storm) until let go', () => {
  const w = createWind({ seed: 2 });
  w.hold(WIND_PRESETS.storm);
  w.setFromWeather({ kind: 'clear' });
  for (let i = 0; i < 100; i++) w.update(0.05);
  assert.ok(w.strength > 1.3, 'the storm stays');
  w.hold(null); w.setFromWeather({ kind: 'clear' });
  assert.equal(w.target.strength, WEATHER_WIND.clear.strength);
});

test('storm() and back returns to what was set before', () => {
  const w = createWind({ strength: 0.4, gust: 0.3 });
  w.storm(true); assert.equal(w.target.strength, WIND_PRESETS.storm.strength); assert.ok(w.storming);
  w.storm(false); assert.equal(w.target.strength, 0.4); assert.equal(w.target.gust, 0.3);
});

test('gusts roll across the land downwind at the wave speed', () => {
  const w = createWind({ angle: 0, strength: 1, gust: 1, waveSpeed: 10, waveLength: 60 }).now({ angle: 0 });
  w.update(0.01);
  const pushes = []; for (let x = 0; x < 120; x += 5) pushes.push(w.pushAt(x, 0));
  assert.ok(Math.max(...pushes) - Math.min(...pushes) > 0.8, 'strong and weak bands across the land');
  const a = w.pushAt(20, 7);
  for (let i = 0; i < 20; i++) w.update(0.05);                  // one second later …
  assert.ok(Math.abs(w.pushAt(30, 7) - a) < 1e-6, '… the same gust is 10 m further downwind');
  const calm = createWind({ strength: 1, gust: 0 }).now({}); calm.update(0.01);
  assert.equal(calm.pushAt(5, 5), calm.pushAt(70, -30), 'no gusts: the same push everywhere');
});

test('the uniforms carry what is drawn, and the object reads like Farhold\'s wind (dirX / dirZ / strength / gust)', () => {
  const w = createWind({}).now({ angle: Math.PI / 2, strength: 0.7, gust: 0.25 });
  w.update(0.02);
  const u = w.uniforms.uWind.value;
  assert.ok(Math.abs(u.x - w.dirX) < 1e-6 && Math.abs(u.y - w.dirZ) < 1e-6 && Math.abs(u.z - w.strength) < 1e-6 && Math.abs(u.w - w.gust) < 1e-6);
  assert.ok(Math.abs(w.dirZ - 1) < 1e-3, 'PI/2 blows toward +z');
  assert.ok(w.uniforms.uWindWave.value.z > 0, 'the clock runs');
  const r = w.rainVelocity(30); assert.ok(r.z > 3 && r.y === -30, 'rain leans downwind');
});

test('a tree material gets the bend through onBeforeCompile without losing what was there', () => {
  const w = createWind({});
  const m = new THREE.MeshStandardMaterial(); let prev = 0;
  m.onBeforeCompile = () => { prev++; };
  applyTreeWind(m, w);
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '' };
  m.onBeforeCompile(shader, null);
  assert.equal(prev, 1);
  assert.equal(shader.uniforms.uWind, w.uniforms.uWind, 'the SAME uniform object (changing the wind rebuilds nothing)');
  assert.match(shader.vertexShader, /owTreeBend\(transformed, aSway, aWind/);
  assert.match(m.customProgramCacheKey(), /tk-wind/);
  assert.match(WIND_GLSL, /float owWindPush\(vec2 xz\)/);
});
