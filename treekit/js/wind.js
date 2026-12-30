// Tree Kit — ONE wind for everything that moves in it (trees, grass, crops, rain). The idea is Farhold's js/wind.js
// ("four consumers, four directions, none of them agreeing" — so everything asks one object), rebuilt for shaders:
// the wind is a handful of UNIFORMS (numbers handed to the graphics card), and every bend, sway and flutter is worked
// out in the vertex shader. Nothing is done per tree on the processor, and changing the wind never rebuilds a shader
// (lessons rule 29: only the numbers change).
//
//   const wind = createWind({ seed })
//   wind.update(dt)                        once a frame: eases toward the target, runs the clock, wanders the direction
//   wind.set({ angle, strength, gust, waveLength, waveSpeed })   the target (angle in radians: 0 blows toward +x,
//                                          PI/2 toward +z; strength 0 calm … 1 gale … 1.5 storm; gust 0 steady … 1 gusty)
//   wind.now({ … })                        the same, but jump there at once (pages, tests)
//   wind.setFromWeather(w)                 the weather's hook (safe to call every frame): { kind | key: 'clear'|'cloudy'|
//                                          'rain'|'storm'|'fog'|'snow', wind?: 0..1.5, angle?: radians, gust?: 0..1 } —
//                                          numbers win over the kind; ignored while something holds the wind
//   wind.hold(v) / wind.hold(null)         pin the wind (a page slider, a test, ?wind=storm): the weather cannot move it
//   wind.dirX / dirZ / strength / gust / angle / time   read-only, as drawn (the same names as Farhold's wind object,
//                                          so Farhold's rain code reads this one unchanged)
//   wind.storm(on = true)                  a storm now (strength 1.35, gusty) / back to what was set before
//   wind.state                             { angle, dirX, dirZ, strength, gust, time } as drawn this frame
//   wind.pushAt(x, z)                      the push (0..~2) at a world spot right now — the same sum as the shader's
//   wind.rainVelocity(fall = 30)           metres a second for rain streaks (leans downwind, harder in gusts)
//   wind.uniforms                          { uWind, uWindWave, uTreeSnow } — hand these to any shader (uTreeSnow.y is the
//                                          wetness the weather writes: wet bark and leaves, js/weather-fx.js)
//   wind.setWet(v) / wind.wet              wetness on the trees 0..1 (the weather sets it each frame)
//   WIND_GLSL                              the shader functions: owWindPush(xz), owTreeBend(...), owGrassLean(...)
//   applyTreeWind(material, wind)          a tree material (bark, leaf cards, tufts, their shadow materials) bends
//
// THE MODEL. uWind = (dirX, dirZ, strength, gustiness); uWindWave = (wave length m, wave speed m/s, clock s, sway).
//  - Gusts are waves that ROLL ACROSS THE LAND downwind: a wave front every `waveLength` metres moving at `waveSpeed`,
//    its line wobbling so it is not a ruler-straight band — you see a gust come through the far wood, then yours.
//  - A tree bends from its base: the offset grows with (height share)², so the root stays put and the top travels
//    furthest; how far is the species' gale bend (data/species.json wind.stiffness → js/build.js galeBend) × push.
//    It sways about that lean at the species' own speed (wind.sway, per second: an ancient oak 0.28, a birch 1.0).
//  - Branches (aWind.x 0.2-0.4) swing sideways a little faster; leaf tufts (aWind.x 0.4-1) flutter fastest, by
//    wind.flutter. Every part reads the SAME push at the tree's base, so a whole tree moves as one.
//  - Grass leans the same way by the same push (owGrassLean), so a gust runs over the meadow and then the wood.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function hash01(seed, salt) {
  let h = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 0x165667b1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** What each kind of weather does to the wind when the weather gives no numbers of its own. */
