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
  sandstone: '../textures/rock_sandstone.webp',       // R7: Realm Kit's own rock pictures from noise (tools/rock-textures.py; no cobbles)
  rock: '../textures/rock_granite.webp',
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
// the weather's cloud over a column (2026-12-12: the cloud volume in js/clouds3d.js is built on it, so the shadows on the
// land come from the same cloud): x how much of the column is cloud — the noise thresholded by the cover (cover 0.15: a
// few fair-weather heaps; 0.5 half the sky; 1 a closed overcast with its own lumps); y how deep inside a heap (0 its edge
// … 1 its middle: the tops tower there, so every heap is a dome)
vec2 cloudColumn(vec2 xz, float cov, float detail) {
  vec2 q = xz + uCloudP.xy;
  float n = texture2D(uCN, q / 17000.0).r * 0.58 + texture2D(uCN, q / 5300.0 + 0.37).g * 0.3;
  if (detail > 0.0) n += (texture2D(uCN, q / 1600.0 + 0.71).b - 0.5) * 0.26 * detail;
  float c = clamp(cov, 0.0, 1.0), th = mix(0.9, 0.08, c);
  return vec2(smoothstep(th, th + 0.07 + 0.13 * c, n), clamp((n - th) / (0.3 + 0.2 * (1.0 - c)), 0.0, 1.0));
}
float cloudDensity(vec2 xz, float cov, float detail) { return cloudColumn(xz, cov, detail).x; }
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
uniform sampler2DArray uLayers; uniform vec3 uNorm[8]; uniform vec3 uMean[8]; uniform sampler2D uRiverMask; uniform float uRealmSize; uniform float uWaterNearF; uniform float uDetailFar; uniform float uCanopyFrom; uniform float uTime; uniform float uDebug; uniform vec4 uShoreWet;
// W3 / S3: roads and trails painted per pixel from their segments (js/network.js): a cell grid → (first, count) into a
// list of segment numbers; each segment two texels (ax, az, bx, bz) (half-width, class, 0, 0); info = (cell m, cells a
// side, on, how far painted)
uniform highp sampler2D uNetIdx; uniform highp sampler2D uNetList; uniform highp sampler2D uNetSeg; uniform vec4 uNetInfo;
// H5: the player's road edits painted per pixel (js/groundedits.js records with meta.surface): the same cell index over
// the edits' own box — info = (cell m, cells across, on, how far painted), org = (x0, z0, cells down, 0); each segment
// two texels (ax, az, bx, bz) (half-width, surface 1 dirt · 2 gravel · 3 paved, metres along the road at a, 0)
uniform highp sampler2D uEdIdx; uniform highp sampler2D uEdList; uniform highp sampler2D uEdSeg; uniform vec4 uEdInfo; uniform vec4 uEdOrg;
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
uniform vec4 uHand; uniform vec3 uHandCol;
// (2026-12-28, Far Wilds C2) ground zones (look.setZones): up to 4 rings / discs of land recoloured (a corruption front, a
// land of black ash) with glowing cracks; A = (x, z, inner r, outer r), B = (colour, share), C = (glow colour, glow),
// D = (edge width, edge wander, crack size m, 0)
uniform vec4 uZA[4]; uniform vec4 uZB[4]; uniform vec4 uZC[4]; uniform vec4 uZD[4]; uniform float uZN;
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
// H5: how much of this pixel is a player's road (x), its surface (y), how far into it (z: 0 at the edge … 1 on the
// middle line) and metres along it (w). The edge is the core's own line, antialiased by the pixel's footprint: clean,
// not the ground's 2 m vertex steps. The most-inside segment wins (a junction, a later road over an earlier one).
vec4 edAt(vec2 p, float px) {
  vec4 o = vec4(0.0);
  if (uEdInfo.z < 0.5) return o;
  ivec2 c = ivec2(floor((p - uEdOrg.xy) / uEdInfo.x));
  if (c.x < 0 || c.y < 0 || c.x >= int(uEdInfo.y) || c.y >= int(uEdOrg.z)) return o;
  vec2 oc = texelFetch(uEdIdx, c, 0).rg;
  int off = int(oc.x + 0.5), cnt = int(oc.y + 0.5);
  float best = -1.0;
  for (int i = 0; i < 16; i++) {
    if (i >= cnt) break;
    int li = off + i;
    int s = int(texelFetch(uEdList, ivec2(li % 1024, li / 1024), 0).r + 0.5);
    vec4 A = texelFetch(uEdSeg, ivec2((2 * s) % 2048, (2 * s) / 2048), 0), B = texelFetch(uEdSeg, ivec2((2 * s + 1) % 2048, (2 * s + 1) / 2048), 0);
    vec2 ab = A.zw - A.xy; float ll = max(dot(ab, ab), 1e-4), t = clamp(dot(p - A.xy, ab) / ll, 0.0, 1.0);
    float d = length(p - A.xy - ab * t), hw = B.x;
    float aa = max(px * 0.6, 0.04);
    float cov = (1.0 - smoothstep(hw - aa, hw + aa, d)) * min(1.0, 2.0 * hw / max(px, 0.01));
    if (cov <= 0.0) continue;
    o.x = max(o.x, cov);
    float wv = clamp(1.0 - d / max(hw, 0.1), 0.0, 1.0);
    if (wv > best) { best = wv; o.y = B.y; o.z = wv; o.w = B.z + t * sqrt(ll); }
  }
  return o;
}
// H5: a player road's look — dirt (packed earth, two wheel ruts), gravel (grey-beige stones), paved (asphalt grey with
// pale edge lines and a dashed middle line). Warm greys and browns, never black. ed = edAt(), grain = the dirt
// picture's brightness here, detail = near detail (0 far), px = the pixel's footprint (fine lines fade with distance).
vec3 edPaint(vec4 ed, vec2 p, float grain, float detail, float px) {
  float x = 1.0 - ed.z;                              // 0 on the middle line … 1 at the edge
  if (ed.y < 1.5) {
    vec3 c = vec3(0.52, 0.41, 0.3) * mix(1.0, 0.78 + 0.44 * grain, detail);
    float rut = exp(-pow((x - 0.5) / 0.09, 2.0)) * min(1.0, 0.6 / max(px, 0.05));
    c *= 1.0 - 0.16 * rut * detail;
    c *= mix(0.92, 1.04, smoothstep(0.95, 0.75, x));     // the shoulders a little darker
    return c;
  }
  if (ed.y < 2.5) {
    float s1 = vnoise(p * 2.9 + 5.1), s2 = vnoise(p * 8.3 - 2.2), s3 = vnoise(p * 0.7 + 1.9);
    float near = detail * (1.0 - smoothstep(0.3, 1.4, px));
    float peb = mix(1.0, 0.7 + 0.3 * s1 + 0.24 * smoothstep(0.55, 0.8, s2) - 0.18 * smoothstep(0.6, 0.85, 1.0 - s2), near);
    // crushed stone: a warm grey-buff with darker and lighter stones, a little dust in patches
    vec3 c = mix(vec3(0.5, 0.47, 0.41), vec3(0.56, 0.5, 0.41), s3) * peb * mix(1.0, 0.88 + 0.22 * grain, detail);
    c *= mix(0.9, 1.05, smoothstep(1.0, 0.6, x));
    return c;
  }
  vec3 c = vec3(0.3, 0.31, 0.33) * mix(1.0, 0.9 + 0.14 * vnoise(p * 3.3 + 1.7) + 0.06 * grain, detail);
  float lineFade = min(1.0, 0.15 / max(px, 0.02));
  // edge lines 0.35-0.5 m in from each side (x measured as a share: the shader has the share, so the line is drawn by
  // where it falls between 0.88 and 0.93 of the half-width) and the dashed middle line: 3 m dashes, 3 m gaps
  float edge = smoothstep(0.86, 0.875, x) * (1.0 - smoothstep(0.925, 0.94, x));
  float mid = (1.0 - smoothstep(0.02, 0.035, x)) * step(fract(ed.w / 6.0), 0.5);
  c = mix(c, vec3(0.82, 0.8, 0.74), edge * lineFade);
  c = mix(c, vec3(0.86, 0.75, 0.42), mid * lineFade);
  return c;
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
// ---- R7 (owner 2026-12-11, the third time: "mountains are clearly tiled, any way to randomize the texture so it
// isn't a repeating texture?"). R5 hex-tiled the rock picture and R6 mixed four sets of it, but the picture is cobbles
// of one stone size, so from every height a slope still read as one even scale pattern (and its dark gaps as near-
// black speckles from mid distance). Rock no longer comes from a picture: it is drawn here from noise, and every
// piece of it is hashed from where it is, so nothing can repeat:
//   • SLABS: a cell pattern laid on the face — steep rock seen from the side (across the face × up the tilted, wavy
//     strata), gentle rock from above — stretched along the beds (sandstone long thin beds, granite squarer blocks)
//     and warped so no joint runs straight for long. Each slab its own tone, a little warmer or cooler, its own
//     facet tilt (lit per pixel out to ~600 m) and a soft swell from its middle;
//   • JOINTS between the slabs, CRACKS down the fall line, finer FRACTURES inside a slab (near only): thin, darker and
//     cool (never black), as wide as they really are and fading out as a pixel outgrows them (no speckle, no shimmer);
//   • STAINS running down the faces, LEDGES (where the rock eases) holding scree, grit and soil;
//   • colour at many scales: ~700 m mineral drift, the strata beds, ~100 m and ~30 m patches, the slabs, the
//     fractures, and a fine grain under your feet (two noise octaves on camera-safe coordinates);
//   • each projection is PICKED, not blended (a noisy seam where it switches reads as one more joint; a narrow band
//     reads both), so most pixels build the cell pattern once.
// Low (phones): slabs, joints, cracks, stains and ledges; no fractures, no grain, no bump.
vec3 gRockBump = vec3(0.0); float gBumpNear = 0.0;
// a thin line at distance e (m) from its middle, half width hw (m), drawn in a pixel px (m) wide: full where it is
// wider than the pixel, fading as the pixel outgrows it (its share of the pixel), never a speckle
float rockLine(float e, float hw, float px) {
  return (1.0 - smoothstep(0.0, hw + px * 0.75, e)) * clamp(1.6 * hw / max(px, 1e-4), 0.0, 1.0);
}
// a set of parallel lines across coord, about sp apart (each its own offset, so the spacing is uneven):
// (distance to the nearest line (m), the same signed (+ = the side coord grows toward), the line's number)
vec3 rockLines(float coord, float sp, float seed) {
  float cu = coord / sp, cell = floor(cu), mid = 0.5 + 0.6 * (hash12(vec2(cell, seed)) - 0.5);
  float sd = (fract(cu) - mid) * sp;
  return vec3(abs(sd), sd, cell);
}
// one projection: uv (m) = (across the face, up the beds); cs = the joints' spacing (across, up) in m; near = 0..1
// → .rgb the rock's colour as a multiple of its own, .a its height (for the layers' height blend); tilt = its relief.
// Real rock breaks along BEDS and across them along JOINTS (nearly parallel cracks): here the beds follow the tilted,
// wavy strata (a lit lip above each, a shadow under it: small ledges), the joints run down the fall line, and both are
// broken along their length (most stretches closed), so they never draw a grid. Tone is smooth noise at three scales
// (never one value per block: that drew masonry).
vec4 rockFace(vec2 uv, vec2 cs, float px, float near, float sand, out vec2 tilt) {
  vec2 wp = uv + (vec2(vnoise(uv / 29.0 + 1.7), vnoise(uv / 19.0 - 5.3)) - 0.5) * (sand > 0.5 ? vec2(6.0, 2.0) : vec2(8.0, 4.0));
  float cmin = min(cs.x, cs.y);
  float o1 = vnoise(wp / (cs * 2.6) + 0.3), o2 = vnoise(wp / cs - 4.1), o3 = vnoise(wp / (cs * 0.3) + 8.7);
  float v2 = 1.0 - smoothstep(0.1, 0.4, px / cmin), v3 = 1.0 - smoothstep(0.1, 0.4, px / (0.3 * cmin));
  float f = (o1 - 0.5) * 0.5 + (o2 - 0.5) * 0.3 * v2 + (o3 - 0.5) * 0.18 * v3;
  vec3 mul = vec3(1.0 + f * 0.32);
  tilt = vec2(o2 - 0.5, o1 - 0.5) * vec2(0.4 * v2, 0.3) + vec2(0.0, o3 - 0.5) * 0.2 * v3;
  float h = 1.0 + f * 0.6;
  vec3 bl = rockLines(wp.y, cs.y, 7.0);                        // beds
  vec3 jl = rockLines(wp.x + hash12(vec2(floor(wp.y / cs.y + 0.5), 2.0)) * cs.x * 3.0, cs.x, 3.0);   // joints, offset from bed to bed
  float bedOn = smoothstep(0.4, 0.62, vnoise(vec2(wp.x / (cs.x * 2.4), bl.z * 3.7 + 0.5)));
  float jOn = smoothstep(0.46, 0.66, vnoise(vec2(jl.z * 2.9 + 0.5, wp.y / (cs.y * 1.3))));
  // a bed's ledge: lit just above the crack, shaded just under it (fading with the pixel's size like the crack)
  float lv = 1.0 - smoothstep(0.15, 0.6, px / 0.8);
  mul *= 1.0 + bedOn * lv * (0.07 * (1.0 - smoothstep(0.0, 0.7, bl.y)) * step(0.0, bl.y) - 0.09 * (1.0 - smoothstep(0.0, 0.5, -bl.y)) * step(bl.y, 0.0));
  // (faint, and only near: long dark lines drawn from afar read as pen strokes, not rock)
  float line = max(rockLine(bl.x, sand > 0.5 ? 0.11 : 0.09, px) * bedOn * 0.6, rockLine(jl.x, 0.07, px) * jOn * (sand > 0.5 ? 0.25 : 0.45)) * (1.0 - smoothstep(0.04, 0.22, px));
  mul *= mix(vec3(1.0), vec3(0.76, 0.78, 0.83), line);          // the dark of a crack is a cool shadow, not black
  h -= 0.4 * line;
  // stains down the face (water and lichen), long and narrow
  float st = smoothstep(0.6, 0.9, vnoise(vec2(uv.x / 2.3, uv.y / 34.0) + 11.1)) * (1.0 - smoothstep(1.0, 4.0, px));
  mul *= mix(vec3(1.0), vec3(0.88, 0.89, 0.91), st);
  return vec4(mul, h);
}
// a soil layer on steep ground (a bank, not a cliff: cliffs are rock): the same picture seen from the side
vec4 soilSteep(float i, vec3 w, float detail) {
  vec3 m = max(uMean[int(i)], vec3(0.05));
  vec3 t = triTex(i, texAt(0, 0.25), w, 0.25, 0.0);
  float h = dot(t, vec3(0.333)) / dot(m, vec3(0.333));
  return vec4(mix(uNorm[int(i)], uNorm[int(i)] * soilRatio(t, m, h), detail), h);
}
vec4 rockTex(float i, vec3 p, vec3 w, float detail) {
  float sand = i < 5.5 ? 1.0 : 0.0;
  vec3 nn = normalize(vN);
  float px = max(length(gDxW), length(gDyW)) * 1.15;          // the pixel's footprint (m)
  // strata: faint beds make cliffs read as layered rock — tilted and wavy (never level across a whole mountain),
  // coloured warmer and cooler, of uneven thickness; slow lighter / darker patches over ~100 m and ~30 m. The
  // painter's rule: never toward black (the darkest patch keeps 84 % of the colour and leans warm, not grey).
  float wav = (vnoise(p.xz / 140.0 + 7.3) - 0.5) * 22.0 + (vnoise(p.xz / 600.0 - 2.9) - 0.5) * 160.0;
  float sy = p.y + wav;
  float band = 1.0 - 0.045 * smoothstep(0.4, 0.8, vnoise(p.xz / 80.0 + vec2(p.y / 60.0, 1.3))) * (0.5 + 0.5 * sin(sy * 0.9 + sin(p.x * 0.013) * 3.0));
  float bed = smoothstep(0.25, 0.75, vnoise(vec2(sy / 38.0, (p.x - p.z) / 1300.0)));
  vec3 strata = mix(vec3(1.035, 0.995, 0.955), vec3(0.965, 0.995, 1.035), bed);
  float patchy = vnoise(p.xz / 95.0 + vec2(p.y / 160.0, 3.7)) * 0.6 + vnoise(p.xz / 31.0 - 2.1) * 0.4;
  vec3 tone = strata * mix(vec3(0.86, 0.84, 0.8), vec3(1.1, 1.09, 1.06), patchy);
  tone *= mix(vec3(1.05, 1.0, 0.93), vec3(0.95, 0.99, 1.05), vnoise(p.xz / 700.0 + 2.2));    // mineral drift
  // which view: from above where the rock eases, else the side it faces most — picked on a noisy line
  float sw = abs(nn.x) - abs(nn.z) + 0.35 * (vnoise(p.xz / 41.0 + vec2(p.y / 33.0, 0.7)) - 0.5);
  float bx = smoothstep(-0.07, 0.07, sw);
  float wt = smoothstep(0.62, 0.78, nn.y + 0.18 * (vnoise(p.xz / 27.0 - 3.3) - 0.5));
  float wx = (1.0 - wt) * bx, wz = (1.0 - wt) * (1.0 - bx);
  vec2 cs = sand > 0.5 ? vec2(15.0, 4.2) : vec2(9.0, 6.5);
#ifdef GROUND_LOW
  float near = 0.0;
#else
  float near = (1.0 - smoothstep(80.0, 220.0, length(vRel))) * detail;
#endif
  vec4 r = vec4(0.0); vec3 bump = vec3(0.0); vec2 tl;
  if (wx > 0.002) { r += wx * rockFace(vec2(p.z, sy), cs, px, near, sand, tl); bump += wx * vec3(tl.x, tl.y, 0.0).zyx; }
  if (wz > 0.002) { r += wz * rockFace(vec2(p.x, sy), cs, px, near, sand, tl); bump += wz * vec3(tl.x, tl.y, 0.0); }
  if (wt > 0.002) { r += wt * rockFace(p.xz, vec2(cs.x * 0.8), px, near, sand, tl); bump += wt * vec3(tl.x, 0.0, tl.y); }
  gRockBump = bump * 0.9;
  vec3 mul = r.rgb;
  float h = r.a;
  // the fine detail: Realm Kit's own rock pictures (tools/rock-textures.py — grain, flakes, hairline fractures,
  // sandstone laminae; no cobbles) in the view picked above, at ~3.3 m with no tiling (two reads at offsets chosen by
  // a slow noise: texNT) and near the camera again at ~1 m; their brightness only
  {
    vec3 q = texAt(7, 0.3); vec2 g, dx, dy;
    if (px < 0.35) {
      if (wt > 0.5) { g = q.xz; dx = gDxW.xz; dy = gDyW.xz; } else if (bx > 0.5) { g = q.zy; dx = gDxW.zy; dy = gDyW.zy; } else { g = q.xy; dx = gDxW.xy; dy = gDyW.xy; }
      float mL = dot(max(uMean[int(i)], vec3(0.05)), vec3(0.333));
      float pic = dot(texNT(i, g, dx * 0.3 * gMip, dy * 0.3 * gMip), vec3(0.333)) / mL;
#ifndef GROUND_LOW
      if (near > 0.0) {
        vec3 q2 = texAt(6, 0.95); vec2 g2 = wt > 0.5 ? q2.xz : bx > 0.5 ? q2.zy : q2.xy;
        pic *= mix(1.0, dot(texG(i, g2 + 0.37, dx * 0.95 * gMip, dy * 0.95 * gMip), vec3(0.333)) / mL, 0.45 * near);
      }
#endif
      // (gone by the time one picture is ~10 pixels across: from afar even a noise picture repeats into a weave)
      float pk = 0.6 * (1.0 - smoothstep(0.12, 0.35, px));
      mul *= mix(1.0, pic, pk);
      h += (pic - 1.0) * pk * 0.8;
    }
  }
  // scree, grit and soil lying where the rock eases (ledges) and in its hollows
  float ledge = smoothstep(0.42, 0.72, nn.y + 0.22 * (vnoise(p.xz / 13.0 + 4.4) - 0.5)) * smoothstep(0.3, 0.6, vnoise(p.xz / 19.0 - 1.4));
  float grit = 0.5 + 0.5 * vnoise(p.xz / 1.7 + 0.3) * (1.0 - smoothstep(0.4, 1.5, px));
  vec3 scree = mix(vec3(1.07), uNorm[2] / max(uNorm[int(i)], vec3(0.05)) * 0.95, 0.35 + 0.4 * grit) * (0.92 + 0.12 * grit);
  mul = mix(mul, scree, ledge * 0.65);
  h = mix(h, 0.9 + 0.2 * grit, ledge * 0.65);
  vec3 col = uNorm[int(i)] * mul * band * tone;
  return vec4(mix(uNorm[int(i)] * mix(vec3(1.0), tone, 0.6), col, detail), mix(1.0, h, detail));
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
  float gWdx = dFdx(vDepth), gWdy = dFdy(vDepth);  // R7: the still water's own surface slope (with gDxW / gDyW)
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
  gBumpNear = uBump > 0.0 ? 1.0 - smoothstep(150.0, 600.0, dist) : 0.0;   // R7: the rock's facets out to ~600 m (no picture reads: cheap)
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
        lc[i] = vec4(mix(vec3(0.8, 0.84, 0.9), vec3(0.62, 0.69, 0.81), clamp((1.0 - l) * 0.9 * detail + 0.35 * (1.0 - drift), 0.0, 1.0)), 0.8 + 0.4 * l);
      }
      // (R7: a layer's own height counts only once it has some weight here — a trace of snow (a few %) beat the rock
      // wherever the rock was darker than its mean, so snow showed in hard-edged white wedges down the rock's hollows)
      hb[i] = ws[i] + hk * (lc[i].a - 1.0) * (i >= 5 && i < 7 ? 1.3 : 1.0) * smoothstep(0.0, 0.2, ws[i]);
      if (i == 7) hb[i] += (0.3 * nzz + 0.14 * nz6) * smoothstep(0.0, 0.2, wf[7]);   // R7: the snow line wanders (not the mesh's triangles)
      hmax = max(hmax, hb[i]);
    }
  }
  vec3 c = vec3(0.0); float bt = 0.0, rockShare = 0.0, soak = 0.0;
  for (int i = 0; i < 8; i++) {
    // (R6: snow meets what it lies on over a wider band — soft edges, no cut-out)
    float bd = band + 0.3 * smoothstep(0.0, 0.2, wf[7]);     // (R7: by where snow CAN lie, so its very edge is soft too)    // (every layer: where snow lies, it and what is under it share a wide band)
    if (hb[i] <= hmax - bd) continue;
    float b = hb[i] - hmax + bd; b *= b;
    vec3 t = lc[i].rgb * (i < 5 ? tint : (i < 7 ? rtint : vec3(1.0)));
    c += b * t; bt += b; if (i == 5 || i == 6) rockShare += b;
    soak += b * (i == 2 || i == 4 ? 1.0 : i == 3 ? 0.25 : 0.0);   // (bare ground rain stands on: puddles below)
  }
  c /= max(bt, 1e-5); rockShare /= max(bt, 1e-5); soak /= max(bt, 1e-5);
  // big-scale colour variation (hundreds of metres; a gentle hue and value drift, not a second copy of the picture)
  float mv = vnoise(p / 260.0) - 0.5, mv2 = vnoise(p / 61.0 + 11.3) - 0.5;
  c *= 1.0 + vec3(0.13, 0.1, 0.05) * mv * 2.0 + vec3(0.05) * mv2 * 2.0;
  // S2b: under the ground cover the ground is painted in the plants' own colours and clumps (no ring where they end)
  float gcCov = 0.0;      // (how much of the ground cover's plants stand here: no puddles under them)
  float gcd = distance(p, uGcFocus);      // the cover's middle (the camera on foot; ahead of it when flying)
  if (uGcInfo.x > 0.5 && gcd < uGcInfo.y * 1.3) {
    vec2 gg = p / uGcGrid.x;
    float inside = step(uGcWin.x, p.x) * step(p.x, uGcWin.z) * step(uGcWin.y, p.y) * step(p.y, uGcWin.w);
    float cov = texture(uGcMask, (gg + 0.5) / uGcGrid.y).r * inside;
    int row = int(texelFetch(uGcMask, ivec2(mod(floor(gg + 0.5), uGcGrid.y)), 0).b * 255.0 + 0.5);
    cov *= (1.0 - smoothstep(uGcInfo.y * 0.45, uGcInfo.y * 1.2, gcd)) * smoothstep(0.62, 0.8, nS.y) * (1.0 - rockShare) * uGcInfo.w;
    if (cov > 0.002) c = gcGroundPaint(c, p, uGcCol[row], cov, uGcInfo.z);
    gcCov = cov;
  }
  // forests seen from afar (the trees themselves are drawn nearer in)
  float can = vTint.a * smoothstep(uCanopyFrom * 0.8, uCanopyFrom * 1.25, dist);
  vec3 canopy = vec3(0.13, 0.2, 0.09) * (0.75 + 0.5 * tint.g / max(0.5, tint.r + tint.b) );
  c = mix(c, canopy * (0.8 + 0.4 * fract(sin(dot(floor(p / 9.0), vec2(12.9898, 78.233))) * 43758.5453)), can * 0.85);
  // C2: ground zones — the land recoloured inside each zone (its own value pattern kept), glow kept for after the light
  vec3 zGlow = vec3(0.0); float zCrack = 0.0;
  if (uZN > 0.5) {
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uZN) break;
      vec4 A = uZA[i], B = uZB[i], C = uZC[i], D = uZD[i];
      float z0 = length(p - A.xy);
      if (z0 > A.w + D.y || (A.z > 0.0 && z0 < A.z - D.x - D.y)) continue;      // (well outside: no noise read)
      float zd = z0 + (vnoise(p / 170.0 + float(i) * 7.3) - 0.5) * D.y + (vnoise(p / 37.0 - float(i) * 3.1) - 0.5) * D.y * 0.35;
      float zk = (A.z > 0.0 ? smoothstep(A.z - D.x, A.z, zd) : 1.0) * (1.0 - smoothstep(A.w - D.x, A.w, zd));
      if (zk <= 0.0) continue;
      float zl = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(c, B.rgb * (0.55 + 1.1 * zl), zk * B.a);
      if (C.a > 0.0) {
        // cracks: the value noise's middle contour at two sizes (fissures + fine cracks), widened with distance so far
        // cracks stay a glow, not a shimmer
        float n1 = vnoise(p / D.z), n2 = vnoise(p / (D.z * 0.23) + 5.7);
        float w1 = max(0.006, fwidth(n1) * 1.2), w2 = max(0.008, fwidth(n2) * 1.2);
        float cr = (1.0 - smoothstep(0.0, w1, abs(n1 - 0.5))) * (0.006 / w1 * 0.6 + 0.4) + 0.6 * (1.0 - smoothstep(0.0, w2, abs(n2 - 0.5))) * min(1.0, 0.008 / w2);
        cr *= smoothstep(0.3, 0.62, vnoise(p / 61.0 + float(i) * 2.3)) * (0.65 + 0.35 * vnoise(p / 23.0 + float(i)));      // broken up: runs of cracks, not a net
        zGlow += C.rgb * C.a * zk * cr; zCrack = max(zCrack, zk * cr);
      }
    }
    c = mix(c, c * 0.45, zCrack * 0.8);      // the crack itself is a dark seam with the glow in it
  }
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
  // H5: the player's roads, over everything above (a road laid onto a generated one wins)
  if (uEdInfo.z > 0.5 && dist < uEdInfo.w) {
    float px = max(length(gDxW), length(gDyW));
    vec4 ed = edAt(p, px);
    if (ed.x > 0.003) {
      float fade = 1.0 - smoothstep(uEdInfo.w * 0.7, uEdInfo.w, dist);
      float gl = dot(soil(2.0, detail).rgb / uNorm[2], vec3(0.333));
      c = mix(c, edPaint(ed, p, gl, detail, px), ed.x * fade);
      netCov = max(netCov, ed.x * fade);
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
  // C5 (Far Wilds): the wet edge of still water — the ground up to uShoreWet.x m above the waterline darker (y) and a
  // little browner (w: wet sand / mud), shiny (z); a ragged top edge. uShoreWet.x = 0: off (as before)
  if (uShoreWet.x > 0.0 && vWet > 0.5 && vDepth <= 0.0) {
    float sw = (1.0 - smoothstep(0.0, uShoreWet.x * (0.75 + 0.5 * vnoise(p / 2.3 + 7.1)), -vDepth)) * (1.0 - snowLie);
    alb = mix(alb, alb * mix(vec3(1.0), vec3(0.62, 0.5, 0.38), uShoreWet.w) * (1.0 - uShoreWet.y), sw);
    wetG = max(wetG, sw * uShoreWet.z);
  }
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
  float pmD = 0.0;      // (?debug=weather: the puddles' share, for the picture below)
  if (wetG > 0.02) {
    vec3 vv = normalize(-vRel);
    vec3 rw = reflect(-vv, n);
    float fw = 0.04 + 0.96 * pow(1.0 - max(dot(n, vv), 0.0), 5.0);
    col += skyAt(normalize(vec3(rw.x, abs(rw.y), rw.z))) * fw * wetG * 0.3;
    col += sunC * pow(max(dot(n, normalize(uSunDir + vv)), 0.0), 90.0) * wetG * 0.5 * shade;
    if (dist < 160.0) {
      // (blotch fix 2026-12-12, Farhaul's Landing: the puddle field covered every flat metre alike, so after rain green
      // meadows wore big sky-pale mirror blotches that read as snow or frost. Rain soaks into grass and drains through
      // sand and lies in leaf litter (forest floor — which, tinted by its biome, also reads as green grass in cleared
      // woodland like the Landing's); it stands on bare packed ground: dirt / gravel, mud, and roads, trails and the
      // player's roads in their ruts. The share of those layers as drawn here (after the height blend: puddles only
      // where bare ground shows, not on grass with a little dirt under it)
      float bareW = max(soak * (1.0 - gcCov), netCov);
      float flatW = smoothstep(0.86, 0.97, nS.y) * (1.0 - rockShare) * smoothstep(0.45, 0.85, bareW);
      float pm = tkPuddleMask(p, wetG, flatW, 0.0) * (1.0 - smoothstep(90.0, 160.0, dist));
      if (pm > 0.01) {
        vec3 pn = vec3(0.0, 1.0, 0.0);
        if (uWxNear.x > 0.02 && uWxNear.w > 0.5) { vec3 rr = rkRing(p * 2.5, uWxNear.z, uWxNear.x) + rkRing(p * 2.5 + 0.5, uWxNear.z + 0.37, uWxNear.x); pn = normalize(vec3(-rr.x * 0.5, 1.0, -rr.y * 0.5)); }
        vec3 pr = reflect(-vv, pn);
        float fp = 0.02 + 0.98 * pow(1.0 - max(dot(pn, vv), 0.0), 5.0);
        vec3 pc = mix(alb * 0.3 * (uSkyCol + sunC * 0.25), skyAt(normalize(vec3(pr.x, abs(pr.y), pr.z))), 0.35 + 0.6 * fp);
        col = mix(col, pc, pm); pmD = pm;
      }
    }
  }
  // W2: the bed under still water: wet and darker, a little blue-green (the water pass draws the surface over it)
  // (R7, report 307: not where the water level slopes — a triangle over a waterfall's lip carries two levels; still
  // water is flat, so that "bed" was dark panels down the cliff with the same spikes as its water)
  vec3 wsn = cross(gDxW + vec3(0.0, gWdx, 0.0), gDyW + vec3(0.0, gWdy, 0.0));
  if (vWet > 0.5 && vDepth > 0.0 && abs(wsn.y) >= 0.9 * length(wsn)) col *= mix(vec3(0.78, 0.84, 0.86), vec3(0.45, 0.55, 0.6), clamp(vDepth / 3.0, 0.0, 1.0));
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
  if (uDebug > 4.5) col = vec3(wetG, snowLie, pmD);                          // ?debug=weather: red wet ground, green lying snow, blue puddles
#ifdef SUN_SHADOWS
  if (uDebug > 2.5 && uDebug < 4.5) { vec4 a = uShadowMatN * vec4(vWorld, 1.0); col = vec3(fract(a.xy * 8.0), a.z); }   // ?debug=shadowuv
  if (uDebug > 3.5 && uDebug < 4.5) { vec4 a = uShadowMatN * vec4(vWorld, 1.0); col = vec3(texture(uShadowNear, vec3(a.xy, a.z)), sunShadow(vWorld, n), sun); }   // ?debug=shadowmap
#endif
  // (2026-12-28, Far Wilds F3) a hand light: the lantern a game's hero carries lights the ground round them at night
  // (look.setHandLight; off = radius 0, one branch)
  if (uHand.w > 0.0) { vec3 hl = uHand.xyz - vWorld; float hd = length(hl); float hk = clamp(1.0 - hd / uHand.w, 0.0, 1.0); hk *= hk * (0.35 + 0.65 * max(dot(n, hl / max(hd, 1e-3)), 0.0)); col += alb * uHandCol * hk; }
  col += zGlow;      // C2: the zones' glowing cracks (their own light: by day and night, near and far)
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
    uEdIdx: { value: null }, uEdList: { value: null }, uEdSeg: { value: null }, uEdInfo: { value: new THREE.Vector4(16, 1, 0, 6000) }, uEdOrg: { value: new THREE.Vector4(0, 0, 1, 0) },
    uZenith: { value: new THREE.Color(0.17, 0.36, 0.72) }, uHorizon: { value: new THREE.Color(0.62, 0.74, 0.88) }, uWaterNearF: { value: 1800 }, uRiverMask: { value: null }, uRealmSize: { value: 1 }, uDetailFar: { value: quality === 'low' ? 900 : 1600 }, uCanopyFrom: { value: 1400 }, uTime: { value: 0 }, uDebug: { value: 0 }, uShoreWet: { value: new THREE.Vector4(0, 0, 0, 0) },
    uShadowNear: { value: null }, uShadowFar: { value: null }, uShadowMatN: { value: new THREE.Matrix4() }, uShadowMatF: { value: new THREE.Matrix4() }, uShadowInfo: { value: new THREE.Vector4(0, 1, 1, 0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.8, 2.5) },
    uSkyCol: { value: new THREE.Color(0.5, 0.6, 0.75) }, uGroundCol: { value: new THREE.Color(0.25, 0.22, 0.18) },
    uHazeCol: { value: new THREE.Color(0.55, 0.65, 0.8) }, uHazeSun: { value: new THREE.Color(0.5, 0.4, 0.25) },
    uHazeDensity: { value: 0.00009 }, uHazeFall: { value: 1 / 1400 },
    // W5 (js/sky.js, js/clouds3d.js, js/weather3d.js): the sky's extra numbers, the weather picture, the weather here
    uSunClear: { value: new THREE.Color(3, 2.8, 2.5).multiplyScalar(0.55) }, uSkyFx: { value: new THREE.Vector4() }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonCol: { value: new THREE.Color(0, 0, 0) },
    uFog: { value: new THREE.Vector4(0, 0.01, 0, 0) }, uWxNear: { value: new THREE.Vector4() }, uHand: { value: new THREE.Vector4(0, 0, 0, 0) }, uHandCol: { value: new THREE.Color(0, 0, 0) },
    uZA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uZB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uZC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uZD: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 0, 40, 0)) }, uZN: { value: 0 },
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
    /** H5: the player's road edits painted per pixel (js/groundedits.js records whose meta.surface is dirt, gravel or
     *  paved): a small cell index over the edits' own box, rebuilt on every change (a few hundred segments at most).
     *  Roads without a painted surface and pads keep the ground's worked earth. → { segments, cells } */
    setEdits(list, far = quality === 'low' ? 2500 : 6000) {
      const SURF = { dirt: 1, gravel: 2, paved: 3 };
      const seg = [];
      for (const r of list || []) {
        if (r.kind !== 'road' || !SURF[r.meta?.surface]) continue;
        // (the profile is kept every 4 m; in plan a straight run is one segment: points in line are merged, so a cell
        // holds a few long segments, not dozens of short ones)
        const p = r.pts, n = p.length / 3; let s0 = 0, a = 0;
        for (let i = 1; i < n; i++) {
          const last = i === n - 1;
          if (!last) {
            const ux = p[i * 3] - p[a * 3], uz = p[i * 3 + 1] - p[a * 3 + 1], vx = p[i * 3 + 3] - p[a * 3], vz = p[i * 3 + 4] - p[a * 3 + 1];
            const cross = Math.abs(ux * vz - uz * vx) / (Math.hypot(vx, vz) || 1);
            if (cross < 0.05) continue;                      // still in line (within 5 cm) with the run from a
          }
          const L = Math.hypot(p[i * 3] - p[a * 3], p[i * 3 + 1] - p[a * 3 + 1]);
          seg.push([p[a * 3], p[a * 3 + 1], p[i * 3], p[i * 3 + 1], r.w / 2, SURF[r.meta.surface], s0]); s0 += L; a = i;
        }
      }
      for (const k of ['uEdIdx', 'uEdList', 'uEdSeg']) { uniforms[k].value?.dispose?.(); uniforms[k].value = null; }
      if (!seg.length) { uniforms.uEdInfo.value.z = 0; return { segments: 0, cells: 0 }; }
      const QC = 16;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const g of seg) { const r = g[4] + 1; x0 = Math.min(x0, g[0] - r, g[2] - r); x1 = Math.max(x1, g[0] + r, g[2] + r); z0 = Math.min(z0, g[1] - r, g[3] - r); z1 = Math.max(z1, g[1] + r, g[3] + r); }
      x0 = Math.floor(x0 / QC) * QC; z0 = Math.floor(z0 / QC) * QC;
      const nx = Math.max(1, Math.ceil((x1 - x0) / QC)), nz = Math.max(1, Math.ceil((z1 - z0) / QC));
      const SW = 2048, SH = Math.max(1, Math.ceil(seg.length * 2 / SW)), sd = new Float32Array(SW * SH * 4);
      seg.forEach((g, s) => { sd.set([g[0], g[1], g[2], g[3]], s * 8); sd.set([g[4], g[5], g[6], 0], s * 8 + 4); });
      // newest roads first in each cell's list: when more than 16 meet in one cell, the newest are kept
      const lists = new Map();
      for (let s = seg.length - 1; s >= 0; s--) {
        const [ax, az, bx, bz, hw] = seg[s], r = hw + 1;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / QC)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx) + r - x0) / QC));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - z0) / QC)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz) + r - z0) / QC));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const cx = x0 + (i + 0.5) * QC, cz = z0 + (j + 0.5) * QC, dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / ll));
          if (Math.hypot(ax + dx * t - cx, az + dz * t - cz) > r + QC * 0.71) continue;
          const k = j * nx + i; let l = lists.get(k); if (!l) lists.set(k, l = []); if (l.length < 16) l.push(s);
        }
      }
      const idx = new Float32Array(nx * nz * 2); let total = 0; for (const l of lists.values()) total += l.length;
      const LH = Math.max(1, Math.ceil(total / 1024)), ld = new Float32Array(1024 * LH); let off = 0;
      for (const [k, l] of lists) { idx[k * 2] = off; idx[k * 2 + 1] = l.length; for (const s of l) ld[off++] = s; }
      const mk = (data, w, h, fmt) => { const t = new THREE.DataTexture(data, w, h, fmt, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
      uniforms.uEdSeg.value = mk(sd, SW, SH, THREE.RGBAFormat);
      uniforms.uEdIdx.value = mk(idx, nx, nz, THREE.RGFormat);
      uniforms.uEdList.value = mk(ld, 1024, LH, THREE.RedFormat);
      uniforms.uEdInfo.value.set(QC, nx, 1, far);
      uniforms.uEdOrg.value.set(x0, z0, nz, 0);
      return { segments: seg.length, cells: lists.size };
    },
    /** W5: share the clouds' noise and weather picture (js/clouds3d.js uniforms): cloud shadows, wet ground, lying snow. */
    /** A hand light (a lantern a game's hero carries): the ground within radius m of (x, y, z) lit in colour × k; radius 0 = off. */
    setHandLight(x, y, z, radius, colour = null, k = 1) { uniforms.uHand.value.set(x, y, z, radius); if (colour) uniforms.uHandCol.value.set(colour).multiplyScalar(k); else uniforms.uHandCol.value.multiplyScalar(0); },
    /** (Far Wilds C5) the wet edge of still water: { height m above the waterline, dark 0..1, shine 0..1, brown 0..1 } (height 0 = off) */
    setShoreWet({ height = 0, dark = 0.3, shine = 0.6, brown = 0.5 } = {}) { uniforms.uShoreWet.value.set(Math.max(0, height), Math.max(0, Math.min(0.8, dark)), Math.max(0, Math.min(1, shine)), Math.max(0, Math.min(1, brown))); },
    /**
     * (Far Wilds C2) Ground zones: up to 4 rings or discs of land recoloured, with glowing cracks — [{ x, z, r0 (inner, 0 =
     * a disc), r1 (outer), colour '#rrggbb', share 0..1, glow '#rrggbb', glowK, edge m, wander m, crack m }]. Uniforms only.
     */
    setZones(list = []) {
      const n = Math.min(4, list.length); uniforms.uZN.value = n;
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const z = list[i];
        uniforms.uZA.value[i].set(z.x, z.z, z.r0 || 0, z.r1);
        col.set(z.colour || '#808080'); uniforms.uZB.value[i].set(col.r, col.g, col.b, z.share ?? 1);
        col.set(z.glow || '#ff6a20'); uniforms.uZC.value[i].set(col.r, col.g, col.b, z.glowK || 0);
        uniforms.uZD.value[i].set(z.edge ?? 60, z.wander ?? 0, z.crack ?? 40, 0);
      }
    },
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
