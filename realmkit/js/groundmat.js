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
import { PUDDLE_GLSL } from '../../treekit/js/weather.js';

// R3 (2026-12-10): the five soils are Realm Kit's own 1024 px paintings (Codex, tools/codex-ground.mjs +
// tools/ground-textures.py; the Oathwild 512 px pictures were soft and low in contrast — "blurry and bad")
const SRC = {
  grass: '../textures/ground_grass.webp',
  forest: '../textures/ground_forest.webp',
  dirt: '../textures/ground_dirt.webp',
  sand: '../textures/ground_sand.webp',
  mud: '../textures/ground_mud.webp',
  sandstone: '../../biomekit/textures/stone_sandstone.webp',
  rock: '../../biomekit/textures/stone_granite.webp',
  snow: '../../prototypes/oathwild/img/ground/sand.webp',
};
const SIZE_OF = { low: 512, medium: 1024, high: 1024 };
// 12-10: the ground shader's texture scales (uTexOff, same order) and the wrap of their offsets in texture repeats
// (a multiple of 10, so the no-tile noise read at 0.9 × the coordinate repeats over a whole number of its cells too)
// R6: + 0.2 (big stones), 0.95 (small stones), 0.3 (the other rock picture's slabs), 0.03 (its broad slabs)
const TEX_SCALES = [0.25, 0.83, 0.45, 0.05, 0.17, 0.2, 0.95, 0.3, 0.03], TEX_WRAP = 1000;    // the texture array's size (Low: phones' memory)

