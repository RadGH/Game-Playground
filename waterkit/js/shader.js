// Water Kit — the water SHADER, as additions to three.js's own Standard (Medium / High) or Lambert (Low) material, so
// the scene's sun, sky light, shadows, fog and any page style that rewrites lighting (Biome Styles) still apply.
// Every style draws with the SAME program (its look is uniforms only): one shader build per quality for all water,
// and nothing ever rebuilds mid-game (lessons rule 29).
//
// LOOKS (switchable live — a uniform, never a rebuild): 0 Realistic (Fresnel, depth colour, sharp sun, detailed ripples),
// 1 Cartoon (flat colour bands, bold foam with an outline, a stylised sparkle), 2 Pixel (snapped to a grid of chunky
// cells, stepped motion, few colours — Biome Styles' pixel art), 3 Clear (very see-through, the bed and its dancing
// light show). REFLECTIONS: 0 off, 1 the sky's colour (Fresnel; every tier), 2 a mirror (a second picture drawn upside
// down at one water level — desktop High; elsewhere it falls back to 1). WAVES: draw.js / bodies.js set the swell
// height per surface (calm / ripples / rolling); the vertex moves on Medium / High (rolling crests lean, Gerstner-style).
//
// Per vertex the mesh carries  aWater = (rest depth m, metres from the shore, flow x m/s, flow z m/s)  and  aFoam 0..1
// (extra white water: round a rock, at a ford). The waves are the same three swells as bodies.js waveHG.
import * as THREE from 'three';

/** Uniforms every water material shares: time, weather, sky colour, splash rings, flow on/off, extra shine. */
export const WK = {
  uWkTime: { value: 0 }, uWkScale: { value: 1 }, uWkRain: { value: 0 }, uWkWind: { value: 0.3 }, uWkFlowOn: { value: 1 }, uWkShine: { value: 0 }, uWkSplashLive: { value: 0 },
  uWkSky: { value: new THREE.Color(0.55, 0.7, 0.86) },
  uWkSplash: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
  tWkMirror: { value: null }, uWkMirrorMat: { value: new THREE.Matrix4() }, uWkMirrorY: { value: -1e5 },
};
{ const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; WK.tWkMirror.value = t; }
export const LOOKS = Object.freeze(['realistic', 'cartoon', 'pixel', 'clear']);
export const REFLECTIONS = Object.freeze(['off', 'sky', 'mirror']);

const WAVE_GLSL = /* glsl */`
  vec3 wkWaveHG(vec2 p, float t) {
    vec3 r = vec3(0.0);
    float L = max(0.5, uWkC.w);
    for (int i = 0; i < 3; i++) {
      float off = i == 0 ? 0.0 : (i == 1 ? 0.6 : -0.9);
      float ls = i == 0 ? 1.0 : (i == 1 ? 0.61 : 0.37);
      float as = i == 0 ? 0.55 : (i == 1 ? 0.3 : 0.15);
      vec2 d = vec2(cos(uWkDir + off), sin(uWkDir + off));
      float k = 6.283185307 / (L * ls), w = sqrt(9.81 * k) * 0.6;
      float ph = k * dot(d, p) - w * t + float(i) * 1.7;
      float c = cos(ph) * k * as;
      r += vec3(as * sin(ph), c * d.x, c * d.y);
    }
    return r;
  }`;

const VERT_COMMON = /* glsl */`
  attribute vec4 aWater; attribute float aFoam;
  varying vec4 vWk; varying float vWkFoam; varying vec3 vWkP;
  uniform float uWkTime; uniform vec4 uWkC; uniform float uWkDir; uniform float uWkScale;
  ${WAVE_GLSL}`;
const VERT_BEGIN = /* glsl */`
  vWk = aWater; vWkFoam = aFoam;
  vec4 wkWp = modelMatrix * vec4(transformed, 1.0);
  wkWp.xyz *= uWkScale;   // metres: a world drawn in bigger units (Railbloom: 16 m tiles) sets WK.uWkScale
  #if WK_Q >= 1
  if (uWkC.z > 0.0) {
    float dmp = smoothstep(0.0, 1.5, aWater.x);
    transformed.y += wkWaveHG(wkWp.xz, uWkTime).x * uWkC.z * dmp / uWkScale;
    // rolling crests: the water moves a little toward each crest and back (Gerstner-style lean); the height stays
    // bodies.js waveHG, so what floats and what is drawn agree
    float L = max(0.5, uWkC.w);
    for (int i = 0; i < 3; i++) {
      float off = i == 0 ? 0.0 : (i == 1 ? 0.6 : -0.9), ls = i == 0 ? 1.0 : (i == 1 ? 0.61 : 0.37), as = i == 0 ? 0.55 : (i == 1 ? 0.3 : 0.15);
      vec2 d = vec2(cos(uWkDir + off), sin(uWkDir + off));
      float k = 6.283185307 / (L * ls), w = sqrt(9.81 * k) * 0.6;
      transformed.xz += d * cos(k * dot(d, wkWp.xz) - w * uWkTime + float(i) * 1.7) * as * uWkC.z * 0.7 * dmp / uWkScale;
    }
  }
  #endif
  vWkP = wkWp.xyz;`;

