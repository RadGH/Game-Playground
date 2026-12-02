// Biome Kit — weather as data: what each kind of weather does to a scene, smooth changes between kinds, and a seeded
// day-by-day forecast per biome and season with farm rules (2026-12-01, for the coming top-down farming game and any
// 3D scene the kits draw). Pure: no three.js, no DOM — runs in a page, in node tests and on a game server.
// The drawing half is js/weather-scene.js (it drives the Tree Kit's ONE wind and ONE weather, the Biome Kit's ground,
// rocks and grass, and the lights from ONE conditions object, so every part of a scene agrees). Numbers: data/weather.json.
//
//   KINDS / weatherKinds()            clear, cloudy, rain, storm, fog, snow, heatwave, drought, windy → { id, label, about }
//   conditionsOf(kind)                one kind's numbers (wind, gust, rain, snow, cloud, gloom, fog, haze, heat, dust,
//                                     lightning, light, warmth, parch, tempC)
//   blendConditions(a, b, t)          a smooth mix (t 0..1, eased) — what a sky looks like half way from clear to storm
//   createWeatherState({ kind, seconds, rates, baseTempC })   the live state a scene reads every frame:
//       .set(kind, { seconds })       start a change (from wherever it is now, mid-change too)
//       .update(dt) → conditions      the sky numbers + the slow ground state: wet (soaks in, dries), snowCover (settles,
//                                     melts), dryness (parches, recovers), puddles
//   sceneTargets(cond)                → what each part of a scene should do with those numbers (wind, trees, ground,
//                                     grass, light, sky, precipitation) — every consumer reads the SAME wet / snow / dry
//   climateOf(biomeId)                → { temperature, moisture } 0..1 (the biome's own climate range, mid-point)
//   seasonOfDay(day, { startSeason }) / normalTempC(climate, day)
//   forecast({ biome | climate, seed, days, startDay, startSeason, accuracyBonus }) → { days: [{ day, season, kind, tempC, lowC, highC,
//                                     rainMm, forecast: { kind, sure, right }, … }] } — same seed → same year; accuracyBonus (0..0.3)
//                                     adds to every lead's chance of being right (a game's radio mast, a lookout)
//   outlook(year, today, n)           what the almanac says for the next n days (less sure further out)
//   weatherAt(year, t)                t = day + hour / 24 → { from, to, mix } with the day's own hours (fog lifts, storms
//                                     build in the afternoon) and an evening blend into tomorrow
//   farmDay(dayRecord, { soil, watered }) → { soil, watered, byRain, growth, frost, damage, notes[] }
//   runFarm(year, { soil, wateredOn }) → each day's farmDay in order
import { WEATHER, BIOMES } from './data.js';
import { easeWetness } from '../../treekit/js/weather.js';

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

export const KINDS = Object.freeze(Object.keys(WEATHER.kinds));
export const SEASONS = Object.freeze([...WEATHER.year.seasonOrder]);
/** The numbers a scene blends (every one a plain number). */
export const NUMBERS = Object.freeze(['wind', 'gust', 'rain', 'snow', 'cloud', 'gloom', 'fog', 'haze', 'heat', 'dust', 'lightning', 'light', 'warmth', 'parch', 'tempC']);
export const weatherKinds = () => KINDS.map(id => ({ id, label: WEATHER.kinds[id].label, about: WEATHER.kinds[id].about }));
const kindOf = k => WEATHER.kinds[k] || WEATHER.kinds.clear;

/** One kind's numbers, plus its id (unknown → clear). */
export function conditionsOf(kind = 'clear') {
  const K = kindOf(kind), out = { kind: WEATHER.kinds[kind] ? kind : 'clear' };
  for (const n of NUMBERS) out[n] = +K[n] || 0;
  return out;
}

