// Road Kit review page: a demo town on rolling ground. Lay roads by dragging (junctions, crossings, bridges and tunnels
// decided for you), bend a road by its middle, change a junction's control, remove roads; a top-down camera (tilt to
// straight down) and a drive-it-yourself chase camera. Phone first.
import * as THREE from 'three';
import { currentHeader } from '../../shared/tool-header.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createLagMeter } from '../../shared/lagmeter.js';
import { createWindows, CLASSES } from '../../uikit/js/windows.js';
import { createStick } from '../../uikit/js/touch.js';
import { createRoadNetwork } from './network.js';
import { KIND_ORDER, kindOf, section, roundMph, speedOf } from './kinds.js';
import { CONTROLS, CONTROL_LABEL } from './control.js';
import { makeDemoTerrain, makeGentleTerrain } from './demo-terrain.js';
import { buildDemo, GALLERY, buildDemoRail } from './demo.js';
import { createTrackGraph } from '../../transitkit/js/graph.js';
import { trackMesh, stationModel } from '../../transitkit/js/meshes.js';
import { createTrainLayer } from '../../transitkit/js/trains.js';
import { shapeGround as shapeRail } from '../../transitkit/js/profile.js';
import { crossingActive, railStopsFor, TILE } from './rail.js';
import { buildInterchange, INTERCHANGES, INTERCHANGE_LABEL } from './interchange.js';
import { createView } from './view.js';
import { createRoadLayer, roadMaterial } from './meshes.js';
import { shapeGround, surfaceQuery } from './shape.js';
import { placeFurniture } from './furniture.js';
import { buildProps } from './props.js';
import { createSignAtlas } from './signs.js';
import { planRoad, sampleRoad } from './curve.js';
import { buildTown } from './town.js';
import { buildLaneGraph } from './lanes.js';
import { createTraffic } from './traffic.js';
import { createVehicleLayer, walkerGeometry } from './vehicles.js';
import { vehicleGroup } from './carbody.js';
import { makeForest } from '../../treekit/js/kit.js';
import { createCar } from '../../drivekit/js/arcade.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const head = () => currentHeader();
const toast = t => head()?.toast ? head().toast(t) : console.log(t);
stopPageZoom();

// ------------------------------------------------------------------------------------------ graphics settings
const GFX_KEY = 'roadkit.graphics';
const PRESETS = {
  low: { shadows: 'off', aa: false, pixelRatio: 1, trees: true, props: true, decals: false, town: true, drawDist: 1400, glow: true, ao: false, mist: true },
  medium: { shadows: 'sharp', aa: true, pixelRatio: 1.5, trees: true, props: true, decals: true, town: true, drawDist: 2400, glow: true, ao: false, mist: true },
  high: { shadows: 'soft', aa: true, pixelRatio: 2, trees: true, props: true, decals: true, town: true, drawDist: 3200, glow: true, ao: true, mist: true },
};
const settingsDefaults = { wet: false };
const settings = (() => {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(GFX_KEY) || 'null'); } catch { /* blocked storage */ }
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const preset = saved?.preset || (phone ? 'low' : 'high');
  return { preset, ...settingsDefaults, ...PRESETS[preset === 'custom' ? 'high' : preset], frameTime: false, ...(saved || {}) };
})();
const saveSettings = () => { try { localStorage.setItem(GFX_KEY, JSON.stringify(settings)); } catch { /* blocked storage */ } };

// ------------------------------------------------------------------------------------------ world
const GALLERY_MODE = params.get('scene') === 'interchanges';
const T = GALLERY_MODE ? makeGentleTerrain() : makeDemoTerrain({ seed: 5, size: 1600 });
const demoRoads = () => GALLERY_MODE ? { roads: GALLERY.roads } : {};
const stage = $('stage');
const view = createView(stage, T, { antialias: settings.aa, pixelRatio: settings.pixelRatio });
const { scene, renderer, camera } = view;
let net = createRoadNetwork(null, { groundAt: T.heightAt, waterAt: T.waterAt });
const atlas = createSignAtlas(THREE);
const layer = createRoadLayer(THREE, net);
scene.add(layer.group);
let props = null, town = null, surface = null;
// ---------------------------------------------------------------- street trees (Tree Kit): the kinds a US city plants
let streetTrees = null, treeTicket = 0, treeKitFailed = false;
const STREET_TREES = ['maple', 'oak', 'beech', 'maple', 'birch', 'oak'];
async function plantStreetTrees(items) {
  const my = ++treeTicket;
  const list = items.filter(it => it.type === 'tree').map(it => ({
    id: it.kind === 'median' ? (it.seed % 2 ? 'oak' : 'maple') : STREET_TREES[it.seed % STREET_TREES.length],
    x: it.x, z: it.z, y: it.y - 0.15, rot: it.h, h: (it.kind === 'median' ? 12.5 : 10.5) * (it.size || 1),
  }));
  const drop = () => { if (streetTrees) { scene.remove(streetTrees.group); streetTrees.dispose(); streetTrees = null; } };
  if (!list.length) { drop(); return; }
  try {
    const f = await makeForest(list, { quality: settings.preset === 'low' ? 'low' : 'medium', shadows: settings.shadows !== 'off', cell: 160, vary: 0.6 });
    if (my !== treeTicket) { f.dispose(); return; }
    drop(); streetTrees = f; f.group.name = 'street-trees'; scene.add(f.group);
  } catch (err) { console.warn('Tree Kit trees failed; drawing code trees', err); treeKitFailed = true; refresh({ ground: false }); }
}
const lag = createLagMeter(null, { renderer });

const state = { icType: 'diamond', tool: 'lay', kind: KIND_ORDER.includes(params.get('kind')) ? params.get('kind') : 'street', lanes: {}, drag: null, cam: 'top', time: 0.42, signalsT: 0 };

function refresh({ ground = true } = {}) {
  const r = layer.sync();
  if (ground) { const rs = railShaper(), road = shapeGround(net, { geos: layer.geos }); view.setShaper(rs ? { heightAt: (x, z, h) => rs.heightAt(x / TILE, z / TILE, road.heightAt(x, z, h) / TILE) * TILE, portals: road.portals } : road); }
  surface = surfaceQuery(net, view.drawnAt, { geos: layer.geos });
  if (props) { scene.remove(props.group); props.group.traverse(o => o.geometry?.dispose()); }
  const items = placeFurniture(net, layer.geos, { seed: 3, school: ['Fenwick Road'], ends: layer.ends, crossings: rail.crossings });
  // street trees come from the Tree Kit (planted async); the code trees only if it ever fails to load
  props = buildProps(THREE, items.filter(it => it.type !== 'tree' || (settings.trees && treeKitFailed)), { atlas, quality: settings.preset === 'low' ? 'low' : 'high' });
  plantStreetTrees(settings.trees && !treeKitFailed ? items : []);
  props.group.visible = settings.props;
  scene.add(props.group);
  props.setNight(view.env.night);
  applyShadows();
  restartTraffic();
  return r;
}

