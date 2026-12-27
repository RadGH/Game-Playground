// Road Kit — every texture painted in code on a canvas (lessons rule 77: nothing untextured, no image files).
// Painters take (ctx, w, h). Sizes and what one repeat covers are noted per painter; meshes.js sets the UVs to match.
import { rng, makeCanvas } from '../../transitkit/js/paint.js';
export { rng, makeCanvas };

function grain(ctx, w, h, base, { n = 20000, spread = 30, size = 1.6, seed = 1, alpha = 0.5 } = {}) {
  const r = rng(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const d = (r() - 0.5) * 2 * spread, s = size * (0.4 + r() * 1.2);
    ctx.fillStyle = d > 0 ? `rgba(255,255,255,${alpha * d / spread})` : `rgba(0,0,0,${alpha * -d / spread})`;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}
/** Soft blotches (large scale variation). */
function blotches(ctx, w, h, { n = 40, seed = 3, dark = 0.12, light = 0.06, rmin = 0.04, rmax = 0.16 } = {}) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = (rmin + r() * (rmax - rmin)) * w, isDark = r() < 0.6;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, isDark ? `rgba(0,0,0,${dark})` : `rgba(255,255,255,${light})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
}
/** A wandering line (cracks, tar snakes), wrapped at the tile edges. */
function wander(ctx, w, h, r, { x, y, len, step, width, color, turn = 0.6 }) {
  let a = r() * Math.PI * 2;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
    let px = x, py = y, aa = a;
    const rr = rng(Math.floor(x * 7 + y * 13));
    ctx.beginPath(); ctx.moveTo(px + ox, py + oy);
    for (let k = 0; k < len; k++) { aa += (rr() - 0.5) * turn; px += Math.cos(aa) * step; py += Math.sin(aa) * step; ctx.lineTo(px + ox, py + oy); }
    ctx.stroke();
  }
}

/** Asphalt: one repeat = 12 m × 12 m (world UV). Aggregate grain, soft weathering, hairline cracks, a few tar snakes. */
export function paintAsphalt(ctx, w, h, { base = '#47484a', seed = 11 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 9, spread: 34, size: 1.5, seed, alpha: 0.55 });
  // aggregate: light stones showing through the binder
  const r = rng(seed + 1);
  for (let i = 0; i < w * h / 60; i++) { const v = 120 + r() * 70; ctx.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.25 + r() * 0.35})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
  blotches(ctx, w, h, { n: 26, seed: seed + 2, dark: 0.16, light: 0.07 });
  // hairline cracks
  for (let i = 0; i < 9; i++) wander(ctx, w, h, r, { x: r() * w, y: r() * h, len: 14 + r() * 26, step: w / 90, width: 1.1, color: 'rgba(12,12,13,0.55)', turn: 0.9 });
  // tar snakes: sealed cracks, darker and glossy-looking
  for (let i = 0; i < 4; i++) wander(ctx, w, h, r, { x: r() * w, y: r() * h, len: 30 + r() * 40, step: w / 70, width: w / 220, color: 'rgba(18,18,20,0.85)', turn: 0.5 });
}

/** Freeway concrete: one lane wide (3.7 m, u 0..1) × 5 m long (v 0..1), joints on the edges, broom texture across. */
export function paintConcretePanel(ctx, w, h, { base = '#a9a59b', seed = 21 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 8, spread: 24, size: 1.4, seed, alpha: 0.45 });
  const r = rng(seed + 1);
  // broom finish: fine lines across the lane
  for (let y = 0; y < h; y += 2 + r() * 2) { ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`; ctx.fillRect(0, y, w, 1); }
  blotches(ctx, w, h, { n: 10, seed: seed + 3, dark: 0.1, light: 0.06, rmin: 0.1, rmax: 0.3 });
  // tyre polish along the wheel paths (lane-relative: 0.26 and 0.74 across)
  for (const c of [0.26, 0.74]) { const g = ctx.createLinearGradient(w * (c - 0.12), 0, w * (c + 0.12), 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(30,28,25,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(w * (c - 0.12), 0, w * 0.24, h); }
  // joints (sealed, dark) and a corner crack now and then
  ctx.fillStyle = 'rgba(25,24,22,0.8)'; ctx.fillRect(0, 0, w, 3); ctx.fillRect(0, 0, 3, h);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, 3, w, 1); ctx.fillRect(3, 0, 1, h);
  wander(ctx, w, h, r, { x: w * 0.8, y: h * 0.1, len: 18, step: w / 60, width: 1, color: 'rgba(20,20,20,0.5)', turn: 0.6 });
}

