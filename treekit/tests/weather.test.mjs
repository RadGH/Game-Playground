// Tree Kit — the ONE weather's pure side (js/weather.js) and that the drawing side (js/weather-fx.js) is wired the way
// its notes say: wetness soaks in and dries out, puddles fill flat low ground first, the three quality tiers really get
// cheaper, lightning flashes then lights the land a moment later, and both Tree Kit and Oathwild draw it from one file.
//   node --test treekit/tests/weather.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const W = await import('../js/weather.js');
const kit = await import('../js/kit.js');
const { easeWetness, wetTarget, puddleMask, puddleField, WEATHER_QUALITY, QUALITY_NAMES, qualityTier, weatherNumbers, WEATHER_KINDS, flashAt, bumpAt, createLightning, rainVelocity } = W;
const run = (wet, rain, secs, step = 0.1) => { for (let t = 0; t < secs; t += step) wet = easeWetness(wet, rain, step); return wet; };

test('wetness: soaks in over about half a minute of hard rain, a drizzle soaks less, dries over a few minutes', () => {
  assert.equal(easeWetness(0, 0, 10), 0, 'dry stays dry');
  const storm30 = run(0, 1, 30), storm10 = run(0, 1, 10);
  assert.ok(storm10 > 0.3 && storm10 < storm30, `10 s of storm ${storm10}`);
  assert.ok(storm30 > 0.95, `30 s of storm soaks it: ${storm30}`);
  const drizzle = run(0, 0.15, 120);
  assert.ok(Math.abs(drizzle - wetTarget(0.15)) < 1e-6 && drizzle < 0.6, `a drizzle settles lower: ${drizzle}`);
  assert.ok(run(0, 0.2, 10) < run(0, 1, 10), 'harder rain soaks faster');
  const after60 = run(1, 0, 60), after200 = run(1, 0, 200);
  assert.ok(after60 > 0.6 && after60 < 0.75, `still wet a minute after: ${after60}`);
  assert.equal(after200, 0, 'dry after ~3 minutes');
  for (const [w, r, dt] of [[0, 1, 100], [1, 0, 1000], [0.5, 0.5, -3], [2, 9, 1]]) { const v = easeWetness(w, r, dt); assert.ok(v >= 0 && v <= 1, `${w},${r},${dt} → ${v}`); }
});

test('puddles: none on dry ground, they spread as it soaks, only on flat ground, dips first', () => {
  const spots = []; for (let x = -60; x < 60; x += 1.3) for (let z = -60; z < 60; z += 1.7) spots.push([x, z]);
  const cover = (wet, flat = 1, low = 0) => spots.reduce((s, [x, z]) => s + puddleMask(x, z, wet, flat, low), 0) / spots.length;
  assert.equal(cover(0), 0); assert.equal(cover(0.25), 0, 'damp ground has no puddles yet');
  const c5 = cover(0.6), c1 = cover(1);
  assert.ok(c5 > 0 && c5 < c1, `half wet ${c5} < soaked ${c1}`);
  assert.ok(c1 > 0.05 && c1 < 0.45, `soaked: puddles over part of the ground, not all (${c1})`);
  assert.equal(cover(1, 0), 0, 'a slope sheds its water');
  assert.ok(cover(1, 1, 1) > c1, 'a dip fills sooner');
  for (const [x, z] of spots.slice(0, 200)) { const f = puddleField(x, z); assert.ok(f >= 0 && f <= 1); }
});

test('the three quality tiers: Low (phones) draws least and reflects nothing; High mirrors; every tier is complete', () => {
  assert.deepEqual(QUALITY_NAMES, ['low', 'medium', 'high']);
  const L = WEATHER_QUALITY.low, M = WEATHER_QUALITY.medium, H = WEATHER_QUALITY.high;
  assert.equal(L.reflect, 'none'); assert.equal(M.reflect, 'sky'); assert.equal(H.reflect, 'mirror');
  assert.equal(L.splashes + L.crowns + L.spray + L.farDrops, 0, 'no splashes, crowns, spray or far rain on Low');
  for (const k of ['rainDrops', 'farDrops', 'splashes', 'crowns', 'spray', 'drips', 'ground']) assert.ok(L[k] <= M[k] && M[k] <= H[k], `${k} grows with quality`);
  for (const t of [L, M, H]) assert.deepEqual(Object.keys(t).sort(), Object.keys(H).sort());
  assert.ok(H.mirrorScale > 0 && H.mirrorScale <= 0.5, 'the mirror is drawn at half size or less');
  assert.equal(qualityTier(2), 'low'); assert.equal(qualityTier(0), 'high'); assert.equal(qualityTier('1'), 'medium'); assert.equal(qualityTier('nonsense'), 'medium');
});