// ------------------------------------------------------------------------------------------ traffic (a worker; the page if workers fail)
const vehiclesLayer = createVehicleLayer(THREE, scene);
const traffic = { worker: null, busy: false, frame: null, local: null, on: params.get('traffic') !== '0', overlay: false, overlayData: null, graph: null, gen: 0 };
function restartTraffic() {
  traffic.gen++;
  traffic.frame = null; traffic.busy = false;
  if (traffic.worker) { traffic.worker.terminate(); traffic.worker = null; }
  traffic.local = null;
  traffic.graph = buildLaneGraph(net, layer.geos);
  buildOverlayMesh();
  if (!traffic.on) { vehiclesLayer.update(new Float32Array(0), 0); vehiclesLayer.peds([]); return; }
  const json = net.toJSON();
  const railStops = [...railStopsFor(traffic.graph, rail.crossings).entries()];
  try {
    const w = new Worker(new URL('./traffic-worker.js', import.meta.url), { type: 'module' });
    const gen = traffic.gen;
    w.onmessage = e => { if (gen !== traffic.gen) return; const m = e.data; if (m.type === 'boot') { w.postMessage({ type: 'init', net: json, seed: 7, railStops }); return; } if (m.type === 'ready') { traffic.busy = false; return; } if (m.type === 'frame') { traffic.frame = m; traffic.busy = false; if (m.overlay) traffic.overlayData = m.overlay; if (m.stats) traffic.stats = m.stats; } };
    w.onerror = () => { w.terminate(); traffic.worker = null; startLocal(); };
    traffic.worker = w; traffic.busy = true;          // until the worker has loaded and built the lanes
  } catch { startLocal(); }
}
function startLocal() { traffic.local = createTraffic(net, traffic.graph, { seed: 7, railStops: railStopsFor(traffic.graph, rail.crossings) }); }
let ovT = 0;
function stepTraffic(dt) {
  if (!traffic.on) return;
  ovT += dt;
  const wantOv = (traffic.overlay || traffic.overlayWanted) && ovT > 1, wantStats = ovT > 1;
  if (wantOv || wantStats) ovT = 0;
  if (traffic.local) {
    const L = traffic.local; L.setRail(railOnMap()); L.step(dt);
    const p = L.poses();
    const signals = {}; for (const id of L.ctl.keys()) { const n = net.legs(id).length, row = []; for (let i = 0; i < n; i++) row.push(L.signal(id, i), L.signal(id, i, true), L.walk(id, i)); signals[id] = row; }
    traffic.frame = { poses: p.data, count: p.count, signals, peds: L.peds() };
    if (wantOv) traffic.overlayData = L.overlay();
    if (wantStats) traffic.stats = L.stats();
  } else if (traffic.worker && !traffic.busy) {
    traffic.busy = true;
    traffic.worker.postMessage({ type: 'step', dt: Math.min(0.25, dt), overlay: wantOv, stats: wantStats, rail: railOnMap() });
  }
  const f = traffic.frame;
  if (f) { vehiclesLayer.update(f.poses, f.count, { night: view.env.night, time: performance.now() / 1000 }); vehiclesLayer.peds(f.peds || [], performance.now() / 1000); }
}
// congestion overlay: a strip over every lane, green at the limit, through amber to red when stopped
let overlayMesh = null;
function buildOverlayMesh() {
  if (overlayMesh) { scene.remove(overlayMesh); overlayMesh.geometry.dispose(); overlayMesh = null; }
  const G = traffic.graph, pos = [], col = [], idx = [], ranges = new Map();
  for (const l of G.links) {
    if (l.kind !== 'lane') continue;
    const n = l.cum.length, base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const x = l.pts[i * 3], y = l.pts[i * 3 + 1] + 0.25, z = l.pts[i * 3 + 2];
      const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1), dx = l.pts[j * 3] - l.pts[k * 3], dz = l.pts[j * 3 + 2] - l.pts[k * 3 + 2], L = Math.hypot(dx, dz) || 1;
      pos.push(x + dz / L * 0.9, y, z - dx / L * 0.9, x - dz / L * 0.9, y, z + dx / L * 0.9);
      col.push(0.3, 0.3, 0.3, 0.3, 0.3, 0.3);
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2, a, a + 3, a + 1, a, a + 2, a + 3); }
    }
    ranges.set(l.id, [base, n * 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  overlayMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 }));
  overlayMesh.renderOrder = 6; overlayMesh.visible = traffic.overlay; overlayMesh.userData.ranges = ranges; overlayMesh.frustumCulled = false;
  scene.add(overlayMesh);
}
function paintOverlay() {
  if (!overlayMesh || !traffic.overlayData) return;
  const c = overlayMesh.geometry.attributes.color, R = overlayMesh.userData.ranges;
  for (const o of traffic.overlayData) {
    const r = R.get(o.link); if (!r) continue;
    let red = 0.35, gr = 0.4, b = 0.45;                         // no traffic: grey
    if (o.speed != null) { const f = Math.max(0, Math.min(1, o.speed / o.limit)); red = f < 0.5 ? 1 : 1 - (f - 0.5) * 2 * 0.85; gr = f < 0.5 ? 0.15 + f * 1.5 : 0.9; b = 0.1; }
    for (let i = 0; i < r[1]; i++) c.setXYZ(r[0] + i, red, gr, b);
  }
  c.needsUpdate = true;
}
function rebuildTown() {
  if (town) { scene.remove(town.group); town.group.traverse(o => o.geometry?.dispose()); town = null; }
  if (!settings.town || GALLERY_MODE) return;
  town = buildTown(THREE, net, { groundAt: view.drawnAt, seed: 9, centre: { x: T.size * 0.56, z: T.size * 0.5 }, radius: 520 });
  scene.add(town.group);
  town.setNight(view.env.night);
}

