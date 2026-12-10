// Realm Kit — the realm seen from straight above as a picture: biome colours, hill shading, water, rivers, snow.
// Pure (no DOM): returns RGBA bytes, so the review page (canvas) and the Node tools (PNG) share it.
//
//   renderMap(realm, px, { x0, z0, span, mode }) → Uint8ClampedArray(px * px * 4)
//      mode 'land' (default: what the ground looks like), 'provinces' (each province its own colour), 'height'
import { hexRGB, LAYER_MEAN, LAYERS } from './surface.js';
import { PROVINCES } from './provinces.js';

const MEAN = LAYERS.map(l => hexRGB(LAYER_MEAN[l]));
const PROV_COL = {};
const PAL = ['#6a9f4c', '#2f6b3a', '#7c8f6a', '#e2c78a', '#c0603e', '#c8b060', '#a59cc0', '#e8eef4', '#4f8a7a', '#3e3838', '#2e8a40', '#cfe0ee', '#d8a058', '#2a5c8a'];
Object.keys(PROVINCES).forEach((id, i) => { PROV_COL[id] = hexRGB(PAL[i % PAL.length]); });

export function renderMap(realm, px, { x0 = 0, z0 = 0, span = realm.size, mode = 'land', sun = [-0.55, 0.62, -0.56] } = {}) {
  const out = new Uint8ClampedArray(px * px * 4);
  const step = span / px;
  const mw = Math.max(step * 2, 4);
  const hs = new Float32Array((px + 2) * (px + 2));
  for (let j = -1; j <= px; j++) for (let i = -1; i <= px; i++) hs[(j + 1) * (px + 2) + i + 1] = realm.heightAt(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step, mw);
  const so = realm.newSurfaceOut();
  const sl = Math.hypot(...sun), sx = sun[0] / sl, sy = sun[1] / sl, sz = sun[2] / sl;
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step;
    const at = (a, b) => hs[(j + 1 + b) * (px + 2) + i + 1 + a];
    const h = at(0, 0);
    const dx = (at(1, 0) - at(-1, 0)) / (2 * step), dz = (at(0, 1) - at(0, -1)) / (2 * step);
    const nl = Math.hypot(dx, 1, dz), nx = -dx / nl, ny = 1 / nl, nz = -dz / nl;
    const steep = 1 - ny;
    realm.surfaceAt(x, z, h, steep, so);
    let r = 0, g = 0, b = 0;
    if (mode === 'height') { const t = Math.max(0, Math.min(1, (h + 100) / 3200)); r = g = b = t; }
    else if (mode === 'provinces') { const c = PROV_COL[so.prov] || [1, 0, 1]; [r, g, b] = c; }
    else {
      for (let k = 0; k < 8; k++) {
        const w = so.w[k]; if (!w) continue;
        const m = MEAN[k], t = k < 5 ? so.tint : k < 7 ? so.rock : [1, 1, 1];
        r += w * m[0] * t[0]; g += w * m[1] * t[1]; b += w * m[2] * t[2];
      }
      // forest canopy darkens and greens the ground from above
      const c = so.canopy * 0.7;
      r = r * (1 - c) + 0.16 * c; g = g * (1 - c) + 0.27 * c; b = b * (1 - c) + 0.13 * c;
    }
    const lit = Math.max(0, nx * sx + ny * sy + nz * sz);
    const shade = mode === 'height' ? 0.55 + 0.6 * lit : 0.38 + 0.85 * lit;
    r *= shade; g *= shade; b *= shade;
    if (so.water > h + 0.02) {
      const d = Math.min(1, (so.water - h) / 25);
      const wr = 0.25 - 0.12 * d, wg = 0.52 - 0.2 * d, wb = 0.62 - 0.12 * d;
      const a = Math.min(1, 0.55 + d);
      r = r * (1 - a) + wr * a; g = g * (1 - a) + wg * a; b = b * (1 - a) + wb * a;
    }
    const o = (j * px + i) * 4;
    out[o] = r * 255; out[o + 1] = g * 255; out[o + 2] = b * 255; out[o + 3] = 255;
  }
  return out;
}
