// Mine Town: structures, the miner, carts and buckets, drawn as shapes in tile units (the caller moves to the tile's
// top-left corner and scales so one tile is 1). Vector drawing keeps them sharp at any zoom and on any screen, and the
// same functions paint the build tray's pictures.
import { ST } from '../sim/defs.js';

const C = { wood: '#8f5f37', woodD: '#5b3a20', woodL: '#b98550', iron: '#5c636d', ironD: '#30353c', ironL: '#939ba6', brass: '#c79c3e', brassL: '#f0d078', copper: '#c8743a', steel: '#9db0c0', steelD: '#5f7384',
  rope: '#c9b48a', red: '#c4402f', glass: 'rgba(170,225,235,0.55)', belt: '#2e3138', beltL: '#555a64', fire: '#ff9a2e', warn: '#e8b43a' };
const R = (ctx, x, y, w, h, f) => { ctx.fillStyle = f; ctx.fillRect(x, y, w, h); };
const RR = (ctx, x, y, w, h, r, f) => { ctx.fillStyle = f; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const circ = (ctx, x, y, r, f) => { ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
const line = (ctx, x0, y0, x1, y1, w, s) => { ctx.strokeStyle = s; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
const poly = (ctx, pts, f) => { ctx.fillStyle = f; ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? ctx.lineTo(pts[i], pts[i + 1]) : ctx.moveTo(pts[i], pts[i + 1])); ctx.closePath(); ctx.fill(); };
function wheel(ctx, x, y, r, a, rim = C.ironD, hub = C.ironL, spokes = 4) { circ(ctx, x, y, r, rim); circ(ctx, x, y, r * 0.72, 'rgba(0,0,0,0.35)'); ctx.strokeStyle = hub; ctx.lineWidth = r * 0.16; for (let i = 0; i < spokes; i++) { const b = a + i * Math.PI / spokes; ctx.beginPath(); ctx.moveTo(x - Math.cos(b) * r * 0.8, y - Math.sin(b) * r * 0.8); ctx.lineTo(x + Math.cos(b) * r * 0.8, y + Math.sin(b) * r * 0.8); ctx.stroke(); } circ(ctx, x, y, r * 0.2, hub); }

// ---- wall layer
export function drawLadder(ctx) { R(ctx, 0.27, 0, 0.07, 1, C.woodD); R(ctx, 0.66, 0, 0.07, 1, C.woodD); R(ctx, 0.285, 0, 0.03, 1, C.woodL); R(ctx, 0.675, 0, 0.03, 1, C.woodL); for (let y = 0.1; y < 1; y += 0.25) { R(ctx, 0.27, y, 0.46, 0.06, C.wood); R(ctx, 0.27, y, 0.46, 0.02, C.woodL); } }
export function drawProp(ctx) { R(ctx, 0.03, 0.1, 0.13, 0.9, C.woodD); R(ctx, 0.05, 0.1, 0.05, 0.9, C.wood); R(ctx, 0.84, 0.1, 0.13, 0.9, C.woodD); R(ctx, 0.86, 0.1, 0.05, 0.9, C.wood); R(ctx, 0, 0, 1, 0.13, C.woodD); R(ctx, 0, 0.015, 1, 0.05, C.woodL); poly(ctx, [0.16, 0.13, 0.34, 0.13, 0.16, 0.32], C.wood); poly(ctx, [0.84, 0.13, 0.66, 0.13, 0.84, 0.32], C.wood); }
export function drawLamp(ctx, kind, t, on = true) {
  if (kind === 1) { R(ctx, 0.47, 0.5, 0.06, 0.3, C.woodD); R(ctx, 0.42, 0.44, 0.16, 0.08, C.ironD); const f = 0.9 + Math.sin(t * 13) * 0.1 + Math.sin(t * 31) * 0.06; ctx.fillStyle = '#ff8a1e'; ctx.beginPath(); ctx.moveTo(0.5, 0.46); ctx.quadraticCurveTo(0.39, 0.38, 0.5, 0.46 - 0.3 * f); ctx.quadraticCurveTo(0.61, 0.38, 0.5, 0.46); ctx.fill(); ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.moveTo(0.5, 0.45); ctx.quadraticCurveTo(0.45, 0.39, 0.5, 0.45 - 0.16 * f); ctx.quadraticCurveTo(0.55, 0.39, 0.5, 0.45); ctx.fill(); }
  else if (kind === 2) { line(ctx, 0.5, 0.06, 0.5, 0.2, 0.025, C.ironD); ctx.strokeStyle = C.ironD; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0.5, 0.27, 0.09, Math.PI, 0); ctx.stroke(); poly(ctx, [0.36, 0.34, 0.64, 0.34, 0.58, 0.26, 0.42, 0.26], C.brass); RR(ctx, 0.39, 0.34, 0.22, 0.3, 0.03, '#f6c860'); RR(ctx, 0.42, 0.37, 0.16, 0.24, 0.03, '#ffe9a8'); circ(ctx, 0.5, 0.5, 0.045, '#fffbe0'); for (const x of [0.39, 0.5, 0.6]) R(ctx, x - 0.008, 0.34, 0.016, 0.3, C.ironD); R(ctx, 0.35, 0.63, 0.3, 0.055, C.brass); R(ctx, 0.4, 0.685, 0.2, 0.03, C.ironD); }
  else { line(ctx, 0.5, 0, 0.5, 0.26, 0.03, '#22252b'); RR(ctx, 0.4, 0.24, 0.2, 0.1, 0.03, C.ironD); circ(ctx, 0.5, 0.42, 0.11, on ? '#f4fbff' : '#56606c'); if (on) circ(ctx, 0.5, 0.42, 0.06, '#ffffff'); ctx.strokeStyle = C.ironD; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0.5, 0.42, 0.13, 0, Math.PI); ctx.stroke(); }
}
/** A drive line / cable: arms from a boss toward each joined side (l, r, u, d). */
export function drawWire(ctx, nb, electric, t) {
  const cx = 0.3, cy = 0.2, col = electric ? '#1d1f25' : C.ironD, hi = electric ? C.copper : C.ironL, w = electric ? 0.05 : 0.07;
  const arm = (x, y) => { line(ctx, cx, cy, x, y, w, col); line(ctx, cx, cy, x, y, w * 0.3, hi); };
  if (nb.l) arm(0, cy); if (nb.r) arm(1, cy); if (nb.u) arm(cx, 0); if (nb.d) arm(cx, 1);
  if (electric) { circ(ctx, cx, cy, 0.05, '#cfc8b4'); circ(ctx, cx, cy, 0.025, C.ironD); } else { circ(ctx, cx, cy, 0.075, C.ironD); ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 4); R(ctx, -0.06, -0.015, 0.12, 0.03, C.brass); R(ctx, -0.015, -0.06, 0.03, 0.12, C.brass); ctx.restore(); }
}
export function drawPipe(ctx, nb) {
  const cx = 0.76, cy = 0.68, w = 0.11; const arm = (x, y) => { line(ctx, cx, cy, x, y, w, '#2f5f5a'); line(ctx, cx, cy, x, y, w * 0.35, '#7fc0b4'); };
  ctx.lineCap = 'butt'; if (nb.l) arm(0, cy); if (nb.r) arm(1, cy); if (nb.u) arm(cx, 0); if (nb.d) arm(cx, 1);
  circ(ctx, cx, cy, 0.09, '#2f5f5a'); circ(ctx, cx, cy, 0.05, C.brass);
}

