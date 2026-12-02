// Larkfield — the weather of a farm day, on the Biome Kit's pure weather (PLAN §2.4, G18). Larkfield does not roll its
// own weather: biomekit/js/weather.js makes a seeded year (forecast / outlook / weatherAt, 28-day seasons); this module
// adds Larkfield's fixed days (fixups), the forecast words for the TV / radio / journal, what the day does to the field,
// and the lightning plan. PURE (the kit's module is pure too); every number from data/weather.json + data/tuning.json.
//
//   yearWeather({ seed, year, bonus, data })   the farm's year: kit forecast + fixups (cache it; ~2 ms)
//   fixups(kitYear, { year, data })            Larkfield's fixed days, in place → the list of changes
//   forecastBonus(openProjects, data)          0 / 0.05 / 0.10 — radio mast and fire lookout (weather.bonus*)
//   dayRecord(yw, dayIdx) / dayKind(yw, dayIdx, minute)
//   farmOutlook(getYear, year, dayIdx, n)      the next n days, across a year end → [{ season, day, kind, sure }]
//   weatherView(getYear, clock, data)          the wire shape: { kind, next, mix, wet, snowCover, dryness, flash, outlook }
//   waters(rec, data)                          'all' | 'winter' | null — does today's weather water the field?
//   forecastLines(rows, data, { from })        plain lines for TV / radio / journal (text keys + words)
//   sorryLine(yw, dayIdx, data)                the radio's one-line apology when yesterday's forecast was wrong
//   lightningPlan(yw, dayIdx, farmSeed, data)  storm days: 0–2 strikes between 12:00 and 22:00 → [{ minute, cell }]
//   rodProtects(rods, at, data) / fruitTreesCanBeStruck(data)
import { forecast, forecastFor, outlook, weatherAt, KINDS } from '../../../../biomekit/js/weather.js';
import { WEATHER as KIT } from '../../../../biomekit/js/data.js';
import { tune } from './clock.js';
import { SEASONS, forkRng, hashSeed } from './rng.js';

export const YEAR_DAYS = 112;
const SEASON_DAYS = 28;
export { KINDS };

/** The kit climate for the farm: weather.biome (tuning text) / weather.json biome, nudged by weather.json climate. */
export function climateFor(data) {
  const biome = tune(data, 'weather.biome', data?.weather?.biome || 'temperate_mixed');
  return { biome, climate: data?.weather?.climate || null };
}

/** The radio mast and the fire lookout each add to every lead's chance of being right. */
export function forecastBonus(open = [], data) {
  const has = id => (Array.isArray(open) ? open.includes(id) : !!open?.[id]);
  let b = 0;
  if (has('radio_mast')) b += tune(data, 'weather.bonusRadio', data?.weather?.bonus?.radio_mast ?? 0.05);
  if (has('fire_lookout')) b += tune(data, 'weather.bonusLookout', data?.weather?.bonus?.fire_lookout ?? 0.05);
  return Math.round(b * 1000) / 1000;
}

const mid = r => (Array.isArray(r) ? (r[0] + r[1]) / 2 : 0);
/** Change one day's kind the kit's way: rain / snow amounts follow the kind; the forecast is re-made with the SAME dice,
 *  so a forecast that was right stays right (a fixup never makes the forecaster wrong). */
function setKind(y, rec, kind, why, fixes) {
  if (rec.kind === kind) return;
  const K = KIT.kinds[kind];
  fixes.push({ day: rec.day, from: rec.kind, to: kind, why });
  rec.kind = kind; rec.label = K.label;
  rec.rainMm = Math.round(mid(K.rainMm) * 10) / 10;
  rec.snowMm = kind === 'snow' ? rec.rainMm * 10 : 0;
  rec.forecast = forecastFor({ seed: y.seed, day: rec.day, kind, lead: 1, accuracyBonus: y.accuracyBonus || 0 });
}

/** Testers' dev hook (world.dev weather): one day's kind changed the kit's way (rain amounts follow the kind). */
export function forceKind(yw, dayIdx, kind) { const rec = yw.days[dayIdx]; if (rec && KIT.kinds[kind]) setKind(yw, rec, kind, 'dev', []); return rec?.kind; }

/**
 * Larkfield's fixed days (§2.4), applied in this order (later rules win): a real winter (≥ minSnowDays snow days: the
 * coldest grey / wet winter days turn to snow), a warm summer (≥ minHeatDays heatwave days: the hottest clear / dry
 * summer days), the fixed list (spring 1 of year 1 is clear), no rain on days 1–3 of a new farm, no storm on a
 * festival day (cloudy instead), and the Ice Derby's frozen lake (winter 9–12 snow or cloudy).
 */
