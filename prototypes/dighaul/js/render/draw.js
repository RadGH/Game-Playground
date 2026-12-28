// Dig and Haul: the machinery, drawn as chunky outlined shapes in tile units (the caller scales the canvas so that
// 1 = one tile). Everything that moves in the game moves here: belt treads and rollers, lift chains and wheels,
// drill heads, tracks, thruster flames. One look for the whole rig: dark steel, yellow working parts, cyan signal.
import { P, HQ, G } from '../sim/defs.js';

export const OUT = '#14110d';
const STEEL = '#4b5460', STEEL_L = '#7c8794', STEEL_D = '#2b3038', YEL = '#f2b233', YEL_D = '#b97a14', RUB = '#1c1e22';
function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const fo = (ctx, fill, lw = 0.035) => { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.stroke(); };
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.closePath(); };
const circ = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); };
const seg = (ctx, x0, y0, x1, y1, w, col) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.stroke(); };
function wheel(ctx, x, y, r, a, col = STEEL_L) { circ(ctx, x, y, r); fo(ctx, col, 0.025); circ(ctx, x, y, r * 0.35); ctx.fillStyle = OUT; ctx.fill(); seg(ctx, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, 0.02, OUT); }

/** A belt tile (also the bed of a sorter or splitter). phase: how far the tread has run, in tiles. */
export function belt(ctx, x, y, o) {
  const { dir = 1, phase = 0, endL = true, endR = true, burnt = false, dead = false } = o;
  for (const lx of [0.14, 0.86]) { ctx.fillStyle = STEEL_D; ctx.fillRect(x + lx - 0.03, y + 0.9, 0.06, 0.1); }
  rr(ctx, x - (endL ? 0 : 0.02), y + 0.74, 1 + (endL ? 0 : 0.02) + (endR ? 0 : 0.02), 0.2, 0.06); fo(ctx, burnt ? '#1a1512' : STEEL);
  ctx.fillStyle = burnt ? '#2a1c12' : YEL; ctx.fillRect(x + 0.04, y + 0.885, 0.92, 0.035);
  const a = phase * 12 * dir; for (const rx of [1 / 6, 0.5, 5 / 6]) wheel(ctx, x + rx, y + 0.83, 0.065, a);
  // the tread: a dark band with cleats that run
  rr(ctx, x - (endL ? 0.01 : 0.03), y + 0.667, 1 + (endL ? 0.01 : 0.03) + (endR ? 0.01 : 0.03), 0.085, endL || endR ? 0.04 : 0); fo(ctx, burnt ? '#0f0c0a' : RUB, 0.028);
  if (!burnt) { ctx.strokeStyle = dead ? '#4a4d55' : '#8d939c'; ctx.lineWidth = 0.022; ctx.lineCap = 'butt'; const off = (((phase * dir) % (1 / 6)) + 1 / 6) % (1 / 6); ctx.beginPath(); for (let k = -1; k < 7; k++) { const cx = x + k / 6 + off; if (cx < x + 0.02 || cx > x + 0.98) continue; ctx.moveTo(cx, y + 0.68); ctx.lineTo(cx + 0.03 * dir, y + 0.74); } ctx.stroke();
    ctx.fillStyle = dead ? '#b44' : '#2a2416'; poly(ctx, dir > 0 ? [[x + 0.44, y + 0.955], [x + 0.56, y + 0.975], [x + 0.44, y + 0.995]] : [[x + 0.56, y + 0.955], [x + 0.44, y + 0.975], [x + 0.56, y + 0.995]]); ctx.fill(); }
  else { ctx.fillStyle = '#ff7a1e'; for (const [ex, ey] of [[0.2, 0.7], [0.55, 0.72], [0.8, 0.69], [0.35, 0.8]]) { circ(ctx, x + ex, y + ey, 0.018); ctx.fill(); } }
}
/** A platform: a plank floor across the TOP of its tile, level with the ground beside it (report #340), on a short
 *  truss. The machine and lumps stand on it; what is under it shows below the truss. */
