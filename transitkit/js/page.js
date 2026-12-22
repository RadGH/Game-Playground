// Transit Kit review page: lay track on a demo valley (the ghost shows the curve, its bridges and tunnels and the price
// split), place stations, make lines, run the trains, read a track's height profile. Phone first.
import * as THREE from 'three';
import { fmt, short } from '../../shared/format.js';
import { currentHeader } from '../../shared/tool-header.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createTrackGraph, createLine, createRunner, layTrack, TRACK_KINDS, kindOf, shapeGround, wrapPi, sampleTrack, trackCost, trackProfile } from './kit.js';
import { makeDemoTerrain } from './demo-terrain.js';
import { buildDemo } from './demo-layout.js';
import { createView } from './view.js';
import { trackMesh, tunnelLine, stationModel } from './meshes.js';
import { createTrainLayer } from './trains.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const head = () => currentHeader();
const toast = t => head()?.toast ? head().toast(t) : console.log(t);

stopPageZoom();
const T = makeDemoTerrain({ seed: 3, size: 128 });
const stage = $('stage');
const view = createView(stage, T);
const { scene, renderer, camera } = view;

let graph = createTrackGraph();
let runner = createRunner(graph, []);
const trackMeshes = new Map(), stationMeshes = new Map();
const tunnelsGroup = new THREE.Group(); tunnelsGroup.name = 'tunnel-lines';
const tracksGroup = new THREE.Group(); tracksGroup.name = 'tracks';
const stationsGroup = new THREE.Group(); stationsGroup.name = 'stations';
scene.add(tracksGroup, stationsGroup, tunnelsGroup);
const trains = createTrainLayer(THREE, scene);

const state = { tool: 'track', kind: TRACK_KINDS.includes(params.get('kind')) ? params.get('kind') : 'regional', running: params.get('run') !== '0', speed: 1, picked: [], selected: null, showTunnels: true };
let stationSeq = 0;
const NAMES = ['Brookfield', 'Hollow End', 'Copper Lane', 'Kestrel Row', 'Millbank', 'Orchard Gate', 'Saltmarsh', 'High Barrow', 'Fernley', 'Quarry Rise', 'Linden Cross', 'Stonebridge', 'Weir Street', 'Thistle Park', 'Cobb Hill', 'Larch Point'];

// ------------------------------------------------------------------------------------------ world sync
function syncWorld() {
  const changed = [];
  const edges = new Map(graph.edges().map(e => [e.id, e]));
  for (const [id, m] of trackMeshes) if (!edges.has(id)) { dropTrack(m); trackMeshes.delete(id); changed.push(m.box); }
  for (const [id, e] of edges) {
    if (trackMeshes.has(id)) continue;
    const group = trackMesh(THREE, { samples: e.pts, ys: e.ys, kinds: e.kinds, kind: e.kind, groundAt: T.heightAt, waterAt: T.waterAt });
    const tl = tunnelLine(THREE, { samples: e.pts, kinds: e.kinds, groundAt: view.drawnAt, color: kindOf(e.kind).color });
    tracksGroup.add(group); tunnelsGroup.add(tl);
    trackMeshes.set(id, { group, tl, box: e.box });
    changed.push(e.box);
  }
  const sts = new Map(graph.stations().map(s => [s.id, s]));
  for (const [id, m] of stationMeshes) if (!sts.has(id)) { m.removeFromParent(); stationMeshes.delete(id); }
  for (const [id, st] of sts) {
    let m = stationMeshes.get(id);
    if (!m) { m = stationModel(THREE, st.kind, st.length); stationsGroup.add(m); stationMeshes.set(id, m); }
    m.position.set(st.x, kindOf(st.kind).look === 'metro' ? view.drawnAt(st.x, st.z) : st.y, st.z);
    m.rotation.set(0, -st.heading, 0);
  }
  if (changed.length) {
    const sh = shapeGround(graph.edges().map(e => ({ samples: e.pts, ys: e.ys, kinds: e.kinds })));
    const box = changed.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const r = sh.reach + 0.5;
    view.setShaper(sh, [box[0] - r, box[1] - r, box[2] + r, box[3] + r]);
    // tunnel lines follow the drawn ground
    for (const [id, m] of trackMeshes) { const e = edges.get(id); m.tl.removeFromParent(); m.tl.geometry.dispose(); m.tl = tunnelLine(THREE, { samples: e.pts, kinds: e.kinds, groundAt: view.drawnAt, color: kindOf(e.kind).color }); tunnelsGroup.add(m.tl); }
  }
  tunnelsGroup.visible = state.showTunnels;
  renderLines();
}
function dropTrack(m) {
  m.group.removeFromParent(); m.group.traverse(o => o.geometry?.dispose());
  m.tl.removeFromParent(); m.tl.geometry.dispose();
}

