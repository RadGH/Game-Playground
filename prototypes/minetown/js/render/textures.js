// Mine Town textures: every rock, ore, lump and edge is painted here in code at start-up (no picture files).
// Each rock is one seamless picture four tiles square, so strata and cracks run on across tiles instead of repeating
// every tile. Open ground shows the same rock as a darker back wall with pick marks.
export const TEX = 48, PT = 4, P = TEX * PT;

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hsh = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const fade = t => t * t * (3 - 2 * t);
/** Value noise that repeats every `per` lattice cells (so the picture tiles). */
function pn(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi), m = v => ((v % per) + per) % per;
  const a = hsh(m(xi), m(yi), s), b = hsh(m(xi + 1), m(yi), s), c = hsh(m(xi), m(yi + 1), s), d = hsh(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function pfbm(x, y, per, s, oct = 4) { let v = 0, amp = 0.5, sum = 0, f = 1; for (let i = 0; i < oct; i++) { v += pn(x * f, y * f, per * f, s + i * 13) * amp; sum += amp; amp *= 0.5; f *= 2; } return v / sum; }
export const mk = (w, h) => { const c = (typeof OffscreenCanvas !== 'undefined' && !globalThis.__mtNoOffscreen) ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return c; };
/** Draw something at all nine wrapped places, so shapes that cross an edge come back in on the other side. */
function wrap(ctx, fn) { for (let oy = -P; oy <= P; oy += P) for (let ox = -P; ox <= P; ox += P) { ctx.save(); ctx.translate(ox, oy); fn(); ctx.restore(); } }
function tone3(d, b, l, n) { return n < 0.5 ? mix(d, b, n * 2) : mix(b, l, (n - 0.5) * 2); }
function pixels(ctx, fn) { const img = ctx.createImageData(P, P), a = img.data; for (let y = 0, i = 0; y < P; y++) for (let x = 0; x < P; x++, i += 4) { const c = fn(x, y); a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; a[i + 3] = 255; } ctx.putImageData(img, 0, 0); }
function blob(ctx, x, y, rx, ry, rot, fill, R, n = 7, jag = 0.25) { ctx.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = 1 - jag / 2 + R() * jag, px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k, c = Math.cos(rot), s = Math.sin(rot); const X = x + px * c - py * s, Y = y + px * s + py * c; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); } ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
function crack(ctx, x, y, len, ang, R, wob = 0.5, step = 5) { ctx.beginPath(); ctx.moveTo(x, y); for (let d = 0; d < len; d += step) { ang += (R() - 0.5) * wob; x += Math.cos(ang) * step; y += Math.sin(ang) * step; ctx.lineTo(x, y); } ctx.stroke(); }