export const WEATHER_WIND = Object.freeze({
  clear: { strength: 0.22, gust: 0.35 },
  cloudy: { strength: 0.38, gust: 0.45 },
  fog: { strength: 0.08, gust: 0.15 },
  rain: { strength: 0.6, gust: 0.6 },
  snow: { strength: 0.45, gust: 0.4 },
  storm: { strength: 1.35, gust: 0.95 },
  windy: { strength: 0.95, gust: 0.8 },
  heatwave: { strength: 0.1, gust: 0.2 },
  drought: { strength: 0.3, gust: 0.45 },
});
/** Named winds for the Tree Kit page's buttons (and tests). */
export const WIND_PRESETS = Object.freeze({
  calm: { strength: 0.05, gust: 0.1 },
  breeze: { strength: 0.3, gust: 0.4 },
  windy: { strength: 0.75, gust: 0.65 },
  gale: { strength: 1.0, gust: 0.8 },
  storm: { strength: 1.35, gust: 0.95 },
});

export function createWind({ seed = 1, strength = 0.3, gust = 0.4, angle = null, waveLength = 70, waveSpeed = 11 } = {}) {
  const base = angle ?? hash01(seed, 1) * TAU;
  const ph1 = hash01(seed, 2) * TAU, ph2 = hash01(seed, 3) * TAU;
  const uniforms = { uWind: { value: new THREE.Vector4() }, uWindWave: { value: new THREE.Vector4(waveLength, waveSpeed, 0, 1) }, uTreeSnow: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const target = { angle: base, strength, gust, waveLength, waveSpeed, wander: angle == null };
  const state = { angle: base, dirX: Math.cos(base), dirZ: Math.sin(base), strength, gust, time: 0 };
  let beforeStorm = null, held = null;
  // snow cover on the trees (round 3): eases toward its target — it settles over a minute or so and melts slower
  const snow = { now: 0, target: 0, rate: 1 / 40 };

  function write() {
    state.dirX = Math.cos(state.angle); state.dirZ = Math.sin(state.angle);
    uniforms.uWind.value.set(state.dirX, state.dirZ, state.strength, state.gust);
    uniforms.uWindWave.value.set(target.waveLength, target.waveSpeed, state.time, 1);
  }
  const take = v => {
    if (v.angle != null) { target.angle = v.angle; target.wander = false; }
    if (v.dirX != null && v.dirZ != null) { target.angle = Math.atan2(v.dirZ, v.dirX); target.wander = false; }
    if (v.strength != null) target.strength = clamp(+v.strength, 0, 2);
    if (v.gust != null) target.gust = clamp(+v.gust, 0, 1);
    if (v.waveLength != null) target.waveLength = clamp(+v.waveLength, 10, 400);
    if (v.waveSpeed != null) target.waveSpeed = clamp(+v.waveSpeed, 0, 60);
    if (v.wander != null) target.wander = !!v.wander;
  };
  const W = {
    uniforms, state, target,
    update(dt = 0) {
      const d = clamp(dt, 0, 0.25);
      state.time += d;
      // the direction wanders slowly round its target (two long sines), unless something holds it
      const want = target.wander ? target.angle + 0.35 * Math.sin(state.time * 0.011 + ph1) + 0.15 * Math.sin(state.time * 0.037 + ph2) : target.angle;
      let da = ((want - state.angle) % TAU + TAU * 1.5) % TAU - TAU / 2;
      state.angle += da * Math.min(1, d * 0.5);
      // a few seconds to follow: a storm rolls in rather than switching on
      state.strength += (target.strength - state.strength) * Math.min(1, d * 0.45);
      state.gust += (target.gust - state.gust) * Math.min(1, d * 0.45);
      const ds = snow.target - snow.now, step = d * snow.rate * (ds < 0 ? 0.5 : 1);
      snow.now = Math.abs(ds) <= step ? snow.target : snow.now + Math.sign(ds) * step;
      uniforms.uTreeSnow.value.x = snow.now;
      write();
      return W;
    },
    set(v = {}) { take(v); return W; },
    now(v = {}) { take(v); state.angle = target.angle; state.strength = target.strength; state.gust = target.gust; write(); return W; },
    setFromWeather(w = {}) {
      if (held) return W;
      const k = WEATHER_WIND[w.kind ?? w.key] || null;
      const v = { ...(k || {}) };
      if (w.wind != null) v.strength = w.wind;
      if (w.strength != null) v.strength = w.strength;
      if (w.gust != null) v.gust = w.gust;
      if (w.angle != null) v.angle = w.angle;
      snow.target = w.snow != null ? clamp(+w.snow, 0, 1) : (w.kind ?? w.key) === 'snow' ? 1 : 0;
      beforeStorm = null;
      return W.set(v);
    },
    storm(on = true) {
      if (on) { if (!beforeStorm) beforeStorm = { strength: target.strength, gust: target.gust }; W.set(WIND_PRESETS.storm); }
      else if (beforeStorm) { W.set(beforeStorm); beforeStorm = null; }
      return W;
    },
    get storming() { return !!beforeStorm; },
    /** Snow on the trees 0..1 (white on every upward face of leaves and limbs; no rebuild). now = jump there. */
    setSnow(v, { now = false, rate } = {}) { snow.target = clamp(+v || 0, 0, 1); if (rate) snow.rate = rate; if (now) { snow.now = snow.target; uniforms.uTreeSnow.value.x = snow.now; } return W; },
    get snow() { return snow.now; },
    /** Wet bark and leaves 0..1 (darker, shinier; js/weather-fx.js eases it as the rain soaks in and dries). */
    setWet(v) { uniforms.uTreeSnow.value.y = clamp(+v || 0, 0, 1); return W; },
    get wet() { return uniforms.uTreeSnow.value.y; },
    /** Dry leaves 0..1 (green turns straw-yellow: a drought or heatwave — Biome Kit weather). */
    setDry(v) { uniforms.uTreeSnow.value.z = clamp(+v || 0, 0, 1); return W; },
    get dry() { return uniforms.uTreeSnow.value.z; },
    hold(v) { held = v ? { ...v } : null; if (v) W.now(v); return W; },
    get held() { return held; },
    get dirX() { return state.dirX; }, get dirZ() { return state.dirZ; }, get angle() { return state.angle; },
    get strength() { return state.strength; }, get gust() { return state.gust; }, get time() { return state.time; },
    /** The push at a world spot right now — the same sum as owWindPush in the shader (tests compare the two). */
    pushAt(x, z) { return state.strength * gustAt(x, z, state, target); },
    rainVelocity(fall = 30) {
      const push = state.strength * (5 + state.gust * 7);
      return { x: state.dirX * push, y: -fall, z: state.dirZ * push };
    },
  };
  write();
  return W;
}

function gustAt(x, z, s, t) {
  const along = x * s.dirX + z * s.dirZ, across = -x * s.dirZ + z * s.dirX;
  const ph = (along - t.waveSpeed * s.time) / t.waveLength * TAU;
  let w = Math.sin(ph + Math.sin(across * 0.013) * 1.7) * 0.5 + 0.5;
  w = w * w * (3 - 2 * w);
  const w2 = Math.sin(ph * 2.3 + across * 0.031 + 1.3) * 0.5 + 0.5;
  return 1 + s.gust * (0.35 + 1.3 * (w * 0.75 + w2 * 0.25) - 1);
}

// ---------------------------------------------------------------- the shader side
export const WIND_GLSL = /* glsl */`
uniform vec4 uWind;      // dirX, dirZ, strength, gustiness
uniform vec4 uWindWave;  // wave length m, wave speed m/s, clock s, 1
uniform vec4 uTreeSnow;  // snow cover 0..1, wetness 0..1 (js/weather-fx.js), dry leaves 0..1 (drought), w: 1 = snow covers as much as the ground's (0: the light dusting)
#define TK_WIND
float owGustAt(vec2 xz) {
  vec2 d = uWind.xy;
  float along = dot(xz, d), across = -xz.x * d.y + xz.y * d.x;
  float ph = (along - uWindWave.y * uWindWave.z) / uWindWave.x * 6.2831853;
  float w = sin(ph + sin(across * 0.013) * 1.7) * 0.5 + 0.5;
  w = w * w * (3.0 - 2.0 * w);
  float w2 = sin(ph * 2.3 + across * 0.031 + 1.3) * 0.5 + 0.5;
  return 1.0 + uWind.w * (0.35 + 1.3 * (w * 0.75 + w2 * 0.25) - 1.0);
}
/** How hard the wind pushes at a world spot right now: 0 calm, ~1 a gale, more in a storm's gust. */
float owWindPush(vec2 xz) { return uWind.z * owGustAt(xz); }
/**
 * A tree's wind offset, in the tree's OWN units, for a vertex at p (own units, Y up from the root).
 * sway = aSway (height, gale bend share, sway speed /s, flutter); aw = aWind (local weight 0 trunk … 1 leaf tip, phase);
 * base = the tree's root in world x/z; dir = the wind direction turned into the tree's own frame.
 */
vec3 owTreeBend(vec3 p, vec4 sway, vec2 aw, vec2 base, vec2 dir) {
  float H = max(sway.x, 0.01);
  float yf = clamp(p.y / H, 0.0, 1.25);
  float push = owWindPush(base);
  float t = uWindWave.z;
  float tph = base.x * 0.137 + base.y * 0.091;
  float w = sway.z * 6.2831853;
  float osc = sin(t * w + tph) * 0.7 + sin(t * w * 1.73 + tph * 1.3) * 0.3;
  float osc2 = sin(t * w * 0.83 + tph * 2.1 + 1.7);
  // the WHOLE tree bends from its foot (round 3, owner 2026-11-30: "leaves wave in the wind but their trunks do not"):
  // a steady lean downwind, a sway about it you can see (bigger in gusts), a slower swing across the wind, and a
  // faint breathing in still air. Every vertex of the tree reads the same numbers, so trunk, limbs and crown move as one.
  float lean = min(push * 0.7 + osc * (0.1 + push * 0.55), 1.7);
  float k = sway.y * H * yf * yf;
  vec3 side = vec3(-dir.y, 0.0, dir.x), down = vec3(dir.x, 0.0, dir.y);
  vec3 off = down * lean * k + side * osc2 * (0.05 + push * 0.2) * k;
  off.y -= (lean * k) * (lean * k) / H * 0.6 * yf;          // the top swings on an arc, it does not stretch
  // limbs: a small extra swing by weight, one phase per branch / clump, slower than the leaves
  float br = smoothstep(0.15, 0.45, aw.x);
  float ph = aw.y * 6.2831853;
  off += (side * 0.8 + down * 0.4) * sin(t * w * 1.6 + ph) * (0.15 + push * 0.6) * br * H * 0.004 * yf;
  // leaves: only a tiny shiver here — the tufts also turn in place (tufts.js); no sliding, so no jelly
  float lf = smoothstep(0.38, 1.0, aw.x);
  off.y += sin(t * (w * 3.3 + 5.0) + ph * 7.0) * lf * sway.w * (0.02 + push * 0.12) * H * 0.004;
  return off;
}
/** Grass and crops: how far a blade's tip leans (world x/z offset) for blade height share k at world spot xz. */
vec2 owGrassLean(vec2 xz, float k) {
  float push = owWindPush(xz);
  float t = uWindWave.z;
  float osc = sin(t * 1.9 + xz.x * 0.31 + xz.y * 0.23) * 0.6 + sin(t * 3.3 + xz.x * 0.57) * 0.3;
  vec2 d = uWind.xy, side = vec2(-d.y, d.x);
  return (d * (0.03 + push * 0.32) * (0.75 + 0.35 * osc) + side * osc * (0.02 + push * 0.05)) * k;
}
`;

/** The vertex lines that bend one tree part (after #include <begin_vertex>). Needs attributes aWind, aSway. */
const TREE_BEND = /* glsl */`
  {
    mat4 owM = modelMatrix;
    #ifdef USE_INSTANCING
      owM = modelMatrix * instanceMatrix;
    #endif
    vec3 owD = transpose(mat3(owM)) * vec3(uWind.x, 0.0, uWind.y);
    vec2 owDir = normalize(owD.xz + vec2(1e-5, 0.0));
    transformed += owTreeBend(transformed, aSway, aWind, owM[3].xz, owDir);
  }`;

/** Snow (round 3, owner 2026-11-30: "snow variants"): how much a face looks up, in the world (instance turned). */
const SNOW_VERTEX = /* glsl */`
  {
    mat4 owS = modelMatrix;
    #ifdef USE_INSTANCING
      owS = modelMatrix * instanceMatrix;
    #endif
    vTkSnowUp = normalize(mat3(owS) * objectNormal).y;
  }`;
/** Upward faces turn white with uTreeSnow, keeping the picture's light and dark (a snowy leaf, not a white card). */
// (the 0.04-0.5 curve is the ground's own: Realm Kit groundmat.js snowLie is white by 45% cover)
const SNOW_FRAGMENT = /* glsl */`
  {
    float tkSnow = uTreeSnow.x * smoothstep(0.3, 0.78, vTkSnowUp + 0.2 * (uTreeSnow.x - 0.5));
    // (Far Wilds 367, 2026-12-29: white ground under green trees) w: deep snow lies on every face that looks up at all
    tkSnow = max(tkSnow, uTreeSnow.w * smoothstep(0.04, 0.5, uTreeSnow.x) * (0.3 + 0.62 * smoothstep(-0.45, 0.35, vTkSnowUp)));
    float tkLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97) * (0.72 + tkLum * 0.9), tkSnow);
    // wet bark and leaves (2026-11-30, the ONE weather): a little darker while it rains, drying after it stops
    diffuseColor.rgb *= 1.0 - 0.26 * uTreeSnow.y * (1.0 - tkSnow);
    // dry leaves (2026-12-01, Biome Kit weather: drought / heatwave): green turns straw-yellow and brown; bark is not
    // green, so it hardly changes
    float tkGreen = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 5.0, 0.0, 1.0);
    vec3 tkStraw = vec3(dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))) * vec3(1.3, 1.02, 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, tkStraw, uTreeSnow.z * tkGreen * 0.8 * (1.0 - tkSnow));
  }`;
/** Wet leaves and bark shine (smoother surface) — only the Standard materials have a roughness to lower. */
const WET_ROUGH = /* glsl */`
  roughnessFactor = mix(roughnessFactor, 0.34, uTreeSnow.y * 0.8);`;

/**
 * Make a tree material bend in `wind` (bark, leaf cards, tufts, and their shadow materials — give the shadow ones the
 * same treatment or a bent tree throws a straight shadow). Adds to any onBeforeCompile already there; the shader key
 * grows by '|tk-wind' so a windless copy of the same material never shares the program by mistake.
 */
export function applyTreeWind(material, wind) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    Object.assign(shader.uniforms, wind.uniforms);
    const see = !material.isMeshDepthMaterial && !material.isMeshDistanceMaterial;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWind; attribute vec4 aSway;\n' + WIND_GLSL + (see ? 'varying float vTkSnowUp;\n' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + TREE_BEND + (see ? SNOW_VERTEX : ''));
    if (see) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uTreeSnow; varying float vTkSnowUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>' + SNOW_FRAGMENT)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + WET_ROUGH);
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (key ? key() : '') + '|tk-wind';
  material.userData.treeWind = true;
  return material;
}
