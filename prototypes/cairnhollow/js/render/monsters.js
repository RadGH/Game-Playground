// Cairnhollow — raiders and lurkers: the Model Library's rigged goblins and lizardfolk (one GLB each, cloned per
// creature, root motion removed so the sim moves them), walking, attacking and falling with their own clips.
//   const mon = createMonsters({ scene, quality }) · mon.update(dt, [{ id, model, pos, yaw, moving, down, attack, hidden }])
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const BASE = new URL('../../../../model-library/', import.meta.url);
const HEIGHT = { goblin_warrior: 1.15, goblin_guard: 1.25, goblin_shaman: 1.1, lizardfolk: 1.85, wolf: 0.95, skeleton_warrior: 1.8, skeleton_archer: 1.8, ogre: 2.8 };
// models that are not in the Model Library (the Fauna Kit's wolf: a fal.ai animal, allowed for creatures)
const FILES = { wolf: new URL('../../../../avatar-3d/fal/models/final/fa-wolf.glb', import.meta.url).href };

export function createMonsters({ scene, quality = 'medium' }) {
  const files = new Map();     // model → Promise<{ scene, clips, scale }>
  const live = new Map();      // id → { root, mixer, actions, clip }
  const load = (model) => {
    if (!files.has(model)) files.set(model, new GLTFLoader().loadAsync(FILES[model] || new URL(`models/${model}.glb`, BASE).href).then(g => {
      const box = new THREE.Box3().setFromObject(g.scene), h = box.max.y - box.min.y || 1;
      const clips = g.animations.map(c => { const k = c.clone(); k.tracks = k.tracks.filter(t => !/\.position$/.test(t.name) || !/hip|pelvis|root/i.test(t.name)); return k; });
      return { scene: g.scene, clips, scale: (HEIGHT[model] || 1.3) / h };
    }).catch(e => { console.warn('[cairnhollow] monster model', model, e); return null; }));
    return files.get(model);
  };
  const pick = (clips, ...names) => { for (const n of names) { const c = clips.find(x => x.name.toLowerCase() === n || x.name.toLowerCase().includes(n)); if (c) return c; } return clips[0]; };
  async function make(id, model) {
    const rec = { root: new THREE.Group(), mixer: null, actions: {}, clip: '' };
    live.set(id, rec); scene.add(rec.root);
    const f = await load(model); if (!f || !live.has(id)) return;
    const m = clone(f.scene); m.scale.setScalar(f.scale);
    m.traverse(o => { if (o.isMesh) { o.castShadow = quality !== 'low'; o.frustumCulled = false; } });
    rec.root.add(m);
    rec.mixer = new THREE.AnimationMixer(m);
    for (const [k, names] of Object.entries({ idle: ['idle'], walk: ['walk'], run: ['run', 'walk'], attack: ['attack'], death: ['death'] })) rec.actions[k] = rec.mixer.clipAction(pick(f.clips, ...names));
    rec.actions.death.setLoop(THREE.LoopOnce, 1); rec.actions.death.clampWhenFinished = true;
  }
  function play(rec, k) {
    if (rec.clip === k || !rec.mixer) return;
    const a = rec.actions[k], old = rec.actions[rec.clip];
    a.reset().play(); if (old) a.crossFadeFrom(old, 0.2, false);
    rec.clip = k;
  }
  return {
    update(dt, list) {
      const seen = new Set();
      for (const e of list) {
        seen.add(e.id);
        if (!live.has(e.id)) make(e.id, e.model || 'goblin_warrior');
        const rec = live.get(e.id);
        rec.root.position.copy(e.pos); rec.root.rotation.y = e.yaw; rec.root.visible = !e.hidden;
        play(rec, e.down ? 'death' : e.attack ? 'attack' : e.moving ? 'run' : 'idle');
        rec.mixer?.update(dt);
      }
      for (const [id, rec] of live) if (!seen.has(id)) { scene.remove(rec.root); live.delete(id); }
    },
  };
}