export function fixups(y, { year = 1, data } = {}) {
  const W = data?.weather || {}, fixes = [];
  const bySeason = s => y.days.filter(d => d.season === s);
  const minSnow = W.minSnowDays ?? 6, minHeat = W.minHeatDays ?? 2;
  const winter = bySeason('winter');
  let snow = winter.filter(d => d.kind === 'snow').length;
  for (const d of [...winter].filter(d => d.kind !== 'snow' && ['cloudy', 'rain', 'fog', 'windy', 'clear'].includes(d.kind)).sort((a, b) => a.tempC - b.tempC || a.day - b.day)) {
    if (snow >= minSnow) break;
    setKind(y, d, 'snow', 'winter', fixes); snow++;
  }
  const summer = bySeason('summer');
  let heat = summer.filter(d => d.kind === 'heatwave').length;
  for (const d of [...summer].filter(d => ['clear', 'drought'].includes(d.kind)).sort((a, b) => b.tempC - a.tempC || a.day - b.day)) {
    if (heat >= minHeat) break;
    setKind(y, d, 'heatwave', 'summer', fixes); heat++;
  }
  const at = (season, day) => y.days.find(d => d.season === season && d.day % SEASON_DAYS === day - 1 && Math.floor(d.day / SEASON_DAYS) === SEASONS.indexOf(season));
  for (const f of W.fixed || []) if ((f.year ?? year) === year) { const d = at(f.season, f.day); if (d) setKind(y, d, f.kind, 'fixed', fixes); }
  if (year === 1) for (let i = 1; i <= (W.noRainFirstDays ?? 3); i++) {
    const d = at('spring', i);
    if (d && (d.rainMm > 0 || ['rain', 'storm', 'snow'].includes(d.kind))) setKind(y, d, i === 1 ? 'clear' : 'cloudy', 'first_days', fixes);
  }
  const never = W.festivalNever || ['storm'];
  for (const [id, f] of Object.entries(data?.festivals || {})) {
    if (id.startsWith('_') || !f?.season) continue;
    const d = at(f.season, f.day);
    if (d && [...never, ...(f.never || [])].includes(d.kind)) setKind(y, d, 'cloudy', 'festival', fixes);
  }
  const derby = W.iceDerby;
  if (derby) for (let i = derby.days[0]; i <= derby.days[1]; i++) {
    const d = at(derby.season, i);
    if (d && !derby.kinds.includes(d.kind)) setKind(y, d, derby.kinds[0], 'ice_derby', fixes);
  }
  y.fixes = fixes;
  return fixes;
}

/** The farm's weather year: the kit's seeded forecast for the farm's biome + Larkfield's fixups. */
export function yearWeather({ seed, year = 1, bonus = 0, data }) {
  const { biome, climate } = climateFor(data);
  const y = forecast({ biome: climate ? null : biome, climate, seed: (seed * 31 + year) >>> 0, days: YEAR_DAYS, startSeason: 'spring', accuracyBonus: bonus });
  y.farmYear = year;
  fixups(y, { year, data });
  return y;
}

export const dayRecord = (yw, dayIdx) => yw.days[dayIdx] || null;
export function dayKind(yw, dayIdx, minute = 720) { return weatherAt(yw, dayIdx + Math.min(minute, 1439) / 1440).kind; }

/** Does today's weather water the field? 'all' (rain ≥ weather.waterMm, or a storm), 'winter' (snow: winter crops), null. */
export function waters(rec, data) {
  if (!rec) return null;
  if (rec.kind === 'storm') return 'all';
  if (rec.kind === 'snow') return 'winter';
  return rec.rainMm >= tune(data, 'weather.waterMm', data?.weather?.waterMm ?? 4) ? 'all' : null;
}

const sureWord = s => (s >= 0.8 ? 'sure' : s >= 0.6 ? 'fairly' : 'maybe');
const seasonDay = d => ({ season: SEASONS[Math.floor(d / SEASON_DAYS) % 4], day: (d % SEASON_DAYS) + 1 });

/** The next n days from (year, dayIdx), across a year end. getYear(year) → that year's yearWeather (cached by the caller). */
export function farmOutlook(getYear, year, dayIdx, n = 3) {
  const out = [];
  let yw = getYear(year);
  const rows = outlook(yw, dayIdx, n);
  for (const r of rows) out.push({ ...seasonDay(r.day), kind: r.kind, sure: sureWord(r.sure), right: r.right, lead: r.lead });
  if (out.length < n) {
    // the days past winter 28 are next year's spring 1…: the forecaster makes them the same way (lead = days ahead)
    yw = getYear(year + 1);
    for (let lead = out.length + 1; lead <= n; lead++) {
      const day = dayIdx + lead - YEAR_DAYS, rec = yw.days[day];
      if (!rec) break;
      const f = forecastFor({ seed: yw.seed, day, kind: rec.kind, lead, accuracyBonus: yw.accuracyBonus || 0 });
      out.push({ ...seasonDay(day), kind: f.kind, sure: sureWord(f.sure), right: f.right, lead });
    }
  }
  return out;
}

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
/** The slow ground state at a moment, from the days so far (no per-frame state needed: anyone can work it out). */
export function groundAt(yw, dayIdx, minute) {
  const rec = yw.days[dayIdx]; if (!rec) return { wet: 0, snowCover: 0, dryness: 0 };
  const h = minute / 60;
  const wetToday = ['rain', 'storm'].includes(rec.kind) ? clamp01((h - 5) / 3) : 0;
  const prev = yw.days[dayIdx - 1];
  const wetYesterday = prev && ['rain', 'storm'].includes(prev.kind) ? clamp01(0.6 - (h - 6) / 20) : 0;
  let n = 0; for (let d = dayIdx; d >= 0 && yw.days[d].kind === 'snow'; d--) n++;
  let cover = Math.min(1, n * 0.45);
  if (!n && prev?.kind === 'snow' && rec.tempC <= 3) cover = 0.4;
  let dry = 0, since = 0;
  for (let d = dayIdx; d >= 0 && (yw.days[d].rainMm || 0) < 1; d--) since++;
  if (rec.kind === 'drought') dry = 0.8; else if (rec.kind === 'heatwave') dry = 0.6; else if (since >= 4) dry = Math.min(0.5, 0.1 * since);
  return { wet: Math.round(Math.max(wetToday, wetYesterday) * 100) / 100, snowCover: Math.round(cover * 100) / 100, dryness: Math.round(dry * 100) / 100 };
}

