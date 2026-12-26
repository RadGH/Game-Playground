// Tower City — every surface painted in code: a colour picture, a lit-window picture (what glows at dusk), a bump picture
// turned into a normal map, and roughness. One picture = one storey cell (4 m wide, 3.6 m floor to floor), so the
// geometry's UVs count cells and nothing is stretched. Window sizes follow game-standards 16.2 (1.2-1.5 m high, sills
// 0.8-1.0 m above the floor, doors 2.1 m). Nothing is loaded from a file.
import * as THREE from 'three';

const PX = 64;                                                    // pixels a metre for the facade pictures
const CW = 4 * PX, CH = Math.round(3.6 * PX);                     // one cell: 256 x 230
export const rnd = seed => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Value noise field 0..1 that tiles (w x h). */
export function noise(w, h, seed, base = 4, oct = 4, fall = 0.5) {
  const out = new Float32Array(w * h), r = rnd(seed); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const nx = base << o, ny = Math.max(1, Math.round(nx * h / w)), g = new Float32Array(nx * ny); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < h; y++) { const fy = y / h * ny, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % ny) * nx, yb = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < w; x++) { const fx = x / w * nx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % nx, xb = (x0 + 1) % nx;
        const a = g[ya + xa], b = g[ya + xb], c = g[yb + xa], d = g[yb + xb]; out[y * w + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy); } }
    tot += amp; amp *= fall;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function grain(g, w, h, seed, amount = 0.12, base = 8) {
  const n = noise(w, h, seed, base, 4), img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < n.length; i++) { const k = 1 + (n[i] - 0.5) * 2 * amount; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
  g.putImageData(img, 0, 0);
}
function normalFrom(c, strength = 2) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, out = canvas(w, h), g = out.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y - 1) - H(x, y + 1)) * strength; const k = 1 / Math.sqrt(nx * nx + ny * ny + 1);
    const i = (y * w + x) * 4; d[i] = (nx * k * 0.5 + 0.5) * 255; d[i + 1] = (-ny * k * 0.5 + 0.5) * 255; d[i + 2] = (k * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return out;
}
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** One painter fills colour, bump (grey: high = out), rough (grey) and lit (what glows) at once. */
function surface(w, h, paint, { bump = 2.4 } = {}) {
  const col = canvas(w, h), hgt = canvas(w, h), rgh = canvas(w, h), lit = canvas(w, h);
  const C = { c: col.getContext('2d'), h: hgt.getContext('2d'), r: rgh.getContext('2d'), l: lit.getContext('2d'), W: w, H: h };
  C.h.fillStyle = '#808080'; C.h.fillRect(0, 0, w, h); C.r.fillStyle = '#d0d0d0'; C.r.fillRect(0, 0, w, h); C.l.fillStyle = '#000'; C.l.fillRect(0, 0, w, h);
  paint(C);
  return { map: tex(col), normalMap: tex(normalFrom(hgt, bump), false), roughnessMap: tex(rgh, false), emissiveMap: tex(lit) };
}
// paint the same rectangle on several layers: [colour, bump grey, rough grey, lit colour]
function rect(C, x, y, w, h, { c, h: hh, r, l } = {}) {
  if (c) { C.c.fillStyle = c; C.c.fillRect(x, y, w, h); }
  if (hh != null) { C.h.fillStyle = `rgb(${hh},${hh},${hh})`; C.h.fillRect(x, y, w, h); }
  if (r != null) { C.r.fillStyle = `rgb(${r},${r},${r})`; C.r.fillRect(x, y, w, h); }
  if (l) { C.l.fillStyle = l; C.l.fillRect(x, y, w, h); }
}
const M = v => Math.round(v * PX);                                 // metres -> pixels
const Y = (y, h = CH) => h - M(y);                                 // metres up from the floor -> canvas y

