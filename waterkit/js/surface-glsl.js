// Water Kit — the water SURFACE look as plain GLSL functions, for a game or kit that draws its own water geometry in its
// own ShaderMaterial (Realm Kit draws its lakes and sea with its ground pieces and its rivers as ribbons: W2,
// 2026-12-10). Same family as shader.js (depth colour, foam, flow, the sky in the water), rebuilt for big worlds:
//
//   • NO VISIBLE TILING: the ripple picture is read through a triangle grid of randomly shifted and turned copies
//     (hex tiling, after Mikkelsen 2022 / Heitz & Neyret 2018), blended so the ripples keep their strength;
//     two sizes (a broad one and a fine one) crossing at an angle; rivers slide them along their flow (two copies half a
//     cycle apart, cross-faded: no stretching).
//   • FAR WATER AS ROUGHNESS (Bruneton, Neyret, Holzschuch 2010 — the idea KSP's ocean mods build on): ripples smaller
//     than a pixel are not drawn as shrunken normals (the dark, grid-like far water); their slopes are folded into the
//     roughness of the sun's glitter and of the sky's reflection, so far water turns into a bright, smooth sheet with
//     a wide sun path.
//   • THE REAL SKY IN IT: the caller passes its own sky colour function (wsSky), so blue sky gives blue water.
//
//   import { WATER_SURFACE_GLSL, rippleNormals, rippleVariance } from '../waterkit/js/surface-glsl.js';
//   fragment shader:  #define WS_LOW 1 (optional: phones — one read per size, no hex grid)
//                     uniform sampler2D tWsN; uniform float uWsTime; uniform float uWsVar;   (rippleVariance())
//                     vec3 wsSky(vec3 dir) { … }     ← the caller's own, BEFORE the chunk
//                     ${WATER_SURFACE_GLSL}
//                     #define WS_RAIN 1 (optional, Realm Kit W5 2026-12-10): rain rings where drops land — declare nothing
//                     else; the chunk adds uniform float uWsRain (0 dry … 1 a downpour), the caller sets it
//                     #define WS_SHORE 1 (optional, Far Wilds C5 2026-12-28): the chunk adds uniform vec4 uWsShore =
//                     (a steady shore line's strength 0..1, its width m, the shallows' least opacity 0..1, depth colour
//                     sooner: 0 = as the style, 1 = deep colour twice as soon); all 0 = exactly the look without it
//   then  WsOut o = wsSurface(WsIn(...));  (see the struct below)
// Pure strings + a picture made in code: no three.js at import except through rippleNormals (shader.js).
export { rippleNormals } from './shader.js';

/** The slope variance of the ripple picture at full strength (ripple slope units², measured once from shader.js's map):
 *  what a far pixel loses when its ripples are averaged away — added back as roughness. */
export const rippleVariance = () => 0.055;

