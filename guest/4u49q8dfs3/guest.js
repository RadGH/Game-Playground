// Guest character page (unlisted): a friend's hand-made model on our Tabard animation library.
//
// Two versions of his model: v1 (2026-12-06) and v2 (2026-12-10, "tweaked the model, reparented the bones"), switched on
// the page (?v=1 / ?v=2, default the new one). Both are skinned to the Tabard man's 65 bones with the same names.
// v1 had our rest turns and bind matrices exactly; v2 moved the -90° turn of `root` into `pelvis` (root is now level and
// its bind matrix the identity; every bone from the pelvis down still has our bind matrix).
//
// A Tabard man is the DRIVER. He plays every clip with all of Tabard's runtime work (the extra clips, the weapon idles,
// aiming, off-hand IK, calm posture). Each frame every guest bone is placed so that its skinning matrix equals the Tabard
// man's for the bone with the same name: guestModel = tabardModel · inverse(tabardBind) · guestBind. With equal bind
// matrices that is the old one-for-one copy; with a reparented or re-rested skeleton (v2's root / pelvis) it still gives
// the same pose, so no limb twists whatever the artist's hierarchy (`boneCopy`, checked by measure().boneError).
// Held items are cloned from the Tabard man's holders onto the guest's same bones, so they sit where our grip offsets put
// them. "Grip moved to his visible hand" slides them up the hand bone by the distance between his drawn fist and ours.
//
// His items (2026-12-10): the mask (other-mask.glb) and the right glove (other-glove.glb) are separate skinned models on
// the same skeleton. Each is re-bound to the bones of whoever wears it (him, the Tabard man, the Tabard woman), so it
// rides that body's head / right arm as he placed it on his. With the mask on, a Tabard character's hair and beard are
// left off (setLook), as Tabard does under a full helm.
//
// window.__guest = { ready, errors, play(name), hold(id), setVersion(v), setItem(k, on), setBeside(b), state, measure(),
//   itemFit(kind, who), clipList() } for tests/friend-model.mjs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTabard, loadTabardData, itemPropKeys, CLIP_NAMES } from '../../avatar-3d/tabard/js/tabard.js';
import { addAnims } from '../../avatar-3d/tabard/js/anims-extra.js';
import { EXTRA, GROUP_ORDER, LIBRARY_GROUPS, attacksFor } from '../../avatar-3d/tabard/js/anims-catalog.js';
import { defaultLook } from '../../avatar-3d/tabard/js/face.js';
import { applyTextureFilter, markPainted } from '../../shared/texfilter.js';

const $ = s => document.querySelector(s);
const errors = [];
addEventListener('error', e => errors.push(String(e.message || e)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason?.message || e.reason)));
const G = window.__guest = { ready: false, errors };
const params = new URLSearchParams(location.search);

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

let framedFor = '';
/** Back the camera off so everyone on the stage fits the width (three people side by side on a phone). */
function frame(force = false) {
  const half = { none: 0.62, man: 1.0, woman: 1.0, both: 1.3 }[state?.beside || 'none'];
  const k = `${half}|${camera.aspect.toFixed(2)}`;
  if (!force && k === framedFor) return; framedFor = k;
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
  const dist = Math.min(8.5, Math.max(4.7, half / Math.tan(hfov / 2) + 0.4));
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist); controls.update();
}
function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h);
  camera.fov = camera.aspect < 0.8 ? 40 : 32; camera.updateProjectionMatrix();
  if (G.ready) frame();
}
new ResizeObserver(resize).observe(stageEl); resize();