/** Window with frame, sill, glass and (sometimes) a lit room behind. */
function windowAt(C, x0, sill, w, h, { frame = '#e8e2d6', glass = '#2c3a48', lit = null, R }) {
  const x = M(x0), y = Y(sill + h), W = M(w), H = M(h);
  rect(C, x - 3, y - 3, W + 6, H + 6, { c: frame, h: 150, r: 120 });
  const gr = C.c.createLinearGradient(0, y, 0, y + H); gr.addColorStop(0, '#5d7890'); gr.addColorStop(0.55, glass); gr.addColorStop(1, '#1c2530');
  C.c.fillStyle = gr; C.c.fillRect(x, y, W, H); rect(C, x, y, W, H, { h: 60, r: 30 });
  if (lit) { const g = C.l.createLinearGradient(0, y, 0, y + H); g.addColorStop(0, lit); g.addColorStop(1, 'rgba(0,0,0,0)'); C.l.fillStyle = g; C.l.fillRect(x, y, W, H); C.c.fillStyle = 'rgba(255,214,150,.18)'; C.c.fillRect(x, y + H * 0.2, W, H * 0.8); }
  rect(C, x + W / 2 - 2, y, 4, H, { c: frame, h: 140 });           // mullion
  rect(C, x, y + Math.round(H * 0.32), W, 3, { c: frame, h: 140 });
  rect(C, x - 6, Y(sill) , W + 12, 6, { c: '#cfc7b8', h: 190, r: 150 });   // sill
  if (R() < 0.5) { C.c.fillStyle = `rgba(${200 + R() * 50},${170 + R() * 50},${120 + R() * 60},.55)`; C.c.fillRect(x + 2, y + 2, W * (0.18 + R() * 0.2), H - 4); }   // a curtain
}
function floorBand(C, h = 0.36, col = '#bdb6aa') { rect(C, 0, Y(h), CW, M(h), { c: col, h: 180, r: 200 }); rect(C, 0, 0, CW, 3, { c: 'rgba(0,0,0,.25)', h: 90 }); }