/** Sidewalk: one 1.5 m slab (u, v 0..1) with tooled joints, brushed. */
export function paintSidewalk(ctx, w, h, { base = '#b8b3a8', seed = 31 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 6, spread: 22, size: 1.3, seed, alpha: 0.4 });
  blotches(ctx, w, h, { n: 8, seed: seed + 1, dark: 0.08, light: 0.08, rmin: 0.15, rmax: 0.4 });
  ctx.fillStyle = 'rgba(40,38,34,0.55)'; ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, 0, 2, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 2, w, 2); ctx.fillRect(2, 0, 2, h);
  // the tooled border inside each slab
  ctx.strokeStyle = 'rgba(0,0,0,0.07)'; ctx.lineWidth = 2; ctx.strokeRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88);
  const r = rng(seed + 2);
  for (let i = 0; i < 3; i++) { ctx.fillStyle = `rgba(30,25,20,${0.05 + r() * 0.08})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 3 + r() * 8, 2 + r() * 6, r() * 3, 0, 7); ctx.fill(); }
}

/** Curb and gutter concrete (u along 2 m, v across). */
export function paintCurb(ctx, w, h, { base = '#c4c0b6', seed = 41 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 5, spread: 22, size: 1.2, seed, alpha: 0.4 });
  blotches(ctx, w, h, { n: 6, seed: seed + 1, dark: 0.12, light: 0.05, rmin: 0.2, rmax: 0.5 });
  ctx.fillStyle = 'rgba(30,30,30,0.45)'; ctx.fillRect(0, 0, 2, h);       // a joint every 2 m
  const g = ctx.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(50,45,35,0.35)'); g.addColorStop(0.4, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);                            // grime along the low edge
}

/** Grass verge / median (world UV, 6 m). */
export function paintGrass(ctx, w, h, { base = '#5f7f3e', seed = 51 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 3, spread: 40, size: 1.8, seed, alpha: 0.5 });
  const r = rng(seed + 1);
  for (let i = 0; i < w * h / 30; i++) { const g = 90 + r() * 70; ctx.fillStyle = `rgba(${g * 0.6},${g},${g * 0.35},0.5)`; ctx.fillRect(r() * w, r() * h, 1, 2 + r() * 4); }
  blotches(ctx, w, h, { n: 14, seed: seed + 2, dark: 0.12, light: 0.08 });
  for (let i = 0; i < 12; i++) { ctx.fillStyle = `rgba(${140 + r() * 40},${120 + r() * 30},70,0.25)`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 4 + r() * 10, 3 + r() * 8, r() * 3, 0, 7); ctx.fill(); }
}
/** Gravel (world UV, 6 m). */
export function paintGravel(ctx, w, h, { base = '#8d8676', seed = 61 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 3, spread: 44, size: 2.2, seed, alpha: 0.6 });
  const r = rng(seed + 1);
  for (let i = 0; i < w * h / 25; i++) { const v = 100 + r() * 110; ctx.fillStyle = `rgba(${v},${v - 6},${v - 18},0.7)`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 1 + r() * 2.2, 1 + r() * 1.6, r() * 3, 0, 7); ctx.fill(); }
  blotches(ctx, w, h, { n: 16, seed: seed + 2, dark: 0.12, light: 0.06 });
}
/** Dirt road (world UV, 8 m): packed earth, ruts are vertex colour. */
export function paintDirt(ctx, w, h, { base = '#8a6f4e', seed = 71 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 3, spread: 36, size: 2, seed, alpha: 0.5 });
  const r = rng(seed + 1);
  for (let i = 0; i < w * h / 70; i++) { const v = 120 + r() * 60; ctx.fillStyle = `rgba(${v},${v * 0.85},${v * 0.6},0.6)`; ctx.fillRect(r() * w, r() * h, 1.5, 1.5); }
  blotches(ctx, w, h, { n: 20, seed: seed + 2, dark: 0.18, light: 0.08 });
  for (let i = 0; i < 6; i++) wander(ctx, w, h, r, { x: r() * w, y: r() * h, len: 20, step: w / 60, width: 2, color: 'rgba(60,45,30,0.35)', turn: 0.8 });
}
/** Bridge deck / pier / abutment concrete (u along 4 m, v up 4 m), form-board lines + stains. */
export function paintDeck(ctx, w, h, { base = '#a7a49c', seed = 81 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 6, spread: 22, size: 1.4, seed, alpha: 0.45 });
  for (let y = 0; y < h; y += h / 8) { ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(0, y, w, 1.5); }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, 1.5, h);
  const r = rng(seed + 1);
  // water streaks down from the top
  for (let i = 0; i < 18; i++) { const x = r() * w, g = ctx.createLinearGradient(0, 0, 0, h * (0.3 + r() * 0.6)); g.addColorStop(0, 'rgba(40,38,30,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x, 0, 2 + r() * 6, h); }
  blotches(ctx, w, h, { n: 8, seed: seed + 2, dark: 0.1, light: 0.06 });
}
/** Painted steel (girders, guard rail posts). */
export function paintSteelPlate(ctx, w, h, { base = '#6e7a80', seed = 91 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 5, spread: 18, size: 1.2, seed, alpha: 0.35 });
  blotches(ctx, w, h, { n: 10, seed: seed + 1, dark: 0.15, light: 0.08 });
  const r = rng(seed + 2);
  for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(110,60,30,${0.15 + r() * 0.2})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 2 + r() * 6, 1 + r() * 3, 0, 0, 7); ctx.fill(); }
}
/** Galvanised guard rail (W-beam): along u, the beam's two humps across v. */
export function paintGalv(ctx, w, h) {
  grain(ctx, w, h, '#a9b0b3', { n: w * h / 4, spread: 26, size: 1.2, seed: 95, alpha: 0.4 });
  for (const [y0, y1, a] of [[0.05, 0.3, 0.22], [0.55, 0.8, 0.22], [0.4, 0.48, -0.15]]) { ctx.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; ctx.fillRect(0, h * y0, w, h * (y1 - y0)); }
  blotches(ctx, w, h, { n: 6, seed: 96, dark: 0.15, light: 0.05 });
}
/** Road paint wear mask: white with worn speckles and thin spots (u across, v along 3 m). */
export function paintPaintMask(ctx, w, h) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
  const r = rng(101);
  for (let i = 0; i < w * h / 10; i++) { const a = r(); ctx.fillStyle = `rgba(70,70,70,${a * a * 0.9})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(90,90,90,${0.2 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 2 + r() * w * 0.3, 3 + r() * 14, 0, 0, 7); ctx.fill(); }
  // tyre wear across the middle of a lane line
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,0.0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

/**
 * Road decals atlas: 4 × 4 cells, alpha. 0 patch (square), 1 patch (long utility cut), 2 patch (round, old), 3 crack seal
 * web, 4 crack seal line, 5 manhole cover, 6 storm drain grate (curb inlet), 7 oil stain, 8 pothole fill, 9 skid marks,
 * 10 water valve, 11 survey mark / small cover, 12 school "SCHOOL" text, 13 "ONLY" text, 14 "XING", 15 "STOP".
 */
export const DECAL = { patch: 0, cut: 1, roundPatch: 2, crackWeb: 3, crackLine: 4, manhole: 5, drain: 6, oil: 7, pothole: 8, skid: 9, valve: 10, small: 11, SCHOOL: 12, ONLY: 13, XING: 14, STOP: 15 };
export function paintDecals(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  const cw = w / 4, ch = h / 4, r = rng(201);
  const cell = (k, fn) => { ctx.save(); ctx.translate((k % 4) * cw, Math.floor(k / 4) * ch); ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip(); fn(); ctx.restore(); };
  const patch = (x, y, ww, hh, shade, edge) => {
    ctx.fillStyle = shade; ctx.fillRect(x, y, ww, hh);
    for (let i = 0; i < ww * hh / 14; i++) { const v = r(); ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.4})` : `rgba(255,255,255,${(v - 0.5) * 0.25})`; ctx.fillRect(x + r() * ww, y + r() * hh, 1.5, 1.5); }
    ctx.strokeStyle = edge; ctx.lineWidth = 3; ctx.strokeRect(x, y, ww, hh);
  };
  cell(0, () => patch(cw * 0.08, ch * 0.08, cw * 0.84, ch * 0.84, 'rgba(34,35,37,0.92)', 'rgba(15,15,15,0.9)'));
  cell(1, () => patch(cw * 0.36, ch * 0.02, cw * 0.28, ch * 0.96, 'rgba(40,41,43,0.9)', 'rgba(15,15,15,0.9)'));
  cell(2, () => { ctx.fillStyle = 'rgba(60,60,62,0.8)'; ctx.beginPath(); ctx.ellipse(cw / 2, ch / 2, cw * 0.4, ch * 0.34, 0.4, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(20,20,20,0.7)'; ctx.lineWidth = 3; ctx.stroke(); });
  cell(3, () => { for (let i = 0; i < 6; i++) wander(ctx, cw * 3, ch * 3, r, { x: cw * (0.2 + r() * 0.6), y: ch * (0.2 + r() * 0.6), len: 12, step: cw / 22, width: 4, color: 'rgba(16,16,18,0.85)', turn: 1.2 }); });
  cell(4, () => wander(ctx, cw * 3, ch * 3, r, { x: cw * 0.5, y: 2, len: 40, step: ch / 38, width: 5, color: 'rgba(16,16,18,0.85)', turn: 0.35 }));
  cell(5, () => {
    const cx = cw / 2, cy = ch / 2, R = cw * 0.42;
    ctx.fillStyle = 'rgba(28,28,28,0.95)'; ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 2, cx, cy, R); g.addColorStop(0, '#6c6860'); g.addColorStop(1, '#3c3a36');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.7)'; ctx.lineWidth = 3;
    for (let k = -4; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(cx - R * 0.8, cy + k * R * 0.17); ctx.lineTo(cx + R * 0.8, cy + k * R * 0.17); ctx.stroke(); }
    for (let k = -4; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(cx + k * R * 0.17, cy - R * 0.8); ctx.lineTo(cx + k * R * 0.17, cy + R * 0.8); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(120,70,40,0.5)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R - 3, 0, 7); ctx.stroke();
  });
  cell(6, () => {
    ctx.fillStyle = 'rgba(25,25,25,0.95)'; ctx.fillRect(cw * 0.1, ch * 0.3, cw * 0.8, ch * 0.4);
    ctx.fillStyle = '#4a4740';
    for (let i = 0; i < 9; i++) ctx.fillRect(cw * 0.13 + i * cw * 0.083, ch * 0.33, cw * 0.05, ch * 0.34);
    ctx.fillStyle = 'rgba(80,60,40,0.4)'; ctx.fillRect(cw * 0.1, ch * 0.62, cw * 0.8, ch * 0.08);
  });
  cell(7, () => { for (let i = 0; i < 4; i++) { const g = ctx.createRadialGradient(cw / 2 + (r() - 0.5) * 40, ch / 2 + (r() - 0.5) * 50, 0, cw / 2, ch / 2, cw * 0.35); g.addColorStop(0, 'rgba(10,10,12,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch); } });
  cell(8, () => { ctx.fillStyle = 'rgba(30,30,32,0.9)'; ctx.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, rr = cw * (0.22 + r() * 0.12); ctx.lineTo(cw / 2 + Math.cos(a) * rr, ch / 2 + Math.sin(a) * rr); } ctx.fill(); });
  cell(9, () => { for (const x of [0.3, 0.7]) { const g = ctx.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(10,10,10,0.5)'); g.addColorStop(1, 'rgba(10,10,10,0.15)'); ctx.fillStyle = g; ctx.fillRect(cw * x - 6, 0, 12, ch); } });
  cell(10, () => { ctx.fillStyle = 'rgba(30,30,30,0.95)'; ctx.beginPath(); ctx.arc(cw / 2, ch / 2, cw * 0.16, 0, 7); ctx.fill(); ctx.fillStyle = '#5d5a52'; ctx.beginPath(); ctx.arc(cw / 2, ch / 2, cw * 0.13, 0, 7); ctx.fill(); });
  cell(11, () => { ctx.fillStyle = 'rgba(30,30,30,0.95)'; ctx.fillRect(cw * 0.3, ch * 0.3, cw * 0.4, ch * 0.4); ctx.fillStyle = '#5f5b53'; ctx.fillRect(cw * 0.33, ch * 0.33, cw * 0.34, ch * 0.34); });
  const word = (k, text) => cell(k, () => { ctx.fillStyle = '#fff'; ctx.font = `bold ${ch * 0.62}px Arial Narrow, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.save(); ctx.translate(cw / 2, ch / 2); ctx.scale(0.55, 1.6); ctx.fillText(text, 0, 0); ctx.restore(); });
  word(12, 'SCHOOL'); word(13, 'ONLY'); word(14, 'XING'); word(15, 'STOP');
}