// ------------------------------------------------------------------------------------------ the freight line (Transit Kit)
const rail = { graph: null, R: null, ops: null, crossings: [], group: new THREE.Group(), trains: null, state: {}, panel: null };
rail.group.name = 'railway'; rail.group.scale.setScalar(TILE); scene.add(rail.group);
function setupRail() {
  rail.group.clear(); rail.crossings = []; rail.ops = null;
  if (GALLERY_MODE || params.get('rail') === '0') return;
  rail.graph = createTrackGraph();
  const r = buildDemoRail(net, T, rail.graph);
  if (!r.ok) { console.warn('rail line', r.why); return; }
  Object.assign(rail, { R: r.R, ops: r.ops, crossings: r.crossings });
  const gT = (x, z) => T.heightAt(x * TILE, z * TILE) / TILE;
  for (const e of rail.graph.edges()) rail.group.add(trackMesh(THREE, { samples: e.pts, ys: e.ys, kinds: e.kinds, kind: 'regional', groundAt: gT, waterAt: () => false }));
  for (const st of rail.graph.stations()) { const m = stationModel(THREE, 'regional', st.length); m.position.set(st.x, st.y, st.z); m.rotation.set(0, -st.heading, 0); rail.group.add(m); }
  rail.trains = createTrainLayer(THREE, rail.group);
  // a rubber crossing panel over the road at each crossing, with the rails showing through it
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b2b2d, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  for (const c of rail.crossings) {
    const e = net.edge(c.road), p = net.pointAt(e, c.sRoad);
    const g = new THREE.PlaneGeometry(e.sec.edgeR - e.sec.edgeL, 7.2 / Math.max(0.5, Math.sin(c.angle))); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.set(p.x, p.y + 0.03, p.z); m.rotation.y = -p.heading - Math.PI / 2; m.receiveShadow = true;
    m.scale.setScalar(1 / TILE); m.position.divideScalar(TILE); rail.group.add(m);
  }
}
function railShaper() { return rail.graph ? shapeRail(rail.graph.edges().map(e => ({ samples: e.pts, ys: e.ys, kinds: e.kinds })), { halfWidth: 0.42 }) : null; }
function railOnMap() { const o = {}; for (const c of rail.crossings) o[c.id] = !!rail.state[c.id]?.on; return o; }
function stepRail(dt) {
  if (!rail.ops) return;
  rail.ops.step(dt);
  const poses = rail.ops.poses();
  rail.trains.update(poses);
  for (const c of rail.crossings) {
    const s = rail.state[c.id] || (rail.state[c.id] = { on: false, t: 0, gate: 0 });
    const on = crossingActive(c, poses);
    if (on) s.t += dt; else s.t = Math.max(0, s.t - dt);
    s.on = on || s.gate > 0.02;
    // lights first, gates come down after 4 s, go up when the train has gone
    s.gate = on && s.t > 4 ? Math.min(1, s.gate + dt / 6) : !on ? Math.max(0, s.gate - dt / 7) : s.gate;
  }
  props?.setCrossings?.(rail.state, performance.now() / 1000);
}
// (setupRail runs at boot, once the demo roads are laid)

// ------------------------------------------------------------------------------------------ ghost (a road being laid)
const ghostMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
const ghost = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat);
ghost.renderOrder = 5; ghost.visible = false; ghost.frustumCulled = false;
scene.add(ghost);
const GHOST_COL = { ok: new THREE.Color('#7fd08a'), bridge: new THREE.Color('#5ab0ff'), tunnel: new THREE.Color('#c58cff'), bad: new THREE.Color('#ffb44a'), cross: new THREE.Color('#ffffff') };
function drawGhost(samples, ys, kinds, width, ok) {
  if (!samples || samples.length < 2) { ghost.visible = false; return; }
  const pos = [], col = [], idx = [];
  const half = width / 2;
  samples.forEach((p, i) => {
    const rx = -Math.sin(p.heading), rz = Math.cos(p.heading), y = (ys ? ys[i] : view.drawnAt(p.x, p.z)) + 0.35;
    const c = !ok ? GHOST_COL.bad : kinds?.[i] === 'bridge' ? GHOST_COL.bridge : kinds?.[i] === 'tunnel' ? GHOST_COL.tunnel : GHOST_COL.ok;
    pos.push(p.x - rx * half, y, p.z - rz * half, p.x + rx * half, y, p.z + rz * half);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  });
  ghost.geometry.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  ghost.geometry = g; ghost.visible = true;
}

// ------------------------------------------------------------------------------------------ readout
function readout(title, line = '', why = null, cls = '') {
  $('ro-title').textContent = title;
  $('ro-line').innerHTML = line;
  $('ro-why').hidden = !why; $('ro-why').textContent = why || '';
  $('readout').className = 'rk-readout ' + cls;
}
const m = v => Math.round(v) + ' m';
function describePreview(p) {
  if (!p.samples) return readout(kindOf(state.kind).label, '', p.why, 'bad');
  const L = p.samples[p.samples.length - 1].s;
  const sp = { bridge: 0, tunnel: 0 };
  for (let i = 1; i < p.samples.length; i++) { const k = p.profile.kind[i]; if (k in sp) sp[k] += p.samples[i].s - p.samples[i - 1].s; }
  const j = p.crossings.filter(c => c.how === 'junction').length, ov = p.crossings.filter(c => c.how !== 'junction').length;
  const bits = [`<b>${m(L)}</b>`, sp.bridge > 1 ? `bridge <b>${m(sp.bridge)}</b>` : '', sp.tunnel > 1 ? `tunnel <b>${m(sp.tunnel)}</b>` : '', j ? `${j} junction${j > 1 ? 's' : ''}` : '', ov ? `${ov} overpass${ov > 1 ? 'es' : ''}` : '', `${roundMph(speedOf(state.kind))} mph`, `${section(state.kind, state.lanes[state.kind]).width.toFixed(1)} m wide`];
  readout(kindOf(state.kind).label, bits.filter(Boolean).join(' · '), p.ok ? null : p.why, p.ok ? 'ok' : 'bad');
}
function idleReadout() {
  const e = net.edges(), n = net.nodes();
  const km = e.reduce((a, x) => a + x.length, 0) / 1000;
  const sig = n.filter(x => x.control === 'signal').length, stops = n.filter(x => x.control === 'allstop' || x.control === 'stop-minor').length, ra = n.filter(x => x.type === 'roundabout').length;
  const ts = traffic.stats ? ` · ${traffic.stats.vehicles} vehicles, ${Math.round(traffic.stats.meanSpeed / 0.44704)} mph on average` : '';
  readout('Road Kit', `<b>${km.toFixed(1)} km</b> of road · ${n.filter(x => x.type === 'junction').length} junctions · ${sig} signals · ${stops} stop-sign · ${ra} roundabout${ra === 1 ? '' : 's'}${ts}`);
}

