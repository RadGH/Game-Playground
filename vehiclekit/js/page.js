// Vehicle Kit review page: one vehicle on a turntable (attachments on the red tractor, trailers behind the pickup — both
// placed by their sockets, so a wrong socket shows), or the whole line-up beside a 1.8 m post; paint and mud swaps, a
// top-down view (how the game sees them), the sockets, wheels turning, and "In the world" (Larkfield's pixel-art pass).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildModel, setLook, animateModel, modelStats, setMarks, markNames, CATALOG, PAINTS, ids } from './kit.js';
import { modelSpec } from './spec.js';
import { Post, applyStyle, pixelStyle } from '../../biome-styles/js/shared-style/index.js';
import { adoptStage, createScaleFigure, footprints } from '../../shared/tool-stage.js';

const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const state = {
  mode: q.get('mode') === 'lineup' ? 'lineup' : 'one',
  v: CATALOG[q.get('v')] ? q.get('v') : 'pickup',
  paint: q.get('paint') || null, trim: q.get('trim') || null,
  mud: Math.max(0, Math.min(1, +(q.get('mud') || 0))),
  top: q.get('top') === '1', sockets: q.get('sockets') === '1', spin: q.get('spin') !== '0', turn: q.get('turn') !== '0',
  pixel: q.get('pixel') === '1', lowered: q.get('lowered') !== '0',
  marks: (q.get('marks') || '').split(',').filter(Boolean),   // H7: module marks shown (?marks=rack,plating or all)
  game: q.get('cam') === 'game',     // Larkfield's camera: looking north, pitched 50° down (the vehicle turned 35° so side + roof show)
};

// ------------------------------------------------------------------ the scene
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // lessons rule 95
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene(), skyScene = new THREE.Scene();
const SKY = new THREE.Color('#a9c3cf');
scene.background = null; skyScene.background = SKY;
scene.fog = new THREE.Fog(SKY, 40, 140);
const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
const controls = new OrbitControls(cam, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.49;
controls.addEventListener('start', () => { state.turn = false; panel(); });
scene.add(new THREE.HemisphereLight('#e6eef2', '#6b5a44', 1.6));
const sun = new THREE.DirectionalLight('#fff1da', 2.2);
sun.position.set(8, 14, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 });
scene.add(sun, sun.target);
// T3: the shared stage — a sky dome from the yard's haze, soft environment light (the paint and chrome pick it up),
// Reset view, a stats pill, Quality and Full screen in ☰
const toolStage = adoptStage({ THREE, renderer, scene, camera: cam, controls, el: stage, env: 0.45, tone: false });   // (no tone mapping, as before: the yard stays deep green)

// a painted yard: grass with a gravel strip (a canvas picture, never a flat colour)
function yardTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#6f8b4f'; x.fillRect(0, 0, 512, 512);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16000; i++) { const g = 90 + rnd() * 70; x.fillStyle = `rgb(${g * 0.72},${g},${g * 0.55})`; x.fillRect(rnd() * 512, rnd() * 512, 1, 2 + rnd() * 2); }
  x.fillStyle = 'rgba(176,160,128,0.96)'; x.fillRect(0, 192, 512, 128);
  for (let i = 0; i < 9000; i++) { const g = 130 + rnd() * 80; x.fillStyle = `rgb(${g},${g * 0.93},${g * 0.78})`; x.fillRect(rnd() * 512, 192 + rnd() * 128, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ map: yardTexture() }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = 'yard'; scene.add(ground);

// the 1.8 m post (red / cream bands every 0.3 m)
function heightPost() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#f1e7cf' : '#c8483a'; x.fillRect(0, i * 64 / 6, 8, 64 / 6 + 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 10), new THREE.MeshLambertMaterial({ map: t }));
  m.position.y = 0.9; m.castShadow = true; m.name = 'height post';
  return m;
}
const post = heightPost(); scene.add(post);
// a 1.8 m Tabard traveller beside the post (a capsule until it is in)
const figure = createScaleFigure({ THREE, renderer, camera: cam, scene });
const traveller = figure.make(); traveller.name = 'traveller'; scene.add(traveller);
// beside the post, on the side away from the vehicles (one vehicle: right of the post; line-up: left of it)
function placeTraveller() { const away = state.mode === 'lineup' ? -1 : 1; traveller.position.set(post.position.x + away * 0.6, 0, post.position.z + 0.1); traveller.rotation.y = 0.5; }

