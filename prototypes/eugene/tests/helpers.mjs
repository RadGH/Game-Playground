// Eugene Drive — node helpers for the tests: the baked data read from disk.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeChunk, heightSampler, landSampler, chunkKey } from '../js/world/format.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = join(ROOT, 'data');
let cached = null;
export function loadWorld() {
  if (cached) return cached;
  const world = JSON.parse(readFileSync(join(DATA, 'world.json'), 'utf8'));
  const hb = readFileSync(join(DATA, world.height.file)), lb = readFileSync(join(DATA, world.land.file));
  const heights = new Int16Array(hb.buffer, hb.byteOffset, hb.byteLength / 2), land = new Uint8Array(lb.buffer, lb.byteOffset, lb.byteLength);
  cached = { world, heights, land, groundAt: heightSampler(world.height, heights), landAt: landSampler(world.land, land) };
  return cached;
}
export function loadChunk(i, j) {
  const { world } = loadWorld();
  if (!world.chunks[chunkKey(i, j)]) return null;
  const f = join(DATA, 'chunks', `c${i}_${j}.json`);
  return existsSync(f) ? decodeChunk(JSON.parse(readFileSync(f, 'utf8')), world) : null;
}
