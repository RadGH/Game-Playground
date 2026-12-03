// Tree Kit — orchard rows (2026-12-02, for Larkfield round 3, PLAN §4.6: "orchard trees … Tree Kit species, fruit
// clumps"; reusable). PURE (no three.js): plants fruit and nut trees in straight rows the way an orchard is set out —
// each row one species, trees an even spacing apart (wider for big nut trees), every other row shifted half a gap
// (staggered), a little seeded wobble so it never looks stamped, an optional berry hedge along the front. The rows come
// back as the same tree rows makeForest() / a game's scatter take, with a trunk collider per tree from the species.
//
//   import { planOrchard, ORCHARD_SPECIES } from '<path>/treekit/js/orchard.js';
//   planOrchard({ at: [x, z], yaw, rows: ['apple', 'pear', …], length, rowGap, seed, hedge: 'berry_bush' | null, stagger })
//     → { trees: [{ id, x, z, rot, h, scale, state, row }], colliders: [{ x, z, r, h, kind: 'tree', of }], box: { at, w, d, yaw } }
//   at = the block's centre; rows run along the block's local x (length m), stacked along local z (rowGap m apart).
import { SPECIES } from './species.js';

/** the orchard trees the kit has (fruit you see in 3D + the walnut) and their planting gap along a row (m) */
export const ORCHARD_SPECIES = Object.freeze({ apple: 6, pear: 6, cherry: 6.5, plum: 6, peach: 6, orange: 6, lemon: 6, olive: 7, walnut: 11, maple: 10 });

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r2 = v => Math.round(v * 100) / 100;

export function planOrchard({ at = [0, 0], yaw = 0, rows = ['apple', 'pear', 'cherry', 'plum'], length = 60, rowGap = 7, seed = 1, hedge = null, stagger = true, wobble = 0.35 } = {}) {
  const R = rng(seed * 7919 + 17), c = Math.cos(yaw), s = Math.sin(yaw);
  const W = (lx, lz) => [r2(at[0] + lx * c + lz * s), r2(at[1] - lx * s + lz * c)];
  const trees = [], colliders = [], depth = (rows.length - 1) * rowGap;
  rows.forEach((id, ri) => {
    const sp = SPECIES[id];
    if (!sp) throw new Error(`treekit orchard: no species "${id}"`);
    const gap = ORCHARD_SPECIES[id] ?? 7, n = Math.max(1, Math.floor(length / gap)), off = stagger && ri % 2 ? gap / 2 : 0;
    const lz = -depth / 2 + ri * rowGap;
    for (let i = 0; i < n; i++) {
      const lx = -length / 2 + gap / 2 + i * gap + off;
      if (lx > length / 2) continue;
      const [x, z] = W(lx + (R() - 0.5) * wobble * 2, lz + (R() - 0.5) * wobble * 2);
      const h0 = sp.size.height, k = 0.88 + R() * 0.24, h = r2(h0 * k);
      trees.push({ id, x, z, rot: r2(R() * Math.PI * 2), h, scale: r2(k), state: 'mature', row: ri });
      colliders.push({ x, z, r: r2(sp.trunk.radius * k + 0.05), h, kind: 'tree', of: id });
    }
  });
  if (hedge) {
    const sp = SPECIES[hedge];
    if (!sp) throw new Error(`treekit orchard: no hedge species "${hedge}"`);
    const lz = depth / 2 + rowGap * 0.75, n = Math.max(1, Math.floor(length / 1.6));
    for (let i = 0; i < n; i++) {
      const [x, z] = W(-length / 2 + 0.8 + i * 1.6, lz + (R() - 0.5) * 0.3), k = 0.85 + R() * 0.3, h = r2(sp.size.height * k);
      trees.push({ id: hedge, x, z, rot: r2(R() * Math.PI * 2), h, scale: r2(k), state: 'mature', row: rows.length, hedge: true });
      colliders.push({ x, z, r: r2(Math.min(0.9, (sp.crown?.radius ?? 1) * 0.6 * k)), h, kind: 'shrub', of: hedge });
    }
  }
  return { trees, colliders, box: { at: at.slice(), w: length + 2, d: depth + (hedge ? rowGap * 0.75 + 2 : 2) + 2, yaw } };
}
