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
export function paintConcretePanel(ctx, w, h, { base = '#8f8b83', seed = 21 } = {}) {
  // FOUR panels down the picture (v: 4 × 5 m), each its own shade, so the freeway does not repeat every slab (R6:
  // darker, weathered — the old one was pale and flat)
  grain(ctx, w, h, base, { n: w * h / 7, spread: 26, size: 1.4, seed, alpha: 0.5 });
  const r = rng(seed + 1), ph = h / 4;
  for (let k = 0; k < 4; k++) {
    const y0 = k * ph;
    ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,250,240'},${0.015 + r() * 0.035})`; ctx.fillRect(0, y0, w, ph);
    // broom finish across the lane
    for (let y = y0; y < y0 + ph; y += 2 + r() * 2) { ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`; ctx.fillRect(0, y, w, 1); }
    // a stain, a patch or a crack now and then
    if (r() < 0.5) { ctx.fillStyle = `rgba(20,18,15,${0.08 + r() * 0.1})`; ctx.beginPath(); ctx.ellipse(w * (0.3 + r() * 0.4), y0 + ph * (0.2 + r() * 0.6), w * (0.05 + r() * 0.1), ph * (0.05 + r() * 0.12), r(), 0, 7); ctx.fill(); }
    if (r() < 0.35) { ctx.fillStyle = 'rgba(40,38,35,0.35)'; ctx.fillRect(w * (0.1 + r() * 0.5), y0 + ph * (0.3 + r() * 0.4), w * (0.15 + r() * 0.2), ph * (0.06 + r() * 0.1)); }
    wander(ctx, w, h, r, { x: w * (0.2 + r() * 0.6), y: y0 + ph * 0.1, len: 10 + r() * 14, step: w / 60, width: 1, color: 'rgba(20,20,20,0.5)', turn: 0.6 });
    // joints: sealed, dark, the panel's edge a little lighter
    ctx.fillStyle = 'rgba(22,21,19,0.9)'; ctx.fillRect(0, y0, w, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(0, y0 + 3, w, 1);
  }
  blotches(ctx, w, h, { n: 16, seed: seed + 3, dark: 0.12, light: 0.05, rmin: 0.1, rmax: 0.3 });
  // tyre wear: the wheel paths darker and polished (0.26 and 0.74 across the lane), a drip line in the middle
  for (const c of [0.26, 0.74]) { const g = ctx.createLinearGradient(w * (c - 0.13), 0, w * (c + 0.13), 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(25,23,20,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(w * (c - 0.13), 0, w * 0.26, h); }
  { const g = ctx.createLinearGradient(w * 0.42, 0, w * 0.58, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(15,14,12,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(w * 0.42, 0, w * 0.16, h); }
  ctx.fillStyle = 'rgba(22,21,19,0.9)'; ctx.fillRect(0, 0, 3, h);   // the longitudinal joint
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
  for (let i = 0; i < w * h / 14; i++) { const a = r(); ctx.fillStyle = `rgba(70,70,70,${a * a * 0.45})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 6; i++) { ctx.fillStyle = `rgba(90,90,90,${0.1 + r() * 0.2})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 2 + r() * w * 0.2, 3 + r() * 10, 0, 0, 7); ctx.fill(); }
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
  grain(ctx, w, h, '#b9b3a4', { n: w * h / 8, spread: 14, size: 1.2, seed: 801, alpha: 0.3 });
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

/**
 * The US town atlas (R6): a 4 × 4 grid of cells, each one repeatable piece of a building, painted in code.
 *   row 0: lap siding · brick · stucco · asphalt shingles          (2 × 2 m each, tinted by vertex colour)
 *   row 1: house window with shutters · front door · garage door · storefront bay
 *   row 2: awning stripes · sign band A · sign band B · sign band C
 *   row 3: sign band D · upper-floor window · parking stalls · concrete
 * `night` paints the emissive twin: lit glass where the day picture has glass, black elsewhere.
 */
export const TOWN_SIGNS = ['HARDWARE', 'DINER', 'PHARMACY', 'BAKERY', 'BOOKS', 'GROCERY', 'LAUNDRY', 'BARBER'];
export function paintTownAtlas(ctx, W, H, { night = false } = {}) {
  const C = W / 4, r = rng(777);
  const cell = (i, j, f) => { ctx.save(); ctx.translate(i * C, j * C); ctx.beginPath(); ctx.rect(0, 0, C, C); ctx.clip(); f(C); ctx.restore(); };
  const glassGrad = (x, y, w, h) => { const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h); g.addColorStop(0, '#9fb4c2'); g.addColorStop(0.35, '#4b6070'); g.addColorStop(1, '#1f2a33'); return g; };
  const litGrad = (x, y, w, h) => { const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#ffd99a'); g.addColorStop(1, '#e09a4a'); return g; };
  const sign = (word, bg, fg) => C2 => {
    if (night) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, C2, C2); ctx.fillStyle = fg; ctx.font = `700 ${C2 * 0.36}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(word, C2 / 2, C2 / 2 + 4, C2 * 0.92); return; }
    ctx.fillStyle = bg; ctx.fillRect(0, 0, C2, C2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, 0, C2, C2 * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, C2 * 0.88, C2, C2 * 0.12);
    ctx.fillStyle = fg; ctx.font = `700 ${C2 * 0.36}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(word, C2 / 2, C2 / 2 + 4, C2 * 0.92);
  };
  if (night) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  // ---------------------------------------------------------------- row 0: wall and roof materials
  if (!night) {
    cell(0, 0, c => { grain(ctx, c, c, '#eeeeea', { n: c * c / 6, spread: 10, size: 1.2, seed: 11, alpha: 0.3 }); for (let y = 0; y < c; y += c / 12) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, y + c / 12 - 3, c, 3); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, y, c, 1.5); } });
    cell(1, 0, c => { grain(ctx, c, c, '#a95f44', { n: c * c / 5, spread: 24, size: 1.4, seed: 12, alpha: 0.4 }); const bh = c / 26, bw = c / 8; for (let y = 0, k = 0; y < c; y += bh, k++) { for (let x = (k % 2) * bw / 2 - bw; x < c; x += bw) { ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,220,200'},${r() * 0.12})`; ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2); ctx.fillStyle = 'rgba(220,210,195,0.55)'; ctx.fillRect(x, y, 1.5, bh); } ctx.fillStyle = 'rgba(220,210,195,0.6)'; ctx.fillRect(0, y, c, 1.5); } });
    cell(2, 0, c => { grain(ctx, c, c, '#e4dccb', { n: c * c / 3, spread: 18, size: 1.6, seed: 13, alpha: 0.35 }); blotches(ctx, c, c, { n: 6, seed: 14, dark: 0.06, light: 0.04 }); });
    cell(3, 0, c => { grain(ctx, c, c, '#5c5650', { n: c * c / 3, spread: 30, size: 1.5, seed: 15, alpha: 0.45 }); for (let y = 0, k = 0; y < c; y += c / 10, k++) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + c / 10 - 2.5, c, 2.5); for (let x = (k % 2) * c / 12; x < c; x += c / 6) ctx.fillRect(x, y, 1.5, c / 10); } blotches(ctx, c, c, { n: 6, seed: 16, dark: 0.12, light: 0.05 }); });
  }
  // ---------------------------------------------------------------- row 1: windows and doors
  cell(0, 1, c => {   // a double-hung window with shutters, on siding
    if (!night) { ctx.fillStyle = '#eeeeea'; ctx.fillRect(0, 0, c, c); for (let y = 0; y < c; y += c / 12) { ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(0, y + c / 12 - 3, c, 3); } }
    const x = c * 0.27, y = c * 0.12, w = c * 0.46, h = c * 0.76;
    if (!night) { ctx.fillStyle = '#2f3e36'; ctx.fillRect(c * 0.06, y, c * 0.18, h); ctx.fillRect(c * 0.76, y, c * 0.18, h); for (const sx of [0.06, 0.76]) for (let k = 0; k < 9; k++) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(c * sx + 4, y + 8 + k * h / 9, c * 0.18 - 8, 2); } ctx.fillStyle = '#f7f6f2'; ctx.fillRect(x - 7, y - 7, w + 14, h + 16); }
    ctx.fillStyle = night ? litGrad(x, y, w, h) : glassGrad(x, y, w, h); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = night ? '#000' : '#f7f6f2'; ctx.fillRect(x, y + h / 2 - 3, w, 6); for (const k of [1, 2]) { ctx.fillRect(x + w * k / 3 - 1.5, y, 3, h); } ctx.fillRect(x, y + h / 4, w, 2); ctx.fillRect(x, y + h * 3 / 4, w, 2);
  });
  cell(1, 1, c => {   // a panelled front door with a frame and a glass transom
    if (!night) { ctx.fillStyle = '#f7f6f2'; ctx.fillRect(0, 0, c, c); ctx.fillStyle = '#7a2a22'; ctx.fillRect(c * 0.14, c * 0.2, c * 0.72, c * 0.8); ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (const [px, py] of [[0.22, 0.28], [0.54, 0.28], [0.22, 0.62], [0.54, 0.62]]) ctx.fillRect(c * px, c * py, c * 0.24, c * 0.28); ctx.fillStyle = '#d8b450'; ctx.beginPath(); ctx.arc(c * 0.76, c * 0.62, c * 0.025, 0, 7); ctx.fill(); }
    ctx.fillStyle = night ? litGrad(0, 0, c, c * 0.14) : glassGrad(c * 0.14, c * 0.04, c * 0.72, c * 0.12); ctx.fillRect(c * 0.14, c * 0.04, c * 0.72, c * 0.12);
  });
  if (!night) cell(2, 1, c => {   // a sectional garage door: four rows of raised panels
    ctx.fillStyle = '#f2f1ec'; ctx.fillRect(0, 0, c, c);
    for (let k = 0; k < 4; k++) { const y = k * c / 4; ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, y + c / 4 - 3, c, 3); for (let m = 0; m < 4; m++) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(m * c / 4 + 8, y + 10, c / 4 - 16, c / 4 - 22); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(m * c / 4 + 8, y + 10, c / 4 - 16, 2); } }
  });
  cell(3, 1, c => {   // a storefront bay: kick plate, big glass, mullions, transom
    if (!night) { ctx.fillStyle = '#2b2d30'; ctx.fillRect(0, 0, c, c); ctx.fillStyle = '#4a4d52'; ctx.fillRect(0, c * 0.84, c, c * 0.16); }
    ctx.fillStyle = night ? litGrad(0, 0, c, c) : glassGrad(c * 0.05, c * 0.06, c * 0.9, c * 0.76); ctx.fillRect(c * 0.05, c * 0.25, c * 0.9, c * 0.58); ctx.fillRect(c * 0.05, c * 0.06, c * 0.9, c * 0.15);
    if (!night) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(c * 0.1, c * 0.8); ctx.lineTo(c * 0.4, c * 0.25); ctx.lineTo(c * 0.55, c * 0.25); ctx.lineTo(c * 0.25, c * 0.8); ctx.fill(); ctx.fillStyle = 'rgba(30,30,30,0.45)'; for (let k = 0; k < 5; k++) ctx.fillRect(c * (0.12 + k * 0.16), c * 0.62, c * 0.1, c * 0.2); }
    ctx.fillStyle = night ? '#000' : '#3a3d42'; ctx.fillRect(c * 0.49, c * 0.06, c * 0.03, c * 0.78); ctx.fillRect(c * 0.05, c * 0.21, c * 0.9, c * 0.04);
  });
  // ---------------------------------------------------------------- row 2 + 3: awnings, signs, upper windows, lots
  if (!night) cell(0, 2, c => { for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#f1ece0' : '#2f6b4f'; ctx.fillRect(k * c / 8, 0, c / 8, c); } ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, c * 0.85, c, c * 0.15); });
  const SIGNC = [['#1d3b5c', '#f2e6c8'], ['#7a1f1f', '#f4efe2'], ['#20412f', '#f0e2b4'], ['#2b2b2b', '#f2c94c']];
  [[1, 2], [2, 2], [3, 2], [0, 3]].forEach(([i, j], k) => cell(i, j, sign(TOWN_SIGNS[k], SIGNC[k][0], SIGNC[k][1])));
  cell(1, 3, c => {   // an upper-floor window on brick / stucco (wall shows the tint)
    if (!night) { grain(ctx, c, c, '#a95f44', { n: c * c / 6, spread: 20, size: 1.3, seed: 17, alpha: 0.35 }); ctx.fillStyle = '#e8e2d6'; ctx.fillRect(c * 0.22, c * 0.14, c * 0.56, c * 0.7); ctx.fillRect(c * 0.18, c * 0.84, c * 0.64, c * 0.05); }
    ctx.fillStyle = night ? litGrad(0, 0, c, c) : glassGrad(c * 0.26, c * 0.18, c * 0.48, c * 0.62); ctx.fillRect(c * 0.26, c * 0.18, c * 0.48, c * 0.62);
    ctx.fillStyle = night ? '#000' : '#e8e2d6'; ctx.fillRect(c * 0.26, c * 0.47, c * 0.48, c * 0.03);
  });
  if (!night) cell(2, 3, c => { grain(ctx, c, c, '#3d3d3b', { n: c * c / 3, spread: 22, size: 1.4, seed: 18, alpha: 0.45 }); ctx.fillStyle = '#e9e7df'; ctx.fillRect(0, 0, 4, c); ctx.fillRect(c / 2 - 2, 0, 4, c); for (let k = 0; k < 6; k++) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(c * (0.25 + (k % 2) * 0.5), c * (0.3 + r() * 0.4), c * 0.08, c * 0.15, 0, 0, 7); ctx.fill(); } });
  if (!night) cell(3, 3, c => { grain(ctx, c, c, '#c4c0b6', { n: c * c / 3, spread: 16, size: 1.3, seed: 19, alpha: 0.35 }); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, c / 2, c, 2); ctx.fillRect(c / 2, 0, 2, c); blotches(ctx, c, c, { n: 5, seed: 20, dark: 0.08, light: 0.04 }); });
}