// ------------------------------------------------------------------------------------------ the ghost
const GMAX = 6000;
const gGeo = new THREE.BufferGeometry();
gGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GMAX * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
gGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(GMAX * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
{ const idx = []; for (let i = 0; i + 1 < GMAX; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } gGeo.setIndex(idx); }
const ghost = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide }));
ghost.renderOrder = 10; ghost.frustumCulled = false; ghost.visible = false;
scene.add(ghost);
const GC = { ok: new THREE.Color('#6ad18a'), bad: new THREE.Color('#ffb44a'), bridge: new THREE.Color('#5ab0ff'), tunnel: new THREE.Color('#c58cff') };
function showGhost(r) {
  const s = r.samples, n = Math.min(GMAX, s.length);
  const P = gGeo.attributes.position.array, C = gGeo.attributes.color.array, w = 0.3;
  for (let i = 0; i < n; i++) {
    const p = s[i], y = r.profile.y[i] + 0.12, lx = -Math.sin(p.heading) * w, lz = Math.cos(p.heading) * w;
    P.set([p.x - lx, y, p.z - lz, p.x + lx, y, p.z + lz], i * 6);
    const k = r.profile.kind[i], c = !r.ok ? GC.bad : k === 'bridge' ? GC.bridge : k === 'tunnel' ? GC.tunnel : GC.ok;
    C.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
  }
  gGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  gGeo.attributes.position.needsUpdate = true; gGeo.attributes.color.needsUpdate = true;
  ghost.visible = n > 1;
}

// ------------------------------------------------------------------------------------------ readout
const len = tiles => { const m = tiles * 16; return m >= 1000 ? fmt(m / 1000, { decimals: 1 }) + ' km' : fmt(Math.round(m / 10) * 10, { decimals: 0 }) + ' m'; };
const money = v => '₡' + short(Math.round(v));
function splitLine(cost) {
  const l = cost.lengths, parts = [`Track <b>${len(l.ground)}</b>`];
  if (l.bridge > 0.01) parts.push(`Bridge <b>${len(l.bridge)}</b>`);
  if (l.tunnel > 0.01) parts.push(`Tunnel <b>${len(l.tunnel)}</b>`);
  parts.push(`<b>${money(cost.total)}</b>`);
  return parts.join(' · ');
}
function readout(title, line = '', why = '', mood = '') {
  $('ro-title').textContent = title;
  $('ro-line').innerHTML = line;
  $('ro-why').textContent = why; $('ro-why').hidden = !why;
  $('readout').className = 'tk-readout' + (mood ? ' ' + mood : '');
}
function idleReadout() {
  const tool = state.tool, K = kindOf(state.kind);
  const t = { look: ['Look around', 'Tap a track to see its height profile'], track: [`Lay ${K.name.toLowerCase()} track`, `Curves no tighter than ${fmt(K.minRadius * 16)} m · grade up to ${fmt(K.maxGrade * 100, { decimals: 1 })}%`], station: ['Place a station', `On straight ${K.name.toLowerCase()} track · platform ${len(K.stationLength)}`], line: ['Make a line', 'Tap stations in order, then Make line'], remove: ['Remove track', 'Tap a track to remove it (and its stations)'] }[tool];
  readout(t[0], t[1]);
}

