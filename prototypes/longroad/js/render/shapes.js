// The Long Road: the drawing hand. Same look as Dig and Haul: flat colour, chunky dark outlines, one light and one shade tone.
// Units are metres; y goes down, the road is y = 0.
export const OUT = '#14110d', TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const hash = n => { let t = Math.imul((n | 0) ^ 0x9E3779B9, 0x85EBCA6B); t ^= t >>> 13; t = Math.imul(t, 0xC2B2AE35); t ^= t >>> 16; return (t >>> 0) / 4294967296; };
export const noise = x => { const i = Math.floor(x), f = smooth(x - i); return lerp(hash(i), hash(i + 1), f); };
const parse = h => (h[0] === '#' ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : h.match(/[\d.]+/g).slice(0, 3).map(Number));
const mixes = new Map();
export function mix(a, b, t) { const k = `${a}${b}${Math.round(t * 100)}`; let v = mixes.get(k); if (!v) { const p = parse(a), q = parse(b); v = '#' + p.map((c, i) => Math.round(clamp(lerp(c, q[i], t), 0, 255)).toString(16).padStart(2, '0')).join(''); if (mixes.size > 4000) mixes.clear(); mixes.set(k, v); } return v; }
export const dark = (c, t = 0.25) => mix(c, '#0d0a14', t), light = (c, t = 0.2) => mix(c, '#fff4d8', t);
export const rgba = (c, a) => { const p = parse(c); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
export const poly = (c, p) => { c.beginPath(); for (let i = 0; i < p.length; i++) c[i ? 'lineTo' : 'moveTo'](p[i][0], p[i][1]); c.closePath(); };
/** A soft closed shape through points. */
export const blob = (c, p) => { const n = p.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(p[n - 1], p[0]); c.beginPath(); c.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const e = m(p[i], p[(i + 1) % n]); c.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); } c.closePath(); };
export const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); };
export const ell = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU); };
export const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
export const fo = (c, fill, lw = 0.035) => { c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke(); } };
export const fill = (c, f) => { c.fillStyle = f; c.fill(); };
export const line = (c, pts, w, col, cap = 'round') => { c.beginPath(); for (let i = 0; i < pts.length; i++) c[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = cap; c.lineJoin = 'round'; c.stroke(); };
/** Fill the current path, shade the inside with paint(), then outline it: the shade can never spill out. */
export const shaded = (c, path, base, paint, lw = 0.035) => { path(); fill(c, base); c.save(); path(); c.clip(); paint(); c.restore(); path(); c.lineWidth = lw; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke(); };
/** A limb of parts: outline first, then the parts, so joints have no seams. segs = [[x0,y0,x1,y1,width,colour]…] */
export function limb(c, segs, o = 0.03) { for (const s of segs) line(c, [[s[0], s[1]], [s[2], s[3]]], s[4] + o * 2, OUT); for (const s of segs) line(c, [[s[0], s[1]], [s[2], s[3]]], s[4], s[5]); }
/** Two bones from a to b; bend says which side the knee or elbow goes. Returns [joint, end]. */
export function ik(ax, ay, bx, by, l1, l2, bend) { let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1e-6; const m = (l1 + l2) * 0.999; if (d > m) { dx *= m / d; dy *= m / d; d = m; } const lo = Math.abs(l1 - l2) * 1.001; const q = Math.max(d, lo), a = Math.acos(clamp((l1 * l1 + q * q - l2 * l2) / (2 * l1 * q), -1, 1)), t = Math.atan2(dy, dx) + a * bend; return [[ax + Math.cos(t) * l1, ay + Math.sin(t) * l1], [ax + dx, ay + dy]]; }
/** Where a foot is in a walk (ph 0..1): planted and sliding back at walking speed for `stand` of the time, then swung forward. */
export function step(ph, reach, lift, stand = 0.6) { ph -= Math.floor(ph); if (ph < stand) return [lerp(reach, -reach, ph / stand), 0]; const s = (ph - stand) / (1 - stand); return [lerp(-reach, reach, smooth(s)), -Math.sin(s * Math.PI) * lift]; }
/** How fast the walk turns over at a speed, so planted feet never slide. */
export const cadence = (speed, reach, stand = 0.6) => speed * stand / (2 * reach);
