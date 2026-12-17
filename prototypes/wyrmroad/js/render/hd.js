// THE BODIES (since R2, 2026-12-16: the only ones): enemies are fal.ai models (avatar-3d/fal, js/fal.js), heroes and
// story people are Tabard characters (avatar-3d/tabard, js/tabard.js), the giants are built from the kits
// (js/render/giants.js). Who gets which model: hd-map.js + data/hd-models.json. Both runtimes and their catalogs are
// imported straight from avatar-3d, never copied, so a model fixed or added there shows up here as is.
//
//   const kit = await loadHdKit();            // null when the catalogs cannot load (stand-ins stay; a console warning)
//   kit.specFor(data, e) → spec | null        // hd-map.js hdSpecFor
//   const body = await buildHd(spec, { hull, pace, low })   // hull(mesh) → its outline material (actors.js), or null;
//                                             // pace: awaited between a Tabard build's heavy steps (a frame each)
// Every body has one shape: { obj, kind: 'fal' | 'tabard' | 'giant' | 'library', h, mats, anim, play(name, { dur, wind }),
// loop(name, rate, fade), update(dt), dispose() } — so the rest of the drawing code does not care which model it moves. Wyrmroad clip names map to the model's clips through hd-models.json `clips`; a one-shot is
// sped up so the model clip's blow (hd-models.json `strike`) lands on the sim's wind-up, or fitted to its duration.
// Enemy bodies arrive as ~10 body-part meshes on one skeleton and one texture: they are merged into ONE skinned mesh
// (one draw call; the merged geometry is shared by every enemy of that body).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFalCharacter, loadCatalog, CLIPS as FAL_CLIPS, glb as falGlb } from '../../../../avatar-3d/fal/js/fal.js';
import { BEAST_CLIPS } from '../../../../avatar-3d/fal/js/beast.js';
import { createTabard, loadTabardData, CLIPS as TABARD_CLIPS } from '../../../../avatar-3d/tabard/js/tabard.js';
import { hdIndex, hdSpecFor, pickClip } from './hd-map.js';
import { addAnims } from '../../../../avatar-3d/tabard/js/anims-extra.js';
import { EXTRA } from '../../../../avatar-3d/tabard/js/anims-catalog.js';
import { kindsOf, extraFor, clipsFor } from './hd-clips.js';
import { recolourBody } from '../../../../model-library/js/recolour.js';
import { buildGiant, flameAura } from './giants.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSwing } from './hang.js';
import { paintedGlow } from './glow.js';

// ------------------------------------------------------------------------------------------------ worn at the hip (R3)
// An Arcanist's focus (a tome, a lantern, an orb) or a Warden's censer is worn at the hip: the staff / the shield keeps
// the hands. The Tabard prop's own painted model (models/props/<id>.glb), scaled to HIP_H, hung by its top from a point
// that rides with the hip bone on the left side — and (R5, lead: "they sway with the hips at a fixed offset") it HANGS
// from there: a damped pendulum (js/render/hang.js) that a walk sets swaying, a roll flings and a stop lets settle, never
// tipped by the hip's own rocking. One load per prop, cloned per body.
const HIP_H = 0.3, hipModels = new Map();
function hipModel(id) {
  if (!hipModels.has(id)) hipModels.set(id, new GLTFLoader().loadAsync(new URL(`../../../../avatar-3d/tabard/models/props/${id}.glb`, import.meta.url).href).then(g => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
    const k = HIP_H / Math.max(0.05, size.y, size.x, size.z);
    m.scale.setScalar(k); m.position.set(-(box.min.x + box.max.x) / 2 * k, -box.max.y * k, -(box.min.z + box.max.z) / 2 * k);
    const wrap = new THREE.Group(); wrap.name = 'hip:' + id; wrap.add(m); return wrap;
  }));
  return hipModels.get(id);
}
const _hp = new THREE.Vector3(), _hq = new THREE.Quaternion(), _he = new THREE.Euler();
/**
 * Hang a prop at the body's left hip (body space: +z ahead, +x its left). The hang point is fixed in the hip bone's own
 * space (it rides the hip through a twist); the prop's pivot lives in the body's root and swings under that point.
 * → { pivot, step(dt) } — step after the body's bones are posed (every frame for a hero).
 */
