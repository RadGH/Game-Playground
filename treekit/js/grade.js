// Tree Kit — the colour pass (T1, 2026-12-10). Owner, a painter: "our trees are too dark. Not just dark, but they
// literally use black in the textures which as an artist and painter myself is a no-go. Black is bad. Dark colors should
// still be colors … brighter trees will simply look prettier."
//
// Every picture a tree wears is painted at load (js/leafpaint.js tufts + cards, highdef-3d's bark recipes). Rather
// than retouch each painter, the finished pictures go through ONE repeatable grade:
//   • a value floor: no texel's brightest channel is under `floor` (black and near-black are gone);
//   • the whole picture lifted (`lift`: a gentle curve on value, darks raised most, lights barely moved);
//   • shadows take a hue: the darker a texel, the more its hue turns toward `shadowHue` (greens toward blue-green,
//     bark toward warm browns and plums) and the more colour it keeps (`shadowSat`) — a dark is a deep colour, not grey;
//   • hue variety kept: lights keep their own hue, so species still differ (birch stays pale, autumn stays red);
//   • alpha bleed fixed: colour is padded outward into transparent texels (`pad` px), so when the GPU averages a leaf's
//     edge with its empty surroundings (mipmaps, filtering) it averages with leaf colour, not with black.
// Pure (no DOM): tests run it in Node (treekit/tests/grade.test.mjs); the atlases call it on their canvas pixels.
//
//   gradePixels(rgba, w, h, profile, rect?)   in place on a Uint8(Clamped)Array; rect = [x, y, w, h] (default all)
//   padPixels(rgba, w, h, px, rect?)          in place: transparent texels take the mean colour of their coloured
//                                             neighbours, px rings deep (alpha stays 0)
//   GRADES                                    the profiles: leaf, bark, birch (pale bark), dead (silver wood)
//   valueOf(r, g, b)                          the HSV value (0..1) the floor is measured in

export const GRADES = Object.freeze({
  // leaves, needles, fronds, flowers: shadows toward blue-green, a firm floor, lifted
  leaf: { floor: 0.24, lift: 0.3, shadowHue: 165, shadowPull: 0.55, shadowSat: 0.5, pivot: 0.55 },
  // bark: shadows toward warm brown and plum, lifted a little less (bark should still read darker than leaves)
  bark: { floor: 0.2, lift: 0.22, shadowHue: 345, shadowPull: 0.45, shadowSat: 0.38, pivot: 0.45 },
  // birch: pale paper bark, its dark lenticels a plum grey, not black
  birch: { floor: 0.22, lift: 0.12, shadowHue: 300, shadowPull: 0.5, shadowSat: 0.34, pivot: 0.6 },
  // dead wood: silver grey, cracks a cool violet brown
  dead: { floor: 0.2, lift: 0.2, shadowHue: 285, shadowPull: 0.35, shadowSat: 0.25, pivot: 0.45 },
});

export const valueOf = (r, g, b) => Math.max(r, g, b) / 255;

function rgb2hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx / 255];
}
function hsv2rgb(h, s, v, out, o) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  out[o] = Math.round((r + m) * 255); out[o + 1] = Math.round((g + m) * 255); out[o + 2] = Math.round((b + m) * 255);
}
/** hue a turned toward hue b by t (the short way round the wheel) */
function hueMix(a, b, t) { let d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; }

export function gradePixels(px, w, h, profile = GRADES.leaf, rect = null) {
  const P = typeof profile === 'string' ? GRADES[profile] : profile;
  const [x0, y0, rw, rh] = rect || [0, 0, w, h];
  const { floor, lift, shadowHue, shadowPull, shadowSat, pivot } = P;
  for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) {
    const o = (y * w + x) * 4;
    if (px[o + 3] === 0) continue;
    let [hh, s, v] = rgb2hsv(px[o], px[o + 1], px[o + 2]);
    // lift: v' = v + lift · v · (1 − v)² (darks raised most, whites untouched), then the floor
    v = v + lift * v * (1 - v) * (1 - v) * 2.2;
    v = floor + (1 - floor) * v;
    // the darker it is, the more it turns toward the shadow hue and the more colour it keeps
    const dark = Math.max(0, 1 - v / pivot);
    if (dark > 0) {
      const grey = s < 0.08;                                   // a grey dark (an ink line) takes the shadow hue outright
      hh = grey ? shadowHue : hueMix(hh, shadowHue, shadowPull * dark);
      s = Math.max(s, shadowSat * Math.min(1, dark * 1.6));
    }
    hsv2rgb(hh, Math.min(1, s), Math.min(1, v), px, o);
  }
  return px;
}

export function padPixels(px, w, h, rings = 8, rect = null) {
  const [x0, y0, rw, rh] = rect || [0, 0, w, h];
  const filled = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) filled[y * rw + x] = px[((y0 + y) * w + x0 + x) * 4 + 3] > 0 ? 1 : 0;
  for (let ring = 0; ring < rings; ring++) {
    const next = [];
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      if (filled[y * rw + x]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= rw || yy >= rh || !filled[yy * rw + xx]) continue;
        const o = ((y0 + yy) * w + x0 + xx) * 4; r += px[o]; g += px[o + 1]; b += px[o + 2]; n++;
      }
      if (n) next.push(y * rw + x, r / n, g / n, b / n);
    }
    if (!next.length) break;
    for (let i = 0; i < next.length; i += 4) {
      const k = next[i], o = ((y0 + Math.floor(k / rw)) * w + x0 + (k % rw)) * 4;
      px[o] = next[i + 1]; px[o + 1] = next[i + 2]; px[o + 2] = next[i + 3];      // alpha stays 0
      filled[k] = 1;
    }
  }
  return px;
}
