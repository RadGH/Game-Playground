// Cairnhollow — the ground: generation and the walking rules (pure).
//   const g = generateWorld(seed)  → { mat, fluid, fkind, fire, flags, struct, room, trees, spots }
//   walkable(g, i) · neighbours(g, i, out) · surfaceY(g, x, z)
import { W, D, H, N, GROUND, M, F, FL, S, FMAX, idx, xOf, yOf, zOf, inside } from './consts.js';
import { makeRng, noise2, hash } from './rng.js';

export function blankGrid() {
  return { mat: new Uint8Array(N), fluid: new Uint8Array(N), fkind: new Uint8Array(N), fire: new Uint8Array(N), flags: new Uint8Array(N), struct: new Uint8Array(N), room: new Uint16Array(N) };
}

/** The valley: a mountain to the north, the river and the road along the south, caverns, a lake and magma below. */
export function generateWorld(seed) {
  const g = blankGrid(), r = makeRng(hash(seed, 'world'));
  const n1 = noise2(hash(seed, 'hill')), n2 = noise2(hash(seed, 'seam')), n3 = noise2(hash(seed, 'wood')), n4 = noise2(hash(seed, 'ore2'));
  const top = new Int8Array(W * D);       // highest solid y per column
  const river = new Uint8Array(W * D);
  // the river's line: wanders between z 33 and 36
  const riverZ = x => Math.round(34.5 + 1.4 * Math.sin(x * 0.21 + (seed % 7)) + (n1(x * 0.3, 50) - 0.5) * 1.5);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    // the mountain: its foot wanders between z 13 and 18
    const foot = 15.5 + (n1(x * 0.12, 3) - 0.5) * 6;
    let h = GROUND - 1;
    if (z < foot) { const up = (foot - z) / 2.6 + (n1(x * 0.2, z * 0.2) - 0.5) * 1.8; h = GROUND - 1 + Math.max(0, Math.min(4, Math.floor(up + 0.5))); }
    else if (z < foot + 3 && n1(x * 0.4, z * 0.4) > 0.72) h = GROUND;        // a few knolls at the mountain's foot
    const rz = riverZ(x);
    if (Math.abs(z - rz) <= 1) { h = GROUND - 2; river[z * W + x] = 1; }
    top[z * W + x] = h;
  }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = top[z * W + x];
    for (let y = 0; y <= h; y++) {
      const depth = h - y;
      let m = M.STONE;
      if (river[z * W + x] && depth === 0) m = M.SAND;
      else if (h <= GROUND - 1 && depth <= 1 && y >= GROUND - 2) m = M.SOIL;
      if (y <= 1) m = M.DARK;
      // ore seams: thin bands in 3D noise
      const s = n2(x * 0.18 + y * 3.1, z * 0.18 - y * 1.7), s2 = n4(x * 0.25 - y * 2.3, z * 0.25 + y * 2.9);
      if (m === M.STONE || m === M.DARK) {
        if (y >= 2 && y <= 4 && s > 0.78) m = M.COPPER;
        else if (y >= 1 && y <= 3 && s2 > 0.8) m = M.IRON;
        else if (y <= 2 && s < 0.1) m = M.SILVER;
        else if (y <= 2 && s2 < 0.06) m = M.GOLD;
      }
      g.mat[idx(x, y, z)] = m;
    }
  }
  // the river: water at y = GROUND-1 over the sand
  const riverCells = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (river[z * W + x]) { const i = idx(x, GROUND - 1, z); g.fluid[i] = FMAX; g.fkind[i] = F.WATER; riverCells.push(i); }
  // the lake below the west of the mountain (an aquifer pocket at y 3)
  const lake = [];
  for (let z = 5; z <= 13; z++) for (let x = 3; x <= 13; x++) {
    const d = Math.hypot((x - 8) / 5.2, (z - 9) / 4.2) + (n2(x * 0.5, z * 0.5) - 0.5) * 0.4;
    if (d < 1) { const i = idx(x, 3, z); g.mat[i] = M.AIR; g.fluid[i] = FMAX; g.fkind[i] = F.WATER; lake.push(i); }
  }
  // the caverns (y 1-2) under the east of the mountain, glowing fungus, gems in the walls
  const cavern = [];
  for (let z = 4; z <= 21; z++) for (let x = 22; x <= 37; x++) {
    const d = Math.hypot((x - 29.5) / 7.5, (z - 12.5) / 8) + (n1(x * 0.35, z * 0.35 + 9) - 0.5) * 0.5;
    if (d < 1) for (let y = 1; y <= (d < 0.6 ? 2 : 1); y++) { const i = idx(x, y, z); g.mat[i] = M.AIR; g.flags[i] |= FL.CAVERN; cavern.push(i); }
  }
  for (const i of cavern) for (const j of around6(i)) if (j >= 0 && g.mat[j] && g.mat[j] !== M.DARK && r.chance(0.08)) g.mat[j] = M.GEM;
  // the magma sea: the bottom level under the south-east
  const magma = [];
  for (let z = 24; z < D; z++) for (let x = 26; x < W; x++) {
    const d = Math.hypot((x - 36) / 10, (z - 34) / 10) + (n2(x * 0.3 + 40, z * 0.3) - 0.5) * 0.4;
    if (d < 1) { const i = idx(x, 0, z); g.mat[i] = M.AIR; g.fluid[i] = FMAX; g.fkind[i] = F.LAVA; magma.push(i); }
  }
  // grass on every open cell sitting on soil at the surface
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const h = top[z * W + x]; if (h + 1 < H && (g.mat[idx(x, h, z)] === M.SOIL || (h >= GROUND && n3(x * 0.3 + 9, z * 0.3) > 0.3))) g.flags[idx(x, h + 1, z)] |= FL.GRASS; }
  // the road: along the valley north of the river
  const road = [];
  for (let x = 0; x < W; x++) {
    const rz = riverZ(x) - 4;
    for (const z of [rz, rz + 1]) if (z > 0 && z < D && top[z * W + x] === GROUND - 1) { const i = idx(x, GROUND, z); g.flags[i] |= FL.ROAD; g.flags[i] &= ~FL.GRASS; road.push(i); }
  }
  // the wagon: on the valley floor at the mountain's foot, mid map
  let wagon = -1;
  for (let z = 14; z < 30 && wagon < 0; z++) { const x = 20; if (top[z * W + x] === GROUND - 1 && !river[z * W + x]) { const i = idx(x, GROUND, z + 2); wagon = i; } }
  // trees: woods in the west and east of the valley and on the hill tops, never on the road, river or by the wagon
  const trees = [];
  const wx = xOf(wagon), wz = zOf(wagon);
  const taken = new Set();
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = top[z * W + x], y = h + 1; if (y >= H) continue;
    const i = idx(x, y, z);
    if (!(g.flags[i] & FL.GRASS) || g.flags[i] & FL.ROAD) continue;
    if (Math.hypot(x - wx, z - wz) < 9) continue;
    const edge = x < 6 || x > 33 || z > 36 || z < 3;
    const woods = n3(x * 0.16, z * 0.16) + (edge ? 0.3 : -0.25);
    if (woods < 0.62 || !r.chance(edge ? 0.5 : 0.25)) continue;
    let near = false; for (const t of taken) { const tx = t % W, tz = Math.floor(t / W); if (Math.abs(tx - x) < 3 && Math.abs(tz - z) < 3) { near = true; break; } }
    if (near) continue;
    taken.add(z * W + x);
    const species = y > GROUND ? r.pick(['spruce', 'fir', 'pine']) : r.pick(['oak', 'birch', 'oak', 'beech', 'spruce']);
    trees.push({ id: trees.length + 1, cell: i, species, h: Math.round(r.range(18, 26)), seed: r.int(1, 99999), age: 1 });
  }
  const roadW = road.filter(i => xOf(i) === 0), roadE = road.filter(i => xOf(i) === W - 1);
  return Object.assign(g, {
    trees, top,
    spots: { wagon, roadWest: roadW[0] ?? road[0], roadEast: roadE[0] ?? road[road.length - 1], river: riverCells, riverIn: riverCells.filter(i => xOf(i) === 0), riverOut: riverCells.filter(i => xOf(i) === W - 1), magma, cavern, lake, road },
  });
}

