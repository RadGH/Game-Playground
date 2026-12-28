// Tree Kit page — five views of the trees Oathwild draws (the same builder, tufts, materials and wind):
//   One tree   every knob of one species, its seed and detail level, drawn at a game size beside a 1.8 m person; notes
//              pinned on the tree for Claude; Save writes data/species.json (the game reads it) through the live channel
//   Species    every game kind (or every species) at its game height, a person beside each
//   Forest     a patch of wood in the ONE wind: strength / direction / gusts / wave sliders, weather, a storm button,
//              how hard it rains and the rain's quality (the ONE weather, js/weather-fx.js), the season and falling leaves
//   Matrix     (round 3) every tree of a group side by side: one column per age, state or season (snow included)
//   Biomes     (round 3) a 140 m square planted the way a real biome grows, from the ground or a city-builder view
//   Felling    (V2 2026-12-10) chop and fell any species at any size; drive the jeep into it (js/fell-view.js)
// The live channel (tools/live.mjs, port 8670) keeps this page and Claude's command line (tools/tree-edit.mjs) on one
// working copy: a change from either side redraws here within a second, marked with who made it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { DATA, SPECIES, knobsFor, getKnob, setKnob, forget } from './species.js';
import { buildStoryTree } from './build.js';
import { tuftAtlas } from './tufts.js';
import { treeMaterials } from './materials.js';
import { plantTrees } from './plant.js';
import { createWind, WIND_PRESETS, WEATHER_WIND, WIND_GLSL } from './wind.js';
import { sheafGeometry } from '../../proctown/js/propkit-three.js';
import { makeSurface } from '../../highdef-3d/js/kit/textures.js';
import { connectLive, liveWanted } from './live-client.js';
import { STATES, SEASONS, LIVING_STATES, DEADWOOD, STATE_LABEL, SEASON_LABEL, stateHeight } from './states.js';
import { planBiome, biomeList } from './biome.js';
import { createFallingLeaves, makeLeafPiles, treeSource } from './effects.js';
import { createWeather, wetGroundMaterial } from './weather-fx.js';
import { weatherNumbers, createLightning, WEATHER_KINDS, QUALITY_NAMES } from './weather.js';
import { createFellView, heightOf } from './fell-view.js';
import { adoptStage, createScaleFigure, footprints } from '../../shared/tool-stage.js';
import { createLighting, lightingMenu } from '../../shared/lighting.js';

stopPageZoom();   // a pinch zooms the 3D view, never the whole page (iPhone)
const $ = id => document.getElementById(id);
// the colour knob's swatch: roughly each bark picture's own colour (bark.picture), times the tint
const BARK_SWATCH = { pine: [0.24, 0.17, 0.12], oak: [0.27, 0.23, 0.19], birch: [0.72, 0.7, 0.66], dead: [0.38, 0.36, 0.33] };
const q = new URLSearchParams(location.search);
const PERSON = 1.8;
const PART_ORDER = ['Size', 'Trunk', 'Roots', 'Branches', 'Crown', 'Leaves', 'Bark', 'Wind'];
const m1 = v => fmt(v, { decimals: 1 }), m2 = v => fmt(v, { decimals: 2 });

// ---------------------------------------------------------------- state
const GAME = () => DATA.oathwild;
const kindsOf = id => Object.entries({ ...GAME().trees, ...GAME().understory }).filter(([, r]) => r.tree === id);
/** `?lod=0|1|2` opens every view at that detail level (High / Medium / Low) — the look-shots use it. */
const LOD0 = ['0', '1', '2'].includes(q.get('lod')) ? +q.get('lod') : 1;
const firstId = q.get('tree') && SPECIES[q.get('tree')] ? q.get('tree') : 'oak';
// species grouped for the chips and the matrix (round 3: 57 species)
const GIANTS = ['elder_oak', 'redwood', 'kapok', 'ancient_oak', 'baobab'];
const GROUPS = { trees: 'Broadleaf trees', conifers: 'Conifers, palms, ferns, dead trees', fruit: 'Fruit trees', bushes: 'Bushes and shrubs', giants: 'Giants' };
const groupOf = id => {
  const sp = SPECIES[id];
  if (sp.fruit || id === 'olive') return 'fruit';
  if (['bush', 'bamboo'].includes(sp.form) || id.startsWith('shrub') || id === 'fern_clump') return 'bushes';
  if (['tiers', 'crown', 'palm', 'fern', 'snag'].includes(sp.form)) return 'conifers';
  return 'trees';
};
const pick = (v, list, d) => (list.includes(v) ? v : d);
const state = {
  mode: ['one', 'gallery', 'forest', 'matrix', 'biome', 'fell'].includes(q.get('mode')) ? q.get('mode') : 'one',
  flId: q.get('tree') && SPECIES[q.get('tree')] ? q.get('tree') : 'oak', flSize: ['sapling', 'young', 'grown', 'ancient'].includes(q.get('size')) ? q.get('size') : 'grown', flFrom: 'front', flLie: 'felled', flSpeed: 40, flMass: 1250,
  oState: pick(q.get('state'), STATES, 'mature'), oSeason: pick(q.get('season'), SEASONS, 'summer'), snow: +(q.get('snow') || 0), cam: q.get('cam') === 'above' ? 'above' : 'ground',
  mGroup: pick(q.get('group'), Object.keys(GROUPS), 'trees'), mCols: pick(q.get('cols'), ['ages', 'states', 'seasons'], 'ages'), mLod: ['0', '1', '2'].includes(q.get('lod')) ? +q.get('lod') : 1, mCam: q.get('cam') === 'above' ? 'above' : 'ground',
  bId: q.get('biome') || 'temperate_deciduous', bSeason: pick(q.get('season'), SEASONS, null), bSnow: null, bLeaves: 'on', bLod: ['0', '1', '2'].includes(q.get('lod')) ? +q.get('lod') : 1, bCam: q.get('cam') === 'above' ? 'above' : 'ground', bSeed: 1,
  fSeason: pick(q.get('season'), SEASONS, 'summer'), fLeaves: 'on',
  id: firstId, kind: kindsOf(firstId)[0]?.[0] || null, seed: 11, lod: LOD0,
  gLod: LOD0, gSet: q.get('set') === 'all' ? 'all' : 'game', fLod: LOD0, patch: 'mixed', weather: 'clear', preset: 'breeze',
  // how hard it rains 0..1 (the weather chips set it, the slider moves it) and the rain's quality (phones: Low)
  rain: 0, wq: QUALITY_NAMES.includes(q.get('rainq')) ? q.get('rainq') : (typeof matchMedia === 'function' && matchMedia('(pointer: coarse), (max-width: 700px)').matches ? 'low' : 'medium'),
};

// ---------------------------------------------------------------- renderer + scene
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 1600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495;
const hemi = new THREE.HemisphereLight('#dfeeff', '#4a5a30', 1.35); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 2.6); sun.position.set(60, 90, 40); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); scene.add(sun, sun.target);
// the shared lighting (2026-12-27): AgX + look, the bias from the shadow texel (frameSun; k 3 for leaf cards), GTAO and
// low mist in ☰; sky and fog colours set through lit.unTone so they show as painted
const lit = createLighting({ THREE, renderer, scene, camera });
lit.tone({ exposure: 1.05 });
const SKY = {
  clear: { sky: '#9cc4e8', fog: '#b8d4ea', hemi: 1.35, sun: 2.6, near: 180, far: 620 },
  cloudy: { sky: '#a3afba', fog: '#b4bcc4', hemi: 1.45, sun: 1.2, near: 150, far: 520 },
  fog: { sky: '#b9c1c4', fog: '#bcc3c5', hemi: 1.5, sun: 0.6, near: 20, far: 220 },
  rain: { sky: '#7d8995', fog: '#8a959f', hemi: 1.2, sun: 0.55, near: 90, far: 380 },
  snow: { sky: '#c3ccd6', fog: '#cdd5dd', hemi: 1.55, sun: 0.9, near: 80, far: 360 },
  storm: { sky: '#4d5866', fog: '#5a6470', hemi: 0.95, sun: 0.35, near: 70, far: 300 },
};
scene.fog = new THREE.Fog('#b8d4ea', 180, 620);
function paintSky(w) {
  const s = SKY[w] || SKY.clear;
  scene.background = lit.unTone(new THREE.Color(s.sky)); lit.unTone(scene.fog.color.set(s.fog), scene.fog.color); scene.fog.near = s.near; scene.fog.far = s.far;
  hemi.intensity = s.hemi; sun.intensity = s.sun;
  Object.assign(skyBase, { hemi: s.hemi, sun: s.sun, near: s.near, far: s.far }); skyBase.bg.copy(scene.background);
}
const skyBase = { hemi: 1.35, sun: 2.6, near: 180, far: 620, bg: new THREE.Color('#9cc4e8') };
const meadow = makeSurface('meadow', { size: 512, seed: 5 });
meadow.map.wrapS = meadow.map.wrapT = THREE.RepeatWrapping; meadow.map.repeat.set(90, 90); meadow.map.anisotropy = 8;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: meadow.map, color: '#9fb486' }));
ground.receiveShadow = true; scene.add(ground);

