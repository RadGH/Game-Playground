// Mine Town: the surface. The sky by the hour (sun, moon, stars, clouds, far hills), big trees behind the street, and
// the town itself: every project is a real building painted here in code, to scale (a tile is 2 m: doors 2.1 m,
// storeys 3 m, the miner 1.8 m, grown trees 20-26 m). Windows light up at night.
import { W, G, YARD } from '../sim/defs.js';
import { mk, rng, css, rgb, mix } from './textures.js';
import { drawMiner } from './sprites.js';

export const BT = 40;                                           // building pictures: pixels a tile

/** Where each project's plot stands: packed outward from the mine yard, in list order. -> { key: { x0, w } } */
export function layoutPlots(TD) {
  const out = {}; let L = YARD.x0 - 1, R = YARD.x1 + 1;
  for (const p of TD.projects) {
    if (!p.w) continue;
    if (p.side === 'L') { out[p.key] = { x0: L - p.w + 1, w: p.w }; L -= p.w + 1; }
    else { out[p.key] = { x0: R, w: p.w }; R += p.w + 1; }
  }
  return out;
}

// ---- the day
export function dayOf(time, dayLength) {
  const f = ((time / dayLength) + 0.36) % 1, elev = Math.sin((f - 0.25) * Math.PI * 2);
  const day = Math.max(0, Math.min(1, (elev + 0.16) / 0.42)), k = day * day * (3 - 2 * day);
  const dusk = Math.max(0, 1 - Math.abs(elev) / 0.3);
  const light = [0.2 + 0.8 * k + dusk * 0.06 * (1 - k), 0.24 + 0.76 * k - dusk * 0.05 * k, 0.42 + 0.58 * k - dusk * 0.2 * k];
  return { f, elev, day: k, dusk, light, night: 1 - k };
}

const WOOD = [[143, 95, 55], [91, 58, 32], [185, 133, 80]], BRICK = [[168, 78, 56], [118, 50, 36], [202, 112, 86]], STONE = [[150, 146, 136], [104, 100, 94], [190, 186, 174]], WORKS = [[122, 66, 52], [84, 42, 34], [156, 92, 72]];