/** A smooth mix of two conditions (t eased): numbers lerp, the kind's name switches half way. */
export function blendConditions(a, b, t) {
  const e = ease(t), out = { kind: e < 0.5 ? a.kind : b.kind, from: a.kind, to: b.kind, mix: e };
  for (const n of NUMBERS) out[n] = lerp(a[n] ?? 0, b[n] ?? 0, e);
  // lightning only once the storm has properly arrived (no flashes from a sky that is still half clear)
  out.lightning = (b.lightning || 0) * ease((e - 0.55) / 0.45) + (a.lightning || 0) * ease((0.45 - e) / 0.45);
  return out;
}

// ------------------------------------------------------------------ the live state (a scene's clock, in seconds)
/**
 * How fast the slow things change, in seconds of the scene's clock (a preview page: fast; a game passes its own, e.g.
 * minutes of game time). soak / dry are the Tree Kit's wetness (js/weather.js easeWetness); snowSettle: a full cover in
 * steady snow; snowMelt: gone above freezing; parch: dry to the kind's parch; recover: back to green after rain.
 */
export const RATES = Object.freeze({ soak: 30, dry: 180, snowSettle: 45, snowMelt: 120, parch: 60, recover: 40 });

export function createWeatherState({ kind = 'clear', seconds = 8, rates = {}, wet = 0, snowCover = 0, dryness = null, baseTempC = 0 } = {}) {
  const R = { ...RATES, ...rates };
  let from = conditionsOf(kind), to = from, t = 1, len = seconds;
  const ground = { wet: clamp01(wet), snowCover: clamp01(snowCover), dryness: dryness == null ? from.parch * 0.6 : clamp01(dryness) };
  let cur = { ...from, from: from.kind, to: from.kind, mix: 1 }, baseT = baseTempC;
  const S = {
    get kind() { return to.kind; },
    get changing() { return t < 1; },
    get conditions() { return cur; },
    get ground() { return { ...ground }; },
    /** Start a change to `kind` over `seconds` (0 = now). Mid-change, it starts from where the sky is now. */
    set(next, { seconds: s = seconds } = {}) {
      const target = conditionsOf(next);
      if (target.kind === to.kind && t >= 1) return S;
      from = { ...cur, kind: cur.kind, tempC: cur.tempC - baseT }; to = target; len = Math.max(0, s); t = len > 0 ? 0 : 1;
      return S;
    },
    /** The season's normal day here (°C); conditions.tempC = this + the weather's own offset (snow settles at 2 °C or less). */
    setBaseTemp(c) { baseT = +c || 0; return S; },
    /** Jump the slow ground state (a game loading a save, a test). */
    setGround(g = {}) { for (const k of ['wet', 'snowCover', 'dryness']) if (g[k] != null) ground[k] = clamp01(+g[k]); return S; },
    update(dt = 0) {
      const d = Math.max(0, Math.min(dt, 5));
      if (t < 1) t = Math.min(1, t + d / Math.max(1e-6, len));
      cur = blendConditions(from, to, t);
      cur.tempC += baseT;
      // the ground: wet soaks in from the rain (and melting snow), snow settles when it is cold enough, the land parches
      ground.wet = easeWetness(ground.wet, Math.max(cur.rain, ground.snowCover > 0 && cur.tempC > 2 ? 0.25 : 0), d, { soak: R.soak, dry: R.dry });
      const settles = cur.snow > 0.05 && cur.tempC <= 2;
      if (settles) ground.snowCover = Math.min(1, ground.snowCover + d * cur.snow / R.snowSettle);
      else if (ground.snowCover > 0) ground.snowCover = Math.max(0, ground.snowCover - d * (cur.tempC > 2 ? 1 : 0.35) * (1 + cur.heat * 2) / R.snowMelt);
      const parchTo = clamp01(cur.parch * (1 - ground.wet) * (1 - ground.snowCover));
      if (ground.dryness < parchTo) ground.dryness = Math.min(parchTo, ground.dryness + d / R.parch);
      else ground.dryness = Math.max(parchTo, ground.dryness - d * (0.25 + ground.wet) / R.recover);
      cur.wet = ground.wet; cur.snowCover = ground.snowCover; cur.dryness = ground.dryness;
      cur.puddles = ease((ground.wet - 0.3) / 0.7) * (1 - ground.snowCover);
      return cur;
    },
  };
  S.update(0);
  return S;
}

