// Realm Kit — the review page: make a realm in the workers, draw it to the horizon, look at it three ways.
import * as THREE from 'three';
import { realmFromData, OUTER } from './realm.js';
import { realmCache, realmKey } from './cache.js';
import { createPool } from './pool.js';
import { createGroundLook } from './groundmat.js';
import { createSky } from './sky.js';
import { createGround } from './terrain3d.js';
import { createControls } from './controls.js';
import { createInput } from './input.js';
import { nameFeatures, FEATURE_KINDS, FEATURE_PLURAL } from './features.js';
import { PROVINCES } from './provinces.js';
import { SMALL_REALM } from './layout.js';
import { createWater } from './water3d.js';
import { createWaterSound, falloff } from '../../waterkit/js/sound.js';
import { createTrees } from './trees3d.js';
import { createChop } from './chop.js';
import { createTreeEdits } from '../../treekit/js/edits.js';
import { createShadows } from './shadows.js';
import { createDetail } from './detail3d.js';
import { createWind } from '../../treekit/js/kit.js';
import { GC_GROUND_GLSL } from '../../biomekit/js/kit.js';
import { createLagMeter } from '../../shared/lagmeter.js';
import { setLagMeter } from './lagnote.js';
import { createShaderWarm } from './warm.js';
import { account } from '../../shared/rgs-account.js';
import { createWindows } from '../../uikit/js/windows.js';
import { createReporter, openReport } from '../../uikit/js/report.js';
import { openLagReport, lagPayload, diagnostics } from '../../uikit/js/lagreport.js';
import { createMaps } from './mapview.js';
import { createTowns } from './towns3d.js';
import { createClouds } from './clouds3d.js';
import { createWeather3D } from './weather3d.js';
import { installFauna } from './fauna.js';
import { attachEditLayer, sendEditsFirst } from './editlayer.js';
import { planPad, planRoad } from './groundedits.js';
import { currentHeader } from '../../shared/tool-header.js';
import { stageMenu } from '../../shared/tool-stage.js';
import { createLighting } from '../../shared/lighting.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const store = { get: (k, d) => { try { return localStorage.getItem('realmkit.' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('realmkit.' + k, v); } catch { /* private mode */ } } };
const coarse = matchMedia('(pointer: coarse)').matches;
let quality = params.get('q') || store.get('quality', coarse ? 'low' : 'medium');

// ---------------------------------------------------------------- renderer, scene, camera
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
// phones (Low) draw at 1.5 pixels a point: at 1 the ground was blurry on a 3× iPhone screen (owner 2026-12-10)
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' || coarse ? 1.5 : 1));
// the lag recorder (owner 2026-12-10: "sometimes … freezes for 5-10 seconds and snaps back"): always on, cheap; every stall
// keeps what happened in it (shader compiles, uploads, memory, worker replies, tree bakes, near water steps…)
let camRef = null;
const lag = createLagMeter({ play: { me: () => camRef && { x: camRef.position.x, z: camRef.position.z } }, settings: { quality } }, { renderer });
lag.t0 = performance.now(); setLagMeter(lag);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 250000);
// the shared lighting (2026-12-27): AgX + look (the realm keeps its own haze, valley fog and two-cascade shadows,
// js/shadows.js, whose bias now comes from the shared texel rule; no AO: the realm's depth is logarithmic)
createLighting({ THREE, renderer, scene, camera, quality, coarse }).tone({ exposure: 1.0 });
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- the realm
const seed = +(params.get('seed') || store.get('seed', 1)) || 1;
const brief = { size: +(params.get('size') || store.get('size', 32768)), regionSize: +(params.get('region') || store.get('region', 6500)), mountains: +(params.get('mountains') || store.get('mountains', 0.5)) };
// H0: a small realm (12 km and under, e.g. ?size=8192) takes the kit's small defaults — ~1 km lands in rings round the
// middle, a start town, fantasy provinces past 3 km — unless the address asks for a land size
const small = brief.size <= SMALL_REALM.maxSize;
if (small && !params.get('region')) delete brief.regionSize;
brief.plan = brief.size >= 49152 ? 768 : 512;
// the world grid: 16 m cells to 2048² (32 m at 64 km); phones and Low 1024² (W1); ?grid=N sets it
brief.grid = +(params.get('grid') || 0) || (quality === 'low' || coarse ? Math.min(1024, 2 ** Math.round(Math.log2(brief.size / 16))) : Math.min(2048, 2 ** Math.round(Math.log2(brief.size / 16))));
if (params.get('preset')) brief.preset = params.get('preset');
if (params.get('sea')) brief.sea = +params.get('sea');
if (params.get('erosion') === '0') brief.erosion = false;          // ?erosion=0: the realm without erosion (to compare)
if (params.get('networks') === '0') brief.networks = false;        // ?networks=0: no towns, roads or trails (W3 before / after)
if (params.has('grain')) brief.fineGrain = +params.get('grain');   // V3 ?grain=0: the old fine bumps on gentle ground (before / after)
// H9: ?start=frontier-town&tier=3 — a small realm's start town as another House Kit preset (the Landing), at a tier
if (small && params.get('start')) brief.start = { preset: params.get('start'), ...(params.get('tier') ? { tier: +params.get('tier') } : {}) };
const pool = createPool(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)));
const stagesEl = $('#stages');
const STAGES = { fields: 'Plates, sea, wind and rain', layout: 'Lands from the climate', uplift: 'Mountains and tablelands', erosion: 'Rain wearing the land', water: 'Rivers, lakes, oases', carve: 'Valleys cut, hollows filled', features: 'Named places', networks: 'Towns, roads and trails' };
for (const [k, v] of Object.entries(STAGES)) stagesEl.insertAdjacentHTML('beforeend', `<li data-stage="${k}">${v}</li>`);
stagesEl.insertAdjacentHTML('beforeend', '<li data-stage="ground">The ground to the horizon</li>');
const markStage = (k, ms) => { const li = stagesEl.querySelector(`[data-stage="${k}"]`); if (li) { li.classList.add('done'); if (ms !== undefined) li.textContent += ` · ${(ms / 1000).toFixed(1)} s`; } };

// load timings (tools/w1-time.mjs prints them): ms since the page started, per step
const T = window.__loadT = {}; const tmark = k => { T[k] = Math.round(performance.now()); };
await pool.ready; tmark('workers');
const genT0 = performance.now();
// W1: the slow first stage of the world grid (uplift + relief per 16 m cell) is shared by every worker, a band of
// rows each; then one worker erodes it and finds the water
// W1b: a realm made before in this browser is loaded from its store (js/cache.js) instead of made again — unless
// asked to make it afresh (?fresh=1: the panel's "Make this realm")
const cache = realmCache(), cacheKey = realmKey(brief, seed);
const cached = params.get('fresh') === '1' ? null : await cache.get(cacheKey);
if (cached) for (const k of Object.keys(STAGES)) markStage(k);
const gen = cached ? { data: cached } : await (async () => {
  const fd = (await pool.call({ op: 'fields', brief, seed })).fields; markStage('fields'); markStage('layout');
  const N = brief.grid, nb = pool.workers.length * 2, t1 = performance.now();
  const bands = Array.from({ length: nb }, (_, b) => [Math.floor(N * b / nb), Math.floor(N * (b + 1) / nb)]);
  const ON = OUTER, ob = b => [Math.floor(ON * b / nb), Math.floor(ON * (b + 1) / nb)];
  const parts = await Promise.all(bands.map(([j0, j1], b) => pool.call({ op: 'baseRows', brief, seed, fields: fd, j0, j1, o0: ob(b)[0], o1: ob(b)[1] })));
  const base = { G: new Float32Array(N * N), E: new Float32Array(N * N), rain: new Float32Array(N * N), lakeBias: new Float32Array(N * N) };
  parts.forEach((r, b) => { const o = bands[b][0] * N; for (const k of Object.keys(base)) base[k].set(r.rows[k], o); });
  base.outer = new Float32Array(ON * ON); parts.forEach((r, b) => base.outer.set(r.rows.outer, ob(b)[0] * ON));
  markStage('uplift', performance.now() - t1);
  return pool.call({ op: 'generate', brief, seed, fields: fd, base }, [base.G.buffer, base.E.buffer, base.rain.buffer, base.lakeBias.buffer, base.outer.buffer], (s, ms) => { if (s !== 'fields' && s !== 'layout' && s !== 'provinces' && s !== 'uplift') markStage(s, ms); });
})();
const genMs = performance.now() - genT0;
tmark('generated');
if (!cached) cache.put(cacheKey, gen.data).then(ok => lag.note('realm kept ' + ok));
const realm = realmFromData(gen.data); tmark('rebuilt');
await pool.all({ op: 'load', data: gen.data }); tmark('loaded');
window.realm = realm;

