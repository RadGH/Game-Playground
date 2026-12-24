// The region map: relief, sea, rivers, lakes, forests and land kinds, cut into land tiles ("parcels").
// Pure and seeded — same { seed, kind } gives the same map, byte for byte (worker, server, tests).
//
//   const W = generateRegion({ seed, kind: 'valley' })
//   W.N (tiles a side, 256), W.H (Float32 corner heights in metres, (N+1)²), W.water (Uint8 per tile: 0 land, 1 sea,
//   2 lake, 3 river), W.wl (Float32 water surface per tile, metres), W.land (Uint8: LAND.*), W.trees (Uint8 0–3),
//   W.parcels ([{ id, px, pz, trait, price× }]), W.edgeLinks ([{ x, z, kind }]), W.rivers ([{ tiles, mouth }])
//
// Rivers use World Build's drainage tools (routeRiver / carveRiverPath / priorityFlood / findLakes), run on the corner
// grid: the river runs downhill all the way to the sea and opens its valley as it goes.
import { makeRng, fbm, ridged, valueNoise, hash01 } from './rng.js';
import { routeRiver, carveRiverPath, priorityFlood, findLakes } from '../../../../worldbuild/js/water.js';

export const N = 256;            // tiles a side
export const TILE = 16;          // metres a tile
export const PARCEL = 32;        // tiles a land-tile side
export const PN = N / PARCEL;    // land tiles a side (8)
export const LAND = { GRASS: 0, FOREST: 1, FARM: 2, ROCK: 3, SAND: 4, ORE: 5 };
/** The ground's colour by land kind (the page paints it; the Land view's key shows the same colours). */
export const LAND_RGB = { 0: [118, 158, 84], 1: [74, 112, 60], 2: [176, 168, 98], 3: [138, 132, 122], 4: [214, 200, 152], 5: [150, 112, 88] };
/** × the price of a land tile, by what the tile is (its trait); every other trait is × 1. */
export const TRAIT_PRICE = { mountain: 0.6, port: 1.3, beach: 1.3, water: 0.5 };
/**
 * R9 — the Land view's key: what each colour on the map is, the kind of land tile it makes when there is enough of it
 * (the trait rules below), and what that does to the price. `rgb` null = water.
 */
export const LAND_KEY = [
  { land: 0, name: 'Grass', note: 'open country, easy to build on', trait: 'plain' },
  { land: 1, name: 'Forest', note: 'trees to clear before you build', trait: 'forest' },
  { land: 2, name: 'Farmland', note: 'a small town here is a farm town', trait: 'farm' },
  { land: 5, name: 'Ore', note: 'ore in the hills', trait: 'ore' },
  { land: 3, name: 'Rock', note: 'mountains: steep, little room', trait: 'mountain' },
  { land: 4, name: 'Sand', note: 'a beach: a resort town', trait: 'beach' },
  { land: -1, name: 'River or sea', note: 'a harbour: a port town', trait: 'port' },
].map(r => ({ ...r, rgb: r.land < 0 ? [58, 124, 176] : LAND_RGB[r.land], priceX: TRAIT_PRICE[r.trait] ?? 1 }));
export const WATER = { NONE: 0, SEA: 1, LAKE: 2, RIVER: 3 };
export const MAP_KINDS = [
  { id: 'valley', name: 'River Valley', blurb: 'A broad river runs from the mountains to the sea.' },
  { id: 'coast', name: 'Coast & Islands', blurb: 'A long coastline, bays and islands to bridge.' },
  { id: 'lakes', name: 'Lake District', blurb: 'Rolling country full of lakes, a river between them.' },
  { id: 'pass', name: 'Mountain Pass', blurb: 'High ranges, a pass and a valley — tunnels pay off here.' },
];

const ci = (x, z) => z * (N + 1) + x;               // corner index