// ---------------------------------------------------------------- the ONE wind (the page's copy; the game has its own)
const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
/** The same wind with its own snow (the matrix shows a snowy column beside green ones: snow is a per-material number). */
const snowWind = { uniforms: { uWind: wind.uniforms.uWind, uWindWave: wind.uniforms.uWindWave, uTreeSnow: { value: new THREE.Vector4(1, 0, 0, 0) } } };
const groundColor = c => ground.material.color.set(c || '#9fb486');
const held = q.get('wind');
if (held && WIND_PRESETS[held]) { state.preset = held; wind.now(WIND_PRESETS[held]); }

// ---------------------------------------------------------------- a 1.8 m person: a Tabard traveller (T3, shared/tool-stage.js)
// the look made in the Tabard dressing room, else a Trailwarden; baked still (cheap to repeat); a capsule until it is in
const figure = createScaleFigure({ THREE, renderer, camera, scene });
const personReady = Promise.resolve();
function person(x, z, rot = 0.4) {
  const p = figure.make(); p.position.set(x, 0, z); p.rotation.y = rot; return p;
}

// ---------------------------------------------------------------- grass that leans in the same wind (forest view)
let grassMat = null;
function grassMaterial() {
  if (grassMat) return grassMat;
  grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: '#8fb35a', side: THREE.DoubleSide });
  grassMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, wind.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WIND_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float k = position.y * position.y;
          vec2 lean = owGrassLean(instanceMatrix[3].xz, k);
          transformed += (transpose(mat3(instanceMatrix)) * vec3(lean.x, 0.0, lean.y)) / max(1e-3, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz));
        }`);
  };
  grassMat.customProgramCacheKey = () => 'tk-grass';
  return grassMat;
}
function grassPatch(R, n, rng) {
  const geo = sheafGeometry(THREE, 9);
  const m = new THREE.InstancedMesh(geo, grassMaterial(), n);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R;
    p.set(Math.cos(a) * d, 0, Math.sin(a) * d); qq.setFromAxisAngle(up, rng() * 6.28); const k = 0.6 + rng() * 0.6; s.set(0.7 * k, 0.55 * k, 0.7 * k);
    m4.compose(p, qq, s); m.setMatrixAt(i, m4);
  }
  m.receiveShadow = true; m.name = 'grass';
  return m;
}

// ---------------------------------------------------------------- the ONE weather (js/weather-fx.js — Oathwild draws the same)
// Made once at the High tier (so the quality switch can go up and down without building anything new); the forest's
// weather chips, the rain slider and Storm now drive it. Rain leans and gusts with the ONE wind; the ground darkens and
// puddles fill as the rain soaks in, and dry out slowly after.
// the ground's own material darkens as it soaks (no edge); the sheet round the camera only adds puddles + shine
const weather = createWeather(scene, { quality: 'high', wind, renderer, sun, darkenGround: false, wetUniforms: [snowWind.uniforms.uTreeSnow] });
wetGroundMaterial(ground.material, weather);
weather.setQuality(state.wq);
const lightning = createLightning({ seed: 5 });
const flashBg = new THREE.Color('#c9d6ff');
/** Each frame: the weather round the camera, the lightning's flash in the sky and its light on the land, the haze. */
function stepWeather(dt) {
  const forest = state.mode === 'forest';
  const kind = forest ? state.weather : 'clear';
  const N = weatherNumbers(kind, { rain: forest ? state.rain : 0 });
  const L = lightning.update(dt, N.lightning);
  weather.update(dt, { camera, weather: N, flash: L.flash, viewHeight: stage.clientHeight });
  if (!forest) return;
  // storm light: the sky flickers first, the land lights a moment later (bumpAt), the haze thickens with the rain
  hemi.intensity = skyBase.hemi + L.bump * 2.2;
  sun.intensity = skyBase.sun * (1 - N.rain * 0.25) + L.bump * 1.6;
  if (scene.background?.isColor) scene.background.copy(skyBase.bg).lerp(flashBg, L.flash * 0.55);
  scene.fog.near = skyBase.near * (1 - N.haze * 0.55); scene.fog.far = skyBase.far * (1 - N.haze * 0.4);
}
/** A weather chip / Storm now: the kind, its own rain (the slider follows), the wind's share. */
function setWeather(w, { rain = null } = {}) {
  state.weather = w; state.preset = null;
  state.rain = rain ?? WEATHER_KINDS[w]?.rain ?? 0;
  wind.setFromWeather({ kind: w }); paintSky(w);
  $('storm').setAttribute('aria-pressed', String(w === 'storm'));
  if (w === 'storm') lightning.strike();
  panelForest();
}

// ---------------------------------------------------------------- the three views
let view = null;      // { group, stats, pick?: meshes, labels: [{ el, at: Vector3 }] }
const labelsEl = $('labels');
function clearView() {
  if (!view) return;
  view.dispose?.(); view.group.removeFromParent();
  labelsEl.textContent = '';
  view = null;
}
function label(text, small, at, cls = 'tk-label') {
  const el = document.createElement('div'); el.className = cls;
  el.textContent = text;
  if (small) { const s = document.createElement('small'); s.textContent = small; el.appendChild(s); }
  labelsEl.appendChild(el);
  return { el, at };
}

/** One species, drawn as a plain (not instanced) tree at the picked game size. */
async function buildOne() {
  const sp = SPECIES[state.id];
  const kind = state.kind && (GAME().trees[state.kind] || GAME().understory[state.kind]);
  const lod = state.lod, cheap = lod === 2;
  const mats = await treeMaterials({ cheap, wind });
  const t = buildStoryTree(state.id, { seed: state.seed, lod, tufts: tuftAtlas(), species: sp, state: state.oState, season: state.oSeason });
  const dead = DEADWOOD.includes(state.oState);
  const h0 = kind ? kind.height * (dead ? 1 : stateHeight(state.oState)) : (dead ? t.scaleHeight : t.height), k = h0 / (dead ? t.scaleHeight : t.height), h = t.height * k;
  wind.setSnow(state.snow, { now: true });
  const group = new THREE.Group(); group.name = 'one tree';
  const meshes = [];
  for (const [geo, mat, depth] of [[t.bark, mats.barkFor(t.barkPicture), mats.barkDepth], [t.foliage, mats.foliageFor(t), mats.foliageDepthFor(t)], [t.tufts, mats.tuft.color, mats.tuft.depth]]) {
    if (!geo) continue;
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; if (depth) m.customDepthMaterial = depth;
    m.scale.setScalar(k); group.add(m); meshes.push(m);
  }
  const reach = Math.max(2, t.radius * k);
  const trunkR = (kindsOf(state.id).find(([kk]) => kk === state.kind)?.[1].trunk) || sp.trunk.radius * k;
  // right beside the trunk (the scale reads at a glance), clear of its roots / buttresses: their reach below head height
  const foot = Math.max(trunkR, footprints(THREE, group, [[0, 0]], { maxY: 2 })[0]);
  const pz = person((foot + 0.6) * 0.8, (foot + 0.6) * 0.6, -0.9); if (pz) group.add(pz);
  const tris = Object.values(t.tris).reduce((a, b) => a + b, 0);
  view = { group, meshes, t, k, h, tris, dispose() { for (const g of [t.bark, t.foliage, t.tufts]) g?.dispose(); }, labels: [] };
  scene.add(group);
  const dist = Math.max(h * 1.55, reach * 2.6, 9);
  const frameKey = state.id + state.kind + state.oState + state.cam;
  if (!buildOne.framed || buildOne.framed !== frameKey) {
    if (state.cam === 'above') { camera.position.set(0.01, Math.max(h, reach) * 2.4 + 8, dist * 0.08); controls.target.set(0, 0, 0); }
    else { camera.position.set(dist * 0.62, h * 0.45 + 1.5, dist * 0.78); controls.target.set(0, h * 0.45, 0); }
    controls.update();
    buildOne.framed = frameKey;
  }
  frameSun(Math.max(reach, h * 0.6) + 6);
  pins();
  facts();
}

const GAME_ROW = () => Object.entries(GAME().trees).map(([kind, r]) => ({ kind, id: r.tree, h: r.height, crown: r.crown || 4 }))
  .concat(Object.entries(GAME().understory).map(([kind, r]) => ({ kind, id: r.tree, h: r.height, crown: Math.max(1.4, r.height * 0.4) })));
async function buildGallery() {
  const rows = state.gSet === 'game' ? GAME_ROW() : Object.keys(SPECIES).map(id => {
    const k = kindsOf(id)[0]?.[1]; const h = k ? k.height : SPECIES[id].size.height * 1.6;
    return { kind: null, id, h, crown: (SPECIES[id].crown?.radius || 1.5) * h / SPECIES[id].size.height };
  });
  let x = 0; const list = [];
  for (const r of rows) { x += Math.max(3, r.crown) + 3; list.push({ ...r, x, z: 0, rot: list.length * 0.7 }); x += Math.max(3, r.crown) + 3; }
  const mid = x / 2; for (const r of list) r.x -= mid;
  const f = await plantTrees(list, { lod: state.gLod, cheap: state.gLod === 2, wind, looks: 1 });
  const group = f.group;
  const labels = [];
  // each person clear of its tree's trunk, roots and low leaves (their reach below head height, measured)
  const reach = footprints(THREE, group, list.map(r => [r.x, 0]), { maxY: 2 });
  for (const [i, r] of list.entries()) {
    const tr = Math.max((r.kind && GAME().trees[r.kind]?.trunk) || 0.3, Math.min(reach[i], Math.max(3, r.crown) + 2));
    const pz = person(r.x + (tr + 0.6) * 0.85, (tr + 0.6) * 0.53, -0.3); if (pz) group.add(pz);
    // labels in two staggered rows so neighbours never sit on each other
    labels.push(label(SPECIES[r.id].label, `${r.kind ? r.kind + ' · ' : ''}${m1(r.h)} m · ${fmt(r.h / PERSON, { decimals: 0 })}× a person`, new THREE.Vector3(r.x, -0.2, (list.indexOf(r) % 2 ? 22 : 8))));
  }
  view = { group, stats: f.stats, dispose: f.dispose, labels, list };
  scene.add(group);
  camera.position.set(0, 26, Math.max(110, mid * 0.75)); controls.target.set(0, 14, 0); controls.update();
  frameSun(mid + 30);
}

const PATCHES = {
  mixed: { label: 'Mixed wood', mix: [['oak-a', 3], ['oak-b', 2], ['birch', 3], ['pine-a', 2], ['pine-b', 2], ['marsh-tree', 1], ['ancient-oak', 0.25]] },
  oak: { label: 'Oak wood', mix: [['oak-a', 4], ['oak-b', 3], ['ancient-oak', 0.4]] },
  pine: { label: 'Pine wood', mix: [['pine-a', 3], ['pine-b', 4], ['giant-spruce', 0.3], ['dead-tree', 0.3]] },
  birch: { label: 'Birch grove', mix: [['birch', 5], ['marsh-tree', 1], ['willow', 0.6]] },
};
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
async function buildForest() {
  const rng = rngOf(41), mix = PATCHES[state.patch].mix, total = mix.reduce((s, [, w]) => s + w, 0);
  const pick = () => { let r = rng() * total; for (const [k, w] of mix) { r -= w; if (r <= 0) return k; } return mix[0][0]; };
  const list = [], R = 85, step = 11;
  for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
    const x = gx + (rng() - 0.5) * step * 0.9, z = gz + (rng() - 0.5) * step * 0.9;
    if (Math.hypot(x, z) > R || z > 18 + 10 * Math.sin(x * 0.05) || rng() < 0.18) continue;   // a wood with a meadow in front of it
    const kind = pick(), r = GAME().trees[kind];
    if (r.giant && list.some(t => Math.hypot(t.x - x, t.z - z) < r.crown * 0.7)) continue;
    list.push({ id: r.tree, x, z, rot: rng() * 6.28, h: r.height * (0.85 + rng() * 0.3) });
  }
  wind.setSnow(state.fSeason === 'winter' ? 0.6 : 0, { now: true });
  const f = await plantTrees(list, { lod: state.fLod, cheap: state.fLod === 2, wind, looks: state.fLod === 2 ? 1 : 2, season: state.fSeason });
  const group = f.group;
  const grass = grassPatch(R + 20, [12000, 8000, 4000][state.fLod], rngOf(9)); group.add(grass);
  const falling = state.fLeaves === 'on' ? leavesFor(list, state.fSeason, [500, 350, 200][state.fLod]) : null;
  weather.setDrips(dripsFor(list));
  if (falling) group.add(falling.mesh);
  for (const [x, z] of [[-6, 40], [-2, 44], [3, 38]]) { const pz = person(x, z, Math.PI + rng() - 0.5); if (pz) group.add(pz); }
  view = { group, stats: { ...f.stats, triangles: f.stats.triangles + grass.count * grass.geometry.index.count / 3 }, dispose() { f.dispose(); grass.geometry.dispose(); falling?.dispose(); }, labels: [] };
  scene.add(group);
  camera.position.set(-4, 7, 86); controls.target.set(0, 12, 6); controls.update();
  frameSun(R + 30);
}
/** Where drips fall from while the trees are wet: the crowns near the middle of the view (x, z, crown radius, crown base). */
function dripsFor(list) {
  return list.filter(t => SPECIES[t.id] && Math.hypot(t.x, t.z - 40) < 60).slice(0, 60).map(t => {
    const sp = SPECIES[t.id], k = t.h / (sp.size?.height || 10);
    return { x: t.x, z: t.z, r: (sp.crown?.radius || 3) * k, y0: t.h * 0.42, ground: t.y || 0 };
  });
}
/** Falling leaves from the leafy trees of a list (crowns from their species), near the middle of the view. */
function leavesFor(list, season, count) {
  const src = list.filter(t => { const sp = SPECIES[t.id]; return sp && !DEADWOOD.includes(t.state) && t.state !== 'dead' && t.state !== 'bare' && t.state !== 'sapling' && !['tiers', 'crown', 'palm', 'fern', 'snag', 'bamboo'].includes(sp.form) && Math.hypot(t.x, t.z) < 70; })
    .slice(0, 90).map(t => { const sp = SPECIES[t.id], k = t.h / (sp.size?.height || 10); return treeSource(t.x, t.z, t.y || 0, { height: t.h, radius: (sp.crown?.radius || 3) * k }); });
  return src.length ? createFallingLeaves({ wind, sources: src, count, season }) : null;
}

// ---------------------------------------------------------------- the matrix (round 3)
const M_COLS = {
  ages: LIVING_STATES.map(st => ({ state: st, label: STATE_LABEL[st] })),
  states: ['mature', 'bare', 'dead', 'stump', 'stump_broken', 'fallen', 'log'].map(st => ({ state: st, label: STATE_LABEL[st] })),
  seasons: [...SEASONS.map(se => ({ season: se, label: SEASON_LABEL[se] })), { season: 'winter', snow: true, label: 'Winter, snow' }],
};
const metresOf = id => (SPECIES[id].size?.height || 10) * (groupOf(id) === 'bushes' ? 1.15 : 1.6);
const crownOf = (id, h) => { const sp = SPECIES[id], R = sp.crown?.radius ?? sp.crown?.frondLength ?? 2; return R * h / (sp.size?.height || 10); };
async function buildMatrix() {
  const ids = Object.keys(SPECIES).filter(id => (state.mGroup === 'giants' ? GIANTS.includes(id) : groupOf(id) === state.mGroup && !GIANTS.includes(id)));
  const cols = M_COLS[state.mCols];
  // species left to right (each as wide as its biggest crown), one row per column-kind front to back
  const big = ids.map(id => Math.max(crownOf(id, metresOf(id)) * (state.mCols === 'ages' ? 1.5 : 1.1), state.mCols === 'states' ? metresOf(id) * 0.4 : 0, 2.5));
  const rowD = Math.max(9, Math.min(70, Math.max(...big) * 2.2));
  const plain = [], snowy = [], labels = [];
  let x = 0;
  ids.forEach((id, i) => {
    const w = Math.max(7, big[i] * 2.1);
    x += w / 2;
    cols.forEach((c, j) => {
      const st = c.state || 'mature', dead = DEADWOOD.includes(st);
      const item = { id, x, z: j * rowD, rot: 0.6 + i * 0.37, h: metresOf(id) * (dead ? 1 : stateHeight(st)), state: st, season: c.season || 'summer' };
      (c.snow ? snowy : plain).push(item);
    });
    labels.push(label(SPECIES[id].label, null, new THREE.Vector3(x, 0, (cols.length - 1) * rowD + rowD * 0.55), 'tk-label'));
    x += w / 2;
  });
  cols.forEach((c, j) => labels.push(label(c.label, null, new THREE.Vector3(-4, 0, j * rowD), 'tk-label tk-row-label tk-col-label')));
  const W = x, D = (cols.length - 1) * rowD;
  wind.setSnow(0, { now: true });
  const opts = { lod: state.mLod, cheap: state.mLod === 2, looks: 1 };
  const f1 = await plantTrees(plain, { ...opts, wind });
  const f2 = snowy.length ? await plantTrees(snowy, { ...opts, wind: snowWind }) : null;
  const group = new THREE.Group(); group.add(f1.group); if (f2) group.add(f2.group);
  view = { group, stats: { trees: plain.length + snowy.length, meshes: f1.stats.meshes + (f2?.stats.meshes || 0), triangles: f1.stats.triangles + (f2?.stats.triangles || 0) }, dispose() { f1.dispose(); f2?.dispose(); }, labels };
  scene.add(group);
  const cx = W / 2, cz = D / 2, span = Math.max(W, D);
  if (state.mCam === 'above') { camera.position.set(cx, span * 1.05 + 20, cz + 0.01); controls.target.set(cx, 0, cz); }
  else {
    // back far enough that the whole width fits the screen (horizontal field of view from the aspect)
    const hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), dist = (W * 0.55) / Math.tan(hf);
    camera.position.set(cx, Math.max(14, dist * 0.42), D + dist * 0.9); controls.target.set(cx, 5, cz);
  }
  controls.update();
  frameSun(span * 0.75 + 20);
  scene.fog.near = span * 2.5; scene.fog.far = span * 8;
  const tallest = Math.max(...plain.map(t => t.h));
  const fl = $('m-facts'); fl.textContent = '';
  for (const [a, b] of [['Trees', `${ids.length} kinds × ${cols.length} columns`], ['Triangles', fmt(view.stats.triangles, { decimals: 0 })], ['Tallest', `${m1(tallest)} m`]]) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; fl.append(dt, dd); }
}

// ---------------------------------------------------------------- a biome (round 3)
async function buildBiome() {
  const P = planBiome(state.bId, { size: 140, seed: state.bSeed, season: state.bSeason });
  if (state.bSnow == null) state.bSnow = P.snow;
  $('b-snow').value = state.bSnow; $('b-snow-v').textContent = `${Math.round(state.bSnow * 100)}%`;
  wind.setSnow(state.bSnow, { now: true });
  groundColor(P.groundColor);
  paintSky(state.bSnow > 0.3 ? 'snow' : 'clear');
  const lod = state.bLod;
  const all = [...P.trees, ...P.shrubs, ...P.deadwood];
  const f = await plantTrees(all, { lod, cheap: lod === 2, wind, looks: lod === 2 ? 1 : 2, season: P.season });
  const piles = P.piles.length ? await makeLeafPiles(P.piles, { season: P.season, quality: ['high', 'medium', 'low'][lod], wind }) : null;
  const falling = state.bLeaves === 'on' ? leavesFor(P.trees, P.season, [600, 400, 220][lod]) : null;
  const group = new THREE.Group(); group.add(f.group); if (piles) group.add(piles.group); if (falling) group.add(falling.mesh);
  for (const [x, z] of [[-3, 52], [1, 55], [4, 50]]) { const pz = person(x, z, Math.PI); if (pz) group.add(pz); }
  view = { group, stats: { ...f.stats, triangles: f.stats.triangles + (piles?.stats.triangles || 0) }, dispose() { f.dispose(); piles?.dispose(); falling?.dispose(); }, labels: [] };
  scene.add(group);
  if (state.bCam === 'above') { camera.position.set(0, 175, 60); controls.target.set(0, 0, 0); }
  else { camera.position.set(-4, 7, 92); controls.target.set(0, 11, 20); }
  controls.update();
  frameSun(110);
  const fl = $('b-facts'); fl.textContent = '';
  for (const [a, b] of [['Trees', fmt(P.counts.trees, { decimals: 0 })], ['Bushes', fmt(P.counts.shrubs, { decimals: 0 })], ['Fallen trees, stumps, logs', fmt(P.counts.deadwood, { decimals: 0 })], ['Leaf piles', fmt(P.counts.piles, { decimals: 0 })], ['Season', SEASON_LABEL[P.season]], ['Falling leaves', falling ? fmt(falling.count, { decimals: 0 }) : 'none']]) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; fl.append(dt, dd); }
}
let sunOff = [70, 110, 45], lastSunR = 110;   // where the sun stands from the view's middle (tests: __tk.sunAt)
function frameSun(r) {
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 400 }); sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(controls.target.x + sunOff[0], sunOff[1], controls.target.z + sunOff[2]); sun.target.position.copy(controls.target); lastSunR = r;
  lit.fitShadow(sun, { k: 3 });
}

let building = null, again = false, rebuilt = 0;
async function rebuild() {
  if (building) { again = true; return building; }
  building = (async () => {
    do {
      again = false;
      await personReady;
      clearView();
      if (state.mode !== 'biome') groundColor(null);
      if (state.mode === 'one') await buildOne(); else if (state.mode === 'gallery') await buildGallery(); else if (state.mode === 'matrix') await buildMatrix(); else if (state.mode === 'biome') await buildBiome(); else if (state.mode === 'fell') await buildFell(); else await buildForest();
      rebuilt++;
      toolStage.homeHere();   // Reset view returns to the view's own camera
    } while (again);
    building = null;
    $('loading').classList.add('gone');
    window.__tk.ready = true;
  })();
  return building;
}
let soon = 0;
const rebuildSoon = () => { clearTimeout(soon); soon = setTimeout(rebuild, 60); };

// ---------------------------------------------------------------- the side panel
function chip(parent, text, sel, on, small) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tk-chip'; b.setAttribute('role', 'radio');
  b.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; b.appendChild(s); }
  b.setAttribute('aria-checked', String(!!sel)); b.onclick = on; parent.appendChild(b); return b;
}
function seg(el, value, on) {
  for (const b of el.querySelectorAll('button')) { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.dataset.v === String(value))); b.onclick = () => on(b.dataset.v); }
}
function setMode(m) {
  state.mode = m;
  for (const b of $('modes').querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.mode === m));
  for (const c of document.querySelectorAll('[data-for]')) c.hidden = c.dataset.for !== m;
  const u = new URL(location.href); u.searchParams.set('mode', m); if (m === 'one') u.searchParams.set('tree', state.id); history.replaceState(null, '', u);
  if (m !== 'forest') { paintSky('clear'); weather.setWet(0); } else paintSky(state.weather);
  if (m !== 'one' && m !== 'biome') wind.setSnow(0, { now: true });
  $('side').scrollTop = 0;
  rebuild();
}
for (const b of $('modes').querySelectorAll('button')) b.onclick = () => setMode(b.dataset.mode);
// T5: One tree → its group in the Matrix with a column per season (spring, summer, autumn, winter, winter with snow)
$('o-seasons').onclick = () => { state.mGroup = GIANTS.includes(state.id) ? 'giants' : groupOf(state.id); state.mCols = 'seasons'; panelMatrix(); setMode('matrix'); };

function speciesChips() {
  const el = $('species'); el.textContent = '';
  for (const g of ['trees', 'conifers', 'fruit', 'bushes']) {
    const h = document.createElement('p'); h.className = 'tk-group-h'; h.textContent = GROUPS[g]; el.appendChild(h);
    for (const id of Object.keys(SPECIES).filter(i => groupOf(i) === g)) chip(el, SPECIES[id].label, id === state.id, () => { state.id = id; state.kind = kindsOf(id)[0]?.[0] || null; panelOne(); rebuild(); });
  }
  const kEl = $('kind'); kEl.textContent = '';
  for (const [k, r] of kindsOf(state.id)) chip(kEl, k, k === state.kind, () => { state.kind = k; panelOne(); rebuild(); }, `${m1(r.height)} m`);
  chip(kEl, 'Own size', !state.kind, () => { state.kind = null; panelOne(); rebuild(); }, `${m1(SPECIES[state.id].size.height)} units`);
}
const claudeMarks = new Map();          // knob path → { by, at } (the last time someone other than this page changed it)
function knobsPanel() {
  const sp = SPECIES[state.id], el = $('knobs');
  const open = new Set([...el.querySelectorAll('details[open]')].map(d => d.dataset.part));
  if (!el.children.length) open.add('Trunk');
  el.textContent = '';
  const byPart = new Map();
  for (const k of knobsFor(sp)) { if (!byPart.has(k.part)) byPart.set(k.part, []); byPart.get(k.part).push(k); }
  for (const part of PART_ORDER) {
    const ks = byPart.get(part); if (!ks) continue;
    const d = document.createElement('details'); d.className = 'tk-part'; d.dataset.part = part; d.open = open.has(part);
    const s = document.createElement('summary'); s.textContent = part; d.appendChild(s);
    const body = document.createElement('div'); body.className = 'tk-body'; d.appendChild(body);
    for (const k of ks) body.appendChild(knobRow(sp, k));
    el.appendChild(d);
  }
}
function knobRow(sp, k) {
  const row = document.createElement('div'); row.className = 'tk-knob'; row.dataset.path = k.path;
  const id = 'k-' + k.path.replace('.', '-');
  const lab = document.createElement('label'); lab.textContent = k.label; lab.htmlFor = id;
  const val = document.createElement('b');
  const cur = getKnob(sp, k.path);
  const send = v => { setKnob(sp, k.path, v); forget(sp); live.set(state.id, k.path, getKnob(sp, k.path)); markDirty(); rebuildSoon(); };
  row.append(lab, val);
  if (k.kind === 'n' || k.kind === 'i') {
    const r = document.createElement('input'); r.type = 'range'; r.id = id; r.min = k.min; r.max = k.max; r.step = k.step; r.value = cur ?? k.min;
    const show = () => { val.textContent = k.kind === 'i' ? fmt(+r.value, { decimals: 0 }) : fmt(+r.value, { decimals: k.step < 0.01 ? 3 : 2 }); };
    r.oninput = () => { show(); send(+r.value); }; show(); row.appendChild(r);
  } else if (k.kind === 'b' || k.kind === 's') {
    const opts = k.kind === 'b' ? [['on', true], ['off', false]] : k.of.map(o => [o, o]);
    const t = document.createElement('div'); t.className = 'tk-toggle'; t.setAttribute('role', 'radiogroup'); t.setAttribute('aria-label', k.label); t.id = id;
    for (const [txt, v] of opts) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = txt; b.setAttribute('aria-checked', String((cur ?? false) === v)); b.onclick = () => { for (const x of t.children) x.setAttribute('aria-checked', String(x === b)); send(v); }; t.appendChild(b); }
    val.textContent = ''; row.appendChild(t);
  } else if (k.kind === 'c') {
    const c = (cur || [1, 1, 1]).slice(), box = document.createElement('div'); box.className = 'tk-rgb';
    const sw = document.createElement('i'); sw.className = 'tk-sw';
    const paint = () => { const base = k.path.startsWith('bark') ? (BARK_SWATCH[SPECIES[state.id]?.bark?.picture] || BARK_SWATCH.pine) : [0.36, 0.55, 0.28]; sw.style.background = `rgb(${c.map((x, i) => Math.round(Math.min(255, base[i] * x * 255))).join(',')})`; val.textContent = c.map(x => fmt(x, { decimals: 2 })).join(' · '); };
    ['R', 'G', 'B'].forEach((n, i) => {
      const s = document.createElement('span'); s.textContent = n;
      const r = document.createElement('input'); r.type = 'range'; r.min = k.min; r.max = k.max; r.step = k.step; r.value = c[i]; if (!i) r.id = id; r.setAttribute('aria-label', `${k.label} ${n}`);
      r.oninput = () => { c[i] = +r.value; paint(); send(c.slice()); };
      box.append(s, r);
    });
    paint(); row.append(box); row.appendChild(sw);
  }
  const mark = claudeMarks.get(state.id + ':' + k.path);
  if (mark) { row.classList.add('claude'); const w = document.createElement('span'); w.className = 'tk-who'; w.textContent = `changed by ${mark.by === 'claude' ? 'Claude' : mark.by} · ${ago(mark.at)}`; row.appendChild(w); }
  return row;
}
function panelOne() {
  speciesChips();
  const stEl = $('o-state'); stEl.textContent = '';
  for (const st of STATES) chip(stEl, STATE_LABEL[st], st === state.oState, () => { state.oState = st; panelOne(); rebuild(); });
  segFill($('o-season'), SEASONS.map(se => [se, SEASON_LABEL[se]]));
  seg($('o-season'), state.oSeason, v => { state.oSeason = v; if (v === 'winter' && !state.snow) setSnowOne(0.5); panelOne(); rebuild(); });
  seg($('o-cam'), state.cam, v => { state.cam = v; panelOne(); buildOne.framed = null; rebuild(); });
  seg($('lod'), state.lod, v => { state.lod = +v; panelOne(); rebuild(); });
  $('seed-v').textContent = state.seed;
  knobsPanel(); notesPanel(); markDirty();
}
/** a segmented control's buttons from [value, label] pairs (once) */
function segFill(el, pairs) { if (el.children.length) return; for (const [v, t] of pairs) { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = t; el.appendChild(b); } }
function setSnowOne(v) { state.snow = v; $('o-snow').value = v; $('o-snow-v').textContent = `${Math.round(v * 100)}%`; wind.setSnow(v, { now: true }); }
$('o-snow').oninput = () => setSnowOne(+$('o-snow').value);
$('seed-dn').onclick = () => { state.seed = Math.max(1, state.seed - 1); $('seed-v').textContent = state.seed; rebuild(); };
$('seed-up').onclick = () => { state.seed++; $('seed-v').textContent = state.seed; rebuild(); };
$('seed-rand').onclick = () => { state.seed = 1 + Math.floor(Math.random() * 9999); $('seed-v').textContent = state.seed; rebuild(); };

function facts() {
  if (state.mode !== 'one' || !view?.t) return;
  const t = view.t, sp = SPECIES[state.id], k = view.k;
  const rows = [['Drawn height', `${m1(view.h)} m · ${fmt(view.h / PERSON, { decimals: 1 })}× a person`], ['Crown reach', `${m1(t.radius * k)} m`], ['Triangles (this tree)', fmt(view.tris, { decimals: 0 })], ['State · season', `${STATE_LABEL[state.oState]} · ${SEASON_LABEL[state.oSeason]}`]];
  for (const [kind, r] of kindsOf(state.id)) if (r.trunk != null) rows.push([`${kind} collider`, `trunk ${m2(r.trunk)} m · crown ${m1(r.crown)} m`]);
  if (!kindsOf(state.id).length) rows.push(['In the game', 'not used yet']);
  rows.push(['Gale bend', `${fmt(100 * (0.12 - 0.105 * Math.min(1, Math.max(0, sp.wind?.stiffness ?? 0.5))), { decimals: 1 })}% of the height`]);
  const dl = $('facts'); dl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); }
}

function panelGallery() {
  seg($('lod-g'), state.gLod, v => { state.gLod = +v; panelGallery(); rebuild(); });
  seg($('set-g'), state.gSet, v => { state.gSet = v; panelGallery(); rebuild(); });
  const ul = $('gallery-list'); ul.textContent = '';
  const rows = state.gSet === 'game' ? GAME_ROW() : Object.keys(SPECIES).map(id => ({ kind: null, id, h: kindsOf(id)[0]?.[1].height }));
  for (const r of rows) {
    const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
    const a = document.createElement('span'); a.textContent = SPECIES[r.id].label + (r.kind ? ` (${r.kind})` : '');
    const s = document.createElement('small'); s.textContent = r.h ? `${m1(r.h)} m` : 'not in the game';
    b.append(a, s); b.onclick = () => { state.id = r.id; state.kind = r.kind || kindsOf(r.id)[0]?.[0] || null; panelOne(); setMode('one'); };
    li.appendChild(b); ul.appendChild(li);
  }
}

const WIND_KNOBS = [
  { key: 'strength', label: 'Strength (0 calm · 1 gale · 1.5 storm)', min: 0, max: 1.6, step: 0.01, show: v => m2(v) },
  { key: 'angle', label: 'Blows toward', min: 0, max: 360, step: 1, show: v => `${fmt(v, { decimals: 0 })}° ${compass(v)}`, from: a => ((a * 180 / Math.PI) % 360 + 360) % 360, to: v => v * Math.PI / 180 },
  { key: 'gust', label: 'Gusts (steady … gusty)', min: 0, max: 1, step: 0.01, show: v => m2(v) },
  { key: 'waveLength', label: 'Gust wave spacing', min: 20, max: 200, step: 1, show: v => `${fmt(v, { decimals: 0 })} m` },
  { key: 'waveSpeed', label: 'Gust wave speed', min: 0, max: 30, step: 0.5, show: v => `${fmt(v, { decimals: 1 })} m/s` },
];
const compass = deg => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
function panelForest() {
  const wEl = $('weather'); wEl.textContent = '';
  for (const w of ['clear', 'cloudy', 'rain', 'storm', 'fog', 'snow']) chip(wEl, w[0].toUpperCase() + w.slice(1), state.weather === w, () => setWeather(w));
  $('rain').value = Math.round(state.rain * 100); $('rain-v').textContent = `${Math.round(state.rain * 100)}%`;
  seg($('rain-q'), state.wq, v => { state.wq = v; weather.setQuality(v); panelForest(); });
  const pEl = $('presets'); pEl.textContent = '';
  for (const p of Object.keys(WIND_PRESETS)) chip(pEl, p[0].toUpperCase() + p.slice(1), state.preset === p, () => { state.preset = p; wind.set(WIND_PRESETS[p]); panelForest(); });
  const box = $('wind-knobs'); box.textContent = '';
  for (const k of WIND_KNOBS) {
    const row = document.createElement('div'); row.className = 'tk-wind';
    const lab = document.createElement('label'); lab.textContent = k.label; lab.htmlFor = 'w-' + k.key;
    const b = document.createElement('b'); const r = document.createElement('input'); r.type = 'range'; r.id = 'w-' + k.key; r.min = k.min; r.max = k.max; r.step = k.step;
    const v0 = k.from ? k.from(wind.target[k.key]) : wind.target[k.key]; r.value = v0; b.textContent = k.show(v0);
    r.oninput = () => { b.textContent = k.show(+r.value); state.preset = null; for (const c of pEl.children) c.setAttribute('aria-checked', 'false'); wind.set({ [k.key]: k.to ? k.to(+r.value) : +r.value }); };
    row.append(lab, b, r); box.appendChild(row);
  }
  const pa = $('patch'); pa.textContent = '';
  for (const [k, p] of Object.entries(PATCHES)) chip(pa, p.label, state.patch === k, () => { state.patch = k; panelForest(); rebuild(); });
  seg($('lod-f'), state.fLod, v => { state.fLod = +v; panelForest(); rebuild(); });
  segFill($('f-season'), SEASONS.map(se => [se, SEASON_LABEL[se]]));
  seg($('f-season'), state.fSeason, v => { state.fSeason = v; panelForest(); rebuild(); });
  seg($('f-leaves'), state.fLeaves, v => { state.fLeaves = v; panelForest(); rebuild(); });
}
function panelMatrix() {
  const gEl = $('m-group'); gEl.textContent = '';
  for (const [g, t] of Object.entries(GROUPS)) chip(gEl, t, state.mGroup === g, () => { state.mGroup = g; panelMatrix(); rebuild(); });
  seg($('m-cols'), state.mCols, v => { state.mCols = v; panelMatrix(); rebuild(); });
  seg($('m-lod'), state.mLod, v => { state.mLod = +v; panelMatrix(); rebuild(); });
  seg($('m-cam'), state.mCam, v => { state.mCam = v; panelMatrix(); rebuild(); });
}
function panelBiome() {
  const bEl = $('b-list'); bEl.textContent = '';
  for (const b of biomeList()) chip(bEl, b.label, state.bId === b.id, () => { state.bId = b.id; state.bSeason = null; state.bSnow = null; panelBiome(); rebuild(); });
  segFill($('b-season'), SEASONS.map(se => [se, SEASON_LABEL[se]]));
  seg($('b-season'), state.bSeason || biomeList().find(b => b.id === state.bId)?.season, v => { state.bSeason = v; state.bSnow = v === 'winter' ? 0.6 : 0; panelBiome(); rebuild(); });
  seg($('b-leaves'), state.bLeaves, v => { state.bLeaves = v; panelBiome(); rebuild(); });
  seg($('b-lod'), state.bLod, v => { state.bLod = +v; panelBiome(); rebuild(); });
  seg($('b-cam'), state.bCam, v => { state.bCam = v; panelBiome(); rebuild(); });
}
$('b-snow').oninput = () => { state.bSnow = +$('b-snow').value; $('b-snow-v').textContent = `${Math.round(state.bSnow * 100)}%`; wind.setSnow(state.bSnow, { now: true }); };
$('b-seed').onclick = () => { state.bSeed++; rebuild(); };
$('storm').onclick = () => setWeather($('storm').getAttribute('aria-pressed') !== 'true' ? 'storm' : 'clear');
$('rain').oninput = () => { state.rain = +$('rain').value / 100; $('rain-v').textContent = `${Math.round(state.rain * 100)}%`; };

// ---------------------------------------------------------------- live channel, saving, notes
const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 10 ? 'just now' : s < 90 ? `${s} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
let notes = [], dirty = new Set(), lastChange = null;
const devLive = liveWanted();
document.body.classList.toggle('tk-devlive', devLive);
const live = connectLive({
  enabled: devLive,
  onStatus(s) {
    const el = $('live'); el.classList.toggle('on', s.on); el.classList.toggle('off', !s.on);
    el.querySelector('span').textContent = s.on ? 'Live with Claude' : s.reason;
    $('save').disabled = !s.on; $('revert').disabled = !s.on; $('pin').disabled = !s.on; $('pin-plain').disabled = !s.on;
    $('save-msg').textContent = s.on ? '' : `Saving and notes need the live channel: ${s.reason.toLowerCase()}.`;
  },
  onHello(st) {
    for (const [id, sp] of Object.entries(st.species)) if (SPECIES[id] && JSON.stringify(SPECIES[id]) !== JSON.stringify(sp)) { SPECIES[id] = sp; forget(sp); }
    if (st.game) DATA.oathwild = st.game;
    notes = st.notes || []; dirty = new Set(st.dirty || []); lastChange = st.last;
    showChange(); panelOne(); if (state.mode !== 'forest') rebuild(); else rebuildSoon();
  },
  onSpecies(ev) {
    dirty = new Set(ev.dirty || []); lastChange = ev.last;
    const same = JSON.stringify(SPECIES[ev.id]) === JSON.stringify(ev.species);
    if (!same) {
      SPECIES[ev.id] = ev.species; forget(ev.species);
      if (ev.last?.by !== 'owner' && ev.last?.path) claudeMarks.set(ev.id + ':' + ev.last.path, { by: ev.last.by, at: ev.last.at });
      if (ev.id === state.id) knobsPanel();
      if (state.mode === 'one' ? ev.id === state.id : true) rebuildSoon();
    }
    markDirty(); showChange();
  },
  onSaved(ev) { dirty = new Set(); lastChange = ev.last; if (ev.game) DATA.oathwild = ev.game; markDirty(); showChange(); facts(); $('save-msg').textContent = `Saved — the game reads it on its next load${ev.measured?.length ? `; ${ev.measured.length} game sizes re-measured` : ''}.`; },
  onReverted(ev) { for (const [id, sp] of Object.entries(ev.species)) { SPECIES[id] = sp; forget(sp); } dirty = new Set(ev.dirty || []); lastChange = ev.last; panelOne(); showChange(); rebuildSoon(); },
  onNotes(ev) { notes = ev.notes; notesPanel(); pins(); },
});
function markDirty() {
  const d = dirty.has(state.id);
  $('dirty').hidden = !d; $('dirty').textContent = dirty.size > 1 ? `Unsaved · ${dirty.size} trees` : 'Unsaved';
}
function showChange() {
  const el = $('changed'), L = lastChange;
  if (!L || L.by === 'owner' || Date.now() - L.at > 30 * 60e3) { el.hidden = true; return; }
  el.hidden = false; el.textContent = '';
  const b = document.createElement('b'); b.textContent = L.by === 'claude' ? 'Claude' : L.by;
  const what = L.path === 'save' ? 'saved the trees for the game' : L.path === 'revert' ? `put ${L.id === '*' ? 'every tree' : SPECIES[L.id]?.label || L.id} back to saved` : L.path === '*' ? `replaced ${SPECIES[L.id]?.label || L.id}` : `changed ${SPECIES[L.id]?.label || L.id} · ${L.path}${L.value !== undefined ? ` → ${Array.isArray(L.value) ? L.value.map(m2).join(' ') : typeof L.value === 'number' ? m2(L.value) : L.value}` : ''}`;
  el.append(b, document.createTextNode(` ${what} · ${ago(L.at)}`));
  el.classList.toggle('fade', Date.now() - L.at > 60e3);
}
$('save').onclick = async () => { $('save').disabled = true; $('save-msg').textContent = 'Saving…'; try { await live.save(); } catch (e) { $('save-msg').textContent = `Not saved: ${e.message}`; } $('save').disabled = !live.on; };
$('revert').onclick = () => live.revert(state.id).catch(e => { $('save-msg').textContent = e.message; });

