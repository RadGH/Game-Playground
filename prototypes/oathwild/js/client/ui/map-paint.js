// The painted map (owner 2026-11-30: "Can we have a region map too. Stylized as always, nothing placeholder or mvp"):
// a region drawn as an old hand-inked map on parchment — watercolour washes over the land's own biomes, light from the
// north-west on the hills, ink rivers and lakes, little inked trees for the woods, peaks on the steep ground, roads as
// double ink lines, towns as clusters of red roofs — and, where the story has not reached yet, the land under a hatched
// grey fog with a dotted red edge and the chapter's wax seal. Painted once per region (and again when a chapter opens).
//
//   paintRegion(T, { locks, open, scale, heading, frame, areas })   areas = map.json areas (where each chapter's seal sits) → { canvas, w, h, toPx(x, z) → [px, py], scale, chapterSeals }
//   paper(ctx, w, h, seed)   the parchment alone (the World map lays its regions on it)
//   seal(ctx, x, y, r, text, state)   a wax seal with a roman numeral (state: 'done' | 'current' | 'closed')
//   inkLabel(ctx, text, x, y, { size, colour, italic })   lettering with a pale halo so it reads over any paint
import { BIOMES } from '../../world/terrain.js';

const WASH = {
  meadow: [182, 196, 128], wildgrass: [162, 178, 112], forest: [118, 150, 96], field: [218, 196, 132], village: [214, 190, 150],
  road: [196, 186, 132], trail: [190, 184, 128], boardwalk: [180, 160, 120], water: [128, 172, 196], shore: [222, 208, 160],
  marsh: [140, 160, 118], rock: [176, 166, 146],
};
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const INK = '#3b2a1a', INK_SOFT = 'rgba(59,42,26,.75)', RED_INK = '#8a2c1c';
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** Parchment: a warm paper with grain, fibres, a few stains and a darker, burnt edge. */
export function paper(ctx, w, h, seed = 7) {
  const r = rng(seed);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#efe2c2'); g.addColorStop(0.5, '#e8d8b2'); g.addColorStop(1, '#e2cfa4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {     // stains
    const x = r() * w, y = r() * h, rad = (0.06 + r() * 0.16) * Math.max(w, h);
    const s = ctx.createRadialGradient(x, y, 0, x, y, rad);
    s.addColorStop(0, `rgba(150,110,60,${0.04 + r() * 0.05})`); s.addColorStop(1, 'rgba(150,110,60,0)');
    ctx.fillStyle = s; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const n = Math.round(w * h / 90);
  for (let i = 0; i < n; i++) { ctx.fillStyle = r() < 0.5 ? `rgba(90,60,30,${r() * 0.06})` : `rgba(255,250,235,${r() * 0.08})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
  ctx.lineWidth = 0.6;
  for (let i = 0; i < n / 60; i++) { const x = r() * w, y = r() * h, a = r() * 6.28, l = 4 + r() * 14; ctx.strokeStyle = `rgba(120,90,50,${0.05 + r() * 0.06})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(80,50,20,0)'); v.addColorStop(0.75, 'rgba(90,58,24,.16)'); v.addColorStop(1, 'rgba(70,40,14,.5)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}

/** Lettering with a pale halo (reads over washes and stamps). */
export function inkLabel(ctx, text, x, y, { size = 16, colour = INK, italic = false, align = 'center', font = 'Cinzel', weight = 700, halo = 'rgba(244,233,204,.85)' } = {}) {
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}, Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.28); ctx.strokeText(text, x, y);
  ctx.fillStyle = colour; ctx.fillText(text, x, y);
  ctx.restore();
}