// ------------------------------------------------------------------ one conditions object → every part of a scene
/**
 * What each part of a scene does with one conditions object (from createWeatherState or conditionsOf + a ground state).
 * Everything that is wet, snowy or dry reads the SAME number, so the trees, ground, grass and puddles always agree.
 *   wind     { strength, gust }  for the Tree Kit's wind (setFromWeather) and the grass
 *   trees    { wet, snow, dry }  the wind's uTreeSnow (x snow, y wet, z dry leaves)
 *   ground   { wet, snow, dry, puddles }  the Biome Kit ground, rocks and props
 *   grass    { wet, snow, dry, height }   colours + how much of the blade shows above the snow
 *   light    { sun, hemi, fogNear, fogFar, fogGrey, warmth, shadow }  multipliers on the scene's clear-day values
 *   sky      { clouds, gloom, sunGlow, haze }
 *   precip   { rain, snow, mist, gloom, cloud, dust, lightning }  the Tree Kit's createWeather numbers
 *   debris   'dust' | 'spindrift' | 'leaves' | null  what blows along the ground
 */
export function sceneTargets(c) {
  const wet = clamp01(c.wet ?? 0), snow = clamp01(c.snowCover ?? 0), dry = clamp01(c.dryness ?? 0);
  const fog = clamp01(c.fog), haze = clamp01(c.haze), heat = clamp01(c.heat);
  return {
    wind: { strength: c.wind, gust: c.gust },
    trees: { wet, snow, dry },
    ground: { wet, snow, dry, puddles: clamp01(c.puddles ?? 0) },
    grass: { wet, snow, dry, height: 1 - 0.75 * snow },
    light: {
      sun: Math.max(0.15, c.light) * (1 - 0.55 * fog),
      hemi: lerp(1, 0.72, clamp01(c.gloom)) * (1 + 0.12 * snow),          // snow on the ground bounces light back up
      fogNear: lerp(1, 0.04, Math.max(fog, haze * 0.6)),
      fogFar: lerp(1, 0.12, Math.max(fog * 0.95, haze * 0.75)),
      fogGrey: clamp01(Math.max(c.gloom, fog * 0.8)),                    // how far the fog colour goes toward weather grey
      warmth: c.warmth, heat,
      shadow: clamp01(1 - c.cloud * 0.85 - fog * 0.5),                     // overcast: soft or no shadows
    },
    sky: { clouds: clamp01(c.cloud), gloom: clamp01(c.gloom), sunGlow: clamp01(1 - c.cloud * 0.9) * (1 + heat * 0.6), haze },
    precip: { rain: clamp01(c.rain), snow: clamp01(c.snow), mist: Math.max(fog * 0.6, c.rain * 0.6), gloom: clamp01(c.gloom), cloud: clamp01(c.cloud), dust: clamp01(c.dust), lightning: clamp01(c.lightning) },
    debris: c.snow > 0.2 || snow > 0.5 ? 'spindrift' : c.dust > 0.1 || dry > 0.5 ? 'dust' : c.wind > 0.6 ? 'leaves' : null,
  };
}