// ------------------------------------------------------------------------------------------ laying track
let lay = null;
const sameTrack = (a, b) => (a === 'freight' ? 'regional' : a) === (b === 'freight' ? 'regional' : b);
const snapDist = () => Math.max(0.9, view.rig.dist / 90);
function startLay(pt) {
  const near = graph.nearest(pt.x, pt.z, snapDist(), e => sameTrack(e.kind, state.kind));
  const from = { x: pt.x, z: pt.z };
  let startY, branch = null;
  if (near) {
    const ends = near.node ? graph.ends(near.node) : [];
    if (near.node && ends.length === 1) {
      const n = graph.node(near.node), e = graph.edge(ends[0].edge);
      const away = ends[0].end === 'a' ? e.pts[0].heading : e.pts[e.pts.length - 1].heading + Math.PI;
      Object.assign(from, { x: n.x, z: n.z, heading: wrapPi(away + Math.PI) }); startY = n.y;
    } else { Object.assign(from, { x: near.x, z: near.z }); branch = near.heading; startY = near.y; }
  }
  lay = { from, startY, branch, result: null };
}
function updateLay(pt) {
  if (!lay || !pt) return;
  const from = { ...lay.from };
  const dir = Math.atan2(pt.z - from.z, pt.x - from.x);
  if (lay.branch != null) from.heading = Math.cos(lay.branch - dir) >= 0 ? lay.branch : wrapPi(lay.branch + Math.PI);
  let to = { x: pt.x, z: pt.z }, endY;
  const near = graph.nearest(pt.x, pt.z, snapDist(), e => sameTrack(e.kind, state.kind));
  if (near && Math.hypot(near.x - from.x, near.z - from.z) > 2) {
    const ends = near.node ? graph.ends(near.node) : [];
    if (near.node && ends.length === 1) {
      const n = graph.node(near.node), e = graph.edge(ends[0].edge);
      const away = ends[0].end === 'a' ? e.pts[0].heading : e.pts[e.pts.length - 1].heading + Math.PI;
      to = { x: n.x, z: n.z, heading: wrapPi(away) }; endY = n.y;
    } else {
      const approach = Math.atan2(near.z - from.z, near.x - from.x);
      to = { x: near.x, z: near.z, heading: Math.cos(near.heading - approach) >= 0 ? near.heading : wrapPi(near.heading + Math.PI) }; endY = near.y;
    }
    if (from.heading == null) from.heading = undefined;
  }
  const r = layTrack({ from, to, kind: state.kind, groundAt: T.heightAt, waterAt: T.waterAt, startY: lay.startY, endY });
  lay.result = r;
  if (!r.samples.length) { ghost.visible = false; return; }
  showGhost(r);
  readout(`${kindOf(state.kind).name} · ${len(r.plan.length)}`, splitLine(r.cost), r.ok ? '' : r.why, r.ok ? 'ok' : 'bad');
}
function commitLay() {
  const r = lay?.result;
  lay = null; ghost.visible = false;
  if (!r || !r.samples.length || r.plan.length < 1) { idleReadout(); return; }
  if (!r.ok) { toast(r.why); idleReadout(); return; }
  const id = graph.addTrack({ pieces: r.plan.pieces, ys: r.profile.y, kinds: r.profile.kind, kind: state.kind });
  const la = graph.lastAdd;
  if (la.refused.length) toast('Not joined: ' + la.refused.join('; '));
  else if (la.a === 'split' || la.b === 'split') toast('Branch laid with a switch');
  syncWorld(); runner.rebuild(); renderLines();
  select(id);
  readout(`Laid ${len(r.plan.length)} of ${kindOf(state.kind).name.toLowerCase()}`, splitLine(r.cost), '', 'ok');
}

