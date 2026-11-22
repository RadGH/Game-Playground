// fal test review page: dressing room (bodies + armour + weapons + clips), makers compared, costs.
import * as THREE from 'three';
import { createScene } from '../../js/scene.js';
import { createFalCharacter, loadCatalog, glb, CLIPS } from './fal.js';

const state = window.__fal = { ready: false, errors: [], character: null, stats: () => state.character?.stats() };
window.addEventListener('error', e => state.errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', e => state.errors.push(String(e.reason?.message || e.reason)));

const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const money = v => '$' + (Math.round(v * 100) / 100).toFixed(2);
const num = v => Math.round(v).toLocaleString('en-US');
const kbText = v => v >= 1024 ? (Math.round(v / 102.4) / 10) + ' MB' : v + ' KB';

const view = createScene($('stage'), { background: 0x1e2128 });
view.camera.position.set(0, 1.3, 3.6); view.controls.target.set(0, 0.9, 0); view.controls.update();

let cat, char = null, tab = 'dress';
const pick = { body: q.get('body') || 'male', clip: q.get('clip') || 'idle', set: q.get('set') || 'bare', worn: {} };
const makersGroup = new THREE.Group(); view.scene.add(makersGroup);

function chip(label, sub, on, onClick) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fl-chip' + (on ? ' on' : '');
  b.textContent = label;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); }
  b.addEventListener('click', onClick); return b;
}

function loading(text) { const l = $('loading'); l.textContent = text || ''; l.classList.toggle('done', !text); }

async function setBody(id) {
  loading('Loading the ' + (cat.bodies.find(b => b.id === id)?.name || id).toLowerCase() + '…');
  const c = await createFalCharacter(id);
  if (char) { view.scene.remove(char.group); view.removeTicker(char._tick); }
  char = state.character = c; pick.body = id;
  c._tick = dt => c.update(dt); view.addTicker(c._tick);
  view.scene.add(c.group);
  const h = c.def.id === 'goblin' ? 1.05 : 1.8;
  view.controls.target.set(0, h * 0.52, 0); view.camera.position.set(0, h * 0.72, h * 2.1); view.controls.update();
  c.play(pick.clip, 0);
  for (const [slot, id] of Object.entries(pick.worn)) await c.equip(slot, id);
  loading('');
  renderDress();
}

async function wear(slot, id) {
  if (id) pick.worn[slot] = id; else delete pick.worn[slot];
  pick.set = null;
  await char.equip(slot, id || null);
  renderDress();
}

async function wearSet(set) {
  pick.set = set;
  for (const s of ['head', 'chest', 'hands', 'legs', 'feet']) {
    const it = set === 'bare' ? null : cat.items.find(i => i.slot === s && i.set === set && i.files?.[pick.body]);
    if (it) pick.worn[s] = it.id; else delete pick.worn[s];
    await char.equip(s, it ? it.id : null);
  }
  renderDress();
}

function renderDress() {
  const body = $('d-body'); body.replaceChildren();
  for (const b of cat.bodies) body.append(chip(b.name, num(b.triangles) + ' triangles', b.id === pick.body, () => setBody(b.id)));
  const sets = $('d-sets'); sets.replaceChildren(chip('Bare', null, pick.set === 'bare', () => wearSet('bare')));
  for (const [id, name] of cat.sets) sets.append(chip(name, null, pick.set === id, () => wearSet(id)));
  const slots = $('d-slots'); slots.replaceChildren();
  for (const [slot, label] of cat.slots) {
    const items = cat.items.filter(i => i.slot === slot && (i.kind === 'held' || i.files?.[pick.body]));
    if (!items.length) continue;
    const row = document.createElement('div'); row.className = 'fl-slot';
    const name = document.createElement('span'); name.textContent = label;
    const chips = document.createElement('div'); chips.className = 'fl-chips';
    chips.append(chip('None', null, !pick.worn[slot], () => wear(slot, null)));
    for (const it of items) chips.append(chip(it.name, money(it.cost), pick.worn[slot] === it.id, () => wear(slot, it.id)));
    row.append(name, chips); slots.append(row);
  }
  const clips = $('d-clips'); clips.replaceChildren();
  for (const [key, , label] of CLIPS) clips.append(chip(label, null, pick.clip === key, () => { pick.clip = key; char.play(key); renderDress(); }));
  renderStats();
}

function renderStats() {
  if (!char) return;
  const s = char.stats();
  const worn = Object.values(pick.worn).map(id => cat.items.find(i => i.id === id)).filter(Boolean);
  const wornCost = worn.reduce((a, i) => a + i.cost, 0);
  const rows = [
    ['Triangles on screen', num(s.triangles)], ['Draw calls', s.draws], ['Bones', s.bones],
    ['Body cost', money(char.def.cost)], ['Worn pieces cost', money(wornCost)], ['This look in all', money(char.def.cost + wornCost)],
    ['Body file', kbText(char.def.kb)],
  ];
  const dl = $('d-stats'); dl.replaceChildren();
  for (const [k, v] of rows) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  const note = $('d-note'); note.textContent = char.def.note || ''; note.hidden = !char.def.note;
}