// ------------------------------------------------------------------------------------------------ the Tabard driver
const D = await loadTabardData();
const DRESS = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const bodyOf = t => { let b = null; t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') b = o; }); return b; };
const t = await createTabard({ body: 'male', items: DRESS, clip: 'idle', calm: 0.6, texSize: 1024 });
const x = await addAnims(t);
t.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
turntable.add(t.group);
const tBody = bodyOf(t);
let woman = null, womanBody = null, womanX = null;   // the Tabard woman: built the first time she is shown

// ------------------------------------------------------------------------------------------------ his model, both versions
const loader = new GLTFLoader();
const VERSIONS = { 1: { file: 'other-character-v1.glb', label: 'Old (6 Dec)' }, 2: { file: 'other-character-v2.glb', label: 'New (10 Dec)' } };
const ITEM_FILES = { mask: 'other-mask.glb', glove: 'other-glove.glb' };
const [gl1, gl2, glMask, glGlove] = await Promise.all([VERSIONS[1].file, VERSIONS[2].file, ITEM_FILES.mask, ITEM_FILES.glove]
  .map(f => loader.loadAsync(new URL(f, import.meta.url).href)));

/** His painted material: his file asks for see-through blending on the whole body; a cut-out keeps any holes and draws in order. */
function hisMaterial(src, item = false) {
  const m = new THREE.MeshLambertMaterial({ map: src.map, alphaTest: 0.5, side: THREE.DoubleSide });
  // an item drawn over a surface of his own body at the same place (his mask over his head) wins the tie
  if (item) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.map.colorSpace = THREE.SRGBColorSpace; markPainted(m.map);
  return m;
}
const firstSkinned = root => { let m = null; root.traverse(o => { if (!m && o.isSkinnedMesh) m = o; }); return m; };

/** Per bone: inverse(bind) · the mesh's bind matrix, so model-space bind = inverse of this (see boneCopy). */
const bindInv = mesh => Object.fromEntries(mesh.skeleton.bones.map((b, i) => [b.name, mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix)]));
const tBindInv = bindInv(tBody);

function makeGuest(v, gltf) {
  const root = gltf.scene; root.name = 'guest-v' + v;
  const bones = {}; const mesh = firstSkinned(root);
  root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.material = hisMaterial(mesh.material);
  applyTextureFilter(root);
  root.updateMatrixWorld(true);
  // the bone copy: C = tabardBindInv · inverse(guestBindInv); bones in parent-first order
  const gInv = bindInv(mesh), corr = {}, order = [];
  for (const [n, m] of Object.entries(gInv)) if (tBindInv[n]) corr[n] = tBindInv[n].clone().multiply(m.clone().invert());
  root.traverse(o => { if (o.isBone) order.push(o); });
  const rootBone = order[0];
  // the bone root's parent in the mesh's own space (a constant: both hang off the same scene root)
  const rootParent = mesh.matrixWorld.clone().invert().multiply(rootBone.parent.matrixWorld);
  const mixer = new THREE.AnimationMixer(root);
  const g = { v, root, bones, mesh, gInv, corr, order, rootParent, mixer, ownClip: gltf.animations[0], items: {}, helper: null };
  g.facts = measureGuest(g);
  return g;
}

// ------------------------------------------------------------------------------------------------ measurements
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
const tHand = handInfo(tBody, 'r');
const tTris = t.stats().triangles;
// How a mesh is built: separate pieces (islands of joined triangles), and triangles whose corners follow different bones
// (the ones that stretch or twist like a sweet wrapper when a joint bends).
function build(mesh) {
  const dom = domBones(mesh), idx = mesh.geometry.index, n = mesh.geometry.attributes.position.count;
  const par = [...Array(n).keys()], root = v => par[v] === v ? v : (par[v] = root(par[v]));
  let shared = 0;
  for (let f = 0; f < idx.count; f += 3) {
    const a = idx.getX(f), b = idx.getX(f + 1), c = idx.getX(f + 2);
    if (dom[a] !== dom[b] || dom[b] !== dom[c]) shared++;
    par[root(b)] = root(a); par[root(c)] = root(a);
  }
  return { pieces: new Set([...Array(n).keys()].map(root)).size, sharedTris: shared, used: new Set(dom), piece: [...Array(n).keys()].map(root) };
}
function fistPoints(mesh, bones) {
  const out = {};
  for (const sd of ['l', 'r']) {
    const k = mesh.skeleton.bones.findIndex(b => b.name === 'hand_' + sd);
    out[sd] = { bone: bones['hand_' + sd], local: handInfo(mesh, sd).centre.clone().applyMatrix4(mesh.skeleton.boneInverses[k]) };
  }
  return out;
}
const tFist = fistPoints(tBody, t.bones);
function measureGuest(g) {
  const mesh = g.mesh, k = mesh.skeleton.bones.findIndex(b => b.name === 'hand_r');
  const wristX = Math.abs(new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[k].clone().invert()).x);
  const hand = handInfo(mesh, 'r'), b = build(mesh);
  // the skeleton against the Tabard man's: rest turns (degrees) and bind matrices
  const rest = [], bind = [];
  const tq = new THREE.Quaternion();
  for (const [n, bone] of Object.entries(g.bones)) {
    const tb = t.bones[n]; if (!tb) continue;
    const ang = THREE.MathUtils.radToDeg(bone.quaternion.angleTo(tb.userData.restQ || tq.copy(tb.quaternion)));
    if (ang > 1) rest.push(n);
    const a = g.gInv[n].elements, c = tBindInv[n].elements; let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(a[i] - c[i]));
    if (d > 1e-3) bind.push(n);
  }
  return {
    tris: (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3,
    verts: mesh.geometry.attributes.position.count,
    tex: [mesh.material.map.image?.width || 0, mesh.material.map.image?.height || 0],
    pieces: b.pieces, sharedTris: b.sharedTris, used: [...b.used], hand, wristX,
    gripShift: Math.abs(hand.centre.x) - Math.abs(tHand.centre.x),   // how much further out his fist is drawn (m)
    fist: fistPoints(mesh, g.bones), restDiff: rest, bindDiff: bind,
  };
}
// Tabard's rest turns, taken before the first frame plays (for the skeleton comparison)
{ const g = await loader.loadAsync(new URL('../../avatar-3d/tabard/models/male.glb', import.meta.url).href);
  g.scene.traverse(o => { if (o.isBone && t.bones[o.name]) t.bones[o.name].userData.restQ = o.quaternion.clone(); }); }

