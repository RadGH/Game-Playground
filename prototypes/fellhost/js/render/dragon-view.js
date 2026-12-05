// Fellhost — draws the dragon from js/sim/dragon.js: Oathwild's own drake model (avatar-3d/fal drake.glb, the body
// Oathwild's Ashfang uses) scaled to a boss that dwarfs a rider, a ground shadow that tells where it is, and its events
// turned into the telegraphed fire cone, the breath, the landing dust and the tail-swipe ring (fx.js).
import * as THREE from 'three';
import { createFalCharacter } from '../../../../avatar-3d/fal/js/fal.js';

export const DRAGON_LOOK = { height: 7.5, tint: '#6a2a1e' };   // ~4× a person at the shoulder, wings wider

export async function createDragonView(scene, fx) {
  const c = await createFalCharacter('drake');
  const group = new THREE.Group(); group.name = 'dragon';
  group.add(c.group);
  // size it: the model's own height → DRAGON_LOOK.height
  c.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c.group), h = Math.max(0.01, box.max.y - box.min.y);
  c.group.scale.setScalar(DRAGON_LOOK.height / h);
  c.group.position.y = -box.min.y * DRAGON_LOOK.height / h;
  const tint = new THREE.Color(DRAGON_LOOK.tint);
  c.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.lerp(tint, 0.35); } });
  scene.add(group);
  // ground shadow: a soft dark disc that grows as the dragon comes down
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1; scene.add(shadow);
  let clip = '', px = 0, py = 0, pz = 0, first = true;
  function playFor(state) {
    const want = state === 'dead' ? 'death' : state === 'ground' ? 'idle' : 'run';
    if (want !== clip) { c.play(want, 0.3); clip = want; }
  }
  return {
    group,
    update(d, dt, events = []) {
      // smooth toward the sim's 20 Hz positions
      if (first) { px = d.x; py = d.y; pz = d.z; first = false; }
      const k = Math.min(1, dt * 10);
      px += (d.x - px) * k; py += (d.y - py) * k; pz += (d.z - pz) * k;
      group.position.set(px, py, pz);
      let dy = d.yaw - group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); group.rotation.y += dy * Math.min(1, dt * 4);
      // bank into turns while flying
      group.rotation.z = d.y > 2 ? -dy * 0.6 : 0;
      playFor(d.state);
      c.update(dt);
      shadow.position.set(px, 0.06, pz);
      const s = 9 + Math.min(20, py) * 0.4; shadow.scale.set(s, s * 1.2, 1); shadow.material.opacity = 1 - Math.min(0.7, py / 50);
      for (const e of events) {
        if (e.k === 'warn') fx.breathWarn(e.x, e.z, e.dir, e.angle, e.length, e.seconds);
        else if (e.k === 'breath') fx.breath(e.x, e.z, e.dir, e.angle, e.length);
        else if (e.k === 'swipe-warn') fx.ringWarn?.(e.x, e.z, e.r, e.seconds);
        else if (e.k === 'swipe' || e.k === 'land') fx.dust?.(e.x, e.z, e.r || 8);
        else if (e.k === 'roar' && c.play) { c.play('attack', 0.2); clip = 'attack'; }
      }
    },
    dispose() { scene.remove(group); scene.remove(shadow); },
  };
}
