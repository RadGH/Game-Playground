// Tree Kit example — the README's "Use it in another game" code, running. Uses ONLY js/kit.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTree, makeForest, createWind, QUALITY } from './kit.js';

const q = new URLSearchParams(location.search).get('q');
let quality = QUALITY[q] ? q : 'medium';

// ---- a plain three.js scene (your game has its own)
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9cc4e8'); scene.fog = new THREE.Fog('#b8d4ea', 160, 520);
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1200);
camera.position.set(0, 7, 46);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 12, -4); controls.maxPolarAngle = Math.PI * 0.49; controls.enableDamping = true;
scene.add(new THREE.HemisphereLight('#dfeeff', '#4a5a30', 1.35));
const sun = new THREE.DirectionalLight('#fff0d0', 2.6); sun.position.set(70, 110, 45); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.6;
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 400 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#6f8f45' }));
ground.receiveShadow = true; scene.add(ground);

// ---- the Tree Kit: one wind, three trees, a wood
const wind = createWind({ seed: 3, strength: 0.35, gust: 0.5 });
let made = [];
async function plant() {
  for (const m of made) m.userData?.dispose ? m.userData.dispose() : m.dispose?.();
  made = [];
  const oak = await makeTree('oak', { height: 21, seed: 4, quality, wind });
  const maple = await makeTree('autumn_maple', { height: 18, seed: 2, quality, wind });
  const spruce = await makeTree('spruce', { height: 26, seed: 7, quality, wind });
  oak.position.set(-18, 0, 2); maple.position.set(16, 0, 8); spruce.position.set(0, 0, -18);
  scene.add(oak, maple, spruce);
  // a ring of wood round the glade: [{ id, x, z, h, rot }] → instanced, one draw per species and look
  const list = [], mix = ['oak', 'birch', 'pine', 'spruce', 'beech', 'autumn_maple', 'poplar'];
  for (let i = 0; i < 200; i++) {
    const a = i * 2.39996, r = 62 + (i % 17) * 5.5;            // a ring round a 60 m glade
    list.push({ id: mix[i % mix.length], x: Math.cos(a) * r, z: Math.sin(a) * r, h: 18 + (i % 5) * 2.5, rot: i });
  }
  const wood = await makeForest(list, { quality, wind });
  scene.add(wood.group);
  made = [oak, maple, spruce, { dispose: () => wood.dispose() }];
  window.__tkx.forest = wood.stats;
}

// ---- the card
const seg = document.getElementById('quality');
function paintSeg() { for (const b of seg.children) { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.dataset.q === quality)); } }
seg.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.dataset.q === quality) return;
  quality = b.dataset.q; paintSeg(); window.__tkx.ready = false; await plant(); hudT = 0; window.__tkx.ready = true;
});
paintSeg();
const statsEl = document.getElementById('stats');
function stats() {
  const I = renderer.info.render;
  const rows = [['Quality', quality[0].toUpperCase() + quality.slice(1)], ['Draw calls', I.calls], ['Triangles', I.triangles.toLocaleString('en')], ['Frame rate', `${Math.round(fps)}/s`]];
  statsEl.textContent = '';
  for (const [a, b] of rows) { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; statsEl.append(dt, dd); }
}

window.__tkx = { ready: false, stats: () => ({ ...renderer.info.render, forest: window.__tkx.forest }) };
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let last = performance.now(), fps = 60, hudT = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  fps = fps * 0.9 + (1 / Math.max(dt, 1e-3)) * 0.1;
  wind.update(dt);                       // the one thing a game must tick
  controls.update();
  renderer.info.reset(); renderer.render(scene, camera);
  if ((hudT -= dt) <= 0) { hudT = 0.5; stats(); }   // counted per frame; dt is capped, so a slow device refreshes every few frames
});
await plant();
hudT = 0;   // the next frame shows the planted glade's numbers, not the empty one's
window.__tkx.ready = true;
