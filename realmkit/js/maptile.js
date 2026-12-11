// Realm Kit W4 — one square piece of the map, drawn from the world data at the zoom it is shown at.
// Pure (no DOM): returns RGBA bytes, so the workers (the page's maps), the Node tools and the tests share it.
//
//   renderTile(realm, { x0, z0, span, px = 256, rivers = true, mask = false }) → { img: Uint8ClampedArray(px² · 4), wet? }
//      x0, z0, span   the square in metres (x east, z south); a pixel is span / px metres
//      rivers         the rivers drawn as lines at a width that stays readable (never thinner than ~½ pixel, never
//                     wider than the river once it is wider than a few pixels: then the water itself shows)
//      mask           also return wet: Uint8Array(px²), 1 where the pixel is water (the tests compare it to the
//                     world's water level)
//   tileRect(size, level, i, j) → { x0, z0, span }    the pyramid: level 0 = the whole realm in one piece, each level
//                                                     halves the piece; TILE_PX pixels a piece
//   levelFor(size, metresPerPixel) → the level whose pixels are at least as fine as asked
//
// The look is the Realm panel's map (owner 2026-12-10: "the Realm button map looks wonderful… use it as the full screen
// map"): the ground's own colours from surfaceAt (biome layers, rock tints, snow, forest canopy from above), hill shading,
// water by depth. Shading here is lit from three sides (north-west, softer west and north) with a little ridge-and-valley
// shading on top (Leland Brown's "texture shading" idea, docs/realmkit-research.md §6). Painter's rule (owner): no black —
// shadows cool toward blue and never fall under a floor, dark colours stay colours.
import { hexRGB, LAYER_MEAN, LAYERS } from './surface.js';

export const TILE_PX = 256;
const MEAN = LAYERS.map(l => hexRGB(LAYER_MEAN[l]));
const LIGHTS = [[-0.55, 0.62, -0.56, 0.62], [-0.85, 0.52, 0.0, 0.2], [0.0, 0.52, -0.85, 0.18]].map(([x, y, z, w]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, w]; });
// what a flat piece of ground gets from the three lights (so flat ground keeps the panel map's brightness)
const FLAT = LIGHTS.reduce((a, L) => a + L[1] * L[3], 0);
export const RIVER_RGB = [0.33, 0.63, 0.82];

export function tileRect(size, level, i, j) { const span = size / 2 ** level; return { x0: i * span, z0: j * span, span }; }
export function levelFor(size, mpp, maxLevel = 8) { return Math.max(0, Math.min(maxLevel, Math.ceil(Math.log2(size / (TILE_PX * Math.max(1e-3, mpp))) - 1e-6))); }
/** The deepest level worth drawing: pixels of ~1 m (the ground has no finer shape than its 2 m lattice). */
export function maxLevelFor(size) { return Math.max(0, Math.ceil(Math.log2(size / TILE_PX))); }

/** Per realm: each wet river's points, bounding box and spacing (worked out once a worker). */
const riverIndex = new WeakMap();
function riversOf(realm) {
  let R = riverIndex.get(realm);
  if (R) return R;
  R = [];
  for (const rv of realm.water.rivers) {
    if (!rv.wet || rv.pts.length < 2) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, wmax = 0, len = 0;
    for (let k = 0; k < rv.pts.length; k++) {
      const p = rv.pts[k];
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z;
      if (p.w > wmax) wmax = p.w;
      if (k) len += Math.hypot(p.x - rv.pts[k - 1].x, p.z - rv.pts[k - 1].z);
    }
    R.push({ pts: rv.pts, x0, z0, x1, z1, wmax, gap: len / (rv.pts.length - 1) });
  }
  riverIndex.set(realm, R);
  return R;
}

/** The width a river is drawn at, in pixels, and how strongly (lines give way to the drawn water once wide). */
export function riverPx(w, mpp) {
  const trueW = w / mpp, base = Math.min(4.5, 0.5 + w / 40);
  return { px: Math.max(trueW, base), alpha: Math.max(0, Math.min(1, (3.2 - trueW) / 1.6)) };
}

