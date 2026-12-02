// Biome Styles shared style module (js/shared-style/, moved from js/ 2026-12-01) — the pure maths every style leans on
// (no three.js, no DOM: node-tested in tests/maths.test.mjs).
// Each function here has a GLSL twin in the same file (the GLSL_* strings) written from the same formula, so what the
// tests prove about the JavaScript is what the shaders do.
//
//   PALETTES / paletteList()        the pixel-art palettes (all original: Vale 32, Dusk 16, Moss 4)
//   hexToRgb(hex) / srgbToOklab(rgb) colours in 0..1, and the perceptual space the palette match is done in
//   nearestColour(rgb, palette)      the palette colour that LOOKS closest (OKLab distance, not raw RGB)
//   BAYER4 / bayer4(x, y)            the 4×4 ordered-dither threshold for a pixel (−0.5..0.5)
//   ditherQuantise(v, levels, t)     one channel to `levels` steps with an ordered-dither threshold t
//   bandLevel(l, bands, soft)        cel shading: a light amount (0..1) to `bands` flat steps, edges softened by `soft`
//   snapNdc(x, res)                  PS1 wobble: a screen position snapped to a grid `res` pixels across
//   snapAxis(v, cell)                pixel art: a camera position snapped to whole pixel cells (no crawling)
//   lowRes(w, h, pix)                the small picture size for a pixel size (every cell the same size)

// ------------------------------------------------------------------ palettes (original: no third-party palettes)
export const PALETTES = Object.freeze({
  vale32: { label: 'Vale 32', about: 'Thirty-two colours for a fantasy countryside: earth, moss, sky, dusk and a few bright accents.', colours: [
    '#0f0d14', '#262033', '#3d3a52', '#5d6178', '#8c93a8', '#c4c9d6', '#f2efe6',
    '#2a1f1a', '#4a3226', '#6e4a32', '#96683f', '#c09058', '#e3c08a',
    '#1d2b1f', '#2f4a2a', '#4a6b32', '#6f8f3a', '#9cb54a', '#cfd977',
    '#16323d', '#245a6b', '#3d8a96', '#7cc1c4',
    '#2b2450', '#4b3f8a', '#7f6fc4',
    '#5a1f2a', '#9a3434', '#d06a3a', '#f0a04a', '#f7d86a',
    '#d98fb0',
  ] },
  dusk16: { label: 'Dusk 16', about: 'Sixteen muted evening colours: violet shadows, warm clay, deep greens.', colours: [
    '#120f1c', '#2a2238', '#46385a', '#6b5577', '#9a7d93', '#c9a9a6', '#efd8c0', '#3a2a20',
    '#6a4630', '#a8683c', '#e09a50', '#203226', '#3c5a36', '#6c8a48', '#2c4a6a', '#5a86a8',
  ] },
  moss4: { label: 'Moss 4', about: 'Four greens, like an old pocket console.', colours: ['#1c2a1a', '#3f5a2e', '#7f9a48', '#c8d68a'] },
});
export const paletteList = () => Object.entries(PALETTES).map(([id, p]) => ({ id, label: p.label, size: p.colours.length }));

