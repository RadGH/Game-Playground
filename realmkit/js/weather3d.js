// Realm Kit W5 — the weather drawn round the camera (2026-12-10): the realm clock, the weather here (js/weather.js, or a
// kind picked in the Look tab), and everything it drives, so the whole scene agrees:
//   • the sky (js/sky.js): cloud cover, gloom, rain haze, fog, lightning; the place's own air (humidity, warmth, height)
//   • the clouds (js/clouds3d.js): the weather picture over the realm, built again as the clock runs
//   • the ONE wind (Tree Kit createWind, shared with the grass): strength, gusts and direction from the weather; wet bark
//     and leaves (uTreeSnow.y) and snow on the crowns (uTreeSnow.x)
//   • rain and snow near the camera (Tree Kit createPrecipitation: streaks leaning with the wind, splashes, veils, mist,
//     snowfall), lightning (Tree Kit createLightning)
//   • the ground (js/groundmat.js reads the picture: wet ground darkens and shines, puddles on flat ground ring in the
//     rain, snow lies on flat ground, the clouds' shadows move over the land)
//   • the water (rain rings: Water Kit surface-glsl.js WS_RAIN)
//   • a band of fog in the valleys round the camera (AIR_GLSL uFog)
//
//   const wx = createWeather3D({ THREE, scene, renderer, realm, quality, sky, look, wind, water, clouds })
//   wx.setTime(hours) / wx.setDay(d) / wx.setClock(realm seconds a real second: 0 stopped, 60 = 1 h a minute) / wx.setMode('live' | kind)
//   wx.update(dt, camera)     every frame, after the camera moved, before the ground and trees update
//   wx.warm(camera)           the rain / snow / splash shaders built now (behind the loading screen), not at the first rain
//   wx.t                      realm time in hours (day × 24 + hours) — the weather's t
//   wx.here                   the weather at the camera as drawn (eased): { kind, cloud, precip, rain, snow, fog, wind, … }
//   wx.describe()             one line for the Look tab ("Rain · 14 °C · wind 23 km/h from the west · …")
//   wx.stats()
import { createPrecipitation } from '../../treekit/js/weather-fx.js';
import { WEATHER_QUALITY, createLightning } from '../../treekit/js/weather.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { KIND_WEATHER } from './weather.js';

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const NUM = ['cloud', 'precip', 'rain', 'snow', 'fog', 'wind', 'gust', 'wet', 'snowCover', 'lightning', 'tempC', 'humidity', 'tintK'];
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const KIND_LABEL = { clear: 'Clear', cloudy: 'Cloudy', fog: 'Fog', rain: 'Rain', storm: 'Storm', snow: 'Snow', dust: 'Dust storm', blizzard: 'Blizzard', strange: 'Strange light' };