function notesPanel() {
  const ul = $('notes'); ul.textContent = '';
  const mine = notes.filter(n => n.species === state.id).sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.id - a.id);
  const open = notes.filter(n => n.status !== 'done').length;
  $('note-count').textContent = notes.length ? `${open} open · ${notes.length - open} done` : '';
  if (!mine.length) { const li = document.createElement('li'); li.className = 'tk-empty'; li.style.border = '0'; li.style.background = 'none'; li.textContent = `No notes on ${SPECIES[state.id].label} yet.`; ul.appendChild(li); }
  for (const n of mine) {
    const li = document.createElement('li'); if (n.status === 'done') li.classList.add('done');
    const h = document.createElement('div'); h.className = 'tk-nhead';
    const st = document.createElement('span'); st.className = 'tk-nstate'; st.textContent = n.status === 'done' ? `Done${n.doneBy === 'claude' ? ' by Claude' : ''}` : 'Open';
    const meta = document.createElement('span'); meta.textContent = `#${n.id} · ${n.by === 'claude' ? 'Claude' : 'you'}${n.at ? ' · pinned' : ''}`;
    h.append(st, meta);
    const p = document.createElement('p'); p.textContent = n.text;
    li.append(h, p);
    if (n.reply) { const r = document.createElement('div'); r.className = 'tk-reply'; r.textContent = n.reply; li.appendChild(r); }
    const act = document.createElement('div'); act.className = 'tk-nact';
    const tog = document.createElement('button'); tog.type = 'button'; tog.textContent = n.status === 'done' ? 'Open again' : 'Mark done';
    tog.onclick = () => live.note({ id: n.id, status: n.status === 'done' ? 'open' : 'done' });
    const del = document.createElement('button'); del.type = 'button'; del.textContent = 'Remove';
    del.onclick = () => live.note({ id: n.id, remove: true });
    act.append(tog, del); li.appendChild(act);
    ul.appendChild(li);
  }
}
let pinning = false;
function startPin() {
  if (!$('note-text').value.trim()) { $('note-text').focus(); $('note-text').placeholder = 'Write the note first, then pin it'; return; }
  pinning = true; stage.classList.add('pinning'); $('pinbar').hidden = false; $('hint').hidden = true;
}
function endPin() { pinning = false; stage.classList.remove('pinning'); $('pinbar').hidden = true; $('hint').hidden = false; }
$('pin').onclick = startPin;
$('pin-cancel').onclick = endPin;
$('pin-plain').onclick = async () => { const text = $('note-text').value.trim(); if (!text) { $('note-text').focus(); return; } await live.addNote({ species: state.id, text }); $('note-text').value = ''; };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', async e => {
  if (!pinning || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || !view?.meshes) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects([...view.meshes, ground], false)[0];
  if (!hit) return;
  const text = $('note-text').value.trim();
  endPin();
  await live.addNote({ species: state.id, text, at: [hit.point.x, hit.point.y, hit.point.z] });
  $('note-text').value = '';
});
function pins() {
  if (state.mode !== 'one' || !view) return;
  for (const l of view.labels) l.el.remove();
  view.labels = notes.filter(n => n.species === state.id && n.at).map(n => {
    const l = label(`#${n.id} ${n.text.length > 60 ? n.text.slice(0, 58) + '…' : n.text}`, null, new THREE.Vector3(...n.at), 'tk-pin' + (n.status === 'done' ? ' done' : ''));
    return l;
  });
}

