// Eugene Drive — which 512 m squares to build round the player and which to let go. Pure (node tests run it).
//
//   wanted(x, z, radius, index, has) → [{ i, j, key, d }] squares in the index within `radius` metres of (x, z) (the
//                                      nearest point of the square counts), not yet held (`has(key)`), nearest first
//   drops(x, z, radius, held, slack) → keys held whose nearest point is more than radius + slack away
import { CHUNK, chunkKey, chunkOf, sqX0 } from './format.js';

export const squareDist = (i, j, x, z) => Math.hypot(Math.max(sqX0(i), Math.min(sqX0(i) + CHUNK, x)) - x, Math.max(sqX0(j), Math.min(sqX0(j) + CHUNK, z)) - z);

export function wanted(x, z, radius, index, has = () => false) {
  const [ci, cj] = chunkOf(x, z), span = Math.ceil(radius / CHUNK) + 1, out = [];
  for (let j = cj - span; j <= cj + span; j++) for (let i = ci - span; i <= ci + span; i++) {
    const key = chunkKey(i, j);
    if (!index[key] || has(key)) continue;
    const d = squareDist(i, j, x, z);
    if (d <= radius) out.push({ i, j, key, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
export function drops(x, z, radius, held, slack = 450) {
  const out = [];
  for (const key of held) { const [i, j] = key.split('_').map(Number); if (squareDist(i, j, x, z) > radius + slack) out.push(key); }
  return out;
}