export function hexToRgb(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** sRGB 0..1 → OKLab [L, a, b] (Björn Ottosson's matrices). */
export function srgbToOklab([r, g, b]) {
  r = toLin(r); g = toLin(g); b = toLin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
/** The index of the palette colour closest to rgb (sRGB 0..1) by OKLab distance. `lab` = the palette's OKLab, if cached. */
export function nearestColour(rgb, palette, lab = null) {
  const p = srgbToOklab(rgb), L = lab || palette.map(h => srgbToOklab(hexToRgb(h)));
  let best = 0, bd = Infinity;
  for (let i = 0; i < L.length; i++) {
    const d = (p[0] - L[i][0]) ** 2 + (p[1] - L[i][1]) ** 2 + (p[2] - L[i][2]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// ------------------------------------------------------------------ ordered dither
export const BAYER4 = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
/** The threshold for pixel (x, y), centred on 0: −0.47 … +0.47. */
export const bayer4 = (x, y) => (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
/** v (0..1) to `levels` evenly spaced steps; t = a bayer4 threshold (0 = plain rounding). */
export function ditherQuantise(v, levels, t = 0) {
  const n = levels - 1;
  return Math.min(n, Math.max(0, Math.floor(v * n + 0.5 + t))) / n;
}

// ------------------------------------------------------------------ cel bands
/**
 * Light `l` (0 = in full shadow … 1 = full sun, more is clamped) to `bands` flat steps (2..6), each step's edge softened
 * over `soft` (0 = a hard edge … 0.5 = no steps at all). Returns 0..1. The steps sit at the middle of each band, so
 * a gently curved surface gets wide flat bands with thin soft edges — the classic cartoon look.
 */
export function bandLevel(l, bands = 3, soft = 0.06) {
  const n = Math.max(1, bands - 1), x = Math.min(1, Math.max(0, l)) * n;
  const i = Math.floor(x), f = x - i;
  const e0 = 0.5 - soft, e1 = 0.5 + soft;
  const s = soft <= 0 ? (f >= 0.5 ? 1 : 0) : smooth(e0, e1, f);
  return Math.min(n, i + s) / n;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ snapping
/** A clip-space position (−1..1) snapped to a grid `res` pixels across — the PS1's whole-pixel vertices. */
export const snapNdc = (x, res) => Math.floor(x * res / 2 + 0.5) / (res / 2);
/** A distance along a camera axis snapped to whole pixel cells (splat-town's rule: a still scene keeps its pixels). */
export const snapAxis = (v, cell) => Math.round(v / cell) * cell;
/** The small picture for a pixel size: whole cells, rounding up so the picture covers the screen. */
export const lowRes = (w, h, pix) => [Math.max(1, Math.ceil(w / pix)), Math.max(1, Math.ceil(h / pix))];

// ------------------------------------------------------------------ the GLSL twins
export const GLSL_OKLAB = /* glsl */`
  vec3 bsToLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec3 bsOklab(vec3 srgb) {
    vec3 c = bsToLin(srgb);
    float l = pow(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b, 1.0 / 3.0);
    float m = pow(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b, 1.0 / 3.0);
    float s = pow(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b, 1.0 / 3.0);
    return vec3(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
  }`;
export const GLSL_BAYER = /* glsl */`
  float bsBayer4(vec2 p) {
    ivec2 q = ivec2(mod(floor(p), 4.0));
    int i = q.y * 4 + q.x;
    float v = 0.0;
    ${BAYER4.map((b, i) => `if (i == ${i}) v = ${b}.0;`).join(' ')}
    return (v + 0.5) / 16.0 - 0.5;
  }
  float bsDitherQ(float v, float levels, float t) { float n = levels - 1.0; return clamp(floor(v * n + 0.5 + t), 0.0, n) / n; }`;
export const GLSL_BAND = /* glsl */`
  float bsBand(float l, float bands, float soft) {
    float n = max(1.0, bands - 1.0), x = clamp(l, 0.0, 1.0) * n;
    float i = floor(x), f = x - i;
    float s = soft <= 0.0 ? step(0.5, f) : smoothstep(0.5 - soft, 0.5 + soft, f);
    return min(n, i + s) / n;
  }`;
export const GLSL_SNAP = /* glsl */`
  vec4 bsSnapClip(vec4 p, vec2 res) {
    if (p.w <= 0.0) return p;
    vec2 g = res * 0.5;
    p.xy = floor(p.xy / p.w * g + 0.5) / g * p.w;
    return p;
  }`;
/** The palette as OKLab triples for a shader uniform (vec3[n]), padded to `size` by repeating the last colour. */
export function paletteLab(id, size = 32) {
  const cols = (PALETTES[id] || PALETTES.vale32).colours;
  const out = [];
  for (let i = 0; i < size; i++) out.push(srgbToOklab(hexToRgb(cols[Math.min(i, cols.length - 1)])));
  return out;
}
export function paletteRgb(id, size = 32) {
  const cols = (PALETTES[id] || PALETTES.vale32).colours;
  const out = [];
  for (let i = 0; i < size; i++) out.push(hexToRgb(cols[Math.min(i, cols.length - 1)]));
  return out;
}