export function makeTextures() {
  const T = {};
  // ---- homes: rendered walls in four warm colours, two windows a cell, a balcony with a rail
  T.home = [0, 1, 2, 3].map(v => surface(CW, CH, C => {
    const R = rnd(11 + v), base = ['#d9c3a3', '#c98d6e', '#e3d7c3', '#b9a58c'][v];
    rect(C, 0, 0, CW, CH, { c: base, h: 128, r: 225 }); grain(C.c, CW, CH, 21 + v, 0.1, 6);
    floorBand(C);
    for (const x of [0.45, 2.25]) windowAt(C, x, 0.9, 1.3, 1.45, { R, lit: R() < 0.55 ? 'rgb(255,196,120)' : null });
    // balcony: a slab and a rail across the left window
    rect(C, M(0.25), Y(0.9) - 2, M(1.7), 8, { c: '#a59d91', h: 220, r: 180 });
    for (let i = 0; i <= 12; i++) rect(C, M(0.3) + i * M(1.6) / 12, Y(1.95), 2, M(1.05), { c: '#3a3d42', h: 200, r: 90 });
    rect(C, M(0.25), Y(1.95), M(1.7), 3, { c: '#3a3d42', h: 210, r: 90 });
    // rain streaks under the sills
    for (let i = 0; i < 6; i++) { const x = R() * CW, g = C.c.createLinearGradient(0, Y(0.9), 0, CH); g.addColorStop(0, 'rgba(60,50,40,.16)'); g.addColorStop(1, 'rgba(60,50,40,0)'); C.c.fillStyle = g; C.c.fillRect(x, Y(0.9), 2 + R() * 4, CH); }
  }));
  // garden homes: the same, with planters on the balconies (the upgrade shows)
  T.homeGreen = [0, 1, 2, 3].map(v => surface(CW, CH, C => {
    const R = rnd(31 + v), base = ['#d9c3a3', '#c98d6e', '#e3d7c3', '#b9a58c'][v];
    rect(C, 0, 0, CW, CH, { c: base, h: 128, r: 225 }); grain(C.c, CW, CH, 41 + v, 0.1, 6); floorBand(C);
    for (const x of [0.45, 2.25]) windowAt(C, x, 0.9, 1.3, 1.45, { R, lit: R() < 0.6 ? 'rgb(255,200,130)' : null });
    rect(C, M(0.25), Y(0.9) - 2, M(3.5), 8, { c: '#a59d91', h: 220 });
    for (let i = 0; i < 14; i++) { const x = M(0.3) + R() * M(3.3), r = 6 + R() * 9; C.c.fillStyle = `hsl(${95 + R() * 40},${40 + R() * 25}%,${26 + R() * 16}%)`; C.c.beginPath(); C.c.arc(x, Y(0.95) - r * 0.6, r, 0, 7); C.c.fill(); C.h.fillStyle = '#c8c8c8'; C.h.beginPath(); C.h.arc(x, Y(0.95) - r * 0.6, r, 0, 7); C.h.fill(); }
    for (let i = 0; i < 4; i++) { const x = M(0.4 + i * 0.85); C.c.fillStyle = '#7a3e2a'; C.c.fillRect(x, Y(1.15), M(0.6), M(0.25)); }
  }));
  // ---- offices: a curtain wall — tinted glass, aluminium mullions every 1.33 m, a dark spandrel at each floor
  T.office = [0, 1].map(v => surface(CW, CH, C => {
    const R = rnd(51 + v), g = C.c.createLinearGradient(0, 0, CW * 0.3, CH); g.addColorStop(0, v ? '#7aa2b8' : '#8fb0c4'); g.addColorStop(0.6, v ? '#36586e' : '#3d5f74'); g.addColorStop(1, '#22384a');
    C.c.fillStyle = g; C.c.fillRect(0, 0, CW, CH); rect(C, 0, 0, CW, CH, { h: 110, r: 25 });
    // reflections of clouds
    for (let i = 0; i < 5; i++) { C.c.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.07})`; C.c.beginPath(); C.c.ellipse(R() * CW, R() * CH * 0.6, 30 + R() * 50, 8 + R() * 14, 0, 0, 7); C.c.fill(); }
    for (let i = 0; i < 3; i++) { const x = M(i * 1.333) + 4; if (R() < 0.45) { const l = C.l.createLinearGradient(0, Y(3.0), 0, Y(0.6)); l.addColorStop(0, 'rgb(210,225,255)'); l.addColorStop(1, 'rgb(120,140,170)'); C.l.fillStyle = l; C.l.fillRect(x, Y(3.0), M(1.25), M(2.4)); C.c.fillStyle = 'rgba(230,240,255,.16)'; C.c.fillRect(x, Y(3.0), M(1.25), M(2.4)); } }
    rect(C, 0, Y(0.7), CW, M(0.7), { c: '#28323c', h: 150, r: 120 });          // spandrel
    for (let i = 0; i <= 3; i++) rect(C, M(i * 1.333) - 3, 0, 6, CH, { c: '#b9c1c8', h: 200, r: 70 });
    rect(C, 0, Y(0.72), CW, 5, { c: '#b9c1c8', h: 210, r: 70 }); rect(C, 0, 0, CW, 4, { c: '#b9c1c8', h: 210 });
  }, { bump: 1.6 }));
  // ---- shops: shopfront glass, a striped awning, a sign band
  T.shop = [0, 1, 2].map(v => surface(CW, CH, C => {
    const R = rnd(61 + v), hue = ['#b8382c', '#2f7a4a', '#2f5d9a'][v];
    rect(C, 0, 0, CW, CH, { c: '#d8cfc0', h: 130, r: 220 }); grain(C.c, CW, CH, 71 + v, 0.08, 6);
    rect(C, M(0.2), Y(2.9), M(3.6), M(2.6), { c: '#1f2a33', h: 60, r: 25, l: 'rgb(255,214,160)' });
    const gg = C.c.createLinearGradient(0, Y(2.9), 0, Y(0.3)); gg.addColorStop(0, 'rgba(255,230,190,.35)'); gg.addColorStop(1, 'rgba(255,230,190,.08)'); C.c.fillStyle = gg; C.c.fillRect(M(0.2), Y(2.9), M(3.6), M(2.6));
    for (let i = 0; i < 6; i++) { C.c.fillStyle = `hsl(${R() * 360},45%,55%)`; C.c.fillRect(M(0.4) + i * M(0.55), Y(1.2), M(0.4), M(0.5 + R() * 0.6)); }    // goods on shelves
    rect(C, M(1.7), Y(2.1), M(0.95), M(2.1), { c: '#3b2a1e', h: 90, r: 100 });   // door 2.1 m
    for (let i = 0; i < 8; i++) rect(C, i * CW / 8, Y(3.35), CW / 8, M(0.45), { c: i % 2 ? '#efe6d6' : hue, h: 200, r: 200 });   // awning
    rect(C, 0, Y(3.6), CW, M(0.25), { c: '#3a3530', h: 170 });
    rect(C, M(0.6), Y(3.55), M(2.8), M(0.16), { c: '#f3d27a', h: 190, l: 'rgb(255,220,140)' });
    floorBand(C, 0.3, '#8d867b');
  }));
  // ---- concrete: board marks, stains (plinth, cores, slabs)
  const concrete = (seed, tone = 1) => surface(CW, CH, C => {
    const R = rnd(seed), n = noise(CW, CH, seed, 4, 5), img = C.c.createImageData(CW, CH), d = img.data;
    for (let i = 0; i < n.length; i++) { const v = (150 + n[i] * 60) * tone; d[i * 4] = v; d[i * 4 + 1] = v * 0.985; d[i * 4 + 2] = v * 0.95; d[i * 4 + 3] = 255; }
    C.c.putImageData(img, 0, 0);
    for (let y = 0; y < CH; y += M(0.6)) { rect(C, 0, y, CW, 2, { c: 'rgba(60,55,50,.35)', h: 100 }); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { C.c.fillStyle = 'rgba(40,38,36,.6)'; C.c.beginPath(); C.c.arc(M(0.5 + i), M(0.6 + j * 1.2), 3, 0, 7); C.c.fill(); }
    for (let i = 0; i < 9; i++) { const x = R() * CW, g = C.c.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, 'rgba(50,44,38,.18)'); g.addColorStop(1, 'rgba(50,44,38,0)'); C.c.fillStyle = g; C.c.fillRect(x, R() * CH * 0.4, 4 + R() * 10, CH); }
  }, { bump: 1.4 });
  T.concrete = concrete(81); T.concreteDark = concrete(83, 0.78);
  // ---- lift core: concrete with lift doors and a lit landing each storey
  T.core = surface(CW, CH, C => {
    const R = rnd(91), n = noise(CW, CH, 91, 4, 5), img = C.c.createImageData(CW, CH), d = img.data;
    for (let i = 0; i < n.length; i++) { const v = 165 + n[i] * 50; d[i * 4] = v; d[i * 4 + 1] = v * 0.98; d[i * 4 + 2] = v * 0.96; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0);
    rect(C, M(1.2), Y(2.2), M(1.6), M(2.2), { c: '#9aa1a8', h: 90, r: 60 }); rect(C, M(1.99), Y(2.2), 3, M(2.2), { c: '#4a5056', h: 60 });
    rect(C, M(1.0), Y(2.45), M(2.0), M(0.12), { c: '#55606a', h: 200, l: 'rgb(255,190,110)' });
    rect(C, M(3.1), Y(1.6), M(0.3), M(0.12), { c: '#ffb347', l: 'rgb(255,170,80)' });
    floorBand(C, 0.3, '#9c958a');
    for (let i = 0; i < 3; i++) windowAt(C, 0.15 + i * 0, 1.0, 0.5, 1.2, { R, frame: '#9aa1a8', lit: R() < 0.5 ? 'rgb(255,200,140)' : null });
  });
  // ---- power floor: louvres, hazard bands, a lit panel
  T.power = surface(CW, CH, C => {
    rect(C, 0, 0, CW, CH, { c: '#8f979c', h: 130, r: 150 }); grain(C.c, CW, CH, 101, 0.1, 6);
    for (let y = Y(3.1); y < Y(0.6); y += 9) rect(C, M(0.3), y, M(3.4), 5, { c: '#5c646a', h: 200, r: 110 });
    for (let i = 0; i < 16; i++) { C.c.fillStyle = i % 2 ? '#1b1b1b' : '#f2c230'; C.c.beginPath(); const x = i * 18; C.c.moveTo(x, Y(0.5)); C.c.lineTo(x + 18, Y(0.5)); C.c.lineTo(x + 8, Y(0.2)); C.c.lineTo(x - 10, Y(0.2)); C.c.fill(); }
    rect(C, M(3.2), Y(2.3), M(0.5), M(0.8), { c: '#2a3035', h: 160, l: 'rgb(90,255,160)' });
    floorBand(C, 0.2, '#6d7378');
  });
  // ---- steel: painted, scuffed (trusses, outriggers, damper frames, tanks)
  T.steel = surface(256, 256, C => {
    rect(C, 0, 0, 256, 256, { c: '#9a3b2e', h: 128, r: 120 }); grain(C.c, 256, 256, 111, 0.14, 8);
    const R = rnd(112); for (let i = 0; i < 40; i++) { C.c.fillStyle = `rgba(${60 + R() * 40},${50 + R() * 30},${40},.${2 + Math.floor(R() * 4)})`; C.c.fillRect(R() * 256, R() * 256, 2 + R() * 14, 1 + R() * 4); }
  }, { bump: 1 });
  T.steelGrey = surface(256, 256, C => { rect(C, 0, 0, 256, 256, { c: '#7d858c', h: 128, r: 90 }); grain(C.c, 256, 256, 121, 0.16, 8); const R = rnd(122); for (let i = 0; i < 30; i++) { C.c.fillStyle = `rgba(120,70,40,${0.08 + R() * 0.18})`; C.c.fillRect(R() * 256, R() * 256, 1 + R() * 3, 4 + R() * 20); } }, { bump: 1 });
  T.tank = surface(512, 256, C => {
    rect(C, 0, 0, 512, 256, { c: '#b8c0c4', h: 128, r: 80 }); grain(C.c, 512, 256, 131, 0.1, 8);
    for (let x = 0; x < 512; x += 64) rect(C, x, 0, 3, 256, { c: '#8f979c', h: 200 }); for (let y = 0; y < 256; y += 64) rect(C, 0, y, 512, 3, { c: '#8f979c', h: 200 });
    C.c.fillStyle = '#2f6fae'; C.c.font = 'bold 54px sans-serif'; C.c.fillText('H2O', 200, 150);
  }, { bump: 1.2 });
  // ---- roofs / floors seen from above: gravel and plant, grass, decking
  T.roof = surface(256, 256, C => { const n = noise(256, 256, 141, 32, 3), img = C.c.createImageData(256, 256), d = img.data; for (let i = 0; i < n.length; i++) { const v = 105 + n[i] * 70; d[i * 4] = v; d[i * 4 + 1] = v * 0.98; d[i * 4 + 2] = v * 0.94; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); rect(C, 0, 0, 256, 6, { c: '#8a847a', h: 200 }); rect(C, 0, 0, 6, 256, { c: '#8a847a', h: 200 }); });
  T.grass = surface(256, 256, C => { const n = noise(256, 256, 151, 16, 4), img = C.c.createImageData(256, 256), d = img.data; for (let i = 0; i < n.length; i++) { d[i * 4] = 60 + n[i] * 50; d[i * 4 + 1] = 100 + n[i] * 60; d[i * 4 + 2] = 40 + n[i] * 30; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); const R = rnd(152); for (let i = 0; i < 900; i++) { C.c.strokeStyle = `rgba(${40 + R() * 60},${90 + R() * 80},${30},.5)`; const x = R() * 256, y = R() * 256; C.c.beginPath(); C.c.moveTo(x, y); C.c.lineTo(x + R() * 3 - 1.5, y - 3 - R() * 5); C.c.stroke(); } }, { bump: 1.2 });
  T.deck = surface(256, 256, C => { for (let i = 0; i < 16; i++) { const v = 120 + (i * 37 % 40); rect(C, 0, i * 16, 256, 15, { c: `rgb(${v + 30},${v},${v - 30})`, h: 150, r: 170 }); rect(C, 0, i * 16 + 15, 256, 1, { c: '#3a2a1c', h: 60 }); } grain(C.c, 256, 256, 161, 0.15, 16); });
  T.stone = surface(256, 256, C => { const R = rnd(171); rect(C, 0, 0, 256, 256, { c: '#8a8274', h: 60 }); for (let y = 0; y < 256; y += 32) for (let x = (y / 32 % 2) * 24; x < 256 + 48; x += 48) { const v = 120 + R() * 50; rect(C, x + 2, y + 2, 44, 28, { c: `rgb(${v + 10},${v},${v - 15})`, h: 150 + R() * 40, r: 200 }); } grain(C.c, 256, 256, 172, 0.18, 8); for (let i = 0; i < 26; i++) { C.c.fillStyle = `rgba(70,${100 + R() * 40},50,${0.25 + R() * 0.3})`; C.c.beginPath(); C.c.arc(R() * 256, R() * 256, 4 + R() * 14, 0, 7); C.c.fill(); } }, { bump: 2.6 });
  T.rock = surface(512, 512, C => { const n = noise(512, 512, 181, 4, 6), img = C.c.createImageData(512, 512), d = img.data; for (let i = 0; i < n.length; i++) { const v = 80 + n[i] * 110; d[i * 4] = v * 1.02; d[i * 4 + 1] = v * 0.97; d[i * 4 + 2] = v * 0.9; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); C.h.putImageData(img, 0, 0); const R = rnd(182); for (let i = 0; i < 60; i++) { C.c.strokeStyle = 'rgba(30,26,22,.35)'; C.c.lineWidth = 1 + R() * 2; C.c.beginPath(); let x = R() * 512, y = R() * 512; C.c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += R() * 40 - 20; y += R() * 30; C.c.lineTo(x, y); } C.c.stroke(); } }, { bump: 3 });
  T.earth = surface(512, 512, C => { const n = noise(512, 512, 191, 8, 5), img = C.c.createImageData(512, 512), d = img.data; for (let i = 0; i < n.length; i++) { const v = n[i]; d[i * 4] = 92 + v * 50; d[i * 4 + 1] = 78 + v * 42; d[i * 4 + 2] = 58 + v * 30; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); C.h.putImageData(img, 0, 0); }, { bump: 2 });
  T.mud = surface(512, 512, C => { const n = noise(512, 512, 201, 8, 5), img = C.c.createImageData(512, 512), d = img.data; for (let i = 0; i < n.length; i++) { const v = n[i]; d[i * 4] = 82 + v * 40; d[i * 4 + 1] = 72 + v * 36; d[i * 4 + 2] = 56 + v * 26; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); C.h.putImageData(img, 0, 0); const R = rnd(202); for (let i = 0; i < 50; i++) { C.c.fillStyle = 'rgba(40,36,30,.25)'; C.c.beginPath(); C.c.ellipse(R() * 512, R() * 512, 8 + R() * 30, 3 + R() * 8, R() * 3, 0, 7); C.c.fill(); C.r.fillStyle = '#404040'; C.r.beginPath(); C.r.ellipse(R() * 512, R() * 512, 10 + R() * 20, 4, 0, 0, 7); C.r.fill(); } }, { bump: 1.6 });
  T.asphalt = surface(512, 512, C => { const n = noise(512, 512, 211, 64, 2), img = C.c.createImageData(512, 512), d = img.data; for (let i = 0; i < n.length; i++) { const v = 58 + n[i] * 30; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v * 1.04; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); C.h.putImageData(img, 0, 0); for (let x = 0; x < 512; x += 64) rect(C, x, 254, 34, 5, { c: '#d8d2c0', h: 160 }); rect(C, 0, 2, 512, 4, { c: '#cfc8b4' }); rect(C, 0, 506, 512, 4, { c: '#cfc8b4' }); }, { bump: 1 });
  T.paving = surface(256, 256, C => { const R = rnd(221); for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) { const v = 165 + R() * 30; rect(C, x + 1, y + 1, 30, 30, { c: `rgb(${v},${v - 4},${v - 12})`, h: 160, r: 200 }); } rect(C, 0, 0, 256, 256, {}); grain(C.c, 256, 256, 222, 0.08, 16); }, { bump: 1.6 });
  T.bark = surface(128, 256, C => { const n = noise(128, 256, 231, 8, 4), img = C.c.createImageData(128, 256), d = img.data; for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const i = y * 128 + x, v = n[i] * 0.6 + 0.4 * Math.abs(Math.sin(x * 0.4 + n[i] * 6)); d[i * 4] = 60 + v * 50; d[i * 4 + 1] = 46 + v * 36; d[i * 4 + 2] = 34 + v * 22; d[i * 4 + 3] = 255; } C.c.putImageData(img, 0, 0); C.h.putImageData(img, 0, 0); }, { bump: 3 });
  // big leaf clumps: a dense painted tuft picture with alpha (lessons rule 74: few big clumps, never tiny leaves)
  { const c = canvas(256, 256), g = c.getContext('2d'), R = rnd(241);
    for (let i = 0; i < 160; i++) { const a = R() * 6.28, r = R() * 108, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.9, s = 10 + R() * 18; g.fillStyle = `hsl(${88 + R() * 40},${38 + R() * 26}%,${18 + R() * 22 + (y < 110 ? 10 : 0)}%)`; g.beginPath(); g.ellipse(x, y, s, s * 0.6, R() * 3, 0, 7); g.fill(); }
    T.leaves = new THREE.CanvasTexture(c); T.leaves.colorSpace = THREE.SRGBColorSpace; }
  // a car: body colour band, windows, wheels (one picture wrapped round a box)
  T.car = [0, 1, 2, 3, 4].map(v => { const c = canvas(256, 128), g = c.getContext('2d'), hue = ['#a12c2c', '#2b5c9e', '#e8e4dc', '#3c4247', '#c9a227'][v]; g.fillStyle = hue; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1d2329'; g.fillRect(40, 10, 170, 46); g.fillStyle = 'rgba(160,190,210,.5)'; g.fillRect(46, 14, 72, 38); g.fillRect(124, 14, 80, 38); g.fillStyle = '#111'; for (const x of [52, 196]) { g.beginPath(); g.arc(x, 112, 22, 0, 7); g.fill(); } g.fillStyle = '#ddd'; g.fillRect(244, 64, 10, 10); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
  // a clothes picture for the little people (torso colour, legs, a face band)
  T.person = new THREE.CanvasTexture((() => { const c = canvas(64, 64), g = c.getContext('2d'); g.fillStyle = '#e0b89a'; g.fillRect(0, 0, 64, 14); g.fillStyle = '#ffffff'; g.fillRect(0, 14, 64, 26); g.fillStyle = '#2a3140'; g.fillRect(0, 40, 64, 24); const n = noise(64, 64, 251, 8, 2); const d = g.getImageData(0, 0, 64, 64); for (let i = 0; i < n.length; i++) { const k = 0.9 + n[i] * 0.2; d.data[i * 4] *= k; d.data[i * 4 + 1] *= k; d.data[i * 4 + 2] *= k; } g.putImageData(d, 0, 0); return c; })()); T.person.colorSpace = THREE.SRGBColorSpace;
  // soft cloud puffs
  T.cloud = [0, 1, 2].map(v => { const c = canvas(256, 128), g = c.getContext('2d'), R = rnd(261 + v); for (let i = 0; i < 26; i++) { const x = 40 + R() * 176, y = 50 + R() * 50 - (Math.abs(x - 128) < 50 ? 18 : 0), r = 18 + R() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); const sh = 225 + R() * 30; gr.addColorStop(0, `rgba(${sh},${sh},${sh + 5},.9)`); gr.addColorStop(1, `rgba(${sh},${sh},${sh},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
  // the city's distant fronts: window grids, some lit
  T.city = [0, 1, 2].map(v => surface(128, 256, C => {
    const R = rnd(271 + v), base = ['#6c7480', '#8a8478', '#56606c'][v]; rect(C, 0, 0, 128, 256, { c: base, h: 128, r: 150 });
    for (let y = 6; y < 256; y += 16) for (let x = 6; x < 128; x += 14) { const lit = R() < 0.3; rect(C, x, y, 9, 9, { c: lit ? '#d8c49a' : (v === 2 ? '#3d5468' : '#3a4048'), h: 90, r: 40, l: lit ? `rgb(255,${190 + R() * 40},${120 + R() * 50})` : null }); }
  }, { bump: 1 }));
  // water ripples (normal map only)
  { const c = canvas(256, 256), n = noise(256, 256, 281, 8, 5), g = c.getContext('2d'), img = g.createImageData(256, 256); for (let i = 0; i < n.length; i++) { const v = n[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); T.waterNormal = tex(normalFrom(c, 3), false); }
  return T;
}
