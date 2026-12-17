// Item icons from Tabard (R2.8, 2026-12-16; lessons rule 20: icons drawn from the model the item puts on a body):
//   1. the Icon Kit's pre-rendered Tabard picture of that piece, when it has one (iconkit/data/items.json `render:
//      'tabard'`, its `tabard` list names the piece) — painted, lit and framed the same way for every game;
//   2. else weapons and off-hand pieces: the Tabard prop itself (its own .glb, or the fal weapon Tabard wears), laid on
//      the diagonal (a shield face-on);
//   3. else worn pieces (head / chest / legs / feet): a plain Tabard body wearing that piece over plain clothes, framed on
//      it (the helm close-up, the torso, the legs, the boots).
// Which Tabard piece an item is: hd-map.js tabardWear on the item's `look` (the same table the hero is dressed by, so the
// icon is the thing you see worn). R5 (2026-12-16): every piece is drawn ONCE ahead (tools/item-icons.mjs → img/items/
// <base>.webp, listed in data/item-icons.json) so a bag shows real pictures the moment it opens; this code draws only a
// piece nothing has baked (or the bake tool itself). A trinket is the Icon Kit's painted picture of what it does (its
// spell, its change, its legendary effect) or of its jewellery (js/ui/pictures.js trinketPicture).
// One small renderer of our own, one icon at a time with a breath between them (the bag never stalls), cached by base id.
//
//   renderItemIcon(data, item, { size }) → Promise<url | null>
//   itemIconUrl(data, item) → url | null                     (cached now, else starts the render and returns null)
//   paintItemIcons(root, data)                               (swaps each [data-icon-base] element's svg for its icon
//                                                             as soon as it is ready; the tinted svg stays until then)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { baseOf } from '../sim/items.js';
import { tabardWear } from './hd-map.js';
import { trinketPicture } from '../ui/pictures.js';

// the baked pictures (tools/item-icons.mjs): base id → url, fetched once
const BAKED = fetch(new URL('../../data/item-icons.json', import.meta.url)).then(r => (r.ok ? r.json() : { icons: {} })).catch(() => ({ icons: {} }))
  .then(j => new Map(Object.entries(j.icons || {}).map(([id, v]) => [id, new URL('../../' + v.file, import.meta.url).href])));
let baked = null; BAKED.then(m => { baked = m; });
/** The ready picture of a base without drawing anything: a trinket's painting, a baked picture — or null. */
function readyUrl(b) { return trinketPicture(b) || baked?.get(b.id) || null; }

const PX = 128;
const cache = new Map();           // base id → Promise<url>
const ready = new Map();           // base id → url
const queue = [];
let busy = false;
const SLOT_OF = { weapon: 'mainhand', offhand: 'offhand', armour: 'armour' };
// plain clothes under the one piece shown (Tabard's own underwear: nobody is bare)
const PLAIN = { chest: 'tunic_wanderer', legs: 'leggings_wanderer', feet: 'shoes_wanderer' };
// bones to aim at, how far round them to show (× the body's height), from which side
const FRAMES = {
  head: { bones: ['Head'], lift: 0.02, radius: 0.13, yaw: 0.35, pitch: 0.12 },
  chest: { bones: ['spine_03'], lift: -0.03, radius: 0.2, yaw: 0.3, pitch: 0.05 },
  legs: { bones: ['calf_l', 'calf_r'], lift: 0.06, radius: 0.24, yaw: 0.45, pitch: 0.05 },
  feet: { bones: ['foot_l', 'foot_r'], lift: 0.02, radius: 0.11, yaw: 0.7, pitch: 0.3 },
  // R3: an armour set is the whole outfit (helm to boots) framed from the chest up; bracers on the forearm
  armour: { bones: ['Head', 'spine_02'], lift: -0.02, radius: 0.27, yaw: 0.35, pitch: 0.08 },
  bracers: { bones: ['lowerarm_l', 'hand_l'], lift: 0, radius: 0.1, yaw: 1.2, pitch: 0.15 },
};
const PROPS = id => new URL(`../../../../avatar-3d/tabard/models/props/${id}.glb`, import.meta.url).href;

