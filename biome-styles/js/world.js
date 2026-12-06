// Biome Styles — the scene every style draws: one Biome Kit biome (or a small region of four) on rolling ground, the
// sun and sky light, a painted sky dome, and the camera views. All through the kits' doors (biomekit/js/kit.js,
// treekit/js/kit.js); nothing in the kits is changed.
//
//   const W = createWorld(renderer)
//   await W.build({ biome, seed, quality })   → { group, plan, stats }   (biome 'region' = four biomes side by side)
//   W.mood(name, over)                        sky, fog and light for a biome's mood, with a style's changes on top
//   W.view(name) / W.fly(t)                   the preset views and the slow fly-through
//   W.tick(dt, t, camera)                     wind, weather, grass round the camera, the sky dome following the camera
//   W.build({ …, river })                     river: a Biome Kit river style id, 'auto' (the biome's own) or null — a river
//                                             cut across the place (carveRiver) with its bank, plants, stones and stand-in water
//   W.weather                                 the Biome Kit's scene weather (biomekit/js/weather-scene.js): W.weather.set('storm')
//                                             — one conditions object drives the trees, ground, grass, rocks, light, fog, sky,
//                                             rain and snow; it sits on top of the mood, so every style keeps the weather
import * as THREE from 'three';
import { createWind, WIND_PRESETS } from '../../treekit/js/kit.js';
import { getBiome, planBiome, planRegion, buildBiome, tickGrass, createSceneWeather, riverStyle, riverStyleOf, carveRiver, buildRiverPreview } from '../../biomekit/js/kit.js';

// the mood of a biome (the same six the Biome Kit page uses), as sky top / horizon, fog and light
export const MOODS = {
  clear: { top: '#5f95d0', sky: '#9cc4e8', fog: '#b8d4ea', hemi: 1.3, sun: 2.6, sunC: '#fff0d0', near: 200, far: 760, ground: '#4a5a30' },
  haze: { top: '#7b98a8', sky: '#a9bcc4', fog: '#b5c3c6', hemi: 1.4, sun: 1.9, sunC: '#fff4dc', near: 120, far: 560, ground: '#3e4c30' },
  cold: { top: '#7e9cbc', sky: '#b7c9da', fog: '#c8d4de', hemi: 1.5, sun: 2.1, sunC: '#f2f6ff', near: 160, far: 640, ground: '#6d7680' },
  gloom: { top: '#3e3a4a', sky: '#5d5866', fog: '#6a6470', hemi: 1.05, sun: 1.3, sunC: '#e8d6c8', near: 90, far: 480, ground: '#3a3238' },
  dusk: { top: '#7d6f98', sky: '#d9a777', fog: '#d2ab86', hemi: 1.15, sun: 2.2, sunC: '#ffc890', near: 140, far: 600, ground: '#4a3a24' },
  glow: { top: '#5a8cc0', sky: '#8fb9d8', fog: '#a7c6d8', hemi: 1.35, sun: 2.2, sunC: '#fff2dc', near: 160, far: 620, ground: '#3e5a3a' },
};

// K11 ground cover (Biome Kit: painted plants out to 80–150 m, ground painted under them); ?cover=0 = the old blade field
const COVER = typeof location === 'undefined' || new URLSearchParams(location.search).get('cover') !== '0';

// the land: the Biome Kit page's rolling ground (each biome's `relief` scales it)
export const groundFn = amp => (x, z) => amp * (3 * Math.sin(x * 0.035 + 1.3) * Math.cos(z * 0.028 - 0.4) + 1.4 * Math.sin(x * 0.085 + z * 0.06) + 0.45 * Math.sin(x * 0.21 - z * 0.17));

// the small region: four biomes in four soft-edged quarters around the middle
export const REGION_BIOMES = ['temperate_deciduous', 'meadow', 'mushroom_forest', 'crystal_fields'];
const REGION = 200;
const RIVER_W = 9;   // the preview river's width in metres

