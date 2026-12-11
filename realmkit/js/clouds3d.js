// Realm Kit W5 — the clouds: a deck of cloud over the realm drawn from the weather (js/weather.js), its shadows on the
// ground, and the weather's picture every other part reads (2026-12-10).
//
//   const clouds = createClouds({ THREE, scene, realm, quality, look })
//   clouds.uniforms          { uCN, uCovA, uCovB, uCovDom, uCloudP } — shared with the sky dome and the ground (cloud shadows,
//                            wet ground, lying snow)
//   clouds.setQuality('low' | 'medium' | 'high')   Low: one thin deck, two noise reads, no light through it; Medium: the
//                            light through the cloud toward the sun; High: a second deck 900 m above the first (depth)
//   clouds.setWeather(fn)    fn(x, z, out) fills { cloud, precip, wet, snowCover, snowShare, lightning } for a point —
//                            the live model or a picked kind; the picture is worked out again from it, a few rows a frame
//   clouds.refresh(now)      ask for a new picture (the clock moved, the weather changed); now = all at once (tools)
//   clouds.update(camera, dt, { wind })   every frame: the deck follows the camera, drifts with the ONE wind, the new
//                            picture fades in when it is finished
//   clouds.sample(x, z)      the picture's numbers at a point (CPU copy: the dome's cover round the camera, the map)
//   clouds.picture()         { data: Uint8Array RGBA (cloud, precip, wet, snow cover), snow: Uint8Array, n, x0, z0, size } (the map)
//   clouds.deckY, clouds.meshes, clouds.stats
//
// THE PICTURE: an n × n RGBA texture over three realms square (the realm in the middle): R cloud cover, G precipitation,
// B how wet the ground is, A lying snow. Two of them: the shaders mix the old into the new over a second when a new one is
// finished, so the weather never jumps on screen. Building one costs ~n² weather samples (n 96, Low 64), done a few rows a
// frame (at most ~0.6 ms of a frame; ~0.35 ms on Low) — never a step over a frame's budget.
// THE DECK: a wide plane of quads at the cloud height (the realm's land + 1.6 km, lower in rain) centred under the camera,
// its cloud shaped per pixel from a tiling noise picture thresholded by the cover (more cover → more of the noise is
// cloud), lit Planet Kit M6's painterly way (sunlit tops, grey-blue undersides, silver edges, rose and gold at dusk, the
// moon at night — never black), faded into the sky's own colour at its far edge, hazed like everything else.
import { AIR_GLSL, SKY_GLSL, CLOUD_PARS_GLSL } from './groundmat.js';
export { CLOUD_PARS_GLSL };

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uLayer;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += uLayer;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}
${SKY_GLSL}
${CLOUD_PARS_GLSL}
uniform float uLayer; uniform float uReach; uniform float uLight;
varying vec3 vWorld;
void main() {
  #include <logdepthbuf_fragment>
  vec2 xz = vWorld.xz + vec2(uLayer * 0.7, -uLayer * 1.3);
  vec4 cv = coverAt(xz);
  float cov = cv.r * (uLayer > 0.0 ? 0.75 : 1.0);
  if (cov < 0.02) discard;
  float d = cloudDensity(xz, cov, uCloudP.w);
  vec3 rel = vWorld - uCamPos;
  float dist = length(rel), hd = length(rel.xz);
  // faded out at the deck's far edge (the dome's overcast carries on), and close to the camera (fly through it)
  float a = d * (1.0 - smoothstep(uReach * 0.55, uReach * 0.95, hd)) * smoothstep(40.0, 600.0, dist);
  // seen edge-on from about its own height a flat deck would be a hard band across the view: there it thins out and
  // the sky's own overcast shows through (a real deck is a kilometre of heaps, not a sheet)
  float camNear = 1.0 - smoothstep(20.0, 150.0, abs(uCamPos.y - uCloudP.z));
  a *= smoothstep(0.004, 0.03 + 0.22 * camNear, abs(rel.y) / max(dist, 1.0));
  if (a < 0.004) discard;
  vec3 V = rel / max(dist, 1e-3);
  float below = step(uCamPos.y, vWorld.y);
  // light: how much cloud lies toward the sun (Medium / High), thin edges let it through
  float d2 = uLight > 0.5 ? cloudDensity(xz + uSunDir.xz / max(uSunDir.y, 0.2) * 420.0, cov, 0.0) : d * 0.7;
  float lit = exp(-d2 * 2.3);
  float thin = 1.0 - smoothstep(0.1, 0.55, d);
  float sunUp = uSunDir.y;
  float dusk = smoothstep(0.38, 0.06, sunUp) * smoothstep(-0.13, 0.0, sunUp);
  float under = mix(0.5 + 0.3 * thin, 0.95 + 0.25 * thin, dusk);
  vec3 col = uSunClear * (0.25 + 0.75 * lit) * mix(1.0, under, below);
  // a bright rim where the sun shines through the edges toward the eye (silver lining; gold at dusk)
  col += uSunClear * thin * pow(max(dot(V, uSunDir), 0.0), 6.0) * (0.8 + 0.8 * dusk);
  // sky fill: the sky's own light (blue by day, slate under an overcast), a rose-violet shade at dusk
  col += mix(uSkyCol * mix(1.05, 0.62, below), vec3(0.62, 0.42, 0.55) * length(uSkyCol), dusk * 0.5);
  // a thick cloud's base is darker than the sky round it (slate blue-grey, never black), its edges bright
  col *= 1.0 - 0.32 * smoothstep(0.35, 1.0, d) * below * (1.0 - dusk * 0.5);
  // rain: heavy bottoms darker (still slate blue, never black); a lightning flash lights them from inside
  col *= 1.0 - 0.55 * cv.g * below * (1.0 - thin * 0.5);
  col += vec3(0.5, 0.55, 0.75) * uSkyFx.w * (0.5 + cv.g);
  // night: blue-grey, the thin edges silver round the moon
  float nightK = uSkyFx.z;
  col += nightK * (vec3(0.022, 0.03, 0.06) * (0.6 + 0.6 * thin) + uMoonCol * 0.6 * (0.35 + 0.4 * thin + thin * 2.4 * pow(max(dot(V, uMoonDir), 0.0), 10.0)));
  // seen from above, a deck is never one flat sheet: heaps stand brighter, the hollows between them sink a little darker
  // and bluer (Planet Kit M6's relief; one more read, only when the camera is above the deck)
  if (below < 0.5) { float heap = texture2D(uCN, (xz + uCloudP.xy) / 2400.0 + 0.13).b * 0.6 + texture2D(uCN, (xz + uCloudP.xy) / 7000.0 + 0.51).g * 0.4; col *= mix(vec3(0.74, 0.79, 0.9), vec3(1.1), smoothstep(0.25, 0.75, heap)); }
  // far away it becomes the sky behind it (the deck ends where the dome's overcast carries on)
  col = applyAir(col * 0.92, vWorld);
  col = mix(col, skyAt(V), smoothstep(uReach * 0.2, uReach * 0.9, hd) * 0.85);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ a tiling noise picture (made once, ~10 ms)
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
  // the deck's height: the realm's land (its middle height) + 1.6 km, 1.5–3.2 km (the highest peaks stand through it)
  const G = realm.world?.G;
  let base = 300;
  if (G) { const hs = []; for (let k = 0; k < G.length; k += 97) if (G[k] > 0) hs.push(G[k]); hs.sort((a, b) => a - b); base = hs.length ? hs[Math.floor(hs.length * 0.6)] : 300; }
  const deck0 = Math.max(1500, Math.min(3200, base + 1600));
  uniforms.uCloudP.value.z = deck0;

  // the deck: a square of 64 × 64 quads, 2 × REACH across, centred under the camera (snapped, so it does not swim)
  const REACH = 60000;
  const geo = new THREE.PlaneGeometry(2 * REACH, 2 * REACH, 64, 64); geo.rotateX(-Math.PI / 2);
  const mkMat = (layer, light) => new THREE.ShaderMaterial({
    name: 'realm clouds', vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    uniforms: { ...uniforms, uLayer: { value: layer }, uReach: { value: REACH }, uLight: { value: light },
      // the sky's numbers (js/sky.js env) — set by bindSky
      uSunDir: { value: null }, uSunCol: { value: null }, uSunClear: { value: null }, uSkyCol: { value: null }, uGroundCol: { value: null }, uHazeCol: { value: null }, uHazeSun: { value: null },
      uHazeDensity: { value: 0 }, uHazeFall: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uFog: { value: null },
      uZenith: { value: null }, uHorizon: { value: null }, uSkyFx: { value: null }, uMoonDir: { value: null }, uMoonCol: { value: null } },
  });
  const meshes = [new THREE.Mesh(geo, mkMat(0, quality === 'low' ? 0 : 1)), new THREE.Mesh(geo, mkMat(900, 1))];
  meshes.forEach((m, i) => { m.name = i ? 'clouds (high deck)' : 'clouds'; m.frustumCulled = false; m.renderOrder = 10; scene.add(m); });
  let q = quality;
  const stats = { n: N, deckY: deck0, builds: 0, rowsLast: 0, buildMs: 0, worstStepMs: 0, lastBuildT: null };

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
    uniforms, meshes, stats,
    get deckY() { return deckY; },
    get building() { return row < N; },
    /** Share the sky's numbers with the deck (js/sky.js env + its uniforms). */
    bindSky(env, skyUniforms) {
      for (const m of meshes) {
        const u = m.material.uniforms;
        for (const k of ['uSunDir', 'uSunCol', 'uSunClear', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun', 'uZenith', 'uHorizon', 'uSkyFx', 'uMoonDir', 'uMoonCol', 'uFog']) u[k].value = env[k];
        u.uHazeDensity = skyUniforms.uHazeDensity; u.uHazeFall = skyUniforms.uHazeFall;
      }
    },
    setQuality(next) {
      q = next;
      uniforms.uCloudP.value.w = q === 'low' ? 0 : 1;
      meshes[0].material.uniforms.uLight.value = q === 'low' ? 0 : 1;
      meshes[1].visible = q === 'high';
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
    /** The deck's height (lower in heavy rain: the cloud base comes down). */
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
      const P = camera.position;
      for (const m of meshes) {
        m.position.set(Math.round(P.x / 1000) * 1000, deckY, Math.round(P.z / 1000) * 1000);
        m.material.uniforms.uCamPos.value.copy(P);
      }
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
