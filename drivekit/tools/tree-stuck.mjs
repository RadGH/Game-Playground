// R6 probe: can a vehicle end up inside a trunk? Rams at speeds / offsets / angles on flat ground, the trunk post's
// centre measured in the vehicle's own frame every step.   node drivekit/tools/tree-stuck.mjs
import { createDrive, rotate } from '../js/drive.js';
const FAR = [30000, -22000], flat = { heightAt: () => 250 };
const inside = (v, t) => { const q = v.state.quat, p = v.state.pos, m = rotate([-q[0], -q[1], -q[2], q[3]], [t.x - p[0], 0, t.z - p[2]]), d = v.spec.dims;
  return Math.max(Math.abs(m[0]) - d.width / 2, Math.abs(m[2]) - d.length / 2) + t.r; };   // > 0: clear by ... (in < 0 = trunk overlaps the box)
const out = [];
for (const model of ['jeep', 'rover']) for (const r of [0.25, 0.45, 0.8]) for (const off of [0, 0.7, 1.05]) for (const speed of [1, 0.6]) {
  const t = { x: FAR[0] + off, z: FAR[1] + 40, r };
  const d = await createDrive({ ground: flat, trees: (x, z, rr) => (Math.hypot(t.x - x, t.z - z) < rr ? [[t.x, t.z, t.r]] : []) });
  const v = d.addVehicle(model, null, { at: FAR, yaw: 0 });
  d.enter(v, 'me', 0);
  for (let i = 0; i < 60; i++) d.step(1 / 60);
  let worst = 9, vmax = 0;
  for (let i = 0; i < 60 * 10; i++) { v.drive({ throttle: speed, steer: 0, handbrake: 0 }); d.step(1 / 60); vmax = Math.max(vmax, v.state.speed); worst = Math.min(worst, inside(v, t)); }
  out.push({ model, r, off, thr: speed, vmax: +(vmax * 3.6).toFixed(0), deepest: +(-Math.min(0, worst)).toFixed(2), endZ: +(v.state.pos[2] - FAR[1]).toFixed(1) });
  d.dispose();
}
console.table(out);
