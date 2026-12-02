// Biome Kit — the weather drawn on a scene (2026-12-01). ONE conditions object (js/weather.js createWeatherState) drives
// every part, so a storm is a storm everywhere at once: the Tree Kit's ONE wind (bend, gusts, snow on the crowns, wet and
// dry leaves), the Tree Kit's ONE weather (rain that leans with that wind, splashes, mist, puddles, snowfall, blown dust or
// leaves — treekit/js/weather-fx.js), the Biome Kit's ground, rocks, props and grass (wet, snow cover, drought —
// setBiomeWeather), the sun, sky light, shadows and fog (overcast dimming, fog closing in, warm heat haze), and lightning.
//
//   const wx = createSceneWeather(scene, { wind, sun, hemi, heightAt, quality, kind: 'clear' })
//   wx.captureBase()                 after the scene's own clear-day light / fog are set (a mood, a style): weather is
//                                    laid on top of these, so switching style keeps the weather
//   wx.set('storm', { seconds: 8 })  a smooth change (from wherever it is now)
//   wx.setGroup(biomeGroup)          the built biome (its grass field follows the weather too)
//   wx.update(dt, { camera, viewHeight }) → { cond, targets, flash, bump, sky }   once a frame, after the camera moved
//       sky: what a page's own sky dome should do { clouds, gloom, sunGlow, flash, haze, grey: THREE.Color }
//   wx.warm()                        build the rain / snow / puddle shaders now (three invisible frames), not at the first storm
//   wx.setPixelScale(k, cell)        fatter rain streaks for low-resolution looks (pixel art, PS1): k = screen ÷ picture
//                                    pixels; cell = metres per picture pixel in a flat (orthographic) view, 0 otherwise
//   wx.state                          the createWeatherState (its .ground, .kind, .conditions)
//   wx.stats() · wx.dispose()
import * as THREE from 'three';
import { createWeather, DEBRIS } from '../../treekit/js/weather-fx.js';
import { createLightning } from '../../treekit/js/weather.js';
import { createWeatherState, sceneTargets } from './weather.js';
import { setBiomeWeather } from './build.js';

const GREY = new THREE.Color('#7d868f'), STORM_GREY = new THREE.Color('#4f5862'), HEAT = new THREE.Color('#e2cfa4'), SNOWFOG = new THREE.Color('#d7dee6');
const WARM_SUN = new THREE.Color('#ffc27a'), COOL_SUN = new THREE.Color('#c9d8ff'), FLASH = new THREE.Color('#dfe8ff');

