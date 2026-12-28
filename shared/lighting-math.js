// Shared lighting — the pure maths (no three.js: node tests import it). See shared/lighting.js.
//   agxLook(rgb, exposure, look)   the shader's AgX + look curve in JS
//   fitShadow(light, { k })        bias + normal bias from a light's shadow box and map size
//   lightingDefaults(quality, coarse)

/** The default look (lighting.js shares this object with every material as the lookTone uniform). */
export const DEFAULT_LOOK = { x: 1.2, y: 1.5, z: 2.1, w: 1 };   // (the shader's fallback for materials without the uniform)
export const TONE = { x: 1.2, y: 1.5, z: 2.1, w: 0 };   // saturation, contrast, gain, on (gain: AgX needs ~2× the light ACES
                                                      // did for the same mid grey; it is in the shader so each page's own
                                                      // exposure numbers keep working)

// the same curve in JS (unTone, tests): column-major like GLSL
const M = (a, b, c) => [a, b, c];
const mul = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
const S2R = M([0.6274, 0.0691, 0.0164], [0.3293, 0.9195, 0.0880], [0.0433, 0.0113, 0.8956]);
const R2S = M([1.6605, -0.1246, -0.0182], [-0.5876, 1.1329, -0.1006], [-0.0728, -0.0083, 1.1187]);
const INSET = M([0.856627153315983, 0.137318972929847, 0.11189821299995], [0.0951212405381588, 0.761241990602591, 0.0767994186031903], [0.0482516061458583, 0.101439036467562, 0.811302368396859]);
const OUTSET = M([1.1271005818144368, -0.1413297634984383, -0.14132976349843826], [-0.11060664309660323, 1.157823702216272, -0.11060664309660294], [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405]);
const contrast = x => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; };
/** AgX + look on a linear sRGB colour [r,g,b] → linear display colour (before the sRGB curve), as the shader does. */
export function agxLook(rgb, exposure = 1, look = TONE) {
  const L = look.w > 0 ? look : DEFAULT_LOOK;
  let c = mul(INSET, mul(S2R, rgb.map(v => v * exposure * L.z)));
  c = c.map(v => Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-10)) + 12.47393) / (4.026069 + 12.47393)))).map(contrast);
  c = c.map(v => Math.pow(Math.max(v, 0), L.y)); const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; c = c.map(v => l + L.x * (v - l));
  c = mul(R2S, mul(OUTSET, c).map(v => Math.pow(Math.max(0, v), 2.2)));
  return c.map(v => Math.min(1, Math.max(0, v)));
}


/** The quality's defaults on this device. */
export function lightingDefaults(quality = 'medium', coarse = false) {
  const phone = coarse;
  return {
    ao: quality === 'high' && !phone,
    cascades: quality === 'low' ? 0 : quality === 'high' && !phone ? 3 : 2,
    mapSize: phone || quality === 'low' ? 1024 : 2048,
    fog: true,
  };
}


/** Bias + normal bias for a directional light from its shadow box and map size (no acne, no stripes, no floating). */
export function fitShadow(light, { k = 1 } = {}) {
  const c = light.shadow.camera, texel = (c.right - c.left) / light.shadow.mapSize.x, range = Math.max(1, c.far - c.near);
  light.shadow.normalBias = texel * 1.2 * k;              // world metres: the lookup steps one texel off the surface
  light.shadow.bias = -(texel * 0.4 * k) / range;          // depth (0..1 over the box's depth): under half a texel
  return { texel, normalBias: light.shadow.normalBias, bias: light.shadow.bias };
}


// ---- the exact inverse (unTone): every step of agxLook undone in turn; colours past what the curve can show are
// clamped to the nearest it can (a fixed-point search drifted off on dark blues: channels pull on each other)
const inv3 = m => {
  const [a, b, c] = m, det = a[0] * (b[1] * c[2] - c[1] * b[2]) - b[0] * (a[1] * c[2] - c[1] * a[2]) + c[0] * (a[1] * b[2] - b[1] * a[2]);
  const r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  // column-major: m[col][row]; inverse via the adjugate
  const e = (col, row) => m[col][row];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const rows = [0, 1, 2].filter(k => k !== j), cols = [0, 1, 2].filter(k => k !== i);
    const minor = e(cols[0], rows[0]) * e(cols[1], rows[1]) - e(cols[1], rows[0]) * e(cols[0], rows[1]);
    r[j][i] = ((i + j) % 2 ? -1 : 1) * minor / det;      // r[col j][row i] = cofactor(i, j) / det, transposed
  }
  return r;
};
const MM = (A, B) => [0, 1, 2].map(c => mul(A, B[c]));   // A·B, column-major
const IN_M = MM(INSET, S2R), IN_INV = inv3(IN_M), OUT_INV = inv3(OUTSET), R2S_INV = inv3(R2S);
const contrastInv = y => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (contrast(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
/** The linear sRGB colour that agxLook shows as `rgb` (linear display colour). */
export function agxInverse(rgb, exposure = 1, look = TONE) {
  const L = look.w > 0 ? look : DEFAULT_LOOK;
  let v = mul(R2S_INV, rgb).map(x => Math.pow(Math.max(0, x), 1 / 2.2));
  v = mul(OUT_INV, v);
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  v = v.map(x => l + (x - l) / L.x).map(x => Math.pow(Math.min(1, Math.max(0, x)), 1 / L.y));
  v = v.map(x => Math.pow(2, contrastInv(x) * (4.026069 + 12.47393) - 12.47393));
  return mul(IN_INV, v).map(x => Math.max(0, x / (exposure * L.z)));
}
