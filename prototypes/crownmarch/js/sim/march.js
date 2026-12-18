// Crownmarch — the March, built from data/march.json: heights at every 4 m grid corner, what each cell is, the walk
// grid, the trees (one per trunk cell), the lairs, the places. Pure and seeded: the sim worker builds it to walk on,
// the page builds the very same thing to draw (lessons rule 22: what is drawn and what is walked come from one source),
// node tests check it, and the room server (R4) will run it too.
//
//   const M = buildMarch(spec)
//   M.grid            createGrid(…) with kind + block filled in (js/sim/grid.js)
//   M.heights         Float32Array (nx + 1) × (nz + 1): ground height at each corner
//   M.heightAt(x, z)  the drawn ground (bilinear on the corners, the same numbers the ground mesh is made from)
//   M.walkY(x, z)     where feet stand: the ground, or a bridge deck
//   M.water           { river: { pts, width, level }, brook, lake, gorge } — surfaces for the Water Kit
//   M.trees           [{ id, x, z, h, rot, seed, cell, wood }]
//   M.lairs           [{ id, x, z, hard }]
//   M.places          { crossing, keep, towns, waystones, bridges, fords, burnt }
//   M.biomeAt(x, z)   the Biome Kit biome the ground is painted as
import { createGrid, KIND, BLOCK } from './grid.js';
import { makeRng, hash2, layered, noise2, clamp, smooth, lerp } from './noise.js';
import { findPath } from './path.js';

/**
 * The House Kit's pure castle describer and its data, loaded once (node reads the files; a page or worker fetches them).
 * buildMarch(spec, kits) uses it to place the Black Keep's castle on the crag and block exactly the cells its walls,
 * towers and keep stand on (the page draws the same description: drawn = walked).
 */
let KITS = null;
export async function loadMarchKits() {
  if (KITS) return KITS;
  const [castle, layout] = await Promise.all([import('../../../../housekit/js/castle.js'), import('../../../../housekit/js/layout.js')]);
  const url = new URL('../../../../housekit/data/styles.json', import.meta.url);
  const isNode = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined';
  const styles = isNode ? JSON.parse((await import('node:fs')).readFileSync(url, 'utf8')) : await (await fetch(url)).json();
  KITS = { describeCastle: castle.describeCastle, CASTLE: castle.CASTLE, describeLayout: layout.describeLayout, styles };
  return KITS;
}
/**
 * R3: the Black Keep's curtain wall on the 4 m grid (pure; the sim blocks these cells and the page draws them with the
 * House Kit's describeGridFort — walked = drawn). A ring of cells `curtainR` m round the crag's middle (8-connected, so
 * nobody slips between two cells that meet at a corner), an 8 m gateway (two open gate cells) where the causeway comes up
 * and a postern toward the ford, a tower either side of each and one every `towerEvery` cells.
 * → { walls: [[i, j]], towers: [[i, j]], gates: [{ i, j, axis }], cells: [c] (blocking), open: [c] (the gateways),
 *     ring: [c] (in order), mouths: [{ dir, at: [x, z] outside, inside: [x, z] }] }
 */
export function keepCurtain(grid, K, kind = null, { curtainR = K.plateau - 18, towerEvery = 6 } = {}) {
  const ring = [], seen = new Set();
  const N = 48;
  const corner = k => { const a = k / N * Math.PI * 2; return grid.ij(grid.cellAt(K.at[0] + Math.cos(a) * curtainR, K.at[1] + Math.sin(a) * curtainR)); };
  for (let k = 0; k < N; k++) {
    let [i, j] = corner(k); const [bi, bj] = corner(k + 1);
    // an 8-direction cell line from corner to corner
    for (let guard = 0; guard < 400; guard++) {
      const c = grid.idx(i, j);
      if (c >= 0 && !seen.has(c)) { seen.add(c); ring.push(c); }
      if (i === bi && j === bj) break;
      i += Math.sign(bi - i); j += Math.sign(bj - j);
    }
  }
  const angOf = c => { const [x, z] = grid.centre(c); return Math.atan2(z - K.at[1], x - K.at[0]); };
  const nearestTo = dir => { let best = 0, bd = Infinity; ring.forEach((c, k) => { let d = Math.abs(angOf(c) - dir) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; if (d < bd) { bd = d; best = k; } }); return best; };
  const gateAt = new Set(), towerAt = new Set(), gates = [], mouths = [];
  for (const dir of [K.causeway.dir, K.ford.dir]) {
    const k0 = nearestTo(dir), L = ring.length;
    const pair = [k0, (k0 + 1) % L];
    const axis = Math.abs(Math.cos(dir)) > Math.abs(Math.sin(dir)) ? 'x' : 'z';
    for (const k of pair) { gateAt.add(k); const [i, j] = grid.ij(ring[k]); gates.push({ i, j, axis }); }
    towerAt.add((k0 + L - 1) % L); towerAt.add((k0 + 2) % L);
    const [gx, gz] = grid.centre(ring[k0]);
    mouths.push({ dir, at: [gx + Math.cos(dir) * 10, gz + Math.sin(dir) * 10], inside: [gx - Math.cos(dir) * 10, gz - Math.sin(dir) * 10] });
  }
  for (let k = 0; k < ring.length; k += towerEvery) if (!gateAt.has(k) && !gateAt.has((k + 1) % ring.length) && !gateAt.has((k + ring.length - 1) % ring.length)) towerAt.add(k);
  const walls = [], towers = [], cells = [], open = [];
  ring.forEach((c, k) => {
    const ij = grid.ij(c);
    if (gateAt.has(k)) { open.push(c); return; }
    cells.push(c);
    (towerAt.has(k) ? towers : walls).push(ij);
  });
  return { walls, towers, gates, cells, open, ring, mouths, r: curtainR };
}

