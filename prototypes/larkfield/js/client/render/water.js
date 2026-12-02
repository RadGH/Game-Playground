// Larkfield — water that mirrors the sky (PLAN §5.3 "Moonlight on water", owner ruling 21; Lead L3). The camera is
// fixed at the pitch, so still water reflects the sky ~50° up in the NORTH; world-tied ripples spread that into a band.
// The shader evaluates the same sky the light table uses (gradient + moon disc + glow + stars) along the view ray
// reflected off the rippled normal. When the moon crosses that band (its arc is art-directed to, sky-maths.js) a broken
// path of bright one-cell glints forms on every pond and river and drifts as the moon moves; the glints are brighter
// than the pixel pass's threshold, so they land on the reserved moon silver. Calm water shows the odd star. By day the
// same code gives sky-blue water, golden-hour copper and grey storm water; within 1–2 m of the shore it darkens.
// Ideas from Oathwild render/water-look.js (Fresnel, depth, ripples); one ShaderMaterial, one program, uniforms only.
//
//   const water = createWater()                  water.material — give each water mesh an `aDepth` attribute (metres)
//   water.mesh(geometry)                         a water mesh with that material (aDepth defaults to 2 m)
//   water.update(t, sky, { view, weather })      sky = sky-light state; view = the camera's VIEW (toward the camera)
import * as THREE from 'three';
import { ATMOS, ATMOS_GLSL } from './atmos.js';