const guests = { 1: makeGuest(1, gl1), 2: makeGuest(2, gl2) };
const fistAt = (F, sd) => F[sd].local.clone().applyMatrix4(F[sd].bone.matrixWorld);
/** Distance between the two drawn fists (m), his and ours, in the current pose. */
const fistGap = () => { const F = cur().facts.fist; return { his: fistAt(F, 'l').distanceTo(fistAt(F, 'r')), ours: fistAt(tFist, 'l').distanceTo(fistAt(tFist, 'r')) }; };

// ------------------------------------------------------------------------------------------------ the bone copy
const _inv = new THREE.Matrix4(), _w = new THREE.Matrix4(), _l = new THREE.Matrix4(), _p = new THREE.Matrix4();
/** Pose guest g like Tabard t: every bone's skinning matrix equal to the Tabard man's for the same bone name. */
function boneCopy(g) {
  t.root.updateMatrixWorld(true);
  _inv.copy(tBody.matrixWorld).invert();
  const model = g.model || (g.model = new Map());
  for (const b of g.order) {
    const parentModel = b.parent.isBone ? model.get(b.parent) : g.rootParent;
    let W = model.get(b); if (!W) model.set(b, W = new THREE.Matrix4());
    const src = t.bones[b.name], C = g.corr[b.name];
    if (src && C) {
      W.multiplyMatrices(_inv, src.matrixWorld).multiply(C);                    // where his bone must be (mesh space)
      _l.copy(_p.copy(parentModel).invert()).multiply(W);                      // ... relative to his parent bone
      _l.decompose(b.position, b.quaternion, b.scale);
    } else W.multiplyMatrices(parentModel, b.matrix);                          // a bone of his with no Tabard twin: as it is
  }
}
/** Largest difference between his and our skinning matrices over the bones that move his mesh (0 = the same pose). */
function boneError(g = cur()) {
  g.root.updateMatrixWorld(true); t.root.updateMatrixWorld(true);
  const a = new THREE.Matrix4(), b = new THREE.Matrix4(), mi = g.mesh.matrixWorld.clone().invert(), ti = tBody.matrixWorld.clone().invert();
  let worst = 0;
  for (const n of g.facts.used) {
    a.multiplyMatrices(mi, g.bones[n].matrixWorld).multiply(g.gInv[n]);
    b.multiplyMatrices(ti, t.bones[n].matrixWorld).multiply(tBindInv[n]);
    for (let i = 0; i < 16; i++) worst = Math.max(worst, Math.abs(a.elements[i] - b.elements[i]));
  }
  return worst;
}

// ------------------------------------------------------------------------------------------------ his items
const itemSrc = {};
for (const [kind, gltf] of [['mask', glMask], ['glove', glGlove]]) {
  const m = firstSkinned(gltf.scene); gltf.scene.updateMatrixWorld(true);
  itemSrc[kind] = { mesh: m, names: m.skeleton.bones.map(b => b.name), inv: m.skeleton.boneInverses.map(x => x.clone().multiply(m.bindMatrix)),
    material: hisMaterial(m.material, true), build: build(m) };
}
/** Which side the glove is for, from its skin weights (the bones its corners follow). */
const gloveBones = [...itemSrc.glove.build.used];
const gloveSide = gloveBones.every(n => /_r$/.test(n)) ? 'right' : gloveBones.every(n => /_l$/.test(n)) ? 'left' : 'both';
/** Put a copy of the item on a body: the item's own bind matrices, the wearer's bones (looked up by name). */
function wear(kind, bones, body) {
  const s = itemSrc[kind];
  const m = new THREE.SkinnedMesh(s.mesh.geometry, s.material);
  m.name = 'item-' + kind; m.frustumCulled = false; m.castShadow = true;
  body.parent.add(m); m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
  m.updateMatrixWorld(true);
  const bInv = body.bindMatrix.clone().invert();
  m.bind(new THREE.Skeleton(s.names.map(n => bones[n]), s.inv.map(x => x.clone().multiply(bInv))), body.bindMatrix.clone());
  return m;
}
for (const g of Object.values(guests)) for (const k of Object.keys(itemSrc)) g.items[k] = wear(k, g.bones, g.mesh);
const tItems = Object.fromEntries(Object.keys(itemSrc).map(k => [k, wear(k, t.bones, tBody)]));
let wItems = null;