/** Ground height (m) of the corner grid before water is carved: the map kind's shape plus noise. */
function baseHeights(seed, kind) {
  const H = new Float32Array((N + 1) * (N + 1));
  const r = makeRng(seed * 7 + 3);
  const tilt = r.range(0.7, 1.3);
  // sea edges per kind: a coastline at a noisy distance from these edges
  const seaEdges = kind === 'coast' ? ['s', 'e'] : kind === 'lakes' ? [] : kind === 'pass' ? ['s'] : ['s'];
  const mtnEdge = kind === 'valley' ? 'n' : kind === 'pass' ? 'n' : kind === 'lakes' ? 'n' : 'w';
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) {
    const u = x / N, v = z / N;
    let h = 8 + fbm(x / 70, z / 70, seed, 5) * 46 - 16;                 // rolling base, ~ -8..38 m
    h += (valueNoise(x / 22, z / 22, seed + 91) - 0.5) * 6;            // small bumps
    // mountains toward one edge (distance from that edge, 0..1)
    const dm = mtnEdge === 'n' ? v : mtnEdge === 'w' ? u : 1 - v;
    const mtnMask = Math.max(0, 1 - dm / (kind === 'pass' ? 0.62 : 0.42));
    h += ridged(x / 80, z / 80, seed + 17, 5) * 320 * mtnMask * mtnMask;
    if (kind === 'pass') h += ridged(x / 60, z / 60, seed + 23, 4) * 120 * Math.max(0, 1 - Math.abs(v - 0.45) / 0.2);
    // a mid-map ridge in the valley (the reason for the first tunnel)
    if (kind === 'valley') { const rz = 0.55 + (valueNoise(x / 60, 3, seed + 5) - 0.5) * 0.2; h += Math.max(0, 1 - Math.abs(v - rz) / 0.07) * 55 * valueNoise(x / 25, 1, seed + 8); }
    // land falls toward the sea edges
    for (const e of seaEdges) {
      const de = e === 's' ? 1 - v : e === 'e' ? 1 - u : e === 'n' ? v : u;
      const coast = 0.15 + (fbm(x / 60, z / 60, seed + 33, 5) - 0.5) * 0.34;
      h -= Math.max(0, 0.42 - de) * 70 * tilt;
      if (de < coast) h = Math.min(h, -2 - (coast - de) * 160);
    }
    if (kind === 'coast') {   // islands off the coast
      const isl = fbm(x / 26, z / 26, seed + 61, 4);
      const de = Math.min(1 - v, 1 - u);
      if (de < 0.2 && isl > 0.62) h = Math.max(h, (isl - 0.62) * 140 + 2);
    }
    if (kind === 'lakes') {   // basins for lakes
      const b = fbm(x / 40, z / 40, seed + 77, 3);
      if (b < 0.42) h -= (0.42 - b) * 120;
    }
    H[ci(x, z)] = h;
  }
  return H;
}

/** A corner path + its bed heights → a smooth line of points { x, z, b } every ~0.5 tiles (Chaikin corner cutting). */
function smoothLine(path, bed) {
  let pts = path.map((c, q) => { const x = c % (N + 1); return { x, z: (c - x) / (N + 1), b: bed[q] }; });
  for (let it = 0; it < 4; it++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25, b: a.b * 0.75 + b.b * 0.25 });
      out.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75, b: a.b * 0.25 + b.b * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  // resample to ~0.5 tiles
  const res = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (acc >= 0.5) { res.push(pts[i]); acc = 0; } }
  if (res[res.length - 1] !== pts[pts.length - 1]) res.push(pts[pts.length - 1]);
  for (let i = 1; i < res.length; i++) res[i].b = Math.min(res[i].b, res[i - 1].b);   // still only ever falls
  return res;
}

/** Distance (tiles) from every tile centre to the nearest point of a line, up to maxD (else Infinity); Q = that point. */
function nearLine(line, maxD) {
  const D = new Float32Array(N * N).fill(Infinity), Q = new Int32Array(N * N).fill(-1);
  const R = Math.ceil(maxD);
  line.forEach((p, q) => {
    const px = Math.round(p.x), pz = Math.round(p.z);
    for (let z = Math.max(0, pz - R - 1); z < Math.min(N, pz + R + 1); z++) for (let x = Math.max(0, px - R - 1); x < Math.min(N, px + R + 1); x++) {
      const d = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z);
      const i = z * N + x;
      if (d < D[i] && d <= maxD) { D[i] = d; Q[i] = q; }
    }
  });
  return { D, Q };
}