// ------------------------------------------------------------------------------------------ tools
function setTool(t) {
  state.tool = t;
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
  $('kinds').hidden = t !== 'lay';
  $('ic-row').hidden = t !== 'interchange';
  const hints = { look: 'Drag to move the map. Tap a road or junction to read it.', lay: 'Drag on the ground to lay a road. Start on a road end to continue it, on a road to branch off.', bend: 'Drag the middle of a road to bend it.', junction: 'Tap a junction to change how it is controlled.', remove: 'Tap a road to remove it.', interchange: 'Pick a kind, then tap where a road crosses (or ends near) a freeway.' };
  $('hint').textContent = hints[t];
  ghost.visible = false;
}
function buildKindChips() {
  const box = $('kinds'); box.innerHTML = '';
  for (const k of KIND_ORDER) {
    const K = kindOf(k), b = document.createElement('button');
    b.type = 'button'; b.dataset.kind = k; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === state.kind)); b.setAttribute('aria-pressed', String(k === state.kind));
    b.innerHTML = `<i style="background:${K.color}"></i>${K.label.replace(/ \(.*\)/, '')}<small>${roundMph(speedOf(k))} mph</small>`;
    b.onclick = () => { state.kind = k; buildKindChips(); };
    box.append(b);
  }
  const K = kindOf(state.kind);
  if (K.lanesMax && K.lanesMax > (K.lanesMin || 1)) {
    const span = document.createElement('span'); span.className = 'rk-lanes';
    const n = state.lanes[state.kind] ?? K.lanes;
    span.innerHTML = `<button type="button" aria-label="Fewer lanes">−</button><span>${n} lane${n > 1 ? 's' : ''} each way</span><button type="button" aria-label="More lanes">+</button>`;
    const [minus, , plus] = span.children;
    minus.onclick = () => { state.lanes[state.kind] = Math.max(K.lanesMin, n - 1); buildKindChips(); };
    plus.onclick = () => { state.lanes[state.kind] = Math.min(K.lanesMax, n + 1); buildKindChips(); };
    box.append(span);
  }
}

