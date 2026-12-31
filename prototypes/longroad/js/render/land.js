// The Long Road: the land. Layers that slide at different speeds, painted once into tiles as they come into view; the Great Peak in two
// halves so it can be split; the sky and light by the hour and by what happened. Colours change along the road (meadow, autumn wood, moor, high rock).
import { OUT, hash, noise, lerp, clamp, smooth, mix, dark, light, rgba, poly, blob, circ, ell, fo, fill, line, shaded, TAU } from './shapes.js';
export const LENGTH = 1000;
const K = { // meadow, autumn wood, moor, high snow
  leaf: ['#4f8a3e', '#c9722b', '#4b6a4a', '#5b7a78'], leaf2: ['#77a84a', '#dd9a35', '#5f7d52', '#6c8a88'], grass: ['#7cab48', '#a99a44', '#7f8a5c', '#e4ebf0'], soil: ['#7d5534', '#74492c', '#5d4839', '#4a464c'], road: ['#c9a872', '#bd935c', '#a08c70', '#c3cdd6'],
  hill: ['#5f9455', '#a8743e', '#647660', '#c3d0da'], far: ['#6f9e86', '#9c8268', '#6d7f82', '#a3b4c6'], mtn: ['#7f9bb0', '#8c8fa6', '#77859b', '#5f667e'],
};
const at = [0.14, 0.31, 0.56, 0.8];
export const place = (key, x) => { const f = clamp(x / LENGTH), a = K[key]; for (let i = 3; i >= 0; i--) if (f >= at[i]) return i === 3 ? a[3] : mix(a[i], a[i + 1], smooth((f - at[i]) / (at[i + 1] - at[i]))); return a[0]; };