// ------------------------------------------------------------------ climate, seasons, temperature
/** A biome's climate (the middle of its range in data/biomes.json); unknown → the default. */
export function climateOf(biome) {
  const C = BIOMES.biomes[biome]?.climate, d = WEATHER.climateDefault;
  const mid = r => (Array.isArray(r) ? (r[0] + r[1]) / 2 : r);
  return { temperature: mid(C?.temperature) ?? d.temperature, moisture: mid(C?.moisture) ?? d.moisture };
}
const yearDays = () => WEATHER.year.seasonDays * SEASONS.length;
/** The season of a day (day 0 = the first day of startSeason). */
export function seasonOfDay(day, { startSeason = 'spring' } = {}) {
  const s0 = Math.max(0, SEASONS.indexOf(startSeason));
  return SEASONS[(s0 + Math.floor(day / WEATHER.year.seasonDays)) % SEASONS.length];
}
/** The normal day's mean temperature (°C) for a climate on a day: a smooth year, warmest mid-summer, coldest mid-winter. */
export function normalTempC(climate, day, { startSeason = 'spring' } = {}) {
  const t = climate.temperature, annual = -18 + 52 * t, swing = WEATHER.year.swingC * Math.min(1.2, Math.max(0.3, 1.25 - t));
  const y = ((day + Math.max(0, SEASONS.indexOf(startSeason)) * WEATHER.year.seasonDays + 0.5) / yearDays()) % 1;
  return annual + swing * Math.sin(2 * Math.PI * (y - 0.125));
}

