// Planet Kit — the review page: one planet and its moon, a free-flight camera from 2 m to 30,000 km, no loading
// screens after the first one. window.planetEye lets tests (and Claude) drive and measure it.
import * as THREE from 'three';
import { BODIES } from './data.js';
import { makePlanetGen } from './planetgen.js';
import { makeMoonGen } from './moongen.js';
import { createPool } from './pool.js';
import { createTerrain, terrainMaterial, detailTexture } from './terrain.js';
import { atmoUniforms, updateAtmo } from './atmosphere.js';
import { createSky, createStars, createClouds } from './sky.js';
import { createFlyCam, MIN_ALT, MAX_ALT } from './camera.js';
import { TIERS, pickTier } from './tiers.js';
import { findSpot } from './spot.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { createStick, freshTouchReset } from '../../uikit/js/touch.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const errors = [];
addEventListener('error', e => errors.push(String(e.message || e)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.message || e.reason)));

const tierId = pickTier(location.search);
const tier = TIERS[tierId];
const P = BODIES.planet, M = BODIES.moon;
const planetGen = makePlanetGen(P), moonGen = makeMoonGen(M);

// ---------------------------------------------------------------- renderer, scene, camera
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierId !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance', alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, tier.pixelRatio));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 1);
renderer.info.autoReset = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6e7);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- the world
const pool = createPool(tier.workers);
const atmo = atmoUniforms(P);
const detail = detailTexture();
const planetMat = terrainMaterial({ atmo, tier, body: P, detail });
const moonMat = terrainMaterial({ atmo, tier, body: M, detail });
const planet = createTerrain({ body: P, gen: planetGen, tier, pool, material: planetMat, scene, name: 'planet' });
const moon = createTerrain({ body: M, gen: moonGen, tier, pool, material: moonMat, scene, name: 'moon' });
moon.group.traverse(o => { o.renderOrder = -20; });
moonMat.depthWrite = false;
moonMat.uniforms.uSunLight.value = 9;  // painterly: a moon that still reads in a day sky (the air dims what is behind it)            // the moon is always far behind everything: the sky pass may draw over it
const sky = createSky({ atmo, tier });
scene.add(sky.mesh);
const stars = createStars({ count: tier.stars });
scene.add(stars);
const clouds = createClouds({ atmo, tier, body: P });
scene.add(clouds.group);

const fly = createFlyCam({ gen: planetGen, camera });
const S = fly.state;

// ---------------------------------------------------------------- sun, moon, the starting spot
const spot = findSpot(planetGen, P.seed);
let sunDir = new THREE.Vector3(), hour = 16.5, cover = P.clouds.cover;
const spotFrame = fly.frame(spot.dir.map(v => v * P.radius));
function sunAt(h) {
  const m = new THREE.Vector3(spot.dir[0], 0, spot.dir[2]).normalize();
  const east = new THREE.Vector3(0, 1, 0).cross(m).normalize();
  const H = (h - 12) / 24 * Math.PI * 2, dec = 0.2;
  return m.multiplyScalar(Math.cos(H) * Math.cos(dec)).add(east.multiplyScalar(-Math.sin(H) * Math.cos(dec))).add(new THREE.Vector3(0, Math.sin(dec), 0)).normalize();
}
sunDir.copy(sunAt(hour));
// the moon: low in the eastern sky of the starting spot, opposite the evening sun (a near-full moon)
const moonPos = (() => {
  const s = sunAt(16.5), up = new THREE.Vector3(...spotFrame.up);
  const away = s.clone().negate();
  const d = away.addScaledVector(up, 0.55).normalize();
  return d.multiplyScalar(M.orbit.distance).toArray();
})();

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', e => { if (e.target.closest('input, select, textarea')) return; keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let drag = null;
const pointers = new Map();
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY }; stopAuto(); });
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  if (pointers.size === 2) {                                   // pinch = height
    const [a, b] = [...pointers.values()];
    const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const [c, d] = [...pointers.values()];
    const d1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
    if (d0 > 0 && d1 > 0) fly.setAlt(S.alt * (d0 / d1) ** 2.2);
    return;
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  const k = 0.0042 * (55 / 60);
  S.heading += (e.clientX - prev[0]) * k;
  S.pitch = Math.max(-1.55, Math.min(1.45, S.pitch - (e.clientY - prev[1]) * k));
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { pointers.delete(e.pointerId); if (!pointers.size) drag = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); stopAuto(); fly.setAlt(S.alt * Math.pow(1.0018, e.deltaY)); }, { passive: false });
let stickV = [0, 0];
const stickEl = $('stick');
const stick = createStick(stickEl, { radius: 48, dead: 0.12, onMove: (x, y) => { stickV = [x, y]; if (x || y) stopAuto(); } });
freshTouchReset(document.body, () => stick.reset());

