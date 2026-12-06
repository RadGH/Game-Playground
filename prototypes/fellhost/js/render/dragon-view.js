// Fellhost — draws the dragon from js/sim/dragon.js: Oathwild's own drake model (avatar-3d/fal drake.glb, the body
// Oathwild's Ashfang uses) scaled to a boss that dwarfs a rider, a ground shadow that tells where it is, and its events
// turned into the telegraphed fire cone, the breath, the landing dust and the tail-swipe ring (fx.js).
// Reports #272 / #273 (2026-12-05): in the air it FLIES — the 'fly' pose (legs tucked, neck out, wings beating as hard
// as the sim's d.flap says: hard when it climbs or hangs slow, a slow shallow beat when it glides), the body banked into
// turns (d.bank) and pitched with its climb or dive; on the ground it stands, rears up with its wings raised before it
// takes off (the 'rise' tell), and flinches when it is hit (a jolt of the body + a warm flash on its own materials).
import * as THREE from 'three';
import { createFalCharacter } from '../../../../avatar-3d/fal/js/fal.js';

export const DRAGON_LOOK = { height: 10, tint: '#6a2a1e' };   // ~4× a person at the shoulder, wings wider

export async function createDragonView(scene, fx) {
  const c = await createFalCharacter('drake');
  const group = new THREE.Group(); group.name = 'dragon';
  const body = new THREE.Group(); group.add(body); body.add(c.group);   // body: the flinch jolt rides on it
  // size it: the model's own height → DRAGON_LOOK.height
  c.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c.group), h = Math.max(0.01, box.max.y - box.min.y);
  c.group.scale.setScalar(DRAGON_LOOK.height / h);
  c.group.position.y = -box.min.y * DRAGON_LOOK.height / h;
  const tint = new THREE.Color(DRAGON_LOOK.tint), mats = [];
  // its OWN material copies (lessons rule 96): the hit flash is set on these only
  c.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.lerp(tint, 0.35); if (o.material.emissive) mats.push(o.material); } });
  const baseEm = mats.map(m => m.emissive.clone());
  scene.add(group);
  // ground shadow: a soft dark disc that grows as the dragon comes down
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1; scene.add(shadow);
  let clip = '', px = 0, py = 0, pz = 0, first = true, yaw = 0, bank = 0, pitch = 0, jolt = 0, flash = 0, oneShot = 0;
  const hot = new THREE.Color('#ff7a3a');
  /** The pose for the sim's state: flying in the air, standing / rearing on the ground. */
  function playFor(d) {
    if (oneShot > 0) return;
    const want = d.state === 'dead' ? 'death' : d.state === 'rise' ? 'rear' : (d.state === 'ground') ? 'idle' : d.y > 1.5 || d.state === 'takeoff' || d.state === 'land' ? 'fly' : 'idle';
    if (want !== clip) { c.play(want, want === 'fly' ? 0.4 : 0.3); clip = want; }
  }
  return {
    group,
    /** what the view is doing (checks) */
    get pose() { return { clip, bank, pitch, flap: c.motion?.flap ?? null, flash }; },
    update(d, dt, events = []) {
      // smooth toward the sim's 20 Hz positions
      if (first) { px = d.x; py = d.y; pz = d.z; yaw = d.yaw; first = false; }
      const k = Math.min(1, dt * 10);
      px += (d.x - px) * k; py += (d.y - py) * k; pz += (d.z - pz) * k;
      group.position.set(px, py, pz);
      let dy = d.yaw - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 6);
      // bank into turns and pitch with the climb (nose up climbing, down diving); level on the ground
      const air = d.y > 1.5 && d.state !== 'dead';
      bank += ((air ? d.bank : 0) - bank) * Math.min(1, dt * 4);
      const wantPitch = air ? Math.max(-0.35, Math.min(0.3, -(d.vy || 0) * 0.06)) : 0;
      pitch += (wantPitch - pitch) * Math.min(1, dt * 3);
      group.rotation.set(0, 0, 0); group.rotateY(yaw); group.rotateX(pitch); group.rotateZ(bank);
      if (c.motion) c.motion.flap = d.flap ?? 0.5;
      // the flinch: a short jolt back and down
      if (jolt > 0) { jolt = Math.max(0, jolt - dt * 4); body.position.set(0, -jolt * 0.5, -jolt * 1.2); body.rotation.x = -jolt * 0.12; } else { body.position.set(0, 0, 0); body.rotation.x = 0; }
      if (flash > 0) { flash = Math.max(0, flash - dt * 3); mats.forEach((m, i) => m.emissive.copy(baseEm[i]).lerp(hot, flash * 0.55)); if (flash === 0) mats.forEach((m, i) => m.emissive.copy(baseEm[i])); }
      if (oneShot > 0) oneShot -= dt;
      playFor(d);
      c.update(dt);
      shadow.position.set(px, 0.06, pz);
      const s = 9 + Math.min(20, py) * 0.4; shadow.scale.set(s, s * 1.2, 1); shadow.material.opacity = 1 - Math.min(0.7, py / 50);
      for (const e of events) {
        if (e.k === 'warn') fx.breathWarn(e.x, e.z, e.dir, e.angle, e.length, e.seconds);
        else if (e.k === 'breath') fx.breath(e.x, e.z, e.dir, e.angle, e.length);
        else if (e.k === 'swipe-warn') fx.ringWarn?.(e.x, e.z, e.r, e.seconds);
        else if (e.k === 'swipe' || e.k === 'land' || e.k === 'takeoff') fx.dust?.(e.x, e.z, e.r || 8);
        else if (e.k === 'roar' && !air) { c.play('attack', 0.2); clip = 'attack'; oneShot = 0.9; }
        else if (e.k === 'dragon-hit' && e.by === 'hero') {
          flash = Math.min(1, flash + 0.6);
          jolt = Math.min(1, jolt + Math.min(0.8, e.dmg / 120));
          if (!air && d.state === 'ground' && e.dmg >= 40 && oneShot <= 0) { c.play('hit', 0.1); clip = 'hit'; oneShot = 0.45; }
        } else if (e.k === 'dragon-hit') flash = Math.min(1, flash + 0.15);
      }
    },
    dispose() { scene.remove(group); scene.remove(shadow); },
  };
}
