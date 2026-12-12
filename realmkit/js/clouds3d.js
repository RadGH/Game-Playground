// Realm Kit W5 — the clouds: the weather's picture every part reads, and (2026-12-12, owner: "I asked for volumetric
// clouds. What I see today is 3 identical cloud layers … obviously the same layer … copy/pasted") a real cloud VOLUME,
// ray-marched, in place of R6's slab of copied slices.
//
//   const clouds = createClouds({ THREE, scene, realm, quality })
//   clouds.uniforms          { uCN, uCovA, uCovB, uCovDom, uCloudP } — shared with the sky dome and the ground (cloud shadows,
//                            wet ground, lying snow)
//   clouds.setQuality('low' | 'medium' | 'high')   how finely the volume is drawn (below)
//   clouds.setWeather(fn)    fn(x, z, out) fills { cloud, precip, wet, snowCover, snowShare, lightning } for a point —
//                            the live model or a picked kind; the picture is worked out again from it, a few rows a frame
//   clouds.refresh(now)      ask for a new picture (the clock moved, the weather changed); now = all at once (tools)
//   clouds.update(camera, dt, { wind })   every frame: the cloud drifts with the ONE wind, the new picture fades in
//   clouds.sample(x, z)      the picture's numbers at a point (CPU copy: the dome's cover round the camera, the map)
//   clouds.picture()         { data: Uint8Array RGBA (cloud, precip, wet, snow cover), snow: Uint8Array, n, x0, z0, size } (the map)
//   clouds.deckY (the cloud base), clouds.meshes, clouds.stats
//
// THE PICTURE: an n × n RGBA texture over three realms square (the realm in the middle): R cloud cover, G precipitation,
// B how wet the ground is, A lying snow. Two of them: the shaders mix the old into the new over a second when a new one is
// finished, so the weather never jumps on screen. Building one costs ~n² weather samples (n 96, Low 64), done a few rows a
// frame (at most ~0.6 ms of a frame; ~0.35 ms on Low) — never a step over a frame's budget.
//
// THE VOLUME: cloud lives between the cloud base (the realm's land + 1.6 km, lower in rain) and up to ~2.5 km above it.
// Its density at a point = the weather picture's cover (so cloud is where the weather says and drifts with the wind) →
// the column's shape (groundmat.js cloudColumn: where the heaps are, how deep inside one — the same field the shadows on
// the land use) × a height profile (fair-weather heaps: flat bases, domed tops that tower in a heap's middle; rain and
// storm: a thick deck, low and dark-bottomed, tall) carved by two tiling 3D noise pictures made once at start (a billowy
// Perlin-Worley 64³ for the heaps' lumps, a Worley 32³ for the fine eroded edges; both procedural).
// Drawn by a ray march per pixel into a small picture (Medium / High half size, Low a quarter), the start of each ray
// jittered by a noise that changes every frame and blended with the last frames (moved with the camera, so it holds
// still); the light toward the sun marched a few steps (Low: worked out from the column's height), Beer + powder, the kit's
// painterly palette (sunlit tops, slate-blue bases darker under rain, silver edges toward the sun, rose and gold at dusk,
// moonlit nights — never black), hazed like everything else. The march stops at the ground (the realm's heights): a
// mountain rises INTO and THROUGH the cloud with no cut line. The small picture is laid over the scene full size with the
// cloud's own distance as its depth, so anything nearer (a tree, a house, a mountain) stays in front of it — and flying
// into a cloud works (the march starts at the camera).
import { AIR_GLSL, SKY_GLSL, CLOUD_PARS_GLSL } from './groundmat.js';
export { CLOUD_PARS_GLSL };

// per quality: the small picture's size (1 / div of the screen), march steps, light steps, how far (m), fine detail, the
// last frames' share, how fast a step grows with distance (fewer steps must still reach the far cloud)
const Q = {
  low: { div: 4, steps: 32, light: 0, reach: 32000, detail: 0, blend: 0.2, grow: 0.085 },
  medium: { div: 2, steps: 52, light: 3, reach: 48000, detail: 1, blend: 0.14, grow: 0.045 },
  high: { div: 2, steps: 76, light: 5, reach: 60000, detail: 1, blend: 0.12, grow: 0.034 },
};
const DEPTH_FAR = 300000;          // the cloud's distance is kept as log2(1 + t) / log2(1 + DEPTH_FAR)

