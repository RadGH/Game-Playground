// Girderfall — every surface is painted here, in code: colour, a height picture turned into a normal map, and
// roughness. Nothing is loaded from a file. Sizes are powers of two so they repeat and mip-map.
import * as THREE from 'three';

const rnd = seed => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Tiling value noise in a Float32Array (w*h), several octaves. */
function noise(w, h, seed, base = 4, octaves = 5, fall = 0.5) {
  const out = new Float32Array(w * h), r = rnd(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = base << o, grid = new Float32Array(n * n);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    for (let y = 0; y < h; y++) {
      const fy = y / h * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % n) * n, yb = ((y0 + 1) % n) * n;
      for (let x = 0; x < w; x++) {
        const fx = x / w * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % n, xb = (x0 + 1) % n;
        const a = grid[ya + xa], b = grid[ya + xb], c = grid[yb + xa], d = grid[yb + xb];
        out[y * w + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    total += amp; amp *= fall;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** A height field (0..1) -> a tangent-space normal map canvas (wraps at the edges). */
function normalFrom(height, w, h, strength = 2) {
  const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = height[y * w + (x + w - 1) % w], r = height[y * w + (x + 1) % w], u = height[((y + h - 1) % h) * w + x], dn = height[((y + 1) % h) * w + x];
    let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1; const k = 1 / Math.hypot(nx, ny, nz);
    nx *= k; ny *= k; nz *= k;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (-ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
/** Read a canvas's red channel as a height field. */
function heightOf(c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, out = new Float32Array(c.width * c.height); for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255; return out; }

function tex(c, { srgb = false, repeat = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
/** Paint colour + height + roughness with one painter, return the three textures. */
function surface(size, paint, { bump = 2.2, aniso = 4 } = {}) {
  const col = canvas(size), hgt = canvas(size), rgh = canvas(size);
  paint(col.getContext('2d'), hgt.getContext('2d'), rgh.getContext('2d'), size);
  return { map: tex(col, { srgb: true, aniso }), normalMap: tex(normalFrom(heightOf(hgt), size, size, bump), { aniso }), roughnessMap: tex(rgh, { aniso }) };
}
/** Fill a context with greys from a noise field: v = lo + n * (hi - lo), optional tint. */
function fillNoise(g, size, n, lo, hi, tint = [1, 1, 1]) {
  const img = g.createImageData(size, size), d = img.data;
  for (let i = 0; i < n.length; i++) { const v = lo + n[i] * (hi - lo); d[i * 4] = v * tint[0]; d[i * 4 + 1] = v * tint[1]; d[i * 4 + 2] = v * tint[2]; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
}

export function makeTextures() {
  const T = {};
  // ---- concrete: board-marked, stained, with pour lines and bolt holes (1 repeat = 2 m)
  T.concrete = surface(512, (c, h, r, S) => {
    const n = noise(S, S, 11, 4, 6, 0.55), fine = noise(S, S, 12, 64, 2, 0.5);
    const mix = new Float32Array(n.length); for (let i = 0; i < n.length; i++) mix[i] = n[i] * 0.7 + fine[i] * 0.3;
    fillNoise(c, S, mix, 118, 192, [1, 0.985, 0.95]); fillNoise(h, S, mix, 90, 170); fillNoise(r, S, mix, 190, 245);
    const R = rnd(5);
    for (let i = 0; i < 26; i++) {                                  // rain streaks
      const x = R() * S, w = 6 + R() * 26, len = 60 + R() * 260, y = R() * S, grd = c.createLinearGradient(0, y, 0, y + len);
      grd.addColorStop(0, `rgba(40,36,30,${0.05 + R() * 0.13})`); grd.addColorStop(1, 'rgba(40,36,30,0)');
      c.fillStyle = grd; c.fillRect(x, y, w, len); if (y + len > S) c.fillRect(x, y - S, w, len);
    }
    for (const ctx of [c, h]) { ctx.strokeStyle = ctx === c ? 'rgba(52,48,44,.55)' : 'rgba(20,20,20,.9)'; ctx.lineWidth = 2; for (let y = 0; y <= S; y += S / 2) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); } for (let x = 0; x <= S; x += S / 2) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, S); ctx.stroke(); } }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = S / 8 + i * S / 4, y = S / 8 + j * S / 4; c.fillStyle = 'rgba(40,38,36,.7)'; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); h.fillStyle = '#111'; h.beginPath(); h.arc(x, y, 3.6, 0, 7); h.fill(); }
    for (let i = 0; i < 9; i++) {                                   // hairline cracks
      let x = R() * S, y = R() * S; c.strokeStyle = 'rgba(30,28,26,.5)'; h.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = h.lineWidth = 1; c.beginPath(); h.beginPath(); c.moveTo(x, y); h.moveTo(x, y);
      for (let k = 0; k < 14; k++) { x += (R() - 0.5) * 34; y += R() * 22; c.lineTo(x, y); h.lineTo(x, y); } c.stroke(); h.stroke();
    }
  }, { bump: 2.4 });
  // ---- brick: running bond, each brick its own shade, sunk mortar (1 repeat = 1.6 m: 8 courses)
  T.brick = surface(512, (c, h, r, S) => {
    const R = rnd(21), rows = 8, cols = 4, bh = S / rows, bw = S / cols, m = 5;
    c.fillStyle = '#9a917f'; c.fillRect(0, 0, S, S); h.fillStyle = '#3a3a3a'; h.fillRect(0, 0, S, S); r.fillStyle = '#f2f2f2'; r.fillRect(0, 0, S, S);
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols + 1; i++) {
      const x = i * bw + (j % 2 ? bw / 2 : 0), y = j * bh, t = R();
      const hue = 10 + t * 14, sat = 46 + R() * 18, lum = 30 + R() * 16 - (R() < 0.08 ? 12 : 0);
      c.fillStyle = `hsl(${hue},${sat}%,${lum}%)`; c.fillRect(x + m / 2, y + m / 2, bw - m, bh - m);
      const hv = 150 + R() * 60; h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(x + m / 2, y + m / 2, bw - m, bh - m);
      const rv = 185 + R() * 45; r.fillStyle = `rgb(${rv},${rv},${rv})`; r.fillRect(x + m / 2, y + m / 2, bw - m, bh - m);
      for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(${R() < 0.5 ? '20,10,8' : '230,200,180'},${0.05 + R() * 0.1})`; c.fillRect(x + m + R() * (bw - 3 * m), y + m + R() * (bh - 3 * m), 4 + R() * 20, 2 + R() * 6); }
    }
    const n = noise(S, S, 23, 32, 3, 0.5), img = c.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < n.length; i++) { const k = 0.82 + n[i] * 0.36; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    c.putImageData(img, 0, 0);
  }, { bump: 3.2 });
  // ---- wood: sawn boards along x, grain lines, knots (1 repeat = 1.6 m)
  T.wood = surface(512, (c, h, r, S) => {
    const R = rnd(31), boards = 4, bh = S / boards;
    for (let b = 0; b < boards; b++) {
      const base = 26 + R() * 10, lum = 36 + R() * 14;
      c.fillStyle = `hsl(${base},${38 + R() * 14}%,${lum}%)`; c.fillRect(0, b * bh, S, bh); h.fillStyle = '#a0a0a0'; h.fillRect(0, b * bh, S, bh); r.fillStyle = '#d0d0d0'; r.fillRect(0, b * bh, S, bh);
      const ph = R() * 9;
      for (let k = 0; k < 46; k++) {
        const y0 = b * bh + R() * bh, a = 0.05 + R() * 0.16;
        c.strokeStyle = `rgba(${R() < 0.6 ? '40,22,10' : '250,225,180'},${a})`; h.strokeStyle = `rgba(0,0,0,${a * 1.6})`; c.lineWidth = h.lineWidth = 0.7 + R() * 1.6;
        c.beginPath(); h.beginPath();
        for (let x = 0; x <= S; x += 16) { const y = y0 + Math.sin(x / S * Math.PI * 2 * (1 + (k % 3)) + ph) * 3; if (x === 0) { c.moveTo(x, y); h.moveTo(x, y); } else { c.lineTo(x, y); h.lineTo(x, y); } }
        c.stroke(); h.stroke();
      }
      if (R() < 0.8) { const kx = R() * S, ky = b * bh + bh * (0.3 + R() * 0.4); for (let q = 7; q > 0; q--) { c.strokeStyle = `rgba(35,18,8,${0.12 + q * 0.035})`; c.beginPath(); c.ellipse(kx, ky, q * 2.6, q * 1.5, 0, 0, 7); c.stroke(); } h.fillStyle = '#404040'; h.beginPath(); h.ellipse(kx, ky, 6, 4, 0, 0, 7); h.fill(); }
      c.fillStyle = 'rgba(15,8,4,.8)'; c.fillRect(0, b * bh, S, 2.5); h.fillStyle = '#000'; h.fillRect(0, b * bh, S, 3);
    }
  }, { bump: 2.6 });
  // ---- steel: painted, chipped to rust at edges, rivet rows (1 repeat = 1.2 m)
  T.steel = surface(512, (c, h, r, S) => {
    const n = noise(S, S, 41, 4, 5, 0.6), chip = noise(S, S, 42, 16, 4, 0.55), img = c.createImageData(S, S), d = img.data, hi = h.createImageData(S, S), hd = hi.data, ri = r.createImageData(S, S), rd = ri.data;
    for (let i = 0; i < n.length; i++) {
      const rust = Math.max(0, Math.min(1, (chip[i] - 0.56) * 9)), k = 0.82 + n[i] * 0.3;
      // paint: a deep industrial blue-grey; rust: orange-brown
      d[i * 4] = (58 * k) * (1 - rust) + (122 + n[i] * 40) * rust; d[i * 4 + 1] = (78 * k) * (1 - rust) + (62 + n[i] * 24) * rust; d[i * 4 + 2] = (96 * k) * (1 - rust) + 32 * rust; d[i * 4 + 3] = 255;
      const hv = 150 - rust * 50 + chip[i] * 20; hd[i * 4] = hd[i * 4 + 1] = hd[i * 4 + 2] = hv; hd[i * 4 + 3] = 255;
      const rv = 95 + rust * 140 + n[i] * 30; rd[i * 4] = rd[i * 4 + 1] = rd[i * 4 + 2] = rv; rd[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0); h.putImageData(hi, 0, 0); r.putImageData(ri, 0, 0);
    for (let y = S / 8; y < S; y += S / 4) for (let x = S / 16; x < S; x += S / 8) {
      const grd = c.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 6); grd.addColorStop(0, 'rgba(150,170,190,.9)'); grd.addColorStop(1, 'rgba(20,28,36,.75)');
      c.fillStyle = grd; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill();
      const hg = h.createRadialGradient(x, y, 0.5, x, y, 6.5); hg.addColorStop(0, '#fff'); hg.addColorStop(1, 'rgba(150,150,150,0)'); h.fillStyle = hg; h.beginPath(); h.arc(x, y, 6.5, 0, 7); h.fill();
      c.fillStyle = 'rgba(110,52,20,.22)'; c.fillRect(x - 2, y + 4, 4, 22);
    }
  }, { bump: 2.6 });
  // ---- asphalt and paving
  T.asphalt = surface(512, (c, h, r, S) => {
    const n = noise(S, S, 51, 64, 3, 0.6), big = noise(S, S, 52, 2, 4, 0.5), mix = new Float32Array(n.length);
    for (let i = 0; i < n.length; i++) mix[i] = n[i] * 0.55 + big[i] * 0.45;
    fillNoise(c, S, mix, 34, 78, [1, 1, 1.04]); fillNoise(h, S, n, 60, 200); fillNoise(r, S, mix, 200, 250);
    const R = rnd(53);
    for (let i = 0; i < 7; i++) { let x = R() * S, y = R() * S; c.strokeStyle = 'rgba(12,12,14,.7)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 16; k++) { x += (R() - 0.5) * 50; y += (R() - 0.5) * 50; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 5; i++) { const x = R() * S, y = R() * S, g2 = c.createRadialGradient(x, y, 2, x, y, 40 + R() * 50); g2.addColorStop(0, 'rgba(8,8,10,.4)'); g2.addColorStop(1, 'rgba(8,8,10,0)'); c.fillStyle = g2; c.fillRect(0, 0, S, S); }
  }, { bump: 1.6 });
  T.paving = surface(512, (c, h, r, S) => {
    const n = noise(S, S, 61, 32, 4, 0.55), R = rnd(62), cells = 4, cs = S / cells;
    fillNoise(c, S, n, 120, 176, [1, 0.99, 0.96]); fillNoise(h, S, n, 120, 180); fillNoise(r, S, n, 200, 240);
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) { const dk = R() < 0.5; c.fillStyle = `rgba(${dk ? '0,0,0' : '255,250,240'},${R() * 0.09})`; c.fillRect(i * cs, j * cs, cs, cs); }
    for (const ctx of [c, h]) { ctx.strokeStyle = ctx === c ? 'rgba(48,46,44,.8)' : '#000'; ctx.lineWidth = 3; for (let k = 0; k <= cells; k++) { ctx.beginPath(); ctx.moveTo(k * cs, 0); ctx.lineTo(k * cs, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k * cs); ctx.lineTo(S, k * cs); ctx.stroke(); } }
  }, { bump: 2 });
  // ---- crane and site paint (yellow, worn) and rope
  T.yellow = surface(256, (c, h, r, S) => {
    const n = noise(S, S, 71, 8, 5, 0.6), chip = noise(S, S, 72, 24, 3, 0.5), img = c.createImageData(S, S), d = img.data;
    for (let i = 0; i < n.length; i++) { const rust = Math.max(0, Math.min(1, (chip[i] - 0.6) * 8)), k = 0.8 + n[i] * 0.35; d[i * 4] = 226 * k * (1 - rust) + 96 * rust; d[i * 4 + 1] = 162 * k * (1 - rust) + 52 * rust; d[i * 4 + 2] = 28 * k * (1 - rust) + 26 * rust; d[i * 4 + 3] = 255; }
    c.putImageData(img, 0, 0); fillNoise(h, S, chip, 100, 180); fillNoise(r, S, n, 120, 200);
  }, { bump: 1.6 });
  T.rope = surface(64, (c, h, r, S) => {
    c.fillStyle = '#6b5a3c'; c.fillRect(0, 0, S, S); h.fillStyle = '#666'; h.fillRect(0, 0, S, S); r.fillStyle = '#eee'; r.fillRect(0, 0, S, S);
    for (let k = -S; k < S * 2; k += 16) { for (const [ctx, col] of [[c, 'rgba(232,206,150,.9)'], [h, '#fff']]) { ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + S / 2, S); ctx.stroke(); } c.strokeStyle = 'rgba(40,28,12,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(k + 8, 0); c.lineTo(k + 8 + S / 2, S); c.stroke(); }
  }, { bump: 3 });
  // ---- a glass pane: tinted, a dark frame round its edge, a faint streak (alpha = how solid)
  {
    const S = 256, c = canvas(S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    const grd = g.createLinearGradient(0, 0, S, S); grd.addColorStop(0, 'rgba(120,170,190,.30)'); grd.addColorStop(0.5, 'rgba(70,120,140,.40)'); grd.addColorStop(1, 'rgba(110,160,180,.30)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(S * 0.1, S); g.lineTo(S * 0.45, 0); g.lineTo(S * 0.62, 0); g.lineTo(S * 0.27, S); g.fill();
    g.strokeStyle = 'rgba(28,32,36,1)'; g.lineWidth = 12; g.strokeRect(3, 3, S - 6, S - 6);
    g.strokeStyle = 'rgba(120,128,134,1)'; g.lineWidth = 2; g.strokeRect(10, 10, S - 20, S - 20);
    T.glass = tex(c, { srgb: true, repeat: false });
  }
  // ---- far buildings: four kinds of front (windows in a grid, ribbon windows, a glass curtain wall, a brick warehouse),
  // each with a picture of its lit windows; and the streets they stand on (one city block = one repeat)
  {
    const S = 512, kinds = [];
    const front = (seed, paint) => { const c = canvas(S), e = canvas(S), g = c.getContext('2d'), ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S); paint(g, ge, rnd(seed)); return { map: tex(c, { srgb: true, aniso: 8 }), lit: tex(e, { srgb: true, aniso: 8 }) }; };
    const grain = (g, R, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * a})`; g.fillRect(R() * S, R() * S, 2 + R() * 30, 1 + R() * 3); } };
    const warm = R => `hsl(${34 + R() * 16},${60 + R() * 30}%,${52 + R() * 22}%)`;
    // 1: a concrete front, a window per bay, some lit, some with blinds half down
    kinds.push(front(81, (g, ge, R) => {
      g.fillStyle = '#9a9690'; g.fillRect(0, 0, S, S); grain(g, R, 500, 0.06);
      const cols = 8, rows = 8, cw = S / cols, ch = S / rows;
      for (let j = 0; j < rows; j++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, j * ch + ch - 5, S, 5); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, j * ch, S, 2);
        for (let i = 0; i < cols; i++) { const lit = R() < 0.28, x = i * cw + 11, y = j * ch + 13, w = cw - 22, h = ch - 26;
          g.fillStyle = '#3c3f44'; g.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = lit ? '#e2cf9c' : `hsl(212,${20 + R() * 16}%,${17 + R() * 14}%)`; g.fillRect(x, y, w, h);
          const blind = R() < 0.4 ? R() * h * 0.7 : 0; if (blind) { g.fillStyle = lit ? '#cbb98a' : '#565a60'; g.fillRect(x, y, w, blind); }
          g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, y, w, 2); g.fillStyle = '#2c2f33'; g.fillRect(x + w / 2 - 1, y, 2, h); g.fillStyle = '#b9b5ad'; g.fillRect(x - 5, y + h + 3, w + 10, 4);
          if (lit) { ge.fillStyle = warm(R); ge.fillRect(x, y + blind * 0.6, w, h - blind * 0.6); } } }
    }));
    // 2: ribbon windows between light bands
    kinds.push(front(82, (g, ge, R) => {
      g.fillStyle = '#c9c4b8'; g.fillRect(0, 0, S, S); grain(g, R, 400, 0.05);
      const rows = 8, ch = S / rows;
      for (let j = 0; j < rows; j++) { const y = j * ch + 14, h = ch - 34; g.fillStyle = '#20262c'; g.fillRect(0, y, S, h); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y + h, S, 4);
        for (let i = 0; i < 16; i++) { const x = i * S / 16; if (R() < 0.3) { const c = warm(R); g.fillStyle = '#d8c493'; g.fillRect(x + 2, y + 2, S / 16 - 4, h - 4); ge.fillStyle = c; ge.fillRect(x + 2, y + 2, S / 16 - 4, h - 4); } else { g.fillStyle = `hsl(205,${22 + R() * 20}%,${16 + R() * 12}%)`; g.fillRect(x + 2, y + 2, S / 16 - 4, h - 4); } g.fillStyle = '#8f949a'; g.fillRect(x, y, 2, h); }
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, y, S, 2); }
    }));
    // 3: a glass curtain wall: dark blue panes, thin mullions, a few floors lit
    kinds.push(front(83, (g, ge, R) => {
      const grd = g.createLinearGradient(0, 0, S, S); grd.addColorStop(0, '#2b4257'); grd.addColorStop(0.5, '#1c2c3b'); grd.addColorStop(1, '#31506a'); g.fillStyle = grd; g.fillRect(0, 0, S, S);
      const cols = 12, rows = 8, cw = S / cols, ch = S / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = i * cw, y = j * ch, t = R(); g.fillStyle = `rgba(${t < 0.5 ? '120,170,200' : '10,20,30'},${R() * 0.18})`; g.fillRect(x, y, cw, ch); if (R() < 0.2) { g.fillStyle = 'rgba(232,208,150,.75)'; g.fillRect(x + 2, y + 6, cw - 4, ch - 8); ge.fillStyle = warm(R); ge.fillRect(x + 2, y + 6, cw - 4, ch - 8); } }
      g.fillStyle = '#0f151b'; for (let i = 0; i <= cols; i++) g.fillRect(i * cw - 1, 0, 2, S); for (let j = 0; j <= rows; j++) g.fillRect(0, j * ch - 2, S, 5);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(0, S * 0.7); g.lineTo(S * 0.5, 0); g.lineTo(S * 0.8, 0); g.lineTo(0, S); g.fill();
    }));
    // 4: an old brick warehouse: small arched windows, stone bands
    kinds.push(front(84, (g, ge, R) => {
      g.fillStyle = '#7d4a38'; g.fillRect(0, 0, S, S);
      for (let j = 0; j < 64; j++) for (let i = -1; i < 17; i++) { g.fillStyle = `hsl(${12 + R() * 10},${36 + R() * 16}%,${27 + R() * 12}%)`; g.fillRect(i * 32 + (j % 2 ? 16 : 0) + 1, j * 8 + 1, 30, 6); }
      const cols = 6, rows = 6, cw = S / cols, ch = S / rows;
      for (let j = 0; j < rows; j++) { g.fillStyle = '#b3a694'; g.fillRect(0, j * ch + ch - 8, S, 8);
        for (let i = 0; i < cols; i++) { const lit = R() < 0.22, x = i * cw + 24, y = j * ch + 16, w = cw - 48, h = ch - 38;
          g.fillStyle = '#b3a694'; g.beginPath(); g.arc(x + w / 2, y + 4, w / 2 + 5, Math.PI, 0); g.fill(); g.fillRect(x - 5, y + h, w + 10, 5);
          g.fillStyle = lit ? '#dcc692' : '#1d2024'; g.beginPath(); g.arc(x + w / 2, y + 6, w / 2, Math.PI, 0); g.fill(); g.fillRect(x, y + 6, w, h - 6);
          g.fillStyle = '#3a3d41'; g.fillRect(x + w / 2 - 1, y - 6, 2, h + 6); g.fillRect(x, y + h * 0.5, w, 2);
          if (lit) { ge.fillStyle = warm(R); ge.fillRect(x, y + 6, w, h - 6); } } }
    }));
    T.fronts = kinds;
    // the streets: a road round each block, kerbs, a dashed centre line, crossings at the corners
    const c = canvas(S), g = c.getContext('2d'), R = rnd(88), n = noise(S, S, 89, 32, 4, 0.55), img = g.createImageData(S, S), d = img.data, rw = S * 0.14;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const road = x < rw || x > S - rw || y < rw || y > S - rw, k = n[y * S + x], v = road ? 46 + k * 30 : 118 + k * 44, i = (y * S + x) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = road ? v * 1.04 : v * 0.95; d[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#8f8a80'; g.lineWidth = 5; g.strokeRect(rw, rw, S - 2 * rw, S - 2 * rw);
    g.strokeStyle = 'rgba(60,58,54,.6)'; g.lineWidth = 1; for (let k = rw + 20; k < S - rw; k += 20) { g.beginPath(); g.moveTo(k, rw); g.lineTo(k, S - rw); g.moveTo(rw, k); g.lineTo(S - rw, k); g.stroke(); }
    g.fillStyle = 'rgba(228,220,196,.85)'; for (let k = rw + 16; k < S - rw - 16; k += 30) { g.fillRect(k, 1, 16, 3); g.fillRect(k, S - 4, 16, 3); g.fillRect(1, k, 3, 16); g.fillRect(S - 4, k, 3, 16); }
    for (const [x0, y0, hz] of [[rw + 6, 8, 1], [rw + 6, S - rw + 8, 1], [8, rw + 6, 0], [S - rw + 8, rw + 6, 0]]) for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(232,228,214,.8)'; if (hz) g.fillRect(x0, y0 + k * 9, 30, 5); else g.fillRect(x0 + k * 9, y0, 5, 30); }
    for (let i = 0; i < 30; i++) { const x = R() * S, y = R() * S, gr = g.createRadialGradient(x, y, 1, x, y, 10 + R() * 26); gr.addColorStop(0, 'rgba(10,10,12,.3)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
    T.streets = tex(c, { srgb: true, aniso: 8 });
  }
  // ---- crane lattice (alpha cut-out): X-braced bays
  {
    const S = 128, c = canvas(S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S); g.strokeStyle = '#e0a21e'; g.lineWidth = 11; g.strokeRect(5, 5, S - 10, S - 10);
    g.lineWidth = 8; g.beginPath(); g.moveTo(6, 6); g.lineTo(S - 6, S - 6); g.moveTo(S - 6, 6); g.lineTo(6, S - 6); g.stroke();
    g.strokeStyle = 'rgba(90,50,10,.5)'; g.lineWidth = 1.5; g.strokeRect(10.5, 10.5, S - 21, S - 21);
    T.lattice = tex(c, { srgb: true });
  }
  // ---- effect sprites
  T.puff = puffAtlas(); T.scorch = scorch(); T.spark = radial(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,220,150,.9)'], [1, 'rgba(255,120,20,0)']]);
  T.ring = ring(); T.hazard = hazard();
  return T;
}

/** Four different smoke puffs in a 2 x 2 atlas: colour = soft lighting from above-left, alpha = density. */
function puffAtlas() {
  const S = 256, c = canvas(S * 2), g = c.getContext('2d'), R = rnd(91);
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * S, oy = Math.floor(q / 2) * S, img = g.createImageData(S, S), d = img.data, n = noise(S, S, 100 + q, 4, 5, 0.55);
    const blobs = []; for (let i = 0; i < 9; i++) { const a = R() * 6.28, rr = R() * 0.24; blobs.push([0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.16 + R() * 0.15]); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S; let den = 0, lx = 0, ly = 0;
      for (const [bx, by, br] of blobs) { const dx = u - bx, dy = v - by, f = Math.max(0, 1 - (dx * dx + dy * dy) / (br * br)); den += f * f; lx += -dx / br * f; ly += -dy / br * f; }
      den = Math.min(1, den * 0.9) * (0.55 + n[y * S + x] * 0.9); const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2.05); den *= Math.min(1, edge * 3);
      const light = Math.max(0.25, Math.min(1, 0.62 + (lx * 0.5 + ly * 0.8) * 0.35 + (n[y * S + x] - 0.5) * 0.3)), i = (y * S + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = light * 255; d[i + 3] = Math.max(0, Math.min(1, den)) * 255;
    }
    g.putImageData(img, ox, oy);
  }
  const t = tex(c, { srgb: false, repeat: false }); return t;
}
function radial(S, stops) { const c = canvas(S), g = c.getContext('2d'), grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); for (const [o, col] of stops) grd.addColorStop(o, col); g.fillStyle = grd; g.fillRect(0, 0, S, S); return tex(c, { srgb: true, repeat: false }); }
function scorch() {
  const S = 256, c = canvas(S), g = c.getContext('2d'), R = rnd(111), n = noise(S, S, 112, 8, 4, 0.55), img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = x / S - 0.5, dy = y / S - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx), ray = 0.5 + 0.5 * Math.sin(a * 13 + n[y * S + x] * 9), k = Math.max(0, 1 - r * (1.05 + ray * 0.5)) * (0.55 + n[y * S + x] * 0.9), i = (y * S + x) * 4; d[i] = 14; d[i + 1] = 11; d[i + 2] = 9; d[i + 3] = Math.min(1, k * 1.9) * 235; }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 40; i++) { const a = R() * 6.28, r0 = 30 + R() * 50, r1 = r0 + 20 + R() * 46; g.strokeStyle = `rgba(10,8,6,${0.15 + R() * 0.3})`; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0); g.lineTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1); g.stroke(); }
  return tex(c, { srgb: true, repeat: false });
}
function ring() { const S = 256, c = canvas(S), g = c.getContext('2d'), grd = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2); grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.72, 'rgba(255,240,220,.0)'); grd.addColorStop(0.88, 'rgba(255,240,220,.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, S, S); return tex(c, { srgb: true, repeat: false }); }
function hazard() { const S = 64, c = canvas(S), g = c.getContext('2d'); g.fillStyle = '#e8b21a'; g.fillRect(0, 0, S, S); g.fillStyle = '#17181a'; for (let k = -S; k < S * 2; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 16, 0); g.lineTo(k + 16 - S, S); g.lineTo(k - S, S); g.fill(); } return tex(c, { srgb: true }); }

