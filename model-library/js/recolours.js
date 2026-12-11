// Model Library — the Recolours view: every named variant in data/recolours.json standing next to its base body, so a
// colour can be judged before a game names it. Bodies are found the way the games find them: an Oathwild monster id
// through Dungeon Kit's monster loader (Model Library model, fal.ai body or critter), a Model Library id through
// Oathwild's library-mobs loader. The recolour itself is js/recolour.js — the same hook Deepmark draws with.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { recolourBody, recolourRgb, checkSpec } from './recolour.js';
import { createMonsterModels } from '../../dungeonkit/js/monsters3d.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const toHex = rgb => '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('');

let started = false, current = null, pair = [], token = 0;
let table, models, mobs, monsterNames, renderer, scene, camera, controls;
const clock = new THREE.Clock();
const M = createMonsterModels();
let libMobs = null;

async function makeBody(row) {
  if (row.monster) return M.make(row.monster);
  const lm = mobs.models[row.model] || {}, m = models.find(x => x.id === row.model);
  libMobs ??= import('../../prototypes/oathwild/js/client/render/library-mobs.js');
  const c = await (await libMobs).createLibraryBody({ model: row.model, height: m?.height || 1.8, clips: lm.clips || {}, weapon: lm.weapon || {} });
  c.play?.('idle', 0);
  return { group: c.group, update: dt => c.update?.(dt), height: m?.height || 1.8 };
}
const baseName = row => row.monster ? (monsterNames[row.monster] || row.monster) : (models.find(m => m.id === row.model)?.name || row.model);

/** Little strip: a few painted colours (leather, rust, bone, moss, grey) before → after. */
function swatches(spec) {
  const wrap = el('div', 'rc-swatches');
  for (const c of [[0.08, 0.05, 0.03], [0.45, 0.22, 0.08], [0.85, 0.8, 0.65], [0.2, 0.35, 0.12], [0.4, 0.4, 0.42]]) {
    const s = el('span', 'rc-sw'); s.style.background = `linear-gradient(90deg, ${toHex(c)} 50%, ${toHex(recolourRgb(c, spec))} 50%)`; wrap.append(s);
  }
  return wrap;
}

function drawList() {
  const list = $('rc-list'); list.replaceChildren();
  for (const [id, row] of Object.entries(table.variants)) {
    const c = el('button', 'card rc-card' + (current === id ? ' on' : ''));
    c.dataset.id = id;
    const chip = el('span', 'rc-chip'); chip.style.background = row.recolour.hue;
    const nm = el('div', 'nm'); nm.append(chip, document.createTextNode(row.name));
    c.append(nm, el('div', 'sub', `on ${baseName(row)}`), swatches(row.recolour));
    c.onclick = () => { show(id); if (innerWidth <= 1100) $('rc-stage').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    list.append(c);
  }
}

function setup() {
  const canvas = $('rc-stage');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2e36);
  camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  controls = new OrbitControls(camera, canvas); controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2, 4, 3); scene.add(sun);
  scene.add(new THREE.GridHelper(12, 24, 0x5a6270, 0x3a404b));
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas);
  renderer.setAnimationLoop(() => {
    if (!canvas.clientWidth) return;
    const dt = clock.getDelta();
    for (const p of pair) p.update?.(dt);
    controls.update(); renderer.render(scene, camera);
  });
}

async function show(id) {
  const row = table.variants[id]; if (!row) return;
  current = id; drawList();
  const my = ++token;
  for (const p of pair) scene.remove(p.group);
  pair = [];
  const info = $('rc-info');
  info.replaceChildren(el('h2', null, row.name), el('p', 'tagline', `${id} · on ${baseName(row)}${row.from ? ` · mirrors ${row.from}` : ''}`), el('p', 'muted', 'Loading both bodies…'));
  const [base, rc] = await Promise.all([makeBody(row), makeBody(row)]).catch(e => { console.warn('recolour review', id, e); return [null, null]; });
  if (my !== token) return;
  info.querySelector('.muted')?.remove();
  if (!base || !rc) { info.append(el('p', 'note', 'This body did not load.')); return; }
  const n = recolourBody(rc.group, row.recolour);
  // side by side: the base on the left, the variant on the right, spaced by the body's size
  for (const g of [base.group, rc.group]) g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(base.group, true), size = box.getSize(new THREE.Vector3());
  const gap = Math.max(size.x, size.z, 0.8) * 0.75 + 0.4;
  base.group.position.x = -gap; rc.group.position.x = gap;
  scene.add(base.group, rc.group); pair = [base, rc];
  const fit = Math.max(size.y, gap * 2.6);
  camera.position.set(0, fit * 0.55, fit * 2.3); controls.target.set(0, size.y * 0.5, 0); controls.update();

  const S = row.recolour, t = el('table');
  const tr = (k, v) => { const r = el('tr'); r.append(el('td', null, k), el('td', null, v)); t.append(r); };
  tr('Left / right', `${baseName(row)} / ${row.name}`);
  tr('Colour', S.hue); tr('Mix', String(S.mix ?? 0.9)); tr('Saturation ×', String(S.sat ?? 1)); tr('Brightness ×', String(S.val ?? 1));
  if (S.lift) tr('Dark lifted to', String(S.lift));
  tr('Materials recoloured', String(n));
  const bad = checkSpec(S);
  tr('Painter\'s rule', bad.length ? bad.join('; ') : 'passes: no new black');
  info.append(t, el('h3', null, 'Before → after'), swatches(S),
    el('h3', null, 'Use it in a game'),
    el('pre', null, row.monster
      ? `// any body: recolourBody(group, '${id}') after loadRecolours()\n// Dungeon Kit: createMonsterModels().make('${id}')\n// Oathwild-rules row: "recolour": ${JSON.stringify(S)}`
      : `// any body: recolourBody(group, '${id}') after loadRecolours()\n// Model Library body: createLibraryBody({ model: '${row.model}', … })`));
}

/** Open the Recolours view (first time: load the table and the catalogs, build the viewer). */
export async function openRecolours(initial) {
  if (!started) {
    started = true;
    const OW = new URL('../../prototypes/oathwild/data/', import.meta.url);
    const [t, cat, lm, mon] = await Promise.all([
      fetch(new URL('../data/recolours.json', import.meta.url)).then(r => r.json()),
      fetch(new URL('../data/models.json', import.meta.url)).then(r => r.json()),
      fetch(new URL('library-mobs.json', OW)).then(r => r.json()),
      fetch(new URL('monsters.json', OW)).then(r => r.json()),
    ]);
    table = t; models = cat.models; mobs = lm;
    monsterNames = Object.fromEntries(Object.entries(mon.monsters).map(([k, v]) => [k, v.name]));
    setup(); drawList();
  }
  const id = initial && table.variants[initial] ? initial : current || Object.keys(table.variants)[0];
  await show(id);
}
export const recoloursState = () => ({ current, loaded: pair.length, variants: table ? Object.keys(table.variants).length : 0 });
export const showRecolour = show;
