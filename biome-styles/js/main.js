// Biome Styles — the page: one Biome Kit biome (or a small region), drawn in a style you switch live, same camera.
//   ?style=<id>&biome=<id|region>&seed=<n>&view=walk|overlook|close|river&fly=1&cam=third|first&creatures=0&bob=0&k.<knob>=<value>
//   &weather=clear|cloudy|rain|storm|fog|snow|heatwave|drought|windy&season=spring|summer|autumn|winter
//   &river=auto|<Biome Kit river style id> (a river across the place; none by default) — __bs.set({ river })
//   &water=river|pond|lake|sea|puddles (2026-12-08: a Water Kit scene in the biome, Biome Kit planWaterScene) — __bs.set({ water })
//   &view=shore|over (the water scene's cameras: on its shore / above it; view=river = over)
//   window.__bs.weather() → the scene weather's numbers (biomekit/js/weather-scene.js); __bs.set({ weather, weatherNow })
//   window.__bs = { ready, state, set(o), stats(), play(), place(), creatures() } for tests (tests/shots.mjs).
// The ranger (js/hero.js, a Tabard man) stands in every place; Third / First person (js/play-cam.js) walk him round;
// the biome's animals (js/creatures.js, the Fauna Kit) live there unless Creatures is Off.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createWhatsNew } from '../../shared/whats-new.js';
import { biomeList, weatherKinds, forecast, outlook, runFarm, riverStyles, riverStyleOf, WATER_SCENES, WATER_LOOK_FOR_STYLE } from '../../biomekit/js/kit.js';
import { styleFor } from '../../waterkit/js/styles.js';
import { createWorld } from './world.js';
import { Post } from './shared-style/post.js';
import { applyStyle } from './shared-style/patch.js';
import { snapAxis } from './shared-style/maths.js';
import { STYLES, styleById, COST_WORDS } from './styles/index.js';
import { createHero } from './hero.js';
import { createCreatures } from './creatures.js';
import { createPlay } from './play-cam.js';

stopPageZoom();
const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'biome-styles', title: "What's new" });
document.getElementById('news-slot').append(news.button({ label: "What's new" }));
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const phone = () => innerWidth <= 820;
const n0 = v => fmt(v, { decimals: 0 });
const FAVOURITES = ['temperate_deciduous', 'meadow', 'mushroom_forest', 'haunted_marsh', 'crystal_fields', 'spirit_wood', 'frostwood', 'region'];
const BIOMES = new Map(biomeList().map(b => [b.id, b]));
const labelOf = id => (id === 'region' ? 'A small region (four biomes)' : BIOMES.get(id)?.label || id);

// ---------------------------------------------------------------- state (each style keeps its own knob settings)
const knobsFor = {};
for (const s of STYLES) { knobsFor[s.id] = {}; for (const k of s.knobs) { const v = q.get('k.' + k.id); const opt = s.knobs.find(x => x.id === k.id).options.find(o => String(o[0]) === v); knobsFor[s.id][k.id] = opt ? opt[0] : k.def; } }
const state = {
  style: styleById(q.get('style')).id,
  biome: q.get('biome') === 'region' || BIOMES.has(q.get('biome')) ? q.get('biome') : 'temperate_deciduous',
  seed: Math.max(1, +(q.get('seed') || 1) || 1),
  view: ['walk', 'overlook', 'close', 'river', 'shore', 'over'].includes(q.get('view')) ? (q.get('view') === 'river' ? 'over' : q.get('view')) : 'walk',
  fly: q.get('fly') === '1',
  cam: ['third', 'first'].includes(q.get('cam')) ? q.get('cam') : null,     // the hero cameras (null = orbit / fly)
  creatures: q.get('creatures') !== '0',
  bob: q.get('bob') !== '0',
  weather: weatherKinds().some(k => k.id === q.get('weather')) ? q.get('weather') : 'clear',
  season: ['spring', 'summer', 'autumn', 'winter'].includes(q.get('season')) ? q.get('season') : 'summer',
  wxNow: false,        // Change: Smooth (a few seconds) / Now
  fcDay: null,         // the forecast day picked
  river: q.get('river') === 'auto' || riverStyles().some(r => r.id === q.get('river')) ? q.get('river') : null,
  water: WATER_SCENES.some(w => w.id === q.get('water')) ? q.get('water') : null,
};
if (!state.water && state.river) state.water = 'river';            // (?river= alone: a river, as before)
if (state.water === 'river' && !state.river) state.river = 'auto';
const RIVERS = riverStyles();
const WX = weatherKinds(), WX_LABEL = Object.fromEntries(WX.map(k => [k.id, k.label]));
const SEASON_LABEL = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
if (state.cam) state.fly = false;