// names from Name Forge (display only)
const namesReady = Promise.all(['languages', 'concepts', 'patterns'].map(f => fetch('../namegen/data/' + f + '.json').then(r => r.json())))
  .then(async ([languages, concepts, patterns]) => { const { NameGen } = await import('../../namegen/js/namegen.js'); nameFeatures(realm.features, new NameGen({ languages, concepts, patterns }), seed); })
  .catch(e => { console.warn('realmkit names', e?.message || e); for (const f of realm.features) f.name ||= FEATURE_KINDS[f.kind]; });

// ---------------------------------------------------------------- the world drawn
const look = await createGroundLook({ THREE, quality, coverGlsl: GC_GROUND_GLSL });
look.uniforms.uDebug.value = { light: 1, shadow: 2, shadowuv: 3, shadowmap: 4, weather: 5 }[params.get('debug')] || 0;      // ?debug=light | shadow | shadowuv: the ground's light alone
// W5: the clouds (the weather picture + the deck) first: the sky dome reads their noise and the ground their picture
let cloudQ = params.get('clouds') || store.get('clouds', quality === 'low' || coarse ? 'low' : quality === 'high' ? 'high' : 'medium');
const clouds = createClouds({ THREE, scene, realm, quality: cloudQ });
const sky = createSky({ THREE, scene, quality: cloudQ, cloudUniforms: clouds.uniforms });
clouds.bindSky(sky.env, sky.uniforms); look.setClouds(clouds.uniforms); clouds.setQuality(cloudQ); sky.setCirrus(cloudQ === 'low' ? 0 : 0.35);
let hours = +(params.get('time') || store.get('time', 10.5)), haze = +store.get('haze', 1);
let day = Math.max(0, Math.floor(+(params.get('day') ?? store.get('day', 0)) || 0));
sky.setTime(hours, { haze, day });
const shadows = createShadows({ THREE, renderer, scene, sky, look, realm, quality, coarse, force: params.get('shadows') === '1' ? true : params.get('shadows') === '0' ? false : null });
// W2: the water — still water drawn by the ground pieces themselves, river ribbons, waterfalls (js/water3d.js)
const water = createWater({ THREE, scene, realm, quality, look });
// S7: the sound of the water (Water Kit sound.js): the falls roar, rivers murmur, the sea breaks — near the camera, quieter
// higher up; starts with the first tap or key (browsers allow sound only then); the Look tab's Water sound switch
const waterSound = createWaterSound({ volume: 0.5 });
let soundOn = params.get('sound') !== '0' && store.get('sound', '1') !== '0';
const startSound = () => { if (soundOn && !waterSound.on) waterSound.start(); };
addEventListener('pointerdown', startSound); addEventListener('keydown', startSound);
function waterSoundLevels(P) {
  const above = P.y - Math.max(0, realm.groundAt(P.x, P.z)), hk = falloff(above, 25, 260);
  let roar = 0, murmur = 0, surf = 0;
  for (const F of water.falls) roar = Math.max(roar, F.strength * falloff(Math.hypot(F.foot[0] - P.x, F.foot[2] - P.z, F.foot[1] - P.y), 10 + F.h * 0.4, 120 + F.h * 4));
  const nr = realm.water.near(P.x, P.z);
  if (nr?.wet) murmur = Math.min(1, 0.35 + nr.w / 120) * falloff(Math.max(0, nr.d - nr.w / 2), 4, 70);
  const W = realm.world, ci = Math.floor(P.x / W.cell), cj = Math.floor(P.z / W.cell), R = Math.ceil(90 / W.cell);
  let sd = 1e9; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= W.N || j >= W.N || !W.sea[j * W.N + i]) continue; sd = Math.min(sd, Math.hypot(a, b) * W.cell); }
  if (sd < 1e9) surf = 0.8 * falloff(sd, 12, 90);
  return { roar: roar * hk, murmur: murmur * hk, surf: surf * hk };
}
waterSound.levelsAt = waterSoundLevels;
const ground = createGround({ THREE, scene, realm, pool, look, quality, water });
shadows.setGround?.(ground);
tmark('look');
look.setRivers(realm, 700);              // far rivers painted on the ground past ~600 m (the ribbons draw them nearer)
// W3 / S3: roads and trails painted per pixel from their segments; the towns and bridges (House Kit) near, blocks far
lag.note('roads painted ' + JSON.stringify(look.setNetwork(realm) || {}));
const towns = createTowns({ THREE, scene, realm, pool, quality, look, shadows: shadows.on });
const waterNear = water;                 // (the tools' old name)
// the ONE wind: the trees and the grass lean in the same gusts (Tree Kit)
const wind = createWind({ seed, strength: 0.3, gust: 0.45 });
// W5: the weather — the realm clock, fronts moving across the realm (js/weather.js), drawn round the camera (js/weather3d.js)
const weather = createWeather3D({ THREE, scene, renderer, realm, quality, sky, look, wind, water, clouds, seed });
weather.setTime(hours); weather.setDay(day); weather.setHaze(haze);
weather.setMode(params.get('wx') || store.get('wx', 'live'));
weather.setClock(+(params.get('clock') ?? store.get('clock', 0)) || 0);
tmark('water');
// V2 felling: the felled trees of this realm (Tree Kit's edits list), kept with the realm in this browser (js/cache.js);
// ?edits=0 opens it with every tree standing (the saved list is kept until the next felling)
const savedEdits = params.get('edits') === '0' ? null : await cache.getEdits(cacheKey);
const edits = createTreeEdits(savedEdits);
if (savedEdits) lag.note('felled trees loaded: ' + edits.size);
let editsSave = 0;
edits.on(() => { clearTimeout(editsSave); editsSave = setTimeout(() => cache.putEdits(cacheKey, edits.toJSON()), 1200); });
// H4: the player's ground edits (pads, road corridors: js/groundedits.js), kept with the realm in this browser like the
// felled trees (?edits=0 opens it without them); into the realm and every worker before anything near is built
await sendEditsFirst(realm, pool, params.get('edits') === '0' ? null : await cache.getGround(cacheKey), edits);
if (realm.edits.count) lag.note('ground edits loaded: ' + realm.edits.count);
// H5: player roads with a surface painted per pixel (js/groundmat.js setEdits)
look.setEdits(realm.edits.list());
realm.edits.onChange(() => look.setEdits(realm.edits.list()));
const trees = await createTrees({ THREE, scene, renderer, realm, pool, quality, shadows: shadows.on, wind, ground, edits });
// S2b: the Biome Kit's grass, flowers, rocks and small props near the camera (?detail=0: without, to compare)
tmark('trees');
const detail = params.get('detail') === '0' ? null : await createDetail({ THREE, scene, renderer, realm, pool, quality, wind, look, shadows: shadows.on });
// S3c: the living ground — Fauna Kit herds, birds and small animals near the camera, by what lives where (js/fauna3d.js);
// realm.faunaAt(x, z) for games. ?fauna=0: none (before / after); the Look tab's Wildlife switch keeps its choice.
installFauna(realm);
let wildlife = null;
if (params.get('fauna') !== '0') {
  const { createWildlife } = await import('./fauna3d.js');
  wildlife = await createWildlife({ THREE, scene, renderer, realm, quality, coarse, trees, towns, weather, on: store.get('wildlife', '1') !== '0' });
}
const ctl = createControls({ THREE, camera, realm, colliders: (x, z, r) => detail ? [...trees.colliders(x, z, r), ...detail.colliders(x, z, r)] : trees.colliders(x, z, r), boxes: (x, z, r) => towns.colliders(x, z, r) });
const input = createInput({ dom: canvas, touchHost: $('#touch-host'), onKey });
// V2: chop the tree in reach on foot (F / the Chop button) — Tree Kit's felling rules (realmkit/js/chop.js)
const chop = createChop({ trees, ctl, getHero: () => hero, host: $('#drive-hud'), lag });

