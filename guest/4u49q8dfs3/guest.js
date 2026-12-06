// Guest character page (unlisted): a friend's hand-made model on our Tabard animation library.
//
// His file is skinned to an exact copy of the Tabard man's skeleton: the same 65 bones, the same rest turns and the
// same bind matrices (measured: the largest difference is 0.000002). So nothing needs retargeting. A Tabard man is the
// DRIVER here. He plays every clip with all of Tabard's runtime work (the extra clips, the weapon idles, aiming, off-hand
// IK, calm posture), and each frame his bones' local turns and places are copied onto the guest's bones one for one.
// Held items are cloned from the Tabard man's holders onto the guest's same bones, so they sit where our grip
// offsets put them. That is the wrist the artist warned about. "Grip moved to his visible hand" slides them up the hand
// bone by the measured distance between his drawn fist and ours.
//
// window.__guest = { ready, errors, play(name), hold(id), state, measure(), clipList() } for tests/friend-model.mjs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTabard, loadTabardData, itemPropKeys, CLIP_NAMES } from '../../avatar-3d/tabard/js/tabard.js';
import { addAnims } from '../../avatar-3d/tabard/js/anims-extra.js';
import { EXTRA, GROUP_ORDER, LIBRARY_GROUPS, attacksFor } from '../../avatar-3d/tabard/js/anims-catalog.js';
import { applyTextureFilter, markPainted } from '../../shared/texfilter.js';

const $ = s => document.querySelector(s);
const errors = [];
addEventListener('error', e => errors.push(String(e.message || e)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.message || e.reason)));
const G = window.__guest = { ready: false, errors };

// ------------------------------------------------------------------------------------------------ stage
const stageEl = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);   // the stage's own gradient shows behind
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
camera.position.set(0.9, 1.7, 4.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.95, 0); controls.enableDamping = true; controls.minDistance = 0.8; controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI * 0.53; controls.update();

scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3328, 1.25));
const key = new THREE.DirectionalLight(0xfff1dc, 2.4); key.position.set(2.2, 4.5, 3); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -0.5, near: 0.5, far: 12 });
key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02; scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc0ff, 1.1); rim.position.set(-3, 2.5, -3); scene.add(rim);
scene.add(new THREE.AmbientLight(0xfff4e6, 0.35));

const turntable = new THREE.Group(); scene.add(turntable);
{ // the round stage: a dark disc with a gold rim
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.95, 0.08, 64), new THREE.MeshLambertMaterial({ color: 0x2a2f3c }));
  disc.position.y = -0.04; disc.receiveShadow = true; turntable.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.012, 6, 96), new THREE.MeshBasicMaterial({ color: 0xb8913f }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.002; turntable.add(ring);
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0x3c4356 }));
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.003; turntable.add(inner);
}

function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h);
  camera.fov = camera.aspect < 0.8 ? 40 : 32; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stageEl); resize();

// ------------------------------------------------------------------------------------------------ the two characters
const D = await loadTabardData();
const DRESS = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const t = await createTabard({ body: 'male', items: DRESS, clip: 'idle', calm: 0.6, texSize: 1024 });
const x = await addAnims(t);
t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
turntable.add(t.group);

const gltf = await new GLTFLoader().loadAsync(new URL('other-character.glb', import.meta.url).href);
const guest = gltf.scene; guest.name = 'guest';
const gBones = {}; let gMesh = null;
guest.traverse(o => {
  if (o.isBone) gBones[o.name] = o;
  if (o.isSkinnedMesh) {
    gMesh = o; o.frustumCulled = false; o.castShadow = true;
    const src = o.material;
    // his file asks for see-through blending on the whole body; a cut-out keeps any holes and draws in order
    o.material = new THREE.MeshLambertMaterial({ map: src.map, alphaTest: 0.5, side: THREE.DoubleSide });
    o.material.map.colorSpace = THREE.SRGBColorSpace; markPainted(o.material.map);
  }
});
applyTextureFilter(guest);
turntable.add(guest);
const ownMixer = new THREE.AnimationMixer(guest);
const ownClip = gltf.animations[0];