export function createSceneWeather(scene, { wind = null, sun = null, hemi = null, heightAt = () => 0, quality = 'medium', kind = 'clear', seconds = 8, rates = {}, baseSnow = 0, group = null, seed = 7 } = {}) {
  const state = createWeatherState({ kind, seconds, rates });
  // the Tree Kit's weather: rain, splashes, puddles (sky reflections at most — the mirror needs its own render pass),
  // snowfall and blown things; the ground darkening is ours (BK_WEATHER), so its sheet only adds puddles and shine
  const q = quality === 'high' ? 'medium' : quality;
  const fx = createWeather(scene, { quality: q, wind, heightAt, sun, darkenGround: false, debrisFor: k => (k ? DEBRIS[k] : null), treeLine: 0.6 });
  const lightning = createLightning({ seed });
  const base = { sun: 1, sunC: new THREE.Color(1, 1, 1), hemi: 1, hemiSky: new THREE.Color(1, 1, 1), fog: new THREE.Color('#b8d4ea'), near: 200, far: 760, shadow: 1, captured: false };
  let biome = group, pixel = 1, snowBase = baseSnow;
  const streakW = { near: fx.precip.streaks?.uniforms.uWidth.value ?? 0.016, far: fx.precip.far?.uniforms.uWidth.value ?? 0.03 };
  let minLen = 0;      // a flat view: drops at least this long (the Tree Kit weather sets their length each frame)
  const sky = { clouds: 0, gloom: 0, sunGlow: 1, flash: 0, haze: 0, grey: new THREE.Color() };
  const out = { cond: state.conditions, targets: sceneTargets(state.conditions), flash: 0, bump: 0, sky };

  const wx = {
    state, fx, base,
    get kind() { return state.kind; },
    set(k, o) { state.set(k, o); return wx; },
    setGroup(g) { biome = g; return wx; },
    /** The biome's own snow on the trees (a frostwood is snowy in any weather). */
    setBaseSnow(v) { snowBase = v || 0; return wx; },
    captureBase() {
      if (sun) { base.sun = sun.intensity; base.sunC.copy(sun.color); base.shadow = sun.shadow?.intensity ?? 1; }
      if (hemi) { base.hemi = hemi.intensity; base.hemiSky.copy(hemi.color); }
      if (scene.fog) { base.fog.copy(scene.fog.color); base.near = scene.fog.near; base.far = scene.fog.far; }
      base.captured = true;
      return wx;
    },
    /** Draw every weather piece once, invisibly, over the next three frames, so no shader is built when the first storm comes
     *  (lessons rule 29). Call it when the scene starts being drawn (a page after its first build, a game after loading). */
    warm() { fx.setQuality(fx.quality); return wx; },
    setPixelScale(k = 1, cell = 0) {
      pixel = Math.max(1, k);
      const S = fx.precip.streaks?.uniforms, Fr = fx.precip.far?.uniforms;
      // cell: metres per picture pixel in a flat (orthographic) view — a drop must be at least that wide or it vanishes
      if (S) { S.uWidth.value = Math.max(streakW.near * Math.min(6, pixel), cell * 0.9); minLen = cell * 5; }
      if (Fr) { Fr.uWidth.value = Math.max(streakW.far * Math.min(4, pixel), cell * 0.9); }
      return wx;
    },
    update(dt, { camera = null, viewHeight } = {}) {
      if (!base.captured) wx.captureBase();
      const c = state.update(dt), T = sceneTargets(c);
      out.cond = c; out.targets = T;
      // lightning: the sky flickers, the land lights a moment later
      const L = lightning.update(dt, T.precip.lightning);
      out.flash = L.flash; out.bump = L.bump;
      // the wind and the trees
      if (wind) {
        wind.setFromWeather({ strength: T.wind.strength, gust: T.wind.gust });
        wind.setSnow(Math.max(snowBase, T.trees.snow), { now: true });
        wind.setDry(T.trees.dry);
      }
      // ground, rocks, props, grass
      setBiomeWeather(biome, { wet: T.ground.wet, snow: T.ground.snow, dry: T.ground.dry, height: T.grass.height });
      // light and fog, on top of the clear-day values
      const Lt = T.light;
      if (sun) {
        sun.intensity = base.sun * Lt.sun;
        sun.color.copy(base.sunC);
        if (Lt.warmth > 0) sun.color.lerp(WARM_SUN, Lt.warmth * 0.45); else sun.color.lerp(COOL_SUN, -Lt.warmth * 0.4);
        if (sun.shadow && 'intensity' in sun.shadow) sun.shadow.intensity = base.shadow * Lt.shadow;
      }
      if (hemi) {
        hemi.intensity = base.hemi * Lt.hemi + L.bump * 2.2;
        hemi.color.copy(base.hemiSky).lerp(GREY, T.sky.gloom * 0.35);
        if (L.bump > 0) hemi.color.lerp(FLASH, Math.min(1, L.bump));
      }
      if (scene.fog) {
        const f = scene.fog;
        f.color.copy(base.fog).lerp(T.sky.gloom > 0.6 ? STORM_GREY : GREY, Lt.fogGrey * 0.85);
        if (Lt.heat > 0) f.color.lerp(HEAT, Lt.heat * T.sky.haze * 0.7);
        if (T.ground.snow > 0 || c.snow > 0) f.color.lerp(SNOWFOG, Math.max(c.snow * 0.5, T.ground.snow * 0.25));
        f.near = base.near * Lt.fogNear; f.far = Math.max(f.near + 20, base.far * Lt.fogFar);
      }
      // what a page's sky dome should do
      sky.clouds = T.sky.clouds; sky.gloom = T.sky.gloom; sky.sunGlow = T.sky.sunGlow; sky.flash = L.flash; sky.haze = T.sky.haze;
      sky.grey.copy(scene.fog ? scene.fog.color : GREY);
      // rain, snow, splashes, puddles, blown dust / leaves (round the camera)
      if (camera) fx.update(dt, { camera, weather: T.precip, wet: T.ground.wet, flash: L.flash, viewHeight, biome: T.debris, daylight: 1 });
      if (minLen > 0) for (const s of [fx.precip.streaks, fx.precip.far]) if (s) s.uniforms.uLen.value = Math.max(s.uniforms.uLen.value, minLen);
      // a flat view looks down from far off: the Tree Kit's wet sheet round the stand-in camera shows as one pale blob in
      // pixel art, and the ground mist band and rain curtains (sheets made to be seen from eye height) as pale pools, so they are hidden there — the Biome Kit ground draws its own dark puddles (BK_WEATHER) in every view
      if (minLen > 0) { fx.ground.group.visible = false; for (const m of [fx.precip.mist, fx.precip.curtain, fx.precip.sheets]) if (m) m.mesh.visible = false; }
      return out;
    },
    stats() { return { kind: state.kind, changing: state.changing, ...state.ground, rain: +out.cond.rain.toFixed(2), snow: +out.cond.snow.toFixed(2), wind: +(wind?.strength ?? 0).toFixed(2), flash: +out.flash.toFixed(2), fx: fx.stats() }; },
    dispose() { fx.dispose(); setBiomeWeather(null, {}); },
  };
  return wx;
}
