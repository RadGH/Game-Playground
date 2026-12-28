// Realm Kit — the sky, the sun, the moon and the air for a time of day, a place and its weather (W5, 2026-12-10). One set
// of numbers ("env") lights the ground shader, the sky dome, the clouds, the Tree Kit / Water Kit materials (through the
// scene's own lights) and the haze, so they all agree.
//
//   const sky = createSky({ THREE, scene, quality })
//   sky.setTime(hours 0..24, { haze })     the time of day (and the Look tab's haze ×)
//   sky.setPlace({ humidity, temp, alt })   the air where the camera is (realm fields): humid air → a paler, whiter
//                                           horizon and more haze; dry → a deep blue zenith and long clear views; hot and
//                                           dry → a warm dusty horizon; cold → crisp blue; high up → a deeper sky
//   sky.setWeather({ cover, gloom, precip, fog, flash, tintK, tr, tg, tb })   the weather round the camera (js/weather3d.js), 0..1
//   sky.update(camera)                      every frame (the dome follows the camera; the colours are worked out again
//                                           only when something changed)
//   sky.env    uSunDir (the light: the sun by day, the MOON by night — never a black world), uSunCol (the light as
//              three.js materials get it: dimmed by cloud), uSunClear (undimmed: the ground and clouds dim it per
//              pixel by the clouds' own shadows), uSkyCol, uGroundCol, uHazeCol, uHazeSun, uHazeDensity, uHazeFall,
//              uZenith, uHorizon, uSkyFx (dusk, cover, night, flash), uMoonDir, uMoonCol, uFog (valley fog band:
//              base y, 1 / thickness, density, 0), sunUp (the sun's height, −1..1), night (0..1)
//   sky.sun (DirectionalLight), sky.hemi (HemisphereLight), sky.dome, sky.uniforms (the dome's)
//
// Painter's rule (owner 12-10): no black. A night sky is deep blue-violet, lighter toward the horizon, with stars and a
// moon that lights the land in cool blue; an overcast storm is slate blue-grey, never a dark wall; the far land fades
// into a haze coloured by the sky, thick only where the air is humid.
import { AIR_GLSL, SKY_GLSL, CLOUD_PARS_GLSL } from './groundmat.js';

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  #include <logdepthbuf_vertex>
}`;
const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}
${SKY_GLSL}
${CLOUD_PARS_GLSL}
uniform float uSunSize; uniform float uTime; uniform float uCirrus;
varying vec3 vDir;
float sh3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
// stars: one maybe-star per cell of a grid on the sky, a pixel or two wide whatever the screen (fwidth), twinkling
float starLayer(vec3 d, float cells, float keep, float px) {
  vec3 p = d * cells, c = floor(p), f = p - c;
  float h = sh3(c);
  if (h < keep) return 0.0;
  vec3 o = vec3(sh3(c + 1.7), sh3(c + 3.1), sh3(c + 5.9)) * 0.7 + 0.15;
  float r = length(f - o) / cells;
  float b = pow((h - keep) / (1.0 - keep), 2.2);
  return b * (1.0 - smoothstep(px * 0.6, px * 1.8, r)) * (0.75 + 0.25 * sin(uTime * (2.0 + 5.0 * h) + h * 80.0));
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vDir);
  vec3 col = skyAt(d);
  float up = max(d.y, 0.0);
  float cover = uSkyFx.y, night = uSkyFx.z;
  // the sun's disc (behind the overcast it is a pale smudge)
  float s = dot(d, uSunDir);
  col += uSunClear * smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, s) * 3.0 * (1.0 - smoothstep(0.35, 0.85, cover));
  // high thin cloud far overhead (Medium / High): streaks drifting with the wind, lit by the sun and the dusk
  if (uCirrus > 0.0 && d.y > 0.02) {
    // (on a plane 9 km up; soft wisps, gently drawn out along one way — no hard streaks: those read as sun rays)
    vec2 uv = d.xz / (d.y + 0.12) * 9000.0 + uCloudP.xy * 2.2;
    float n = texture2D(uCN, uv * vec2(1.0 / 30000.0, 1.0 / 16000.0)).r * 0.55 + texture2D(uCN, uv / 9000.0 + 0.4).g * 0.3 + texture2D(uCN, uv / 3500.0 + 0.7).b * 0.15;
    float ci = smoothstep(0.6 - 0.2 * uCirrus, 0.82, n) * uCirrus * smoothstep(0.08, 0.4, d.y) * (1.0 - 0.6 * cover) * (1.0 - 0.85 * night);
    vec3 cc = uSunClear * 0.32 + uSkyCol * 0.9 + uHazeSun * 0.6 * pow(max(s, 0.0), 3.0);
    col = mix(col, cc, ci * 0.55);
  }
  // night: the moon (its lit side toward the sun) and the stars, both behind the overcast
  if (night > 0.001) {
    float clearK = 1.0 - smoothstep(0.45, 0.95, cover);
    float m = dot(d, uMoonDir);
    float R = 0.012;
    float disc = smoothstep(1.0 - R * R * 0.5, 1.0 - R * R * 0.42, m);
    if (disc > 0.0) {
      vec3 side = normalize(uSunDir - uMoonDir * dot(uSunDir, uMoonDir));
      vec3 q = (d - uMoonDir * m) / R;
      float lit = smoothstep(-0.25, 0.15, dot(q, side) + 0.55);         // near full: a thin shadowed rim away from the sun
      float mare = 0.85 + 0.15 * sh3(floor(q * 6.0));
      col = mix(col, vec3(0.92, 0.94, 1.0) * 1.6 * mare * mix(0.12, 1.0, lit), disc * clearK * night);
    }
    float px = length(fwidth(d));
    float st = starLayer(d, 180.0, 0.975, px) * 1.6 + starLayer(d.zxy, 420.0, 0.986, px) * 0.8;
    // a faint band of many stars across the sky (painted, not a photograph)
    float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.25, 0.9))) * 3.2, 2.0));
    st += starLayer(d.yzx, 700.0, 0.96, px) * band * 0.6;
    col += vec3(0.85, 0.9, 1.0) * st * night * clearK * smoothstep(0.0, 0.12, up);
    col += vec3(0.05, 0.06, 0.12) * band * 0.25 * night * clearK * smoothstep(0.0, 0.2, up);
  }
  if (d.y < 0.0) col = mix(col, uHazeCol * 0.9, smoothstep(0.0, -0.25, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** a key table by the sun's height: [sunUp, value] → value at e (linear between keys) */
function keyed(K, e) {
  if (e <= K[0][0]) return K[0][1];
  for (let i = 0; i < K.length - 1; i++) if (e <= K[i + 1][0]) { const t = (e - K[i][0]) / (K[i + 1][0] - K[i][0]); return mix3(K[i][1], K[i + 1][1], t * t * (3 - 2 * t)); }
  return K.at(-1)[1];
}
// the clear sky by the sun's height (not by the hour: dawn and dusk match) — linear colours. Night is deep blue-violet.
const ZENITH = [[-0.4, [0.010, 0.016, 0.052]], [-0.16, [0.016, 0.026, 0.085]], [-0.06, [0.05, 0.065, 0.19]], [-0.01, [0.09, 0.14, 0.32]], [0.08, [0.14, 0.27, 0.56]], [0.3, [0.16, 0.34, 0.70]], [1, [0.15, 0.35, 0.76]]];
const HORIZON = [[-0.4, [0.028, 0.036, 0.085]], [-0.16, [0.05, 0.05, 0.12]], [-0.07, [0.22, 0.14, 0.24]], [-0.01, [0.86, 0.42, 0.24]], [0.07, [0.86, 0.6, 0.42]], [0.25, [0.62, 0.72, 0.86]], [1, [0.58, 0.72, 0.9]]];
const SUNC = [[-0.07, [0, 0, 0]], [-0.01, [1.2, 0.42, 0.18]], [0.06, [2.3, 1.35, 0.75]], [0.22, [3.0, 2.65, 2.25]], [0.6, [3.3, 3.12, 2.9]]];
// the night's ambient floor (starlight and airglow): the land is a deep blue, not black
const NIGHT_AMB = [0.055, 0.072, 0.15];

export function createSky({ THREE, scene, quality = 'medium', cloudUniforms = null }) {
  const TINT = new THREE.Color();
  const env = {
    uSunDir: new THREE.Vector3(), uSunCol: new THREE.Color(), uSunClear: new THREE.Color(), uSkyCol: new THREE.Color(), uGroundCol: new THREE.Color(),
    uHazeCol: new THREE.Color(), uHazeSun: new THREE.Color(), uHazeDensity: 0.00009, uHazeFall: 1 / 1400,
    uZenith: new THREE.Color(), uHorizon: new THREE.Color(),     // W2: the dome's own colours (water reflects the real sky)
    uSkyFx: new THREE.Vector4(), uMoonDir: new THREE.Vector3(0, 1, 0), uMoonCol: new THREE.Color(), uFog: new THREE.Vector4(0, 0.01, 0, 0),
    sunUp: 1, night: 0, shadowK: 1, sunReal: new THREE.Vector3(),
  };
  const CU = cloudUniforms || {};
  const uniforms = {
    uSunSize: { value: 0.0009 }, uTime: { value: 0 }, uCirrus: { value: quality === 'low' ? 0 : 0.35 },
    uCamPos: { value: new THREE.Vector3() },
    uSunDir: { value: env.uSunDir }, uSunCol: { value: env.uSunCol }, uSunClear: { value: env.uSunClear }, uSkyCol: { value: env.uSkyCol }, uGroundCol: { value: env.uGroundCol },
    uHazeCol: { value: env.uHazeCol }, uHazeSun: { value: env.uHazeSun }, uHazeDensity: { value: 0 }, uHazeFall: { value: 0 },
    uZenith: { value: env.uZenith }, uHorizon: { value: env.uHorizon }, uSkyFx: { value: env.uSkyFx }, uMoonDir: { value: env.uMoonDir }, uMoonCol: { value: env.uMoonCol }, uFog: { value: env.uFog },
    uCN: { value: null }, uCloudP: { value: new THREE.Vector4() },
    ...CU,                      // the clouds' noise and weather picture (js/clouds3d.js), shared
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ name: 'realm sky', vertexShader: VS, fragmentShader: FS, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.name = 'sky';
  scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.name = 'sun';
  const hemi = new THREE.HemisphereLight(0x99bbff, 0x665544, 1); hemi.name = 'sky light';
  scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2(0xaabbcc, 0.00005);

  const HEMI_LIFT = new THREE.Color(0.05, 0.065, 0.12);
  let hours = 10.5, hazeK = 1, day = 0;
  const place = { humidity: 0.5, temp: 0.5, alt: 0 };
  const wx = { cover: 0, gloom: 0, precip: 0, fog: 0, flash: 0, haze: 0, tintK: 0, tr: 1, tg: 1, tb: 1 };
  let dirty = true;
  // (Far Wilds C3, 2026-12-28: "no shadows, looks placeholder") a game's light balance: the sky light (fill: what a shadow
  // is lit by) and the sun each × their own share — less sky + a little more sun = shadows that read. 1 / 1 = as before.
  const bal = { sky: 1, sun: 1 };
  const sunPos = (h, el0 = 1.05, z0 = 0.42) => {
    const ang = ((h - 6) / 12) * Math.PI;
    const el = Math.sin(ang) * el0, az = Math.cos(ang);
    return [az * 0.9, el, z0];
  };

  function compute() {
    dirty = false;
    // the sun's path: rises in the east (+x), highest to the south (+z), sets in the west
    const [sx, sy, sz] = sunPos(hours);
    env.sunReal.set(sx, sy, sz).normalize();
    const e = env.sunReal.y;
    // the moon: about opposite the sun (near full; its phase drifts a little day to day), higher to the north
    const mh = hours + 12 + Math.sin(day * 0.9) * 1.2;
    const [mx, my, mz] = sunPos(mh, 0.95, -0.3);
    env.uMoonDir.set(mx, my, mz).normalize();
    const moonUp = smooth(-0.05, 0.12, env.uMoonDir.y);
    const sunK = smooth(-0.08, 0.1, e), moonK = smooth(-0.08, -0.2, e) * moonUp;
    env.sunUp = e;
    env.night = smooth(-0.04, -0.2, e);
    // the light: the sun by day; by night the moon (cool, much weaker) — they swap where both are nothing
    if (e > -0.08 || moonUp < 0.01) env.uSunDir.set(sx, Math.max(sy, -0.2), sz).normalize();
    else env.uSunDir.copy(env.uMoonDir);
    let zen = keyed(ZENITH, e), hor = keyed(HORIZON, e);
    const sc = keyed(SUNC, e);
    // the place's air: humid → paler, whiter horizon; dry → deeper zenith; hot + dry → dusty warm horizon; cold → crisp
    const H = place.humidity, Tm = place.temp, dayK = smooth(-0.05, 0.2, e);
    const hl = lum(hor);
    hor = mix3(hor, [hl * 1.02, hl * 1.04, hl * 1.08], 0.28 * H * dayK);
    zen = zen.map((v, i) => v * (1 + 0.18 * (1 - H) * dayK - 0.1 * H * dayK) * (i === 2 ? 1 + 0.06 * (1 - Tm) * dayK : 1));
    const desert = smooth(0.6, 0.85, Tm) * (1 - smooth(0.25, 0.5, H)) * dayK;
    hor = mix3(hor, [hl * 1.12, hl * 0.98, hl * 0.78], 0.35 * desert);
    const hi = smooth(800, 5000, place.alt);
    zen = zen.map(v => v * (1 - 0.22 * hi * dayK));
    // the weather: overcast slate blue-grey (lighter by day, deep blue at night — never black), storms darker
    const C = Math.pow(clamp01(wx.cover), 1.4), G = clamp01(wx.gloom);
    const light = 0.09 + 0.91 * smooth(-0.16, 0.22, e);
    const ov = [0.44, 0.48, 0.56].map((v, i) => v * light * (1 - 0.32 * G) + [0.045, 0.055, 0.105][i] * (1 - light));
    // (the dome greys mostly toward the horizon, past the cloud deck's reach: overhead the deck draws the cloud itself,
    // with sky between its heaps until the cover closes)
    zen = mix3(zen, ov.map(v => v * 0.9), Math.pow(clamp01(wx.cover), 2.2) * 0.9);
    hor = mix3(hor, ov.map(v => v * 1.08), C * 0.9);
    env.uZenith.setRGB(...zen); env.uHorizon.setRGB(...hor);
    // the light: sun (or moon) colour; the materials' share dimmed by the cloud, the clear share for the ground's own
    // per-pixel cloud shadows
    const moonCol = [0.32, 0.38, 0.55].map(v => v * moonK * (0.85 + 0.15 * Math.cos(day * 0.9)));
    const L = e > -0.08 || moonUp < 0.01 ? sc.map(v => v * sunK) : moonCol;
    env.uSunClear.setRGB(L[0] * 0.55, L[1] * 0.55, L[2] * 0.55);
    env.uSunCol.copy(env.uSunClear).multiplyScalar(1 - 0.82 * C * (0.6 + 0.4 * G));
    env.uMoonCol.setRGB(...moonCol);
    env.shadowK = clamp01(1 - 0.85 * C * (0.6 + 0.4 * G));      // three.js shadows (trees, the traveller): soft under cloud
    // sky light: the zenith + the horizon, an overcast sky lights everything evenly; the night's floor
    const skyL = zen.map((v, i) => v * 1.25 + hor[i] * 0.3 + NIGHT_AMB[i] * env.night);
    const ovL = ov.map(v => v * 1.6);
    env.uSkyCol.setRGB(...mix3(skyL, ovL, C * 0.85));
    env.uSkyCol.r += wx.flash * 0.9; env.uSkyCol.g += wx.flash * 0.95; env.uSkyCol.b += wx.flash * 1.1;
    // (the bounce from the ground; at night a deep blue — steep rock facing away from the sky is a colour, not black)
    env.uGroundCol.setRGB(0.18 * dayK + 0.04, 0.16 * dayK + 0.05, 0.12 * dayK + 0.09);
    // haze: the horizon's own colour (the far land melts into the sky); thick only in humid air, rain and fog
    const hk = 0.98 * (1 - 0.22 * G * C);          // (a storm's rain haze: slate blue-grey, not a white wall)
    env.uHazeCol.setRGB(hor[0] * hk, hor[1] * hk, hor[2] * hk * 1.03);
    // (2026-12-28) a weather with its own air colour (a dust storm's brown, strange light's violet): the haze and a little of the sky light
    if (wx.tintK > 0.001) { const l = (env.uHazeCol.r + env.uHazeCol.g + env.uHazeCol.b) / 3; env.uHazeCol.lerp(TINT.setRGB(wx.tr * l * 1.25, wx.tg * l * 1.25, wx.tb * l * 1.25), wx.tintK); env.uSkyCol.lerp(TINT, wx.tintK * 0.35); }
    env.uHazeSun.setRGB(sc[0] * 0.12, sc[1] * 0.09, sc[2] * 0.06).multiplyScalar(dayK * (1 - 0.85 * C));
    env.uHazeDensity = 0.000045 * hazeK * (0.45 + 1.15 * H) * (1 - 0.35 * hi) * (1 + 1.7 * wx.precip + 1.0 * wx.fog + 0.5 * C * G);
    env.uHazeFall = 1 / 1500;
    env.uSkyFx.set(smooth(0.32, 0.03, e) * smooth(-0.2, -0.02, e), clamp01(wx.cover), env.night, wx.flash);
    uniforms.uHazeDensity.value = env.uHazeDensity; uniforms.uHazeFall.value = env.uHazeFall;
    if (bal.sky !== 1) { env.uSkyCol.multiplyScalar(bal.sky); env.uGroundCol.multiplyScalar(bal.sky); }
    if (bal.sun !== 1) { env.uSunClear.multiplyScalar(bal.sun); env.uSunCol.multiplyScalar(bal.sun); }
    // the scene's lights for everything drawn with three.js materials (trees, water, the traveller)
    sun.color.copy(env.uSunCol); sun.intensity = 1;
    // (three.js materials — trees, the traveller — are darker than the ground's pictures: at night and under a storm they
    // get a little more of the sky's blue so they read as deep colours, not black cut-outs)
    hemi.color.copy(env.uSkyCol).add(HEMI_LIFT.clone().multiplyScalar(Math.max(env.night, 0.6 * C * G)));
    hemi.groundColor.copy(env.uGroundCol); hemi.intensity = 1;
    scene.fog.color.copy(env.uHazeCol); scene.fog.density = env.uHazeDensity * 0.9;
    return env;
  }
  const near = (a, b, eps) => Math.abs(a - b) < eps;
  return {
    env, sun, hemi, dome, uniforms,
    get hours() { return hours; },
    /** (C3) The light balance: { sky, sun } multipliers on the sky fill and the sun (1 = as before). */
    setBalance({ sky = 1, sun: sn = 1 } = {}) { if (bal.sky !== sky || bal.sun !== sn) { bal.sky = sky; bal.sun = sn; dirty = true; } },
    setTime(h, { haze = hazeK, day: d = day } = {}) {
      h = ((h % 24) + 24) % 24;
      if (h !== hours || haze !== hazeK || d !== day) { hours = h; hazeK = haze; day = d; dirty = true; }
      if (dirty) compute();
      return env;
    },
    setPlace(p) {
      for (const k of ['humidity', 'temp', 'alt']) if (p[k] != null && !near(place[k], p[k], k === 'alt' ? 20 : 0.004)) { place[k] = p[k]; dirty = true; }
    },
    setWeather(w) {
      for (const k of Object.keys(wx)) if (w[k] != null && !near(wx[k], w[k], 0.002)) { wx[k] = w[k]; dirty = true; }
    },
    setCirrus(v) { uniforms.uCirrus.value = v; },
    update(camera, t = 0) {
      if (dirty) compute();
      uniforms.uTime.value = t;
      dome.position.copy(camera.position); uniforms.uCamPos.value.copy(camera.position);
      sun.position.copy(camera.position).addScaledVector(env.uSunDir, 500); sun.target.position.copy(camera.position);
    },
  };
}
