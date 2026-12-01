// Splat Town — the shaders. Every splat (house, tree, grass blade, villager) and the ground go through ONE lighting
// function, the same one the Pixel Splats demo uses (GGX-style highlight + sky/ground fill + a sky reflection), with
// three things added for a town: the sun's shadow (a depth map drawn from the sun, splats included), the player's
// light (a warm radius that follows the hero — it matters at night), and wind (leaves and grass blades sway).
//
// Splats are drawn into a small target (screen ÷ pixel size) as single points, so a splat fills exactly the pixel cell
// its centre falls in — the "fixed pixel grid" of the original — and the camera only ever moves by whole cells
// (main.js), so nothing still crawls while you walk.
import * as THREE from 'three';

export const uniforms = {
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
  uSunCol: { value: new THREE.Color(3.0, 2.8, 2.4) },
  uSky: { value: new THREE.Color(0.34, 0.4, 0.55) },
  uGround: { value: new THREE.Color(0.14, 0.12, 0.09) },
  uTorch: { value: new THREE.Vector4(0, 1.6, 0, 9) },        // xyz, radius (metres)
  uTorchCol: { value: new THREE.Color(0, 0, 0) },
  uViewDir: { value: new THREE.Vector3(1, 1, 1).normalize() }, // from the scene toward the camera
  uShadowMap: { value: null },
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowOn: { value: 1 },
  uShadowBias: { value: 0.0008 },
  uPoster: { value: 0 },
  uTime: { value: 0 },
  uWind: { value: 1 },
  uExposure: { value: 1 },
  uPt: { value: 1 },                                           // point size in target pixels (1 on screen; more in the shadow map)
  uCell: { value: 0.06 },                                      // metres per pixel cell (the ground's pixel pattern)
};

const COMMON = /* glsl */`
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec3 uGround;
  uniform vec4 uTorch; uniform vec3 uTorchCol; uniform vec3 uViewDir;
  uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowBias;
  uniform float uPoster; uniform float uTime; uniform float uWind; uniform float uExposure; uniform float uPt; uniform float uCell;
  float shadowAt(vec3 wp, vec3 N) {
    if (uShadowOn < 0.5) return 1.0;
    vec4 s = uShadowMat * vec4(wp + N * 0.06, 1.0);
    vec3 p = s.xyz / s.w * 0.5 + 0.5;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    vec2 tx = 1.0 / vec2(textureSize(uShadowMap, 0));
    float lit = 0.0;
    lit += p.z - uShadowBias > textureLod(uShadowMap, p.xy + vec2(-0.5, -0.5) * tx, 0.0).r ? 0.0 : 1.0;
    lit += p.z - uShadowBias > textureLod(uShadowMap, p.xy + vec2( 0.5, -0.5) * tx, 0.0).r ? 0.0 : 1.0;
    lit += p.z - uShadowBias > textureLod(uShadowMap, p.xy + vec2(-0.5,  0.5) * tx, 0.0).r ? 0.0 : 1.0;
    lit += p.z - uShadowBias > textureLod(uShadowMap, p.xy + vec2( 0.5,  0.5) * tx, 0.0).r ? 0.0 : 1.0;
    return lit * 0.25;
  }
  vec3 shade(vec3 albedo, vec3 N, vec3 V, float metal, float rough, vec3 wp) {
    vec3 L = uSunDir;
    float ndl = max(dot(N, L), 0.0), sh = ndl > 0.0 ? shadowAt(wp, N) : 1.0;
    vec3 H = normalize(L + V); float ndh = max(dot(N, H), 0.0), vdh = max(dot(V, H), 0.0);
    float a = max(rough * rough, 0.02), a2 = a * a, d = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159 * d * d);
    vec3 F0 = mix(vec3(0.04), albedo, metal), F = F0 + (1.0 - F0) * pow(1.0 - vdh, 5.0);
    vec3 diffuse = albedo * (1.0 - metal);
    vec3 hemi = mix(uGround, uSky, N.y * 0.5 + 0.5);
    vec3 R = reflect(-V, N); vec3 env = mix(uGround, uSky, smoothstep(-0.3, 0.6, R.y)) * F0 * (1.0 - rough * 0.6);
    vec3 c = (diffuse + D * F * 0.25) * uSunCol * ndl * sh + diffuse * hemi * 0.55 + env * 0.9;
    // the hero's light: a warm radius, brightest at the feet, gone at uTorch.w metres
    vec3 tv = uTorch.xyz - wp; float td = length(tv);
    float att = clamp(1.0 - td / uTorch.w, 0.0, 1.0); att *= att;
    c += albedo * uTorchCol * att * (0.35 + 0.65 * max(dot(N, tv / max(td, 1e-3)), 0.0));
    return c * uExposure;
  }
  vec3 toScreen(vec3 c) {
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
    c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
    if (uPoster > 0.5) { float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-3); c *= (floor(l * 7.0 + 0.5) / 7.0 + 0.03) / l; c = clamp(c, 0.0, 1.0); }
    return c;
  }
  vec3 windOffset(vec3 wp, float w) {
    if (w <= 0.0) return vec3(0.0);
    float ph = wp.x * 0.37 + wp.z * 0.23;
    float gust = 0.6 + 0.4 * sin(uTime * 0.31 + wp.x * 0.02);
    return vec3(sin(uTime * 1.7 + ph) * 0.7 + sin(uTime * 3.1 + ph * 2.3) * 0.3, 0.0, cos(uTime * 1.3 + ph * 1.1) * 0.5) * w * uWind * gust * 0.09;
  }`;