const FRAG_COMMON = /* glsl */`
  varying vec4 vWk; varying float vWkFoam; varying vec3 vWkP;
  uniform vec3 uWkShallow; uniform vec3 uWkDeep;
  uniform vec4 uWkA;   // murk, milk, ripple, scum
  uniform vec4 uWkB;   // foam (riffles folded in), shore foam, clarity m, caustics
  uniform vec4 uWkC;   // reflect, glow, waves m, wavelength m
  uniform float uWkDir;
  uniform vec4 uWkMode;  // look (0 realistic, 1 cartoon, 2 pixel, 3 clear), reflections (0 off, 1 sky, 2 mirror), ripple ×, ice 0..1 (S7)
  uniform sampler2D tWkMirror; uniform mat4 uWkMirrorMat; uniform float uWkMirrorY;
  uniform float uWkTime, uWkRain, uWkWind, uWkFlowOn, uWkShine, uWkSplashLive; uniform vec3 uWkSky; uniform vec4 uWkSplash[8];
  uniform sampler2D tWkN;
  float wkH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wkNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wkH(i), wkH(i + vec2(1.0, 0.0)), f.x), mix(wkH(i + vec2(0.0, 1.0)), wkH(i + vec2(1.0, 1.0)), f.x), f.y); }
  float wkNa0(vec2 p) { return wkNz(p * 0.35); }
  vec2 wkSlope(vec2 uv) { vec3 n = texture2D(tWkN, uv).xyz * 2.0 - 1.0; return n.xy / max(0.3, n.z); }
  ${WAVE_GLSL}
  // a ring of rain: one drop per 0.4 m cell, each at its own moment; returns (slope x, slope z, brightness)
  vec3 wkRing(vec2 p, float t, float seed, float amount) {
    vec2 c = floor(p), f = fract(p) - 0.5;
    float h = wkH(c + seed);
    if (h > amount) return vec3(0.0);
    vec2 o = vec2(wkH(c + seed + 3.1), wkH(c + seed + 7.7)) - 0.5;
    vec2 d = f - o * 0.4;
    float ph = fract(t * 1.1 + h * 7.0), r = length(d), R = ph * 0.42;
    float e = (r - R) * 24.0; float ring = exp(-e * e) * (1.0 - ph);
    return vec3(r > 1e-4 ? d / r * ring * 0.9 : vec2(0.0), ring);
  }
  // S7 ice: plates of ice as a Voronoi pattern (cells ~2.2 m): (distance to the nearest crack in cell units, the cell's
  // own random number, the distance to its middle)
  vec3 wkIceCells(vec2 p) {
    vec2 c0 = floor(p), mo = vec2(0.0), mc = vec2(0.0); float md = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = c0 + vec2(float(i), float(j)), o = c + 0.15 + 0.7 * vec2(wkH(c), wkH(c + 17.3)), d = o - p; float dd = dot(d, d);
      if (dd < md) { md = dd; mo = o; mc = c; }
    }
    float e = 9.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 c = c0 + vec2(float(i), float(j)); if (c == mc) continue;
      vec2 o = c + 0.15 + 0.7 * vec2(wkH(c), wkH(c + 17.3));
      e = min(e, dot(0.5 * (mo + o) - p, normalize(o - mo)));
    }
    return vec3(e, wkH(mc + 5.1), sqrt(md));
  }
  #if WK_Q >= 1
  float wkCaustic(vec2 p, float t) {
    vec2 w = p + 0.45 * vec2(sin(p.y * 1.7 + t), cos(p.x * 1.9 - t * 0.8));
    vec2 w2 = p * 1.6 + 0.5 * vec2(cos(p.y * 2.3 - t * 1.1), sin(p.x * 2.1 + t * 0.9));
    return pow(1.0 - abs(sin(w.x * 2.2) * sin(w.y * 2.2)), 9.0) * 0.55 + pow(1.0 - abs(sin(w2.x * 2.0) * sin(w2.y * 2.0)), 12.0) * 0.45;
  }
  #endif`;