/** The hours and moods: sky from top to horizon, haze between layers, the colour of the light on everything, sun or moon. */
export const SKIES = {
  morning: { top: '#4f8fc4', mid: '#9cc9dc', low: '#f6e2b5', haze: '#dfe6d2', amb: '#ffffff', sun: [0.24, 0.3], sunc: '#fff3c4', stars: 0, cloud: 0.55, wind: 0.5 },
  noon: { top: '#3f86c6', mid: '#86bfe0', low: '#e6ecd6', haze: '#d5e0dc', amb: '#ffffff', sun: [0.3, 0.14], sunc: '#fffbe0', stars: 0, cloud: 0.7, wind: 0.7 },
  dusk: { top: '#3a3a78', mid: '#c8597a', low: '#ffb35c', haze: '#f08a5e', amb: '#ffc9a0', sun: [0.26, 0.5], sunc: '#ffd27a', stars: 0.15, cloud: 0.8, wind: 0.5 },
  night: { top: '#0b1030', mid: '#1c2a58', low: '#40548a', haze: '#2b3c6c', amb: '#6a78b8', sun: [0.22, 0.17], sunc: '#e9eeff', stars: 1, cloud: 0.25, wind: 0.3, moon: 1 },
  mist: { top: '#8fa6b4', mid: '#c3cfcf', low: '#f0dfc4', haze: '#dfe0d6', amb: '#eef0ff', sun: [0.2, 0.42], sunc: '#fff0cf', stars: 0, cloud: 0.5, wind: 0.3, fog: 1 },
  dawn: { top: '#5b6fae', mid: '#e79a94', low: '#ffd9a0', haze: '#f2bfa0', amb: '#fff0e8', sun: [0.24, 0.46], sunc: '#ffe3ae', stars: 0.1, cloud: 0.6, wind: 0.4 },
  gold: { top: '#4a7ab8', mid: '#a9c6cf', low: '#ffdf94', haze: '#f0d49c', amb: '#fff6e2', sun: [0.22, 0.36], sunc: '#fff0b0', stars: 0, cloud: 0.5, wind: 0.6 },
  rain: { top: '#50677c', mid: '#8b9dab', low: '#c3c8c4', haze: '#a9b6bc', amb: '#dfe6f2', sun: [0.3, 0.2], sunc: '#c6ced6', stars: 0, cloud: 1.2, wind: 1.2, rain: 0.55 },
  snow: { top: '#7f97ae', mid: '#b9c9d6', low: '#e6ebee', haze: '#d3dde6', amb: '#f0f4ff', sun: [0.26, 0.3], sunc: '#ffffff', stars: 0, cloud: 0.9, wind: 0.8, snow: 0.7 },
  blizzard: { top: '#5d6f84', mid: '#8fa2b4', low: '#c2ced8', haze: '#c4d0da', amb: '#d3def0', sun: [0.3, 0.2], sunc: '#c4ced8', stars: 0, cloud: 1.3, wind: 2, snow: 1.7, fog: 0.6 },
  icenight: { top: '#081432', mid: '#1d3a66', low: '#4f86a0', haze: '#355a80', amb: '#7f94cc', sun: [0.24, 0.18], sunc: '#f0f6ff', stars: 1, cloud: 0.15, wind: 0.3, moon: 1, aurora: 1 },
  ghost: { top: '#061a22', mid: '#114044', low: '#3f9a80', haze: '#23665c', amb: '#7ab8b0', sun: [0.24, 0.2], sunc: '#c9ffe8', stars: 0.7, cloud: 0.8, wind: 0.7, moon: 1 },
  starfall: { top: '#101a48', mid: '#4a5aa8', low: '#cfd8ff', haze: '#8f9fe0', amb: '#b4c0f4', sun: [0.2, 0.2], sunc: '#e9eeff', stars: 1, cloud: 0.2, wind: 0.9, aurora: 0.7 },
  titan: { top: '#33507c', mid: '#c98f7a', low: '#ffd79a', haze: '#d8a888', amb: '#ffe8d4', sun: [0.22, 0.34], sunc: '#ffe9b8', stars: 0, cloud: 1.1, wind: 1.1 },
  storm: { top: '#20283c', mid: '#46546a', low: '#8d8f8c', haze: '#6c7684', amb: '#aab4cc', sun: [0.3, 0.2], sunc: '#8b95a5', stars: 0, cloud: 1.5, wind: 2.2, rain: 1 },
  break: { top: '#241a30', mid: '#6b3040', low: '#f08a3c', haze: '#a8543c', amb: '#e8b8a8', sun: [0.3, 0.2], sunc: '#a06a5a', stars: 0, cloud: 1.4, wind: 1.6, ash: 1 },
  peace: { top: '#3f6fb0', mid: '#f0b48c', low: '#ffe6a4', haze: '#f7d6a4', amb: '#fff4e4', sun: [0.55, 0.44], sunc: '#fff2b4', stars: 0, cloud: 0.6, wind: 0.5 },
  hatch: { top: '#2f5a8c', mid: '#8fc7c4', low: '#ffe0b0', haze: '#cfe0c4', amb: '#ffffff', sun: [0.28, 0.4], sunc: '#fff2c4', stars: 0, cloud: 0.6, wind: 0.6 },
  slip: { top: '#0c1434', mid: '#263a6c', low: '#7c6a8c', haze: '#3c4a78', amb: '#8894d0', sun: [0.24, 0.2], sunc: '#eef2ff', stars: 1, cloud: 0.3, wind: 0.5, moon: 1 },
  stand: { top: '#4a63a8', mid: '#e8a070', low: '#ffd684', haze: '#eebc8a', amb: '#fff0dc', sun: [0.6, 0.4], sunc: '#fff0a8', stars: 0, cloud: 0.8, wind: 1.2 },
  fire: { top: '#2a1220', mid: '#8c2c24', low: '#ff8a34', haze: '#b84a2c', amb: '#ffc0a0', sun: [0.25, 0.36], sunc: '#ff9a5c', stars: 0, cloud: 1.3, wind: 1.4, ash: 1.6 },
};
SKIES.lost = SKIES.mist; Object.assign(SKIES, { lullaby: SKIES.slip, carry: SKIES.peace, farewell: SKIES.stand, underfoot: SKIES.gold, rubble: SKIES.dusk, rest: SKIES.dawn, crowned: SKIES.ghost, parade: SKIES.dawn, haunted: SKIES.mist, homeward: SKIES.icenight, wish: SKIES.gold, thrown: SKIES.starfall, lantern: SKIES.dusk, crater: SKIES.starfall });
export function blendSky(a, b, t) { if (t <= 0 || a === b) return a; if (t >= 1) return b; const o = {}; for (const k of ['top', 'mid', 'low', 'haze', 'amb', 'sunc']) o[k] = mix(a[k], b[k], t); for (const k of ['stars', 'cloud', 'wind', 'rain', 'ash', 'fog', 'moon', 'snow', 'aurora']) o[k] = lerp(a[k] || 0, b[k] || 0, t); o.sun = [lerp(a.sun[0], b.sun[0], t), lerp(a.sun[1], b.sun[1], t)]; return o; }