// ---------------------------------------------------------------- renderer, world, cameras
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.info.autoReset = false;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // three r186 folded the soft variant into this one
stage.appendChild(renderer.domElement);
const W = createWorld(renderer);
W.weather.set(state.weather, { seconds: 0 });
/** Change the weather (smoothly unless Change: Now). */
function setWeather(kind, now = state.wxNow) { state.weather = kind; W.weather.set(kind, { seconds: now ? 0 : 6 }); url(); panel(); }
const P = new Post(renderer);
const pcam = new THREE.PerspectiveCamera(50, 1, 0.3, 2400);
const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.3, 2400);
const controls = new OrbitControls(pcam, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495;
controls.addEventListener('start', () => { if (state.fly) setFly(false); });
const H = createHero(W);
const heroLoad = H.load().catch(e => { console.error('ranger:', e); });
const C = createCreatures(W);
const PLAY = createPlay({ canvas: renderer.domElement, wrap: stage.parentElement, pcam, hero: H, W, onSwap: () => setCam(state.cam === 'first' ? 'third' : 'first') });
PLAY.bob = state.bob;

const ctx = { renderer, W, P, pcam, cam: pcam, knobs: {}, cost: { calls: 0, triangles: 0 }, scale: 1, dpr: 1, px: 1, time: 0, lowSize: null };
/** The flat (orthographic) view a style may ask for: the perspective view's direction and framing, snapped to cells. */
const _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _B = new THREE.Vector3();
ctx.useOrtho = (lh, lw = Math.ceil(lh * pcam.aspect)) => {
  if (state.cam) return;     // third / first person always look through the perspective camera (it follows the hero)
  const tgt = controls.target, dist = pcam.position.distanceTo(tgt);
  _F.subVectors(tgt, pcam.position).normalize();
  // a flat view from ground height looks along the land and under its edge: tilt it down at least 30° (the classic
  // 2:1 isometric angle), keeping the direction you are facing
  const MIN = Math.sin(THREE.MathUtils.degToRad(30));
  if (_F.y > -MIN) { const h = Math.hypot(_F.x, _F.z) || 1, c = Math.sqrt(1 - MIN * MIN); _F.set(_F.x / h * c, -MIN, _F.z / h * c); }
  _R.crossVectors(_F, ocam.up).normalize(); _U.crossVectors(_R, _F);
  const cell = 2 * dist * Math.tan(THREE.MathUtils.degToRad(pcam.fov) / 2) / lh;
  ocam.left = -lw * cell / 2; ocam.right = lw * cell / 2; ocam.top = lh * cell / 2; ocam.bottom = -lh * cell / 2;
  // move only by whole cells across the screen (a still scene keeps its pixels while you pan)
  _B.set(0, 0, 0).addScaledVector(_R, snapAxis(tgt.dot(_R), cell)).addScaledVector(_U, snapAxis(tgt.dot(_U), cell)).addScaledVector(_F, tgt.dot(_F));
  // the flat camera stands where the perspective one does: the same fog and draw distance
  ocam.position.copy(_B).addScaledVector(_F, -dist); ocam.lookAt(_B); ocam.updateProjectionMatrix(); ocam.updateMatrixWorld();
  ctx.cam = ocam; ctx.cell = cell;
};

const rainCam = new THREE.PerspectiveCamera(50, 1, 0.3, 2400), _rf = new THREE.Vector3();
/** The camera the weather is drawn round: the perspective one, or in the flat view a stand-in 18 m in front of what it looks at. */
function weatherCam() {
  if (ctx.cam !== ocam || state.cam) return pcam;
  rainCam.fov = pcam.fov; rainCam.aspect = pcam.aspect; rainCam.updateProjectionMatrix();
  rainCam.quaternion.copy(ocam.quaternion);
  _rf.set(0, 0, -1).applyQuaternion(ocam.quaternion);
  rainCam.position.copy(ocam.position).addScaledVector(_rf, Math.max(0, pcam.position.distanceTo(controls.target) - 18));
  rainCam.updateMatrixWorld();
  return rainCam;
}

// ---------------------------------------------------------------- sizing
function resize() {
  const s = styleById(state.style), ph = phone();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ph ? 1.5 : 2));
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  pcam.aspect = w / Math.max(1, h); pcam.updateProjectionMatrix();
  ctx.dpr = renderer.getPixelRatio();
  ctx.scale = ph ? (s.phoneScale ?? 1) : (s.scale ?? 1);
  ctx.px = ctx.dpr * ctx.scale;
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------- building and switching
let busy = null, again = false, cur = null;
const qualityWanted = () => { const s = styleById(state.style); return phone() && s.quality === 'medium' ? 'low' : s.quality; };
async function rebuild() {
  if (busy) { again = true; return busy; }
  busy = (async () => {
    do {
      again = false;
      window.__bs.ready = false;
      $('loading').hidden = false; $('loading').classList.remove('gone');
      await new Promise(r => setTimeout(r, 30));
      cur?.leave?.(ctx); cur = null;
      try { await W.build({ biome: state.biome, seed: state.seed, quality: qualityWanted(), water: state.biome === 'region' ? null : state.water, river: state.water === 'river' ? state.river : null }); }
      catch (e) { console.error(e); $('loading').textContent = 'Something went wrong building this place.'; }
      await heroLoad;
      placeHero();
      if (state.creatures) await buildCreatures(); else C.clear();
      enterStyle(true);
      setView(state.view, !state.fly && !state.cam);
      if (state.cam) { PLAY.setMode(null); PLAY.setMode(state.cam); controls.enabled = false; }
    } while (again);
    busy = null;
    $('loading').classList.add('gone'); setTimeout(() => { if (!busy) $('loading').hidden = true; }, 400);
    await settle();
    window.__bs.ready = true;
  })();
  return busy;
}
/** The ranger stands a little in front of the walk-in view's look spot, facing into the biome. */
function placeHero() {
  if (!H.ready || !W.group) return;
  const R = W.built?.region;
  H.place(R ? 0 : 2, R ? 52 : 34, 0.15);
}
const fauQuality = () => (qualityWanted() === 'low' || phone() ? 'low' : 'medium');
async function buildCreatures() { try { await C.build({ seed: state.seed, quality: fauQuality(), phone: phone() }); } catch (e) { console.error('creatures:', e); } }
/** Style the things that came in after the style was put on (the animals). */
function restyle() { const s = styleById(state.style); if (W.group) applyStyle(W.scene, s.patch(knobsFor[s.id])); }