export function generateRegion({ seed = 1, kind = 'valley' } = {}) {
  seed = seed >>> 0;
  const H = baseHeights(seed, kind);
  const M = { nx: N + 1, nz: N + 1, H, cell: TILE };
  const water = new Uint8Array(N * N), wl = new Float32Array(N * N);
  // the sea = low corners joined to the map edge (an inland hollow below sea level is a lake, not the sea)
  const seaC = new Uint8Array((N + 1) * (N + 1));
  { const q = [];
    for (let k = 0; k <= N; k++) for (const j of [ci(k, 0), ci(k, N), ci(0, k), ci(N, k)]) if (H[j] < -0.5 && !seaC[j]) { seaC[j] = 1; q.push(j); }
    while (q.length) { const j = q.pop(), x = j % (N + 1), z = (j - x) / (N + 1);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx > N || zz > N) continue; const jj = ci(xx, zz); if (!seaC[jj] && H[jj] < -0.5) { seaC[jj] = 1; q.push(jj); } } } }
  const isSeaC = j => seaC[j] === 1;

  // ---- rivers: from high ground far from the sea, down to the sea (or off the map edge in a sealess map)
  const rivers = [];
  const riverCorner = new Uint8Array((N + 1) * (N + 1));
  const want = kind === 'coast' ? 1 : kind === 'lakes' ? 1 : 2;
  const r = makeRng(seed * 13 + 1);
  const anySea = H.some(h => h < -0.5);
  const isEdge = j => { const x = j % (N + 1), z = (j - x) / (N + 1); return x === 0 || z === 0 || x === N || z === N; };
  for (let k = 0; k < want; k++) {
    // a source: a high corner (60–85 % of the land's range) away from the edges, not near an earlier river's source
    let best = -1, bs = -Infinity;
    for (let t = 0; t < 400; t++) {
      const x = 20 + r.int(N - 40), z = 12 + r.int(N - 24), j = ci(x, z);
      if (riverCorner[j]) continue;
      const h = H[j];
      if (h < 40 || h > 170) continue;
      const far = rivers.reduce((m, rv) => Math.min(m, Math.hypot(x - rv.src[0], z - rv.src[1])), 999);
      const mid = k === 0 ? 70 - Math.abs(x - N / 2) * 1.1 : 0;   // the main river runs through the middle of the map
      const score = h * 0.4 + Math.min(far, 120) + mid + r() * 20;
      if (score > bs) { bs = score; best = j; }
    }
    if (best < 0) break;
    const target = k === 0 ? (anySea ? isSeaC : isEdge) : (j => riverCorner[j] === 1 || (anySea ? isSeaC(j) : isEdge(j)));
    // route over a wobbled copy of the ground so the river meanders through its valley instead of running ruler-straight
    const Hr = new Float32Array(H.length);
    for (let j = 0; j < H.length; j++) { const x = j % (N + 1), z = (j - x) / (N + 1); Hr[j] = H[j] + (fbm(x / 14, z / 14, seed + 700 + k, 3) - 0.5) * 34; }
    const path = routeRiver({ nx: N + 1, nz: N + 1, H: Hr, cell: TILE }, best, target, { climb: 22, high: 0.003 });
    if (!path || path.length < 40) continue;
    const bed = carveRiverPath(M, path, { endLevel: k === 0 ? -1 : -Infinity, valley: 200, minDrop: 0.02 });
    const sx = best % (N + 1);
    rivers.push({ path, bed, src: [sx, (best - sx) / (N + 1)], line: smoothLine(path, bed) });
    for (const j of path) riverCorner[j] = 1;
  }

  // widen each river into a channel along its smoothed line: wider toward the mouth (the main river is boat-sized)
  for (let k = 0; k < rivers.length; k++) {
    const rv = rivers[k], line = rv.line, n = line.length;
    const maxHalf = k === 0 ? 3.3 : 1.7, minHalf = k === 0 ? 1.3 : 0.9;
    const { D, Q } = nearLine(line, maxHalf + 1);
    const tiles = [];
    for (let i = 0; i < N * N; i++) {
      if (D[i] === Infinity) continue;
      const q = Q[i], half = minHalf + (maxHalf - minHalf) * Math.pow(q / (n - 1), 0.7);
      if (D[i] > half) continue;
      const surface = line[q].b + 1.4;
      if (water[i] === WATER.SEA) continue;
      water[i] = WATER.RIVER; wl[i] = Math.max(0, surface); tiles.push(i);
    }
    rv.tiles = tiles;
  }

  // carve channel corners down; keep banks above the water
  const cornerLow = new Float32Array((N + 1) * (N + 1)).fill(Infinity);
  for (let i = 0; i < N * N; i++) if (water[i] === WATER.RIVER) {
    const x = i % N, z = (i - x) / N, bedH = wl[i] - 3.2;
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const j = ci(x + dx, z + dz); cornerLow[j] = Math.min(cornerLow[j], bedH); }
  }
  // banks: the land just outside a channel stands above the river's surface (no water floating over a flat bank)
  for (let i = 0; i < N * N; i++) if (water[i] === WATER.RIVER) {
    const x = i % N, z = (i - x) / N, lift = wl[i] + 0.4;
    for (let dz = -1; dz <= 2; dz++) for (let dx = -1; dx <= 2; dx++) {
      const cx = x + dx, cz = z + dz;
      if (cx < 0 || cz < 0 || cx > N || cz > N) continue;
      const j = ci(cx, cz);
      if (cornerLow[j] === Infinity && H[j] < lift && !seaC[j]) H[j] = lift;
    }
  }
  for (let j = 0; j < cornerLow.length; j++) if (cornerLow[j] < Infinity) H[j] = Math.min(H[j], cornerLow[j]);

  // ---- sea tiles
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x;
    const c = (H[ci(x, z)] + H[ci(x + 1, z)] + H[ci(x, z + 1)] + H[ci(x + 1, z + 1)]) / 4;
    if (c < -0.4 && water[i] !== WATER.RIVER) { water[i] = WATER.SEA; wl[i] = 0; }
    else if (water[i] === WATER.RIVER && c < -0.4 && wl[i] <= 0.2) { water[i] = WATER.SEA; wl[i] = 0; }
  }

  // ---- lakes: hollows the flood fills deeper than 1.5 m over enough tiles
  const outlets = [];
  for (let j = 0; j < H.length; j++) if (isSeaC(j) || isEdge(j)) outlets.push([j, Math.max(H[j], -0.5)]);
  const F = priorityFlood(M, outlets);
  const lakes = findLakes(M, F, { minDepth: 1.6, minCells: kind === 'lakes' ? 25 : 40, maxLakes: kind === 'lakes' ? 9 : 4 });
  const lakeList = [];
  for (const L of lakes) {
    const level = L.level;
    let n = 0;
    for (const j of L.cells) {
      const x = j % (N + 1), z = (j - x) / (N + 1);
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const tx = x + dx, tz = z + dz;
        if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
        const i = tz * N + tx;
        if (water[i]) continue;
        const c = (H[ci(tx, tz)] + H[ci(tx + 1, tz)] + H[ci(tx, tz + 1)] + H[ci(tx + 1, tz + 1)]) / 4;
        if (c < level - 0.6) { water[i] = WATER.LAKE; wl[i] = level; n++; }
      }
    }
    if (n) lakeList.push({ level, tiles: n });
  }

  // ---- land kinds and trees
  const land = new Uint8Array(N * N), trees = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x;
    if (water[i]) continue;
    const hs = [H[ci(x, z)], H[ci(x + 1, z)], H[ci(x, z + 1)], H[ci(x + 1, z + 1)]];
    const c = (hs[0] + hs[1] + hs[2] + hs[3]) / 4, slope = Math.max(...hs) - Math.min(...hs);
    const nearSea = c < 4 && hasWaterNear(water, x, z, 3, WATER.SEA);
    const forest = fbm(x / 30, z / 30, seed + 301, 4);
    const fert = fbm(x / 40, z / 40, seed + 411, 3);
    const ore = fbm(x / 18, z / 18, seed + 521, 3);
    if (nearSea) land[i] = LAND.SAND;
    else if (c > 150 || slope > 14) land[i] = LAND.ROCK;
    else if (ore > 0.7 && c > 30) land[i] = LAND.ORE;
    else if (forest > 0.6 && c > 6) { land[i] = LAND.FOREST; trees[i] = 1 + Math.min(2, Math.floor((forest - 0.6) * 16)); }
    else if (fert > 0.55 && slope < 4 && c < 60) land[i] = LAND.FARM;
    else land[i] = LAND.GRASS;
    // scattered single trees on grass
    if (land[i] === LAND.GRASS && hash01(x, z, seed, 9) < 0.06) trees[i] = 1;
  }

  // ---- land tiles (parcels): trait = what the ground there is best at
  const parcels = [];
  for (let pz = 0; pz < PN; pz++) for (let px = 0; px < PN; px++) {
    const cnt = [0, 0, 0, 0, 0, 0]; let wet = 0, sea = 0, river = 0, hsum = 0, n = 0;
    for (let z = pz * PARCEL; z < (pz + 1) * PARCEL; z++) for (let x = px * PARCEL; x < (px + 1) * PARCEL; x++) {
      const i = z * N + x;
      if (water[i]) { wet++; if (water[i] === WATER.SEA) sea++; if (water[i] === WATER.RIVER) river++; continue; }
      cnt[land[i]]++; hsum += H[ci(x, z)]; n++;
    }
    const area = PARCEL * PARCEL;
    const meanH = n ? hsum / n : 0;
    let trait = 'plain';
    if (n < area * 0.15) trait = 'water';
    else if (cnt[LAND.ORE] > area * 0.08) trait = 'ore';
    else if (cnt[LAND.SAND] > area * 0.06) trait = 'beach';
    else if (cnt[LAND.ROCK] > area * 0.25 || meanH > 110) trait = 'mountain';
    else if (river > area * 0.03 || sea > area * 0.05) trait = 'port';
    else if (cnt[LAND.FOREST] > area * 0.3) trait = 'forest';
    else if (cnt[LAND.FARM] > area * 0.2) trait = 'farm';
    else if (meanH > 60) trait = 'hills';
    const priceX = TRAIT_PRICE[trait] ?? 1;
    parcels.push({ id: pz * PN + px, px, pz, trait, priceX, land: n });
  }

  // ---- outside links: a highway and a railway leave the map on dry edge tiles
  const edgeLinks = [];
  const tryEdge = (kindL, pref) => {
    for (const side of pref) {
      for (let t = 0; t < N; t += 1) {
        const k = (N >> 1) + (t % 2 ? 1 : -1) * Math.ceil(t / 2);
        const [x, z] = side === 'n' ? [k, 0] : side === 's' ? [k, N - 1] : side === 'w' ? [0, k] : [N - 1, k];
        if (x < 2 || z < 2 && side !== 'n' || x > N - 3 && side !== 'e' || z > N - 3 && side !== 's') continue;
        const i = z * N + x;
        if (water[i] || land[i] === LAND.ROCK) continue;
        if (edgeLinks.some(e => Math.hypot(e.x - x, e.z - z) < 30)) continue;
        edgeLinks.push({ x, z, side, kind: kindL }); return;
      }
    }
  };
  tryEdge('highway', kind === 'coast' ? ['w', 'n'] : ['w', 'e']);
  tryEdge('rail', kind === 'coast' ? ['n', 'w'] : ['e', 'w', 'n']);

  return { v: 1, seed, kind, N, TILE, PARCEL, PN, H, water, wl, land, trees, parcels, edgeLinks,
    rivers: rivers.map(rv => ({ tiles: rv.tiles.length, src: rv.src })), lakes: lakeList };
}