/** The air, shared with the sky and the water so the horizon is one colour (GLSL). */
export const AIR_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol;
uniform vec3 uHazeCol; uniform vec3 uHazeSun; uniform float uHazeDensity; uniform float uHazeFall; uniform vec3 uCamPos;
// W5: a band of fog lying in the valleys round the camera (js/weather3d.js): (base height m, 1 / thickness, density, 0);
// density 0 = none (a material that never sets it has none)
uniform vec4 uFog;
// optical depth of exponential-height haze along the ray from the camera to p
float hazeDepth(vec3 p) {
  vec3 d = p - uCamPos; float L = length(d);
  float k = uHazeFall, h0 = max(uCamPos.y, -50.0), dy = d.y;
  float a = exp(-k * h0);
  float b = abs(dy) < 1e-3 ? a : a * (1.0 - exp(-k * dy)) / (k * dy);
  return uHazeDensity * L * b;
}
// W5: the valley fog's optical depth along the same ray (thick below its base, thinning fast above it)
float fogDepth(vec3 p) {
  if (uFog.z <= 0.0) return 0.0;
  vec3 d = p - uCamPos; float L = length(d);
  float k = uFog.y, h0 = uCamPos.y - uFog.x, dy = d.y;
  float h1 = h0 + dy;
  // the mean of exp(-k·max(h, 0)) along the ray (exact when both ends are above the base; below it the fog is full)
  float lo = min(h0, h1), hi = max(h0, h1), span = max(hi - lo, 1e-3);
  float under = clamp(-lo / span, 0.0, 1.0);
  float a = exp(-k * max(lo, 0.0)), b = exp(-k * max(hi, 0.0));
  float above = span * (1.0 - under) * k > 1e-3 ? (a - b) / (k * span * (1.0 - under)) : a;
  return uFog.z * L * (under + (1.0 - under) * above);
}
vec3 hazeColour(vec3 dir) {
  float s = max(dot(dir, uSunDir), 0.0);
  return uHazeCol + uHazeSun * pow(s, 6.0);
}
vec3 applyAir(vec3 col, vec3 p) {
  float hd = hazeDepth(p), fd = fogDepth(p);
  float t = 1.0 - exp(-hd - fd);
  vec3 dir = normalize(p - uCamPos);
  // extinction tints the far ground blue before the haze covers it
  vec3 ext = exp(-hd * vec3(0.55, 0.8, 1.15) - fd);
  // the fog is paler than the haze: lit by the sky and the sun through it (a soft white, coloured by the hour)
  vec3 air = mix(hazeColour(dir), uHazeCol * 0.55 + uSkyCol * 0.55 + uSunCol * 0.1, fd / max(hd + fd, 1e-5));
  return col * ext + air * t * (vec3(1.0) - ext * 0.15);
}
`;

/** The sky's colour in a direction, exactly as the dome draws it (js/sky.js) minus the sun's disc — what water reflects
 *  (W2: "IDK why it is so dark because the sky is just blue"). Needs AIR_GLSL before it. */
export const SKY_GLSL = /* glsl */`
uniform vec3 uZenith; uniform vec3 uHorizon;
// W5 (js/sky.js): (dusk 0..1, cloud cover, night 0..1, lightning flash), the moon's direction and light, the sun unclouded
uniform vec4 uSkyFx; uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform vec3 uSunClear;
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.45));
  // dusk (Planet Kit M6's grade, for a flat world): the low sky on the sun's side glows warm and rich, a rose band sits
  // above it, and the sky opposite turns a deep violet-blue — never greyer
  if (uSkyFx.x > 0.001) {
    vec2 hd = d.xz, hs = uSunDir.xz;
    float side = 0.5 + 0.5 * dot(hd, hs) * inversesqrt(max(dot(hd, hd) * dot(hs, hs), 1e-8));
    float low = 1.0 - smoothstep(-0.02, 0.35, up);
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 sat = max(mix(vec3(lum), col, 1.0 + 0.35 * uSkyFx.x), 0.0);
    vec3 warm = sat * mix(vec3(1.0), vec3(1.3, 0.92, 0.62), low * side) * mix(vec3(1.0), vec3(1.12, 0.86, 1.08), (1.0 - low) * smoothstep(0.05, 0.6, up) * side * 0.8);
    warm = mix(warm, warm * vec3(0.78, 0.84, 1.18), (1.0 - side) * 0.6);
    col = mix(col, warm, uSkyFx.x * (1.0 - 0.7 * uSkyFx.y));
  }
  col = mix(col, hazeColour(d), exp(-up * 9.0));
  float s = max(dot(d, uSunDir), 0.0);
  col += (uSunCol * 0.07 * pow(s, 24.0) + uHazeSun * 0.3 * pow(s, 5.0)) * (1.0 - 0.75 * uSkyFx.y);
  // night: a soft halo round the moon; a lightning flash lights the whole sky a moment
  float m = max(dot(d, uMoonDir), 0.0);
  col += uMoonCol * (0.3 * pow(m, 40.0) + 0.06 * pow(m, 6.0)) * uSkyFx.z * (1.0 - 0.6 * uSkyFx.y);
  col += vec3(0.42, 0.46, 0.6) * uSkyFx.w;
  return col;
}
`;

/** W5: the weather picture and the clouds (js/clouds3d.js) — needs AIR_GLSL before it. */
/** The weather picture + noise uniforms and the shared functions (any shader that reads the clouds). */
export const CLOUD_PARS_GLSL = /* glsl */`
uniform sampler2D uCN; uniform sampler2D uCovA; uniform sampler2D uCovB;
uniform vec4 uCovDom;      // x0, z0, 1 / size, how far the new picture has faded in
uniform vec4 uCloudP;      // the drift x, z (m), the deck's height, detail (0 Low, 1 Medium / High)
vec4 coverAt(vec2 xz) { vec2 uv = (xz - uCovDom.xy) * uCovDom.z; return mix(texture2D(uCovA, uv), texture2D(uCovB, uv), uCovDom.w); }
// the cloud's density at a point of the deck: the noise thresholded by the cover (cover 0.15: a few fair-weather heaps;
// 0.5 half the sky; 1 a closed overcast with its own lumps)
float cloudDensity(vec2 xz, float cov, float detail) {
  vec2 q = xz + uCloudP.xy;
  float n = texture2D(uCN, q / 17000.0).r * 0.58 + texture2D(uCN, q / 5300.0 + 0.37).g * 0.3;
  if (detail > 0.0) n += (texture2D(uCN, q / 1600.0 + 0.71).b - 0.5) * 0.26 * detail;
  float th = mix(0.9, 0.08, clamp(cov, 0.0, 1.0));
  return smoothstep(th, th + 0.07 + 0.13 * cov, n);
}
// the sun's light through the clouds at a point on the ground (1 clear … ~0.2 under a thick cloud)
float cloudShade(vec3 wp) {
  if (uCovDom.z <= 0.0) return 1.0;
  float ty = (uCloudP.z - wp.y) / max(uSunDir.y, 0.1);
  vec2 xz = wp.xz + uSunDir.xz * max(ty, 0.0);
  vec4 cv = coverAt(xz);
  // (rain clouds are thick: under them the sun is a pale disc at most)
  return (1.0 - 0.8 * cloudDensity(xz, cv.r, 0.0) * smoothstep(0.02, 0.1, cv.r)) * (1.0 - 0.75 * smoothstep(0.05, 0.5, cv.g));
}
`;

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aMorph; attribute vec4 aNormP; attribute vec4 aW0; attribute vec4 aW1; attribute vec4 aTint; attribute vec4 aRock; attribute vec4 aRule; attribute vec2 aWater;
uniform vec3 uCamPos; uniform vec2 uMorphR[16];
varying vec3 vWorld; varying vec3 vRel; varying vec3 vN; varying vec4 vW0; varying vec4 vW1; varying vec4 vTint; varying vec4 vRock; varying vec4 vRule; varying float vWet; varying float vDepth; varying float vFlat;
void main() {
  vFlat = aNormP.w;
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float d = distance(wp, uCamPos);
  vec2 mr = uMorphR[int(aMorph.y + 0.5)];
  float k = clamp((d - mr.x) / (mr.y - mr.x), 0.0, 1.0);
  wp.y += aMorph.x * k;
  vN = normalize(mix(normal, aNormP.xyz, k));
  // W2: how far under the still water this ground lies (the water pass draws the water itself; here the bed darkens)
  vDepth = aWater.x > -9000.0 ? mix(aWater.x, aWater.y, k) - wp.y : -1000.0;
  vWet = step(-9000.0, aWater.x);
  // 12-10: the camera-relative position (small numbers near the camera, so the pixel's own maths stays exact 60 km
  // from the origin; see vRel in the fragment shader)
  vRel = wp - uCamPos;
  vWorld = wp; vW0 = aW0; vW1 = aW1; vTint = aTint; vRock = aRock; vRule = aRule;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;

/** Sun shadows (js/shadows.js) as the ground samples them — shared with the water (S7: the water takes the shadows too).
 *  PARS before AIR_GLSL / SKY_GLSL, FNS after them (it reads uSunDir). Compiled in only with SUN_SHADOWS defined. */
export const SUN_SHADOW_PARS = /* glsl */`#ifdef SUN_SHADOWS
uniform sampler2DShadow uShadowNear; uniform sampler2DShadow uShadowFar; uniform mat4 uShadowMatN; uniform mat4 uShadowMatF; uniform vec4 uShadowInfo;
#endif
`;
export const SUN_SHADOW_FNS = /* glsl */`#ifdef SUN_SHADOWS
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
`;
const FS = /* glsl */`
precision highp sampler2DArray;
#ifdef SUN_SHADOWS
precision highp sampler2DShadow;
#endif
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2DArray uLayers; uniform vec3 uNorm[8]; uniform vec3 uMean[8]; uniform sampler2D uRiverMask; uniform float uRealmSize; uniform float uWaterNearF; uniform float uDetailFar; uniform float uCanopyFrom; uniform float uTime; uniform float uDebug;
// W3 / S3: roads and trails painted per pixel from their segments (js/network.js): a cell grid → (first, count) into a
// list of segment numbers; each segment two texels (ax, az, bx, bz) (half-width, class, 0, 0); info = (cell m, cells a
// side, on, how far painted)
uniform highp sampler2D uNetIdx; uniform highp sampler2D uNetList; uniform highp sampler2D uNetSeg; uniform vec4 uNetInfo;
// S2b: the ground under the Biome Kit's plants (js/detail3d.js): their mask window, colours, and (on, reach, near layer, strength)
uniform sampler2D uGcMask; uniform vec2 uGcGrid; uniform vec4 uGcWin; uniform vec4 uGcInfo; uniform vec3 uGcCol[16]; uniform vec2 uGcFocus;
/*GC_GLSL*/
// sun shadows (js/shadows.js): near + far maps, their matrices; info = (on, near texel m, far texel m, maps ready)
${SUN_SHADOW_PARS}${AIR_GLSL}
${SKY_GLSL}
${CLOUD_PARS_GLSL}
${PUDDLE_GLSL}
// W5: the weather near the camera (js/weather3d.js): (rain now, wetness here, clock s, rain rings on 0 / 1)
uniform vec4 uWxNear;
// a ring where a raindrop lands in a puddle (Water Kit shader.js wkRing: one drop per 0.4 m cell, each at its own moment)
float rkH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 rkRing(vec2 p, float t, float amount) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  float h = rkH(c);
  if (h > amount) return vec3(0.0);
  vec2 o = vec2(rkH(c + 3.1), rkH(c + 7.7)) - 0.5;
  vec2 d = f - o * 0.4;
  float ph = fract(t * 1.1 + h * 7.0), r = length(d), R = ph * 0.42;
  float e = (r - R) * 24.0; float ring = exp(-e * e) * (1.0 - ph);
  return vec3(r > 1e-4 ? d / r * ring * 0.9 : vec2(0.0), ring);
}
varying vec3 vWorld; varying vec3 vRel; varying vec3 vN; varying vec4 vW0; varying vec4 vW1; varying vec4 vTint; varying vec4 vRock; varying vec4 vRule; varying float vWet; varying float vDepth; varying float vFlat;
// ---- 12-10 grain fix (owner: "a weird grainy film … the grain moves as you move the camera", Realm 47, 64 km): the
// world runs 0 … 66,000 m and a 32-bit float there steps 4–8 mm, so per-pixel world positions near the camera came out
// in 4–8 mm stairs — the fine grain's texture coordinates jumped several texels, and the screen derivatives (the face
// normal behind the per-pixel slope rules, the texture gradients) were 0 or one stair, so pixels flipped between rock,
// soil and the side-view soil at random. Now every fine thing is taken from vRel (the position from the camera, small
// near it): the derivatives, the face normal, the distance, and the texture coordinates = vRel × scale + an offset per
// scale worked out on the CPU in double precision (uTexOff: camera × scale wrapped by whole texture repeats, TEX_WRAP;
// a whole number of repeats changes nothing), with the no-tile noise periodic over the same wrap.
uniform vec3 uTexOff[9];        // the offsets for scales 0.25 (soil), 0.83 (near grain), 0.45 (rock), 0.05 (rock broad), 0.17 (snow), R6: 0.2 / 0.95 / 0.3 / 0.03 (rock variety)
vec3 texAt(int k, float s) { return vRel * s + uTexOff[k]; }
// ---- R3 (2026-12-10, owner: "the ground texture is incredibly fuzzy everywhere", "grass and dirt textures are just
// blurry", on cliffs "textures spill between triangles"). The ground layers are now decided PER PIXEL:
//   • the slope rules (rock where it is steep, snow sliding off steep ground) run here on the pixel's own slope (the
//     triangle's true face, softened a little toward the smooth normal), not on the vertices — a long cliff triangle
//     can no longer smear grass down its face or rock onto the ledge above;
//   • layers meet by HEIGHT: each picture's own light / dark is its height, and where two layers meet the taller one
//     wins inside a narrow band (grass fills the gaps between stones instead of fading into them);
//   • no visible tiling: the main scale is sampled twice with offsets picked by a smooth noise (stochastic sampling,
//     after Inigo Quilez's "texture repetition"), blended by their own contrast;
//   • a big-scale COLOUR variation (not a second copy of the picture) breaks up wide fields; the near grain stays;
//   • rock is seen from three sides, weighted by the pixel's slope normal, and lit with a per-pixel bump read from its
//     picture at two small texture-space offsets (no screen derivatives: a bump from dFdx of the picture came out as
//     2 × 2 pixel noise). The only derivatives are of the world position, taken once in uniform control flow, guarded
//     against a zero-length cross (the earlier attempt's black dotted seams: derivatives inside branches);
//   • every texture read uses explicit gradients (textureGrad), so reads inside "is this layer here" branches are safe.
// Low (phones): one read for the main scale, no bump, no fine grain — see #ifdef GROUND_LOW.
uniform float uNearDetail; uniform float uMipBias; uniform float uBump;
float gNear, gMip;
vec3 gDxW, gDyW;                // the world position's screen derivatives (taken once, at the top of main)
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// value noise, periodic over P cells (the no-tile choice must not jump when the texture offset wraps)
float vnoiseP(vec2 p, float P) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, P), b = mod(i + 1.0, P);
  return mix(mix(hash12(a), hash12(vec2(b.x, a.y)), f.x), mix(hash12(vec2(a.x, b.y)), hash12(b), f.x), f.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 texG(float i, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(uLayers, vec3(uv, i), dx, dy).rgb; }
// stochastic (no-tile) read of layer i at uv with gradients dx, dy (texture units)
vec3 texNT(float i, vec2 uv, vec2 dx, vec2 dy) {
#ifdef GROUND_LOW
  return texG(i, uv, dx, dy);
#else
  float k = vnoiseP(uv * 0.9 + i * 7.31, TEX_WRAP_NOISE) * 6.0;
  float ia = floor(k), f = fract(k);
  vec2 oa = sin(vec2(3.0, 7.0) * ia + i), ob = sin(vec2(3.0, 7.0) * (ia + 1.0) + i);
  vec3 a = texG(i, uv + oa, dx, dy), b = texG(i, uv + ob, dx, dy);
  return mix(a, b, smoothstep(0.25, 0.75, f - 0.25 * dot(a - b, vec3(1.0))));
#endif
}
// the picture over its mean, mostly by brightness: a vivid painting (the grass is nearly pure green) divided channel by
// channel blows its faint blue up into teal and yellow speckles, so only 40 % of the painted hue shift is kept
vec3 soilRatio(vec3 t, vec3 m, float h) { return max(mix(vec3(1.0), mix(vec3(h), t / m, 0.4), 0.75), vec3(0.0)); }
// a soil layer seen from above: the main scale (no tiling) + the near grain, normalised so from afar it is exactly its
// biome colour. .a = its height here (the picture's brightness over its mean: ~0.5 low … ~1.5 high)
// W3 / S3: how much of this pixel is road (x) and trail (y), and the nearest road's class (z) and how far into it (w,
// 0 at its edge … 1 on its middle). px = the pixel's footprint (m): edges are antialiased and a road thinner than a
// pixel fades by its share of it (no shimmering threads far away)
vec4 netAt(vec2 p, float px) {
  vec4 o = vec4(0.0, 0.0, 0.0, 0.0);
  if (uNetInfo.z < 0.5) return o;
  ivec2 c = ivec2(floor(p / uNetInfo.x));
  int qn = int(uNetInfo.y);
  if (c.x < 0 || c.y < 0 || c.x >= qn || c.y >= qn) return o;
  vec2 oc = texelFetch(uNetIdx, c, 0).rg;
  int off = int(oc.x + 0.5), cnt = int(oc.y + 0.5);
  float wob = vnoise(p / 7.0 + 3.1) - 0.5;
  for (int i = 0; i < 10; i++) {
    if (i >= cnt) break;
    int li = off + i;
    int s = int(texelFetch(uNetList, ivec2(li % 1024, li / 1024), 0).r + 0.5);
    vec4 A = texelFetch(uNetSeg, ivec2((2 * s) % 2048, (2 * s) / 2048), 0), B = texelFetch(uNetSeg, ivec2((2 * s + 1) % 2048, (2 * s + 1) / 2048), 0);
    vec2 ab = A.zw - A.xy; float t = clamp(dot(p - A.xy, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    float d = length(p - A.xy - ab * t), cls = B.y, hw = B.x;
    bool trail = cls < 1.5;
    hw *= 1.0 + (trail ? 0.35 : 0.08) * wob;                       // a worn path's edge wanders; a road's barely
    float aa = max(px * 0.7, trail ? 0.45 : 0.2);
    float cov = (1.0 - smoothstep(hw - aa, hw + aa, d)) * min(1.0, 2.0 * hw / max(px, 0.01));
    if (trail) { cov *= cls < 0.5 ? 0.62 : 0.8; if (cov > o.y) o.y = cov; }
    // (R6, owner report realmkit 311: "Road segments are visibly tiling, should be continuous" — inside two segments both
    // cover 1, so the first one kept its "how far into the road": its rounded end drew a darker arc inside the next
    // segment every ~20 m. Now the road's middle is the most-inside of the segments here: one continuous band.)
    else { if (cov > o.x) o.x = cov; float wv = clamp(1.0 - d / max(hw, 0.1), 0.0, 1.0) * step(0.001, cov); if (wv > o.w) { o.w = wv; o.z = cls; } }
  }
  return o;
}
vec4 soil(float i, float detail) {
  vec3 m = max(uMean[int(i)], vec3(0.05));
  vec2 dx = gDxW.xz * gMip, dy = gDyW.xz * gMip;
  vec3 t = texNT(i, texAt(0, 0.25).xz, dx * 0.25, dy * 0.25);
#ifndef GROUND_LOW
  if (gNear > 0.0) {
    // a fine grain under your feet (the 1024 px paintings are crisp enough that their contrast is not lifted any more)
    t *= mix(vec3(1.0), texG(i, texAt(1, 0.83).xz + 0.21, dx * 0.83, dy * 0.83) / m, 0.3 * gNear);
  }
#endif
  float h = dot(t, vec3(0.333)) / dot(m, vec3(0.333));
  return vec4(mix(uNorm[int(i)], uNorm[int(i)] * soilRatio(t, m, h), detail), h);
}
// the three projections' shares from the pixel's slope normal: sharpened, the top one only where the face looks up
vec3 triW(vec3 n) {
  vec3 w = pow(abs(n), vec3(6.0));
  w.y *= smoothstep(0.42, 0.75, n.y);
  w += 1e-5;
  return w / dot(w, vec3(1.0));
}
// q = texAt(k, s): the texture position at scale s (camera-relative + its offset); s for the gradients
vec3 triTex(float i, vec3 q, vec3 w, float s, float o) {
  vec3 c = vec3(0.0);
  if (w.x > 0.01) c += texG(i, q.zy + o, gDxW.zy * s, gDyW.zy * s) * w.x;
  if (w.y > 0.01) c += texG(i, q.xz + o, gDxW.xz * s, gDyW.xz * s) * w.y;
  if (w.z > 0.01) c += texG(i, q.xy + o, gDxW.xy * s, gDyW.xy * s) * w.z;
  return c / max(0.01, (w.x > 0.01 ? w.x : 0.0) + (w.y > 0.01 ? w.y : 0.0) + (w.z > 0.01 ? w.z : 0.0));
}
// ---- R5 (owner 2026-12-11: "Mountains are clearly tiled, any way to randomize the texture so it isn't a repeating
// texture?" — big faces showed one cobble picture in level rows, like knitted fabric). Rock is read HEX-TILED: the
// picture laid on a triangle lattice (cells about one picture across), each lattice point turning it to its own angle
// and sliding it by its own offset; a pixel blends its triangle's three points by how close it is AND by each read's
// own brightness (the taller stone wins where cells meet: no smeared cross-fade). So rows run every which way and no
// two neighbours repeat. The lattice is skewed by ½ (not √3) so it stays whole when the texture offset wraps
// (TEX_WRAP repeats: uTexOff); each cell turns about its own lattice point, so a wrap moves it by whole repeats.
// Low (phones): two reads a quarter turn apart in patches (twoWay) instead of three.
float hexHash(vec2 o, float k) { vec2 m = mod(o, 1000.0); return hash12(m * (1.0 + 0.37 * k) + 17.0 * k); }
// a read of the picture turned about lattice point c (in picture units) by its own angle, slid by its own offset
float gTurn = 1.0;   // R6: how far each cell may turn (1 = any angle; the slabs keep their bedding: a small wobble)
vec3 cellRead(float i, vec2 uv, vec2 dx, vec2 dy, vec2 c) {
  float a = (hexHash(c, 1.0) - 0.5) * 6.2832 * gTurn; vec2 cs = vec2(cos(a), sin(a));
  mat2 R = mat2(cs.x, cs.y, -cs.y, cs.x);
  vec2 sh = vec2(hexHash(c, 2.0), hexHash(c, 3.0)) * 9.0;
  return texG(i, R * (uv - c) + c + sh, R * dx, R * dy);
}
// two reads, the second a quarter turn from the first (and slid), blended in patches by a slow noise and by their own
// brightness: rows run across here and up there, never level for long. A quarter turn keeps whole texture repeats
// whole, so nothing jumps when the texture offset wraps (any other fixed angle would; and a turn that changes from
// place to place smears the picture into swirls). Low's rock, and everyone's broad scale.
vec3 twoWay(float i, vec2 uv, vec2 dx, vec2 dy) {
  vec3 a = texG(i, uv + vec2(0.37, 0.11), dx, dy), b = texG(i, vec2(uv.y, -uv.x) + vec2(0.71, 0.53), vec2(dx.y, -dx.x), vec2(dy.y, -dy.x));
  float k = vnoiseP(uv * 0.35, TEX_WRAP_NOISE * 0.35 / 0.9);
  return mix(a, b, smoothstep(0.3, 0.7, k - 0.3 * dot(a - b, vec3(0.333))));
}
vec3 hexTex(float i, vec2 uv, vec2 dx, vec2 dy) {
#ifdef GROUND_LOW
  return twoWay(i, uv, dx, dy);
#else
  vec2 s = vec2(uv.x - 0.5 * uv.y, uv.y), b = floor(s), f = s - b;
  vec2 s0, s1, s2; vec3 bw;
  if (f.x + f.y < 1.0) { s0 = b; s1 = b + vec2(1.0, 0.0); s2 = b + vec2(0.0, 1.0); bw = vec3(1.0 - f.x - f.y, f.x, f.y); }
  else { s0 = b + vec2(1.0); s1 = b + vec2(0.0, 1.0); s2 = b + vec2(1.0, 0.0); bw = vec3(f.x + f.y - 1.0, 1.0 - f.x, 1.0 - f.y); }
  // lattice points back in picture units
  vec2 c0 = vec2(s0.x + 0.5 * s0.y, s0.y), c1 = vec2(s1.x + 0.5 * s1.y, s1.y), c2 = vec2(s2.x + 0.5 * s2.y, s2.y);
  vec3 a = cellRead(i, uv, dx, dy, c0), b1 = cellRead(i, uv, dx, dy, c1), b2 = cellRead(i, uv, dx, dy, c2);
  vec3 L = vec3(0.333);
  vec3 w = pow(bw * (vec3(dot(a, L), dot(b1, L), dot(b2, L)) + 0.55), vec3(7.0)) + 1e-6;
  return (a * w.x + b1 * w.y + b2 * w.z) / (w.x + w.y + w.z);
#endif
}
// the three projections, each hex-tiled (rock)
vec3 triHex(float i, vec3 q, vec3 w, float s) {
  vec3 c = vec3(0.0);
  if (w.x > 0.01) c += hexTex(i, q.zy, gDxW.zy * s, gDyW.zy * s) * w.x;
  if (w.y > 0.01) c += hexTex(i, q.xz, gDxW.xz * s, gDyW.xz * s) * w.y;
  if (w.z > 0.01) c += hexTex(i, q.xy, gDxW.xy * s, gDyW.xy * s) * w.z;
  return c / max(0.01, (w.x > 0.01 ? w.x : 0.0) + (w.y > 0.01 ? w.y : 0.0) + (w.z > 0.01 ? w.z : 0.0));
}
// the broad scale (a picture every 20 m): two ways (twoWay), so its rows never run level across a face either
vec3 triBroad(float i, vec3 q, vec3 w, float s) {
  vec3 c = vec3(0.0);
  if (w.x > 0.01) c += twoWay(i, q.zy + 0.5, gDxW.zy * s, gDyW.zy * s) * w.x;
  if (w.y > 0.01) c += twoWay(i, q.xz + 0.5, gDxW.xz * s, gDyW.xz * s) * w.y;
  if (w.z > 0.01) c += twoWay(i, q.xy + 0.5, gDxW.xy * s, gDyW.xy * s) * w.z;
  return c / max(0.01, (w.x > 0.01 ? w.x : 0.0) + (w.y > 0.01 ? w.y : 0.0) + (w.z > 0.01 ? w.z : 0.0));
}
// a soil layer on steep ground (a bank, not a cliff: cliffs are rock): the same picture seen from the side
vec4 soilSteep(float i, vec3 w, float detail) {
  vec3 m = max(uMean[int(i)], vec3(0.05));
  vec3 t = triTex(i, texAt(0, 0.25), w, 0.25, 0.0);
  float h = dot(t, vec3(0.333)) / dot(m, vec3(0.333));
  return vec4(mix(uNorm[int(i)], uNorm[int(i)] * soilRatio(t, m, h), detail), h);
}
vec3 gRockBump = vec3(0.0); float gBumpNear = 0.0;
// the rock's own relief as a normal: its picture's brightness read at two small offsets along the main projection
// (texture-space differences: no screen derivatives, so no 2 × 2 pixel noise and no seams)
vec4 gRv = vec4(1.0, 0.0, 0.0, 0.0);   // R6: this pixel's rock sets (mid, big, small stones, the other picture's slabs)
void rockBump(float i, vec3 w) {
  // R6: the relief of the set that shows most here (its own scale and picture)
  float s = 0.45, e0 = 1.5 / float(textureSize(uLayers, 0).x); int k = 2;
  if (gRv.y > gRv.x && gRv.y >= gRv.z && gRv.y >= gRv.w) { s = 0.2; k = 5; }
  else if (gRv.z > gRv.x && gRv.z >= gRv.w) { s = 0.95; k = 6; }
  else if (gRv.w > gRv.x) { s = 0.3; k = 7; i = i > 5.5 ? 5.0 : 6.0; }
  vec3 q = texAt(k, s);
  vec2 uv; vec3 A, B; vec2 dx, dy;
  if (w.x >= w.y && w.x >= w.z) { uv = q.zy; A = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); dx = gDxW.zy * s; dy = gDyW.zy * s; }
  else if (w.y >= w.z) { uv = q.xz; A = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); dx = gDxW.xz * s; dy = gDyW.xz * s; }
  else { uv = q.xy; A = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); dx = gDxW.xy * s; dy = gDyW.xy * s; }
  // the step follows the pixel's footprint (a step smaller than a pixel only reads mip noise)
  float e = max(e0, 1.2 * max(length(dx), length(dy)));
  vec3 L = vec3(0.333);
  // R5: the relief of the hex-tiled picture (as drawn), not the plain one
  float h0 = dot(hexTex(i, uv, dx, dy), L), hu = dot(hexTex(i, uv + vec2(e, 0.0), dx, dy), L), hv = dot(hexTex(i, uv + vec2(0.0, e), dx, dy), L);
  // brightness 0..1 ≈ 5 cm of relief; slope = Δh / (e / s metres)
  gRockBump = -(A * (hu - h0) + B * (hv - h0)) * 0.05 * s / e;
}
// ---- R6 (owner 2026-12-11, after R5's hex tiling: "mountains are clearly tiled, any way to randomize the texture so
// it isn't a repeating texture?" — rows were gone, but every stone was the same size: an even scale pattern). Rock is
// now FOUR sets in patches, chosen by slow noise over ~40–150 m that changes along the height too (so a cliff face is
// not one set from top to bottom): the hex-tiled cobbles at their usual size, at 2.2× (big blocks) and at ½ (scree),
// and the OTHER rock picture (granite ↔ sandstone) as slabs at 1.5×, its brightness only, in this rock's colour.
// Steep faces lean to slabs and big blocks, gentle slopes to scree. Sets meet by their own brightness (the taller
// stone wins, as R5's cells do), and a set is read only where it shows (most pixels read one, a seam two).
vec3 rockLum(float j, vec3 t) { vec3 mj = max(uMean[int(j)], vec3(0.05)); return t / dot(mj, vec3(0.333)); }
// the sets' weights here (mid, big, small, slabs) — slow noise that changes along the height too
vec4 rockSets(vec3 p, vec3 w) {
  float steep = 1.0 - w.y;
  float nA = vnoise(p.xz / 61.0 + vec2(p.y / 47.0, 3.1)) * 0.65 + vnoise(vec2(p.x + p.z, p.y * 1.7) / 23.0 + 9.7) * 0.35;
  float nB = vnoise(p.zx / 83.0 + vec2(-p.y / 59.0, 7.7)) * 0.7 + vnoise(vec2(p.x - p.z, p.y * 1.3) / 29.0 - 4.1) * 0.3;
  float nC = vnoise(p.xz / 151.0 + vec2(p.y / 97.0, -1.9)) * 0.7 + vnoise(vec2(p.z - p.x, p.y) / 41.0 + 2.3) * 0.3;
  float big = smoothstep(0.55, 0.63, nA + 0.05 * steep);
  float small = smoothstep(0.58, 0.66, nB - 0.08 * steep) * (1.0 - big);
  float alt = smoothstep(0.6, 0.68, nC + 0.08 * steep);
  return vec4((1.0 - big - small) * (1.0 - alt), big * (1.0 - alt), small * (1.0 - alt), alt);
}
// set k → its texture scale slot, scale and picture (the slabs: the other rock picture)
void rockSetOf(int k, float i, out int slot, out float sc, out float layer) {
  slot = k == 1 ? 5 : k == 2 ? 6 : k == 3 ? 7 : 2;
  sc = k == 1 ? 0.2 : k == 2 ? 0.95 : k == 3 ? 0.3 : 0.45;
  layer = k == 3 ? (i > 5.5 ? 5.0 : 6.0) : i;
}
vec3 rockVar(float i, vec3 p, vec3 w) {
  vec3 m = max(uMean[int(i)], vec3(0.05)); float mL = dot(m, vec3(0.333));
  vec4 r = rockSets(p, w);
  gRv = r;
  // the two sets that show most (a seam between three is rare and thin: the third is dropped)
  int k0 = 0; float w0 = r.x;
  if (r.y > w0) { k0 = 1; w0 = r.y; } if (r.z > w0) { k0 = 2; w0 = r.z; } if (r.w > w0) { k0 = 3; w0 = r.w; }
  int k1 = -1; float w1 = 0.0;
  for (int k = 0; k < 4; k++) { float v = k == 0 ? r.x : k == 1 ? r.y : k == 2 ? r.z : r.w; if (k != k0 && v > w1) { k1 = k; w1 = v; } }
  if (w1 < 0.03) k1 = -1;
  vec3 col[2]; float hh[2]; float ww[2];
  for (int q = 0; q < 2; q++) {
    int k = q == 0 ? k0 : k1;
    col[q] = vec3(0.0); hh[q] = 0.0; ww[q] = 0.0;
    if (k < 0) continue;
    int slot; float sc, layer; rockSetOf(k, i, slot, sc, layer);
    gTurn = k == 3 ? 0.06 : 1.0;
    vec3 t = triHex(layer, texAt(slot, sc), w, sc);
    gTurn = 1.0;
    if (k == 3) { float l = dot(rockLum(layer, t), vec3(0.333)); col[q] = m * mix(1.0, l, 0.85); hh[q] = l; }   // its brightness only, in this rock's colour
    else { col[q] = t; hh[q] = dot(t, vec3(0.333)) / mL; }
    ww[q] = q == 0 ? w0 : w1;
  }
  // where sets meet, the taller stone wins (a narrow band, no smeared cross-fade)
  float a0 = ww[0] * pow(max(hh[0], 0.0) + 0.35, 6.0) + 1e-5, a1 = ww[1] * pow(max(hh[1], 0.0) + 0.35, 6.0);
  return (col[0] * a0 + col[1] * a1) / (a0 + a1);
}
vec4 rockTex(float i, vec3 p, vec3 w, float detail) {
  vec3 cVar = rockVar(i, p, w);
#ifndef GROUND_LOW
  if (gBumpNear > 0.0) rockBump(i, w);
#endif
  // S2c: the rock pictures are cobbles, drawn small (every ~2.2 m: scree and broken rock, not paving), a broad scale
  // breaking the repeats, cracks calmed from above (ledges); R3: projections from the pixel's slope normal
  vec3 m = max(uMean[int(i)], vec3(0.05));
  // R5: hex-tiled (each cell its own turn and offset), the broad scale turned by a slow noise
  vec3 c = cVar;
  // R6: the broad scale (what shows from a few hundred metres) varies too: in the slab patches it is the other
  // picture's slabs, elsewhere the cobbles; its brightness only, and calmer (it drew the even "scales" from afar)
  float altB = smoothstep(0.36, 0.52, vnoise(p.xz / 230.0 + vec2(p.y / 170.0, 5.3)) + 0.1 * (1.0 - w.y));
  vec3 c2 = altB < 0.98 ? triBroad(i, texAt(3, 0.05), w, 0.05) : m;
  if (altB > 0.02) { float j = i > 5.5 ? 5.0 : 6.0; vec3 t2 = triBroad(j, texAt(8, 0.03), w, 0.03); c2 = mix(c2, m * mix(1.0, dot(rockLum(j, t2), vec3(0.333)), 0.8), altB); }
  float h = dot(c, vec3(0.333)) / dot(m, vec3(0.333));
  c = mix(c, m, 0.22 + 0.35 * w.y);
  // strata: faint bands make cliffs read as layered rock — R5: tilted and wavy (never level across a whole mountain)
  // and coloured by height (warmer and cooler beds), with slow patches of lighter / darker stone over ~100 m. The
  // painter's rule: never toward black — the darkest patch keeps 84 % of the colour and leans warm, not grey.
  // (the beds wave by ±11 m over ~140 m and dip up to ~15° in a direction that turns across a range)
  float wav = (vnoise(p.xz / 140.0 + 7.3) - 0.5) * 22.0 + (vnoise(p.xz / 600.0 - 2.9) - 0.5) * 160.0;
  float sy = p.y + wav;
  float band = 1.0 - 0.07 * smoothstep(0.4, 0.8, vnoise(p.xz / 80.0 + vec2(p.y / 60.0, 1.3))) * (0.5 + 0.5 * sin(sy * 0.9 + sin(p.x * 0.013) * 3.0));
  // (beds of uneven thickness — noise along the height, not a sine: no evenly spaced stripes from afar)
  float bed = smoothstep(0.25, 0.75, vnoise(vec2(sy / 38.0, (p.x - p.z) / 1300.0)));
  vec3 strata = mix(vec3(1.035, 0.995, 0.955), vec3(0.965, 0.995, 1.035), bed);
  float patchy = vnoise(p.xz / 95.0 + vec2(p.y / 160.0, 3.7)) * 0.6 + vnoise(p.xz / 31.0 - 2.1) * 0.4;
  vec3 tone = strata * mix(vec3(0.86, 0.84, 0.8), vec3(1.1, 1.09, 1.06), patchy);
  // R6b (lead, from a few hundred metres up the slope still read as one cobble pattern in two brightnesses): a mountain
  // side is not one texture. Big BARE FACES (smooth rock, the picture calmed to a soft shading), CRACKS running down
  // the fall line (thin, broken, darker — never black), SCREE and SOIL lying on the gentler ledges, and the cobble
  // picture itself fading back with distance (at a few hundred metres it is the faces, cracks and ledges that read).
  vec3 nn = normalize(vN);
  float far = smoothstep(60.0, 420.0, length(vRel));
  float faceN = vnoise(p.xz / 97.0 + vec2(p.y / 71.0, 2.9)) * 0.6 + vnoise(vec2(p.x - p.z, p.y) / 37.0 + 6.1) * 0.4;
  float face = smoothstep(0.48, 0.62, faceN) * (1.0 - 0.6 * w.y);
  float calm = clamp(face * 0.85 + far * 0.7, 0.0, 0.92);
  vec3 smoothRock = m * (0.9 + 0.22 * (vnoise(vec2(p.x + p.z, p.y) / 9.0) - 0.5) + 0.12 * (faceN - 0.5));
  c = mix(c, smoothRock, calm);
  // cracks down the fall line: lines along the downhill direction (constant across-slope coordinate), broken up
  vec2 dh = nn.xz; float dl = length(dh);
  if (dl > 0.25) {
    vec2 across = vec2(-dh.y, dh.x) / dl;
    float u = dot(p.xz, across) + 6.0 * (vnoise(vec2(p.y / 23.0, dot(p.xz, across) / 40.0)) - 0.5);
    float cu = u / 5.3, cell = floor(cu), fr = fract(cu) - 0.5 + 0.3 * (hash12(vec2(cell, 7.0)) - 0.5);
    float wdt = 0.035 + 0.05 * far;
    float on = smoothstep(0.35, 0.6, vnoise(vec2(cell * 3.1, p.y / 17.0)));    // broken: a crack runs a while, then stops
    float crack = (1.0 - smoothstep(wdt * 0.5, wdt, abs(fr))) * on * smoothstep(0.25, 0.5, dl) * (0.5 + 0.5 * face);
    c *= 1.0 - (0.3 + 0.12 * far) * crack;
  }
  // scree and soil on the gentler ledges (grit and earth where the slope eases)
  float ledge = smoothstep(0.42, 0.75, nn.y) * smoothstep(0.35, 0.65, vnoise(p.xz / 19.0 + 4.4));
  c = mix(c, mix(m * 1.08, uNorm[2] / max(uNorm[int(i)], vec3(0.05)) * m * 0.95, 0.55), ledge * 0.6);
  return vec4(mix(uNorm[int(i)] * mix(vec3(1.0), tone, 0.6), c * mix(vec3(1.0), c2 / m, (0.28 + 0.1 * altB) * (1.0 - 0.5 * face) * (1.0 - 0.55 * far)) * band * tone * uNorm[int(i)] / m, detail), h);
}
${SUN_SHADOW_FNS}void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  float dist = length(vRel);
  float detail = 1.0 - smoothstep(uDetailFar * 0.4, uDetailFar, dist);
  vec2 p = vWorld.xz;
  vec3 tint = vTint.rgb * 2.5, rtint = vRock.rgb * 2.5;
  // R3: derivatives first, in uniform control flow; the pixel's own face (a heightfield never faces down)
  gDxW = dFdx(vRel); gDyW = dFdy(vRel);         // 12-10: from the camera-relative position (exact near the camera)
  gMip = exp2(uMipBias);
  vec3 gF = cross(gDxW, gDyW); float gl = length(gF);
  gF = gl > 1e-10 ? gF / gl : n; if (gF.y < 0.0) gF = -gF;
  // the slope the rules see: the face, softened toward the smooth normal (12-10: 0.7 → 0.5 of the face — with exact
  // derivatives the face's jump from one triangle to the next drew rock / sand edges along the triangles, in teeth;
  // C1, owner: rock / sand edges still followed the triangles on seed 47's dune ridge → 0.2 of the face: the smooth
  // normal decides, the edge wanders by noise at 25 / 5 / ~1.5 m — a natural line, not the mesh's)
  vec3 nS = normalize(mix(n, gF, 0.2));
  float steepP = 1.0 - nS.y;
  // the weights before the slope rules (js/surface.js wf), then the rules per pixel
  float wf[8]; wf[0] = vW0.x; wf[1] = vW0.y; wf[2] = vW0.z; wf[3] = vW0.w; wf[4] = vW1.x; wf[5] = vW1.y; wf[6] = vW1.z; wf[7] = vW1.w;
  float r0 = vRule.x * 0.5, nzz = vnoise(p / 25.0) - 0.5, nz6 = vnoise(p / 5.0 + 17.0) - 0.5;
  float nz2 = (vnoiseP(texAt(1, 0.83).xz * 0.9 + 5.0, TEX_WRAP_NOISE) - 0.5) * (1.0 - smoothstep(40.0, 120.0, dist));     // (camera-safe coordinates: no swimming)
  // the pixel's own face decides; the vertices' rock share (rule.z) is added only past its middle, so the half-wall
  // triangles at a cliff's foot (one corner up the face) turn rock along a wobbly line instead of grass climbing the
  // wall in teeth, while a ledge above a face gets at most half a triangle of it
  float rockS = max(smoothstep(r0 - 0.03, r0 + 0.19, steepP + 0.12 * nzz + 0.1 * nz6 + 0.06 * nz2), smoothstep(0.45, 0.7, vRule.z + 0.3 * nzz));
  // R6 (lead: snow patches were flat paper-white cut-outs with hard jagged edges): snow slides off over a wider band of
  // slope, its edge wandering on slow noise (not the pixel's own grainy slope alone)
  float snowS = wf[7] * (1.0 - smoothstep(0.2, 0.56, (1.0 - n.y) * 0.6 + steepP * 0.4 + 0.2 * (vnoise(p / 70.0 + 3.7) - 0.5) + 0.08 * (vnoise(p / 13.0 - 1.9) - 0.5)));
  float ws[8]; float base = 0.0;
  for (int i = 0; i < 7; i++) { ws[i] = wf[i] * (1.0 - rockS); base += wf[i]; }
  float rk = rockS * base + (wf[7] - snowS);                 // steep ground's rock; snow that slid off shows rock too
  ws[5] += rk * vRule.y; ws[6] += rk * (1.0 - vRule.y); ws[7] = snowS;
  // soils on a steep bank are seen from the side (a cliff is rock by now); 12-10: blended over a band, not switched per pixel
  float stW = detail > 0.0 ? smoothstep(0.26, 0.34, steepP) : 0.0;
  vec3 tw = triW(nS);
  gNear = (1.0 - smoothstep(18.0, 60.0, dist)) * uNearDetail;
  gBumpNear = uBump > 0.0 ? 1.0 - smoothstep(30.0, 120.0, dist) : 0.0;
  // each layer's colour and height; then the height blend: the taller layer wins within a narrow band (wider far
  // away, where the pictures are averaged anyway — there it is the plain weights)
  vec4 lc[8]; float hb[8]; float hmax = -1.0;
  float hk = 0.55 * detail, band = mix(0.06, 0.5, smoothstep(40.0, 900.0, dist));
  for (int i = 0; i < 8; i++) {
    lc[i] = vec4(0.0); hb[i] = -1.0;
    if (ws[i] > 0.004) {
      if (i < 5) {
        vec4 a = stW < 1.0 ? soil(float(i), detail) : vec4(0.0), b = stW > 0.0 ? soilSteep(float(i), tw, detail) : vec4(0.0);
        lc[i] = mix(a, b, stW);
      }
      else if (i < 7) lc[i] = rockTex(float(i), vWorld, tw, detail);
      else {
        vec3 sa = stW < 1.0 ? texG(7.0, texAt(4, 0.17).xz, gDxW.xz * 0.17, gDyW.xz * 0.17) : vec3(0.0), sb = stW > 0.0 ? triTex(7.0, texAt(4, 0.17), tw, 0.17, 0.0) : vec3(0.0);
        float l = dot(mix(sa, sb, stW), vec3(0.33));
        // R6: snow is a colour, not paper: a cool white with blue-grey hollows and drifts (slow patches), shaded by its picture
        float drift = vnoise(p / 23.0 + 5.1) * 0.6 + vnoise(p / 7.0 - 2.3) * 0.4;
        lc[i] = vec4(mix(vec3(0.85, 0.88, 0.93), vec3(0.68, 0.75, 0.87), clamp((1.0 - l) * 0.9 * detail + 0.35 * (1.0 - drift), 0.0, 1.0)), 0.8 + 0.4 * l);
      }
      hb[i] = ws[i] + hk * (lc[i].a - 1.0) * (i >= 5 && i < 7 ? 1.3 : 1.0);
      hmax = max(hmax, hb[i]);
    }
  }
  vec3 c = vec3(0.0); float bt = 0.0, rockShare = 0.0;
  for (int i = 0; i < 8; i++) {
    // (R6: snow meets what it lies on over a wider band — soft edges, no cut-out)
    float bd = band + 0.3 * smoothstep(0.0, 0.25, ws[7]);    // (every layer: where snow lies, it and what is under it share a wide band)
    if (hb[i] <= hmax - bd) continue;
    float b = hb[i] - hmax + bd; b *= b;
    vec3 t = lc[i].rgb * (i < 5 ? tint : (i < 7 ? rtint : vec3(1.0)));
    c += b * t; bt += b; if (i == 5 || i == 6) rockShare += b;
  }
  c /= max(bt, 1e-5); rockShare /= max(bt, 1e-5);
  // big-scale colour variation (hundreds of metres; a gentle hue and value drift, not a second copy of the picture)
  float mv = vnoise(p / 260.0) - 0.5, mv2 = vnoise(p / 61.0 + 11.3) - 0.5;
  c *= 1.0 + vec3(0.13, 0.1, 0.05) * mv * 2.0 + vec3(0.05) * mv2 * 2.0;
  // S2b: under the ground cover the ground is painted in the plants' own colours and clumps (no ring where they end)
  float gcd = distance(p, uGcFocus);      // the cover's middle (the camera on foot; ahead of it when flying)
  if (uGcInfo.x > 0.5 && gcd < uGcInfo.y * 1.3) {
    vec2 gg = p / uGcGrid.x;
    float inside = step(uGcWin.x, p.x) * step(p.x, uGcWin.z) * step(uGcWin.y, p.y) * step(p.y, uGcWin.w);
    float cov = texture(uGcMask, (gg + 0.5) / uGcGrid.y).r * inside;
    int row = int(texelFetch(uGcMask, ivec2(mod(floor(gg + 0.5), uGcGrid.y)), 0).b * 255.0 + 0.5);
    cov *= (1.0 - smoothstep(uGcInfo.y * 0.45, uGcInfo.y * 1.2, gcd)) * smoothstep(0.62, 0.8, nS.y) * (1.0 - rockShare) * uGcInfo.w;
    if (cov > 0.002) c = gcGroundPaint(c, p, uGcCol[row], cov, uGcInfo.z);
  }
  // forests seen from afar (the trees themselves are drawn nearer in)
  float can = vTint.a * smoothstep(uCanopyFrom * 0.8, uCanopyFrom * 1.25, dist);
  vec3 canopy = vec3(0.13, 0.2, 0.09) * (0.75 + 0.5 * tint.g / max(0.5, tint.r + tint.b) );
  c = mix(c, canopy * (0.8 + 0.4 * fract(sin(dot(floor(p / 9.0), vec2(12.9898, 78.233))) * 43758.5453)), can * 0.85);
  // W3 / S3: roads and trails — packed earth and gravel in the dirt picture's own grain (never black: warm greys and
  // browns), a road a little lighter where wheels wear its middle, a trail darker in its trodden line
  float netCov = 0.0;
  if (uNetInfo.z > 0.5 && dist < uNetInfo.w) {
    float px = max(length(gDxW), length(gDyW));
    vec4 nt = netAt(p, px);
    float fade = 1.0 - smoothstep(uNetInfo.w * 0.7, uNetInfo.w, dist);
    if (nt.x + nt.y > 0.003) {
      vec3 grain = soil(2.0, detail).rgb / uNorm[2];
      float gl = dot(grain, vec3(0.333));
      // (12-10 look: pale gravel vanished on savanna sand; a warm packed-earth brown reads on grass, sand and snow alike)
      vec3 roadCol = nt.z > 3.5 ? vec3(0.56, 0.47, 0.36) : nt.z > 2.5 ? vec3(0.53, 0.44, 0.33) : vec3(0.5, 0.41, 0.3);
      roadCol *= mix(0.8, 1.08, smoothstep(0.15, 0.75, nt.w)) * mix(1.0, 0.75 + 0.5 * gl, detail);
      vec3 trailCol = vec3(0.46, 0.37, 0.27) * mix(1.0, 0.7 + 0.6 * gl, detail);
      c = mix(c, trailCol, nt.y * fade * (1.0 - nt.x));
      c = mix(c, roadCol, nt.x * fade);
      netCov = max(nt.x, nt.y) * fade;
    }
  }
  // R3: the rock's own relief lights it per pixel (near only; Medium / High)
  if (gBumpNear > 0.0) { vec3 bn = n + gRockBump * uBump * gBumpNear * rockShare * (1.0 - can); float bl = length(bn); if (bl > 1e-4) n = bn / bl; }
  // W5: the weather on the ground, from the weather picture (js/clouds3d.js): snow lying on flat ground (it slides off
  // slopes and rock, roads stay darker), wet ground darker and shiny, puddles in the flat spots near the camera
  vec4 wxv = uCovDom.z > 0.0 ? coverAt(p) : vec4(0.0);
  // (R6: lying snow follows the smooth slope with a wandering edge — on the triangles' own faces it lay in hard-edged
  // flat cut-outs)
  float snowLie = smoothstep(0.04, 0.45, wxv.a) * smoothstep(0.5, 0.9, mix(n.y, nS.y, 0.25) + 0.12 * (vnoise(p / 9.0 + 1.3) - 0.5)) * (1.0 - 0.6 * rockShare) * (1.0 - 0.45 * netCov) * (1.0 - can);
  if (snowLie > 0.0) c = mix(c, mix(vec3(0.72, 0.78, 0.88), vec3(0.9, 0.92, 0.95), 0.55 + 0.45 * vnoise(p / 17.0 - 3.3)) * (0.9 + 0.14 * dot(c, vec3(0.333))), snowLie * (0.5 + 0.5 * smoothstep(0.3, 0.9, wxv.a)));
  float wetG = vWet > 0.5 ? 0.0 : wxv.b * (1.0 - snowLie);
  vec3 alb = pow(clamp(c, 0.0, 1.5), vec3(2.2));
  alb *= 1.0 - 0.42 * wetG * (1.0 - 0.3 * rockShare);
  // S2c (the lead's look: "the ground still reads pale and washed out"): a little less light on the ground (it sat high
  // in the tone curve, where colours bleach) and a little more of its own colour — natural, not saturated
  alb = mix(vec3(dot(alb, vec3(0.2126, 0.7152, 0.0722))), alb, 1.14) * 0.86;
  // light: sun (soft wrap), sky from above, bounce from the ground; sky light reduced in valleys and at cliff feet
  float open = mix(vRock.a, 1.0, 0.5 * uSkyFx.z);      // (W5: at night the sky is the only light — half the valley darkening, so faces stay a colour)
  float sun = max(dot(n, uSunDir), 0.0);
  vec3 sky = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5) * open;
  sky += uSkyCol * 0.9 * uSkyFx.z;          // W5: a cool night fill (Planet Kit M6: "the night side was pitch black") — dark, but a colour
  float shade = sun > 0.0 ? sunShadow(vWorld, n) : 1.0;
  // the sun as it reaches this spot: unclouded, then through the clouds' own shadow moving over the land (W5)
  // (Low / phones: from the weather picture already read here — no moving patches, no extra reads)
  vec3 sunC = uSunClear * (uCloudP.w > 0.5 ? cloudShade(vWorld) : (1.0 - 0.6 * smoothstep(0.35, 0.95, wxv.r)) * (1.0 - 0.75 * smoothstep(0.05, 0.5, wxv.g)));
  vec3 col = alb * (sunC * sun * shade + sky);
  // W5: wet ground shines: the sky in it at a grazing look, the sun's glint; puddles fill the flat low spots near you
  // (Tree Kit's puddle field), the sky in them, rain rings while it rains
  if (wetG > 0.02) {
    vec3 vv = normalize(-vRel);
    vec3 rw = reflect(-vv, n);
    float fw = 0.04 + 0.96 * pow(1.0 - max(dot(n, vv), 0.0), 5.0);
    col += skyAt(normalize(vec3(rw.x, abs(rw.y), rw.z))) * fw * wetG * 0.3;
    col += sunC * pow(max(dot(n, normalize(uSunDir + vv)), 0.0), 90.0) * wetG * 0.5 * shade;
    if (dist < 160.0) {
      float flatW = smoothstep(0.86, 0.97, nS.y) * (1.0 - rockShare);
      float pm = tkPuddleMask(p, wetG, flatW, 0.0) * (1.0 - smoothstep(90.0, 160.0, dist));
      if (pm > 0.01) {
        vec3 pn = vec3(0.0, 1.0, 0.0);
        if (uWxNear.x > 0.02 && uWxNear.w > 0.5) { vec3 rr = rkRing(p * 2.5, uWxNear.z, uWxNear.x) + rkRing(p * 2.5 + 0.5, uWxNear.z + 0.37, uWxNear.x); pn = normalize(vec3(-rr.x * 0.5, 1.0, -rr.y * 0.5)); }
        vec3 pr = reflect(-vv, pn);
        float fp = 0.02 + 0.98 * pow(1.0 - max(dot(pn, vv), 0.0), 5.0);
        vec3 pc = mix(alb * 0.3 * (uSkyCol + sunC * 0.25), skyAt(normalize(vec3(pr.x, abs(pr.y), pr.z))), 0.35 + 0.6 * fp);
        col = mix(col, pc, pm);
      }
    }
  }
  // W2: the bed under still water: wet and darker, a little blue-green (the water pass draws the surface over it)
  if (vWet > 0.5 && vDepth > 0.0) col *= mix(vec3(0.78, 0.84, 0.86), vec3(0.45, 0.55, 0.6), clamp(vDepth / 3.0, 0.0, 1.0));
  // far rivers too thin for their ribbons at this distance: painted from the river picture, lit like the water (the
  // real sky in it: W2) — the ribbons (js/water3d.js) draw them nearer
  float river = 0.0;
  if (dist > uWaterNearF * 0.8) { vec2 ruv = p / uRealmSize; if (ruv.x > 0.0 && ruv.y > 0.0 && ruv.x < 1.0 && ruv.y < 1.0) river = texture2D(uRiverMask, ruv).r * smoothstep(uWaterNearF * 0.8, uWaterNearF, dist); }
  if (river > 0.35) {
    vec3 v = normalize(-vRel);
    float fres = 0.02 + 0.98 * pow(1.0 - max(v.y, 0.0), 5.0);
    vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0));
    vec3 w = vec3(0.07, 0.2, 0.22) * (uSkyCol * 0.9 + uSunCol * (0.25 + 0.55 * max(uSunDir.y, 0.0)));
    col = mix(col, mix(w, skyAt(r), max(fres, 0.25)), smoothstep(0.35, 0.6, river));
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
  const N = LAYERS.length, SIZE = SIZE_OF[quality] || 1024;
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
    uTexOff: { value: TEX_SCALES.map(() => new THREE.Vector3()) },
    uLayers: { value: tex }, uNorm: { value: norm }, uMean: { value: mean }, uNearDetail: { value: 1 }, uBump: { value: quality === 'low' ? 0 : 1 }, uMipBias: { value: quality === 'low' ? -0.3 : -0.5 },
    uCamPos: { value: new THREE.Vector3() }, uMorphR: { value: Array.from({ length: 16 }, () => new THREE.Vector2(1e9, 2e9)) },
    uNetIdx: { value: null }, uNetList: { value: null }, uNetSeg: { value: null }, uNetInfo: { value: new THREE.Vector4(32, 1, 0, 6000) },
    uZenith: { value: new THREE.Color(0.17, 0.36, 0.72) }, uHorizon: { value: new THREE.Color(0.62, 0.74, 0.88) }, uWaterNearF: { value: 1800 }, uRiverMask: { value: null }, uRealmSize: { value: 1 }, uDetailFar: { value: quality === 'low' ? 900 : 1600 }, uCanopyFrom: { value: 1400 }, uTime: { value: 0 }, uDebug: { value: 0 },
    uShadowNear: { value: null }, uShadowFar: { value: null }, uShadowMatN: { value: new THREE.Matrix4() }, uShadowMatF: { value: new THREE.Matrix4() }, uShadowInfo: { value: new THREE.Vector4(0, 1, 1, 0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.8, 2.5) },
    uSkyCol: { value: new THREE.Color(0.5, 0.6, 0.75) }, uGroundCol: { value: new THREE.Color(0.25, 0.22, 0.18) },
    uHazeCol: { value: new THREE.Color(0.55, 0.65, 0.8) }, uHazeSun: { value: new THREE.Color(0.5, 0.4, 0.25) },
    uHazeDensity: { value: 0.00009 }, uHazeFall: { value: 1 / 1400 },
    // W5 (js/sky.js, js/clouds3d.js, js/weather3d.js): the sky's extra numbers, the weather picture, the weather here
    uSunClear: { value: new THREE.Color(3, 2.8, 2.5).multiplyScalar(0.55) }, uSkyFx: { value: new THREE.Vector4() }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonCol: { value: new THREE.Color(0, 0, 0) },
    uFog: { value: new THREE.Vector4(0, 0.01, 0, 0) }, uWxNear: { value: new THREE.Vector4() },
    uCN: { value: null }, uCovA: { value: null }, uCovB: { value: null }, uCovDom: { value: new THREE.Vector4(0, 0, 0, 1) }, uCloudP: { value: new THREE.Vector4(0, 0, 2000, 0) },
    uGcMask: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uGcGrid: { value: new THREE.Vector2(2, 1) }, uGcWin: { value: new THREE.Vector4(0, 0, -1, -1) },
    uGcInfo: { value: new THREE.Vector4(0, 100, 20, 1) }, uGcCol: { value: Array.from({ length: 16 }, () => new THREE.Color(0.4, 0.55, 0.25)) }, uGcFocus: { value: new THREE.Vector2(0, 0) },
  };
  uniforms.uGcMask.value.needsUpdate = true;
  const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS.replace('/*GC_GLSL*/', coverGlsl || GC_STUB), uniforms,
    defines: { TEX_WRAP_NOISE: (TEX_WRAP * 0.9).toFixed(1), ...(quality === 'low' ? { GROUND_LOW: 1 } : {}) } });          // R3: Low = one read per layer scale, no bump, no fine grain
  // the ground as the sun's shadow maps see it: the same LOD slide as the drawn ground (js/shadows.js)
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMaterial.onBeforeCompile = sh => {
    sh.uniforms.uCamPos = uniforms.uCamPos; sh.uniforms.uMorphR = uniforms.uMorphR;
    sh.vertexShader = 'attribute vec2 aMorph; attribute vec2 aWater; uniform vec3 uCamPos; uniform vec2 uMorphR[16];\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (aWater.x < -10000.5) transformed.y += -aWater.x - 10000.0;     // a skirt casts nothing: back up to its edge (on a steep slope it poked out)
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
    /** W3 / S3: the roads and trails for the per-pixel paint (js/network.js segments): textures built once at load. */
    setNetwork(realm, far = quality === 'low' ? 2500 : 6000) {
      const q = realm.netQuery; if (!q) return;
      const seg = q.segments(), ns = seg.length / 6, S = realm.size, QC = 32, qn = Math.ceil(S / QC) + 1;
      if (!ns) return;
      const SW = 2048, SH = Math.ceil(ns * 2 / SW), sd = new Float32Array(SW * SH * 4);
      for (let s = 0; s < ns; s++) { sd.set([seg[s * 6], seg[s * 6 + 1], seg[s * 6 + 2], seg[s * 6 + 3]], s * 8); sd.set([seg[s * 6 + 4], seg[s * 6 + 5], 0, 0], s * 8 + 4); }
      // cells: every segment whose half-width + 1.5 m touches the cell (wider roads first, so a junction keeps them)
      const lists = new Map();
      const order = [...Array(ns).keys()].sort((a, b) => seg[b * 6 + 5] - seg[a * 6 + 5]);
      for (const s of order) {
        const o = s * 6, r = seg[o + 4] + 1.5;
        const i0 = Math.max(0, Math.floor((Math.min(seg[o], seg[o + 2]) - r) / QC)), i1 = Math.min(qn - 1, Math.floor((Math.max(seg[o], seg[o + 2]) + r) / QC));
        const j0 = Math.max(0, Math.floor((Math.min(seg[o + 1], seg[o + 3]) - r) / QC)), j1 = Math.min(qn - 1, Math.floor((Math.max(seg[o + 1], seg[o + 3]) + r) / QC));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          // (only cells the segment's band really reaches: distance from the cell's middle to the line)
          const cx = (i + 0.5) * QC, cz = (j + 0.5) * QC, dx = seg[o + 2] - seg[o], dz = seg[o + 3] - seg[o + 1], ll = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((cx - seg[o]) * dx + (cz - seg[o + 1]) * dz) / ll));
          if (Math.hypot(seg[o] + dx * t - cx, seg[o + 1] + dz * t - cz) > r + QC * 0.71) continue;
          const k = j * qn + i; let l = lists.get(k); if (!l) lists.set(k, l = []); if (l.length < 10) l.push(s);
        }
      }
      const idx = new Float32Array(qn * qn * 2); let total = 0; for (const l of lists.values()) total += l.length;
      const LH = Math.max(1, Math.ceil(total / 1024)), ld = new Float32Array(1024 * LH); let off = 0;
      for (const [k, l] of lists) { idx[k * 2] = off; idx[k * 2 + 1] = l.length; for (const s of l) ld[off++] = s; }
      const mk = (data, w, h, fmt) => { const t = new THREE.DataTexture(data, w, h, fmt, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
      uniforms.uNetSeg.value = mk(sd, SW, SH, THREE.RGBAFormat);
      uniforms.uNetIdx.value = mk(idx, qn, qn, THREE.RGFormat);
      uniforms.uNetList.value = mk(ld, 1024, LH, THREE.RedFormat);
      uniforms.uNetInfo.value.set(QC, qn, 1, far);
      return { segments: ns, cells: lists.size, list: total };
    },
    /** W5: share the clouds' noise and weather picture (js/clouds3d.js uniforms): cloud shadows, wet ground, lying snow. */
    setClouds(CU) { for (const k of ['uCN', 'uCovA', 'uCovB', 'uCovDom', 'uCloudP']) uniforms[k] = CU[k]; },
    setMorph(fn) { for (let l = 0; l < 16; l++) { const [a, b] = fn(l); uniforms.uMorphR.value[l].set(a, b); } },
    update(camera, env) {
      // the camera as the shader holds it (32-bit), and per texture scale its offset worked out here in double precision:
      // (camera × scale) wrapped by whole repeats, so vRel × scale + offset = the world position × scale − whole repeats
      const P = camera.position, cx = Math.fround(P.x), cy = Math.fround(P.y), cz = Math.fround(P.z);
      uniforms.uCamPos.value.set(cx, cy, cz);
      const wrap = v => ((v % TEX_WRAP) + TEX_WRAP) % TEX_WRAP;
      TEX_SCALES.forEach((s, k) => uniforms.uTexOff.value[k].set(wrap(cx * s), wrap(cy * s), wrap(cz * s)));
      if (env) for (const k of ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun', 'uZenith', 'uHorizon', 'uSunClear', 'uSkyFx', 'uMoonDir', 'uMoonCol', 'uFog']) if (env[k]) uniforms[k].value.copy(env[k]);
      if (env) { uniforms.uHazeDensity.value = env.uHazeDensity; uniforms.uHazeFall.value = env.uHazeFall; }
    },
  };
}
