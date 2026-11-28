// A small loot sack on the ground where a body still holds loot for you (owner report #161, 2026-11-27: "you can search
// bodies that disappeared, should leave a bag behind you can loot"). The body plays its death, lies a moment and sinks
// away (actors.js CORPSE_SECONDS); the server keeps the loot for combat.json corpseSeconds. So once the body has gone, the
// painted loot sack (data/art.json 'loot-sack') marks the spot until the loot is taken or runs out. Reward chests are
// drawn by their own views and are skipped here.
//   const bags = createLootBags(scene, { art, heightAt });  bags.sync(S.lootBoxes)  bags.clear()
// The sack's GLB loads once; every bag is a clone sharing its geometry and materials, so removing one disposes nothing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CORPSE_SECONDS } from './actors.js';

const ROOT = new URL('../../../../../', import.meta.url);     // the playground folder
let sackP = null;

export function createLootBags(scene, { art, heightAt }) {
  const row = (art?.scenery || []).find(a => a.id === 'loot-sack');
  const bags = new Map();      // container id -> { seen, holder }
  const root = new THREE.Group(); root.name = 'loot-bags'; scene.add(root);
  const sack = () => sackP ??= (row?.file ? new GLTFLoader().loadAsync(new URL(row.file, ROOT).href).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material?.map) o.material.map.colorSpace = THREE.SRGBColorSpace; } });
    return g.scene;
  }).catch(() => null) : Promise.resolve(null));
  function show(b, x, z) {
    const holder = new THREE.Group();
    holder.position.set(x, heightAt(x, z), z);
    holder.rotation.y = ((x * 12.9898 + z * 78.233) % 6.283);   // each sack lies its own way
    root.add(holder); b.holder = holder;
    sack().then(m => {
      if (!b.holder) return;      // taken before the model arrived
      if (m) { const c = m.clone(true); c.scale.setScalar(row.scale || 1); holder.add(c); }
      else holder.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.9 })));
    });
  }
  return {
    /** Match the bags to the loot containers the server lists (S.lootBoxes); a bag shows once its body has gone. */
    sync(boxes) {
      const now = performance.now(), live = new Set();
      for (const box of boxes || []) {
        if (box.kind === 'reward' || box.kind === 'chest') continue;
        live.add(box.id);
        let b = bags.get(box.id);
        if (!b) bags.set(box.id, b = { seen: now, holder: null });
        if (!b.holder && now - b.seen >= (CORPSE_SECONDS - 1) * 1000) show(b, box.x, box.z);
      }
      for (const [id, b] of bags) if (!live.has(id)) { if (b.holder) root.remove(b.holder); b.holder = null; bags.delete(id); }
    },
    clear() { for (const b of bags.values()) if (b.holder) root.remove(b.holder); bags.clear(); },
    dispose() { this.clear(); scene.remove(root); },
    get count() { let n = 0; for (const b of bags.values()) if (b.holder) n++; return n; },
  };
}
