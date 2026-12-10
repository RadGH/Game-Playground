// Realm Kit — the ground's look: eight painted ground pictures in one texture array, tinted per biome, rock on the
// steep (seen from three sides so cliffs never stretch), snow where it settles, forests painted in from afar, far
// water, the sun + sky light, and the air (haze thickest low down, bluer with distance, warmer toward the sun).
//
//   const look = await createGroundLook({ THREE, quality })
//   look.material                         one ShaderMaterial for every ground piece
//   look.depthMaterial                    the ground in the sun's shadow maps (same LOD slide)
//   look.setMorph(level → [start, end])   from lod.morphRange
//   look.update(camera, env)              every frame: camera position, sun, sky, haze (js/sky.js env)
import { LAYERS, LAYER_MEAN, hexRGB } from './surface.js';

const SRC = {
  grass: '../../prototypes/oathwild/img/ground/grass.webp',
  forest: '../../prototypes/oathwild/img/ground/forest.webp',
  dirt: '../../prototypes/oathwild/img/ground/dirt.webp',
  sand: '../../prototypes/oathwild/img/ground/sand.webp',
  mud: '../../prototypes/oathwild/img/ground/marsh.webp',
  sandstone: '../../biomekit/textures/stone_sandstone.webp',
  rock: '../../biomekit/textures/stone_granite.webp',
  snow: '../../prototypes/oathwild/img/ground/sand.webp',
};
const SIZE = 512;

