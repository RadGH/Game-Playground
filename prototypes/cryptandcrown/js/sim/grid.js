// The ground people walk on: cells of half a metre, 0 = closed, 1 = open, 2 = closed but you see (and shoot) over it.
import { hyp } from './rng.js';
export const CELL = .5;
export class Grid {
  constructor(w, h, fill = 0) { this.w = w; this.h = h; this.c = new Uint8Array(w * h).fill(fill); }   // in cells
  at(x, y) { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.c[j * this.w + i]; }
  set(x, y, v) { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.c[j * this.w + i] = v; }
  rect(x, y, w, d, turn, v) { const c = Math.cos(turn), s = Math.sin(turn), R = hyp(w, d) / 2 + CELL; for (let b = -R; b <= R; b += CELL) for (let a = -R; a <= R; a += CELL) { const u = a * c + b * s, t = -a * s + b * c; if (Math.abs(u) <= w / 2 && Math.abs(t) <= d / 2) this.set(x + a, y + b, v); } }
  disc(x, y, r, v) { for (let b = -r; b <= r; b += CELL) for (let a = -r; a <= r; a += CELL) if (a * a + b * b <= r * r) this.set(x + a, y + b, v); }
  free(x, y, r) { if (this.at(x, y) !== 1) return false; for (let k = 0; k < 8; k++) if (this.at(x + Math.cos(k * Math.PI / 4) * r, y + Math.sin(k * Math.PI / 4) * r) !== 1) return false; return true; }
  // One step; slides along what is in the way
  step(u, dx, dy, r = Math.min(u.r ?? .4, .7)) {
    const n = Math.ceil(hyp(dx, dy) / .3) || 1; dx /= n; dy /= n; let moved = false;
    for (let i = 0; i < n; i++) { if (this.free(u.x + dx, u.y + dy, r)) { u.x += dx; u.y += dy; moved = true; continue; } const d = hyp(dx, dy), a = Math.atan2(dy, dx); let ok = false; for (const t of [.5, -.5, 1, -1, 1.35, -1.35]) { const c = Math.cos(t) * d, x = u.x + Math.cos(a + t) * c, y = u.y + Math.sin(a + t) * c; if (this.free(x, y, r)) { u.x = x; u.y = y; ok = moved = true; break; } } if (!ok) { if (!this.free(u.x, u.y, r)) this.unstick(u, r); break; } } return moved;
  }
  unstick(u, r = .4) { for (let d = CELL; d < 12; d += CELL) for (let k = 0; k < 16; k++) { const x = u.x + Math.cos(k * Math.PI / 8) * d, y = u.y + Math.sin(k * Math.PI / 8) * d; if (this.free(x, y, r)) { u.x = x; u.y = y; return true; } } return false; }
  spot(x, y, r = .4) { const u = { x, y }; if (!this.free(x, y, r)) this.unstick(u, r); return u; }
  sees(ax, ay, bx, by) { const d = hyp(bx - ax, by - ay), n = Math.ceil(d / .4); for (let i = 1; i < n; i++) if (!this.at(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; }
  clear(ax, ay, bx, by, r = .4) { const d = hyp(bx - ax, by - ay), n = Math.ceil(d / .4); for (let i = 1; i <= n; i++) if (!this.free(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, r)) return false; return true; }
  // Steps to a point for everything within `reach` metres: monsters walk down it. Cells of a metre, so it is cheap.
  field(x, y, reach = 34) {
    const S = 1, n = Math.ceil(reach * 2 / S) + 1, ox = Math.floor(x) - reach, oy = Math.floor(y) - reach, d = new Uint16Array(n * n).fill(65535), q = [], i0 = Math.floor((y - oy) / S) * n + Math.floor((x - ox) / S); d[i0] = 0; q.push(i0);
    for (let h = 0; h < q.length; h++) { const i = q[h], a = i % n, b = (i - a) / n; for (const [p, r, c] of [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]]) { const u = a + p, v = b + r; if (u < 0 || v < 0 || u >= n || v >= n) continue; const k = v * n + u, e = d[i] + c; if (e >= d[k]) continue; const X = ox + u + .5, Y = oy + v + .5; if (this.at(X - .25, Y - .25) !== 1 || this.at(X + .25, Y + .25) !== 1) continue; if (c === 14 && (this.at(ox + a + p + .5, oy + b + .5) !== 1 || this.at(ox + a + .5, oy + b + r + .5) !== 1)) continue; d[k] = e; q.push(k); } }
    return { ox, oy, n, d, x, y, at: (X, Y) => { const a = Math.floor(X - ox), b = Math.floor(Y - oy); return a < 0 || b < 0 || a >= n || b >= n ? 65535 : d[b * n + a]; } };
  }
  down(f, x, y) { let best = f.at(x, y), dir = null; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, v = f.at(x + Math.cos(a) * 1.05, y + Math.sin(a) * 1.05); if (v < best) { best = v; dir = a; } } return dir; }
  // A way from a to b as a few corners, or null. `max` = cells looked at
  path(ax, ay, bx, by, r = .4, max = 24000) {
    if (this.clear(ax, ay, bx, by, r)) return [[bx, by]]; const g = this.spot(bx, by, r), W = this.w, to = Math.floor(g.y / CELL) * W + Math.floor(g.x / CELL), from = Math.floor(ay / CELL) * W + Math.floor(ax / CELL), tx = to % W, ty = Math.floor(to / W); const cost = new Map([[from, 0]]), came = new Map(), heap = [[0, from]]; let n = 0, near = from, nd = Infinity;
    const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (a + 1 < heap.length && heap[a + 1][0] < heap[m][0]) m = a + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    while (heap.length && n++ < max) { const [, i] = pop(), x = i % W, y = (i - x) / W, h = hyp(x - tx, y - ty); if (h < nd) { nd = h; near = i; } if (i === to) break; const c0 = cost.get(i); for (const [p, q, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]) { const k = (y + q) * W + x + p; const X = (x + p + .5) * CELL, Y = (y + q + .5) * CELL; const fit = this.free(X, Y, r); if (!fit && !(hyp(X - ax, Y - ay) < 1.1 && this.at(X, Y) === 1)) continue; const e = c0 + c + (fit ? 0 : 8); /* next to a wall: out of the tight cells first */ if (e < (cost.get(k) ?? Infinity)) { cost.set(k, e); came.set(k, i); push([e + hyp(x + p - tx, y + q - ty), k]); } } }
    const pts = []; for (let i = near; i !== undefined && i !== from; i = came.get(i)) pts.push([(i % W + .5) * CELL, (Math.floor(i / W) + .5) * CELL]); pts.reverse(); if (!pts.length) return null; const out = []; let p = [ax, ay], k = 0; while (k < pts.length) { let j = Math.min(pts.length - 1, k + 60); while (j > k && !this.clear(...p, ...pts[j], r)) j -= Math.max(1, (j - k) >> 1); out.push(pts[j]); p = pts[j]; k = j + 1; } return out;
  }
}