test('weather kinds: a storm is the wettest and darkest and the only one with lightning; the rain slider wins', () => {
  for (const k of Object.keys(WEATHER_KINDS)) { const n = weatherNumbers(k); for (const v of Object.values(n)) assert.ok(v >= 0 && v <= 1, k); }
  const s = weatherNumbers('storm'), r = weatherNumbers('rain'), c = weatherNumbers('clear');
  assert.ok(s.rain > r.rain && s.gloom > r.gloom && s.haze > r.haze);
  assert.equal(c.rain, 0); assert.ok(s.lightning > 0 && r.lightning === 0);
  const cloudyRain = weatherNumbers('cloudy', { rain: 0.8 });
  assert.equal(cloudyRain.rain, 0.8); assert.ok(cloudyRain.gloom > weatherNumbers('cloudy').gloom, 'heavy rain darkens any sky');
  assert.equal(weatherNumbers('storm', { rain: 0 }).rain, 0);
});

test('lightning: the sky flickers first, the land lights a moment later and longer; strikes come in a storm only', () => {
  assert.ok(flashAt(0) > 0.9 && flashAt(0.7) === 0);
  assert.equal(bumpAt(0), 0, 'no light on the land at the very instant of the bolt');
  let peakT = 0, peak = 0; for (let t = 0; t < 2; t += 0.01) if (bumpAt(t) > peak) { peak = bumpAt(t); peakT = t; }
  assert.ok(peakT >= 0.08 && peakT < 0.3 && peak > 0.6, `the land's light peaks at ${peakT.toFixed(2)} s`);
  assert.ok(bumpAt(0.8) > flashAt(0.8), 'the light on the land outlasts the flicker');
  const calm = createLightning({ seed: 3 }); for (let i = 0; i < 2000; i++) calm.update(0.05, 0);
  assert.equal(calm.out.strikes, 0);
  const st = createLightning({ seed: 3 }); for (let i = 0; i < 2400; i++) st.update(0.05, 1);   // two minutes
  assert.ok(st.out.strikes >= 6 && st.out.strikes <= 30, `${st.out.strikes} strikes in two minutes of storm`);
});

test('rain leans downwind, harder in a gale', () => {
  const v1 = rainVelocity({ dirX: 1, dirZ: 0, strength: 0.3, gust: 0.4 }), v2 = rainVelocity({ dirX: 1, dirZ: 0, strength: 1.3, gust: 0.9 });
  assert.ok(v1.x > 0 && v2.x > v1.x * 3 && v1.y < 0 && v1.z === 0);
});

test('one copy: the kit door offers the weather; the Tree Kit page and Oathwild draw it from js/weather-fx.js; Farhold re-exports it', () => {
  for (const k of ['createWeather', 'createPrecipitation', 'weatherNumbers', 'easeWetness', 'puddleMask', 'WEATHER_QUALITY', 'qualityTier', 'createLightning']) assert.ok(kit[k], k);
  const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(read('../js/page.js'), /createWeather\(/);
  const ow = read('../../prototypes/oathwild/js/client/render/weather.js');
  assert.match(ow, /treekit\/js\/kit\.js/);
  assert.doesNotMatch(ow, /farhold\/js\/rain\.js/, 'Oathwild no longer keeps a second copy of the rain');
  assert.match(read('../../prototypes/farhold/js/rain.js'), /treekit\/js\/weather-fx\.js/);
  // the trees get wet through the wind's spare number (no new uniform, no new shader when it rains)
  assert.match(read('../js/wind.js'), /uTreeSnow\.y/);
});