const shown = new THREE.Group(); shown.name = 'shown'; scene.add(shown);
const markers = new THREE.Group(); markers.name = 'sockets'; scene.add(markers);
let models = [];            // { model, spec }

// ------------------------------------------------------------------ building what is shown
const kindOf = id => CATALOG[id]?.kind || 'vehicle';
function place(id, at = [0, 0, 0], look = {}) {
  const model = buildModel(id, look);
  model.position.set(...at);
  shown.add(model);
  models.push({ model, spec: modelSpec(id) });
  return model;
}
// T6: a patch of water under a boat or of snow under the sled; part of what the turntable turns
const WATER = new THREE.MeshStandardMaterial({ color: 0x3d7f95, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.82 });
const SNOW = new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.95 });
function surface(kind, at, spec) {
  const L = spec.bounds.max[2] - spec.bounds.min[2], W = spec.bounds.max[0] - spec.bounds.min[0];
  const r = Math.max(L, W) * 0.62 + 0.6;
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), kind === 'boat' ? WATER : SNOW);
  m.rotation.x = -Math.PI / 2; m.position.set(at.x, kind === 'boat' ? 0.008 : 0.004, at.z);   // just over the keel: at the real waterline it would cover the inside of an open boat m.receiveShadow = true; m.name = kind + ' surface';
  shown.add(m);
}
function rebuild() {
  shown.clear(); markers.clear(); models = [];
  shown.rotation.y = state.game ? -0.6 : 0;
  const id = state.v, kind = kindOf(id);
  const look = { paint: state.paint || CATALOG[id].paint, trim: state.trim || CATALOG[id].trim, mud: state.mud };
  if (state.mode === 'lineup') {
    // row 1: vehicles by length; row 2: trailers; row 3: attachments
    const chunk = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
    const rows = [...chunk(ids('vehicle').sort((x, y) => modelSpec(x).dims.length - modelSpec(y).dims.length), 4), [...ids('trailer'), 'tiller', 'wide_tiller'], ...chunk(ids('implement').filter(i => !/tiller/.test(i)), 3), [...ids('boat'), ...ids('sled')]];
    let z = 0;
    for (const row of rows) {
      const specs = row.map(i => modelSpec(i));
      let x = 0; const depth = Math.max(...specs.map(s => s.bounds.max[2] - s.bounds.min[2]));
      for (const s of specs) {
        // turned side-on (front to +x): the model's length runs along x from x to x + length
        const m = place(s.id, [x - s.bounds.min[2], s.implement ? -s.bounds.min[1] : 0, z], { paint: CATALOG[s.id].paint, trim: CATALOG[s.id].trim, mud: state.mud });
        m.rotation.y = Math.PI / 2;
        x += (s.bounds.max[2] - s.bounds.min[2]) + 0.9;
      }
      for (const { model } of models.slice(-specs.length)) model.position.x -= x / 2;
      // T6: boats float on a strip of water, the sled stands on snow
      if (specs.every(s => ['boat', 'sled'].includes(kindOf(s.id)))) for (const { model, spec } of models.slice(-specs.length)) surface(kindOf(spec.id), model.position, spec);
      z -= depth > 4 ? 4.6 : 3.6;
    }
    shown.position.z = -z / 2 - 1.8;
    // the post and the traveller left of the whole line-up (rows are centred, so a long row starts further left)
    const box = new THREE.Box3().setFromObject(shown);
    post.position.set(box.min.x - 1.0, 0.9, (box.min.z + box.max.z) / 2);
  } else {
    shown.position.set(0, 0, 0);
    if (kind === 'implement') {
      const tractor = place('tractor_red', [0, 0, 0], { mud: state.mud });
      const spec = modelSpec(id), T = modelSpec('tractor_red').sockets;
      const at = spec.sockets.front ? T.front : T.mount;
      const imp = place(id, at, look);
      if (spec.sockets.front) { /* built facing forward already */ }
      animateModel(imp, { lowered: state.lowered ? 1 : 0 });
      void tractor;
    } else if (kind === 'trailer') {
      const tow = place('pickup', [0, 0, 0], { mud: state.mud });
      const spec = modelSpec(id), H = modelSpec('pickup').sockets.hitch;
      place(id, [H[0], 0, H[2] - spec.sockets.tongue[2]], look);
      void tow;
    } else { const m = place(id, [0, 0, 0], look); setMarks(m, state.marks.includes('all') ? markNames(id) : state.marks); if (kind === 'boat' || kind === 'sled') surface(kind, m.position, modelSpec(id)); }
    const all = new THREE.Box3().setFromObject(shown);
    shown.position.z = -(all.min.z + all.max.z) / 2;
    // the post and the traveller clear of everything the turntable sweeps: the reach round the turning point + a margin
    const reach = footprints(THREE, shown, [[0, shown.position.z]], { minY: -1, maxY: 50 })[0];
    post.position.set(reach + 0.45, 0.9, shown.position.z);
  }
  if (state.sockets) drawSockets();
  if (state.pixel) applyStyle(scene, pixelStyle.patch(PIX)); else applyStyle(scene, null);
  placeTraveller();
  frameCamera();
  toolStage.homeHere();   // Reset view returns to this view's camera
  panel();
}