// the opening view: from the middle of the realm's biggest land, toward its highest summit
await namesReady;
{
  const summit = realm.features.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y)[0];
  const lands = realm.features.filter(f => f.kind === 'land').sort((a, b) => b.size - a.size);
  const startAt = params.get('at') ? params.get('at').split(',').map(Number) : null;
  // a friendly green land if there is one, seen from a little way back, looking toward the highest summit over open air
  const KIND = ['green-lowlands', 'savanna', 'old-forest', 'sunlit-coast', 'jungle', 'taiga'];
  const land = lands.find(l => KIND.includes(l.province)) || lands[0];
  let from = startAt || (land ? [land.x, land.z] : [realm.size / 2, realm.size / 2]);
  let yaw = 0;
  if (summit && !startAt) {
    yaw = Math.atan2(-(summit.x - from[0]), -(summit.z - from[1]));
    from = [from[0] + Math.sin(yaw) * 1500, from[1] + Math.cos(yaw) * 1500];
  }
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let clear = Math.max(0, realm.heightAt(from[0], from[1], 16)) + (+params.get('alt') || 380);
  if (!startAt) for (let d = 200; d <= 5000; d += 200) clear = Math.max(clear, realm.heightAt(from[0] + fx * d, from[1] + fz * d, 32) + 60 + d * 0.04);
  camera.position.set(from[0], clear, from[1]);
  if (summit && !startAt) ctl.fly.yaw = yaw;
  if (params.get('yaw')) ctl.fly.yaw = +params.get('yaw');
  ctl.fly.pitch = params.get('pitch') ? +params.get('pitch') : -0.12;
  const mode = params.get('view');
  if (mode === 'walk') ctl.setMode('walk', from); else if (mode === 'top') ctl.setMode('top', from);
}

// the grass and rock shaders built behind the loading screen, not when the first rock comes into view
tmark('names');
if (detail) await detail.warm(camera);
await towns.ready.catch(e => console.warn('realmkit towns', e?.message || e));
await trees.fx.warm(renderer, camera);      // V2: the falling leaves and wood chips, built now (not at the first chop)
weather.update(0, camera);                  // W5: the first weather picture, whole, before the first frame
await weather.warm(camera);                 // W5: rain, snow and splash shaders built now (hidden until it rains)
if (wildlife) lag.note('wildlife warmed ' + JSON.stringify(await wildlife.warm(camera)));   // S3c: the animals' shaders, fits, materials + two models
tmark('detail');

// ---------------------------------------------------------------- the traveller (Tabard, from Planet Kit's hero)
let hero = null, heroLoading = null;
function loadHero() {
  heroLoading ||= import('../../planetkit/js/hero.js').then(async m => {
    lag.note('traveller made');
    const h = m.createHero({ THREE, scene, quality: quality === 'high' ? 'medium' : 'low' });
    if (shadows.on) h.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    await h.ready; await h.warm(renderer, camera, scene); h.group.visible = ctl.mode === 'walk'; hero = h; return h;
  }).catch(e => { console.warn('realmkit hero', e); });
  return heroLoading;
}

// ---------------------------------------------------------------- UI
const views = [...document.querySelectorAll('[data-view]')];
// W4: the map view (2) is the full-screen map (js/mapview.js), drawn from the world data at every zoom; the 3D views
// rest while it is open. Closing it (Esc, B, 2 again) goes back to where you were; 1 / 3 fly / walk at its middle.
let maps = null, mapPrev = null;
function setView(mode, at) {
  lag.note('view ' + mode);
  if (drive?.seated) drive.session.exit(true);     // a view button while driving: out of the vehicle first
  if (mode === 'top' && maps) {
    if (ctl.mode !== 'top') mapPrev = { mode: ctl.mode, pos: camera.position.clone(), yaw: ctl.fly.yaw, pitch: ctl.fly.pitch, walker: { ...ctl.walker } };
    ctl.setMode('top', at);
    maps.full.open(at ? { x: at[0], z: at[1] } : {});
    input.setMode('top'); $('#touch-host').hidden = true;
    for (const b of views) b.classList.toggle('on', b.dataset.view === 'top');
    if (hero) hero.group.visible = false;
    updateHint();
    return;
  }
  if (maps?.full.isOpen) { maps.full.close(); $('#touch-host').hidden = false; if (mode === 'walk' && !at) at = [maps.full.view.x, maps.full.view.z]; }
  if (mode === 'walk' && !at) { const p = ctl.pick(0, ctl.mode === 'top' ? 0 : -0.2); at = p ? [p[0], p[2]] : [camera.position.x, camera.position.z]; }
  ctl.setMode(mode, at);
  input.setMode(mode);
  for (const b of views) b.classList.toggle('on', b.dataset.view === mode);
  if (mode === 'walk') loadHero();
  if (hero) hero.group.visible = mode === 'walk';
  updateHint();
}
for (const b of views) b.addEventListener('click', () => { b.blur(); if (b.dataset.view === 'top' && maps?.full.isOpen) closeMap(); else setView(b.dataset.view); });
/** Leave the full map for the view it was opened from, as it was. */
function closeMap() {
  const p = mapPrev; mapPrev = null;
  if (!p || p.mode === 'fly') { setView('fly'); if (p) { camera.position.copy(p.pos); ctl.fly.yaw = p.yaw; ctl.fly.pitch = p.pitch; } return; }
  setView('walk', [p.walker.x, p.walker.z]);
  Object.assign(ctl.walker, { yaw: p.walker.yaw, camYaw: p.walker.camYaw, camPitch: p.walker.camPitch, camDist: p.walker.camDist });
}