/** An H-section a metre long (along y), 1 x 1 across, cut into rings so it can be drawn bent. */
export function girderGeometry(rings = 12) {
  const f = 0.5, t = 0.11, w = 0.09;                               // half width, flange thickness, half web
  const sec = [[-f, -f], [f, -f], [f, -f + t], [w, -f + t], [w, f - t], [f, f - t], [f, f], [-f, f], [-f, f - t], [-w, f - t], [-w, -f + t], [-f, -f + t]];
  const pos = [], nor = [], idx = [];
  for (let s = 0; s < sec.length; s++) {
    const a = sec[s], b = sec[(s + 1) % sec.length], nx = b[1] - a[1], nz = -(b[0] - a[0]), nl = Math.hypot(nx, nz), base = pos.length / 3;
    for (let r = 0; r <= rings; r++) { const y = -0.5 + r / rings; pos.push(a[0], y, a[1], b[0], y, b[1]); nor.push(nx / nl, 0, nz / nl, nx / nl, 0, nz / nl); }
    for (let r = 0; r < rings; r++) { const i = base + r * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
  }
  for (const y of [-0.5, 0.5]) {                                    // end caps: three rectangles
    for (const [x0, z0, x1, z1] of [[-f, -f, f, -f + t], [-w, -f + t, w, f - t], [-f, f - t, f, f]]) {
      const base = pos.length / 3; pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1); for (let k = 0; k < 4; k++) nor.push(0, Math.sign(y), 0);
      if (y > 0) idx.push(base, base + 2, base + 1, base, base + 3, base + 2); else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
}