function hangAtHip(t, prop) {
  const bone = t.bones?.pelvis || t.bones?.spine_01; if (!bone) return null;
  t.group.updateMatrixWorld(true);
  const at = t.group.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  at.x += 0.2; at.y += 0.02; at.z += 0.05;
  const off = bone.worldToLocal(t.group.localToWorld(at.clone()));     // the hang point in the hip bone's space
  const pivot = new THREE.Group(); pivot.name = 'hip-pivot'; pivot.position.copy(at);
  pivot.add(prop); t.group.add(pivot);
  prop.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const sw = createSwing({ length: HIP_H * 0.75, damping: 5, max: 0.6, push: 0.35 });   // (tied close at the belt: a short, damped swing)
  return {
    pivot, swing: sw,
    step(dt) {
      bone.updateWorldMatrix(true, false);
      _hp.copy(off).applyMatrix4(bone.matrixWorld);
      t.group.getWorldQuaternion(_hq); _he.setFromQuaternion(_hq, 'YXZ');
      const { fwd, side } = sw.step(dt, [_hp.x, _hp.y, _hp.z], _he.y);
      pivot.position.copy(t.group.worldToLocal(_hp));
      pivot.rotation.set(-fwd, 0, side);
    },
  };
}

let STROKES = {}, strokesP = null;
/** Tabard's measured strokes: where each attack clip lands its blow (s) — the one-shot is sped so it meets the wind-up. */
const loadStrokes = () => strokesP ??= fetch(new URL('../../../../avatar-3d/tabard/data/anims/strokes.json', import.meta.url)).then(r => (r.ok ? r.json() : {})).then(j => { STROKES = j.clips || {}; }).catch(() => {});