// ------------------------------------------------------------------------------------------------ measurements
const tBody = (() => { let b = null; t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') b = o; }); return b; })();
/** For each vertex: the bone with the largest weight. */
function domBones(mesh) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = [];
  for (let i = 0; i < si.count; i++) { let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } out.push(mesh.skeleton.bones[bi].name); }
  return out;
}
const restPos = (mesh, i) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);
const handNames = s => new RegExp(`^(hand|thumb|index|middle|ring|pinky)_.*${s}$|^hand_${s}$`);
function handInfo(mesh, side) {
  const dom = domBones(mesh), re = handNames(side), c = new THREE.Vector3(); let n = 0, reach = 0;
  dom.forEach((b, i) => { if (re.test(b)) { const p = restPos(mesh, i); c.add(p); n++; reach = Math.max(reach, Math.abs(p.x)); } });
  return { centre: c.divideScalar(Math.max(1, n)), reach };
}
const wristX = Math.abs(new THREE.Vector3().setFromMatrixPosition(gMesh.skeleton.boneInverses[gMesh.skeleton.bones.findIndex(b => b.name === 'hand_r')].clone().invert()).x);
const gHand = handInfo(gMesh, 'r'), tHand = handInfo(tBody, 'r');
const gripShift = Math.abs(gHand.centre.x) - Math.abs(tHand.centre.x);   // how much further out his fist is drawn (m)
const usedBones = new Set(domBones(gMesh));
const tris = gMesh.geometry.index ? gMesh.geometry.index.count / 3 : gMesh.geometry.attributes.position.count / 3;
const tTris = t.stats().triangles;
const texW = gMesh.material.map.image?.width || 0, texH = gMesh.material.map.image?.height || 0;

// How the mesh is built: separate pieces (islands of joined triangles), and triangles whose corners follow different bones
// (the ones that stretch or twist like a sweet wrapper when a joint bends). His: every piece on one bone, none shared.
let pieces = 0, sharedTris = 0;
{
  const dom = domBones(gMesh), idx = gMesh.geometry.index, n = gMesh.geometry.attributes.position.count;
  const par = [...Array(n).keys()], root = v => par[v] === v ? v : (par[v] = root(par[v]));
  for (let f = 0; f < idx.count; f += 3) {
    const a = idx.getX(f), b = idx.getX(f + 1), c = idx.getX(f + 2);
    if (dom[a] !== dom[b] || dom[b] !== dom[c]) sharedTris++;
    par[root(b)] = root(a); par[root(c)] = root(a);
  }
  pieces = new Set([...Array(n).keys()].map(root)).size;
}
// Each drawn fist as a point riding its hand bone (the middle of the hand + finger vertices in the rest pose), for both
// bodies: where his fists are vs where ours are in the same pose.
function fistPoints(mesh, bones) {
  const out = {};
  for (const sd of ['l', 'r']) {
    const k = mesh.skeleton.bones.findIndex(b => b.name === 'hand_' + sd);
    out[sd] = { bone: bones['hand_' + sd], local: handInfo(mesh, sd).centre.clone().applyMatrix4(mesh.skeleton.boneInverses[k]) };
  }
  return out;
}
const gFist = fistPoints(gMesh, gBones), tFist = fistPoints(tBody, t.bones);
const fistAt = (F, sd) => F[sd].local.clone().applyMatrix4(F[sd].bone.matrixWorld);
/** Distance between the two drawn fists (m), his and ours, in the current pose. */
const fistGap = () => ({ his: fistAt(gFist, 'l').distanceTo(fistAt(gFist, 'r')), ours: fistAt(tFist, 'l').distanceTo(fistAt(tFist, 'r')) });

const fmtCm = m => `${(m * 100).toFixed(0)} cm`;
$('#facts').replaceChildren(...[
  ['Triangles', `${tris} (our Tabard man: ${tTris.toLocaleString()})`],
  ['Texture', `one ${texW} × ${texH} picture (ours: 1024 × 1024 per outfit)`],
  ['Skeleton', 'identical to the Tabard man (65 bones)'],
  ['How it bends', `${pieces} separate pieces, each on one bone; ${sharedTris} triangles shared between bones, so nothing stretches or twists, and bent joints open small seams`],
  ['Bones that move him', `${usedBones.size} of 65 (no fingers, toes, upper chest or belly)`],
  ['Arm reach', `fingertips ${(gHand.reach).toFixed(2)} m from the middle; ours ${(tHand.reach).toFixed(2)} m (+${fmtCm(gHand.reach - tHand.reach)})`],
  ['Weapon grip', `the wrist joint sits ${fmtCm(Math.abs(gHand.centre.x) - wristX)} inside his drawn fist; ours ${fmtCm(Math.abs(tHand.centre.x) - wristX)}`],
].flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));

