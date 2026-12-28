// Biome Kit review page. Three views, all through the kit's one door (kit.js) and the Tree Kit's:
//   Biomes          one biome as a 140 m square of rolling land: its ground, trees, rocks, props (and their colliders);
//                   + Water (2026-12-08): a Water Kit river / pond / lake / sea shore / rain puddles in it (?water=, ?wview=shore|over)
//   Rocks & props   every prop kind in three looks, a 1.8 m person for scale, bare / moss / snow on the rocks
//   Rock sets       (K8) every rock family (data/rocks.json) in a row: the generic shapes and its own, in its painted stone
//   Region          a 360 m map of climate cells → pickBiome → planRegion, soft borders, a road and a town square kept clear
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createWind, WIND_PRESETS } from '../../treekit/js/kit.js';
import { makeSurface } from '../../highdef-3d/js/kit/textures.js';
import { biomeList, getBiome, planBiome, buildBiome, buildProps, makeGround, pickBiome, planRegion, propFootprint, tickGrass, LOOKS, rockSets, rockSetOf, rockLook, loadKitTextures, WATER_SCENES, planWaterScene, buildWaterScene, riverStyleOf } from './kit.js';
import { styleFor } from '../../waterkit/js/styles.js';
import { adoptStage, createScaleFigure } from '../../shared/tool-stage.js';
import { createLighting, lightingMenu } from '../../shared/lighting.js';
import { sourceLine } from './names.js';
import { BIOMES as TREE_BIOMES } from '../../treekit/js/species.js';
const TREE_LABELS = Object.fromEntries(Object.entries(TREE_BIOMES.biomes).map(([id, b]) => [id, b.label]));
// K11: the ground cover (painted plants in near / mid / far layers); ?cover=0 = the old blade field (before / after)
const COVER = new URLSearchParams(location.search).get('cover') !== '0';
import { ROCKS } from './data.js';
import { PROPS, BIOMES } from './data.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const PERSON = 1.8;
const n0 = v => fmt(v, { decimals: 0 }), n1 = v => fmt(v, { decimals: 1 });
const pick = (v, list, d) => (list.includes(v) ? v : d);
const LODQ = ['high', 'medium', 'low'];
const phone = () => innerWidth <= 820;

const state = {
  mode: pick(q.get('mode'), ['biome', 'gallery', 'rocks', 'region'], 'biome'),
  set: ROCKS.sets[q.get('set')] ? q.get('set') : null,
  biome: BIOMES.biomes[q.get('biome')] ? q.get('biome') : 'temperate_deciduous',
  group: pick(q.get('group'), Object.keys(PROPS.groups), 'rocks'),
  lod: ['0', '1', '2'].includes(q.get('lod')) ? +q.get('lod') : 1,
  cam: pick(q.get('cam'), ['ground', 'above'], 'ground'),
  rcam: pick(q.get('cam'), ['ground', 'above'], 'above'),
  seed: +(q.get('seed') || 1) || 1, rseed: +(q.get('seed') || 3) || 3,
  cols: 'off', cover: pick(q.get('cover'), ['bare', 'moss', 'snow'], 'bare'), focus: q.get('focus') || null, fantasy: q.get('fantasy') === '0' ? 0 : 1,
  water: WATER_SCENES.some(w => w.id === q.get('water')) ? q.get('water') : null,          // a water scene in the biome (2026-12-08)
  wview: pick(q.get('wview'), ['shore', 'over'], null),                                    // its cameras: on the shore / above the water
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
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495;
const hemi = new THREE.HemisphereLight('#dfeeff', '#4a5a30', 1.3); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 2.6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); scene.add(sun, sun.target);
// the shared lighting (2026-12-27): AgX + look, the bias from the shadow texel (frameSun; k 3 for leaves and grass),
// GTAO and low mist in ☰; sky and fog colours set through lit.unTone so they show as painted
const lit = createLighting({ THREE, renderer, scene, camera });
lit.tone({ exposure: 1.05 });
scene.fog = new THREE.Fog('#b8d4ea', 180, 700);
// the mood of a biome: sky, fog and light (no washed-out veil: fog only far away, lessons rule 75)
const MOOD = {
  clear: { sky: '#9cc4e8', fog: '#b8d4ea', hemi: 1.3, sun: 2.6, sunC: '#fff0d0', near: 200, far: 760, ground: '#4a5a30' },
  haze: { sky: '#a9bcc4', fog: '#b5c3c6', hemi: 1.4, sun: 1.9, sunC: '#fff4dc', near: 120, far: 560, ground: '#3e4c30' },
  cold: { sky: '#b7c9da', fog: '#c8d4de', hemi: 1.5, sun: 2.1, sunC: '#f2f6ff', near: 160, far: 640, ground: '#6d7680' },
  gloom: { sky: '#5d5866', fog: '#6a6470', hemi: 1.05, sun: 1.3, sunC: '#e8d6c8', near: 90, far: 480, ground: '#3a3238' },
  dusk: { sky: '#d9a777', fog: '#d2ab86', hemi: 1.15, sun: 2.2, sunC: '#ffc890', near: 140, far: 600, ground: '#4a3a24' },
  glow: { sky: '#8fb9d8', fog: '#a7c6d8', hemi: 1.35, sun: 2.2, sunC: '#fff2dc', near: 160, far: 620, ground: '#3e5a3a' },
};
function paintMood(m) {
  const s = MOOD[m] || MOOD.clear;
  scene.background = lit.unTone(new THREE.Color(s.sky)); lit.unTone(scene.fog.color.set(s.fog), scene.fog.color); scene.fog.near = s.near; scene.fog.far = s.far;
  hemi.intensity = s.hemi; hemi.groundColor.set(s.ground); sun.intensity = s.sun; sun.color.set(s.sunC);
}
function frameSun(target, r) {
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 + 200 }); sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(target.x + 70, target.y + 120, target.z + 50); sun.target.position.copy(target);
  lit.fitShadow(sun, { k: 3 });
}
const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });

// ---------------------------------------------------------------- the land: rolling ground (each biome's `relief` scales it)
const groundFn = (amp) => (x, z) => amp * (3 * Math.sin(x * 0.035 + 1.3) * Math.cos(z * 0.028 - 0.4) + 1.4 * Math.sin(x * 0.085 + z * 0.06) + 0.45 * Math.sin(x * 0.21 - z * 0.17));

// ---------------------------------------------------------------- a 1.8 m person: a Tabard traveller (T3, shared/tool-stage.js)
// the look made in the Tabard dressing room, else a Trailwarden; baked still (cheap to repeat); a capsule until it is in
const figure = createScaleFigure({ THREE, renderer, camera, scene });
const personReady = Promise.resolve();
function person(x, y, z, rot = 0.4) { const p = figure.make(); p.position.set(x, y, z); p.rotation.y = rot; return p; }

// ---------------------------------------------------------------- labels over the scene
const labelsEl = $('labels');
let labels = [];
function label(text, small, at, fant = false) {
  const el = document.createElement('div'); el.className = 'bk-label' + (fant ? ' fant' : '');
  el.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; el.appendChild(s); }
  labelsEl.appendChild(el); labels.push({ el, at });
}
const _v = new THREE.Vector3();
let labelReach = 90;
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight, boxes = [];
  // nearest first; a label that would sit on one already placed is hidden (nothing covers anything: lessons rule 15)
  const order = labels.map(l => ({ l, d: camera.position.distanceTo(l.at) })).sort((a, b) => a.d - b.d);
  for (const { l, d } of order) {
    _v.copy(l.at).project(camera);
    let vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && d < labelReach;
    const px = (_v.x * 0.5 + 0.5) * w, py = (-_v.y * 0.5 + 0.5) * h, bw = l.w || 120, bh = 22;
    if (vis && boxes.some(b => Math.abs(b[0] - px) < (b[2] + bw) / 2 + 4 && Math.abs(b[1] - py) < bh)) vis = false;
    l.el.style.display = vis ? '' : 'none';
    if (vis) { l.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, 0)`; if (!l.w) l.w = l.el.offsetWidth; boxes.push([px, py, l.w]); }
  }
}

/** Collider rings (what you bump into), drawn just above the ground. */
function colliderRings(cols, groundAt) {
  const pts = [];
  for (const c of cols) {
    const y = groundAt(c.x, c.z) + 0.12, n = c.r > 2 ? 32 : 16;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      pts.push(c.x + Math.cos(a0) * c.r, y, c.z + Math.sin(a0) * c.r, c.x + Math.cos(a1) * c.r, y, c.z + Math.sin(a1) * c.r);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ff5a4a', depthTest: false, transparent: true, opacity: 0.9 }));
  m.renderOrder = 10; m.name = 'colliders';
  return m;
}

// ---------------------------------------------------------------- the three views
let view = null;   // { group, dispose(), stats }
function clearView() {
  if (view) { view.dispose?.(); view.group.removeFromParent(); }
  view = null; labels = []; labelsEl.textContent = '';
}

async function viewBiome() {
  labelReach = 90;
  const B = getBiome(state.biome), amp = B.relief ?? 1;
  let groundAt = groundFn(amp), avoid = null;
  // the water scene (Biome Kit planWaterScene): cut into the land, the planting kept off it and its shore
  const P = state.water ? planWaterScene(state.water, { biome: state.biome, groundAt, seed: state.seed }) : null;
  if (P) { groundAt = P.groundAt; avoid = P.avoid; }
  const plan = planBiome(state.biome, { size: 140, seed: state.seed, groundAt, avoid });
  paintMood(plan.mood);
  wind.setSnow(plan.snow || 0, { now: true });
  const group = await buildBiome(plan, { quality: LODQ[state.lod], wind, groundAt, groundSize: 220, avoid, cover: COVER });
  const extra = new THREE.Group(); group.add(extra);
  const py = groundAt(1, 58);
  let water = null;
  if (P) { water = await buildWaterScene(P, { quality: LODQ[state.lod], wind, seed: state.seed }); group.add(water.group); }
  // two people for scale: by the walk-in view, or (with water) just in front of the shore camera, looking at the water
  const spots = P ? (() => { const [c, t] = P.views.shore, dx = t[0] - c[0], dz = t[2] - c[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; return [[c[0] + ux * 2.5 - uz, c[2] + uz * 2.5 + ux, Math.atan2(ux, uz)], [c[0] + ux * 2.2 + uz * 1.2, c[2] + uz * 2.2 - ux * 1.2, Math.atan2(ux, uz) + 0.4]]; })() : [[-2, 56, Math.PI], [2, 59, Math.PI]];
  for (const [x, z, rot] of spots) { const p = person(x, groundAt(x, z), z, rot); if (p) extra.add(p); }
  if (state.cols === 'on') extra.add(colliderRings(plan.colliders, groundAt));
  scene.add(group);
  view = { group, stats: group.userData.stats, water, dispose: () => { water?.dispose(); group.userData.dispose(); } };
  const wv = P && (state.wview || (state.cam === 'ground' ? 'shore' : null));
  if (wv) { const [c, t] = P.views[wv]; camera.position.set(...c); controls.target.set(...t); }
  else if (state.cam === 'above') { camera.position.set(0, py + 150, 120); controls.target.set(0, 0, 0); }
  else { const lift = Math.max(0, (B.relief ?? 1) - 1) * 9; camera.position.set(-3, py + 6.5 + lift, 82); controls.target.set(0, py + 6 + lift * 0.4, 20); }   // hilly biomes: look over the next rise
  controls.update(); frameSun(controls.target, 110);
  // the side panel
  $('b-name').textContent = B.label + (B.kind === 'fantasy' ? ' · fantasy' : '');
  $('b-about').textContent = B.about;
  facts($('b-facts'), [['Trees', n0(plan.counts.trees)], ['Bushes', n0(plan.counts.shrubs)], ['Fallen trees and stumps', n0(plan.counts.deadwood)],
    ['Rocks', n0(plan.counts.rocks)], ['Other props', n0(plan.counts.props)], ['Things you bump into', n0(plan.counts.colliders)],
    ['Climate', `${climateWord(B.climate)}`], ['Came from', sourceLine(B.sources, TREE_LABELS)], ...(P ? [['Water', `${P.label}: ${P.styleLabel}`], ['On its shore', n0(water.plan.items.length + water.plan.shrubs.length) + ' plants, stones and things']] : [])]);
  waterNote(P);
  $('b-seed-v').textContent = `Planting ${n0(state.seed)}`;
}
function climateWord(c) {
  const t = (c.temperature[0] + c.temperature[1]) / 2, m = (c.moisture[0] + c.moisture[1]) / 2;
  return `${t < 0.2 ? 'frozen' : t < 0.4 ? 'cold' : t < 0.65 ? 'mild' : 'hot'}, ${m < 0.25 ? 'dry' : m < 0.6 ? 'moderate rain' : 'wet'}`;
}

// ---------------------------------------------------------------- the gallery (round 2: a real grid, one label at a time)
// Kinds are sorted into size bands — small in front, big at the back — and each band is a grid of equal cells sized for
// its biggest kind, so a rock needle never crowds a pebble. One label shows: the kind under the pointer (or tapped), or
// the one picked in the list; the list on the side names them all and frames the camera on the one you pick.
let gal = null;   // { cells: Map(kind → { x, z, w, d, h, info }), meshes, bounds }
const BANDS = [{ max: 1.1, cols: [5, 3] }, { max: 3.2, cols: [4, 2] }, { max: 99, cols: [3, 2] }];
async function viewGallery() {
  paintMood('clear'); wind.setSnow(0, { now: true });
  const kinds = Object.entries(PROPS.kinds).filter(([, p]) => p.group === state.group);
  const cover = { bare: { snow: 0, moss: 0 }, moss: { snow: 0, moss: 1 }, snow: { snow: 0.8, moss: 0 } }[state.cover];
  const info = kinds.map(([kind, P]) => {
    const size = P.sizeIs === 'scale' ? 1 : (P.size[0] + P.size[1]) / 2;
    let reach = 0.3, h = 0.3;
    for (let look = 0; look < LOOKS; look++) { const F = propFootprint(kind, look, size); reach = Math.max(reach, F.reach); h = Math.max(h, F.height); }
    return { kind, P, size, reach, h };
  }).sort((a, b) => a.reach - b.reach);
  const items = [], rings = [], cells = new Map();
  let z = 0, maxX = 0;
  for (const band of BANDS) {
    const mine = info.filter(k => k.reach <= band.max && !k.placed);
    if (!mine.length) continue;
    const cols = band.cols[phone() ? 1 : 0], step = Math.max(1.6, Math.max(...mine.map(k => k.reach)) * 2.3), cellW = step * 3 + step * 0.6;
    const rowD = Math.max(step * 1.6, Math.max(...mine.map(k => k.h)) * 0.5 + step);
    mine.forEach((k, i) => {
      k.placed = true;
      const col = i % cols, row = Math.floor(i / cols), x0 = col * cellW, zz = -(z + row * rowD);   // small kinds nearest the camera, big ones behind
      for (let look = 0; look < LOOKS; look++) {
        const x = x0 + step * (look + 0.5), rot = 0.6 + look * 1.3, F = propFootprint(k.kind, look, k.size);
        items.push({ kind: k.kind, x, y: 0, z: zz, rot, size: k.size, scale: F.scale, look, normal: [0, 1, 0], tone: k.P.tone, b: '_gallery' });
        if (k.P.solid) for (const [lx, lz, lr] of F.cols) { const c = Math.cos(rot), s = Math.sin(rot); rings.push({ x: x + lx * c + lz * s, z: zz - lx * s + lz * c, r: lr }); }
      }
      cells.set(k.kind, { x: x0 + step * 1.5, z: zz, w: step * 3, d: step, h: k.h, info: k });
      maxX = Math.max(maxX, x0 + cellW);
    });
    z += Math.ceil(mine.length / cols) * rowD + step * 0.4;
  }
  const cx = maxX / 2, cz = -z / 2;
  for (const it of items) { it.x -= cx; it.z -= cz; }
  for (const r of rings) { r.x -= cx; r.z -= cz; }
  for (const c of cells.values()) { c.x -= cx; c.z -= cz; }
  const props = buildProps(items, { quality: LODQ[state.lod], wind, biomeOf: () => ({ ground: cover }) });
  const group = new THREE.Group(); group.add(props.group);
  const size = Math.max(maxX, z) + 40;
  const ground = makeGround({ size, center: [0, 0], biome: state.cover === 'snow' ? 'tundra' : 'meadow', res: 2 }); group.add(ground);
  const first = [...cells.values()][0];
  const p0 = person(first.x - first.w / 2 - 1.2, 0, first.z, 0.3); if (p0) group.add(p0);
  if (state.cols === 'on') group.add(colliderRings(rings, () => 0));
  scene.add(group);
  gal = { cells, meshes: props.group.children, bounds: { w: maxX, d: z } };
  view = { group, stats: { props: items.length, triangles: props.stats.triangles, meshes: props.stats.meshes + 1 }, dispose: () => { props.dispose(); ground.geometry.dispose(); gal = null; } };
  labelReach = 1e9;
  if (state.focus && cells.has(state.focus)) frameKind(state.focus); else frameAll();
  $('g-about').textContent = { rocks: 'Every rock in three looks, each built from its seed: boulders, slabs, needles, columns, ice, glowing lava and crystal. Sunk into the ground, never set on top of it.', plants: 'Mushrooms small and giant, glowing caps and plants, flowers, grass, reeds, cacti and thorns. Trees, bushes and ferns are the Tree Kit\'s.', remains: 'Ruins and remains: fallen columns, broken walls and archways, gravestones, great skulls and ribcages, bones and shells.', ground: 'Flat patches laid on the ground: lichen, cones, mushroom rings, roots, puddles, snow drifts, ripples, ash.' }[state.group];
  facts($('g-facts'), [['Kinds', n0(kinds.length)], ['Models shown', n0(items.length)], ['Triangles', n0(props.stats.triangles)]]);
  const ul = $('g-kinds'); ul.textContent = '';
  for (const k of info) {
    const li = document.createElement('li'), btn = document.createElement('button'), a = document.createElement('span'), b = document.createElement('span');
    btn.type = 'button'; btn.className = 'bk-kind'; btn.dataset.kind = k.kind; btn.setAttribute('aria-pressed', String(state.focus === k.kind));
    a.textContent = k.P.label; b.textContent = `${n1(k.P.size[0])}–${n1(k.P.size[1])}${k.P.sizeIs === 'scale' ? '×' : ' m'}${k.P.solid ? ' · solid' : ''}`;
    if (k.P.fantasy) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = ' fantasy'; a.appendChild(t); }
    btn.append(a, b);
    btn.onclick = () => {
      state.focus = state.focus === k.kind ? null : k.kind;
      for (const x of ul.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.kind === state.focus));
      if (state.focus) frameKind(state.focus); else frameAll();
    };
    li.appendChild(btn); ul.appendChild(li);
  }
}
// ---------------------------------------------------------------- rock sets (K8): one row per family, generic shapes first
const SHAPES = ['pebbles', 'stone', 'boulder', 'mossy', 'slab', 'outcrop', 'cluster', 'split'];
const SHAPE_SIZE = { pebble: 0.22, stone: 0.6, boulder: 2, mossy_boulder: 2, sandstone_rock: 2.2, tide_rock: 2, slab: 2, cliff_chunk: 5, rock_cluster: 2.6, cracked_boulder: 2.2, scree_patch: 3, basalt_columns: 4.5, lava_rock: 1.6 };
let rk = null;
async function viewRocks() {
  await loadKitTextures();
  const items = [], rows = [];
  let z = 0, maxX = 0;
  for (const s of rockSets()) {
    const set = { ...ROCKS.sets[s.id], id: s.id, moss: ROCKS.sets[s.id].moss ?? 0, snow: ROCKS.sets[s.id].snow ?? 0 };
    const kinds = [...SHAPES.map(sh => set.shapes[sh]), ...set.features];
    let x = 0, deep = 3;
    kinds.forEach((kind, i) => {
      const P = PROPS.kinds[kind]; if (!P) return;
      const size = SHAPE_SIZE[kind] ?? (P.sizeIs === 'scale' ? 1 : (P.size[0] + P.size[1]) / 2), F = propFootprint(kind, 0, size);
      const gap = Math.max(1.2, F.reach);
      x += gap;
      const L = rockLook(kind, set, (i * 0.37) % 1, kind === 'mossy_boulder' || i === 3 ? { moss: Math.max(0.95, set.moss) } : {});
      // pebbles are a scatter: a small bed of them
      const n = kind === 'pebble' ? 7 : 1;
      for (let k = 0; k < n; k++) items.push({ kind, x: x + (k ? Math.cos(k * 2.4) * 0.5 : 0), y: 0, z: -z + (k ? Math.sin(k * 2.4) * 0.5 : 0), rot: 0.7 + i * 1.3 + k, size: kind === 'pebble' ? size * (0.7 + 0.15 * (k % 3)) : size, scale: kind === 'pebble' ? F.scale * (0.7 + 0.15 * (k % 3)) : F.scale, look: (i + k) % LOOKS, normal: [0, 1, 0], ...L, b: null });
      x += gap; deep = Math.max(deep, F.reach * 2 + 1.5);
    });
    rows.push({ id: s.id, label: s.label, about: s.about, z: -z, w: x, d: deep });
    maxX = Math.max(maxX, x); z += deep + 1.5;
  }
  const cx = maxX / 2, cz = -z / 2;
  for (const it of items) { it.x -= cx; it.z -= cz; }
  for (const r of rows) { r.x = 0; r.z -= cz; }
  const props = buildProps(items, { quality: LODQ[state.lod], wind });
  const group = new THREE.Group(); group.add(props.group);
  const ground = makeGround({ size: Math.max(maxX, z) + 40, center: [0, 0], biome: 'meadow', res: 2 }); group.add(ground);
  const p0 = person(-cx - 1.5, 0, rows[0].z, 0.3); if (p0) group.add(p0);
  scene.add(group);
  rk = { rows, bounds: { w: maxX, d: z } };
  view = { group, stats: { props: items.length, triangles: props.stats.triangles, meshes: props.stats.meshes + 1, sets: rows.length }, dispose: () => { props.dispose(); ground.geometry.dispose(); rk = null; } };
  facts($('k-facts'), [['Families', n0(rows.length)], ['Painted stones', n0(Object.keys(ROCKS.stones).length)], ['Rocks shown', n0(items.length)], ['Triangles', n0(props.stats.triangles)]]);
  paintMood(MOOD.clear);
  frameSet();
}
/** Frame every family, or the one picked (its row, close, with its name). */
function frameSet() {
  if (!rk) return;
  labels = []; labelsEl.textContent = '';
  const r = state.set && rk.rows.find(x => x.id === state.set);
  const aspect = Math.max(0.45, camera.aspect), fov = THREE.MathUtils.degToRad(camera.fov);
  if (!r) {
    // from above and in front, steep enough that every row shows (the nearest families at the bottom)
    const { w, d } = rk.bounds, need = (w / 2 + 2) / (Math.tan(fov / 2) * aspect), dist = Math.max(need * 0.95, d * 0.85);
    camera.position.set(0, dist * 0.78, d * 0.22 + dist * 0.42); controls.target.set(0, 0, -d * 0.04);
  } else {
    const need = (r.w / 2 + 1) / (Math.tan(fov / 2) * aspect), dist = Math.max(need, 8);
    camera.position.set(0, dist * 0.42, r.z + dist * 0.9); controls.target.set(0, 0.8, r.z);
    label(r.label, ROCKS.stones[ROCKS.sets[r.id].stone].label, new THREE.Vector3(0, 0, r.z + r.d * 0.5 + 0.5));   // short: it must fit a phone
  }
  controls.update(); frameSun(controls.target, Math.max(rk.bounds.w, rk.bounds.d) * 0.7 + 10);
}

/** Frame the whole group: every cell in view, looking down the rows from the small ones at the front. */
function frameAll() {
  const { w, d } = gal.bounds, aspect = Math.max(0.45, camera.aspect), fov = THREE.MathUtils.degToRad(camera.fov);
  const halfW = w / 2 + 1, need = halfW / (Math.tan(fov / 2) * aspect), dist = Math.max(need * 1.3, d * 0.8) + 2;
  camera.position.set(0, dist * 0.7, d * 0.5 + dist * 0.55); controls.target.set(0, 0, -d * 0.08);
  controls.update(); frameSun(controls.target, Math.max(w, d) * 0.7 + 10); showKindLabel(state.focus);
}
/** Frame one kind's three looks, close enough to read them. */
function frameKind(kind) {
  const c = gal.cells.get(kind); if (!c) return frameAll();
  const aspect = Math.max(0.45, camera.aspect), r = Math.max((c.w * 0.62) / aspect, c.h * 1.4, 3);
  camera.position.set(c.x + r * 0.2, Math.max(1.6, c.h * 0.55) + r * 0.35, c.z + r * 1.05); controls.target.set(c.x, c.h * 0.35, c.z);
  controls.update(); frameSun(controls.target, Math.max(gal.bounds.w, gal.bounds.d) * 0.7 + 10); showKindLabel(kind);
}
/** The one label: over the kind picked or under the pointer. */
function showKindLabel(kind) {
  labels = []; labelsEl.textContent = '';
  const c = kind && gal?.cells.get(kind); if (!c) return;
  const P = c.info.P;
  label(P.label, `${n1(c.info.size)} m${P.sizeIs === 'scale' ? ' (as built)' : ''}${P.solid ? ' · solid' : ''}`, new THREE.Vector3(c.x, 0, c.z + c.d * 0.55 + 0.4), !!P.fantasy);
}
// hover (mouse) or tap (touch) on a model shows its label; the picked one stays when the pointer leaves
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let hoverKind = null, downAt = null;
function kindAt(ev) {
  if (!gal) return null;
  const b = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - b.left) / b.width) * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(gal.meshes, false)[0];
  return hit ? hit.object.name.split('|')[0] : null;
}
renderer.domElement.addEventListener('pointermove', ev => {
  if (state.mode !== 'gallery' || ev.pointerType !== 'mouse' || ev.buttons) return;
  const k = kindAt(ev); if (k === hoverKind) return;
  hoverKind = k; showKindLabel(k || state.focus);
});
renderer.domElement.addEventListener('pointerdown', ev => { downAt = [ev.clientX, ev.clientY]; });
renderer.domElement.addEventListener('pointerup', ev => {
  if (state.mode !== 'gallery' || !downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 6) return;
  const k = kindAt(ev); if (!k) return;
  state.focus = k; for (const x of $('g-kinds').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.kind === k));
  showKindLabel(k);
});

// ---------------------------------------------------------------- the region: climate cells → biomes → one plan
const REGION = 360;
function regionMap(seed, fantasy) {
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 233280 + 49297) % 2147483647) / 2147483647);
  const groundAt = (x, z) => 9 * Math.sin(x * 0.012 + seed) * Math.cos(z * 0.01 - seed * 0.7) + 3 * Math.sin(x * 0.04 + z * 0.03) + 1.2 * Math.sin(x * 0.11 - z * 0.09);
  const cells = [];
  for (let i = 0; i < 11; i++) {
    const x = (r() - 0.5) * REGION, z = (r() - 0.5) * REGION, h = groundAt(x, z);
    const spot = { temperature: 0.12 + r() * 0.8, moisture: r(), elevation: Math.max(0, Math.min(1, 0.15 + h / 30 + r() * 0.35)), fantasy, magic: r(), aura: r() * 2 - 1, coast: z > REGION * 0.32 && r() < 0.6, volcanic: r() < 0.08 };
    cells.push({ x, z, spot, id: pickBiome(spot) });
  }
  const biomeAt = (x, z) => { let best = null, d = Infinity; for (const c of cells) { const dd = (c.x - x) ** 2 + (c.z - z) ** 2; if (dd < d) { d = dd; best = c; } } return best.id; };
  // a road across the map and a town square on it (the world generator will pass its own)
  const roadZ = x => 30 * Math.sin(x * 0.016 + seed) + 10 * Math.sin(x * 0.041);
  const town = { x: 70, z: roadZ(70), r: 26 };
  const avoid = (x, z) => Math.abs(z - roadZ(x)) < 5.5 || Math.hypot(x - town.x, z - town.z) < town.r;
  return { cells, biomeAt, groundAt, roadZ, town, avoid };
}
function roadMesh(M) {
  const pts = [], uv = [], idx = [], half = 3.2, H = REGION / 2 + 20;
  let i = 0;
  for (let x = -H; x <= H; x += 2, i++) {
    const z = M.roadZ(x), dz = (M.roadZ(x + 1) - M.roadZ(x - 1)) / 2, n = Math.hypot(1, dz), sx = -dz / n, sz = 1 / n;
    for (const s of [-1, 1]) { const px = x + sx * half * s, pz = z + sz * half * s; pts.push(px, M.groundAt(px, pz) + 0.07, pz); uv.push((s + 1) / 2 * 1.5, x / 4); }
    if (i) idx.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, (i - 1) * 2 + 1, i * 2 + 1, i * 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const tex = makeSurface('dirt', { size: 256, seed: 3 }).map; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const road = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: '#ead6b0', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
  road.receiveShadow = true; road.name = 'road';
  const cob = makeSurface('cobble', { size: 256, seed: 2 }).map; cob.wrapS = cob.wrapT = THREE.RepeatWrapping; cob.repeat.set(10, 10);
  const sq = new THREE.RingGeometry(0.01, M.town.r - 2, 48, 12).rotateX(-Math.PI / 2);
  const p = sq.getAttribute('position'); for (let k = 0; k < p.count; k++) { const x = p.getX(k) + M.town.x, z = p.getZ(k) + M.town.z; p.setXYZ(k, x, M.groundAt(x, z) + 0.09, z); } sq.computeVertexNormals();
  const square = new THREE.Mesh(sq, new THREE.MeshStandardMaterial({ map: cob, color: '#b9b2a6', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 }));
  square.receiveShadow = true; square.name = 'town square';
  return [road, square];
}
function drawMinimap(M) {
  const c = $('minimap'), x = c.getContext('2d'), N = c.width, img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = (i / N - 0.5) * REGION, wz = (j / N - 0.5) * REGION, id = M.biomeAt(wx, wz), hex = BIOMES.biomes[id].ground.color;
    const v = parseInt(hex.slice(1), 16), k = (j * N + i) * 4, sh = 0.85 + M.groundAt(wx, wz) / 60;
    img.data[k] = ((v >> 16) & 255) * sh; img.data[k + 1] = ((v >> 8) & 255) * sh; img.data[k + 2] = (v & 255) * sh; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  x.strokeStyle = '#f3e2bf'; x.lineWidth = 3; x.beginPath();
  for (let i = 0; i <= N; i++) { const wx = (i / N - 0.5) * REGION, wz = M.roadZ(wx); const py = (wz / REGION + 0.5) * N; i ? x.lineTo(i, py) : x.moveTo(i, py); }
  x.stroke();
  x.fillStyle = '#d8d0c2'; x.beginPath(); x.arc((M.town.x / REGION + 0.5) * N, (M.town.z / REGION + 0.5) * N, M.town.r / REGION * N, 0, Math.PI * 2); x.fill();
}
async function viewRegion() {
  const M = regionMap(state.rseed, state.fantasy);
  const plan = planRegion({ biomeAt: M.biomeAt, bounds: [-REGION / 2, -REGION / 2, REGION / 2, REGION / 2], seed: state.rseed, groundAt: M.groundAt, avoid: M.avoid, density: 0.8, blend: 12 });
  paintMood('clear'); scene.fog.near = 520; scene.fog.far = 1500;   // a map seen from above: no haze over it (lessons rule 75)
  wind.setSnow(Math.max(0, ...plan.biomes.map(b => (BIOMES.biomes[b.id].ground.snow || 0) * (b.share > 0.25 ? 1 : 0.4))), { now: true });
  const group = await buildBiome(plan, { quality: LODQ[state.lod], wind, groundAt: M.groundAt, biomeAt: M.biomeAt, avoid: M.avoid, groundSize: REGION + 60, res: [2, 2.6, 3.4][state.lod], cover: COVER });
  for (const m of roadMesh(M)) group.add(m);
  const tx = M.town.x, tz = M.town.z;
  for (const [dx, dz] of [[0, 0], [2.2, 1.2]]) { const p = person(tx + dx, M.groundAt(tx + dx, tz + dz), tz + dz, 2.4); if (p) group.add(p); }
  scene.add(group);
  view = { group, stats: group.userData.stats, dispose: () => group.userData.dispose() };
  if (state.rcam === 'above') { camera.position.set(0, 250, 300); controls.target.set(0, 0, 0); }
  else { const x = tx - 40, z = M.roadZ(x); camera.position.set(x, M.groundAt(x, z) + 4, z); controls.target.set(tx, M.groundAt(tx, tz) + 3, tz); }
  controls.update(); frameSun(new THREE.Vector3(0, 0, 0), REGION * 0.62);
  $('minimap').hidden = false; drawMinimap(M);
  const ul = $('r-legend'); ul.textContent = '';
  for (const b of plan.biomes) {
    const li = document.createElement('li'), i = document.createElement('i'), a = document.createElement('span'), s = document.createElement('span');
    i.style.background = BIOMES.biomes[b.id].ground.color; a.textContent = b.label + (BIOMES.biomes[b.id].kind === 'fantasy' ? ' (fantasy)' : ''); s.textContent = `${n0(b.share * 100)}%`;
    li.append(i, a, s); ul.appendChild(li);
  }
  facts($('r-facts'), [['Biomes', n0(plan.biomes.length)], ['Trees', n0(plan.counts.trees)], ['Rocks', n0(plan.counts.rocks)], ['Other props', n0(plan.counts.props)], ['On the road or square', n0(onRoad(plan, M))]]);
  $('r-seed-v').textContent = `Map ${n0(state.rseed)}`;
}
/** How many planted things stand on the road or the town square (should be 0: avoid() keeps them off). */
function onRoad(plan, M) { let n = 0; for (const k of ['trees', 'rocks', 'props', 'deadwood']) for (const it of plan[k]) if (M.avoid(it.x, it.z)) n++; return n; }

function facts(dl, rows) {
  dl.textContent = '';
  // (T5: a long line of words — "Came from" — reads as text, not as a number column)
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; if (String(b).length > 28) dd.className = 'bk-words'; dl.append(dt, dd); }
}

// ---------------------------------------------------------------- building, one at a time
let building = null, again = false;
async function rebuild() {
  if (building) { again = true; return building; }
  building = (async () => {
    do {
      again = false;
      $('loading').style.display = ''; $('loading').classList.remove('gone');
      await personReady;
      clearView();
      $('minimap').hidden = true;
      try {
        if (state.mode === 'biome') await viewBiome(); else if (state.mode === 'gallery') await viewGallery(); else if (state.mode === 'rocks') await viewRocks(); else await viewRegion();
      } catch (e) { console.error(e); $('loading').textContent = 'Something went wrong building this view.'; }
      toolStage.homeHere();   // Reset view returns to the view's own camera
    } while (again);
    building = null;
    $('loading').classList.add('gone'); setTimeout(() => { if (!building) $('loading').style.display = 'none'; }, 450);
    window.__bk.ready = true;
  })();
  return building;
}

// ---------------------------------------------------------------- the side panel
function chip(parent, text, sel, on, colour, fant) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bk-chip' + (fant ? ' fant' : ''); b.setAttribute('role', 'radio');
  if (colour) { const i = document.createElement('i'); i.style.background = colour; b.appendChild(i); }
  b.append(text); b.setAttribute('aria-checked', String(!!sel)); b.onclick = on; parent.appendChild(b); return b;
}
function seg(el, value, on) { for (const b of el.querySelectorAll('button')) { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.dataset.v === String(value))); b.onclick = () => on(b.dataset.v); } }
const ORIGIN = { tree: 'From the Tree Kit', gen: 'From our other generators', fantasy: 'Fantasy' };
const originOf = b => (b.kind === 'fantasy' ? 'fantasy' : typeof b.trees === 'string' ? 'tree' : 'gen');
function panelBiome() {
  const el = $('b-list'); el.textContent = '';
  for (const o of Object.keys(ORIGIN)) {
    const h = document.createElement('p'); h.className = 'bk-group-h'; h.textContent = ORIGIN[o]; el.appendChild(h);
    const box = document.createElement('div'); box.className = 'bk-chips'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', ORIGIN[o]); el.appendChild(box);
    for (const b of biomeList()) { const B = BIOMES.biomes[b.id]; if (originOf(B) !== o) continue; chip(box, b.label, b.id === state.biome, () => { state.biome = b.id; url(); panelBiome(); rebuild(); }, B.ground.color, b.kind === 'fantasy'); }
  }
  seg($('b-cam'), state.wview ? '' : state.cam, v => { state.cam = v; state.wview = null; url(); panelBiome(); rebuild(); });
  seg($('b-lod'), state.lod, v => { state.lod = +v; panelBiome(); rebuild(); });
  seg($('b-cols'), state.cols, v => { state.cols = v; panelBiome(); rebuild(); });
  // the water card
  const wc = $('b-water'); wc.textContent = '';
  for (const [id, label] of [[null, 'None'], ...WATER_SCENES.map(w => [w.id, w.label])]) {
    const b = chip(wc, label, id === state.water, () => { state.water = id; state.wview = id ? 'shore' : null; url(); panelBiome(); rebuild(); });
    b.dataset.water = id || 'none';
  }
  $('b-wview-row').hidden = !state.water;
  seg($('b-wview'), state.wview || '', v => { state.wview = v; url(); panelBiome(); frameWater(); });
}
/** The water card's words: what the scene is, the style it wears in this biome, a link to the Water Kit page. */
const KIND_OF = { river: 'river', pond: 'pond', lake: 'lake', sea: 'sea', puddles: 'puddle' };
function waterNote(P) {
  const sc = state.water ? WATER_SCENES.find(w => w.id === state.water) : null;
  $('b-water-about').textContent = sc ? sc.about + (sc.id === 'puddles' ? ' (Light rain rings on this page; Biome Styles has real rain.)' : '') : 'No water. Pick a kind to drop the Water Kit\'s water into this biome, in the style its water wears.';
  const k = sc && KIND_OF[sc.id], st = k ? (k === 'river' ? riverStyleOf(state.biome) : styleFor(k, state.biome)) : null;
  $('b-water-style').textContent = st ? `Style here: ${st.label} (the Water Kit's choice for this biome's ${k === 'puddle' ? 'puddles' : k + 's'}).` : '';
  $('b-water-link').href = '../waterkit/' + (st ? `?view=${sc.id === 'puddles' ? 'puddles' : sc.id}&${k}=${st.id}` : '');
  $('b-water-styles').href = '../biome-styles/?biome=' + state.biome + (sc ? `&water=${sc.id}&view=shore` : '');
}
/** Fly to the water scene's chosen camera without rebuilding. */
function frameWater() {
  const P = view?.water?.scene; if (!P || !state.wview) return;
  const [c, t] = P.views[state.wview]; camera.position.set(...c); controls.target.set(...t); controls.update();
}
function panelGallery() {
  const el = $('g-group'); el.textContent = '';
  for (const [g, name] of Object.entries(PROPS.groups)) chip(el, name, g === state.group, () => { state.group = g; state.focus = null; url(); panelGallery(); rebuild(); });
  seg($('g-lod'), state.lod, v => { state.lod = +v; panelGallery(); rebuild(); });
  seg($('g-cover'), state.cover, v => { state.cover = v; panelGallery(); rebuild(); });
  seg($('g-cols'), state.cols, v => { state.cols = v; panelGallery(); rebuild(); });
}
function panelRocks() {
  seg($('k-lod'), state.lod, v => { state.lod = +v; panelRocks(); rebuild(); });
  const ul = $('k-sets'); ul.textContent = '';
  for (const s of rockSets()) {
    const li = document.createElement('li'), btn = document.createElement('button'), a = document.createElement('span'), b = document.createElement('span');
    btn.type = 'button'; btn.className = 'bk-kind'; btn.dataset.set = s.id; btn.setAttribute('aria-pressed', String(state.set === s.id));
    const biomes = biomeList().filter(x => BIOMES.biomes[x.id].rockSet === s.id).map(x => x.label);
    a.textContent = s.label; b.textContent = `${ROCKS.stones[s.stone].label} · ${biomes.length} biome${biomes.length === 1 ? '' : 's'}`;
    btn.append(a, b);
    btn.onclick = () => { state.set = state.set === s.id ? null : s.id; url(); for (const x of ul.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.set === state.set)); frameSet(); };
    li.appendChild(btn); ul.appendChild(li);
  }
}
function panelRegion() {
  seg($('r-fantasy'), state.fantasy, v => { state.fantasy = +v; panelRegion(); rebuild(); });
  seg($('r-lod'), state.lod, v => { state.lod = +v; panelRegion(); rebuild(); });
  seg($('r-cam'), state.rcam, v => { state.rcam = v; panelRegion(); rebuild(); });
}
$('b-seed').onclick = () => { state.seed++; rebuild(); };
$('r-seed').onclick = () => { state.rseed++; rebuild(); };
function url() {
  const u = new URL(location.href); u.searchParams.set('mode', state.mode);
  if (state.mode === 'biome') u.searchParams.set('biome', state.biome); else u.searchParams.delete('biome');
  if (state.mode === 'biome' && state.water) u.searchParams.set('water', state.water); else u.searchParams.delete('water');
  if (state.mode === 'biome' && state.water && state.wview) u.searchParams.set('wview', state.wview); else u.searchParams.delete('wview');
  if (state.mode === 'gallery') u.searchParams.set('group', state.group); else u.searchParams.delete('group');
  if (state.mode === 'rocks' && state.set) u.searchParams.set('set', state.set); else u.searchParams.delete('set');
  history.replaceState(null, '', u);
}
function setMode(m) {
  state.mode = m;
  for (const b of $('modes').querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.mode === m));
  for (const c of document.querySelectorAll('[data-for]')) c.hidden = c.dataset.for !== m;
  url(); $('side').scrollTop = 0;
  if (m === 'biome') panelBiome(); else if (m === 'gallery') panelGallery(); else if (m === 'rocks') panelRocks(); else panelRegion();
  return rebuild();
}
for (const b of $('modes').querySelectorAll('button')) b.onclick = () => setMode(b.dataset.mode);

// ---------------------------------------------------------------- frame loop
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); lit.resize(); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(stage); resize();
const clock = new THREE.Clock();
const hud = $('hud');
let hudT = 0;
// T3: the shared stage — sky dome from the biome's sky + fog, soft environment light, Reset view, stats pill, Quality
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: hud.parentElement, stats: hud });
lightingMenu(lit, { id: 'biomekit', aoDefault: toolStage.quality === 'high' && !matchMedia('(pointer: coarse)').matches, ao: { radius: 1.2, intensity: 0.8, thickness: 1 },
  mist: on => lit.fog(on ? { density: 0.0012, falloff: 1 / 6, base: 0, max: 0.3 } : null) });
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  wind.update(dt); controls.update();
  tickGrass(wind, clock.elapsedTime); view?.group?.userData?.grass?.update(camera.position, camera);   // the grass field grows round the camera
  view?.water?.update(clock.elapsedTime, { rain: state.water === 'puddles' ? 0.35 : 0, wind: 0.3, sky: scene.fog.color });
  renderer.info.reset(); lit.render(); placeLabels();
  if ((hudT -= dt) < 0 && view) {
    hudT = 0.5;
    facts(hud, [['Draw calls', n0(renderer.info.render.calls)], ['Triangles', n0(renderer.info.render.triangles)]]);
  }
});

window.__bk = { ready: false, state, set: async (o) => { Object.assign(state, o); window.__bk.ready = false; if (o.mode) return setMode(o.mode); if (state.mode === 'biome') panelBiome(); else if (state.mode === 'gallery') panelGallery(); else if (state.mode === 'rocks') panelRocks(); else panelRegion(); return rebuild(); }, stats: () => view?.stats, calls: () => renderer.info.render.calls };
window.__bk.three = { renderer, scene, camera, controls };
window.__bk.water = () => view?.water || null;   // the water scene (its .scene = the plan, .water = the Water Kit view)   // K11 frame-time and ring checks (tests/groundcover-proof.mjs)
setMode(state.mode);