// ---- main structures
function beltBand(ctx, y, dir, t, speed) { R(ctx, 0, y, 1, 0.09, C.belt); const off = ((t * speed * dir) % 0.2 + 0.2) % 0.2; ctx.fillStyle = C.beltL; for (let x = off - 0.2; x < 1; x += 0.2) ctx.fillRect(Math.max(0, x), y + 0.012, Math.min(0.05, 1 - x), 0.066); R(ctx, 0, y, 1, 0.014, '#6a707c'); }
export function drawBelt(ctx, dir, t, speed, sorter = null) {
  R(ctx, 0, 0.86, 1, 0.06, C.ironD); R(ctx, 0.05, 0.92, 0.07, 0.08, C.ironD); R(ctx, 0.88, 0.92, 0.07, 0.08, C.ironD);
  wheel(ctx, 0.12, 0.84, 0.085, t * speed * dir * 8, C.ironD, C.ironL, 2); wheel(ctx, 0.88, 0.84, 0.085, t * speed * dir * 8, C.ironD, C.ironL, 2); wheel(ctx, 0.5, 0.85, 0.06, t * speed * dir * 8, C.ironD, C.ironL, 2);
  beltBand(ctx, 0.74, dir, t, speed);
  if (sorter) { R(ctx, 0.3, 0.6, 0.4, 0.14, C.ironD); for (let x = 0.33; x < 0.68; x += 0.08) R(ctx, x, 0.61, 0.03, 0.12, C.ironL); poly(ctx, [0.5, 0.3, 0.64, 0.44, 0.5, 0.58, 0.36, 0.44], sorter); ctx.strokeStyle = '#1b1d22'; ctx.lineWidth = 0.025; ctx.stroke(); poly(ctx, [0.42, 0.96, 0.58, 0.96, 0.5, 1.0], C.warn); }
}
export function drawChute(ctx, dir) { ctx.save(); if (dir < 0) { ctx.translate(1, 0); ctx.scale(-1, 1); } poly(ctx, [0, 0.02, 0.14, 0.02, 1, 0.86, 1, 1, 0.86, 1, 0, 0.16], C.woodD); poly(ctx, [0.02, 0.05, 0.1, 0.05, 0.98, 0.9, 0.9, 0.97], C.wood); line(ctx, 0.06, 0.05, 0.94, 0.93, 0.025, C.woodL); R(ctx, 0.3, 0.3, 0.05, 0.14, C.ironD); R(ctx, 0.62, 0.62, 0.05, 0.14, C.ironD); ctx.restore(); }
export function drawPlank(ctx) { R(ctx, 0, 0, 1, 0.15, C.woodD); R(ctx, 0, 0.01, 1, 0.06, C.wood); R(ctx, 0, 0.01, 1, 0.02, C.woodL); for (const x of [0.33, 0.66]) R(ctx, x, 0, 0.012, 0.15, 'rgba(0,0,0,0.35)'); for (const x of [0.08, 0.92]) circ(ctx, x, 0.05, 0.015, C.ironL); poly(ctx, [0, 0.15, 0.12, 0.15, 0, 0.3], C.woodD); poly(ctx, [1, 0.15, 0.88, 0.15, 1, 0.3], C.woodD); }
export function drawHopper(ctx, fill = 0) { poly(ctx, [0.04, 0.08, 0.96, 0.08, 0.68, 0.82, 0.32, 0.82], C.ironD); poly(ctx, [0.09, 0.12, 0.91, 0.12, 0.65, 0.78, 0.35, 0.78], C.iron); if (fill > 0) { const h = 0.12 + (1 - fill) * 0.6; poly(ctx, [0.09 + (h - 0.12) * 0.39, h, 0.91 - (h - 0.12) * 0.39, h, 0.65, 0.78, 0.35, 0.78], '#3b342c'); } R(ctx, 0.02, 0.05, 0.96, 0.07, C.ironL); R(ctx, 0.36, 0.8, 0.28, 0.2, C.ironD); R(ctx, 0.2, 0.42, 0.6, 0.035, C.ironL); for (const x of [0.12, 0.5, 0.88]) circ(ctx, x, 0.085, 0.018, C.brass); }
export function drawRail(ctx) { for (let x = 0.06; x < 1; x += 0.25) R(ctx, x, 0.94, 0.12, 0.06, C.woodD); R(ctx, 0, 0.89, 1, 0.05, C.ironD); R(ctx, 0, 0.89, 1, 0.018, C.ironL); }
export function drawTip(ctx, dir) { drawRail(ctx); ctx.save(); if (dir < 0) { ctx.translate(1, 0); ctx.scale(-1, 1); } poly(ctx, [0.55, 0.89, 0.86, 0.6, 0.98, 0.6, 0.98, 0.89], C.woodD); poly(ctx, [0.6, 0.87, 0.86, 0.63, 0.86, 0.87], C.wood); R(ctx, 0.84, 0.36, 0.14, 0.28, C.red); R(ctx, 0.84, 0.43, 0.14, 0.06, '#f3ead4'); R(ctx, 0.84, 0.54, 0.14, 0.06, '#f3ead4'); R(ctx, 0.88, 0.6, 0.06, 0.3, C.ironD); ctx.restore(); }
export function drawCart(ctx, load, cap, roll, lumpAt) {
  poly(ctx, [-0.42, -0.62, 0.42, -0.62, 0.34, -0.2, -0.34, -0.2], C.ironD); poly(ctx, [-0.38, -0.58, 0.38, -0.58, 0.31, -0.24, -0.31, -0.24], C.iron); R(ctx, -0.44, -0.65, 0.88, 0.06, C.ironL); R(ctx, -0.36, -0.42, 0.72, 0.03, C.ironD);
  const n = Math.min(7, Math.ceil(load.length / Math.max(1, cap) * 7)); for (let i = 0; i < n; i++) lumpAt(ctx, load[(i * 3) % load.length], -0.27 + (i % 4) * 0.18, -0.7 - Math.floor(i / 4) * 0.12, 0.24, i);
  R(ctx, -0.36, -0.2, 0.72, 0.05, C.ironD); wheel(ctx, -0.22, -0.11, 0.11, roll, C.ironD, C.ironL, 3); wheel(ctx, 0.22, -0.11, 0.11, roll, C.ironD, C.ironL, 3);
}
export function drawBeltLift(ctx, t, speed, top, dir) {
  R(ctx, 0.28, 0, 0.08, 1, C.ironD); R(ctx, 0.64, 0, 0.08, 1, C.ironD); R(ctx, 0.36, 0, 0.28, 1, C.belt);
  const off = ((-t * speed) % 0.25 + 0.25) % 0.25; for (let y = off - 0.25; y < 1; y += 0.25) { const yy = Math.max(0, y); poly(ctx, [0.37, yy + 0.1, 0.63, yy + 0.1, 0.6, yy + 0.17, 0.4, yy + 0.17], C.ironL); }
  if (top) { wheel(ctx, 0.5, 0.12, 0.16, t * speed * 6, C.ironD, C.brass, 3); poly(ctx, dir > 0 ? [0.64, 0.2, 1, 0.42, 1, 0.5, 0.64, 0.32] : [0.36, 0.2, 0, 0.42, 0, 0.5, 0.36, 0.32], C.iron); }
}
export function drawEngine(ctx, t, run, fuel) {
  R(ctx, 0.08, 0.9, 0.84, 0.1, C.ironD); RR(ctx, 0.06, 0.34, 0.6, 0.58, 0.12, '#2c2f36'); RR(ctx, 0.09, 0.37, 0.54, 0.2, 0.08, '#454a54'); for (const x of [0.2, 0.42]) R(ctx, x, 0.34, 0.04, 0.58, C.brass);
  RR(ctx, 0.12, 0.66, 0.2, 0.2, 0.03, '#17181c'); if (fuel > 0) { RR(ctx, 0.14, 0.68, 0.16, 0.16, 0.02, run ? '#ff8a1e' : '#a8480e'); if (run) RR(ctx, 0.17, 0.74, 0.1, 0.09, 0.02, '#ffe08a'); }
  R(ctx, 0.14, 0.02, 0.13, 0.34, C.ironD); R(ctx, 0.12, 0.02, 0.17, 0.05, C.ironL); circ(ctx, 0.52, 0.3, 0.05, C.brass); R(ctx, 0.505, 0.3, 0.03, 0.06, C.brass);
  const a = run ? t * 5 : 0.6; wheel(ctx, 0.76, 0.62, 0.22, a, C.ironD, C.red, 3); line(ctx, 0.5, 0.62, 0.76 + Math.cos(a) * 0.14, 0.62 + Math.sin(a) * 0.14, 0.035, C.steel); R(ctx, 0.44, 0.58, 0.12, 0.08, C.ironL);
}
export function drawGenerator(ctx, t, run, fuel) {
  R(ctx, 0.06, 0.9, 0.88, 0.1, C.ironD); RR(ctx, 0.08, 0.3, 0.84, 0.6, 0.2, C.steelD); RR(ctx, 0.12, 0.34, 0.76, 0.2, 0.1, C.steel);
  for (let x = 0.24; x < 0.8; x += 0.11) R(ctx, x, 0.32, 0.05, 0.56, C.copper); R(ctx, 0.08, 0.56, 0.84, 0.03, '#2a2f38');
  RR(ctx, 0.34, 0.12, 0.32, 0.2, 0.04, '#2a2f38'); circ(ctx, 0.44, 0.22, 0.045, run ? '#7dff9a' : fuel > 0 ? '#e8b43a' : '#c4402f'); R(ctx, 0.52, 0.17, 0.1, 0.03, C.steel); R(ctx, 0.52, 0.23, 0.1, 0.03, C.steel);
  wheel(ctx, 0.5, 0.72, 0.1, run ? t * 14 : 0, '#1b1e24', C.brassL, 3);
}
export function drawPump(ctx, t, run) {
  R(ctx, 0.1, 0.92, 0.8, 0.08, C.ironD); RR(ctx, 0.52, 0.4, 0.3, 0.52, 0.06, '#2f5f5a'); R(ctx, 0.52, 0.5, 0.3, 0.04, C.brass); R(ctx, 0.52, 0.78, 0.3, 0.04, C.brass);
  R(ctx, 0.2, 0.3, 0.07, 0.62, C.ironD); const a = run ? Math.sin(t * 5) * 0.28 : 0.15; ctx.save(); ctx.translate(0.235, 0.3); ctx.rotate(a); R(ctx, -0.16, -0.035, 0.62, 0.07, C.iron); circ(ctx, 0, 0, 0.05, C.brass); ctx.restore();
  line(ctx, 0.235 + Math.cos(a) * 0.43, 0.3 + Math.sin(a) * 0.43, 0.67, 0.42, 0.03, C.steel); wheel(ctx, 0.3, 0.76, 0.12, run ? t * 5 : 0, C.ironD, C.ironL, 3);
}
export function drawFan(ctx, t, run) { R(ctx, 0.44, 0.84, 0.12, 0.16, C.ironD); circ(ctx, 0.5, 0.5, 0.42, C.ironD); circ(ctx, 0.5, 0.5, 0.36, '#15171b'); ctx.save(); ctx.translate(0.5, 0.5); ctx.rotate(run ? t * 16 : 0.4); for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); poly(ctx, [0, 0, 0.32, -0.1, 0.34, 0.06], run ? 'rgba(170,180,195,0.75)' : C.ironL); } ctx.restore(); circ(ctx, 0.5, 0.5, 0.07, C.brass); ctx.strokeStyle = C.ironL; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.arc(0.5, 0.5, 0.42, 0, 6.3); ctx.stroke(); }
export function drawRig(ctx, t, run, dir) {
  line(ctx, 0.08, 1, 0.42, 0.04, 0.05, C.steelD); line(ctx, 0.92, 1, 0.58, 0.04, 0.05, C.steelD); for (const [y, w] of [[0.75, 0.3], [0.5, 0.2], [0.26, 0.12]]) line(ctx, 0.5 - w, y, 0.5 + w, y, 0.03, C.steel);
  line(ctx, 0.17, 0.75, 0.7, 0.5, 0.02, C.steelD); line(ctx, 0.83, 0.75, 0.3, 0.5, 0.02, C.steelD); R(ctx, 0.36, 0, 0.28, 0.08, C.ironD);
  R(ctx, 0.47, 0.08, 0.06, 0.92, C.ironL); if (run) { const off = (t * 2) % 0.2; for (let y = 0.1 + off; y < 1; y += 0.2) R(ctx, 0.47, y, 0.06, 0.05, C.ironD); }
  RR(ctx, dir > 0 ? 0.64 : 0.08, 0.72, 0.28, 0.26, 0.04, C.red); R(ctx, dir > 0 ? 0.66 : 0.1, 0.78, 0.24, 0.04, '#f3ead4');
}
export function drawBorer(ctx, dir, t, run) {
  ctx.save(); if (dir < 0) { ctx.translate(1, 0); ctx.scale(-1, 1); }
  RR(ctx, 0.02, 0.8, 0.7, 0.2, 0.09, '#1c1e23'); for (let x = 0.1; x < 0.68; x += 0.14) circ(ctx, x, 0.9, 0.055, C.ironL);
  RR(ctx, 0.04, 0.26, 0.62, 0.56, 0.08, C.warn); R(ctx, 0.04, 0.5, 0.62, 0.07, '#22252b'); RR(ctx, 0.12, 0.32, 0.22, 0.16, 0.03, C.glass); R(ctx, 0.42, 0.14, 0.08, 0.14, C.ironD);
  R(ctx, 0.64, 0.42, 0.12, 0.2, C.ironD); ctx.save(); ctx.translate(0.84, 0.52); circ(ctx, 0, 0, 0.36 * 0.5 + 0.18, C.ironD); ctx.rotate(run ? t * 9 : 0.3); for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); poly(ctx, [0.3, -0.07, 0.45, 0, 0.3, 0.07], C.steel); } circ(ctx, 0, 0, 0.26, C.iron); for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); R(ctx, 0.04, -0.03, 0.2, 0.06, C.ironL); } circ(ctx, 0, 0, 0.07, C.brass); ctx.restore();
  ctx.restore();
}
export function drawCooler(ctx, t, run) { RR(ctx, 0.1, 0.16, 0.8, 0.8, 0.08, C.steelD); for (let y = 0.24; y < 0.9; y += 0.11) R(ctx, 0.16, y, 0.68, 0.05, C.steel); circ(ctx, 0.5, 0.56, 0.2, run ? '#bfefff' : '#56606c'); if (run) { circ(ctx, 0.5, 0.56, 0.12, '#ffffff'); ctx.save(); ctx.translate(0.5, 0.56); ctx.rotate(t); ctx.strokeStyle = '#6fc4ea'; ctx.lineWidth = 0.025; for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-0.17, 0); ctx.lineTo(0.17, 0); ctx.stroke(); } ctx.restore(); } R(ctx, 0.3, 0.06, 0.4, 0.1, C.ironD); }
export function drawTube(ctx, t, run) { RR(ctx, 0.3, 0, 0.4, 0.74, 0.06, 'rgba(150,215,230,0.35)'); R(ctx, 0.34, 0, 0.05, 0.74, 'rgba(255,255,255,0.45)'); for (const y of [0.1, 0.4, 0.68]) R(ctx, 0.26, y, 0.48, 0.06, C.brass); poly(ctx, [0.08, 0.98, 0.92, 0.98, 0.7, 0.74, 0.3, 0.74], C.steelD); poly(ctx, [0.14, 0.95, 0.86, 0.95, 0.68, 0.78, 0.32, 0.78], C.steel); if (run) { const y = 0.7 - ((t * 1.6) % 1) * 0.7; circ(ctx, 0.5, y, 0.05, 'rgba(255,255,255,0.7)'); } }
export function drawCharge(ctx, fuse, t) { for (const x of [0.36, 0.47, 0.58]) RR(ctx, x, 0.5, 0.1, 0.46, 0.03, C.red); R(ctx, 0.33, 0.62, 0.38, 0.05, '#f3ead4'); R(ctx, 0.33, 0.8, 0.38, 0.05, '#f3ead4'); ctx.strokeStyle = '#3a3026'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(0.52, 0.5); ctx.quadraticCurveTo(0.56, 0.3, 0.7, 0.3 + (fuse / 3) * 0.02); ctx.stroke(); const s = 0.05 + Math.sin(t * 40) * 0.02; circ(ctx, 0.7, 0.3, s + 0.03, 'rgba(255,170,40,0.6)'); circ(ctx, 0.7, 0.3, s, '#fff2b0'); }
/** The head of a hoist: winch (timber), steam hoist (iron frame, big sheave), electric lift (steel housing). */
export function drawHoistHead(ctx, id, spin, dir) {
  if (id === ST.WINCH) { line(ctx, 0.06, 1, 0.34, 0.14, 0.09, C.woodD); line(ctx, 0.94, 1, 0.66, 0.14, 0.09, C.woodD); R(ctx, 0.2, 0.1, 0.6, 0.09, C.wood); R(ctx, 0.2, 0.1, 0.6, 0.03, C.woodL); wheel(ctx, 0.5, 0.42, 0.17, spin, C.woodD, C.woodL, 2); R(ctx, 0.34, 0.4, 0.32, 0.05, C.woodD); const a = spin; line(ctx, 0.5, 0.42, 0.5 + Math.cos(a) * 0.26, 0.42 + Math.sin(a) * 0.26, 0.035, C.ironL); circ(ctx, 0.5 + Math.cos(a) * 0.26, 0.42 + Math.sin(a) * 0.26, 0.035, C.ironD); }
  else if (id === ST.HOIST) { line(ctx, 0.04, 1, 0.38, 0.1, 0.08, C.ironD); line(ctx, 0.96, 1, 0.62, 0.1, 0.08, C.ironD); line(ctx, 0.15, 0.7, 0.85, 0.7, 0.04, C.iron); line(ctx, 0.26, 0.42, 0.74, 0.42, 0.04, C.iron); line(ctx, 0.15, 0.7, 0.74, 0.42, 0.025, C.iron); line(ctx, 0.85, 0.7, 0.26, 0.42, 0.025, C.iron); wheel(ctx, 0.5, 0.26, 0.24, spin, C.ironD, C.red, 4); R(ctx, 0.3, 0.02, 0.4, 0.06, C.ironD); }
  else { RR(ctx, 0.04, 0.04, 0.92, 0.5, 0.06, C.steelD); RR(ctx, 0.08, 0.08, 0.84, 0.18, 0.04, C.steel); wheel(ctx, 0.5, 0.36, 0.14, spin, '#1b1e24', C.brassL, 3); circ(ctx, 0.18, 0.4, 0.04, '#7dff9a'); R(ctx, 0.08, 0.54, 0.1, 0.46, C.steelD); R(ctx, 0.82, 0.54, 0.1, 0.46, C.steelD); }
  // the tipping spout toward its side
  poly(ctx, dir > 0 ? [0.82, 0.78, 1, 0.9, 1, 0.98, 0.82, 0.88] : [0.18, 0.78, 0, 0.9, 0, 0.98, 0.18, 0.88], id === ST.WINCH ? C.wood : C.iron);
}
/** The bucket or cage, origin at the top-left of the tile it hangs in. */
export function drawBucket(ctx, id, load, cap, lumpAt, rider) {
  if (id === ST.WINCH) { line(ctx, 0.5, 0, 0.3, 0.42, 0.02, C.rope); line(ctx, 0.5, 0, 0.7, 0.42, 0.02, C.rope); poly(ctx, [0.22, 0.42, 0.78, 0.42, 0.7, 0.96, 0.3, 0.96], C.woodD); poly(ctx, [0.26, 0.45, 0.74, 0.45, 0.67, 0.93, 0.33, 0.93], C.wood); R(ctx, 0.24, 0.55, 0.52, 0.04, C.ironD); R(ctx, 0.28, 0.8, 0.44, 0.04, C.ironD);
    const n = Math.min(4, Math.ceil(load.length / Math.max(1, cap) * 4)); for (let i = 0; i < n; i++) lumpAt(ctx, load[(i * 2) % load.length], 0.34 + i * 0.11, 0.38 - (i % 2) * 0.05, 0.22, i); }
  else { const steel = id === ST.LIFT; R(ctx, 0.06, 0.02, 0.88, 0.07, steel ? C.steelD : C.ironD); R(ctx, 0.06, 0.92, 0.88, 0.08, steel ? C.steelD : C.ironD); R(ctx, 0.06, 0.02, 0.06, 0.96, steel ? C.steel : C.iron); R(ctx, 0.88, 0.02, 0.06, 0.96, steel ? C.steel : C.iron);
    if (steel) { ctx.fillStyle = 'rgba(160,220,235,0.16)'; ctx.fillRect(0.12, 0.09, 0.76, 0.83); R(ctx, 0.12, 0.5, 0.76, 0.03, C.steelD); } else { ctx.strokeStyle = 'rgba(150,158,170,0.5)'; ctx.lineWidth = 0.012; for (let x = 0.22; x < 0.88; x += 0.11) { ctx.beginPath(); ctx.moveTo(x, 0.09); ctx.lineTo(x, 0.92); ctx.stroke(); } }
    const n = Math.min(6, Math.ceil(load.length / Math.max(1, cap) * 6)); if (!rider) for (let i = 0; i < n; i++) lumpAt(ctx, load[(i * 2) % load.length], 0.2 + (i % 4) * 0.19, 0.8 - Math.floor(i / 4) * 0.14, 0.24, i);
    else for (let i = 0; i < Math.min(2, n); i++) lumpAt(ctx, load[i], 0.16 + i * 0.6, 0.82, 0.2, i); }
}