let KIT = null;
export function loadHdKit() {
  if (!KIT) KIT = (async () => {
    const soft = p => p.catch(e => { console.warn('[wyrmroad] high-detail models:', e?.message || e); return null; });
    const [map, fal, tabard, anims] = await Promise.all([
      soft(fetch(new URL('../../data/hd-models.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('hd-models.json ' + r.status); return r.json(); })),
      soft(loadCatalog()), soft(loadTabardData()), soft(falGlb('models/final/anims.glb')),
    ]);
    const H = hdIndex(map, fal, tabard);
    if (!H.ok) return null;
    const falLen = {};
    for (const c of anims?.animations || []) falLen[c.name] = c.duration;
    return { H, falLen, specFor: (data, e) => hdSpecFor(H, data, e) };
  })();
  return KIT;
}

// ------------------------------------------------------------------------------------------------ shared pieces
const FAL_KEYS = new Map(FAL_CLIPS.map(([k, lib]) => [k, lib]));
// four-legged bodies (catalog skeleton 'quadruped') move by avatar-3d/fal/js/beast.js: its keys, and its one-shot lengths
// (beast.js keeps them to itself: the same numbers here, only used to fit a one-shot to the sim's timing)
const BEAST_LEN = { attack: 0.9, hit: 0.5, death: 1.3 };
const heights = new Map();                  // model id → { h, minY } measured once at rest
const mergedGeo = new Map();                // fal body id → the body's parts merged into one geometry (shared)

function measure(id, group) {
  if (heights.has(id)) return heights.get(id);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3(), b = new THREE.Box3();
  group.traverse(o => { if (o.isSkinnedMesh && o.visible) { o.skeleton.update(); o.computeBoundingBox(); b.copy(o.boundingBox).applyMatrix4(o.matrixWorld); box.union(b); } });
  const m = { h: Math.max(0.3, box.max.y - box.min.y), minY: box.min.y };
  heights.set(id, m);
  return m;
}

/** fal bodies: the body parts (one skeleton, one texture) as one skinned mesh. Returns the mesh, or null to keep the parts. */
function mergeParts(c, bodyId) {
  const parts = Object.values(c.regions || {});
  if (parts.length < 2) return null;
  const ref = parts[0], names = Object.keys(ref.geometry.attributes).sort().join();
  const same = parts.every(p => p.parent === ref.parent && p.bindMatrix.equals(ref.bindMatrix)
    && Object.keys(p.geometry.attributes).sort().join() === names && !Object.keys(p.geometry.morphAttributes).length
    && p.skeleton.bones.length === ref.skeleton.bones.length && p.skeleton.bones.every((bn, i) => bn === ref.skeleton.bones[i])
    && !!p.geometry.index === !!ref.geometry.index);
  if (!same) return null;
  let geo = mergedGeo.get(bodyId);
  if (geo === undefined) { geo = mergeGeometries(parts.map(p => p.geometry), false) || null; mergedGeo.set(bodyId, geo); }
  if (!geo) return null;
  const m = new THREE.SkinnedMesh(geo, ref.material);
  m.name = 'hd-body'; m.frustumCulled = false; m.castShadow = true;
  ref.parent.add(m); m.bind(ref.skeleton, ref.bindMatrix);
  for (const p of parts) { p.removeFromParent(); if (p !== ref) p.material.dispose(); }   // never drawn: nothing compiled
  return m;
}

/**
 * R10.3 (phone frame): on Low a fal body's fingers are folded into its hands. The body is built with `fingers: false`
 * (fal.js: no finger tracks in its clips, the fingers held in one pose — a fist round a weapon, else a loose curl), so 40
 * of its 65 bones never move: each finger point is put where that pose holds it, its weight goes to the hand, and the
 * finger bones leave the skeleton and the scene. Every frame then walks, poses and sends 25 bones instead of 65 (16 foes:
 * ~640 bones fewer) and the drawn body is the same at a phone's size. One folded geometry per body and grip, shared.
 */
const foldedGeo = new Map();
const _fm = new THREE.Matrix4(), _fi = new THREE.Matrix4(), _fv = new THREE.Vector3(), _fn = new THREE.Vector3(), _fa = new THREE.Vector3(), _fb = new THREE.Vector3();
function foldFingers(c, mesh, bodyId) {
  const fingers = new Set(c.fingerBones || []);
  if (!fingers.size || !mesh?.skeleton) return false;
  // only when the merged body is the one skinned mesh on these bones (a worn skinned piece would still need the fingers)
  let others = false;
  c.group.traverse(o => { if (o.isSkinnedMesh && o !== mesh && o.skeleton?.bones.some(b => fingers.has(b))) others = true; });
  if (others) return false;
  c.update(0);                                   // the fingers take their held pose
  c.group.updateMatrixWorld(true);
  const sk = mesh.skeleton, bones = sk.bones;
  const handOf = b => { let p = b.parent; while (p && !/^hand_[lr]$/.test(p.name)) p = p.parent; return p; };
  const held = c.held || { l: false, r: false };
  const key = `${bodyId}|${held.l ? 1 : 0}${held.r ? 1 : 0}`;
  let f = foldedGeo.get(key);
  if (!f) {
    const n = bones.length, kept = [], newIdx = new Int32Array(n).fill(-1), to = new Int32Array(n);
    for (let i = 0; i < n; i++) if (!fingers.has(bones[i])) { newIdx[i] = kept.length; kept.push(i); }
    // per finger bone: the transform that carries a point from the finger's pose to the same place moved by its hand
    // (S = bone world × bone inverse; X = S_hand⁻¹ × S_finger, in the mesh's own space through its bind matrix)
    const X = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      if (!fingers.has(bones[i])) { to[i] = i; continue; }
      const h = handOf(bones[i]), hi = bones.indexOf(h);
      if (hi < 0) return false;
      to[i] = hi;
      const sh = new THREE.Matrix4().multiplyMatrices(h.matrixWorld, sk.boneInverses[hi]);
      const sf = new THREE.Matrix4().multiplyMatrices(bones[i].matrixWorld, sk.boneInverses[i]);
      X[i] = new THREE.Matrix4().copy(mesh.bindMatrixInverse).multiply(sh.invert()).multiply(sf).multiply(mesh.bindMatrix);
    }
    const geo = mesh.geometry.clone();
    const pos = geo.attributes.position, nor = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const e = new Float32Array(16);
    for (let v = 0; v < pos.count; v++) {
      let fw = 0, tw = 0;
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); tw += w; if (w > 0 && X[si.getComponent(v, k)]) fw += w; }
      if (fw > 0) {
        // the point under its pose: the weighted mix of where each finger holds it and where the rest of its bones leave it
        e.fill(0);
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(v, k); if (!(w > 0)) continue;
          const m = X[si.getComponent(v, k)]; const el = m ? m.elements : null;
          for (let q = 0; q < 16; q++) e[q] += w * (el ? el[q] : (q % 5 === 0 ? 1 : 0));
        }
        _fm.fromArray(e).multiplyScalar(1 / Math.max(1e-6, tw));
        _fv.fromBufferAttribute(pos, v).applyMatrix4(_fm); pos.setXYZ(v, _fv.x, _fv.y, _fv.z);
        if (nor) { _fn.fromBufferAttribute(nor, v).transformDirection(_fm); nor.setXYZ(v, _fn.x, _fn.y, _fn.z); }
      }
      for (let k = 0; k < 4; k++) si.setComponent(v, k, newIdx[to[si.getComponent(v, k)]]);
    }
    pos.needsUpdate = true; if (nor) nor.needsUpdate = true; si.needsUpdate = true;
    geo.computeBoundingSphere();
    f = { geo, kept };
    foldedGeo.set(key, f);
  }
  const skel = new THREE.Skeleton(f.kept.map(i => bones[i]), f.kept.map(i => sk.boneInverses[i].clone()));
  mesh.geometry = f.geo;
  mesh.bind(skel, mesh.bindMatrix);
  for (const b of fingers) if (!fingers.has(b.parent)) b.removeFromParent();   // (the finger chains leave the scene)
  return true;
}

