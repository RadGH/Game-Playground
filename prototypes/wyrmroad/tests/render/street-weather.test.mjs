// R6b.3: a street's weather changes its light (lessons rule 109) with the Biome Kit's own numbers, and never fogs the fight.
//   node --test prototypes/wyrmroad/tests/render/street-weather.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherLight, weatherTargets, mixColour, FIGHT_CLEAR, FOG_SPAN } from '../../js/render/street-weather.js';
import { STREET_KITS } from '../../js/render/street-kits.js';
import { KINDS } from '../../../../biomekit/js/weather.js';

const ENV = { sky: null, fog: ['#a8b8a0', 35, 240], hemi: ['#e0e8f0', '#5a5a3a', 1.3], sun: ['#fff0d0', 2.5], sunDir: [-0.5, 0.75, 0.6], lamp: ['#ffb060', 0], exposure: 1.05 };
const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
const sat = h => { const n = parseInt(h.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return Math.max(...c) - Math.min(...c); };

test('a clear street (or none) keeps the theme\'s own light', () => {
  for (const k of [undefined, null, 'clear']) {
    const e = weatherLight(ENV, k);
    assert.deepEqual([e.fog, e.hemi, e.sun, e.exposure], [ENV.fog, ENV.hemi, ENV.sun, ENV.exposure]);
    assert.equal(e.shadow, 1); assert.equal(e.skyK, 1);
  }
});

test('a storm really darkens: weaker sun and sky fill, grey fog, no hard shadows, a darker sky — by the Biome Kit numbers', () => {
  const T = weatherTargets('storm'), e = weatherLight(ENV, 'storm');
  assert.ok(Math.abs(e.sun[1] - ENV.sun[1] * T.light.sun) < 1e-9 && e.sun[1] < ENV.sun[1] * 0.4);
  assert.ok(Math.abs(e.hemi[2] - ENV.hemi[2] * T.light.hemi) < 1e-9 && e.hemi[2] < ENV.hemi[2]);
  assert.ok(sat(e.fog[0]) < sat(ENV.fog[0]), 'the fog greys');
  assert.ok(lum(e.fog[0]) < lum(ENV.fog[0]), 'storm grey is darker');
  assert.ok(e.shadow < 0.05 && e.skyK < 0.8 && e.exposure < ENV.exposure);
  assert.ok(e.fog[2] < ENV.fog[2], 'the fog comes nearer');
});

test('fog and snow tint: fog greys and comes near, snow turns the fog pale and the sun cool', () => {
  const f = weatherLight(ENV, 'fog'), s = weatherLight(ENV, 'snow');
  assert.ok(f.fog[2] < ENV.fog[2] * 0.5 && sat(f.fog[0]) < sat(ENV.fog[0]));
  assert.ok(lum(s.fog[0]) > lum(weatherLight(ENV, 'cloudy').fog[0]), 'snow fog is paler than cloudy');
  const b = parseInt(s.sun[0].slice(5), 16), r = parseInt(s.sun[0].slice(1, 3), 16);
  assert.ok(b - r > parseInt(ENV.sun[0].slice(5), 16) - parseInt(ENV.sun[0].slice(1, 3), 16), 'a cooler sun');
  const h = weatherLight(ENV, 'heatwave');
  assert.ok(parseInt(h.sun[0].slice(5), 16) < parseInt(ENV.sun[0].slice(5), 16), 'a heatwave warms the sun');
});

test('every kind, every street: the fight on the road is never fogged (lessons 75) and amount scales the change', () => {
  for (const k of KINDS) for (const env of [ENV, { ...ENV, fog: ['#1a2238', 22, 200] }, { ...ENV, fog: ['#2a0a0e', 14, 110] }]) {
    const e = weatherLight(env, k);
    assert.ok(e.fog[1] >= Math.min(env.fog[1], FIGHT_CLEAR) - 1e-9, `${k}: fog starts past the fight`);
    assert.ok(e.fog[2] >= e.fog[1] + FOG_SPAN - 1e-9, `${k}: a long fall-off`);
    assert.ok(e.hemi[2] > 0.5 && e.sun[1] > 0.2, `${k}: never black`);
  }
  const half = weatherLight(ENV, 'storm', { amount: 0.5 }), full = weatherLight(ENV, 'storm');
  assert.ok(half.sun[1] > full.sun[1] && half.sun[1] < ENV.sun[1]);
  for (const [id, S] of Object.entries(STREET_KITS)) if (S.weather) {
    assert.ok(KINDS.includes(S.weather), `${id}: ${S.weather} is a Biome Kit weather kind`);
    assert.ok(S.weatherK == null || (S.weatherK > 0 && S.weatherK <= 1), `${id}: weatherK 0..1`);
  }
  for (const id of ['belltower', 'gallows', 'abbey_wraith', 'highpass']) assert.ok(STREET_KITS[id].weather, `${id} has its weather`);
});

test('mixColour', () => {
  assert.equal(mixColour('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixColour('#102030', '#ffffff', 0), '#102030');
  assert.equal(mixColour('red', '#ffffff', 0.5), 'red');
});