function paintRock(r, seed) {
  const cv = mk(P, P), ctx = cv.getContext('2d'), R = rng(seed), d = rgb(r.col[1]), b = rgb(r.col[0]), l = rgb(r.col[2]), st = r.style;
  const grain = (x, y, k) => 1 + (hsh(x, y, seed) - 0.5) * k;
  if (st === 'soil') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 8, y / P * 8, 8, seed) * 1.5 - 0.25, g = grain(x, y, 0.16); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); for (let i = 0; i < 46; i++) { const x = Q() * P, y = Q() * P, s = 1.5 + Q() * 4; blob(ctx, x + 0.8, y + 0.9, s, s * 0.75, Q() * 3, css(d, 0.6), Q); blob(ctx, x, y, s, s * 0.75, Q() * 3, css(mix(l, [150, 140, 125], 0.5), 0.9), Q); }
      ctx.strokeStyle = css(mix(d, [20, 12, 6], 0.5), 0.5); ctx.lineWidth = 1.2; for (let i = 0; i < 14; i++) crack(ctx, Q() * P, Q() * P, 14 + Q() * 22, Q() * 6.3, Q, 1.1, 3); });
  } else if (st === 'clay') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 3, y / P * 7, 7, seed, 3) * 1.4 - 0.2 + (pn(x / P * 2, y / P * 40, 40, seed + 3) - 0.5) * 0.25, g = grain(x, y, 0.07); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); ctx.strokeStyle = css(d, 0.55); ctx.lineWidth = 1; for (let i = 0; i < 10; i++) crack(ctx, Q() * P, Q() * P, 20 + Q() * 30, Q() * 6.3, Q, 0.9, 4); for (let i = 0; i < 10; i++) blob(ctx, Q() * P, Q() * P, 5 + Q() * 9, 2 + Q() * 3, 0, css(l, 0.18), Q); });
  } else if (st === 'gravel' || st === 'rubble') {
    pixels(ctx, (x, y) => { const g = grain(x, y, 0.2); const c = mix(d, [18, 16, 14], 0.55); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1), n = st === 'gravel' ? 330 : 90; const list = []; for (let i = 0; i < n; i++) list.push([Q() * P, Q() * P, st === 'gravel' ? 2.5 + Q() * 5.5 : 6 + Q() * 12, Q(), Q() * 3.2]); list.sort((p, q) => p[2] - q[2]);
      for (const [x, y, s, t, rot] of list) { const col = tone3(d, b, l, t); blob(ctx, x + 1, y + 1.2, s, s * 0.8, rot, 'rgba(10,8,6,0.55)', Q, st === 'gravel' ? 8 : 5, st === 'gravel' ? 0.2 : 0.5); blob(ctx, x, y, s, s * 0.8, rot, css(col), Q, st === 'gravel' ? 8 : 5, st === 'gravel' ? 0.2 : 0.5); blob(ctx, x - s * 0.25, y - s * 0.25, s * 0.45, s * 0.3, rot, css(mix(col, [255, 250, 235], 0.25), 0.7), Q, 6, 0.3); } });
  } else if (st === 'strata' || st === 'shale') {
    const bh = st === 'shale' ? 4 : 13, per = P / bh;
    pixels(ctx, (x, y) => { const yy = y + (pn(x / P * 5, y / P * 5, 5, seed + 2) - 0.5) * (st === 'shale' ? 5 : 16), band = ((Math.floor(yy / bh) % per) + per) % per, t = hsh(band, 7, seed), edge = (yy / bh) % 1;
      let n = t * 0.7 + pfbm(x / P * 10, y / P * 10, 10, seed, 3) * 0.45 - 0.08; if (edge < (st === 'shale' ? 0.3 : 0.1) && edge >= 0) n -= 0.28; const g = grain(x, y, st === 'shale' ? 0.1 : 0.13); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); ctx.strokeStyle = css(mix(d, [10, 10, 12], 0.4), 0.55); ctx.lineWidth = 1.1; for (let i = 0; i < 9; i++) crack(ctx, Q() * P, Q() * P, 10 + Q() * 26, Math.PI / 2 + (Q() - 0.5) * 0.7, Q, 0.5, 4);
      if (st === 'strata') { ctx.strokeStyle = css(l, 0.5); ctx.lineWidth = 1; for (let i = 0; i < 7; i++) { const x = Q() * P, y = Q() * P, s = 2.5 + Q() * 3; ctx.beginPath(); ctx.arc(x, y, s, Q() * 6, Q() * 6 + 4.2); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, s * 0.5, 0, 6.3); ctx.stroke(); } }
      else { ctx.strokeStyle = css(l, 0.35); for (let i = 0; i < 40; i++) { const x = Q() * P, y = Q() * P; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4 + Q() * 9, y + (Q() - 0.5)); ctx.stroke(); } } });
  } else if (st === 'granite') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 6, y / P * 6, 6, seed) * 1.2 - 0.1, g = grain(x, y, 0.12); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); const cols = [[212, 168, 160], [232, 228, 220], [36, 30, 34], [150, 130, 132]]; for (let i = 0; i < 620; i++) { const c = cols[(Q() * 4) | 0]; blob(ctx, Q() * P, Q() * P, 1 + Q() * 3, 0.8 + Q() * 2.2, Q() * 3, css(c, 0.45 + Q() * 0.4), Q, 5, 0.5); }
      ctx.strokeStyle = css(d, 0.5); ctx.lineWidth = 1; for (let i = 0; i < 5; i++) crack(ctx, Q() * P, Q() * P, 30 + Q() * 50, Q() * 6.3, Q, 0.4, 6); });
  } else if (st === 'basalt' || st === 'bedrock') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 7, y / P * 7, 7, seed) * 1.3 - 0.15, g = grain(x, y, 0.1); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); ctx.lineWidth = 1.6;
      for (let cx = 0; cx < P; cx += st === 'basalt' ? 16 : 32) { const x = cx + (Q() - 0.5) * 6; ctx.strokeStyle = 'rgba(8,9,13,0.7)'; ctx.beginPath(); ctx.moveTo(x, -4); for (let y = 0; y <= P + 4; y += 12) ctx.lineTo(x + (hsh(cx, y, seed) - 0.5) * 6, y); ctx.stroke(); ctx.strokeStyle = css(l, 0.28); ctx.beginPath(); ctx.moveTo(x + 1.6, -4); for (let y = 0; y <= P + 4; y += 12) ctx.lineTo(x + 1.6 + (hsh(cx, y, seed) - 0.5) * 6, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(8,9,13,0.5)'; ctx.lineWidth = 1.1; for (let i = 0; i < 26; i++) { const x = Q() * P, y = Q() * P; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10 + Q() * 8, y + (Q() - 0.5) * 4); ctx.stroke(); }
      for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(6,7,10,0.6)'; ctx.beginPath(); ctx.arc(Q() * P, Q() * P, 0.6 + Q() * 1.3, 0, 6.3); ctx.fill(); } });
  } else if (st === 'hot') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 7, y / P * 7, 7, seed) * 1.3 - 0.15, g = grain(x, y, 0.12); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); for (let pass = 0; pass < 2; pass++) { const Z = rng(seed + 5); ctx.strokeStyle = pass ? 'rgba(255,214,120,0.9)' : 'rgba(255,96,28,0.5)'; ctx.lineWidth = pass ? 0.9 : 3.2; for (let i = 0; i < 13; i++) crack(ctx, Z() * P, Z() * P, 26 + Z() * 46, Z() * 6.3, Z, 0.9, 5); }
      for (let i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(20,8,8,0.5)'; ctx.beginPath(); ctx.arc(Q() * P, Q() * P, 1 + Q() * 2.5, 0, 6.3); ctx.fill(); } });
  } else if (st === 'crystal' || st === 'obsidian') {
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 6, y / P * 6, 6, seed) * 1.3 - 0.15, g = grain(x, y, 0.08); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1);
      if (st === 'crystal') { for (let i = 0; i < 70; i++) { const x = Q() * P, y = Q() * P, s = 6 + Q() * 16, a = Q() * 6.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.lineTo(x + Math.cos(a + 1.1 + Q()) * s * 0.8, y + Math.sin(a + 1.1 + Q()) * s * 0.8); ctx.closePath(); ctx.fillStyle = Q() < 0.5 ? css(l, 0.1 + Q() * 0.22) : 'rgba(10,8,30,0.28)'; ctx.fill(); ctx.strokeStyle = css(mix(l, [220, 210, 255], 0.5), 0.3); ctx.lineWidth = 0.8; ctx.stroke(); }
        for (let i = 0; i < 26; i++) { const x = Q() * P, y = Q() * P, s = 1 + Q() * 2; ctx.fillStyle = 'rgba(235,225,255,0.85)'; ctx.fillRect(x - s, y - 0.4, s * 2, 0.8); ctx.fillRect(x - 0.4, y - s, 0.8, s * 2); } }
      else { ctx.lineWidth = 1.2; for (let i = 0; i < 34; i++) { ctx.strokeStyle = css(l, 0.15 + Q() * 0.35); const x = Q() * P, y = Q() * P, s = 5 + Q() * 18; ctx.beginPath(); ctx.arc(x, y, s, Q() * 6.3, Q() * 6.3 + 0.6 + Q()); ctx.stroke(); } for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(220,214,255,0.7)'; ctx.fillRect(Q() * P, Q() * P, 2 + Q() * 3, 0.9); } } });
  } else if (st === 'dark') {                                // ground nobody has seen yet
    pixels(ctx, (x, y) => { const n = pfbm(x / P * 6, y / P * 6, 6, seed) * 1.2 - 0.1, g = grain(x, y, 0.1); const c = tone3(d, b, l, clamp01(n)); return [c[0] * g, c[1] * g, c[2] * g]; });
  } else {                                                   // cobble: the town's packed ground
    pixels(ctx, (x, y) => { const g = grain(x, y, 0.14); const c = mix(d, [20, 18, 15], 0.4); return [c[0] * g, c[1] * g, c[2] * g]; });
    wrap(ctx, () => { const Q = rng(seed + 1); for (let row = 0; row < P / 12; row++) for (let x = -8 + (row % 2) * 8; x < P; x += 16) { const w = 13 + Q() * 2, h = 9.5 + Q(), col = tone3(d, b, l, Q()); ctx.fillStyle = css(col); ctx.beginPath(); ctx.roundRect(x + Q() * 1.5, row * 12 + 1 + Q(), w, h, 3.5); ctx.fill(); ctx.fillStyle = css(mix(col, [255, 250, 240], 0.18), 0.8); ctx.beginPath(); ctx.roundRect(x + 2, row * 12 + 2, w - 5, 2.2, 1); ctx.fill(); } });
  }
  // the back wall: the same rock, darker and cooler, with pick marks
  const back = mk(P, P), bx = back.getContext('2d'); bx.drawImage(cv, 0, 0); bx.fillStyle = 'rgba(9,11,20,0.62)'; bx.fillRect(0, 0, P, P);
  bx.strokeStyle = 'rgba(0,0,0,0.22)'; bx.lineWidth = 1; const Q = rng(seed + 9);
  for (let oy = -P; oy <= P; oy += P) for (let ox = -P; ox <= P; ox += P) { const Z = rng(seed + 9); for (let i = 0; i < 90; i++) { const x = Z() * P + ox, y = Z() * P + oy, s = 3 + Z() * 5; bx.beginPath(); bx.moveTo(x, y); bx.lineTo(x + s * 0.6, y + s); bx.stroke(); } }
  void Q;
  // ground nobody has seen yet: the same rock again, far darker (the layers of the earth still read; nothing else does)
  const far = mk(P, P), fx = far.getContext('2d'); fx.drawImage(cv, 0, 0); fx.fillStyle = 'rgba(8,9,16,0.6)'; fx.fillRect(0, 0, P, P);
  return { front: cv, back, far, base: b, dark: d, light: l };
}

