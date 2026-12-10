// A hand-made hero model in place of the Tabard body (owner 2026-12-10: a friend's character, "stubbar" /
// "scottishstump"; data/guest-models.json names → model). Looks only.
//
// How: the hero still gets a Tabard body (male, holding only his held items: weapons, shield, tools), so every Oathwild
// animation keeps working unchanged — attacks by weapon kind, run, roll, riding on the horse's saddle, emotes, death,
// getting up — and so do the weapon holders, sheathing and the combat poses. That body is not drawn: its skin, face,
// hair and eyes are hidden; his mesh is skinned to ITS bones instead. His model is skinned to the Tabard man's skeleton
// (same bone names), so each of his vertices takes the Tabard skinning matrix of its bone — the same pose the guest page
// (guest/4u49q8dfs3, boneCopy) reaches by copying every bone each frame, here with no per-frame copy and no extra bone
// upload: his mesh shares the body's own Skeleton. Held items ride the Tabard hand bones; "grip" slides them along the
// hand to his drawn fist (the guest page's "Grip moved to his visible hand").
//
//   await loadGuestModels()            the name table (once; cheap)
//   guestFor(name)                     → the table row for a hero name (any case), or null
//   heldOnly(items, itemTable)         → only the Tabard items a hand holds (mainhand / offhand)
//   const g = await dressAsGuest(t, row)   puts his mesh on Tabard body t (built with body 'male', no LOD) → { mesh, grip, dispose() }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyTextureFilter, markPainted } from '../../../../../shared/texfilter.js';

import { ROOT, loadGuestModels, setGuestModels, guestFor, HELD_SLOTS, heldOnly } from '../../game/guest-names.js';
export { loadGuestModels, setGuestModels, guestFor, HELD_SLOTS, heldOnly };

// ---------------------------------------------------------------------------------------------------- his model
const loader = new GLTFLoader();
const models = new Map();   // url -> Promise<{ src mesh, material, boneNames, parentOf, hand }>
const firstSkinned = root => { let m = null; root.traverse(o => { if (!m && o.isSkinnedMesh) m = o; }); return m; };
const HAND = s => new RegExp(`^(hand|thumb|index|middle|ring|pinky)_.*${s}$|^hand_${s}$`);
/** The middle of the vertices a mesh's right hand carries (rest pose, the mesh's own space), as the guest page measures. */
function handCentre(mesh) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, pos = mesh.geometry.attributes.position;
  const re = HAND('r'), c = new THREE.Vector3(), p = new THREE.Vector3(); let n = 0;
  for (let i = 0; i < si.count; i++) {
    let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
    if (re.test(mesh.skeleton.bones[bi]?.name || '')) { c.add(p.fromBufferAttribute(pos, i)); n++; }
  }
  return n ? c.divideScalar(n) : null;
}
function loadModel(url) {
  if (!models.has(url)) models.set(url, loader.loadAsync(url).then(gltf => {
    const src = firstSkinned(gltf.scene);
    if (!src) throw new Error('no skinned mesh in ' + url);
    gltf.scene.updateMatrixWorld(true);
    const old = src.material;
    // his file asks for see-through blending on the whole body; a cut-out keeps any holes and draws in order (guest page)
    const material = new THREE.MeshLambertMaterial({ map: old.map, alphaTest: 0.5, side: THREE.DoubleSide });
    material.name = 'guest-body';
    if (material.map) { material.map.colorSpace = THREE.SRGBColorSpace; markPainted(material.map); }
    applyTextureFilter({ traverse: f => f({ isMesh: true, material }) });
    const parentOf = new Map();
    for (const b of src.skeleton.bones) parentOf.set(b.name, b.parent?.isBone ? b.parent.name : null);
    return { src, material, boneNames: src.skeleton.bones.map(b => b.name), parentOf, hand: handCentre(src), node: src.matrixWorld.clone() };
  }));
  return models.get(url);
}
const geoms = new Map();    // url + skeleton order -> his geometry with skin indices into that skeleton
function geometryFor(url, M, skeleton) {
  const key = url + '|' + skeleton.bones.map(b => b.name).join(',');
  if (geoms.has(key)) return geoms.get(key);
  const ix = new Map(skeleton.bones.map((b, i) => [b.name, i]));
  // each of his bones → the Tabard bone of the same name (a bone of his with no twin: its nearest parent that has one)
  const map = M.boneNames.map(n => { for (let x = n; x; x = M.parentOf.get(x)) if (ix.has(x)) return ix.get(x); return 0; });
  const g = M.src.geometry.clone();
  const si = g.attributes.skinIndex, out = new Uint16Array(si.count * 4);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = map[si.getComponent(i, k)];
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out, 4));
  geoms.set(key, g);
  return g;
}
const bodyOf = t => { let b = null; t.root.traverse(o => { if (!b && o.isSkinnedMesh && o.name === 'Body') b = o; }); return b; };
const underHolder = (o, top) => { for (let p = o; p && p !== top; p = p.parent) if (p.name && p.name.includes('@')) return true; return false; };

/** Put his model on Tabard body t (see the top). → { mesh, grip (m), dispose() } */
export async function dressAsGuest(t, row) {
  const url = new URL(row.model, ROOT).href;
  const M = await loadModel(url);
  const body = bodyOf(t);
  if (!body?.skeleton) throw new Error('guest model: the Tabard body has no skeleton');
  const mesh = new THREE.SkinnedMesh(geometryFor(url, M, body.skeleton), M.material);
  mesh.name = 'guest-body'; mesh.userData.guest = row.id;
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = body.receiveShadow;
  body.parent.add(mesh);
  mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale);
  mesh.updateMatrixWorld(true);
  // his vertices live in the Tabard body's bind space (the same rig): the body's skeleton and bind matrix skin them
  mesh.bind(body.skeleton, body.bindMatrix);
  // grip: his fist against the Tabard man's (the middle of each right hand), measured along the arm, or the table's number
  let grip = Number(row.grip);
  if (!Number.isFinite(grip)) {
    const ours = handCentre(body);
    grip = M.hand && ours ? Math.abs(M.hand.x) - Math.abs(ours.x) : 0;
  }
  const bones = t.bones;
  const dir = { r: bones.middle_01_r?.position.clone().normalize(), l: bones.middle_01_l?.position.clone().normalize() };
  const _s = new THREE.Matrix4();
  /** Every frame after the body's own update: the body's own parts stay hidden, held items sit in his fist. */
  function tick() {
    t.group.traverse(o => { if (o.isMesh && o !== mesh && o.visible && !underHolder(o, t.group)) o.visible = false; });
    if (!grip) return;
    for (const s of ['r', 'l']) {
      const b = bones['hand_' + s]; if (!b || !dir[s]) continue;
      for (const c of b.children) {
        if (c.isBone || !c.name.includes('@') || c.matrixAutoUpdate) continue;
        const snap = c.userData.guestGrip;
        if (snap && snap.equals(c.matrix)) continue;                    // already in his fist
        // a new holder, or Tabard put it back (drawn from the hip, a re-equip): slide it along the hand once
        _s.makeTranslation(dir[s].x * grip, dir[s].y * grip, dir[s].z * grip);
        c.matrix.premultiply(_s); c.matrixWorldNeedsUpdate = true;
        c.userData.guestGrip = c.matrix.clone();
      }
    }
  }
  const update = t.update;
  t.update = dt => { update(dt); tick(); };
  t.guest = row.id;
  tick();
  return {
    mesh, grip, tick,
    dispose() { t.update = update; mesh.parent?.remove(mesh); delete t.guest; },
  };
}
