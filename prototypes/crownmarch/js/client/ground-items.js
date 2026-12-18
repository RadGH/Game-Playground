// Crownmarch — things lying on the ground (R6): a material a foe dropped, something a hero put down. Each is the loot
// sack (Oathwild's painted sack, the one fal scenery piece the owner kept) with Oathwild's glow under it — a blue beam for
// materials and potions, a gold one for gear — so it reads from the strategy camera. A hero walking over it picks it up
// (the sim's rule, js/sim/items.js); the page only draws what the sim's item+ / item- events say.
//
// Phone budget: everything instanced — the sack's meshes and the two glows are one draw each however many lie about
// (a battle's drops were ~100 draws as separate sacks); the 40 nearest within 120 m of where the camera looks are drawn,
// re-picked twice a second (G.update).
//   const G = createGroundItems(scene, { heightAt, items, max })   G.event(ev)   G.update(x, z)   G.list() → [{ gid, id, x, z }]
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeGlow } from '../../../oathwild/js/client/render/loot-bags.js';

const ROOT = new URL('../../../../', import.meta.url);
const SACK = 'avatar-3d/fal/models/final/scenery/loot-sack.glb';

export function createGroundItems(scene, { heightAt, items: I, max = 40, reach = 120 }) {
  const root = new THREE.Group(); root.name = 'crownmarch ground items'; scene.add(root);
  const list = new Map();          // gid → { g, y }
  const parts = [];                // the sack's meshes as instanced meshes (filled once the model is in)
  const glows = {};                // rarity → [disc, beam] instanced
  const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.frustumCulled = false; root.add(m); return m; };
  for (const r of ['magic', 'rare']) { const s = makeGlow(r, 1); s.updateMatrixWorld(true); glows[r] = s.children.map(c => { const m = inst(c.geometry, c.material); m.renderOrder = 2; m.userData.base = c.matrix.clone(); return m; }); }
  new GLTFLoader().loadAsync(new URL(SACK, ROOT).href).then(g => {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!o.isMesh) return; if (o.material?.map) o.material.map.colorSpace = THREE.SRGBColorSpace; const m = inst(o.geometry, o.material); m.castShadow = true; m.userData.base = o.matrixWorld.clone(); parts.push(m); });
    dirty = true;
  }).catch(() => {});
  const rarity = id => (I.items[id]?.slot ? 'rare' : 'magic');
  let dirty = true, at = 0, lx = 0, lz = 0, shown = 0;
  const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** Lay out the nearest `max` within `reach` of (x, z). */
  function update(x, z) {
    const now = performance.now();
    if (!dirty && now - at < 500 && Math.abs(x - lx) + Math.abs(z - lz) < 8) return;
    at = now; lx = x; lz = z; dirty = false;
    const near = [...list.values()].map(e => [e, (e.g.x - x) ** 2 + (e.g.z - z) ** 2]).filter(([, d2]) => d2 <= reach * reach).sort((a, b) => a[1] - b[1]).slice(0, max);
    for (const m of parts) m.count = 0;
    for (const r in glows) for (const m of glows[r]) m.count = 0;
    near.forEach(([e]) => {
      const ry = (e.g.gid * 2.399) % (Math.PI * 2);
      _o.compose(_p.set(e.g.x, e.y, e.g.z), _q.setFromAxisAngle(up, ry), _s.setScalar(1.7));
      for (const m of parts) { _m.multiplyMatrices(_o, m.userData.base); m.setMatrixAt(m.count++, _m); }
      const gl = glows[rarity(e.g.id)];
      _o.compose(_p.set(e.g.x, e.y, e.g.z), _q.identity(), _s.set(1.6, 1, 1.6));
      for (const m of gl) { _m.multiplyMatrices(_o, m.userData.base); m.setMatrixAt(m.count++, _m); }
    });
    for (const m of [...parts, ...glows.magic, ...glows.rare]) m.instanceMatrix.needsUpdate = true;
    shown = near.length;
  }
  return {
    update,
    shown: () => shown,
    count: () => list.size,
    event(ev) {
      if (ev.t === 'item+') { if (!list.has(ev.g.gid)) { list.set(ev.g.gid, { g: ev.g, y: heightAt(ev.g.x, ev.g.z) }); dirty = true; } }
      else if (ev.t === 'item-') { if (list.delete(ev.gid)) dirty = true; }
    },
    list: () => [...list.values()].map(e => ({ gid: e.g.gid, id: e.g.id, x: e.g.x, z: e.g.z })),
    clear() { list.clear(); dirty = true; },
  };
}