const FULL_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ------------------------------------------------------------------ the march (into the small picture, two targets)
const MARCH_FS = /* glsl */`
precision highp float;
precision highp sampler3D;
${AIR_GLSL}
${SKY_GLSL}
${CLOUD_PARS_GLSL}
layout(location = 0) out vec4 oCol;     // rgb lit colour × alpha / 4, alpha
layout(location = 1) out vec4 oDep;     // r the cloud's front distance (log), g the mean distance (log)
uniform sampler3D uNB; uniform sampler3D uND;
uniform sampler2D uH0; uniform sampler2D uH1; uniform float uHistOK; uniform float uBlend;
uniform mat4 uInvProj; uniform mat4 uCamMat; uniform mat4 uPrevVP;
uniform vec4 uMarch;     // steps, light steps, reach (m), fine detail 0/1
uniform vec4 uVol;       // extinction (1/m), frame, step growth with distance, 0
uniform sampler2D uGH; uniform vec4 uGHDom; uniform sampler2D uGO; uniform vec4 uGODom;
varying vec2 vUv;
// the ground under a point: the realm's own heights, past its edge the far land (js/realm.js outer), past that sea
float groundUnder(vec2 xz) {
  vec2 uv = (xz - uGHDom.xy) * uGHDom.z;
  if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) return texture2D(uGH, uv).r;
  uv = (xz - uGODom.xy) * uGODom.z;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -500.0;
  return texture2D(uGO, uv).r;
}
float encD(float t) { return log2(1.0 + max(t, 0.0)) / log2(1.0 + ${DEPTH_FAR.toFixed(1)}); }
float decD(float e) { return exp2(e * log2(1.0 + ${DEPTH_FAR.toFixed(1)})) - 1.0; }
// a column's base and top: flat bases (a heap's middle sags a little), tops by how deep inside the heap (domes); rain and
// storms lower and thicken it
void columnSpan(vec4 cv, vec2 col, out float base, out float top) {
  base = uCloudP.z - 90.0 * col.y - 120.0 * cv.g;
  top = uCloudP.z + 160.0 + col.y * (520.0 + 700.0 * cv.r + 1100.0 * cv.g);
}
// the cloud's density at p (0..1); fine: the eroded edges
float density(vec3 p, vec4 cv, vec2 col, float base, float top, float fine) {
  float h = (p.y - base) / max(top - base, 1.0);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  // the height profile: heaps round off toward their tops (the column's top already domes them), a rain deck stays thick
  // to near its top, every base is flat (sharp at the bottom)
  float g = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(mix(0.4, 0.7, cv.g), 1.0, h));
  float shape = col.x * g;
  if (shape < 0.01) return 0.0;
  vec3 q = vec3(p.x + uCloudP.x, p.y, p.z + uCloudP.y);
  vec2 nb = texture(uNB, q * vec3(1.0 / 5600.0, 1.0 / 2300.0, 1.0 / 5600.0)).rg;
  float b = nb.r * 0.72 + nb.g * 0.28;
  // the lumps carve the shape: thin shape → only the lumps' cores are cloud (the heap's edges break up)
  // (a firm edge: a little past the carve line it is already full cloud — heaps with outlines, not fog)
  // (higher up a lump must be stronger to stay cloud: the tops round off into cauliflower domes)
  float d = smoothstep(0.0, 0.3, b - (1.0 - shape) - 0.3 * h * h) * (0.35 + 0.65 * shape);
  if (fine > 0.5 && d > 0.0 && d < 0.6) {
    float e = texture(uND, q * vec3(1.0 / 950.0, 1.0 / 700.0, 1.0 / 950.0) + vec3(0.0, 0.0, 0.31)).r;
    // eroded more at the base (wispy undersides) less up top (cauliflower tops)
    float er = (1.0 - e) * mix(0.32, 0.16, h);
    d = clamp((d - er) / (1.0 - er), 0.0, 1.0);
  }
  return d;
}
// the column's cloud for a point (cover + shape), cv and col out
float columnAt(vec2 xz, out vec4 cv, out vec2 col) {
  cv = coverAt(xz);
  if (cv.r < 0.02) { col = vec2(0.0); return 0.0; }
  col = cloudColumn(xz, cv.r, 0.0);
  return col.x;
}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
void main() {
  // the ray for this pixel (the camera's own projection: the small picture covers the same view)
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 V = normalize((uCamMat * vec4(v.xyz / v.w, 0.0)).xyz);
  vec3 O = uCamPos;
  float frame = uVol.y;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(frame, 64.0) * vec2(5.588238), vec2(0.06711056, 0.00583715))));
  // the slab the cloud can be in (lowest base, highest top) — only that part of the ray is marched
  float lo = uCloudP.z - 260.0, hi = uCloudP.z + 2700.0, reach = uMarch.z;
  float t0, t1;
  if (abs(V.y) < 1e-4) { t0 = (O.y > lo && O.y < hi) ? 0.0 : 1e9; t1 = reach; }
  else { float ta = (lo - O.y) / V.y, tb = (hi - O.y) / V.y; t0 = max(min(ta, tb), 0.0); t1 = min(max(ta, tb), reach); }
  vec4 cur = vec4(0.0); float tFront = DEPTH_FAR_T, tMean = 0.0;
  vec3 L = uSunDir;
  float cosT = dot(V, L);
  // the phase: mostly even, a forward lobe (the silver lining looking toward the sun) and a little back glow
  float phase = 0.55 * hg(cosT, -0.15) + 0.45 * hg(cosT, 0.62);
  phase = mix(0.85, phase, 0.6);
  float sunUp = uSunDir.y;
  float dusk = smoothstep(0.38, 0.06, sunUp) * smoothstep(-0.13, 0.0, sunUp);
  float nightK = uSkyFx.z;
  vec3 col = vec3(0.0); float T = 1.0, wsum = 0.0;
  float sig = uVol.x;
  if (t0 < t1) {
    int N = int(uMarch.x);
    float t = t0, stepFloor = 30.0;
    // first step: jittered (the frames blend the jitter into a smooth picture)
    float grow = uVol.z;
    float dt = max(stepFloor, t0 * grow + 40.0);
    t += dt * jit;
    for (int i = 0; i < 96; i++) {
      if (i >= N || t > t1 || T < 0.02) break;
      vec3 p = O + V * t;
      dt = clamp(t * grow + 45.0, stepFloor, 3000.0);
      // the ground: the march ends where the ray meets the land (a peak rises through the cloud)
      if (p.y < groundUnder(p.xz)) { t1 = t; break; }
      vec4 cv; vec2 cc;
      float cx = columnAt(p.xz, cv, cc);
      if (cx < 0.01) { t += dt * 1.8; continue; }      // clear sky over this column: big steps
      float base, top; columnSpan(cv, cc, base, top);
      if (p.y < base - 10.0 || p.y > top + 10.0) { t += dt * 1.3; continue; }
      float d = density(p, cv, cc, base, top, uMarch.w);
      // (right at the camera: no noisy blobs on the lens)
      d *= smoothstep(0.0, 70.0, t);
      if (d > 0.003) {
        float h = clamp((p.y - base) / max(top - base, 1.0), 0.0, 1.0);
        // the light toward the sun: a few steps (Medium / High), else the column's height above the point
        float od = 0.0;
        if (uMarch.y > 0.5) {
          float ls = 0.0;
          int LN = int(uMarch.y);
          for (int k = 0; k < 6; k++) {
            if (k >= LN) break;
            float seg = 70.0 * pow(2.1, float(k));
            ls += seg;
            vec3 lp = p + L * (ls - seg * 0.5);
            vec2 lc = cloudColumn(lp.xz, cv.r, 0.0);
            float lb, ltp; columnSpan(cv, lc, lb, ltp);
            od += density(lp, cv, lc, lb, ltp, 0.0) * seg;
          }
        } else {
          od = cx * 0.5 * max(top - p.y, 0.0) / max(L.y, 0.2);
        }
        od *= sig * 2.4;
        float lit = exp(-od) * 0.75 + exp(-od * 0.25) * 0.25;            // (a little light reaches deep in: never black)
        float powder = 1.0 - 0.6 * exp(-d * 5.0 - od * 0.4);            // (the dark rim of a heap facing the sun)
        // ambient: slate blue at the base (darker under rain, never black), the sky's own blue up top
        vec3 skyL = uSkyCol;
        vec3 slate = skyL * vec3(0.36, 0.42, 0.58) * (1.0 - 0.4 * cv.g) + vec3(0.012, 0.016, 0.034);
        vec3 amb = mix(slate, skyL * 0.8, smoothstep(0.0, 0.9, h));
        amb = mix(amb, vec3(0.62, 0.42, 0.55) * length(skyL), dusk * 0.4);
        vec3 S = uSunClear * lit * powder * phase * 1.35 * (1.0 - 0.6 * cv.g) + amb;
        // thin edges toward the sun: the silver lining (gold at dusk)
        S += uSunClear * (1.0 - smoothstep(0.05, 0.45, d)) * pow(max(cosT, 0.0), 6.0) * (0.7 + 0.8 * dusk) * exp(-od * 0.5);
        // night: blue-grey, edges silver round the moon
        S += nightK * (vec3(0.022, 0.03, 0.06) + uMoonCol * 0.5 * (0.3 + 2.0 * pow(max(dot(V, uMoonDir), 0.0), 10.0) * (1.0 - smoothstep(0.05, 0.45, d))));
        // a lightning flash lights the clouds from inside
        S += vec3(0.5, 0.55, 0.75) * uSkyFx.w * (0.5 + cv.g);
        float a = 1.0 - exp(-d * sig * dt);
        col += T * a * S;
        if (tFront == DEPTH_FAR_T && T * (1.0 - a) < 0.97) tFront = t;
        tMean += T * a * t; wsum += T * a;
        T *= 1.0 - a;
      }
      t += dt;
    }
  }
  float alpha = 1.0 - T;
  if (alpha > 0.002) {
    tMean /= max(wsum, 1e-5);
    vec3 c = col / alpha;
    vec3 P = O + V * tMean;
    // hazed like the land at its distance; far away it becomes the sky behind it (the dome's overcast carries on)
    c = applyAir(c * 0.95, P);
    c = mix(c, skyAt(V), smoothstep(reach * 0.3, reach * 0.95, tMean) * 0.85);
    alpha *= 1.0 - smoothstep(reach * 0.7, reach, tMean);
    cur = vec4(c * alpha * 0.25, alpha);
  } else { tMean = DEPTH_FAR_T; tFront = DEPTH_FAR_T; }
  // the last frames, moved to where this ray's cloud was on the screen then
  float tRe = alpha > 0.01 ? tMean : min(t1, 20000.0);
  vec4 pc = uPrevVP * vec4(O + V * tRe, 1.0);
  vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
  float w = uBlend;
  if (uHistOK < 0.5 || pc.w <= 0.0 || puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0) w = 1.0;
  vec4 hc = texture2D(uH0, puv), hd = texture2D(uH1, puv);
  // (where the cloud was much nearer or farther then — the ground came in front — trust this frame more)
  if (abs(hd.g - encD(tMean)) > 0.06 && (alpha > 0.01 || hc.a > 0.01)) w = max(w, 0.45);
  oCol = mix(hc, cur, w);
  float fNow = encD(tFront), mNow = encD(tMean);
  oDep = vec4(alpha > 0.01 ? fNow : (hc.a > 0.01 && w < 1.0 ? hd.r : fNow), alpha > 0.01 ? mNow : (hc.a > 0.01 && w < 1.0 ? hd.g : mNow), 0.0, 1.0);
}`.replace(/DEPTH_FAR_T/g, DEPTH_FAR.toFixed(1));