const FRAG_MAIN = /* glsl */`
  // S7 falls: how steep this piece of surface is (from the drawn triangle itself, in uniform control flow): a river
  // pouring over a drop draws as a falling sheet below
  vec3 wkFN = normalize(cross(dFdx(vWkP), dFdy(vWkP)));
  if (dot(wkFN, cameraPosition - vWkP) < 0.0) wkFN = -wkFN;
  float wkFallK = length(vWk.zw) > 0.01 ? smoothstep(0.22, 0.42, 1.0 - abs(wkFN.y)) : 0.0;
  float wkLook = uWkMode.x;
  bool wkToon = abs(wkLook - 1.0) < 0.5, wkPix = abs(wkLook - 2.0) < 0.5, wkClear = abs(wkLook - 3.0) < 0.5;
  vec3 wkP = vWkP; float wkT = uWkTime;
  if (wkPix) { wkP.xz = (floor(vWkP.xz / 0.2) + 0.5) * 0.2; wkT = floor(uWkTime * 6.0) / 6.0; }   // chunky cells, stepped motion
  float wkDep = vWk.x, wkD = max(wkDep, 0.0);
  float wkDeepK = 1.0 - exp(-wkD * (wkClear ? 0.6 : 1.7) / max(0.05, uWkB.z));
  if (wkToon || wkPix) wkDeepK = floor(wkDeepK * 3.0 + 0.5) / 3.0;              // flat colour bands
  vec2 wkFl = vWk.zw * uWkFlowOn;
  float wkSpd = length(wkFl);
  vec3 wkCol = mix(uWkShallow, uWkDeep, wkDeepK);
  wkCol = mix(wkCol, vec3(0.64, 0.82, 0.88), uWkA.y * 0.3);
  // two copies of the ripples slide downstream half a cycle apart and cross-fade (a flow map: no stretching)
  float wkP0 = fract(wkT / 1.6), wkP1 = fract(wkT / 1.6 + 0.5), wkW0 = 1.0 - abs(1.0 - 2.0 * wkP0);
  vec2 wkO0 = wkFl * (wkP0 - 0.5) * 1.6, wkO1 = wkFl * (wkP1 - 0.5) * 1.6;
  vec2 wkDrift = vec2(0.031, 0.019) * wkT * (0.4 + uWkWind);
  float wkRip = mix(0.12, 1.0, uWkA.z) * (0.55 + 0.6 * uWkWind) * uWkMode.z * (wkLook < 0.5 ? 1.25 : 1.0);
  vec2 wkS = (wkSlope((wkP.xz - wkO0) / 3.6 + wkDrift) * wkW0 + wkSlope((wkP.xz - wkO1) / 3.6 + wkDrift + 0.37) * (1.0 - wkW0)) * 0.3 * wkRip;
  #if WK_Q >= 1
    wkS += wkSlope((wkP.xz - wkO0 * 1.3) / 1.3 - wkDrift * 1.7) * 0.14 * wkRip * wkW0 + wkSlope((wkP.xz - wkO1 * 1.3) / 1.3 - wkDrift * 1.7 + 0.61) * 0.14 * wkRip * (1.0 - wkW0);
  #endif
  if (uWkC.z > 0.0) wkS += wkWaveHG(wkP.xz, wkT).yz * uWkC.z * smoothstep(0.0, 1.5, wkD);
  // rain: rings where the drops land (two crossing sets on Medium / High), and splash rings from splash()
  float wkRingB = 0.0;
  if (uWkRain > 0.01) {
    vec3 r1 = wkRing(wkP.xz * 2.5, wkT, 0.0, uWkRain);
    #if WK_Q >= 1
      vec3 r2 = wkRing(wkP.xz * 2.5 + 0.5, wkT + 0.37, 11.0, uWkRain);
      r1 += r2;
    #endif
    wkS += r1.xy * 0.5; wkRingB += r1.z;
  }
  if (uWkSplashLive > 0.5) for (int i = 0; i < 8; i++) {
    vec4 sp = uWkSplash[i]; float age = wkT - sp.z;
    if (sp.w <= 0.0 || age < 0.0 || age > 2.4) continue;
    vec2 d = wkP.xz - sp.xy; float r = length(d), R = age * (1.1 + sp.w * 0.6);
    float e = (r - R) * 5.0; float ring = exp(-e * e) * (1.0 - age / 2.4) * min(1.0, sp.w);
    if (r > 1e-3) wkS += d / r * ring * 0.6;
    wkRingB += ring * 0.7;
  }
  // S7 ice (style.ice 0..1 in uWkMode.w): 1 = solid ice — big plates (~6 m) with wandering cracks, finer cracks, clear
  // blue-green ice between drifts of white frost, snow drifted on the shore. 0.42..0.5 = drift ice: irregular floes
  // (~5 m) on open water with leads between, white broken rims. Under 0.42 = thin ice: a clear skin growing out from
  // the shore with a ragged edge, frost flowers, a few cracks. Lines fade out with distance (no shimmer far away).
  float wkIce = uWkMode.w, wkPlate = 0.0, wkCrack = 0.0, wkFrost = 0.0, wkSnow = 0.0, wkRim = 0.0;
  if (wkIce > 0.001) {
    vec2 ip = wkP.xz;
    vec2 iw = ip + 1.6 * vec2(wkNz(ip * 0.21), wkNz(ip * 0.21 + 5.2));               // wandering, never straight
    float cs = wkIce >= 0.5 && wkIce < 0.99 ? 5.0 : 6.0;
    vec3 ic = wkIceCells(iw / cs), ic2 = wkIceCells(iw / 1.7 + 3.7);
    float fw1 = fwidth(iw.x / cs) + fwidth(iw.y / cs), fw2 = fwidth(iw.x / 1.7) + fwidth(iw.y / 1.7);
    float near1 = 1.0 - smoothstep(0.08, 0.35, fw1), near2 = 1.0 - smoothstep(0.06, 0.25, fw2);
    wkFrost = smoothstep(0.42, 0.72, wkNz(ip * 0.16) * 0.6 + wkNz(ip * 0.7) * 0.3 + wkNz(ip * 3.1) * 0.1);
    float line1 = 1.0 - smoothstep(0.0, 0.008 + fw1 * 0.7, ic.x), line2 = 1.0 - smoothstep(0.0, 0.016 + fw2, ic2.x);
    if (wkIce >= 0.99) {
      wkPlate = 1.0;
      wkCrack = line1 * near1 * 0.55 * (1.0 - smoothstep(0.02, 0.1, fw1)) + line2 * near2 * smoothstep(0.5, 0.75, wkNz(ip * 0.33 + 9.1)) * 0.35;
      wkSnow = 1.0 - smoothstep(0.25, 2.4, vWk.y + (wkFrost - 0.5) * 1.8);
    } else if (wkIce >= 0.42) {
      float lead = smoothstep(0.3, 0.5, wkNz(ip * 0.035) * 0.75 + wkNz(ip * 0.11) * 0.25);   // wide open leads between fields of floes
      // round-ish floes (pancakes) of mixed sizes, one per cell, packed tighter where the field is dense
      float r = mix(0.3, 0.62, lead) * (0.75 + 0.35 * fract(ic.y * 7.3));
      wkPlate = step(ic.y, wkIce * 1.8) * (1.0 - smoothstep(r - 0.03 - fw1, r, ic.z)) * step(0.1, lead);
      wkRim = wkPlate * smoothstep(r - 0.12 - fw1, r - 0.02, ic.z);
      wkCrack = wkPlate * line2 * near2 * 0.4;
      wkFrost *= 0.8;
    } else {
      wkPlate = 1.0 - smoothstep(-0.3, 0.3, vWk.y - 4.0 - (wkNz(ip * 0.4) - 0.5) * 5.0);
      wkCrack = wkPlate * line2 * near2 * smoothstep(0.55, 0.8, wkNz(ip * 0.3 + 2.0)) * 0.6;
      wkRim = wkPlate * (1.0 - smoothstep(0.0, 0.25, 1.0 - wkPlate)) * 0.0;
      wkFrost = wkFrost * 0.55 + 0.45 * smoothstep(0.82, 0.95, wkNz(ip * 1.9));            // frost flowers
    }
    wkS *= 1.0 - wkPlate * 0.97; wkRingB *= 1.0 - wkPlate;
  }
  vec3 wkN3 = normalize(vec3(-wkS.x, 1.0, -wkS.y));
  wkN3 = normalize(mix(wkN3, wkFN, wkFallK));                     // a falling sheet faces the way it falls (no grazing sky on it)
  // foam: the white line at the shore (surf lines rolling in on a sea), river white water in fast shallow stretches
  // (streaks smeared along the flow), round rocks and fords (aFoam), and white caps on wave crests
  #if WK_Q >= 1
    float wkNa = wkNz((wkP.xz - wkO0) * 1.1 + wkT * 0.05) * wkW0 + wkNz((wkP.xz - wkO1) * 1.1 + 5.3 + wkT * 0.05) * (1.0 - wkW0);
  #else
    float wkNa = wkNz(wkP.xz * 1.1 - wkFl * wkT * 0.25 + wkT * 0.05);
  #endif
  float wkNb = wkNz(wkP.xz * 3.1 - wkT * 0.21);
  float wkNn = wkNa * 0.6 + wkNb * 0.4;
  float wkShore = 1.0 - smoothstep(0.0, 0.22 + uWkC.z * 2.5 + 0.25 * uWkB.y, wkD);
  float wkFoam = wkShore * smoothstep(0.42, 0.72, wkNn) * uWkB.y;
  if (uWkC.z > 0.0) {
    float sh = vWk.y;
    float surf = smoothstep(0.62, 0.95, sin(sh * 1.3 - wkT * 1.5 + wkNn * 2.5) * 0.5 + 0.5) * (1.0 - smoothstep(0.0, 7.0 + uWkC.z * 8.0, sh));
    wkFoam = max(wkFoam, surf * smoothstep(0.3, 0.6, wkNn) * uWkB.y);
    float crest = wkWaveHG(wkP.xz, wkT).x;
    wkFoam = max(wkFoam, smoothstep(0.55, 0.85, crest) * smoothstep(0.45, 0.8, wkNb) * uWkB.x * smoothstep(1.0, 4.0, wkD));
  }
  if (wkSpd > 0.02) {
    vec2 st = wkFl * 0.35;
    // smeared along the flow: two taps a copy (one on Low)
    #if WK_Q >= 1
      float streak = (wkNz((wkP.xz - wkO0) * 0.9) + wkNz((wkP.xz - wkO0 - st * 1.5) * 0.9)) * 0.5 * wkW0
                   + (wkNz((wkP.xz - wkO1) * 0.9 + 2.7) + wkNz((wkP.xz - wkO1 - st * 1.5) * 0.9 + 2.7)) * 0.5 * (1.0 - wkW0);
    #else
      float streak = wkNz((wkP.xz - wkO0) * 0.9) * wkW0 + wkNz((wkP.xz - wkO1) * 0.9 + 2.7) * (1.0 - wkW0);
    #endif
    float fast = clamp(wkSpd / 1.6, 0.0, 1.0), shallow = 1.0 - smoothstep(0.15, 0.9, wkD);
    wkFoam = max(wkFoam, smoothstep(0.5, 0.8, streak + wkNb * 0.15) * uWkB.x * fast * (0.25 + 0.75 * shallow));
    // pale flow lines on the darker water: the river visibly moving even where it is not white
    wkCol *= 0.94 + 0.14 * smoothstep(0.45, 0.75, streak) * fast;
  }
  // S7 falls: where a river pours over a drop (the surface steeper than ~40°), white strands falling down the face,
  // faster the further they fall, the river's own green-blue showing between them; the foam pool at the foot comes
  // from the mesh (draw.js: aFoam below a drop)
  float wkFall = wkFallK;
  {
    if (wkFall > 0.0) {
      vec2 fd = normalize(vWk.zw);
      float ac = dot(vWkP.xz, vec2(-fd.y, fd.x)), ft = wkT * (0.25 + 0.75 * uWkFlowOn);
      float st1 = wkNz(vec2(ac * 3.2, vWkP.y * 0.8 + ft * 3.4)), st2 = wkNz(vec2(ac * 8.5 + 4.0, vWkP.y * 2.1 + ft * 6.0));
      float sheet = smoothstep(0.36, 0.72, st1 * 0.6 + st2 * 0.4);
      wkCol = mix(wkCol, mix(uWkShallow, uWkDeep, 0.55), wkFall * 0.85);       // the river's own colour pouring over (never grey glass)
      wkFoam = max(wkFoam, mix(0.12, 1.0, sheet) * wkFall);
    }
  }
  wkFoam = max(wkFoam, vWkFoam * smoothstep(0.32, 0.62, wkNn + vWkFoam * 0.2));
  wkFoam = clamp(wkFoam * (1.0 + 0.4 * uWkShine), 0.0, 1.0);
  // scum and duckweed: in still, slack water, more of it toward the banks
  float wkScum = 0.0;
  if (uWkA.w > 0.001) {
    wkScum = smoothstep(0.5, 0.7, wkNz(wkP.xz * 0.8) * 0.65 + wkNz(wkP.xz * 3.7) * 0.35) * uWkA.w
           * (1.0 - clamp(wkSpd * 1.4, 0.0, 1.0)) * (0.35 + 0.65 * (1.0 - smoothstep(0.5, 4.0, vWk.y)));
    wkCol = mix(wkCol, vec3(0.13, 0.22, 0.05) + wkNb * vec3(0.05, 0.06, 0.0), wkScum * 0.9);
  }
  #if WK_Q >= 1
  #if WK_Q < 2
  if (wkClear)        // Medium draws the bed's light only in the Clear look; High always
  #endif
  {
    float wkCa = wkCaustic(wkP.xz * 0.75, wkT * 0.9) * min(1.0, uWkB.w * (wkClear ? 1.6 : 1.0) + (wkClear ? 0.3 : 0.0)) * (1.0 - wkDeepK) * (1.0 - uWkA.x) * smoothstep(0.03, 0.25, wkD);
    if (wkToon || wkPix) wkCa = step(0.5, wkCa);
    wkCol += (uWkShallow * 0.6 + 0.25) * wkCa * (wkClear ? 0.45 : 0.32);
  }
  #endif
  wkCol = mix(wkCol, wkCol * 1.12 + 0.035, clamp(wkRingB, 0.0, 1.0) * 0.6);
  if (wkIce > 0.001) {
    // ice: the style's pale blue-white, deeper blue where the ice is clear over deep water, frost and cracks white,
    // snow on the shore; no foam or scum on it (a drift plate's broken rim is white)
    // clear ice shows the water's own colour under it (deeper = bluer); frost and snow are white with a blue cast
    vec3 clearIce = mix(mix(uWkShallow, uWkDeep, 0.45 + 0.45 * wkDeepK), wkCol, wkIce < 0.42 ? 0.5 : 0.0) * 1.08 + 0.03;
    vec3 frostCol = uWkShallow * 0.25 + vec3(0.72, 0.8, 0.84);
    float frostK = wkIce >= 0.99 ? 0.65 * wkFrost : wkIce >= 0.42 ? 0.55 + 0.45 * wkFrost : 0.7 * wkFrost;   // floes: snow on top
    vec3 iceCol = mix(clearIce, frostCol, frostK);
    iceCol = mix(iceCol, vec3(0.93, 0.96, 0.99), clamp(wkCrack + wkRim, 0.0, 1.0) * 0.8);
    iceCol = mix(iceCol, vec3(0.95, 0.97, 1.0), clamp(wkSnow, 0.0, 1.0));
    wkCol = mix(wkCol, iceCol, wkPlate);
    wkFoam *= 1.0 - wkPlate; wkScum *= 1.0 - wkPlate;
  }
  // cartoon / pixel: hard-edged foam with a darker outline round it
  float wkLine = 0.0;
  if (wkToon || wkPix) { float f = wkFoam; wkFoam = step(0.5, f); wkLine = wkToon ? step(0.36, f) * (1.0 - wkFoam) : 0.0; wkScum = step(0.45, wkScum) * 0.9; }
  wkCol = mix(wkCol, uWkDeep * 0.55, wkLine * 0.8);
  wkCol = mix(wkCol, vec3(0.9, 0.94, 0.95), wkFoam);
  if (wkPix) wkCol = max(floor(wkCol * 12.0 + 0.5) / 12.0, uWkDeep);
  diffuseColor.rgb = wkCol;
  // see-through: cloudy water hides the bed, deep water darkens, the very edge fades to nothing (no hard line on the bank)
  float wkA = mix(0.55, 0.96, uWkA.x);   // even clear water tints the bed it shows
  wkA = mix(wkA, 1.0, wkDeepK * (0.3 + 0.55 * uWkA.x));
  wkA = max(wkA, uWkA.y * 0.82);
  wkA *= smoothstep(-0.01, 0.08 + 0.12 * (1.0 - uWkA.x), wkDep);
  wkA = max(wkA, 0.97 * wkFall);
  if (wkIce > 0.001) wkA = mix(wkA, (wkIce >= 0.42 ? 0.96 : 0.8) * smoothstep(-0.01, 0.05, wkDep), wkPlate);
  if (wkClear) wkA *= 0.42;
  if (wkPix) wkA = floor(wkA * 4.0 + 0.5) / 4.0;
  wkA = max(wkA, max(max(wkFoam, wkLine), wkScum * 0.95) * smoothstep(-0.02, 0.03, wkDep));
  diffuseColor.a = wkA;`;