// ---- the painted layers: p = how fast it slides. Units: far units (FU), y up is negative
function mountains(c, a, b, p) { for (let i = Math.floor(a / 2.1) - 2; i <= b / 2.1 + 2; i++) { const x = i * 2.1 + hash(i) * 1.1, h = 1.7 + hash(i + 90) * 1.9, w = h * (0.75 + hash(i + 33) * 0.35), col = place('mtn', x / p); peakShape(c, x, h, w, col, i, 0.022, 0.42); } }
export function peakShape(c, x, h, w, col, seed, lw, snow, detail = 4) {
  const L = [], R = []; for (let k = 0; k <= detail; k++) { const f = k / detail; L.push([x - w * f - (hash(seed * 7 + k) - 0.5) * w * 0.16 * (k && k < detail ? 1 : 0), -h * (1 - f)]); R.push([x + w * f + (hash(seed * 11 + k) - 0.5) * w * 0.16 * (k && k < detail ? 1 : 0), -h * (1 - f)]); }
  const mid = []; for (let k = 0; k <= detail; k++) mid.push([x + (hash(seed * 13 + k) - 0.42) * w * 0.34 * (k ? 1 : 0), -h * (1 - k / detail)]);
  const all = () => poly(c, [...L.slice().reverse(), ...R.slice(1), [x + w, 0.6], [x - w, 0.6]]);
  shaded(c, all, light(col, 0.12), () => { poly(c, [...mid, [x + w * 1.2, 0.6], ...R.slice().reverse()]); fill(c, dark(col, 0.24)); for (let k = 1; k < detail; k++) { poly(c, [mid[k], [lerp(mid[k][0], L[k][0], 0.55), mid[k][1] + h * 0.09], mid[k + 1] || mid[k]]); fill(c, dark(col, 0.08)); poly(c, [mid[k], [lerp(mid[k][0], R[k][0], 0.5), mid[k][1] + h * 0.12], mid[k + 1] || mid[k]]); fill(c, dark(col, 0.36)); }
    if (snow) { const y = -h * (1 - snow), n = 7, z = []; for (let k = 0; k <= n; k++) z.push([x - w * 0.8 + w * 1.6 * k / n, y + (k & 1 ? 0.13 : -0.07) * h + hash(seed + k * 3) * h * 0.05]); poly(c, [[x - w, -h - 1], [x + w, -h - 1], ...z.reverse()]); fill(c, '#f2f4ee'); poly(c, [[mid[0][0], -h - 1], [x + w, -h - 1], ...z.filter(q => q[0] >= x - 0.02 * w), [mid[1][0], y - h * 0.05]]); fill(c, '#b9c6d8'); } }, lw);
}
function ridge(c, a, b, f, col, base) { c.beginPath(); c.moveTo(a - 0.3, 1.2); for (let x = a - 0.3; x <= b + 0.3; x += 0.07) c.lineTo(x, f(x)); c.lineTo(b + 0.3, 1.2); c.closePath(); const g = c.createLinearGradient(0, base, 0, 0.3); g.addColorStop(0, light(col, 0.12)); g.addColorStop(1, dark(col, 0.22)); c.fillStyle = g; c.fill(); }
const edge = (c, a, b, f, w) => { c.beginPath(); for (let x = a - 0.3; x <= b + 0.3; x += 0.07) c[x === a - 0.3 ? 'moveTo' : 'lineTo'](x, f(x)); c.lineWidth = w; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke(); };
const farY = x => -(0.62 + noise(x * 0.34) * 0.95 + noise(x * 1.1 + 40) * 0.16), hillY = x => -(0.42 + noise(x * 0.3 + 9) * 0.75 + noise(x * 0.9 + 70) * 0.13), nearY = x => -(0.26 + noise(x * 0.36 + 21) * 0.34);
function farHills(c, a, b, p) { const col = place('far', (a + b) / 2 / p); ridge(c, a, b, farY, col, -1.6); edge(c, a, b, farY, 0.02); for (let i = Math.floor(a / 0.13) - 2; i < b / 0.13 + 2; i++) { const x = i * 0.13; if (noise(x * 0.8 + 5) < 0.45 || hash(i + 7) < 0.25) continue; const y = farY(x) + 0.05 + hash(i) * 0.24, s = 0.13 + hash(i + 3) * 0.1; poly(c, [[x - s * 0.42, y], [x, y - s * 1.7], [x + s * 0.42, y]]); fo(c, dark(col, 0.2 + hash(i + 1) * 0.14), 0.011); } }
function hills(c, a, b, p) {
  const col = place('hill', (a + b) / 2 / p); ridge(c, a, b, hillY, col, -1.2); edge(c, a, b, hillY, 0.026); c.save(); for (let j = 1; j < 5; j++) { c.beginPath(); for (let x = a - 0.3; x <= b + 0.3; x += 0.1) c[x === a - 0.3 ? 'moveTo' : 'lineTo'](x, hillY(x) + j * 0.17 + noise(x * 0.7 + j * 9) * 0.1); c.lineWidth = 0.018; c.strokeStyle = rgba(dark(col, 0.4), 0.4); c.stroke(); } c.restore();
  for (let i = Math.floor(a / 0.3) - 3; i < b / 0.3 + 3; i++) { const x = i * 0.3 + hash(i + 50) * 0.2; if (noise(x * 0.5 + 80) < 0.42) continue; const X = x / p, y = hillY(x) + 0.08 + hash(i + 2) * 0.32; tree(c, x, y, 0.55 + hash(i) * 0.45, X, i, 0.02); }
  for (let i = Math.floor(a / 7) - 1; i < b / 7 + 1; i++) if (hash(i + 400) > 0.35) hamlet(c, i * 7 + hash(i) * 4, i); }