// ------------------------------------------------------------------ the sky dome (a painted gradient, clouds, stars, a moon)
const SKY_VERT = /* glsl */`varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FRAG = /* glsl */`
  varying vec3 vDir;
  uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBelow; uniform vec3 uSunDir; uniform vec3 uSunCol;
  uniform vec3 uCloudCol; uniform float uClouds; uniform float uStars; uniform float uMoon; uniform float uTime; uniform float uSunGlow;
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 c = y > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.75, y), 0.8)) : mix(uHorizon, uBelow, smoothstep(0.0, -0.25, y));
    float sd = max(dot(d, uSunDir), 0.0);
    c += uSunCol * (pow(sd, 8.0) * 0.18 + pow(sd, 90.0) * 0.6) * uSunGlow;
    if (uClouds > 0.0 && y > 0.0) {
      vec2 p = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.004, 0.0);
      float n = n3(vec3(p, 0.0)) * 0.55 + n3(vec3(p * 2.1, 1.3)) * 0.3 + n3(vec3(p * 4.3, 2.7)) * 0.15;
      float cl = smoothstep(0.52, 0.78, n) * smoothstep(0.0, 0.2, y) * uClouds;
      vec3 cc = mix(uHorizon * 1.08, uCloudCol, 0.6 + 0.4 * n);
      c = mix(c, cc, cl * 0.8);
    }
    if (uStars > 0.0 && y > 0.0) {
      vec3 q = d * 260.0; vec3 cell = floor(q); float s = h3(cell);
      float star = step(0.985, s) * smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * (0.5 + 0.5 * sin(uTime * 2.0 + s * 60.0));
      c += vec3(0.85, 0.9, 1.0) * star * uStars * smoothstep(0.02, 0.25, y);
    }
    if (uMoon > 0.0) {
      vec3 md = normalize(uSunDir);
      float m = dot(d, md);
      c += vec3(0.9, 0.93, 1.0) * smoothstep(0.9993, 0.99955, m) * uMoon + vec3(0.35, 0.42, 0.6) * pow(max(m, 0.0), 40.0) * 0.25 * uMoon;
    }
    gl_FragColor = vec4(c, 0.0);
  }`;

export function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#b8d4ea', 200, 760);
  const hemi = new THREE.HemisphereLight('#dfeeff', '#4a5a30', 1.3);
  const sun = new THREE.DirectionalLight('#fff0d0', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(hemi, sun, sun.target);
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });

  // the sky: its own little scene, drawn first with the perspective camera (so an orthographic view still gets a sky)
  const skyScene = new THREE.Scene();
  const skyU = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBelow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0.45, 0.75, 0.32).normalize() }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uCloudCol: { value: new THREE.Color(1, 0.98, 0.95) }, uClouds: { value: 0.6 }, uStars: { value: 0 }, uMoon: { value: 0 }, uTime: { value: 0 }, uSunGlow: { value: 1 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
  sky.material.userData.bsSkip = true; sky.frustumCulled = false; skyScene.add(sky);

  const W = { scene, skyScene, sky, skyU, hemi, sun, wind, group: null, plan: null, groundAt: () => 0, center: new THREE.Vector3(), info: null, built: null };
  // the weather (2026-12-01): phones get the Tree Kit weather's Low tier (no reflections, fewer drops)
  const phoneish = typeof innerWidth !== 'undefined' && innerWidth <= 820;
  W.weather = createSceneWeather(scene, { wind, sun, hemi, heightAt: (x, z) => W.groundAt(x, z), quality: phoneish ? 'low' : 'medium', seconds: 6 });
  const skyBase = { top: new THREE.Color(), horizon: new THREE.Color(), clouds: 0.6, sunGlow: 1, cloudC: new THREE.Color() };
  const _c = new THREE.Color();

  /** Sky, fog and light for a mood; `over` (a style) may change any of them. */
  W.mood = (name, over = {}) => {
    const s = { ...(MOODS[name] || MOODS.clear), ...over };
    skyU.uTop.value.set(s.top); skyU.uHorizon.value.set(s.skyFog ? s.fog : s.sky); skyU.uBelow.value.set(s.below || s.fog);
    skyU.uClouds.value = s.clouds ?? 0.6; skyU.uCloudCol.value.set(s.cloudC || '#fbf8f2'); skyU.uStars.value = s.stars ?? 0; skyU.uMoon.value = s.moon ?? 0; skyU.uSunGlow.value = s.sunGlow ?? 1;
    scene.fog.color.set(s.fog); scene.fog.near = s.near; scene.fog.far = s.far;
    hemi.intensity = s.hemi; hemi.color.set(s.hemiSky || '#dfeeff'); hemi.groundColor.set(s.ground);
    sun.intensity = s.sun; sun.color.set(s.sunC); skyU.uSunCol.value.set(s.sunC);
    const dir = s.sunDir || [0.45, 0.75, 0.32];
    skyU.uSunDir.value.set(...dir).normalize();
    sun.shadow.intensity = s.shadow ?? 1;
    W.sunDir = skyU.uSunDir.value;
    frameSun();
    skyBase.top.copy(skyU.uTop.value); skyBase.horizon.copy(skyU.uHorizon.value); skyBase.clouds = skyU.uClouds.value; skyBase.sunGlow = skyU.uSunGlow.value; skyBase.cloudC.copy(skyU.uCloudCol.value);
    W.weather.captureBase();
    return s;
  };
  function frameSun() {
    const r = W.built?.region ? 140 : 110, t = W.center;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 + 200 }); sun.shadow.camera.updateProjectionMatrix();
    const d = W.sunDir || skyU.uSunDir.value;
    sun.position.set(t.x + d.x * 160, t.y + d.y * 160, t.z + d.z * 160); sun.target.position.copy(t);
  }

  /** Build a biome (or 'region') — the old one is thrown away. */
  W.build = async ({ biome = 'temperate_deciduous', seed = 1, quality = 'medium', river = null } = {}) => {
    if (W.group) { W.group.userData.dispose(); W.group = null; }
    if (W.river) { W.river.dispose(); W.river = null; }
    let plan, groundAt, group, mood;
    if (biome === 'region') {
      groundAt = groundFn(1);
      const cells = REGION_BIOMES.map((id, i) => ({ id, x: (i % 2 ? 1 : -1) * 55, z: (i < 2 ? -1 : 1) * 55 }));
      const biomeAt = (x, z) => { let b = cells[0], d = Infinity; for (const c of cells) { const dd = (c.x - x) ** 2 + (c.z - z) ** 2; if (dd < d) { d = dd; b = c; } } return b.id; };
      plan = planRegion({ biomeAt, bounds: [-REGION / 2, -REGION / 2, REGION / 2, REGION / 2], seed, groundAt, density: 0.85, blend: 12 });
      group = await buildBiome(plan, { quality, wind, groundAt, biomeAt, groundSize: REGION + 80, cover: COVER });
      mood = 'clear';
    } else {
      const B = getBiome(biome); groundAt = groundFn(B.relief ?? 1);
      let avoid = null, R = null, path = null, style = null;
      if (river) {
        // a meandering river across the place, in front of the walk-in view (flows from -x to +x)
        style = river === 'auto' ? riverStyleOf(biome) : riverStyle(river);
        path = []; for (let x = -125; x <= 125; x += 5) path.push([x, 52 + 9 * Math.sin(x * 0.028 + 0.6)]);
        if (groundAt(...path[0]) < groundAt(...path.at(-1))) path.reverse();   // it flows from the higher end
        R = carveRiver(groundAt, path, { width: RIVER_W, bank: style.bank.width ?? 3, depth: 1.1 });
        groundAt = R.groundAt;
        avoid = (x, z) => { if (Math.abs(z - 52) > 30) return false; const n = R.near(x, z); return n.d < n.half + 1.2; };
      }
      plan = planBiome(biome, { size: 140, seed, groundAt, avoid });
      group = await buildBiome(plan, { quality, wind, groundAt, groundSize: 220, avoid, cover: COVER });
      if (R) { W.river = await buildRiverPreview({ path, width: RIVER_W, style, biome, groundAt, near: R.near, quality, wind, seed }); group.add(W.river.group); }
      mood = plan.mood;
    }
    wind.setSnow(plan.snow || 0, { now: true });
    W.weather.setBaseSnow(plan.snow || 0); W.weather.setGroup(group);
    scene.add(group);
    W.group = group; W.plan = plan; W.groundAt = groundAt; W.moodName = mood;
    W.built = { biome, seed, quality, river: W.river?.style.id || null, region: biome === 'region', relief: biome === 'region' ? 1 : getBiome(biome).relief ?? 1 };
    W.center.set(0, groundAt(0, 20), 20);
    frameSun();
    return { group, plan, stats: group.userData.stats };
  };

  /** The preset views: [camera position, look-at] for this biome's ground. */
  W.views = () => {
    const g = W.groundAt, lift = Math.max(0, (W.built?.relief ?? 1) - 1) * 9, R = W.built?.region;
    const py = g(1, 58);
    const out = {
      walk: R ? [[-20, g(-20, 92) + 2.4, 92], [0, g(0, 40) + 2, 40]] : [[-3, py + 6.5 + lift, 82], [0, py + 6 + lift * 0.4, 20]],
      overlook: R ? [[0, 95, 128], [0, 0, 8]] : [[0, py + 70, 112], [0, 0, 8]],
      close: R ? [[30, g(30, 30) + 3, 30], [10, g(10, 10) + 1.6, 10]] : [[14, g(14, 44) + 2.6, 44], [0, g(0, 24) + 1.6, 24]],
    };
    // the river view (a river is built): above the water a little off its middle, looking down and along it, so the
    // water, both banks and their decorations fill the picture and no bank tree stands in front of the lens (the walk-in
    // view only shows the river's far edge)
    if (W.built?.river && !R) {
      const zc = x => 52 + 9 * Math.sin(x * 0.028 + 0.6), bank = (x, z) => g(x, z + 7), cx = -22, lx = 8;
      out.river = [[cx, bank(cx, zc(cx)) + 3.2, zc(cx) + 2.5], [lx, bank(lx, zc(lx)) - 1.2, zc(lx) - 0.5]];
    } else out.river = out.walk;
    return out;
  };
  /** The slow fly-through: a loop round the middle at tree-top height, looking ahead and a little inward. t in seconds. */
  W.fly = (t, out) => {
    const R = W.built?.region ? 70 : 42, a = t * 0.045, g = W.groundAt;
    const x = Math.cos(a) * R, z = Math.sin(a) * R + 10, x2 = Math.cos(a + 0.35) * R * 0.8, z2 = Math.sin(a + 0.35) * R * 0.8 + 10;
    out.pos.set(x, g(x, z) + 5.5 + Math.sin(t * 0.13) * 1.5, z);
    out.look.set(x2, g(x2, z2) + 3, z2);
    return out;
  };

  W.tick = (dt, t, camera, gcam = camera, viewHeight, wxCam = camera) => {
    wind.update(dt);
    // the weather: one conditions object for trees, ground, grass, light, fog, rain; then the sky dome follows it
    const wx = W.weather.update(dt, { camera: wxCam, viewHeight }), S = wx.sky;
    skyU.uClouds.value = Math.max(skyBase.clouds * (1 - S.haze * 0.5), S.clouds);
    skyU.uTop.value.copy(skyBase.top).lerp(_c.copy(S.grey).multiplyScalar(0.8), S.gloom * 0.85);
    skyU.uHorizon.value.copy(skyBase.horizon).lerp(S.grey, Math.max(S.gloom * 0.8, S.haze * 0.6));
    skyU.uCloudCol.value.copy(skyBase.cloudC).lerp(_c.copy(S.grey).multiplyScalar(0.75), S.gloom);
    skyU.uSunGlow.value = skyBase.sunGlow * S.sunGlow;
    if (S.flash > 0) { skyU.uTop.value.lerp(_c.set('#e8eeff'), S.flash * 0.6); skyU.uHorizon.value.lerp(_c.set('#e8eeff'), S.flash * 0.5); }
    tickGrass(wind, t);
    W.river?.update(t, { rain: wx.cond?.rain ?? 0, wind: Math.min(1.2, wx.cond?.wind ?? 0.3), sky: skyU.uHorizon.value });
    W.group?.userData?.grass?.update(gcam.position, camera);
    sky.position.copy(camera.position);
    skyU.uTime.value = t;
  };
  /** What the lights add up to on a surface facing the sun in full light (three.js's 1/π Lambert): the cel bands' "full". */
  // the CLEAR day's light (the mood's), so an overcast sky really looks darker in the banded styles instead of the bands
  // stretching to fit the dimmer light
  W.litRef = () => (W.weather.base.sun + W.weather.base.hemi * 0.9) / Math.PI;
  return W;
}