// ------------------------------------------------------------------------------------------------ item fit (how they sit)
// For one item on one wearer, in the current pose. Each piece of the item rides one bone (Head, spine_03, lowerarm_r,
// hand_r); it is checked only against the body corners that follow the same part (the hand piece also against the fingers,
// the collar also against neck_01):
//   poke  — body corners near the piece (inside its box) that stand 0.5-3 cm outside its surface (sticking through it);
//   drift — how much the gap between each item corner and its nearest same-part body corner changed since fitReset()
//           (an item that floats off or sinks in drifts; one riding the same bone stays at 0).
const PART = { Head: /^Head$/, spine_03: /^(spine_03|neck_01)$/, neck_01: /^(spine_03|neck_01)$/, lowerarm_r: /^lowerarm_r$/,
  hand_r: /^(hand_r|(thumb|index|middle|ring|pinky)_\d+(_leaf)?_r)$/, lowerarm_l: /^lowerarm_l$/, hand_l: /^(hand_l|(thumb|index|middle|ring|pinky)_\d+(_leaf)?_l)$/ };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3();
const posed = (m, i, out) => m.getVertexPosition(i, out).applyMatrix4(m.matrixWorld);
function closestOnTri(p, a, b, c, out) {   // Ericson, Real-Time Collision Detection 5.1.5
  const ab = _ab.subVectors(b, a), ac = _ac.subVectors(c, a), ap = _ap.subVectors(p, a);
  const d1 = ab.dot(ap), d2 = ac.dot(ap); if (d1 <= 0 && d2 <= 0) return out.copy(a);
  const bp = _bp.subVectors(p, b), d3 = ab.dot(bp), d4 = ac.dot(bp); if (d3 >= 0 && d4 <= d3) return out.copy(b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(a).addScaledVector(ab, d1 / (d1 - d3));
  const cp = _cp.subVectors(p, c), d5 = ab.dot(cp), d6 = ac.dot(cp); if (d6 >= 0 && d5 <= d6) return out.copy(c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(a).addScaledVector(ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return out.copy(b).addScaledVector(_bc.subVectors(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const den = 1 / (va + vb + vc); return out.copy(a).addScaledVector(ab, vb * den).addScaledVector(ac, vc * den);
}
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _ap = new THREE.Vector3(), _bp = new THREE.Vector3(), _cp = new THREE.Vector3(), _bc = new THREE.Vector3();
const wearers = () => ({ him: { bones: cur().bones, bodies: [cur().mesh], items: cur().items },
  man: { bones: t.bones, bodies: skinnedOf(t, tItems), items: tItems },
  ...(woman ? { woman: { bones: woman.bones, bodies: skinnedOf(woman, wItems), items: wItems } } : {}) });
function skinnedOf(tt, items) {   // what Tabard draws on the body: the body, the face layer, the swap-in pieces that are on
  const out = []; const it = new Set(Object.values(items || {}));
  tt.root.traverse(o => { if (o.isSkinnedMesh && !it.has(o)) { let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; if (vis) out.push(o); } });
  return out;
}
const fitPairs = new Map();
function fitReset() { fitPairs.clear(); }
function itemFit(kind, who) {
  const W = wearers()[who]; if (!W) return null;
  const item = W.items[kind], s = itemSrc[kind], idom = s.dom || (s.dom = domBones(s.mesh));
  const n = item.geometry.attributes.position.count, P = [];
  for (let i = 0; i < n; i++) P.push(posed(item, i, new THREE.Vector3()));
  // per piece: its bone, its box, its triangles with normals turned away from the piece's middle
  const pieces = new Map();
  for (let i = 0; i < n; i++) { const r = s.build.piece[i]; const pc = pieces.get(r) || pieces.set(r, { bone: idom[i], v: new THREE.Vector3(), k: 0, box: new THREE.Box3(), tris: [] }).get(r); pc.v.add(P[i]); pc.k++; pc.box.expandByPoint(P[i]); }
  for (const pc of pieces.values()) { pc.v.divideScalar(pc.k); pc.box.expandByScalar(0.01); }
  const idx = item.geometry.index;
  for (let f = 0; f < idx.count; f += 3) {
    const a = P[idx.getX(f)], b = P[idx.getX(f + 1)], c = P[idx.getX(f + 2)], pc = pieces.get(s.build.piece[idx.getX(f)]);
    const nn = new THREE.Vector3().subVectors(b, a).cross(_q.subVectors(c, a)); if (nn.lengthSq() < 1e-12) continue; nn.normalize();
    if (nn.dot(_n.copy(a).add(b).add(c).divideScalar(3).sub(pc.v)) < 0) nn.negate();
    pc.tris.push([a, b, c, nn]);
  }
  let poke = 0, deepest = 0, near = 0;
  const byPart = new Map();   // item bone -> body corners on that part [mesh, index, posed]
  for (const pc of pieces.values()) if (!byPart.has(pc.bone)) byPart.set(pc.bone, []);
  for (const m of W.bodies) {
    const dom = m.userData.dom || (m.userData.dom = domBones(m));
    for (let i = 0; i < dom.length; i++) for (const [bone, list] of byPart) if (PART[bone]?.test(dom[i])) list.push([m, i, posed(m, i, new THREE.Vector3())]);
  }
  for (const pc of pieces.values()) for (const [, , p] of byPart.get(pc.bone)) {
    if (!pc.box.containsPoint(p)) continue;
    near++;
    let best = 9, sd = 0;
    for (const [a, b, c, nn] of pc.tris) { closestOnTri(p, a, b, c, _a); const d = _a.distanceTo(p); if (d < best) { best = d; sd = _b.subVectors(p, _a).dot(nn); } }
    if (sd > 0.005 && sd < 0.03) { poke++; deepest = Math.max(deepest, sd); }
  }
  const key = [kind, who, cur().v].join('|'); let pairs = fitPairs.get(key), drift = 0, gap = 0;
  if (!pairs) {
    pairs = P.map((p, i) => { let best = 9, at = null; for (const q of byPart.get(idom[i]) || []) { const d = q[2].distanceTo(p); if (d < best) { best = d; at = q; } } return at ? { m: at[0], i: at[1], d: best } : null; });
    fitPairs.set(key, pairs);
  }
  P.forEach((p, i) => { const q = pairs[i]; if (!q) return; const d = posed(q.m, q.i, _a).distanceTo(p); gap = Math.max(gap, d); drift = Math.max(drift, Math.abs(d - q.d)); });
  return { near, poke, deepestCm: +(deepest * 100).toFixed(1), gapCm: +(gap * 100).toFixed(1), driftCm: +(drift * 100).toFixed(1) };
}

// ------------------------------------------------------------------------------------------------ held items
const WEAPONS = [
  ['none', 'Empty hands', []], ['sword', 'Sword', ['sword_arming']], ['shield', 'Sword and shield', ['sword_arming', 'shield_heater']],
  ['staff', 'Staff', ['staff_oak']], ['bow', 'Bow', ['wpn_bow_yew']], ['great', 'Two-hander', ['wpn_gsword_ridgeback_2h']],
];
const mirrors = new Map();   // Tabard holder -> its clone on the guest
const heldKeys = () => new Set([t.worn.mainhand, t.worn.offhand].filter(Boolean).flatMap(id => itemPropKeys(D, id.replace(/^off:/, ''))));
const handDir = side => cur().bones[`middle_01_${side}`].position.clone().normalize();   // up the hand, in the hand bone's frame
const _shift = new THREE.Matrix4();
function syncHeld() {
  const keys = heldKeys(), live = new Set(), gb = cur().bones;
  for (const [name, b] of Object.entries(t.bones)) for (const c of b.children) {
    if (c.isBone || !c.name.includes('@')) continue;
    if (!keys.has(c.name.split('@')[0])) continue;
    live.add(c);
    let m = mirrors.get(c);
    if (!m) { m = c.clone(true); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); mirrors.set(c, m); }
    if (m.parent !== gb[name]) gb[name].add(m);
    copyTree(c, m);
    if (state.grip && /^hand_[lr]$/.test(name)) {
      const d = handDir(name.at(-1)).multiplyScalar(cur().facts.gripShift);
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
const flag = (k, dflt) => params.has(k) ? params.get(k) !== '0' : dflt;
const BESIDE = [['none', 'Nobody'], ['man', 'Tabard man'], ['woman', 'Tabard woman'], ['both', 'Both']];
// Both his bodies (v1 and v2) still carry the hood-mask, collar and right gauntlet; the items are near copies of those
// parts 1-2 cm further out, made to go on other characters. So on him they are off by default (?mask=1 / ?glove=1).
const state = { clip: 'idle', group: 'Move', weapon: 'none', speed: 1, paused: false, beside: 'none', bones: false, spin: false, grip: false, since: 0,
  v: params.get('v') === '1' ? 1 : 2, mask: flag('mask', false), glove: flag('glove', false) };
G.state = state;
const cur = () => guests[state.v];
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
function drawToggles() {
  for (const k of ['bones', 'spin', 'grip', 'mask', 'glove']) $('#' + k).classList.toggle('on', state[k]);
  $('#pause').textContent = state.paused ? 'Play' : 'Pause';
  chips($('#versions'), Object.entries(VERSIONS).map(([v, o]) => [v, o.label]), id => +id === state.v, id => setVersion(+id));
  chips($('#beside'), BESIDE, id => id === state.beside, id => setBeside(id));
}
function syncUrl() {
  const p = new URLSearchParams(location.search);
  const set = (k, v, dflt) => v === dflt ? p.delete(k) : p.set(k, v);
  set('v', String(state.v), '2'); set('beside', state.beside, 'none'); set('mask', state.mask ? '1' : '0', '0'); set('glove', state.glove ? '1' : '0', '0');
  const q = p.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
}

function tabards() { return [t, woman].filter(Boolean); }
function play(name, fade = 0.25) {
  state.clip = name; state.since = 0; state.clipTime = 0;
  for (const g of Object.values(guests)) g.mixer.stopAllAction();
  if (name === 'own') cur().mixer.clipAction(cur().ownClip).reset().play();
  else for (const tt of tabards()) tt.play(name, fade);
  $('#now').textContent = clipLabel(name);
  drawMotion();
}
async function hold(id) {
  state.weapon = id;
  const items = WEAPONS.find(w => w[0] === id)[2];
  const main = items.find(i => D.items.items[i].slot === 'mainhand') || null, off = items.find(i => D.items.items[i].slot === 'offhand') || null;
  await Promise.all(tabards().flatMap(tt => [tt.equip('mainhand', main), tt.equip('offhand', off)]));
  drawWeapons();
  play(state.clip, 0.2);
}
G.play = play; G.hold = hold;

function setVersion(v) {
  if (!guests[v]) return;
  const was = cur(); state.v = v;
  for (const [, m] of mirrors) m.parent?.remove(m); mirrors.clear();
  turntable.remove(was.root); turntable.add(cur().root);
  if (was.helper) was.helper.visible = false;
  applyBonesLook(); applyItems(); place(); drawFacts(); drawToggles(); syncUrl();
  if (state.clip === 'own') play('own', 0);
}
async function ensureWoman() {
  if (woman) return woman;
  $('#now').textContent = 'Dressing the Tabard woman…';
  const w = await createTabard({ body: 'female', items: DRESS, clip: 'idle', calm: 0.6, texSize: 1024 });
  womanX = await addAnims(w);
  w.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  womanBody = bodyOf(w);
  wItems = Object.fromEntries(Object.keys(itemSrc).map(k => [k, wear(k, w.bones, womanBody)]));
  turntable.add(w.group); woman = w;
  const items = WEAPONS.find(q => q[0] === state.weapon)[2];
  await Promise.all([w.equip('mainhand', items.find(i => D.items.items[i].slot === 'mainhand') || null), w.equip('offhand', items.find(i => D.items.items[i].slot === 'offhand') || null)]);
  await applyItems();
  if (state.clip !== 'own') { t.play(state.clip, 0); w.play(state.clip, 0); state.clipTime = 0; }
  $('#now').textContent = clipLabel(state.clip);
  return w;
}
function place() {
  const b = state.beside, g = cur().root;
  t.group.visible = b === 'man' || b === 'both';
  if (woman) woman.group.visible = b === 'woman' || b === 'both';
  g.position.x = b === 'both' ? 0 : b === 'none' ? 0 : -0.55;
  t.group.position.x = b === 'both' ? 0.8 : 0.55;
  if (woman) woman.group.position.x = b === 'both' ? -0.8 : 0.55;
  frame();
}
async function setBeside(b) {
  state.beside = b;
  if (b === 'woman' || b === 'both') await ensureWoman();
  place(); drawToggles(); syncUrl();
}
const lookCache = new Map();
/** Item visibility on everyone; under the mask a Tabard character goes without hair and beard (as under a full helm). */
async function applyItems() {
  for (const g of Object.values(guests)) for (const [k, m] of Object.entries(g.items)) m.visible = state[k];
  for (const [k, m] of Object.entries(tItems)) m.visible = state[k];
  if (wItems) for (const [k, m] of Object.entries(wItems)) m.visible = state[k];
  const jobs = [];
  for (const tt of tabards()) {
    const want = state.mask ? 'bare' : 'own';
    if (lookCache.get(tt) === want) continue; lookCache.set(tt, want);
    const L = defaultLook(tt.body);
    jobs.push(tt.setLook(state.mask ? { ...L, hair: { ...L.hair, id: 'none' }, facialHair: { id: 'none' } } : null));
  }
  await Promise.all(jobs);
  fitReset();
}
async function setItem(k, on) { state[k] = on; drawToggles(); syncUrl(); await applyItems(); }
G.setVersion = setVersion; G.setBeside = setBeside; G.setItem = setItem;

function applyBonesLook() {
  for (const g of Object.values(guests)) {
    const on = state.bones && g === cur(), m = g.mesh.material;
    if (on && !g.helper) { g.helper = new THREE.SkeletonHelper(g.root); scene.add(g.helper); }
    if (g.helper) g.helper.visible = on;
    m.transparent = on; m.opacity = on ? 0.4 : 1; m.alphaTest = on ? 0.05 : 0.5; m.depthWrite = !on; m.needsUpdate = true;
  }
}

$('#pause').addEventListener('click', () => { state.paused = !state.paused; drawToggles(); });
$('#again').addEventListener('click', () => { state.paused = false; play(state.clip, 0); drawToggles(); });
$('#speed').addEventListener('input', e => { state.speed = +e.target.value; $('#speed-val').textContent = `${state.speed.toFixed(2).replace(/0$/, '')}×`; });
$('#bones').addEventListener('click', () => { state.bones = !state.bones; applyBonesLook(); drawToggles(); });
$('#spin').addEventListener('click', () => { state.spin = !state.spin; if (!state.spin) turntable.rotation.y = 0; drawToggles(); });
$('#grip').addEventListener('click', () => { state.grip = !state.grip; drawToggles(); });
$('#mask').addEventListener('click', () => setItem('mask', !state.mask));
$('#glove').addEventListener('click', () => setItem('glove', !state.glove));

// ------------------------------------------------------------------------------------------------ the fit-check card
const fmtCm = m => `${(m * 100).toFixed(0)} cm`;
function drawFacts() {
  const F = cur().facts, other = guests[state.v === 2 ? 1 : 2].facts;
  const skel = state.v === 1
    ? 'the Tabard man\'s 65 bones, same rest turns and bind matrices'
    : `the Tabard man's 65 bones; ${F.bindDiff.length ? `${F.bindDiff.join(', ')} rest differently (the root's turn moved to the pelvis); the bone copy allows for it` : 'same rest'}`;
  const rows = [
    ['Triangles', `${F.tris} (our Tabard man: ${tTris.toLocaleString()})`],
    ['Texture', `one ${F.tex[0]} × ${F.tex[1]} picture (ours: 1024 × 1024 per outfit)`],
    ['Skeleton', skel],
    ['How it bends', `${F.pieces} separate pieces, each on one bone; ${F.sharedTris} triangles shared between bones, so nothing stretches or twists, and bent joints open small seams`],
    ['Bones that move him', `${F.used.length} of 65: ${F.used.includes('ball_l') ? 'the feet ride the toe bones (ball_l / ball_r), ' : ''}${F.used.includes('spine_03') ? 'the chest rides spine_03; ' : ''}no fingers`],
    ['Arm reach', `fingertips ${F.hand.reach.toFixed(2)} m from the middle; ours ${tHand.reach.toFixed(2)} m (${F.hand.reach >= tHand.reach ? `${fmtCm(F.hand.reach - tHand.reach)} longer` : `${fmtCm(tHand.reach - F.hand.reach)} shorter`})`],
    ['Weapon grip', `the wrist joint sits ${fmtCm(Math.abs(F.hand.centre.x) - F.wristX)} inside his drawn fist; ours ${fmtCm(Math.abs(tHand.centre.x) - F.wristX)}`],
    [state.v === 2 ? 'Since the old one' : 'The new one', state.v === 2
      ? `${other.tris} → ${F.tris} triangles, ${other.pieces} → ${F.pieces} pieces, reach ${other.hand.reach.toFixed(2)} → ${F.hand.reach.toFixed(2)} m`
      : `${F.tris} → ${other.tris} triangles, reach ${F.hand.reach.toFixed(2)} → ${other.hand.reach.toFixed(2)} m`],
    ['His items', `mask (${itemSrc.mask.build.used.size === 2 ? 'head + collar' : 'head'}, ${itemSrc.mask.mesh.geometry.index.count / 3} triangles) and a ${gloveSide} glove (${itemSrc.glove.mesh.geometry.index.count / 3} triangles: gauntlet + fist), on the head / right arm of whoever wears them`],
  ];
  $('#facts').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
}

// ------------------------------------------------------------------------------------------------ frame loop
const clock = new THREE.Clock();
let frameNo = 0;
/** One step of the whole page (the test calls it with fixed steps). */
function step(dt) {
  const d = state.paused ? 0 : dt * state.speed, g = cur();
  state.clipTime = (state.clipTime || 0) + d;
  t.update(d); woman?.update(d);
  if (state.clip === 'own') g.mixer.update(d);
  else boneCopy(g);
  syncHeld();
  if (state.spin) turntable.rotation.y += dt * 0.45;
  // a one-shot that settled back into the idle plays again after a short rest, as in the Tabard dressing room
  if (state.clip !== 'own' && x.settled === state.clip) { state.since += d; if (state.since > 0.8) play(state.clip, 0.2); } else state.since = 0;
  g.root.updateMatrixWorld(true);
  if (++frameNo % 3 === 0 || G.measuring) {
    const f = fistGap();
    $('#live').textContent = `Fist to fist right now: his ${(f.his * 100).toFixed(0)} cm, ours ${(f.ours * 100).toFixed(0)} cm.`;
  }
}
G.step = step;
G.measure = () => { const F = cur().facts; return { v: state.v, fists: fistGap(), pieces: F.pieces, sharedTris: F.sharedTris, tris: F.tris, verts: F.verts, tTris, tex: F.tex,
  used: F.used, gripShift: F.gripShift, wristX: F.wristX, restDiff: F.restDiff, bindDiff: F.bindDiff, boneError: state.clip === 'own' ? null : boneError(),
  gHand: { reach: F.hand.reach, centre: F.hand.centre.toArray() }, tHand: { reach: tHand.reach, centre: tHand.centre.toArray() }, gloveSide, gloveBones }; };
G.itemFit = itemFit; G.fitReset = fitReset;
/** What the feedback panel attaches to a message: the clip, where in it, what is held, the toggles. */
G.pageState = () => {
  const dur = state.clip === 'own' ? cur().ownClip.duration : t.duration();
  const w = WEAPONS.find(q => q[0] === state.weapon);
  return { clip: state.clip, clipLabel: clipLabel(state.clip), time: dur ? state.clipTime % dur : state.clipTime, clipSeconds: dur || 0,
    version: VERSIONS[state.v].label, mask: state.mask, glove: state.glove,
    weapon: w ? w[1] : state.weapon, gripMoved: state.grip, beside: state.beside, skeleton: state.bones, turntable: state.spin,
    speed: state.speed, paused: state.paused, view: innerWidth < 700 ? 'phone' : 'desktop' };
};
/** The stage as drawn right now (drawn again first, so the picture is never blank). */
G.capture = () => { controls.update(); renderer.render(scene, camera); return renderer.domElement; };
Object.defineProperties(G, {
  bones: { get: () => cur().bones }, guestMesh: { get: () => cur().mesh }, woman: { get: () => woman }, womanBody: { get: () => womanBody },
});
/** Tests: put the camera at [x, y, z] looking at [tx, ty, tz]; no arguments = the framed stage again. */
G.view = (p, tgt) => { if (!p) { controls.target.set(0, 0.95, 0); camera.position.set(0.9, 1.7, 4.6); frame(true); return; }
  controls.target.set(...tgt); camera.position.set(...p); controls.update(); };
G.tabard = t; G.tabardBody = tBody; G.extras = x; G.mirrors = mirrors; G.guests = guests;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  if (!G.manual) step(dt);
  controls.update(); renderer.render(scene, camera);
});

turntable.add(cur().root);
const b0 = params.get('beside');
await applyItems();
applyBonesLook(); drawFacts(); drawMotion(); drawWeapons(); drawToggles(); play('idle', 0);
await setBeside(BESIDE.some(q => q[0] === b0) ? b0 : 'none');
frame(true);
$('#loading').hidden = true;
G.ready = true;
import('./send.js').then(m => m.setupSend(G)).catch(e => errors.push('send panel: ' + e.message));
