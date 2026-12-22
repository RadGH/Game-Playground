// A spot that pulses for a few seconds (a feed post's street, an advisor's tip): two rings rising and fading.
import * as THREE from 'three';
import { groundY } from './units.js';

export function createPulse({ scene, mirror }) {
  const geo = new THREE.RingGeometry(0.85, 1, 48); geo.rotateX(-Math.PI / 2);
  const rings = [0, 1].map(() => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ff6b6b', transparent: true, depthWrite: false, opacity: 0 })); m.renderOrder = 8; m.visible = false; scene.add(m); return m; });
  let t = -1, x = 0, z = 0;
  return {
    at(px, pz) { x = px; z = pz; t = 0; for (const r of rings) r.visible = true; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const y = groundY(mirror.world, x, z) + 0.12;
      rings.forEach((r, k) => { const p = ((t * 0.9 + k * 0.5) % 1); r.position.set(x, y + p * 0.4, z); r.scale.setScalar(0.6 + p * 3.2); r.material.opacity = (1 - p) * 0.85 * Math.min(1, (4.5 - t)); });
      if (t > 4.5) { t = -1; for (const r of rings) r.visible = false; }
    },
  };
}