export function around6(i) {
  const x = xOf(i), y = yOf(i), z = zOf(i);
  return [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]].map(([a, b, c]) => inside(x + a, y + b, z + c) ? idx(x + a, y + b, z + c) : -1);
}
export const CARD = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The highest open cell standing on solid ground in a column (where the surface is), or -1. */
export function surfaceY(g, x, z) { for (let y = H - 1; y > 0; y--) if (!g.mat[idx(x, y, z)] && g.mat[idx(x, y - 1, z)]) return y; return -1; }

/** Can a person stand here? Open, ground below (or stairs), no lava, water shallower than 4, no tree, no shut gate. */
export function standable(g, i, treeAt = null) {
  if (i < 0 || g.mat[i]) return false;
  const y = yOf(i);
  const floor = y > 0 && (g.mat[i - W * D] !== 0 || (g.flags[i] & FL.STAIRS && g.flags[i - W * D] & FL.STAIRS));
  const stairTop = g.flags[i] & FL.STAIRS;
  if (!floor && !stairTop) return false;
  if (!floor && stairTop && !(y > 0 && g.flags[i - W * D] & FL.STAIRS)) return false;
  if (g.fluid[i] && (g.fkind[i] === F.LAVA || g.fluid[i] >= 4)) return false;
  if (g.struct[i] === S.GATE && g.gateShut) return false;
  if (g.struct[i] === S.FLOODGATE && g.floodShut) return false;
  if (treeAt && treeAt.has(i)) return false;
  return true;
}