function hasWaterNear(water, x, z, r, kind) {
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const xx = x + dx, zz = z + dz;
    if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
    if (water[zz * N + xx] === kind) return true;
  }
  return false;
}

/** Corner heights of a tile: [nw, ne, sw, se] in metres. */
export function tileCorners(W, x, z) { return [W.H[ci(x, z)], W.H[ci(x + 1, z)], W.H[ci(x, z + 1)], W.H[ci(x + 1, z + 1)]]; }
/** Ground height (m) anywhere (x, z in tiles; bilinear over the corner grid). */
export function groundAt(W, x, z) {
  x = Math.max(0, Math.min(N - 1e-6, x)); z = Math.max(0, Math.min(N - 1e-6, z));
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const a = W.H[ci(xi, zi)], b = W.H[ci(xi + 1, zi)], c = W.H[ci(xi, zi + 1)], d = W.H[ci(xi + 1, zi + 1)];
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
export function tileHeight(W, x, z) { const c = tileCorners(W, x, z); return (c[0] + c[1] + c[2] + c[3]) / 4; }
export function tileSlope(W, x, z) { const c = tileCorners(W, x, z); return Math.max(...c) - Math.min(...c); }
export const parcelOf = (x, z) => Math.floor(z / PARCEL) * PN + Math.floor(x / PARCEL);
export { ci as cornerIndex };