/**
 * Make every material fade-able without a shader rebuild (alphaHash, as the old bodies), remember its base look, and
 * (R6.7) make its emissive light the painting instead of covering it with one flat colour (js/render/glow.js) — the
 * hit flash, tells, burn and ice tints of actors.js then never turn a body into a flat tan / white cut-out.
 */
export function prepMats(obj) {
  const mats = new Set();
  obj.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.outline) return;
    for (const m of [].concat(o.material)) {
      m.alphaHash = true;
      paintedGlow(m);
      m.userData.baseColor = m.color?.clone();
      if (m.emissive) { m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = m.emissiveIntensity ?? 1; }
      mats.add(m);
    }
  });
  return [...mats];
}

/** The play / loop / update part every high-detail body shares. impl: { play(key, fade), update(dt), len(key), has(key) } */
function driver(H, impl, strike) {
  let cur = '', key = null, rate = 1;
  return {
    get anim() { return cur; },
    play(name, { dur = 0, fade = 0.08, wind = 0 } = {}) {
      const k = impl.direct?.(name, true) || pickClip(H, name, impl.has, { once: true }); cur = name;
      if (!k) return;
      impl.play(k, fade); key = k;
      const len = impl.len(k) || 0.6, s = impl.strike?.(k) ?? strike?.[k];
      if (name === 'dead') rate = dur > 0 ? Math.min(2.5, Math.max(1, len / dur)) : 1;
      else if (wind > 0.05 && s) rate = Math.min(4, Math.max(0.6, s / wind));
      else rate = dur > 0 ? Math.min(4, Math.max(0.5, len / dur)) : 1;
    },
    loop(name, r = 1, fade = 0.15, speed = null) {
      if (impl.gait) name = impl.gait(name, speed);
      const k = impl.direct?.(name, false) || pickClip(H, name, impl.has);
      if (k && k !== key) { impl.play(k, fade); key = k; }
      cur = name; rate = impl.loopRate ? impl.loopRate(k, r, speed) : r;
    },
    /** a one-shot by its model clip key (the get-up), fitted to `dur` seconds */
    playKey(k, dur = 0, fade = 0.12) { impl.play(k, fade); key = k; cur = k; const len = impl.len(k) || 0.6; rate = dur > 0 ? Math.min(4, Math.max(0.5, len / dur)) : 1; },
    /** false when the body did not move this frame (a far Tabard person between its clip steps) */
    update(dt) { return impl.update(dt * rate); },
  };
}

// ------------------------------------------------------------------------------------------------ fal enemies
async function buildFal(kit, spec, { hull = null, low = false } = {}) {
  const c = await createFalCharacter(spec.body, { fingers: !low });   // (Low: fingers held still, then folded — foldFingers)
  const m0 = measure('fal:' + spec.body, c.group);
  const merged = mergeParts(c, spec.body);
  // the body's own weapon, or the one hd-models.json names (null: empty hands)
  const jobs = [];
  if (spec.weapon) jobs.push(c.equip('weapon', spec.weapon).catch(e => console.warn('[wyrmroad] weapon', spec.weapon, e?.message)));
  if (spec.offhand) jobs.push(c.equip('offhand', spec.offhand).catch(e => console.warn('[wyrmroad] offhand', spec.offhand, e?.message)));
  await Promise.all(jobs);
  if (low && merged) foldFingers(c, merged, spec.body);
  const obj = new THREE.Group(); obj.name = 'hd:' + spec.body; obj.add(c.group);
  c.group.position.y = -m0.minY;                       // feet on the ground
  if (spec.recolour) recolourBody(c.group, spec.recolour);   // a hue shift that keeps the painting (before the materials are listed)
  const mats = prepMats(obj);
  const bodyMats = mats.filter(m => merged ? m === merged.material : true);
  if (spec.tint) { const t = new THREE.Color(spec.tint); for (const m of bodyMats) { m.color.lerp(t, spec.tintK); m.userData.baseColor = m.color.clone(); } }
  if (spec.glow) for (const m of bodyMats) { m.emissive.set(spec.glow); m.emissiveIntensity = 0.55; m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = 0.55; }
  if (hull && merged && !spec.ghost) { const om = hull(merged); if (om) mats.push(om); }
  // a giant ghost (Aldric Eternal, the Lantern Wraith): tongues of flame licking up round its body
  const aura = spec.aura ? flameAura(c.group, new THREE.Box3().setFromObject(c.group), spec.aura) : null;
  const beast = kit.H.bodies.get(spec.body)?.skeleton === 'quadruped';
  const clipsOf = beast
    ? { has: k => BEAST_CLIPS.includes(k), len: k => BEAST_LEN[k] || 1 }
    : { has: k => FAL_KEYS.has(k) && !!kit.falLen[FAL_KEYS.get(k)], len: k => kit.falLen[FAL_KEYS.get(k)] || 0 };
  const d = driver(kit.H, { ...clipsOf, play: (k, fade) => c.play(k, fade), update: dt => c.update(dt) }, kit.H.map.strike);
  return {
    obj, kind: 'fal', h: m0.h, mats, fal: c, hd: true, alpha: spec.ghost || 1,
    get anim() { return d.anim; }, play: d.play, loop: d.loop,
    update(dt) { d.update(dt); aura?.update(dt); },
    dispose() { for (const m of mats) m.dispose(); aura?.dispose(); },
  };
}