/** Ground for the demo (world UV, 8 m). */
export function paintField(ctx, w, h) {
  grain(ctx, w, h, '#ffffff', { n: w * h / 2.5, spread: 60, size: 1.8, seed: 301, alpha: 0.35 });
  const r = rng(302);
  for (let i = 0; i < w * h / 25; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '40,60,20' : '200,210,150'},0.25)`; ctx.fillRect(r() * w, r() * h, 1, 2 + r() * 4); }
  blotches(ctx, w, h, { n: 20, seed: 303, dark: 0.14, light: 0.1 });
}

/** A house / shop facade (u across one bay of 4 m, v one storey of 3.2 m): wall, window, sill. */
export function paintFacade(ctx, w, h, { wall = '#c8b8a0', trim = '#efe8dc', glass = '#3d4c58', seed = 401, brick = false } = {}) {
  grain(ctx, w, h, wall, { n: w * h / 5, spread: 20, size: 1.3, seed, alpha: 0.35 });
  if (brick) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < h; y += 6) { ctx.fillRect(0, y, w, 1); for (let x = (y / 6) % 2 ? 0 : 8; x < w; x += 16) ctx.fillRect(x, y, 1, 6); } }
  const wx = w * 0.28, ww = w * 0.44, wy = h * 0.28, wh = h * 0.46;
  ctx.fillStyle = trim; ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 10);
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#8fa6b4'); g.addColorStop(0.45, glass); g.addColorStop(1, '#2a343c');
  ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = trim; ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); ctx.fillRect(wx, wy + wh * 0.45, ww, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(wx - 4, wy + wh + 6, ww + 8, 3);
  blotches(ctx, w, h, { n: 5, seed: seed + 1, dark: 0.1, light: 0.05, rmin: 0.2, rmax: 0.4 });
}
/** Lit windows for night (emissive map): same layout as paintFacade. */
export function paintFacadeNight(ctx, w, h, { seed = 0 } = {}) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  const wx = w * 0.28, ww = w * 0.44, wy = h * 0.28, wh = h * 0.46;
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#ffcf87'); g.addColorStop(1, '#d58a3c');
  ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = '#000'; ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); ctx.fillRect(wx, wy + wh * 0.45, ww, 3);
}
export function paintRoofing(ctx, w, h, { base = '#5b4f48', seed = 501 } = {}) {
  grain(ctx, w, h, base, { n: w * h / 4, spread: 26, size: 1.5, seed, alpha: 0.4 });
  for (let y = 0; y < h; y += 8) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, y, w, 1.5); for (let x = (y / 8) % 2 ? 0 : 10; x < w; x += 20) ctx.fillRect(x, y, 1, 8); }
  blotches(ctx, w, h, { n: 8, seed: seed + 1, dark: 0.12, light: 0.06 });
}
/** Leaves for code trees: clumps of leaf shapes with light and shade, on alpha. */
export function paintLeaves(ctx, w, h, { base = [62, 98, 40], seed = 601 } = {}) {
  ctx.fillStyle = 'rgb(38,62,26)'; ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 900; i++) {
    const x = r() * w, y = r() * h, s = 5 + r() * 9, a = r() * 6.28, sh = 0.6 + r() * 0.6;
    const [R, G, B] = base;
    ctx.fillStyle = `rgb(${Math.round(R * sh)},${Math.round(G * sh)},${Math.round(B * sh)})`;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.45, 0, 0, 7); ctx.fill(); ctx.restore();
  }
}
/** Bark (u around, v up). */
export function paintBark(ctx, w, h) {
  grain(ctx, w, h, '#5a4a3c', { n: w * h / 4, spread: 30, size: 1.5, seed: 701, alpha: 0.5 });
  const r = rng(702);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(20,14,10,0.5)'; const x = r() * w; ctx.fillRect(x, 0, 1.5 + r() * 2, h); }
}

/** Tunnel wall tiles (1.2 m repeat): cream glazed tiles, grout, road grime low down. */
export function paintTiles(ctx, w, h) {
  grain(ctx, w, h, '#d8d2c2', { n: w * h / 8, spread: 14, size: 1.2, seed: 801, alpha: 0.3 });
  const n = 8, cw = w / n;
  for (let i = 0; i <= n; i++) { ctx.fillStyle = 'rgba(60,55,45,0.45)'; ctx.fillRect(i * cw - 1, 0, 2, h); ctx.fillRect(0, i * (h / n) - 1, w, 2); }
  const r = rng(802);
  for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(70,60,45,${0.05 + r() * 0.12})`; ctx.fillRect(Math.floor(r() * n) * cw, Math.floor(r() * n) * (h / n), cw, h / n); }
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(40,35,30,0.35)'); g.addColorStop(0.25, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
/** Sound wall: tall precast panels with a fluted face (u across 4 m, v up 4.5 m). */
export function paintSoundWall(ctx, w, h) {
  grain(ctx, w, h, '#a59d8c', { n: w * h / 6, spread: 22, size: 1.4, seed: 811, alpha: 0.4 });
  for (let x = 0; x < w; x += w / 16) { ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(x, 0, w / 48, h); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x + w / 48, 0, w / 64, h); }
  ctx.fillStyle = 'rgba(30,28,25,0.6)'; ctx.fillRect(0, 0, 3, h);
  ctx.fillStyle = 'rgba(60,55,45,0.25)'; ctx.fillRect(0, h * 0.9, w, h * 0.1);
  blotches(ctx, w, h, { n: 10, seed: 812, dark: 0.12, light: 0.05 });
}
