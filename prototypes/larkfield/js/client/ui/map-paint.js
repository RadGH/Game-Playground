// The painted valley (PLAN §3.12; copied from Oathwild js/client/ui/map-paint.js and re-themed for the countryside): an
// old hand-inked county map on parchment — watercolour washes for meadow, woodland, orchard and the high meadows, light
// from the north-west on the hills, ink-edged water with ripples, the Brannock as a blue ribbon, tarmac roads as a grey
// double line, gravel lanes brown, tracks dashed and footpaths dotted, buildings as little roofs, your farm with its
// tilled ground painted from farm state, and every locked area under a hatched fog behind a dotted red edge with its
// town project's wax seal. Painted once at day start and again when a project opens (map.js keeps the canvas).
// Words are NOT painted: map.js lays names and pins as page text in the same scaled box (readable at every zoom).
//
//   paintValley(world, { open, soil, farmBox, size }) → { canvas, W, H, scale, toPx(x, z) → [px, py], seals: [{ id, project, px, py }] }
//   world = { map: data/world/map.json, brief: brief.json, towns: towns.json }   open = state-layer open ids
//   paper(ctx, w, h, seed) · seal(ctx, x, y, r, text, state) — as in Oathwild
import { projectNo, ROMAN, worldToPx } from './map-data.js';

const INK = '#3b2a1a', INK_SOFT = 'rgba(59,42,26,.72)', RED_INK = '#8a2c1c';
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** Parchment: a warm paper with grain, fibres, a few stains and a darker edge. */
export function paper(ctx, w, h, seed = 7) {
  const r = rng(seed);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#f1e6c8'); g.addColorStop(0.5, '#ebdcb8'); g.addColorStop(1, '#e4d2aa');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const x = r() * w, y = r() * h, rad = (0.06 + r() * 0.16) * Math.max(w, h);
    const s = ctx.createRadialGradient(x, y, 0, x, y, rad);
    s.addColorStop(0, `rgba(150,110,60,${0.04 + r() * 0.05})`); s.addColorStop(1, 'rgba(150,110,60,0)');
    ctx.fillStyle = s; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const n = Math.round(w * h / 110);
  for (let i = 0; i < n; i++) { ctx.fillStyle = r() < 0.5 ? `rgba(90,60,30,${r() * 0.06})` : `rgba(255,250,235,${r() * 0.08})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(80,50,20,0)'); v.addColorStop(0.78, 'rgba(90,58,24,.14)'); v.addColorStop(1, 'rgba(70,40,14,.42)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}

/** A wax seal: a lumpy disc, a rim, the project's numeral pressed in. state 'open' is darker, 'closed' glows a little. */
export function seal(ctx, x, y, R, text, state = 'closed') {
  const base = state === 'open' ? [112, 40, 28] : [168, 40, 26];
  ctx.save();
  if (state === 'closed') { const glow = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.2); glow.addColorStop(0, 'rgba(255,214,130,.45)'); glow.addColorStop(1, 'rgba(255,214,130,0)'); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, R * 2.2, 0, 6.283); ctx.fill(); }
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * 6.283, rr = R * (1 + 0.07 * Math.sin(i * 2.7) + 0.05 * Math.sin(i * 5.3)); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  const g = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R * 1.1);
  g.addColorStop(0, `rgb(${base.map(v => Math.min(255, v + 70)).join(',')})`); g.addColorStop(0.6, `rgb(${base.join(',')})`); g.addColorStop(1, `rgb(${base.map(v => v * 0.6).join(',')})`);
  ctx.fillStyle = g; ctx.shadowColor = 'rgba(40,20,10,.45)'; ctx.shadowBlur = R * 0.4; ctx.shadowOffsetY = R * 0.12; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = `rgba(${base.map(v => v * 0.5).join(',')},.9)`; ctx.lineWidth = Math.max(1, R * 0.08); ctx.beginPath(); ctx.arc(x, y, R * 0.74, 0, 6.283); ctx.stroke();
  ctx.font = `800 ${Math.round(R * (text.length > 2 ? 0.66 : 0.86))}px Fraunces, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40,10,4,.55)'; ctx.fillText(text, x + R * 0.04, y + R * 0.08);
  ctx.fillStyle = 'rgba(255,226,196,.95)'; ctx.fillText(text, x, y + R * 0.02);
  ctx.restore();
}