// ------------------------------------------------------------------------------------------------ Model Library troops (R4)
// The squads' fodder (owner D3: "use the free Model Library troops"): a Meshy model from model-library/, loaded and
// armed exactly as Oathwild draws its library monsters (its js/client/render/library-mobs.js, Grimring's loader and
// weapons — imported, never copied), wrapped in the same body shape as a fal body. One 8k-triangle mesh on 24 bones:
// cheaper than a fal body. Each body gets its own copies of the shared material (its hit flash and dead fade are its own).
let LIBMOD = null;
const LIB_CLIPS = {
  bandit: { idle: 'idle', ready: 'ready', walk: 'walk', run: 'run', attack: 'attack', cast: 'attack2', channel: 'ready', hit: 'hit', death: 'death' },
  cultist: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'run', attack: 'attack', cast: 'cast2', channel: 'cast2', hit: 'hit', death: 'death' },
  zombie: { idle: 'idle', ready: 'idle', walk: 'shamble', run: 'walk', attack: 'attack', cast: 'scream', channel: 'scream', hit: 'hit', death: 'death' },
  skeleton_warrior: { idle: 'idle', ready: 'ready', walk: 'walk', run: 'run', attack: 'attack', cast: 'attack2', channel: 'ready', hit: 'hit', death: 'death' },
};
const LIB_LEN = { attack: 1.0, cast: 1.2, hit: 0.6, death: 1.4 };
const LIB_LOOP = { idle: 'idle', ready: 'ready', walk: 'walk', run: 'run', block: 'ready', jump: 'idle', cheer: 'ready', guard: 'ready' };
// R6.8 (lessons rule 77: no untextured models): the troops hold painted props, not Grimring's code-built weapons — the
// fal weapon ids (avatar-3d/fal/data/catalog.json, each one a painted Tabard held prop, models/props/held_<id>.glb; the
// same models the fal foes hold). A prop file is long along its own +Y (Blender +Z), the grip (the middle of the fist) at
// its origin; turned onto +Z it follows Grimring's convention for the Meshy hands (grimring/js/render/weapons.js HOLD:
// the grip 7 cm down the hand bone, the weapon along the bone's +Z), so the same grip numbers hold it — in the RightHand
// / LeftHand bone, with the clone's scale undone so a sword is a sword's size. `LIB_GRIP` = which of Grimring's holds
// a prop uses (clubs hang forward from the fist, staves stand up beside the caster), else the plain hand hold.
const LIB_GRIP = { 'spiked-club': 'club', 'bone-club': 'club', mace: 'club', 'glass-pipe': 'rodstaff', staff: 'rodstaff', 'root-staff': 'rodstaff', 'hag-staff': 'rodstaff' };
let GRIM = null;
async function armLibrary(c, weapon, H, height) {
  const sides = Object.entries(weapon || {}).filter(([, id]) => id && H?.weapons.has(id));
  if (!sides.length) return;
  GRIM ??= import('../../../grimring/js/render/weapons.js');
  const { HOLD } = await GRIM;
  const sizeK = Math.max(0.7, Math.min(1.6, height / 1.75));        // as library-mobs.js sizes Grimring's weapons
  for (const [side, id] of sides) {
    const hand = side === 'left' ? c.bones.hand_l : c.bones.hand_r; if (!hand) continue;
    const it = H.weapons.get(id);
    const g = await falGlb(it.file);
    const inner = g.scene.clone(true); inner.rotation.x = Math.PI / 2;       // the file's +Y (its length) onto +Z
    inner.traverse(m => {
      if (!m.isMesh) return;
      const src = m.material, map = src.map || src.emissiveMap || null;
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      m.material = new THREE.MeshLambertMaterial({ map, color: map ? 0xffffff : src.color, side: THREE.DoubleSide });   // its own copy: the body's flash and fade
      m.material.name = 'held:' + id; m.castShadow = true; m.frustumCulled = false;
    });
    c.group.updateMatrixWorld(true);
    const hold = HOLD[LIB_GRIP[id]] || HOLD[side] || HOLD.right;
    const s = hand.getWorldScale(new THREE.Vector3()).x;
    const holder = new THREE.Group(); holder.name = 'held:' + side;
    holder.scale.setScalar(sizeK / s);
    holder.position.set(hold.pos[0] / s, hold.pos[1] / s * sizeK, hold.pos[2] / s);
    holder.rotation.set(...hold.rot);
    holder.add(inner); hand.add(holder);
  }
}

