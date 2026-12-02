// Biome Kit weather (js/weather.js, data/weather.json): the nine kinds, smooth changes, one conditions object for the
// whole scene, the seeded forecast (usually right, sometimes wrong), the day's hours, and the farm rules.
//   node --test biomekit/tests/weather.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const WX = await import('../js/weather.js');
const { KINDS, conditionsOf, blendConditions, createWeatherState, sceneTargets, forecast, forecastFor, outlook, weatherAt, farmDay, runFarm, climateOf, normalTempC, seasonOfDay } = WX;
const { WEATHER } = await import('../js/data.js');
const TK = await import('../../treekit/js/weather.js');
const { WEATHER_WIND } = await import('../../treekit/js/wind.js');

const run = (S, secs, dt = 1 / 60) => { let c; for (let t = 0; t < secs - 1e-9; t += dt) c = S.update(dt); return c; };

test('nine kinds, every number in range; a storm is the wettest, darkest and only one with lightning', () => {
  assert.deepEqual([...KINDS].sort(), ['clear', 'cloudy', 'drought', 'fog', 'heatwave', 'rain', 'snow', 'storm', 'windy']);
  for (const k of KINDS) {
    const c = conditionsOf(k);
    for (const n of ['rain', 'snow', 'cloud', 'gloom', 'fog', 'haze', 'heat', 'dust', 'lightning', 'parch']) assert.ok(c[n] >= 0 && c[n] <= 1, `${k}.${n}`);
    assert.ok(c.wind >= 0 && c.wind <= 1.5 && c.light > 0 && c.light <= 1.2, k);
    assert.ok(WEATHER.kinds[k].label && WEATHER.kinds[k].about, `${k} has player words`);
  }
  const by = n => [...KINDS].sort((a, b) => conditionsOf(b)[n] - conditionsOf(a)[n])[0];
  assert.equal(by('rain'), 'storm'); assert.equal(by('gloom'), 'storm'); assert.equal(by('wind'), 'storm');
  assert.equal(by('heat'), 'heatwave'); assert.equal(by('parch'), 'drought'); assert.equal(by('fog'), 'fog'); assert.equal(by('snow'), 'snow');
  assert.deepEqual(KINDS.filter(k => conditionsOf(k).lightning > 0), ['storm']);
  assert.equal(conditionsOf('nonsense').kind, 'clear');
});

test('one source of truth: the Tree Kit names the same kinds with the same wind', () => {
  for (const k of KINDS) {
    assert.ok(TK.WEATHER_KINDS[k], `Tree Kit weather knows ${k}`);
    assert.ok(WEATHER_WIND[k], `Tree Kit wind knows ${k}`);
    assert.equal(WEATHER_WIND[k].strength, conditionsOf(k).wind, `${k}: same wind strength`);
    assert.equal(WEATHER_WIND[k].gust, conditionsOf(k).gust, `${k}: same gusts`);
    for (const v of Object.values(TK.weatherNumbers(k))) assert.ok(v >= 0 && v <= 1);
  }
});

test('changes are smooth: clear → storm over 8 s, no jumps, the same at 30 and 144 frames a second', () => {
  const S = createWeatherState({ kind: 'clear', seconds: 8 });
  S.set('storm');
  let prev = S.update(0), maxStep = 0, flashBefore = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    const c = S.update(1 / 60);
    assert.ok(c.rain >= prev.rain - 1e-9, 'rain only grows on the way to a storm');
    maxStep = Math.max(maxStep, Math.abs(c.rain - prev.rain), Math.abs(c.light - prev.light), Math.abs(c.wind - prev.wind) / 1.5);
    if (t < 4) flashBefore = Math.max(flashBefore, c.lightning);
    prev = { ...c };
  }
  assert.ok(maxStep < 0.01, `largest change in one frame ${maxStep.toFixed(4)}`);
  assert.equal(flashBefore, 0, 'no lightning from a sky still half clear');
  assert.equal(S.kind, 'storm'); assert.equal(S.changing, false);
  const end = S.update(0); for (const n of ['rain', 'wind', 'gloom', 'light', 'lightning']) assert.ok(Math.abs(end[n] - conditionsOf('storm')[n]) < 1e-9, n);
  const a = createWeatherState({ kind: 'clear', seconds: 8 }).set('storm'), b = createWeatherState({ kind: 'clear', seconds: 8 }).set('storm');
  const ca = run(a, 3, 1 / 30), cb = run(b, 3, 1 / 144);
  for (const n of ['rain', 'wind', 'light', 'wet']) assert.ok(Math.abs(ca[n] - cb[n]) < 0.02, `${n} ${ca[n]} vs ${cb[n]}`);
});

