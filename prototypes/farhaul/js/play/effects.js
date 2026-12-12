// Farhaul — small things drawn in the world (H3): the signs over yard machines that can't work (out of input, out of
// fuel, storage full, no storage — the borrowed "see the flow" rule: you see from the road what a yard is missing), the
// Return home wind-up (a ring of light rising round the settler's feet, a beam at the end), and the tool in the
// settler's hand following the belt (axe, pick, hammer for the builder; nothing for the scanner and repair kit).
//
//   const fx = createEffects({ THREE, world, data })
//   fx.signs(fixtures)            after every sim reply
//   fx.update(dt, returning)      every frame; returning = 0…1 of the wind-up, or null
//   fx.hold(slot)                 the belt slot in hand
import { signText } from '../ui/stations.js';
import { FIXTURES } from '../../../../buildkit/js/fixtures.js';

const BAD = { noInput: '#ffb347', noFuel: '#ffb347', full: '#ff7d6b', noStorage: '#ff7d6b' };
/** The Tabard item in the settler's hand per belt slot (Tabard's plain tools; no medieval weapons). */
const IN_HAND = { axe: 'tool_axe', pick: 'tool_pick', builder: 'tool_hammer', scanner: null, repair: null };

export function createEffects({ THREE, world, data }) {
  const group = new THREE.Group(); group.name = 'farhaul effects'; world.scene.add(group);
  const signs = new Map();          // fixture id → { sprite, key }
  const texCache = new Map();

  function signTexture(text, color) {
    const key = text + color;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 512; c.height = 128;
    g.font = '600 44px Barlow, system-ui, sans-serif';
    const w = Math.min(500, g.measureText(text).width + 110);
    g.fillStyle = 'rgba(16, 22, 26, 0.86)'; g.strokeStyle = color; g.lineWidth = 6;
    const x0 = (512 - w) / 2; g.beginPath(); g.roundRect(x0, 14, w, 100, 22); g.fill(); g.stroke();
    // a warning mark
    g.fillStyle = color; g.beginPath(); g.moveTo(x0 + 34, 92); g.lineTo(x0 + 58, 40); g.lineTo(x0 + 82, 92); g.closePath(); g.fill();
    g.fillStyle = '#10161a'; g.fillRect(x0 + 55, 56, 6, 20); g.fillRect(x0 + 55, 80, 6, 6);
    g.fillStyle = '#eef4f2'; g.textBaseline = 'middle'; g.fillText(text, x0 + 96, 65, w - 110);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, { t, aspect: 4 });
    return texCache.get(key);
  }

  function updateSigns(list) {
    const seen = new Set();
    for (const f of list) {
      if (!f.machine) continue;
      const color = BAD[f.machine.status];
      if (!color) continue;
      seen.add(f.id);
      const text = signText(data, f), key = text + color;
      let s = signs.get(f.id);
      if (!s) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false }));
        sp.renderOrder = 6; group.add(sp); s = { sprite: sp, key: '' }; signs.set(f.id, s);
      }
      if (s.key !== key) { const T = signTexture(text, color); s.sprite.material.map = T.t; s.sprite.material.needsUpdate = true; s.sprite.scale.set(2.4, 0.6, 1); s.key = key; }
      s.sprite.position.set(f.at[0], f.at[1] + (FIXTURES[f.kind]?.h || 2) + 0.7, f.at[2]);
    }
    for (const [id, s] of signs) if (!seen.has(id)) { group.remove(s.sprite); s.sprite.material.dispose(); signs.delete(id); }
  }

  // ------------------------------------------------------------------ the Return home wind-up
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38c9e0, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 6, 48), ringMat); m.rotation.x = Math.PI / 2; m.visible = false; group.add(m); return m; });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 3.2, 32, 1, true), beamMat); beam.visible = false; group.add(beam);
  let t = 0;
  function update(dt, share) {
    t += dt;
    const W = world.ctl.walker, on = share != null;
    beam.visible = on;
    rings.forEach((r, k) => {
      r.visible = on;
      if (!on) return;
      const f = (share * 1.6 + k / 3 + t * 0.35) % 1;
      r.position.set(W.x, W.y + 0.05 + f * 2.1, W.z);
      const s = 0.75 + 0.35 * Math.sin(f * Math.PI) + share * 0.2;
      r.scale.set(s, s, s);
    });
    if (on) { beam.position.set(W.x, W.y + 1.6, W.z); beamMat.opacity = 0.08 + share * share * 0.35; ringMat.opacity = 0.35 + share * 0.4; }
  }

  // ------------------------------------------------------------------ the tool in hand
  let held = undefined;
  function hold(slot) {
    const item = Object.hasOwn(IN_HAND, slot) ? IN_HAND[slot] : null;
    if (item === held) return;
    held = item;
    const t = world.hero?.tabard; if (!t?.equip) return;
    Promise.resolve(t.equip('mainhand', item)).catch(e => console.warn('farhaul tool in hand', e));
  }

  return { signs: updateSigns, update, hold, get inHand() { return held; }, get signCount() { return signs.size; } };
}