// socket markers (a debug overlay, plain colours on purpose)
const MK = { drive: '#3b82f6', sit: '#22d3ee', pedal: '#22c55e', stand: '#a3e635', hitch: '#f97316', tongue: '#fb923c', mount: '#eab308', pet: '#ec4899', slot: '#facc15', row: '#3b82f6', paddle: '#3b82f6', lamp: '#ffffff', hand: '#93c5fd' };
function drawSockets() {
  const ball = (p, col, r = 0.07) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.9 })); m.position.copy(p); m.renderOrder = 10; markers.add(m); };
  shown.updateMatrixWorld(true);
  for (const { model, spec } of models) {
    const S = spec.sockets, w = p => model.localToWorld(new THREE.Vector3(...p));
    for (const s of S.seats || []) { ball(w(s.at), MK[s.pose] || MK.sit, 0.09); for (const h of s.hands || []) ball(w(h), MK.hand, 0.04); }
    if (S.hitch) ball(w(S.hitch), MK.hitch); if (S.mount && state.mode === 'lineup') ball(w(S.mount), MK.mount); if (S.tongue && !S.bar) ball(w(S.tongue), MK.tongue);
    if (S.pet) ball(w(S.pet.at), MK.pet, 0.08);
    for (const p of S.bed?.slots || []) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.42), new THREE.MeshBasicMaterial({ color: MK.slot, wireframe: true })); b.position.copy(w([p[0], p[1] + 0.17, p[2]])); b.quaternion.copy(model.getWorldQuaternion(new THREE.Quaternion())); markers.add(b); }
  }
}

function frameCamera() {
  const box = new THREE.Box3().setFromObject(shown).union(new THREE.Box3().setFromObject(post));
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), th = tv * cam.aspect;
  // top-down: the footprint fills the view with a margin; from the side: the bounding sphere does
  const fit = state.top ? Math.max((size.z / 2 + 0.5) / tv, (size.x / 2 + 0.5) / th) + size.y
    : (size.length() / 2 + 0.3) / Math.sin(Math.atan(Math.min(tv, th))) * 0.85;
  controls.target.copy(c).setY(state.top ? 0 : Math.min(1, size.y * 0.35));
  if (state.game) { const d = fit * 1.1, p = THREE.MathUtils.degToRad(50); controls.target.copy(c).setY(0); cam.position.set(c.x, d * Math.sin(p), c.z + d * Math.cos(p)); }
  else if (state.top) cam.position.set(c.x, fit * 1.05, c.z + 0.01);
  else cam.position.set(c.x + fit * 0.6, fit * 0.5, c.z + fit * 0.62);
  cam.near = 0.1; cam.far = fit * 6; cam.updateProjectionMatrix();
  controls.update();
  const sh = Math.max(16, size.length() * 0.7); Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, far: 80 }); sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.copy(c); sun.position.set(c.x + 8, 16, c.z + 6);
}