function hamlet(c, x, i) { const y = hillY(x) + 0.12; if (hash(i + 9) > 0.55) { c.save(); c.translate(x, y); blob(c, [[-0.16, 0.05], [-0.13, -0.75], [0.13, -0.75], [0.16, 0.05]]); fo(c, '#b9ad98', 0.02); poly(c, [[-0.2, -0.7], [0, -1.05], [0.2, -0.7]]); fo(c, '#8c4a3c', 0.02); c.fillStyle = '#ffd98a'; c.fillRect(-0.03, -0.5, 0.06, 0.1); c.restore(); } else for (let k = 0; k < 3; k++) { const X = x + k * 0.36, Y = hillY(X) + 0.16, s = 0.13 + hash(i * 3 + k) * 0.05; c.fillStyle = '#d8c7a2'; poly(c, [[X - s, Y], [X - s, Y - s], [X + s, Y - s], [X + s, Y]]); fo(c, '#d8c7a2', 0.016); poly(c, [[X - s * 1.3, Y - s * 0.9], [X, Y - s * 2.1], [X + s * 1.3, Y - s * 0.9]]); fo(c, k & 1 ? '#a0523c' : '#7a5a44', 0.016); c.fillStyle = '#ffd98a'; c.fillRect(X - 0.025, Y - s * 0.75, 0.05, 0.06); } }
/** A tree with its foot at x,y and height h: round (meadow and autumn), pointed (moor), bare (high rock). */
export function tree(c, x, y, h, X, seed, lw) {
  const f = X / LENGTH + (hash(seed + 60) - 0.5) * 0.24, leaf = hash(seed + 5) > 0.5 ? place('leaf', X) : place('leaf2', X), trunk = '#5f4330', tw = h * 0.055;
  if (f > 0.74 && hash(seed + 41) > 0.72) { limbTree(c, x, y, h * 0.8, seed, lw); return; }
  poly(c, [[x - tw * 1.5, y], [x - tw * 0.7, y - h * 0.5], [x + tw * 0.7, y - h * 0.5], [x + tw * 1.6, y]]); fo(c, trunk, lw);
  if (f > 0.45 || hash(seed + 8) > 0.72) { for (let k = 0; k < 4; k++) { const Y = y - h * (0.2 + k * 0.19), w = h * (0.29 - k * 0.055), H = h * 0.33; shaded(c, () => poly(c, [[x - w, Y], [x - w * 0.42, Y - H * 0.36], [x, Y - H], [x + w * 0.42, Y - H * 0.36], [x + w, Y], [x + w * 0.45, Y + h * 0.028], [x, Y - h * 0.01], [x - w * 0.45, Y + h * 0.03]]), dark(leaf, 0.12), () => { c.fillStyle = dark(leaf, 0.34); c.fillRect(x + w * 0.08, Y - H, w, H * 1.2); if (f > 0.7) { poly(c, [[x - w * 0.62, Y - H * 0.24], [x - w * 0.42, Y - H * 0.4], [x, Y - H * 1.05], [x + w * 0.42, Y - H * 0.4], [x + w * 0.6, Y - H * 0.22], [x + w * 0.2, Y - H * 0.42], [x - w * 0.12, Y - H * 0.26]]); fill(c, '#f1f5f7'); } }, lw); } return; }
  const cl = [[-0.21, -0.55, 0.19], [0.22, -0.53, 0.19], [-0.1, -0.78, 0.21], [0.13, -0.76, 0.2], [0.01, -0.58, 0.23]]; cl.forEach(([a, b, r], k) => { const R = r * h * (0.9 + hash(seed * 5 + k) * 0.25), cx = x + a * h, cy = y + b * h, pts = []; for (let i = 0; i < 9; i++) { const A = i / 9 * TAU + hash(seed + k), q = R * (0.93 + hash(seed * 3 + i + k * 9) * 0.2); pts.push([cx + Math.cos(A) * q, cy + Math.sin(A) * q * 0.88]); } shaded(c, () => poly(c, pts), leaf, () => { ell(c, cx + R * 0.15, cy + R * 0.62, R * 1.1, R * 0.55); fill(c, dark(leaf, 0.26)); ell(c, cx - R * 0.28, cy - R * 0.38, R * 0.42, R * 0.26, -0.4); fill(c, light(leaf, 0.24)); }, lw); });
}
function limbTree(c, x, y, h, seed, lw) { const br = (x0, y0, a, l, w, d) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; line(c, [[x0, y0], [x1, y1]], w + lw * 2, OUT); if (d) { br(x1, y1, a - 0.45 - hash(seed + d) * 0.3, l * 0.68, w * 0.62, d - 1); br(x1, y1, a + 0.4 + hash(seed + d + 5) * 0.35, l * 0.66, w * 0.62, d - 1); } line(c, [[x0, y0], [x1, y1]], w, '#6a5a52'); }; br(x, y, -Math.PI / 2 + (hash(seed) - 0.5) * 0.3, h * 0.42, h * 0.07, 3); }
function near(c, a, b, p) {
  const col = mix(place('grass', (a + b) / 2 / p), place('hill', (a + b) / 2 / p), 0.55); ridge(c, a, b, nearY, col, -0.7); edge(c, a, b, nearY, 0.032);
  for (let i = Math.floor(a / 1.25) - 3; i < b / 1.25 + 3; i++) { const x = i * 1.25 + hash(i + 11) * 0.8, X = x / p, y = nearY(x) + 0.13; if (hash(i + 600) < 0.3) { rock(c, x, y + 0.06, 0.16 + hash(i) * 0.26, i, 0.028); continue; } tree(c, x, y, 2.7 + hash(i + 4) * 1.9, X, i + 900, 0.034); }
  for (let i = Math.floor(a / 0.22) - 1; i < b / 0.22 + 1; i++) { const x = i * 0.22 + hash(i) * 0.15, y = nearY(x) + 0.12 + hash(i + 8) * 0.2, s = 0.09 + hash(i + 2) * 0.09; if (hash(i + 77) > 0.6) { blob(c, [[x - s, y], [x - s * 0.7, y - s], [x + s * 0.1, y - s * 1.35], [x + s * 0.9, y - s * 0.8], [x + s, y]]); fo(c, mix(col, place('leaf', x / p), 0.6), 0.022); } } }
