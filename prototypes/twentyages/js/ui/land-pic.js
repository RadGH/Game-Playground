// A land seen from above, one dot per ground tile (times k): for the setup screen and for tools/lands.mjs. Plain bytes, no canvas needed.
import { bytes } from '../sim/grid.js';
export function paintLand(m, mean, k = 2, { starts = true, men = false } = {}) {
  const n = m.w - 1, W = m.w, t = bytes(m.tiles), P = bytes(m.path.data), hb = bytes(m.heights), h = new Int16Array(hb.buffer, hb.byteOffset, W * W), S = n * k, a = new Uint8ClampedArray(S * S * 4).fill(255), F = m.areas.fortress;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = Math.floor(x / k), j = Math.floor(y / k), q = j * W + i, p = P[Math.floor((y + .5) * 4 / k) * n * 4 + Math.floor((x + .5) * 4 / k)], c = mean[m.ground[t[q]]] ?? [120, 110, 90], sh = (1 + (h[q + 1] - h[q]) / 420 + h[q] / 2200) * (p & 1 && !(p & 8) ? .66 : 1), o = ((S - 1 - y) * S + x) * 4; for (let e = 0; e < 3; e++) a[o + e] = p & 8 ? (p & 1 ? [34, 78, 108] : [84, 136, 144])[e] : c[e] * sh; }
  const dot = (x, y, r, c) => { const X = (x - m.origin[0]) / 128 * k, Y = S - (y - m.origin[1]) / 128 * k; for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { const u = Math.round(X + i), v = Math.round(Y + j), o = (v * S + u) * 4; if (i * i + j * j <= r * r && u >= 0 && v >= 0 && u < S && v < S) { a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; } } };
  for (const q of m.trees) dot(q[0], q[1], 0, [26, 58, 24]); if (men) { for (const s of m.spawners) dot(s[0], s[1], 1, s[2] > 1 ? [255, 120, 0] : [230, 210, 0]); for (const u of m.units) dot(u[2], u[3], 1, u[1] === 'neutral' ? [255, 255, 255] : u[1] === 'emperor' ? [255, 0, 0] : [200, 0, 160]); }
  if (F && !men) for (let x = F[0]; x <= F[2]; x += 64) for (const [u, v] of [[x, F[1]], [x, F[3]], [F[0], F[1] + x - F[0]], [F[2], F[1] + x - F[0]]]) dot(u, v, k * .6, [196, 44, 36]);
  if (starts) for (const s of m.spots ?? []) { dot(s[0], s[1], k * 2.1, [20, 16, 10]); dot(s[0], s[1], k * 1.4, [244, 214, 120]); } return { S, a };
}