// ---------------------------------------------------------------- Drive Kit (2026-12-10): a jeep or a rover in front of the walker
// Jolt Physics loads only when Drive is pressed. Drive Kit knows nothing of Realm Kit: realm.groundAt is its ground source,
// the trunks and solid rocks near a vehicle its posts (drivekit/README.md).
let drive = null, driveLoading = null;
async function startDrive(model = 'jeep') {
  if (ctl.mode !== 'walk') setView('walk');
  driveLoading ||= (async () => {
    lag.note('drive: loading');
    const [{ createRealmDrive }] = await Promise.all([import('../../drivekit/js/realm-drive.js'), loadHero()]);
    drive = await createRealmDrive({ THREE, scene, camera, renderer, realm, ctl, input, lag, shadows: shadows.on, quality, getHero: () => loadHero(),
      trees, rocks: detail ? (x, z, r) => detail.colliders(x, z, r) : null, boxes: (x, z, r) => towns.colliders(x, z, r),
      hudHost: $('#drive-hud'), touchHost: $('#touch-host'), onSeated: () => updateHint() });
    return drive;
  })();
  await driveLoading;
  if (!drive.drive.vehicles.length) await drive.spawn(model);
  $('[data-drive]').classList.add('on');
  updateHint();
}
$('[data-drive]').addEventListener('click', e => { e.currentTarget.blur(); startDrive(); });
function onKey(code) {
  if (maps?.full.isOpen) {
    // the map has the keys: 1 flies and 3 walks at its middle, 2 goes back, M the panel, 4 a vehicle at its middle
    if (code === 'Digit1') setView('fly'); else if (code === 'Digit3') setView('walk'); else if (code === 'Digit2') closeMap();
    else if (code === 'Digit4') startDrive(); else if (code === 'KeyM') togglePanel();
    return;
  }
  if (drive && drive.onKey(code)) return;          // Drive Kit's keys (E get in, T tuning; all keys while seated)
  if (ctl.mode === 'walk' && chop.onKey(code)) return;   // F chops the tree in reach
  if (editBar && !editBar.hidden) { const k = { KeyR: 'road', KeyP: 'pad', KeyU: 'undo' }[code]; if (k) { editAct(k); return; } }
  if (code === 'Digit4') { startDrive(); return; }
  if (code === 'Digit1') setView('fly'); else if (code === 'Digit2') setView('top'); else if (code === 'Digit3') setView('walk');
  else if (code === 'KeyM') togglePanel();
}
// ---------------------------------------------------------------- H4: try the edits layer (?edit=1, or Look → Edit ground)
// A small bar: Road (R) sets a start, then an end — the road is planned (graded, cut / fill ≤ 6 m) and laid if it can be;
// Pad (P) lays a 12 × 12 m pad 10 m ahead, level with the ground under it; Undo (U) removes the newest edit; Clear all.
// On foot the road runs from where you stood to where you stand; flying, from the ground at the middle of the screen.
let editBar = null, roadStart = null;
// H5: the surface a road is laid with (painted per pixel: js/groundmat.js setEdits) — the Surface button cycles it
const EDIT_SURFACES = { dirt: { w: 4, grade: 0.18, label: 'Dirt' }, gravel: { w: 6, grade: 0.14, label: 'Gravel' }, paved: { w: 7, grade: 0.1, label: 'Paved' } };
let editSurface = EDIT_SURFACES[params.get('surface')] ? params.get('surface') : 'dirt';
function setupEditTool() {
  editBar = document.createElement('div');
  editBar.className = 'rk-edit'; editBar.hidden = params.get('edit') !== '1';
  editBar.innerHTML = '<span>Edit ground</span><button type="button" data-ed="road"><kbd>R</kbd>Road</button><button type="button" data-ed="surface" class="rk-edit-surf">' + EDIT_SURFACES[editSurface].label + '</button><button type="button" data-ed="pad"><kbd>P</kbd>Pad</button><button type="button" data-ed="undo"><kbd>U</kbd>Undo</button><button type="button" data-ed="clear">Clear</button><output></output>';
  document.body.append(editBar);                 // (not in #drive-hud: Drive Kit's session fills that one)
  editBar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); editAct(b.dataset.ed); });
  for (const b of document.querySelectorAll('[data-edittool]')) b.classList.toggle('on', !editBar.hidden);
  for (const b of document.querySelectorAll('[data-edittool]')) b.addEventListener('click', () => { editBar.hidden = !editBar.hidden; b.classList.toggle('on', !editBar.hidden); updateHint(); });
}
const editSay = t => { const o = editBar?.querySelector('output'); if (o) o.textContent = t; };
function editSpot(ahead = 0) {
  if (ctl.mode === 'walk') { const W = ctl.walker; return [W.x - Math.sin(W.yaw) * ahead, W.z - Math.cos(W.yaw) * ahead]; }
  const p = ctl.pick(0, ctl.mode === 'top' ? 0 : -0.2); return p ? [p[0], p[2]] : null;
}
function editAct(what) {
  if (what === 'road') {
    const at = editSpot(); if (!at) return;
    if (!roadStart) { roadStart = at; editSay('Road from here: go to its end and press Road again'); return; }
    const from = roadStart; roadStart = null;
    if (Math.hypot(at[0] - from[0], at[1] - from[1]) < 8) { editSay('Too short: a road needs 8 m or more'); return; }
    const S = EDIT_SURFACES[editSurface];
    const p = planRoad(realm, { pts: [from, at], w: S.w, grade: S.grade });
    if (!p.ok) { editSay(p.reason); return; }
    const rec = realm.edits.add({ ...p.rec, meta: { surface: editSurface } });
    editSay(`${S.label} road ${rec.id}: ${Math.round(p.length)} m, steepest ${Math.round(p.grade * 100)} %, cut ${p.cut.toFixed(1)} m, fill ${p.fill.toFixed(1)} m`);
  } else if (what === 'surface') {
    const k = Object.keys(EDIT_SURFACES); editSurface = k[(k.indexOf(editSurface) + 1) % k.length];
    const b = editBar?.querySelector('.rk-edit-surf'); if (b) b.textContent = EDIT_SURFACES[editSurface].label;
    editSay(`Roads are laid as ${EDIT_SURFACES[editSurface].label.toLowerCase()} (${EDIT_SURFACES[editSurface].w} m wide, ${Math.round(EDIT_SURFACES[editSurface].grade * 100)} % at most)`);
  } else if (what === 'pad') {
    const at = editSpot(10); if (!at) return;
    const yaw = ctl.mode === 'walk' ? -ctl.walker.yaw : 0;
    const p = planPad(realm, { x: at[0], z: at[1], w: 12, d: 12, yaw });
    if (!p.ok) { editSay(p.reason); return; }
    const rec = realm.edits.add(p.rec);
    editSay(`Pad ${rec.id}: 12 × 12 m at ${p.rec.y.toFixed(1)} m, cut ${p.cut.toFixed(1)} m, fill ${p.fill.toFixed(1)} m`);
  } else if (what === 'undo') {
    const L = realm.edits.list(); if (!L.length) { editSay('Nothing to undo'); return; }
    realm.edits.remove(L[L.length - 1].id); editSay('Removed ' + L[L.length - 1].id);
  } else if (what === 'clear') { realm.edits.clear(); roadStart = null; editSay('Every edit removed'); }
}
function updateHint() {
  if (drive?.seated) { $('#hint').textContent = 'W / S gas and brake (hold S to reverse) · A D steer · Space handbrake · E get out · X or 1–4 seats · C camera · T tuning'; return; }
  if (editBar && !editBar.hidden && !drive?.seated) { $('#hint').textContent = 'Edit ground: R road (start, then end) · P pad ahead · U undo · ' + (ctl.mode === 'walk' ? 'W A S D run · 1 flies' : 'W A S D fly · 3 walks'); return; }
  if (drive && ctl.mode === 'walk') { $('#hint').textContent = 'W A S D run · F chop a tree · E get in a vehicle near you · T tuning · Jeep / Rover add one in front of you · 1 flies again'; return; }
  $('#hint').textContent = ctl.mode === 'fly' ? 'W A S D fly · Q / E down / up · Shift faster · drag to look · 3 walks here'
    : ctl.mode === 'top' ? 'Drag or W A S D to move · wheel, pinch or + / − to zoom · tap a place to go there · double-tap walks there · 1 flies, 3 walks at the middle · Esc back'
      : 'W A S D run · Shift walk · Space jump · F chop a tree · drag to turn the camera · wheel zooms · 1 flies again';
}
const panel = $('#panel'), panelBtn = $('#panel-btn');
function togglePanel(on = panel.hidden) { panel.hidden = !on; panelBtn.setAttribute('aria-expanded', on); if (on) drawMap(); }
$('#map-full').addEventListener('click', () => { if (coarse) togglePanel(false); setView('top'); });
panelBtn.addEventListener('click', () => togglePanel());
for (const t of document.querySelectorAll('[data-tab]')) t.addEventListener('click', () => {
  for (const o of document.querySelectorAll('[data-tab]')) o.classList.toggle('on', o === t);
  for (const p of document.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== t.dataset.tab;
});
// header
const land0 = realm.features.filter(f => f.kind === 'land');
$('#realm-name').textContent = `Realm ${seed}`;
$('#realm-sub').textContent = `${(realm.size / 1000).toFixed(0)} × ${(realm.size / 1000).toFixed(0)} km · ${land0.length} lands · ${realm.stats.rivers} rivers`;
// the map
const mapCanvas = $('#map'), mapCtx = mapCanvas.getContext('2d');
let mapMode = 'land', mapImg = {};
// W4: the panel's map is the full map's picture (the same pieces and names); "Lands by kind" puts the provinces'
// colours under the same names
async function drawMap() {
  if (!maps) return;
  if (mapMode === 'land') { maps.drawInto(mapCanvas); return; }
  if (!mapImg[mapMode]) {
    const r = await pool.call({ op: 'map', px: 512, opts: { mode: mapMode } });
    const c = document.createElement('canvas'); c.width = c.height = 512;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.img.buffer), 512, 512), 0, 0);
    mapImg[mapMode] = c;
  }
  maps.drawInto(mapCanvas, null, { image: mapImg[mapMode] });
}
for (const b of document.querySelectorAll('[data-mapmode]')) b.addEventListener('click', () => { mapMode = b.dataset.mapmode; for (const o of document.querySelectorAll('[data-mapmode]')) o.classList.toggle('on', o === b); drawMap(); });
let lastTap = 0;
mapCanvas.addEventListener('click', e => {
  const r = mapCanvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * realm.size, z = (e.clientY - r.top) / r.height * realm.size;
  const now = performance.now();
  if (now - lastTap < 350) setView('walk', [x, z]); else if (ctl.mode === 'top') ctl.setMode('top', [x, z]); else { ctl.setMode('fly'); setView('fly'); ctl.setMode('fly', [x, z]); }
  lastTap = now;
  if (coarse) togglePanel(false);
});
// legend: the lands by kind with their area
{
  const area = {}; for (const f of land0) area[f.province] = (area[f.province] || 0) + f.size;
  const PAL = ['#6a9f4c', '#2f6b3a', '#7c8f6a', '#e2c78a', '#c0603e', '#c8b060', '#a59cc0', '#e8eef4', '#4f8a7a', '#3e3838', '#2e8a40', '#cfe0ee', '#d8a058', '#2a5c8a'];
  const ids = Object.keys(PROVINCES);
  $('#legend').innerHTML = Object.entries(area).sort((a, b) => b[1] - a[1]).map(([id, km]) => `<li><i style="background:${PAL[ids.indexOf(id) % PAL.length]}"></i>${PROVINCES[id].label}<small>${km} km²</small></li>`).join('');
}
// places
const KIND_ICON = {
  land: '<path d="M3 17l5-8 4 5 3-3 6 6z"/>', scarp: '<path d="M3 19h6v-5h4v-5h8"/>', summit: '<path d="M3 19l7-13 3 5 2-3 6 11z"/>', pass: '<path d="M3 18l6-10 3 4 3-4 6 10M9 18l3-4 3 4"/>',
  delta: '<path d="M12 3v8M12 11l-7 9M12 11v9M12 11l7 9M4 20h16"/>',
  waterfall: '<path d="M5 4h14M8 4v9m4-9v12m4-12v8M6 20c2-2 4-2 6 0s4 2 6 0"/>', volcano: '<path d="M3 19l6-10h6l6 10zM10 9l2-4 2 4"/>',
  oasis: '<path d="M12 21V9m0 0c-2-3-6-3-7-1m7 1c2-3 6-3 7-1M12 9c-1-3 1-5 3-5M4 21c3-2 13-2 16 0"/>', saltflat: '<path d="M3 15h18M6 12h12M8 18h8"/>',
  lake: '<path d="M3 13c3-2 6 2 9 0s6-2 9 0M3 17c3-2 6 2 9 0s6-2 9 0"/>',
  river: '<path d="M4 3c4 4-2 7 2 11s6 3 6 7M12 3c4 4-2 7 2 11s6 3 6 7"/>', town: '<path d="M4 20V11l5-4 5 4v9M14 20v-7l3-3 3 3v7M3 20h18M8 20v-4h2v4"/>', harbour: '<path d="M12 5v15M8 9h8M5 14c1 4 4 6 7 6s6-2 7-6M12 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3"/>', canyon: '<path d="M3 5h6v14M21 5h-6v14M9 19h6"/>',
};
let placeKind = 'all';
function drawPlaces() {
  const kinds = ['all', ...new Set(realm.features.map(f => f.kind))];
  $('#place-filter').innerHTML = kinds.map(k => `<button type="button" data-k="${k}" class="${k === placeKind ? 'on' : ''}">${k === 'all' ? 'All' : FEATURE_PLURAL[k] || FEATURE_KINDS[k]}</button>`).join('');
  const list = realm.features.filter(f => placeKind === 'all' || f.kind === placeKind);
  $('#places').innerHTML = list.map(f => `<li><span class="k"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${KIND_ICON[f.kind] || ''}</svg></span><span class="t"><b>${f.name || FEATURE_KINDS[f.kind]}</b><span>${FEATURE_KINDS[f.kind]} · ${f.about}</span></span><button type="button" data-go="${f.id}">Fly to</button><button type="button" data-walk="${f.id}">Walk</button></li>`).join('');
}
$('#place-filter').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { placeKind = b.dataset.k; drawPlaces(); } });
$('#places').addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-walk]'); if (!b) return;
  const f = realm.features.find(o => o.id === (b.dataset.go || b.dataset.walk));
  if (b.dataset.walk) { setView('walk', [f.x + (f.kind === 'summit' ? 0 : 0), f.z]); }
  else flyTo(f);
  if (coarse) togglePanel(false);
});
await namesReady; drawPlaces();
// W4 maps: built once the names are in (the names are placed per zoom)
const youNow = () => {
  if (ctl.mode === 'walk' || (ctl.mode === 'top' && mapPrev?.mode === 'walk')) { const W = ctl.walker; return { x: W.x, z: W.z, yaw: -W.yaw }; }
  const p = ctl.mode === 'top' && mapPrev ? mapPrev.pos : camera.position, yaw = ctl.mode === 'top' && mapPrev ? mapPrev.yaw : ctl.fly.yaw;
  if (drive?.seated) { const fw = new THREE.Vector3(); camera.getWorldDirection(fw); return { x: camera.position.x, z: camera.position.z, yaw: Math.atan2(fw.x, -fw.z) }; }
  return { x: p.x, z: p.z, yaw: -yaw };
};
maps = createMaps({ realm, pool, host: document.body, coarse, quality, lag, you: youNow,
  onGo: (go, x, z) => { if (go === 'map') { setView('top'); return; } if (go === 'walk') setView('walk', [x, z]); else { setView('fly'); ctl.setMode('fly', [x, z]); } },
  onClose: () => closeMap() });
