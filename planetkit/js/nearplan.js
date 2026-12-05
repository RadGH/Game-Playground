// Planet Kit — planning one near-ground chunk with the Biome Kit (pure: runs in the patch workers and in node tests).
// A chunk is a level-12 patch of the cube-sphere (~230 m square); it gets its own flat frame (js/frame.js) at its
// middle, a 2 m height grid (so planting reads the ground in a lookup instead of the full generator thousands of
// times), and Biome Kit `planRegion` with the planet's own biome map, kept off rivers, roads, towns and the sea.
//
//   planChunk(gen, key, { spacing }) → { key, dir, h0, half, cell, n, heights: Float32Array, plan }
//   chunkKeyAt(dir) → the key of the chunk under a direction;  chunkCentre(key) → its unit direction
//   gridGround(chunk) → (x, z) → local y, from the chunk's grid (what the page uses to build the same chunk)
import { cubeToFace, faceDir, nodeRect, nodeSize, nodeKey, parseKey, sphereToCube } from './sphere.js';
import { makeFrame } from './frame.js';
import { planRegion } from '../../biomekit/js/plan.js';

export const CHUNK_LEVEL = 12;
const GRID = 2;                       // metres between height samples

export function chunkKeyAt(dir) {
  // the exact face coordinate (the inverse of the spherified cube), so the key's patch really holds the direction
  const fu = cubeToFace(sphereToCube(dir));
  const n = 2 ** CHUNK_LEVEL;
  const i = Math.min(n - 1, Math.max(0, Math.floor((fu.u + 1) / 2 * n))), j = Math.min(n - 1, Math.max(0, Math.floor((fu.v + 1) / 2 * n)));
  return nodeKey(fu.f, CHUNK_LEVEL, i, j);
}
export function chunkCentre(key) {
  const { f, level, i, j } = parseKey(key); const { u0, v0, s } = nodeRect(level, i, j);
  return faceDir(f, u0 + s / 2, v0 + s / 2);
}
const hashKey = k => { let h = 2166136261; for (let c = 0; c < k.length; c++) h = Math.imul(h ^ k.charCodeAt(c), 16777619); return h >>> 0; };

/** Bilinear ground from a chunk's grid (local frame of the chunk). */
export function gridGround(ch) {
  const { heights, n, cell, half } = ch;
  return (x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x + half) / cell)), fz = Math.min(n - 1.001, Math.max(0, (z + half) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = heights[j * n + i], b = heights[j * n + i + 1], c = heights[(j + 1) * n + i], d = heights[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
}

export function planChunk(gen, key, { spacing = 0.9, density = 1 } = {}) {
  const dir = chunkCentre(key);
  const F = makeFrame(gen, dir, { spacing });
  const half = nodeSize(gen.R, CHUNK_LEVEL) / 2 + 8;               // a little past the edges (the patch is not quite square)
  const n = Math.ceil(half * 2 / GRID) + 1;
  const heights = new Float32Array(n * n), blocked = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * GRID, z = -half + j * GRID;
    heights[j * n + i] = F.groundAt(x, z);
    blocked[j * n + i] = F.avoid(x, z, 1) ? 1 : 0;
  }
  const ch = { key, dir, h0: F.O, half, cell: GRID, n, heights, blocked };
  const groundAt = gridGround(ch);
  const avoid = (x, z) => { const i = Math.round((x + half) / GRID), j = Math.round((z + half) / GRID); return i < 0 || j < 0 || i >= n || j >= n || blocked[j * n + i] === 1; };
  // the biome map: the planet's, read on a 6 m grid (Biome Kit dithers borders itself)
  const bcache = new Map();
  const biomeAt = (x, z) => { const k = Math.round(x / 6) * 4096 + Math.round(z / 6); let b = bcache.get(k); if (b === undefined) { b = F.biomeAt(Math.round(x / 6) * 6, Math.round(z / 6) * 6); bcache.set(k, b); } return b; };
  // the chunk's own patch: only what stands inside it (neighbours plant their own) — its edges in the frame
  const plan = planRegion({ biomeAt, bounds: [-half + 8, -half + 8, half - 8, half - 8], seed: hashKey(key), groundAt, avoid, density });
  // keep JSON-safe numbers only
  ch.plan = { trees: plan.trees, shrubs: plan.shrubs, deadwood: plan.deadwood, piles: plan.piles, rocks: plan.rocks, props: plan.props, colliders: plan.colliders, bounds: plan.bounds, biomes: plan.biomes, counts: plan.counts };
  return ch;
}