// ------------------------------------------------------------------------------------------ taps
function tap(pt) {
  if (!pt) return;
  if (state.tool === 'station') {
    const near = graph.nearest(pt.x, pt.z, 1.5);
    if (!near) return toast('Tap on a track to put a station there');
    const e = graph.edge(near.edge), K = kindOf(e.kind);
    const name = NAMES[stationSeq % NAMES.length] + (stationSeq >= NAMES.length ? ' ' + (1 + Math.floor(stationSeq / NAMES.length)) : '');
    const res = graph.addStation({ edge: e.id, s: near.s, length: K.stationLength, name, kind: e.kind });
    if (!res.ok) return toast(res.why);
    stationSeq++; syncWorld(); runner.rebuild();
    toast(`${name} — ${K.name.toLowerCase()} station`);
  } else if (state.tool === 'line') {
    let best = null, bd = 3;
    for (const st of graph.stations()) { const d = Math.hypot(st.x - pt.x, st.z - pt.z); if (d < bd) { bd = d; best = st; } }
    if (!best) return toast('Tap a station');
    const i = state.picked.indexOf(best.id);
    if (i >= 0 && i === state.picked.length - 1) state.picked.pop(); else if (i < 0) state.picked.push(best.id); else return toast(`${best.name} is already on this line`);
    renderPicked();
  } else if (state.tool === 'remove') {
    const near = graph.nearest(pt.x, pt.z, 1.2);
    if (!near) return;
    graph.removeEdge(near.edge);
    if (state.selected === near.edge) select(null);
    syncWorld(); runner.rebuild(); renderLines();
    toast('Track removed');
  } else {
    const near = graph.nearest(pt.x, pt.z, 1.2);
    select(near ? near.edge : null);
  }
}

// ------------------------------------------------------------------------------------------ lines
function renderPicked() {
  const box = $('picked'); box.replaceChildren();
  for (const id of state.picked) { const s = document.createElement('span'); s.textContent = graph.station(id)?.name || '?'; box.append(s); }
  $('make-line').disabled = state.picked.length < 2;
  $('pick-hint').textContent = state.picked.length ? `${state.picked.length} picked` : 'Tap stations in order';
}
function renderLines() {
  const ul = $('line-list'); ul.replaceChildren();
  for (const l of runner.lines) {
    const li = document.createElement('li');
    const i = document.createElement('i'); i.style.background = l.color;
    const n = document.createElement('span'); n.textContent = l.name;
    const em = document.createElement('em'); em.textContent = `${l.trains} train${l.trains > 1 ? 's' : ''} · ${len(l.length)}${l.loop ? ' · loop' : ''}`;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Remove'; b.setAttribute('aria-label', 'Remove line ' + l.name);
    b.onclick = () => { runner.removeLine(l.id); renderLines(); };
    li.append(i, n, em, b); ul.append(li);
  }
}
$('make-line').onclick = () => {
  const first = graph.station(state.picked[0]);
  const line = createLine(graph, state.picked, { kind: first.kind, trains: 2 });
  if (!line.ok) return toast(line.why);
  runner.addLine(line);
  if (line.warnings.length) toast(line.warnings.join(' · '));
  else toast(`${line.name}: ${line.trains} trains${line.loop ? ', a loop' : ', out and back'}`);
  state.picked = []; renderPicked(); renderLines();
};
$('clear-pick').onclick = () => { state.picked = []; renderPicked(); };