// ------------------------------------------------------------------------------------------------ held items
const WEAPONS = [
  ['none', 'Empty hands', []], ['sword', 'Sword', ['sword_arming']], ['shield', 'Sword and shield', ['sword_arming', 'shield_heater']],
  ['staff', 'Staff', ['staff_oak']], ['bow', 'Bow', ['wpn_bow_yew']], ['great', 'Two-hander', ['wpn_gsword_ridgeback_2h']],
];
const mirrors = new Map();   // Tabard holder -> its clone on the guest
const heldKeys = () => new Set([t.worn.mainhand, t.worn.offhand].filter(Boolean).flatMap(id => itemPropKeys(D, id.replace(/^off:/, ''))));
const handDir = side => gBones[`middle_01_${side}`].position.clone().normalize();   // up the hand, in the hand bone's frame
const _shift = new THREE.Matrix4();
function syncHeld() {
  const keys = heldKeys(), live = new Set();
  for (const [name, b] of Object.entries(t.bones)) for (const c of b.children) {
    if (c.isBone || !c.name.includes('@')) continue;
    if (!keys.has(c.name.split('@')[0])) continue;
    live.add(c);
    let m = mirrors.get(c);
    if (!m) { m = c.clone(true); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); mirrors.set(c, m); }
    if (m.parent !== gBones[name]) gBones[name].add(m);
    copyTree(c, m);
    if (state.grip && /^hand_[lr]$/.test(name)) {
      const d = handDir(name.at(-1)).multiplyScalar(gripShift);
      _shift.makeTranslation(d.x, d.y, d.z); m.matrix.premultiply(_shift);
    }
  }
  for (const [src, m] of mirrors) if (!live.has(src)) { m.parent?.remove(m); mirrors.delete(src); }
}
function copyTree(a, b) {
  b.visible = a.visible;
  if (a.matrixAutoUpdate) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.scale.copy(a.scale); }
  else { b.matrixAutoUpdate = false; b.matrix.copy(a.matrix); }
  for (let i = 0; i < a.children.length && i < b.children.length; i++) copyTree(a.children[i], b.children[i]);
}

// ------------------------------------------------------------------------------------------------ state + UI
const clipLabel = id => id === 'own' ? 'His own idle' : EXTRA[id]?.label || { ...CLIP_NAMES, walkOld: 'Old walk (library)', runOld: 'Old run (library)', idleOld: 'Plain idle (library)', idle: 'Idle' }[id] || id;
const groupClips = g => [...(LIBRARY_GROUPS[g] || []), ...Object.keys(EXTRA).filter(k => EXTRA[k].group === g)];
const state = { clip: 'idle', group: 'Move', weapon: 'none', speed: 1, paused: false, beside: false, bones: false, spin: false, grip: false, since: 0 };
G.state = state;
const fits = () => ['idle', ...attacksFor(t.worn.mainhand, t.worn.offhand, D.items.items)];
const groupList = () => [['his', 'His own'], ['fits', 'Fits what he holds'], ...GROUP_ORDER.map(g => [g, g])];
const clipList = g => g === 'his' ? ['own'] : g === 'fits' ? fits() : groupClips(g);
G.clipList = () => ({ groups: groupList().map(g => g[0]), clips: Object.fromEntries(groupList().map(([g]) => [g, clipList(g)])) });

function chips(el, list, isOn, pick) {
  el.replaceChildren(...list.map(([id, label]) => {
    const b = document.createElement('button'); b.className = 'gm-chip' + (isOn(id) ? ' on' : ''); b.textContent = label; b.dataset.id = id;
    b.addEventListener('click', () => pick(id)); return b;
  }));
}
function drawMotion() {
  chips($('#groups'), groupList(), id => id === state.group, id => { state.group = id; drawMotion(); });
  chips($('#clips'), clipList(state.group).map(c => [c, clipLabel(c)]), id => id === state.clip, id => play(id));
}
function drawWeapons() { chips($('#weapons'), WEAPONS.map(w => [w[0], w[1]]), id => id === state.weapon, id => hold(id)); }
function drawToggles() { for (const k of ['beside', 'bones', 'spin', 'grip']) $('#' + k).classList.toggle('on', state[k]); $('#pause').textContent = state.paused ? 'Play' : 'Pause'; }

function play(name, fade = 0.25) {
  state.clip = name; state.since = 0; state.clipTime = 0;
  if (name === 'own') { ownMixer.stopAllAction(); ownMixer.clipAction(ownClip).reset().play(); }
  else { ownMixer.stopAllAction(); t.play(name, fade); }
  $('#now').textContent = clipLabel(name);
  drawMotion();
}
async function hold(id) {
  state.weapon = id;
  const items = WEAPONS.find(w => w[0] === id)[2];
  const main = items.find(i => D.items.items[i].slot === 'mainhand') || null, off = items.find(i => D.items.items[i].slot === 'offhand') || null;
  await Promise.all([t.equip('mainhand', main), t.equip('offhand', off)]);
  drawWeapons();
  play(state.clip === 'own' ? 'own' : state.clip, 0.2);
}
G.play = play; G.hold = hold;