export function deck(ctx, x, y) {
  ctx.strokeStyle = STEEL_D; ctx.lineWidth = 0.04; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x, y + 0.1); for (let k = 0; k <= 4; k++) ctx.lineTo(x + k / 4, y + (k % 2 ? 0.29 : 0.1)); ctx.stroke();
  seg(ctx, x + 0.02, y + 0.29, x + 0.98, y + 0.29, 0.035, STEEL_D);
  rr(ctx, x - 0.01, y, 1.02, 0.11, 0.02); fo(ctx, '#8a7a5c');
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x + 0.02, y + 0.013, 0.96, 0.02);
  ctx.fillStyle = OUT; for (const bx of [0.08, 0.36, 0.64, 0.92]) { circ(ctx, x + bx, y + 0.058, 0.014); ctx.fill(); }
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.012; for (const bx of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.moveTo(x + bx, y + 0.003); ctx.lineTo(x + bx, y + 0.108); ctx.stroke(); }
}
export function chute(ctx, x, y, o) {
  const d = o.dir || 1; ctx.save(); ctx.translate(x + 0.5, y); ctx.scale(d, 1);
  seg(ctx, 0.05, 0.75, 0.05, 1, 0.05, STEEL_D); seg(ctx, -0.36, 0.42, -0.36, 1, 0.05, STEEL_D);
  poly(ctx, [[-0.5, 0.09], [-0.42, 0.09], [0.46, 0.97], [0.46, 1], [0.2, 1], [-0.5, 0.3]]); fo(ctx, '#6f7a88');
  seg(ctx, -0.46, 0.15, 0.4, 0.99, 0.03, '#aab4c0');
  ctx.fillStyle = YEL; poly(ctx, [[-0.5, 0.3], [-0.5, 0.36], [0.14, 1], [0.2, 1]]); ctx.fill();
  ctx.fillStyle = OUT; for (const k of [0.2, 0.5, 0.8]) { circ(ctx, -0.46 + k * 0.82, 0.25 + k * 0.8, 0.015); ctx.fill(); }
  ctx.restore();
}
export function hopper(ctx, x, y, o) {
  const { fill = 0, rate = 1, col = null } = o;
  poly(ctx, [[x + 0.02, y + 0.36], [x + 0.98, y + 0.36], [x + 0.7, y + 0.9], [x + 0.3, y + 0.9]]); fo(ctx, '#5b6674');
  ctx.fillStyle = 'rgba(255,255,255,.1)'; poly(ctx, [[x + 0.08, y + 0.4], [x + 0.3, y + 0.4], [x + 0.42, y + 0.86], [x + 0.34, y + 0.86]]); ctx.fill();
  rr(ctx, x - 0.02, y + 0.3, 1.04, 0.1, 0.03); fo(ctx, YEL);
  ctx.fillStyle = OUT; for (let k = 0; k < 6; k++) { poly(ctx, [[x + 0.04 + k * 0.17, y + 0.31], [x + 0.1 + k * 0.17, y + 0.31], [x + 0.06 + k * 0.17, y + 0.39], [x + 0 + k * 0.17, y + 0.39]]); ctx.fill(); }
  rr(ctx, x + 0.42, y + 0.46, 0.16, 0.36, 0.03); fo(ctx, '#15181d', 0.025);
  if (fill > 0) { ctx.fillStyle = col || YEL; const h = 0.32 * Math.min(1, fill); ctx.fillRect(x + 0.44, y + 0.8 - h, 0.12, h); }
  rr(ctx, x + 0.3, y + 0.88, 0.4, 0.1, 0.02); fo(ctx, STEEL_D, 0.028);
  circ(ctx, x + 0.5, y + 0.93, 0.03); ctx.fillStyle = rate === 0 ? '#ff5a4a' : rate === 1 ? '#ffc04a' : '#6ee68a'; ctx.fill();
}
/** One tile of a lift's frame. Buckets and the chain are drawn by liftRun (they move). */
export function liftFrame(ctx, x, y, o) {
  const { boot = false, head = false, dir = 1 } = o;
  ctx.fillStyle = 'rgba(16,18,24,.72)'; ctx.fillRect(x + 0.14, y, 0.72, 1);
  for (const px of [0.07, 0.81]) { rr(ctx, x + px, y - 0.01, 0.12, 1.02, 0.02); fo(ctx, STEEL, 0.03); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x + px + 0.015, y, 0.025, 1); }
  ctx.strokeStyle = STEEL_D; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.moveTo(x + 0.19, y + 0.04); ctx.lineTo(x + 0.81, y + 0.5); ctx.lineTo(x + 0.19, y + 0.96); ctx.stroke();
  if (boot) { ctx.beginPath(); ctx.arc(x + 0.5, y + 0.62, 0.36, 0.15, Math.PI - 0.15); ctx.lineWidth = 0.07; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 0.04; ctx.strokeStyle = YEL; ctx.stroke(); }
  if (head) { poly(ctx, dir > 0 ? [[x + 0.5, y + 0.02], [x + 1.04, y + 0.2], [x + 1.04, y + 0.34], [x + 0.5, y + 0.3]] : [[x + 0.5, y + 0.02], [x - 0.04, y + 0.2], [x - 0.04, y + 0.34], [x + 0.5, y + 0.3]]); fo(ctx, YEL); rr(ctx, x + 0.05, y - 0.06, 0.9, 0.1, 0.03); fo(ctx, STEEL); }
}
/** Where a belt, chute or tube feeds a lift from the side (report #342): a yellow hopper lip on that side of the frame. side: -1 left, 1 right. */
export function liftMouth(ctx, x, y, side) {
  const ex = side > 0 ? x + 1 : x, ix = side > 0 ? x + 0.72 : x + 0.28;
  poly(ctx, [[ex, y + 0.44], [ix, y + 0.56], [ix, y + 0.74], [ex, y + 0.74]]); fo(ctx, '#15181d', 0.03);
  poly(ctx, [[ex, y + 0.4], [ex - side * 0.06, y + 0.4], [ix, y + 0.53], [ix, y + 0.58], [ex, y + 0.47]]); fo(ctx, YEL, 0.025);
}
/** The moving part of a lift: its chain, top and bottom wheels and the buckets with what they carry. */
export function liftRun(ctx, x, yBoot, len, ph, dir, buckets, lump, state, t) {
  const top = yBoot - len + 1, run = state === 'run', a = run ? t * 6 : 0;
  ctx.setLineDash([0.07, 0.05]); ctx.lineDashOffset = run ? (ph % 1) * 0.12 * 4 : 0; seg(ctx, x + 0.5, top + 0.18, x + 0.5, yBoot + 0.6, 0.035, '#9aa3ad'); ctx.setLineDash([]);
  wheel(ctx, x + 0.5, top + 0.2, 0.17, a, STEEL_L); wheel(ctx, x + 0.5, yBoot + 0.62, 0.13, a, STEEL_L);
  for (let k = 0; k < len; k++) {
    const by = yBoot - k - Math.min(1, ph) + 0.55, tip = k === len - 1 ? Math.max(0, Math.min(1, (ph - 0.55) / 0.45)) : 0;
    ctx.save(); ctx.translate(x + 0.5, by); if (tip) ctx.rotate(dir * tip * 1.25);
    const kinds = buckets[k] || [];
    kinds.forEach((kd, i) => lump(ctx, kd, -0.12 + i * 0.12 - (kinds.length - 1) * 0.02, -0.2 - (i % 2) * 0.05, 0.3));
    poly(ctx, [[-0.26, -0.16], [0.26, -0.16], [0.19, 0.15], [-0.19, 0.15]]); fo(ctx, YEL, 0.032);
    ctx.fillStyle = YEL_D; poly(ctx, [[-0.2, 0.06], [0.2, 0.06], [0.19, 0.15], [-0.19, 0.15]]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(-0.22, -0.14, 0.44, 0.03);
    ctx.restore();
  }
  if (state === 'blocked' || state === 'nosignal') { circ(ctx, x + 0.5, top + 0.2, 0.07); ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ff5a4a' : '#5a1a14'; ctx.fill(); }
}
export function relay(ctx, x, y, o) {
  rr(ctx, x + 0.26, y + 0.88, 0.48, 0.12, 0.03); fo(ctx, STEEL);
  poly(ctx, [[x + 0.44, y + 0.9], [x + 0.56, y + 0.9], [x + 0.53, y + 0.2], [x + 0.47, y + 0.2]]); fo(ctx, STEEL_L, 0.03);
  seg(ctx, x + 0.3, y + 0.9, x + 0.48, y + 0.5, 0.025, STEEL_D); seg(ctx, x + 0.7, y + 0.9, x + 0.52, y + 0.5, 0.025, STEEL_D);
  for (const [w, yy] of [[0.26, 0.42], [0.18, 0.3]]) seg(ctx, x + 0.5 - w, y + yy, x + 0.5 + w, y + yy, 0.035, OUT);
  ctx.beginPath(); ctx.arc(x + 0.5, y + 0.2, 0.17, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = 0.05; ctx.strokeStyle = OUT; ctx.stroke(); ctx.lineWidth = 0.028; ctx.strokeStyle = o.on ? '#7fe9ff' : '#666'; ctx.stroke();
  circ(ctx, x + 0.5, y + 0.17, 0.05); fo(ctx, o.on ? '#7fe9ff' : '#803030', 0.025);
}
export function sorterBox(ctx, x, y, o) {
  const split = o.id === P.splitter;
  rr(ctx, x + 0.2, y + 0.26, 0.6, 0.44, 0.06); fo(ctx, split ? '#c06f2c' : '#2f8a94');
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + 0.24, y + 0.3, 0.52, 0.05);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.045; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  if (split) { ctx.moveTo(x + 0.34, y + 0.46); ctx.lineTo(x + 0.66, y + 0.46); ctx.moveTo(x + 0.5, y + 0.46); ctx.lineTo(x + 0.5, y + 0.62); }
  else { ctx.moveTo(x + 0.5, y + 0.4); ctx.lineTo(x + 0.5, y + 0.62); ctx.moveTo(x + 0.41, y + 0.54); ctx.lineTo(x + 0.5, y + 0.63); ctx.lineTo(x + 0.59, y + 0.54); }
  ctx.stroke();
  ctx.fillStyle = STEEL_D; ctx.fillRect(x + 0.38, y + 0.94, 0.24, 0.06);
}
/** A tube tile: a glass pipe from where lumps come in to where they go out. ins: the sides (0-3) other tubes feed it from. */
export function tube(ctx, x, y, o, lump) {
  const V = [[1, 0], [0, 1], [-1, 0], [0, -1]], cx = x + 0.5, cy = y + 0.5, out = V[o.dir], ins = o.ins && o.ins.length ? o.ins : [(o.dir + 2) % 4];
  const arms = [[out[0], out[1]], ...ins.map(i => V[i])];
  for (const pass of [0, 1]) for (const [ax, ay] of arms) seg(ctx, cx, cy, cx + ax * 0.5, cy + ay * 0.5, pass ? 0.3 : 0.44, pass ? '#6fa9bd' : OUT);
  for (const [ax, ay] of arms) seg(ctx, cx, cy, cx + ax * 0.5, cy + ay * 0.5, 0.12, 'rgba(230,250,255,.28)');
  if (o.k) lump(ctx, o.k, cx + out[0] * (o.p - 0.5) * 0.9, cy + out[1] * (o.p - 0.5) * 0.9, 0.26);
  for (const [ax, ay] of arms) { ctx.save(); ctx.translate(cx + ax * 0.44, cy + ay * 0.44); ctx.rotate(Math.atan2(ay, ax)); rr(ctx, -0.045, -0.26, 0.09, 0.52, 0.02); fo(ctx, STEEL, 0.028); ctx.restore(); }
  if (o.open) { const [ax, ay] = V[(o.dir + 2) % 4]; ctx.save(); ctx.translate(cx + ax * 0.5, cy + ay * 0.5); ctx.rotate(Math.atan2(ay, ax)); poly(ctx, [[-0.08, -0.22], [0.06, -0.32], [0.06, 0.32], [-0.08, 0.22]]); fo(ctx, YEL, 0.03); ctx.restore(); }
  ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.55; ctx.save(); ctx.translate(cx + out[0] * 0.2, cy + out[1] * 0.2); ctx.rotate(Math.atan2(out[1], out[0])); poly(ctx, [[-0.05, -0.06], [0.06, 0], [-0.05, 0.06]]); ctx.fill(); ctx.restore(); ctx.globalAlpha = 1;
}
export function rail(ctx, x, y) {
  for (const px of [0.36, 0.64]) { ctx.fillStyle = OUT; ctx.fillRect(x + px - 0.035, y, 0.07, 1); ctx.fillStyle = '#9199a4'; ctx.fillRect(x + px - 0.02, y, 0.04, 1); }
  for (let k = 0; k < 4; k++) { ctx.fillStyle = OUT; ctx.fillRect(x + 0.36, y + 0.07 + k * 0.25, 0.28, 0.07); ctx.fillStyle = '#c0c7d0'; ctx.fillRect(x + 0.37, y + 0.08 + k * 0.25, 0.26, 0.035); }
}
export function lamp(ctx, x, y) {
  rr(ctx, x + 0.43, y + 0.02, 0.14, 0.09, 0.02); fo(ctx, STEEL, 0.028); seg(ctx, x + 0.5, y + 0.1, x + 0.5, y + 0.2, 0.03, OUT);
  poly(ctx, [[x + 0.41, y + 0.19], [x + 0.59, y + 0.19], [x + 0.65, y + 0.3], [x + 0.35, y + 0.3]]); fo(ctx, YEL_D, 0.028);
  circ(ctx, x + 0.5, y + 0.33, 0.065); fo(ctx, '#fff1b8', 0.022);
}

/** The digging machine, centred on (x + 0.5, y + 0.5). */
export function machine(ctx, x, y, s) {
  const t = s.t, flip = s.dx < 0 ? -1 : 1, jit = s.drilling ? 0.012 : 0;
  ctx.save(); ctx.translate(x + 0.5 + Math.sin(t * 91) * jit, y + 0.5 + Math.cos(t * 77) * jit);
  if (s.thrust) for (const fx of [-0.24, 0.24]) { const h = 0.3 + Math.sin(t * 50 + fx * 9) * 0.08; poly(ctx, [[fx - 0.09, 0.44], [fx + 0.09, 0.44], [fx, 0.44 + h]]); ctx.fillStyle = '#ff8a1e'; ctx.fill(); poly(ctx, [[fx - 0.045, 0.44], [fx + 0.045, 0.44], [fx, 0.44 + h * 0.6]]); ctx.fillStyle = '#fff2a8'; ctx.fill(); }
  // the drill, pointing where it is working (or ahead)
  const ang = s.drilling || s.vert ? Math.atan2(s.ddy, s.ddx) : flip > 0 ? 0 : Math.PI, vertical = (s.drilling || s.vert) && s.ddy !== 0;
  ctx.save(); ctx.rotate(ang); ctx.translate(vertical ? 0.3 : 0.36, vertical ? 0 : (flip > 0 ? 0.06 : -0.06));
  const spin = s.drilling ? t * 30 : t * 2;
  rr(ctx, -0.14, -0.09, 0.2, 0.18, 0.03); fo(ctx, STEEL);
  if (s.head === 0) {
    poly(ctx, [[0.04, -0.19], [0.42, 0], [0.04, 0.19]]); fo(ctx, '#c3cad3');
    ctx.save(); poly(ctx, [[0.04, -0.19], [0.42, 0], [0.04, 0.19]]); ctx.clip(); ctx.strokeStyle = '#59616c'; ctx.lineWidth = 0.035; for (let k = -2; k < 6; k++) { const q = ((k + (spin / 6.283) % 1) * 0.1); ctx.beginPath(); ctx.moveTo(q, -0.2); ctx.lineTo(q + 0.09, 0.2); ctx.stroke(); } ctx.restore();
  } else if (s.head === 1) {
    const jab = s.drilling ? Math.abs(Math.sin(t * 38)) * 0.07 : 0;
    rr(ctx, 0.04, -0.13, 0.14, 0.26, 0.03); fo(ctx, '#8d96a1');
    poly(ctx, [[0.16 + jab, -0.07], [0.3 + jab, -0.07], [0.42 + jab, 0], [0.3 + jab, 0.07], [0.16 + jab, 0.07]]); fo(ctx, '#d6dbe1');
    ctx.fillStyle = YEL; ctx.fillRect(0.07, -0.11, 0.035, 0.22);
  } else {
    circ(ctx, 0.2, 0, 0.21); fo(ctx, '#d6dbe1'); ctx.fillStyle = '#58e0d0'; for (let k = 0; k < 10; k++) { const a = spin + k * 0.6283; poly(ctx, [[0.2 + Math.cos(a) * 0.2, Math.sin(a) * 0.2], [0.2 + Math.cos(a + 0.2) * 0.265, Math.sin(a + 0.2) * 0.265], [0.2 + Math.cos(a + 0.4) * 0.2, Math.sin(a + 0.4) * 0.2]]); ctx.fill(); ctx.lineWidth = 0.015; ctx.strokeStyle = OUT; ctx.stroke(); }
    circ(ctx, 0.2, 0, 0.07); fo(ctx, STEEL, 0.025);
  }
  ctx.restore();
  ctx.scale(flip, 1);
  // tracks
  rr(ctx, -0.47, 0.2, 0.94, 0.29, 0.14); fo(ctx, '#23262c', 0.04);
  ctx.strokeStyle = '#555b65'; ctx.lineWidth = 0.025; ctx.lineCap = 'butt'; const tp = ((s.tread % 0.12) + 0.12) % 0.12; ctx.beginPath(); for (let k = 0; k < 8; k++) { const cx = -0.4 + k * 0.12 + tp; if (cx > 0.4) continue; ctx.moveTo(cx, 0.205); ctx.lineTo(cx, 0.25); ctx.moveTo(cx, 0.44); ctx.lineTo(cx, 0.485); } ctx.stroke();
  for (const wx of [-0.3, 0, 0.3]) wheel(ctx, wx, 0.345, 0.085, s.tread * 9, '#737a85');
  // hull
  rr(ctx, -0.41, -0.37, 0.8, 0.6, 0.11); const g = ctx.createLinearGradient(0, -0.37, 0, 0.23); g.addColorStop(0, '#ffc849'); g.addColorStop(0.55, YEL); g.addColorStop(1, '#c98416'); fo(ctx, g, 0.042);
  if (s.heat > 20) { rr(ctx, -0.41, -0.37, 0.8, 0.6, 0.11); ctx.fillStyle = `rgba(255,40,10,${Math.min(0.55, (s.heat - 20) / 140)})`; ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, -0.35, -0.335, 0.5, 0.045, 0.02); ctx.fill();
  ctx.save(); rr(ctx, -0.41, 0.1, 0.8, 0.13, 0.04); ctx.clip(); ctx.fillStyle = '#1b1d21'; ctx.fillRect(-0.41, 0.1, 0.8, 0.13); ctx.fillStyle = YEL; for (let k = -1; k < 9; k++) { poly(ctx, [[-0.41 + k * 0.12, 0.23], [-0.35 + k * 0.12, 0.23], [-0.29 + k * 0.12, 0.1], [-0.35 + k * 0.12, 0.1]]); ctx.fill(); } ctx.restore();
  for (const vy of [-0.14, -0.08, -0.02]) seg(ctx, -0.34, vy, -0.2, vy, 0.022, 'rgba(0,0,0,.45)');
  // the cab: a round window that looks where it is going
  rr(ctx, -0.07, -0.29, 0.38, 0.3, 0.09); fo(ctx, '#20262e', 0.035);
  rr(ctx, -0.035, -0.255, 0.31, 0.23, 0.065); ctx.fillStyle = s.stun ? '#f7a0a0' : '#9fe6f7'; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)'; poly(ctx, [[0, -0.23], [0.09, -0.23], [0.03, -0.12], [-0.02, -0.12]]); ctx.fill();
  circ(ctx, 0.33, 0.02, 0.055); fo(ctx, '#fff3b0', 0.025);
  rr(ctx, -0.36, -0.5, 0.1, 0.15, 0.02); fo(ctx, '#2a2d33', 0.03);
  seg(ctx, -0.12, -0.37, -0.17, -0.56, 0.025, OUT); circ(ctx, -0.17, -0.57, 0.035); ctx.fillStyle = Math.sin(t * 5) > 0.2 ? '#ff5a4a' : '#7a1a14'; ctx.fill();
  if (s.plough) { ctx.beginPath(); ctx.moveTo(0.4, -0.02); ctx.quadraticCurveTo(0.56, 0.2, 0.47, 0.49); ctx.lineTo(0.4, 0.49); ctx.quadraticCurveTo(0.47, 0.2, 0.36, 0.02); ctx.closePath(); fo(ctx, '#aeb6c0', 0.032); }
  ctx.restore();
}

/** HQ on the surface, bigger at each stage. Tile units; the ground is at y = G. */
export function hq(ctx, level, t, o = {}) {
  const gy = G, x0 = HQ.x0, win = (x, y, w, h, lit = '#bfefff') => { rr(ctx, x, y, w, h, 0.03); fo(ctx, lit, 0.03); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + 0.03, y + 0.03, w * 0.3, h - 0.06); };
  const panel = (x, y, w, h, col) => { rr(ctx, x, y, w, h, 0.05); fo(ctx, col, 0.045); ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = 0.02; ctx.beginPath(); for (let k = 0.22; k < w; k += 0.22) { ctx.moveTo(x + k, y + 0.06); ctx.lineTo(x + k, y + h - 0.04); } ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x + 0.05, y + 0.04, w - 0.1, 0.04); };
  // the aerial (always) and its light
  const mx = x0 + 3.45, mTop = gy - 5.2 - (level >= 5 ? 1.5 : 0);
  seg(ctx, mx - 0.5, gy - 2, mx, mTop + 1.4, 0.02, 'rgba(20,20,20,.5)'); seg(ctx, mx + 0.5, gy - 2, mx, mTop + 1.4, 0.02, 'rgba(20,20,20,.5)');
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(mx - 0.12, gy - 2); ctx.lineTo(mx, mTop); ctx.lineTo(mx + 0.12, gy - 2); ctx.stroke();
  ctx.lineWidth = 0.025; ctx.beginPath(); for (let k = 0; k < 9; k++) { const y = gy - 2.2 - k * 0.36, w = 0.1 * (1 - k / 11); if (y < mTop + 0.2) break; ctx.moveTo(mx - w, y); ctx.lineTo(mx + w, y - 0.3); ctx.moveTo(mx + w, y); ctx.lineTo(mx - w, y - 0.3); } ctx.stroke();
  for (const [ay, aw] of [[0.5, 0.3], [0.85, 0.22]]) seg(ctx, mx - aw, mTop + ay, mx + aw, mTop + ay, 0.04, OUT);
  // stage 3+: the workshop chimney, stage 4+: the furnace tower (behind the cabin)
  if (level >= 3) { panel(x0 + 0.2, gy - 4.7, 0.42, 1.8, '#8c5a44'); rr(ctx, x0 + 0.14, gy - 4.78, 0.54, 0.14, 0.03); fo(ctx, '#5a3a2e'); }
  if (level >= 4) { panel(x0 + 0.95, gy - 4.9, 1.5, 2, '#59616e'); for (let k = 0; k < 3; k++) win(x0 + 1.1 + k * 0.43, gy - 4.6, 0.3, 0.5, '#ffb04a'); rr(ctx, x0 + 0.88, gy - 5, 1.64, 0.16, 0.03); fo(ctx, STEEL_D); }
  if (level >= 5) { panel(x0 + 0.9, gy - 5.9, 1.9, 0.9, '#3d4652'); win(x0 + 1, gy - 5.75, 1.7, 0.5, '#9fe6f7'); rr(ctx, x0 + 0.8, gy - 6, 2.1, 0.14, 0.03); fo(ctx, YEL);
    ctx.save(); ctx.translate(mx, mTop + 1.1); ctx.rotate(-0.5); ctx.beginPath(); ctx.arc(0, 0, 0.42, 0.2, Math.PI - 0.2); ctx.closePath(); fo(ctx, '#e6eaee'); seg(ctx, 0, 0.1, 0, -0.3, 0.03, OUT); ctx.restore(); }
  if (level >= 6) { const cy = gy - 6.65, pul = 0.5 + Math.sin(t * 2) * 0.5; poly(ctx, [[x0 + 1.85, cy - 0.62], [x0 + 2.2, cy], [x0 + 1.85, cy + 0.5], [x0 + 1.5, cy]]); fo(ctx, '#58e0d0', 0.04); ctx.fillStyle = `rgba(230,255,250,${0.5 + pul * 0.4})`; poly(ctx, [[x0 + 1.85, cy - 0.62], [x0 + 1.95, cy], [x0 + 1.85, cy + 0.5], [x0 + 1.72, cy]]); ctx.fill(); }
  // stage 2+: a second storey and the crane
  if (level >= 2) { panel(x0 + 0.1, gy - 3, 2.7, 1.02, '#d9dde2'); for (let k = 0; k < 3; k++) win(x0 + 0.3 + k * 0.8, gy - 2.78, 0.5, 0.42); rr(ctx, x0, gy - 3.08, 2.9, 0.12, 0.03); fo(ctx, '#e0762f');
    seg(ctx, x0 + 3.1, gy - 2, x0 + 3.1, gy - 3.6, 0.09, OUT); seg(ctx, x0 + 3.1, gy - 2, x0 + 3.1, gy - 3.6, 0.05, YEL); seg(ctx, x0 + 2.7, gy - 3.55, x0 + 4.6, gy - 3.55, 0.09, OUT); seg(ctx, x0 + 2.7, gy - 3.55, x0 + 4.6, gy - 3.55, 0.05, YEL);
    const sw = Math.sin(t * 0.8) * 0.06; seg(ctx, x0 + 4.45, gy - 3.5, x0 + 4.45 + sw, gy - 2.5, 0.02, OUT); rr(ctx, x0 + 4.33 + sw, gy - 2.52, 0.24, 0.2, 0.03); fo(ctx, '#8a6a44', 0.03); }
  // the cabin: two tiles tall, four wide
  panel(x0, gy - 2, 4, 2, '#e9ecef');
  ctx.fillStyle = '#e0762f'; ctx.fillRect(x0 + 0.03, gy - 1.2, 3.94, 0.16); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x0 + 0.03, gy - 0.14, 3.94, 0.12);
  rr(ctx, x0 + 0.28, gy - 0.74, 0.34, 0.74, 0.03); fo(ctx, '#39424d'); circ(ctx, x0 + 0.55, gy - 0.36, 0.025); ctx.fillStyle = YEL; ctx.fill();
  win(x0 + 0.9, gy - 0.95, 0.7, 0.42); win(x0 + 1.85, gy - 0.95, 0.7, 0.42); win(x0 + 0.3, gy - 1.82, 0.5, 0.4); win(x0 + 3.1, gy - 0.95, 0.6, 0.42);
  rr(ctx, x0 - 0.06, gy - 2.1, 4.12, 0.14, 0.03); fo(ctx, '#39424d');
  rr(ctx, x0 + 2.55, gy - 2.42, 0.7, 0.34, 0.04); fo(ctx, '#aeb6c0'); for (let k = 0; k < 4; k++) seg(ctx, x0 + 2.64 + k * 0.17, gy - 2.36, x0 + 2.64 + k * 0.17, gy - 2.16, 0.025, 'rgba(0,0,0,.4)');
  ctx.fillStyle = '#39424d'; ctx.font = '700 0.52px "Barlow Condensed", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('HQ', x0 + 1.75, gy - 1.56);
  // the two intakes: yellow hoppers with a striped lip
  for (const ix of HQ.intakes) {
    poly(ctx, [[ix - 0.1, gy - 1.02], [ix + 1.1, gy - 1.02], [ix + 0.86, gy - 0.3], [ix + 0.14, gy - 0.3]]); fo(ctx, YEL, 0.045);
    rr(ctx, ix + 0.12, gy - 0.32, 0.76, 0.32, 0.03); fo(ctx, STEEL, 0.04);
    ctx.save(); rr(ctx, ix - 0.14, gy - 1.1, 1.28, 0.14, 0.03); ctx.clip(); ctx.fillStyle = YEL; ctx.fillRect(ix - 0.2, gy - 1.12, 1.4, 0.2); ctx.fillStyle = OUT; for (let k = 0; k < 9; k++) { poly(ctx, [[ix - 0.2 + k * 0.18, gy - 0.96], [ix - 0.11 + k * 0.18, gy - 0.96], [ix - 0.05 + k * 0.18, gy - 1.1], [ix - 0.14 + k * 0.18, gy - 1.1]]); ctx.fill(); } ctx.restore();
    rr(ctx, ix - 0.14, gy - 1.1, 1.28, 0.14, 0.03); ctx.lineWidth = 0.035; ctx.strokeStyle = OUT; ctx.stroke();
    const bob = (t * 1.6) % 1; ctx.fillStyle = `rgba(20,16,10,${0.75 - bob * 0.5})`; poly(ctx, [[ix + 0.36, gy - 0.86 + bob * 0.1], [ix + 0.64, gy - 0.86 + bob * 0.1], [ix + 0.5, gy - 0.62 + bob * 0.1]]); ctx.fill();
    circ(ctx, ix + 0.5, gy - 0.16, 0.05); ctx.fillStyle = o.flash > 0 ? '#aaffbb' : '#3fbf63'; ctx.fill();
  }
}
/** Where HQ's lights are (for the glow pass): [x, y, radius, colour]. */
export function hqLights(level, t) {
  const x0 = HQ.x0, L = [[x0 + 3.45, G - 5.2 - (level >= 5 ? 1.5 : 0), 0.5, Math.sin(t * 3) > 0 ? 'rgba(255,70,50,.9)' : 'rgba(255,70,50,.15)']];
  if (level >= 4) L.push([x0 + 1.7, G - 4.35, 1.6, 'rgba(255,150,50,.5)']);
  if (level >= 6) L.push([x0 + 1.85, G - 6.65, 2.6, 'rgba(90,240,220,.6)']);
  return L;
}