async function buildLibrary(kit, spec, { hull = null } = {}) {
  LIBMOD ??= import('../../../oathwild/js/client/render/library-mobs.js');
  // empty hands from the loader (no Grimring code weapons), then the painted props (armLibrary)
  const c = await (await LIBMOD).createLibraryBody({ model: spec.model, height: spec.height, clips: LIB_CLIPS[spec.model] || null, weapon: {} });
  let skin = null;
  c.group.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.frustumCulled = false; if (o.isSkinnedMesh && !skin) skin = o; } });
  if (spec.recolour) recolourBody(c.group, spec.recolour);
  // (armed after the recolour: the props keep their own painting)
  try { await armLibrary(c, spec.weapon, kit?.H, spec.height); } catch (e) { console.warn('[wyrmroad] troop weapon', JSON.stringify(spec.weapon), e?.message || e); }
  const obj = new THREE.Group(); obj.name = 'hd:lib-' + spec.model; obj.add(c.group);
  const mats = prepMats(obj);
  if (hull && skin) { const om = hull(skin); if (om) mats.push(om); }
  const d = driver(null, {
    has: k => k in LIB_LEN || k in LIB_LOOP,
    direct: (name, once) => (name === 'dead' ? 'death' : name === 'hit' ? 'hit' : !once ? LIB_LOOP[name] || 'idle' : /cast|shoot|throw|pray|point|channel|summon/i.test(name) ? 'cast' : 'attack'),
    strike: k => (k === 'attack' || k === 'cast' ? 0.42 : null),
    len: k => LIB_LEN[k] || 0.8,
    play: (k, fade) => c.play(k, fade),
    update: dt => c.update(dt),
  }, null);
  return {
    obj, kind: 'library', h: spec.height, mats, hd: true,
    get anim() { return d.anim; }, play: d.play, loop: d.loop, update: d.update,
    dispose() { for (const m of mats) m.dispose(); },
  };
}