// ------------------------------------------------------------------------------------------ profile strip
function select(edgeId) {
  state.selected = edgeId;
  const e = edgeId && graph.edge(edgeId);
  $('profile').hidden = !e;
  if (e) drawProfile(e);
}
function drawProfile(e) {
  const cv = $('pf-canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.clientWidth || 600, H = cv.clientHeight || 90;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const n = e.pts.length, L = e.length;
  const g = e.pts.map(p => T.heightAt(p.x, p.z)), wl = e.pts.map(p => T.waterAt(p.x, p.z));
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, g[i], e.ys[i]); hi = Math.max(hi, g[i], e.ys[i], wl[i] === false ? -Infinity : wl[i]); }
  lo -= 0.15; hi += 0.25;
  const X = s => 4 + (s / L) * (W - 8), Y = y => H - 4 - (y - lo) / (hi - lo) * (H - 18);
  // ground
  ctx.beginPath(); ctx.moveTo(X(0), H);
  for (let i = 0; i < n; i++) ctx.lineTo(X(e.pts[i].s), Y(g[i]));
  ctx.lineTo(X(L), H); ctx.closePath(); ctx.fillStyle = '#5c5038'; ctx.fill();
  ctx.strokeStyle = '#8a7a52'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(e.pts[i].s), Y(g[i])); ctx.stroke();
  // water
  ctx.fillStyle = 'rgba(47,127,174,0.85)';
  for (let i = 0; i + 1 < n; i++) if (wl[i] !== false) ctx.fillRect(X(e.pts[i].s), Y(wl[i]), X(e.pts[i + 1].s) - X(e.pts[i].s) + 0.5, Y(g[i]) - Y(wl[i]));
  // track by kind
  const col = { bridge: '#5ab0ff', tunnel: '#c58cff' };
  ctx.lineWidth = 3;
  for (let i = 0; i + 1 < n; i++) {
    ctx.strokeStyle = col[e.kinds[i]] || '#e8eef4';
    ctx.setLineDash(e.kinds[i] === 'tunnel' ? [5, 3] : []);
    ctx.beginPath(); ctx.moveTo(X(e.pts[i].s), Y(e.ys[i])); ctx.lineTo(X(e.pts[i + 1].s), Y(e.ys[i + 1])); ctx.stroke();
  }
  ctx.setLineDash([]);
  // bridge piers as ticks
  ctx.strokeStyle = 'rgba(90,176,255,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < n; i += 6) if (e.kinds[i] === 'bridge') { ctx.beginPath(); ctx.moveTo(X(e.pts[i].s), Y(e.ys[i])); ctx.lineTo(X(e.pts[i].s), Y(g[i])); ctx.stroke(); }
  const prof = { spans: spansOf(e) };
  const cost = trackCost(prof, kindOf(e.kind).cost);
  $('pf-title').innerHTML = `${kindOf(e.kind).name} · ${len(L)} — ${splitLine(cost)}`;
}
function spansOf(e) {
  const out = [];
  for (let i = 0; i < e.pts.length; i++) {
    const s0 = i ? (e.pts[i - 1].s + e.pts[i].s) / 2 : 0, s1 = i + 1 < e.pts.length ? (e.pts[i].s + e.pts[i + 1].s) / 2 : e.length;
    if (out.length && out[out.length - 1].kind === e.kinds[i]) out[out.length - 1].s1 = s1; else out.push({ kind: e.kinds[i], s0, s1 });
  }
  return out;
}
$('pf-close').onclick = () => select(null);

// ------------------------------------------------------------------------------------------ dock
function renderKinds() {
  const box = $('kinds'); box.replaceChildren();
  for (const k of TRACK_KINDS) {
    const K = kindOf(k), b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === state.kind)); b.setAttribute('aria-pressed', String(k === state.kind));
    const i = document.createElement('i'); i.style.background = K.color;
    const sm = document.createElement('small'); sm.textContent = fmt(K.speed) + ' km/h';
    b.append(i, document.createTextNode(K.name), sm);
    b.onclick = () => { state.kind = k; renderKinds(); idleReadout(); };
    box.append(b);
  }
}
function setTool(t) {
  state.tool = t;
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
  $('lines-panel').hidden = t !== 'line';
  $('kinds').hidden = t !== 'track';
  lay = null; ghost.visible = false;
  idleReadout();
  const hints = { look: 'Drag to move the map. Tap a track to see its height profile.', track: 'Drag on the ground to lay track. Start on a track end to continue it, on a track to branch off.', station: 'Tap straight track to put a station on it.', line: 'Tap stations in order, then Make line.', remove: 'Tap a track to remove it.' };
  $('hint').textContent = hints[t];
}
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => setTool(b.dataset.tool);
$('run').onclick = () => { state.running = !state.running; $('run').textContent = state.running ? 'Pause' : 'Run trains'; $('run').setAttribute('aria-pressed', String(state.running)); };
$('speed').onclick = () => { state.speed = state.speed === 1 ? 4 : state.speed === 4 ? 16 : 1; $('speed').textContent = '×' + state.speed; };
$('show-tunnels').onclick = () => { state.showTunnels = !state.showTunnels; tunnelsGroup.visible = state.showTunnels; $('show-tunnels').setAttribute('aria-pressed', String(state.showTunnels)); };
$('reset-demo').onclick = () => startOver(true);
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => ({ in: () => view.zoomBy(0.75), out: () => view.zoomBy(1.33), left: () => view.turnBy(-Math.PI / 8), right: () => view.turnBy(Math.PI / 8) })[b.dataset.cam]();
new ResizeObserver(() => stage.style.setProperty('--dock-h', $('dock').offsetHeight + 'px')).observe($('dock'));

