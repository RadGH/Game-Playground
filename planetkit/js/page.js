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
import { findSpot, launchSite } from './spot.js';
import { makePlanetPass } from './planetpass.js';
import { makeEnv } from './sim/env.js';
import { createNear } from './near.js';
import { createForest } from './forest.js';
import { createOnFoot } from './onfoot.js';
import { newShip } from './sim/ship.js';
import { createLakes } from './lakes.js';
import { createMulti } from './multi.js';
import { worldFingerprint } from './netcodec.js';
import { createCrossings } from './crossings.js';
import { createLines } from './lines.js';
import { nodeSize } from './sphere.js';
import { createWind } from '../../treekit/js/kit.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { createStick, freshTouchReset } from '../../uikit/js/touch.js';
import { createFlight, PHASE_WORDS, WARPS } from './flight.js';
import { createShipView } from './shipview.js';
import { createSea } from './sea.js';
import { createLandmarkDraw } from './landmarkdraw.js';
import { nameLandmarks } from './landmarks.js';
import { stageMenu } from '../../shared/tool-stage.js';
import { createLighting } from '../../shared/lighting.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const errors = [];
addEventListener('error', e => errors.push(String(e.message || e)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.message || e.reason)));

const tierId = pickTier(location.search);
// ?K=1.5&maxLevel=15&airSteps=4 … try a tier number without editing tiers.js (tuning by measurement)
const tier = { ...TIERS[tierId] };
for (const [k, v] of new URLSearchParams(location.search)) if (k in tier && k !== 'label' && Number.isFinite(Number(v))) tier[k] = Number(v);
const P = BODIES.planet, M = BODIES.moon;
const planetGen = makePlanetGen(P), moonGen = makeMoonGen(M);
// the planet pass: rivers, towns and roads, worked out once (the workers do the same) and carved into the ground
const pass = makePlanetPass(planetGen);
planetGen.setFeatures(pass);

// ---------------------------------------------------------------- renderer, scene, camera
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: tierId !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance', alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, tier.pixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 1);
renderer.info.autoReset = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6e7);
// the shared lighting (2026-12-27): AgX + look at the planet's own exposure (its sky, haze and night light are its own;
// no AO: the depth is logarithmic, from 0.1 m to the moon)
createLighting({ THREE, renderer, scene, camera, quality: tierId, coarse: matchMedia('(pointer: coarse)').matches }).tone({ exposure: 0.5 });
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
// the moon's faces are a third the size: two levels fewer give the same finest spacing as on the planet
const moon = createTerrain({ body: M, gen: moonGen, tier, pool, material: moonMat, scene, name: 'moon', finest: tier.maxLevel - Math.round(Math.log2(P.radius / M.radius)) });
moon.group.traverse(o => { o.renderOrder = -20; });
moonMat.depthWrite = false;
moonMat.uniforms.uSunLight.value = 9;  // painterly: a moon that still reads in a day sky (the air dims what is behind it)
// (seen from inside the air the moon is drawn first with no depth, so the sky pass can dim it; from space it is solid)
// half-size sky (?halfsky=1): built and measured in M3.5 — no gain here (the sky only fills what the ground leaves), so off
const sky = createSky({ atmo, tier, half: new URLSearchParams(location.search).get('halfsky') === '1' });
scene.add(sky.mesh);
const stars = createStars({ count: tier.stars });
scene.add(stars);
const clouds = createClouds({ atmo, tier, body: P });
scene.add(clouds.group);

const fly = createFlyCam({ gen: planetGen, camera });
const S = fly.state;

// ---------------------------------------------------------------- sun, moon, the starting spot
// the launch site: beside a riverside town near the equator (the moon's orbit plane)
const spot = launchSite(planetGen, pass) || findSpot(planetGen, P.seed, { maxLat: 0.06 });
pass.pads = [spot.dir];                                    // a clearing round the pad (the workers do the same)
let sunDir = new THREE.Vector3(), hour = 16.5, cover = P.clouds.cover;
const spotFrame = fly.frame(spot.dir.map(v => v * P.radius));
function sunAt(h) {
  const m = new THREE.Vector3(spot.dir[0], 0, spot.dir[2]).normalize();
  const east = new THREE.Vector3(0, 1, 0).cross(m).normalize();
  const H = (h - 12) / 24 * Math.PI * 2, dec = 0.2;
  return m.multiplyScalar(Math.cos(H) * Math.cos(dec)).add(east.multiplyScalar(-Math.sin(H) * Math.cos(dec))).add(new THREE.Vector3(0, Math.sin(dec), 0)).normalize();
}
sunDir.copy(sunAt(hour));
void spotFrame;
// ---------------------------------------------------------------- the flight: the ship, its sim, the moon on its orbit
const env = makeEnv(BODIES, planetGen, moonGen);         // ground + water (sea swell, rivers): the ship floats and bobs
const sys = env.sys;
const flight = createFlight({ env, site: spot });
let mode = 'ship';                       // 'ship' (chase camera), 'camera' (free flight) or 'walk' (on foot, M4)
let sunMoves = true;
const DAY_SECONDS = 1800;                // a whole day in 30 real minutes (owner 2026-12-04)
const moonNow = () => sys.moonState(flight.ship.t).pos;
const shipView = createShipView({ THREE, scene, quality: tierId });
const seaSky = new THREE.Color();
let lastSplash = null;
const sea = createSea({ THREE, scene, gen: planetGen, pool, tier: tierId });
const lakes = createLakes({ THREE, scene, gen: planetGen, tier: tierId });     // lakes near the camera (Water Kit)
// the near ground: Biome Kit planting + crowns further out (js/near.js), rivers and roads (js/lines.js)
const finest = nodeSize(P.radius, tier.maxLevel) / tier.N;
const wind = createWind({ strength: 0.3 });
const near = createNear({ THREE, scene, renderer, camera, gen: planetGen, pool, tier: tierId, spacing: finest, wind, atmo });
// forests from far away: canopy clumps 1–20 km out (js/forest.js); the ground paints the canopy beyond that
// (M7) the landmarks that are not plain ground: the great arch, the waterfall (the world plan's, when it is on)
const landmarks = planetGen.plan ? createLandmarkDraw({ THREE, scene, gen: planetGen }) : null;
// their names from Name Forge (display only: names never change the ground)
const namesReady = planetGen.plan ? Promise.all(['languages', 'concepts', 'patterns'].map(f => fetch('../namegen/data/' + f + '.json').then(r => r.json())))
  .then(async ([languages, concepts, patterns]) => { const { NameGen } = await import('../../namegen/js/namegen.js'); nameLandmarks(planetGen.plan, new NameGen({ languages, concepts, patterns })); })
  .catch(e => console.warn('planetkit names', e?.message || e)) : Promise.resolve();
const forest = createForest({ THREE, scene, gen: planetGen, pool, tier: tierId, atmo, near });
// bridges where roads cross rivers: chosen by the Net Kit, built from the House Kit (js/crossings.js)
let crossings = null;
const lines = createLines({ THREE, scene, gen: planetGen, tier: tierId, spacing: finest, crossings: { near: d => crossings?.near(d) || false, roadLevel: d => crossings?.roadLevel(d) ?? null, get version() { return crossings?.version ?? 0; } } });
// towns: House Kit towns near, painted blocks further out, night lights from orbit (js/towns.js)
let towns = null;
const townsReady = import('./towns.js').then(m => { towns = m.createTowns({ THREE, scene, gen: planetGen, quality: tierId, finestSpacing: finest }); crossings = createCrossings({ THREE, scene, gen: planetGen, quality: tierId, finestSpacing: finest, houseKit: towns.ready }); return towns; })
  .catch(e => { errors.push('towns: ' + (e?.message || e)); console.error('planetkit towns', e); return null; });   // the Water Kit's sea goes here once it has landed (js/sea.js)