/** Wait until the shaders a new style needs are compiled (a few frames), so the first picture is the real one. */
async function settle() { for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r)); }

function enterStyle(fresh = false) {
  const s = styleById(state.style);
  if (cur && cur !== s) cur.leave?.(ctx);
  ctx.knobs = knobsFor[s.id];
  if (W.group) applyStyle(W.scene, s.patch(ctx.knobs));
  W.mood(W.moodName || 'clear', s.mood?.(ctx.knobs) || {});
  P.U.uExposure.value = s.exposure ?? 1.05;
  W.water?.view?.setLook?.(WATER_LOOK_FOR_STYLE[s.id] || 'realistic');   // the Water Kit look that suits this style (see the Water card)
  if (cur !== s || fresh) s.enter?.(ctx);
  cur = s;
  W.weather.warm();      // the rain / snow / puddle shaders for this style's picture, built now (settle() waits for them)
  resize();
}
async function switchStyle(id) {
  state.style = id; url(); panel();
  if (W.built && W.built.quality !== qualityWanted()) return rebuild();
  window.__bs.ready = false;
  enterStyle();
  await settle();
  window.__bs.ready = true;
}

// ---------------------------------------------------------------- views
const _v = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
function setView(name, apply = true) {
  state.view = name;
  if (!apply || !W.group) return;
  const [p, t] = W.views()[name];
  pcam.position.set(...p); controls.target.set(...t); controls.update();
}
function setFly(on) { state.fly = on; if (on && state.cam) { state.cam = null; PLAY.setMode(null); } controls.enabled = !on && !state.cam; url(); panel(); if (!on && !state.cam) controls.update(); }
/** Orbit (presets), fly-through, or one of the hero cameras. */
function setCam(m) {
  const was = state.cam;
  if (m === 'fly') return setFly(true);
  state.fly = false;
  state.cam = m === 'third' || m === 'first' ? m : null;
  PLAY.setMode(state.cam);
  controls.enabled = !state.cam;
  if (!state.cam && was) {          // back to orbit: round the ranger, from where the hero camera was
    controls.target.set(H.pos.x, H.pos.y + 1.2, H.pos.z);
    if (was === 'first') pcam.position.addScaledVector(new THREE.Vector3(Math.sin(PLAY.yaw), 0.5, Math.cos(PLAY.yaw)), 4);
    controls.update();
  }
  $('hint').textContent = PLAY.hint();
  url(); panel();
}
async function setCreatures(on) {
  state.creatures = on; url(); panel();
  window.__bs.ready = false;
  if (on) { await buildCreatures(); restyle(); await settle(); } else C.clear();
  window.__bs.ready = true;
}