function paintBuilding(p, seed) {
  const L = p.look, w = p.w, R = rng(seed);
  const tall = { tower: 12, beacon: 14, furnace: 8, station: 5, hall: 7, kiln: 5, stall: 3 }[L.style] || ((L.floors || 1) * 1.5 + 2 + (L.spire ? 6 : 0) + (L.stack ? 5.5 : 0) + (L.frame ? 3 : 0) + (L.dome ? 1.5 : 0));
  const h = Math.ceil(tall) + 1, cv = mk(w * BT, h * BT), ctx = cv.getContext('2d');
  ctx.scale(BT, BT); ctx.translate(0, h);                         // origin: bottom-left of the plot, y up is negative
  const windows = [], stacks = [], lamps = [];
  const fill = (x, y, ww, hh, c) => { ctx.fillStyle = typeof c === 'string' ? c : css(c); ctx.fillRect(x, -y - hh, ww, hh); };
  const wall = (x, ww, y, hh, pal, kind) => {
    fill(x, y, ww, hh, pal[0]);
    if (kind === 'timber') { for (let xx = x; xx < x + ww - 0.01; xx += 0.14) { fill(xx, y, 0.02, hh, css(pal[1], 0.7)); if (R() < 0.3) fill(xx + 0.03, y, 0.08, hh, css(pal[2], 0.25)); } }
    else if (kind === 'brick') { for (let yy = y, r = 0; yy < y + hh - 0.01; yy += 0.045, r++) { fill(x, yy, ww, 0.008, css(pal[1], 0.8)); for (let xx = x + (r % 2) * 0.06; xx < x + ww; xx += 0.12) { fill(xx, yy, 0.008, 0.045, css(pal[1], 0.8)); if (R() < 0.12) fill(xx + 0.01, yy + 0.008, Math.min(0.1, x + ww - xx - 0.01), 0.037, css(R() < 0.5 ? pal[2] : pal[1], 0.4)); } } }
    else { for (let yy = y, r = 0; yy < y + hh - 0.01; yy += 0.17, r++) { fill(x, yy, ww, 0.014, css(pal[1], 0.8)); for (let xx = x + (r % 2) * 0.16; xx < x + ww; xx += 0.33) { fill(xx, yy, 0.014, 0.17, css(pal[1], 0.8)); if (R() < 0.2) fill(xx + 0.02, yy + 0.02, Math.min(0.29, x + ww - xx - 0.02), 0.14, css(R() < 0.5 ? pal[2] : pal[1], 0.3)); } } }
    fill(x, y, 0.035, hh, css(pal[2], 0.35)); fill(x + ww - 0.05, y, 0.05, hh, css(pal[1], 0.5)); fill(x, y, ww, 0.07, css(pal[1], 0.6));
  };
  const win = (x, y, ww = 0.42, hh = 0.62, arch = false) => { fill(x - 0.04, y - 0.04, ww + 0.08, hh + 0.08, '#e9e2d0'); fill(x, y, ww, hh, '#1c2533'); fill(x, y + hh * 0.45, ww, 0.025, '#e9e2d0'); fill(x + ww / 2 - 0.012, y, 0.025, hh, '#e9e2d0'); fill(x - 0.07, y - 0.07, ww + 0.14, 0.05, '#b8b0a0'); if (arch) { ctx.fillStyle = '#1c2533'; ctx.beginPath(); ctx.arc(x + ww / 2, -y - hh, ww / 2, Math.PI, 0); ctx.fill(); } fill(x + 0.03, y + hh * 0.55, ww * 0.3, hh * 0.3, 'rgba(160,200,230,0.18)'); windows.push([x, y, ww, hh + (arch ? ww / 2 : 0)]); };
  const door = (x, col = '#4b2f1b', ww = 0.46) => { fill(x - 0.05, 0, ww + 0.1, 1.11, '#d9d0bc'); fill(x, 0, ww, 1.05, col); fill(x + 0.04, 0.1, ww - 0.08, 0.38, 'rgba(0,0,0,0.25)'); fill(x + 0.04, 0.56, ww - 0.08, 0.4, 'rgba(0,0,0,0.25)'); ctx.fillStyle = '#d8b24a'; ctx.beginPath(); ctx.arc(x + ww - 0.08, -0.5, 0.025, 0, 6.3); ctx.fill(); fill(x - 0.1, 0, ww + 0.2, 0.05, '#8a8478'); lamps.push([x + ww / 2, 1.3]); };
  const roofGable = (x, ww, y, hh, col, over = 0.18) => { const d = rgb(col), l = mix(d, [255, 255, 255], 0.2), k = mix(d, [0, 0, 0], 0.35); ctx.fillStyle = css(d); ctx.beginPath(); ctx.moveTo(x - over, -y); ctx.lineTo(x + ww / 2, -y - hh); ctx.lineTo(x + ww + over, -y); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip(); for (let yy = 0.1; yy < hh; yy += 0.14) { fill(x - over, y + yy, ww + over * 2, 0.02, css(k, 0.55)); for (let xx = x - over + ((yy * 50) | 0) % 2 * 0.1; xx < x + ww + over; xx += 0.2) fill(xx, y + yy - 0.14, 0.015, 0.14, css(k, 0.4)); } ctx.fillStyle = css(l, 0.25); ctx.beginPath(); ctx.moveTo(x - over, -y); ctx.lineTo(x + ww / 2, -y - hh); ctx.lineTo(x + ww / 2, -y); ctx.fill(); ctx.restore(); fill(x - over, y - 0.04, ww + over * 2, 0.07, css(k)); };
  const roofFlat = (x, ww, y, col) => { fill(x - 0.1, y, ww + 0.2, 0.16, col); fill(x - 0.1, y + 0.12, ww + 0.2, 0.04, 'rgba(255,255,255,0.25)'); fill(x - 0.1, y, ww + 0.2, 0.03, 'rgba(0,0,0,0.35)'); };
  const chimney = (x, y, hh = 0.8) => { wall(x, 0.3, y, hh, BRICK, 'brick'); fill(x - 0.04, y + hh, 0.38, 0.08, '#5a4a40'); stacks.push([x + 0.15, y + hh + 0.1, 0.5]); };
  const stack = (x, hh, r = 0.42) => { ctx.fillStyle = css(WORKS[0]); ctx.beginPath(); ctx.moveTo(x - r, 0); ctx.lineTo(x - r * 0.62, -hh); ctx.lineTo(x + r * 0.62, -hh); ctx.lineTo(x + r, 0); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip(); for (let yy = 0; yy < hh; yy += 0.05) fill(x - r, yy, r * 2, 0.008, css(WORKS[1], 0.7)); fill(x - r, 0, r * 0.5, hh, 'rgba(255,255,255,0.1)'); fill(x + r * 0.3, 0, r * 0.7, hh, 'rgba(0,0,0,0.28)'); for (const b of [0.3, 0.6, 0.9]) fill(x - r, hh * b, r * 2, 0.07, '#3b3f46'); ctx.restore(); fill(x - r * 0.72, hh - 0.02, r * 1.44, 0.14, '#2a2420'); stacks.push([x, hh + 0.15, 1]); };
  const sign = (x, y, text, ww = 1.1) => { fill(x, y, ww, 0.32, '#2c2a26'); fill(x + 0.03, y + 0.03, ww - 0.06, 0.26, '#e9dfc4'); ctx.save(); ctx.scale(1 / BT, 1 / BT); ctx.fillStyle = '#2c2a26'; ctx.font = '600 ' + Math.round(0.2 * BT) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, (x + ww / 2) * BT, (-y - 0.155) * BT, (ww - 0.1) * BT); ctx.restore(); };
  const pal = L.style === 'brick' ? BRICK : L.style === 'stone' ? STONE : L.style === 'works' ? WORKS : WOOD, kind = L.style === 'timber' || L.style === 'shed' ? 'timber' : L.style === 'stone' ? 'stone' : 'brick';
  const m = 0.25, bw = w - m * 2, fl = L.floors || 1, wh = fl * 1.5;

  if (L.style === 'stall') {
    fill(0.4, 0, 0.08, 1.5, css(WOOD[1])); fill(w - 0.48, 0, 0.08, 1.5, css(WOOD[1])); fill(0.35, 0, w - 0.7, 0.55, css(WOOD[0])); fill(0.35, 0.5, w - 0.7, 0.06, css(WOOD[2]));
    for (let i = 0, x = 0.2; x < w - 0.2; x += 0.26, i++) { ctx.fillStyle = i % 2 ? '#e9dfc4' : '#b8412f'; ctx.beginPath(); ctx.moveTo(x, -1.45); ctx.lineTo(x + 0.26, -1.45); ctx.lineTo(x + 0.26, -1.9); ctx.lineTo(x, -1.9); ctx.fill(); ctx.beginPath(); ctx.arc(x + 0.13, -1.45, 0.13, 0, Math.PI); ctx.fill(); }
    fill(0.2, 1.88, w - 0.4, 0.06, '#7a2a1e'); for (const [x, c] of [[0.5, '#c8743a'], [0.95, '#8c929c'], [1.4, '#2a2a30'], [1.85, '#e0b23a']]) { if (x < w - 0.6) { fill(x, 0.56, 0.3, 0.2, css(WOOD[1])); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 0.15, -0.78, 0.13, Math.PI, 0); ctx.fill(); } }
    fill(w - 0.4, 0, 0.36, 0.34, css(WOOD[1])); fill(w - 0.38, 0.3, 0.32, 0.03, css(WOOD[2])); lamps.push([w / 2, 1.3]); windows.push([0.5, 0.9, w - 1, 0.5]);
  } else if (L.style === 'kiln') {
    ctx.fillStyle = css(BRICK[0]); ctx.beginPath(); ctx.moveTo(0.3, 0); ctx.lineTo(0.3, -1.3); ctx.bezierCurveTo(0.3, -3, w / 2 - 0.45, -3.2, w / 2 - 0.3, -4.4); ctx.lineTo(w / 2 + 0.3, -4.4); ctx.bezierCurveTo(w / 2 + 0.45, -3.2, w - 0.3, -3, w - 0.3, -1.3); ctx.lineTo(w - 0.3, 0); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip();
    for (let yy = 0, r = 0; yy < 4.5; yy += 0.05, r++) { fill(0, yy, w, 0.008, css(BRICK[1], 0.8)); for (let xx = (r % 2) * 0.07; xx < w; xx += 0.14) fill(xx, yy, 0.008, 0.05, css(BRICK[1], 0.7)); } fill(0, 0, w * 0.34, 5, 'rgba(255,255,255,0.1)'); fill(w * 0.68, 0, w, 5, 'rgba(0,0,0,0.25)'); for (const b of [1.3, 2.4, 3.5]) fill(0, b, w, 0.08, '#3b3f46'); ctx.restore();
    ctx.fillStyle = '#1a1512'; ctx.beginPath(); ctx.arc(w / 2, -0.55, 0.42, Math.PI, 0); ctx.lineTo(w / 2 + 0.42, 0); ctx.lineTo(w / 2 - 0.42, 0); ctx.fill(); windows.push([w / 2 - 0.3, 0.05, 0.6, 0.7, 'fire']); fill(w / 2 - 0.36, 4.38, 0.72, 0.1, '#2a2420'); stacks.push([w / 2, 4.6, 1.2]); lamps.push([w / 2, 1.2]);
  } else if (L.style === 'furnace') {
    for (const x of [0.5, w - 0.7]) fill(x, 0, 0.2, 6.2, '#3b3f46'); fill(0.5, 6, w - 1, 0.2, '#3b3f46'); for (let y = 1; y < 6; y += 1.25) { ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.moveTo(0.6, -y); ctx.lineTo(w - 0.6, -y - 1.25); ctx.moveTo(w - 0.6, -y); ctx.lineTo(0.6, -y - 1.25); ctx.stroke(); }
    ctx.fillStyle = '#5a4038'; ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(1.25, -3); ctx.lineTo(1.1, -5.6); ctx.lineTo(w - 1.1, -5.6); ctx.lineTo(w - 1.25, -3); ctx.lineTo(w - 1, 0); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip(); for (let y = 0.4; y < 6; y += 0.55) fill(0, y, w, 0.09, '#2e3138'); fill(0, 0, 1.5, 6, 'rgba(255,255,255,0.08)'); fill(w - 1.6, 0, 2, 6, 'rgba(0,0,0,0.3)'); ctx.restore();
    fill(1.3, 5.6, w - 2.6, 0.5, '#2e3138'); fill(w / 2 - 0.3, 6.1, 0.6, 1.2, '#3b3f46'); stacks.push([w / 2, 7.4, 1.4]); windows.push([w / 2 - 0.35, 0.15, 0.7, 0.5, 'fire']); fill(w / 2 - 0.45, 0.1, 0.9, 0.06, '#2e3138'); ctx.strokeStyle = '#6a707c'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(0.1, 0); ctx.lineTo(1.3, -5.8); ctx.stroke(); fill(0.45, 2, 0.4, 0.3, '#7a3a2e'); lamps.push([w / 2, 1]);
  } else if (L.style === 'tower') {
    wall(0.55, w - 1.1, 0, 8.6, STONE, 'stone'); for (const y of [1.8, 3.6, 5.4]) win(w / 2 - 0.2, y, 0.4, 0.7, true); door(w / 2 - 0.23, '#3d2a1c');
    fill(0.35, 8.6, w - 0.7, 0.18, css(STONE[2])); wall(0.45, w - 0.9, 8.78, 1.9, STONE, 'stone'); ctx.fillStyle = '#f4ecd6'; ctx.beginPath(); ctx.arc(w / 2, -9.75, 0.72, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#3a342c'; ctx.lineWidth = 0.07; ctx.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; fill(w / 2 + Math.sin(a) * 0.58 - 0.02, 9.75 + Math.cos(a) * 0.58 - 0.02, 0.04, 0.04, '#3a342c'); }
    roofGable(0.35, w - 0.7, 10.68, 1.5, '#3f5a6a', 0.1); fill(w / 2 - 0.02, 12.1, 0.04, 0.5, '#d8b24a'); windows.push([w / 2 - 0.72, 9.03, 1.44, 1.44, 'clock']); lamps.push([w / 2, 1.3]);
  } else if (L.style === 'beacon') {
    ctx.fillStyle = css(STONE[0]); ctx.beginPath(); ctx.moveTo(0.5, 0); ctx.lineTo(1.1, -10.6); ctx.lineTo(w - 1.1, -10.6); ctx.lineTo(w - 0.5, 0); ctx.closePath(); ctx.fill(); ctx.save(); ctx.clip();
    for (let y = 0, r = 0; y < 11; y += 0.2, r++) { fill(0, y, w, 0.014, css(STONE[1], 0.7)); for (let xx = (r % 2) * 0.2; xx < w; xx += 0.4) fill(xx, y, 0.014, 0.2, css(STONE[1], 0.6)); } for (let y = 1.6; y < 10.5; y += 3.2) fill(0, y, w, 1.6, 'rgba(176,52,40,0.85)'); fill(0, 0, 1.4, 11, 'rgba(255,255,255,0.12)'); fill(w - 1.5, 0, 2, 11, 'rgba(0,0,0,0.28)'); ctx.restore();
    for (const y of [2.2, 5.2, 8.2]) win(w / 2 - 0.18, y, 0.36, 0.6, true); door(w / 2 - 0.23, '#3d2a1c');
    fill(0.7, 10.6, w - 1.4, 0.16, '#2e3138'); for (let x = 0.75; x < w - 0.7; x += 0.22) fill(x, 10.76, 0.03, 0.4, '#2e3138'); fill(0.7, 11.14, w - 1.4, 0.04, '#2e3138');
    fill(1.25, 10.76, w - 2.5, 1.25, 'rgba(255,225,150,0.5)'); for (const x of [1.25, w / 2 - 0.03, w - 1.31]) fill(x, 10.76, 0.06, 1.25, '#2e3138'); ctx.fillStyle = '#3a2a22'; ctx.beginPath(); ctx.moveTo(1.05, -12.0); ctx.lineTo(w / 2, -13.1); ctx.lineTo(w - 1.05, -12.0); ctx.fill(); fill(w / 2 - 0.03, 13.05, 0.06, 0.5, '#d8b24a');
    windows.push([1.3, 10.8, w - 2.6, 1.15, 'beacon']); lamps.push([w / 2, 1.3]);
  } else if (L.style === 'station') {
    wall(0.3, w - 0.6, 0, 1.9, BRICK, 'brick'); for (let x = 0.7; x < w - 1; x += 1.05) { if (Math.abs(x - w / 2 + 0.25) < 0.5) door(x, '#2f4a3a', 0.5); else win(x, 0.5, 0.5, 0.85, true); }
    roofGable(0.3, w - 0.6, 1.9, 1.0, '#48525e', 0.3); wall(w / 2 - 0.6, 1.2, 1.9, 1.6, BRICK, 'brick'); ctx.fillStyle = '#f4ecd6'; ctx.beginPath(); ctx.arc(w / 2, -2.9, 0.36, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#3a342c'; ctx.lineWidth = 0.05; ctx.stroke(); roofGable(w / 2 - 0.6, 1.2, 3.5, 0.6, '#48525e', 0.1); windows.push([w / 2 - 0.36, 2.54, 0.72, 0.72, 'clock']);
    fill(0, 1.25, w, 0.07, '#2f4a3a'); for (let x = 0.15; x < w; x += 0.9) { fill(x, 0, 0.06, 1.25, '#2f4a3a'); ctx.strokeStyle = '#2f4a3a'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.arc(x + 0.03, -1.25, 0.3, 0, Math.PI / 2); ctx.stroke(); } for (let x = 0; x < w; x += 0.16) fill(x, 1.17, 0.1, 0.08, '#e9dfc4');
    sign(w / 2 - 0.9, 1.45, 'MINE TOWN', 1.8); chimney(1.0, 2.3, 0.7); chimney(w - 1.3, 2.3, 0.7); lamps.push([1.5, 1.2], [w - 1.5, 1.2]);
  } else if (L.style === 'hall') {
    fill(0.1, 0, w - 0.2, 0.3, css(STONE[1])); fill(0.25, 0.3, w - 0.5, 0.12, css(STONE[2])); wall(0.5, w - 1, 0.42, 3.4, STONE, 'stone');
    for (let x = 0.75; x < w - 0.9; x += 0.92) { fill(x, 0.42, 0.3, 3.4, '#d8d2c2'); fill(x + 0.2, 0.42, 0.1, 3.4, 'rgba(0,0,0,0.15)'); fill(x - 0.05, 0.42, 0.4, 0.12, '#bdb7a6'); fill(x - 0.05, 3.7, 0.4, 0.12, '#bdb7a6'); if (x + 0.92 < w - 0.9) win(x + 0.42, 1.2, 0.36, 1.3, true); }
    door(w / 2 - 0.3, '#3d2a1c', 0.6); fill(0.3, 3.82, w - 0.6, 0.3, css(STONE[2])); ctx.fillStyle = css(STONE[0]); ctx.beginPath(); ctx.moveTo(0.2, -4.12); ctx.lineTo(w / 2, -5.6); ctx.lineTo(w - 0.2, -4.12); ctx.fill(); ctx.fillStyle = '#d8b24a'; ctx.beginPath(); ctx.arc(w / 2, -4.6, 0.26, 0, 6.3); ctx.fill(); ctx.fillStyle = css(STONE[1]); ctx.fillRect(0.2, -4.16, w - 0.4, 0.07);
    ctx.fillStyle = '#4a6a78'; ctx.beginPath(); ctx.arc(w / 2, -5.5, 0.8, Math.PI, 0); ctx.fill(); fill(w / 2 - 0.03, 6.3, 0.06, 0.5, '#d8b24a'); lamps.push([w / 2 - 1.5, 1.4], [w / 2 + 1.5, 1.4]);
  } else {
    // the ordinary kinds: timber, brick, stone, works, shed
    const row = L.row || 1, hw = bw / row;
    wall(m, bw, 0, wh, pal, kind);
    if (L.style === 'works') { for (let x = m + 0.35; x < m + bw - 0.6; x += 0.85) for (let f = 0; f < fl; f++) win(x, 0.45 + f * 1.5, 0.45, 0.7, true); door(m + bw - 0.75, '#3a3f46', 0.5); fill(m, wh, bw, 0.1, '#3b3f46'); }
    else for (let i = 0; i < row; i++) { const x = m + i * hw; if (row > 1 && i) fill(x - 0.02, 0, 0.04, wh, css(pal[1], 0.8)); door(x + hw * 0.62 - 0.2, ['#4b2f1b', '#2f4a3a', '#5a2a22', '#2a3d5a'][(i + seed) % 4]); for (let f = 0; f < fl; f++) { if (f || hw > 1.4) win(x + hw * 0.16, 0.45 + f * 1.5); if (f) win(x + hw * 0.62 - 0.18, 0.45 + f * 1.5); } }
    const ry = wh, roofCol = L.style === 'timber' ? '#6a4a34' : L.style === 'stone' ? '#4a5560' : L.style === 'works' ? '#4a4038' : '#5a4a52';
    if (L.roof === 'gable' || !L.roof && L.style !== 'works') { if (row > 1) { roofGable(m, bw, ry, 1.0, roofCol); } else roofGable(m, bw, ry, Math.min(1.3, bw * 0.38), roofCol); }
    else if (L.roof === 'steep') roofGable(m, bw, ry, 2.2, roofCol, 0.12);
    else if (L.roof === 'shed') { ctx.fillStyle = roofCol; ctx.beginPath(); ctx.moveTo(m - 0.2, -ry); ctx.lineTo(m - 0.2, -ry - 0.9); ctx.lineTo(m + bw + 0.2, -ry - 0.2); ctx.lineTo(m + bw + 0.2, -ry); ctx.fill(); for (let x = m; x < m + bw; x += 0.3) fill(x, ry, 0.02, 0.9, 'rgba(0,0,0,0.2)'); }
    else if (L.roof === 'hip') { ctx.fillStyle = roofCol; ctx.beginPath(); ctx.moveTo(m - 0.18, -ry); ctx.lineTo(m + bw * 0.25, -ry - 0.9); ctx.lineTo(m + bw * 0.75, -ry - 0.9); ctx.lineTo(m + bw + 0.18, -ry); ctx.fill(); fill(m - 0.18, ry - 0.03, bw + 0.36, 0.07, 'rgba(0,0,0,0.4)'); }
    else if (L.roof === 'flat') { roofFlat(m, bw, ry, css(STONE[2])); }
    else if (L.roof === 'saw') { for (let x = m; x < m + bw - 0.01; x += bw / 3) { ctx.fillStyle = roofCol; ctx.beginPath(); ctx.moveTo(x, -ry); ctx.lineTo(x, -ry - 0.8); ctx.lineTo(x + bw / 3, -ry); ctx.fill(); ctx.fillStyle = 'rgba(170,215,235,0.5)'; ctx.fillRect(x, -ry - 0.8, 0.07, 0.8); } }
    else if (L.roof === 'arch') { ctx.fillStyle = '#6a707c'; ctx.beginPath(); ctx.ellipse(m + bw / 2, -ry, bw / 2 + 0.15, 1.1, 0, Math.PI, 0); ctx.fill(); for (let x = m; x < m + bw; x += 0.24) fill(x, ry, 0.03, 1.1, 'rgba(0,0,0,0.18)'); fill(m - 0.15, ry - 0.03, bw + 0.3, 0.07, '#3b3f46'); }
    else if (L.roof === 'dome') { fill(m - 0.1, ry, bw + 0.2, 0.25, css(STONE[2])); ctx.fillStyle = '#4a7a72'; ctx.beginPath(); ctx.ellipse(m + bw / 2, -ry - 0.25, bw * 0.3, 1.3, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(m + bw / 2 - bw * 0.1, -ry - 0.25, bw * 0.12, 1.1, 0, Math.PI, 0); ctx.fill(); fill(m + bw / 2 - 0.03, ry + 1.5, 0.06, 0.5, '#d8b24a'); }
    else if (L.roof === 'cone') { ctx.fillStyle = css(BRICK[0]); ctx.beginPath(); ctx.moveTo(m + 0.2, -ry); ctx.quadraticCurveTo(m + bw / 2 - 0.3, -ry - 1.6, m + bw / 2 - 0.25, -ry - 2.6); ctx.lineTo(m + bw / 2 + 0.25, -ry - 2.6); ctx.quadraticCurveTo(m + bw / 2 + 0.3, -ry - 1.6, m + bw - 0.2, -ry); ctx.fill(); fill(m + bw / 2 - 0.3, ry + 2.58, 0.6, 0.08, '#2a2420'); stacks.push([m + bw / 2, ry + 2.8, 0.8]); }
    else roofFlat(m, bw, ry, '#3b3f46');
    if (L.columns) for (let x = m + 0.15; x < m + bw - 0.2; x += (bw - 0.6) / 3) { fill(x, 0.1, 0.26, wh - 0.1, '#ded8c8'); fill(x + 0.18, 0.1, 0.08, wh - 0.1, 'rgba(0,0,0,0.14)'); fill(x - 0.04, 0.1, 0.34, 0.1, '#bdb7a6'); fill(x - 0.04, wh - 0.1, 0.34, 0.1, '#bdb7a6'); }
    if (L.chimney) for (let i = 0; i < row; i++) chimney(m + i * hw + hw * 0.2, wh + (L.roof === 'steep' ? 0.5 : 0.25), 0.75);
    if (L.stack) for (let i = 0; i < L.stack; i++) stack(m + bw - 0.6 - i * 1.0, wh + 4.6 + i * 0.8, 0.36);
    if (L.spire) { wall(m + 0.2, 1.1, wh, 2.4, STONE, 'stone'); win(m + 0.55, wh + 1.0, 0.4, 0.7, true); ctx.fillStyle = '#4a5560'; ctx.beginPath(); ctx.moveTo(m + 0.1, -wh - 2.4); ctx.lineTo(m + 0.75, -wh - 5.6); ctx.lineTo(m + 1.4, -wh - 2.4); ctx.fill(); fill(m + 0.72, wh + 5.5, 0.06, 0.6, '#d8b24a'); fill(m + 0.6, wh + 5.85, 0.3, 0.06, '#d8b24a'); }
    if (L.wheel) { ctx.strokeStyle = '#3b3f46'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.arc(m + 0.9, -1.1, 0.8, 0, 6.3); ctx.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(m + 0.9 - Math.cos(a) * 0.8, -1.1 - Math.sin(a) * 0.8); ctx.lineTo(m + 0.9 + Math.cos(a) * 0.8, -1.1 + Math.sin(a) * 0.8); ctx.stroke(); } ctx.fillStyle = '#b8412f'; ctx.beginPath(); ctx.arc(m + 0.9, -1.1, 0.16, 0, 6.3); ctx.fill(); }
    if (L.frame) { ctx.strokeStyle = '#3b3f46'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(m + 0.3, -wh); ctx.lineTo(m + 0.9, -wh - 2.6); ctx.lineTo(m + 1.5, -wh); ctx.moveTo(m + 0.5, -wh - 1); ctx.lineTo(m + 1.3, -wh - 1); ctx.stroke(); ctx.beginPath(); ctx.arc(m + 0.9, -wh - 2.6, 0.38, 0, 6.3); ctx.stroke(); ctx.fillStyle = '#b8412f'; ctx.beginPath(); ctx.arc(m + 0.9, -wh - 2.6, 0.1, 0, 6.3); ctx.fill(); }
    if (L.tank) { fill(m + 0.2, wh + 0.9, 0.1, 1.4, '#3b3f46'); fill(m + bw - 0.5, wh + 0.9, 0.1, 1.4, '#3b3f46'); ctx.fillStyle = '#3d6f8a'; ctx.beginPath(); ctx.roundRect(m + 0.05, -wh - 3.3, bw - 0.3, 1.1, 0.12); ctx.fill(); for (const y of [2.35, 2.75, 3.15]) fill(m + 0.05, wh + y, bw - 0.3, 0.05, '#2a4a5c'); fill(m + 0.1, wh + 2.3, 0.14, 0.95, 'rgba(255,255,255,0.2)'); }
    if (L.pylon) { ctx.strokeStyle = '#59616c'; ctx.lineWidth = 0.06; const x = m + 0.8; ctx.beginPath(); ctx.moveTo(x - 0.5, -wh); ctx.lineTo(x, -wh - 4.5); ctx.lineTo(x + 0.5, -wh); for (let y = 0.8; y < 4; y += 0.9) { const k = 0.5 * (1 - y / 4.5); ctx.moveTo(x - k, -wh - y); ctx.lineTo(x + k * 0.8, -wh - y - 0.9); ctx.moveTo(x + k, -wh - y); ctx.lineTo(x - k * 0.8, -wh - y - 0.9); } ctx.moveTo(x - 0.9, -wh - 3.9); ctx.lineTo(x + 0.9, -wh - 3.9); ctx.stroke(); }
    if (L.hall) { fill(m + 0.4, 0.1, bw - 1.8, 0.12, '#3b3f46'); }
    if (L.bank) { ctx.fillStyle = '#5c6a4a'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.1, -1.4, m + 0.2, -1.5); ctx.lineTo(m + 0.2, 0); ctx.fill(); ctx.beginPath(); ctx.moveTo(w, 0); ctx.quadraticCurveTo(w - 0.1, -1.4, w - m - 0.2, -1.5); ctx.lineTo(w - m - 0.2, 0); ctx.fill(); }
    if (L.yard === 'logs') { for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { ctx.fillStyle = css(WOOD[0]); ctx.beginPath(); ctx.arc(0.3 + j * 0.24 + i * 0.12, -0.12 - i * 0.2, 0.12, 0, 6.3); ctx.fill(); ctx.fillStyle = css(WOOD[2]); ctx.beginPath(); ctx.arc(0.3 + j * 0.24 + i * 0.12, -0.12 - i * 0.2, 0.07, 0, 6.3); ctx.fill(); } }
    if (L.yard === 'wheel') { ctx.strokeStyle = css(WOOD[1]); ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(0.42, -0.42, 0.36, 0, 6.3); ctx.stroke(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(0.42 - Math.cos(a) * 0.36, -0.42 - Math.sin(a) * 0.36); ctx.lineTo(0.42 + Math.cos(a) * 0.36, -0.42 + Math.sin(a) * 0.36); ctx.stroke(); } }
    if (L.yard === 'rails') { fill(0, 0.02, w, 0.05, '#3b3f46'); for (let x = 0.1; x < w; x += 0.3) fill(x, 0, 0.12, 0.03, css(WOOD[1])); fill(0.3, 0.1, 0.9, 0.5, '#3b3f46'); ctx.fillStyle = '#17181c'; for (const x of [0.5, 1.0]) { ctx.beginPath(); ctx.arc(x, -0.12, 0.11, 0, 6.3); ctx.fill(); } }
    if (L.sign === 'gem') { ctx.fillStyle = '#e23a52'; ctx.beginPath(); ctx.moveTo(m + bw / 2, -wh + 0.15); ctx.lineTo(m + bw / 2 + 0.22, -wh + 0.38); ctx.lineTo(m + bw / 2, -wh + 0.75); ctx.lineTo(m + bw / 2 - 0.22, -wh + 0.38); ctx.fill(); }
    if (L.glow) windows.push([m + 0.4, 0.3, 0.7, 0.6, 'fire']);
  }
  // ground shadow under the eaves
  const g = ctx.createLinearGradient(0, -0.5, 0, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = g; ctx.fillRect(0, -0.5, w, 0.5);
  return { cv, night: nightOf(cv), h, windows, stacks, lamps };
}

/** The same picture as it looks at night: darker and bluer (drawn over the day one as night falls). */
function nightOf(cv) { const n = mk(cv.width, cv.height), c = n.getContext('2d'); c.drawImage(cv, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(12,18,48,0.74)'; c.fillRect(0, 0, cv.width, cv.height); return n; }
function paintDepot() {
  const cv = mk(4 * BT, 3 * BT), ctx = cv.getContext('2d'); ctx.scale(BT, BT); ctx.translate(0.5, 3);
  ctx.fillStyle = '#5b3a20'; ctx.fillRect(0, -2, 3, 2); ctx.fillStyle = '#8f5f37'; for (let x = 0; x < 3; x += 0.2) ctx.fillRect(x, -2, 0.17, 2);
  ctx.fillStyle = '#17120e'; ctx.fillRect(0.35, -1.25, 2.3, 1.25); ctx.fillStyle = '#3b342c'; ctx.beginPath(); ctx.moveTo(0.4, 0); ctx.lineTo(1.5, -0.75); ctx.lineTo(2.6, 0); ctx.fill();
  for (const [x, y, c] of [[1.1, -0.2, '#c8743a'], [1.5, -0.42, '#8c929c'], [1.85, -0.2, '#2a2a30'], [1.45, -0.12, '#a09a8c']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 0.12, 0, 6.3); ctx.fill(); }
  ctx.fillStyle = '#6a4a34'; ctx.beginPath(); ctx.moveTo(-0.25, -2); ctx.lineTo(1.5, -2.9); ctx.lineTo(3.25, -2); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-0.25, -2.04, 3.5, 0.07);
  ctx.fillStyle = '#e9dfc4'; ctx.fillRect(0.8, -1.85, 1.4, 0.42); ctx.save(); ctx.scale(1 / BT, 1 / BT); ctx.fillStyle = '#3a2a1c'; ctx.font = '700 ' + Math.round(0.26 * BT) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DEPOT', 1.5 * BT, -1.63 * BT); ctx.restore();
  return cv;
}

function paintTree(seed) {
  const tw = 8, th = 14, cv = mk(tw * BT, th * BT), ctx = cv.getContext('2d'), R = rng(seed); ctx.scale(BT, BT);
  const cx = tw / 2, top = 1.2 + R() * 1.5, trunkTop = th - 5 - R();
  ctx.fillStyle = '#4a3423'; ctx.beginPath(); ctx.moveTo(cx - 0.75, th); ctx.quadraticCurveTo(cx - 0.38, th - 1.2, cx - 0.3, trunkTop); ctx.lineTo(cx + 0.3, trunkTop); ctx.quadraticCurveTo(cx + 0.4, th - 1.2, cx + 0.8, th); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,12,6,0.4)'; ctx.lineWidth = 0.05; for (let i = 0; i < 6; i++) { const x = cx - 0.3 + R() * 0.6; ctx.beginPath(); ctx.moveTo(x, th - 0.2 - R()); ctx.lineTo(x + (R() - 0.5) * 0.2, trunkTop + R() * 2); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,230,190,0.12)'; ctx.fillRect(cx - 0.3, trunkTop, 0.2, th - trunkTop);
  ctx.strokeStyle = '#4a3423'; ctx.lineCap = 'round'; for (const [dx, dy, wd] of [[-2.2, -2.2, 0.3], [2.3, -2.6, 0.3], [-1.1, -3.4, 0.24], [1.2, -3.8, 0.22]]) { ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(cx, trunkTop + 0.8); ctx.quadraticCurveTo(cx + dx * 0.4, trunkTop + dy * 0.3, cx + dx, trunkTop + dy); ctx.stroke(); }
  const hue = [[52, 104, 58], [66, 118, 50], [44, 96, 70]][seed % 3], clumps = [];
  for (let i = 0; i < 9; i++) clumps.push([cx + (R() - 0.5) * 5.2, top + 1.6 + R() * (trunkTop - top - 0.5), 1.5 + R() * 0.9]);
  clumps.push([cx, top + 1.4, 2.0]); clumps.sort((a, b) => b[1] - a[1]);
  for (const [x, y, r] of clumps) {
    // a clump of leaves: a soft, lobed outline (curves through the points, never straight edges)
    const blobby = (ox, oy, rr, col, n = 14) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = rr * (0.9 + 0.13 * Math.sin(a * 4 + x * 1.7) + 0.07 * Math.sin(a * 7 + y)); pts.push([x + ox + Math.cos(a) * k, y + oy + Math.sin(a) * k * 0.84]); }
      ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (!i) ctx.moveTo((pts[n - 1][0] + p[0]) / 2, (pts[n - 1][1] + p[1]) / 2); ctx.quadraticCurveTo(p[0], p[1], mx, my); } ctx.fill(); };
    blobby(0.1, 0.22, r, css(mix(hue, [10, 30, 24], 0.55))); blobby(0, 0, r * 0.95, css(hue)); blobby(-r * 0.22, -r * 0.24, r * 0.62, css(mix(hue, [190, 220, 120], 0.3))); blobby(-r * 0.36, -r * 0.38, r * 0.3, css(mix(hue, [230, 245, 160], 0.45), 0.8));
    // big leaves: dabs of light and shade across the clump, and a fringe of leaves round its edge
    for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.92, lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d * 0.82, up = (ly - y) / r; ctx.fillStyle = css(mix(hue, up < -0.1 ? [214, 236, 140] : [8, 28, 22], up < -0.1 ? 0.28 + R() * 0.2 : 0.3 + R() * 0.25), 0.75); ctx.beginPath(); ctx.ellipse(lx, ly, 0.3 + R() * 0.16, 0.15 + R() * 0.06, -0.5 + R() * 1.0, 0, 6.3); ctx.fill(); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + R() * 0.3, lx = x + Math.cos(a) * r * 0.97, ly = y + Math.sin(a) * r * 0.82; ctx.fillStyle = css(mix(hue, Math.sin(a) < 0 ? [190, 220, 120] : [10, 30, 24], 0.3)); ctx.beginPath(); ctx.ellipse(lx, ly, 0.3, 0.14, a + 1.2, 0, 6.3); ctx.fill(); }
  }
  return { cv, night: nightOf(cv), tw, th };
}

