// World units for drawing: 1 unit = 1 tile (16 m) on the ground, the City Kit's unit. Heights are metres × YS (with a
// little extra relief so hills read from above).
import { N } from '../sim/worldgen.js';
export const RELIEF = 1.35;
export const YS = RELIEF / 16;
export const CHUNK = 32;
export const CN = N / CHUNK;
/** Ground height in draw units at any (x, z) in tiles. */
export function groundY(W, x, z) {
  x = Math.max(0, Math.min(N - 1e-6, x)); z = Math.max(0, Math.min(N - 1e-6, z));
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, s = N + 1;
  const a = W.H[zi * s + xi], b = W.H[zi * s + xi + 1], c = W.H[(zi + 1) * s + xi], d = W.H[(zi + 1) * s + xi + 1];
  return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * YS;
}
