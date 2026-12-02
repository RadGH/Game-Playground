// B2 — the farm's weather on the Biome Kit (PLAN §2.4): forecast honesty over 20 seeded years matches the kit's accuracy
// (± 3 %), with and without the radio mast + lookout bonus; the fixups hold; a real winter and warm summers on 5 seeds;
// the words for the TV / radio / journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearWeather, farmOutlook, forecastBonus, waters, weatherView, forecastLines, sorryLine, lightningPlan, rodProtects, fruitTreesCanBeStruck, dayKind, YEAR_DAYS } from '../../js/sim/weather-day.js';
import { WEATHER as KIT } from '../../../../biomekit/js/data.js';
import { data, withTune } from './helpers.mjs';

// all eight festivals (§2.20: Fridays 12 and 26 of every season) — data/festivals.json fills in over the rounds
const FEST = Object.fromEntries(['spring', 'summer', 'autumn', 'winter'].flatMap(s => [12, 26].map(d => [`${s}_${d}`, { season: s, day: d, never: ['storm'] }])));
const D = { ...data, festivals: { ...data.festivals, ...FEST } };
const cache = new Map();
const yearOf = (seed, bonus = 0, d = D) => y => { const k = `${seed}:${y}:${bonus}:${d === D}`; if (!cache.has(k)) cache.set(k, yearWeather({ seed, year: y, bonus, data: d })); return cache.get(k); };

test('forecast honesty over 20 seeded years: the kit accuracy ± 3 % for each of the 3 days (fixups never make it wrong)', () => {
  for (const bonus of [0, 0.05, 0.1]) {
    const right = [0, 0, 0], n = [0, 0, 0];
    for (let seed = 1; seed <= 20; seed++) {
      const get = yearOf(seed, bonus);
      for (let day = 0; day < YEAR_DAYS; day++) farmOutlook(get, 1, day, 3).forEach((r, i) => { n[i]++; if (r.right) right[i]++; });
    }
    KIT.forecast.accuracy.slice(0, 3).forEach((a, i) => {
      const got = right[i] / n[i];
      assert.ok(Math.abs(got - Math.min(0.99, a + bonus)) <= 0.03, `bonus ${bonus}, ${i + 1} day(s) ahead: ${(got * 100).toFixed(1)} % vs ${((a + bonus) * 100).toFixed(0)} %`);
    });
  }
});

test('fixups hold on 20 years: spring 1 clear, no rain days 1–3, no storm on a festival, the Ice Derby lake frozen', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const y = yearOf(seed)(1);
    assert.equal(y.days[0].kind, 'clear');
    for (let i = 0; i < 3; i++) { assert.equal(y.days[i].rainMm, 0, `seed ${seed} day ${i + 1}`); assert.ok(!['rain', 'storm', 'snow'].includes(y.days[i].kind)); assert.equal(waters(y.days[i], D), null); }
    for (const f of Object.values(FEST)) { const i = ['spring', 'summer', 'autumn', 'winter'].indexOf(f.season) * 28 + f.day - 1; assert.notEqual(y.days[i].kind, 'storm', `${f.season} ${f.day}`); }
    for (let d = 9; d <= 12; d++) assert.ok(['snow', 'cloudy'].includes(y.days[84 + d - 1].kind), `derby day ${d}`);
    // a fixed day's forecast was re-made with the same dice: whatever it says, it agrees with "right"
    for (const f of y.fixes) { const rec = y.days[f.day]; assert.equal(rec.forecast.right, rec.forecast.kind === rec.kind); }
    // year 2 is not a new farm: days 1–3 may rain
    assert.ok(Array.isArray(yearOf(seed)(2).fixes));
  }
});

test('a real winter (≥ 6 snow days) and warm summers (≥ 2 heatwave days) on 5 seeds; no snow in spring', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const y = yearOf(seed)(1), count = (s, k) => y.days.filter(d => d.season === s && d.kind === k).length;
    assert.ok(count('winter', 'snow') >= 6, `seed ${seed}: ${count('winter', 'snow')} snow days`);
    assert.ok(count('summer', 'heatwave') >= 2, `seed ${seed}: ${count('summer', 'heatwave')} heatwave days`);
    assert.equal(count('spring', 'snow'), 0, `seed ${seed}: snow in spring`);
  }
  // rule 32: the floor is read
  const more = { ...D, weather: { ...D.weather, minSnowDays: 25 } };
  assert.ok(yearWeather({ seed: 2, year: 1, data: more }).days.filter(d => d.season === 'winter' && d.kind === 'snow').length >= 25);
});