let K = null;
/** The Tabard runtime, its data, the hero tables (hd.js) and the Icon Kit's picture list — loaded once. */
function kit() {
  if (!K) K = (async () => {
    const [hd, T, ik] = await Promise.all([import('./hd.js'), import('../../../../avatar-3d/tabard/js/tabard.js'),
      fetch(new URL('../../../../iconkit/data/items.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).catch(() => null)]);
    const hk = await hd.loadHdKit(), D = await T.loadTabardData();
    const pics = new Map();
    for (const rec of ik?.items || []) if (rec.render === 'tabard' && rec.small && rec.tabard?.length) pics.set(rec.tabard[0], new URL('../../../../iconkit/' + (rec.file || rec.small), import.meta.url).href);
    return { H: hk?.H, D, T, pics };
  })();
  return K;
}

let R = null;
function stage() {
  if (R) return R;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = PX;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1); renderer.setSize(PX, PX, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.4));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6); key.position.set(-2.5, 4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.6); rim.position.set(3, 2.5, -4); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffc89a, 0.5); fill.position.set(3, 0.5, 3); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 100);
  R = { canvas, renderer, scene, camera };
  return R;
}
const _v = new THREE.Vector3(), _box = new THREE.Box3();
function aim(camera, target, radius, yaw = 0.35, pitch = 0.12) {
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2);
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.near = Math.max(0.01, dist - radius * 4); camera.far = dist + radius * 6;
  camera.lookAt(target); camera.updateProjectionMatrix();
}
/** Draw the stage into a PNG object URL (async encode: toBlob, never toDataURL on the frame). */
function shoot() {
  const { renderer, scene, camera, canvas } = stage();
  renderer.clear(); renderer.render(scene, camera);
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = PX * 0.05; g.shadowOffsetY = PX * 0.02;
  g.drawImage(canvas, 0, 0);
  return new Promise(res => c.toBlob(b => res(b ? URL.createObjectURL(b) : c.toDataURL('image/png')), 'image/png'));
}

const loader = new GLTFLoader();
/** A Tabard hand piece's own model: its prop .glb (the first, for a piece made of several), or the fal weapon it is. */
async function propModel(D, id) {
  let it = D.items.items[id]; if (!it) return null;
  if (it.offOf) it = D.items.items[it.offOf] || it;             // a second blade: the main-hand piece it mirrors
  const fi = it.fal && D.fal?.items?.[it.fal];
  const url = fi ? new URL('../../../../avatar-3d/fal/' + fi.file, import.meta.url).href
    : it.attach ? new URL(`../../../../avatar-3d/tabard/models/props/${[].concat(it.attach)[0]}.glb`, import.meta.url).href : null;
  if (!url) return null;
  const g = await loader.loadAsync(url);
  return g.scene;
}

async function draw(b) {
  const { H, D, T, pics } = await kit();
  if (!H) return null;
  let slot = SLOT_OF[b.slot]; if (!slot) return null;                   // a trinket: no Tabard piece (its painting: pictures.js)
  const worn = tabardWear(H, b.look || {}), ids = worn.items;
  // R3 off hands: a focus / censer at the hip is the Tabard prop itself; bracers are a worn piece
  if (slot === 'offhand' && worn.hip) return drawProp(await loader.loadAsync(PROPS(worn.hip)).then(g => g.scene).catch(() => null), { upright: true });
  if (slot === 'offhand' && b.look?.bracers) {
    // R5: bracers are their own painted piece (Tabard props/<attach>.glb), drawn alone — not a sleeve with a cuff on it
    const att = [].concat(H.items[b.look.bracers.id]?.attach || [])[0];
    if (att) { const m = await loader.loadAsync(PROPS(att)).then(g => g.scene).catch(() => null); if (m) return drawProp(m, { upright: true }); }
    slot = 'bracers';
  }
  const id = slot === 'armour' ? ids.find(x => H.items[x]?.slot === 'chest') : ids.find(x => H.items[x]?.slot === slot);
  if (!id) return null;
  if (pics.has(id) && slot !== 'armour') return pics.get(id);            // the Icon Kit's painted Tabard picture
  const { scene, camera } = stage();
  if (slot === 'mainhand' || slot === 'offhand') {
    const m = await propModel(D, id).catch(() => null);
    if (!m) return null;
    const group = new THREE.Group(); group.add(m);
    // weapons lie on the diagonal pointing up-right (a prop file runs its length along +y); a shield shows its face
    const shield = slot === 'offhand' && !D.items.items[id]?.offOf;
    if (shield) {
      // R5: face-on whatever the file's axes — its thinnest side toward the camera (a kite shield showed its rim)
      _box.setFromObject(m); const sz = _box.getSize(new THREE.Vector3());
      const thin = sz.x <= sz.y && sz.x <= sz.z ? 'x' : sz.y <= sz.z ? 'y' : 'z';
      group.rotation.set(thin === 'y' ? Math.PI / 2 : 0, thin === 'x' ? -Math.PI / 2 : 0, 0);
    } else group.rotation.set(0, 0, -Math.PI * 0.25);
    scene.add(group); group.updateMatrixWorld(true);
    _box.setFromObject(group);
    const c = _box.getCenter(new THREE.Vector3()), s = _box.getSize(new THREE.Vector3());
    aim(camera, c, Math.max(s.x, s.y, s.z) * (shield ? 0.56 : 0.5), 0.25, 0.1);
    try { return await shoot(); } finally { scene.remove(group); group.traverse(o => { o.geometry?.dispose?.(); }); }
  }
  // a worn piece on a plain Tabard body (bald, so a helm is seen whole); an armour set: all of it
  const items = slot === 'armour' ? ids.filter(x => !['mainhand', 'offhand'].includes(H.items[x]?.slot)) : Object.entries(PLAIN).filter(([s]) => s !== slot).map(([, x]) => x).concat(id);
  const actor = await T.createTabard({ body: 'male', items, clip: 'idle', calm: 0.4, look: { hair: { id: 'bald' }, facialHair: { id: 'none' } }, texSize: 512 });
  try {
    scene.add(actor.group);
    for (let i = 0; i < 4; i++) actor.update(0.15);
    actor.group.updateMatrixWorld(true);
    _box.setFromObject(actor.group); const Hgt = Math.max(1, _box.max.y - _box.min.y);
    const F = FRAMES[slot] || FRAMES.chest, target = new THREE.Vector3(); let n = 0;
    for (const name of F.bones) { const bone = actor.bones?.[name]; if (bone) { bone.getWorldPosition(_v); target.add(_v); n++; } }
    if (n) target.multiplyScalar(1 / n); else target.set(0, Hgt * 0.6, 0);
    target.y += Hgt * F.lift;
    aim(camera, target, Hgt * F.radius, F.yaw, F.pitch ?? 0.12);
    return await shoot();
  } finally { scene.remove(actor.group); actor.dispose(); }
}