// ------------------------------------------------------------------------------------------ pointer handling
const pointers = new Map();
let gesture = null;
const pickAt = (x, y) => view.pick(x, y, (px, pz) => surface ? surface.at(px, pz).y : view.drawnAt(px, pz));
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('pointerdown', e => {
  if (e.target !== renderer.domElement) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button });
  if (pointers.size === 2) { cancelDrag(); gesture = twoFinger(); return; }
  if (state.cam === 'chase') return;
  const panning = e.button === 2 || e.button === 1 || keys.has('Space') || state.tool === 'look';
  const p = pickAt(e.clientX, e.clientY);
  if (panning || !p) { state.drag = { kind: 'pan', moved: 0, start: p }; return; }
  if (state.tool === 'lay') state.drag = { kind: 'lay', from: { x: p.x, z: p.z }, to: null };
  else if (state.tool === 'bend') {
    const near = net.nearest(p.x, p.z, 14);
    if (near && !near.node) { const e2 = net.edge(near.edge); state.drag = { kind: 'bend', edge: e2.id, a: net.rawNode(e2.a), b: net.rawNode(e2.b), via: null }; }
    else state.drag = { kind: 'pan', moved: 0 };
  } else state.drag = { kind: 'tap', at: p, moved: 0 };
});
stage.addEventListener('pointermove', e => {
  const pt = pointers.get(e.pointerId);
  if (!pt) { hover(e); return; }
  const dx = e.clientX - pt.x, dy = e.clientY - pt.y;
  pt.x = e.clientX; pt.y = e.clientY;
  if (gesture) { gesture.move(); return; }
  const d = state.drag;
  if (!d) return;
  if (d.kind === 'pan') { d.moved += Math.abs(dx) + Math.abs(dy); view.panBy(dx, dy); return; }
  if (d.kind === 'tap') { d.moved += Math.abs(dx) + Math.abs(dy); if (d.moved > 8) { state.drag = { kind: 'pan', moved: d.moved }; } return; }
  const p = pickAt(e.clientX, e.clientY);
  if (!p) return;
  if (d.kind === 'lay') { d.to = { x: p.x, z: p.z }; schedulePreview(); }
  if (d.kind === 'bend') { d.via = { x: p.x, z: p.z }; schedulePreview(); }
});
const endPointer = e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (gesture) { if (pointers.size < 2) gesture = null; return; }
  const d = state.drag; state.drag = null;
  if (!d) return;
  if (d.kind === 'lay' && d.to) commitLay(d);
  else if (d.kind === 'bend' && d.via) commitBend(d);
  else if (d.kind === 'tap' && d.moved <= 8) tap(d.at);
  else if (d.kind === 'pan' && d.moved <= 8 && state.tool === 'look' && d.start) tap(d.start);
  ghost.visible = false;
};
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);
function cancelDrag() { state.drag = null; ghost.visible = false; idleReadout(); }
function twoFinger() {
  const [a, b] = [...pointers.values()];
  let last = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  return {
    move() {
      const [p, q] = [...pointers.values()];
      if (!p || !q) return;
      const d = Math.hypot(p.x - q.x, p.y - q.y), ang = Math.atan2(q.y - p.y, q.x - p.x), cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2;
      view.panBy(cx - last.cx, cy - last.cy);
      if (last.d > 10 && d > 10) view.zoomBy(last.d / d);
      view.turnBy(-(ang - last.ang));
      last = { d, ang, cx, cy };
    },
  };
}
stage.addEventListener('wheel', e => { e.preventDefault(); if (state.cam !== 'chase') view.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

let previewPending = false;
function schedulePreview() {
  if (previewPending) return;
  previewPending = true;
  requestAnimationFrame(() => {
    previewPending = false;
    const d = state.drag;
    if (!d) return;
    if (d.kind === 'lay' && d.to) {
      const p = net.preview({ from: d.from, to: d.to, kind: state.kind, lanes: state.lanes[state.kind] });
      d.preview = p;
      drawGhost(p.samples, p.profile?.y, p.profile?.kind, section(state.kind, state.lanes[state.kind]).width, p.ok);
      describePreview(p);
    }
    if (d.kind === 'bend' && d.via) {
      const e = net.edge(d.edge);
      if (!e) return;
      const pl = planRoad({ from: { x: d.a.x, z: d.a.z }, to: { x: d.b.x, z: d.b.z }, via: d.via, kind: e.kind });
      const smp = pl.pieces.length ? sampleRoad(pl.pieces, 2) : null;
      drawGhost(smp, null, null, e.sec.width, pl.ok);
      readout('Bend ' + (e.name || kindOf(e.kind).label), smp ? `<b>${m(pl.length)}</b> (was ${m(e.length)})` : '', pl.ok ? null : pl.why, pl.ok ? 'ok' : 'bad');
    }
  });
}
let nameSeq = 0;
const NEW_NAMES = ['Aspen', 'Bramble', 'Cedar Hollow', 'Dunmore', 'Elmira', 'Foxglove', 'Greer', 'Holloway', 'Ivy Bend', 'Juniper', 'Kettle', 'Lindell', 'Marlowe', 'Northgate', 'Oakridge', 'Pembroke', 'Quarry', 'Redfern', 'Sumner', 'Thistle', 'Upton', 'Verbena', 'Whitlow', 'Yarrow'];
function newName(kind) {
  const base = NEW_NAMES[nameSeq++ % NEW_NAMES.length];
  const suffix = { alley: 'Alley', dirt: 'Lane', gravel: 'Road', street: 'Street', collector: 'Road', avenue: 'Avenue', boulevard: 'Boulevard', oneway: 'Street', rural: 'Road', expressway: 'Parkway', freeway: 'Freeway', ramp: 'Ramp' }[kind] || 'Street';
  return base + ' ' + suffix;
}
function commitLay(d) {
  const p = d.preview || net.preview({ from: d.from, to: d.to, kind: state.kind });
  if (!p.ok) { toast(p.why || 'Can’t lay that road'); idleReadout(); return; }
  const res = net.addRoad({ from: d.from, to: d.to, kind: state.kind, lanes: state.lanes[state.kind], name: newName(state.kind) });
  if (!res.ok) { toast(res.why); return; }
  refresh(); rebuildTown(); idleReadout();
}
function commitBend(d) {
  const e = net.edge(d.edge);
  if (!e) return;
  const snapshot = net.toJSON();
  const spec = { kind: e.kind, lanes: e.lanes, name: e.name, route: e.route };
  net.removeEdge(e.id);
  const res = net.addRoad({ from: { x: d.a.x, z: d.a.z }, to: { x: d.b.x, z: d.b.z }, via: d.via, ...spec });
  if (!res.ok) { restore(snapshot); toast(res.why || 'Can’t bend it that far'); return; }
  refresh(); rebuildTown(); idleReadout();
}
function restore(json) {
  const fresh = createRoadNetwork(json, { groundAt: T.heightAt, waterAt: T.waterAt });
  swapNet(fresh);
}
function swapNet(fresh) {
  scene.remove(layer.group);
  net = fresh;
  const L = createRoadLayer(THREE, net);
  Object.assign(layer, L);
  scene.add(layer.group);
  window.__rk.net = net;
  refresh(); rebuildTown();
}
function tap(p) {
  if (state.tool === 'interchange') {
    const res = buildInterchange(net, { type: state.icType, at: { x: p.x, z: p.z } });
    if (!res.ok && !res.ramps.length) { toast(res.why); return; }
    toast(INTERCHANGE_LABEL[state.icType] + (res.ok ? ' built' : ' built with gaps: ' + res.why));
    refresh(); rebuildTown(); idleReadout();
    return;
  }
  if (state.tool === 'remove') {
    const near = net.nearest(p.x, p.z, 12);
    if (!near) return;
    const e = net.edge(near.edge);
    net.removeEdge(near.edge);
    toast('Removed ' + (e.name || kindOf(e.kind).label));
    refresh(); rebuildTown(); idleReadout();
    return;
  }
  const node = nearestJunction(p);
  if (state.tool === 'junction') {
    if (!node) { toast('Tap a junction'); return; }
    if (node.type === 'roundabout') { toast('A roundabout: traffic yields on entry'); return; }
    const i = CONTROLS.indexOf(node.control);
    const next = CONTROLS[(i + 1) % CONTROLS.length];
    net.setControl(node.id, next);
    refresh({ ground: false });
    toast(CONTROL_LABEL[next]);
    describeNode(net.node(node.id));
    return;
  }
  if (node) { describeNode(node); return; }
  const near = net.nearest(p.x, p.z, 14);
  if (near) {
    const e = net.edge(near.edge), K = kindOf(e.kind);
    const sp = e.spans.filter(s => s.kind === 'bridge' || s.kind === 'tunnel').map(s => `${s.kind} ${m(s.s1 - s.s0)}`);
    const ov = (traffic.overlayData || []).filter(o => o.edge === e.id);
    const cars = ov.reduce((q, o) => q + o.count, 0), queued = ov.reduce((q, o) => q + o.queue, 0), sp2 = ov.filter(o => o.speed != null);
    const tr = traffic.on ? [`${cars} vehicles`, queued ? `${queued} queued` : '', sp2.length ? `${Math.round(sp2.reduce((q, o) => q + o.speed, 0) / sp2.length / 0.44704)} mph moving` : ''] : [];
    if (traffic.on && !traffic.overlay) ovT = 2, traffic.overlayWanted = true;
    readout(e.name || K.label, [`${K.label}`, `<b>${m(e.length)}</b>`, `${e.sec.width.toFixed(1)} m wide`, `${roundMph(speedOf(e.kind))} mph`, ...sp, ...tr].filter(Boolean).join(' · '));
  }
}
function nearestJunction(p) {
  let best = null, bd = Infinity;
  for (const n of net.nodes()) {
    if (n.legs < 3 && n.type !== 'roundabout') continue;
    const d = Math.hypot(n.x - p.x, n.z - p.z), lim = n.type === 'roundabout' ? n.r + 10 : 24;
    if (d < lim && d < bd) { bd = d; best = n; }
  }
  return best;
}
function describeNode(n) {
  const names = [...new Set(net.legs(n.id).map(l => net.edge(l.edge).name).filter(Boolean))];
  readout(names.join(' & ') || 'Junction', `${n.legs} legs · <b>${CONTROL_LABEL[n.control] || n.control}</b>`);
}
function hover(e) {
  if (state.tool !== 'lay' || state.cam === 'chase' || pointers.size) return;
}

// ------------------------------------------------------------------------------------------ keys + chase car
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.closest?.('input, select, textarea')) return;
  keys.add(e.code);
  const tools = { Digit1: 'look', Digit2: 'lay', Digit3: 'bend', Digit4: 'junction', Digit5: 'remove', Digit6: 'interchange' };
  if (tools[e.code] && state.cam !== 'chase') setTool(tools[e.code]);
  if (e.code === 'Escape') cancelDrag();
  if (e.code === 'KeyC') setCam(state.cam === 'top' ? 'overhead' : state.cam === 'overhead' ? 'chase' : state.cam === 'chase' ? 'walk' : 'top');
  if (state.cam !== 'chase' && state.cam !== 'walk') {
    if (e.code === 'KeyQ') view.turnBy(-0.12); if (e.code === 'KeyE') view.turnBy(0.12);
    if (e.code === 'KeyR') view.tiltBy(0.08); if (e.code === 'KeyF') view.tiltBy(-0.08);
  }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// the player's car: Drive Kit's arcade car (no physics engine) in metres, on the road surface; and a walker
const car = { mesh: null, ac: null, h: 0, pitch: 0, placed: false };
const walker = { x: 0, z: 0, y: 0, h: 0, mesh: null, placed: false, phase: 0 };
const stickIn = { x: 0, y: 0 };
createStick($('stick'), { radius: 50, dead: 0.12, onMove: (x, y) => { stickIn.x = x; stickIn.y = y; } });
const carWorld = {
  groundAt: (x, z) => surface ? surface.at(x, z).y : view.drawnAt(x, z),
  roadAt: (x, z) => { const q = surface?.at(x, z); return q && q.on === 'road' ? 1 : 0; },
  roughAt: (x, z) => { const q = surface?.at(x, z); return q && q.on === 'ground' ? 0.35 : 0; },
  waterAt: (x, z) => typeof T.waterAt(x, z) === 'number' && !(surface?.at(x, z).on === 'road'),
  bounds: [5, 5, T.size - 5, T.size - 5],
};
function makeCarMesh() {
  const g = vehicleGroup(THREE, 'car', '#8e1c1c'); g.name = 'player-car';
  return g;
}
function placeCarOnRoad() {
  const e = net.edges().find(x => x.kind === 'boulevard') || net.edges()[0];
  if (!e) return;
  const p = net.pointAt(e, e.length * 0.3), lane = e.sec.lanes.find(l => l.dir > 0) || e.sec.lanes[0];
  const x = p.x - Math.sin(p.heading) * lane.o, z = p.z + Math.cos(p.heading) * lane.o;
  car.ac = createCar({ x, z, yaw: Math.PI / 2 - p.heading, length: 4.6, width: 1.85, step: 0.8, maxSpeed: 31, offroadSpeed: 13, reverseSpeed: 8, accel: 4.5, brake: 9, coast: 1.0, turnRate: 1.9, turnFull: 6, grip: 9, offroadGrip: 4.5, driftGrip: 2.2, boost: 1.25, boostAccel: 2, maxMove: 0.8 });
}
let carAcc = 0;
function stepCar(dt) {
  const thr = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stickIn.y;
  const st = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stickIn.x;
  carAcc += dt;
  while (carAcc >= 1 / 60) { car.ac.step(1 / 60, { throttle: Math.max(-1, Math.min(1, thr)), steer: Math.max(-1, Math.min(1, st)), boost: keys.has('ShiftLeft') }, carWorld); carAcc -= 1 / 60; }
  const c = car.ac, h = Math.PI / 2 - c.yaw;
  const at = (x, z) => carWorld.groundAt(x, z);
  const fy = at(c.x + Math.cos(h) * 1.4, c.z + Math.sin(h) * 1.4), by = at(c.x - Math.cos(h) * 1.4, c.z - Math.sin(h) * 1.4);
  const y = (fy + by) / 2;
  car.pitch += (Math.atan2(fy - by, 2.8) - car.pitch) * Math.min(1, dt * 8);
  car.mesh.position.set(c.x, y, c.z);
  car.mesh.rotation.set(0, -h, car.pitch, 'YZX');
  Object.assign(view.chase, { x: c.x, y, z: c.z, h, dist: 11, eye: 2.6, pitch: 0.28 });
  $('speedo').textContent = Math.round(Math.abs(c.speed) / 0.44704) + ' mph';
}
function placeWalker() {
  // on a sidewalk of the main street, facing along it
  const e = net.edges().find(x => x.sec.sidewalk && x.kind === 'street') || net.edges()[0];
  const wb = e.sec.bands.find(b => b.type === 'sidewalk' && b.mid > 0) || e.sec.bands[0];
  const p = net.pointAt(e, e.length * 0.4);
  walker.x = p.x - Math.sin(p.heading) * wb.mid; walker.z = p.z + Math.cos(p.heading) * wb.mid; walker.h = p.heading;
}
function stepWalker(dt) {
  const fw = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stickIn.y;
  const tr = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stickIn.x;
  walker.h += tr * 2.2 * dt;
  const sp = (keys.has('ShiftLeft') ? 4.2 : 1.5) * Math.max(-0.6, Math.min(1, fw));
  const nx = walker.x + Math.cos(walker.h) * sp * dt, nz = walker.z + Math.sin(walker.h) * sp * dt;
  const here = surface ? surface.at(walker.x, walker.z) : { y: view.drawnAt(walker.x, walker.z) }, there = surface ? surface.at(nx, nz) : { y: view.drawnAt(nx, nz) };
  if (Math.abs(there.y - here.y) < 0.6 && typeof T.waterAt(nx, nz) !== 'number') { walker.x = nx; walker.z = nz; }
  walker.y = surface ? surface.at(walker.x, walker.z).y : view.drawnAt(walker.x, walker.z);
  walker.phase += Math.abs(sp) * dt * 2.2;
  walker.mesh.position.set(walker.x, walker.y + Math.abs(Math.sin(walker.phase)) * 0.05, walker.z);
  walker.mesh.rotation.set(0, -walker.h + Math.PI / 2, 0);
  Object.assign(view.chase, { x: walker.x, y: walker.y, z: walker.z, h: walker.h, dist: 4.2, eye: 1.4, pitch: 0.22 });
  $('speedo').textContent = (Math.abs(sp) * 3.6).toFixed(1) + ' km/h';
}
function setCam(mode) {
  state.cam = mode;
  for (const b of document.querySelectorAll('[data-camsel]')) b.setAttribute('aria-pressed', String(b.dataset.camsel === mode));
  const third = mode === 'chase' || mode === 'walk';
  $('drive-ui').hidden = !third;
  $('kinds').hidden = third || state.tool !== 'lay';
  document.querySelector('.rk-tools').classList.toggle('rk-driving', third);
  if (car.mesh) car.mesh.visible = mode === 'chase' || car.placed;
  if (walker.mesh) walker.mesh.visible = mode === 'walk';
  if (mode === 'chase') {
    if (!car.mesh) { car.mesh = makeCarMesh(); scene.add(car.mesh); }
    if (!car.placed) { placeCarOnRoad(); car.placed = true; }
    car.mesh.visible = true; view.chase.cam = null; view.rig.mode = 'chase';
    readout('Driving', 'W / S or the stick: drive and brake · A / D: steer · Shift: a burst of speed · C: change camera');
  } else if (mode === 'walk') {
    if (!walker.mesh) { walker.mesh = new THREE.Mesh(walkerGeometry(THREE), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); walker.mesh.castShadow = true; scene.add(walker.mesh); }
    if (!walker.placed) { placeWalker(); walker.placed = true; }
    walker.mesh.visible = true; view.chase.cam = null; view.rig.mode = 'chase';
    readout('Walking', 'W / S or the stick: walk · A / D: turn · Shift: run · C: change camera');
  } else {
    view.rig.mode = 'top';
    if (mode === 'overhead') { view.rig.tilt = 89.5 * Math.PI / 180; }
    else if (view.rig.tilt > 80 * Math.PI / 180) view.rig.tilt = 52 * Math.PI / 180;
    view.placeCamera(); idleReadout();
  }
}

// ------------------------------------------------------------------------------------------ signals (a fixed cycle until the traffic sim drives them)
function signalState(it, head, left) {
  const row = traffic.frame?.signals?.[it.node];
  if (row && row[it.leg * 3]) { const s = row[it.leg * 3 + (left ? 1 : 0)]; return s === 'off' ? 'red' : s; }
  const t = state.signalsT + (hashId(it.node) % 30);
  const cyc = 52, k = t % cyc;
  // two phases: legs at even index (and their opposite) vs the rest — by heading axis
  const n = net.node(it.node); if (!n) return 'off';
  const legs = net.legs(it.node);
  const axis = Math.abs(Math.cos(legs[it.leg]?.h - legs[0]?.h)) > 0.7 ? 0 : 1;
  const start = axis * 26, rel = (k - start + cyc) % cyc;
  return rel < 20 ? 'green' : rel < 23.5 ? 'yellow' : 'red';
}
function pedState(it) {
  const row = traffic.frame?.signals?.[it.node];
  if (row && row[it.leg * 3 + 2]) return row[it.leg * 3 + 2];
  const s = signalState({ node: it.node, leg: (it.leg + 1) % Math.max(1, net.legs(it.node).length) }, 0);
  return s === 'green' ? 'walk' : 'hand';
}
const hashId = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

// ------------------------------------------------------------------------------------------ graphics menu
function applyShadows() {
  view.setShadows(settings.shadows);          // shared cascaded shadows (shared/lighting.js)
  view.setAO(settings.ao ?? false); view.setMist(settings.mist ?? true);
  scene.fog.far = settings.drawDist; camera.far = settings.drawDist + 400;
  if (props) props.group.visible = settings.props;
  if (props) props.pools.material.visible = settings.glow;
  $('perf').hidden = !settings.frameTime;
  layer.group.traverse(o => { if (o.isMesh && o.name === 'decal') o.visible = settings.decals; });
}
const W = createWindows({ classes: CLASSES.uk });
function openGraphics() {
  W.open({
    id: 'graphics', title: 'Graphics', sub: 'Saved on this device',
    render(body) {
      const row = (id, label, note, input) => `<label for="g-${id}"><span>${label}</span>${input}<small>${note}</small></label>`;
      const sel = (id, opts, v) => `<select id="g-${id}">${opts.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
      const chk = (id, v) => `<input type="checkbox" id="g-${id}"${v ? ' checked' : ''}>`;
      body.innerHTML = `<div class="rk-gfx">
        ${row('preset', 'Quality', 'Low suits phones; every look stays complete.', sel('preset', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['custom', 'Custom']], settings.preset))}
        ${row('shadows', 'Shadows', 'Sun shadows from poles, trees, bridges and buildings. Sharp: crisp near you, out to 1.1 km; Soft: out to 1.8 km.', sel('shadows', [['off', 'Off'], ['sharp', 'Sharp'], ['soft', 'Soft']], settings.shadows))}
        ${row('ao', 'Ambient shade', 'Soft shade where things meet: under eaves, in corners, round poles and kerbs. Costs about a millisecond a frame on a desktop; off on phones.', chk('ao', settings.ao ?? false))}
        ${row('mist', 'Low mist', 'Haze lying in the low ground, thickest at dawn and dusk.', chk('mist', settings.mist ?? true))}
        ${row('decals', 'Road wear', 'Patches, cracks, manholes, drains and oil stains.', chk('decals', settings.decals))}
        ${row('trees', 'Street trees', 'Trees on verges and medians.', chk('trees', settings.trees))}
        ${row('props', 'Street furniture', 'Lights, signs, signals, hydrants, guard rail.', chk('props', settings.props))}
        ${row('town', 'Buildings', 'The houses and shops along the streets.', chk('town', settings.town))}
        ${row('wet', 'Wet roads', 'After rain: dark, shiny asphalt and concrete that catch the lights.', chk('wet', settings.wet))}
        ${row('glow', 'Light pools', 'Street lights’ glow on the road at night.', chk('glow', settings.glow))}
        ${row('drawDist', 'Draw distance', 'How far the town is drawn before the haze.', sel('drawDist', [['1400', 'Near'], ['2400', 'Middle'], ['3200', 'Far']], String(settings.drawDist)))}
        ${row('aa', 'Smooth edges', 'Anti-aliasing (takes effect after a reload).', chk('aa', settings.aa))}
        ${row('pixelRatio', 'Render scale', 'Sharper on high-density screens, slower.', sel('pixelRatio', [['1', '1×'], ['1.5', '1.5×'], ['2', '2×']], String(settings.pixelRatio)))}
        ${row('frameTime', 'Show frame time', 'Median and slow frame, draw calls and triangles.', chk('frameTime', settings.frameTime))}
      </div>`;
      body.querySelectorAll('select, input').forEach(el => el.addEventListener('change', () => {
        const id = el.id.slice(2);
        const v = el.type === 'checkbox' ? el.checked : el.value;
        if (id === 'preset') { if (v !== 'custom') Object.assign(settings, PRESETS[v]); settings.preset = v; }
        else { settings[id] = id === 'drawDist' ? Number(v) : id === 'pixelRatio' ? Number(v) : v; settings.preset = 'custom'; }
        saveSettings(); applySettings(id); W.find('graphics')?.render();
      }));
    },
  });
}
function applyWet() {
  for (const [n, rough, dark] of [['asphalt', 0.3, 0.62], ['asphaltTop', 0.3, 0.62], ['panel', 0.32, 0.7], ['paint', 0.25, 0.85], ['walk', 0.45, 0.78], ['curb', 0.4, 0.8], ['rumble', 0.3, 0.7]]) {
    const m = roadMaterial(THREE, n);
    if (!m.userData.dry) m.userData.dry = { r: m.roughness, mt: m.metalness, c: m.color.clone() };
    const d = m.userData.dry;
    m.roughness = settings.wet ? rough : d.r; m.metalness = settings.wet ? 0.18 : d.mt; m.color.copy(d.c).multiplyScalar(settings.wet ? dark : 1);
  }
  // wet asphalt catches the lamps: brighter, longer pools at night
  if (props?.pools) { props.pools.material.userData.wet = settings.wet; props.setNight(view.env.night); }
}
function applySettings(changed) {
  applyWet();
  renderer.setPixelRatio(Math.min(settings.pixelRatio, window.devicePixelRatio || 1));
  if (changed === 'trees' || changed === 'preset') refresh({ ground: false });
  if (changed === 'town' || changed === 'preset') rebuildTown();
  applyShadows();
}
window.__rkSettings = settings;

// ------------------------------------------------------------------------------------------ boot
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
document.querySelectorAll('[data-camsel]').forEach(b => b.onclick = () => setCam(b.dataset.camsel));
document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { const a = b.dataset.cam; if (a === 'in') view.zoomBy(0.75); if (a === 'out') view.zoomBy(1.33); if (a === 'left') view.turnBy(-0.25); if (a === 'right') view.turnBy(0.25); });
$('time').oninput = e => setTime(e.target.value / 100);
$('graphics').onclick = openGraphics;
$('traffic-btn').onclick = () => { traffic.on = !traffic.on; $('traffic-btn').setAttribute('aria-pressed', String(traffic.on)); restartTraffic(); };
$('overlay-btn').onclick = () => { traffic.overlay = !traffic.overlay; $('overlay-btn').setAttribute('aria-pressed', String(traffic.overlay)); if (overlayMesh) overlayMesh.visible = traffic.overlay; ovT = 2; };
$('traffic-btn').setAttribute('aria-pressed', String(traffic.on));
$('reset-demo').onclick = () => { swapNet(createRoadNetwork(null, { groundAt: T.heightAt, waterAt: T.waterAt })); buildDemo(net, T, demoRoads()); setupRail(); refresh(); rebuildTown(); idleReadout(); };
head()?.addMenu?.({ label: 'Graphics', run: openGraphics });
function setTime(t) {
  state.time = t; view.setTime(t); $('time').value = Math.round(t * 100);
  props?.setNight(view.env.night); town?.setNight(view.env.night);
}

window.__rk = { ready: false, applySettings: id => { saveSettings(); applySettings(id); }, frameMs: () => lag.summary().frameMs, setWet: on => { settings.wet = on; applyWet(); }, rail, traffic, setOverlay: on => { traffic.overlay = on; if (overlayMesh) overlayMesh.visible = on; ovT = 2; }, gallery: GALLERY_MODE, spots: GALLERY.spots, buildInterchange: (type, at) => { const r = buildInterchange(net, { type, at }); refresh(); return r; }, net, view, settings, stats, setCam, setTime, refresh, openGraphics, frame: (x, z, d, tilt) => view.frame(x, z, d, tilt), lay: (from, to, kind = 'street', via = null) => { const r = net.addRoad({ from, to, kind, via }); refresh(); return r; } };
function stats() {
  const info = renderer.info.render;
  return { draws: info.calls, tris: info.triangles, layer: layer.stats(), props: props?.stats, edges: net.edges().length, nodes: net.nodes().length, lag: lag.summary().frameMs };
}

buildKindChips(); setTool(params.get('tool') || 'lay');
if (params.get('demo') !== '0') { const r = buildDemo(net, T, demoRoads()); if (r.failed.length) console.warn('demo roads not laid', r.failed); setupRail(); }
function buildIcRow() {
  const box = $('ic-row'); box.innerHTML = '';
  for (const k of INTERCHANGES) {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(k === state.icType));
    b.textContent = INTERCHANGE_LABEL[k];
    b.onclick = () => { state.icType = k; buildIcRow(); if (GALLERY_MODE) { const at = GALLERY.spots[k]; view.frame(at[0], at[1], k === 'stack' || k === 'cloverleaf' ? 1300 : 900, 0.95); } };
    box.append(b);
  }
}
buildIcRow();
$('scene-link').href = GALLERY_MODE ? './' : '?scene=interchanges'; $('scene-link').textContent = GALLERY_MODE ? 'Town' : 'Interchanges';
if (GALLERY_MODE) { const at = GALLERY.spots[params.get('ic') || 'diamond'] || GALLERY.spots.diamond; view.frame(at[0], at[1], 900, 0.95); if (!params.get('tool')) setTool('interchange'); }
refresh(); rebuildTown();
const at = (params.get('at') || '').split(',').map(Number);
if (at.length === 2 && at.every(Number.isFinite)) view.frame(at[0], at[1], 160);
setTime(params.has('time') ? Number(params.get('time')) : 0.42);
applyWet();
setCam(['top', 'overhead', 'chase', 'walk'].includes(params.get('cam')) ? params.get('cam') : 'top');
idleReadout();
$('loading').classList.add('gone');

let last = performance.now(), perfT = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  lag.begin(now);
  state.signalsT += dt;
  if (state.cam === 'chase') { stepCar(dt); view.placeCamera(); }
  else if (state.cam === 'walk') { stepWalker(dt); view.placeCamera(); }
  else if (!state.drag) {
    const k = 260 * dt * view.rig.dist / 400;
    if (keys.has('KeyW')) view.panBy(0, k); if (keys.has('KeyS')) view.panBy(0, -k);
    if (keys.has('KeyA')) view.panBy(k, 0); if (keys.has('KeyD')) view.panBy(-k, 0);
  }
  stepRail(dt);
  stepTraffic(dt);
  if (traffic.overlay) paintOverlay();
  props?.setSignals(signalState, pedState);
  lag.mid();
  view.render();
  lag.end();
  if (settings.frameTime && (perfT += dt) > 0.5) {
    perfT = 0; const s = lag.summary().frameMs, inf = renderer.info.render;
    $('perf').textContent = `frame ${s.median ?? '–'} ms · slow ${s.p95 ?? '–'} ms\n${inf.calls} draws · ${Math.round(inf.triangles / 1000)}k tris`;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__rk.trees = () => streetTrees?.stats || null;
window.__rk.ready = true;