const FRAG_NORMAL = /* glsl */`
  normal = normalize((viewMatrix * vec4(wkN3, 0.0)).xyz);`;
const FRAG_ROUGH = /* glsl */`
  roughnessFactor = mix(wkLook < 0.5 ? 0.035 : 0.08, 0.6, max(wkFoam, wkScum));   // Realistic: a sharp sun
  roughnessFactor = mix(roughnessFactor, 0.18 + 0.35 * smoothstep(0.5, 0.9, wkFrost) + 0.5 * wkSnow, wkPlate);   // S7 ice: glossy, frost and snow matte`;
const FRAG_OPAQUE = /* glsl */`
  {
    // the sky in the water: more of it the flatter you look across (Fresnel), none on foam or scum
    vec3 wkV = normalize(vViewPosition);
    float wkFr = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, wkV), 0.0, 1.0), 5.0);
    if (wkToon || wkPix) wkFr = step(0.25, wkFr) * 0.6 + step(0.6, wkFr) * 0.4;
    float wkR = uWkMode.y < 0.5 ? 0.0 : clamp(uWkC.x + uWkShine * 0.3, 0.0, 1.0) * wkFr * (1.0 - wkFoam) * (1.0 - wkScum) * (wkClear ? 0.6 : 1.0) * (1.0 - wkPlate * (0.55 + 0.45 * wkSnow));
    vec3 wkRef = uWkSky;
    // the mirror: a second picture, upside down at one water level (only the water at that level shows it)
    if (uWkMode.y > 1.5 && abs(vWkP.y - uWkMirrorY) < 0.6) {
      vec4 mc = uWkMirrorMat * vec4(vWkP, 1.0);
      vec2 muv = mc.xy / mc.w + wkS * 0.04;
      if (all(greaterThan(muv, vec2(0.0))) && all(lessThan(muv, vec2(1.0)))) {
        vec4 mt = texture2D(tWkMirror, muv);
        wkRef = mix(uWkSky, mt.rgb, step(0.001, dot(mt.rgb, vec3(1.0))));
        wkR = mix(wkR, 0.15 + 0.85 * wkR, 0.6);
      }
    }
    outgoingLight = mix(outgoingLight, wkRef, wkR);
    outgoingLight += uWkShallow * uWkC.y * (0.45 + 0.55 * (1.0 - wkDeepK));
    if (wkToon) {
      // flat light in three steps, and a stylised sparkle where the ripples catch the light
      float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight *= (floor(lum * 4.0 + 0.5) / 4.0 + 0.06) / max(lum, 1e-3);
      float sp = step(0.86, wkNz(wkP.xz * 1.7 + vec2(wkT * 0.3, -wkT * 0.2))) * step(0.72, wkNz(wkP.xz * 4.3 - wkT * 0.5)) * (1.0 - wkFoam);
      outgoingLight = mix(outgoingLight, vec3(1.0), sp * 0.85);
    }
    // painter's rule (S7): the darkest water is still its own deep colour, never black (far grazing water in the
    // cartoon / pixel steps and cold seas fell to black on the contact sheets)
    vec3 wkFloor = uWkDeep / max(max(uWkDeep.r, max(uWkDeep.g, uWkDeep.b)), 1e-3) * 0.05;   // the deep colour's hue at ~0.25 value (linear 0.05)
    outgoingLight = max(outgoingLight, wkFloor);
    if (wkPix) outgoingLight = max(floor(outgoingLight * 14.0 + 0.5) / 14.0, wkFloor);
    diffuseColor.a = max(diffuseColor.a, wkR * smoothstep(-0.01, 0.06, wkDep));
  }`;