// ------------------------------------------------------------------------------------------------ the bat (R5.1)
// Wingspawn and Gloomwing are the Fauna Kit's bat (faunakit makeBird('bat'): painted fur, a leather membrane between its
// finger bones, ears; one instanced mesh, the wing beat in its own shader) at a monster's size: its wingspan = the
// entry's `span` (m). It always flies, wings beating; a swoop strikes with big fast strokes and a dive, a hit throws
// it sideways, the fallen glide down on their side. Its own material clone (same program) so its flash and fade are its own.
let FAUNA = null;
const BAT_SEED = 7;
const packRGB = c => Math.round(c.r * 255) * 65536 + Math.round(c.g * 255) * 256 + Math.round(c.b * 255);
async function buildBat(spec) {
  FAUNA ??= import('../../../../faunakit/js/draw.js');
  const K = await FAUNA;
  const one = K.makeBird('bat', { seed: BAT_SEED, look: spec.look ?? 0, quality: 'high' });
  const mesh = one.object, base = mesh.material;
  const m = base.clone(); m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey;
  m.defines = { ...(base.defines || {}) }; m.userData = { ...base.userData };
  mesh.material = m; mesh.castShadow = true; mesh.frustumCulled = false;
  // the creature's own colours (enemies.json look.colors: body, belly, accent) on the three paint slots
  const C = spec.colors;
  if (C) {
    const col = mesh.geometry.getAttribute('iCol'), c = new THREE.Color();
    // lifted so a night creature still reads against a dark street (lessons rule 104): body ≥ 30 % light, belly ≥ 42 %
    const hsl = { h: 0, s: 0, l: 0 };
    const srgb = (hex, minL) => { c.set(hex); c.getHSL(hsl); if (hsl.l < minL) c.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), minL); c.convertLinearToSRGB(); return packRGB(c); };
    col.setXYZ(0, srgb(C.body || '#5a4030', 0.3), srgb(C.belly || C.body || '#8a6a50', 0.42), srgb(C.accent || '#2e221c', 0.22)); col.needsUpdate = true;
  }
  const span = one.wingSpan || 0.3, k = spec.span / span;       // drawn scale: wingspan → spec.span
  const h = (spec.height || 1) / k;                              // so actors.js scales it by height / h = k
  const lift = new THREE.Group(); lift.add(mesh); lift.position.y = h * 0.35;
  const obj = new THREE.Group(); obj.name = 'hd:bat'; obj.add(lift);
  const mats = prepMats(obj);
  let cur = 'idle', t = Math.random() * 4, once = 0, onceLen = 0.5, onceName = '', dead = false, moving = 0;
  const pose = () => {
    const strike = once > 0 && onceName === 'attack', hit = once > 0 && onceName === 'hit';
    const u = onceLen > 0 ? 1 - once / onceLen : 1;
    const mode = dead ? 'glide' : strike ? 'takeoff' : 'flap';
    const pitch = dead ? -1.1 : strike ? 0.55 * Math.sin(Math.PI * u) : moving * 0.25;
    const bank = dead ? 1.3 : hit ? 0.7 * Math.sin(Math.PI * u) : 0.12 * Math.sin(t * 1.7);
    one.pose({ mode, t, at: [0, dead ? -h * 0.3 : 0, 0], yaw: 0, pitch, bank });
  };
  pose();
  return {
    obj, kind: 'bat', h, mats, hd: true,
    get anim() { return cur; },
    play(name, { dur = 0 } = {}) {
      cur = name;
      if (name === 'dead') { dead = true; return; }
      dead = false;
      onceName = name === 'hit' ? 'hit' : 'attack'; onceLen = once = Math.max(0.25, dur || 0.5);
    },
    loop(name, rate = 1, fade, speed = null) { cur = name; if (name !== 'dead') dead = false; moving = speed != null ? Math.min(1, speed / 4) : name === 'walk' || name === 'run' ? 1 : 0; },
    update(dt) { if (!dead) t += dt * (1 + moving * 0.6 + (once > 0 && onceName === 'attack' ? 0.5 : 0)); once = Math.max(0, once - dt); pose(); },
    dispose() { for (const x of mats) x.dispose(); one.dispose(); },
  };
}

