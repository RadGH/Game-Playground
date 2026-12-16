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
