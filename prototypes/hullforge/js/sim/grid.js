// The block grid every body is made of (ships, rocks, stations, wreck chunks). Cells are 1 m cubes at integer
// coordinates; a Map from a packed key to the block keeps lookups fast. Blocks are plain objects:
//   { x, y, z, t: type id, r: facing (DIRS index), p: paint index, hp, maxHp, item?: { uid, kind, tier, rarity } }

import { BLOCKS } from '../data/blocks.js';
import { DIRS } from '../core/math.js';
import { partStats } from './items.js';

const OFF = 512;
export const key = (x, y, z) => (x + OFF) + (y + OFF) * 1024 + (z + OFF) * 1048576;
export const unkey = k => ({ x: (k % 1024) - OFF, y: (Math.floor(k / 1024) % 1024) - OFF, z: Math.floor(k / 1048576) - OFF });

export function createGrid() { return { cells: new Map(), version: 0 }; }
export const get = (g, x, y, z) => g.cells.get(key(x, y, z)) || null;
export const has = (g, x, y, z) => g.cells.has(key(x, y, z));
export const size = g => g.cells.size;

/** Max hit points of a block (parts scale with their item). */
export function blockMaxHp(b) {
  const def = BLOCKS[b.t]; if (!def) return 1;
  if (b.item) return Math.round(def.hp * (partStats(b.item).hpMul || 1));
  return def.hp;
}
export function put(g, b) {
  const blk = { x: b.x, y: b.y, z: b.z, t: b.t, r: b.r ?? 0, p: b.p ?? 0, item: b.item || null };
  blk.maxHp = blockMaxHp(blk); blk.hp = b.hp != null ? Math.min(b.hp, blk.maxHp) : blk.maxHp;
  g.cells.set(key(blk.x, blk.y, blk.z), blk); g.version++;
  return blk;
}
export function remove(g, x, y, z) { const k = key(x, y, z); const b = g.cells.get(k); if (b) { g.cells.delete(k); g.version++; } return b || null; }

/** Every block reachable face-to-face from (x,y,z). */
export function connectedFrom(g, x, y, z) {
  const start = get(g, x, y, z); const seen = new Set(); if (!start) return seen;
  const stack = [start]; seen.add(key(x, y, z));
  while (stack.length) {
    const b = stack.pop();
    for (const [dx, dy, dz] of DIRS) {
      const k = key(b.x + dx, b.y + dy, b.z + dz);
      if (seen.has(k)) continue; const n = g.cells.get(k); if (!n) continue;
      seen.add(k); stack.push(n);
    }
  }
  return seen;
}
/** Split the grid into face-connected pieces (arrays of blocks), biggest first. */
export function components(g) {
  const left = new Set(g.cells.keys()); const out = [];
  while (left.size) {
    const k0 = left.values().next().value; const b0 = g.cells.get(k0);
    const set = connectedFrom(g, b0.x, b0.y, b0.z);
    const list = []; for (const k of set) { left.delete(k); list.push(g.cells.get(k)); }
    out.push(list);
  }
  return out.sort((a, b) => b.length - a.length);
}
export function bounds(g) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const b of g.cells.values()) {
    if (b.x < x0) x0 = b.x; if (b.y < y0) y0 = b.y; if (b.z < z0) z0 = b.z;
    if (b.x > x1) x1 = b.x; if (b.y > y1) y1 = b.y; if (b.z > z1) z1 = b.z;
  }
  if (x0 === Infinity) return { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 };
  return { x0, y0, z0, x1, y1, z1 };
}
export function findType(g, t) { for (const b of g.cells.values()) if (b.t === t) return b; return null; }
export function* blocks(g) { yield* g.cells.values(); }

/** Compact save form: [x,y,z,t,r,p,itemUid|0,hp]. Items are stored once in the save's item list. */
export function gridToSave(g) {
  return [...g.cells.values()].map(b => [b.x, b.y, b.z, b.t, b.r, b.p, b.item ? b.item.uid : 0, Math.round(b.hp)]);
}
export function gridFromSave(rows, itemsByUid = new Map()) {
  const g = createGrid();
  for (const [x, y, z, t, r, p, uid, hp] of rows) {
    if (!BLOCKS[t]) continue;
    put(g, { x, y, z, t, r, p, item: uid ? itemsByUid.get(uid) || null : null, hp });
  }
  return g;
}
export function cloneGrid(g) { const c = createGrid(); for (const b of g.cells.values()) put(c, { ...b }); return c; }
