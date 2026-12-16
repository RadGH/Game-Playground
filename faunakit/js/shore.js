// Fauna Kit — WHERE THE WATER IS (follow-up F2, 2026-12-16). Owner: seals stood in cliff-top grass in the biome view.
// Pure (no three.js, no DOM). A place with water (a Biome Kit water scene: sea shore, river, pond) is sampled once onto a
// grid: water depth per cell and, on dry ground, metres to the nearest water. Then the habitat rules say where an animal
// may stand: seals on the beach, at the water's edge or on rocks by the water; ducks and fish in the water; deer, boars,
// bears and every other land animal on dry ground (an elk or a bear may wade at the edge).
//
//   const W = waterGrid({ bounds: [x0, z0, x1, z1], step: 1, depthAt(x, z) → metres of water (≤ 0 = dry), surfaceAt?(x, z) })
//   W.depth(x, z) · W.dist(x, z) (0 in water) · W.at(x, z) → { depth, dist } · W.shoreSpots · W.waterSpots · W.any
//   habitatFits(habitat, { depth, dist })        one habitat id (fauna.json) at a spot
//   standsOn(habitats, { depth, dist })          a walking animal (a model on the gait): its land habitats only
//   keepOff(habitats, W)                         → blocked(x, z) for the Crowd Kit (true = not here)

const WET = new Set(['water', 'under_water']);
export const SHORE_BAND = 5;     // metres from the water a shore animal may lie (a seal's beach)
export const EDGE_BAND = 5;      // metres from the water a water-edge animal stays (frog, heron, otter on land)

/** One habitat at one spot. No water info at all (a dry place): everything but water animals fits. */
export function habitatFits(h, w) {
  const depth = w?.depth ?? 0, dist = w?.dist ?? Infinity;
  if (h === 'sky') return true;
  if (WET.has(h)) return depth >= 0.3;
  if (h === 'water_edge') return depth < 0.4 && (depth > 0 || dist <= EDGE_BAND);
  if (h === 'shore') return depth < 0.25 && (depth > 0 || dist <= SHORE_BAND);
  return depth <= 0.02;                                   // land: dry ground only
}

/** Where a walking animal may stand: its land habitats (a seal on the gait hauls out, it does not swim here). */
export function standsOn(habitats, w) {
  const land = habitats.filter(h => !WET.has(h) && h !== 'sky');
  const list = land.length ? land : habitats;
  return list.some(h => habitatFits(h, w));
}

/** A Crowd Kit `blocked` for one kind of animal. */
export function keepOff(habitats, W) {
  return (x, z) => !standsOn(habitats, W.at(x, z));
}

/** Sample a place's water onto a grid (see the header). */
export function waterGrid({ bounds, step = 1, depthAt, surfaceAt = null, spotEvery = 4 }) {
  const [x0, z0, x1, z1] = bounds, nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1, N = nx * nz;
  const depth = new Float32Array(N), dist = new Float32Array(N);
  let wet = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const d = depthAt(x0 + i * step, z0 + j * step), k = j * nx + i;
    depth[k] = d; if (d > 0.02) { dist[k] = 0; wet++; } else dist[k] = 1e9;
  }
  // distance to the nearest water: two chamfer passes (3-4 weights → ~2 % off a true distance)
  const a = step, b = step * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = dist[k];
    if (i > 0) v = Math.min(v, dist[k - 1] + a);
    if (j > 0) { v = Math.min(v, dist[k - nx] + a); if (i > 0) v = Math.min(v, dist[k - nx - 1] + b); if (i < nx - 1) v = Math.min(v, dist[k - nx + 1] + b); }
    dist[k] = v;
  }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = dist[k];
    if (i < nx - 1) v = Math.min(v, dist[k + 1] + a);
    if (j < nz - 1) { v = Math.min(v, dist[k + nx] + a); if (i < nx - 1) v = Math.min(v, dist[k + nx + 1] + b); if (i > 0) v = Math.min(v, dist[k + nx - 1] + b); }
    dist[k] = v;
  }
  const cell = (x, z) => { const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  const W = {
    bounds, step, any: wet > 0,
    depth: (x, z) => { const k = cell(x, z); return k < 0 ? 0 : depth[k]; },
    dist: (x, z) => { const k = cell(x, z); return k < 0 ? Infinity : dist[k]; },
    at: (x, z) => { const k = cell(x, z); return k < 0 ? { depth: 0, dist: Infinity } : { depth: depth[k], dist: dist[k] }; },
    shoreSpots: [], waterSpots: [],
  };
  // spots for the planner: dry sand within a few metres of the water, and water deep enough to swim in
  const every = Math.max(1, Math.round(spotEvery / step));
  for (let j = 0; j < nz; j += every) for (let i = 0; i < nx; i += every) {
    const k = j * nx + i, x = x0 + i * step, z = z0 + j * step;
    if (depth[k] <= 0.02 && dist[k] >= 0.8 && dist[k] <= 4) W.shoreSpots.push({ x, z, r: 2 });
    else if (depth[k] >= 0.35 && depth[k] <= 2.5) W.waterSpots.push(surfaceAt ? { x, z, r: 3, y: surfaceAt(x, z) } : { x, z, r: 3 });
  }
  return W;
}
