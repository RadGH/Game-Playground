// Dungeon Kit — helpers for the 2 m tile grid. Pure (no DOM), shared by layout.js, dress.js and validate.js.
//
// The grid is the same shape Oathwild's dungeon runtime walks (prototypes/oathwild/js/world/dungeon/walk.js
// createWalk(plan)): tile (i, k) covers x ∈ [2i, 2i+2), z ∈ [2k, 2k+2); index t = k·cols + i; cells[t] is a tile code.
// Facing angles follow Oathwild's combat rules: an angle a points along (sin a, cos a).
import { seeded } from './plan.js';

export const TILE = 2;
export const CODE = { ROCK: 0, FLOOR: 1, CHASM: 2, GATE: 3, SECRET: 4 };
export const DIRS = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
export const OPP = { E: 'W', W: 'E', S: 'N', N: 'S' };
export const DIR_FACING = { E: Math.PI / 2, W: -Math.PI / 2, S: 0, N: Math.PI };
export const r2 = value => Math.round(value * 100) / 100;

/** A text → 32-bit number (FNV-1a), for seeding per id. */
export function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A seeded random source with the helpers the generators use. Same seed → same numbers. */
export function rngOf(seed) {
  const next = seeded(seed >>> 0);
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1));
  next.pick = list => list[Math.floor(next() * list.length)];
  next.chance = p => next() < p;
  next.shuffle = list => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  return next;
}

/** Smooth value noise in [0, 1): the same (x, z, salt) always gives the same value. */
export function noise2(x, z, salt = 0) {
  const hash = (i, k) => {
    let h = Math.imul(i, 374761393) + Math.imul(k, 668265263) + Math.imul(salt, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const i = Math.floor(x), k = Math.floor(z), fx = x - i, fz = z - k;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export const tileOf = (grid, x, z) => {
  const i = Math.floor(x / TILE), k = Math.floor(z / TILE);
  return i < 0 || k < 0 || i >= grid.cols || k >= grid.rows ? -1 : k * grid.cols + i;
};
export const centre = (grid, t) => [(t % grid.cols + 0.5) * TILE, (Math.floor(t / grid.cols) + 0.5) * TILE];
export const rectM = r => [r.x * TILE, r.z * TILE, (r.x + r.w) * TILE, (r.z + r.h) * TILE];

/** Floor height on a ramp (the same formula as Oathwild's plan.js rampY). */
export function rampY(stair, x, z) {
  const c = stair.axis === 'x' ? x : z;
  const t = Math.max(0, Math.min(1, stair.sign * (c - stair.start) / stair.len));
  return stair.y0 + (stair.y1 - stair.y0) * t;
}

/** Floor height anywhere on the grid (ramps slope smoothly). */
export function heightAt(grid, x, z) {
  const t = tileOf(grid, x, z);
  if (t < 0) return 0;
  for (const stair of grid.stairs) {
    const s = stair.tiles, i = t % grid.cols, k = Math.floor(t / grid.cols);
    if (i >= s.x && i < s.x + s.w && k >= s.z && k < s.z + s.h) return rampY(stair, x, z);
  }
  return grid.heights[t];
}

/**
 * Which room or corridor owns each tile: an Int16Array, room index i → i, corridor j → rooms.length + j, rock → -1.
 * Kit grids carry it; grids from Oathwild's planDungeon are rebuilt from their tile rectangles.
 */
export function regionMap(grid) {
  if (grid.region) return grid.region;
  const map = new Int16Array(grid.cols * grid.rows).fill(-1);
  const mark = (rect, value) => {
    for (let k = rect.z; k < rect.z + rect.h; k++) for (let i = rect.x; i < rect.x + rect.w; i++) {
      const t = k * grid.cols + i;
      if (grid.cells[t] !== CODE.ROCK) map[t] = value;
    }
  };
  grid.rooms.forEach((room, index) => mark(room.tiles, index));
  grid.corridors.forEach((corridor, index) => mark(corridor.tiles, grid.rooms.length + index));
  return map;
}

/** The tile indices of one room (or corridor) by its region number. */
export function regionTiles(grid, region, value) {
  const out = [];
  for (let t = 0; t < region.length; t++) if (region[t] === value) out.push(t);
  return out;
}

/**
 * Where feet may stand: walk.js's rule. Floor, plus gates / secret doors that are open, minus any tile whose centre
 * lies within a round collider (column or solid feature) + 0.45 m. `open`: 'all' | 'none' | Set of feature ids.
 */
export function passMap(grid, open = 'all', extraSolids = []) {
  const N = grid.cols * grid.rows, pass = new Uint8Array(N);
  const featAt = new Map();
  for (const f of grid.features) if (f.tiles) for (const t of f.tiles) featAt.set(t, f.id);
  const isOpen = id => open === 'all' || (open instanceof Set && open.has(id));
  for (let t = 0; t < N; t++) {
    const c = grid.cells[t];
    pass[t] = c === CODE.FLOOR || ((c === CODE.GATE || c === CODE.SECRET) && isOpen(featAt.get(t))) ? 1 : 0;
  }
  const solids = [
    ...grid.columns.map(c => ({ x: c.x, z: c.z, r: c.r })),
    ...grid.features.filter(f => f.solid).map(f => ({ x: f.at[0], z: f.at[1], r: f.r })),
    ...extraSolids,
  ];
  for (const s of solids) {
    const i0 = Math.max(0, Math.floor((s.x - s.r - 1) / TILE)), i1 = Math.min(grid.cols - 1, Math.floor((s.x + s.r + 1) / TILE));
    const k0 = Math.max(0, Math.floor((s.z - s.r - 1) / TILE)), k1 = Math.min(grid.rows - 1, Math.floor((s.z + s.r + 1) / TILE));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (Math.hypot((i + 0.5) * TILE - s.x, (k + 0.5) * TILE - s.z) < s.r + 0.45) pass[k * grid.cols + i] = 0;
    }
  }
  return pass;
}

/** Flood fill over passable tiles (4 neighbours, so no corner cutting) from one or more start tiles. */
export function flood(grid, pass, starts) {
  const seen = new Uint8Array(grid.cols * grid.rows), queue = [];
  for (const t of [].concat(starts)) if (t >= 0 && pass[t] && !seen[t]) { seen[t] = 1; queue.push(t); }
  for (let q = 0; q < queue.length; q++) {
    const t = queue[q], i = t % grid.cols, k = Math.floor(t / grid.cols);
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= grid.cols || nk >= grid.rows) continue;
      const n = nk * grid.cols + ni;
      if (pass[n] && !seen[n]) { seen[n] = 1; queue.push(n); }
    }
  }
  return seen;
}