// ---------------------------------------------------------------- the panel
function seg(el, options, value, on) {
  el.textContent = '';
  for (const [v, label] of options) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(String(v) === String(value))); b.textContent = label; b.onclick = () => on(v);
    el.appendChild(b);
  }
}
function panel() {
  const s = styleById(state.style);
  // style chips
  const sc = $('styles'); sc.textContent = '';
  for (const st of STYLES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bs-style'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(st.id === s.id)); b.dataset.style = st.id;
    const a = document.createElement('span'); a.textContent = st.label;
    const c = document.createElement('small'); c.textContent = { light: 'light', medium: 'medium', heavy: 'heavy' }[st.cost]; c.className = 'cost-' + st.cost;
    b.append(a, c); b.onclick = () => switchStyle(st.id); sc.appendChild(b);
  }
  $('s-name').textContent = s.label;
  $('s-about').textContent = s.about;
  $('s-suits').textContent = s.suits;
  $('s-cost').textContent = COST_WORDS[s.cost] + (phone() && (s.phoneScale ?? 1) < 1 ? ` On this screen: ${n0((s.phoneScale) * 100)}% size.` : '');
  const kn = $('knobs'); kn.textContent = '';
  if (!s.knobs.length) { const p = document.createElement('p'); p.className = 'bs-muted'; p.textContent = 'No settings: this is the kits\' own look.'; kn.appendChild(p); }
  for (const k of s.knobs) {
    const row = document.createElement('div'); row.className = 'bs-row';
    const l = document.createElement('span'); l.className = 'bs-lbl'; l.textContent = k.label;
    const g = document.createElement('div'); g.className = 'bs-seg'; g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', k.label);
    seg(g, k.options, knobsFor[s.id][k.id], v => setKnob(k.id, v));
    row.append(l, g); kn.appendChild(row);
  }
  // places
  const bc = $('biomes'); bc.textContent = '';
  for (const id of FAVOURITES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bs-chip'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === state.biome)); b.textContent = labelOf(id);
    b.onclick = () => { state.biome = id; url(); panel(); rebuild(); };
    bc.appendChild(b);
  }
  const sel = $('more');
  if (!sel.options.length) {
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Any other biome…'; sel.appendChild(o0);
    for (const b of [...BIOMES.values()].sort((x, y) => x.label.localeCompare(y.label))) { const o = document.createElement('option'); o.value = b.id; o.textContent = b.label + (b.kind === 'fantasy' ? ' (fantasy)' : ''); sel.appendChild(o); }
    sel.onchange = () => { if (!sel.value) return; state.biome = sel.value; url(); panel(); rebuild(); };
  }
  sel.value = FAVOURITES.includes(state.biome) ? '' : state.biome;
  const wv = state.water && state.biome !== 'region' ? [['shore', 'Shore'], ['over', 'Over the water']] : [];
  seg($('view'), [['walk', 'Walk in'], ['overlook', 'Overlook'], ['close', 'Close up'], ...wv], state.fly || state.cam ? null : state.view, v => { setCam(null); setFly(false); setView(v); panel(); url(); });
  seg($('fly'), [['orbit', 'Orbit'], ['fly', 'Fly through'], ['third', 'Third person'], ['first', 'First person']], state.cam || (state.fly ? 'fly' : 'orbit'), v => setCam(v));
  $('bob-row').hidden = state.cam !== 'first';
  seg($('bob'), [[1, 'On'], [0, 'Off']], state.bob ? 1 : 0, v => { state.bob = !!+v; PLAY.bob = state.bob; url(); panel(); });
  seg($('creatures'), [[1, 'On'], [0, 'Off']], state.creatures ? 1 : 0, v => setCreatures(!!+v));
  waterPanel();
  // river styles (Biome Kit data/rivers.json): this biome's own, or any style (shown when the water is a river)
  const rc = $('rivers'); rc.textContent = '';
  $('river-row').hidden = state.water !== 'river';
  const own = state.biome === 'region' ? null : riverStyleOf(state.biome);
  for (const [id, label] of [['auto', own ? `This place's (${own.label})` : "This place's"], ...RIVERS.map(r => [r.id, r.label])]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bs-chip'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === state.river)); b.textContent = label; b.dataset.river = id || 'none';
    b.disabled = state.biome === 'region' && !!id;
    b.onclick = () => { if (state.river === id) return; state.river = id; state.water = 'river'; url(); panel(); rebuild(); };
    rc.appendChild(b);
  }
  const rs = state.river && state.biome !== 'region' ? (state.river === 'auto' ? own : RIVERS.find(r => r.id === state.river)) : null;
  $('river-about').textContent = state.biome === 'region' || state.water !== 'river' ? '' : rs ? rs.about : '';
  $('seed-v').textContent = `Planting ${n0(state.seed)}`;
  weatherPanel();
}
// ---------------------------------------------------------------- the water card (2026-12-08): a Water Kit scene in the biome
const WATER_LOOK_LABEL = { realistic: 'Realistic', cartoon: 'Cartoon', pixel: 'Pixel', clear: 'Clear' };
/** How the water sits in each style: its Water Kit look and what that style does NOT do to the water (plain words). */
const WATER_STYLE_NOTE = {
  plain: 'the Water Kit\'s own look, nothing changed.',
  cel: 'its flat bands and hard foam stand in for the cel light bands (the water keeps its see-through edge); the outline pass draws round the shore.',
  ink: 'it is washed and hatched with the rest of the page; the surface itself is not cross-hatched.',
  watercolour: 'the paint pass brushes over it like everything else.',
  lowpoly: 'flat colour bands; the surface is not cut into facets like the land.',
  pixel: 'chunky cells and stepped motion; its cells are finer than the picture\'s pixels far away.',
  ps1: 'the low picture, dither and fog cover it, but its corners do not jitter like the land\'s.',
  storybook: 'flat bands under the warm grade and glow.',
  moonlit: 'the dark sky in it, the moon and lines from the night pass.',
};
const KIND_OF = { river: 'river', pond: 'pond', lake: 'lake', sea: 'sea', puddles: 'puddle' };
const WK_VIEW = { river: 'river', pond: 'pond', lake: 'lake', sea: 'sea', puddles: 'puddles' };
function waterPanel() {
  const wc = $('waters'); wc.textContent = '';
  const region = state.biome === 'region';
  for (const [id, label] of [[null, 'None'], ...WATER_SCENES.map(w => [w.id, w.label])]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bs-chip'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === state.water)); b.textContent = label; b.dataset.water = id || 'none';
    b.disabled = region && !!id;
    b.onclick = () => {
      if (state.water === id) return;
      state.water = id;
      if (id === 'river' && !state.river) state.river = 'auto';
      if (id === 'puddles' && state.weather === 'clear') setWeather('rain', true);      // puddles read best in rain (rings)
      if (id) state.view = 'shore'; else if (['shore', 'over'].includes(state.view)) state.view = 'walk';
      url(); panel(); rebuild();
    };
    wc.appendChild(b);
  }
  const s = styleById(state.style), look = WATER_LOOK_FOR_STYLE[s.id] || 'realistic';
  const sc = state.water && !region ? WATER_SCENES.find(w => w.id === state.water) : null;
  let wstyle = null;
  if (sc) {
    const kind = KIND_OF[sc.id];
    wstyle = kind === 'river' ? (state.river && state.river !== 'auto' ? RIVERS.find(r => r.id === state.river) : riverStyleOf(state.biome)) : styleFor(kind, state.biome);
  }
  $('water-about').textContent = region ? 'Pick a single place to add water.' : sc ? sc.about : 'No water. Pick a kind to drop the Water Kit\'s water into this place, in the style this biome\'s water wears.';
  $('water-style').textContent = sc ? `Water: ${wstyle?.label || ''} (this biome's ${KIND_OF[sc.id] === 'puddle' ? 'puddles' : KIND_OF[sc.id]}, from the Water Kit's table). In ${s.label}: the ${WATER_LOOK_LABEL[look]} water look — ${WATER_STYLE_NOTE[s.id] || ''}` : '';
  const a = $('water-link');
  const kind = sc ? KIND_OF[sc.id] : null;
  a.href = '../waterkit/' + (sc ? `?view=${WK_VIEW[sc.id]}&look=${look}${wstyle ? `&${kind}=${wstyle.id}` : ''}` : '');
}
// ---------------------------------------------------------------- the weather card: kinds, speed, season, the week ahead
let fcKey = '', year = null, farm = null;
const pct = v => n0(v * 100) + '%';
function weatherPanel() {
  const wc = $('weather'); wc.textContent = '';
  for (const k of WX) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'bs-chip'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k.id === state.weather)); b.textContent = k.label; b.dataset.weather = k.id;
    b.onclick = () => { state.fcDay = null; setWeather(k.id); };
    wc.appendChild(b);
  }
  seg($('wx-speed'), [[0, 'Smooth'], [1, 'Now']], state.wxNow ? 1 : 0, v => { state.wxNow = !!+v; panel(); });
  seg($('wx-season'), Object.entries(SEASON_LABEL), state.season, v => { state.season = v; state.fcDay = null; url(); panel(); });
  // the forecast: this place's year from its own climate (the region uses the meadow's), a week into the season
  const place = state.biome === 'region' ? 'meadow' : state.biome, key = place + '|' + state.seed;
  if (key !== fcKey) { fcKey = key; year = forecast({ biome: place, seed: state.seed, days: 112, startSeason: 'spring' }); farm = runFarm(year); }
  const s0 = ['spring', 'summer', 'autumn', 'winter'].indexOf(state.season) * 28, today = s0 + 6;
  const list = $('forecast'); list.textContent = '';
  for (const f of outlook(year, today, 7)) {
    const rec = year.days.find(d => d.day === f.day);
    const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
    b.setAttribute('aria-pressed', String(state.fcDay === f.day)); b.dataset.day = f.day;
    const d = document.createElement('span'); d.className = 'fc-day'; d.textContent = 'Day ' + n0(f.day - s0 + 1);
    const k = document.createElement('span'); k.className = 'fc-kind'; k.textContent = f.label;
    const s = document.createElement('span'); s.className = 'fc-day'; s.textContent = pct(f.sure) + ' · ' + n0(rec.tempC) + '°';
    const r = document.createElement('span'); r.className = 'fc-real' + (f.right ? '' : ' fc-wrong');
    r.textContent = state.fcDay === f.day || !f.right ? 'Real: ' + rec.label : 'Right';
    b.append(d, k, s, r);
    b.setAttribute('aria-label', `Day ${f.day - s0 + 1}: forecast ${f.label}, ${pct(f.sure)} sure; it was ${rec.label}`);
    b.onclick = () => { state.fcDay = f.day; setWeather(rec.kind); };
    li.appendChild(b); list.appendChild(li);
  }
  const fd = state.fcDay != null ? farm.find(x => x.day === state.fcDay) : null;
  $('wx-farm').textContent = fd ? `On the farm: ${fd.notes.length ? fd.notes.join(' ') : 'A normal growing day.'} Soil moisture ${pct(fd.soil)}, growth ${pct(fd.growth)}.` : '';
}
function weatherNow() {
  const st = W.weather.stats();
  const bits = [WX_LABEL[st.kind] + (st.changing ? ' (changing)' : '')];
  if (st.wet > 0.05) bits.push('wet ' + pct(st.wet));
  if (st.snowCover > 0.05) bits.push('snow cover ' + pct(st.snowCover));
  if (st.dryness > 0.05) bits.push('dry ' + pct(st.dryness));
  bits.push('wind ' + n0(st.wind * 100) + '%');
  return bits;
}
function setKnob(id, v) {
  const s = styleById(state.style);
  knobsFor[s.id][id] = v; ctx.knobs = knobsFor[s.id];
  applyStyle(W.scene, s.patch(ctx.knobs));
  W.mood(W.moodName || 'clear', s.mood?.(ctx.knobs) || {});
  url(); panel();
}
$('seed').onclick = () => { state.seed++; url(); panel(); rebuild(); };
function url() {
  const u = new URL(location.href), s = styleById(state.style);
  for (const k of [...u.searchParams.keys()]) if (k.startsWith('k.')) u.searchParams.delete(k);
  u.searchParams.set('style', state.style); u.searchParams.set('biome', state.biome);
  if (state.seed !== 1) u.searchParams.set('seed', state.seed); else u.searchParams.delete('seed');
  u.searchParams.set('view', state.view);
  if (state.fly) u.searchParams.set('fly', '1'); else u.searchParams.delete('fly');
  if (state.cam) u.searchParams.set('cam', state.cam); else u.searchParams.delete('cam');
  if (!state.creatures) u.searchParams.set('creatures', '0'); else u.searchParams.delete('creatures');
  if (!state.bob) u.searchParams.set('bob', '0'); else u.searchParams.delete('bob');
  if (state.weather !== 'clear') u.searchParams.set('weather', state.weather); else u.searchParams.delete('weather');
  if (state.water === 'river' && state.river && state.river !== 'auto') u.searchParams.set('river', state.river); else u.searchParams.delete('river');
  if (state.water) u.searchParams.set('water', state.water); else u.searchParams.delete('water');
  if (state.season !== 'summer') u.searchParams.set('season', state.season); else u.searchParams.delete('season');
  for (const k of s.knobs) if (knobsFor[s.id][k.id] !== k.def) u.searchParams.set('k.' + k.id, knobsFor[s.id][k.id]);
  history.replaceState(null, '', u);
}

