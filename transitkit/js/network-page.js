// Transit Kit — the signalled freight network page: the rail demo (rail-demo.js) on flat ground, its signals, blocks,
// stations and five freight trains running their schedules.
import * as THREE from 'three';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createTrackGraph } from './graph.js';
import { buildRailDemo } from './rail-demo.js';
import { createView } from './view.js';
import { trackMesh, stationModel } from './meshes.js';
import { createTrainLayer } from './trains.js';
import { createSignalLayer } from './signal-meshes.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const size = 112, res = 4, n = size * res + 1;
const H = new Float32Array(n * n).fill(0.96), W = new Float32Array(n * n).fill(NaN);
const T = { size, res, n, H, W, heightAt: () => 0.96, waterAt: () => false, lake: { level: -5 }, river: [] };
const view = createView($('stage'), T);
const graph = createTrackGraph();
const D = buildRailDemo(graph);
for (const e of graph.edges()) view.scene.add(trackMesh(THREE, { samples: e.pts, ys: e.ys, kinds: e.kinds, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt }));
for (const st of graph.stations()) { const m = stationModel(THREE, 'regional', st.length); m.position.set(st.x, st.y, st.z); m.rotation.set(0, -st.heading, 0); view.scene.add(m); }
const trains = createTrainLayer(THREE, view.scene);
const sig = createSignalLayer(THREE, view.scene, D.R);
const state = { run: true, speed: 1, blocks: params.get('blocks') !== '0' };
view.frame(56, 58, 95);

$('blocks').onclick = () => { state.blocks = !state.blocks; $('blocks').setAttribute('aria-pressed', String(state.blocks)); };
$('blocks').setAttribute('aria-pressed', String(state.blocks));
$('run').onclick = () => { state.run = !state.run; $('run').textContent = state.run ? 'Pause' : 'Run'; $('run').setAttribute('aria-pressed', String(state.run)); };
$('speed').onclick = () => { state.speed = state.speed === 1 ? 4 : state.speed === 4 ? 16 : 1; $('speed').textContent = '×' + state.speed; };
addEventListener('keydown', e => { if (e.code === 'KeyB') $('blocks').click(); if (e.code === 'KeyQ') view.turnBy(-0.12); if (e.code === 'KeyE') view.turnBy(0.12); if (e.code === 'KeyR') view.tiltBy(0.08); if (e.code === 'KeyF') view.tiltBy(-0.08); });
// camera: drag pans, wheel zooms, two fingers pinch / twist
const ptr = new Map();
const stage = $('stage');
stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
stage.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  if (ptr.size === 1) view.panBy(e.clientX - p.x, e.clientY - p.y);
  else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; const d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const [c, d] = [...ptr.values()]; const d1 = Math.hypot(c.x - d.x, c.y - d.y); if (d0 > 10 && d1 > 10) view.zoomBy(d0 / d1); return; }
  p.x = e.clientX; p.y = e.clientY;
});
const up = e => ptr.delete(e.pointerId);
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('wheel', e => { e.preventDefault(); view.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

const names = Object.fromEntries(graph.stations().map(s => [s.id, s.name]));
function panel() {
  const rows = D.ops.trains().map(t => {
    const what = t.state === 'run' ? `to ${names[t.next]} · ${Math.round(t.kmh)} km/h` : t.state === 'load' ? `at ${names[t.station]} · ${t.cargo}/${t.cap} loaded` : t.state === 'wait' ? `waiting at ${names[t.station] || 'a signal'}` : 'no way there';
    return `<li><i style="background:#c98a3a"></i><span>${t.name}</span><em>${what}</em></li>`;
  });
  $('train-list').innerHTML = `<div class="tk-lines-head"><span>Trains</span><span class="tk-dim">${D.R.signals().length} signals · ${D.R.blocks().length} blocks</span></div><ul class="tk-line-list">${rows.join('')}</ul>`;
  const c = D.ops.check();
  $('ro-line').innerHTML = `<b>${c.trips.reduce((a, b) => a + b, 0)}</b> trips done · ${c.collisions ? '<b>collision!</b>' : 'no two trains in a block'}`;
}
let last = performance.now(), pt = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state.run) D.ops.step(dt * state.speed);
  trains.update(D.ops.poses());
  sig.update(D.ops.signalState(), D.ops.blockState(), { showBlocks: state.blocks });
  if ((pt += dt) > 0.5) { pt = 0; panel(); }
  view.renderer.render(view.scene, view.camera);
  requestAnimationFrame(loop);
}
panel();
$('loading').classList.add('gone');
requestAnimationFrame(loop);
window.__tkn = { ready: true, graph, R: D.R, ops: D.ops, view, stats: () => ({ ...D.ops.check(), trains: D.ops.trains() }) };
