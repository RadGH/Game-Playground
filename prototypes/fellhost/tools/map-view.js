// Dev page for js/render/overworld-view.js: the map from a seed (?seed=1), a few made-up bands, click / tap to ride,
// WASD to steer, wheel / pinch to zoom. ?q=phone forces the phone quality, ?hour=21 the clock, ?zoom=140 the distance.
import * as THREE from 'three';
import { worldMap, terrainAt } from '../js/sim/overworld.js';
import { createOverworldView } from '../js/render/overworld-view.js';

const qs = new URLSearchParams(location.search);
const seed = +(qs.get('seed') || 1);
const quality = qs.get('q') || (Math.min(innerWidth, innerHeight) < 600 ? 'phone' : 'desktop');
const W = await fetch('../data/world.json').then(r => r.json());
const map = worldMap(seed, W);

const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'phone', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'phone' ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const stage = document.getElementById('stage');
stage.appendChild(renderer.domElement);
const fill = document.getElementById('ld-fill'), ldText = document.getElementById('ld-text');
const view = await createOverworldView({ renderer, map, W, quality, progress: (t, f) => { ldText.textContent = t; fill.style.width = Math.round(f * 100) + '%'; } });
stage.appendChild(view.labels);
document.getElementById('loading').remove();
view.resize(innerWidth, innerHeight);
addEventListener('resize', () => view.resize(innerWidth, innerHeight));
if (qs.get('zoom')) view.setZoom(+qs.get('zoom'));

// the made-up state: the player by the first town, one band per lair, one of them chasing
const home = map.towns[0];
const player = { x: home.x + 2, z: home.z + home.r + 5, tx: null, tz: null, moving: false };
// ?near=lake | north | marsh | town2 | cross (the first bridge / ford) starts somewhere else (for pictures)
const near = qs.get('near');
if (near === 'lake') Object.assign(player, { x: map.lake.x, z: map.lake.z + map.lake.r + 8 });
if (near === 'cross' && map.crossings?.[0]) Object.assign(player, { x: map.crossings[0].x + 4, z: map.crossings[0].z + 10 });
if (near === 'north') Object.assign(player, { x: 0, z: map.burntZ - 20 });
if (near === 'marsh' && map.marshes[0]) Object.assign(player, { x: map.marshes[0].x, z: map.marshes[0].z });
if (near && near.startsWith('town') && map.towns[+near.slice(4)]) { const t = map.towns[+near.slice(4)]; Object.assign(player, { x: t.x, z: t.z + t.r + 5 }); }
const parties = map.lairs.map((l, i) => {
  const b = W.bands[l.kind], count = Math.round(b.size[0] + (b.size[1] - b.size[0]) * ((i * 37) % 10) / 10);
  return { id: i + 1, kind: l.kind, x: l.x, z: l.z, gx: l.x, gz: l.z, count, label: `${b.short} ${count}`, color: b.color, mode: 'wander', lair: l };
});
// two bands near the start so the first picture has pieces and labels in it
if (parties[0]) Object.assign(parties[0], { x: player.x + 14, z: player.z - 10, mode: 'chase' });
if (parties[1]) Object.assign(parties[1], { x: player.x - 16, z: player.z + 6 });
let hour = +(qs.get('hour') || 10), day = 1;

const keys = new Set();
addEventListener('keydown', e => keys.add(e.key.toLowerCase()));
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
// tap / click to ride; tap a town to ride there
let down = null;
const pts = new Map();
renderer.domElement.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointermove', e => {
  if (pts.size === 2 && pts.has(e.pointerId)) {
    const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const [c, d] = [...pts.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
    if (d0 > 0 && d1 > 0) view.zoomBy(d0 / d1);
    down = null;
  }
});
const lift = e => { pts.delete(e.pointerId); };
renderer.domElement.addEventListener('pointercancel', lift);
renderer.domElement.addEventListener('pointerup', e => {
  lift(e);
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
  down = null;
  const town = view.pickTown(e.clientX, e.clientY);
  const t = town && map.towns.find(q => q.id === town);
  const p = t ? { x: t.x, z: t.z } : view.pick(e.clientX, e.clientY);
  if (!p) return;
  view.marker(p.x, p.z);
  player.tx = p.x; player.tz = p.z;
});
renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); view.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
document.getElementById('time').onclick = () => { hour = (hour + 1) % 24; };
document.getElementById('zin').onclick = () => view.zoomBy(0.75);
document.getElementById('zout').onclick = () => view.zoomBy(1.33);

const numbers = document.getElementById('numbers'), clock = document.getElementById('clock');
let last = performance.now(), fps = 60, n = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  // the player rides: keys steer (W = screen north), else toward the tap
  let dx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), dz = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
  if (dx || dz) { player.tx = null; }
  else if (player.tx != null) { dx = player.tx - player.x; dz = player.tz - player.z; if (Math.hypot(dx, dz) < 0.4) { player.tx = null; dx = dz = 0; } }
  const L = Math.hypot(dx, dz), sp = 9 * dt;
  player.moving = L > 0;
  if (L > 0) {
    const nx = player.x + dx / L * Math.min(sp, player.tx != null ? L : sp), nz = player.z + dz / L * Math.min(sp, player.tx != null ? L : sp);
    if (terrainAt(map, nx, nz) !== 'lake') { player.x = nx; player.z = nz; } else player.tx = null;
  }
  for (const p of parties) {
    let tx = p.gx, tz = p.gz;
    if (p.mode === 'chase') { tx = player.x; tz = player.z; }
    const ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
    if (dd < 1 && p.mode !== 'chase') { const a = Math.random() * Math.PI * 2; p.gx = p.lair.x + Math.cos(a) * 20; p.gz = p.lair.z + Math.sin(a) * 20; }
    const s = (p.mode === 'chase' ? 6 : 3) * dt;
    p.moving = dd > (p.mode === 'chase' ? 4 : 1);
    if (p.moving) { p.x += ddx / dd * s; p.z += ddz / dd * s; }
  }
  view.update(dt, { player, parties, hour, day });
  view.render();
  if ((n++ % 20) === 0) {
    const s = view.stats();
    numbers.textContent = `${quality} · ${s.draws} draws · ${Math.round(s.triangles / 1000)}k triangles · loaded in ${(s.load / 1000).toFixed(1)} s · ${Math.round(fps)} fps`;
    clock.textContent = `Day ${day}, ${String(hour).padStart(2, '0')}:00`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__view = view; window.__map = map;
window.__ready = true;