export function createWeather3D({ THREE, scene, renderer, realm, quality = 'medium', sky, look, wind, water = null, clouds, seed = 1 }) {
  const W = realm.weather;
  let hours = 10.5, day = 0, clock = 0, mode = 'live', hazeK = 1;
  const here = { kind: 'clear', angle: 0 }, target = { kind: 'clear', angle: 0 };
  for (const k of NUM) { here[k] = 0; target[k] = 0; }
  let sinceSample = 1e9, snap = true, lastRefresh = null, sinceFog = 1e9, fogBase = 0, sinceDescribe = 1e9, next = null;
  const T = () => day * 24 + hours;
  // the picture's weather at a point: the live model, or the picked kind everywhere
  const kindPoint = (k, out) => { const K = KIND_WEATHER[k]; out.cloud = K.cloud; out.precip = K.precip; out.wet = K.wet; out.snowCover = K.snowCover; out.snowShare = K.snow > 0 ? 1 : 0; out.lightning = K.lightning; return out; };
  clouds.setWeather((x, z, out) => (mode === 'live' ? W.sky(x, z, T(), out, true) : kindPoint(mode, out)));
  // rain and snow round the camera (Tree Kit); drawn after the clouds (they are nearer)
  const q = quality === 'high' ? 'high' : quality === 'low' ? 'low' : 'medium';
  const gfx = { ...WEATHER_QUALITY[q], debris: 0, spray: q === 'low' ? 0 : WEATHER_QUALITY[q].spray };
  const precip = createPrecipitation(scene, gfx, { wind });
  for (const m of precip.all) m.mesh.renderOrder = 11;
  const lightning = createLightning({ seed });
  // where a raindrop lands (Tree Kit splashes ask hundreds of times when the rain starts): the water per 2 m cell, kept
  // while the camera stays near (a full surface lookup each time was a 31 ms step when a shower began)
  const wetCells = new Map(); let wetAt = [0, 0];
  const waterAt = (x, z) => {
    const k = Math.floor(x / 2) * 65536 + Math.floor(z / 2);
    let w = wetCells.get(k);
    if (w === undefined) { const s = realm.waterAt(x, z); w = s == null ? null : { surface: s }; wetCells.set(k, w); if (wetCells.size > 6000) wetCells.clear(); }
    return w;
  };
  const terrain = { heightAt: (x, z) => realm.groundAt(x, z), waterAt };
  const rainCol = new THREE.Color(), fogC = new THREE.Color();
  const U = look.uniforms;
  const pt = {};
  let flash = 0, clockT = 0, veils = true, tintC = [1, 1, 1];
  const layer = { cv: null, builds: -1 };

  function sampleTarget(camera) {
    const P = camera.position;
    if (mode === 'live') { W.at(P.x, P.z, T(), target); target.tintK = 0; }
    else {
      const K = KIND_WEATHER[mode];
      for (const k of Object.keys(K)) target[k] = K[k];
      target.tintK = K.tintK || 0; if (K.tint) tintC = K.tint;          // (2026-12-28) a picked kind's own air colour
      target.tempC = W.tempC(P.x, P.z, T()) - 3 * K.precip;
      if (K.snow > 0) target.tempC = Math.min(target.tempC, -2);          // (a picked snow is cold, a picked rain above freezing)
      if (K.rain > 0) target.tempC = Math.max(target.tempC, 3);
      target.humidity = realm.fields?.rainAt ? realm.fields.rainAt(P.x, P.z) : 0.5;
      target.kind = mode; target.angle = realm.fields?.wind ?? 0;
    }
    if (mode === 'live') target.angle = target.windAngle;
  }
  function areaCover(P) {
    // the dome's overcast: the picture round the camera (it carries on past the deck's far edge)
    let s = 0, n = 0;
    for (const [dx, dz, w] of [[0, 0, 2], [8000, 0, 1], [-8000, 0, 1], [0, 8000, 1], [0, -8000, 1]]) { clouds.sample(P.x + dx, P.z + dz, pt); s += pt.cloud * w; n += w; }
    return s / n;
  }

  const wx = {
    precip, lightning,
    get t() { return T(); }, get hours() { return hours; }, get day() { return day; }, get clock() { return clock; }, get mode() { return mode; },
    here,
    setTime(h) { hours = ((h % 24) + 24) % 24; snap = true; lastRefresh = null; },
    setDay(d) { day = Math.max(0, Math.floor(d)); snap = true; lastRefresh = null; },
    setHaze(k) { hazeK = k; },
    setClock(c) { clock = Math.max(0, +c || 0); },
    setMode(m) { mode = KIND_WEATHER[m] ? m : 'live'; snap = true; lastRefresh = null; },
    /** Build the rain / snow shaders now (they are hidden until it rains). */
    async warm(camera) {
      const t0 = performance.now();
      for (const m of precip.all) await warmShaders(renderer, m.mesh, { camera, scene, into: ['screen'], hidden: true, timeout: 10000 }).catch(() => null);
      return { ms: Math.round(performance.now() - t0), meshes: precip.all.length };
    },
    update(dt, camera) {
      // the realm clock (Look tab: stopped, 1 h a minute, 1 h in 5 s)
      if (clock > 0) { hours += dt * clock / 3600; while (hours >= 24) { hours -= 24; day++; } }      // (clock: realm seconds a real second)
      sky.setTime(hours, { haze: hazeK, day });
      const P = camera.position;
      // a new weather picture every 3 minutes of realm time (or at once after a jump: the time slider, a picked kind)
      const t = T();
      // (all at once only for the first picture — behind the loading screen — and for a picked kind, which is quick; a jump of
      // the clock builds the new one a few rows a frame while the old one stays up)
      if (lastRefresh == null || Math.abs(t - lastRefresh) > 0.05) { clouds.refresh(t, !clouds.stats.builds || mode !== 'live'); lastRefresh = t; }
      // the weather here: sampled a few times a second, eased (a jump in time settles in a moment, not a cut)
      sinceSample += dt;
      if (sinceSample > 0.2 || snap) { sampleTarget(camera); sinceSample = 0; }
      const k = snap ? 1 : 1 - Math.exp(-dt / 1.1);
      for (const n of NUM) here[n] += (target[n] - here[n]) * k;
      let dA = target.angle - here.angle; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); here.angle += dA * k;
      here.kind = target.kind; snap = false;
      // the sky: cover round the camera, gloom from rain, rain haze, fog, the lightning
      const L = lightning.update(dt, here.lightning);
      flash = L.flash * 0.9 * (0.5 + 0.5 * here.lightning);
      const cover = mode === 'live' ? Math.max(here.cloud * 0.6 + areaCover(P) * 0.4, here.cloud) : here.cloud;
      sky.setWeather({ cover, gloom: clamp01(here.precip * 0.9 + here.lightning * 0.3 + smooth(0.7, 1, cover) * 0.25), precip: here.precip, fog: here.fog, flash, tintK: here.tintK || 0, tr: tintC[0], tg: tintC[1], tb: tintC[2] });
      sky.setPlace({ humidity: here.humidity, temp: realm.fields?.tempAt ? realm.fields.tempAt(Math.max(0, Math.min(realm.size, P.x)), Math.max(0, Math.min(realm.size, P.z)), 0) : 0.5, alt: Math.max(0, P.y) });
      // the ONE wind: from the weather (the grass and the trees lean together), wet and snowy crowns
      wind.setFromWeather({ wind: here.wind, gust: here.gust, angle: here.angle, snow: here.snowCover });
      wind.setWet(here.wet);
      // the cloud base comes down in heavy rain; the deck drifts with the wind
      clouds.setDeckDrop(700 * here.precip);
      clouds.update(camera, dt, { wind, slice: quality === 'low' ? 0.35 : 0.6 });
      // a band of fog lying in the valleys round the camera (the lowest ground within ~1.5 km, a second at a time)
      sinceFog += dt;
      if (sinceFog > 1) {
        sinceFog = 0;
        let lo = Infinity;
        for (let r = 0; r <= 1500; r += 500) for (let a = 0; a < 6; a++) { const x = P.x + Math.cos(a * 1.047 + r) * r, z = P.z + Math.sin(a * 1.047 + r) * r; lo = Math.min(lo, Math.max(realm.planH(x, z), 0)); if (r === 0) break; }
        fogBase = lo;
      }
      const fg = smooth(0.05, 0.9, here.fog - 0.5 * here.precip);       // (rain's mist is in the haze, not the valley band)
      // (a layer: full below its top — the valley floor + 30–120 m — thinning within ~20–40 m above it, so it lies IN the
      // valleys and the ridges stand out of it, not a white wall)
      sky.env.uFog.set(fogBase + 30 + 90 * fg, 1 / (18 + 22 * fg), fg > 0.01 ? 0.0022 * Math.pow(fg, 1.2) : 0, 0);
      // rain and snow round the camera (only near the ground: flying high above the cloud base there is none)
      if (Math.hypot(P.x - wetAt[0], P.z - wetAt[1]) > 300) { wetCells.clear(); wetAt = [P.x, P.z]; }
      const above = P.y - Math.max(0, realm.planH(P.x, P.z));
      const nearK = 1 - smooth(clouds.deckY * 0.45, clouds.deckY * 0.8, above);
      const rain = here.rain * nearK, snow = here.snow * nearK;
      // the Tree Kit's veils, curtain and ground mist are made to be seen from eye height: flying above the ground they
      // would read as a pale band across the view, so they are on only near the ground (the streaks stay: you fly in the rain)
      const low = above < 160;
      if (low !== veils) { veils = low; precip.limit({ sheets: low && gfx.sheets, rainSheets: low && gfx.sheets, curtains: low && gfx.curtains, mist: low && gfx.mist }); }
      fogC.copy(sky.env.uHazeCol);
      rainCol.copy(fogC).lerp(sky.env.uSkyCol, 0.4).multiplyScalar(0.75 + 0.25 * (1 - here.precip));
      precip.update(dt, { camera, wind, terrain, weather: { rain, snow, mist: Math.max(here.fog * 0.5, rain * 0.6), gloom: here.precip * 0.8, cloud: here.cloud, dust: 0 }, colour: rainCol, flash, viewHeight: innerHeight, fogColour: fogC, debris: null, wet: here.wet, daylight: clamp01(sky.env.sunUp * 4 + 0.3) });
      // the ground: rain rings in the puddles; the water: rain rings
      clockT += dt;
      U.uWxNear.value.set(rain, here.wet, clockT, quality === 'low' ? 0 : 1);
      if (water?.setRain) water.setRain(rain);
      // the Look tab's line
      sinceDescribe += dt;
      if (sinceDescribe > 2 && mode === 'live') { sinceDescribe = 0; const pk = W.nextPeak(P.x, P.z, t, 12); next = pk.precip > 0.15 ? pk : null; }
    },
    describe() {
      const h = here, kindW = KIND_LABEL[h.kind] || h.kind;
      const kmh = Math.round(h.wind * 55 + 2);
      const from = Math.round(((Math.atan2(-Math.cos(here.angle), Math.sin(here.angle)) * 180 / Math.PI + 360) % 360) / 45) % 8;      // the side it blows FROM (north = −z)
      let s = `${kindW} · ${Math.round(h.tempC)} °C · wind ${kmh} km/h from the ${COMPASS[from]}`;
      if (mode === 'live' && next && h.precip < 0.12) { const dh = next.t - T(); s += dh < 0.5 ? ' · rain about to start' : ` · ${here.tempC < 1 ? 'snow' : 'rain'} in about ${dh < 1.5 ? Math.round(dh * 60) + ' min' : Math.round(dh) + ' h'}`; }
      if (mode !== 'live') s += ' (picked)';
      return s;
    },
    /**
     * The weather as a map layer (js/mapview.js setOverlay): cloud as soft white, rain blue, snow pale violet, thunder
     * deep violet (the picture the clouds are drawn from), and the fronts as map lines — cold blue with teeth, warm red
     * with bumps, squall lines violet — pointing the way they move. Colours, never black (painter's rule).
     */
    mapLayer(ctx, view, w, h) {
      const P = clouds.picture();
      if (layer.builds !== clouds.stats.builds || !layer.cv) {
        layer.builds = clouds.stats.builds;
        const n = P.n;
        layer.cv ||= Object.assign(document.createElement('canvas'), { width: n, height: n });
        const id = layer.cv.getContext('2d').createImageData(n, n);
        for (let k = 0; k < n * n; k++) {
          const c = P.data[k * 4] / 255, p = P.data[k * 4 + 1] / 255, sn = P.snow[k] / 255;
          let r = 246, g = 248, b = 252, a = 0.62 * smooth(0.18, 0.9, c);
          if (p > 0.04) { const pr = smooth(0.04, 0.6, p); r += (((1 - sn) * 70 + sn * 222) - r) * pr; g += (((1 - sn) * 128 + sn * 214) - g) * pr; b += (((1 - sn) * 214 + sn * 250) - b) * pr; a = Math.max(a, 0.35 + 0.4 * pr); }
          if (p > 0.7 && sn < 0.3) { r = 120; g = 82; b = 196; }
          id.data.set([r, g, b, Math.round(a * 230)], k * 4);
        }
        layer.cv.getContext('2d').putImageData(id, 0, 0);
      }
      const sx = x => (x - view.x) / view.mpp + w / 2, sz = z => (z - view.z) / view.mpp + h / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(layer.cv, sx(P.x0), sz(P.z0), P.size / view.mpp, P.size / view.mpp);
      if (mode !== 'live') return;
      const COL = { cold: '#2f6fc0', warm: '#c0503e', squall: '#7a4fb8' };
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const s of W.systems(T())) {
        const pts = s.line(40).filter(p => p[2] > 0.12);
        if (pts.length < 2) continue;
        ctx.strokeStyle = COL[s.type]; ctx.fillStyle = COL[s.type]; ctx.lineWidth = 3;
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(sx(p[0]), sz(p[1])) : ctx.moveTo(sx(p[0]), sz(p[1])))); ctx.stroke();
        // the marks on the side it moves toward, every few points
        const step = Math.max(2, Math.round(28 / Math.max(1, Math.hypot(sx(pts[1][0]) - sx(pts[0][0]), sz(pts[1][1]) - sz(pts[0][1])))));
        for (let i = 1; i < pts.length - 1; i += step) {
          const x = sx(pts[i][0]), y = sz(pts[i][1]), fx = s.dir[0], fz = s.dir[1];
          const tx = sx(pts[i + 1][0]) - sx(pts[i - 1][0]), ty = sz(pts[i + 1][1]) - sz(pts[i - 1][1]), tl = Math.hypot(tx, ty) || 1, ux = tx / tl * 7, uy = ty / tl * 7;
          ctx.beginPath();
          if (s.type === 'warm') ctx.arc(x, y, 6, Math.atan2(fz, fx) - Math.PI / 2, Math.atan2(fz, fx) + Math.PI / 2);
          else { ctx.moveTo(x - ux, y - uy); ctx.lineTo(x + fx * 10, y + fz * 10); ctx.lineTo(x + ux, y + uy); }
          ctx.closePath(); ctx.fill();
        }
      }
    },
    stats() { return { mode, t: +T().toFixed(2), kind: here.kind, cloud: +here.cloud.toFixed(2), rain: +here.rain.toFixed(2), snow: +here.snow.toFixed(2), fog: +here.fog.toFixed(2), wind: +here.wind.toFixed(2), wet: +here.wet.toFixed(2), clouds: clouds.stats, fx: { rain: precip.state?.rain ?? null } }; },
  };
  return wx;
}
