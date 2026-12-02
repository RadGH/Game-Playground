// Animal bodies that are not catalog fal.ai bodies (data/critters.json). Same shape as a fal body, so actors.js uses it
// unchanged: { group, play(key, fade), update(dt), clip }. Keys: idle, walk, run, sprint, attack, hit, death (+ idle2,
// grazing, played now and then while idle).
//
// Owner report #195 (2026-11-30): "Why are sheep and other critters block based like minecraft?" — the Quaternius CC0
// animals are flat-shaded blocks. Now (Fauna Kit, faunakit/README.md "How Oathwild switches over"):
//   * `fal`: the Fauna Kit's painted fal.ai animal (faunakit/data/rigs.json fa_*), walked by the kit's four-leg gait
//     (avatar-3d/fal createFalAnimal) — sheep, cow, bull, deer, wild horse, raccoon
//   * `kit`: drawn by the Fauna Kit's code in its painted style — hen and bat (birds.js), rat (critters.js)
//   * `file` (Quaternius, CC0): only the fallback if the model above fails to load
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ROOT = new URL('../../../../../', import.meta.url);           // the playground folder
const loader = new GLTFLoader();
const cache = new Map();
const ONCE = new Set(['attack', 'hit', 'death']);

/** `def` = a data/critters.json row. */
export async function createCritter(def) {
  if (def.fal) {
    try { return await falAnimal(def); } catch (e) { console.warn('critter: fal model', def.fal, 'not used:', e.message); }
  }
  if (def.kit) {
    try { return await kitAnimal(def); } catch (e) { console.warn('critter: Fauna Kit', def.kit, 'not used:', e.message); }
  }
  return quaternius(def);
}

// ---------------------------------------------------------------- fal.ai animals (Fauna Kit set) on the gait
async function falAnimal(def) {
  const { createFalAnimal } = await import('../../../../../avatar-3d/fal/js/fal.js');
  const c = await createFalAnimal(def.fal, def.fal);
  return Object.assign(c, { critter: true });
}

// ---------------------------------------------------------------- the Fauna Kit's own painted small animals
let FK = null;
const fauna = () => (FK ||= import('../../../../../faunakit/js/draw.js'));
async function kitAnimal(def) {
  const K = await fauna();
  const [what, kind] = String(def.kit).split(':');           // 'bird:hen' | 'bird:bat' | 'critter:rat'
  const one = what === 'bird' ? K.makeBird(kind, { seed: 7, look: def.look ?? null, quality: 'high' }) : K.makeCritterOne(kind, { seed: 7, look: def.look ?? null, quality: 'high' });
  const mesh = one.object; mesh.castShadow = true; mesh.frustumCulled = false;
  const group = new THREE.Group(); group.add(mesh); group.userData.character = true;
  let clip = 'idle', t = Math.random() * 10, once = 0, dead = false;
  const flier = kind === 'bat';
  function pose() {
    if (what === 'bird') {
      // a hen pecks and looks about standing and while walking (bobbing), flaps when she strikes or is struck;
      // a bat always flies, its wings beating
      const mode = flier ? 'flap' : once > 0 ? 'flap' : 'perch';
      const bob = !flier && (clip === 'walk' || clip === 'run' || clip === 'sprint') ? Math.abs(Math.sin(t * 9)) * 0.03 : 0;
      one.pose({ mode, t, at: [0, bob, 0], yaw: 0, pitch: dead ? -1.2 : 0, bank: dead ? 1.3 : 0 });
    } else {
      one.pose({ t, at: [0, 0, 0], yaw: 0, moving: clip !== 'idle' && !dead });
    }
  }
  pose();
  return {
    group, critter: true,
    play(key) {
      clip = key;
      if (key === 'death') dead = true; else if (key !== 'hit') dead = false;
      if (key === 'attack' || key === 'hit') once = 0.45;
    },
    get clip() { return clip; },
    update(dt) {
      const speed = clip === 'run' || clip === 'sprint' ? 2.2 : 1;
      if (!dead) t += dt * speed;
      once = Math.max(0, once - dt);
      pose();
    },
    dispose() { one.dispose(); },
  };
}

// ---------------------------------------------------------------- Quaternius CC0 (the fallback)
async function quaternius(def) {
  if (!cache.has(def.file)) cache.set(def.file, loader.loadAsync(new URL(def.file, ROOT).href));
  const src = await cache.get(def.file);
  const root = SkeletonUtils.clone(src.scene);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const group = new THREE.Group(); group.add(root); group.userData.character = true;
  const byName = new Map(src.animations.map(a => [a.name.split('|').pop(), a]));
  const mixer = new THREE.AnimationMixer(root);
  let action = null, clip = null, idleT = 0;
  function play(key, fade = 0.25) {
    const c = byName.get(def.clips[key] || def.clips.idle);
    if (!c) return;
    const next = mixer.clipAction(c);
    if (ONCE.has(key)) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(THREE.LoopRepeat, Infinity);
    next.reset().play();
    if (action && action !== next) action.crossFadeTo(next, fade, false);
    action = next; clip = key;
  }
  play('idle', 0);
  return {
    group, critter: true,
    play,
    get clip() { return clip; },
    update(dt) {
      mixer.update(dt);
      // a standing animal grazes now and then
      if (def.clips.idle2 && (clip === 'idle' || clip === 'idle2')) {
        idleT += dt;
        if (idleT > (clip === 'idle' ? 7 : 4)) { idleT = 0; play(clip === 'idle' ? 'idle2' : 'idle', 0.4); }
      } else idleT = 0;
    },
    dispose() { mixer.stopAllAction(); },
  };
}