test('a change mid-change starts from where the sky is now (no snap back)', () => {
  const S = createWeatherState({ kind: 'clear', seconds: 8 }).set('storm');
  const mid = { ...run(S, 4) };
  S.set('clear');
  const after = S.update(1 / 60);
  for (const n of ['rain', 'wind', 'light', 'gloom']) assert.ok(Math.abs(after[n] - mid[n]) < 0.01, `${n}: ${mid[n]} → ${after[n]}`);
  const c = run(S, 9); assert.ok(c.rain < 1e-9 && S.kind === 'clear');
  assert.ok(Math.abs(blendConditions(conditionsOf('clear'), conditionsOf('rain'), 0.5).rain - 0.3) < 1e-9);
});

test('the ground: rain soaks in and dries slowly, snow settles only when cold and melts, drought parches and rain heals it', () => {
  const S = createWeatherState({ kind: 'rain', seconds: 0 });
  const wet = run(S, 60).wet; assert.ok(wet > 0.6, `a minute of rain: wet ${wet}`);
  S.set('clear', { seconds: 0 }); const dried = run(S, 30).wet; assert.ok(dried < wet && dried > 0.3, 'dries slowly');
  assert.ok(run(S, 400).wet < 0.02);
  const cold = createWeatherState({ kind: 'snow', seconds: 0, baseTempC: -2 }), warm = createWeatherState({ kind: 'snow', seconds: 0, baseTempC: 9 });
  assert.ok(run(cold, 50).snowCover > 0.8, 'settles in the cold'); assert.equal(run(warm, 50).snowCover, 0, 'melts as it lands when warm');
  cold.set('heatwave', { seconds: 0 }); assert.ok(run(cold, 60).snowCover < 0.2, 'a hot day melts it');
  const D = createWeatherState({ kind: 'drought', seconds: 0, dryness: 0 });
  const dry = run(D, 90).dryness; assert.ok(dry > 0.9, `drought dries: ${dry}`);
  D.set('rain', { seconds: 0 }); assert.ok(run(D, 60).dryness < 0.2, 'rain greens it again');
  assert.ok(run(createWeatherState({ kind: 'storm', seconds: 0 }), 90).puddles > 0.5, 'puddles in a storm');
});

