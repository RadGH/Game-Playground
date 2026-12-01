// Biome Styles — the page: one Biome Kit biome (or a small region), drawn in a style you switch live, same camera.
//   ?style=<id>&biome=<id|region>&seed=<n>&view=walk|overlook|close&fly=1&k.<knob>=<value>
//   window.__bs = { ready, state, set(o), stats() } for tests (tests/shots.mjs).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createWhatsNew } from '../../shared/whats-new.js';
import { biomeList } from '../../biomekit/js/kit.js';
import { createWorld } from './world.js';
import { Post } from './post.js';
import { applyStyle } from './patch.js';
import { snapAxis } from './maths.js';
import { STYLES, styleById, COST_WORDS } from './styles/index.js';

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
  view: ['walk', 'overlook', 'close'].includes(q.get('view')) ? q.get('view') : 'walk',
  fly: q.get('fly') === '1',
};

// ---------------------------------------------------------------- renderer, world, cameras
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.info.autoReset = false;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // three r186 folded the soft variant into this one
stage.appendChild(renderer.domElement);
const W = createWorld(renderer);
const P = new Post(renderer);
const pcam = new THREE.PerspectiveCamera(50, 1, 0.3, 2400);
const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.3, 2400);
const controls = new OrbitControls(pcam, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495;
controls.addEventListener('start', () => { if (state.fly) setFly(false); });

const ctx = { renderer, W, P, pcam, cam: pcam, knobs: {}, cost: { calls: 0, triangles: 0 }, scale: 1, dpr: 1, px: 1, time: 0, lowSize: null };
/** The flat (orthographic) view a style may ask for: the perspective view's direction and framing, snapped to cells. */
const _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _B = new THREE.Vector3();
ctx.useOrtho = (lh, lw = Math.ceil(lh * pcam.aspect)) => {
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
      try { await W.build({ biome: state.biome, seed: state.seed, quality: qualityWanted() }); }
      catch (e) { console.error(e); $('loading').textContent = 'Something went wrong building this place.'; }
      enterStyle(true);
      setView(state.view, !state.fly);
    } while (again);
    busy = null;
    $('loading').classList.add('gone'); setTimeout(() => { if (!busy) $('loading').hidden = true; }, 400);
    await settle();
    window.__bs.ready = true;
  })();
  return busy;
}
/** Wait until the shaders a new style needs are compiled (a few frames), so the first picture is the real one. */
async function settle() { for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r)); }

function enterStyle(fresh = false) {
  const s = styleById(state.style);
  if (cur && cur !== s) cur.leave?.(ctx);
  ctx.knobs = knobsFor[s.id];
  if (W.group) applyStyle(W.scene, s.patch(ctx.knobs));
  W.mood(W.moodName || 'clear', s.mood?.(ctx.knobs) || {});
  P.U.uExposure.value = s.exposure ?? 1.05;
  if (cur !== s || fresh) s.enter?.(ctx);
  cur = s;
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
function setFly(on) { state.fly = on; controls.enabled = !on; url(); panel(); if (!on) controls.update(); }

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
  seg($('view'), [['walk', 'Walk in'], ['overlook', 'Overlook'], ['close', 'Close up']], state.fly ? null : state.view, v => { setFly(false); setView(v); panel(); url(); });
  seg($('fly'), [[0, 'Still'], [1, 'Fly through']], state.fly ? 1 : 0, v => setFly(!!+v));
  $('seed-v').textContent = `Planting ${n0(state.seed)}`;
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
  if (state.fly && W.group) { flyT += dt; W.fly(flyT, _v); pcam.position.copy(_v.pos); controls.target.copy(_v.look); pcam.lookAt(_v.look); }
  else controls.update();
  _g.copy(pcam.position).lerp(controls.target, 0.5);
  W.tick(dt, ctx.time, pcam, { position: _g });
  P.U.uTime.value = ctx.time;
  ctx.cam = pcam; ctx.cost.calls = 0; ctx.cost.triangles = 0; P.passes = 0; ctx.lowSize = null;
  cur?.frame(ctx);
  frames++; fpsT += raw;   // the real time between frames (dt is capped for the animation)
  if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  if ((hudT -= dt) < 0) { hudT = 0.5; hud(); }
});
function hud() {
  const sz = P.size(), pic = ctx.lowSize ? `${n0(ctx.lowSize[0])} × ${n0(ctx.lowSize[1])}` : `${n0(sz.x * ctx.scale)} × ${n0(sz.y * ctx.scale)}`;
  const rows = [['Frames a second', n0(fps)], ['Draw calls', n0(ctx.cost.calls)], ['Triangles', n0(ctx.cost.triangles)], ['After-passes', n0(P.passes)], ['Picture', pic]];
  const dl = $('hud'); dl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); }
  window.__bs.last = { fps, calls: ctx.cost.calls, triangles: ctx.cost.triangles, passes: P.passes, picture: pic };
}

window.__bs = {
  ready: false, state, knobsFor, W, P,
  async set(o = {}) {
    if (o.knobs) Object.assign(knobsFor[o.style || state.style], o.knobs);
    const needBuild = (o.biome && o.biome !== state.biome) || (o.seed && o.seed !== state.seed);
    if (o.biome) state.biome = o.biome; if (o.seed) state.seed = o.seed;
    if (o.view) state.view = o.view; if ('fly' in o) setFly(!!o.fly);
    if (o.style) state.style = styleById(o.style).id;
    if (needBuild || (W.built && W.built.quality !== qualityWanted())) { panel(); url(); return rebuild(); }
    window.__bs.ready = false; enterStyle(); if (o.view) setView(o.view); panel(); url();
    await settle(); window.__bs.ready = true;
  },
  stats: () => ({ ...window.__bs.last, build: W.group?.userData?.stats }),
};
resize(); panel(); url(); rebuild();