// ---- ore: four little pictures each, laid over the rock
function paintOre(g, variant) {
  const cv = mk(TEX, TEX), ctx = cv.getContext('2d'), R = rng(g.id * 97 + variant * 13 + 5), m = rgb(g.col[0]), d = rgb(g.col[1]), l = rgb(g.col[2]), k = g.key;
  const spots = []; const n = { coal: 5, copper: 5, iron: 4, silver: 8, quartz: 4, gold: 5, ruby: 3, heartstone: 2 }[k] || 4;
  for (let i = 0; i < n; i++) spots.push([8 + R() * 32, 8 + R() * 32, R()]);
  if (k === 'iron') { ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) { const y = 9 + i * 13 + R() * 5; ctx.strokeStyle = css(d, 0.9); ctx.lineWidth = 6 + R() * 3; ctx.beginPath(); ctx.moveTo(-3, y); ctx.bezierCurveTo(14, y - 6 + R() * 12, 32, y - 6 + R() * 12, 51, y + R() * 5); ctx.stroke(); ctx.strokeStyle = css(m, 0.95); ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = css(l, 0.6); ctx.lineWidth = 1; ctx.stroke(); } }
  if (k === 'silver' || k === 'gold') { ctx.strokeStyle = css(mix(m, l, 0.4), 0.75); ctx.lineWidth = 1.5; crack(ctx, R() * 12, 6 + R() * 36, 46, (R() - 0.5) * 0.8, R, 0.9, 5); }
  for (const [x, y, t] of spots) {
    if (k === 'coal') { const s = 6 + t * 6; blob(ctx, x + 1, y + 1.5, s, s * 0.7, t * 3, 'rgba(0,0,0,0.6)', R, 6, 0.6); blob(ctx, x, y, s, s * 0.7, t * 3, css(m), R, 6, 0.6); blob(ctx, x - 1.5, y - 1.5, s * 0.5, s * 0.25, t * 3 - 0.5, css(l, 0.75), R, 5, 0.5); ctx.fillStyle = 'rgba(200,210,235,0.8)'; ctx.fillRect(x - s * 0.3, y - s * 0.35, s * 0.35, 1); }
    else if (k === 'copper' || k === 'gold') { const s = (k === 'gold' ? 3 : 4.5) + t * 3.5; blob(ctx, x + 0.8, y + 1.2, s, s * 0.85, t * 3, css(d, 0.9), R, 7, 0.35); blob(ctx, x, y, s, s * 0.85, t * 3, css(m), R, 7, 0.35); blob(ctx, x - s * 0.3, y - s * 0.3, s * 0.42, s * 0.3, 0, css(k === 'gold' ? [255, 252, 220] : [255, 196, 140], 0.9), R, 6, 0.3); if (k === 'copper' && t > 0.4) { ctx.fillStyle = css(l, 0.9); ctx.beginPath(); ctx.arc(x + s * 0.4, y + s * 0.2, 1.4, 0, 6.3); ctx.fill(); } if (k === 'gold') { ctx.fillStyle = '#fffbe0'; ctx.fillRect(x - 0.5, y - s * 0.9, 1, s * 0.6); ctx.fillRect(x - s * 0.5, y - s * 0.45, s * 0.6, 1); } }
    else if (k === 'iron') { const s = 3 + t * 3; blob(ctx, x, y, s, s * 0.8, t * 3, css(mix(m, l, 0.3)), R, 6, 0.4); }
    else if (k === 'silver') { const s = 1.6 + t * 2.6; blob(ctx, x + 0.6, y + 0.8, s, s, 0, css(d, 0.8), R, 5, 0.6); blob(ctx, x, y, s, s, 0, css(m), R, 5, 0.6); ctx.fillStyle = css(l); ctx.fillRect(x - 0.6, y - 0.6, 1.4, 1.4); }
    else if (k === 'quartz' || k === 'heartstone') { const s = (k === 'heartstone' ? 11 : 7) + t * 5, a = -1.57 + (t - 0.5) * 1.6, w = s * 0.3; ctx.save(); ctx.translate(x, y + s * 0.35); ctx.rotate(a + 1.57);
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(w, -s * 0.55); ctx.lineTo(w, s * 0.35); ctx.lineTo(-w, s * 0.35); ctx.lineTo(-w, -s * 0.55); ctx.closePath(); ctx.fillStyle = css(d); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(w, -s * 0.55); ctx.lineTo(w, s * 0.35); ctx.lineTo(0, s * 0.35); ctx.closePath(); ctx.fillStyle = css(m); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(w * 0.3, -s * 0.5); ctx.lineTo(w * 0.3, s * 0.3); ctx.lineTo(-w * 0.2, s * 0.3); ctx.closePath(); ctx.fillStyle = css(l, 0.85); ctx.fill(); ctx.restore(); }
    else if (k === 'ruby') { const s = 4.5 + t * 3; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2); ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, -s * 0.2); ctx.lineTo(s * 0.5, s * 0.8); ctx.lineTo(-s * 0.5, s * 0.8); ctx.lineTo(-s * 0.8, -s * 0.2); ctx.closePath(); ctx.fillStyle = css(d); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, -s * 0.2); ctx.lineTo(0, s * 0.1); ctx.lineTo(-s * 0.8, -s * 0.2); ctx.closePath(); ctx.fillStyle = css(m); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.3, -s * 0.3); ctx.lineTo(-s * 0.3, -s * 0.3); ctx.closePath(); ctx.fillStyle = css(l, 0.95); ctx.fill(); ctx.restore(); }
  }
  return cv;
}

