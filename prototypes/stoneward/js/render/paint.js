// Chunk painter: turns a chunk's cell layers into an RGBA image for the 3/4 view. Runs on the page
// (not the worker) and is PURE apart from writing into the buffer it is handed.
//
// The image is wider and taller than the chunk: MX cells of margin left and right (tree canopies)
// and OV cells above (columns stand UP: a cell with tall = t draws its front face over the t rows
// above it, then its top). Rows are painted north to south, so whatever is further south is drawn
// later and covers what is behind it — that is the whole 3/4 occlusion rule. Chunks are drawn in the
// same order by the renderer, so a chunk's overhang covers the bottom of the chunk north of it.
//
// Pixels outside the chunk's own ground area start transparent.

import { CH } from '../planet/chunkgen.js';

export const MX = 4, OV = 32;
export const IW = CH + MX * 2, IH = CH + OV;

const PLANT = 1, BLOCK = 2, CRYSTAL = 3;

export function createPainter(M) {
  const style = new Uint8Array(M.count);
  const pine = M.id.pine, dead = M.id.deadtree, bush = M.id.bush;
  for (let m = 1; m < M.count; m++) {
    if (M.tree[m] || m === bush || m === M.id.charwood) style[m] = PLANT;
    else if (m === M.id.crystal) style[m] = CRYSTAL;
    else if (M.tall[m] > 0) style[m] = BLOCK;
  }
  const water = M.id.water;

  /** Paint chunk `c` into `out` (Uint8ClampedArray IW*IH*4). gx0/gy0 = world cell of the chunk's corner. */
  function paint(c, out, gx0, gy0) {
    out.fill(0);
    const put = (px, py, r, g, b, a = 255) => {
      if (px < 0 || py < 0 || px >= IW || py >= IH) return;
      const o = (py * IW + px) * 4; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
    };
    // pass 1: the ground of the whole chunk (flat, so order does not matter)
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) {
      const i = y * CH + x, gx = gx0 + x, gy = gy0 + y;
      const h = c.height[i];
      const hn = y > 0 ? c.height[i - CH] : h, hw = x > 0 ? c.height[i - 1] : h;
      const n = hash(gx, gy);
      const m = c.mat[i];
      let r, g, b;
      if (m === water) {
        // depth from the bed height (sea floor 0..60, rivers just under land) and the liquid amount
        const depth = Math.max(0, Math.min(1, (70 - h) / 60 + (8 - c.life[i]) * -0.02));
        r = 70 - depth * 46 + (n & 7); g = 150 - depth * 92 + (n & 7); b = 196 - depth * 92 + ((n >> 3) & 7);
        if (depth < 0.12) { r += 18; g += 14; b += 6; }
      } else {
        const gm = c.ground[i];
        const v = M.vary[gm], d = ((n & 255) / 255 - 0.5) * v;
        const shade = 1 + (h - hn) * 0.05 + (h - hw) * 0.035;
        r = (M.r[gm] + d) * shade; g = (M.g[gm] + d) * shade; b = (M.b[gm] + d * 0.6) * shade;
        if (c.flag[i] & 1) { r = r * 0.5 + 120; g *= 0.5; b *= 0.3; }
      }
      put(x + MX, y + OV, clamp(r), clamp(g), clamp(b));
    }
    // pass 2: everything standing up, north row first
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) {
      const i = y * CH + x, m = c.mat[i];
      if (!m || m === water) continue;
      const t = c.tall[i], s = style[m];
      const gx = gx0 + x, gy = gy0 + y, n = hash(gx, gy);
      const R = M.r[m], G = M.g[m], B = M.b[m];
      const px = x + MX, py = y + OV;
      if (s === PLANT) {
        if (m === bush || t <= 1) { blob(put, px, py - 1, 1, R, G, B, n); continue; }
        const trunk = m === dead ? t : Math.max(1, Math.round(t * 0.35));
        for (let k = 0; k < trunk; k++) put(px, py - k, 92 - (k & 1) * 8, 66, 40);
        if (m === dead) { put(px - 1, py - t + 1, 80, 64, 48); put(px + 1, py - t + 2, 80, 64, 48); continue; }
        if (m === pine) {
          // a narrow triangle of needles, darker on the right
          const top = py - t;
          for (let k = 0; k < t - 1; k++) {
            const w = Math.floor(k * 0.45);
            for (let dx = -w; dx <= w; dx++) {
              const f = dx > 0 ? 0.78 : 1, j = hash(gx + dx, gy - k) & 15;
              put(px + dx, top + k, clamp((R + j - 8) * f), clamp((G + j - 8) * f), clamp((B + j - 8) * f));
            }
          }
        } else {
          const rad = Math.max(1, Math.round(t * 0.32));
          blob(put, px, py - t + rad, rad, R, G, B, n);
        }
      } else if (s === BLOCK || s === CRYSTAL) {
        // front face: t pixels, darker towards the ground; top: material colour, lighter
        for (let k = 1; k <= t; k++) {
          const f = 0.62 + 0.18 * (k / t);
          const brick = M.pattern[m] === 2 && ((k & 1) ? (gx & 1) === 0 : ((gx + 1) & 3) === 0) ? 0.86 : 1;
          put(px, py - k + 1, clamp(R * f * brick), clamp(G * f * brick), clamp(B * f * brick));
        }
        const j = (n & 15) - 8;
        put(px, py - t, clamp(R * 1.08 + j), clamp(G * 1.08 + j), clamp(B * 1.08 + j));
      } else {
        // low things (flowers, tall grass, mushrooms…): one pixel on the ground
        const j = (n & 15) - 8;
        put(px, py, clamp(R + j), clamp(G + j), clamp(B + j));
      }
    }
    return out;
  }

  /** Glow image (same size): what emits light (lava, fire, crystals, lamps). Alpha = strength. */
  function paintGlow(c, out) {
    out.fill(0);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) {
      const i = y * CH + x, m = c.mat[i] || 0;
      const burning = c.flag[i] & 1;
      if (!M.emit[m] && !burning) continue;
      const t = c.tall[i];
      const o = ((y + OV - t) * IW + x + MX) * 4;
      if (burning) { out[o] = 255; out[o + 1] = 140; out[o + 2] = 40; out[o + 3] = 255; continue; }
      out[o] = clamp(M.er[m] * 255); out[o + 1] = clamp(M.eg[m] * 255); out[o + 2] = clamp(M.eb[m] * 255); out[o + 3] = 255;
    }
    return out;
  }

  return { paint, paintGlow, IW, IH, MX, OV };
}

function blob(put, cx, cy, r, R, G, B, n) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = dx * dx + dy * dy;
    if (d > r * r + r * 0.6) continue;
    const j = hash(cx + dx + n, cy + dy) & 15;
    // light from the north-west: brighter up-left, darker down-right
    const f = 1 + (-dx - dy) * 0.06 / Math.max(1, r);
    put(cx + dx, cy + dy, clamp((R + j - 8) * f), clamp((G + j - 8) * f), clamp((B + j - 8) * f));
  }
}

export function hash(x, y) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}
function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
