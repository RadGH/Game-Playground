// Cairnhollow — the ground: generation and the walking rules (pure).
//   const g = generateWorld(seed)  → { mat, fluid, fkind, fire, flags, struct, room, trees, spots }
//   walkable(g, i) · neighbours(g, i, out) · surfaceY(g, x, z)
import { W, D, H, N, GROUND, M, F, FL, S, FMAX, idx, xOf, yOf, zOf, inside } from './consts.js';
import { makeRng, noise2, hash } from './rng.js';
import { planDeep } from './deepgen.js';

export function blankGrid() {
  return { mat: new Uint8Array(N), fluid: new Uint8Array(N), fkind: new Uint8Array(N), fire: new Uint8Array(N), flags: new Uint8Array(N), struct: new Uint8Array(N), room: new Uint16Array(N) };
}

/** Map kinds (R2): a river valley, a lake shore, a volcano. Every kind keeps the mountain to the north and the road. */
export const MAP_KINDS = {
  valley: { name: 'River valley', blurb: 'A river along the south, woods to the east and west.' },
  lake: { name: 'Lake shore', blurb: 'A wide lake fills the south of the valley; fish and fogs.' },
  volcano: { name: 'Fire mountain', blurb: 'A smoking peak in the east with lava near the top. Warm stone, rich seams.' },
};
/** The valley: a mountain to the north, the river and the road along the south, caverns, a lake and magma below.
 *  Sizes scale every feature (W / D are the live map size, consts.setMapSize). */
