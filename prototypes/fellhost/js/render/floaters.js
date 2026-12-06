// Fellhost — numbers that float up off what you hit (report #272, owner 2026-12-05: against the dragon "attacks seem to
// do nothing"). A small pool of DOM labels projected from 3D points each frame: rise, fade, gone; never in the way
// (pointer-events: none) and never stacked deeper than POOL. Every number goes through shared/format.js (lessons rule 1).
//
//   const F = createFloaters(container, camera)   F.add([x, y, z], amount, kind)   F.update(dt)   F.dispose()
//   kind: 'hero' (your hit: big, warm) | 'crit' | 'troops' (your company's: small, pale) | 'air' (your hit in the air)
import * as THREE from 'three';
import { fmt } from '../../../../shared/format.js';

const POOL = 28, LIFE = 1.1;

export function createFloaters(container, camera) {
  const root = document.createElement('div');
  root.className = 'fh-floats';
  root.setAttribute('aria-hidden', 'true');
  container.appendChild(root);
  const items = Array.from({ length: POOL }, () => { const el = document.createElement('span'); el.hidden = true; root.appendChild(el); return { el, age: 1e9, p: new THREE.Vector3(), dx: 0 }; });
  const v = new THREE.Vector3();
  let next = 0;
  return {
    add(at, amount, kind = 'hero') {
      const it = items[next]; next = (next + 1) % POOL;
      it.p.set(at[0], at[1], at[2]); it.age = 0; it.dx = (Math.random() - 0.5) * 40;   // lint-ok: a look, not the sim
      it.el.className = 'fh-float fh-float-' + kind;
      it.el.textContent = fmt(Math.round(amount));
      it.el.hidden = false;
    },
    update(dt) {
      const w = root.clientWidth, h = root.clientHeight;
      for (const it of items) {
        if (it.age >= LIFE) { if (!it.el.hidden) it.el.hidden = true; continue; }
        it.age += dt;
        v.copy(it.p).project(camera);
        if (v.z > 1 || v.z < -1) { it.el.hidden = true; continue; }
        const f = it.age / LIFE, x = (v.x * 0.5 + 0.5) * w + it.dx * f, y = (-v.y * 0.5 + 0.5) * h - 60 * f;
        it.el.hidden = false;
        it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(1.15 - 0.25 * f).toFixed(3)})`;
        it.el.style.opacity = String(Math.min(1, 2.2 * (1 - f)).toFixed(3));
      }
    },
    dispose() { root.remove(); },
  };
}