// ---------------------------------------------------------------- frame loop
const hud = $('hud');
const v3 = new THREE.Vector3();
let lastT = performance.now(), hudT = 0, fps = 60;
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); lit.resize(); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(stage); resize();
// T3: the shared stage — sky dome from the weather's sky + fog, soft environment light, Reset view, stats pill, Quality
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: hud.parentElement, stats: hud });
lightingMenu(lit, { id: 'treekit', aoDefault: toolStage.quality === 'high' && !matchMedia('(pointer: coarse)').matches, ao: { radius: 1.2, intensity: 0.8, thickness: 1 },
  mist: on => lit.fog(on ? { density: 0.0012, falloff: 1 / 5, base: 0, max: 0.3 } : null) });
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  fps += ((1 / Math.max(1e-3, dt)) - fps) * 0.05;
  wind.update(dt); controls.update(); stepWeather(dt);
  if (state.mode === 'fell') { fellView.update(dt); if ((fellT -= dt) < 0) { fellT = 0.2; factsFell(); } }
  renderer.info.reset(); lit.render();
  if (view?.labels?.length) {
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const l of view.labels) {
      v3.copy(l.at).project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
      l.el.style.display = vis ? '' : 'none';
      if (vis) l.el.style.left = `${(v3.x * 0.5 + 0.5) * w}px`, l.el.style.top = `${(-v3.y * 0.5 + 0.5) * h}px`;
    }
  }
  if ((hudT -= dt) < 0) { hudT = 0.5; drawHud(); showChange(); }
});
function drawHud() {
  const I = renderer.info.render, ws = wind.state;
  const rows = [];
  if (state.mode === 'one' && view?.tris != null) rows.push(['This tree', `${fmt(view.tris, { decimals: 0 })} triangles`]);
  rows.push(['Whole scene', `${fmt(I.triangles, { decimals: 0 })} triangles`], ['Draw calls', fmt(I.calls, { decimals: 0 })], ['Frame rate', `${fmt(fps, { decimals: 0 })}/s`]);
  if (state.mode === 'forest') rows.push(['Trees', fmt(view?.stats?.trees || 0, { decimals: 0 })], ['Wind', `${m2(ws.strength)} · ${compass(ws.angle * 180 / Math.PI)}`], ['Push here', m2(wind.pushAt(controls.target.x, controls.target.z))], ['Rain', `${Math.round(state.rain * 100)}%`], ['Wet ground', `${Math.round(weather.wet * 100)}%`]);
  hud.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; hud.append(dt, dd); }
}


