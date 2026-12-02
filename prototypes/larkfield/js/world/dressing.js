// Larkfield — what the farm's dressing (data/farm-dressing.json, R2) puts in the way of a walker. PURE: the sim
// (js/sim/ground.js → js/world/walk.js) and the client's prediction read the SAME file the renderer draws
// (js/client/render/world-source.js farmDressing), so drawn == walked (lessons rule 22).
//
//   const C = dressingColliders(dressing, map)   map = data/world/map.json (its `farm` gives the farm's origin)
//     C.boxes    [{ kind, at: [x, z], w, d, yaw }]   fences (House Kit fence widths) + props (the House Kit's own
//                trade-prop boxes, or its styles.json `colliders` box) — exactly the boxes the House Kit's describeLayout
//                makes for the same fences / props (tests/world/dressing.test.mjs checks it against the kit)
//     C.circles  [[x, z, r]]   tree trunks and bushes
// Props the House Kit counts as walk-through clutter (crate, sacks, bucket, barrel, tools, lantern) block nothing here
// either. Plants (flowers, tufts) and painted ground never block.
import { tradePropBoxes } from '../../../../housekit/js/trades.js';

/** House Kit styles.json fences[kind].w (describeLayout: `F.w ?? 0.2`; unknown kinds draw as wood). */
export const FENCE_W = Object.freeze({ wood: 0.2, stone: 0.5, hedge: 0.9, picket: 0.14 });
/** House Kit styles.json `colliders` [wide, deep] for the kinds a farm may place that are not trade props. */
export const PROP_BOX = Object.freeze({ well: [2.2, 2.2], haystack: [2.4, 2.4], cart: [2.6, 1.6], coop: [1.4, 1.1], workbench: [2, 1], planter: [1.8, 0.7], stall: [3, 2] });

// a tree's trunk: big trees (18–26 m) ≈ 0.035 m a metre of height, like the bake's woodland; fruit trees are slim;
// garden bushes are solid round their middle
const BUSH = new Set(['hydrangea', 'lilac', 'rose_bush', 'shrub', 'shrub_berry', 'shrub_tall', 'elderflower', 'berry_bush']);
const FRUIT = new Set(['apple', 'pear', 'cherry', 'plum']);
export function trunkR(t) {
  if (BUSH.has(t.id)) return 0.55;
  if (FRUIT.has(t.id)) return 0.4;
  return Math.max(0.45, Math.min(1.1, 0.035 * (t.h || 20)));
}

const r3 = v => Math.round(v * 1000) / 1000;

export function dressingColliders(d, map) {
  const out = { boxes: [], circles: [] };
  const o = d && map?.farm?.id === d.farm ? map.farm.origin : null;
  if (!o) return out;
  for (const t of d.trees || []) out.circles.push([o[0] + t.at[0], o[1] + t.at[1], trunkR(t)]);
  for (const f of d.fences || []) {
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1];
    out.boxes.push({ kind: 'fence', at: [r3(o[0] + (f.a[0] + f.b[0]) / 2), r3(o[1] + (f.a[1] + f.b[1]) / 2)], w: FENCE_W[f.kind] ?? 0.2, d: r3(Math.hypot(dx, dz)), yaw: r3(Math.atan2(dx, dz)) });
  }
  for (const [kind, at, facing = 0] of d.props || []) {
    const tb = tradePropBoxes({ kind, at, facing });
    if (tb) { for (const b of tb) out.boxes.push({ kind, at: [r3(o[0] + b.at[0]), r3(o[1] + b.at[1])], w: b.w, d: b.d, yaw: b.yaw }); continue; }
    const c = PROP_BOX[kind];
    if (c) out.boxes.push({ kind, at: [o[0] + at[0], o[1] + at[1]], w: c[0], d: c[1], yaw: r3(facing) });
  }
  return out;
}

/**
 * hit(x, z, r) → does a body of radius r touch one of these colliders; cross(x0, z0, x1, z1, r) → does the straight walk
 * between two points touch one (sampled every 0.25 m) — js/world/nav.js uses it so routes go through the field gate,
 * not the fence. A 4 m hash keeps both cheap away from the farm (empty cells answer at once).
 */
export function colliderTest(C) {
  const H = 4, hash = new Map();
  const put = (x0, z0, x1, z1, c) => { for (let gx = Math.floor(x0 / H); gx <= Math.floor(x1 / H); gx++) for (let gz = Math.floor(z0 / H); gz <= Math.floor(z1 / H); gz++) { const k = gx + ',' + gz; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(c); } };
  for (const b of C.boxes || []) { const e = Math.hypot(b.w, b.d) / 2; put(b.at[0] - e, b.at[1] - e, b.at[0] + e, b.at[1] + e, { ...b, cs: Math.cos(b.yaw || 0), sn: Math.sin(b.yaw || 0) }); }
  for (const [x, z, r] of C.circles || []) put(x - r, z - r, x + r, z + r, { x, z, r });
  const one = (c, x, z, r) => {
    if (c.w == null) return Math.hypot(x - c.x, z - c.z) < c.r + r;
    const dx = x - c.at[0], dz = z - c.at[1], lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
    return Math.hypot(Math.max(0, Math.abs(lx) - c.w / 2), Math.max(0, Math.abs(lz) - c.d / 2)) < r;
  };
  const hit = (x, z, r = 0.35) => {
    for (let gx = Math.floor((x - r) / H); gx <= Math.floor((x + r) / H); gx++) for (let gz = Math.floor((z - r) / H); gz <= Math.floor((z + r) / H); gz++) for (const c of hash.get(gx + ',' + gz) || []) if (one(c, x, z, r)) return true;
    return false;
  };
  const cross = (x0, z0, x1, z1, r = 0.35) => {
    if (!hash.size) return false;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25));
    for (let k = 0; k <= n; k++) if (hit(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, r)) return true;
    return false;
  };
  return { hit, cross, size: hash.size };
}
