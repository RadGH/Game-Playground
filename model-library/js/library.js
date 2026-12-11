// Model Library page: a card per model in data/models.json, and a viewer (orbit, every clip, wireframe) with the
// model's numbers, the Codex reference sheet and the exact prompt that drew it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fmt } from '../../shared/format.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const cat = await (await fetch('data/models.json')).json();
const GROUPS = { goblins: 'Goblins', undead: 'Undead', orcs: 'Orcs', brutes: 'Brutes', humans: 'Humans', beastfolk: 'Beastfolk' };
const ROLES = { melee: 'melee', caster: 'caster', tank: 'shield / tank', archer: 'archer', brute: 'brute' };
let filter = 'all', current = null;

// ---------- grid ----------
function drawFilters() {
  const f = $('filters'); f.replaceChildren();
  for (const g of ['all', ...new Set(cat.models.map(m => m.group))]) {
    const b = el('button', g === filter ? 'on' : '', g === 'all' ? 'All' : GROUPS[g] || g);
    b.onclick = () => { filter = g; drawFilters(); drawGrid(); }; f.append(b);
  }
}
function drawGrid() {
  const grid = $('grid'); grid.replaceChildren();
  for (const m of cat.models.filter(m => filter === 'all' || m.group === filter)) {
    const c = el('button', 'card' + (current?.id === m.id ? ' on' : ''));
    if (m.status === 'ready') { const img = el('img'); img.src = `models/${m.id}.webp`; img.alt = ''; img.loading = 'lazy'; c.append(img); }
    else c.append(el('div', 'pending', 'Not built yet'));
    c.append(el('div', 'nm', m.name), el('div', 'sub', `${GROUPS[m.group] || m.group} · ${ROLES[m.role] || m.role}`));
    c.onclick = () => { select(m); if (innerWidth <= 1100) $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    grid.append(c);
  }
}

// ---------- viewer ----------
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2e36);
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2, 4, 3); scene.add(sun);
const floor = new THREE.GridHelper(6, 12, 0x5a6270, 0x3a404b); scene.add(floor);
const loader = new GLTFLoader();
let model = null, mixer = null, actions = {}, playing = null;
const clock = new THREE.Clock();

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (mixer) mixer.update(dt);
  if (model && $('turn').checked) model.rotation.y += dt * 0.4;
  controls.update(); renderer.render(scene, camera);
});
$('wire').onchange = () => model?.traverse(o => { if (o.isMesh) o.material.wireframe = $('wire').checked; });
$('grid-floor').onchange = () => { floor.visible = $('grid-floor').checked; };

function play(name) {
  if (!actions[name]) return;
  for (const a of Object.values(actions)) a.stop();
  actions[name].reset().play(); playing = name;
  for (const b of $('clips').children) b.classList.toggle('on', b.dataset.clip === name);
}

async function select(m) {
  current = m; drawGrid();
  $('detail').hidden = false; resize();
  const info = $('info'); info.replaceChildren(el('h2', null, m.name), el('p', 'tagline', `${GROUPS[m.group] || m.group} · ${ROLES[m.role] || m.role}`));
  if (model) { scene.remove(model); model = null; mixer = null; actions = {}; }
  $('clips').replaceChildren();
  if (m.status !== 'ready') { info.append(el('p', 'note', 'This model has not been built yet.')); return; }
  const gltf = await loader.loadAsync(`models/${m.id}.glb`);
  if (current !== m) return;
  model = gltf.scene; scene.add(model);
  let tris = 0; model.traverse(o => { if (o.isMesh) { tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; o.frustumCulled = false; } });
  mixer = new THREE.AnimationMixer(model);
  // measure the POSED body (skinned vertices), not the raw geometry: the rig's scale lives on the armature
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  model.position.y -= box.min.y;
  const fit = Math.max(size.y, size.x * 1.2);
  camera.position.set(0, fit * 0.6, fit * 2.6); controls.target.set(0, size.y * 0.5, 0); controls.update();
  floor.scale.setScalar(Math.max(1, fit / 2));
  for (const clip of gltf.animations) {
    actions[clip.name] = mixer.clipAction(clip);
    if (/^(death|hit|scream|roar)$/.test(clip.name)) { actions[clip.name].setLoop(THREE.LoopOnce); actions[clip.name].clampWhenFinished = true; }
    const b = el('button', null, clip.name); b.dataset.clip = clip.name; b.onclick = () => play(clip.name); $('clips').append(b);
  }
  play(actions.idle ? 'idle' : gltf.animations[0]?.name);

  const t = el('table');
  const row = (k, v) => { const tr = el('tr'); tr.append(el('td', null, k), el('td', null, v)); t.append(tr); };
  row('Height', `${fmt(m.height)} m`);
  row('Triangles', fmt(Math.round(tris)));
  if (m.bytes) row('File size', `${fmt(m.bytes / 1048576)} MB`);
  row('Animations', `${gltf.animations.length}: ${gltf.animations.map(a => a.name).join(', ')}`);
  if (m.credits) row('Meshy credits', fmt(m.credits));
  row('Bones', fmt(countBones(model)));
  info.append(el('p', 'note', 'Not used by any game yet. Ask the owner before putting it in one.'), t);
  if (m.fits?.length) { info.append(el('h3', null, 'Could stand in for')); const ul = el('ul'); for (const f of m.fits) ul.append(el('li', null, f)); info.append(ul); }
  info.append(el('h3', null, 'Reference sheet (Codex)'));
  const img = el('img', 'sheet'); img.src = `ref/${m.id}/turnaround.webp`; img.alt = `${m.name} reference sheet`; info.append(img);
  info.append(el('h3', null, 'Prompt'));
  try { info.append(el('pre', null, await (await fetch(`ref/${m.id}/prompt.txt`)).text())); } catch { info.append(el('pre', null, m.look)); }
  if (m.tasks) { info.append(el('h3', null, 'Meshy jobs')); info.append(el('pre', null, Object.entries(m.tasks).map(([k, v]) => `${k}: ${v}`).join('\n'))); }
}
function countBones(root) { let n = 0; root.traverse(o => { if (o.isBone) n++; }); return n; }

// ---------- views: Models | Recolours (js/recolours.js, named variants from data/recolours.json) ----------
let view = 'models', RC = null;
async function setView(v, variant) {
  view = v;
  for (const b of $('views').children) b.classList.toggle('on', b.dataset.view === v);
  $('models-view').hidden = v !== 'models'; $('filters').hidden = v !== 'models'; $('recolours-view').hidden = v !== 'recolours';
  const u = new URL(location.href); u.searchParams.set('view', v); if (v !== 'recolours') u.searchParams.delete('variant'); history.replaceState(null, '', u);
  if (v === 'recolours') { RC ??= await import('./recolours.js'); await RC.openRecolours(variant); }
}
for (const b of $('views').children) b.onclick = () => setView(b.dataset.view);

drawFilters(); drawGrid();
const q = new URLSearchParams(location.search);
if (q.get('view') === 'recolours') setView('recolours', q.get('variant'));
else { const first = cat.models.find(m => m.status === 'ready'); if (first) select(first); }
window.modelLibrary = {
  select: id => select(cat.models.find(m => m.id === id)), state: () => ({ view, current: current?.id, playing, clips: Object.keys(actions), recolours: RC?.recoloursState() }),
  view: setView, recolour: id => RC?.showRecolour(id),
};