// ---------------------------------------------------------------- V2: the Felling view (js/fell-view.js)
const fellView = createFellView({ THREE, scene, camera, controls, wind, person, frameSun });
let fellT = 0;
async function buildFell() {
  const v = await fellView.build({ id: state.flId, size: state.flSize, lie: state.flLie });
  view = { group: v.group, dispose: () => fellView.dispose(), stats: { trees: 1 }, labels: [] };
  if (!buildFell.warm) { buildFell.warm = true; fellView.warm(renderer, camera); }
  factsFell();
}
function panelFell() {
  const el = $('fl-species'); el.textContent = '';
  for (const id of Object.keys(SPECIES)) chip(el, SPECIES[id].label, id === state.flId, () => { state.flId = id; panelFell(); rebuild(); }, `${m1(heightOf(id, state.flSize))} m`);
  seg($('fl-size'), state.flSize, v => { state.flSize = v; panelFell(); rebuild(); });
  seg($('fl-from'), state.flFrom, v => { state.flFrom = v; panelFell(); });
  seg($('fl-lie'), state.flLie, v => { state.flLie = v; panelFell(); rebuild(); });
  $('fl-speed').value = state.flSpeed; $('fl-speed-v').textContent = `${state.flSpeed} km/h`;
  $('fl-mass').value = state.flMass; $('fl-mass-v').textContent = `${fmt(state.flMass, { decimals: 0 })} kg`;
}
function factsFell() {
  if (state.mode !== 'fell') return;
  const I = fellView.info(); if (!I) return;
  const hp = $('fl-hp'); hp.firstElementChild.style.width = `${Math.round(I.hp / I.max * 100)}%`; hp.classList.toggle('hurt', I.hits > 0 && I.standing);
  $('fl-chop').disabled = !I.standing; $('fl-fell').disabled = !I.standing;
  const rows = [['Tree', `${I.label} · ${m1(I.h)} m`], ['Trunk across', `${m2(I.diameter)} m`], ['Wood hardness', m2(I.hardness)],
    ['Swings to fell', I.standing ? `${fmt(Math.ceil(I.hp), { decimals: 0 })} of ${fmt(Math.ceil(I.max), { decimals: 0 })} left` : 'felled'],
    ['Left there', I.record ? `${I.record.state === 'gone' ? 'nothing' : I.record.state === 'stump_broken' ? 'a broken stump' : 'a stump'}${I.record.lie !== 'none' ? (I.record.lie === 'log' ? ' + a log' : ' + its trunk') : ''}` : '—'],
    ['Leaves in the air', fmt(I.leaves, { decimals: 0 })], ['Fall cost a frame', `${m2(I.fxMs)} ms`]];
  const fl = $('fl-facts'); fl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; fl.append(dt, dd); }
  const kj = v => `${fmt(v / 1000, { decimals: v < 10000 ? 1 : 0 })} kJ`;
  const carRows = [['Needed to snap it', kj(I.needed)], ['Jeep at this speed', kj(0.5 * state.flMass * (state.flSpeed / 3.6) ** 2)]];
  if (I.impact) carRows.push(['Last hit', I.impact.broken ? `snapped · ${fmt(Math.sqrt(2 * I.impact.energyLeft / state.flMass) * 3.6, { decimals: 0 })} km/h after` : 'stopped dead']);
  const fc = $('fl-car'); fc.textContent = '';
  for (const [a, b] of carRows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; fc.append(dt, dd); }
}
$('fl-chop').onclick = () => { fellView.chop(state.flFrom); factsFell(); };
$('fl-fell').onclick = () => { fellView.fellNow(state.flFrom); factsFell(); };
$('fl-plant').onclick = () => rebuild();
$('fl-drive').onclick = () => { if (!fellView.info()?.standing) { rebuild().then(() => fellView.drive({ kmh: state.flSpeed, mass: state.flMass })); return; } fellView.drive({ kmh: state.flSpeed, mass: state.flMass }); };
$('fl-speed').oninput = () => { state.flSpeed = +$('fl-speed').value; $('fl-speed-v').textContent = `${state.flSpeed} km/h`; factsFell(); };
$('fl-mass').oninput = () => { state.flMass = +$('fl-mass').value; $('fl-mass-v').textContent = `${fmt(state.flMass, { decimals: 0 })} kg`; factsFell(); };