export function rock(c, x, y, s, seed, lw, col = '#858a90') { const pts = []; for (let i = 0; i < 7; i++) { const A = Math.PI + i / 6 * Math.PI; pts.push([x + Math.cos(A) * s * (0.95 + hash(seed + i) * 0.3), y + Math.sin(A) * s * (0.75 + hash(seed + i + 9) * 0.45)]); } shaded(c, () => poly(c, pts), col, () => { poly(c, [[x + s * 0.1, y - s * 1.4], [x + s * 1.6, y - s * 1.4], [x + s * 1.6, y], [x + s * 0.35, y], [x + s * 0.15, y - s * 0.55]]); fill(c, dark(col, 0.26)); poly(c, [[x - s * 0.7, y - s * 0.7], [x - s * 0.1, y - s * 1.0], [x, y - s * 0.62]]); fill(c, light(col, 0.22)); }, lw); }
/** The road and the cut-away ground under it. In real metres. */
export const ROAD = 0.5;
function ground(c, a, b) {
  const X = (a + b) / 2, soil = place('soil', X), gr = place('grass', X), rd = place('road', X), top = x => -0.2 - noise(x * 0.8) * 0.1;
  c.fillStyle = soil; c.fillRect(a - 0.1, 0.3, b - a + 0.2, 9); for (const [y, d] of [[1.5, 0.12], [2.7, 0.24], [4.1, 0.36], [5.8, 0.46]]) { c.beginPath(); c.moveTo(a - 0.1, 9.3); for (let x = a - 0.1; x <= b + 0.15; x += 0.25) c.lineTo(x, y + noise(x * 0.22 + y * 7) * 0.7); c.lineTo(b + 0.15, 9.3); c.closePath(); fill(c, dark(soil, d)); }
  for (let i = Math.floor(a / 0.42) - 2; i < b / 0.42 + 2; i++) { const x = i * 0.42 + hash(i) * 0.4, y = 0.95 + hash(i + 31) * 5, s = 0.05 + hash(i + 17) * 0.13; const pts = []; for (let k = 0; k < 6; k++) { const A = k / 6 * TAU, q = s * (0.8 + hash(i * 6 + k) * 0.4); pts.push([x + Math.cos(A) * q, y + Math.sin(A) * q * 0.8]); } poly(c, pts); fo(c, mix(soil, '#c9b58f', 0.42 - y * 0.05), 0.02); }
  for (let i = Math.floor(a / 9) - 1; i < b / 9 + 1; i++) { const x = i * 9 + hash(i + 200) * 6, y = 1.6 + hash(i) * 0.6; if (hash(i + 55) < 0.45) { line(c, [[x, y], [x + 0.5, y + 0.12]], 0.1, OUT); line(c, [[x, y], [x + 0.5, y + 0.12]], 0.055, '#e8dcc0'); for (const [q, w] of [[0, 0], [0.5, 0.12]]) { circ(c, x + q, y + w - 0.04, 0.05); fo(c, '#e8dcc0', 0.02); circ(c, x + q, y + w + 0.04, 0.05); fo(c, '#e8dcc0', 0.02); } } }
  c.beginPath(); c.moveTo(a - 0.1, 0.75); for (let x = a - 0.1; x <= b + 0.15; x += 0.12) c.lineTo(x, top(x)); for (let x = b + 0.15; x >= a - 0.1; x -= 0.12) c.lineTo(x, 0.66 + noise(x * 3.1) * 0.16); c.closePath(); fo(c, gr, 0.04);
  c.beginPath(); for (let x = a - 0.1; x <= b + 0.15; x += 0.15) c[x === a - 0.1 ? 'moveTo' : 'lineTo'](x, -0.06 + noise(x * 1.7) * 0.05); for (let x = b + 0.15; x >= a - 0.1; x -= 0.15) c.lineTo(x, ROAD + noise(x * 1.3 + 50) * 0.06); c.closePath(); fill(c, rd);
  for (const y of [0.08, 0.36]) { c.beginPath(); for (let x = a - 0.1; x <= b + 0.15; x += 0.15) c[x === a - 0.1 ? 'moveTo' : 'lineTo'](x, y + noise(x * 0.9 + y * 30) * 0.05); c.lineWidth = 0.05; c.strokeStyle = dark(rd, 0.2); c.stroke(); }
  for (let i = Math.floor(a / 0.3) - 1; i < b / 0.3 + 1; i++) { const x = i * 0.3 + hash(i + 3) * 0.28, r = hash(i + 91); if (r < (X > LENGTH * 0.74 ? 0.14 : 0.35)) { ell(c, x, 0.02 + hash(i + 6) * 0.42, 0.04 + r * 0.08, 0.026 + r * 0.05); fo(c, light(rd, 0.25), 0.014); } }
  for (let i = Math.floor(a / 0.16) - 1; i < b / 0.16 + 1; i++) { const x = i * 0.16 + hash(i + 12) * 0.12, y = top(x) + 0.05, h = 0.1 + hash(i + 44) * 0.17; if (hash(i + 71) < 0.45) continue; const col = hash(i + 5) > 0.5 ? dark(gr, 0.12) : light(gr, 0.1); poly(c, [[x - 0.045, y], [x - 0.09, y - h * 0.75], [x - 0.015, y - h * 0.3], [x + 0.02, y - h], [x + 0.035, y - h * 0.3], [x + 0.1, y - h * 0.7], [x + 0.055, y]]); fo(c, col, 0.014); if (X < LENGTH * 0.3 && hash(i + 300) > 0.86) { line(c, [[x, y], [x + 0.03, y - h - 0.1]], 0.02, dark(gr, 0.3)); circ(c, x + 0.03, y - h - 0.12, 0.05); fo(c, ['#f2d24a', '#e86a5c', '#f4f0e6', '#a884d6'][i & 3], 0.014); } }
}
export const LAYERS = [{ id: 'mtn', p: 0.07, up: 4.3, down: 0.6, draw: mountains }, { id: 'far', p: 0.15, up: 2.4, down: 0.7, draw: farHills }, { id: 'hill', p: 0.3, up: 2.5, down: 0.7, draw: hills }, { id: 'near', p: 0.58, up: 5.6, down: 0.6, draw: near }];
export const deepSoil = X => dark(place('soil', X), 0.46);
export const GROUND = { id: 'ground', p: 1, up: 0.75, down: 7.5, draw: ground };