// ---------------------------------------------------------------- the altitude slider (log scale 2 m … 30,000 km)
const LMIN = Math.log(2), LMAX = Math.log(MAX_ALT);
const sliderToAlt = v => Math.exp(LMIN + (LMAX - LMIN) * v / 1000);
const altToSlider = a => Math.round((Math.log(Math.max(2, a)) - LMIN) / (LMAX - LMIN) * 1000);
$('alt-slider').addEventListener('input', e => { stopAuto(); fly.setAlt(sliderToAlt(Number(e.target.value))); });
$('hour').addEventListener('input', e => { hour = Number(e.target.value); sunDir.copy(sunAt(hour)); showSky(); });
$('cover').addEventListener('input', e => { cover = Number(e.target.value); showSky(); });
function showSky() {
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  $('hour-read').textContent = `${String(h % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  $('cover-read').textContent = `${Math.round(cover * 100)}%`;
}
showSky();
for (const b of document.querySelectorAll('#quality button')) {
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(b.dataset.q === tierId));
  b.addEventListener('click', () => {
    try { localStorage.setItem('planetkit.quality', b.dataset.q); } catch { /* private mode */ }
    const u = new URL(location.href); u.searchParams.set('quality', b.dataset.q); location.href = u.toString();
  });
}
const panel = $('panel');
if (matchMedia('(max-width: 640px)').matches) { panel.classList.add('closed'); $('panel-toggle').setAttribute('aria-expanded', 'false'); }
$('panel-toggle').addEventListener('click', () => {
  const closed = panel.classList.toggle('closed');
  $('panel-toggle').setAttribute('aria-expanded', String(!closed));
});

// ---------------------------------------------------------------- automatic flights (descend / climb / sweep)
let auto = null;
function stopAuto() { if (auto && !auto.locked) auto = null; }
/** Fly the height from where it is to `to` over `secs`, the view tilting from `p0` to `p1` (radians). */
function flyTo(to, secs, { p0 = S.pitch, p1 = S.pitch, locked = false } = {}) {
  return new Promise(res => { auto = { from: S.alt, to, t: 0, secs, p0, p1, res, locked }; });
}
function stepAuto(dt) {
  if (!auto) return;
  auto.t += dt;
  const k = Math.min(1, auto.t / auto.secs), e = k * k * (3 - 2 * k);
  fly.setAlt(Math.exp(Math.log(auto.from) + (Math.log(auto.to) - Math.log(auto.from)) * e));
  S.pitch = auto.p0 + (auto.p1 - auto.p0) * e;
  if (k >= 1) { const r = auto.res; auto = null; r(); }
}
$('go-down').addEventListener('click', () => flyTo(2, 45, { p1: -0.12 }));
$('go-up').addEventListener('click', () => flyTo(350000, 30, { p1: -0.35 }));
$('go-moon').addEventListener('click', () => {
  const d = fly.look(), up = fly.frame().up;
  const m = moonPos.map((v, k) => v - S.pos[k]); const l = Math.hypot(...m); const md = m.map(v => v / l);
  const { north, east } = fly.frame();
  const sp = md[0] * up[0] + md[1] * up[1] + md[2] * up[2];
  S.pitch = Math.asin(Math.max(-1, Math.min(1, sp)));
  S.heading = Math.atan2(md[0] * east[0] + md[1] * east[1] + md[2] * east[2], md[0] * north[0] + md[1] * north[1] + md[2] * north[2]);
  void d;
});
let spotSeed = 0;
$('go-spot').addEventListener('click', () => {
  const s = findSpot(planetGen, P.seed + (++spotSeed) * 7919);
  fly.place(s.dir, S.alt);
});

// ---------------------------------------------------------------- frame loop
const clock = { last: performance.now(), t: 0 };
const frames = [];                 // [{ dt, work }]
let measuring = false, syncPx = new Uint8Array(4);
let paused = false;
function update(dt) {
  // keys / stick
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6 : 1;
  const speed = Math.max(4, S.alt * 0.9) * fast;
  let f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) - stickV[1];
  let r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stickV[0];
  if (f || r) { stopAuto(); fly.travel(f * speed * dt, r * speed * dt); }
  const v = (keys.has('KeyE') || keys.has('PageUp') ? 1 : 0) - (keys.has('KeyQ') || keys.has('PageDown') ? 1 : 0);
  if (v) { stopAuto(); fly.setAlt(S.alt * Math.exp(v * dt * 1.4 * (fast > 1 ? 2 : 1))); }
  const turn = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), tilt = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  S.heading += turn * dt * 1.2; S.pitch = Math.max(-1.55, Math.min(1.45, S.pitch + tilt * dt * 1.0));
  stepAuto(dt);
  fly.clampGround();
  fly.apply();
}
function place(stream = true) {
  const cam = S.pos;
  updateAtmo(atmo, cam, sunDir);
  const t = clock.t;
  planet.update(cam, [-cam[0], -cam[1], -cam[2]], t, { stream });
  const mc = [cam[0] - moonPos[0], cam[1] - moonPos[1], cam[2] - moonPos[2]];
  moon.update(mc, [-mc[0], -mc[1], -mc[2]], t, { stream });
  sky.update(camera, [-mc[0], -mc[1], -mc[2]], M.radius);
  clouds.update(cam, t, cover);
  stars.material.uniforms.uPx.value = renderer.getPixelRatio();
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - clock.last) / 1000); clock.last = now;
  if (paused) return;
  clock.t += dt;
  const t0 = performance.now();
  update(dt);
  place();
  renderer.render(scene, camera);
  if (measuring) renderer.getContext().readPixels(0, 0, 1, 1, 0x1908, 0x1401, syncPx);   // wait for the GPU: honest frame cost
  const work = performance.now() - t0;
  frames.push({ dt: dt * 1000, work }); if (frames.length > 600) frames.shift();
  hud(now);
}
let lastHud = 0;
function altText(a) {
  if (a < 1000) return `${fmt(Math.round(a), { decimals: 0 })} m`;
  if (a < 100000) return `${fmt(a / 1000, { decimals: 1 })} km`;
  return `${fmt(Math.round(a / 1000), { decimals: 0 })} km`;
}
function hud(now) {
  if (now - lastHud < 200) return; lastHud = now;
  $('alt').textContent = altText(S.alt);
  const ground = S.ground;
  $('alt-sub').textContent = S.alt > 70000 ? 'above the air' : `ground ${fmt(Math.round(ground), { decimals: 0 })} m above the sea`;
  const sl = $('alt-slider'); if (document.activeElement !== sl) sl.value = altToSlider(S.alt);
  const st = stats();
  $('stats').innerHTML = [
    ['Frame', `${fmt(st.frameMs, { decimals: 1 })} ms · ${fmt(st.fps, { decimals: 0 })} a second`],
    ['Ground pieces', `${fmt(st.drawn, { decimals: 0 })} drawn · ${fmt(st.ready, { decimals: 0 })} kept`],
    ['Finest piece', `${fmt(st.finest, { decimals: 1 })} m between points`],
    ['Triangles', fmt(st.tris, { decimals: 0 })],
    ['Draw calls', fmt(st.calls, { decimals: 0 })],
    ['Still building', st.building ? fmt(st.building, { decimals: 0 }) : 'nothing'],
    ['Quality', TIERS[tierId].label],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}
function stats() {
  const n = frames.slice(-90);
  const dts = n.map(f => f.dt).sort((a, b) => a - b), works = n.map(f => f.work).sort((a, b) => a - b);
  const avg = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const p95 = a => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * 0.95))] : 0);
  return {
    fps: 1000 / Math.max(1, avg(dts)), frameMs: avg(dts), frameP95: p95(dts), workMs: avg(works), workP95: p95(works),
    drawn: planet.stat.drawn + moon.stat.drawn, ready: planet.stat.ready + moon.stat.ready,
    finest: P.radius * Math.PI / 2 / 2 ** planet.stat.maxLevel / tier.N, level: planet.stat.maxLevel,
    tris: renderer.info.render.triangles, calls: renderer.info.render.calls,
    building: planet.stat.pending + moon.stat.pending + planet.stat.urgent,
  };
}

// ---------------------------------------------------------------- start: build the first view, warm the shaders, then show
async function start() {
  const bar = $('prep-bar'), txt = $('prep-text');
  await pool.ready;
  fly.place(spot.dir, 350000);
  S.heading = spot.heading; S.pitch = -0.32;
  fly.apply();
  // stream the first view behind the cover (frames drawn here also build every shader once)
  const t0 = performance.now();
  for (;;) {
    place(); renderer.render(scene, camera);
    const done = planet.settled() && moon.settled();
    bar.style.width = `${Math.min(95, planet.stat.ready / 3)}%`;
    if (done || performance.now() - t0 > 30000) break;
    await new Promise(r => setTimeout(r, 30));
  }
  txt.textContent = 'Warming up the shaders…';
  const warm = new THREE.Group();
  for (const t of [planet, moon]) { const m = t.warmMesh(); if (m) warm.add(m.clone()); }
  warm.add(sky.mesh.clone(), stars.clone(), ...clouds.layers.map(l => l.clone()));
  await warmShaders(renderer, warm, { camera, scene, into: ['screen'], shadows: false });
  bar.style.width = '100%';
  $('prep').classList.add('gone');
  setTimeout(() => $('prep').hidden = true, 700);
  ready = true;
  requestAnimationFrame(frame);
}
let ready = false;
start().catch(e => { errors.push(String(e?.stack || e)); $('prep-text').textContent = 'The planet could not be prepared on this device.'; console.error(e); });

// ---------------------------------------------------------------- window.planetEye: tests and Claude drive it
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
async function settle(timeout = 60000) {
  const t0 = performance.now(); let calm = 0;
  while (performance.now() - t0 < timeout) {
    await nextFrame();
    if (planet.settled() && moon.settled()) { if (++calm >= 6) return true; } else calm = 0;
  }
  return false;
}
window.planetEye = {
  get ready() { return ready; },
  errors,
  tier: tierId,
  state: () => ({ alt: S.alt, ground: S.ground, heading: S.heading, pitch: S.pitch, hour, cover, ...stats(), settled: planet.settled() && moon.settled() }),
  /** Jump: { alt, pitch, heading, hour, cover, spot } (radians for angles). */
  view(o = {}) {
    auto = null;
    if (o.spot != null) fly.place(findSpot(planetGen, P.seed + o.spot * 7919).dir, o.alt ?? S.alt);
    if (o.alt != null) fly.setAlt(o.alt);
    if (o.pitch != null) S.pitch = o.pitch;
    if (o.heading != null) S.heading = o.heading;
    if (o.hour != null) { hour = o.hour; sunDir.copy(sunAt(hour)); }
    if (o.cover != null) cover = o.cover;
    $('hour').value = hour; $('cover').value = cover;
    showSky();
    fly.apply();
  },
  settle,
  /** Look knobs for tuning by eye: { haze, sat, sun, amb, exposure, clouds: false } (ground material + renderer). */
  tune(o = {}) {
    const u = planetMat.uniforms;
    if (o.haze != null) u.uHaze.value = o.haze;
    if (o.sat != null) u.uSat.value = o.sat;
    if (o.sun != null) u.uSunLight.value = o.sun;
    if (o.amb != null) u.uAmbL.value = o.amb;
    if (o.exposure != null) renderer.toneMappingExposure = o.exposure;
    if (o.clouds != null) clouds.group.visible = o.clouds;
    return { haze: u.uHaze.value, sat: u.uSat.value, sun: u.uSunLight.value, amb: u.uAmbL.value, exposure: renderer.toneMappingExposure };
  },
  /** What the ground streaming is doing (for tests and debugging). */
  debug: () => ({ planet: { ...planet.stat, wants: planet.wants().slice(0, 6) }, moon: { ...moon.stat } }),
  flyTo: (alt, secs, o) => flyTo(alt, secs, { ...o, locked: true }),
  /** Frame times over `secs` seconds with the GPU waited on each frame (honest per-frame cost). */
  async measure(secs = 3) {
    measuring = true; frames.length = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < secs * 1000) await nextFrame();
    measuring = false;
    const n = frames.slice(5);
    const w = n.map(f => f.work).sort((a, b) => a - b), d = n.map(f => f.dt).sort((a, b) => a - b);
    const avg = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    return { frames: n.length, workMs: avg(w), workP95: w[Math.floor(w.length * 0.95)] || 0, workMax: w[w.length - 1] || 0, frameMs: avg(d), frameP95: d[Math.floor(d.length * 0.95)] || 0, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, drawn: planet.stat.drawn + moon.stat.drawn, level: planet.stat.maxLevel };
  },
  /**
   * Pop detector: move the height in small steps from `from` to `to`, wait until the ground is built at each step,
   * and compare each picture with the one before (a tiny grey copy). A pop is a step that changes the picture far more
   * than its neighbours. Returns every step's change (0 … 1) and the worst spike.
   */
  async popScan({ from = 400000, to = 3, steps = 160, pitch = -0.25, w = 128, h = 72 } = {}) {
    paused = true;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const grab = () => { cx.drawImage(renderer.domElement, 0, 0, w, h); const d = cx.getImageData(0, 0, w, h).data; const g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; return g; };
    const diffs = []; let prev = null;
    S.pitch = pitch;
    for (let k = 0; k <= steps; k++) {
      const alt = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k / steps);
      fly.setAlt(alt); fly.apply();
      // build what this height needs (the camera stands still meanwhile, so this measures LOD changes, not streaming)
      for (let i = 0; i < 400; i++) { place(); if (planet.settled() && moon.settled()) break; await new Promise(r => setTimeout(r, 10)); }
      clock.t += 1;                                      // new patches finish their grow-in
      place(); renderer.render(scene, camera);
      const g = grab();
      if (prev) { let s = 0; for (let i = 0; i < g.length; i++) s += Math.abs(g[i] - prev[i]); diffs.push({ alt, d: s / g.length }); }
      prev = g;
    }
    paused = false;
    // a spike = a step changing the picture 3× more than the median of its 8 neighbours (and visibly: > 1%)
    let worst = { ratio: 0 };
    for (let i = 0; i < diffs.length; i++) {
      const nb = diffs.slice(Math.max(0, i - 4), i + 5).filter((_, j) => j !== Math.min(4, i)).map(x => x.d).sort((a, b) => a - b);
      const med = nb[Math.floor(nb.length / 2)] || 1e-6;
      const ratio = diffs[i].d / Math.max(med, 0.002);
      if (ratio > worst.ratio) worst = { ratio, alt: diffs[i].alt, d: diffs[i].d, median: med };
    }
    return { diffs, worst, pops: diffs.filter((x, i) => { const nb = diffs.slice(Math.max(0, i - 4), i + 5).map(y => y.d).sort((a, b) => a - b); return x.d > 0.01 && x.d > 3 * nb[Math.floor(nb.length / 2)]; }).length };
  },
  /**
   * Crack detector: draw the ground alone on a magenta background and count magenta pixels where the view ray hits
   * the planet (sea level or above — the ground is always there, so magenta = a hole).
   */
  async crackScan() {
    paused = true;
    const hide = [sky.mesh, stars, clouds.group, moon.group];
    for (const o of hide) o.visible = false;
    renderer.setClearColor(0xff00ff, 1);
    place(false); renderer.render(scene, camera);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    renderer.setClearColor(0x000000, 1);
    for (const o of hide) o.visible = true;
    moon.group.visible = true;
    paused = false;
    const inv = camera.projectionMatrixInverse, rot = camera.matrixWorld;
    const cam = S.pos, R = P.radius;
    const v = new THREE.Vector3();
    let holes = 0, onPlanet = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      v.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, 1).applyMatrix4(inv).transformDirection(rot);
      const b = cam[0] * v.x + cam[1] * v.y + cam[2] * v.z;
      const c = (Math.hypot(...cam) - R) * (Math.hypot(...cam) + R);
      const hits = b < 0 && b * b - c > 0;
      if (!hits) continue;
      onPlanet++;
      const i = (y * W + x) * 4;
      if (px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 200) holes++;
    }
    return { holes, onPlanet, w: W, h: H };
  },
};