// on foot (M4): the walker, its Tabard body (js/hero.js, loaded when there), a third-person camera
let hero = null;
const heroReady = import('./hero.js').then(async m => { const h = m.createHero({ THREE, scene, quality: tierId }); await h.ready; h.group.visible = false; hero = h; foot.hero = h; return h; })
  .catch(e => { console.warn('planetkit hero', e?.message || e); return null; });
const foot = createOnFoot({ THREE, scene, camera, fly, gen: planetGen, moonGen, BODIES, planet, moon, near, towns: () => towns, crossings: () => crossings, flight, quality: tierId, tier, hero: null, shipView });
const footIn = { look: [0, 0], zoom: 1, jumpQueued: false, runHeld: false };
// playing together (M5): rooms, the room's clock, the others' ships and travellers (js/multi.js, js/net.js)
let multi = null;
try {
  const fp = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, pass }).fp;   // pass: the planet pass built above (rivers / towns / roads checked too)
  const makeHero = async () => { const m = await import('./hero.js'); const h = m.createHero({ THREE, scene, quality: tierId === 'high' ? 'medium' : 'low' }); await h.ready; await h.warm(renderer, camera, scene); return h; };
  multi = createMulti({ THREE, scene, flight, foot, shipView, makeHero, quality: tierId, sys: flight.sys || env.sys, fingerprint: fp, el: { box: $('mp'), status: $('mp-status'), create: $('mp-create'), join: $('mp-join'), input: $('mp-code'), inRoom: $('mp-in'), outRoom: $('mp-out'), code: $('mp-codebig'), qr: $('mp-qr'), link: $('mp-link'), copy: $('mp-copy'), list: $('mp-list'), leave: $('mp-leave') } });
} catch (e) { console.warn('planetkit: playing together is not available', e?.message || e); }
let footAuto = null, footLog = null, lastLanded = null;
const localAxesOf = p => { const l = Math.hypot(...p), up = p.map(v => v / l); let n = [-up[1] * up[0], 1 - up[1] * up[1], -up[1] * up[2]]; const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl); return { up, north: n, east: [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]] }; };
const pathLine = (() => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(260 * 3), 3)); g.setDrawRange(0, 0);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.75, depthWrite: false }));
  l.frustumCulled = false; l.renderOrder = 12; l.visible = false; scene.add(l);
  return { line: l, next: 0, centre: [0, 0, 0] };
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
    if (d0 > 0 && d1 > 0) { if (mode === 'walk') footIn.zoom *= d0 / d1; else if (mode === 'ship') zoomShip((d0 / d1) ** 2.2); else fly.setAlt(S.alt * (d0 / d1) ** 2.2); }
    return;
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  const k = 0.0042 * (55 / 60);
  if (mode === 'walk') { footIn.look[0] += (e.clientX - prev[0]) * k; footIn.look[1] -= (e.clientY - prev[1]) * k; return; }
  if (mode === 'ship') {                                        // drag = look round the ship
    flight.cam.yaw += (e.clientX - prev[0]) * k;
    flight.cam.pitch = Math.max(-1.4, Math.min(1.5, flight.cam.pitch + (e.clientY - prev[1]) * k));
    return;
  }
  S.heading += (e.clientX - prev[0]) * k;
  S.pitch = Math.max(-1.55, Math.min(1.45, S.pitch - (e.clientY - prev[1]) * k));
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { pointers.delete(e.pointerId); if (!pointers.size) drag = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); stopAuto(); if (mode === 'walk') { footIn.zoom *= Math.pow(1.0015, e.deltaY); return; } if (mode === 'ship') zoomShip(Math.pow(1.0018, e.deltaY)); else fly.setAlt(S.alt * Math.pow(1.0018, e.deltaY)); }, { passive: false });
function zoomShip(f) { flight.cam.dist = Math.max(9, Math.min(2.5e7, flight.cam.dist * f)); }
let stickV = [0, 0];
const stickEl = $('stick');
const stick = createStick(stickEl, { radius: 48, dead: 0.12, onMove: (x, y) => { stickV = [x, y]; if (x || y) stopAuto(); } });
freshTouchReset(document.body, () => stick.reset());