const VERT = /* glsl */`
  attribute float aDepth; varying float vDepth; varying vec3 vW;
  #include <common>
  #include <shadowmap_pars_vertex>
  void main() {
    vDepth = aDepth;
    vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FRAG = ATMOS_GLSL + /* glsl */`
  uniform float uT; uniform vec3 uView; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uMoonDir; uniform float uMoonI;
  uniform float uStars; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uLight; uniform float uRough; uniform vec3 uFogCol;
  uniform float uRain; uniform vec3 uEye;
  varying float vDepth; varying vec3 vW;
  float wH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wH(i), wH(i + vec2(1, 0)), f.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), f.x), f.y); }
  float ripple(vec2 p) {
    return wN(p * 1.3 + vec2(uT * 0.35, uT * 0.22)) * 0.5 + wN(p * 3.7 - vec2(uT * 0.28, -uT * 0.4)) * 0.32 + wN(p * 9.0 + vec2(-uT * 0.6, uT * 0.5)) * 0.18;
  }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 skyAt(vec3 d) {
    vec3 c = mix(lin(uSkyHor), lin(uSkyTop), smoothstep(0.0, 0.75, d.y));
    float m = dot(d, uMoonDir);
    c += vec3(0.30, 0.36, 0.52) * pow(max(m, 0.0), 300.0) * 0.6 * uMoonI;          // the moon's glow
    return c;
  }
  void main() {
    vec2 p = vW.xz;
    float e = 0.06, k = uRough;
    float h0 = ripple(p), hx = ripple(p + vec2(e, 0.0)), hz = ripple(p + vec2(0.0, e));
    vec3 n = normalize(vec3(-(hx - h0) / e * k, 1.0, -(hz - h0) / e * k));
    // a virtual eye ~35 m back along the view: the ortho camera alone would see every calm spot reflect the SAME sky
    // direction; with an eye, the reflection changes across a pond, so the moon makes a PATH (north–south streak)
    vec3 V = normalize(uEye - vW);
    vec3 r = reflect(-V, n);
    vec3 sky = skyAt(r);
    // stars: rare single cells on calm water (world-tied cells of ~8 cm)
    vec2 sc = floor(p * 12.0);
    float star = step(0.9994, wH(sc)) * uStars * (0.6 + 0.4 * sin(uT * 2.0 + wH(sc) * 40.0));
    sky += vec3(0.55, 0.62, 0.8) * star * (1.0 - uRain);
    float fres = 0.3 + 0.55 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.0);
    float deep = smoothstep(0.1, 2.5, vDepth);
    vec3 body = mix(lin(uShallow), lin(uDeep), deep) * uLight;
    vec3 c = mix(body, sky, fres * (0.45 + 0.55 * deep));
    c *= mix(0.55, 1.0, smoothstep(0.0, 1.6, vDepth));                              // darker near the shore: sells the mirror
    // the moon's own reflection: one-cell glints where a ripple turns the view straight at the moon. Added on top (not
    // through the Fresnel mix) and far brighter than the pass's threshold, so they land on the reserved moon silver.
    c += vec3(3.0, 3.2, 3.7) * smoothstep(0.99935, 0.99972, dot(r, uMoonDir)) * uMoonI * (1.0 - uRain * 0.8);
    // rain rings: small bright dots popping on the surface
    if (uRain > 0.01) { vec2 q = floor(p * 4.0); float ph = fract(uT * 1.3 + wH(q) * 7.0); c += vec3(0.08) * step(0.92, wH(q + floor(uT * 1.3 + wH(q) * 7.0))) * (1.0 - ph) * uRain; }
    c *= 1.0 - uLfCloud.x * lfClouds(p);
    c = mix(c, pow(uLfFogCol, vec3(2.2)) * uLfFogLight, min(0.9, lfFogAt(vW) * 1.3));
    gl_FragColor = vec4(c, 0.35);
  }`;

export function createWater() {
  const U = {
    uT: { value: 0 }, uView: { value: new THREE.Vector3(0, 0.766, 0.643) }, uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0, 0.7, -0.7) }, uMoonI: { value: 0 }, uStars: { value: 0 },
    uDeep: { value: new THREE.Color('#1d3d4a') }, uShallow: { value: new THREE.Color('#3d6a66') }, uLight: { value: 1 }, uRough: { value: 0.05 }, uEye: { value: new THREE.Vector3() },
    uFogCol: { value: new THREE.Color('#b8c4cc') }, uRain: { value: 0 },
    ...ATMOS.uniforms,
  };
  const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG });
  material.name = 'larkfield water';
  material.userData.bsSkip = true;
  return {
    material, uniforms: U,
    mesh(geometry) {
      if (!geometry.getAttribute('aDepth')) geometry.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(2), 1));
      const m = new THREE.Mesh(geometry, material); m.name = 'water'; m.receiveShadow = false;
      return m;
    },
    update(t, sky, { view = null, weather = null, fogColour = null, target = null } = {}) {
      U.uT.value = t;
      if (view) U.uView.value.set(...view).normalize();
      if (target) U.uEye.value.set(...target).addScaledVector(U.uView.value, 35);
      U.uSkyTop.value.setRGB(...sky.skyTop); U.uSkyHor.value.setRGB(...sky.skyHorizon);
      U.uMoonDir.value.set(...sky.moonDir).normalize();
      const cl = weather ? weather.sky.clouds : 0, rain = weather ? weather.precip.rain : 0;
      // the moon shows through gaps in thin cloud; a storm hides it
      U.uMoonI.value = sky.night * (0.35 + 0.65 * sky.moonBright) * (1 - Math.min(1, cl * 1.1)) * (sky.moonDir[1] > 0 ? 1 : 0);
      U.uStars.value = Math.max(0, sky.night - 0.5) * 2 * (1 - cl);
      // overall water body light follows the day (a little moonlight at night)
      U.uLight.value = Math.max(0.12, sky.sunI / 2.7 * 0.85 + sky.hemiI * 0.25);
      U.uRough.value = 0.035 + (weather ? weather.wind.strength * 0.04 + rain * 0.06 : 0);
      U.uRain.value = rain;
      if (weather) {
        const g = weather.sky.gloom;
        U.uSkyTop.value.lerp(new THREE.Color(0.42, 0.45, 0.5), g * 0.8); U.uSkyHor.value.lerp(new THREE.Color(0.5, 0.52, 0.55), g * 0.8);
      }
      if (fogColour) U.uFogCol.value.copy(fogColour);
    },
  };
}