test('one conditions object drives every part of the scene the same way', () => {
  const S = createWeatherState({ kind: 'clear', seconds: 0 }), clearT = sceneTargets(run(S, 5));
  S.set('storm', { seconds: 0 }); const c = run(S, 60), T = sceneTargets(c);
  assert.equal(T.trees.wet, T.ground.wet); assert.equal(T.ground.wet, T.grass.wet); assert.equal(T.trees.wet, c.wet);
  assert.equal(T.wind.strength, conditionsOf('storm').wind);
  assert.equal(T.precip.rain, 1); assert.equal(T.precip.lightning, 1);
  assert.ok(T.light.sun < clearT.light.sun * 0.5 && T.light.hemi < clearT.light.hemi, 'overcast dims the light');
  assert.ok(T.light.fogFar < clearT.light.fogFar && T.light.shadow < clearT.light.shadow, 'the far land fades, shadows soften');
  assert.ok(T.sky.clouds > 0.9 && T.sky.gloom > 0.8);
  const F = createWeatherState({ kind: 'fog', seconds: 0 }); const fT = sceneTargets(run(F, 5));
  assert.ok(fT.light.fogFar < 0.25 && fT.light.fogNear < 0.1, 'fog closes in');
  const H = createWeatherState({ kind: 'heatwave', seconds: 0 }); const hT = sceneTargets(run(H, 5));
  assert.ok(hT.light.warmth > 0.5 && hT.sky.haze > 0.5 && hT.light.heat === 1, 'heat haze, warm light');
  const N = createWeatherState({ kind: 'snow', seconds: 0, baseTempC: -4 }); const nT = sceneTargets(run(N, 60));
  assert.equal(nT.trees.snow, nT.ground.snow); assert.ok(nT.grass.height < 0.5, 'snow buries the grass'); assert.equal(nT.debris, 'spindrift');
  const Dr = createWeatherState({ kind: 'drought', seconds: 0 }); const dT = sceneTargets(run(Dr, 90));
  assert.equal(dT.trees.dry, dT.grass.dry); assert.ok(dT.grass.dry > 0.9); assert.equal(dT.debris, 'dust');
  // the same seed / kind / time → byte-identical targets (nothing random in the scene's numbers)
  const again = createWeatherState({ kind: 'clear', seconds: 0 }); again.set('storm', { seconds: 0 });
  assert.deepEqual(sceneTargets(run(again, 60)), T);
});

test('forecast: same seed → same year; any start day agrees; another seed differs', () => {
  const a = forecast({ biome: 'meadow', seed: 5, days: 60 }), b = forecast({ biome: 'meadow', seed: 5, days: 60 });
  assert.deepEqual(a, b);
  const c = forecast({ biome: 'meadow', seed: 5, days: 30, startDay: 20 });
  for (const d of c.days.filter(d => d.day < 60)) assert.deepEqual(d, a.days.find(x => x.day === d.day), `day ${d.day}`);
  const o = forecast({ biome: 'meadow', seed: 6, days: 60 });
  assert.ok(o.days.filter((d, i) => d.kind !== a.days[i].kind).length > 10);
  assert.equal(a.days.length, 60); assert.equal(a.days[0].day, 0);
  assert.equal(seasonOfDay(0), 'spring'); assert.equal(seasonOfDay(28), 'summer'); assert.equal(seasonOfDay(84), 'winter'); assert.equal(seasonOfDay(112), 'spring');
});

test('forecast: usually right (≈ 84 % a day ahead), less often further out; when wrong it names a look-alike', () => {
  let right = 0, n = 0; const leads = Array(7).fill(0);
  for (let seed = 1; seed <= 20; seed++) {
    const y = forecast({ biome: 'temperate_deciduous', seed, days: 112 });
    for (const d of y.days) {
      n++; if (d.forecast.right) right++;
      else assert.ok(WEATHER.kinds[d.kind].confusedWith.includes(d.forecast.kind), `${d.kind} mistaken for ${d.forecast.kind}`);
      assert.ok(d.forecast.sure > 0.3 && d.forecast.sure < 1);
    }
    for (let today = 0; today < 100; today += 3) outlook(y, today, 7).forEach((f, i) => { if (f.right) leads[i]++; });
  }
  const acc = right / n; assert.ok(acc > 0.79 && acc < 0.89, `a day ahead: ${(acc * 100).toFixed(1)} %`);
  assert.ok(acc < 1, 'sometimes wrong');
  assert.ok(leads[0] > leads[3] && leads[3] > leads[6], `further out is less often right: ${leads}`);
  const f = forecastFor({ seed: 1, day: 3, kind: 'rain', lead: 1 }); assert.deepEqual(f, forecastFor({ seed: 1, day: 3, kind: 'rain', lead: 1 }));
});