maps.full.follow(v => { ctl.top.x = v.x; ctl.top.z = v.z; ctl.top.alt = Math.max(250, Math.min(70000, v.mpp * innerHeight * 0.9)); });
maps.mini.on = store.get('minimap', '1') !== '0';
towns.shapes(list => maps.setHouses(list));
// W5: the weather as a map layer (a button on the full map; ?wxmap=1 opens with it on)
maps.setOverlay((ctx, v, w, h) => weather.mapLayer(ctx, v, w, h), 'Weather');
if (params.get('wxmap') === '1') maps.overlayOn = true;
// H13: map layers on the review page — the realm's own places as filterable pins (towns, summits and passes, waterfalls,
// lakes as areas), your own pins (kept in this browser per seed), the filters (chips with counts) and the built-in roads
// by surface. A game registers its own the same way (README "Map layers (H13)").
{
  const F = realm.features, kept = a => a.filter(Boolean);
  const named = new Map((maps.items || []).map(i => [i.id, i.text]));
  const nameOf = f => f.name || named.get(f.id) || f.about || f.kind;
  maps.layers.add({ id: 'towns', label: 'Towns', colour: '#c4693e', shape: 'hex', group: 'Places', items: kept((realm.net?.towns || []).map(t => {
    const f = F.find(q => q.kind === 'town' && Math.hypot(q.x - t.x, q.z - t.z) < 300);
    // (the realm names its own places: a pin's name is on its card, not a second label beside the realm's — towns, heights, falls)
    return { id: t.id, x: t.x, z: t.z, card: { title: (f && nameOf(f)) || t.about || 'Town', lines: [t.about, `About ${Math.round(t.R)} m across`].filter(Boolean) } };
  })) });
  maps.layers.add({ id: 'heights', label: 'Summits and passes', colour: '#ece6d6', shape: 'triangle', group: 'Places', labelMpp: 30, items: F.filter(f => f.kind === 'summit' || f.kind === 'pass' || f.kind === 'volcano').map(f => ({ id: f.id, x: f.x, z: f.z, card: { title: nameOf(f), lines: [f.about, `${Math.round(f.y || 0)} m up`].filter(Boolean) } })) });
  maps.layers.add({ id: 'falls', label: 'Waterfalls', colour: '#4f86d8', shape: 'drop', group: 'Places', items: F.filter(f => f.kind === 'waterfall').map(f => ({ id: f.id, x: f.x, z: f.z, card: { title: nameOf(f), lines: [f.about].filter(Boolean) } })) });
  maps.layers.add({ id: 'lakes', label: 'Lakes', colour: '#3fb5a8', shape: 'area', group: 'Places', mini: false, items: F.filter(f => f.kind === 'lake').map(f => ({ id: f.id, x: f.x, z: f.z, area: Math.max(60, Math.sqrt((f.size || 1) * 1e4 / Math.PI)), label: nameOf(f), card: { lines: [f.about].filter(Boolean) } })) });
  const pinKey = `pins.${realm.seed ?? params.get('seed') ?? 1}`;
  let saved = []; try { saved = JSON.parse(store.get(pinKey, '[]')) || []; } catch { saved = []; }
  maps.pins.enable({ list: saved, onChange: list => store.set(pinKey, JSON.stringify(list)) });
  let off = []; try { off = JSON.parse(store.get('mapHidden', '[]')) || []; } catch { off = []; }
  maps.layers.setHidden(off);
  maps.layers.onChange(h => store.set('mapHidden', JSON.stringify(h)));
}
if (params.get('view') === 'top') setView('top');
// H4: the edits layer — every edit rebuilds the ground, trees, grass, rocks, map pieces and Drive Kit's patch over it
const editLayer = attachEditLayer({ realm, pool, ground, trees, detail, maps, treeEdits: edits, drive: () => drive, lag, initial: false });
let groundSave = 0;
realm.edits.onChange(() => { clearTimeout(groundSave); groundSave = setTimeout(() => cache.putGround(cacheKey, realm.edits.toJSON()), 1200); });
setupEditTool();
for (const b of document.querySelectorAll('[data-minimap]')) {
  b.classList.toggle('on', (b.dataset.minimap === '1') === maps.mini.on);
  b.addEventListener('click', () => { maps.mini.on = b.dataset.minimap === '1'; store.set('minimap', b.dataset.minimap); for (const o of document.querySelectorAll('[data-minimap]')) o.classList.toggle('on', o === b); });
}
/** Stand back from a place and look at it (from the side the sun lights, a little above it). */
function flyTo(f, { back = null, lift = null, ang = null } = {}) {
  ang ??= f.toward ? Math.atan2(-f.toward[0], -f.toward[1]) + Math.PI : 0.35;
  setView('fly');
  back ??= f.kind === 'scarp' ? 1500 : f.kind === 'land' ? 2600 : f.kind === 'summit' || f.kind === 'volcano' ? 5200 : f.kind === 'canyon' ? 700 : f.kind === 'river' ? 2400 : f.kind === 'harbour' ? 900 : f.kind === 'delta' ? 3000 : f.kind === 'town' ? 420 : 1100;
  const bx = f.x + Math.sin(ang) * back, bz = f.z + Math.cos(ang) * back;
  const gy = Math.max(0, realm.heightAt(bx, bz, 16)), fy = Math.max(0, f.kind === 'land' ? realm.heightAt(f.x, f.z, 16) : (f.y ?? realm.heightAt(f.x, f.z, 16)));
  camera.position.set(bx, Math.max(gy + 60, fy + (lift ?? back * 0.16)), bz);
  ctl.fly.yaw = ang; ctl.fly.pitch = -Math.atan2(camera.position.y - fy, back) * 0.95;
}
// make a new realm (reloads with the settings in the address)
$('#seed').value = seed;
for (const [id, v] of [['size', brief.size], ['region', brief.regionSize ?? 6500]]) $('#' + id).value = String(v);
$('#mountains').value = brief.mountains; $('#mountains-out').textContent = Math.round(brief.mountains * 100) + '%';
$('#mountains').addEventListener('input', e => { $('#mountains-out').textContent = Math.round(e.target.value * 100) + '%'; });
function make(s, fresh = false) {
  const q = new URLSearchParams({ seed: s, size: $('#size').value, region: $('#region').value, mountains: $('#mountains').value });
  if (+q.get('size') <= SMALL_REALM.maxSize) q.delete('region');          // small realms: the kit's own ~1 km lands
  if (fresh) q.set('fresh', '1');          // made again, not loaded from this browser's store
  for (const k of ['seed', 'size', 'region', 'mountains']) if (q.has(k)) store.set(k, q.get(k));
  location.search = q.toString();
}
$('#make').addEventListener('click', () => make(Math.max(1, Math.floor(+$('#seed').value || 1)), true));
$('#reroll').addEventListener('click', () => make(1 + Math.floor(Math.random() * 99999)));
$('#stats').innerHTML = [
  ['Lands', land0.length], ['Kinds of land', realm.stats.provinces], ['Mountain ranges', realm.stats.ranges], ['Passes', realm.stats.passes],
  ['Rivers', `${realm.stats.wet} (${realm.stats.km} km)`], ['Dry washes', realm.stats.washes], ['Lakes', realm.stats.lakes], ['Salt flats', realm.stats.saltflats],
  ['Oases', realm.stats.oases], ['Towns', realm.net?.towns.length ?? 0], ['Roads', `${realm.net?.stats.roadKm ?? 0} km, ${realm.net?.bridges.length ?? 0} bridges`], ['Trails', `${realm.net?.stats.trailKm ?? 0} km, ${realm.net?.fords.length ?? 0} fords`], ['Waterfalls', realm.features.filter(f => f.kind === 'waterfall').length], ['Made in', `${(genMs / 1000).toFixed(1)} s`],
].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
// look
const fmtTime = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
$('#time').value = hours; $('#time-out').textContent = fmtTime(hours);
$('#time').addEventListener('input', e => { hours = +e.target.value; $('#time-out').textContent = fmtTime(hours); weather.setTime(hours); store.set('time', hours); });
// W5: the day (the weather goes on from day to day), the clock, the weather (live or a kind picked), the clouds' quality
const showDay = () => { $('#day-out').textContent = 'Day ' + (weather.day + 1); };
showDay();
for (const [id, d] of [['#day-prev', -1], ['#day-next', 1]]) $(id).addEventListener('click', () => { weather.setDay(weather.day + d); store.set('day', weather.day); showDay(); });
const segOn = (sel, attr, v) => { for (const b of document.querySelectorAll(sel + ' [' + attr + ']')) b.classList.toggle('on', b.getAttribute(attr) === String(v)); };
segOn('#clock', 'data-clock', weather.clock); segOn('#wx', 'data-wx', weather.mode); segOn('#cloudq', 'data-cq', cloudQ);
$('#clock').addEventListener('click', e => { const b = e.target.closest('[data-clock]'); if (!b) return; weather.setClock(+b.dataset.clock); store.set('clock', b.dataset.clock); segOn('#clock', 'data-clock', b.dataset.clock); });
$('#wx').addEventListener('click', e => { const b = e.target.closest('[data-wx]'); if (!b) return; weather.setMode(b.dataset.wx); store.set('wx', b.dataset.wx); segOn('#wx', 'data-wx', b.dataset.wx); });
$('#cloudq').addEventListener('click', e => { const b = e.target.closest('[data-cq]'); if (!b) return; cloudQ = b.dataset.cq; clouds.setQuality(cloudQ); sky.setCirrus(cloudQ === 'low' ? 0 : 0.35); store.set('clouds', cloudQ); segOn('#cloudq', 'data-cq', cloudQ); });
$('#haze').value = haze; $('#haze-out').textContent = haze.toFixed(1) + '×';
$('#haze').addEventListener('input', e => { haze = +e.target.value; $('#haze-out').textContent = haze.toFixed(1) + '×'; weather.setHaze(haze); store.set('haze', haze); });
// S7: the Water sound switch
for (const b of document.querySelectorAll('[data-wsound]')) {
  b.classList.toggle('on', (b.dataset.wsound === '1') === soundOn);
  b.addEventListener('click', () => { soundOn = b.dataset.wsound === '1'; store.set('sound', b.dataset.wsound); if (soundOn) waterSound.start(); else waterSound.stop(); for (const o of document.querySelectorAll('[data-wsound]')) o.classList.toggle('on', o === b); });
}
// S3c: the Wildlife switch
for (const b of document.querySelectorAll('[data-fauna]')) {
  b.classList.toggle('on', (b.dataset.fauna === '1') === !!wildlife?.on);
  b.disabled = !wildlife;
  b.addEventListener('click', () => { wildlife?.setOn(b.dataset.fauna === '1'); store.set('wildlife', b.dataset.fauna); for (const o of document.querySelectorAll('[data-fauna]')) o.classList.toggle('on', o === b); });
}
// R6: the frame-rate cap
// (declared here, before the Look tab's buttons read it: see frameCap below)
let fpsCap = +(params.get('fps') ?? store.get('fps', 60)) || 0, lastDrawT = -1e9, stillT = 0;
segOn('#fpscap', 'data-fps', fpsCap);
$('#fpscap').addEventListener('click', e => { const b = e.target.closest('[data-fps]'); if (!b) return; fpsCap = +b.dataset.fps; store.set('fps', fpsCap); segOn('#fpscap', 'data-fps', fpsCap); });
for (const b of document.querySelectorAll('[data-q]')) {
  b.classList.toggle('on', b.dataset.q === quality);
  b.addEventListener('click', () => { store.set('quality', b.dataset.q); const q = new URLSearchParams(location.search); q.set('q', b.dataset.q); location.search = q.toString(); });
}
updateHint();