export function renderTile(realm, { x0 = 0, z0 = 0, span = realm.size, px = TILE_PX, rivers = true, mask = false } = {}) {
  const out = new Uint8ClampedArray(px * px * 4);
  const wet = mask ? new Uint8Array(px * px) : null;
  const step = span / px, P = px + 2;
  const mw = Math.max(step * 2, 4);
  // heights one pixel round the piece (so neighbouring pieces shade their shared edge alike)
  const hs = new Float32Array(P * P);
  for (let j = -1; j <= px; j++) for (let i = -1; i <= px; i++) hs[(j + 1) * P + i + 1] = realm.heightAt(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step, mw);
  const so = realm.newSurfaceOut();
  const rgb = new Float32Array(px * px * 3);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step, c = (j + 1) * P + i + 1;
    const h = hs[c], hE = hs[c + 1], hW = hs[c - 1], hS = hs[c + P], hN = hs[c - P];
    const dx = (hE - hW) / (2 * step), dz = (hS - hN) / (2 * step);
    const nl = Math.hypot(dx, 1, dz), nx = -dx / nl, ny = 1 / nl, nz = -dz / nl;
    realm.surfaceAt(x, z, h, 1 - ny, so);
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < 8; k++) {
      const w = so.w[k]; if (!w) continue;
      const m = MEAN[k], t = k < 5 ? so.tint : k < 7 ? so.rock : [1, 1, 1];
      r += w * m[0] * t[0]; g += w * m[1] * t[1]; b += w * m[2] * t[2];
    }
    // forest canopy from above: deeper, greener (a green, never a black)
    const cn = so.canopy * 0.7;
    r = r * (1 - cn) + 0.17 * cn; g = g * (1 - cn) + 0.29 * cn; b = b * (1 - cn) + 0.15 * cn;
    // light from three sides, scaled so flat ground is as bright as on the panel's map
    let lit = 0;
    for (const L of LIGHTS) lit += Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * L[3];
    lit *= 0.59 / FLAT;
    // ridges a touch lighter, valley floors a touch deeper (the curvature over a few pixels)
    const curv = Math.max(-0.07, Math.min(0.07, -(hE + hW + hS + hN - 4 * h) / (step * 6)));
    let shade = 0.47 + 0.78 * lit + curv;
    // painter's rule: the shadow side cools toward slate blue instead of going grey-black
    const cool = Math.max(0, 0.88 - shade) * 1.05;
    r *= shade * (1 - cool * 0.45); g *= shade * (1 - cool * 0.12); b *= shade * (1 + cool * 0.42);
    const isWet = so.water > h + 0.02;
    if (isWet) {
      // depth tints the water; past a metre or two the bed's bumps no longer show through
      const dep = so.water - h, d = Math.min(1, dep / 25);
      const wr = 0.25 - 0.1 * d, wg = 0.52 - 0.18 * d, wb = 0.64 - 0.1 * d;
      const a = Math.min(1, 0.6 + dep / 5);
      r = r * (1 - a) + wr * a; g = g * (1 - a) + wg * a; b = b * (1 - a) + wb * a;
      if (wet) wet[j * px + i] = 1;
    }
    // no colour darker than a deep coloured shade: the brightest channel at least 0.24, and a dark grey (black lava,
    // basalt in shadow) leans to slate violet instead of staying a grey-black
    const top = Math.max(r, g, b);
    if (top < 0.3) { const k = (0.3 - top) / 0.3; r *= 1 - 0.1 * k; b *= 1 + 0.25 * k; }
    const top2 = Math.max(r, g, b);
    if (top2 < 0.24) { const f = 0.24 / Math.max(1e-3, top2); r *= f; g *= f; b *= f; }
    const o = (j * px + i) * 3;
    rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b;
  }
  if (rivers) drawRivers(realm, rgb, px, x0, z0, span);
  for (let k = 0, n = px * px; k < n; k++) {
    out[k * 4] = rgb[k * 3] * 255; out[k * 4 + 1] = rgb[k * 3 + 1] * 255; out[k * 4 + 2] = rgb[k * 3 + 2] * 255; out[k * 4 + 3] = 255;
  }
  return mask ? { img: out, wet } : { img: out };
}

/** The rivers as anti-aliased lines into the colour buffer (each pixel takes the strongest line over it, so joins
 *  and bends never double up). */
function drawRivers(realm, rgb, px, x0, z0, span) {
  const mpp = span / px, x1 = x0 + span, z1 = z0 + span;
  const cov = new Float32Array(px * px);
  let any = false;
  for (const R of riversOf(realm)) {
    const pad = R.wmax / 2 + 6 * mpp;
    if (R.x1 < x0 - pad || R.x0 > x1 + pad || R.z1 < z0 - pad || R.z0 > z1 + pad) continue;
    const P = R.pts, skip = Math.max(1, Math.floor(mpp * 0.8 / Math.max(0.5, R.gap)));
    let a = P[0];
    for (let k = skip; ; k += skip) {
      const last = k >= P.length - 1, b = P[last ? P.length - 1 : k];
      const w = (a.w + b.w) / 2, { px: lw, alpha } = riverPx(w, mpp);
      if (alpha > 0.01) {
        const hw = Math.max(0.5, lw / 2), fade = alpha * Math.min(1, lw);
        // the segment in pixels
        const ax = (a.x - x0) / mpp, az = (a.z - z0) / mpp, bx = (b.x - x0) / mpp, bz = (b.z - z0) / mpp;
        const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - hw - 1)), i1 = Math.min(px - 1, Math.ceil(Math.max(ax, bx) + hw + 1));
        const j0 = Math.max(0, Math.floor(Math.min(az, bz) - hw - 1)), j1 = Math.min(px - 1, Math.ceil(Math.max(az, bz) + hw + 1));
        if (i0 <= i1 && j0 <= j1) {
          const ex = bx - ax, ez = bz - az, ll = ex * ex + ez * ez;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const cx = i + 0.5 - ax, cz = j + 0.5 - az;
            const t = ll > 0 ? Math.max(0, Math.min(1, (cx * ex + cz * ez) / ll)) : 0;
            const d = Math.hypot(cx - ex * t, cz - ez * t);
            const c = Math.max(0, Math.min(1, hw + 0.5 - d)) * fade;
            const q = j * px + i;
            if (c > cov[q]) { cov[q] = c; any = true; }
          }
        }
      }
      a = b;
      if (last) break;
    }
  }
  if (!any) return;
  for (let q = 0, n = px * px; q < n; q++) {
    const c = cov[q]; if (!c) continue;
    const o = q * 3;
    rgb[o] += (RIVER_RGB[0] - rgb[o]) * c; rgb[o + 1] += (RIVER_RGB[1] - rgb[o + 1]) * c; rgb[o + 2] += (RIVER_RGB[2] - rgb[o + 2]) * c;
  }
}
