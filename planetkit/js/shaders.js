// Planet Kit — GLSL for the ground, the sky, the clouds and the stars. All positions on the GPU are relative to the
// CAMERA (small numbers, precise); only the atmosphere maths uses planet-centred numbers, where 6 cm of float error
// does not matter. Depth is logarithmic (three's logdepthbuf chunks), so 0.1 m and the moon 12,000 km away share
// one depth buffer.

// ---------------------------------------------------------------- atmosphere (shared by every shader that needs it)
export const ATMO = /* glsl */`
uniform sampler2D uTrans;          // sun transmittance: x = sun height (cos, squeezed near the horizon), y = sqrt(altitude share)
uniform vec3 uCamP;                // camera, metres from the planet's centre
uniform vec3 uSun;                 // unit direction to the sun
uniform float uSunI;               // sun strength for scattering
uniform float uR, uTop, uHR, uHM, uMieG, uBetaM, uAmb;
uniform vec3 uBetaR, uBetaO;
uniform float uCtop, uCgnd;        // camR² − top², camR² − R², worked out on the CPU in double precision

vec3 sunTrans(float h, float mu) {
  float x = 0.5 + 0.5 * sign(mu) * sqrt(abs(mu));
  float y = sqrt(clamp(h / (uTop - uR), 0.0, 1.0));
  return texture(uTrans, vec2(x, y)).rgb;
}
float phaseR(float c) { return 0.0596831 * (1.0 + c * c); }
float phaseM(float c) { float g = uMieG, g2 = g * g; return 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5)); }

// light scattered towards the camera along d between t0 and t1, and what survives of the light behind
void atmoMarch(vec3 d, float t0, float t1, out vec3 ins, out vec3 trans) {
  ins = vec3(0.0); vec3 od = vec3(0.0);
  // short paths need few steps (most ground vertices near the camera are a step or two): ATMO_STEP_LEN metres a step
  int n = clamp(int(ceil((t1 - t0) / ATMO_STEP_LEN)), 1, ATMO_STEPS);
  float ds = (t1 - t0) / float(n);
  float c = dot(d, uSun);
  float pr = phaseR(c), pm = phaseM(c);
  for (int i = 0; i < ATMO_STEPS; i++) {
    if (i >= n) break;
    float t = t0 + (float(i) + 0.5) * ds;
    vec3 P = uCamP + d * t;
    float r = length(P);
    float h = max(r - uR, 0.0);
    float rR = exp(-h / uHR), rM = exp(-h / uHM);
    float oz = rR * 0.6 + exp(-abs(h - 25000.0) / 9000.0) * 0.4;
    vec3 ext = uBetaR * rR + vec3(uBetaM * 1.11 * rM) + uBetaO * oz;
    vec3 tv = exp(-(od + ext * ds * 0.5));
    od += ext * ds;
    float mu = dot(P, uSun) / r;
    vec3 ts = sunTrans(h, mu);
    // single scattering + a soft fill for the light that bounced more than once (painterly, fades at night)
    ins += tv * (ts * (uBetaR * rR * pr + uBetaM * rM * pm) + uAmb * smoothstep(-0.22, 0.35, mu) * (uBetaR * rR + uBetaM * rM * 0.2)) * ds;
  }
  ins *= uSunI;
  trans = exp(-od);
}

// where the ray from the camera is inside the atmosphere: (t0, t1); t1 < 0 = never. Stops at the ground (sea level).
vec2 atmoSpan(vec3 d, out float ground) {
  ground = 0.0;
  float b = dot(uCamP, d);
  float disc = b * b - uCtop;
  if (disc < 0.0) return vec2(0.0, -1.0);
  float sq = sqrt(disc);
  float t0 = max(0.0, -b - sq), t1 = -b + sq;
  float dg = b * b - uCgnd;
  if (dg > 0.0 && b < 0.0) {
    float tg = uCgnd / (-b + sqrt(dg));            // the near root, written so it stays exact near the ground
    if (tg > 0.0 && tg < t1) { t1 = tg; ground = 1.0; }
  }
  return vec2(t0, t1);
}
`;