test('accuracyBonus: every lead more often right by the bonus; the weather itself never changes; capped; a right one stays right', () => {
  const tally = bonus => {
    const leads = [0, 0, 0], n = [0, 0, 0];
    for (let seed = 1; seed <= 20; seed++) {
      const y = forecast({ biome: 'temperate_mixed', seed, days: 112, accuracyBonus: bonus });
      assert.equal(y.accuracyBonus, bonus);
      for (let today = 0; today < 108; today++) outlook(y, today, 3).forEach((f, i) => { n[i]++; if (f.right) leads[i]++; });
    }
    return leads.map((r, i) => r / n[i]);
  };
  const base = tally(0), plus = tally(0.1);
  WEATHER.forecast.accuracy.slice(0, 3).forEach((a, i) => {
    assert.ok(Math.abs(base[i] - a) < 0.03, `lead ${i + 1}: ${base[i]} ≈ ${a}`);
    assert.ok(Math.abs(plus[i] - (a + 0.1)) < 0.03, `lead ${i + 1} +0.10: ${plus[i]} ≈ ${a + 0.1}`);
  });
  const a = forecast({ biome: 'temperate_mixed', seed: 9, days: 112 }), b = forecast({ biome: 'temperate_mixed', seed: 9, days: 112, accuracyBonus: 0.1 });
  assert.deepEqual(a.days.map(d => [d.kind, d.tempC, d.rainMm]), b.days.map(d => [d.kind, d.tempC, d.rainMm]), 'same weather');
  a.days.forEach((d, i) => { if (d.forecast.right) assert.ok(b.days[i].forecast.right, `day ${i}: a bonus never makes a right forecast wrong`); });
  assert.deepEqual(forecastFor({ seed: 1, day: 3, kind: 'rain', lead: 1 }), forecastFor({ seed: 1, day: 3, kind: 'rain', lead: 1, accuracyBonus: 0 }));
  let wrong = 0; for (let d = 0; d < 2000; d++) if (!forecastFor({ seed: 4, day: d, kind: 'rain', lead: 1, accuracyBonus: 5 }).right) wrong++;
  assert.ok(wrong > 0 && wrong < 60, `capped at 99 %: ${wrong} wrong of 2000`);
});

test('forecast follows the climate and the seasons: snow only when cold, droughts after dry spells, wet places rain more', () => {
  const count = (biome, season, kind) => { let c = 0; for (let s = 1; s <= 15; s++) c += forecast({ biome, seed: s, days: 112 }).days.filter(d => d.season === season && d.kind === kind).length; return c; };
  assert.ok(count('boreal_taiga', 'winter', 'snow') > 100, 'a taiga winter snows');
  assert.equal(count('tropical_rainforest', 'winter', 'snow'), 0, 'never snows in the tropics');
  assert.ok(count('tropical_rainforest', 'spring', 'rain') > 2 * count('sand_desert', 'spring', 'rain'), 'rainforest rains more than desert');
  assert.ok(count('sand_desert', 'summer', 'drought') + count('sand_desert', 'summer', 'heatwave') > count('meadow', 'winter', 'drought') + count('meadow', 'winter', 'heatwave') + 50);
  for (let s = 1; s <= 15; s++) {
    const y = forecast({ biome: 'meadow', seed: s, days: 112 });
    let dry = 6, prev = null;
    for (const d of y.days) {
      if (d.kind === 'snow') assert.ok(d.tempC <= 2 + 3 - WEATHER.kinds.snow.tempC + 0.1, `snow at ${d.tempC} °C`);
      if (d.kind === 'drought' && prev !== 'drought') assert.ok(dry >= 4 || d.day < 6, `a drought after ${dry} dry days`);
      dry = d.rainMm >= 1 ? 0 : dry + 1; prev = d.kind;
      assert.ok(d.lowC <= d.tempC && d.tempC <= d.highC);
      if (['rain', 'storm'].includes(d.kind)) assert.ok(d.rainMm >= WEATHER.kinds[d.kind].rainMm[0]);
      else if (d.kind !== 'snow') assert.equal(d.rainMm, 0);
    }
  }
  const t = climateOf('boreal_taiga'), tr = climateOf('tropical_rainforest');
  assert.ok(normalTempC(t, 98) < normalTempC(t, 42), 'winter is colder than summer'); assert.ok(normalTempC(tr, 98) > normalTempC(t, 42));
  assert.deepEqual(climateOf('no_such_place'), WEATHER.climateDefault);
});