// ---------------------------------------------------------------- frame loop
let last = performance.now();
let frames = 0, fpsT = 0, fps = 0, flyT = 0, hudT = 0;
const _g = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  ctx.time += dt;
  // the hero moves first, then the camera follows him in the same frame (PLAY.frame does both, in that order)
  if (state.cam && W.group) { PLAY.frame(dt); _g.copy(H.pos); }
  else {
    if (state.fly && W.group) { flyT += dt; W.fly(flyT, _v); pcam.position.copy(_v.pos); controls.target.copy(_v.look); pcam.lookAt(_v.look); }
    else controls.update();
    H.idle(dt);
    _g.copy(pcam.position).lerp(controls.target, 0.5);
  }
  C.update(dt, state.cam ? { position: H.pos } : pcam, H.ready ? H.pos : null);
  // the weather is drawn round the camera; the flat (pixel art) view looks from far off, so the rain, splashes and
  // puddles are centred on what it looks at instead, with drops at least a picture pixel wide (last frame's camera)
  { const sz = P.size(); W.weather.setPixelScale(ctx.lowSize ? sz.y / Math.max(1, ctx.lowSize[1]) : 1 / Math.max(0.3, ctx.scale), ctx.cam === ocam ? ctx.cell : 0); }
  W.tick(dt, ctx.time, pcam, { position: _g }, P.size().y, weatherCam());
  P.U.uTime.value = ctx.time;
  ctx.cam = pcam; ctx.cost.calls = 0; ctx.cost.triangles = 0; P.passes = 0; ctx.lowSize = null;
  cur?.frame(ctx);
  frames++; fpsT += raw;   // the real time between frames (dt is capped for the animation)
  if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  if ((hudT -= dt) < 0) { hudT = 0.5; hud(); }
});
function hud() {
  const sz = P.size(), pic = ctx.lowSize ? `${n0(ctx.lowSize[0])} × ${n0(ctx.lowSize[1])}` : `${n0(sz.x * ctx.scale)} × ${n0(sz.y * ctx.scale)}`;
  const cs = C.stats();
  const rows = [['Frames a second', n0(fps)], ['Draw calls', n0(ctx.cost.calls)], ['Triangles', n0(ctx.cost.triangles)], ['After-passes', n0(P.passes)], ['Picture', pic],
    ['Animals', state.creatures ? n0(cs.animals) + (cs.large ? ' (' + n0(cs.large) + ' large)' : '') : 'off'], ['Weather', WX_LABEL[W.weather.kind] + (W.weather.state.changing ? ' …' : '')]];
  const wn = weatherNow().join(' · '); if ($('wx-now').textContent !== wn) $('wx-now').textContent = wn;
  const dl = $('hud'); dl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); }
  window.__bs.last = { fps, calls: ctx.cost.calls, triangles: ctx.cost.triangles, passes: P.passes, picture: pic, animals: cs.animals, large: cs.large, groups: cs.groups };
  const hint = PLAY.hint(); if ($('hint').textContent !== hint) $('hint').textContent = hint;
}