// ---------------------------------------------------------------- start
window.__tk = {
  ready: false, state, wind, weather, lightning, species: SPECIES,
  /** the weather now (tests, pictures): setWeather('storm', { rain, wet }) — wet jumps the ground's wetness there */
  setWeather: (w, { rain = null, wet = null } = {}) => { setWeather(w, { rain }); if (wet != null) weather.setWet(wet); }, get rebuilt() { return rebuilt; }, get live() { return live; }, get notes() { return notes; },
  stats: () => ({ ...renderer.info.render, view: view?.stats || (view?.tris != null ? { triangles: view.tris } : null), height: view?.h, crown: view?.t ? view.t.radius * view.k : null }),
  set: (path, v) => { setKnob(SPECIES[state.id], path, v); forget(SPECIES[state.id]); knobsPanel(); return rebuild(); },
  mode: m => { setMode(m); return building || Promise.resolve(); },
  rebuild: () => rebuild(),
  /** open one tree at a detail level (look-shots): same as tapping its chip and the detail button */
  show: (id, lod = state.lod) => { state.id = id; state.kind = kindsOf(id)[0]?.[0] || null; state.lod = lod; panelOne(); return rebuild(); },
  get view() { return view; },
  /** point the camera (tests, close-ups): look([x,y,z], [tx,ty,tz]) */
  /** move the sun (round-4 shadow shots): sunAt([dx, y, dz]) from the view's middle */
  sunAt: off => { sunOff = off.slice(0, 3); frameSun(lastSunR); },
  look: (pos, target) => { camera.position.set(...pos); controls.target.set(...target); controls.update(); },
  /** V2 felling view (tests, pictures): fell.chop(from) · fell.fellNow(from) · fell.drive({ kmh, mass }) · fell.info() */
  fell: { chop: f => fellView.chop(f || state.flFrom), fellNow: f => fellView.fellNow(f || state.flFrom), drive: o => fellView.drive({ kmh: state.flSpeed, mass: state.flMass, ...o }), info: () => fellView.info(), view: () => fellView, set: o => { Object.assign(state, o); panelFell(); return rebuild(); } },
};
panelOne(); panelGallery(); panelForest(); panelMatrix(); panelBiome(); panelFell();
if (state.snow) setSnowOne(state.snow);
setMode(state.mode);