$('#pause').addEventListener('click', () => { state.paused = !state.paused; drawToggles(); });
$('#again').addEventListener('click', () => { state.paused = false; play(state.clip, 0); drawToggles(); });
$('#speed').addEventListener('input', e => { state.speed = +e.target.value; $('#speed-val').textContent = `${state.speed.toFixed(2).replace(/0$/, '')}×`; });
const helper = new THREE.SkeletonHelper(guest); helper.visible = false; scene.add(helper);
function setBeside(on) {
  state.beside = on; t.group.visible = on;
  guest.position.x = on ? -0.55 : 0; t.group.position.x = on ? 0.55 : 0;
}
$('#beside').addEventListener('click', () => { setBeside(!state.beside); drawToggles(); });
$('#bones').addEventListener('click', () => {
  state.bones = !state.bones; helper.visible = state.bones;
  gMesh.material.transparent = state.bones; gMesh.material.opacity = state.bones ? 0.4 : 1; gMesh.material.alphaTest = state.bones ? 0.05 : 0.5; gMesh.material.depthWrite = !state.bones; gMesh.material.needsUpdate = true;
  drawToggles();
});
$('#spin').addEventListener('click', () => { state.spin = !state.spin; if (!state.spin) turntable.rotation.y = 0; drawToggles(); });
$('#grip').addEventListener('click', () => { state.grip = !state.grip; drawToggles(); });

// ------------------------------------------------------------------------------------------------ frame loop
const clock = new THREE.Clock();
let frame = 0;
/** One step of the whole page (the test calls it with fixed steps). */
function step(dt) {
  const d = state.paused ? 0 : dt * state.speed;
  state.clipTime = (state.clipTime || 0) + d;
  t.update(d);
  if (state.clip === 'own') ownMixer.update(d);
  else for (const [n, b] of Object.entries(gBones)) { const s = t.bones[n]; if (s) { b.quaternion.copy(s.quaternion); b.position.copy(s.position); b.scale.copy(s.scale); } }
  syncHeld();
  if (state.spin) turntable.rotation.y += dt * 0.45;
  // a one-shot that settled back into the idle plays again after a short rest, as in the Tabard dressing room
  if (state.clip !== 'own' && x.settled === state.clip) { state.since += d; if (state.since > 0.8) play(state.clip, 0.2); } else state.since = 0;
  guest.updateMatrixWorld(true);
  if (++frame % 3 === 0 || G.measuring) {
    const g = fistGap();
    $('#live').textContent = `Fist to fist right now: his ${(g.his * 100).toFixed(0)} cm, ours ${(g.ours * 100).toFixed(0)} cm.`;
  }
}
G.step = step;
G.measure = () => ({ fists: fistGap(), pieces, sharedTris, tris, tTris, tex: [texW, texH], used: [...usedBones], gripShift, wristX,
  gHand: { reach: gHand.reach, centre: gHand.centre.toArray() }, tHand: { reach: tHand.reach, centre: tHand.centre.toArray() } });
/** What the feedback panel attaches to a message: the clip, where in it, what is held, the toggles. */
G.pageState = () => {
  const dur = state.clip === 'own' ? ownClip.duration : t.duration();
  const w = WEAPONS.find(x => x[0] === state.weapon);
  return { clip: state.clip, clipLabel: clipLabel(state.clip), time: dur ? state.clipTime % dur : state.clipTime, clipSeconds: dur || 0,
    weapon: w ? w[1] : state.weapon, gripMoved: state.grip, besideTabard: state.beside, skeleton: state.bones, turntable: state.spin,
    speed: state.speed, paused: state.paused, view: innerWidth < 700 ? 'phone' : 'desktop' };
};
/** The stage as drawn right now (drawn again first, so the picture is never blank). */
G.capture = () => { controls.update(); renderer.render(scene, camera); return renderer.domElement; };
G.bones = gBones; G.tabard = t; G.tabardBody = tBody; G.extras = x; G.guestMesh = gMesh; G.mirrors = mirrors;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  if (!G.manual) step(dt);
  controls.update(); renderer.render(scene, camera);
});

setBeside(false); drawMotion(); drawWeapons(); drawToggles(); play('idle', 0);
$('#loading').hidden = true;
G.ready = true;
import('./send.js').then(m => m.setupSend(G)).catch(e => errors.push('send panel: ' + e.message));