export function generateWorld(seed, { kind = 'valley' } = {}) {
  const sx = W / 40, sz = D / 40;
  const g = blankGrid(), r = makeRng(hash(seed, 'world'));
  const n1 = noise2(hash(seed, 'hill')), n2 = noise2(hash(seed, 'seam')), n3 = noise2(hash(seed, 'wood')), n4 = noise2(hash(seed, 'ore2'));
  const top = new Int8Array(W * D);       // highest solid y per column
  const river = new Uint8Array(W * D);
  // the river's line: wanders between z 33 and 36
  const riverZ = x => Math.round(34.5 * sz + 1.4 * Math.sin(x * 0.21 + (seed % 7)) + (n1(x * 0.3, 50) - 0.5) * 1.5);
  const lakeZ = x => Math.round(D * 0.74 + 1.6 * Math.sin(x * 0.17 + (seed % 5)) + (n1(x * 0.25, 80) - 0.5) * 2.4);
  const cone = (x, z) => Math.hypot((x - W * 0.74) / (7.5 * sx), (z - D * 0.3) / (7.5 * sz));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    // the mountain: its foot wanders between z 13 and 18
    const foot = 15.5 * sz + (n1(x * 0.12, 3) - 0.5) * 6;
    let h = GROUND - 1;
    if (z < foot) { const up = (foot - z) / 2.6 + (n1(x * 0.2, z * 0.2) - 0.5) * 1.8; h = GROUND - 1 + Math.max(0, Math.min(4, Math.floor(up + 0.5))); }
    else if (z < foot + 3 && n1(x * 0.4, z * 0.4) > 0.72) h = GROUND;        // a few knolls at the mountain's foot
    if (kind === 'volcano') { const d = cone(x, z); if (d < 1) h = Math.max(h, GROUND - 1 + Math.min(4, Math.round((1 - d) * 5.5))); }
    if (kind === 'lake') { if (z >= lakeZ(x)) { h = GROUND - 2 - (z > lakeZ(x) + 2 ? 1 : 0); river[z * W + x] = 1; } }
    else { const rz = riverZ(x); if (Math.abs(z - rz) <= 1) { h = GROUND - 2; river[z * W + x] = 1; } }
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
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (river[z * W + x]) for (let y = top[z * W + x] + 1; y <= GROUND - 1; y++) { const i = idx(x, y, z); g.fluid[i] = FMAX; g.fkind[i] = F.WATER; if (y === GROUND - 1) riverCells.push(i); }
  // the lake below the west of the mountain (an aquifer pocket at y 3)
  const lake = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - 8 * sx) / (5.2 * sx), (z - 9 * sz) / (4.2 * sz)) + (n2(x * 0.5, z * 0.5) - 0.5) * 0.4;
    if (d < 1) { const i = idx(x, 3, z); g.mat[i] = M.AIR; g.fluid[i] = FMAX; g.fkind[i] = F.WATER; lake.push(i); }
  }
  // the caverns (y 1-2) under the east of the mountain, glowing fungus, gems in the walls
  const cavern = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - (kind === 'volcano' ? 22 : 29.5) * sx) / ((kind === 'volcano' ? 5.5 : 7.5) * sx), (z - 12.5 * sz) / (8 * sz)) + (n1(x * 0.35, z * 0.35 + 9) - 0.5) * 0.5;
    if (d < 1) for (let y = 1; y <= (d < 0.6 ? 2 : 1); y++) { const i = idx(x, y, z); g.mat[i] = M.AIR; g.flags[i] |= FL.CAVERN; cavern.push(i); }
  }
  for (const i of cavern) for (const j of around6(i)) if (j >= 0 && g.mat[j] && g.mat[j] !== M.DARK && r.chance(0.08)) g.mat[j] = M.GEM;
  // the magma sea: the bottom level under the south-east
  const magma = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - 36 * sx) / (10 * sx), (z - 34 * sz) / (10 * sz)) + (n2(x * 0.3 + 40, z * 0.3) - 0.5) * 0.4;
    if (d < 1) { const i = idx(x, 0, z); g.mat[i] = M.AIR; g.fluid[i] = FMAX; g.fkind[i] = F.LAVA; magma.push(i); }
  }
  // the fire mountain: a crater of lava at its top, fed from below by a pipe to the magma sea; ash on its slopes
  const crater = [];
  if (kind === 'volcano') {
    const cx = Math.round(W * 0.74), cz = Math.round(D * 0.3);
    const inC = (x, z) => Math.abs(x - cx) + Math.abs(z - cz) <= 3;
    // the lava stands one level below the lowest point of the rim, so it never spills down the slopes
    let rim = 99; for (let z = cz - 4; z <= cz + 4; z++) for (let x = cx - 4; x <= cx + 4; x++) if (!inC(x, z) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inC(x + a, z + b))) rim = Math.min(rim, top[z * W + x]);
    const lavaTop = Math.max(GROUND, rim - 1);
    for (let z = cz - 3; z <= cz + 3; z++) for (let x = cx - 3; x <= cx + 3; x++) if (inC(x, z)) { const h = top[z * W + x]; for (let y = 1; y <= h; y++) { const i = idx(x, y, z); g.mat[i] = M.AIR; if (y <= lavaTop) { g.fluid[i] = FMAX; g.fkind[i] = F.LAVA; crater.push(i); } } top[z * W + x] = 0; g.mat[idx(x, 0, z)] = M.DARK; }
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const d = cone(x, z); if (d < 1.3) for (let y = 1; y <= top[z * W + x]; y++) { const i = idx(x, y, z); if (g.mat[i] === M.STONE && (n4(x * 0.4 + y, z * 0.4) > 0.55)) g.mat[i] = d < 0.6 ? M.OBSIDIAN : M.DARK; if (g.mat[i] === M.STONE && y < GROUND && n2(x * 0.3 - y, z * 0.3) > 0.78) g.mat[i] = M.GOLD; } }
  }
  // grass on every open cell sitting on soil at the surface
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const h = top[z * W + x]; if (h > 0 && h + 1 < H && !g.fluid[idx(x, h + 1, z)] && (g.mat[idx(x, h, z)] === M.SOIL || (h >= GROUND && n3(x * 0.3 + 9, z * 0.3) > 0.3))) g.flags[idx(x, h + 1, z)] |= (kind === 'volcano' && cone(x, z) < 0.85 ? FL.ASH : FL.GRASS); }
  // the road: along the valley north of the river
  const road = [];
  for (let x = 0; x < W; x++) {
    const rz = (kind === 'lake' ? lakeZ(x) : riverZ(x)) - 4;
    for (const z of [rz, rz + 1]) if (z > 0 && z < D && top[z * W + x] === GROUND - 1) { const i = idx(x, GROUND, z); g.flags[i] |= FL.ROAD; g.flags[i] &= ~FL.GRASS; road.push(i); }
  }
  // the wagon: on the valley floor at the mountain's foot, mid map
  let wagon = -1;
  for (let z = Math.round(14 * sz); z < Math.round(30 * sz) && wagon < 0; z++) { const x = Math.round(W / 2); const flat = k => top[k * W + x] === GROUND - 1 && !river[k * W + x]; if (flat(z) && flat(z + 1) && flat(z + 2) && flat(z + 3)) wagon = idx(x, GROUND, z + 2); }
  // trees: woods in the west and east of the valley and on the hill tops, never on the road, river or by the wagon
  const trees = [];
  const wx = xOf(wagon), wz = zOf(wagon);
  const taken = new Set();
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = top[z * W + x], y = h + 1; if (y >= H) continue;
    const i = idx(x, y, z);
    if (!(g.flags[i] & FL.GRASS) || g.flags[i] & FL.ROAD) continue;
    if (Math.hypot(x - wx, z - wz) < 9) continue;
    const edge = x < 6 * sx || x > W - 7 * sx || z > D - 4 || z < 3;
    if (kind === 'volcano' && cone(x, z) < 1.5) continue;
    const woods = n3(x * 0.16, z * 0.16) + (edge ? 0.3 : -0.25);
    if (woods < 0.62 || !r.chance(edge ? 0.5 : 0.25)) continue;
    let near = false; for (const t of taken) { const tx = t % W, tz = Math.floor(t / W); if (Math.abs(tx - x) < 3 && Math.abs(tz - z) < 3) { near = true; break; } }
    if (near) continue;
    taken.add(z * W + x);
    const species = y > GROUND ? r.pick(['spruce', 'fir', 'pine']) : r.pick(['oak', 'birch', 'oak', 'beech', 'spruce']);
    trees.push({ id: trees.length + 1, cell: i, species, h: Math.round(r.range(18, 26)), seed: r.int(1, 99999), age: 1 });
  }
  const roadW = road.filter(i => xOf(i) === 0), roadE = road.filter(i => xOf(i) === W - 1);
  const deep = planDeep(g, seed);   // R4b: the old kings' hall under the north-west (its own random numbers: nothing above moves)
  return Object.assign(g, {
    trees, top,
    kind, spots: { deep, crater, roadWest: roadW[0] ?? road[0], roadEast: roadE[0] ?? road[road.length - 1], river: riverCells, riverIn: kind === 'lake' ? riverCells : riverCells.filter(i => xOf(i) === 0), riverOut: kind === 'lake' ? [] : riverCells.filter(i => xOf(i) === W - 1), magma: [...magma, ...crater], cavern, lake, road, wagon },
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
  if (g.struct[i] === S.VAULT && !g.vaultOpen) return false;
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