// ---------------------------------------------------------------- the frame
let lastT = performance.now(), fps = 60, settledOnce = false, frameN = 0, warming = false;
const warm = createShaderWarm({ renderer, scene, camera });
const WARM = params.get('warm') !== '0';            // ?warm=0: without the warm-up and the guard (before / after)
// each part of the frame timed; a slow one is marked in the lag record
const timed = (name, f) => { const t0 = performance.now(); f(); const d = performance.now() - t0; if (d > 8) lag.note(name + ' ' + Math.round(d) + ' ms'); };
// R6 (owner report 302: "Fan spins loudly while game is running. Does it need framerate limiter?"): a frame-rate cap
// (30 / 60 / none, default 60 — a 120–144 Hz screen drew twice as often for nothing) and an idle rate: when the camera,
// the input and any vehicle have been still for IDLE_AFTER s, 20 frames a second until something moves. (A hidden tab
// draws nothing: the browser stops its frames.) ?fps=30|60|0
const IDLE_AFTER = 4, IDLE_FPS = 20, lastCam = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion() };
function frameCap(t) {
  const moved = camera.position.distanceToSquared(lastCam.p) > 1e-6 || 1 - Math.abs(camera.quaternion.dot(lastCam.q)) > 1e-8 || drive?.seated || input.active?.();
  if (moved) { stillT = 0; lastCam.p.copy(camera.position); lastCam.q.copy(camera.quaternion); }
  const cap = stillT > IDLE_AFTER ? (fpsCap ? Math.min(fpsCap, IDLE_FPS) : IDLE_FPS) : fpsCap;
  if (cap && t - lastDrawT < 1000 / cap - 2) return false;
  stillT += lastDrawT > 0 ? Math.min(0.25, (t - lastDrawT) / 1000) : 0;
  lastDrawT = t;
  return true;
}
function frame(t) {
  requestAnimationFrame(frame);
  if (!frameCap(t)) { lag.skip(); return; }        // held back by the cap / idle rate: not lag (#319)
  lag.begin(t); camRef = camera;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; frameN++;
  fps = fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  const inp = input.read(ctl.mode);
  if (maps?.full.isOpen) {
    // the full map: the 3D world rests (no ground, trees or drawing) while the map has the screen
    maps.full.update(dt, inp);
    if (frameN % 15 === 0 && !panel.hidden && mapMode && maps.busy) drawMap();
    lag.mid(); lag.end();
    return;
  }
  if (!drive?.seated) ctl.update(dt, inp);
  if (hero && ctl.mode === 'walk' && !drive?.seated) {
    const W = ctl.walker;
    hero.group.visible = true;
    hero.group.position.set(W.x, W.swim >= 1 ? W.y : W.y, W.z);
    hero.group.rotation.set(0, W.yaw + Math.PI, 0);
    hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: W.swim >= 1 ? 1 : Math.min(0.99, W.swim), turn: -W.turn * 0.2, grounded: W.grounded });
    hero.update(dt);
  }
  if (drive) timed('drive', () => drive.update(dt, inp));    // vehicles, riders, the drive camera (Drive Kit)
  chop.update(dt, ctl.mode === 'walk' && !drive?.seated);
  camera.updateMatrixWorld();
  timed('weather', () => weather.update(dt, camera));     // W5: the clock, the weather here, clouds, rain, wind, fog
  sky.update(camera, t / 1000);
  timed('shadows', () => shadows.update(camera));
  look.update(camera, sky.env);
  timed('ground', () => ground.update(camera));
  water.update(camera, t / 1000);
  if (waterSound.on && frameN % 6 === 0) waterSound.set(waterSoundLevels(camera.position));
  wind.update(dt);
  timed('trees', () => trees.update(camera, dt, sky.env));
  timed('detail', () => detail?.update(camera, hero && ctl.mode === 'walk' ? hero.group.position : null));
  timed('towns', () => towns.update(camera));
  if (wildlife) timed('wildlife', () => wildlife.update(dt, camera, { walker: ctl.mode === 'walk' && !drive?.seated ? ctl.walker : null, threats: drive?.drive?.vehicles ? drive.drive.vehicles.map(v => v.cur?.pos && { x: v.cur.pos[0], z: v.cur.pos[2] }).filter(Boolean) : [] }));
  lag.mid();
  if (warm && WARM) warm.guard();             // a mesh with shaders not built yet waits out of the picture (no mid-frame build)
  renderer.render(scene, camera);
  if (maps && settledOnce) maps.mini.update(drive?.seated ? 'drive' : ctl.mode, camera.position.y - Math.max(0, realm.heightAt(camera.position.x, camera.position.z, 32)));
  lag.end();
  if (!settledOnce && !warming && ground.settled && frameN > 10) {
    // every material in view now, in its screen and shadow forms, built behind the loading screen
    warming = true; markStage('ground'); tmark('ground');
    // (the traveller too: made behind the loading screen, not on the first walk — its shaders were a ~0.4 s stall)
    Promise.all(WARM ? [warm.all(), loadHero()] : [{ materials: 0, ms: 0 }]).then(([r]) => {
      trees.dropWarm?.();             // #319: the tree shaders' stand-ins (built above with everything else)
      settledOnce = true; readyAt = performance.now(); tmark('ready');
      maps?.prefetch(2);              // W4: the far zoom levels drawn ahead (the first map is sharp at once) lag.note('shaders warmed ' + r.materials + ' (' + r.ms + ' ms)');
      // #319: Drive Kit's code and Jolt Physics fetched and compiled while nothing else is going on, so the first
      // vehicle does not wait for them (the first Drive press was a 1.5 s load on the owner's PC)
      const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 6000 }) : setTimeout(f, 3000));
      if (params.get('drive') !== '0') idle(() => { Promise.all([import('../../drivekit/js/realm-drive.js'), import('../../drivekit/js/jolt.js').then(m => m.loadJolt())]).then(() => lag.note('drive: preloaded')).catch(e => console.warn('realmkit drive preload', e?.message || e)); });
      $('#loading').classList.add('done'); document.body.dataset.ready = '1';
    });
  }
  if (frameN % 15 === 0) {
    if (weather.clock > 0) { hours = weather.hours; if (!panel.hidden) { $('#time').value = hours; $('#time-out').textContent = fmtTime(hours); showDay(); } if (frameN % 600 === 0) { store.set('time', hours.toFixed(2)); store.set('day', weather.day); } }
    if (!panel.hidden && !$('[data-pane="look"]').hidden) $('#wx-here').textContent = weather.describe();
    if (!panel.hidden) {
      if (!$('[data-pane="map"]').hidden) drawMap();          // the panel's map: you on it, pieces as they come
      $('#perf').innerHTML = [['Frames a second', Math.round(fps)], ['Ground pieces', `${ground.stats.drawn} drawn · ${ground.stats.built} kept`], ['Triangles', `${Math.round(ground.stats.tris / 1000)} k`], ['Building', `${ground.stats.pending} (${ground.stats.buildMs.toFixed(0)} ms each)`], ['Trees near', trees.stats.near], ['Trees far', trees.stats.far], ...(detail ? [['Rocks and props', `${detail.stats.drawn} drawn · ${detail.stats.meshes} draws`], ['Grass slots', `${Math.round(detail.cover.stats.slots / 1000)} k · ${detail.cover.drawn} draws`]] : []), ...(wildlife ? [['Wildlife', wildlife.on ? (wildlife.stats.active ? `${wildlife.stats.animals} animals · ${wildlife.stats.herds} herds, ${wildlife.stats.flocks} flocks, ${wildlife.stats.critters} small` : 'none up here') : 'off']] : []), ['Height here', `${Math.round(camera.position.y)} m`]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    }
  }
}
// ---------------------------------------------------------------- lag reports (Look tab + a toast after a long freeze)
// Posted to games.radgh.com /api/report/realmkit (realmkit is in the API's REPORT_GAMES since 2026-12-10), kind 'lag'; no account needed.
const lagView = () => ({ view: ctl.mode, at: [Math.round(camera.position.x), Math.round(camera.position.y), Math.round(camera.position.z)], seed: realm.seed ?? params.get('seed'), size: realm.size, quality, ua: navigator.userAgent, screen: [innerWidth, innerHeight], from: location.pathname + location.search });
// (2026-12-12: through the UI Kit reporter like every game — kept on the device first, sent later when it cannot go now)
async function sendLag(text) {
  const body = lagPayload(reporter, text, lag, diagnostics(renderer, { settings: { quality }, lag }), { state: lagView() });
  const ok = await reporter.send(body);
  window.realmkit.lagSent = ok ? { body } : { error: reporter.lastError, body };
  return ok;
}
function drawLagSummary() {
  const S = lag.summary(), st = S.stalls;
  $('#lag-sum').textContent = `Last ${S.seconds} s: ${S.fps ?? '–'} frames a second, ${st.total} stall${st.total === 1 ? '' : 's'} (50 ms+), ${st.over250} over a quarter second, worst ${S.frameMs.worst ?? '–'} ms.`;
}
$('#lag-send').addEventListener('click', async e => {
  const b = e.currentTarget, msg = $('#lag-msg'); b.disabled = true; msg.textContent = 'Sending…';
  const ok = await sendLag($('#lag-text').value.trim());
  msg.textContent = ok ? 'Thank you, your lag report was sent.' : 'Could not send it just now. Try again in a minute.';
  if (ok) $('#lag-text').value = '';
  b.disabled = false;
});
for (const t of document.querySelectorAll('[data-tab="look"]')) t.addEventListener('click', drawLagSummary);
setInterval(() => { if (!panel.hidden) drawLagSummary(); }, 2000);
const toast = $('#lag-toast');
let toastQuiet = 0, toastTimer = 0, readyAt = 0;
lag.onStall = row => {
  // (not in the first seconds after the loading screen: the first full pictures upload then, recorded but not offered)
  if (row.ms < 1000 || !settledOnce || performance.now() < toastQuiet || performance.now() - readyAt < 4000) return;
  toastQuiet = performance.now() + 60000;
  toast.querySelector('span').textContent = `That was a ${(row.ms / 1000).toFixed(1)} s freeze. Send a lag report so it can be fixed?`;
  toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 15000);
};
toast.querySelector('[data-no]').addEventListener('click', () => { toast.hidden = true; toastQuiet = performance.now() + 300000; });
toast.querySelector('[data-send]').addEventListener('click', async e => {
  const b = e.currentTarget, sp = toast.querySelector('span'); b.disabled = true; sp.textContent = 'Sending…';
  const ok = await sendLag('(from the freeze toast)');
  sp.textContent = ok ? 'Thank you, sent.' : 'Could not send it just now. The Realm panel (Look) can try again.';
  b.disabled = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 2500);
});

