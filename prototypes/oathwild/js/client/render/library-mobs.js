// Monsters drawn with the Model Library's Meshy models (model-library/README.md; owner 2026-11-29). Which monster uses
// which model, at what height, with which clips and weapons: data/library-mobs.json. The loading is Grimring's
// (prototypes/grimring/js/render/actor.js loadModel: each GLB loaded once, its clips made "in place" so the server owns
// movement) and so are the weapons in the empty hands (grimring/js/render/weapons.js). This file only wraps a clone in
// the same object a fal body is (render/actors.js: group, play(key, fade), update(dt), clip, bones.hand_l / hand_r).
//
//   const spec = await libraryMob(defId)      → { model, height, clips, weapon } | null (not mapped, or ?mobs=off)
//   const body = await createLibraryBody(spec) → throws if the model cannot load (actors.js then uses the old body)
//
// Cheap to draw: every clone of a model shares ONE material (made once, Lambert like the fal bodies, with the model's
// colour + normal maps) and its geometry; a mesh is culled off screen with a sphere grown for its swings and its fall.
// Nothing here loads before the first mapped monster comes into view (the title screen and Larkford never pay for it).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

let DATA = null, GRIM = null;
const OFF = (() => { try { return new URLSearchParams(location.search).get('mobs') === 'off'; } catch { return false; } })();

function data() {
  if (!DATA) DATA = fetch(new URL('../../../data/library-mobs.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('library-mobs.json ' + r.status); return r.json(); });
  DATA.catch(() => { DATA = null; });
  return DATA;
}
function grimring() {
  if (!GRIM) GRIM = Promise.all([import('../../../../grimring/js/render/actor.js'), import('../../../../grimring/js/render/weapons.js')]).then(([a, w]) => ({ loadModel: a.loadModel, makeWeapon: w.makeWeapon, HOLD: w.HOLD }));
  GRIM.catch(() => { GRIM = null; });
  return GRIM;
}

/** The library row for a monster id, or null. Cheap after the first call (the file is fetched once). */
export async function libraryMob(defId) {
  if (OFF || !defId) return null;
  const D = await data().catch(() => null);
  const row = D?.monsters?.[defId];
  const m = row && D.models[row.model];
  if (!m) return null;
  return { model: row.model, height: row.height || 1.8, clips: m.clips, weapon: m.weapon || {} };
}

// one shared material per model (and per source material): Lambert keeps them in the same light as the fal bodies
const shared = new Map();
function sharedMaterial(model, src) {
  const key = model + ':' + src.uuid;
  let m = shared.get(key);
  if (!m) {
    if (src.map) src.map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null, color: src.map ? 0xffffff : src.color });
    m.name = 'mob:' + model;
    shared.set(key, m);
  }
  return m;
}

const ONCE = new Set(['attack', 'cast', 'hit', 'death', 'punch']);

export async function createLibraryBody(spec) {
  const G = await grimring();
  const asset = await G.loadModel(spec.model);
  const root = cloneSkinned(asset.gltf.scene);
  const height = spec.height || 1.8;
  const k = height / Math.max(0.01, asset.box.max.y - asset.box.min.y);
  root.scale.setScalar(k); root.position.y = -asset.box.min.y * k;     // feet on the ground
  const group = new THREE.Group(); group.name = 'mob:' + spec.model; group.add(root); group.userData.character = true;
  const byName = {};
  root.traverse(o => {
    if (o.name) byName[o.name] = o;
    if (!o.isMesh) return;
    o.material = sharedMaterial(spec.model, o.material);
    o.castShadow = true; o.receiveShadow = false;
  });
  // weapons in the palms (the hand bones carry the clone's scale: undo it so a sword is a sword's size)
  const sizeK = Math.max(0.7, Math.min(1.6, height / 1.75));
  for (const side of ['right', 'left']) {
    const kind = spec.weapon?.[side]; if (!kind) continue;
    const hand = byName[side === 'right' ? 'RightHand' : 'LeftHand']; if (!hand) continue;
    const w = G.makeWeapon(kind); if (!w) continue;
    group.updateMatrixWorld(true);
    const hold = G.HOLD[kind] || G.HOLD[side];
    const holder = new THREE.Group(); holder.name = 'grip:' + side;
    const s = hand.getWorldScale(new THREE.Vector3()).x;
    holder.scale.setScalar(sizeK / s);
    holder.position.set(hold.pos[0] / s, hold.pos[1] / s * sizeK, hold.pos[2] / s);
    holder.rotation.set(...hold.rot);
    holder.add(w); hand.add(holder);
  }

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  const clipOf = key => {
    const name = spec.clips?.[key] || (key === 'ready' || key === 'channel' ? spec.clips?.idle : key === 'cast' || key === 'punch' ? spec.clips?.attack : key === 'sprint' ? spec.clips?.run : null) || key;
    return asset.clips[name] ? name : asset.clips[key] ? key : asset.clips.idle ? 'idle' : null;
  };
  let action = null, clipKey = null;
  function play(key, fade = 0.25) {
    const name = clipOf(key); if (!name) return;
    const next = actions[name] || (actions[name] = mixer.clipAction(asset.clips[name]));
    const once = ONCE.has(key);
    if (next === action && !once) { clipKey = key; return; }
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (action && action !== next) { if (fade > 0) { action.fadeOut(fade); next.fadeIn(fade); } else action.stop(); }
    action = next; clipKey = key;
  }
  play('idle', 0);
  mixer.update(0);                                   // posed now: never one frame in the bind pose
  // culling: a sphere round the posed body, grown for a swing's reach and a fall to the ground (the geometry is shared,
  // the sphere is per mesh)
  group.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.computeBoundingSphere();
    o.boundingSphere.radius *= 1.6;
  });
  return {
    group, play, isLibrary: true, model: spec.model,
    bones: { hand_l: byName.LeftHand || null, hand_r: byName.RightHand || null, head: byName.Head || null },
    get clip() { return clipKey; },
    update(dt) { mixer.update(dt); },
  };
}