// ------------------------------------------------------------------------------------------ pointers
const ptrs = new Map();
let mode = null, gesture = null, down = null, spaceHeld = false;
const cv = renderer.domElement;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { lay = null; ghost.visible = false; mode = 'gesture'; gesture = twoFinger(); idleReadout(); return; }
  if (ptrs.size > 2) return;
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (e.button === 1 || e.button === 2 || spaceHeld || state.tool !== 'track') mode = 'pan-or-tap';
  else { mode = 'lay'; const p = view.pick(e.clientX, e.clientY); if (p) startLay(p); else mode = 'pan-or-tap'; }
});
cv.addEventListener('pointermove', e => {
  const old = ptrs.get(e.pointerId);
  if (!old) return;
  const dx = e.clientX - old.x, dy = e.clientY - old.y;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mode === 'gesture' && ptrs.size >= 2) {
    const g = twoFinger();
    view.panBy(g.cx - gesture.cx, g.cy - gesture.cy);
    if (gesture.d > 10 && g.d > 10) view.zoomBy(gesture.d / g.d);
    view.turnBy(-wrapPi(g.a - gesture.a));
    gesture = g;
  } else if (mode === 'lay') {
    updateLay(view.pick(e.clientX, e.clientY));
  } else if (mode === 'pan-or-tap' || mode === 'pan') {
    if (mode === 'pan-or-tap' && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) mode = 'pan';
    if (mode === 'pan' && (state.tool === 'look' || e.buttons & 6 || spaceHeld || state.tool !== 'track')) view.panBy(dx, dy);
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (mode === 'gesture') { if (ptrs.size < 2) mode = ptrs.size ? 'done' : null; return; }
  if (mode === 'lay') commitLay();
  else if (mode === 'pan-or-tap' && e.type === 'pointerup') tap(view.pick(e.clientX, e.clientY));
  if (!ptrs.size) mode = null;
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
function twoFinger() {
  const [a, b] = [...ptrs.values()];
  return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
}
cv.addEventListener('wheel', e => { e.preventDefault(); view.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.code === 'Space') { spaceHeld = true; e.preventDefault(); }
  if (e.key === 'Escape' && lay) { lay = null; ghost.visible = false; mode = null; idleReadout(); }
  const t = { 1: 'look', 2: 'track', 3: 'station', 4: 'line', 5: 'remove' }[e.key];
  if (t) setTool(t);
  keys.add(e.code);
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') spaceHeld = false; });
function keyCamera(dt) {
  const v = 600 * dt;
  if (keys.has('KeyW') || keys.has('ArrowUp')) view.panBy(0, v);
  if (keys.has('KeyS') || keys.has('ArrowDown')) view.panBy(0, -v);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) view.panBy(v, 0);
  if (keys.has('KeyD') || keys.has('ArrowRight')) view.panBy(-v, 0);
  if (keys.has('KeyQ')) view.turnBy(-1.4 * dt);
  if (keys.has('KeyE')) view.turnBy(1.4 * dt);
  if (keys.has('KeyR')) view.tiltBy(0.8 * dt);
  if (keys.has('KeyF')) view.tiltBy(-0.8 * dt);
}

// ------------------------------------------------------------------------------------------ start
function startOver(demo) {
  for (const m of trackMeshes.values()) dropTrack(m);
  trackMeshes.clear();
  for (const m of stationMeshes.values()) m.removeFromParent();
  stationMeshes.clear();
  graph = createTrackGraph();
  runner = createRunner(graph, []);
  state.picked = []; renderPicked(); select(null);
  let lines = [];
  if (demo) ({ lines } = buildDemo(graph, T));
  for (const l of lines) runner.addLine(l);
  view.setShaper(null);
  syncWorld();
  // warm up: a few seconds so trains are spread along their lines
  runner.step(20);
}

renderKinds(); setTool('track'); renderPicked();
$('run').textContent = state.running ? 'Pause' : 'Run trains'; $('run').setAttribute('aria-pressed', String(state.running));
startOver(params.get('demo') !== '0');
if (innerWidth < 640) view.frame(42, 46, 62); else view.frame(58, 52, 115);

let last = performance.now(), frames = 0, fpsT = last, fps = 0;
const poses = [];
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  keyCamera(dt);
  if (state.running) runner.step(dt * state.speed);
  trains.update(runner.poses(poses));
  view.waterTex.offset.x = (now / 40000) % 1; view.waterTex.offset.y = (now / 55000) % 1;
  renderer.render(scene, camera);
  frames++; if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
$('loading').classList.add('gone');
idleReadout();

/** A 5 km serpentine (curves, river, ridge) as ONE track mesh: how many draws, how many triangles. */
function perfLine() {
  const t0 = performance.now();
  const pieces = [];
  let x = 6, z = 8, h = 0;
  const K = kindOf('regional');
  for (let k = 0; pieces.reduce((a, p) => a + (p.type === 'line' ? Math.hypot(p.x1 - p.x0, p.z1 - p.z0) : p.r * Math.abs(p.a1 - p.a0)), 0) < 312; k++) {
    const L = 96;
    pieces.push({ type: 'line', x0: x, z0: z, x1: x + Math.cos(h) * L, z1: z + Math.sin(h) * L });
    x += Math.cos(h) * L; z += Math.sin(h) * L;
    const dir = k % 2 ? -1 : 1, r = 9, cx = x - dir * r * Math.sin(h), cz = z + dir * r * Math.cos(h), a0 = h - dir * Math.PI / 2, a1 = a0 + dir * Math.PI;
    pieces.push({ type: 'arc', cx, cz, r, a0, a1, dir });
    x = cx + r * Math.cos(a1); z = cz + r * Math.sin(a1); h += dir * Math.PI;
  }
  const samples = sampleTrack(pieces);
  const prof = trackProfile(samples, { groundAt: T.heightAt, waterAt: T.waterAt, maxGrade: K.maxGrade });
  const g = trackMesh(THREE, { samples, ys: prof.y, kinds: prof.kind, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt });
  let tris = 0; g.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  const out = { tiles: samples.at(-1).s, km: samples.at(-1).s * 16 / 1000, draws: g.children.length, triangles: Math.round(tris), spans: [...new Set(prof.kind)], ms: Math.round(performance.now() - t0) };
  g.traverse(o => o.geometry?.dispose());
  return out;
}

window.__tk = {
  ready: true, T, view, get graph() { return graph; }, get runner() { return runner; }, state,
  lay(from, to, kind = state.kind) { state.kind = kind; lay = { from, startY: undefined, branch: null, result: null }; updateLay(to); return lay.result; },
  commit: commitLay, select, tool: setTool, perfLine, tap,
  stats: () => ({ fps: Math.round(fps), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, edges: graph.edges().length, stations: graph.stations().length, lines: runner.lines.length, trainDraws: trains.draws }),
};
head()?.setState?.(() => ({ kind: state.kind === 'regional' ? null : state.kind }));