// ---------------------------------------------------------------- the altitude slider (log scale 2 m … 30,000 km)
const LMIN = Math.log(2), LMAX = Math.log(MAX_ALT);
const sliderToAlt = v => Math.exp(LMIN + (LMAX - LMIN) * v / 1000);
const altToSlider = a => Math.round((Math.log(Math.max(2, a)) - LMIN) / (LMAX - LMIN) * 1000);
$('alt-slider').addEventListener('input', e => { stopAuto(); setMode('camera'); fly.setAlt(sliderToAlt(Number(e.target.value))); });
$('hour').addEventListener('input', e => { hour = Number(e.target.value); sunDir.copy(sunAt(hour)); showSky(); });
$('sun-moves').addEventListener('change', e => { sunMoves = e.target.checked; });
$('cover').addEventListener('input', e => { cover = Number(e.target.value); showSky(); });
function showSky() {
  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  $('hour-read').textContent = `${String(h % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  $('cover-read').textContent = `${Math.round(cover * 100)}%`;
}
showSky();
// T3: the same choice in the header's ☰ (shared/tool-stage.js stageMenu) + Full screen
stageMenu({ quality: { value: () => tierId, pick: id => document.querySelector(`#quality button[data-q="${id}"]`)?.click(), note: 'Sharper and further, or faster. The planet is made again.' } });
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

// ---------------------------------------------------------------- the ship: mode, autopilot, time, touch controls
function setMode(m) {
  if (m !== 'walk' && foot.busy) foot.finish();          // left walking mid step-out / boarding: end it at once
  mode = m;
  for (const b of document.querySelectorAll('#mode button')) { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.dataset.mode === m)); }
  $('shiphud').classList.toggle('off', m !== 'ship');
  $('shipctl').classList.toggle('on', m === 'ship');
  $('walkctl').hidden = m !== 'walk';
  if (m === 'camera') {
    // the free camera starts where the chase camera was (over the planet); near the moon it starts above the launch site
    const l = Math.hypot(...S.pos);
    if (!(l > P.radius) || flight.ship.body === 'moon') fly.place(spot.dir, 2000);
    else fly.clampGround();
    fly.apply();
  }
}
for (const b of document.querySelectorAll('#mode button')) b.addEventListener('click', () => setMode(b.dataset.mode));
function footToggle() {
  if (mode === 'walk' && foot.canBoard()) foot.board(() => { setMode('ship'); multi?.event('boarded'); });   // walks in, the gangway closes, then the ship
  else if (mode === 'ship' && foot.canLeave()) { foot.leave(clock.t); setMode('walk'); multi?.event('left-ship'); }
}
$('foot-btn').addEventListener('click', footToggle);
addEventListener('keydown', e => { if (e.target.closest('input, select, textarea')) return; if (e.code === 'KeyF') footToggle(); if (e.code === 'Space' && mode === 'walk') footIn.jumpQueued = true; });
$('w-jump').addEventListener('pointerdown', e => { e.preventDefault(); footIn.jumpQueued = true; });
$('w-run').addEventListener('click', () => { footIn.runHeld = !footIn.runHeld; $('w-run').classList.toggle('on', footIn.runHeld); });
/** A controller on foot: left stick walks, right stick looks, A jumps, B steps out / boards, a trigger runs. */
let padPrev = {};
function padFoot() {
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!pad) return null;
  const dz = v => (Math.abs(v) < 0.18 ? 0 : v);
  const btn = i => !!pad.buttons[i]?.pressed;
  const out = { fwd: -dz(pad.axes[1] || 0), right: dz(pad.axes[0] || 0), lx: dz(pad.axes[2] || 0), ly: dz(pad.axes[3] || 0), run: btn(7) || btn(5) || btn(10), jump: btn(0) && !padPrev.a, toggle: btn(1) && !padPrev.b };
  padPrev = { a: btn(0), b: btn(1) };
  return out;
}
$('ap-orbit').addEventListener('click', () => { setMode('ship'); flight.startAutopilot('orbit'); });
$('ap-moon').addEventListener('click', () => { setMode('ship'); flight.startAutopilot('moon'); });
$('ap-land').addEventListener('click', () => { setMode('ship'); if (!flight.ship.landed) flight.startAutopilot('land'); });
$('ap-stop').addEventListener('click', () => { flight.stopAutopilot(); shipIn.throttle = 0; });
$('warp-up').addEventListener('click', () => flight.warpUp());
$('warp-down').addEventListener('click', () => flight.warpDown());
$('ship-reset').addEventListener('click', () => { multi?.event('reset'); flight.reset(); shipIn.throttle = 0; setMode('ship'); });
$('thr').addEventListener('input', e => { shipIn.throttle = Number(e.target.value); if (flight.autopilot) flight.stopAutopilot(); });
const liftBtn = $('lift-btn');
liftBtn.addEventListener('pointerdown', e => { e.preventDefault(); shipIn.liftHeld = 1; liftBtn.classList.add('on'); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) liftBtn.addEventListener(ev, () => { shipIn.liftHeld = 0; liftBtn.classList.remove('on'); });
$('steady-btn').addEventListener('click', () => $('steady-btn').classList.toggle('on', flight.toggleSteady()));
addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea') || mode !== 'ship') return;
  if (e.code === 'KeyT') $('steady-btn').classList.toggle('on', flight.toggleSteady());
  if (e.code === 'Period') flight.warpUp();
  if (e.code === 'Comma') flight.warpDown();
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
$('go-down').addEventListener('click', () => { setMode('camera'); flyTo(2, 45, { p1: -0.12 }); });
$('go-up').addEventListener('click', () => { setMode('camera'); flyTo(350000, 30, { p1: -0.35 }); });
$('go-moon').addEventListener('click', () => {
  const d = fly.look(), up = fly.frame().up;
  setMode('camera');
  const mp = moonNow();
  const m = mp.map((v, k) => v - S.pos[k]); const l = Math.hypot(...m); const md = m.map(v => v / l);
  const { north, east } = fly.frame();
  const sp = md[0] * up[0] + md[1] * up[1] + md[2] * up[2];
  S.pitch = Math.asin(Math.max(-1, Math.min(1, sp)));
  S.heading = Math.atan2(md[0] * east[0] + md[1] * east[1] + md[2] * east[2], md[0] * north[0] + md[1] * north[1] + md[2] * north[2]);
  void d;
});
let spotSeed = 0;
$('go-spot').addEventListener('click', () => {
  const s = findSpot(planetGen, P.seed + (++spotSeed) * 7919);
  setMode('camera');
  fly.place(s.dir, S.alt);
});

// ---------------------------------------------------------------- frame loop
const clock = { last: performance.now(), t: 0 };
const frames = [];                 // [{ dt, work }]
let measuring = false, syncPx = new Uint8Array(4);
let paused = false;
function pathWanted0() {
  if (mode !== 'ship' || flight.ship.landed) return false;
  const h = flight.hud();
  return (flight.altitude() > 20000 || flight.cam.dist > 3000) && h.pe > 0;
}
// ship controls held between frames
const shipIn = { throttle: 0, liftHeld: 0 };
function shipInput(dt) {
  const k = c => keys.has(c);
  if (k('ShiftLeft') || k('ShiftRight')) shipIn.throttle = Math.min(1, shipIn.throttle + dt * 0.8);
  if (k('ControlLeft') || k('ControlRight')) shipIn.throttle = Math.max(0, shipIn.throttle - dt * 0.8);
  if (k('KeyZ')) shipIn.throttle = 1;
  if (k('KeyX')) shipIn.throttle = 0;
  const pitch = (k('KeyS') ? 1 : 0) - (k('KeyW') ? 1 : 0) - stickV[1];
  const roll = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0) + stickV[0];
  const yaw = (k('KeyQ') ? 1 : 0) - (k('KeyE') ? 1 : 0);
  const lift = (k('Space') ? 1 : 0) - (k('KeyC') ? 1 : 0) + shipIn.liftHeld;
  const any = !!(pitch || roll || yaw || lift || k('KeyZ') || k('ShiftLeft') || k('ShiftRight'));
  return { pitch: Math.max(-1, Math.min(1, pitch)), roll: Math.max(-1, Math.min(1, roll)), yaw, lift: Math.max(-1, Math.min(1, lift)), throttle: shipIn.throttle, any };
}
let lastWarp = 1;
const _m4 = new THREE.Matrix4(), _v0 = new THREE.Vector3(), _vt = new THREE.Vector3(), _vu = new THREE.Vector3();
function update(dt) {
  // the day goes round on its own (a whole day in 30 real minutes), whatever the time speed-up
  if (sunMoves && !paused) { hour = (hour + dt * 24 / DAY_SECONDS) % 24; sunDir.copy(sunAt(hour)); }
  // the ship flies in every mode (time and the moon move on with it)
  const si = mode === 'ship' ? shipInput(dt) : { throttle: flight.ctl.throttle };
  if (flight.autopilot && !si.any) si.throttle = undefined;
  if (si.any && flight.autopilot) { flight.stopAutopilot(); shipIn.throttle = 0; si.throttle = 0; }
  lastWarp = flight.update(dt, si);
  if (mode === 'walk') {
    const k = c => keys.has(c), pad = padFoot();
    if (pad?.toggle) footToggle();
    const turn = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0), tilt = (k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0);
    const look = [footIn.look[0] + (turn + (pad?.lx || 0) * 1.6) * dt * 1.8, footIn.look[1] + (tilt - (pad?.ly || 0) * 1.2) * dt * 1.2];
    footIn.look = [0, 0];
    const inp = {
      fwd: Math.max(-1, Math.min(1, (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0) - stickV[1] + (pad?.fwd || 0))),
      right: Math.max(-1, Math.min(1, (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0) + stickV[0] + (pad?.right || 0))),
      run: k('ShiftLeft') || k('ShiftRight') || footIn.runHeld || !!pad?.run || Math.hypot(stickV[0], stickV[1]) > 0.92,
      jump: footIn.jumpQueued || !!pad?.jump, look, zoom: footIn.zoom,
    };
    footIn.jumpQueued = false; footIn.zoom = 1;
    // a scripted walk (planetEye.foot.walkTo): steer towards a spot, the camera following behind
    if (footAuto && foot.state) {
      const s = foot.state, A = localAxesOf(s.pos), tgt = footAuto.to.map(v => v * Math.hypot(...s.pos));
      const d = [tgt[0] - s.pos[0], tgt[1] - s.pos[1], tgt[2] - s.pos[2]], n = d[0] * A.north[0] + d[1] * A.north[1] + d[2] * A.north[2], e = d[0] * A.east[0] + d[1] * A.east[1] + d[2] * A.east[2];
      const yaw = Math.atan2(e, n);
      let dy = yaw - foot.cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); inp.look = [dy * Math.min(1, dt * 3), 0];
      const far = Math.hypot(n, e);
      inp.fwd = far > footAuto.near ? 1 : 0; inp.right = 0; inp.run = footAuto.run;
      // keep it going: if stuck (no progress for 1.5 s), slide sideways a little
      footAuto.t += dt; if (footAuto.t - footAuto.lastT > 1.5) { if (footAuto.lastFar - far < 0.5) inp.right = Math.sin(footAuto.t) > 0 ? 1 : -1; footAuto.lastT = footAuto.t; footAuto.lastFar = far; }
      if (far <= footAuto.near || footAuto.t > footAuto.max) { const r = footAuto.res, ok = far <= footAuto.near; footAuto = null; r({ reached: ok, far }); }
    }
    if (mode === 'walk') foot.update(dt, clock.t, inp);
    // the walk log for the tests: every metre, where the feet stand vs the drawn ground under them
    if (footLog && foot.state) {
      const s = foot.state, B = foot.bodies[foot.body];
      if (!footLog.last || Math.hypot(s.pos[0] - footLog.last[0], s.pos[1] - footLog.last[1], s.pos[2] - footLog.last[2]) >= 1) {
        const r = Math.hypot(...s.pos), d = s.pos.map(v => v / r);
        footLog.rows.push({ h: r - B.R, ground: B.floor.heightAt(d), air: s.air, level: B.terrain.levelAt(d), finest: tier.maxLevel, on: s.on, swim: s.swim, wade: s.wade, speed: s.speed });
        footLog.last = s.pos.slice();
      }
    }
    const fs = foot.state; S.alt = fly.state.alt;
    if (fs) S.ground = Math.hypot(...fs.pos) - foot.bodies[foot.body].R;
    return;
  }
  if (mode === 'ship') {
    const c = flight.camera();
    S.pos = c.pos;
    _vt.set(c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]); _vu.set(...c.up);
    _m4.lookAt(_v0, _vt, _vu); camera.quaternion.setFromRotationMatrix(_m4); camera.position.set(0, 0, 0); camera.updateMatrixWorld(true);
    S.alt = flight.altitude(); S.ground = 0;
    return;
  }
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
// CPU time per part of place() while measuring (planetEye.measure → parts)
const partMs = {};
const tm = (k, f) => { if (!measuring) return f(); const a = performance.now(); const r = f(); partMs[k] = (partMs[k] || 0) + performance.now() - a; return r; };
function place(stream = true) {
  const cam = S.pos;
  updateAtmo(atmo, cam, sunDir);
  const t = clock.t;
  tm('planet', () => planet.update(cam, [-cam[0], -cam[1], -cam[2]], t, { stream, nearFirst: starting }));
  const moonPos = moonNow();
  const mc = [cam[0] - moonPos[0], cam[1] - moonPos[1], cam[2] - moonPos[2]];
  // inside the planet's air the moon is a backdrop the sky dims; from space it is solid ground like any other
  moonMat.depthWrite = Math.hypot(...cam) - P.radius > P.atmosphere.top;
  // the ship, drawn relative to the camera, and its path
  const sw = flight.shipWorld();
  if (hero) { hero.group.visible = mode === 'walk'; if (hero.place) hero.group.position.set(hero.place[0] - cam[0], hero.place[1] - cam[1], hero.place[2] - cam[2]); }
  // the scene's lights (they light the ship, the towns, the trees, the hero) follow the day where the CAMERA is: lit at the
  // ship's spot they left everything black when the camera was on the day side and the ship on the night side
  { const cl = Math.hypot(...cam); shipView.place([sw[0] - cam[0], sw[1] - cam[1], sw[2] - cam[2]], flight.ship.q, flight.ctl, sunDir, [cam[0] / cl, cam[1] / cl, cam[2] / cl]); }
  shipView.group.visible = mode === 'ship' || Math.hypot(sw[0] - cam[0], sw[1] - cam[1], sw[2] - cam[2]) < 20000;
  const hd = flight.ship;
  // the path round the current body, while it is an orbit or an escape (not when it ends in the ground: a fall or a landing)
  const hh = pathWanted0();
  const pathWanted = hh;
  pathLine.line.visible = pathWanted;
  if (pathWanted) {
    if (clock.t >= pathLine.next) {
      const pth = flight.path(), a = pathLine.line.geometry.attributes.position;
      const n = Math.min(260, pth.points.length);
      for (let i = 0; i < n; i++) a.setXYZ(i, pth.points[i][0], pth.points[i][1], pth.points[i][2]);
      a.needsUpdate = true; pathLine.line.geometry.setDrawRange(0, n); pathLine.centre = pth.centre; pathLine.next = clock.t + 0.25;
    }
    pathLine.line.position.set(pathLine.centre[0] - cam[0], pathLine.centre[1] - cam[1], pathLine.centre[2] - cam[2]);
  }
  tm('moon', () => moon.update(mc, [-mc[0], -mc[1], -mc[2]], t, { stream }));
  sky.update(camera, [-mc[0], -mc[1], -mc[2]], M.radius);
  clouds.update(cam, t, cover);
  stars.material.uniforms.uPx.value = renderer.getPixelRatio();
  { // the sea's sky colour (its Fresnel sheen): bright by day, a dark blue by night
    const cl = Math.hypot(...cam), du = (cam[0] * sunDir.x + cam[1] * sunDir.y + cam[2] * sunDir.z) / cl, day = Math.min(1, Math.max(0, (du + 0.2) / 0.6));
    seaSky.setRGB(0.02 + 0.45 * day, 0.035 + 0.58 * day, 0.07 + 0.72 * day);
    if (!starting) tm('sea', () => sea.update(cam, sunDir, t, { sky: seaSky }));
    if (!starting) tm('lakes', () => lakes.update(cam, sunDir, t));
    const sh = flight.ship;
    if (sh.splashT != null && sh.splashT !== lastSplash) { lastSplash = sh.splashT; const l = Math.hypot(...sh.p); sea.splash(sh.p.map(v => v / l), Math.min(3, 0.6 + sh.splashV / 4)); }
  }
  planetMat.uniforms.uCamAlt.value = Math.hypot(...cam) - P.radius;
  if (stream && !starting) tm('near', () => near.update(cam, t));          // (the first view: the ground gets every worker)
  { // the crowns' light follows the day where the camera is (bright by day, moonlit by night)
    const cl = Math.hypot(...cam), du = (cam[0] * sunDir.x + cam[1] * sunDir.y + cam[2] * sunDir.z) / cl, day = Math.min(1, Math.max(0, (du + 0.25) / 0.65));
    near.light(shipView.lights);
    // (M7) the trees take the same share of the air's haze as the ground they stand on (painterly, lighter than physics)
    near.imp.material.uniforms.uHaze.value = planetMat.uniforms.uHaze.value;
    { // (M7) the ground paints its canopy only past the trees drawn one by one (eased, so it never jumps)
      const cf = planetMat.uniforms.uCanopyFrom.value, to = near.reach > 0 ? near.reach * 0.92 : 0, k = Math.min(1, 0.04);
      cf.x += (to - cf.x) * k; cf.y = cf.x + Math.max(150, cf.x * 0.18);
    }
    if (stream && !starting) tm('forest', () => forest.update(cam, sunDir, day, t)); else forest.mesh.visible = false;
    if (near.probe.on) { const o = forest.probeOverlap(cam, near.probe.owned, t); lodProbe.frames++; lodProbe.clumps += o.drawn; lodProbe.overlap += o.overlap; }
  }
  if (starting) return;                // the first view: only the ground (its patches get the whole machine)
  if (multi) tm('net', () => {
    multi.update(cam, mode);
    // no time speed-up in a room (owner): the buttons go grey
    for (const id of ['warp-up', 'warp-down']) $(id).disabled = multi.inRoom;
    const l = flight.ship.landed; if (l !== lastLanded) { if (lastLanded != null) multi.event(l ? 'landed' : 'took-off'); lastLanded = l; }
  });
  tm('lines', () => lines.update(cam, sunDir, t));
  if (landmarks) { const cl = Math.hypot(...cam), du = (cam[0] * sunDir.x + cam[1] * sunDir.y + cam[2] * sunDir.z) / cl; landmarks.update(cam, sunDir, t, Math.min(1, Math.max(0, (du + 0.25) / 0.65))); }
  tm('towns', () => towns?.update(cam, sunDir, t, { player: mode === 'walk' && foot.state && foot.body === 'planet' ? foot.state.pos : null }));
  if (stream) tm('crossings', () => crossings?.update(cam, sunDir, t));
  wind.update?.(1 / 60);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - clock.last) / 1000); clock.last = now;
  if (paused) return;
  clock.t += dt;
  const t0 = performance.now();
  tm('flight', () => update(dt));
  place();
  const t1 = performance.now();
  sky.prepare(renderer);
  renderer.render(scene, camera);
  const t2 = performance.now();
  if (measuring) renderer.getContext().readPixels(0, 0, 1, 1, 0x1908, 0x1401, syncPx);   // wait for the GPU: honest frame cost
  const work = performance.now() - t0;
  frames.push({ dt: dt * 1000, work, upd: t1 - t0, sub: t2 - t1 }); if (frames.length > 600) frames.shift();
  hud(now);
}
let lastHud = 0;
function altText(a) {
  if (a < 1000) return `${fmt(Math.round(a), { decimals: 0 })} m`;
  if (a < 100000) return `${fmt(a / 1000, { decimals: 1 })} km`;
  return `${fmt(Math.round(a / 1000), { decimals: 0 })} km`;
}
const BODY_NAMES = { planet: P.name, moon: M.name };
const speedText = v => (Math.abs(v) < 1000 ? `${fmt(Math.round(v), { decimals: 0 })} m/s` : `${fmt(v / 1000, { decimals: 2 })} km/s`);
function hud(now) {
  if (now - lastHud < 200) return; lastHud = now;
  { const fb = $('foot-btn'), can = mode === 'ship' ? foot.canLeave() : mode === 'walk' ? foot.canBoard() : false; fb.hidden = !can; fb.textContent = mode === 'walk' ? 'Board the ship' : 'Step out'; }
  $('alt').textContent = altText(S.alt);
  const ground = S.ground;
  if (mode === 'ship') {
    const h = flight.hud();
    $('alt-sub').textContent = h.landed ? `landed on ${BODY_NAMES[h.body]}` : `over ${BODY_NAMES[h.body]}${h.air > 0 ? '' : ' · above the air'}`;
    $('sh-speed').textContent = speedText(h.speed);
    $('sh-vs').textContent = `${h.vs >= 0 ? '+' : '−'}${speedText(Math.abs(h.vs))}`;
    $('sh-orbit-row').style.display = h.landed || h.altSea < 5000 ? 'none' : '';
    $('sh-orbit').textContent = h.bound ? `high ${altText(Math.max(0, h.ap))} · low ${h.pe < 0 ? 'under the ground' : altText(h.pe)}` : `leaving · closest ${h.pe < 0 ? 'under the ground' : altText(h.pe)}`;
    $('sh-thr').textContent = `${Math.round(h.throttle * 100)}%${h.lift ? (h.lift > 0 ? ' · lift' : ' · lift down') : ''}`;
    $('sh-warp').textContent = h.warp > 1 ? `${fmt(h.warp, { decimals: 0 })}× faster` : h.warpWanted > 1 ? 'normal (faster above the air)' : 'normal';
    $('sh-phase').textContent = h.phase ? `${PHASE_WORDS[h.phase] || 'Flying'}${h.phaseInfo && h.phase === 'wait-phase' ? ` · ${h.phaseInfo}` : ''}` : (h.steady ? 'Holding steady' : '');
    const thr = $('thr'); if (document.activeElement !== thr) thr.value = h.throttle;
  } else $('alt-sub').textContent = S.alt > 70000 ? 'above the air' : `ground ${fmt(Math.round(ground), { decimals: 0 })} m above the sea`;
  if (document.activeElement !== $('hour')) $('hour').value = hour;
  showSky();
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
  startLog.workers = Math.round(performance.now());
  // open on the launch pad, in the ship, looking at it from behind and above
  fly.place(spot.dir, 350000); S.heading = spot.heading; S.pitch = -0.32; fly.apply();
  setMode('ship'); update(0);
  // stream the first view behind the cover (frames drawn here also build every shader once)
  const t0 = performance.now(); let loops = 0;
  for (;;) {
    // place() hands the idle workers their next patches; a full draw only every 8th turn (the drawing is behind the cover:
    // it only builds shaders) — the workers must never wait for the page (M3.5: 15 s → a few s)
    place();
    if (loops % 8 === 0) { sky.prepare(renderer); renderer.render(scene, camera); }
    // the ground round the camera first (4 km) and the world in broad strokes; the rest streams in behind the view
    const nearOk = planet.nearSettled(4000), coarseOk = planet.coarseSettled(8), moonOk = moon.coarseSettled(4);
    for (const [k, ok] of [['near', nearOk], ['coarse', coarseOk], ['moon', moonOk]]) if (ok && startLog[k] == null) startLog[k] = Math.round(performance.now());
    const done = nearOk && coarseOk && moonOk;
    bar.style.width = `${Math.min(95, planet.stat.ready / 3)}%`;
    loops++;
    if (done || performance.now() - t0 > 30000) break;
    await new Promise(r => setTimeout(r, 4));
  }
  sky.prepare(renderer); renderer.render(scene, camera);
  txt.textContent = 'Warming up the shaders…'; startLog.stream = Math.round(performance.now()); startLog.patches = planet.stat.built; startLog.patchMs = Math.round(planet.stat.buildMs / Math.max(1, planet.stat.built)); startLog.loops = loops;
  const warm = new THREE.Group();
  for (const t of [planet, moon]) { const m = t.warmMesh(); if (m) warm.add(m.clone()); }
  await shipView.ready;
  await townsReady;
  if (towns?.warm) await towns.warm(renderer, camera, scene);
  await sea.warm(renderer, camera, scene);
  await lakes.warm(renderer, camera, scene);
  { const h = await heroReady; if (h) { await h.warm(renderer, camera, scene); h.group.visible = false; } }
  if (crossings) await crossings.warm(renderer, camera, scene).catch(e => errors.push('crossings warm: ' + (e?.message || e)));
  // the ship with its engine flames lit (hidden flames are not built until shown: they would stall the first burn)
  shipView.model?.group.userData.setFlame?.(1, 1);
  warm.add(shipView.group.clone(), pathLine.line.clone(), near.crowns.clone(), forest.warmMesh(), ...lines.materials.map(m => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m)));
  shipView.model?.group.userData.setFlame?.(0, 0);
  warm.add(sky.mesh.clone(), stars.clone(), ...clouds.layers.map(l => l.clone()));
  if (near.warmMesh) warm.add(near.warmMesh());
  if (landmarks) for (const it of landmarks.items) { warm.add(it.mesh.clone()); if (it.spray) warm.add(it.spray.clone()); }
  await warmShaders(renderer, warm, { camera, scene, into: ['screen'], shadows: false });
  bar.style.width = '100%';
  starting = false; firstViewMs = performance.now();
  multi?.autoJoin();          // since the page opened
  $('prep').classList.add('gone');
  setTimeout(() => $('prep').hidden = true, 700);
  ready = true;
  requestAnimationFrame(frame);
  // (M7) ?fly=<landmark id>: start looking at that landmark (the plan view's Fly to buttons)
  const flyTo0 = new URLSearchParams(location.search).get('fly');
  { const pl = document.getElementById('plan-link'); if (pl) pl.href = 'plan.html?seed=' + P.seed; }
  if (flyTo0 && planetGen.plan) { const l = planetGen.plan.landmarks.find(x => x.id === flyTo0); if (l) window.planetEye.view(landmarkView(l)); }
}
let ready = false, starting = true, firstViewMs = 0;
/** The hour of a mid-afternoon at a place (the sun circles the planet: noon is where it stands highest). */
function hourFor(dir) { let best = 12, bd = -2; for (let h = 0; h < 24; h += 0.25) { const s = sunAt(h), d = s.x * dir[0] + s.y * dir[1] + s.z * dir[2]; if (d > bd) { bd = d; best = h; } } return (best + 2.5) % 24; }
/** A view of a landmark: stand off to its south-west, high enough to see it whole, looking at it. */
function landmarkView(l, { dist = null, alt = null } = {}) {
  const size = l.kind === 'summit' || l.kind === 'volcano' ? 9000 : l.kind === 'craterlake' ? 6000 : l.kind === 'canyon' ? 3500 : l.kind === 'waterfall' ? 1400 : 1800;
  const D = dist ?? size, fr = fly.frame(l.dir.map(v => v * P.radius)), k = D / P.radius;
  // (the arch: from the side of its span, so the opening shows)
  let side = [0, 1, 2].map(i => fr.north[i] * 0.8 + fr.east[i] * 0.6);
  if (l.kind === 'arch' && l.feet) { const a = l.feet[0], b = l.feet[1], sp = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = l.dir; let c = [sp[1] * u[2] - sp[2] * u[1], sp[2] * u[0] - sp[0] * u[2], sp[0] * u[1] - sp[1] * u[0]]; const cl = Math.hypot(...c) || 1; c = c.map(v => v / cl); side = c; }
  const d = [0, 1, 2].map(i => l.dir[i] - side[i] * k), dl = Math.hypot(...d);
  const ground = Math.max(0, planetGen.heightAt(d.map(v => v / dl), 20));
  const top = Math.max(l.h || 0, 0);
  return { dir: d.map(v => v / dl), alt: alt ?? Math.max(ground + 150, top * 0.6 + D * 0.25) - ground, lookAt: l.dir, lookUp: Math.max(0, top - Math.max(0, planetGen.heightAt(l.dir, 1))) * 0.5, hour: hourFor(l.dir), cover: 0.15 };
}
const startLog = {};
start().catch(e => { errors.push(String(e?.stack || e)); $('prep-text').textContent = 'The planet could not be prepared on this device.'; console.error(e); });