/** What the client draws (protocol `weather`): a few numbers, sent when they change. */
export function weatherView(getYear, clock, data) {
  const dayIdx = SEASONS.indexOf(clock.season) * SEASON_DAYS + clock.day - 1;
  const yw = getYear(clock.year);
  const at = weatherAt(yw, dayIdx + Math.min(clock.minute, 1439.9) / 1440);
  const g = groundAt(yw, dayIdx, clock.minute);
  const out = farmOutlook(getYear, clock.year, dayIdx, 3).map(({ season, day, kind, sure }) => ({ season, day, kind, sure }));
  return { kind: at.kind, next: at.to, mix: Math.round(at.mix * 100) / 100, wet: g.wet, snowCover: g.snowCover, dryness: g.dryness, flash: 0, outlook: out };
}

// ------------------------------------------------------------------ words (data/weather-words.json)
const DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** Plain lines for the forecast: one per day, "Tomorrow: Rain on the way. Fairly sure." rows = farmOutlook(). */
export function forecastLines(rows, data, { from = 'tv' } = {}) {
  const W = data?.['weather-words'] || {}, sureWords = W._sure || { sure: 'sure', fairly: 'fairly sure', maybe: 'maybe' };
  return rows.map((r, i) => {
    const w = W[r.kind] || { word: r.kind, line: r.kind, glyph: r.kind };
    const when = i === 0 ? 'Tomorrow' : DAY_NAMES[WEEK[(r.day - 1) % 7]];
    const sure = sureWords[r.sure] || r.sure;
    return { key: `forecast.${from}.${i + 1}`, season: r.season, day: r.day, kind: r.kind, word: w.word, glyph: w.glyph, sure: r.sure,
      text: `${when}: ${w.line}. ${sure[0].toUpperCase()}${sure.slice(1)}.` };
  });
}

/** Yesterday's forecast for today was wrong → the radio says so once ("Well, that rain went north of us."). */
export function sorryLine(yw, dayIdx, data) {
  const rec = yw.days[dayIdx];
  if (!rec || rec.forecast.right) return null;
  const W = data?.['weather-words'] || {}, said = rec.forecast.kind;
  const lines = W._sorry?.[said] || W._sorry?.any || ['Well, the sky had its own ideas yesterday.'];
  const pick = lines[hashSeed('sorry', yw.seed, dayIdx) % lines.length];
  return { key: `sorry.${said}`, said, was: rec.kind, text: pick.replace('{was}', (W[rec.kind]?.word || rec.kind).toLowerCase()) };
}

// ------------------------------------------------------------------ lightning (storm days; the strike rules are forest's)
/** Storm days: 60 % one strike, 15 % two (weather.lightningChance / lightningTwoChance) between the json hours. */
export function lightningPlan(yw, dayIdx, farmSeed, data) {
  const rec = yw.days[dayIdx];
  if (!rec || rec.kind !== 'storm') return [];
  const L = data?.weather?.lightning || {}, [h0, h1] = L.hours || [12, 22], cell = L.cell || 24;
  const r = forkRng(hashSeed(farmSeed, yw.farmYear || 1, dayIdx), 'lightning');
  const x = r.next();
  const any = tune(data, 'weather.lightningChance', 0.6), two = Math.min(any, tune(data, 'weather.lightningTwoChance', 0.15));
  const n = x < two ? 2 : x < any ? 1 : 0;
  const out = [];
  for (let k = 0; k < n; k++) out.push({ minute: Math.round(r.range(h0, h1) * 6) * 10, cell: [r.int(0, 9), r.int(0, 8)], cellSize: cell });
  return out.sort((a, b) => a.minute - b.minute);
}
export const fruitTreesCanBeStruck = data => !!tune(data, 'weather.lightningFruitTrees', 1);
/** A lightning rod within weather.rodRadius metres keeps a fruit tree safe. rods: [[x, z]…], at: [x, z]. */
export function rodProtects(rods, at, data) {
  const R = tune(data, 'weather.rodRadius', 10);
  return rods.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) <= R);
}