// ------------------------------------------------------------------------------------------- facades (footprints.js)
/** The facade atlas for buildings on real footprints: 4 × 4 cells, each ONE bay × ONE storey that the shader repeats
 *  (footprints.js FACADE gives the order). Walls are painted near white where the building's own tint colours them
 *  (siding, stucco, concrete), in their own colour where the material has one (brick, glass, metal, shingles).
 *  night: the lit-window twin (black, warm glass) for the emissive map. */
export function paintFacadeAtlas(ctx, W, H, { night = false } = {}) {
  const C = W / 4, r = rng(4242);
  const cell = (k, f) => { const i = k % 4, j = Math.floor(k / 4); ctx.save(); ctx.translate(i * C, j * C); ctx.beginPath(); ctx.rect(0, 0, C, C); ctx.clip(); f(C); ctx.restore(); };
  const glass = (x, y, w, h, tone = 0) => {
    if (night) { const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#ffe2a8'); g.addColorStop(1, '#e8a659'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); return; }
    const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h); g.addColorStop(0, tone ? '#a9bfcc' : '#8ea4b2'); g.addColorStop(0.45, '#4d6272'); g.addColorStop(1, '#26323c'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.moveTo(x + w * 0.1, y + h); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.75, y); ctx.lineTo(x + w * 0.3, y + h); ctx.fill();
  };
  const dark = () => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, C, C); };
  const siding = c => { grain(ctx, c, c, '#f1f0ea', { n: c * c / 6, spread: 8, size: 1.2, seed: 11, alpha: 0.25 }); for (let y = 0; y < c; y += c / 14) { ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(0, y + c / 14 - 2, c, 2); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, y, c, 1); } };
  const brick = c => { grain(ctx, c, c, '#a3573f', { n: c * c / 5, spread: 26, size: 1.3, seed: 12, alpha: 0.4 }); const bh = c / 30, bw = c / 9; for (let y = 0, k = 0; y < c; y += bh, k++) { for (let x = (k % 2) * bw / 2 - bw; x < c; x += bw) { ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,215,190'},${r() * 0.14})`; ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2); ctx.fillStyle = 'rgba(214,204,188,0.5)'; ctx.fillRect(x, y, 1.2, bh); } ctx.fillStyle = 'rgba(214,204,188,0.55)'; ctx.fillRect(0, y, c, 1.2); } };
  const stucco = c => { grain(ctx, c, c, '#ece6da', { n: c * c / 3, spread: 16, size: 1.5, seed: 13, alpha: 0.3 }); blotches(ctx, c, c, { n: 5, seed: 14, dark: 0.05, light: 0.04 }); };
  const concrete = c => { grain(ctx, c, c, '#e2e0da', { n: c * c / 3, spread: 18, size: 1.4, seed: 15, alpha: 0.32 }); blotches(ctx, c, c, { n: 6, seed: 16, dark: 0.07, light: 0.04 }); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, c - 3, c, 3); ctx.fillRect(c - 2, 0, 2, c); };
  // a double-hung window with trim (houses), centred in the bay
  const hung = (c, trim = '#fbfaf6', shutters = true) => {
    const x = c * 0.3, y = c * 0.2, w = c * 0.4, h = c * 0.5;
    if (!night) { if (shutters) { ctx.fillStyle = '#34443b'; ctx.fillRect(x - c * 0.13, y, c * 0.11, h); ctx.fillRect(x + w + c * 0.02, y, c * 0.11, h); } ctx.fillStyle = trim; ctx.fillRect(x - 6, y - 6, w + 12, h + 14); }
    glass(x, y, w, h); ctx.fillStyle = night ? '#000' : trim; ctx.fillRect(x, y + h / 2 - 3, w, 6); ctx.fillRect(x + w / 2 - 2, y, 4, h);
  };
  const door = (c, col = '#7a2a22') => { if (!night) { ctx.fillStyle = '#f8f6f0'; ctx.fillRect(c * 0.3, c * 0.24, c * 0.4, c * 0.76); ctx.fillStyle = col; ctx.fillRect(c * 0.35, c * 0.3, c * 0.3, c * 0.7); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(c * 0.39, c * 0.36, c * 0.09, c * 0.22); ctx.fillRect(c * 0.52, c * 0.36, c * 0.09, c * 0.22); ctx.fillStyle = '#d8b450'; ctx.beginPath(); ctx.arc(c * 0.6, c * 0.66, c * 0.018, 0, 7); ctx.fill(); } glass(c * 0.37, c * 0.31, c * 0.26, c * 0.05); };
  // 0 siding + window
  cell(0, c => { if (night) dark(); else siding(c); hung(c); });
  // 1 brick + tall window with a stone sill and lintel
  cell(1, c => { if (night) dark(); else brick(c); const x = c * 0.28, y = c * 0.16, w = c * 0.44, h = c * 0.58; if (!night) { ctx.fillStyle = '#d9d2c4'; ctx.fillRect(x - 8, y - 12, w + 16, 10); ctx.fillRect(x - 6, y + h, w + 12, 9); ctx.fillStyle = '#efece5'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); } glass(x, y, w, h, 1); ctx.fillStyle = night ? '#000' : '#efece5'; ctx.fillRect(x, y + h * 0.5 - 2, w, 4); ctx.fillRect(x + w / 2 - 2, y, 4, h); });
  // 2 stucco + a slider window
  cell(2, c => { if (night) dark(); else stucco(c); const x = c * 0.18, y = c * 0.26, w = c * 0.64, h = c * 0.4; if (!night) { ctx.fillStyle = '#cfc8bb'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10); } glass(x, y, w, h); ctx.fillStyle = night ? '#000' : '#cfc8bb'; ctx.fillRect(x + w / 2 - 2, y, 4, h); });
  // 3 a curtain-wall storey: glass between mullions, a spandrel band
  cell(3, c => { if (night) dark(); else { ctx.fillStyle = '#56636c'; ctx.fillRect(0, 0, c, c); } glass(0, c * 0.08, c, c * 0.72, 1); if (!night) { ctx.fillStyle = '#3b444b'; ctx.fillRect(0, c * 0.8, c, c * 0.2); ctx.fillStyle = '#8d979d'; ctx.fillRect(0, c * 0.8, c, 3); ctx.fillRect(c / 2 - 3, 0, 6, c); ctx.fillRect(0, 0, 6, c); } else { ctx.fillStyle = '#000'; ctx.fillRect(0, c * 0.8, c, c * 0.2); ctx.fillRect(c / 2 - 3, 0, 6, c); } });
  // 4 a storefront: kick plate, big glass, transom, a sign band at the top
  cell(4, c => { if (night) dark(); else { ctx.fillStyle = '#3a3c40'; ctx.fillRect(0, 0, c, c); } glass(c * 0.05, c * 0.34, c * 0.9, c * 0.52); glass(c * 0.05, c * 0.2, c * 0.9, c * 0.1); if (!night) { ctx.fillStyle = '#55595f'; ctx.fillRect(0, c * 0.88, c, c * 0.12); ctx.fillStyle = '#2b2d31'; ctx.fillRect(c * 0.49, c * 0.2, c * 0.025, c * 0.68); } const hue = Math.floor(r() * 360); ctx.fillStyle = night ? `hsl(${hue},70%,55%)` : `hsl(${hue},35%,32%)`; ctx.fillRect(0, 0, c, c * 0.16); if (!night) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, c * 0.14, c, 3); } });
  // 5 concrete with a ribbon window
  cell(5, c => { if (night) dark(); else concrete(c); glass(0, c * 0.3, c, c * 0.38, 1); if (!night) { ctx.fillStyle = '#c9c6be'; ctx.fillRect(c * 0.48, c * 0.3, c * 0.04, c * 0.38); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, c * 0.68, c, 4); } else { ctx.fillStyle = '#000'; ctx.fillRect(c * 0.48, c * 0.3, c * 0.04, c * 0.38); } });
  // 6 corrugated metal (industrial / barns)
  cell(6, c => { if (night) { dark(); return; } ctx.fillStyle = '#e8e8e4'; ctx.fillRect(0, 0, c, c); for (let x = 0; x < c; x += c / 24) { const g = ctx.createLinearGradient(x, 0, x + c / 24, 0); g.addColorStop(0, 'rgba(0,0,0,0.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.16)'); ctx.fillStyle = g; ctx.fillRect(x, 0, c / 24, c); } blotches(ctx, c, c, { n: 5, seed: 17, dark: 0.08, light: 0.03 }); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, c - 4, c, 4); });
  // 7 a roll-up door in metal siding
  cell(7, c => { if (night) { dark(); ctx.fillStyle = '#ffcf80'; ctx.fillRect(c * 0.44, c * 0.08, c * 0.12, c * 0.04); return; } ctx.fillStyle = '#e8e8e4'; ctx.fillRect(0, 0, c, c); for (let x = 0; x < c; x += c / 24) { ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(x, 0, 2, c); } ctx.fillStyle = '#9aa0a4'; ctx.fillRect(c * 0.14, c * 0.25, c * 0.72, c * 0.75); for (let y = c * 0.25; y < c; y += c / 22) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(c * 0.14, y, c * 0.72, 2); } ctx.fillStyle = '#e0b030'; ctx.fillRect(c * 0.12, c * 0.25, c * 0.02, c * 0.75); ctx.fillRect(c * 0.86, c * 0.25, c * 0.02, c * 0.75); });
  // 8 siding + front door; 9 brick + door; 10 stucco + door
  cell(8, c => { if (night) dark(); else siding(c); door(c, ['#7a2a22', '#2e4a5e', '#3d5a3a', '#1f2328'][Math.floor(r() * 4)]); });
  cell(9, c => { if (night) dark(); else brick(c); door(c, '#2a2f33'); });
  cell(10, c => { if (night) dark(); else stucco(c); door(c, '#6b4a2e'); });
  // 11 plain concrete
  cell(11, c => { if (night) dark(); else concrete(c); });
  // 12 roof shingles; 13 flat roof membrane with seams and gravel
  cell(12, c => { if (night) { dark(); return; } grain(ctx, c, c, '#8a8580', { n: c * c / 2.5, spread: 34, size: 1.5, seed: 18, alpha: 0.5 }); for (let y = 0, k = 0; y < c; y += c / 12, k++) { ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(0, y + c / 12 - 3, c, 3); for (let x = (k % 2) * c / 16; x < c; x += c / 8) ctx.fillRect(x, y, 2, c / 12); } });
  cell(13, c => { if (night) { dark(); return; } grain(ctx, c, c, '#a9a8a2', { n: c * c / 2, spread: 30, size: 1.6, seed: 19, alpha: 0.45 }); blotches(ctx, c, c, { n: 8, seed: 20, dark: 0.1, light: 0.05 }); ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < c; x += c / 4) ctx.fillRect(x, 0, 2, c); });
  // 14 an apartment bay: a slider door behind a balcony rail
  cell(14, c => { if (night) dark(); else stucco(c); glass(c * 0.2, c * 0.18, c * 0.6, c * 0.62); if (!night) { ctx.fillStyle = '#4a4d50'; ctx.fillRect(c * 0.08, c * 0.6, c * 0.84, c * 0.04); for (let x = c * 0.1; x < c * 0.92; x += c / 22) ctx.fillRect(x, c * 0.6, 3, c * 0.3); ctx.fillRect(c * 0.08, c * 0.88, c * 0.84, c * 0.04); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(c * 0.06, c * 0.92, c * 0.88, c * 0.08); } });
  // 15 stone with a tall arched window (churches, civic halls)
  cell(15, c => { if (!night) { grain(ctx, c, c, '#d8d0c0', { n: c * c / 3, spread: 22, size: 1.5, seed: 21, alpha: 0.35 }); for (let y = 0, k = 0; y < c; y += c / 10, k++) { ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(0, y, c, 2); for (let x = (k % 2) * c / 8; x < c; x += c / 4) ctx.fillRect(x, y, 2, c / 10); } } else dark(); const x = c * 0.34, w = c * 0.32, y = c * 0.14, h = c * 0.66; ctx.save(); ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.clip(); if (night) { ctx.fillStyle = '#ffd890'; ctx.fillRect(x, y, w, h); } else { glass(x, y, w, h); ctx.fillStyle = 'rgba(120,60,120,0.25)'; ctx.fillRect(x, y, w, h); } ctx.restore(); });
}