/** The castle description both the sim and the page use (same spec → same walls). */
export function keepCastleSpec(spec) {
  const K = spec.keep, d = K.plateau - 10;
  return { seed: K.castle.seed, style: K.castle.style, wall: false, keep: { at: K.at, toward: [K.at[0] + Math.cos(K.causeway.dir) * d * 3, K.at[1] + Math.sin(K.causeway.dir) * d * 3] } };
}
/** A trader town's market square (House Kit planMarket: paving, a well, stalls, shop houses on three sides), its open
 *  front toward the middle of the map. The page draws hk.market(townMarketSpec(t)); the sim blocks the same boxes. */
export function townMarketSpec(t) {
  const yaw = Math.atan2(-t.at[0], -t.at[1]);           // local -z (the front) toward the map's middle
  return { at: t.at, size: [44, 36], yaw, centre: t.id === 'westford' ? 'well' : 'fountain', shops: ['back', 'left', 'right'], seed: t.id === 'westford' ? 11 : 23 };
}
/** Is (x, z) inside a House Kit box { at, w, d, yaw, r? }? */
export function inBox(b, x, z, pad = 0) {
  const dx = x - b.at[0], dz = z - b.at[1];
  if (b.r) return dx * dx + dz * dz < (b.r + pad) * (b.r + pad);
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= b.w / 2 + pad && Math.abs(lz) <= b.d / 2 + pad;
}

/** Distance from p to segment ab, and the share t along it. */
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t;
  return [Math.hypot(px - qx, pz - qz), t];
}
/** Nearest point on a polyline: { d, seg, t, along (m from the start), total }. */
function nearestOn(pts, x, z) {
  let best = { d: Infinity, seg: 0, t: 0, along: 0 }, acc = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const [a, b] = [pts[k], pts[k + 1]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [d, t] = segDist(x, z, a[0], a[1], b[0], b[1]);
    if (d < best.d) best = { d, seg: k, t, along: acc + t * L };
    acc += L;
  }
  best.total = acc;
  return best;
}
export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const valAt = (arr, seg, t) => (Array.isArray(arr) ? lerp(arr[seg], arr[Math.min(arr.length - 1, seg + 1)], t) : arr);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/** The Biome Kit biomes the March is painted with (an index per cell in M.biome). */
export const BIOMES = ['meadow', 'hills', 'temperate_deciduous', 'temperate_mixed', 'riparian', 'fen', 'mountain_rock', 'ash_plain', 'gloom_hills'];

