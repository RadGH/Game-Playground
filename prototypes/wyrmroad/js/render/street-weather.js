// R6b.3 (2026-12-17): a street's weather changes its LIGHT, not only the wind in its trees (lessons rule 109: weather
// changes the light). The Biome Kit's weather numbers (biomekit/js/weather.js: conditionsOf(kind) → sceneTargets) are
// put on the theme's own light — the theme's numbers are the clear-day look, the weather darkens, greys and tints them
// the same way the Biome Kit's createSceneWeather does to a live scene:
//
//   sun       × light.sun (storm 0.25, fog 0.31, rain 0.44, snow 0.65), warmer / cooler by light.warmth
//   sky fill  × light.hemi, greyed by the gloom
//   fog       toward weather grey (storm grey under heavy gloom, snow-pale in snow), nearer by fogNear / fogFar — but
//             never nearer than FIGHT_CLEAR: the fighters on the road (12–16 m from the camera) stay clear (lessons 75)
//   shadows   × light.shadow (overcast: soft or none)          sky picture   darker under gloom / fog
//
//   const env2 = weatherLight(env, 'storm', { amount: 1 })   // a new env (the theme's untouched); amount 0..1
// Pure (no three.js, no DOM) — tests/render/street-weather.test.mjs.
import { conditionsOf, sceneTargets } from '../../../../biomekit/js/weather.js';

const GREY = '#7d868f', STORM_GREY = '#4f5862', SNOW_FOG = '#d7dee6', WARM = '#ffc27a', COOL = '#c9d8ff';
const CLEAR_WARMTH = 0.15;          // the clear sky's own warmth: a clear street keeps its colours exactly
/** fog never starts nearer than this (m): the road is 12–16 m from the camera */
export const FIGHT_CLEAR = 13;
/** at least this many metres between fog start and full fog */
export const FOG_SPAN = 45;

const lerp = (a, b, t) => a + (b - a) * t;
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** mix two '#rrggbb' colours (sRGB, like the Biome Kit's Color.lerp on stored colours) */
export const mixColour = (a, b, t) => { if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a; const A = hex(a), B = hex(b), k = Math.max(0, Math.min(1, t)); return toHex(A.map((v, i) => lerp(v, B[i], k))); };

/** The light numbers a weather kind gives (the Biome Kit's own), for the street's info and the tests. */
export function weatherTargets(kind) { return sceneTargets(conditionsOf(kind)); }

/**
 * A theme env ({ sky, fog: [colour, near, far], hemi: [sky, ground, intensity], sun: [colour, intensity], … }) under a
 * weather kind. Returns a new env with `weather` (the kind), `shadow` (0..1) and `skyK` (the sky picture's brightness).
 * An unknown kind or 'clear' changes nothing.
 */
export function weatherLight(env, kind, { amount = 1 } = {}) {
  if (!kind || kind === 'clear' || amount <= 0) return { ...env, weather: kind || null, shadow: env.shadow ?? 1, skyK: env.skyK ?? 1 };
  const T = weatherTargets(kind), L = T.light, a = Math.min(1, amount), gloom = T.sky.gloom, fogK = T.precip.mist;
  const out = { ...env, weather: kind };
  // the sun: weaker, warmer or cooler
  let sunC = env.sun[0];
  const dw = L.warmth - CLEAR_WARMTH;
  sunC = dw < 0 ? mixColour(sunC, COOL, -dw * 0.4 * a) : mixColour(sunC, WARM, dw * 0.45 * a);
  out.sun = [sunC, env.sun[1] * lerp(1, L.sun, a)];
  // the sky's fill light: dimmer, greyed by the gloom
  out.hemi = [mixColour(env.hemi[0], GREY, gloom * 0.35 * a), env.hemi[1], env.hemi[2] * lerp(1, L.hemi, a)];
  // fog: toward weather grey (storm grey under heavy gloom; snow-pale in snow), nearer — never over the fight
  let fogC = mixColour(env.fog[0], gloom > 0.6 ? STORM_GREY : GREY, L.fogGrey * 0.85 * a);
  if (T.precip.snow > 0) fogC = mixColour(fogC, SNOW_FOG, T.precip.snow * 0.5 * a);
  if (L.heat > 0) fogC = mixColour(fogC, '#e2cfa4', L.heat * T.sky.haze * 0.7 * a);
  const near = Math.max(Math.min(env.fog[1], FIGHT_CLEAR), env.fog[1] * lerp(1, L.fogNear, a));
  const far = Math.max(near + FOG_SPAN, env.fog[2] * lerp(1, L.fogFar, a));
  out.fog = [fogC, near, far];
  out.shadow = lerp(1, L.shadow, a);
  out.skyK = lerp(1, Math.max(0.55, 1 - 0.4 * gloom - 0.2 * fogK), a);
  out.exposure = (env.exposure ?? 1.08) * lerp(1, 1 - 0.08 * gloom, a);
  out.precip = T.precip;
  return out;
}