/** Tiles to the nearest tile that is not `open` (8 neighbours, Chebyshev), as an Int32Array. */
export function distanceField(grid, open) {
  const N = grid.cols * grid.rows, d = new Int32Array(N).fill(1 << 20), queue = [];
  for (let t = 0; t < N; t++) if (!open[t]) { d[t] = 0; queue.push(t); }
  for (let q = 0; q < queue.length; q++) {
    const t = queue[q], i = t % grid.cols, k = Math.floor(t / grid.cols);
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ni = i + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= grid.cols || nk >= grid.rows) continue;
      const n = nk * grid.cols + ni;
      if (d[n] > d[t] + 1) { d[n] = d[t] + 1; queue.push(n); }
    }
  }
  return d;
}

/** Shortest 4-neighbour path between two tiles over `allowed` tiles (null when there is none). */
export function tilePath(grid, from, to, allowed) {
  const prev = new Int32Array(grid.cols * grid.rows).fill(-1);
  prev[from] = from;
  const queue = [from];
  for (let q = 0; q < queue.length; q++) {
    const t = queue[q];
    if (t === to) break;
    const i = t % grid.cols, k = Math.floor(t / grid.cols);
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= grid.cols || nk >= grid.rows) continue;
      const n = nk * grid.cols + ni;
      if (prev[n] !== -1 || !allowed(n)) continue;
      prev[n] = t;
      queue.push(n);
    }
  }
  if (prev[to] === -1) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

/** The floor tile just inside a room at one of its doors. */
export function doorTile(grid, door, region, roomIndex) {
  const back = [door.at[0] - Math.sin(door.facing) * 1, door.at[1] - Math.cos(door.facing) * 1];
  const t = tileOf(grid, back[0], back[1]);
  if (t >= 0 && region[t] === roomIndex) return t;
  // a cave room's door may sit a tile off; look round it
  let best = -1, bestD = Infinity;
  for (const n of regionTiles(grid, region, roomIndex)) {
    const [x, z] = centre(grid, n), d = Math.hypot(x - back[0], z - back[1]);
    if (d < bestD && grid.cells[n] === CODE.FLOOR) { bestD = d; best = n; }
  }
  return best;
}

/**
 * The walking lanes of a room: the shortest floor paths from each door to the room's heart and between doors,
 * widened by one tile each side. Furniture, pits and stalagmites keep off them, so a room never blocks itself.
 */
export function roomLanes(grid, roomIndex, region, heart) {
  const room = grid.rooms[roomIndex];
  const doors = grid.doors.filter(d => d.room === room.id);
  const inRoom = t => region[t] === roomIndex && grid.cells[t] === CODE.FLOOR;
  const lanes = new Set();
  const ends = doors.map(d => doorTile(grid, d, region, roomIndex)).filter(t => t >= 0);
  const targets = [heart, ...ends];
  for (const a of ends) for (const b of targets) {
    if (a === b) continue;
    const path = tilePath(grid, a, b, inRoom);
    if (!path) continue;
    for (const t of path) {
      const i = t % grid.cols, k = Math.floor(t / grid.cols);
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        const n = (k + dk) * grid.cols + i + di;
        if (inRoom(n)) lanes.add(n);
      }
    }
  }
  return lanes;
}

/** Compact JSON for the big per-tile arrays: one string per row ('0'-'9' codes). */
export function rowsOf(grid, list) {
  return Array.from({ length: grid.rows }, (_, k) => Array.from(list.slice(k * grid.cols, (k + 1) * grid.cols)).join(''));
}