// ------------------------------------------------------------------ seeded random
function hash(...n) {
  let h = 0x811c9dc5;
  for (const v of n) { h = Math.imul(h ^ (v >>> 0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; }
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const pick = (weights, r) => {
  const tot = weights.reduce((s, [, w]) => s + w, 0);
  if (tot <= 0) return weights[0][0];
  let x = r * tot;
  for (const [k, w] of weights) { x -= w; if (x <= 0) return k; }
  return weights[weights.length - 1][0];
};
/** How much a kind fits a day: its base, the season's weight, wet / dry places, and its temperature window (3 °C soft edge). */
function kindWeight(k, { season, moisture, tempC, dryDays }) {
  const K = kindOf(k), ch = K.chance || { base: 1 };
  if (K.needs?.dryDays && dryDays < K.needs.dryDays) return 0;
  const sw = WEATHER.seasons[season]?.weights?.[k] ?? 1;
  const m = ch.likes === 'wet' ? lerp(0.25, 1.75, moisture) : ch.likes === 'dry' ? lerp(1.75, 0.25, moisture) : 1;
  const [lo, hi] = ch.tempC || [-99, 99];
  const tf = ease((tempC - lo + 3) / 3) * ease((hi + 3 - tempC) / 3);
  return (ch.base ?? 1) * sw * m * tf;
}

// ------------------------------------------------------------------ the forecast
/**
 * A seeded run of days for one place. Each day: the weather that really happens (`kind`), its temperatures and rain,
 * and the forecast made the evening before (`forecast.kind`, how sure the forecaster sounded, and whether it was right).
 * Weather tends to last (each kind's `persist`), droughts only come after dry spells, snow only when it is cold.
 *   biome or climate { temperature, moisture } (0..1), seed, days, startDay (the day number of the first day — the same
 *   seed always gives the same weather for the same day number), startSeason, accuracyBonus (added to every lead's
 *   accuracy, capped at 0.99; 0 = the kit's numbers exactly — the weather itself never changes, only what was said)
 */
export function forecast({ biome = null, climate = null, seed = 1, days = WEATHER.year.seasonDays, startDay = 0, startSeason = 'spring', accuracyBonus = 0 } = {}) {
  const C = climate ? { ...WEATHER.climateDefault, ...climate } : climateOf(biome);
  const out = [];
  // the chain of days always starts at the same place (10 days before day 0), so the same seed gives the same weather
  // for the same day number whatever startDay a call asks for
  const from = Math.min(0, startDay) - 10;
  let prev = null, dryDays = 6;
  for (let day = from; day < startDay + days; day++) {
    const i = day - startDay;
    const rec = dayWeather({ day, seed, C, prev, dryDays, startSeason, accuracyBonus });
    dryDays = rec.rainMm >= 1 ? 0 : dryDays + 1;
    prev = rec.kind;
    if (i >= 0) out.push(rec);
  }
  return { seed, biome, climate: C, startDay, startSeason, accuracyBonus, days: out };
}
function dayWeather({ day, seed, C, prev, dryDays, startSeason, accuracyBonus = 0 }) {
  const season = seasonOfDay(day, { startSeason }), normal = normalTempC(C, day, { startSeason });
  const noise = (hash(seed, day, 11) * 2 - 1) * WEATHER.year.dayNoiseC;
  const ctx = { season, moisture: C.moisture, tempC: normal + noise, dryDays };
  let kind = null;
  if (prev && hash(seed, day, 1) < (kindOf(prev).persist ?? 0.3) && kindWeight(prev, ctx) > 0.05) kind = prev;
  if (!kind) kind = pick(KINDS.map(k => [k, kindWeight(k, ctx)]), hash(seed, day, 2));
  const K = kindOf(kind);
  const tempC = Math.round((ctx.tempC + (K.tempC || 0)) * 10) / 10;
  const spread = 4 + 6 * (1 - K.cloud) + 3 * (1 - C.moisture);      // clear dry days swing more between night and noon
  const [mn, mx] = K.rainMm || [0, 0];
  const rainMm = Math.round(lerp(mn, mx, hash(seed, day, 3)) * 10) / 10;
  const f = forecastFor({ seed, day, kind, lead: 1, accuracyBonus });
  return { day, season, kind, label: K.label, tempC, lowC: Math.round((tempC - spread / 2) * 10) / 10, highC: Math.round((tempC + spread / 2) * 10) / 10, rainMm, snowMm: kind === 'snow' ? rainMm * 10 : 0, forecast: f };
}
/** The forecast for `day` made `lead` days ahead: usually right; when wrong, a kind it is easily mistaken for.
 *  accuracyBonus raises the chance of being right (capped at 0.99); the same dice are rolled, so a bonus only ever turns
 *  a wrong forecast right, never a right one wrong. */
export function forecastFor({ seed, day, kind, lead = 1, accuracyBonus = 0 }) {
  const acc = WEATHER.forecast.accuracy, a = Math.min(0.99, acc[Math.min(acc.length - 1, Math.max(0, lead - 1))] + Math.max(0, +accuracyBonus || 0));
  const right = hash(seed, day, 100 + lead) < a;
  let said = kind;
  if (!right) { const alt = kindOf(kind).confusedWith || ['cloudy']; said = alt[Math.floor(hash(seed, day, 200 + lead) * alt.length) % alt.length]; }
  const [lo, hi] = right ? WEATHER.forecast.sureRight : WEATHER.forecast.sureWrong;
  const sure = Math.round(lerp(lo, hi, hash(seed, day, 300 + lead)) * (1 - (lead - 1) * 0.04) * 20) / 20;   // in 5 % steps
  return { kind: said, label: kindOf(said).label, sure, right: said === kind, lead };
}
/** What the almanac says on `today` for the next n days (lead 1..n, less sure and less often right further out). */
export function outlook(year, today, n = 7) {
  const out = [];
  for (let lead = 1; lead <= n; lead++) {
    const rec = year.days.find(d => d.day === today + lead);
    if (!rec) break;
    out.push({ day: rec.day, season: rec.season, ...forecastFor({ seed: year.seed, day: rec.day, kind: rec.kind, lead, accuracyBonus: year.accuracyBonus || 0 }), tempC: Math.round(rec.tempC) });
  }
  return out;
}

/** The weather at a moment: t = day + hour / 24. → { from, to, mix, kind } — a day follows its own hours, and the
 *  evening blends into tomorrow's first kind (21:00 → 03:00). Feed it to createWeatherState with .set, or blend yourself. */
export function weatherAt(year, t) {
  const day = Math.floor(t), hour = (t - day) * 24;
  const rec = year.days.find(d => d.day === day), next = year.days.find(d => d.day === day + 1), prev = year.days.find(d => d.day === day - 1);
  const kindAtHour = (r, h) => { if (!r) return 'clear'; const hs = kindOf(r.kind).hours; if (!hs) return r.kind; let k = hs[0][1]; for (const [at, kk] of hs) if (h >= at) k = kk; return k; };
  if (!rec) return { kind: 'clear', from: 'clear', to: 'clear', mix: 1 };
  // the evening into tomorrow, and the small hours out of yesterday
  if (hour >= 21 && next) { const m = (hour - 21) / 6; return { from: kindAtHour(rec, hour), to: kindAtHour(next, 0), mix: m, kind: m < 0.5 ? kindAtHour(rec, hour) : kindAtHour(next, 0) }; }
  if (hour < 3 && prev) { const m = 0.5 + hour / 6; return { from: kindAtHour(prev, 23.9), to: kindAtHour(rec, hour), mix: m, kind: m < 0.5 ? kindAtHour(prev, 23.9) : kindAtHour(rec, hour) }; }
  // inside the day: a change of hour-kind blends over the hour before it
  const hs = kindOf(rec.kind).hours;
  if (hs) for (const [at, k] of hs) if (at > 0 && hour >= at - 1 && hour < at) { const was = kindAtHour(rec, at - 1.001); return { from: was, to: k, mix: hour - (at - 1), kind: hour - (at - 1) < 0.5 ? was : k }; }
  const k = kindAtHour(rec, hour);
  return { from: k, to: k, mix: 1, kind: k };
}

// ------------------------------------------------------------------ farming
/**
 * What one day does to a field. soil 0 (dust-dry) .. 1 (soaked) carries over from yesterday; watered: the player watered
 * today. Rain heavy enough waters the field by itself. → { soil, watered, byRain, growth (0..1 of a normal day),
 * frost, damage (chance a tall crop is flattened), wilting, notes } — notes are plain player words.
 */
export function farmDay(rec, { soil = 0.5, watered = false } = {}) {
  const F = WEATHER.farm, K = kindOf(rec.kind), notes = [];
  const byRain = (rec.rainMm || 0) >= F.waterMm && rec.kind !== 'snow';
  let s = clamp01(soil + (rec.rainMm || 0) / F.mmToSoak + (watered ? 0.35 : 0));
  s = clamp01(s - F.dryBase - (K.parch || 0) * F.dryParch);
  const isWatered = watered || byRain;
  let growth = F.growth[rec.kind] ?? 1;
  if (rec.tempC < F.growColdC) growth *= clamp01((rec.tempC + 2) / (F.growColdC + 2));
  const wilting = s < F.wiltBelow && !isWatered;
  if (wilting) growth *= F.wiltGrowth;
  const frost = rec.lowC < F.frostBelowC;
  const damage = F.damage[rec.kind] || 0;
  if (byRain) notes.push(rec.kind === 'storm' ? 'The storm watered every field.' : 'The rain watered the crops.');
  if (rec.kind === 'snow') notes.push('Snow on the fields: nothing grows today.');
  if (frost && rec.kind !== 'snow') notes.push('A frost tonight: tender crops may be hurt.');
  if (wilting) notes.push('The soil is dry: crops are wilting. Water them.');
  else if ((K.parch || 0) >= 0.8 && !isWatered) notes.push(rec.kind === 'heatwave' ? 'A scorching day: water twice to keep the soil moist.' : 'Dry spell: crops grow slowly unless watered.');
  if (damage >= 0.1) notes.push('Strong winds may flatten tall crops.');
  return { day: rec.day, kind: rec.kind, soil: Math.round(s * 100) / 100, watered: isWatered, byRain, growth: Math.round(growth * 100) / 100, frost, damage, wilting, notes };
}
/** farmDay over a forecast, carrying the soil from day to day. wateredOn: a Set (or array) of day numbers the player watered. */
export function runFarm(year, { soil = 0.5, wateredOn = [] } = {}) {
  const w = new Set(wateredOn), out = [];
  for (const rec of year.days) { const r = farmDay(rec, { soil, watered: w.has(rec.day) }); soil = r.soil; out.push(r); }
  return out;
}