// ---- the miner: feet at the origin, facing +x (the caller flips), one tile = 1, he is 0.9 tall
export function drawMiner(ctx, m, look) {
  const t = m.animT, a = m.anim; const sk = '#e2ab7e', coat = look.coat || '#2f6f8f', coatD = '#214f66', leg = '#4b4037', boot = '#2a221d', helm = look.helm || '#e8b43a';
  let bob = 0, la = 0, lb = 0, armF = 0.5, armB = -0.4, lean = 0, pick = -0.9, sit = 0;
  if (a === 'walk') { const s = Math.sin(t * 13); la = s * 0.6; lb = -s * 0.6; bob = Math.abs(Math.cos(t * 13)) * 0.02; armB = s * 0.5; armF = 0.5 - s * 0.25; }
  else if (a === 'idle' || a === 'ride') { bob = Math.sin(t * 2.4) * 0.012; armF = 0.35 + Math.sin(t * 2.4) * 0.05; armB = -0.15; }
  else if (a === 'dig') { const s = (t * 3.3) % 1, sw = s < 0.55 ? s / 0.55 : 1 - (s - 0.55) / 0.45; const d = m.digDir; lean = d === 2 ? 0.25 : d === 3 ? -0.2 : 0.12; const from = d === 3 ? -2.9 : d === 2 ? -1.2 : -2.2, to = d === 3 ? -1.9 : d === 2 ? 0.95 : -0.15; armF = from + (to - from) * sw * sw; pick = armF - 0.5; armB = armF * 0.5; la = 0.25; lb = -0.3; }
  else if (a === 'climb') { const s = Math.sin(t * 9); la = s * 0.5 + 0.2; lb = -s * 0.5 + 0.2; armF = -2.6 + s * 0.4; armB = -2.6 - s * 0.4; pick = 9; }
  else if (a === 'fall') { la = 0.5; lb = -0.4; armF = -2.4; armB = -2.7; lean = 0.1; }
  else if (a === 'swim') { const s = Math.sin(t * 6); la = s * 0.45; lb = -s * 0.45; armF = -1.4 + s * 0.6; armB = -1.4 - s * 0.6; lean = 0.25; pick = 9; }
  else if (a === 'daze') { sit = 1; armF = 1.0; armB = 0.9; la = 1.35; lb = 1.2; lean = -0.15; pick = 9; }
  const hip = -0.36 + sit * 0.22 - bob;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const limb = (x, y, ang, len, w, col, foot) => { const kx = x + Math.sin(ang) * len * 0.5, ky = y + Math.cos(ang) * len * 0.5, ex = kx + Math.sin(ang * 0.4) * len * 0.5, ey = ky + Math.cos(ang * 0.4) * len * 0.5; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.lineTo(ex, Math.min(ey, 0)); ctx.stroke(); if (foot) { ctx.fillStyle = boot; ctx.beginPath(); ctx.roundRect(ex - 0.035, Math.min(ey, 0) - 0.065, 0.14, 0.07, 0.025); ctx.fill(); } };
  // the bag on his back swells as it fills
  const fill = Math.min(1, m.bagW / Math.max(1, look.cap || 6));
  ctx.translate(0, 0); ctx.save(); ctx.translate(0, hip); ctx.rotate(lean);
  const arm = (ang, col, w) => { const sx = 0.0, sy = -0.27, ex = sx + Math.sin(ang) * 0.24, ey = sy + Math.cos(ang) * 0.24; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); circ(ctx, ex, ey, 0.035, sk); return [ex, ey]; };
  arm(armB, coatD, 0.075);
  ctx.restore();
  limb(-0.02, hip, lb, 0.36 - sit * 0.1, 0.085, '#3a312a', true);
  limb(0.02, hip, la, 0.36 - sit * 0.1, 0.09, leg, true);
  ctx.save(); ctx.translate(0, hip); ctx.rotate(lean);
  if (!look.folk) { RR(ctx, -0.2 - fill * 0.07, -0.3, 0.14 + fill * 0.07, 0.2 + fill * 0.08, 0.05, '#7a5a34'); R(ctx, -0.19 - fill * 0.07, -0.22, 0.12 + fill * 0.07, 0.02, '#4e3920'); }
  RR(ctx, -0.115, -0.33, 0.23, 0.35, 0.06, coat); R(ctx, -0.115, -0.05, 0.23, 0.04, '#3a312a'); R(ctx, -0.02, -0.31, 0.03, 0.27, coatD); circ(ctx, 0.05, -0.2, 0.012, C.brassL); circ(ctx, 0.05, -0.12, 0.012, C.brassL);
  // head and helmet with its lamp
  circ(ctx, 0.01, -0.43, 0.095, sk); R(ctx, 0.05, -0.45, 0.03, 0.025, '#3a2a20'); if (a === 'daze') { ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 0.012; ctx.beginPath(); ctx.moveTo(0.04, -0.46); ctx.lineTo(0.09, -0.42); ctx.moveTo(0.09, -0.46); ctx.lineTo(0.04, -0.42); ctx.stroke(); }
  ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.arc(0.02, -0.39, 0.085, 0.2, 2.6); ctx.fill();                    // a beard
  ctx.fillStyle = helm; ctx.beginPath(); ctx.arc(0.01, -0.46, 0.105, Math.PI, 0); ctx.closePath(); ctx.fill(); R(ctx, -0.11, -0.47, 0.25, 0.03, helm); R(ctx, -0.1, -0.5, 0.2, 0.012, 'rgba(255,255,255,0.35)');
  if (!look.folk) { RR(ctx, 0.07, -0.545, 0.06, 0.06, 0.012, '#30353c'); circ(ctx, 0.125, -0.515, 0.027, look.lampCol || '#ffe9a0'); }
  // the front arm and the pick
  const [hx, hy] = arm(armF, coat, 0.08);
  if (pick < 5 && !look.folk) { ctx.save(); ctx.translate(hx, hy); ctx.rotate(pick + 1.57); line(ctx, 0, 0.06, 0, -0.36, 0.035, C.wood); ctx.strokeStyle = look.pick || C.ironL; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.17, -0.3); ctx.quadraticCurveTo(0, -0.42, 0.17, -0.3); ctx.stroke(); ctx.restore(); }
  ctx.restore();
  if (a === 'daze') { for (let i = 0; i < 3; i++) { const b = t * 4 + i * 2.1; circ(ctx, Math.cos(b) * 0.18, -0.72 + Math.sin(b) * 0.05, 0.022, '#ffe08a'); } }
  ctx.restore();
}

