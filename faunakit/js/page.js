// Fauna Kit review page: one three.js stage shared by the views (js/views/*.js). Each view gets a context, builds its
// scene and side panel, and returns { tick(dt, t), hud(), dispose() }. ?view=… picks one; window.__fk for tests.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { fmt } from '../../shared/format.js';
import { makeSurface } from '../../highdef-3d/js/kit/textures.js';
import { update as faunaUpdate } from './draw.js';
import { adoptStage, createScaleFigure } from '../../shared/tool-stage.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const VIEWS = ['birds', 'critters', 'animals', 'farm', 'biome', 'riding', 'matrix', 'camels', 'gaits'];
const SHEET = new Set(['matrix']);
window.__fk = { ready: false, view: null, stats: () => ({}) };

const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 3000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.49;
const hemi = new THREE.HemisphereLight('#e2efff', '#56603a', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d6', 2.6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);
scene.background = new THREE.Color('#9cc4e8'); scene.fog = new THREE.Fog('#b8d4ea', 120, 600);

function frameSun(target, r) {
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 6 + 100 }); sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(target.x + r * 1.2, target.y + r * 2.2, target.z + r * 0.9); sun.target.position.copy(target);
}
/** A painted ground disc (grass / sand / dirt / snow…), radius r. */
function groundDisc(r = 30, surface = 'grass', repeat = 8) {
  const tex = makeSurface(surface, { size: 512, seed: 4 }).map.clone();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, repeat); tex.anisotropy = 8; tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  m.receiveShadow = true; m.userData.disposable = true;
  return m;
}
function setDay(time = 'day') {
  const night = time === 'night', dusk = time === 'dusk';
  scene.background.set(night ? '#1b2538' : dusk ? '#d9a777' : '#9cc4e8');
  scene.fog.color.set(night ? '#1b2538' : dusk ? '#d2ab86' : '#b8d4ea');
  hemi.intensity = night ? 0.45 : dusk ? 1.0 : 1.25; hemi.color.set(night ? '#8ea6d8' : '#e2efff');
  sun.intensity = night ? 0.35 : dusk ? 1.9 : 2.6; sun.color.set(night ? '#a8bce8' : dusk ? '#ffc890' : '#fff0d6');
  renderer.toneMappingExposure = night ? 1.2 : 1.05;
}

