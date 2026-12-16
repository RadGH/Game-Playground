// Crowd Kit — the pure half of the 3D view (js/view3d.js): which Tree Kit tree stands for an obstacle, and how a crowd agent
// is posed. No three.js (node tests: tests/view3d.test.mjs).
import { trunkHit } from '../../biomekit/js/plan.js';

/** A Tree Kit tree whose drawn trunk is exactly an obstacle's radius r (lessons rule 25: drawn = measured). Pure. */
export const TREE_FOR = ['pine', 'birch', 'beech', 'oak', 'ancient_oak', 'elder_oak'];
export function treeForRadius(r, { min = 15, max = 30 } = {}) {
  let best = null;
  for (const id of TREE_FOR) {
    const h = r / trunkHit(id, 1);
    const miss = h < min ? min - h : h > max ? h - max : 0;
    if (!best || miss < best.miss) best = { id, h, miss };
    if (!miss) break;
  }
  return { id: best.id, h: best.h };
}
/** The pose folk3d / an animal reads from a crowd agent (smoothed draw position, facing, its speed). Pure. */
export function agentPose(a) {
  const speed = Math.hypot(a.vx || 0, a.vz || 0);
  return { x: a.rx ?? a.x, z: a.rz ?? a.z, heading: a.heading ?? 0, speed, moving: speed > 0.2 };
}

/**
 * T5 (tools overhaul, lead review: "the Herd view opens with big tree trunks right in front of the camera"): the side
 * and distance to look at a target from so no trunk or rock stands in the picture. Every yaw round the target is
 * scored by the obstacles inside the view's wedge between the camera and the target (the nearer the camera, the worse:
 * a trunk a few metres off fills the screen); behind the camera counts only right at it (the near plane). With every
 * side blocked, the camera comes in closer (to 60 % of d) before taking the least-blocked side. Pure.
 *   obs: [{ x, z, r, kind? }]   target: [x, y, z]   d: camera distance   pitch: radians up   hfov: horizontal view, radians
 *   → { yaw, d, penalty }
 */
export function clearView(obs, target, { d = 22, pitch = 0.3, hfov = 1, samples = 36, prefer = 0 } = {}) {
  const [tx, ty, tz] = target;
  let best = null;
  for (const scale of [1, 0.8, 0.6]) {
    const dd = d * scale, flat = dd * Math.cos(pitch), camY = ty + dd * Math.sin(pitch);
    for (let i = 0; i < samples; i++) {
      const yaw = prefer + i / samples * Math.PI * 2, cx = tx + Math.sin(yaw) * flat, cz = tz + Math.cos(yaw) * flat;
      const lx = tx - cx, lz = tz - cz, L2 = lx * lx + lz * lz, L = Math.sqrt(L2);
      let pen = 0;
      for (const o of obs) {
        if (o.kind === 'rock' && camY > 2.5 + o.r) continue;   // a camera above a rock sees over it
        const ox = o.x - cx, oz = o.z - cz, t = (ox * lx + oz * lz) / L2;
        const lat = Math.abs(ox * lz - oz * lx) / L - o.r;
        if (t < 0) { if (Math.hypot(ox, oz) - o.r < 1.5) pen += 40; continue; }   // standing right at the camera
        if (t > 1.05) continue;                                                     // behind the target: scenery
        const half = t * L * Math.tan(hfov / 2) * 0.8 + 0.6;
        if (lat < half) pen += (1 - Math.min(1, t)) ** 2 * (o.r + 0.5) * 10 + (lat < 0 ? 5 : 0);
      }
      const score = pen + (scale < 1 ? 0.5 * (1 - scale) : 0) + i * 1e-4;   // closer only when it clears the view
      if (!best || score < best.score) best = { yaw, d: dd, penalty: pen, score };
    }
    if (best.penalty === 0) break;
  }
  return { yaw: best.yaw, d: best.d, penalty: best.penalty };
}