// ---- makers compared: the three raw results for the same man, side by side
const MAKERS = [
  { job: 'male-tripo', name: 'Tripo P1', file: 'models/male-tripo/model_mesh-model.glb', yaw: -Math.PI / 2 },
  { job: 'male-rodin', name: 'Rodin v2 (picked)', file: 'models/male-rodin/model_meshes.0-base_basic_shaded.glb', yaw: 0 },
  { job: 'male-hunyuan', name: 'Hunyuan3D v3 low poly', file: 'models/male-hunyuan/model_glb-model.glb', yaw: 0 },
];
let makersBuilt = false;
async function showMakers(spend) {
  if (!makersBuilt) {
    makersBuilt = true; loading('Loading the three makers…');
    const rows = [];
    for (const [i, m] of MAKERS.entries()) {
      const g = await glb(m.file);
      const o = g.scene.clone(true);
      let tris = 0;
      o.traverse(x => { if (x.isMesh) { const gg = x.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
      o.rotation.y = m.yaw;
      const box = new THREE.Box3().setFromObject(o); const size = box.getSize(new THREE.Vector3());
      const k = 1.8 / size.y; o.scale.setScalar(k);
      const box2 = new THREE.Box3().setFromObject(o); const c = box2.getCenter(new THREE.Vector3());
      o.position.set((i - 1) * 1.15 - c.x, -box2.min.y, -c.z);
      makersGroup.add(o);
      const job = spend.jobs.find(j => j.id === m.job);
      rows.push([m.name, money(job?.price || 0), num(tris), job ? Math.round(job.seconds) + ' s' : '—']);
    }
    const t = $('m-table'); t.replaceChildren();
    const head = t.createTHead().insertRow(); for (const h of ['Maker', 'Price', 'Triangles', 'Time']) { const th = document.createElement('th'); th.textContent = h; head.append(th); }
    const tb = t.createTBody(); for (const r of rows) { const tr = tb.insertRow(); for (const v of r) tr.insertCell().textContent = v; }
    loading('');
  }
  view.controls.target.set(0, 0.95, 0); view.camera.position.set(0, 1.25, 4.6); view.controls.update();
}

function renderCosts(spend) {
  $('c-total').textContent = `${spend.jobs.length} paid jobs, ${money(spend.total)} in all. A picture that held several items shares its price between them.`;
  const t = $('c-table'); t.replaceChildren();
  const head = t.createTHead().insertRow(); for (const h of ['Job', 'Maker', 'Price']) { const th = document.createElement('th'); th.textContent = h; head.append(th); }
  const tb = t.createTBody();
  for (const j of spend.jobs) { const tr = tb.insertRow(); tr.insertCell().textContent = j.note || j.id; tr.insertCell().textContent = j.endpoint.replace(/^fal-ai\//, ''); tr.insertCell().textContent = money(j.price); }
  const f = t.createTFoot().insertRow(); f.insertCell().textContent = 'Total'; f.insertCell(); f.insertCell().textContent = money(spend.total);
}

async function setTab(t, spend) {
  tab = t;
  for (const b of document.querySelectorAll('.fl-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === t));
  for (const p of document.querySelectorAll('.fl-pane')) p.classList.toggle('on', p.dataset.pane === t);
  makersGroup.visible = t === 'makers';
  if (char) char.group.visible = t !== 'makers';
  if (t === 'makers') await showMakers(spend);
  else if (char) { const h = char.def.id === 'goblin' ? 1.05 : 1.8; view.controls.target.set(0, h * 0.52, 0); view.camera.position.set(0, h * 0.72, h * 2.1); view.controls.update(); }
}

(async () => {
  try {
    cat = await loadCatalog();
    const spend = await fetch(new URL('../data/spend.json', import.meta.url)).then(r => r.json());
    for (const b of document.querySelectorAll('.fl-tabs button')) b.addEventListener('click', () => setTab(b.dataset.tab, spend));
    $('d-spin').addEventListener('change', e => view.setTurntable(e.target.checked ? 0.5 : 0));
    renderCosts(spend);
    if (!cat.bodies.some(b => b.id === pick.body)) pick.body = cat.bodies[0].id;
    await setBody(pick.body);
    if (q.get('set')) await wearSet(q.get('set'));
    for (const [slot] of cat.slots) { const id = q.get(slot); if (id) await wear(slot, id); }
    await setTab(q.get('tab') || 'dress', spend);
    setInterval(renderStats, 1000);
    state.ready = true;
  } catch (e) {
    state.errors.push(String(e.message || e)); loading('Could not load: ' + (e.message || e));
  }
})();
