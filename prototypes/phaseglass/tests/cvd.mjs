// Colour-blind simulation for the checks (pure; no browser). The three common kinds of dichromacy, by the matrices of
// Machado, Oliveira and Fernandes (2009, "A Physiologically-based Model for Simulation of Color Vision Deficiency",
// severity 1.0 — the strongest form of each), applied to linear light, plus "no colour at all" (luminance only).
// Colours in and out are display colours 0..1 (what the game's shaders write and what a screenshot holds).
export const KINDS = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],      // no red cones (about 1 man in 100, and 1 more with weak ones)
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],       // no green cones (the commonest: with the weak form about 6 men in 100)
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],      // no blue cones (rare)
  grey: [[0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722]],                             // no colour at all (very rare): only shapes and brightness are left
};
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const enc = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
/** A display colour as an eye of `kind` sees it ('normal' = unchanged). */
export function simulate(rgb, kind) {
  const M = KINDS[kind]; if (!M) return rgb.slice(0, 3);
  const l = rgb.map(lin);
  return M.map(r => enc(r[0] * l[0] + r[1] * l[1] + r[2] * l[2]));
}
/** A display colour in CIE L*a*b* (D65). */
export function lab(rgb) {
  const [r, g, b] = rgb.map(lin);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
/** How different two display colours look (CIE76: about 2 = just seen side by side, 10 = clearly different at a glance, 25+ = unmistakable). */
export function deltaE(a, b) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
/** … as an eye of `kind` sees them. */
export const seenApart = (a, b, kind) => deltaE(simulate(a, kind), simulate(b, kind));
/** The same difference with brightness left out (colour alone: a and b of L*a*b*). */
export function hueApart(a, b, kind) { const p = lab(simulate(a, kind)), q = lab(simulate(b, kind)); return Math.hypot(p[1] - q[1], p[2] - q[2]); }
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
