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

/**
 * The launch site (M3): beside a riverside town near the equator (the moon's orbit plane), so the first thing you see
 * from the pad is a town, trees and a river — and the "land near a town" sweep has its town. Returns
 * { dir (the pad), heading (facing the town), town }. Same planet pass → same site.
 */
export function launchSite(gen, pass, { maxLat = 0.1 } = {}) {
  const R = gen.R;
  const towns = pass.towns.filter(t => Math.abs(t.dir[1]) < maxLat && t.preset !== 'farmstead');
  // a green home: a wooded, not fantasy, biome round the town (the first thing the owner sees from the pad)
  const GREEN = ['temperate_deciduous', 'temperate_mixed', 'tropical_rainforest', 'riparian', 'meadow', 'hills', 'mediterranean', 'autumn_deciduous', 'temperate_rainforest', 'tropical_dry'];
  const green = t => { const b = gen.biomeAt(t.dir[0], t.dir[1], t.dir[2]); const k = GREEN.indexOf(b); return k < 0 ? 3 : k * 0.15; };
  // (M7, the planned world: roads go round rivers where they can, so a home with a bridge on one of its roads within
  // ~15 km is preferred — the walk from the pad crosses it)
  const bridged = t => { for (const r of pass.roads) { if (r.a !== t.id && r.b !== t.id) continue; for (let k = 0; k < r.pts.length / 3; k += 2) { const d = [r.pts[k * 3], r.pts[k * 3 + 1], r.pts[k * 3 + 2]]; if (Math.acos(Math.min(1, d[0] * t.dir[0] + d[1] * t.dir[1] + d[2] * t.dir[2])) * R > 15000) continue; const rv = pass.riverNear(d); if (rv && rv.d < rv.width / 2 + 5) return true; } } return false; };
  const score = t => (t.river ? 0 : 2) + (t.preset === 'market-town' ? 0 : 0.5) + Math.abs(t.dir[1]) * 4 + green(t) + (gen.plan && !bridged(t) ? 1.6 : 0);
  towns.sort((a, b) => score(a) - score(b));
  for (const town of towns) {
    const up = town.dir;
    let nx = -up[1] * up[0], ny = 1 - up[1] * up[1], nz = -up[1] * up[2]; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const north = [nx, ny, nz], east = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]];
    for (const dist of [town.radius + 260, town.radius + 420, town.radius + 650]) for (let a = 0; a < 16; a++) {
      const ang = a / 16 * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
      const k = dist / R;
      const p = [up[0] + (north[0] * c + east[0] * s) * k, up[1] + (north[1] * c + east[1] * s) * k, up[2] + (north[2] * c + east[2] * s) * k];
      const l = Math.hypot(...p); const d = p.map(v => v / l);
      const h = gen.heightAt(d, 4);
      if (h < 3) continue;
      const rv = pass.riverNear(d); if (rv && rv.d < rv.width / 2 + 80) continue;
      const rd = pass.roadNear(d); if (rd && rd.d < 20) continue;
      const lk = pass.lakeNear?.(d); if (lk && lk.d < 60) continue;
      // fairly level: four points 12 m round it within 2.5 m of each other
      let lo = Infinity, hi = -Infinity;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = [d[0] + (north[0] * dx + east[0] * dz) * 12 / R, d[1] + (north[1] * dx + east[1] * dz) * 12 / R, d[2] + (north[2] * dx + east[2] * dz) * 12 / R]; const ql = Math.hypot(...q); const hh = gen.heightAt(q.map(v => v / ql), 4); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
      if (hi - lo > 2.5) continue;
      return { dir: d, heading: (ang + Math.PI) % (Math.PI * 2), town };
    }
  }
  return null;
}
