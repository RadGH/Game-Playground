// Planet Kit — a good place to start: land a little above the sea, with the coast and some mountains in reach, not
// near the poles (or within maxLat of the equator: a launch site in the moon's orbit plane). Same seed → same spot. Returns { dir, heading } (heading: facing the sea, 0 = north).
import { makeRng } from './noise.js';

export function findSpot(gen, seed, { maxLat = 0.62 } = {}) {
  const rnd = makeRng(seed >>> 0);
  const R = gen.R;
  const at = (d, dir, dist) => {                                 // a point `dist` metres away along a local direction
    const k = dist / R, x = d[0] + dir[0] * k, y = d[1] + dir[1] * k, z = d[2] + dir[2] * k;
    const l = Math.hypot(x, y, z); return [x / l, y / l, z / l];
  };
  let best = null;
  for (let tries = 0; tries < 3000; tries++) {
    let x, y, z, l;
    do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < 0.1);
    const d = [x / l, y / l, z / l];
    if (Math.abs(d[1]) > maxLat) continue;                       // keep away from the ice caps (a launch site: near the equator)
    const h = gen.heightAt(d, 40);
    if (h < 60 || h > 700) continue;
    // local frame
    let nx = -d[1] * d[0], ny = 1 - d[1] * d[1], nz = -d[1] * d[2]; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const north = [nx, ny, nz], east = [north[1] * d[2] - north[2] * d[1], north[2] * d[0] - north[0] * d[2], north[0] * d[1] - north[1] * d[0]];
    let seaDir = null, seaDist = Infinity, peak = 0;
    for (let a = 0; a < 12; a++) {
      const ang = a / 12 * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
      const dir = [north[0] * c + east[0] * s, north[1] * c + east[1] * s, north[2] * c + east[2] * s];
      for (const dist of [6000, 14000, 26000]) {
        const hh = gen.heightAt(at(d, dir, dist), 200);
        if (hh < 0 && dist < seaDist) { seaDist = dist; seaDir = ang; }
      }
      peak = Math.max(peak, gen.heightAt(at(d, dir, 45000), 400));
    }
    if (seaDir === null) continue;
    const score = (peak > 1500 ? 2 : peak / 1500) + (seaDist <= 14000 ? 1 : 0.4);
    if (!best || score > best.score) best = { dir: d, heading: seaDir, score };
    if (score >= 2.9) break;
  }
  return best || { dir: [0, 0, 1], heading: 0 };
}