export const WATER_SURFACE_GLSL = /* glsl */`
// ---- Water Kit surface (waterkit/js/surface-glsl.js)
#ifdef WS_SHORE
uniform vec4 uWsShore;
#endif
struct WsIn {
  vec3 rel;        // the point from the camera (m): small numbers near the camera (exact maths far from the origin)
  vec2 uv;         // world xz (m) (texture coordinates; their screen slopes come from rel, which stays exact)
  float depth;     // water depth here (m; < 0 = dry)
  vec2 flow;       // surface flow (m/s): rivers; 0 for still water
  float swell;     // 0 still … 1 open sea (wave strength)
  vec3 shallow; vec3 deep;   // style colours (linear)
  vec4 info;       // clarity m, murk 0..1, foam 0..1, shore foam 0..1
  float white;     // extra white water 0..1 (rapids, a plunge pool)
  vec3 sunDir; vec3 sunCol; vec3 skyCol;
  float shade;     // the sun's shadow 0..1
};
struct WsOut { vec3 col; float alpha; vec3 n; float foam; };
#ifdef WS_RAIN
uniform float uWsRain;
#endif

float wsH1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 wsH2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float wsNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wsH1(i), wsH1(i + vec2(1.0, 0.0)), f.x), mix(wsH1(i + vec2(0.0, 1.0)), wsH1(i + vec2(1.0, 1.0)), f.x), f.y); }
vec2 wsTap(vec2 uv, vec2 gx, vec2 gy) { vec3 n = textureGrad(tWsN, uv, gx, gy).xyz * 2.0 - 1.0; return n.xy / max(0.3, n.z); }
#ifdef WS_RAIN
// a ring of rain: one drop per 0.4 m cell, each at its own moment; returns (slope x, slope z, brightness) (shader.js wkRing)
vec3 wsRing(vec2 p, float t, float seed, float amount) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  float h = wsH1(c + seed);
  if (h > amount) return vec3(0.0);
  vec2 o = vec2(wsH1(c + seed + 3.1), wsH1(c + seed + 7.7)) - 0.5;
  vec2 d = f - o * 0.4;
  float ph = fract(t * 1.1 + h * 7.0), r = length(d), R = ph * 0.42;
  float e = (r - R) * 24.0; float ring = exp(-e * e) * (1.0 - ph);
  return vec3(r > 1e-4 ? d / r * ring * 0.9 : vec2(0.0), ring);
}
#endif
// one size of ripples, read without visible repeats: three copies on a triangle grid, each shifted and turned at random
vec2 wsRipple(vec2 uv, vec2 gx, vec2 gy) {
#ifdef WS_LOW
  return wsTap(uv, gx, gy) * 0.75 + wsTap(uv * 0.71 + vec2(0.37, 0.61), gx * 0.71, gy * 0.71) * 0.45;
#else
  vec2 sk = mat2(1.0, 0.0, -0.57735027, 1.15470054) * (uv * 1.7320508);
  vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
  vec2 v1, v2, v3; vec3 w;
  if (t.z > 0.0) { w = vec3(t.z, t.y, t.x); v1 = b; v2 = b + vec2(0.0, 1.0); v3 = b + vec2(1.0, 0.0); }
  else { w = vec3(-t.z, 1.0 - t.y, 1.0 - t.x); v1 = b + vec2(1.0); v2 = b + vec2(1.0, 0.0); v3 = b + vec2(0.0, 1.0); }
  w = w * w * w; w /= (w.x + w.y + w.z);
  vec2 s = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    vec2 v = i == 0 ? v1 : (i == 1 ? v2 : v3);
    vec2 h = wsH2(v);
    float a = h.x * 6.2831853, c = cos(a), sn = sin(a);
    mat2 R = mat2(c, -sn, sn, c);
    vec2 sl = wsTap(R * uv + h * 7.3, R * gx, R * gy);
    s += (transpose(R) * sl) * (i == 0 ? w.x : (i == 1 ? w.y : w.z));
  }
  return s / sqrt(dot(w, w));            // keeps the ripples' strength where copies blend
#endif
}
// the ripples' slope where they slide along a flow: two copies half a cycle apart, cross-faded (no stretching)
vec2 wsFlowRipple(vec2 uv, vec2 flow, float t, vec2 gx, vec2 gy) {
  float p0 = fract(t / 1.8), p1 = fract(t / 1.8 + 0.5), w0 = 1.0 - abs(1.0 - 2.0 * p0);
  vec2 o0 = flow * (p0 - 0.5) * 1.8, o1 = flow * (p1 - 0.5) * 1.8;
  return wsRipple(uv - o0, gx, gy) * w0 + wsRipple(uv - o1 + vec2(0.43, 0.17), gx, gy) * (1.0 - w0);
}

WsOut wsSurface(WsIn I) {
  WsOut o;
  float dist = length(I.rel);
  vec3 V = -I.rel / max(dist, 1e-3);
  float d = max(I.depth, 0.0);
  // ---- the slopes: two sizes (broad 9 m, fine 2.6 m), the wind's drift on still water, the flow on rivers
  float spd = length(I.flow);
  vec2 drift = vec2(0.023, 0.014) * uWsTime;
  vec2 uvA = I.uv / 9.0, uvB = mat2(0.8, -0.6, 0.6, 0.8) * I.uv / 2.6;
  // derivatives in uniform control flow (the hex reads use them; nothing in a branch takes its own)
  vec2 rx = dFdx(I.rel.xz), ry = dFdy(I.rel.xz);
  vec2 gAx = rx / 9.0, gAy = ry / 9.0, gBx = mat2(0.8, -0.6, 0.6, 0.8) * rx / 2.6, gBy = mat2(0.8, -0.6, 0.6, 0.8) * ry / 2.6;
  float amp = mix(0.55, 1.0, I.swell) * (1.0 + 0.6 * smoothstep(0.3, 2.0, spd));
  vec2 sl;
  if (spd > 0.03) sl = wsFlowRipple(uvA, I.flow / 9.0, uWsTime, gAx, gAy) * 0.6 + wsFlowRipple(uvB, mat2(0.8, -0.6, 0.6, 0.8) * I.flow / 2.6, uWsTime * 1.1, gBx, gBy) * 0.4;
  else {
    sl = wsRipple(uvA + drift, gAx, gAy) * 0.6 + wsRipple(uvB - drift * 1.7, gBx, gBy) * 0.4;
    // a third, broad size (wind waves 26 m across, turned the other way): open water reads as waves from afar
    mat2 rc = mat2(0.6, 0.8, -0.8, 0.6);
    sl += wsRipple(rc * I.uv / 26.0 + drift * 0.6, rc * rx / 26.0, rc * ry / 26.0) * (0.35 + 0.4 * I.swell);
  }
  // ---- far: the ripples a pixel can't hold fade out of the normal and into the roughness (Bruneton's idea)
  float fp = max(length(vec2(length(gBx), length(gBy))) * 128.0, 1e-4);      // fine ripple texels a pixel
  float lost = smoothstep(0.6, 6.0, fp);
  float lostA = smoothstep(0.6, 6.0, fp * 2.6 / 9.0);
  sl *= amp * 0.5;          // (the picture's own mips average the ripples a pixel can't hold; their loss goes to roughness below)
  // shallow water calms toward the shore
  sl *= mix(0.35, 1.0, smoothstep(0.0, 1.2, d));
#ifdef WS_RAIN
  // rain: rings where the drops land (shader.js wkRing, two crossing sets), near only (a pixel far away cannot hold them)
  if (uWsRain > 0.01 && dist < 140.0) sl += (wsRing(I.uv * 2.5, uWsTime, 0.0, uWsRain).xy + wsRing(I.uv * 2.5 + 0.5, uWsTime + 0.37, 11.0, uWsRain).xy) * 0.9 * (1.0 - smoothstep(50.0, 140.0, dist));
#endif
  vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
  float rough2 = 0.0016 + uWsVar * amp * amp * 0.1 * (lost * 0.4 + lostA * 0.6) + 0.004 * lost;   // slope variance
  // ---- the body of the water: depth colour (clarity), lit by the sky and the sun
#ifdef WS_SHORE
  float deepK = 1.0 - exp(-d * 1.6 * (1.0 + uWsShore.w) / max(0.1, I.info.x));
#else
  float deepK = 1.0 - exp(-d * 1.6 / max(0.1, I.info.x));
#endif
  vec3 body = mix(I.shallow, I.deep, deepK);
  float sunUp = max(I.sunDir.y, 0.0);
  vec3 lit = body * (I.skyCol * 1.05 + I.sunCol * (0.3 + 0.6 * sunUp) * mix(0.5, 1.0, I.shade));
  // ---- the sky in it: Fresnel (Schlick, water 0.02), the reflected direction from the surface's normal; a rough far
  // surface sees a little of the sky above the mirror direction too
  float nv = clamp(dot(n, V), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  F = mix(F, F * 0.7 + 0.02, smoothstep(0.004, 0.04, rough2));
  vec3 r = reflect(-V, n); r.y = abs(r.y);
  vec3 sky = wsSky(normalize(r + vec3(0.0, sqrt(rough2) * 0.8, 0.0)));
  // (a sheen of sky at every angle: a real surface's tiny ripples always catch some of it — the water reads as water,
  // blue under a blue sky, even straight down; murky water a little less)
  vec3 col = mix(lit, sky, max(F, 0.26 - 0.08 * I.info.y));
  // ---- the sun's glitter: a Beckmann highlight with the ripples' slope variance as its roughness — sharp and bright
  // near, a broad glowing sun path far away (never a grid of sparkles)
  vec3 Hh = normalize(I.sunDir + V);
  float nh = max(dot(n, Hh), 1e-3), nl = max(dot(n, I.sunDir), 0.0);
  float t2 = (1.0 - nh * nh) / (nh * nh);
  float D = exp(-t2 / (2.0 * rough2)) / (6.2831853 * rough2 * nh * nh * nh * nh);
  float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(Hh, V), 0.0), 5.0);
  col += I.sunCol * min(D * Fs * nl / max(4.0 * nv * max(I.sunDir.y, 0.05), 0.05), 40.0) * I.shade * 0.35;
  // ---- foam: the line at the shore (surf bands rolling in where there is swell), white water in rapids and at the
  // foot of falls, white caps on an open sea far out
  float nA = wsNz(I.uv * 0.9 - I.flow * uWsTime * 0.3 + uWsTime * 0.05), nB = wsNz(I.uv * 2.7 - uWsTime * 0.2);
  float nn = nA * 0.6 + nB * 0.4;
  float shore = 1.0 - smoothstep(0.0, 0.2 + I.swell * 0.5 + 0.25 * I.info.w, d);
  float foam = shore * smoothstep(0.45, 0.75, nn) * I.info.w * (1.0 - 0.7 * lost);
#ifdef WS_SHORE
  // a steady line of foam along the waterline (broken a little by the noise, never gone), on every quality
  foam = max(foam, smoothstep(max(uWsShore.y, 0.01), uWsShore.y * 0.3, d) * (0.6 + 0.4 * smoothstep(0.3, 0.7, nn)) * uWsShore.x * (1.0 - 0.45 * lost));
#endif
  if (I.swell > 0.05) {
    float surf = smoothstep(0.7, 0.95, sin(d * 2.2 - uWsTime * 1.4 + nn * 2.5) * 0.5 + 0.5) * (1.0 - smoothstep(0.0, 0.6 + I.swell * 1.2, d)) * (1.0 - lost);
    foam = max(foam, surf * smoothstep(0.3, 0.6, nn) * I.info.w);
    foam = max(foam, smoothstep(0.86, 0.97, wsNz(I.uv * 0.12 + uWsTime * 0.03) * 0.6 + nB * 0.4) * I.info.z * I.swell * smoothstep(3.0, 12.0, d) * 0.35 * (1.0 - lost));
  }
  if (spd > 0.03) {
    float st = wsNz((I.uv - I.flow * uWsTime * 0.9) * vec2(0.9, 0.9)) * 0.6 + nB * 0.4;
    foam = max(foam, smoothstep(0.55, 0.85, st) * I.info.z * clamp(spd / 2.2, 0.0, 1.0) * (0.3 + 0.7 * (1.0 - smoothstep(0.2, 1.2, d))));
  }
  // white water (rapids, the churn below a fall). Realm Kit R7 (owner report 308: rapids read as "a horizontal
  // waterfall" — a white sheet over the whole width, streaks sliding down it): broken white water — standing waves
  // across the flow that stay put (the rocks under them do), foam trailing off them downstream, dark water between;
  // the more white, the more of the surface it covers (at most ~80 %)
  if (I.white > 0.01) {
    vec2 fd = spd > 0.03 ? I.flow / spd : vec2(1.0, 0.0), fq = vec2(dot(I.uv, vec2(-fd.y, fd.x)), dot(I.uv, fd));
    float sw = wsNz(vec2(fq.x * 0.21, fq.y * 0.62)) * 0.6 + wsNz(vec2(fq.x * 0.55, fq.y * 1.5) + 5.1) * 0.4;
    float trail = wsNz(vec2(fq.x * 0.8, (fq.y - uWsTime * max(spd, 0.8) * 0.9) * 0.16) + 2.3);
    float cover = 0.25 + 0.55 * I.white;
    float ww = smoothstep(1.0 - cover - 0.06, 1.0 - cover + 0.14, sw * 0.62 + trail * 0.25 + nn * 0.13);
    foam = max(foam, ww * (0.55 + 0.45 * I.white));
  }
  foam = clamp(foam * (1.0 - lost * 0.5), 0.0, 1.0);
  vec3 foamCol = vec3(0.92, 0.95, 0.96) * (I.skyCol * 0.8 + I.sunCol * (0.3 + 0.5 * sunUp) * mix(0.55, 1.0, I.shade));
  col = mix(col, foamCol, foam);
  // ---- see-through: clear shallow water shows its bed; deeper / murkier water hides it; the very edge fades to nothing
  float a = mix(0.42, 0.95, I.info.y);
  a = mix(a, 1.0, deepK);
  a = max(a, F);
#ifdef WS_SHORE
  a = max(a, uWsShore.z);
#endif
  a *= smoothstep(0.0, 0.12 + 0.2 * (1.0 - I.info.y), I.depth);
  o.alpha = max(a, foam * smoothstep(0.0, 0.03, I.depth));
  o.col = col; o.n = n; o.foam = foam;
  return o;
}
`;
