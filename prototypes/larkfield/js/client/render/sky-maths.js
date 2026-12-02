// Larkfield — the sky's pure maths for the renderer (no three.js; tests/client/pixel.test.mjs). The light colour table
// by time of day (data/sky.json light.stops, eased), the sun and moon directions and the moon's brightness. When the sim's
// js/sim/sky.js (helper B) hands the client its own sun / moon, the renderer uses those directions and keeps this table
// for colours; until then these functions stand in (same rules: sun rises east at 06:00, peaks south at 13:00 at the
// season's sunPeak, sets west after dusk; 8 moon phases a 28-day season, full on day 15).
//
//   hourOf(minute)                      game minutes since midnight (06:00 = 360 … 26:00 = 1560) → hours, 0 ≤ h < 30
//   stopHour(at, seasonRow)             'dawn+1.2' / 'noon-3' / 'dusk+0' → hours
//   lightAt(h, sky, season)             → { sun, sunI, hemiSky, hemiGround, hemiI, night, exposure, tint }  (colours as [r, g, b])
//   sunDir(h, sky, season)              → [x, y, z] toward the sun (y < 0 below the horizon)
//   moonDir(h, sky)                     → [x, y, z] toward the moon (art-directed arc through the north sky)
//   moonBright(day, sky, season)        → 0..1 (full moon 1, new moon 0)
//   skyState({ minute, season, day }, sky) → everything above in one object (what sky-light.js reads each frame)
import { hexRgb, mixRgb } from './view-maths.js';

const DEG = Math.PI / 180;
export const hourOf = minute => {
  let h = minute / 60;
  if (h < 5) h += 24;                         // 00:00–02:00 is the end of the same game day
  return h;
};
export function stopHour(at, row) {
  const m = /^(dawn|noon|dusk)([+-][\d.]+)?$/.exec(at);
  if (!m) throw new Error('sky.json: bad stop ' + at);
  const base = m[1] === 'dawn' ? 6 : m[1] === 'noon' ? 13 : row.dusk;
  return base + (m[2] ? parseFloat(m[2]) : 0);
}
const smooth = t => t * t * (3 - 2 * t);

export function lightAt(h, sky, season = 'spring') {
  const row = sky[season] || sky.spring, stops = sky.light.stops.map(s => ({ ...s, h: stopHour(s.at, row) })).sort((a, b) => a.h - b.h);
  let a = stops[0], b = stops[0], t = 0;
  if (h <= stops[0].h) a = b = stops[0];
  else if (h >= stops[stops.length - 1].h) a = b = stops[stops.length - 1];
  else for (let i = 0; i < stops.length - 1; i++) if (h >= stops[i].h && h <= stops[i + 1].h) { a = stops[i]; b = stops[i + 1]; t = smooth((h - a.h) / Math.max(1e-6, b.h - a.h)); break; }
  const L = (x, y) => x + (y - x) * t;
  return {
    sun: mixRgb(hexRgb(a.sun), hexRgb(b.sun), t), sunI: L(a.sunI, b.sunI),
    hemiSky: mixRgb(hexRgb(a.hemiSky), hexRgb(b.hemiSky), t), hemiGround: mixRgb(hexRgb(a.hemiGround), hexRgb(b.hemiGround), t), hemiI: L(a.hemiI, b.hemiI),
    night: L(a.night, b.night), exposure: L(a.exposure, b.exposure), tint: mixRgb(hexRgb(a.tint || '#ffffff'), hexRgb(b.tint || '#ffffff'), t),
  };
}

export function sunDir(h, sky, season = 'spring') {
  const row = sky[season] || sky.spring, rise = 6, set = 2 * 13 - rise + (row.dusk - 19) * 0.5;
  const f = (h - rise) / (set - rise), e = row.sunPeak * DEG * Math.sin(Math.PI * f);
  const az = Math.PI * Math.min(1.2, Math.max(-0.2, f));       // east (+x) → south (+z) → west (−x)
  return [Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)];
}

export function moonDir(h, sky) {
  const M = sky.light.moon, set = M.set + 24;
  const f = (h - M.rise) / (set - M.rise), e = M.peak * DEG * Math.sin(Math.PI * Math.min(1.1, Math.max(-0.1, f)));
  const a0 = (180 - M.azimuthSpan) / 2 * DEG, a = a0 + (Math.PI - 2 * a0) * f;   // north-east → north → north-west
  return [Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e)];
}

export function moonBright(day, sky, season = 'spring') {
  const full = (sky[season] || sky.spring).moon?.fullDay ?? 15;
  const phase = Math.round(((day - full) / 28) * 8) / 8;        // 8 phases a season
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * phase);
}

export function skyState({ minute = 720, season = 'spring', day = 1 } = {}, sky) {
  const h = hourOf(minute), L = lightAt(h, sky, season), row = sky[season] || sky.spring;
  const sun = sunDir(h, sky, season), moon = moonDir(h, sky), mb = moonBright(day, sky, season);
  const M = sky.light.moon;
  // the ONE shadow light: the sun while it has any light, else the moon once the night is deep (both are ~0 at the switch)
  const moonI = M.intensity * (M.moonMin + (1 - M.moonMin) * mb) * smooth(Math.min(1, Math.max(0, (L.night - 0.85) / 0.15)));
  const useSun = L.sunI > 1e-3 || moonI <= 1e-3;
  // the water's sky: dawn / noon / dusk / night colours by the same night number and the sun's height
  const dayness = 1 - L.night, low = 1 - Math.min(1, Math.max(0, sun[1] / 0.5));
  const dawnish = h < 13 ? 1 : 0;
  const skyTop = mixRgb(hexRgb(row.nightSky), mixRgb(hexRgb(row.noonSky), hexRgb(dawnish ? row.dawnSky : row.duskSky), low * 0.85), dayness);
  return {
    h, ...L, sunDir: sun, moonDir: moon, moonBright: mb, moonI,
    light: useSun ? { dir: sun, colour: L.sun, intensity: L.sunI, moon: false } : { dir: moon, colour: hexRgb(M.colour), intensity: moonI, moon: true },
    skyTop, skyHorizon: mixRgb(skyTop, [1, 1, 1], 0.18 * dayness),
    windows: smooth(Math.min(1, Math.max(0, (L.night - sky.light.windowsOn) / 0.3))),
    lamps: smooth(Math.min(1, Math.max(0, (L.night - sky.light.lampsOn) / 0.3))),
  };
}
