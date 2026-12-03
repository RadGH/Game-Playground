// Larkfield — the air over the valley, on EVERY lit material (copied from Oathwild render/atmos.js, reshaped for the
// fixed top-down ortho camera, PLAN §5.3 weather visuals):
//   * cloud shadows — soft patches of shade drifting with the wind, the same clouds on ground, houses, trees and people
//     (the "cloudy day" signal from above); world-tied, so they never swim with the camera
//   * ground fog — an ortho view has no distance, so fog is a drifting, world-tied layer that pools in low ground and
//     thickens over water (`uLfFog`, the weather's fog amount), coloured by the scene fog colour the Biome Kit weather sets
//   * wet look — walls, roofs and roads darken a little in rain (the Biome Kit ground does its own)
// Installed once by wrapping Material.onBeforeCompile; the numbers are uniforms, so no weather or time change ever
// compiles a shader (rule 29). Needs scene.fog set (the fog chunk is the hook); its own near / far are pushed out of reach.
//
//   installAtmos()   once, before any material compiles
//   ATMOS.set({ cloud, fog, wet, wind: [x, z], water: y })   ATMOS.tick(seconds)
import * as THREE from 'three';

const U = {
  uLfTime: { value: 0 },
  uLfCloud: { value: new THREE.Vector4(0, 1 / 60, 2.2, 0.55) },   // strength, 1 / size (per metre), speed (m/s), cover cut
  uLfWind: { value: new THREE.Vector2(0.8, 0.6) },
  uLfFog: { value: new THREE.Vector4(0, 0, 0.35, 0) },            // amount, low ground height, per-metre fall-off, -
  uLfWet: { value: 0 },
  uLfFogLight: { value: 1 },                                     // how lit the fog is (the sky light: dim at night)
  uLfFogCol: { value: new THREE.Color('#cdd0da') },              // pale lavender grey: lands on the palette's light greys, not its teal
};
export const ATMOS = {
  uniforms: U,
  set({ cloud, fog, wet, wind, low, fogLight } = {}) {
    if (fogLight != null) U.uLfFogLight.value = fogLight;
    if (cloud != null) U.uLfCloud.value.x = cloud;
    if (fog != null) U.uLfFog.value.x = fog;
    if (low != null) U.uLfFog.value.y = low;
    if (wet != null) U.uLfWet.value = Math.max(0, Math.min(1, wet));
    if (wind) U.uLfWind.value.set(wind[0], wind[1]).normalize();
  },
  tick(t) { U.uLfTime.value = t; },
};

const VERT_PARS = '#ifdef USE_FOG\n  varying vec3 vLfWorld;\n#endif';
const VERT = '#ifdef USE_FOG\n  vLfWorld = cameraPosition + ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif';
export const ATMOS_GLSL = /* glsl */`
  uniform float uLfTime, uLfWet, uLfFogLight; uniform vec3 uLfFogCol; uniform vec4 uLfCloud; uniform vec2 uLfWind; uniform vec4 uLfFog;
  // no sin(): sin of a big world coordinate is imprecise on phone GPUs (the noise went flat — one even shade everywhere)
  float lfHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float lfNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lfHash(i), lfHash(i + vec2(1, 0)), f.x), mix(lfHash(i + vec2(0, 1)), lfHash(i + vec2(1, 1)), f.x), f.y); }
  float lfClouds(vec2 p){ p = p * uLfCloud.y - uLfWind * uLfTime * uLfCloud.z * uLfCloud.y;
    float n = lfNoise(p) * 0.55 + lfNoise(p * 2.07 + 5.3) * 0.3 + lfNoise(p * 4.3 + 1.7) * 0.15;
    return smoothstep(uLfCloud.w, uLfCloud.w + 0.22, n); }
  float lfFogAt(vec3 w){
    if (uLfFog.x <= 0.001) return 0.0;
    vec2 q = w.xz * 0.045 - uLfWind * uLfTime * 0.03;
    float n = lfNoise(q) * 0.7 + lfNoise(q * 2.3 + 3.1) * 0.3;
    float low = exp(-max(w.y - uLfFog.y, 0.0) * uLfFog.z);
    return clamp(uLfFog.x * smoothstep(0.25, 0.85, n) * (0.65 + 0.35 * low), 0.0, 0.6);   // banks and gaps: the farm still reads through it
  }`;
const FRAG_PARS = `#ifdef USE_FOG\n  varying vec3 vLfWorld;\n${ATMOS_GLSL}\n#endif`;
const FRAG = `#ifdef USE_FOG
  {
    gl_FragColor.rgb *= 1.0 - uLfCloud.x * lfClouds(vLfWorld.xz);
    if (uLfWet > 0.001) { vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor.rgb = mix(c, mix(vec3(l), c, 1.15) * 0.8, uLfWet); }
    gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(uLfFogCol, vec3(2.2)) * uLfFogLight, lfFogAt(vLfWorld));
  }
#endif`;

let installed = false;
export function installAtmos() {
  if (installed) return; installed = true;
  const proto = THREE.Material.prototype;
  const base = proto.onBeforeCompile;
  const desc = {
    configurable: true, enumerable: true,
    get() {
      const own = this._lfOwn || base;
      const wrap = (shader, renderer) => {
        own.call(this, shader, renderer);
        if (!shader.fragmentShader.includes('#include <fog_fragment>') || !shader.vertexShader.includes('#include <fog_vertex>')) return;
        if (shader.vertexShader.includes('vLfWorld')) return;
        Object.assign(shader.uniforms, U);
        shader.vertexShader = shader.vertexShader.replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n' + VERT_PARS).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + VERT);
        shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_PARS).replace('#include <fog_fragment>', FRAG + '\n#include <fog_fragment>');
      };
      wrap.toString = () => own.toString() + '/lf-atmos';
      return wrap;
    },
    // a material's own hook is stored on the instance AND the accessor is copied onto it, so code that asks
    // hasOwnProperty('onBeforeCompile') (the shared style module's applyStyle keeps the kit's hook that way) still
    // finds and chains it — otherwise the style would silently drop every kit hook (ground paint, wind, fruit tints)
    set(fn) { this._lfOwn = fn; if (!Object.prototype.hasOwnProperty.call(this, 'onBeforeCompile')) Object.defineProperty(this, 'onBeforeCompile', desc); },
  };
  Object.defineProperty(proto, 'onBeforeCompile', desc);
}
