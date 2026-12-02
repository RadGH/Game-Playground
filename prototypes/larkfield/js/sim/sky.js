// Larkfield — sun, moon and how dark it is (PLAN §2.1). PURE (shaped from Thousandvale's js/client/daynight.js), so the
// Worker, the server and the tests all know whether it's dark. The lead's sky light reads these; data/sky.json (lead)
// gives each season's sun peak and dusk hour — missing seasons fall back to PLAN §2.1's numbers.
//
// Axes: +x east, +y up, +z south (the world's). Minutes as in clock.js (360 = 06:00, 1440 = midnight, 1560 = 02:00).
//   sunDirection(minute, season, data)  → { dir: [x, y, z] unit, elevation (°), up }
//   moonPhase(day, data)                → { index 0..7, name, light 0..1 } (8 phases a 28-day season, full on day 15)
//   moonDirection(minute, day, data)    → { dir, elevation, up, light } (the full moon rises at dusk, sets at dawn)
//   nightness(minute, season, data)     0 broad day .. 1 full night (dawn 05:00–07:00, dusk → +2 h)
//   timeName(minute, season, data)      'dawn' | 'morning' | 'day' | 'evening' | 'night' (talk tags, TV / radio)
//   darkHours(season, data)             hours of the 06:00–02:00 day with nightness ≥ 0.5
import { SEASONS } from './rng.js';

const FALLBACK = { spring: { sunPeak: 55, dusk: 19 }, summer: { sunPeak: 68, dusk: 20 }, autumn: { sunPeak: 45, dusk: 18 }, winter: { sunPeak: 30, dusk: 17 } };
export const MOON_PHASES = Object.freeze(['new', 'waxing_crescent', 'first_quarter', 'waxing_gibbous', 'full', 'waning_gibbous', 'last_quarter', 'waning_crescent']);
const RISE = 6, NOON = 13;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180;

export function seasonSky(season, data) {
  const s = data?.sky?.[season] || {}, f = FALLBACK[season] || FALLBACK.spring;
  return { sunPeak: s.sunPeak ?? f.sunPeak, dusk: s.dusk ?? f.dusk, fullDay: s.moon?.fullDay ?? 15 };
}
const hourOf = minute => minute / 60;   // may pass 24 (after midnight)

function dirFrom(azimuthDeg, elevationDeg) {
  // azimuth 90 = east, 180 = south, 270 = west (clockwise from north)
  const az = azimuthDeg * D2R, el = elevationDeg * D2R;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

/** The sun rises in the east at 06:00, peaks in the south at 13:00 and sets in the west an hour after dusk starts. */
export function sunDirection(minute, season, data) {
  const { sunPeak, dusk } = seasonSky(season, data), set = dusk + 1, h = hourOf(minute);
  let f;                                         // 0 rise … 0.5 noon … 1 set
  if (h < RISE) f = (h - RISE) / ((NOON - RISE) * 2);
  else if (h <= NOON) f = 0.5 * (h - RISE) / (NOON - RISE);
  else f = 0.5 + 0.5 * (h - NOON) / (set - NOON);
  const elevation = sunPeak * Math.sin(Math.PI * f);
  const azimuth = 90 + 180 * clamp01(f);
  return { dir: dirFrom(azimuth, elevation), elevation, up: elevation > 0 };
}

/** 8 phases over each 28-day season, full on day 15 (sky.json moon.fullDay). light: the lit share of the disc. */
export function moonPhase(day, data, season = 'spring') {
  const { fullDay } = seasonSky(season, data), per = 28;
  const age = ((((day - fullDay) / per) % 1) + 1.5) % 1;           // 0 new … 0.5 full
  const index = Math.round(age * 8) % 8;
  return { index, name: MOON_PHASES[index], light: (1 - Math.cos(2 * Math.PI * age)) / 2, age };
}

/** The moon rises later each day: new with the sun, full at 18:00; it stays up 12 hours. */
export function moonDirection(minute, day, data, season = 'spring') {
  const { age, light } = moonPhase(day, data, season);
  const rise = RISE + age * 24, h = hourOf(minute);
  let since = h - rise; while (since < 0) since += 24; while (since >= 24) since -= 24;
  const f = since / 12;                                              // 0 rise … 1 set; > 1 below the horizon
  const elevation = f <= 1 ? 50 * Math.sin(Math.PI * f) : -50 * Math.sin(Math.PI * (f - 1));
  return { dir: dirFrom(90 + 180 * clamp01(f), elevation), elevation, up: elevation > 0, light: elevation > 0 ? light : 0 };
}

/** 0 broad day … 1 full night. Dawn lifts 05:00 → 07:00; dusk starts at the season's hour and is full night 2 h later. */
export function nightness(minute, season, data) {
  const { dusk } = seasonSky(season, data), h = hourOf(minute);
  if (h >= dusk) return smooth((h - dusk) / 2);
  return 1 - smooth((h - 5) / 2);
}

export function timeName(minute, season, data) {
  const { dusk } = seasonSky(season, data), h = hourOf(minute);
  if (h < 7) return 'dawn';
  if (h < 12) return 'morning';
  if (h < dusk) return 'day';
  if (h < dusk + 2.5) return 'evening';
  return 'night';
}

export function darkHours(season, data, threshold = 0.5) {
  let n = 0;
  for (let m = 360; m < 1560; m += 10) if (nightness(m, season, data) >= threshold) n += 10;
  return n / 60;
}

export const isDark = (minute, season, data) => nightness(minute, season, data) >= 0.5;
export { SEASONS };