// ------------------------------------------------------------------ "In the world": Larkfield's pixel-art pass
const P = new Post(renderer);
const PIX = { pix: 3, pal: 'vale32', dither: 0.6, outline: 1, camera: 'persp' };
const ctx = { renderer, W: { scene, skyScene, litRef: () => 1 }, P, pcam: cam, cam, knobs: PIX, cost: { calls: 0, triangles: 0 }, scale: 1, dpr: Math.min(2, devicePixelRatio), useOrtho() {} };

// ------------------------------------------------------------------ the panel
const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString();
function chipRow(el, kind) {
  el.textContent = '';
  for (const id of [].concat(kind).flatMap(k => ids(k))) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = CATALOG[id].name; b.dataset.v = id;
    b.addEventListener('click', () => { state.v = id; state.paint = state.trim = null; state.mode = 'one'; state.marks = state.marks.filter(k => markNames(id).includes(k) || k === 'all'); rebuild(); url(); });
    el.appendChild(b);
  }
}
function swatches(el, list, cur, on) {
  el.textContent = '';
  for (const p of list) {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = PAINTS[p]?.hex || p; b.setAttribute('aria-label', PAINTS[p]?.name || p);
    b.setAttribute('aria-pressed', String(p === cur)); b.addEventListener('click', () => on(p)); el.appendChild(b);
  }
  const n = document.createElement('span'); n.className = 'vk-swatch-name'; n.textContent = PAINTS[cur]?.name || ''; el.appendChild(n);
}
function seg(el, opts, cur, on) {
  el.textContent = '';
  for (const [v, label] of opts) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(v === cur)); b.addEventListener('click', () => on(v)); el.appendChild(b); }
}
const TOGGLES = [['turn', 'Turntable'], ['top', 'Top-down'], ['game', 'Game camera'], ['spin', 'Wheels turning'], ['sockets', 'Seats & sockets'], ['pixel', 'In the world'], ['lowered', 'Attachment down']];
function panel() {
  for (const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-selected', String(b.dataset.mode === state.mode));
  for (const b of document.querySelectorAll('.vk-chips button')) b.setAttribute('aria-pressed', String(state.mode === 'one' && b.dataset.v === state.v));
  const row = CATALOG[state.v], paint = state.paint || row.paint, trim = state.trim || row.trim;
  swatches($('paints'), row.paints, paint, p => { state.paint = p; relook(); });
  swatches($('trims'), row.trims, trim, p => { state.trim = p; relook(); });
  seg($('mud'), [[0, 'Clean'], [0.5, 'Muddy'], [1, 'After rain']], state.mud, v => { state.mud = v; relook(); });
  const tg = $('toggles'); tg.textContent = '';
  for (const [k, label] of TOGGLES) {
    if (k === 'lowered' && kindOf(state.v) !== 'implement') continue;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k === 'spin' && kindOf(state.v) === 'boat' ? 'Oars rowing' : label; b.setAttribute('aria-pressed', String(!!state[k]));
    b.addEventListener('click', () => { state[k] = !state[k]; if (k === 'top' || k === 'game' || k === 'sockets' || k === 'pixel' || k === 'lowered') rebuild(); else panel(); url(); });
    tg.appendChild(b);
  }
  markCard();
  facts();
}
// H7: the module marks (optional parts a game shows when a module is fitted)
const MARK_LABEL = { rack: 'Cargo rack', plating: 'Plating', mast: 'Scanner mast', drone: 'Repair drone', engine: 'Tuned engine',
  skirts: 'Skirts', blocks: 'Armour blocks', roofgun: 'Roof gun', heavy: 'Heavy', long: 'Long barrel', shoulder: 'Shoulder rockets', plates: 'Armour plates', rockets: 'Rocket pods', missiles: 'Missiles', pod: 'Recon pod', big: 'Big' };   // R9
function markCard() {
  const names = state.mode === 'one' ? markNames(state.v) : [], el = $('marks'), card = $('marks-card');
  card.hidden = !names.length; el.textContent = '';
  const on = state.marks.includes('all') ? names : state.marks;
  const apply = list => { state.marks = list; const m = models.find(x => x.spec.id === state.v)?.model; if (m) setMarks(m, list); panel(); url(); };
  for (const k of names) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = MARK_LABEL[k] || k; b.setAttribute('aria-pressed', String(on.includes(k)));
    b.addEventListener('click', () => apply(on.includes(k) ? on.filter(x => x !== k) : [...on, k]));
    el.appendChild(b);
  }
  if (names.length) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = on.length === names.length ? 'None' : 'All';
    b.addEventListener('click', () => apply(on.length === names.length ? [] : [...names])); el.appendChild(b);
  }
}
function facts() {
  const spec = modelSpec(state.v), S = spec.sockets, st = models.find(m => m.spec.id === state.v)?.model;
  const ms = st ? modelStats(st) : null;
  $('facts-title').textContent = state.mode === 'lineup' ? 'The whole line-up' : CATALOG[state.v].name;
  const rows = state.mode === 'lineup'
    ? [['Models', models.length], ['Triangles', models.reduce((n, m) => n + modelStats(m.model).tris, 0).toLocaleString()], ['Draw calls', models.reduce((n, m) => n + modelStats(m.model).draws, 0)], ['Textured', models.every(m => modelStats(m.model).textured) ? 'every model' : 'NOT ALL']]
    : [['Size', `${fmt(spec.dims.length)} × ${fmt(spec.dims.width)} m, ${fmt(spec.dims.height)} m tall`], ['Seats', (S.seats || []).length || '—'],
      ['Crate spaces', S.bed?.slots?.length || (S.bed?.animals ? `${S.bed.animals} animals` : '—')], ['Wheels', spec.wheels.filter(w => !w.fixed).length || '—'],
      ['Work width', S.bar ? `${fmt(S.bar.width)} m (${Math.round(S.bar.width)} tiles)` : '—'], ['Triangles', ms ? ms.tris.toLocaleString() : spec.tris.total],
      ['Draw calls', ms ? ms.draws : '—'], ['Textured', ms?.textured ? 'yes: hand-painted, one atlas' : 'NO'], ['Materials', spec.hints.length]];
  const dl = $('facts'); dl.textContent = '';
  for (const [k, v] of rows) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  $('note').textContent = state.mode === 'lineup' ? 'Vehicles in the front rows, then trailers, attachments, and the boats and sled at the back.' : CATALOG[state.v].note || '';
  const sl = $('sockets'); sl.textContent = '';
  const li = (col, label, val) => { const l = document.createElement('li'); const a = document.createElement('span'); const b = document.createElement('b'); b.style.background = col; a.append(b, label); const c = document.createElement('span'); c.textContent = val; l.append(a, c); sl.appendChild(l); };
  const P3 = p => p.map(v => fmt(v, 2)).join(', ');
  const POSE = { drive: 'Driver', sit: 'Passenger', pedal: 'Rider (pedalling)', stand: 'Buddy step (standing)' };
  (S.seats || []).forEach((s, i) => li(MK[s.pose] || MK.sit, `${POSE[s.pose] || s.pose}${i ? ' ' + (i + 1) : ''}`, P3(s.at)));
  if (S.hitch) li(MK.hitch, 'Tow hitch', P3(S.hitch)); if (S.mount) li(MK.mount, 'Attachment mount', P3(S.mount));
  if (S.tongue && !S.bar) li(MK.tongue, 'Hitch eye', P3(S.tongue)); if (S.bar) li(MK.mount, 'Work bar (behind the mount)', `${fmt(-S.bar.z, 2)} m back`);
  if (S.pet) li(MK.pet, `Pet spot (${S.pet.kind})`, P3(S.pet.at));
  if (S.bed?.slots?.length) li(MK.slot, `Crate spaces (${S.bed.kind})`, String(S.bed.slots.length));
  if (!sl.children.length) li('#777', 'No seats', '—');
  const pl = $('parts'); pl.textContent = '';
  const tally = {}; for (const p of spec.parts) tally[p.name] = (tally[p.name] || 0) + 1;
  for (const [n, c] of Object.entries(tally).sort((a, b) => b[1] - a[1])) { const l = document.createElement('li'); const a = document.createElement('span'); a.textContent = n; const b = document.createElement('span'); b.textContent = '× ' + c; l.append(a, b); pl.appendChild(l); }
}
function relook() {
  const id = state.v, row = CATALOG[id];
  for (const { model, spec } of models) {
    const mine = state.mode === 'lineup' || spec.id === id;
    setLook(model, { paint: mine && state.mode === 'one' ? state.paint || row.paint : undefined, trim: mine && state.mode === 'one' ? state.trim || row.trim : undefined, mud: state.mud });
  }
  panel(); url();
}
function url() {
  const u = new URL(location.href), p = u.searchParams;
  const set = (k, v, d) => (v === d || v == null ? p.delete(k) : p.set(k, v));
  set('mode', state.mode, 'one'); set('v', state.v, 'pickup'); set('paint', state.paint, null); set('trim', state.trim, null); set('mud', state.mud ? String(state.mud) : null, null);
  set('marks', state.marks.length ? state.marks.join(',') : null, null);
  set('top', state.top ? '1' : null, null); set('cam', state.game ? 'game' : null, null); set('sockets', state.sockets ? '1' : null, null); set('pixel', state.pixel ? '1' : null, null); set('spin', state.spin ? null : '0', null); set('turn', state.turn ? null : '0', null);
  history.replaceState(null, '', u);
}
for (const b of document.querySelectorAll('#modes button')) b.addEventListener('click', () => { state.mode = b.dataset.mode; rebuild(); url(); });
chipRow($('chips-vehicle'), 'vehicle'); chipRow($('chips-trailer'), 'trailer'); chipRow($('chips-implement'), 'implement'); chipRow($('chips-craft'), ['boat', 'sled']);
chipRow($('chips-machine'), 'machine'); chipRow($('chips-air'), 'air');   // R9