/** Tiles painted when first needed and kept while near. unit = css pixels per unit; res = canvas pixels per css pixel. */
export function createTiles() {
  const cache = new Map(); let stamp = 0;
  const get = (L, k, unit, res, size) => { const key = `${L.id}|${k}|${Math.round(unit * 10)}|${res}`; let t = cache.get(key); if (!t) { const cv = document.createElement('canvas'), w = size / unit; cv.width = Math.ceil(size * res) + 2; cv.height = Math.ceil((L.up + L.down) * unit * res); const c = cv.getContext('2d'); c.scale(unit * res, unit * res); c.translate(-k * w, L.up); L.draw(c, k * w, (k + 1) * w, L.p); t = { cv }; cache.set(key, t); } t.used = ++stamp; if (cache.size > 46) { let old = null; for (const [q, v] of cache) if (!old || v.used < old[1]) old = [q, v.used]; const o = cache.get(old[0]); o.cv.width = 0; cache.delete(old[0]); } return t.cv; };
  return { get, clear() { for (const t of cache.values()) t.cv.width = 0; cache.clear(); }, get size() { return cache.size; } };
}
/** The Great Peak: painted once, then cut along its crack into two halves. In units, foot at 0,0. */
export const PEAK = { w: 6.4, h: 6.1 };
const CRACK = [[0.05, -7], [0.05, -6.1], [-0.18, -5.3], [0.2, -4.6], [-0.12, -3.8], [0.26, -3.0], [-0.06, -2.2], [0.22, -1.4], [0.0, -0.6], [0.1, 0.8]];
export function paintPeak(unit, res) {
  const cv = () => { const e = document.createElement('canvas'); e.width = Math.ceil(PEAK.w * 2 * unit * res); e.height = Math.ceil((PEAK.h + 1) * unit * res); const c = e.getContext('2d'); c.scale(unit * res, unit * res); c.translate(PEAK.w, PEAK.h + 0.3); return [e, c]; };
  const [whole, c] = cv(); peakShape(c, -2.7, 3.6, 3.1, '#6f7c98', 71, 0.035, 0.4, 6); peakShape(c, 2.9, 3.2, 3.0, '#6f7c98', 72, 0.035, 0.36, 6); peakShape(c, 0.05, 6.1, 4.9, '#7886a2', 77, 0.045, 0.44, 9);
  const half = side => { const [e, d] = cv(); d.save(); poly(d, side < 0 ? [...CRACK, [-9, 0.8], [-9, -7]] : [...CRACK, [9, 0.8], [9, -7]]); d.clip(); d.setTransform(1, 0, 0, 1, 0, 0); d.drawImage(whole, 0, 0); d.restore(); const face = CRACK.slice(1).map(([x, y], i) => [x - side * -(0.3 + (i % 3) * 0.12), y + 0.1]); poly(d, [...CRACK.slice(1), ...face.reverse()]); fo(d, '#4a2f35', 0.03); line(d, CRACK.slice(1), 0.05, '#ffb14a'); return e; };
  return { whole, left: half(-1), right: half(1), crack: CRACK };
}