/** A wax seal: a lumpy disc, a rim, the numeral pressed in. state 'current' glows, 'closed' is dull, 'done' is darker. */
export function seal(ctx, x, y, R, text, state = 'current') {
  const base = state === 'closed' ? [118, 92, 86] : state === 'done' ? [112, 40, 28] : [168, 40, 26];
  ctx.save();
  if (state === 'current') { const glow = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.4); glow.addColorStop(0, 'rgba(255,214,130,.55)'); glow.addColorStop(1, 'rgba(255,214,130,0)'); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, R * 2.4, 0, 6.283); ctx.fill(); }
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * 6.283, rr = R * (1 + 0.07 * Math.sin(i * 2.7) + 0.05 * Math.sin(i * 5.3)); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  const g = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R * 1.1);
  g.addColorStop(0, `rgb(${base.map(v => Math.min(255, v + 70)).join(',')})`); g.addColorStop(0.6, `rgb(${base.join(',')})`); g.addColorStop(1, `rgb(${base.map(v => v * 0.6).join(',')})`);
  ctx.fillStyle = g; ctx.shadowColor = 'rgba(40,20,10,.45)'; ctx.shadowBlur = R * 0.4; ctx.shadowOffsetY = R * 0.12; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = `rgba(${base.map(v => v * 0.5).join(',')},.9)`; ctx.lineWidth = Math.max(1, R * 0.08); ctx.beginPath(); ctx.arc(x, y, R * 0.74, 0, 6.283); ctx.stroke();
  ctx.font = `700 ${Math.round(R * (text.length > 2 ? 0.72 : 0.9))}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40,10,4,.55)'; ctx.fillText(text, x + R * 0.04, y + R * 0.08);
  ctx.fillStyle = state === 'closed' ? 'rgba(230,214,200,.8)' : 'rgba(255,226,196,.95)'; ctx.fillText(text, x, y + R * 0.02);
  ctx.restore();
}

function tree(ctx, x, y, s, r) {
  const hue = r();
  ctx.fillStyle = 'rgba(60,40,20,.8)'; ctx.fillRect(x - s * 0.08, y, s * 0.16, s * 0.45);
  ctx.beginPath(); ctx.ellipse(x, y - s * 0.15, s * 0.5, s * 0.48, 0, 0, 6.283);
  ctx.fillStyle = `rgb(${Math.round(96 + hue * 26)},${Math.round(128 + hue * 22)},${Math.round(76 + hue * 14)})`; ctx.fill();
  ctx.lineWidth = Math.max(0.7, s * 0.09); ctx.strokeStyle = INK_SOFT; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - s * 0.17, y - s * 0.3, s * 0.16, 0, 6.283); ctx.fillStyle = 'rgba(235,240,200,.35)'; ctx.fill();
}
function pine(ctx, x, y, s, r) {
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.75); ctx.lineTo(x + s * 0.36, y + s * 0.2); ctx.lineTo(x - s * 0.36, y + s * 0.2); ctx.closePath();
  ctx.fillStyle = `rgb(${Math.round(70 + r() * 18)},${Math.round(106 + r() * 16)},${Math.round(78 + r() * 12)})`; ctx.fill();
  ctx.lineWidth = Math.max(0.7, s * 0.09); ctx.strokeStyle = INK_SOFT; ctx.stroke();
  ctx.fillStyle = 'rgba(60,40,20,.8)'; ctx.fillRect(x - s * 0.06, y + s * 0.2, s * 0.12, s * 0.22);
}
function peak(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x - s * 0.7, y + s * 0.3); ctx.lineTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.closePath();
  ctx.fillStyle = 'rgba(196,184,160,.95)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.lineTo(x + s * 0.05, y + s * 0.3); ctx.closePath();
  ctx.fillStyle = 'rgba(120,104,84,.55)'; ctx.fill();
  ctx.strokeStyle = INK_SOFT; ctx.lineWidth = Math.max(0.8, s * 0.07);
  ctx.beginPath(); ctx.moveTo(x - s * 0.7, y + s * 0.3); ctx.lineTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.stroke();
  for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(x + s * (0.05 + k * 0.12), y - s * (0.55 - k * 0.2)); ctx.lineTo(x + s * (0.05 + k * 0.12) - s * 0.1, y + s * 0.3); ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke(); }
}
function house(ctx, x, y, s, r) {
  ctx.fillStyle = '#efe4c8'; ctx.fillRect(x - s * 0.5, y - s * 0.2, s, s * 0.6);
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.7, s * 0.08); ctx.strokeRect(x - s * 0.5, y - s * 0.2, s, s * 0.6);
  ctx.beginPath(); ctx.moveTo(x - s * 0.62, y - s * 0.18); ctx.lineTo(x, y - s * 0.7); ctx.lineTo(x + s * 0.62, y - s * 0.18); ctx.closePath();
  ctx.fillStyle = r() < 0.5 ? '#a8432c' : '#8c5a34'; ctx.fill(); ctx.stroke();
}

/** Paint one region. T = the region's terrain; locks/open = chapters (or null). */
export function paintRegion(T, { locks = null, open = null, scale = null, heading = '', frame = true, areas = [], fogAll = false, drawSeals = true } = {}) {
  const Bn = T.bounds, G = T.biomeGrid;
  const wm = Bn.maxX - Bn.minX, hm = Bn.maxZ - Bn.minZ;
  const s = scale || Math.min(3, Math.max(1, 1500 / wm));
  const W = Math.round(wm * s), H = Math.round(hm * s);
  const toPx = (x, z) => [(x - Bn.minX) * s, (z - Bn.minZ) * s];
  const c = mk(W, H), x = c.getContext('2d');
  const r = rng(Math.round(wm * 13 + hm));
  paper(x, W, H, Math.round(wm));
  // ---- watercolour washes from the biomes (blurred, multiplied onto the paper)
  if (G) {
    const small = mk(G.nx, G.nz), sx = small.getContext('2d'), img = sx.createImageData(G.nx, G.nz);
    for (let k = 0; k < G.nz; k++) for (let i = 0; i < G.nx; i++) {
      const b = BIOMES[G.ids[k * G.nx + i]], col = WASH[b] || WASH.meadow, o = (k * G.nx + i) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
    sx.putImageData(img, 0, 0);
    const gx0 = (G.minX - Bn.minX) * s, gz0 = (G.minZ - Bn.minZ) * s, gw = G.nx * G.cell * s, gh = G.nz * G.cell * s;
    x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.85; x.filter = `blur(${Math.max(2, s * 2.2)}px)`; x.imageSmoothingEnabled = true;
    x.drawImage(small, gx0, gz0, gw, gh); x.restore();
    // ---- light from the north-west on the hills
    const sh = mk(G.nx, G.nz), shx = sh.getContext('2d'), si = shx.createImageData(G.nx, G.nz);
    for (let k = 0; k < G.nz; k++) for (let i = 0; i < G.nx; i++) {
      const wx = G.minX + (i + 0.5) * G.cell, wz = G.minZ + (k + 0.5) * G.cell;
      const dx = T.heightAt(wx + G.cell, wz) - T.heightAt(wx - G.cell, wz), dz = T.heightAt(wx, wz + G.cell) - T.heightAt(wx, wz - G.cell);
      const lit = Math.max(0, Math.min(1, 0.72 - (dx + dz) * 0.09));
      const v = Math.round(150 + lit * 105), o = (k * G.nx + i) * 4;
      si.data[o] = v; si.data[o + 1] = v * 0.97; si.data[o + 2] = v * 0.92; si.data[o + 3] = 255;
    }
    shx.putImageData(si, 0, 0);
    x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.55; x.filter = `blur(${Math.max(1.5, s * 1.5)}px)`; x.drawImage(sh, gx0, gz0, gw, gh); x.restore();
    // ---- water: an ink edge round a cool wash, and a few ripple strokes
    const wmask = mk(G.nx, G.nz), wmx = wmask.getContext('2d'), wi = wmx.createImageData(G.nx, G.nz);
    for (let k = 0; k < G.nz; k++) for (let i = 0; i < G.nx; i++) { const b = BIOMES[G.ids[k * G.nx + i]], o = (k * G.nx + i) * 4; if (b === 'water') { wi.data[o] = 255; wi.data[o + 3] = 255; } }
    wmx.putImageData(wi, 0, 0);
    const tint = (cv, col) => { const t = mk(cv.width, cv.height), tx = t.getContext('2d'); tx.drawImage(cv, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = col; tx.fillRect(0, 0, t.width, t.height); return t; };
    const big = mk(gw, gh), bx = big.getContext('2d'); bx.imageSmoothingEnabled = true; bx.filter = `blur(${Math.max(1, s * 1.2)}px)`; bx.drawImage(wmask, 0, 0, gw, gh);
    // sharpen the soft mask into a clean shape (alpha threshold), then outline it by drawing it nudged in ink
    const bd = bx.getImageData(0, 0, big.width, big.height); for (let i = 3; i < bd.data.length; i += 4) bd.data[i] = bd.data[i] > 110 ? 255 : 0; bx.putImageData(bd, 0, 0);
    const inkW = tint(big, 'rgba(46,82,104,.9)'), fillW = tint(big, 'rgb(142,184,204)');
    const o = Math.max(1, s * 0.9);
    for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o], [o * 0.7, o * 0.7], [-o * 0.7, o * 0.7], [o * 0.7, -o * 0.7], [-o * 0.7, -o * 0.7]]) x.drawImage(inkW, gx0 + dx, gz0 + dy);
    x.drawImage(fillW, gx0, gz0);
    x.save(); x.globalCompositeOperation = 'source-atop';
    const lake = mk(W, H), lx = lake.getContext('2d'); lx.drawImage(fillW, gx0, gz0); lx.globalCompositeOperation = 'source-in';
    lx.strokeStyle = 'rgba(255,255,255,.35)'; lx.lineWidth = Math.max(0.8, s * 0.5);
    for (let i = 0; i < W * H / 2600; i++) { const px = r() * W, py = r() * H, l = 6 + r() * 12; lx.beginPath(); lx.moveTo(px, py); lx.quadraticCurveTo(px + l / 2, py - 2, px + l, py); lx.stroke(); }
    x.restore(); x.drawImage(lake, 0, 0);
  }
  // ---- roads: a dark ink edge with a pale way inside; trails thinner and broken
  for (const rd of T.roads || []) {
    const pts = rd.pts.map(p => toPx(p.x, p.z));
    const main = rd.class === 'road';
    const line = (w, col, dash = []) => { x.save(); x.setLineDash(dash); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach(([px, py], n) => (n ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke(); x.restore(); };
    if (main) { line(Math.max(3, s * 3.4), 'rgba(86,58,32,.85)'); line(Math.max(1.6, s * 1.9), 'rgba(236,214,164,.95)'); }
    else { line(Math.max(1.4, s * 1.4), 'rgba(96,66,38,.75)', [Math.max(4, s * 5), Math.max(3, s * 3)]); }
  }
  // ---- woods and peaks as little inked stamps, painted top to bottom so the nearer ones overlap
  const stamps = [];
  const step = 9, ts = Math.max(6, s * 7.5);
  for (let wz = Bn.minZ + step / 2; wz < Bn.maxZ; wz += step) for (let wx = Bn.minX + step / 2; wx < Bn.maxX; wx += step) {
    const jx = wx + (r() - 0.5) * step * 0.8, jz = wz + (r() - 0.5) * step * 0.8;
    let f = 0; try { f = T.forestAt(jx, jz); } catch { f = 0; }
    const sl = T.slopeAt ? T.slopeAt(jx, jz) : 0;
    const w = T.waterAt?.(jx, jz);
    if (w && w.depth > -0.2) continue;
    if (sl > 30 && r() < 0.5) stamps.push({ k: 'peak', x: jx, z: jz });
    else if (f > 0.42 && r() < 0.35 + f * 0.6) stamps.push({ k: f > 0.7 && T.regionAt?.(jx, jz) === 'thornmere_wilds' && r() < 0.6 ? 'pine' : r() < 0.18 ? 'pine' : 'tree', x: jx, z: jz });
  }
  stamps.sort((a, b) => a.z - b.z);
  for (const st of stamps) { const [px, py] = toPx(st.x, st.z); if (st.k === 'peak') peak(x, px, py, ts * 1.6); else if (st.k === 'pine') pine(x, px, py, ts, r); else tree(x, px, py, ts, r); }
  // ---- towns: clusters of little houses
  for (const p of Object.values(T.places || {})) {
    if (p.kind !== 'town' || !p.at) continue;
    const [cx, cy] = toPx(p.at[0], p.at[1]), R = Math.max(14, (p.radius || 40) * s * 0.55), hs = Math.max(7, s * 7);
    const pts = []; for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = R * Math.sqrt((i + 0.5) / 9); pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8]); }
    pts.sort((a, b) => a[1] - b[1]).forEach(([hx, hy]) => house(x, hx, hy, hs, r));
  }
  // ---- chapters: the land the story has not reached, under a hatched fog behind a dotted red-ink edge
  const seals = [];
  if (fogAll) {   // the whole region not reached yet (the World map's Ashfield before the Vale's story ends)
    const fog = mk(W, H), fx = fog.getContext('2d');
    fx.fillStyle = 'rgba(108,112,120,.6)'; fx.fillRect(0, 0, W, H);
    fx.strokeStyle = 'rgba(40,40,48,.28)'; fx.lineWidth = Math.max(0.8, s * 0.7);
    for (let d = -H; d < W; d += Math.max(6, s * 7)) { fx.beginPath(); fx.moveTo(d, H); fx.lineTo(d + H, 0); fx.stroke(); }
    x.drawImage(fog, 0, 0);
  }
  if (locks?.has && open) {
    const cell = 6, nx = Math.ceil(wm / cell), nz = Math.ceil(hm / cell);
    const m = mk(nx, nz), mx = m.getContext('2d'), mi = mx.createImageData(nx, nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (locks.lockedAt(open, Bn.minX + (i + 0.5) * cell, Bn.minZ + (k + 0.5) * cell)) { const o = (k * nx + i) * 4; mi.data[o + 3] = 255; }
    mx.putImageData(mi, 0, 0);
    const fog = mk(W, H), fx = fog.getContext('2d');
    fx.imageSmoothingEnabled = true; fx.filter = `blur(${Math.max(2, s * 3)}px)`; fx.drawImage(m, 0, 0, W, H); fx.filter = 'none';
    const fd = fx.getImageData(0, 0, W, H);
    for (let i = 3; i < fd.data.length; i += 4) fd.data[i] = Math.min(255, Math.max(0, (fd.data[i] - 70) * 2.2));
    fx.putImageData(fd, 0, 0);
    fx.globalCompositeOperation = 'source-in';
    const fg = fx.createLinearGradient(0, 0, W, H); fg.addColorStop(0, 'rgba(118,122,128,.62)'); fg.addColorStop(1, 'rgba(96,100,108,.66)');
    fx.fillStyle = fg; fx.fillRect(0, 0, W, H);
    fx.globalCompositeOperation = 'source-atop'; fx.strokeStyle = 'rgba(40,40,48,.28)'; fx.lineWidth = Math.max(0.8, s * 0.7);
    const gap = Math.max(6, s * 7);
    for (let d = -H; d < W; d += gap) { fx.beginPath(); fx.moveTo(d, H); fx.lineTo(d + H, 0); fx.stroke(); }
    x.drawImage(fog, 0, 0);
    // the edge: red ink dots along the open / closed border
    x.save(); x.fillStyle = RED_INK;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const o = (k * nx + i) * 4 + 3, here = mi.data[o];
      const right = i + 1 < nx ? mi.data[o + 4] : here, down = k + 1 < nz ? mi.data[o + nx * 4] : here;
      if (here !== right && (i + k) % 2 === 0) { x.beginPath(); x.arc((i + 1) * cell * s, (k + 0.5) * cell * s, Math.max(1, s * 0.9), 0, 6.283); x.fill(); }
      if (here !== down && (i + k) % 2 === 0) { x.beginPath(); x.arc((i + 0.5) * cell * s, (k + 1) * cell * s, Math.max(1, s * 0.9), 0, 6.283); x.fill(); }
    }
    x.restore();
  }
  if (locks?.has) {
    const cur = open ? [...locks.chapters].reverse().find(ch => open.has(ch.id)) : null;
    for (const ch of locks.chapters) {
      const mine = areas.filter(a => ch.areas.includes(a.id));
      if (!mine.length) continue;
      let sx = 0, sz = 0, sw = 0; for (const a of mine) { const w = a.radius; sx += a.at[0] * w; sz += a.at[1] * w; sw += w; }
      const [px, py] = toPx(sx / sw, sz / sw);
      const state = !open || open.has(ch.id) ? (cur && cur.id === ch.id ? 'current' : 'done') : 'closed';
      seals.push({ ch, px, py, state });
    }
    const R = Math.max(13, s * 13);
    for (const sl of drawSeals ? seals : []) {
      seal(x, sl.px, sl.py, R, ROMAN[sl.ch.n] || String(sl.ch.n), sl.state);
      inkLabel(x, sl.ch.title, sl.px, sl.py + R * 1.75, { size: Math.max(12, s * 11), colour: sl.state === 'closed' ? '#4a4a52' : INK });
      if (sl.state === 'closed') inkLabel(x, 'Closed', sl.px, sl.py + R * 2.75, { size: Math.max(10, s * 8.5), colour: RED_INK, italic: true, font: 'Alegreya Sans', weight: 700 });
    }
  }
  if (frame) drawFrame(x, W, H, heading, s);
  return { canvas: c, w: W, h: H, toPx, scale: s, chapterSeals: seals };
}

/** A double ink border with corner knots, a compass rose and a title ribbon. */
export function drawFrame(x, W, H, title, s = 1) {
  const m = Math.max(8, Math.min(W, H) * 0.012);
  x.save();
  x.strokeStyle = 'rgba(60,40,20,.85)'; x.lineWidth = Math.max(2, m * 0.35); x.strokeRect(m, m, W - m * 2, H - m * 2);
  x.lineWidth = Math.max(1, m * 0.12); x.strokeRect(m * 1.7, m * 1.7, W - m * 3.4, H - m * 3.4);
  for (const [cx, cy] of [[m * 1.35, m * 1.35], [W - m * 1.35, m * 1.35], [m * 1.35, H - m * 1.35], [W - m * 1.35, H - m * 1.35]]) {
    x.fillStyle = '#7a5428'; x.beginPath(); x.moveTo(cx, cy - m * 0.9); x.lineTo(cx + m * 0.9, cy); x.lineTo(cx, cy + m * 0.9); x.lineTo(cx - m * 0.9, cy); x.closePath(); x.fill(); x.stroke();
  }
  // compass rose (bottom right)
  const R = Math.max(30, Math.min(W, H) * 0.07), cx = W - R * 1.6, cy = H - R * 1.6;
  x.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2, long = i % 2 === 0, L = long ? R : R * 0.55, wdt = long ? R * 0.16 : R * 0.12;
    const tx = Math.cos(a) * L, ty = Math.sin(a) * L, px = Math.cos(a + Math.PI / 2) * wdt, py = Math.sin(a + Math.PI / 2) * wdt;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(px, py); x.lineTo(tx, ty); x.closePath(); x.fillStyle = long ? '#3b2a1a' : '#6b4a2a'; x.fill();
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-px, -py); x.lineTo(tx, ty); x.closePath(); x.fillStyle = '#efe0bc'; x.fill(); x.strokeStyle = 'rgba(59,42,26,.9)'; x.lineWidth = 1; x.stroke();
  }
  x.beginPath(); x.arc(0, 0, R * 0.16, 0, 6.283); x.fillStyle = '#a8432c'; x.fill(); x.stroke();
  x.setTransform(1, 0, 0, 1, 0, 0);
  inkLabel(x, 'N', cx, cy - R * 1.22, { size: Math.max(14, R * 0.36) });
  // title ribbon (top left)
  if (title) {
    x.font = `700 ${Math.max(18, Math.round(Math.min(W, H) * 0.035))}px Cinzel, Georgia, serif`;
    const tw = x.measureText(title).width, th = Math.max(18, Math.min(W, H) * 0.035), rx = m * 3, ry = m * 3, rw = tw + th * 2.2, rh = th * 1.9;
    x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx + rw, ry); x.lineTo(rx + rw - th * 0.5, ry + rh / 2); x.lineTo(rx + rw, ry + rh); x.lineTo(rx, ry + rh); x.lineTo(rx + th * 0.5, ry + rh / 2); x.closePath();
    const g = x.createLinearGradient(0, ry, 0, ry + rh); g.addColorStop(0, '#f3e6c4'); g.addColorStop(1, '#dcc493');
    x.fillStyle = g; x.shadowColor = 'rgba(40,20,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 2; x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = 'rgba(70,46,22,.9)'; x.lineWidth = 1.5; x.stroke();
    inkLabel(x, title, rx + rw / 2, ry + rh / 2 + 1, { size: th, halo: 'rgba(0,0,0,0)' });
  }
  x.restore();
}