// ---------------------------------------------------------------- window.planetEye: tests and Claude drive it
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
/** Free camera looking north at the launch site's town from `alt` metres up, `pitch` down, the town in the middle. */
function townView(alt, pitch) {
  const town = spot.town; if (!town) return;
  const f0 = fly.frame(town.dir.map(v => v * P.radius));
  const back = alt / Math.tan(Math.max(0.05, -pitch));           // how far south of the town to stand
  const k = back / P.radius;
  const d = [town.dir[0] - f0.north[0] * k, town.dir[1] - f0.north[1] * k, town.dir[2] - f0.north[2] * k];
  const l = Math.hypot(...d);
  fly.place(d.map(v => v / l), alt);
  // aim at the town itself (heading and pitch from where we stand)
  const me = S.pos, t = town.dir.map(v => v * (P.radius + town.base));
  const v = [t[0] - me[0], t[1] - me[1], t[2] - me[2]], vl = Math.hypot(...v), fr = fly.frame();
  S.pitch = Math.asin((v[0] * fr.up[0] + v[1] * fr.up[1] + v[2] * fr.up[2]) / vl);
  S.heading = Math.atan2(v[0] * fr.east[0] + v[1] * fr.east[1] + v[2] * fr.east[2], v[0] * fr.north[0] + v[1] * fr.north[1] + v[2] * fr.north[2]);
  fly.apply();
}
async function settle(timeout = 60000) {
  const t0 = performance.now(); let calm = 0;
  while (performance.now() - t0 < timeout) {
    await nextFrame();
    if (paused) { place(); sky.prepare(renderer); renderer.render(scene, camera); }        // paused: still build what this view needs
    if (planet.settled() && moon.settled() && near.settled() && !(towns?.stats?.building)) { if (++calm >= 6) return true; } else calm = 0;
  }
  return false;
}
const lodProbe = { frames: 0, clumps: 0, overlap: 0 };
window.planetEye = {
  /** (M7) the world plan: its landmarks (named), terrain kinds, a view of one landmark. */
  landmarks: async () => { await namesReady; return (planetGen.plan?.landmarks || []).map(l => ({ id: l.id, kind: l.kind, name: l.name, dir: l.dir.slice(), h: l.h, terrain: l.terrain })); },
  flyToLandmark(id, o = {}) { const l = planetGen.plan?.landmarks.find(x => x.id === id); if (!l) return false; this.view(landmarkView(l, o)); return true; },
  terrainAt: d => planetGen.plan?.terrainAt(d) || null,
  hourFor: d => hourFor(d),
  /** The provinces on land: kind and middle (unit dir) — one per terrain kind for pictures. */
  provinces: () => (planetGen.plan?.provinces || []).map(p => ({ kind: p.kind, dir: p.c.slice(), h: Math.round(planetGen.heightAt(p.c, 200)) })).filter(p => p.h > 30),
  /** The roads: the highest point of each (a pass) and its tier. */
  roadPasses: () => pass.roads.map(r => { let best = null; for (let k = 0; k < r.pts.length / 3; k++) { const d = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]], h = planetGen.heightAt(d, 40); if (!best || h > best.h) best = { h, dir: d, k, n: r.pts.length / 3 }; } return { id: r.id, tier: r.tier, switchbacks: r.switchbacks || 0, ...best, h: Math.round(best.h), terrain: planetGen.plan?.terrainAt(best.dir) || null, next: best.k + 1 < r.pts.length / 3 ? r.pts.slice(best.k * 3 + 3, best.k * 3 + 6) : null }; }),
  passStats: () => ({ ...pass.stats }),
  planInfo: () => planetGen.plan ? { seed: planetGen.plan.seed, taste: planetGen.plan.taste, landmarkMs: planetGen.plan.landmarkMs } : null,
  /** (M7) the tree LOD probe: on / off / reset, and what it counted (js/near.js probeReport + clumps over owned chunks). */
  treeLod(o = {}) {
    if (o.reset) { near.probeReset(); lodProbe.frames = lodProbe.clumps = lodProbe.overlap = 0; }
    if (o.on != null) near.probe.on = o.on;
    const f = Math.max(1, lodProbe.frames);
    return { ...near.probeReport(), clumpsPerFrame: Math.round(lodProbe.clumps / f), clumpsOverTreesPerFrame: +(lodProbe.overlap / f).toFixed(1) };
  },
  get ready() { return ready; },
  errors,
  tier: tierId,
  town: () => spot.town && { ...spot.town, dir: spot.town.dir.slice() },
  nearDraws: () => near.draws(),
  /** Playing together: make / join / leave a room, its state (players, bytes per second, the others drawn). */
  net: { create: () => multi?.create().then(r => r && { code: r.code }), join: code => multi?.join(code).then(r => r && { code: r.code }), leave: () => multi?.leave(), state: () => multi?.state || null },
  /** The ship's direction from its body's centre (unit). */
  shipPos: () => { const q = flight.ship.p, l = Math.hypot(...q); return q.map(v => v / l); },
  /** On foot (M4): step out / board, the walker's state, a scripted walk to a spot (unit dir), the per-metre log. */
  foot: {
    leave() { if (mode !== 'ship') setMode('ship'); if (!foot.canLeave()) return false; foot.leave(clock.t); setMode('walk'); return true; },
    /** resolves true once inside with the gangway shut (the page is back in the ship), false if too far away */
    board() { if (!foot.canBoard()) return false; return new Promise(res => foot.board(() => { setMode('ship'); multi?.event('boarded'); res(true); })); },
    state: () => foot.state && { ...foot.state, pos: foot.state.pos.slice(), body: foot.body, hero: !!hero, canBoard: foot.canBoard(), busy: foot.busy, gangway: foot.gangway.u },
    /** the hatch gangway: { u (0 shut … 1 open), fit (js/gangway.js fitRamp: angle, st, length, tip) } */
    gangway: () => ({ ...foot.gangway }),
    walkTo(dir, { run = false, near = 2.5, max = 240 } = {}) { return new Promise(res => { footAuto = { to: dir, run, near, max, t: 0, lastT: 0, lastFar: Infinity, res }; }); },
    log(on = true) { if (on) footLog = { rows: [], last: null }; const out = footLog; if (!on) footLog = null; return out?.rows; },
    jump() { footIn.jumpQueued = true; },
    /** Stand somewhere else (tests: skip the long walks). */
    place(dir, heading = 0) { if (!foot.walker) return false; multi?.event('reset'); foot.walker.place(dir, heading, clock.t); return true; },
    debug: () => { const s = foot.state; if (!s) return null; const near0 = near.colliders(s.pos, 3).length, tw = towns?.colliders ? towns.colliders(s.pos.map(v => v / Math.hypot(...s.pos)), 3).length : -1, cr = crossings?.colliders ? crossings.colliders(s.pos, 3).length : -1; return { near: near0, towns: tw, crossings: cr, auto: footAuto && { t: footAuto.t, far: footAuto.lastFar } }; },
    hero: () => hero?.stats || null,
  },
  /** The road × river crossings, nearest the launch site first (dir, river width, angle, id). */
  crossings: () => (crossings?.list || []).map(c => ({ id: c.id, dir: c.dir.slice(), width: c.width, angle: c.angle, roadDir: c.roadDir?.slice(), kind: crossings.state?.get(c.id)?.data?.bridge?.kind || null, built: !!crossings.state?.get(c.id)?.built, d: Math.acos(Math.min(1, c.dir[0] * spot.dir[0] + c.dir[1] * spot.dir[1] + c.dir[2] * spot.dir[2])) * P.radius })).sort((a, b) => a.d - b.d),
  /** Hide (or show) near meshes whose name starts with one of the prefixes (measuring what each kind costs). */
  nearHide(prefixes = [], hide = true) { let n = 0; near.group.traverse(o => { if ((o.isMesh || o.isPoints) && prefixes.some(p => (o.name || o.geometry?.type || '').startsWith(p))) { o.visible = !hide; n++; } }); return n; },
  near: () => ({ ...near.stats, trees: { ...near.trees }, lines: { ...lines.stats }, crossings: crossings ? { ...crossings.stats } : null, towns: towns ? { ...towns.stats } : null }),
  state: () => ({ mode, cam: S.pos.slice(), alt: S.alt, ground: S.ground, heading: S.heading, pitch: S.pitch, hour, cover, firstViewMs, startLog, ...stats(), settled: planet.settled() && moon.settled(), ship: flight.hud(), warp: lastWarp }),
  /** The ship: { mode: 'ship' | 'camera', autopilot: 'orbit' | 'moon' | 'land' | null, stop, reset, warp: 0…4 (index), cam: { yaw, pitch, dist }, pause: true / false, hour, sunMoves } */
  ship(o = {}) {
    if (o.mode) setMode(o.mode);
    if (o.reset) { flight.reset(); shipIn.throttle = 0; }
    // tests: put the ship somewhere at once — { body, alt (m over the ground; 0 = landed), dir? (unit, default: over the
    // launch site / the moon's near side) } — in a circular orbit when alt > 70 km, standing still otherwise
    if (o.teleport) {
      const T = o.teleport, body = T.body || 'planet', B = env.sys.bodies[body], g = body === 'planet' ? planetGen : moonGen;
      let d = T.dir; if (!d) { if (body === 'planet') d = spot.dir; else { const ms = env.sys.moonState(flight.ship.t).pos, l = Math.hypot(...ms); d = ms.map(v => -v / l); } }
      const gh = Math.max(body === 'planet' ? 0 : -1e9, g.heightAt(d, 0.5)), alt = T.alt || 0, r = B.R + gh + alt + (alt ? 0 : 0.2);
      multi?.event('reset');
      flight.stopAutopilot();
      const s = newShip({ body, pos: d.map(v => v * r), t: flight.ship.t });
      if (alt > 70000) { let e = [d[2], 0, -d[0]]; const el = Math.hypot(...e) || 1; e = e.map(v => v / el); const vc = Math.sqrt(B.mu / r); s.v = e.map(v => v * vc); s.landed = false; }
      else if (alt > 0) s.landed = false;
      flight.ship = s; shipIn.throttle = 0;
      if (mode !== 'ship') setMode('ship');
    }
    if (o.autopilot) flight.startAutopilot(o.autopilot);
    if (o.stop) flight.stopAutopilot();
    if (o.warp != null) flight.setWarp(o.warp);
    if (o.cam) Object.assign(flight.cam, o.cam);
    if (o.pause != null) paused = o.pause;
    if (o.hour != null) { hour = o.hour; sunDir.copy(sunAt(hour)); }
    if (o.sunMoves != null) { sunMoves = o.sunMoves; $('sun-moves').checked = sunMoves; }
    if (o.controls) Object.assign(shipIn, o.controls);
    return flight.hud();
  },
  /** Draw one frame now (also while paused): for screenshots after a jump. */
  draw() { update(0); place(); sky.prepare(renderer); renderer.render(scene, camera); lastHud = 0; hud(performance.now()); },
  /** Jump: { alt, pitch, heading, hour, cover, spot } (radians for angles). */
  view(o = {}) {
    auto = null;
    if (mode !== 'camera') setMode('camera');
    if (o.town) { townView(o.alt ?? 2000, o.pitch ?? -0.4); if (o.hour != null) { hour = o.hour; sunDir.copy(sunAt(hour)); } showSky(); return; }
    if (o.dir) fly.place(o.dir, o.alt ?? S.alt);
    if (o.spot != null) fly.place(findSpot(planetGen, P.seed + o.spot * 7919).dir, o.alt ?? S.alt);
    if (o.alt != null) fly.setAlt(o.alt);
    if (o.pitch != null) S.pitch = o.pitch;
    if (o.heading != null) S.heading = o.heading;
    if (o.lookAt) { // face a spot (unit dir) on the ground: heading towards it, pitch down to it
      const { up, north, east } = fly.frame(), R1 = P.radius + Math.max(0, planetGen.heightAt(o.lookAt, 1)) + (o.lookUp || 0);
      const v = [0, 1, 2].map(k => o.lookAt[k] * R1 - S.pos[k]), n = v[0] * north[0] + v[1] * north[1] + v[2] * north[2], e = v[0] * east[0] + v[1] * east[1] + v[2] * east[2], u = v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
      S.heading = Math.atan2(e, n); S.pitch = Math.atan2(u, Math.hypot(n, e));
    }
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
    if (o.alb != null) u.uAlb.value = o.alb;
    if (o.hazeFar != null) u.uHazeFar.value = o.hazeFar;
    if (o.sun != null) u.uSunLight.value = o.sun;
    if (o.amb != null) u.uAmbL.value = o.amb;
    if (o.exposure != null) renderer.toneMappingExposure = o.exposure;
    if (o.clouds != null) clouds.group.visible = o.clouds;
    if (o.near != null) near.group.visible = o.near, near.hidden = !o.near;
    if (o.fauna != null) near.fauna = o.fauna;
    if (o.forest != null) forest.hidden = !o.forest;
    for (const [k, obj] of Object.entries({ sky: sky.mesh, crossings: crossings?.group, towns: towns?.group, lines: lines.group, ground: planet.group, ship: shipView.group, stars, moon: moon.group })) if (o[k] != null && obj) obj.visible = o[k];
    return { haze: u.uHaze.value, sat: u.uSat.value, sun: u.uSunLight.value, amb: u.uAmbL.value, exposure: renderer.toneMappingExposure };
  },
  /** What the ground streaming is doing (for tests and debugging). */
  debug: () => ({ planet: { ...planet.stat, wants: planet.wants().slice(0, 6) }, moon: { ...moon.stat } }),
  flyTo: (alt, secs, o) => flyTo(alt, secs, { ...o, locked: true }),
  /** Frame times over `secs` seconds with the GPU waited on each frame (honest per-frame cost). */
  async measure(secs = 3) {
    measuring = true; frames.length = 0; for (const k in partMs) delete partMs[k];
    const t0 = performance.now();
    while (performance.now() - t0 < secs * 1000) await nextFrame();
    measuring = false;
    const n = frames.slice(5);
    const parts = Object.fromEntries(Object.entries(partMs).map(([k, v]) => [k, +(v / Math.max(1, frames.length)).toFixed(2)]));
    const w = n.map(f => f.work).sort((a, b) => a - b), d = n.map(f => f.dt).sort((a, b) => a - b);
    const avg = a => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    return { frames: n.length, workMs: avg(w), workP95: w[Math.floor(w.length * 0.95)] || 0, workMax: w[w.length - 1] || 0, updMs: avg(n.map(f => f.upd)), parts, submitMs: avg(n.map(f => f.sub)), frameMs: avg(d), frameP95: d[Math.floor(d.length * 0.95)] || 0, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, drawn: planet.stat.drawn + moon.stat.drawn, level: planet.stat.maxLevel };
  },
  /**
   * Pop detector: move the height in small steps from `from` to `to`, wait until the ground is built at each step,
   * and compare each picture with the one before (a tiny grey copy). A pop is a step that changes the picture far more
   * than its neighbours. Returns every step's change (0 … 1) and the worst spike.
   */
  async popScan({ from = 400000, to = 3, steps = 160, pitch = -0.25, w = 128, h = 72, town = false } = {}) {
    paused = true;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const grab = () => { cx.drawImage(renderer.domElement, 0, 0, w, h); const d = cx.getImageData(0, 0, w, h).data; const g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; return g; };
    const diffs = []; let prev = null;
    S.pitch = pitch;
    for (let k = 0; k <= steps; k++) {
      const alt = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k / steps);
      if (town) townView(alt, -0.25 - 0.9 * Math.min(1, Math.log(alt / 100) / Math.log(4000))); else { fly.setAlt(alt); fly.apply(); }
      // build what this height needs (the camera stands still meanwhile, so this measures LOD changes, not streaming)
      for (let i = 0; i < 1500; i++) { place(); if (planet.settled() && moon.settled() && near.settled() && !(towns?.stats?.building)) break; await new Promise(r => setTimeout(r, 10)); }
      clock.t += 1;                                      // new patches finish their grow-in
      place(); sky.prepare(renderer); renderer.render(scene, camera);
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
    place(false); sky.prepare(renderer); renderer.render(scene, camera);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    renderer.setClearColor(0x000000, 1);
    for (const o of hide) o.visible = true;
    moon.group.visible = true;
    paused = false;
    const inv = camera.projectionMatrixInverse, rot = camera.matrixWorld;
    const cam = S.pos, R = P.radius;
    const v = new THREE.Vector3();
    let holes = 0, onPlanet = 0; const where = [];   // where: the first holes (edge ≈ 0 = right at the planet's rim)
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      v.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, 1).applyMatrix4(inv).transformDirection(rot);
      const b = cam[0] * v.x + cam[1] * v.y + cam[2] * v.z;
      const c = (Math.hypot(...cam) - R) * (Math.hypot(...cam) + R);
      // count only rays clearly inside the planet's disc: the rim pixel itself is half sky (antialiasing)
      const hits = b < 0 && b * b - c > 0 && Math.sqrt(b * b - c) / Math.hypot(...cam) > 0.005;
      if (!hits) continue;
      onPlanet++;
      const i = (y * W + x) * 4;
      if (px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 200) { holes++; if (where.length < 5) where.push({ x, y: H - 1 - y, edge: +(Math.sqrt(b * b - c) / Math.hypot(...cam)).toFixed(4) }); }
    }
    return { holes, onPlanet, w: W, h: H, where };
  },
};