const SKIN = /* glsl */`
  attribute vec4 aSkinI; attribute vec4 aSkinW; uniform sampler2D uBones;
  mat4 boneMat(float i) {
    int x = int(i + 0.5) * 4;
    return mat4(texelFetch(uBones, ivec2(x, 0), 0), texelFetch(uBones, ivec2(x + 1, 0), 0), texelFetch(uBones, ivec2(x + 2, 0), 0), texelFetch(uBones, ivec2(x + 3, 0), 0));
  }`;

// where a splat is in the world: skinned (a villager) or still (wind only)
const PLACE = skin => skin ? /* glsl */`
    mat4 SK = boneMat(aSkinI.x) * aSkinW.x + boneMat(aSkinI.y) * aSkinW.y + boneMat(aSkinI.z) * aSkinW.z + boneMat(aSkinI.w) * aSkinW.w;
    vec3 wp = (SK * vec4(position, 1.0)).xyz;
    vec3 N = normalize(mat3(SK) * normal);` : /* glsl */`
    vec3 wp = position;
    vec3 N = normalize(normal);
    wp += windOffset(wp, aMat.z);`;

function splatMaterial({ skin = false, shadow = false, xray = false } = {}) {
  const extra = skin ? { uBones: { value: null } } : {};
  const m = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...extra },
    vertexShader: /* glsl */`
      attribute vec3 aAlb; attribute vec3 aMat;
      varying vec3 vCol;
      ${COMMON}
      ${skin ? SKIN : ''}
      void main() {
        ${PLACE(skin)}
        ${shadow ? '' : `if (dot(N, uViewDir) < -0.12) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }`}
        ${shadow || xray ? 'vCol = vec3(0.0);' : 'vCol = toScreen(shade(pow(aAlb, vec3(2.2)), N, uViewDir, aMat.x, aMat.y, wp));'}
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        gl_PointSize = uPt;
      }`,
    fragmentShader: xray
      ? 'varying vec3 vCol; void main(){ gl_FragColor = vec4(0.82, 0.7, 0.42, 1.0); }'
      : 'varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol, 1.0); }',
  });
  if (xray) { m.depthFunc = THREE.GreaterDepth; m.depthWrite = false; }
  return m;
}

/** The materials for still splats (houses, trees, grass) — one shared set. */
export const worldMats = { main: splatMaterial(), shadow: splatMaterial({ shadow: true }) };
/** A villager's materials: its own bone picture, so a set per villager. */
export function actorMats(bones) {
  const s = { main: splatMaterial({ skin: true }), shadow: splatMaterial({ skin: true, shadow: true }), xray: splatMaterial({ skin: true, xray: true }) };
  for (const m of Object.values(s)) m.uniforms.uBones.value = bones;
  return s;
}

/** The ground: grass in pixel-cell patches, lit like a splat facing up, with the shadows on it. */
export const groundMat = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`
    varying vec3 vW;
    ${COMMON}
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 cell = floor(vW.xz / uCell);                     // one value per pixel cell: crisp, like hand-placed pixels
      vec2 p = (cell + 0.5) * uCell;
      float big = noise(p * 0.07) * 0.6 + noise(p * 0.21) * 0.4;
      float fine = hash(cell);
      vec3 grass = mix(vec3(0.20, 0.30, 0.10), vec3(0.34, 0.42, 0.15), big);
      grass = mix(grass, vec3(0.38, 0.33, 0.18), smoothstep(0.62, 0.8, noise(p * 0.045 + 7.0)) * 0.7);   // dry patches
      grass *= 0.86 + fine * 0.22;
      vec3 c = shade(pow(grass, vec3(2.2)), vec3(0.0, 1.0, 0.0), uViewDir, 0.0, 0.92, vec3(p.x, vW.y, p.y));
      gl_FragColor = vec4(toScreen(c), 1.0);
    }`,
});
/** The ground in the sun's depth map: nothing (it never shades anything above it). */