/** A big tree (18-24 m: six to eight tiles), trunk at x, standing on the ground at y. */
export function tree(ctx, x, y, h, seed, t) {
  const sway = Math.sin(t * 0.6 + seed) * 0.05, R = k => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  poly(ctx, [[x - 0.5, y], [x - 0.24, y - 0.5], [x - 0.17, y - h * 0.55], [x - 0.05 + sway, y - h * 0.78], [x + 0.08 + sway, y - h * 0.78], [x + 0.2, y - h * 0.5], [x + 0.26, y - 0.5], [x + 0.55, y]]); fo(ctx, '#5a4030', 0.05);
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.03; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x - 0.12 + k * 0.07, y - 0.3); ctx.lineTo(x - 0.1 + k * 0.06, y - h * 0.5); ctx.stroke(); }
  for (const [bx, by, ex, ey] of [[-0.1, 0.5, -1.2, 0.68], [0.1, 0.56, 1.25, 0.72], [0, 0.66, -0.5, 0.86]]) { seg(ctx, x + bx, y - h * by, x + ex + sway, y - h * ey, 0.2, OUT); seg(ctx, x + bx, y - h * by, x + ex + sway, y - h * ey, 0.13, '#5a4030'); }
  const clumps = [[-1.5, 0.66, 1.25], [1.5, 0.7, 1.3], [-0.75, 0.82, 1.35], [0.8, 0.86, 1.3], [0, 0.95, 1.25], [-0.1, 0.72, 1.2], [2.1, 0.6, 0.9], [-2.1, 0.57, 0.85]];
  clumps.forEach(([cx, cy, r], i) => { const px = x + cx + sway * (1 + cy), py = y - h * cy; ctx.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, q = r * (0.86 + R(i * 9 + k) * 0.26); ctx[k ? 'lineTo' : 'moveTo'](px + Math.cos(a) * q, py + Math.sin(a) * q * 0.82); } ctx.closePath(); fo(ctx, i % 3 === 0 ? '#3f7a3a' : i % 3 === 1 ? '#4b8a3f' : '#356b35', 0.05);
    ctx.fillStyle = 'rgba(200,240,150,.3)'; ctx.beginPath(); ctx.ellipse(px - r * 0.25, py - r * 0.3, r * 0.5, r * 0.3, -0.4, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(10,40,20,.25)'; ctx.beginPath(); ctx.ellipse(px + r * 0.15, py + r * 0.38, r * 0.62, r * 0.26, 0, 0, 6.3); ctx.fill(); });
}