test('a day has hours: morning fog lifts, a storm builds in the afternoon, evenings blend into tomorrow', () => {
  const days = [{ day: 0, kind: 'fog' }, { day: 1, kind: 'storm' }, { day: 2, kind: 'clear' }];
  const y = { seed: 1, days };
  assert.equal(weatherAt(y, 0 + 7 / 24).kind, 'fog'); assert.equal(weatherAt(y, 0 + 13 / 24).kind, 'cloudy');
  const lifting = weatherAt(y, 0 + 10.5 / 24); assert.equal(lifting.from, 'fog'); assert.equal(lifting.to, 'cloudy'); assert.ok(lifting.mix > 0.4 && lifting.mix < 0.6);
  assert.equal(weatherAt(y, 1 + 9 / 24).kind, 'cloudy'); assert.equal(weatherAt(y, 1 + 15 / 24).kind, 'storm'); assert.equal(weatherAt(y, 1 + 20.5 / 24).kind, 'rain');
  // the evening of day 1 (rain) into day 2 (clear): the mix rises steadily across midnight
  let last = -1;
  for (let h = 21; h < 27; h += 0.25) { const w = weatherAt(y, 1 + h / 24); assert.equal(w.to, 'clear'); assert.ok(w.mix >= last - 1e-9, `${h}: ${w.mix}`); last = w.mix; }
});

test('farm rules: rain waters the crops, heat dries the soil, drought slows growth, snow stops it, storms flatten', () => {
  const day = (kind, extra = {}) => ({ day: 1, kind, tempC: 16, lowC: 10, highC: 22, rainMm: 0, ...extra });
  const r = farmDay(day('rain', { rainMm: 8 }), { soil: 0.3 });
  assert.ok(r.watered && r.byRain && r.soil > 0.3); assert.match(r.notes.join(' '), /watered/);
  assert.equal(farmDay(day('rain', { rainMm: 2 }), { soil: 0.3 }).byRain, false, 'a drizzle is not enough');
  const hot = farmDay(day('heatwave'), { soil: 0.5 }), dull = farmDay(day('cloudy'), { soil: 0.5 });
  assert.ok(hot.soil < dull.soil, 'a heatwave dries the soil faster');
  const dryField = farmDay(day('drought'), { soil: 0.15 }), wateredField = farmDay(day('drought'), { soil: 0.15, watered: true });
  assert.ok(dryField.wilting && dryField.growth < wateredField.growth, 'water saves a field in a drought');
  assert.equal(farmDay(day('snow', { tempC: -3, lowC: -6, rainMm: 5 })).growth, 0);
  assert.equal(farmDay(day('snow', { tempC: -3, lowC: -6, rainMm: 5 })).byRain, false, 'snow does not water');
  assert.ok(farmDay(day('clear', { lowC: -2 })).frost);
  assert.ok(farmDay(day('storm', { rainMm: 25 })).damage > 0.1);
  const y = forecast({ biome: 'meadow', seed: 2, days: 40 }), f = runFarm(y, { soil: 0.5 });
  assert.equal(f.length, 40); for (const d of f) assert.ok(d.soil >= 0 && d.soil <= 1 && d.growth >= 0 && d.growth <= 1);
  for (let i = 0; i < f.length; i++) if (y.days[i].rainMm >= WEATHER.farm.waterMm && y.days[i].kind !== 'snow') assert.ok(f[i].watered, `day ${i} rain watered`);
});