// labels over the scene (nearest first; one that would sit on another is hidden — lessons rule 15)
const labelsEl = $('labels');
let labels = [];
function label(text, small, at) {
  const el = document.createElement('div'); el.className = 'fk-label';
  el.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; el.appendChild(s); }
  labelsEl.appendChild(el); const l = { el, at }; labels.push(l); return l;
}
const _v = new THREE.Vector3();
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight, boxes = [];
  const order = labels.map(l => ({ l, d: camera.position.distanceTo(l.at.isVector3 ? l.at : l.at()) })).sort((a, b) => a.d - b.d);
  for (const { l } of order) {
    _v.copy(l.at.isVector3 ? l.at : l.at()).project(camera);
    let vis = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
    const px = (_v.x * 0.5 + 0.5) * w, py = (-_v.y * 0.5 + 0.5) * h, bw = l.w || 110;
    if (vis && boxes.some(b => Math.abs(b[0] - px) < (b[2] + bw) / 2 + 4 && Math.abs(b[1] - py) < 22)) vis = false;
    l.el.style.display = vis ? '' : 'none';
    if (vis) { l.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, 0)`; if (!l.w) l.w = l.el.offsetWidth; boxes.push([px, py, l.w]); }
  }
}

// side-panel helpers shared by the views
const ui = {
  card(title, about) {
    const c = document.createElement('section'); c.className = 'fk-card';
    if (title) { const h = document.createElement('h2'); h.textContent = title; c.appendChild(h); }
    if (about) { const p = document.createElement('p'); p.className = 'fk-about'; p.textContent = about; c.appendChild(p); }
    $('side').appendChild(c); return c;
  },
  seg(parent, labelText, options, value, onPick) {
    const row = document.createElement('div'); row.className = 'fk-row';
    const l = document.createElement('span'); l.className = 'fk-lbl'; l.textContent = labelText; row.appendChild(l);
    const seg = document.createElement('div'); seg.className = 'fk-seg'; seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', labelText);
    const set = v => { for (const b of seg.children) b.setAttribute('aria-checked', String(b.dataset.v === String(v))); };
    for (const [v, text] of options) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = text; b.setAttribute('role', 'radio');
      b.onclick = () => { set(v); onPick(v); }; seg.appendChild(b);
    }
    set(value); row.appendChild(seg); parent.appendChild(row); return { set };
  },
  facts(parent, rows) {
    let dl = parent.querySelector('dl.fk-facts');
    if (!dl) { dl = document.createElement('dl'); dl.className = 'fk-facts'; parent.appendChild(dl); }
    dl.replaceChildren();
    for (const [k, v] of rows) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
    return dl;
  },
  list(parent, items, current, onPick) {
    const ul = document.createElement('ul'); ul.className = 'fk-list';
    for (const it of items) {
      const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'fk-pick';
      b.setAttribute('aria-pressed', String(it.id === current)); b.dataset.id = it.id;
      const a = document.createElement('span'); a.textContent = it.label; if (it.fant) a.className = 'fant';
      const z = document.createElement('span'); z.textContent = it.note || '';
      b.append(a, z); b.onclick = () => { for (const x of ul.querySelectorAll('.fk-pick')) x.setAttribute('aria-pressed', String(x === b)); onPick(it.id); };
      li.appendChild(b); ul.appendChild(li);
    }
    parent.appendChild(ul); return ul;
  },
  n0: v => fmt(v, { decimals: 0 }), n1: v => fmt(v, { decimals: 1 }), n2: v => fmt(v, { decimals: 2 }),
};

// T3: the shared stage (sky dome from the time of day's sky + fog, soft environment light, Reset view, stats pill, Quality)
// and the 1.8 m scale person as a Tabard traveller
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: $('hud').parentElement, stats: $('hud') });
const figure = createScaleFigure({ THREE, renderer, camera, scene });
const ctx = { THREE, scene, camera, controls, renderer, figure, sun, hemi, frameSun, groundDisc, setDay, label, ui, q, $, stage, setHint: t => { $('hint').textContent = t; } };
window.__fk.look = (p, t) => { camera.position.set(...p); controls.target.set(...t); controls.update(); };   // tests and screenshots aim the camera

let view = null, current = null, token = 0;
async function show(name) {
  name = VIEWS.includes(name) ? name : 'birds';
  const my = ++token;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.dataset.view === name));
  if (view) { try { view.dispose?.(); } catch (e) { console.warn(e); } view = null; }
  // clear what the last view left
  for (const o of [...scene.children]) if (o !== hemi && o !== sun && o !== sun.target && !o.userData.toolStage) { scene.remove(o); o.traverse?.(c => { if (c.userData?.disposable) { c.geometry?.dispose(); } }); }
  labels.forEach(l => l.el.remove()); labels = [];
  $('side').replaceChildren(); $('hud').replaceChildren(); $('sheet').replaceChildren();
  const sheet = SHEET.has(name);
  $('sheet').hidden = !sheet; $('main').hidden = sheet;
  $('loading').classList.remove('gone'); window.__fk.ready = false; window.__fk.view = name; current = name;
  setDay('day');
  const u = new URL(location.href); u.searchParams.set('view', name); if (name !== q.get('view')) { for (const k of ['kind', 'mode', 'biome', 'cam', 'size', 'time', 'clip', 'season', 'bt', 'geese']) u.searchParams.delete(k); } history.replaceState(null, '', u);
  try {
    const mod = await import(`./views/${name}.js`);
    if (my !== token) return;
    view = await mod.mount({ ...ctx, sheet: $('sheet') });
    if (my !== token) { view?.dispose?.(); return; }
  } catch (e) { console.error(e); $('loading').textContent = 'This view did not load: ' + e.message; return; }
  resize();
  toolStage.homeHere();   // Reset view returns to the view's own camera
  $('loading').classList.add('gone');
  window.__fk.stats = () => view?.stats?.() || {};
  window.__fk.habitats = () => view?.habitats?.() || [];   // F2: the biome view's placements against their habitats
  setTimeout(() => { if (my === token) window.__fk.ready = true; }, 400);
}
for (const b of $('tabs').children) b.onclick = () => { q.delete('kind'); q.delete('mode'); q.delete('biome'); show(b.dataset.view); };

function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
new ResizeObserver(resize).observe(stage);

const clock = new THREE.Clock();
let t = 0, fpsT = 0, frames = 0; window.__fk.fps = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta()) * (+q.get('slow') || 1); t += dt;   // ?slow=0.25 = slow motion (checking gaits)
  if (current && !SHEET.has(current)) {
    controls.update();
    view?.tick?.(dt, t);
    faunaUpdate(dt, camera);
    renderer.render(scene, camera);
    placeLabels();
    frames++; fpsT += dt; if (fpsT > 0.5) { window.__fk.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; hud(); }
  }
});
function hud() {
  const rows = [['Frame rate', `${window.__fk.fps} / s`], ...(view?.hud?.() || [])];
  const dl = $('hud'); dl.replaceChildren();
  for (const [k, v] of rows) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
}
show(q.get('view') || 'birds');