// ------------------------------------------------------------------ laid over the scene, full size, at the cloud's depth
const COMP_VS = /* glsl */`
uniform mat4 uInvProj;
varying vec2 vUv; varying vec3 vView;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec4 v = uInvProj * vec4(position.xy, 1.0, 1.0);
  vView = v.xyz / v.w;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const COMP_FS = /* glsl */`
#include <common>
uniform sampler2D uH0; uniform sampler2D uH1; uniform vec4 uDepth;     // log depth on, its constant, 0, 0
uniform mat4 uProj;
varying vec2 vUv; varying vec3 vView;
void main() {
  vec4 c = texture2D(uH0, vUv);
  if (c.a < 0.004) discard;
  float t = exp2(texture2D(uH1, vUv).r * log2(1.0 + ${DEPTH_FAR.toFixed(1)})) - 1.0;
  vec3 vp = normalize(vView) * t;
  // the cloud's own distance as its depth: anything nearer (a tree, a roof, a mountain) stays in front
  if (uDepth.x > 0.5) gl_FragDepth = log2(1.0 + max(-vp.z, 0.0)) * uDepth.y * 0.5;
  else { vec4 cp = uProj * vec4(vp, 1.0); gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0); }
  gl_FragColor = vec4(c.rgb * 4.0 / c.a, min(c.a, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ the 2D noise picture (the columns, the cirrus; ~10 ms)
function noiseTexture(THREE, n = 128) {
  const hash = (i, j, s) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // value noise that repeats every px × pz lattice cells
  const vn = (x, z, px, pz, s) => {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const m = (a, p) => ((a % p) + p) % p;
    const a = hash(m(i, px), m(j, pz), s), b = hash(m(i + 1, px), m(j, pz), s), c = hash(m(i, px), m(j + 1, pz), s), d = hash(m(i + 1, px), m(j + 1, pz), s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, z, px, pz, oct, s, billow = false) => {
    let sum = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) { const k = 1 << o; let v = vn(x * k, z * k, px * k, pz * k, s + o * 17); if (billow) v = 1 - Math.abs(v * 2 - 1); sum += v * amp; tot += amp; amp *= 0.5; }
    return sum / tot;
  };
  const ch = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, k = j * n + i;
    ch[0][k] = fbm(u * 4, v * 4, 4, 4, 5, 11);
    ch[1][k] = fbm(u * 8, v * 8, 8, 8, 4, 23);
    ch[2][k] = fbm(u * 8, v * 8, 8, 8, 4, 37, true);
    ch[3][k] = fbm(u * 2, v * 16, 2, 16, 4, 51);
  }
  const data = new Uint8Array(n * n * 4);
  ch.forEach((c, q) => {
    let lo = 1, hi = 0; for (const v of c) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let k = 0; k < n * n; k++) data[k * 4 + q] = Math.round((c[k] - lo) / Math.max(1e-6, hi - lo) * 255);
  });
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true; t.name = 'cloud noise';
  return t;
}