/**
 * Where can you step from i? Flat and diagonal moves on the level, a ramp up or down one level (a step onto the solid
 * cell beside you when the cell above you is open), stairs straight up or down. → list of [cell, cost].
 */
export function steps(g, i, treeAt, out = []) {
  out.length = 0;
  const x = xOf(i), y = yOf(i), z = zOf(i);
  const ok = j => standable(g, j, treeAt);
  const cost = j => 1 + (g.fluid[j] && g.fkind[j] === F.WATER ? g.fluid[j] * 0.6 : 0) + (g.fire[j] ? 6 : 0);
  for (const [dx, dz] of CARD) {
    const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
    const j = idx(nx, y, nz);
    if (ok(j)) { out.push([j, cost(j)]); continue; }
    // ramp up: the cell beside is solid, the cell above it is standable, and our head room is open
    if (g.mat[j] && y + 1 < H && !g.mat[i + W * D]) { const u = idx(nx, y + 1, nz); if (ok(u)) out.push([u, 1.6]); }
    // ramp down: the cell beside is open with no floor, the one below it is standable
    else if (!g.mat[j] && y > 0) { const d = idx(nx, y - 1, nz); if (ok(d) && !g.mat[j]) out.push([d, 1.6]); }
  }
  for (const [dx, dz] of DIAG) {
    const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
    const j = idx(nx, y, nz);
    if (ok(j) && ok(idx(x + dx, y, z)) && ok(idx(x, y, z + dz))) out.push([j, 1.414 * cost(j)]);
  }
  if (g.flags[i] & FL.STAIRS) {
    if (y + 1 < H && g.flags[i + W * D] & FL.STAIRS && ok(i + W * D)) out.push([i + W * D, 1.8]);
    if (y > 0 && g.flags[i - W * D] & FL.STAIRS && ok(i - W * D)) out.push([i - W * D, 1.8]);
  }
  return out;
}

/** Is this an open cell a ramp should be drawn in (a step up to a cardinal neighbour)? → the direction index or -1. */
export function rampDir(g, i) {
  const x = xOf(i), y = yOf(i), z = zOf(i);
  if (g.mat[i] || y + 1 >= H || g.mat[i + W * D] || y === 0 || !g.mat[i - W * D]) return -1;
  for (let k = 0; k < 4; k++) {
    const [dx, dz] = CARD[k], nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
    if (g.mat[idx(nx, y, nz)] && !g.mat[idx(nx, y + 1, nz)]) return k;
  }
  return -1;
}