// ------------------------------------------------------------------------------------------------ Tabard people
async function buildTabard(kit, spec, { hull = null, clothDetail = 'low', pace = null, lod = null } = {}) {
  // lod (Tabard P2): far from the camera a person is drawn as two meshes (actors.js asks for it on Low for everyone but heroes)
  const t = await createTabard({ body: spec.body, items: spec.items, clip: 'idle', calm: 0.35, look: spec.look || null, banner: spec.banner || null, bannerOn: spec.bannerOn || null, clothDetail, pace, lod, ...(spec.display || {}) });   // a hero's banner + helmet / cape / face cover (its saved look)
  const m0 = measure('tabard:' + spec.body, t.group);
  const obj = new THREE.Group(); obj.name = 'hd:tabard-' + spec.body; obj.add(t.group);
  t.group.position.y = -m0.minY;
  t.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  // R3: a focus or censer at the hip (its own materials, so it fades with the body)
  let hip = null;
  if (spec.hip) { try { const m = await hipModel(spec.hip); const c = m.clone(true); c.traverse(o => { if (o.isMesh) o.material = o.material.clone(); }); hip = hangAtHip(t, c); } catch (e) { console.warn('[wyrmroad] hip', spec.hip, e?.message || e); } }
  const mats = prepMats(obj);
  let body = null; t.group.traverse(o => { if (o.isSkinnedMesh && o.visible && !body) body = o; });
  if (hull && body) { const om = hull(body); if (om) mats.push(om); }
  // Tabard's extra clips (2026-12-03, js/render/hd-clips.js): moves by what is held, the new run, two staggers, a fall and
  // a get-up; strike moments from Tabard's measured strokes. Clip data is fetched per kind held, built ahead.
  let x = null, hits = 0;
  try {
    x = await addAnims(t);
    if (spec.dual && t.worn.mainhand && !t.worn.offhand) x.offhandCopy(true);   // a blade with no Tabard off-hand item: the main one mirrored
    loadStrokes();
    const k0 = kindsOf(t.worn.mainhand, t.worn.offhand, kit.H.items, !!spec.dual);
    await x.warm(['run', 'hit2', 'fall']);
    x.warm(clipsFor(Object.keys(kit.H.map.clips || {}), k0)).catch(() => {});
  } catch (e) { console.warn('[wyrmroad] Tabard extra clips:', e?.message || e); x = null; }
  const kinds = () => kindsOf(t.worn.mainhand, t.worn.offhand, kit.H.items, !!spec.dual);
  // R10.3: the face keeps small pictures for its expressions, painted the first time one shows — a whole face repaint
  // (~0.4 s on a slowed phone) the first time a hero cheers mid-fight. Painted now, behind the loading cover.
  try { t.layers?.face?.setEmoteExpression?.('smile'); t.layers?.face?.setEmoteExpression?.(null); } catch { /* an older face layer */ }
  const d = driver(kit.H, {
    has: k => k in TABARD_CLIPS,
    direct: (name, once) => {
      if (!x) return null;
      if (name === 'hit' && once) return x.clipFor('hit2') && hits++ % 2 ? 'hit2' : null;
      if (name === 'dead') return x.clipFor('fall') ? 'fall' : null;
      const c = extraFor(name, kinds());
      return c && x.clipFor(c) ? c : null;
    },
    strike: k => (x && EXTRA[k] ? STROKES[k]?.contact ?? null : null),
    // the new run is planned at x.runSpeed m/s: the game's run rate (speed / 6) becomes speed / that, so the feet keep pace
    // the new walk (Tabard P1b, heel-toe, feet planted) likewise at the ground speed / x.walkSpeed; faster than 1.7× its
    // own speed (~2.5 m/s — the heroes' 4.2 m/s walk is a brisk one) the walk would need 200+ steps a minute, so the
    // hero jogs: the new run at that ground speed (its rate from the speed, not from the walk's rate)
    gait: (name, speed) => (x && name === 'walk' && speed > 1.7 * x.walkSpeed && x.clipFor('run') ? 'run' : name),
    loopRate: (k, r, speed) => (x && k === 'run' ? Math.min(3, speed > 0.05 ? speed / x.runSpeed : r * 6 / x.runSpeed) : x && k === 'walk' && speed > 0.05 ? Math.max(0.5, Math.min(1.7, speed / x.walkSpeed)) : r),
    len: () => t.duration(),
    play: (k, fade) => t.play(k, fade),
    update: dt => t.update(dt),
  }, kit.H.map.strike);
  return {
    obj, kind: 'tabard', h: m0.h, tabard: t, hd: true, baseKey: spec.baseKey,
    /** the body's materials (flash, tells, burn, ice, fade); R10.3: with the far model (Low) its one material joins once
     *  it is built, so a hero drawn far still flashes when hit (a colour change only: no shader is rebuilt) */
    get mats() { const fm = t.lod?.meshes?.[0]?.material; if (fm && !mats.includes(fm)) mats.push(fm); return mats; },
    /** Restyle face + hair in place (same body and gear). New layer materials are made fade-able like the rest. */
    async setLook(look) { await t.setLook(look); for (const m of prepMats(obj)) if (!mats.includes(m)) mats.push(m); },
    get anim() { return d.anim; }, play: d.play, loop: d.loop,
    update(dt) { const moved = d.update(dt); hip?.step(dt); return moved; },   // (false: far, between clip steps — R10.3)
    /** the hip prop's hanger (R5: a pendulum under the hip point) — shots and tests read its swing */
    get hip() { return hip; },
    /** getting up from the ground (Tabard standUp, fitted to `dur`); false = no clip, the old blend to standing */
    standUp(dur = 0.6) { if (!x?.clipFor('standUp')) return false; d.playKey('standUp', dur); return true; },
    /** Story scenes: the mouth moves like speech while a line is written; a mood on the face (Tabard's own expressions). */
    talk(on) { if (!!on !== !!t.talking) t.setTalking(!!on); },
    mood(name) { const e = MOOD_FACE[name] || 'neutral'; if (t.expression !== e) t.setExpression(e); },
    /** The hip bone (the belt lantern hangs there) */
    get hips() { return t.bones?.pelvis || t.bones?.spine_01 || null; },
    dispose() { for (const m of mats) m.dispose(); t.dispose(); },
  };
}

/** Story moods → Tabard's face expressions (js/face.js EXPRESSIONS). */
const MOOD_FACE = { neutral: 'neutral', happy: 'smile', sad: 'sad', angry: 'angry', surprised: 'surprised', afraid: 'surprised' };

/** Build the body a spec names (throws when the model cannot load: the caller keeps the stand-in and says so). */
export async function buildHd(spec, opts = {}) {
  if (spec.type === 'giant') return buildGiant(spec, opts);
  if (spec.type === 'bat') return buildBat(spec, opts);
  const kit = await loadHdKit();
  if (!kit) throw new Error('the character models are not available');
  return spec.type === 'tabard' ? buildTabard(kit, spec, opts) : spec.type === 'library' ? buildLibrary(kit, spec, opts) : buildFal(kit, spec, opts);
}