// ---- lumps and goods (also the icons in the yard lists)
export function paintGood(g, size = 40, variant = 0) {
  const cv = mk(size, size), ctx = cv.getContext('2d'), R = rng(g.id * 31 + variant * 7 + 3), m = rgb(g.col[0]), d = rgb(g.col[1]), l = rgb(g.col[2]), s = size / 40;
  ctx.scale(s, s); ctx.lineJoin = 'round';
  const sh = g.shape;
  if (sh === 'lump') { const pts = []; const n = 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * 0.4, rr = 12 + R() * 5; pts.push([20 + Math.cos(a) * rr, 21 + Math.sin(a) * rr * 0.85]); }
    const poly = (p, f) => { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
    ctx.save(); ctx.translate(1.5, 2); poly(pts, 'rgba(0,0,0,0.45)'); ctx.restore(); poly(pts, css(d)); poly(pts.map(([x, y]) => [20 + (x - 20) * 0.82 - 1.5, 20 + (y - 21) * 0.8 - 1.5]), css(m)); poly([pts[4], pts[5], pts[6], [20, 20]].map(([x, y]) => [x * 0.9 + 1, y * 0.9 + 0.5]), css(mix(m, l, 0.55)));
    if (g.key === 'copper') { ctx.fillStyle = css(l); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(12 + R() * 16, 14 + R() * 14, 1.8, 0, 6.3); ctx.fill(); } }
    if (g.key === 'gold' || g.key === 'silver') { ctx.fillStyle = css(l); for (let i = 0; i < 5; i++) ctx.fillRect(11 + R() * 18, 12 + R() * 16, 2.2, 2.2); }
    if (g.key === 'coal') { ctx.strokeStyle = 'rgba(190,200,230,0.8)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(20, 12); ctx.stroke(); } }
  else if (sh === 'crystal' || sh === 'gem') { const cx = 20, top = 5, w = sh === 'gem' ? 13 : 9, bot = 35;
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + w, top + 11); ctx.lineTo(cx + (sh === 'gem' ? 0 : w), bot); if (sh !== 'gem') ctx.lineTo(cx - w, bot); ctx.lineTo(cx - w, top + 11); ctx.closePath(); ctx.fillStyle = css(d); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + w, top + 11); ctx.lineTo(cx + (sh === 'gem' ? 0 : w), bot); ctx.lineTo(cx, sh === 'gem' ? top + 11 : bot); ctx.closePath(); ctx.fillStyle = css(m); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + w * 0.35, top + 10); ctx.lineTo(cx - w * 0.3, top + 10); ctx.closePath(); ctx.fillStyle = css(l); ctx.fill(); ctx.fillStyle = css(l, 0.8); ctx.fillRect(cx - w * 0.55, top + 14, 2, sh === 'gem' ? 6 : 14); }
  else if (sh === 'bar' || sh === 'brick') { const br = sh === 'brick';
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.moveTo(5, 31); ctx.lineTo(37, 31); ctx.lineTo(35, 36); ctx.lineTo(7, 36); ctx.fill();
    ctx.beginPath(); ctx.moveTo(br ? 5 : 9, 12); ctx.lineTo(br ? 35 : 31, 12); ctx.lineTo(36, 30); ctx.lineTo(4, 30); ctx.closePath(); ctx.fillStyle = css(d); ctx.fill();
    ctx.beginPath(); ctx.moveTo(br ? 7 : 11, 10); ctx.lineTo(br ? 33 : 29, 10); ctx.lineTo(br ? 33 : 32, 22); ctx.lineTo(br ? 7 : 8, 22); ctx.closePath(); ctx.fillStyle = css(m); ctx.fill();
    ctx.fillStyle = css(l, 0.85); ctx.fillRect(br ? 9 : 13, 12, br ? 22 : 14, 2.5); if (br) { ctx.fillStyle = css(d, 0.7); ctx.fillRect(13, 16, 5, 3); ctx.fillRect(22, 16, 5, 3); } }
  else if (sh === 'pane') { ctx.save(); ctx.translate(20, 20); ctx.rotate(-0.25); ctx.fillStyle = css(d, 0.9); ctx.fillRect(-12, -14, 24, 28); ctx.fillStyle = css(m, 0.85); ctx.fillRect(-10, -12, 20, 24); ctx.fillStyle = css(l, 0.9); ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-2, -10); ctx.lineTo(-8, 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(5, -10); ctx.lineTo(-6, 10); ctx.lineTo(-8, 8); ctx.fill(); ctx.restore(); }
  else if (sh === 'coil') { ctx.lineWidth = 3; for (let i = 0; i < 5; i++) { ctx.strokeStyle = css(i % 2 ? m : d); ctx.beginPath(); ctx.ellipse(20, 12 + i * 4.2, 12, 5, 0, 0, 6.3); ctx.stroke(); } ctx.strokeStyle = css(l); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(20, 12, 11, 4, 0, 3.4, 5.2); ctx.stroke(); }
  else if (sh === 'cog') { ctx.save(); ctx.translate(20, 20); ctx.fillStyle = css(d); for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-3.2, -17, 6.4, 8); } ctx.beginPath(); ctx.arc(0, 0, 12, 0, 6.3); ctx.fill(); ctx.fillStyle = css(m); ctx.beginPath(); ctx.arc(-0.8, -0.8, 10.5, 0, 6.3); ctx.fill(); ctx.fillStyle = css(l, 0.8); ctx.beginPath(); ctx.arc(-3, -3, 5, 3.4, 5.2); ctx.lineTo(-3, -3); ctx.fill(); ctx.fillStyle = 'rgba(20,22,28,0.9)'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.3); ctx.fill(); ctx.restore(); }
  else { ctx.beginPath(); ctx.moveTo(20, 5); ctx.bezierCurveTo(30, 18, 32, 24, 32, 27); ctx.arc(20, 27, 12, 0, Math.PI); ctx.bezierCurveTo(8, 24, 10, 18, 20, 5); ctx.fillStyle = css(m); ctx.fill(); ctx.fillStyle = css(l, 0.8); ctx.beginPath(); ctx.ellipse(15, 25, 3, 6, 0.3, 0, 6.3); ctx.fill(); }
  return cv;
}

/** Everything the world view draws from: rock pictures by id, ore overlays, lump sprites, the unknown dark and edge helpers. */
export function makeTextures(D) {
  const rocks = []; for (const r of D.rocks) if (r) rocks[r.id] = paintRock(r, 1000 + r.id * 77);
  const ores = []; for (const g of D.goods) if (g.ore) ores[g.id] = [0, 1, 2, 3].map(v => paintOre(g, v));
  const lumps = D.goods.map(g => [0, 1, 2].map(v => paintGood(g, 24, v)));
  const unknown = paintRock({ id: 99, style: 'dark', col: ['#171a22', '#101218', '#1f232e'] }, 4242).front;
  return { rocks, ores, lumps, unknown, TEX, P };
}
export { css, rgb, mix };