// ---------------------------------------------------------------- the tiling ripple map (procedural, made once)
let NORMAL_TEX = null;
/** A 128 px tiling normal map of soft ripples: periodic value noise at three sizes. Technical map, made in code. */
export function rippleNormals() {
  if (NORMAL_TEX) return NORMAL_TEX;
  const N = 128, h = new Float32Array(N * N);
  const hash = (i, k, s) => { const v = Math.sin(i * 127.1 + k * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (const [cells, amp, s] of [[4, 1, 1], [8, 0.55, 2], [16, 0.28, 3], [32, 0.12, 4]]) {
    const c = N / cells;
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const fx = i / c, fz = k / c, i0 = Math.floor(fx), k0 = Math.floor(fz), tx = fx - i0, tz = fz - k0;
      const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
      const g = (a, b) => hash(a % cells, b % cells, s);
      const v = (g(i0, k0) * (1 - sx) + g(i0 + 1, k0) * sx) * (1 - sz) + (g(i0, k0 + 1) * (1 - sx) + g(i0 + 1, k0 + 1) * sx) * sz;
      h[k * N + i] += v * amp;
    }
  }
  const d = new Uint8Array(N * N * 4);
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const dx = (h[k * N + (i + 1) % N] - h[k * N + (i + N - 1) % N]) * 3.2, dz = (h[((k + 1) % N) * N + i] - h[((k + N - 1) % N) * N + i]) * 3.2;
    const l = Math.hypot(dx, dz, 1), o = (k * N + i) * 4;
    d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (-dz / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true; t.name = 'waterkit ripples';
  NORMAL_TEX = t;
  return t;
}

const QUALITY = { low: 0, medium: 1, high: 2 };
/**
 * One water material for a look (styles.js waterStyle). quality 'low' = Lambert (one ripple layer, one rain layer, no
 * caustics), 'medium' = Standard (sun glints, two ripple layers), 'high' = + caustics. dir = the waves' heading.
 * Several bodies of one style share one material; every material shares one program per quality.
 */
export function waterMaterial(look, { quality = 'medium', dir = 0.6, style: look0 = 'realistic', reflections: refl0 = 'sky' } = {}) {
  const q = QUALITY[quality] ?? 1;
  if (!LOOKS.includes(look0)) throw new Error(`waterkit: no look "${look0}" (${LOOKS.join(', ')})`);
  if (!REFLECTIONS.includes(refl0)) throw new Error(`waterkit: no reflections "${refl0}" (${REFLECTIONS.join(', ')})`);
  const foamK = look.foam * (look.kinds?.includes('river') ? 0.45 + 0.55 * (look.riffles ?? 0.3) : 1);
  const U = {
    uWkShallow: { value: new THREE.Color(look.shallow) }, uWkDeep: { value: new THREE.Color(look.deep) },
    uWkA: { value: new THREE.Vector4(look.murk, look.milk, look.ripple, look.scum) },
    uWkB: { value: new THREE.Vector4(foamK, look.shoreFoam, Math.max(0.1, look.clarity), look.caustics) },
    uWkC: { value: new THREE.Vector4(look.reflect, look.glow, look.waves, look.wavelength) },
    uWkDir: { value: dir }, tWkN: { value: rippleNormals() },
    uWkMode: { value: new THREE.Vector4(LOOKS.indexOf(look0), REFLECTIONS.indexOf(refl0), 1, look.ice || 0) },   // w = ice (S7)
  };
  // depthWrite: where two bodies overlap (a stream joining a river, a river mouth in the sea, two chunks of one river)
  // only the nearer surface draws — never a doubled, darker patch or a visible square
  const opts = { transparent: true, depthWrite: true };
  const m = q === 0 ? new THREE.MeshLambertMaterial(opts) : new THREE.MeshStandardMaterial({ ...opts, roughness: 0.08, metalness: 0, envMapIntensity: 0.5 });
  m.defines = { WK_Q: q };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, WK, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_COMMON).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BEGIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_COMMON)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAIN)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORMAL)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH)
      .replace('#include <opaque_fragment>', FRAG_OPAQUE + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'waterkit-' + q;
  m.name = 'waterkit ' + look.id;
  /** Change this surface's look / reflections live (numbers only). */
  m.userData.setMode = ({ style = null, reflections = null, ripple = null } = {}) => {
    if (style != null) { if (!LOOKS.includes(style)) throw new Error(`waterkit: no look "${style}"`); U.uWkMode.value.x = LOOKS.indexOf(style); }
    if (reflections != null) { if (!REFLECTIONS.includes(reflections)) throw new Error(`waterkit: no reflections "${reflections}"`); U.uWkMode.value.y = REFLECTIONS.indexOf(reflections); }
    if (ripple != null) U.uWkMode.value.z = ripple;
  };
  m.userData.U = U; m.userData.look = look; m.userData.bsSkip = true;   // Biome Styles: keep the water's own alpha
  return m;
}

/** Give a game's own water geometry the two attributes the shader reads. water: 4 numbers per vertex, foam: 1 (or none). */
export function waterAttributes(geometry, water, foam = null) {
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('aWater', new THREE.Float32BufferAttribute(water, 4));
  geometry.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam || new Float32Array(n), 1));
  return geometry;
}
