// Realm Kit — the ground a town really uses (2026-12-29, Far Wilds report 356 "the clearing round a town is a bare
// circle"). With brief.townClearing = 'built' only the houses, streets, yards, fences and props are kept clear, plus a
// small margin; grass, shrubs, rocks and trees grow in between and right up to the edge. The map is made once, when the
// world is made (js/network.js), from the town's plan at its FULL tier — nothing grows where a later house will stand —
// and is part of the world's data, so the page and every worker read the same one.
//   townKeep(town, seed, presets) → { r, n, bits }     n × n cells of 1 m in the town's own frame, 4 cells a hex digit
//   keepDistance(keep) → (lx, lz) → metres to the nearest kept cell (0 on it, FAR past the map)
import { planSettlement } from '../../housekit/js/settlement.js';
import { loadJSON } from './provinces.js';

export const HK_STYLES = await loadJSON(new URL('../../housekit/data/styles.json', import.meta.url));
export const FAR = 12;
/** What stays clear of what is built (m): grass and small things, shrubs and rocks fade in over GRASS; trees keep TREE. */
export const CLEAR = { grass: [0.5, 1.5], tree: 4.5 };
/** A town's plan seed (small, so the House Kit's seed arithmetic stays exact). */
export const townSeed = (realm, t) => ((realm.seed * 7919 + Number(t.id.replace(/\D/g, '')) * 104729) % 99991) + 1;

/** The corner points of a drawn part, from above ([[x, z] …], the part's own turn applied). */
function footprint(p) {
  if (p.s === 'tri') return p.pts.map(v => [v[0], v[2]]);
  let v;
  const box = (x, y, z) => [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
  if (p.s === 'box') v = box(p.w / 2, p.h / 2, p.d / 2);
  else if (p.s === 'quad') v = box(p.w / 2, p.h / 2, 0);
  else if (p.s === 'cyl' || p.s === 'cone') { const r = Math.max(p.rb ?? 0, p.rt ?? 0); v = box(r, (p.h || 0) / 2, r); }
  else if (p.s === 'blob' || p.s === 'sphere') v = box(p.rad, p.rad, p.rad);
  else if (p.s === 'torus') v = box(p.R + p.rad, p.rad, p.R + p.rad);
  else if (p.s === 'prism') v = p.pts.flatMap(([x, z]) => [[x, -p.h / 2, z], [x, p.h / 2, z]]);
  else v = box(0.5, 0.5, 0.5);
  const [sx, sy, sz] = p.sc || [1, 1, 1], [rx, ry, rz] = p.r || [0, 0, 0], q = p.p || [0, 0, 0];
  const cx = Math.cos(rx), kx = Math.sin(rx), cy = Math.cos(ry), ky = Math.sin(ry), cz = Math.cos(rz), kz = Math.sin(rz);
  return v.map(([x, y, z]) => {                              // Euler YXZ, as js/build.js turns a part
    x *= sx; y *= sy; z *= sz;
    const x1 = x * cz - y * kz, y1 = x * kz + y * cz, z2 = y1 * kx + z * cx;
    return [x1 * cy + z2 * ky + q[0], -x1 * ky + z2 * cy + q[2]];
  });
}
function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = L => { const h = []; for (const p of L) { while (h.length > 1 && X(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.reverse())];
}

export function townKeep(t, seed, presets) {
  const P = planSettlement(t.preset, HK_STYLES, presets, { seed: townSeed({ seed }, t), quality: 'medium', groundAt: () => 0, tier: 99, ...(t.look ? { culture: t.look } : {}) });
  const r = Math.ceil(t.R + 4), n = r * 2, grid = new Uint8Array(n * n);
  /** every cell whose middle is inside the convex outline grown by `grow` (and the cell under its middle: small things) */
  const fill = (pts, grow = 0) => {
    const H = hull(pts); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, mx = 0, mz = 0;
    for (const [x, z] of H.length ? H : pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); mx += x; mz += z; }
    const m = H.length || pts.length; mx /= m; mz /= m;
    const put = (i, j) => { if (i >= 0 && j >= 0 && i < n && j < n) grid[j * n + i] = 1; };
    put(Math.floor(mx + r), Math.floor(mz + r));
    if (H.length < 3) return;
    const edges = H.map((a, k) => { const b = H[(k + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    for (let j = Math.floor(z0 - grow + r); j <= z1 + grow + r; j++) for (let i = Math.floor(x0 - grow + r); i <= x1 + grow + r; i++) {
      const x = i + 0.5 - r, z = j + 0.5 - r;
      if (edges.every(([ax, az, ux, uz]) => ux * (z - az) - uz * (x - ax) >= -grow)) put(i, j);
    }
  };
  const rect = (at, w, d, yaw, grow) => { const c = Math.cos(yaw), s = Math.sin(yaw); fill([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [at[0] + a * w / 2 * c + b * d / 2 * s, at[1] - a * w / 2 * s + b * d / 2 * c]), grow); };
  const disc = (at, q) => fill(Array.from({ length: 10 }, (_, k) => [at[0] + Math.cos(k * 0.6283) * q, at[1] + Math.sin(k * 0.6283) * q]));
  const L = P.layout;
  for (const h of L.houses) rect(h.house.at, h.house.w, h.house.d, h.house.facing || 0, 1);          // the walls + the eaves
  for (const b of L.boxes) rect(b.at, b.w, b.d, b.yaw || 0, 0);
  for (const p of L.world) fill(footprint(p));
  for (const s of L.roads?.streets || []) for (let i = 0; i + 1 < s.pts.length; i++) {
    const [a, b] = [s.pts[i], s.pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1];
    rect([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s.width, Math.hypot(dx, dz) + s.width * 0.5, Math.atan2(dx, dz), 0);
  }
  for (const a of P.anchors || []) disc(a.at, 1.2);                                                    // where people stand
  disc([0, 0], 5);                                                                                     // the middle: a hero wakes here
  let bits = '';
  for (let k = 0; k < grid.length; k += 4) bits += (grid[k] | grid[k + 1] << 1 | grid[k + 2] << 2 | grid[k + 3] << 3).toString(16);
  return { r, n, bits };
}

export function keepDistance({ r, n, bits }) {
  // two sweeps over the grid (a cell's middle to the nearest kept cell's edge, near enough a true distance)
  const D = new Float32Array(n * n);
  for (let k = 0; k < D.length; k++) D[k] = parseInt(bits[k >> 2], 16) >> (k & 3) & 1 ? 0 : FAR;
  const DG = Math.SQRT2, at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? FAR : D[j * n + i]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; D[k] = Math.min(D[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + DG, at(i + 1, j - 1) + DG); }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; D[k] = Math.min(D[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + DG, at(i - 1, j + 1) + DG); }
  return (lx, lz) => {
    const x = lx + r - 0.5, z = lz + r - 0.5, i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
    if (i < -1 || j < -1 || i >= n || j >= n) return FAR;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