// ---------------------------------------------------------------- ☰ menu: Report a bug / suggestion (R5, owner 2026-12-11:
// "Realm kit has no bug report tool so I can't report it"). UI Kit's reporter + window (game-standards §4/§5: in the ☰
// menu, never a floating button), posted to games.radgh.com /api/report/realmkit → playground.reports. Each report
// carries what is needed to stand in the same spot again: the seed and realm settings, the camera, the view, the
// vehicle and the quality tier.
const windows = createWindows({ closeIcon: '×' });
const where = () => {
  const c = camera.position, d = camera.getWorldDirection(new THREE.Vector3());
  return {
    seed: realm.seed ?? seed, size: realm.size, region: params.get('region') || store.get('region', null), mountains: params.get('mountains') || store.get('mountains', null),
    view: ctl.mode, camera: { at: [+c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)], look: [+d.x.toFixed(3), +d.y.toFixed(3), +d.z.toFixed(3)] },
    walker: ctl.mode === 'walk' ? { at: [+ctl.walker.x.toFixed(1), +ctl.walker.y.toFixed(1), +ctl.walker.z.toFixed(1)], yaw: +ctl.walker.yaw.toFixed(3) } : null,
    ground: +realm.groundAt(c.x, c.z).toFixed(2), drive: drive?.seated ? (drive.session?.vehicle?.kind || drive.session?.current?.kind || 'seated') : null,
    quality, url: location.pathname + location.search,
  };
};
const reporter = createReporter({
  game: 'realmkit', routes: ['/api/report/realmkit'], context: () => ({ build: 'realmkit', state: where() }),
  // through the account API (games.radgh.com from anywhere, the local API on a dev machine), like the lag reports
  fetch: async (url, o) => { await account.call('/report/realmkit', { method: 'POST', body: JSON.parse(o.body), signal: o.signal }); return { ok: true }; },
});
// the canvas keeps no picture between frames: draw one and take it straight away
reporter.screenshot = () => { try { renderer.render(scene, camera); let s = canvas.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = canvas.toDataURL('image/jpeg', 0.3); return s.length <= 400000 ? s : null; } catch { return null; } };
// (Reports still waiting from an earlier visit go by themselves: UI Kit's reporter flushes them on start.)
function openMenu() {
  windows.open({
    id: 'menu', title: 'Realm Kit', size: 'narrow', cls: 'rk-menu',
    render(body) {
      body.innerHTML = `<div class="rk-menu-list">
        <button type="button" class="uk-btn uk-primary" data-report>Report a bug / suggestion</button>
        <button type="button" class="uk-btn" data-lag>Send a lag report</button>
        <a class="uk-btn" href="https://games.radgh.com/tools/">Back to tools</a></div>`;
      body.querySelector('[data-report]').onclick = () => { windows.back(); report(); };
      body.querySelector('[data-lag]').onclick = () => { windows.back(); lagReport(); };
    },
  });
}
function report() {
  openReport({ reporter, open: o => windows.open(o), text: { title: 'Report a bug / suggestion', withShot: 'A picture of your screen, where you are and the realm seed go with it.' } });
}
// ☰ → Send a lag report (UI Kit's window: the last two minutes' frame graph, the numbers, the device)
function lagReport() {
  openLagReport({ reporter, lag, open: o => windows.open(o), renderer, settings: () => ({ quality, fpsCap }), extra: () => ({ state: lagView() }) });
}
// ☰ is the shared tool header's menu (shared/tool-header.js): its rows open this page's UI Kit windows
// Share (the tool header) puts the view in the address: the realm, where the camera is, which way it looks, the view
currentHeader()?.setState(() => {
  const c = camera.position, g = Math.max(0, realm.heightAt(c.x, c.z, 16));
  return { seed: realm.seed ?? seed, at: `${Math.round(c.x)},${Math.round(c.z)}`, alt: Math.max(20, Math.round(c.y - g)), yaw: ctl.fly.yaw.toFixed(2), pitch: ctl.fly.pitch.toFixed(2), view: ctl.mode === 'walk' || ctl.mode === 'top' ? ctl.mode : null };
});
// Picture (the tool header): draw one frame and read it straight away (the canvas keeps no picture between frames)
currentHeader()?.setShot(() => { renderer.render(scene, camera); return canvas.toDataURL('image/png'); });
// T3: Picture quality (its own: the realm is made again at the new one) + Full screen in ☰ (shared/tool-stage.js)
stageMenu({ quality: { value: () => quality, pick: q => { if (q === quality) return; store.set('quality', q); const u = new URL(location.href); u.searchParams.set('q', q); location.href = u.toString(); }, note: 'Sharper and further, or faster. The realm is made again.' } });
currentHeader()?.addMenu(
  { label: 'Report a bug / suggestion', primary: true, run: () => report() },
  { label: 'Send a lag report', run: () => lagReport() },
);

requestAnimationFrame(frame);
window.realmkit = { get editLayer() { return editLayer; }, groundEdits: realm.edits, planRoad: o => planRoad(realm, o), planPad: o => planPad(realm, o), editAct, reportPreview: () => { const r = reporter.payload('(preview)'); delete r.shot; return r; }, openMenu, lagReport, reporter, waterSound: { start: () => waterSound.start(), get on() { return waterSound.on; }, levels: () => waterSoundLevels(camera.position) }, weather, clouds, realm, camera, ctl, towns, get maps() { return maps; }, closeMap, ground, look, lag, sendLag, get warm() { return warm.stats; }, trees, edits, chop, detail, wind, wildlife, water, waterNear, shadows, scene, setView, sky, renderer, flyTo, startDrive, get drive() { return drive; }, get settled() { return ground.settled && trees.settled && (!detail || detail.settled); } };