export function buildMarch(spec, kits = KITS) {
  const size = spec.size, cell = spec.cell, half = size / 2;
  const nx = Math.round(size / cell), nz = nx, minX = -half, minZ = -half;
  const seed = spec.seed | 0;
  const CX = nx + 1;
  const heights = new Float32Array(CX * (nz + 1));
  const K = spec.keep, R = spec.river, B = spec.brook, Lk = spec.lake;

  // ---------------------------------------------------------------- the land before water
  const baseAt = (x, z) => {
    let y = spec.base.height + spec.base.tiltNorth * clamp(-z / half, -1, 1) + layered(x, z, spec.base.noise, seed);
    for (const h of spec.hills) { const d = Math.hypot(x - h.at[0], z - h.at[1]); if (d < h.r) y += h.h * (0.5 + 0.5 * Math.cos(Math.PI * d / h.r)); }
    return y;
  };
  const ridgeBoxes = spec.ridges.map(r => {
    const xs = r.pts.map(p => p[0]), zs = r.pts.map(p => p[1]), m = r.crest + r.slope + 2;
    return { r, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
  });
  /** Ridge lift at (x, z) and whether the spot is ridge rock (blocked). */
  const ridgeAt = (x, z) => {
    let lift = 0, rock = false;
    for (const b of ridgeBoxes) {
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      const r = b.r, n = nearestOn(r.pts, x, z);
      const fromEnd = Math.min(n.along, n.total - n.along);
      const taper = smooth(fromEnd / 34);
      const wob = noise2(x / 23, z / 23, seed + 7) * 3;
      const d = n.d + wob, c = r.crest, s = r.slope;
      let p = d < c ? 1 : d < c + s ? smooth(1 - (d - c) / s) : 0;
      // a rugged crest
      p *= 1 + 0.12 * noise2(x / 17, z / 17, seed + 9);
      const l = r.h * p * taper;
      if (l > lift) lift = l;
      if (d < c + s * 0.8 && taper > 0.2) rock = true;
    }
    return [lift, rock];
  };

  // the keep's absolute levels: the crag top, the gorge floor and its water, all from the ground at the keep's centre
  const kBase = baseAt(K.at[0], K.at[1]);
  const kTop = kBase + K.height, kFloor = kBase + K.gorge.floor, kWater = kBase + K.gorge.water;
  const kFordY = kWater - K.ford.depth;
  const halfW = (w, r) => Math.atan2(w / 2, Math.max(1, r));
  /** The keep's crag and gorge: → { y, kind } or null outside its reach. */
  const keepAt = (x, z, g) => {
    const dx = x - K.at[0], dz = z - K.at[1], r = Math.hypot(dx, dz);
    const rimR = K.gorge.outer + 34;
    if (r > rimR) return null;
    const a = Math.atan2(dz, dx);
    const inCause = Math.abs(angDiff(a, K.causeway.dir)) < halfW(K.causeway.width, r) && r > K.plateau - 6;
    const inFord = Math.abs(angDiff(a, K.ford.dir)) < halfW(K.ford.width, r) && r > K.plateau - 44;
    const rim = Math.max(g, kWater + 1.6);
    let y, kind = KIND.OPEN;
    if (inCause) {
      // the one dry way in: an even ramp from the crag top down to the land past the gorge
      const t = clamp((r - K.plateau) / (rimR - K.plateau), 0, 1);
      y = lerp(kTop, rim, t);
    } else if (inFord) {
      // the ford: a long ramp down off the crag into the gorge, a shallow crossing, and up the far side
      if (r < K.gorge.inner) y = lerp(kTop, kFordY, smooth(clamp((r - (K.plateau - 44)) / (K.gorge.inner - (K.plateau - 44)), 0, 1)));
      else if (r < K.gorge.outer) { y = kFordY; kind = KIND.SHALLOW; }
      else y = lerp(kFordY, rim, smooth(clamp((r - K.gorge.outer) / (rimR - K.gorge.outer), 0, 1)));
    } else if (r < K.plateau) y = kTop;
    else if (r < K.gorge.inner) { y = lerp(kTop, kFloor, smooth((r - K.plateau) / (K.gorge.inner - K.plateau))); kind = KIND.CLIFF; }
    else if (r < K.gorge.outer) { y = kFloor; kind = KIND.WATER; }
    else { const t = (r - K.gorge.outer) / (rimR - K.gorge.outer); y = lerp(kFloor, rim, smooth(clamp(t * 1.6, 0, 1))); if (t < 0.25) kind = KIND.CLIFF; }
    // soft blend into the land at the very edge
    const edge = smooth(clamp((rimR - r) / 10, 0, 1));
    return { y: lerp(g, y, edge), kind, r, inCause, inFord };
  };

  // the brook's water line: the land along it, never rising downstream
  const brookLevel = [];
  // (filled once landAt exists, below)
  // the river and lake levels are set in the data; the brook ends at the river's level
  const flatSpots = [spec.crossing, ...spec.towns].map(f => ({ ...f, y: null }));

  /** The ground before flattening and water: base + hills + ridges + the keep. */
  const landAt = (x, z) => {
    const g = baseAt(x, z);
    const [lift] = ridgeAt(x, z);
    let y = g + lift;
    const k = keepAt(x, z, y);
    if (k) y = k.y;
    return y;
  };
  for (const f of flatSpots) f.y = landAt(f.at[0], f.at[1]);
  { let prev = Infinity; for (const p of B.pts) { let y = landAt(p[0], p[1]); for (const f of flatSpots) if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < f.r) y = f.y; y = Math.min(prev - 0.15, y - 0.7); brookLevel.push(y); prev = y; }
    // it meets the river at the river's own level
    const e = B.pts[B.pts.length - 1], rn = nearestOn(R.pts, e[0], e[1]), Lr = valAt(R.level, rn.seg, rn.t);
    const n = brookLevel.length; for (let k = 0; k < n; k++) brookLevel[k] = Math.max(Lr + (n - 1 - k) * 0.25, Math.min(brookLevel[k], brookLevel[k]));
    brookLevel[n - 1] = Lr; }
  const lakeE = (x, z) => {
    const c = Math.cos(Lk.rot), s = Math.sin(Lk.rot), dx = x - Lk.at[0], dz = z - Lk.at[1];
    const u = (dx * c + dz * s) / Lk.rx, v = (-dx * s + dz * c) / Lk.rz;
    const wob = 1 + 0.07 * noise2(x / 40, z / 40, seed + 31);
    return Math.hypot(u, v) / wob;
  };
  const fordAt = (x, z) => R.fords.find(f => Math.hypot(x - f.at[0], z - f.at[1]) < f.width / 2 + 10);

  /** The finished ground height at (x, z). */
  function groundAt(x, z) {
    let y = landAt(x, z);
    for (const f of flatSpots) { const d = Math.hypot(x - f.at[0], z - f.at[1]); if (d < f.r * 1.6) y = lerp(y, f.y, f.flat * smooth(1 - (d - f.r) / (f.r * 0.6))); }
    // the river: bed, banks, and the land pulled down to it
    const rn = nearestOn(R.pts, x, z);
    {
      const W = valAt(R.width, rn.seg, rn.t) / 2, L = valAt(R.level, rn.seg, rn.t), bank = R.bank;
      const ford = fordAt(x, z);
      // the land never sinks below the river it drains to: a floor that rises gently away from the banks
      const floor = L + 1.4 + Math.max(0, rn.d - W - bank) * 0.012;
      let ry;
      if (rn.d < W) ry = ford ? L - ford.depth : L - R.depth * (1 - (rn.d / W) ** 2) - 0.1;
      else if (rn.d < W + bank) ry = L + 0.2 + 1.2 * smooth((rn.d - W) / bank);
      else ry = lerp(L + 1.4, Math.max(y, floor), smooth((rn.d - W - bank) / 70));
      // the far land keeps its own height; near the river it comes down to the banks (and never up out of them); the
      // floor fades out 150–220 m from the water so it never lifts a far valley or the Keep's gorge
      const lift = 1 - smooth((rn.d - 150) / 70);
      if (rn.d < W + bank) y = ry; else y = Math.min(y + Math.max(0, floor - y) * lift, ry);
      // the end of a ford ramps gently into the water
      if (ford && rn.d >= W && rn.d < W + bank) y = lerp(L - ford.depth, y, smooth((rn.d - W) / bank));
    }
    // the lake
    const e = lakeE(x, z);
    const inRiver = rn.d < valAt(R.width, rn.seg, rn.t) / 2 + R.bank;
    if (!inRiver) {
      const rIn = 1, edge = (e - rIn) * Math.min(Lk.rx, Lk.rz);
      const floor = Lk.level + 1.4 + Math.max(0, edge - Lk.bank) * 0.012;
      let ly;
      if (e < rIn) ly = Lk.level - Lk.depth * (1 - e * e) - 0.1;
      else if (edge < Lk.bank) ly = Lk.level + 0.2 + 1.2 * smooth(edge / Lk.bank);
      else ly = lerp(Lk.level + 1.4, Math.max(y, floor), smooth((edge - Lk.bank) / 70));
      const lift = 1 - smooth((edge - 100) / 60);
      y = edge < Lk.bank ? ly : Math.min(y + Math.max(0, floor - y) * lift, ly);
    }
    // the brook: a shallow bed you can wade
    const bn = nearestOn(B.pts, x, z);
    if (bn.d < B.width / 2 + B.bank + 200) {
      const W = B.width / 2, L = valAt(brookLevel, bn.seg, bn.t);
      if (bn.d < W) y = Math.min(y, L - B.depth * (1 - (bn.d / W) ** 2));
      else if (bn.d < W + B.bank) y = Math.min(y, lerp(L + 0.1, L + 0.6, smooth((bn.d - W) / B.bank)));
      // the valley sides: never steeper than 1 in 6, so the brook is a dip you walk across, not a trench
      else y = Math.min(y, L + 0.6 + (bn.d - W - B.bank) / 6);
    }
    return y;
  }

  // ---------------------------------------------------------------- corners
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) heights[j * CX + i] = groundAt(minX + i * cell, minZ + j * cell);
  const hAt = (i, j) => heights[clamp(j, 0, nz) * CX + clamp(i, 0, nx)];
  const heightAt = (x, z) => {
    const fx = clamp((x - minX) / cell, 0, nx - 1e-6), fz = clamp((z - minZ) / cell, 0, nz - 1e-6);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = heights[j * CX + i], b = heights[j * CX + i + 1], c = heights[(j + 1) * CX + i], d = heights[(j + 1) * CX + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };

  // ---------------------------------------------------------------- cells
  const N = nx * nz, kind = new Uint8Array(N), block = new Uint8Array(N), biome = new Uint8Array(N);
  const grid = createGrid({ nx, nz, cell, minX, minZ, kind, block });
  const maxStep = spec.walk.maxStep;
  // bridges: a deck across the river at the banks' height (flat kinds: the walked line is the drawn deck)
  // the Black Keep's castle on the crag (House Kit, pure): its boxes block cells, its bailey is the Keep's ground
  const castle = kits ? kits.describeCastle(keepCastleSpec(spec), kits.CASTLE, kits.styles, { groundAt: heightAt }) : null;
  const castleBoxes = castle ? castle.boxes.filter(b => b.kind !== 'gate leaf') : [];
  // the trader towns' market squares: their shop houses, stalls and well block (lamps are thin posts: walk round them)
  const townBoxes = kits ? spec.towns.flatMap(t => { const ms = townMarketSpec(t); return kits.describeLayout({ seed: ms.seed, markets: [ms] }, kits.styles, { groundAt: heightAt }).boxes.filter(b => b.kind !== 'lantern'); }) : [];
  const inTown = (x, z) => { for (const b of townBoxes) if (inBox(b, x, z, 0.3)) return true; return false; };
  const bailey = castle?.keep?.bailey || null;
  const inCastle = (x, z) => {
    if (!castle) return Math.abs(x - K.at[0]) < K.castle.size[0] / 2 && Math.abs(z - K.at[1]) < K.castle.size[1] / 2;
    for (const b of castleBoxes) if (inBox(b, x, z) || inBox(b, x + 1, z) || inBox(b, x - 1, z) || inBox(b, x, z + 1) || inBox(b, x, z - 1)) return true;
    return false;
  };
  // bridges run north–south on the grid (the river runs roughly east–west at each one), their deck exactly covering whole
  // cells: what is walked is what is drawn, and no lane on a bridge is narrower than its deck (lessons rules 22, 24)
  const bridges = R.bridges.map(b => {
    const cells = Math.max(2, Math.round(b.width / cell));
    const x0 = minX + Math.round((b.at[0] - minX) / cell - cells / 2) * cell, x1 = x0 + cells * cell;
    const cx = (x0 + x1) / 2;
    // the river's banks along this line: where the water starts and ends going north to south
    let zN = b.at[1], zS = b.at[1];
    const wet = z => { const n = nearestOn(R.pts, cx, z); return n.d < valAt(R.width, n.seg, n.t) / 2 + R.bank; };
    while (wet(zN - 1) && zN > b.at[1] - 80) zN -= 1;
    while (wet(zS + 1) && zS < b.at[1] + 80) zS += 1;
    const z0 = minZ + Math.floor((zN - 4 - minZ) / cell) * cell, z1 = minZ + Math.ceil((zS + 4 - minZ) / cell) * cell;
    const n = nearestOn(R.pts, cx, (z0 + z1) / 2), L = valAt(R.level, n.seg, n.t);
    // the deck runs from the north bank's ground to the south bank's (a straight, slightly sloped deck; walked = drawn)
    const ya = heightAt(cx, z0), yb = heightAt(cx, z1), y = (ya + yb) / 2;
    return { ...b, at: [cx, (z0 + z1) / 2], width: x1 - x0, x0, x1, z0, z1, y, ya, yb, len: z1 - z0, across: [0, 1], along: [1, 0], ends: [[cx, z0], [cx, z1]], level: L };
  });
  const onBridge = (x, z) => { for (const b of bridges) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b; return null; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i, x = minX + (i + 0.5) * cell, z = minZ + (j + 0.5) * cell;
    const a = hAt(i, j), b = hAt(i + 1, j), d = hAt(i, j + 1), e = hAt(i + 1, j + 1);
    const step = Math.max(a, b, d, e) - Math.min(a, b, d, e);
    let k = KIND.OPEN;
    if (pointInPoly(x, z, spec.burnt.poly)) k = KIND.BURNT;
    const [, rock] = ridgeAt(x, z);
    if (rock) k = KIND.RIDGE;
    const kk = keepAt(x, z, 0);
    if (kk && kk.kind !== KIND.OPEN) k = kk.kind;
    // water
    const rn = nearestOn(R.pts, x, z), W = valAt(R.width, rn.seg, rn.t) / 2;
    if (rn.d < W - 0.4) k = fordAt(x, z) ? KIND.SHALLOW : KIND.WATER;
    if (lakeE(x, z) < 0.985) k = KIND.WATER;
    const bn = nearestOn(B.pts, x, z);
    if (bn.d < B.width / 2 && k === KIND.OPEN) k = KIND.SHALLOW;
    if (k === KIND.OPEN && step > maxStep) k = KIND.CLIFF;
    if (k === KIND.OPEN || k === KIND.BURNT) {
      if (Math.hypot(x - spec.crossing.at[0], z - spec.crossing.at[1]) < spec.crossing.r) k = KIND.CROSSING;
      for (const t of spec.towns) if (Math.hypot(x - t.at[0], z - t.at[1]) < t.r) k = KIND.TOWN;
    }
    if (onBridge(x, z)) k = KIND.BRIDGE;
    // the castle on the crag: its walls, towers and keep block; the bailey inside is the Keep's ground (R3 garrisons it)
    let wallHere = false;
    if (Math.hypot(x - K.at[0], z - K.at[1]) < K.plateau) {
      if (bailey && pointInPoly(x, z, bailey)) k = KIND.KEEP;
      if (inCastle(x, z)) { k = KIND.KEEP; wallHere = true; }
    }
    if (k === KIND.TOWN && inTown(x, z)) wallHere = true;
    kind[c] = k;
    if (k === KIND.RIDGE || k === KIND.WATER || k === KIND.CLIFF) block[c] = BLOCK.TERRAIN;
    if (wallHere) block[c] = BLOCK.BUILD;
    else if (step > maxStep && k !== KIND.BRIDGE) block[c] = BLOCK.TERRAIN;
  }
  // the castle gate's passage stays open (its jambs block, the way between them does not)
  const castleGates = [];
  if (castle) for (const gt of castle.gates) {
    const o = gt.opening;
    if (o) for (let dz = -o.d; dz <= o.d; dz += 1) for (let dx = -o.w; dx <= o.w; dx += 1) {
      const x = o.at[0] + dx, z = o.at[1] + dz;
      if (!inBox(o, x, z)) continue;
      const c = grid.cellAt(x, z); if (c >= 0 && (block[c] & BLOCK.BUILD)) block[c] &= ~BLOCK.BUILD;
    }
    castleGates.push({ at: gt.at, facing: gt.facing, cell: grid.cellAt(gt.at[0], gt.at[1]) });
  }
  // R3: the Keep's own walled layout — a curtain on the 4 m grid round the crag top (the same wall pieces a player lays,
  // in the castle's stone), an 8 m gateway where the causeway comes up and a postern toward the ford (both stand open:
  // the reference's castle is a maze of open ways, no gates that shut), towers along it; the lone castle's walled bailey
  // and keep inside. Walled cells block; the page draws exactly these cells (describeGridFort).
  const curtain = keepCurtain(grid, K, kind);
  for (const c of curtain.cells) { kind[c] = KIND.KEEP; block[c] = BLOCK.BUILD; }
  for (const c of curtain.open) { kind[c] = KIND.KEEP; block[c] &= ~BLOCK.BUILD; }
  // the map's rim is out of bounds
  for (let i = 0; i < nx; i++) { block[i] |= BLOCK.TERRAIN; block[(nz - 1) * nx + i] |= BLOCK.TERRAIN; }
  for (let j = 0; j < nz; j++) { block[j * nx] |= BLOCK.TERRAIN; block[j * nx + nx - 1] |= BLOCK.TERRAIN; }

  // ---------------------------------------------------------------- woods → wood cells and trees (a trunk per cell)
  const rng = makeRng(seed ^ 0x5bd1e995);
  const trees = [];
  const taken = new Uint8Array(N);       // a tree here or next door
  const sizes = spec.treeSizes;
  const keepOut = (x, z) => {
    if (Math.hypot(x - spec.crossing.at[0], z - spec.crossing.at[1]) < spec.crossing.r + 18) return true;
    for (const t of spec.towns) if (Math.hypot(x - t.at[0], z - t.at[1]) < t.r + 14) return true;
    for (const w of spec.waystones) if (Math.hypot(x - w.at[0], z - w.at[1]) < 16) return true;
    for (const b of bridges) for (const e of b.ends) if (Math.hypot(x - e[0], z - e[1]) < 14) return true;
    for (const f of R.fords) if (Math.hypot(x - f.at[0], z - f.at[1]) < f.width / 2 + 16) return true;
    if (Math.hypot(x - K.at[0], z - K.at[1]) < K.gorge.outer + 36) return true;
    return false;
  };
  /** Can a tree stand in cell c? Open ground (or wood / burnt), level enough, nothing blocking, no neighbour tree. */
  const treeOk = (c, x, z, spacingCells = 1) => {
    if (c < 0 || block[c]) return false;
    const k = kind[c]; if (k !== KIND.OPEN && k !== KIND.WOOD && k !== KIND.BURNT) return false;
    if (keepOut(x, z)) return false;
    const [ci, cj] = grid.ij(c);
    for (let dj = -spacingCells; dj <= spacingCells; dj++) for (let di = -spacingCells; di <= spacingCells; di++) {
      const q = grid.idx(ci + di, cj + dj); if (q < 0 || taken[q]) return false;
      // a crown needs room from water and rock (no trunk on a bank edge)
      if (kind[q] === KIND.WATER || kind[q] === KIND.RIDGE || kind[q] === KIND.CLIFF || kind[q] === KIND.BRIDGE) return false;
    }
    return true;
  };
  const plant = (c, species, wood, big = false) => {
    const [x, z] = grid.centre(c);
    const sz = sizes[species] || [18, 24];
    const h = rng.range(sz[0], sz[1]);
    const t = { id: trees.length, species, x: x + rng.range(-0.5, 0.5), z: z + rng.range(-0.5, 0.5), h: Math.round(h * 10) / 10, rot: rng.range(0, Math.PI * 2), seed: rng.int(1, 9999), cell: c, wood };
    trees.push(t);
    const span = big ? 1 : 0;
    const [ci, cj] = grid.ij(c);
    for (let dj = -span; dj <= span; dj++) for (let di = -span; di <= span; di++) { const q = grid.idx(ci + di, cj + dj); if (q >= 0) { block[q] |= BLOCK.TREE; } }
    taken[c] = 1;
  };
  for (const w of spec.woods) {
    const step = w.spacing;
    for (let z = w.at[1] - w.r; z <= w.at[1] + w.r; z += step) for (let x = w.at[0] - w.r; x <= w.at[0] + w.r; x += step) {
      const jx = x + rng.range(-step * 0.35, step * 0.35), jz = z + rng.range(-step * 0.35, step * 0.35);
      const d = Math.hypot(jx - w.at[0], jz - w.at[1]) / w.r;
      const edge = d + 0.28 * noise2(jx / 60, jz / 60, seed + 51);
      if (edge > 1) continue;
      const c = grid.cellAt(jx, jz);
      // mark the wood's floor
      if (c >= 0 && (kind[c] === KIND.OPEN)) kind[c] = KIND.WOOD;
      if (rng() > w.fill + 0.25 * (1 - d)) continue;
      if (!treeOk(c, jx, jz)) continue;
      let sp = rng.weighted(w.species);
      plant(c, sp, w.id, sp === 'ancient_oak');
    }
    // the wood's floor between the trees
    const r2 = w.r * w.r;
    const ci0 = grid.cellAt(w.at[0], w.at[1]);
    if (ci0 < 0) continue;
    const [i0, j0] = grid.ij(ci0), rc = Math.ceil(w.r / cell);
    for (let dj = -rc; dj <= rc; dj++) for (let di = -rc; di <= rc; di++) {
      const c = grid.idx(i0 + di, j0 + dj); if (c < 0 || kind[c] !== KIND.OPEN) continue;
      const [x, z] = grid.centre(c), dx = x - w.at[0], dz = z - w.at[1];
      if (dx * dx + dz * dz < r2 && Math.hypot(dx, dz) / w.r + 0.28 * noise2(x / 60, z / 60, seed + 51) < 0.92) kind[c] = KIND.WOOD;
    }
  }
  // clumps of big trees in the open (lessons rule 74: big trees, in clumps)
  const CL = spec.clumps;
  for (let n = 0, tries = 0; n < CL.count && tries < CL.count * 40; tries++) {
    const x = rng.range(-half + 30, half - 30), z = rng.range(-half + 30, half - 30);
    const c = grid.cellAt(x, z);
    if (!treeOk(c, x, z, 2) || kind[c] === KIND.BURNT) continue;
    if (Math.hypot(x - spec.crossing.at[0], z - spec.crossing.at[1]) < 90) continue;
    const rn = nearestOn(R.pts, x, z), nearRiver = rn.d < 60;
    const count = rng.int(CL.trees[0], CL.trees[1]);
    let made = 0;
    for (let k = 0; k < count * 4 && made < count; k++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(0, CL.radius);
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, tc = grid.cellAt(tx, tz);
      if (!treeOk(tc, tx, tz)) continue;
      const sp = rng.weighted(nearRiver ? CL.river : CL.species);
      plant(tc, sp, 'clump', sp === 'ancient_oak'); made++;
    }
    if (made) n++;
  }
  // a line of willows and poplars along the river banks
  {
    let acc = 0;
    for (let k = 0; k < R.pts.length - 1; k++) {
      const a = R.pts[k], b = R.pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s < L; s += 34) {
        acc++;
        if (rng() < 0.45) continue;
        const t = s / L, x0 = lerp(a[0], b[0], t), z0 = lerp(a[1], b[1], t);
        const nx_ = -(b[1] - a[1]) / L, nz_ = (b[0] - a[0]) / L, side = rng() < 0.5 ? -1 : 1;
        const off = valAt(R.width, k, t) / 2 + R.bank + rng.range(4, 12);
        const x = x0 + nx_ * off * side, z = z0 + nz_ * off * side, c = grid.cellAt(x, z);
        if (!treeOk(c, x, z)) continue;
        plant(c, rng() < 0.55 ? 'willow' : 'poplar', 'river');
      }
    }
  }

  // ---------------------------------------------------------------- lairs (hidden creep spawn points, R3)
  const LS = spec.lairs, lairs = [];
  const start = spec.crossing.at;
  // what can be reached on foot from the Crossing (a lair or a place nobody can walk to is a mistake)
  const reach = new Uint8Array(N);
  {
    const q = new Int32Array(N); let qh = 0, qt = 0;
    const s0 = grid.cellAt(start[0], start[1]); if (s0 >= 0 && !block[s0]) { reach[s0] = 1; q[qt++] = s0; }
    while (qh < qt) {
      const c = q[qh++], i = c % nx, j = (c - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = grid.idx(i + di, j + dj); if (k >= 0 && !reach[k] && !block[k]) { reach[k] = 1; q[qt++] = k; } }
    }
  }
  const keepLand = (x, z) => pointInPoly(x, z, spec.burnt.poly) || Math.hypot(x - K.at[0], z - K.at[1]) < K.gorge.outer + 40;
  for (let tries = 0; lairs.length < LS.count && tries < 60000; tries++) {
    const x = rng.range(-half + 24, half - 24), z = rng.range(-half + 24, half - 24);
    const c = grid.cellAt(x, z);
    if (c < 0 || block[c] || !reach[c] || kind[c] === KIND.SHALLOW || kind[c] === KIND.BRIDGE || kind[c] === KIND.TOWN || kind[c] === KIND.CROSSING) continue;
    if (keepLand(x, z) || Math.hypot(x - start[0], z - start[1]) < LS.clearStart) continue;
    const sp = tries < 30000 ? LS.spacing : LS.spacing * 0.85;
    if (lairs.some(l => Math.hypot(l.x - x, l.z - z) < sp)) continue;
    const [lx, lz] = grid.centre(c);
    lairs.push({ id: 'lair-' + (lairs.length + 1), x: lx, z: lz, cell: c, hard: false });
  }
  // about a quarter harder, farther from the start (picked among the farther half)
  const byFar = [...lairs].sort((a, b) => Math.hypot(b.x - start[0], b.z - start[1]) - Math.hypot(a.x - start[0], a.z - start[1]));
  const pool = byFar.slice(0, Math.ceil(lairs.length / 2));
  for (let n = 0; n < LS.hard && pool.length; n++) pool.splice(Math.floor(rng() * pool.length), 1)[0].hard = true;

  // ---------------------------------------------------------------- water surfaces for drawing
  const water = {
    river: { pts: R.pts, width: R.width, level: R.level },
    brook: { pts: B.pts, width: B.width, level: brookLevel },
    lake: { at: Lk.at, rx: Lk.rx, rz: Lk.rz, rot: Lk.rot, level: Lk.level },
    gorge: { at: K.at, inner: K.gorge.inner, outer: K.gorge.outer, level: kWater, causeway: K.causeway, fordY: kFordY },
  };

  /** Where feet stand: on a bridge the deck (straight from bank to bank), else the ground. */
  const deckY = (b, z) => b.ya + (b.yb - b.ya) * clamp((z - b.z0) / (b.z1 - b.z0), 0, 1);
  const walkY = (x, z) => { const b = onBridge(x, z); return b ? deckY(b, z) : heightAt(x, z); };

  // which Biome Kit biome paints each cell (decided once here; the page's ground reads it per vertex)
  const isConifer = w => /spruce|pine|fir|larch/.test(w.species[0][0]);
  for (let c = 0; c < N; c++) {
    const [x, z] = grid.centre(c), k = kind[c];
    let id;
    // the crag's cliffs and the ridges are painted rock (R2: the Keep's cliff faces read plain as gloomy grass)
    if (k === KIND.CLIFF || k === KIND.RIDGE) id = 'mountain_rock';
    else if (Math.hypot(x - K.at[0], z - K.at[1]) < K.gorge.outer + 30) id = 'gloom_hills';
    else if (k === KIND.BURNT) id = 'ash_plain';
    else if (k === KIND.RIDGE || k === KIND.CLIFF) id = 'mountain_rock';
    else {
      const rn = nearestOn(R.pts, x, z);
      if (rn.d < valAt(R.width, rn.seg, rn.t) / 2 + R.bank + 10 || k === KIND.SHALLOW) id = 'riparian';
      else if (lakeE(x, z) < 1.25) id = 'fen';
      else if (k === KIND.WOOD) { const w = spec.woods.find(w => Math.hypot(x - w.at[0], z - w.at[1]) < w.r); id = w && isConifer(w) ? 'temperate_mixed' : 'temperate_deciduous'; }
      else id = heightAt(x, z) > 22 ? 'hills' : 'meadow';
    }
    biome[c] = BIOMES.indexOf(id);
  }
  /** Which Biome Kit biome paints the ground at (x, z). */
  const biomeAt = (x, z) => { const c = grid.cellAt(clamp(x, minX + 0.01, minX + size - 0.01), clamp(z, minZ + 0.01, minZ + size - 0.01)); return BIOMES[biome[c]]; };

  const places = {
    crossing: { ...spec.crossing, y: heightAt(...spec.crossing.at) },
    keep: { name: K.name, at: K.at, top: kTop, plateau: K.plateau, castle: K.castle, causeway: K.causeway, ford: K.ford, gorge: K.gorge, gates: castleGates, bailey, described: !!castle,
      curtain, door: castle?.keep?.door ? { at: castle.keep.door.at, facing: castle.keep.door.facing } : null, keepAt: castle?.keep?.at || K.at },
    towns: spec.towns.map(t => ({ ...t, y: heightAt(...t.at) })),
    waystones: spec.waystones.map(w => ({ ...w, y: heightAt(...w.at) })),
    bridges, fords: R.fords, burnt: spec.burnt,
    ridges: spec.ridges.filter(r => r.name).map(r => ({ name: r.name, at: r.pts[Math.floor(r.pts.length / 2)] })),
    woods: spec.woods.map(w => ({ id: w.id, name: w.name, at: w.at, r: w.r })),
    river: { name: R.name }, lake: { name: Lk.name, at: Lk.at }, brook: { name: B.name },
  };

  return { spec, nx, nz, cell, minX, minZ, size, grid, heights, heightAt, walkY, onBridge, water, trees, lairs, places, biomeAt, biome, kindAt: (x, z) => { const c = grid.cellAt(x, z); return c < 0 ? -1 : kind[c]; } };
}