window.__bs = {
  ready: false, state, knobsFor, W, P, pcam, H, PLAY,
  async set(o = {}) {
    if (o.knobs) Object.assign(knobsFor[o.style || state.style], o.knobs);
    if ('river' in o && !('water' in o)) o.water = o.river ? 'river' : (state.water === 'river' ? null : state.water);
    const needBuild = (o.biome && o.biome !== state.biome) || (o.seed && o.seed !== state.seed) || ('river' in o && o.river !== state.river) || ('water' in o && (o.water || null) !== state.water);
    if ('river' in o) state.river = o.river || null;
    if ('water' in o) { state.water = o.water || null; if (state.water === 'river' && !state.river) state.river = 'auto'; }
    if (o.biome) state.biome = o.biome; if (o.seed) state.seed = o.seed;
    if (o.view) state.view = o.view === 'river' ? 'over' : o.view; if ('fly' in o) setFly(!!o.fly);
    if ('cam' in o) setCam(o.cam);
    if ('creatures' in o && !!o.creatures !== state.creatures) await setCreatures(!!o.creatures);
    if (o.season) state.season = o.season;
    if (o.weather) { state.weather = o.weather; W.weather.set(o.weather, { seconds: o.weatherNow ? 0 : 6 }); }
    if (o.weatherNow && o.ground) W.weather.state.setGround(o.ground);
    if (o.style) state.style = styleById(o.style).id;
    if (needBuild || (W.built && W.built.quality !== qualityWanted())) { panel(); url(); return rebuild(); }
    window.__bs.ready = false; enterStyle(); if (o.view && !state.cam) setView(o.view); panel(); url();
    await settle(); window.__bs.ready = true;
  },
  programs: () => renderer.info.programs?.length ?? 0,
  weather: () => ({ ...W.weather.stats(), sun: +W.sun.intensity.toFixed(3), hemi: +W.hemi.intensity.toFixed(3), fogFar: Math.round(W.scene.fog.far), treeSnow: +W.wind.snow.toFixed(2), treeWet: +W.wind.wet.toFixed(2), treeDry: +W.wind.dry.toFixed(2), windTarget: +W.wind.target.strength.toFixed(2) }),
  stats: () => ({ ...window.__bs.last, build: W.group?.userData?.stats, creatures: C.stats(), hero: H.stats }),
  /** The hero camera's state: camera vs ground / colliders, the ranger's feet vs the ground. */
  play: () => PLAY.info(),
  /** Stand the ranger somewhere (x, z, facing yaw; 0 = toward -z) — the cameras follow. */
  place: (x, z, yaw) => { H.place(x, z, yaw); if (state.cam) { PLAY.setMode(null); PLAY.setMode(state.cam); } },
  creatures: () => C.beasts.map(a => ({ kind: a.kind, x: a.group.position.x, y: a.group.position.y, z: a.group.position.z, ground: W.groundAt(a.group.position.x, a.group.position.z), r: a.r })),
};
resize(); panel(); url(); rebuild();