test('rain waters every field (≥ weather.waterMm or a storm); snow waters winter crops only', () => {
  assert.equal(waters({ kind: 'rain', rainMm: 6 }, D), 'all');
  assert.equal(waters({ kind: 'rain', rainMm: 3 }, D), null);
  assert.equal(waters({ kind: 'rain', rainMm: 6 }, withTune(D, 'weather.waterMm', 8)), null);
  assert.equal(waters({ kind: 'storm', rainMm: 1 }, D), 'all');
  assert.equal(waters({ kind: 'snow', rainMm: 5 }, D), 'winter');
  assert.equal(waters({ kind: 'clear', rainMm: 0 }, D), null);
  let rained = 0; for (const d of yearOf(4)(1).days) if (waters(d, D) === 'all') rained++;
  assert.ok(rained >= 10, `${rained} watering days a year`);
});

test('the bonus: radio mast and fire lookout add 0.05 each (tuned)', () => {
  assert.equal(forecastBonus([], D), 0);
  assert.equal(forecastBonus(['radio_mast'], D), 0.05);
  assert.equal(forecastBonus(['radio_mast', 'fire_lookout'], D), 0.1);
  assert.equal(forecastBonus(['fire_lookout'], withTune(D, 'weather.bonusLookout', 0.12)), 0.12);
  assert.equal(forecastBonus(['radio_mast'], withTune(D, 'weather.bonusRadio', 0.2)), 0.2);
});

test('the wire view and the outlook across the year end', () => {
  const get = yearOf(7);
  const v = weatherView(get, { year: 1, season: 'spring', day: 5, minute: 600 }, D);
  for (const k of ['kind', 'next', 'mix', 'wet', 'snowCover', 'dryness', 'flash']) assert.ok(k in v, k);
  assert.equal(v.outlook.length, 3); assert.deepEqual(v.outlook.map(o => o.day), [6, 7, 8]);
  for (const o of v.outlook) assert.ok(['sure', 'fairly', 'maybe'].includes(o.sure));
  const end = farmOutlook(get, 1, 110, 3);
  assert.deepEqual(end.map(o => `${o.season} ${o.day}`), ['winter 28', 'spring 1', 'spring 2']);
  assert.equal(dayKind(get(1), 0, 700), 'clear');
  // the biome is read (rule 32): another biome gives another year
  const other = yearWeather({ seed: 7, year: 1, data: { ...withTune(D, 'weather.biome', 'desert'), weather: { ...D.weather, climate: null } } });
  assert.notDeepEqual(other.days.map(d => d.kind), get(1).days.map(d => d.kind));
});

test('forecast lines for TV / radio / journal, and the radio apology after a wrong one', () => {
  const get = yearOf(3);
  const lines = forecastLines(farmOutlook(get, 1, 4, 3), D, { from: 'radio' });
  assert.equal(lines.length, 3);
  assert.match(lines[0].text, /^Tomorrow: /); assert.equal(lines[0].key, 'forecast.radio.1');
  for (const l of lines) { assert.ok(l.text.length <= 80 && !/[{}]|undefined/.test(l.text), l.text); assert.ok(l.word && l.glyph); }
  const y = get(1); let found = 0;
  for (let i = 0; i < YEAR_DAYS; i++) {
    const s = sorryLine(y, i, D);
    if (y.days[i].forecast.right) assert.equal(s, null);
    else { found++; assert.ok(s.text && !/[{}]/.test(s.text), s.text); }
  }
  assert.ok(found > 5);
});

test('lightning: storm days only, 0–2 strikes between 12:00 and 22:00; rods and the fruit-tree setting', () => {
  let storms = 0, strikes = 0, two = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const y = yearOf(seed)(1);
    for (let i = 0; i < YEAR_DAYS; i++) {
      const p = lightningPlan(y, i, seed, D);
      if (y.days[i].kind !== 'storm') { assert.deepEqual(p, []); continue; }
      storms++; strikes += p.length > 0; two += p.length === 2;
      for (const s of p) assert.ok(s.minute >= 720 && s.minute <= 1320);
    }
  }
  assert.ok(storms > 20);
  assert.ok(Math.abs(strikes / storms - 0.6) < 0.15 && two > 0, `${strikes}/${storms}, two ${two}`);
  const none = withTune(D, 'weather.lightningChance', 0);
  for (let seed = 1; seed <= 10; seed++) for (let i = 0; i < YEAR_DAYS; i++) assert.equal(lightningPlan(yearOf(seed)(1), i, seed, none).length, 0);
  let twos = 0; const allTwo = withTune(D, 'weather.lightningTwoChance', 0.6);
  for (let seed = 1; seed <= 10; seed++) for (let i = 0; i < YEAR_DAYS; i++) twos += lightningPlan(yearOf(seed)(1), i, seed, allTwo).length === 2;
  assert.ok(twos > two / 4, 'the two-strike chance is read');
  assert.equal(rodProtects([[0, 0]], [6, 6], D), true); assert.equal(rodProtects([[0, 0]], [9, 9], D), false);
  assert.equal(rodProtects([[0, 0]], [9, 9], withTune(D, 'weather.rodRadius', 20)), true);
  assert.equal(fruitTreesCanBeStruck(D), true); assert.equal(fruitTreesCanBeStruck(withTune(D, 'weather.lightningFruitTrees', 0)), false);
});