// ---- little inked stamps
function tree(ctx, x, y, s, r, tint = 0) {
  const hue = r();
  ctx.fillStyle = 'rgba(60,40,20,.8)'; ctx.fillRect(x - s * 0.08, y, s * 0.16, s * 0.42);
  ctx.beginPath(); ctx.ellipse(x, y - s * 0.15, s * 0.5, s * 0.46, 0, 0, 6.283);
  ctx.fillStyle = `rgb(${Math.round(92 + hue * 26 + tint * 40)},${Math.round(128 + hue * 22 + tint * 10)},${Math.round(70 + hue * 14)})`; ctx.fill();
  ctx.lineWidth = Math.max(0.7, s * 0.09); ctx.strokeStyle = INK_SOFT; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - s * 0.17, y - s * 0.3, s * 0.15, 0, 6.283); ctx.fillStyle = 'rgba(235,240,200,.35)'; ctx.fill();
}
function pine(ctx, x, y, s, r) {
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.75); ctx.lineTo(x + s * 0.34, y + s * 0.2); ctx.lineTo(x - s * 0.34, y + s * 0.2); ctx.closePath();
  ctx.fillStyle = `rgb(${Math.round(64 + r() * 18)},${Math.round(100 + r() * 16)},${Math.round(74 + r() * 12)})`; ctx.fill();
  ctx.lineWidth = Math.max(0.7, s * 0.09); ctx.strokeStyle = INK_SOFT; ctx.stroke();
  ctx.fillStyle = 'rgba(60,40,20,.8)'; ctx.fillRect(x - s * 0.06, y + s * 0.2, s * 0.12, s * 0.2);
}
function fruitTree(ctx, x, y, s, r) {
  tree(ctx, x, y, s * 0.8, r, 0.2);
  ctx.fillStyle = r() < 0.5 ? '#c4506a' : '#e8962e';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (r() - 0.5) * s * 0.5, y - s * 0.2 + (r() - 0.5) * s * 0.4, Math.max(0.8, s * 0.07), 0, 6.283); ctx.fill(); }
}
function peak(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x - s * 0.7, y + s * 0.3); ctx.lineTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.closePath();
  ctx.fillStyle = 'rgba(196,184,150,.95)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.lineTo(x + s * 0.05, y + s * 0.3); ctx.closePath();
  ctx.fillStyle = 'rgba(110,96,70,.5)'; ctx.fill();
  ctx.strokeStyle = INK_SOFT; ctx.lineWidth = Math.max(0.8, s * 0.06);
  ctx.beginPath(); ctx.moveTo(x - s * 0.7, y + s * 0.3); ctx.lineTo(x - s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.7, y + s * 0.3); ctx.stroke();
}
function roofs(ctx, h, toPx, s, r) {
  const [cx, cy] = toPx(h.at[0], h.at[1]);
  const w = Math.max(3, h.w * s), d = Math.max(2.5, h.d * s), turned = Math.abs(Math.sin(h.facing || 0)) > 0.7;
  const W = turned ? d : w, D = turned ? w : d;
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(40,30,20,.25)'; ctx.fillRect(-W / 2 + 1, -D / 2 + 1.5, W, D);
  ctx.fillStyle = ['#a8432c', '#8c5a34', '#7a6a5a', '#b0603a'][Math.floor(r() * 4)]; ctx.fillRect(-W / 2, -D / 2, W, D);
  ctx.fillStyle = 'rgba(255,240,210,.28)'; if (turned) ctx.fillRect(-W / 2, -D / 2, W / 2, D); else ctx.fillRect(-W / 2, -D / 2, W, D / 2);
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.6, s * 0.5); ctx.strokeRect(-W / 2, -D / 2, W, D);
  ctx.beginPath(); if (turned) { ctx.moveTo(0, -D / 2); ctx.lineTo(0, D / 2); } else { ctx.moveTo(-W / 2, 0); ctx.lineTo(W / 2, 0); } ctx.stroke();
  ctx.restore();
}
const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const inRect = (a, x, z) => a && x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3];
const inEll = (l, x, z, grow = 0) => ((x - l.at[0]) / (l.radius[0] + grow)) ** 2 + ((z - l.at[1]) / (l.radius[1] + grow)) ** 2 <= 1;