// ------------------------------------------------------------------ the loop
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix();
}
new ResizeObserver(() => { resize(); }).observe(stage);
resize();
let last = performance.now(), t = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  if (state.turn && !state.top && !state.game && state.mode === 'one') shown.rotation.y += dt * 0.3;
  if (state.spin) for (const { model } of models) animateModel(model, { roll: dt * 1.6, steer: Math.sin(t * 0.8) * 0.35, spin: dt * 6, row: t * 2.2, aim: Math.sin(t * 0.5) * 0.9, walk: t * 3 });   // R9: turrets sweep, legs walk
  controls.update();
  if (state.pixel) { ctx.cost.calls = 0; ctx.cost.triangles = 0; pixelStyle.frame(ctx); }
  else { renderer.setRenderTarget(null); renderer.autoClear = true; renderer.setClearColor(SKY, 1); renderer.clear(); renderer.render(scene, cam); }
  requestAnimationFrame(loop);
}
rebuild();
$('loading').classList.add('gone');
requestAnimationFrame(loop);

window.__vk = {
  ready: true, state,
  set(o) { Object.assign(state, o); rebuild(); url(); },
  yaw(r) { state.turn = false; shown.rotation.y = r; },   // H7: turntable sheets (tests/h7-shots.mjs)
  // R9 (tests/r9-shots.mjs): a frozen pose ({ aim, walk, spin }) and a camera at an azimuth / elevation (rad) round the framed target, k × the framed distance
  pose(o) { state.spin = false; for (const { model } of models) animateModel(model, o); },
  view(az, el, k = 1) { state.turn = false; const d = cam.position.distanceTo(controls.target) * k; controls.target.y = Math.max(0.6, new THREE.Box3().setFromObject(shown).max.y * 0.45); cam.position.set(controls.target.x + d * Math.cos(el) * Math.sin(az), controls.target.y + d * Math.sin(el), controls.target.z + d * Math.cos(el) * Math.cos(az)); cam.far = Math.max(cam.far, d * 4); cam.updateProjectionMatrix(); controls.update(); },
  stats: () => models.map(m => ({ id: m.spec.id, ...modelStats(m.model) })),
  calls: () => renderer.info.render.calls,
};
