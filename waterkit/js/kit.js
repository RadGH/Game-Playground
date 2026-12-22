// Water Kit — the door. Everything a game or page needs, from one import.
//
//   Styles (pure):   waterStyles(kind?), waterStyle(id), styleFor(kind, biome, { frozen }), KINDS, linearRGB
//   Bodies (pure):   createWaterWorld({ groundAt }) → .add(body) .waterAt .surfaceAt .inWater; waveHG; gridWater(grid)
//   Drawing:         createWaterView(world, { quality }) → group, update, splash, float, warm, setFlow, setQuality, stats
//   Own geometry:    waterMaterial(look, { quality, dir }) + waterAttributes(geometry, water4, foam) + tickWater(t, weather)
//   Sound:           createWaterSound() → start (on a tap), set({ murmur, roar, surf }); waterLevels(world, x, z, { falls })
//   Shared numbers:  WK (time, rain, wind, sky colour, splash rings, flow on/off, extra shine) — one set per page
export { waterStyles, waterStyle, styleFor, KINDS, linearRGB, WATER_DATA, RIVER_DATA } from './styles.js';
export { createWaterWorld, waveHG, waveDamp, gridWater, wobblyRing, polyDistance, roundPath, riverFromLine, WAVE_MODES } from './bodies.js';
export { createWaterView } from './draw.js';
export { createWaterSound, waterLevels, falloff } from './sound.js';
export { waterMaterial, waterAttributes, rippleNormals, WK, LOOKS, REFLECTIONS } from './shader.js';
import { WK } from './shader.js';

/** For a game drawing its own water geometry with waterMaterial: the clock and the weather, once a frame. */
/** A world drawn in units other than metres (Railbloom: 1 unit = a 16 m tile): waves, ripples and splashes keep their real size. */
export function setWaterScale(metresPerUnit = 1) { WK.uWkScale.value = metresPerUnit; }
export function tickWater(t, { rain = null, wind = null, sky = null, shine = null } = {}) {
  WK.uWkTime.value = t;
  if (rain != null) WK.uWkRain.value = Math.max(0, Math.min(1, rain));
  if (wind != null) WK.uWkWind.value = Math.max(0, Math.min(1.5, wind));
  if (sky != null) { if (sky.isColor) WK.uWkSky.value.copy(sky); else WK.uWkSky.value.set(sky); }
  if (shine != null) WK.uWkShine.value = shine;
  WK.uWkSplashLive.value = WK.uWkSplash.value.reduce((n, v) => n + (v.w > 0 && t - v.z < 2.4 && t >= v.z ? 1 : 0), 0);
}
/** A ring on the water at (x, z) now (a game's own splash; createWaterView.splash also throws droplets). */
let ring = 0;
export function waterRing(x, z, strength = 1) { const s = WK.uWkScale.value; WK.uWkSplash.value[ring].set(x * s, z * s, WK.uWkTime.value, strength); ring = (ring + 1) % WK.uWkSplash.value.length; }
