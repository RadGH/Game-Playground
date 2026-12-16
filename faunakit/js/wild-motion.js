// Fauna Kit — how a seal moves on land (three.js; tools overhaul T6). A seal has no legs to place, so js/gait.js does
// not fit: it humps along — a wave runs from the tail to the chest (the hind end arches up and is drawn forward, then
// the chest lifts and lands ahead), the fore flippers push, the head stays fairly level. Standing still it breathes,
// looks about, now and then lifts head and hind flippers together (the "banana"), and in `graze` (rest) lies with its
// chin on the ground. Same face as createGait: update(dt, { speed }), .gait, .pose, .missing.
//
//   import { createSealMotion } from '<playground>/faunakit/js/wild-motion.js';
//   const m = createSealMotion(group, RIGS.rigs.quad_rig, { hip: 0.22 });   every frame: m.update(dt, { speed })
import { findBone } from './gait.js';

export function createSealMotion(root, rig, { hip = 0.22 } = {}) {
  const missing = [];
  const get = n => { const b = findBone(root, n); if (!b) missing.push(n); return b; };
  const hips = get(rig.hips), spine = rig.spine.map(get), neck = get(rig.neck[0]), head = get(rig.head);
  const tail = rig.tail.map(get), L = k => rig.legs[k].map(get);
  const fore = [L('lf'), L('rf')], hind = [L('lh'), L('rh')];
  const all = [hips, ...spine, neck, head, ...tail, ...fore.flat(), ...hind.flat()].filter(Boolean);
  const rest = new Map(all.map(b => [b, { p: b.position.clone(), r: b.rotation.clone() }]));
  let phase = 0, clock = 0, amp = 0, banana = 0, bananaAt = 4 + Math.random() * 5, rest_ = 0, look = 0, lookTo = 0, lookAt = 2;
  let lastPos = null;
  const m = {
    gait: 'still', pose: 'auto', missing,
    update(dt, { speed } = {}) {
      dt = Math.min(0.1, dt || 0); clock += dt;
      // the speed: given, or measured from how the group moved
      if (speed == null) { const p = root.position; speed = lastPos ? Math.hypot(p.x - lastPos.x, p.z - lastPos.z) / Math.max(1e-4, dt) : 0; lastPos = p.clone(); }
      const s = this.pose === 'auto' ? Math.min(2.2, Math.abs(speed)) : 0;           // a seal tops out ~2 m/s on land
      const want = Math.min(1, s / 1.1);
      amp += (want - amp) * Math.min(1, dt * 4);
      this.gait = amp > 0.05 ? 'hump' : 'still';
      phase += dt * Math.PI * 2 * (0.8 + s * 0.75) * (amp > 0.02 ? 1 : 0);
      // still: breathe, look round, the banana now and then; rest = chin down
      const still = 1 - amp;
      const restW = this.pose === 'graze' ? 1 : 0; rest_ += (restW - rest_) * Math.min(1, dt * 1.5);
      if (clock > bananaAt) { bananaAt = clock + 7 + Math.random() * 7; }
      const bt = clock - (bananaAt - 7);                          // seconds into the current cycle
      const bWant = this.pose === 'graze' ? 0 : still * (bt > 0 && bt < 3 ? Math.sin(Math.PI * bt / 3) : 0);
      banana += (bWant - banana) * Math.min(1, dt * 3);
      if (clock > lookAt) { lookTo = (Math.random() * 2 - 1) * 0.7; lookAt = clock + 1.5 + Math.random() * 3; }
      look += (lookTo * still * (1 - rest_) - look) * Math.min(1, dt * 2.5);
      for (const b of all) { const r = rest.get(b); b.position.copy(r.p); b.rotation.copy(r.r); }
      // the hump, an inchworm: the middle of the back arches up (the hind end drawn forward under it), then the chest
      // lifts and lands ahead while the back flattens (positive x turns a bone's forward children down)
      const arch = amp * (0.5 - 0.5 * Math.cos(phase)), lift = amp * (0.5 - 0.5 * Math.cos(phase - 1.9));
      if (hips) hips.rotation.x = 0.05 * arch - 0.08 * banana;
      if (spine[0]) spine[0].rotation.x = -0.3 * arch + 0.01 * Math.sin(clock * 1.6) * still;
      if (spine[1]) spine[1].rotation.x = 0.22 * arch + 0.01 * Math.sin(clock * 1.6 + 1) * still;
      if (spine[2]) spine[2].rotation.x = 0.1 * arch - 0.16 * lift - 0.06 * banana;
      if (neck) { neck.rotation.x = 0.1 * lift - 0.05 * arch - 0.22 * banana + 0.3 * rest_; neck.rotation.y = look * 0.6; }
      if (head) { head.rotation.x = 0.04 * lift - 0.08 * banana + 0.12 * rest_; head.rotation.y = look * 0.5; head.rotation.z = look * 0.12; }
      const w = (k) => Math.sin(phase - k * 0.95);
      // hind flippers follow the arch and lift in the banana; the tail stub with them
      tail.forEach((b, i) => { if (b) b.rotation.x = 0.1 * amp * w(-1 - i) + 0.15 * banana; });
      for (const [i, leg] of hind.entries()) { if (leg[0]) { leg[0].rotation.x = 0.2 * amp * w(-1) + 0.35 * banana; leg[0].rotation.y = (i ? -1 : 1) * (0.1 + 0.08 * banana); } if (leg[1]) leg[1].rotation.x = 0.1 * amp * w(-1.5); }
      // fore flippers push back while the chest is down, swing forward as it lifts
      for (const [i, leg] of fore.entries()) {
        const sd = i ? -1 : 1;
        if (leg[0]) { leg[0].rotation.x = 0.45 * amp * Math.sin(phase - 4.2); leg[0].rotation.z = sd * (0.12 * amp * Math.max(0, Math.sin(phase - 3.6)) + 0.04 * Math.sin(clock * 0.9) * still); }
        if (leg[1]) leg[1].rotation.x = 0.25 * amp * Math.sin(phase - 4.6);
      }
    },
  };
  return m;
}
