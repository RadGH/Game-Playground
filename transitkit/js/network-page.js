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
import { shapeGround } from './profile.js';
import { makeForest } from '../../treekit/js/kit.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const size = 112, res = 4, n = size * res + 1;
// rolling farmland (R6: the old page stood on a flat green plane): a few soft swells, the track's own bed pressed in
const swell = (x, z) => 0.96 + 0.22 * Math.sin(x * 0.07 + 0.6) * Math.cos(z * 0.055 - 0.3) + 0.12 * Math.sin(x * 0.17 + z * 0.11) + 0.05 * Math.sin(x * 0.41 - z * 0.37);
const H = new Float32Array(n * n), W = new Float32Array(n * n).fill(NaN);
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = swell(i / res, j / res);
const T = { size, res, n, H, W, heightAt: swell, waterAt: () => false, lake: { level: -5 }, river: [] };
const view = createView($('stage'), T);
const graph = createTrackGraph();
const D = buildRailDemo(graph);
view.setShaper(shapeGround(graph.edges().map(e => ({ samples: e.pts, ys: e.ys, kinds: e.kinds }))));
for (const e of graph.edges()) view.scene.add(trackMesh(THREE, { samples: e.pts, ys: e.ys, kinds: e.kinds, kind: 'regional', groundAt: T.heightAt, waterAt: T.waterAt }));
for (const st of graph.stations()) { const m = stationModel(THREE, 'regional', st.length); m.position.set(st.x, st.y, st.z); m.rotation.set(0, -st.heading, 0); view.scene.add(m); }
const trains = createTrainLayer(THREE, view.scene);
// woodlots and hedgerow trees (Tree Kit), never within two tiles of a track or a station
(async () => {
  const pts = []; for (const e of graph.edges()) for (const p of e.pts) pts.push(p);
  for (const st of graph.stations()) pts.push(st);
  const clear = (x, z) => pts.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > 4.4);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const SPECIES = ['oak', 'maple', 'birch', 'oak', 'pine', 'spruce', 'beech'], list = [];
  for (let c = 0; c < 60; c++) {
    const cx = 4 + rnd() * (size - 8), cz = 4 + rnd() * (size - 8), r = 2 + rnd() * 5, k = 10 + Math.floor(rnd() * 24);
    for (let i = 0; i < k; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (x < 1 || z < 1 || x > size - 1 || z > size - 1 || !clear(x, z)) continue;
      list.push({ id: SPECIES[(c + (rnd() < 0.3 ? 1 : 0)) % SPECIES.length], x: x * 16, z: z * 16, y: view.drawnAt(x, z) * 16, rot: rnd() * 6.28, h: 11 + rnd() * 9 });
    }
  }
  try { const f = await makeForest(list, { quality: 'low', shadows: true, cell: 400, vary: 0.8 }); f.group.scale.setScalar(1 / 16); f.group.name = 'woodlots'; view.scene.add(f.group); window.__tkn.trees = list.length; }
  catch (err) { console.warn('Tree Kit trees failed', err); }
})();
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