/** The air, shared with the sky and the water so the horizon is one colour (GLSL). */
export const AIR_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol;
uniform vec3 uHazeCol; uniform vec3 uHazeSun; uniform float uHazeDensity; uniform float uHazeFall; uniform vec3 uCamPos;
// optical depth of exponential-height haze along the ray from the camera to p
float hazeDepth(vec3 p) {
  vec3 d = p - uCamPos; float L = length(d);
  float k = uHazeFall, h0 = max(uCamPos.y, -50.0), dy = d.y;
  float a = exp(-k * h0);
  float b = abs(dy) < 1e-3 ? a : a * (1.0 - exp(-k * dy)) / (k * dy);
  return uHazeDensity * L * b;
}
vec3 hazeColour(vec3 dir) {
  float s = max(dot(dir, uSunDir), 0.0);
  return uHazeCol + uHazeSun * pow(s, 6.0);
}
vec3 applyAir(vec3 col, vec3 p) {
  float t = 1.0 - exp(-hazeDepth(p));
  vec3 dir = normalize(p - uCamPos);
  // extinction tints the far ground blue before the haze covers it
  vec3 ext = exp(-hazeDepth(p) * vec3(0.55, 0.8, 1.15));
  return col * ext + hazeColour(dir) * t * (vec3(1.0) - ext * 0.15);
}
`;

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aMorph; attribute vec4 aNormP; attribute vec4 aW0; attribute vec4 aW1; attribute vec4 aTint; attribute vec4 aRock; attribute float aWater;
uniform vec3 uCamPos; uniform vec2 uMorphR[16]; uniform float uWaterNear;
varying vec3 vWorld; varying vec3 vN; varying vec4 vW0; varying vec4 vW1; varying vec4 vTint; varying vec4 vRock; varying float vWet; varying float vDepth; varying float vFlat;
void main() {
  vFlat = aNormP.w;
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float d = distance(wp, uCamPos);
  vec2 mr = uMorphR[int(aMorph.y + 0.5)];
  float k = clamp((d - mr.x) / (mr.y - mr.x), 0.0, 1.0);
  wp.y += aMorph.x * k;
  vN = normalize(mix(normal, aNormP.xyz, k));
  // past the near water (the Water Kit draws it close), the ground itself lifts to the water's surface
  vDepth = aWater - wp.y;
  float far = smoothstep(uWaterNear * 0.85, uWaterNear, d);
  vWet = far * step(-9000.0, aWater);         // the shore itself is found per pixel (vDepth crosses 0 inside a triangle)
  vWorld = wp; vW0 = aW0; vW1 = aW1; vTint = aTint; vRock = aRock;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
precision highp sampler2DArray;
#ifdef SUN_SHADOWS
precision highp sampler2DShadow;
#endif
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2DArray uLayers; uniform vec3 uNorm[8]; uniform vec3 uMean[8]; uniform sampler2D uRiverMask; uniform float uRealmSize; uniform float uWaterNearF; uniform float uDetailFar; uniform float uCanopyFrom; uniform float uTime; uniform float uDebug;
// S2b: the ground under the Biome Kit's plants (js/detail3d.js): their mask window, colours, and (on, reach, near layer, strength)
uniform sampler2D uGcMask; uniform vec2 uGcGrid; uniform vec4 uGcWin; uniform vec4 uGcInfo; uniform vec3 uGcCol[16]; uniform vec2 uGcFocus;
/*GC_GLSL*/
// sun shadows (js/shadows.js): near + far maps, their matrices; info = (on, near texel m, far texel m, maps ready)
#ifdef SUN_SHADOWS
uniform sampler2DShadow uShadowNear; uniform sampler2DShadow uShadowFar; uniform mat4 uShadowMatN; uniform mat4 uShadowMatF; uniform vec4 uShadowInfo;
#endif
${AIR_GLSL}
varying vec3 vWorld; varying vec3 vN; varying vec4 vW0; varying vec4 vW1; varying vec4 vTint; varying vec4 vRock; varying float vWet; varying float vDepth; varying float vFlat;
vec3 tex(float i, vec2 uv) { return texture(uLayers, vec3(uv, i)).rgb; }
vec3 texB(float i, vec2 uv, float bias) { return texture(uLayers, vec3(uv, i), bias).rgb; }
// S2b (owner 2026-12-10: "the ground texture is incredibly fuzzy everywhere"): the far scale SHADES the near one instead of
// being averaged with it (averaging two pictures halves their contrast), the near scale a little sharper (mip bias), and a
// fine third scale near the camera (uNearDetail: full to 18 m, gone by 60 m) so the ground under your feet has grain
uniform float uNearDetail; uniform float uMipBias;
float gNear;
// a ground layer: two scales (no visible tiling) + the near grain, normalised so from afar it is exactly its biome colour
vec3 soil(float i, vec2 p, float detail) {
  vec3 m = max(uMean[int(i)], vec3(0.05));
  vec3 t = texB(i, p * 0.25, uMipBias) * mix(vec3(1.0), tex(i, p * 0.043 + 0.37) / m, 0.45);
  if (gNear > 0.0) {
    t *= mix(vec3(1.0), texB(i, p * 0.83 + 0.21, uMipBias) / m, 0.75 * gNear);
    t = m * pow(max(t / m, vec3(0.0)), vec3(1.0 + 0.45 * gNear));          // the painted strokes' light and dark lifted near you
  }
  return mix(uNorm[int(i)], t * uNorm[int(i)] / m, detail);
}
// the three projections' shares. The top one fades out by the vertex flatness (the steepest edge around, not the
// smoothed normal): on a sheer face the smoothed normal still leans up and the top projection smeared into streaks
vec3 triW(vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  float up = smoothstep(0.45, 0.85, vFlat); w.y *= up;
  vec2 h = pow(abs(n.xz) + 0.002, vec2(4.0)); h /= h.x + h.y;
  w.xz += h * (1.0 - up) * 0.5;
  return w / dot(w, vec3(1.0));
}
vec3 triTex(float i, vec3 p, vec3 w, float s, float o) { return tex(i, p.zy * s + o) * w.x + tex(i, p.xz * s + o) * w.y + tex(i, p.xy * s + o) * w.z; }
// a soil layer on steep ground: the same two scales, seen from the side where it is steep
vec3 soilSteep(float i, vec3 p, vec3 w, float detail) {
  vec3 m = max(uMean[int(i)], vec3(0.05));
  vec3 t = triTex(i, p, w, 0.25, 0.0) * mix(vec3(1.0), triTex(i, p, w, 0.043, 0.37) / m, 0.45);
  return mix(uNorm[int(i)], t * uNorm[int(i)] / m, detail);
}
vec3 rockTex(float i, vec3 p, vec3 n, float detail) {
  vec3 w = triW(n);
  // S2c (the lead's look: "giant paving stones"): the rock pictures are cobbles, so they are drawn small (the picture
  // every ~2.2 m: scree and broken rock, not paving), the broad scale breaking the repeats, and their cracks calmed —
  // fully from above (ledges, gentler rock: the paving's grout lines), partly on faces
  vec3 c = tex(i, p.zy * 0.45) * w.x + tex(i, p.xz * 0.45) * w.y + tex(i, p.xy * 0.45) * w.z;
  vec3 c2 = tex(i, p.zy * 0.05 + 0.5) * w.x + tex(i, p.xz * 0.05 + 0.5) * w.y + tex(i, p.xy * 0.05 + 0.5) * w.z;
  vec3 m0 = max(uMean[int(i)], vec3(0.05));
  c = mix(c, m0, 0.3 + 0.35 * w.y);
  // strata: faint horizontal bands make cliffs read as layered rock
  float band = 0.9 + 0.1 * sin(p.y * 0.9 + sin(p.x * 0.013) * 3.0);
  vec3 m = max(uMean[int(i)], vec3(0.05));
  return mix(uNorm[int(i)], c * mix(vec3(1.0), c2 / m, 0.45) * band * uNorm[int(i)] / m, detail);
}
#ifdef SUN_SHADOWS
float pcf(sampler2DShadow m, vec3 c, float t) {
  return (texture(m, c) * 2.0 + texture(m, c + vec3(t, 0.0, 0.0)) + texture(m, c - vec3(t, 0.0, 0.0)) + texture(m, c + vec3(0.0, t, 0.0)) + texture(m, c - vec3(0.0, t, 0.0))) / 6.0;
}
// depth bias (in the maps' 0..1 depth over 60 km) for a texel of this size on ground this steep against the sun:
// a slope seen at a grazing angle spans more depth inside one texel, so it needs more (else it shadows itself in blotches)
float slopeBias(float texel, float ndl) {
  float t = sqrt(max(1.0 - ndl * ndl, 0.0)) / max(ndl, 0.15);
  return (0.6 + min(t, 6.0)) * texel / 60000.0;
}
// 1 lit .. 0 in shadow: the near map where it reaches (fading into the far one at its edge), the far map beyond, none past both
float sunShadow(vec3 wp, vec3 n) {
  if (uShadowInfo.x < 0.5 || uShadowInfo.w < 0.5) return 1.0;
  float ndl = dot(n, uSunDir);
  vec4 f = uShadowMatF * vec4(wp + n * uShadowInfo.z, 1.0);
  vec2 ef = abs(f.xy - 0.5);
  float sf = 1.0;
  if (max(ef.x, ef.y) < 0.5) sf = mix(pcf(uShadowFar, vec3(f.xy, f.z - 1.5 * slopeBias(uShadowInfo.z, ndl)), 0.7 / 2048.0), 1.0, smoothstep(0.42, 0.5, max(ef.x, ef.y)));
  vec4 a = uShadowMatN * vec4(wp + n * uShadowInfo.y, 1.0);
  vec2 e = abs(a.xy - 0.5);
  if (max(e.x, e.y) >= 0.5) return sf;
  float sn = pcf(uShadowNear, vec3(a.xy, a.z - slopeBias(uShadowInfo.y, ndl)), 0.8 / 2048.0);
  return mix(min(sn, sf + 0.35), sf, smoothstep(0.4, 0.5, max(e.x, e.y)));
}
#else
float sunShadow(vec3 wp, vec3 n) { return 1.0; }
#endif
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  float dist = distance(vWorld, uCamPos);
  float detail = 1.0 - smoothstep(uDetailFar * 0.4, uDetailFar, dist);
  vec2 p = vWorld.xz;
  vec3 tint = vTint.rgb * 2.5, rtint = vRock.rgb * 2.5;
  vec3 c = vec3(0.0);
  float ws[8]; ws[0] = vW0.x; ws[1] = vW0.y; ws[2] = vW0.z; ws[3] = vW0.w; ws[4] = vW1.x; ws[5] = vW1.y; ws[6] = vW1.z; ws[7] = vW1.w;
  // sharpen the blend between layers by the pictures' own brightness (grass gives way to rock in its cracks)
  bool steepHere = vFlat < 0.85 && detail > 0.0;
  vec3 tw = steepHere ? triW(n) : vec3(0.0, 1.0, 0.0);
  gNear = (1.0 - smoothstep(18.0, 60.0, dist)) * uNearDetail;
  // the soil layers meet by their own light and dark (grass gives way to dirt in its gaps), not as a soft average:
  // each layer's weight × its picture's brightness here, sharpened, keeping the soils' share of the whole
  vec3 sc[5]; float sw[5]; float sTot = 0.0, sAll = 0.0;
  for (int i = 0; i < 5; i++) {
    sc[i] = vec3(0.0); sw[i] = 0.0;
    if (ws[i] > 0.004) {
      sc[i] = steepHere ? soilSteep(float(i), vWorld, tw, detail) : soil(float(i), p, detail);
      float l = dot(sc[i], vec3(0.333)) / max(0.05, dot(uNorm[i], vec3(0.333)));
      sw[i] = pow(ws[i] * (0.55 + 0.9 * l * detail + 0.45 * (1.0 - detail)), 4.0); sTot += sw[i]; sAll += ws[i];
    }
  }
  for (int i = 0; i < 5; i++) if (sw[i] > 0.0) c += sAll * sw[i] / sTot * sc[i] * tint;
  if (ws[5] > 0.004) c += ws[5] * rockTex(5.0, vWorld, n, detail) * rtint;
  if (ws[6] > 0.004) c += ws[6] * rockTex(6.0, vWorld, n, detail) * rtint;
  if (ws[7] > 0.004) {
    float l = dot(steepHere ? triTex(7.0, vWorld, tw, 0.17, 0.0) : tex(7.0, p * 0.17), vec3(0.33));
    vec3 snow = mix(vec3(0.97, 0.98, 1.0), vec3(0.8, 0.86, 0.95), (1.0 - l) * 0.8 * detail);
    c += ws[7] * snow;
  }
  float wsum = vW0.x + vW0.y + vW0.z + vW0.w + vW1.x + vW1.y + vW1.z + vW1.w;
  c /= max(wsum, 0.01);
  // S2b: under the ground cover the ground is painted in the plants' own colours and clumps (no ring where they end)
  float gcd = distance(p, uGcFocus);      // the cover's middle (the camera on foot; ahead of it when flying)
  if (uGcInfo.x > 0.5 && gcd < uGcInfo.y * 1.3) {
    vec2 gg = p / uGcGrid.x;
    float inside = step(uGcWin.x, p.x) * step(p.x, uGcWin.z) * step(uGcWin.y, p.y) * step(p.y, uGcWin.w);
    float cov = texture(uGcMask, (gg + 0.5) / uGcGrid.y).r * inside;
    int row = int(texelFetch(uGcMask, ivec2(mod(floor(gg + 0.5), uGcGrid.y)), 0).b * 255.0 + 0.5);
    cov *= (1.0 - smoothstep(uGcInfo.y * 0.45, uGcInfo.y * 1.2, gcd)) * smoothstep(0.62, 0.8, n.y) * uGcInfo.w;
    if (cov > 0.002) c = gcGroundPaint(c, p, uGcCol[row], cov, uGcInfo.z);
  }
  // forests seen from afar (the trees themselves are drawn nearer in)
  float can = vTint.a * smoothstep(uCanopyFrom * 0.8, uCanopyFrom * 1.25, dist);
  vec3 canopy = vec3(0.13, 0.2, 0.09) * (0.75 + 0.5 * tint.g / max(0.5, tint.r + tint.b) );
  c = mix(c, canopy * (0.8 + 0.4 * fract(sin(dot(floor(p / 9.0), vec2(12.9898, 78.233))) * 43758.5453)), can * 0.85);
  vec3 alb = pow(clamp(c, 0.0, 1.5), vec3(2.2));
  // S2c (the lead's look: "the ground still reads pale and washed out"): a little less light on the ground (it sat high
  // in the tone curve, where colours bleach) and a little more of its own colour — natural, not saturated
  alb = mix(vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), alb, 1.14) * 0.86;
  // light: sun (soft wrap), sky from above, bounce from the ground; sky light reduced in valleys and at cliff feet
  float open = vRock.a;
  float sun = max(dot(n, uSunDir), 0.0);
  vec3 sky = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5) * open;
  float shade = sun > 0.0 ? sunShadow(vWorld, n) : 1.0;
  vec3 col = alb * (uSunCol * sun * shade + sky);
  // far water (lakes, rivers, the sea past the near water); far rivers from the river picture
  float river = 0.0;
  if (dist > uWaterNearF * 0.8) { vec2 ruv = p / uRealmSize; if (ruv.x > 0.0 && ruv.y > 0.0 && ruv.x < 1.0 && ruv.y < 1.0) river = texture2D(uRiverMask, ruv).r * smoothstep(uWaterNearF * 0.8, uWaterNearF, dist); }
  if ((vWet > 0.5 && vDepth > 0.02) || river > 0.35) {
    float dd = vWet > 0.5 ? clamp(vDepth / 18.0, 0.0, 1.0) : 0.25;
    vec3 w = mix(vec3(0.05, 0.16, 0.17), vec3(0.015, 0.05, 0.09), dd);
    vec3 v = normalize(uCamPos - vWorld);
    float fres = 0.02 + 0.98 * pow(1.0 - max(v.y, 0.0), 5.0);
    vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0));
    float glint = pow(max(dot(r, uSunDir), 0.0), 220.0) * 6.0;
    col = mix(w * (uSunCol * 0.4 + uSkyCol), mix(uSkyCol * 0.55, hazeColour(r), 0.45), fres * 0.85) + uSunCol * glint;
  }
  if (uDebug > 0.5) col = vec3(0.55) * (uSunCol * sun * shade + sky) * 0.35;      // ?debug=light: the light alone (no pictures)
  if (uDebug > 1.5) col = vec3(shade);                                         // ?debug=shadow: the sun's shadow alone
#ifdef SUN_SHADOWS
  if (uDebug > 2.5) { vec4 a = uShadowMatN * vec4(vWorld, 1.0); col = vec3(fract(a.xy * 8.0), a.z); }   // ?debug=shadowuv
  if (uDebug > 3.5) { vec4 a = uShadowMatN * vec4(vWorld, 1.0); col = vec3(texture(uShadowNear, vec3(a.xy, a.z)), sunShadow(vWorld, n), sun); }   // ?debug=shadowmap
#endif
  col = applyAir(col, vWorld);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GC_STUB = 'vec3 gcGroundPaint(vec3 c, vec2 xz, vec3 coverCol, float cover, float nearR) { return c; }';
/** coverGlsl: the Biome Kit's GC_GROUND_GLSL (gcGroundPaint), so the ground under the plants matches them. */
export async function createGroundLook({ THREE, quality = 'medium', coverGlsl = null }) {
  const N = LAYERS.length;
  const data = new Uint8Array(SIZE * SIZE * 4 * N);
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(SIZE, SIZE) : Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  await Promise.all(LAYERS.map(async (name, i) => {
    const url = new URL(SRC[name], import.meta.url);
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob);
    // drawing is sequential per call; keep the canvas use inside one task per layer
    ctx.clearRect(0, 0, SIZE, SIZE); ctx.drawImage(bmp, 0, 0, SIZE, SIZE);
    data.set(ctx.getImageData(0, 0, SIZE, SIZE).data, i * SIZE * SIZE * 4);
    bmp.close?.();
  }));
  // each picture's mean colour: the shader divides by it, so far away a layer is exactly its biome colour
  const mean = LAYERS.map((_, i) => { let r = 0, g = 0, b = 0; const o = i * SIZE * SIZE * 4; for (let k = 0; k < SIZE * SIZE; k += 7) { r += data[o + k * 4]; g += data[o + k * 4 + 1]; b += data[o + k * 4 + 2]; } const m = Math.ceil(SIZE * SIZE / 7) * 255; return new THREE.Vector3(r / m, g / m, b / m); });
  const tex = new THREE.DataArrayTexture(data, SIZE, SIZE, N);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = quality === 'low' ? 8 : 16;      // clamped to what the device has
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  const norm = LAYERS.map(l => { const c = hexRGB(LAYER_MEAN[l]); return new THREE.Vector3(c[0], c[1], c[2]); });
  const uniforms = {
    uLayers: { value: tex }, uNorm: { value: norm }, uMean: { value: mean }, uNearDetail: { value: 1 }, uMipBias: { value: quality === 'low' ? -0.3 : -0.5 },
    uCamPos: { value: new THREE.Vector3() }, uMorphR: { value: Array.from({ length: 16 }, () => new THREE.Vector2(1e9, 2e9)) },
    uWaterNear: { value: 1800 }, uWaterNearF: { value: 1800 }, uRiverMask: { value: null }, uRealmSize: { value: 1 }, uDetailFar: { value: quality === 'low' ? 900 : 1600 }, uCanopyFrom: { value: 1400 }, uTime: { value: 0 }, uDebug: { value: 0 },
    uShadowNear: { value: null }, uShadowFar: { value: null }, uShadowMatN: { value: new THREE.Matrix4() }, uShadowMatF: { value: new THREE.Matrix4() }, uShadowInfo: { value: new THREE.Vector4(0, 1, 1, 0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.8, 2.5) },
    uSkyCol: { value: new THREE.Color(0.5, 0.6, 0.75) }, uGroundCol: { value: new THREE.Color(0.25, 0.22, 0.18) },
    uHazeCol: { value: new THREE.Color(0.55, 0.65, 0.8) }, uHazeSun: { value: new THREE.Color(0.5, 0.4, 0.25) },
    uHazeDensity: { value: 0.00009 }, uHazeFall: { value: 1 / 1400 },
    uGcMask: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uGcGrid: { value: new THREE.Vector2(2, 1) }, uGcWin: { value: new THREE.Vector4(0, 0, -1, -1) },
    uGcInfo: { value: new THREE.Vector4(0, 100, 20, 1) }, uGcCol: { value: Array.from({ length: 16 }, () => new THREE.Color(0.4, 0.55, 0.25)) }, uGcFocus: { value: new THREE.Vector2(0, 0) },
  };
  uniforms.uGcMask.value.needsUpdate = true;
  const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS.replace('/*GC_GLSL*/', coverGlsl || GC_STUB), uniforms });
  // the ground as the sun's shadow maps see it: the same LOD slide as the drawn ground (js/shadows.js)
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMaterial.onBeforeCompile = sh => {
    sh.uniforms.uCamPos = uniforms.uCamPos; sh.uniforms.uMorphR = uniforms.uMorphR;
    sh.vertexShader = 'attribute vec2 aMorph; attribute float aWater; uniform vec3 uCamPos; uniform vec2 uMorphR[16];\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (aWater < -10000.5) transformed.y += -aWater - 10000.0;     // a skirt casts nothing: back up to its edge (on a steep slope it poked out)
      { vec3 wq = (modelMatrix * vec4(position, 1.0)).xyz; vec2 mr = uMorphR[int(aMorph.y + 0.5)];
        transformed.y += aMorph.x * clamp((distance(wq, uCamPos) - mr.x) / (mr.y - mr.x), 0.0, 1.0); }`);
  };
  return {
    material, depthMaterial, uniforms, texture: tex,
    shadows: false,                      // set by js/shadows.js before the ground is made (the pieces then cast)
    /** The rivers as a picture over the realm (far rivers): a channel's width painted, softened at the edges. */
    setRivers(realm, nearRadius) {
      const S = realm.size, n = Math.min(4096, Math.max(1024, Math.round(S / 8))), px = S / n, img = new Uint8Array(n * n);
      for (const rv of realm.water.rivers) {
        if (!rv.wet) continue;
        for (let i = 0; i < rv.pts.length - 1; i++) {
          const a = rv.pts[i], b = rv.pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(L / (px * 0.5)));
          for (let s = 0; s <= steps; s++) {
            const t = s / steps, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, r = Math.max(px * 0.7, (a.w + (b.w - a.w) * t) / 2 * (a.v === 1 ? 1.6 : 1));      // braided: its wet gravel bed
            const i0 = Math.floor((x - r) / px), i1 = Math.floor((x + r) / px), j0 = Math.floor((z - r) / px), j1 = Math.floor((z + r) / px);
            for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
              if (ii < 0 || j < 0 || ii >= n || j >= n) continue;
              const d = Math.hypot((ii + 0.5) * px - x, (j + 0.5) * px - z), v = Math.max(0, Math.min(1, (r + px * 0.5 - d) / px)) * 255;
              if (v > img[j * n + ii]) img[j * n + ii] = v;
            }
          }
        }
      }
      const tex = new THREE.DataTexture(img, n, n, THREE.RedFormat, THREE.UnsignedByteType);
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
      uniforms.uRiverMask.value = tex; uniforms.uRealmSize.value = S; uniforms.uWaterNearF.value = nearRadius;
    },
    setMorph(fn) { for (let l = 0; l < 16; l++) { const [a, b] = fn(l); uniforms.uMorphR.value[l].set(a, b); } },
    update(camera, env) {
      uniforms.uCamPos.value.copy(camera.position);
      if (env) for (const k of ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun']) uniforms[k].value.copy(env[k]);
      if (env) { uniforms.uHazeDensity.value = env.uHazeDensity; uniforms.uHazeFall.value = env.uHazeFall; }
    },
  };
}