export function createClouds({ THREE, scene, realm, quality = 'medium' }) {
  const S = realm.size, N = quality === 'low' ? 64 : 96;
  const dom = { x0: S / 2 - 1.5 * S, z0: S / 2 - 1.5 * S, size: 3 * S };
  const mkCov = () => {
    const t = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; t.name = 'weather picture';
    return t;
  };
  const cov = [mkCov(), mkCov()];
  const snowShare = [new Uint8Array(N * N), new Uint8Array(N * N)];
  const build = new Uint8Array(N * N * 4), buildSnow = new Uint8Array(N * N);
  let cur = 1;                        // the newest finished picture (B in the shaders); the other is the old one (A)
  const uniforms = {
    uCN: { value: noiseTexture(THREE) }, uCovA: { value: cov[0] }, uCovB: { value: cov[1] },
    uCovDom: { value: new THREE.Vector4(dom.x0, dom.z0, 1 / dom.size, 1) },
    uCloudP: { value: new THREE.Vector4(0, 0, 2000, quality === 'low' ? 0 : 1) },
  };
  // the cloud base: the realm's land (its middle height) + 1.6 km, 1.5–3.2 km (the highest peaks stand through it)
  const G = realm.world?.G;
  let base = 300;
  if (G) { const hs = []; for (let k = 0; k < G.length; k += 97) if (G[k] > 0) hs.push(G[k]); hs.sort((a, b) => a - b); base = hs.length ? hs[Math.floor(hs.length * 0.6)] : 300; }
  const deck0 = Math.max(1500, Math.min(3200, base + 1600));
  uniforms.uCloudP.value.z = deck0;

  // the realm's ground heights for the march (the highest point of each block, so a peak is never missed), 512² (Low
  // 256²) half floats over the realm; past its edge: sea
  const GHN = quality === 'low' ? 256 : 512, ghData = new Float32Array(GHN * GHN);
  const W0 = realm.world;
  if (W0?.G) {
    const f = W0.N / GHN;
    for (let j = 0; j < GHN; j++) for (let i = 0; i < GHN; i++) {
      let mx = -1e9; const i0 = Math.floor(i * f), j0 = Math.floor(j * f), i1 = Math.min(W0.N - 1, Math.ceil((i + 1) * f)), j1 = Math.min(W0.N - 1, Math.ceil((j + 1) * f));
      for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) { const v = W0.G[jj * W0.N + ii]; if (v > mx) mx = v; }
      ghData[j * GHN + i] = mx;
    }
  }
  // (half floats: always filterable in WebGL2 — a 32-bit float picture is not, and then reads 0 everywhere)
  const gh16 = new Uint16Array(GHN * GHN); for (let k = 0; k < gh16.length; k++) gh16[k] = THREE.DataUtils.toHalfFloat(ghData[k]);
  const ghTex = new THREE.DataTexture(gh16, GHN, GHN, THREE.RedFormat, THREE.HalfFloatType);
  ghTex.magFilter = THREE.LinearFilter; ghTex.minFilter = THREE.LinearFilter; ghTex.wrapS = ghTex.wrapT = THREE.ClampToEdgeWrapping; ghTex.needsUpdate = true; ghTex.name = 'cloud ground heights';
  const ghSize = (W0?.N || GHN) * (W0?.cell || S / GHN);
  const ghDom = new THREE.Vector4(0, 0, 1 / ghSize, 0);
  // the far land past the realm's edge (its own coarse grid over [−1.5, 2.5] realms)
  const O = realm.outer;
  let goTex, goDom;
  if (O?.H?.length === O.n * O.n) {
    const h16 = new Uint16Array(O.n * O.n); for (let k = 0; k < h16.length; k++) h16[k] = THREE.DataUtils.toHalfFloat(O.H[k]);
    goTex = new THREE.DataTexture(h16, O.n, O.n, THREE.RedFormat, THREE.HalfFloatType);
    goDom = new THREE.Vector4(O.x0, O.x0, 1 / (O.n * O.cell), 0);
  } else { goTex = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType); goDom = new THREE.Vector4(0, 0, 0, 0); }
  goTex.magFilter = goTex.minFilter = THREE.LinearFilter; goTex.needsUpdate = true; goTex.name = 'cloud far ground heights';

  // the 3D noise: made in a worker while the realm loads (~0.4 s desktop); until it arrives a flat stand-in (the clouds
  // shaped by their columns only — a second at most, behind the loading screen)
  const tex3 = (data, n, fmt, name) => {
    const t = new THREE.Data3DTexture(data, n, n, n);
    t.format = fmt; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = n > 2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = n > 2; t.unpackAlignment = 1; t.needsUpdate = true; t.name = name;
    return t;
  };
  const nB = tex3(new Uint8Array(16).fill(150), 2, THREE.RGFormat, 'cloud volume noise (stand-in)'), nD = tex3(new Uint8Array(8).fill(200), 2, THREE.RedFormat, 'cloud volume detail (stand-in)');
  const noiseIn = r => {
    const U = marchMat.uniforms;
    U.uNB.value = tex3(r.base, r.n, THREE.RGFormat, 'cloud volume noise'); U.uND.value = tex3(r.detail, r.m, THREE.RedFormat, 'cloud volume detail');
    nB.dispose(); nD.dispose(); stats.noiseMs = r.ms ?? null; stats.noise = true;
  };
  const noiseReady = new Promise(res => {
    const sync = () => import('./cloudnoise.js').then(({ cloudNoise3D }) => { const t0 = performance.now(); const r = cloudNoise3D(64, 32); r.ms = Math.round(performance.now() - t0); noiseIn(r); res(); });
    try {
      const wk = new Worker(new URL('./cloudnoise-worker.js', import.meta.url), { type: 'module' });
      wk.onmessage = e => { noiseIn(e.data); wk.terminate(); res(); };
      wk.onerror = () => { wk.terminate(); sync(); };
      wk.postMessage({ n: 64, m: 32 });
    } catch { sync(); }
  });

  // ---- the small picture: two pairs of targets (this frame's, the last), each colour + distance
  const fullTri = new THREE.BufferGeometry();
  fullTri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const skyU = () => ({ uSunDir: { value: null }, uSunCol: { value: null }, uSunClear: { value: null }, uSkyCol: { value: null }, uGroundCol: { value: null }, uHazeCol: { value: null }, uHazeSun: { value: null },
    uHazeDensity: { value: 0 }, uHazeFall: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uFog: { value: null },
    uZenith: { value: null }, uHorizon: { value: null }, uSkyFx: { value: null }, uMoonDir: { value: null }, uMoonCol: { value: null } });
  const marchMat = new THREE.ShaderMaterial({
    name: 'realm cloud volume', glslVersion: THREE.GLSL3, vertexShader: FULL_VS, fragmentShader: MARCH_FS, depthTest: false, depthWrite: false,
    uniforms: { ...uniforms, ...skyU(), uNB: { value: nB }, uND: { value: nD }, uH0: { value: null }, uH1: { value: null }, uHistOK: { value: 0 }, uBlend: { value: 0.14 },
      uInvProj: { value: new THREE.Matrix4() }, uCamMat: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
      uMarch: { value: new THREE.Vector4() }, uVol: { value: new THREE.Vector4(0.0055, 0, 0, 0) }, uGH: { value: ghTex }, uGHDom: { value: ghDom }, uGO: { value: goTex }, uGODom: { value: goDom } },
  });
  const passScene = new THREE.Scene(), passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const passMesh = new THREE.Mesh(fullTri, marchMat); passMesh.frustumCulled = false; passScene.add(passMesh);
  let half = null;
  const mkRT = (w, h, type) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { count: 2, type, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    rt.textures.forEach((t, i) => { t.name = 'cloud volume ' + (i ? 'distance' : 'colour'); });
    return rt;
  };
  const rts = [null, null];
  let ping = 0, histOK = false, frameN = 0, rtW = 0, rtH = 0;
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), dbs = new THREE.Vector2();

  const compMat = new THREE.ShaderMaterial({
    name: 'realm clouds', vertexShader: COMP_VS, fragmentShader: COMP_FS, transparent: true, depthWrite: false, depthTest: true,
    uniforms: { uH0: { value: null }, uH1: { value: null }, uDepth: { value: new THREE.Vector4() }, uInvProj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() } },
  });
  const comp = new THREE.Mesh(fullTri, compMat);
  comp.name = 'clouds'; comp.frustumCulled = false; comp.renderOrder = 10;
  scene.add(comp);
  const meshes = [comp];

  let q = Q[quality] ? quality : 'medium';
  const stats = { n: N, deckY: deck0, builds: 0, rowsLast: 0, buildMs: 0, worstStepMs: 0, lastBuildT: null, noiseMs: null, noise: false, volume: { quality: q, w: 0, h: 0, steps: Q[q].steps, light: Q[q].light, frames: 0 } };

  /** The march, just before the clouds are laid over the scene (inside renderer.render: its own small target). */
  comp.onBeforeRender = (renderer, _scene, camera) => {
    if (!camera.isPerspectiveCamera) return;
    const P = Q[q];
    renderer.getDrawingBufferSize(dbs);
    const w = Math.max(16, Math.ceil(dbs.x / P.div)), h = Math.max(16, Math.ceil(dbs.y / P.div));
    if (!half) {
      const caps = renderer.extensions;
      half = caps.has('EXT_color_buffer_float') || caps.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    }
    if (w !== rtW || h !== rtH || !rts[0]) {
      rts.forEach(r => r?.dispose());
      rts[0] = mkRT(w, h, half); rts[1] = mkRT(w, h, half); rtW = w; rtH = h; histOK = false;
      stats.volume.w = w; stats.volume.h = h;
    }
    const src = rts[ping], dst = rts[1 - ping];
    const U = marchMat.uniforms;
    U.uH0.value = src.textures[0]; U.uH1.value = src.textures[1]; U.uHistOK.value = histOK ? 1 : 0; U.uBlend.value = P.blend;
    U.uInvProj.value.copy(camera.projectionMatrixInverse); U.uCamMat.value.copy(camera.matrixWorld); U.uPrevVP.value.copy(prevVP);
    U.uMarch.value.set(P.steps, P.light, P.reach, P.detail);
    U.uVol.value.y = frameN++; U.uVol.value.z = P.grow;
    U.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
    const was = renderer.getRenderTarget(), ac = renderer.autoClear, xr = renderer.xr.enabled;
    renderer.xr.enabled = false; renderer.autoClear = false;
    renderer.setRenderTarget(dst);
    renderer.render(passScene, passCam);
    renderer.setRenderTarget(was);
    renderer.autoClear = ac; renderer.xr.enabled = xr;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); prevVP.copy(vp);
    histOK = true; ping = 1 - ping; stats.volume.frames++;
    const C = compMat.uniforms;
    C.uH0.value = dst.textures[0]; C.uH1.value = dst.textures[1];
    C.uInvProj.value.copy(camera.projectionMatrixInverse); C.uProj.value.copy(camera.projectionMatrix);
    const logD = !!renderer.capabilities.logarithmicDepthBuffer;
    C.uDepth.value.set(logD ? 1 : 0, 2 / (Math.log(camera.far + 1) / Math.LN2), 0, 0);
  };

  let weatherFn = null, row = N, buildT = null, wantT = null, fade = 1, deckY = deck0, deckTarget = deck0;
  const pt = { cloud: 0, precip: 0, wet: 0, snowCover: 0, snowShare: 0, lightning: 0 };
  const c8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  function step(budgetMs) {
    const t0 = performance.now();
    let rows = 0;
    while (row < N && (performance.now() - t0 < budgetMs || rows === 0)) {
      const j = row++, z = dom.z0 + (j + 0.5) / N * dom.size;
      for (let i = 0; i < N; i++) {
        const x = dom.x0 + (i + 0.5) / N * dom.size, k = j * N + i;
        weatherFn(x, z, pt);
        build[k * 4] = c8(pt.cloud); build[k * 4 + 1] = c8(pt.precip); build[k * 4 + 2] = c8(pt.wet); build[k * 4 + 3] = c8(pt.snowCover);
        buildSnow[k] = c8(pt.snowShare);
      }
      rows++;
    }
    const ms = performance.now() - t0;
    stats.worstStepMs = Math.max(stats.worstStepMs, ms); stats.buildMs += ms;
    if (row >= N) {
      // finished: it becomes the new picture; the one shown so far becomes the old one, and fades out
      const next = 1 - cur;
      cov[next].image.data.set(build); cov[next].needsUpdate = true; snowShare[next].set(buildSnow);
      cur = next;
      uniforms.uCovA.value = cov[1 - cur]; uniforms.uCovB.value = cov[cur];
      fade = 0; stats.builds++; stats.lastBuildT = buildT; stats.rowsLast = N;
    }
  }
  function start(t) { row = 0; buildT = t; stats.buildMs = 0; }

  return {
    uniforms, meshes, stats, ready: noiseReady,
    get deckY() { return deckY; },
    get building() { return row < N; },
    /** Share the sky's numbers with the clouds (js/sky.js env + its uniforms). */
    bindSky(env, skyUniforms) {
      const u = marchMat.uniforms;
      for (const k of ['uSunDir', 'uSunCol', 'uSunClear', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun', 'uZenith', 'uHorizon', 'uSkyFx', 'uMoonDir', 'uMoonCol', 'uFog']) u[k].value = env[k];
      u.uHazeDensity = skyUniforms.uHazeDensity; u.uHazeFall = skyUniforms.uHazeFall;
    },
    setQuality(next) {
      q = Q[next] ? next : 'medium';
      uniforms.uCloudP.value.w = q === 'low' ? 0 : 1;
      stats.volume.quality = q; stats.volume.steps = Q[q].steps; stats.volume.light = Q[q].light;
      rtW = 0;            // (a new size: the small picture is made again)
    },
    get quality() { return q; },
    setWeather(fn) { weatherFn = fn; },
    /** A new picture for weather time t (hours). now: the whole picture at once (tools, a picked kind, the first one). */
    refresh(t, now = false) {
      if (!weatherFn) return;
      wantT = t;
      if (row >= N || now) start(t);
      if (now) { while (row < N) step(1e9); fade = 1; uniforms.uCovA.value = cov[cur]; }
    },
    /** The cloud base's drop (heavy rain: the base comes down). */
    setDeckDrop(m) { deckTarget = deck0 - m; },
    update(camera, dt, { wind = null, slice = 0.6 } = {}) {
      // a picture asked for while one was being built: start it when this one is done
      if (row < N) step(slice);
      else if (wantT != null && wantT !== buildT && weatherFn) start(wantT);
      if (fade < 1) { fade = Math.min(1, fade + dt / 1.2); }
      uniforms.uCovDom.value.w = fade * fade * (3 - 2 * fade);
      // drift with the ONE wind (the clouds sail faster than the gusts in the grass)
      if (wind) { const v = 6 + 26 * (wind.strength || 0); uniforms.uCloudP.value.x -= (wind.dirX || 0) * v * dt; uniforms.uCloudP.value.y -= (wind.dirZ || 0) * v * dt; }
      deckY += (deckTarget - deckY) * Math.min(1, dt * 0.6);
      uniforms.uCloudP.value.z = deckY; stats.deckY = Math.round(deckY);
    },
    /** The picture's numbers at a point (the newest finished picture, bilinear): { cloud, precip, wet, snowCover, snowShare }. */
    sample(x, z, out = {}) {
      const fx = Math.max(0, Math.min(N - 1.001, (x - dom.x0) / dom.size * N - 0.5)), fz = Math.max(0, Math.min(N - 1.001, (z - dom.z0) / dom.size * N - 0.5));
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, D = cov[cur].image.data, Sn = snowShare[cur];
      const at = (c, arr = D, stride = 4) => { const k = j * N + i; const a = arr[k * stride + c], b = arr[(k + 1) * stride + c], cc = arr[(k + N) * stride + c], d = arr[(k + N + 1) * stride + c]; return ((a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + d * u) * v) / 255; };
      out.cloud = at(0); out.precip = at(1); out.wet = at(2); out.snowCover = at(3); out.snowShare = at(0, Sn, 1);
      return out;
    },
    picture() { return { data: cov[cur].image.data, snow: snowShare[cur], n: N, ...dom }; },
  };
}