/** Paint the valley. */
export function paintValley(world, { open = [], soil = null, farmBox = null, size = 2048 } = {}) {
  const map = world.map || {}, brief = world.brief || {}, towns = world.towns || {};
  const B = map.bounds || brief.bounds || { minX: -1280, maxX: 1280, minZ: -1280, maxZ: 1280 };
  const wm = B.maxX - B.minX, hm = B.maxZ - B.minZ;
  const { s, W, H, toPx } = worldToPx(B, size);
  const c = mk(W, H), x = c.getContext('2d');
  const r = rng(map.seed || 1);
  const opened = new Set(open);
  paper(x, W, H, 11);
  const areas = brief.places || map.places || {};
  const lakes = map.lakes || brief.lakes || [];
  const wet = (wx, wz) => lakes.some(l => inEll(l, wx, wz, 4)) || (map.rivers || []).some(rv => nearLine(rv.pts, wx, wz, (rv.width || 10) * 0.8 + 4));

  // ---- washes (multiplied onto the paper, soft-edged)
  const wash = mk(W, H), w = wash.getContext('2d');
  w.fillStyle = 'rgb(186,198,132)'; w.fillRect(0, 0, W, H);
  const area = (a, col) => { if (!a?.area) return; const [x0, z0, x1, z1] = a.area, [px, py] = toPx(x0, z0), [qx, qy] = toPx(x1, z1); w.fillStyle = col; w.fillRect(px, py, qx - px, qy - py); };
  area(areas.meadows, 'rgb(200,206,138)');
  area(areas.haskett_wood, 'rgb(126,154,98)');
  area(areas.orchard_rise, 'rgb(190,196,120)');
  for (const p of brief.plateaus || []) { w.fillStyle = 'rgb(206,204,148)'; w.beginPath(); p.poly.forEach(([px, pz], i) => { const [a, b] = toPx(px, pz); if (i) w.lineTo(a, b); else w.moveTo(a, b); }); w.closePath(); w.fill(); }
  // the farm's home field and the valley's settlements: warmer ground
  for (const st of Object.values(map.settlements || {})) { if (!st.pad) continue; const [px, py] = toPx(st.pad[0], st.pad[1]), [qx, qy] = toPx(st.pad[2], st.pad[3]); w.fillStyle = 'rgb(216,200,150)'; w.fillRect(px, py, qx - px, qy - py); }
  x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.85; x.filter = `blur(${Math.max(3, 18 * s)}px)`; x.drawImage(wash, 0, 0); x.restore();

  // ---- hills: light from the north-west, shade to the south-east, and the world's edge rising
  for (const h of [...(brief.hills || [])]) {
    const [cx, cy] = toPx(h.at[0], h.at[1]), R = h.radius * s, st = h.stretch || [1, 1];
    x.save(); x.translate(cx, cy); x.scale(st[0], st[1]);
    const sh = x.createRadialGradient(R * 0.25, R * 0.25, R * 0.1, 0, 0, R);
    sh.addColorStop(0, `rgba(90,70,40,${Math.min(0.32, 0.1 + h.height / 160)})`); sh.addColorStop(1, 'rgba(90,70,40,0)');
    x.fillStyle = sh; x.beginPath(); x.arc(0, 0, R, 0, 6.283); x.fill();
    const li = x.createRadialGradient(-R * 0.3, -R * 0.3, 0, -R * 0.2, -R * 0.2, R * 0.7);
    li.addColorStop(0, 'rgba(255,248,220,.35)'); li.addColorStop(1, 'rgba(255,248,220,0)');
    x.fillStyle = li; x.beginPath(); x.arc(0, 0, R, 0, 6.283); x.fill();
    x.restore();
  }
  const edge = (brief.ground?.edge?.width || 120) * s;
  for (const [x0, y0, x1, y1, dx, dy] of [[0, 0, W, edge, 0, 1], [0, H - edge, W, H, 0, -1], [0, 0, edge, H, 1, 0], [W - edge, 0, W, H, -1, 0]]) {
    const g = x.createLinearGradient(dx < 0 ? x1 : x0, dy < 0 ? y1 : y0, dx > 0 ? x1 : dx < 0 ? x0 : x0, dy > 0 ? y1 : dy < 0 ? y0 : y0);
    g.addColorStop(0, 'rgba(110,86,52,.28)'); g.addColorStop(1, 'rgba(110,86,52,0)');
    x.fillStyle = g; x.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  // the plateau's scarp: short ink hachures along its edge
  for (const p of brief.plateaus || []) {
    x.strokeStyle = 'rgba(80,58,30,.55)'; x.lineWidth = Math.max(0.8, s * 1.1);
    for (let i = 0; i < p.poly.length; i++) {
      const [ax, az] = p.poly[i], [bx, bz] = p.poly[(i + 1) % p.poly.length];
      if ([ax, bx].every(v => Math.abs(Math.abs(v) - 1280) < 1) || [az, bz].every(v => Math.abs(Math.abs(v) - 1280) < 1)) continue;   // the world edge is no scarp
      const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 9), nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let k = 0; k <= n; k++) { const t = k / Math.max(1, n), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, [u, v] = toPx(px, pz), [u2, v2] = toPx(px - nx * 10, pz - nz * 10); x.beginPath(); x.moveTo(u, v); x.lineTo(u2, v2); x.stroke(); }
    }
  }

  // ---- water: the lakes and the farm pond, ink-edged, with ripples; the river as a ribbon
  const waterPath = (l, grow = 0) => { const [cx, cy] = toPx(l.at[0], l.at[1]); x.beginPath(); x.ellipse(cx, cy, (l.radius[0] + grow) * s, (l.radius[1] + grow) * s, 0, 0, 6.283); };
  for (const rv of map.rivers || []) {
    const pts = rv.pts.map(([px, pz]) => toPx(px, pz));
    const line = (wd, col) => { x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.restore(); };
    line(Math.max(4, (rv.width || 14) * s + 3), 'rgba(46,82,104,.85)'); line(Math.max(2.5, (rv.width || 14) * s), 'rgb(142,184,204)');
    line(Math.max(0.6, (rv.width || 14) * s * 0.15), 'rgba(255,255,255,.35)');
  }
  for (const l of lakes) { waterPath(l, 1.5 / s); x.fillStyle = 'rgba(46,82,104,.9)'; x.fill(); waterPath(l); x.fillStyle = 'rgb(142,184,204)'; x.fill(); }
  for (const l of lakes) {
    x.save(); waterPath(l); x.clip();
    x.strokeStyle = 'rgba(255,255,255,.38)'; x.lineWidth = Math.max(0.8, s * 1.2);
    const [cx, cy] = toPx(l.at[0], l.at[1]), rx = l.radius[0] * s, ry = l.radius[1] * s, n = Math.max(2, Math.round(rx * ry / 260));
    for (let i = 0; i < n; i++) { const px = cx + (r() * 2 - 1) * rx, py = cy + (r() * 2 - 1) * ry, L = 5 + r() * 10; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + L / 2, py - 2, px + L, py); x.stroke(); }
    x.restore();
  }
  for (const isle of map.islands || brief.islands || []) {
    const [cx, cy] = toPx(isle.at[0], isle.at[1]);
    x.beginPath(); x.ellipse(cx, cy, isle.radius[0] * s, isle.radius[1] * s, 0, 0, 6.283); x.fillStyle = 'rgb(206,200,150)'; x.fill(); x.strokeStyle = 'rgba(46,82,104,.9)'; x.lineWidth = Math.max(1, s * 1.5); x.stroke();
  }

  // ---- your farm: the home field, then every tilled tile (soil = the journal's kept tiles; farmBox = tiles.farm)
  const farm = map.farm;
  if (farm?.field) {
    const o = farm.origin, [px, py] = toPx(o[0] + farm.field[0], o[1] + farm.field[1]), [qx, qy] = toPx(o[0] + farm.field[2], o[1] + farm.field[3]);
    x.fillStyle = 'rgba(196,168,110,.55)'; x.fillRect(px, py, qx - px, qy - py);
    x.strokeStyle = 'rgba(120,88,50,.45)'; x.lineWidth = Math.max(0.6, s * 0.6);
    for (let yy = py + 2; yy < qy; yy += Math.max(2, s * 3)) { x.beginPath(); x.moveTo(px, yy); x.lineTo(qx, yy); x.stroke(); }
    x.strokeStyle = 'rgba(80,56,30,.7)'; x.strokeRect(px, py, qx - px, qy - py);
  }
  if (soil && farmBox) {
    for (const [key, v] of Object.entries(soil)) {
      const [i, j] = key.split(',').map(Number), [px, py] = toPx(farmBox.x0 + i, farmBox.z0 + j);
      x.fillStyle = v[2] ? '#6a8a3a' : '#6e4a2a'; x.fillRect(px, py, Math.max(1, s), Math.max(1, s));
    }
  }

  // ---- woods, orchards, peaks: little stamps, painted top to bottom so the nearer ones overlap
  const stamps = [], ts = Math.max(9, s * 20);
  const step = 24;
  for (let wz = B.minZ + step / 2; wz < B.maxZ; wz += step) for (let wx = B.minX + step / 2; wx < B.maxX; wx += step) {
    const jx = wx + (r() - 0.5) * step * 0.9, jz = wz + (r() - 0.5) * step * 0.9;
    if (wet(jx, jz)) continue;
    if (Object.values(map.settlements || {}).some(st => inRect(st.pad, jx, jz))) continue;
    const roadNear = (map.roads || []).some(rd => rd.tier !== 'path' && nearLine(rd.pts, jx, jz, (rd.width || 5) + 3, 6));
    if (roadNear) continue;
    if (inRect(areas.haskett_wood?.area, jx, jz)) { if (r() < 0.8) stamps.push({ k: r() < 0.3 ? 'pine' : 'tree', x: jx, z: jz }); continue; }
    if (inRect(areas.orchard_rise?.area, jx, jz)) { if ((Math.round((jx - B.minX) / step) + Math.round((jz - B.minZ) / step)) % 2 === 0 && r() < 0.5) stamps.push({ k: 'fruit', x: jx, z: jz }); continue; }
    const p = (brief.plateaus || []).find(pl => inPoly(pl.poly, jx, jz));
    if (p) { if (r() < 0.05) stamps.push({ k: 'pine', x: jx, z: jz }); continue; }
    const hill = (brief.hills || []).find(h => Math.hypot((jx - h.at[0]) / (h.stretch?.[0] || 1), (jz - h.at[1]) / (h.stretch?.[1] || 1)) < h.radius * 0.8);
    if (hill) { if (r() < 0.12) stamps.push({ k: r() < 0.5 ? 'pine' : 'tree', x: jx, z: jz }); continue; }
    if (r() < 0.04) stamps.push({ k: 'tree', x: jx, z: jz });
  }
  if (farm?.woodlot) { const o = farm.origin, [a, b, c2, d] = farm.woodlot; for (let k = 0; k < 7; k++) stamps.push({ k: 'tree', x: o[0] + a + r() * (c2 - a), z: o[1] + b + r() * (d - b) }); }
  for (const isle of map.islands || []) for (let k = 0; k < 6; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.7; stamps.push({ k: 'tree', x: isle.at[0] + Math.cos(a) * isle.radius[0] * d, z: isle.at[1] + Math.sin(a) * isle.radius[1] * d }); }
  stamps.sort((a, b) => a.z - b.z);
  for (const st of stamps) { const [px, py] = toPx(st.x, st.z); if (st.k === 'pine') pine(x, px, py, ts, r); else if (st.k === 'fruit') fruitTree(x, px, py, ts, r); else tree(x, px, py, ts, r); }
  for (const h of brief.hills || []) if (h.height >= 20) { const [cx, cy] = toPx(h.at[0], h.at[1]); peak(x, cx - ts, cy, ts * 2.2); peak(x, cx + ts * 0.9, cy + ts * 0.4, ts * 1.6); }

  // ---- roads: tarmac grey double line, gravel brown, tracks dashed, footpaths dotted
  const TIER = { highway: 0, road: 1, track: 2, path: 3 };
  for (const rd of [...(map.roads || [])].sort((a, b) => (TIER[b.tier] ?? 1) - (TIER[a.tier] ?? 1))) {
    const pts = rd.pts.map(([px, pz]) => toPx(px, pz));
    const line = (wd, col, dash = []) => { x.save(); x.setLineDash(dash); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.restore(); };
    const wd = Math.max(2, (rd.width || 5) * s);
    if (rd.surface === 'tarmac') { line(wd + 2.4, 'rgba(60,58,56,.9)'); line(wd, 'rgb(170,168,160)'); if (rd.centreLine) line(Math.max(0.6, s * 0.4), 'rgba(250,246,230,.8)', [3, 3]); }
    else if (rd.surface === 'gravel') { line(wd + 2, 'rgba(86,58,32,.85)'); line(wd, 'rgba(232,212,164,.95)'); }
    else if (rd.tier === 'track') line(Math.max(1.4, wd * 0.6), 'rgba(96,66,38,.8)', [Math.max(4, s * 6), Math.max(3, s * 4)]);
    else line(Math.max(1.2, wd * 0.45), 'rgba(96,66,38,.75)', [1, Math.max(3, s * 4)]);
  }
  // crossings: a bridge when it is open, broken stones when not
  for (const cr of map.crossings || []) {
    const [ax, ay] = toPx(cr.bridge.a[0], cr.bridge.a[1]), [bx, by] = toPx(cr.bridge.b[0], cr.bridge.b[1]);
    const isOpen = opened.has(cr.project) || opened.has(cr.id);
    x.save(); x.lineCap = 'butt';
    x.strokeStyle = INK; x.lineWidth = Math.max(4, cr.bridge.width * s + 3); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
    x.strokeStyle = '#d8ccb0'; x.lineWidth = Math.max(2.5, cr.bridge.width * s); x.setLineDash(isOpen ? [] : [3, 4]); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
    x.restore();
  }
  // ---- buildings: little roofs
  for (const t of Object.values(towns)) for (const h of t?.houses || []) roofs(x, h, toPx, s, r);

  // ---- locked areas: fog with hatching behind a dotted red-ink edge, and the project's wax seal
  const seals = [];
  const locked = map.locked || [];
  for (const L of locked) {
    if (opened.has(L.project)) continue;
    x.save();
    x.beginPath(); L.poly.forEach(([px, pz], i) => { const [a, b] = toPx(px, pz); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.closePath();
    x.fillStyle = 'rgba(112,116,124,.5)'; x.fill();
    x.clip();
    x.strokeStyle = 'rgba(40,40,48,.25)'; x.lineWidth = Math.max(0.8, s * 1.1);
    for (let d = -H; d < W; d += Math.max(6, s * 9)) { x.beginPath(); x.moveTo(d, H); x.lineTo(d + H, 0); x.stroke(); }
    x.restore();
    x.save(); x.setLineDash([Math.max(1.5, s * 2), Math.max(3, s * 4)]); x.strokeStyle = RED_INK; x.lineWidth = Math.max(1.4, s * 1.8); x.lineCap = 'round';
    x.beginPath(); L.poly.forEach(([px, pz], i) => { const [a, b] = toPx(px, pz); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.closePath(); x.stroke(); x.restore();
    const at = sealAt(L, map, brief);
    const [px, py] = toPx(at[0], at[1]);
    // the seal itself is a pin in map.js (same box, readable at every zoom); seal() stays for a printed copy
    seals.push({ id: L.id, project: L.project, px, py, at });
  }
  // ---- a double ink border with corner knots and a compass rose (words are page text in map.js)
  frame(x, W, H, s);
  return { canvas: c, W, H, scale: s, toPx, seals };
}

/** Where a locked area's seal sits: its barrier site on the road when there is one, else the middle of its shape kept
 *  inside the world (the haskett poly reaches the map's edge). */
export function sealAt(L, map, brief) {
  const site = brief?.sites?.[map?.locked && brief?.locked?.find?.(b => b.id === L.id)?.site];
  if (site?.at && Array.isArray(site.at)) return site.at;
  const cr = (map?.crossings || []).find(c => c.project === L.project);
  if (cr) return [Math.max(cr.bridge.a[0], cr.bridge.b[0]) + 70, (cr.bridge.a[1] + cr.bridge.b[1]) / 2];
  let sx = 0, sz = 0; for (const [px, pz] of L.poly) { sx += px; sz += pz; }
  const B = map?.bounds || { minX: -1280, maxX: 1280, minZ: -1280, maxZ: 1280 };
  return [Math.max(B.minX + 160, Math.min(B.maxX - 160, sx / L.poly.length)), Math.max(B.minZ + 160, Math.min(B.maxZ - 160, sz / L.poly.length))];
}

function nearLine(pts, x, z, d, stride = 1) {
  for (let i = stride; i < pts.length; i += stride) {
    const [ax, az] = pts[i - stride], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < d) return true;
  }
  return false;
}

function frame(x, W, H, s) {
  const m = Math.max(8, Math.min(W, H) * 0.012);
  x.save();
  x.strokeStyle = 'rgba(60,40,20,.85)'; x.lineWidth = Math.max(2, m * 0.35); x.strokeRect(m, m, W - m * 2, H - m * 2);
  x.lineWidth = Math.max(1, m * 0.12); x.strokeRect(m * 1.7, m * 1.7, W - m * 3.4, H - m * 3.4);
  for (const [cx, cy] of [[m * 1.35, m * 1.35], [W - m * 1.35, m * 1.35], [m * 1.35, H - m * 1.35], [W - m * 1.35, H - m * 1.35]]) {
    x.fillStyle = '#7a5428'; x.beginPath(); x.moveTo(cx, cy - m * 0.9); x.lineTo(cx + m * 0.9, cy); x.lineTo(cx, cy + m * 0.9); x.lineTo(cx - m * 0.9, cy); x.closePath(); x.fill(); x.stroke();
  }
  const R = Math.max(30, Math.min(W, H) * 0.06), cx = W - R * 1.7, cy = H - R * 1.7;
  x.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2, long = i % 2 === 0, L = long ? R : R * 0.55, wd = long ? R * 0.16 : R * 0.12;
    const tx = Math.cos(a) * L, ty = Math.sin(a) * L, px = Math.cos(a + Math.PI / 2) * wd, py = Math.sin(a + Math.PI / 2) * wd;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(px, py); x.lineTo(tx, ty); x.closePath(); x.fillStyle = long ? '#3b2a1a' : '#6b4a2a'; x.fill();
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-px, -py); x.lineTo(tx, ty); x.closePath(); x.fillStyle = '#efe0bc'; x.fill(); x.strokeStyle = 'rgba(59,42,26,.9)'; x.lineWidth = 1; x.stroke();
  }
  x.beginPath(); x.arc(0, 0, R * 0.16, 0, 6.283); x.fillStyle = '#a8432c'; x.fill(); x.stroke();
  x.restore();
}