/** One structure by its id (for the build tray pictures and the world). o: its state; env: { t, ratio, dir, lumpAt, filterCol }. */
export function drawStruct(ctx, id, o, env) {
  const { t, ratio = 1, dir = 1 } = env, run = ratio > 0.05;
  switch (id) {
    case ST.PLANK: return drawPlank(ctx);
    case ST.BELT: return drawBelt(ctx, dir, t, run ? env.speed ?? 2 : 0);
    case ST.SORTER: return drawBelt(ctx, dir, t, run ? env.speed ?? 2 : 0, env.filterCol || '#888');
    case ST.CHUTE: return drawChute(ctx, dir);
    case ST.HOPPER: return drawHopper(ctx, o ? o.w / 30 : 0);
    case ST.RAIL: return drawRail(ctx);
    case ST.TIP: return drawTip(ctx, dir);
    case ST.BELTLIFT: return drawBeltLift(ctx, t, run ? 1.6 : 0, env.top ?? true, dir);
    case ST.ENGINE: return drawEngine(ctx, t, !!(o && o.run), o ? o.fuel : 1);
    case ST.GENERATOR: return drawGenerator(ctx, t, !!(o && o.run), o ? o.fuel : 1);
    case ST.PUMP: return drawPump(ctx, t, run && (!o || /Pumping/.test(o.status)));
    case ST.FAN: return drawFan(ctx, t, run);
    case ST.RIG: return drawRig(ctx, t, run && (!o || o.status === 'Drilling'), dir);
    case ST.BORER: return drawBorer(ctx, dir, t, run && (!o || o.status === 'Tunnelling'));
    case ST.COOLER: return drawCooler(ctx, t, run);
    case ST.TUBE: return drawTube(ctx, t, run);
    case ST.CHARGE: return drawCharge(ctx, o ? o.fuse : 3, t);
    case ST.WINCH: case ST.HOIST: case ST.LIFT: return drawHoistHead(ctx, id, env.spin || 0, dir);
    default: return null;
  }
}
export const PAL = C;