/**
 * The March's tracks (R2): they are roads like any other — the road rule counts them, people walk them 1.5× as fast, nothing is built on them; roadCells() lays them on the grid: each trader
 * town's front to the Crossing, each bridge's north end to the Crossing, and the bridges' south ends to one another
 * along the south bank. Each starts ON its town front / deck end and leaves along it (rule 24), then follows the walk
 * grid (A*) and is pulled straight where a straight line stays on walkable ground. → [[[x, z]…]…]
 */
export function planTracks(M) {
  if (M.tracks) return M.tracks;
  const g = M.grid, cross = M.places.crossing.at, out = [];
  M.tracks = out;
  const route = (from, lead, to) => {
    const a = g.nearestWalkable(g.cellAt(lead[0], lead[1]), 6), b = g.nearestWalkable(g.cellAt(to[0], to[1]), 6);
    if (a < 0 || b < 0) return null;
    const cells = findPath(g, a, [b], { maxNodes: 400000 });
    if (!cells) return null;
    const pts = [from, lead, ...cells.map(c => g.centre(c))];
    // pull it straight: from each point, the farthest point a 3 m-wide track reaches in a straight line
    const keep = [pts[0], pts[1]];
    let k = 1;
    while (k < pts.length - 1) {
      let far = k + 1;
      for (let q = k + 2; q < pts.length && q < k + 40; q++) if (g.sight(pts[k][0], pts[k][1], pts[q][0], pts[q][1], 1.6)) far = q;
      keep.push(pts[far]); k = far;
    }
    return keep;
  };
  for (const t of M.places.towns) {
    const ms = townMarketSpec(t), c = Math.cos(ms.yaw), s = Math.sin(ms.yaw), d = ms.size[1] / 2;
    // the square's open front (local −z) and a step out from it
    const front = [t.at[0] - s * d, t.at[1] - c * d], lead = [t.at[0] - s * (d + 6), t.at[1] - c * (d + 6)];
    const r = route(front, lead, cross); if (r) out.push(r);
  }
  const bridges = [...M.places.bridges].sort((p, q) => p.at[0] - q.at[0]);
  for (const b of bridges) { const [n] = b.ends, r = route(n, [n[0], n[1] - 6], cross); if (r) out.push(r); }
  for (let k = 0; k < bridges.length - 1; k++) { const s0 = bridges[k].ends[1], s1 = bridges[k + 1].ends[1]; const r = route(s0, [s0[0], s0[1] + 6], [s1[0], s1[1] + 6]); if (r) { r.push(s1); out.push(r); } }
  return out;
}

/** The cells a set of tracks covers (sampled every metre along each line): what the sim and the page mark as roads. */
export function trackCells(M, tracks) {
  const g = M.grid, out = new Set();
  for (const t of tracks) for (let k = 0; k < t.length - 1; k++) {
    const [a, b] = [t[k], t[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (let u = 0; u <= L; u += 1) { const c = g.cellAt(a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L); if (c >= 0 && !g.block[c]) out.add(c); }
  }
  return [...out];
}

/**
 * R4: a second March for another world from one already built (the room server builds the March once — ~1.3 s — and
 * gives every room its own copy of the parts a game changes: the grid's blocked cells and gates). Everything else (the
 * heights, trees, lairs, places, the tracks) is shared and never changed by a game.
 */
export function cloneMarch(M) {
  planTracks(M);                                   // worked out once on the untouched grid, shared by every copy
  const g0 = M.grid;
  const grid = createGrid({ nx: g0.nx, nz: g0.nz, cell: g0.cell, minX: g0.minX, minZ: g0.minZ, kind: g0.kind, block: g0.block.slice() });
  for (const [c, open] of g0.gates) grid.gates.set(c, open);
  grid.gatePass.set(g0.gatePass);
  return { ...M, grid };
}