// ---------------------------------------------------------------- the ground (planet and moon patches)
export const TERRAIN_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO}
attribute vec3 morph;
attribute vec3 normalC;
attribute vec4 colorC;
attribute vec2 hh;
attribute float edge;
uniform vec2 uMorph;               // morph band: starts, ends (metres from the camera)
uniform int uCoarse, uFine;        // sides next to a coarser / finer patch
uniform float uAge;                // 0 … 1 over a new patch's first moments on screen (it grows in, never pops)
uniform vec3 uBodyC;               // this body's centre relative to the camera
uniform float uAtmo;               // 1 = inside the planet's air (planet ground), 0 = the moon
uniform vec3 uTexO;                // patch centre modulo the detail period (metres)
uniform vec3 uTexO2;               // … and modulo 4096 m (the big forest patches)
varying vec3 vNormal, vUp, vIns, vTrans, vSunL, vDet, vDet2, vW;
varying vec4 vColor;
varying float vH, vDist;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float d = length(wp.xyz);
  float m = clamp((d - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0);
  m = max(m, 1.0 - uAge);
  int e = int(edge + 0.5);
  if ((e & uCoarse) != 0) m = 1.0;
  else if ((e & uFine) != 0) m = 0.0;
  vec3 p = position + morph * m;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vNormal = normalize(mix(normal, normalC, m));
  vColor = mix(color, colorC, m);
  vH = mix(hh.x, hh.y, m);
  vUp = normalize(world.xyz - uBodyC);
  vDist = length(world.xyz);
  vW = world.xyz;
  vDet = uTexO + p;
  vDet2 = uTexO2 + p;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
  if (uAtmo > 0.5) {
    vec3 dir = world.xyz / max(vDist, 1e-3);
    float g; vec2 sp = atmoSpan(dir, g);
    float t1 = min(sp.y, vDist);
    if (t1 > sp.x) atmoMarch(dir, sp.x, t1, vIns, vTrans); else { vIns = vec3(0.0); vTrans = vec3(1.0); }
    vec3 P = uCamP + world.xyz;
    float r = length(P);
    vSunL = sunTrans(max(r - uR, 0.0), dot(P, uSun) / r);
  } else {
    vIns = vec3(0.0); vTrans = vec3(1.0); vSunL = vec3(1.0);
  }
}
`;

export const TERRAIN_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun;
uniform float uSunLight, uAtmo, uAmbL, uWater, uHaze, uSat, uNightL, uHazeFar, uAlb;
uniform sampler2D uDetail;
uniform float uDetailPeriod;
uniform float uCamAlt;     // the camera's height above sea level (m)
varying vec3 vNormal, vUp, vIns, vTrans, vSunL, vDet, vDet2, vW;
varying vec4 vColor;
varying float vH, vDist;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vNormal), up = normalize(vUp);
  vec3 albedo = toLinear(vColor.rgb);
  float grey = dot(albedo, vec3(0.299, 0.587, 0.114));
  albedo = max(mix(vec3(grey), albedo, uSat), 0.0) * uAlb;          // painterly: the biome colours richer, a touch darker
  float slope = 1.0 - dot(n, up);
  // painted near detail: a tiling noise picture read from three sides, fading out by 400 m
  float near = 1.0 - smoothstep(60.0, 400.0, vDist);
  if (near > 0.0) {
    vec3 w = abs(up); w /= (w.x + w.y + w.z);
    vec3 q = vDet / uDetailPeriod;
    float a = texture(uDetail, q.yz * 64.0).r * w.x + texture(uDetail, q.xz * 64.0).r * w.y + texture(uDetail, q.xy * 64.0).r * w.z;
    float b = texture(uDetail, q.yz * 8.0).g * w.x + texture(uDetail, q.xz * 8.0).g * w.y + texture(uDetail, q.xy * 8.0).g * w.z;
    albedo *= mix(1.0, 0.78 + 0.26 * a + 0.18 * (b - 0.5), near);
  }
  // the forest canopy, painted on the ground where the trees themselves are not drawn (beyond ~1 km): lit crowns
  // and dark gaps from the tiling picture at two sizes (32 m and 128 m clumps), a little greener than the floor;
  // from orbit the picture blurs to its average — a textured green, never flat
  float canopy = vColor.a * smoothstep(450.0, 1050.0, vDist);
  if (canopy > 0.01) {
    vec3 w2 = abs(up); w2 /= (w2.x + w2.y + w2.z);
    vec3 q2 = vDet / uDetailPeriod;
    // (each layer is read only at the distances it shows: from orbit none of them is — the colour alone carries it)
    float wc = 1.0 - smoothstep(5000.0, 9000.0, vDist), wb = smoothstep(1500.0, 7000.0, vDist) * (1.0 - smoothstep(60000.0, 110000.0, vDist));
    float crown = 0.5;
    if (wc > 0.0) {
    float b1 = texture(uDetail, q2.yz * 8.0).g * w2.x + texture(uDetail, q2.xz * 8.0).g * w2.y + texture(uDetail, q2.xy * 8.0).g * w2.z;
    float b2 = texture(uDetail, q2.yz * 2.0).r * w2.x + texture(uDetail, q2.xz * 2.0).r * w2.y + texture(uDetail, q2.xy * 2.0).r * w2.z;
    crown = mix(0.5, smoothstep(0.3, 0.72, b1 * 0.65 + b2 * 0.35), wc);
    }
    vec3 leaf = albedo * vec3(0.78, 1.0, 0.72) * (0.45 + 0.85 * crown);
    albedo = mix(albedo, leaf, canopy);
    // from km up the crowns are below a pixel: big soft patches of lighter and darker wood (600 m and 2.5 km) keep a
    // forest textured from high up and from orbit, never one flat green
    if (wb > 0.0) {
    vec3 q3 = vDet2 / 4096.0;            // (its own 4096 m wrap: seamless from patch to patch)
    float b3 = texture(uDetail, q3.yz * 4.0).g * w2.x + texture(uDetail, q3.xz * 4.0).g * w2.y + texture(uDetail, q3.xy * 4.0).g * w2.z;
    float b4 = texture(uDetail, q3.yz).r * w2.x + texture(uDetail, q3.xz).r * w2.y + texture(uDetail, q3.xy).r * w2.z;
    float big = clamp(0.5 + (b3 * 0.6 + b4 * 0.4 - 0.5) * 3.2, 0.0, 1.0);    // (the noise sits near 0.5: stretch it)
    albedo *= mix(1.0, 0.55 + 0.85 * big, canopy * wb);
    }
  }
  // steep ground shows rock
  vec3 rock = uAtmo > 0.5 ? vec3(0.21, 0.19, 0.17) : albedo * 0.8;
  albedo = mix(albedo, rock, smoothstep(0.28, 0.55, slope) * 0.85);
  vec3 N = n;
  float spec = 0.0;
  if (uWater > 0.5 && vH < 0.0) {
    float depth = -vH;
    albedo = mix(vec3(0.10, 0.36, 0.38), vec3(0.012, 0.06, 0.13), smoothstep(0.0, 90.0, depth));
    albedo = mix(vec3(0.55, 0.62, 0.5), albedo, smoothstep(0.0, 1.2, depth) * 0.9 + 0.1);   // wet sand at the very edge
    N = up;
    spec = 1.0;
  }
  float ndl = dot(N, uSun);
  float wrap = max((ndl + 0.18) / 1.18, 0.0);                       // a little wrap: soft painterly terminator
  float dayUp = smoothstep(-0.25, 0.4, dot(up, uSun));
  vec3 sunL = vSunL * uSunLight;
  // sky fill by day; by night a cool moonlight fill (owner: the night side was pitch black)
  vec3 amb = (uAtmo > 0.5 ? vec3(0.5, 0.58, 0.72) : vec3(0.05)) * uAmbL * dayUp + vec3(0.05, 0.075, 0.13) * uNightL * (1.0 - dayUp);
  vec3 col = albedo * (sunL * wrap + amb * (0.6 + 0.4 * dot(N, up)));
  if (spec > 0.0) {
    // sun glint and sky sheen on the sea (view direction = from the fragment to the camera)
    vec3 V = normalize(-vW);
    vec3 H = normalize(V + uSun);
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
    col = mix(col, vec3(0.32, 0.5, 0.85) * uAmbL * 1.4 * dayUp, fres * 0.8);
    col += sunL * pow(max(dot(N, H), 0.0), 220.0) * 2.5 * step(0.0, ndl);
  }
  // the air between: painterly-real — a little lighter than the physics, so the land keeps its colour from orbit
  // seen from high up the haze is lighter still, so the land keeps its colour from orbit (painterly, not physics)
  col = mix(col, col * vTrans + vIns, mix(uHaze, uHazeFar, smoothstep(15000.0, 120000.0, uCamAlt)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------- the sky: one full-screen triangle behind everything
export const SKY_VS = /* glsl */`
uniform mat4 uInvProj;
uniform mat3 uCamRot;
varying vec3 vRay;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vec4 v = uInvProj * vec4(p, -1.0, 1.0);        // a point on the NEAR plane: the far plane (60,000 km) loses the direction in float
  vRay = uCamRot * (v.xyz / v.w);
  gl_Position = vec4(p, 1.0, 1.0);               // on the far plane: drawn only where nothing else was
}
`;
export const SKY_FS = /* glsl */`
${ATMO}
uniform vec4 uMoon;                // the moon (centre relative to the camera, radius): rays that hit it first stop there
uniform float uSunSize;
varying vec3 vRay;
void main() {
  vec3 d = normalize(vRay);
  float ground; vec2 sp = atmoSpan(d, ground);
  // the moon in front of the air stops the ray
  vec3 mc = uMoon.xyz; float mb = dot(mc, d); float md = mb * mb - (dot(mc, mc) - uMoon.w * uMoon.w);
  float moonT = (md > 0.0 && mb > 0.0) ? mb - sqrt(md) : 1e30;
  vec3 ins = vec3(0.0), trans = vec3(1.0);
  float t1 = min(sp.y, moonT);
  if (t1 > sp.x) atmoMarch(d, sp.x, t1, ins, trans);
  vec3 col = ins;
  // a faint blue night sky inside the air (moonlight and starlight scattered), so the night is dark, not black
  // (only from inside the air: from space it would draw the air's shell as a dim disc)
  if (t1 > sp.x) { float night = (1.0 - smoothstep(-0.3, 0.05, dot(normalize(uCamP), uSun))) * (1.0 - smoothstep((uTop - uR) * 0.5, uTop - uR, length(uCamP) - uR)); col += vec3(0.006, 0.01, 0.022) * night * (1.4 - max(dot(d, normalize(uCamP)), 0.0)); }
  if (ground < 0.5 && moonT > 1e29) {
    // the sun: a disc (reddened by the air it shines through) and a soft glow
    float c = dot(d, uSun);
    float disc = smoothstep(cos(uSunSize), cos(uSunSize * 0.8), c);
    col += trans * (disc * 160.0 + pow(max(c, 0.0), 2400.0) * 6.0 + pow(max(c, 0.0), 180.0) * 0.12);
  }
  // what is behind the air (stars, the moon) shows through what the air lets past — and is lost in a bright sky,
  // as stars are by day (the moon, being bright, stays faintly visible)
  float skyLum = dot(ins, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(col, dot(trans, vec3(0.3333)) / (1.0 + skyLum * 30.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------- clouds: two thin shells, painted by noise
// 3D simplex noise: Ian McEwan, Ashima Arts / Stefan Gustavson (MIT licence, github.com/ashima/webgl-noise).
export const SNOISE = /* glsl */`
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

export const CLOUD_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ATMO}
varying vec3 vDir, vIns, vTrans, vSunL;
varying float vDist;
uniform float uShellR;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = normalize(position);
  vDist = length(world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
  vec3 dir = world.xyz / max(vDist, 1e-3);
  float g; vec2 sp = atmoSpan(dir, g);
  float t1 = min(sp.y, vDist);
  if (t1 > sp.x) atmoMarch(dir, sp.x, t1, vIns, vTrans); else { vIns = vec3(0.0); vTrans = vec3(1.0); }
  vSunL = sunTrans(uShellR - uR, dot(vDir, uSun));
}
`;
export const CLOUD_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SNOISE}
uniform vec3 uSun, uCamP;
uniform float uShellR, uR, uCover, uTime, uSeed, uSunLight, uAmbL, uThick;
varying vec3 vDir, vIns, vTrans, vSunL;
varying float vDist;
void main() {
  #include <logdepthbuf_fragment>
  vec3 q = vDir * (uShellR / 1000.0);                 // kilometres on the shell
  vec3 wind = vec3(uTime * 0.004, 0.0, uTime * 0.0025);
  // weather: big fronts (1,000 km) decide where clouds may be; then the shapes, finer and finer
  float front = snoise(q / 900.0 + uSeed) * 0.6 + snoise(q / 340.0 - uSeed) * 0.4;
  float shape = 0.0, amp = 0.5, f = 1.0 / 120.0;
  float px = length(fwidth(q));   // km per pixel here
  float base = front * 0.55 + (uCover - 0.5) * 0.9;
  float rest = 0.5 * (1.0 - pow(0.5, float(CLOUD_OCT))) * 2.0;    // the most the octaves still to come could add
  for (int i = 0; i < CLOUD_OCT; i++) {
    // clear sky here whatever the finer octaves do: stop early (most of a clear sky costs one or two noises)
    if (base + shape + rest * 0.75 < 0.02) discard;
    float lam = 1.0 / f;
    float w = clamp((lam / max(px, 1e-4) - 3.0) * 0.5, 0.0, 1.0);    // octaves smaller than a few pixels fade out
    shape += snoise(q * f + wind * float(i + 1) + uSeed * 3.1) * amp * w;
    rest -= amp; amp *= 0.5; f *= 2.3;
  }
  float c = base + shape;
  float a = smoothstep(0.02, 0.32, c) * uThick;
  if (a < 0.003) discard;
  // fade when the camera is close (flying through a layer never shows a flat sheet)
  a *= smoothstep(60.0, 900.0, vDist);
  float camAlt = length(uCamP) - uShellR;
  float below = step(camAlt, 0.0);
  float lit = max(dot(vDir, uSun), 0.0);
  float day = smoothstep(-0.2, 0.25, dot(vDir, uSun));
  vec3 sunL = vSunL * uSunLight;
  vec3 col = sunL * (0.55 + 0.45 * lit) * mix(1.0, 0.62 + 0.25 * (1.0 - smoothstep(0.1, 0.5, c)), below) + vec3(0.42, 0.52, 0.7) * uAmbL * day * 0.9 + vec3(0.03, 0.04, 0.07) * (1.0 - day);
  col *= 0.92;
  col = col * vTrans + vIns;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------- stars (points at "infinity": they never move with you)
export const STAR_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float size;
attribute vec3 tint;
varying vec3 vTint;
uniform float uPx;
void main() {
  vTint = tint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uPx;
  #include <logdepthbuf_vertex>
}
`;
export const STAR_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vTint;
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.15, length(c));
  gl_FragColor = vec4(vTint * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