export function createSurface(D) {
  const TD = D.town, plots = layoutPlots(TD), built = new Map(), trees = [0, 1, 2].map(i => paintTree(77 + i)), R = rng(9);
  const treeSpots = []; for (let x = 3; x < W - 3; x += 5 + Math.floor(R() * 5)) { if (x > YARD.x0 - 4 && x < YARD.x1 + 4) continue; treeSpots.push({ x: x + R(), v: (R() * 3) | 0, s: 0.8 + R() * 0.3, ph: R() * 6 }); }
  const clouds = []; for (let i = 0; i < 9; i++) clouds.push({ x: R() * 400, y: 0.5 + R() * 7, s: 1.1 + R() * 1.6, v: 0.15 + R() * 0.25, n: 3 + ((R() * 3) | 0) });
  const stars = []; for (let i = 0; i < 160; i++) stars.push([R(), R() * 0.7, 0.5 + R() * 1.2, R() * 6]);
  const folk = []; for (let i = 0; i < 26; i++) folk.push({ a: R(), b: R(), sp: 0.5 + R() * 0.5, ph: R() * 50, coat: ['#7a3b2e', '#3d5a80', '#5a6e3a', '#8a6a3a', '#6a4a7a', '#40616b'][i % 6], hat: ['#4a3a2a', '#2a2a30', '#8a7a5a', '#6a3a2a'][i % 4] });
  const depot = paintDepot(), depotNight = nightOf(depot);
  /** A baked picture, with its night copy laid over as the light goes. */
  const blit = (ctx, pic, night, n, x, y, w, h) => { ctx.drawImage(pic, x, y, w, h); if (n > 0.02) { ctx.globalAlpha = n; ctx.drawImage(night, x, y, w, h); ctx.globalAlpha = 1; } };
  const get = key => { let b = built.get(key); if (!b) { b = paintBuilding(D.project[key], 31 + key.length * 7 + key.charCodeAt(0)); built.set(key, b); } return b; };

  const api = { plots, dayOf, get,
    /** Sky, hills, trees and the town. X(x) / Y(y) map tiles to pixels; S = pixels a tile. */
    draw(ctx, { X, Y, S, vw, vh, cam, time, state, gfx }) {
      const d = dayOf(state.time, state.dayLength), gy = Y(G);
      // the sky
      const top = mix([11, 16, 38], [74, 144, 217], d.day), bot = mix(mix([27, 34, 68], [191, 227, 247], d.day), [255, 154, 90], d.dusk * 0.75);
      const g = ctx.createLinearGradient(0, Math.min(0, gy - S * 22), 0, gy); g.addColorStop(0, css(top)); g.addColorStop(1, css(bot)); ctx.fillStyle = g; ctx.fillRect(0, 0, vw, Math.max(0, gy) + 1);
      if (gy < 0) return;
      const par = (k, x) => (x - cam.x) * S * k + vw / 2;
      if (gfx.sky) {
        if (d.night > 0.3) { ctx.fillStyle = '#fff'; for (const [sx, sy, r, ph] of stars) { ctx.globalAlpha = (d.night - 0.3) * 1.3 * (0.6 + 0.4 * Math.sin(time * 1.5 + ph)); ctx.fillRect(sx * vw, sy * gy, r, r); } ctx.globalAlpha = 1; }
        const arc = (f, col, r, glow) => { const a = (f - 0.25) * Math.PI * 2, x = vw / 2 - Math.cos(a) * vw * 0.46, y = gy - Math.sin(a) * Math.min(gy * 0.9, S * 13) - S; if (y > gy + r) return; const gg = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 5); gg.addColorStop(0, glow); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill(); };
        arc(d.f, '#fff4c8', S * 0.7, `rgba(255,220,150,${0.35 + d.dusk * 0.3})`); arc((d.f + 0.5) % 1, '#e8edf8', S * 0.55, 'rgba(180,200,255,0.2)');
        for (const c of clouds) { const x = ((c.x + time * c.v) % 220 - 30) / 160 * vw + (W / 2 - cam.x) * S * 0.15, y = gy - (15 - c.y) * S * 0.9; const cc = mix(mix([60, 70, 100], [255, 255, 255], d.day), [255, 190, 150], d.dusk * 0.6); for (const [oy, col, a] of [[0.1, mix(cc, [90, 110, 150], 0.35), 0.7], [0, cc, 0.9]]) { ctx.fillStyle = css(col, a); for (let i = 0; i < c.n; i++) { ctx.beginPath(); ctx.ellipse(x + i * c.s * S * 0.55, y + oy * c.s * S - Math.sin(i * 1.7 + c.s) * S * 0.2, c.s * S * (0.5 + 0.12 * Math.sin(i * 2.3)), c.s * S * (0.24 + 0.06 * Math.cos(i * 1.9)), 0, 0, 6.3); ctx.fill(); } } }
        for (const [k, base, amp, col] of [[0.25, 7.5, 2.4, [86, 118, 150]], [0.45, 4.8, 1.8, [62, 96, 104]]]) {
          ctx.fillStyle = css(mix(mix([14, 20, 40], col, d.day), [150, 100, 110], d.dusk * 0.35)); ctx.beginPath(); ctx.moveTo(0, gy);
          for (let px = 0; px <= vw + 24; px += 24) { const wx = (px - vw / 2) / (S * k) + cam.x; ctx.lineTo(px, gy - (base + Math.sin(wx * 0.11 + k * 9) * amp + Math.sin(wx * 0.31) * amp * 0.4 + Math.sin(wx * 0.05 + 2) * amp) * S * 0.62); }
          ctx.lineTo(vw + 24, gy); ctx.fill();
        }
        void par;
      }
      // trees stand behind the street
      for (const t of treeSpots) { const sx = X(t.x); if (sx < -S * 6 || sx > vw + S * 6) continue; const tr = trees[t.v], wpx = tr.tw * S * t.s, hpx = tr.th * S * t.s; ctx.save(); ctx.translate(sx, gy); ctx.rotate(Math.sin(time * 0.7 + t.ph) * 0.012); blit(ctx, tr.cv, tr.night, d.night, -wpx / 2, -hpx, wpx, hpx); ctx.restore(); }
      // the buildings
      const b = state.built, lampsOn = b.streetlamps;
      for (const p of TD.projects) {
        const pl = plots[p.key]; if (!pl) continue; const x0 = X(pl.x0), wpx = pl.w * S; if (x0 > vw || x0 + wpx < 0) continue;
        if (b[p.key]) {
          const bb = get(p.key), age = (state.tick - b[p.key]) / 30, rise = b[p.key] <= 1 ? 1 : Math.min(1, age / 6), hpx = bb.h * S;
          if (rise < 1) { ctx.save(); ctx.beginPath(); ctx.rect(x0, gy - hpx * rise, wpx, hpx * rise); ctx.clip(); }
          blit(ctx, bb.cv, bb.night, d.night, x0, gy - hpx, wpx, hpx);
          if (rise < 1) { ctx.restore(); ctx.strokeStyle = '#8f5f37'; ctx.lineWidth = Math.max(1.5, S * 0.06); for (let x = 0; x <= pl.w; x += Math.max(1, pl.w / 3)) { ctx.beginPath(); ctx.moveTo(x0 + x * S, gy); ctx.lineTo(x0 + x * S, gy - hpx * rise - S * 0.6); ctx.stroke(); } for (let y = 1; y < bb.h * rise + 0.6; y += 1.2) { ctx.beginPath(); ctx.moveTo(x0, gy - y * S); ctx.lineTo(x0 + wpx, gy - y * S); ctx.stroke(); } }
        } else if (state.open(p.key)) {
          ctx.fillStyle = '#8f5f37'; for (const x of [0.3, pl.w - 0.4]) ctx.fillRect(x0 + x * S, gy - S * 0.5, S * 0.08, S * 0.5); ctx.strokeStyle = 'rgba(233,223,196,0.8)'; ctx.lineWidth = Math.max(1, S * 0.03); ctx.beginPath(); ctx.moveTo(x0 + 0.34 * S, gy - S * 0.42); ctx.lineTo(x0 + (pl.w - 0.36) * S, gy - S * 0.42); ctx.stroke();
          ctx.fillStyle = '#5b3a20'; ctx.fillRect(x0 + wpx / 2 - S * 0.04, gy - S * 0.9, S * 0.08, S * 0.9); ctx.fillStyle = '#e9dfc4'; ctx.fillRect(x0 + wpx / 2 - S * 0.5, gy - S * 1.25, S, S * 0.45); ctx.fillStyle = '#3a2a1c'; ctx.font = `600 ${Math.max(8, S * 0.2)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('PLOT', x0 + wpx / 2, gy - S * 1.02);
        }
      }
      // the depot in the yard, and the yard's fence
      blit(ctx, depot, depotNight, d.night, X(YARD.depot0 - 0.5), gy - 3 * S, 4 * S, 3 * S);
      ctx.fillStyle = '#6b4a2f'; for (const fx of [YARD.x0 - 0.1, YARD.x1 + 1.02]) { ctx.fillRect(X(fx), gy - S * 0.75, S * 0.08, S * 0.75); ctx.fillRect(X(fx) - S * 0.1, gy - S * 0.62, S * 0.28, S * 0.06); }
      // street lamps
      if (lampsOn) for (let x = 2; x < W - 2; x += 4) { if (x >= YARD.x0 - 1 && x <= YARD.x1 + 1) continue; const sx = X(x + 0.5); if (sx < -S || sx > vw + S) continue; ctx.fillStyle = '#23262c'; ctx.fillRect(sx - S * 0.035, gy - S * 3.2, S * 0.07, S * 3.2); ctx.fillRect(sx - S * 0.16, gy - S * 3.25, S * 0.32, S * 0.06); ctx.fillStyle = d.night > 0.35 ? '#fff0b8' : '#cfd6dc'; ctx.beginPath(); ctx.arc(sx, gy - S * 3.36, S * 0.13, 0, 6.3); ctx.fill(); }
      // people on the street
      if (gfx.life && S > 14) {
        const lv = Object.keys(b).length, n = Math.min(folk.length, 2 + lv), keys = Object.keys(b).filter(k => plots[k]);
        ctx.globalAlpha = 1 - d.night * 0.55;
        for (let i = 0; i < n && keys.length; i++) {
          const f = folk[i]; if (d.night > 0.7 && i % 3) continue;
          const pa = plots[keys[Math.floor(f.a * keys.length)]], pb = plots[keys[Math.floor(f.b * keys.length)]]; const xa = pa.x0 + pa.w / 2, xb = pb.x0 + pb.w / 2 + 0.01, span = Math.abs(xb - xa) + 2, ph = ((time * f.sp * 1.6 + f.ph) % (span * 2)) / span, k = ph < 1 ? ph : 2 - ph;
          const x = xa + (xb - xa) * k, sx = X(x); if (sx < -S || sx > vw + S) continue;
          ctx.save(); ctx.translate(sx, gy); ctx.scale(S * ((xb > xa) === (ph < 1) ? 1 : -1), S); drawMiner(ctx, { anim: 'walk', animT: time * f.sp + f.ph, bagW: 0, digDir: 0 }, { folk: true, coat: f.coat, helm: f.hat }); ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
    },
    /** Lights the surface adds to the light map at night: doors, windows, street lamps. -> [x, y, r, [r,g,b]] in tiles */
    lights(state, out) {
      const d = dayOf(state.time, state.dayLength); if (d.night < 0.25) return;
      const k = Math.min(1, (d.night - 0.25) * 2);
      for (const key of Object.keys(state.built)) { const pl = plots[key]; if (!pl) continue; for (const [lx, ly] of get(key).lamps) out.push([pl.x0 + lx, G - ly, 4.5, [1.0 * k, 0.78 * k, 0.45 * k]]); }
      if (state.built.streetlamps) for (let x = 2; x < W - 2; x += 4) { if (x >= YARD.x0 - 1 && x <= YARD.x1 + 1) continue; out.push([x + 0.5, G - 3.3, 6, [1.0 * k, 0.9 * k, 0.6 * k]]); }
      out.push([YARD.depot0 + 1.5, G - 1.2, 4, [0.9 * k, 0.7 * k, 0.4 * k]]);
      if (state.built.beacon) { const pl = plots.beacon; out.push([pl.x0 + pl.w / 2, G - 11.4, 16, [1.0, 0.85, 0.5]]); }
    },
    /** Lit windows, drawn after the light map so they shine. */
    glow(ctx, { X, Y, S, vw, time, state }) {
      const d = dayOf(state.time, state.dayLength), gy = Y(G); if (gy < 0) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const key of Object.keys(state.built)) {
        const pl = plots[key]; if (!pl) continue; const x0 = X(pl.x0); if (x0 > vw || x0 + pl.w * S < 0) continue; const bb = get(key), busy = !!state.job[key];
        bb.windows.forEach(([x, y, ww, hh, kind], i) => {
          let a = 0, col = '255,196,110';
          if (kind === 'fire') { a = busy ? 0.75 + Math.sin(time * 9 + i) * 0.15 : 0.12; col = '255,130,40'; }
          else if (kind === 'beacon') { a = 0.5 + d.night * 0.5; col = '255,214,130'; }
          else if (kind === 'clock') { a = d.night * 0.5; col = '255,236,190'; }
          else a = d.night > 0.3 && ((i * 7 + key.length * 3) % 5) !== 0 ? Math.min(0.85, (d.night - 0.3) * 1.6) : 0;
          if (a <= 0.02) return;
          ctx.fillStyle = `rgba(${col},${a})`; ctx.fillRect(x0 + x * S, gy - (y + hh) * S, ww * S, hh * S);
          if (a > 0.3) { const cx = x0 + (x + ww / 2) * S, cy = gy - (y + hh / 2) * S, r = S * (kind === 'beacon' ? 7 : 1.3); const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gg.addColorStop(0, `rgba(${col},${a * 0.2})`); gg.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = gg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
        });
        if (key === 'beacon' && state.ended) { const cx = x0 + pl.w / 2 * S, cy = gy - 11.4 * S, a = time * 0.5; ctx.fillStyle = 'rgba(255,224,150,0.13)'; for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * s * S * 40, cy + Math.sin(a) * s * S * 9 - S * 3); ctx.lineTo(cx + Math.cos(a) * s * S * 40, cy + Math.sin(a) * s * S * 9 + S * 3); ctx.fill(); } }
      }
      if (state.built.streetlamps && d.night > 0.35) for (let x = 2; x < W - 2; x += 4) { if (x >= YARD.x0 - 1 && x <= YARD.x1 + 1) continue; const sx = X(x + 0.5), cy = gy - S * 3.36; if (sx < -S * 3 || sx > vw + S * 3) continue; const gg = ctx.createRadialGradient(sx, cy, 0, sx, cy, S * 1.2); gg.addColorStop(0, 'rgba(255,230,160,0.5)'); gg.addColorStop(0.25, 'rgba(255,220,150,0.16)'); gg.addColorStop(1, 'rgba(255,220,150,0)'); ctx.fillStyle = gg; ctx.fillRect(sx - S * 1.2, cy - S * 1.2, S * 2.4, S * 2.4); }
      ctx.restore();
    },
    /** Chimneys that smoke now: -> [x, y, strength] in tiles (the works that are busy, homes in the evening). */
    smokers(state) {
      const out = [], d = dayOf(state.time, state.dayLength);
      for (const key of Object.keys(state.built)) { const pl = plots[key]; if (!pl) continue; const bb = built.get(key); if (!bb) continue; const works = !!D.town.recipes.find(r => r.at === key) || key === 'steamworks' || key === 'powerstation'; if (works ? !(state.job[key] || key === 'steamworks' || key === 'powerstation') : d.night < 0.2) continue; for (const [x, y, s] of bb.stacks) out.push([pl.x0 + x, G - y, s]); }
      return out;
    },
  };
  return api;
}