/** A prop on its own (a hip focus, a censer): upright, framed whole. */
async function drawProp(m, { upright = false } = {}) {
  if (!m) return null;
  const { scene, camera } = stage();
  const group = new THREE.Group(); group.add(m);
  group.rotation.set(0, upright ? 0.6 : 0, upright ? 0 : -Math.PI * 0.25);
  scene.add(group); group.updateMatrixWorld(true);
  _box.setFromObject(group);
  const c = _box.getCenter(new THREE.Vector3()), s = _box.getSize(new THREE.Vector3());
  aim(camera, c, Math.max(s.x, s.y, s.z) * 0.56, 0.25, 0.12);
  try { return await shoot(); } finally { scene.remove(group); }
}

/** R10: a Tabard prop's own picture on the diagonal (a road weapon: tools/item-icons.mjs bakes img/items/road-<id>.webp). */
export async function renderPropIcon(propId) {
  const m = await loader.loadAsync(PROPS(propId)).then(g => g.scene).catch(() => null);
  return drawProp(m);
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 120 }) : setTimeout(r, 30)));   // one icon per breath
      try { const url = await draw(job.b); if (url) ready.set(job.b.id, url); job.res(url); } catch (e) { console.warn('wyrmroad: icon failed', job.b.id, e?.message); job.res(null); }
    }
  } finally { busy = false; }
}

/** The icon of an item's base, drawn from the Tabard piece it puts on a body. Cached by base id. fresh: draw it even
 * when a baked picture exists (the bake tool). */
export function renderItemIcon(data, item, { size = PX, fresh = false } = {}) {
  const b = baseOf(data.items, item);
  if (!b) return Promise.resolve(null);
  if (!fresh) { const now = readyUrl(b); if (now) return Promise.resolve(now); if (!baked) return BAKED.then(() => renderItemIcon(data, item, { size })); }
  else if (b.slot === 'trinket') return Promise.resolve(trinketPicture(b));
  if (!cache.has(b.id)) cache.set(b.id, new Promise(res => { queue.push({ b, res, size }); pump(); }));
  return cache.get(b.id);
}
/** Cached URL now, or null (and the drawing starts). */
export function itemIconUrl(data, item) {
  const b = baseOf(data.items, item); if (!b) return null;
  const now = readyUrl(b); if (now) return now;
  if (ready.has(b.id)) return ready.get(b.id);
  renderItemIcon(data, item);
  return null;
}
/** An <img> for an item when its icon is ready, else '' (and the drawing starts) — for one-off markup like toasts. */
export function itemIconHtml(data, item, px = 28) {
  const url = itemIconUrl(data, item);
  return url ? `<img class="wr-item-icon" src="${url}" width="${px}" height="${px}" alt="" decoding="async">` : '';
}
/** Swap the tinted svg in every [data-icon-base] element under root for the drawn icon (now, or when it is ready). */
export function paintItemIcons(root, data) {
  if (!root) return;
  for (const el of root.querySelectorAll('[data-icon-base]')) {
    const item = { base: el.dataset.iconBase, rarity: 'common', bonus: [] };
    const px = +(el.dataset.iconPx || 44);
    const put = url => {
      if (!url || !el.isConnected) return;
      const svg = el.querySelector('svg.ic'); if (!svg) return;
      const img = document.createElement('img'); img.className = 'wr-item-icon'; img.src = url; img.width = px; img.height = px; img.alt = ''; img.decoding = 'async';
      svg.replaceWith(img);
    };
    const now = itemIconUrl(data, item);
    if (now) put(now); else renderItemIcon(data, item).then(put);
  }
}
