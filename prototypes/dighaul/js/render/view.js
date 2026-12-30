// Dig and Haul: the picture. One 2D canvas, drawn back to front: sky, far hills and big trees, the cut-away earth (rock
// painted per kind in 8 × 8 tile blocks that are redrawn only when something in them changes: rounded cut edges, a
// darker dug-out back wall, ore showing in the rock, bands of strata), HQ, the rig, the lumps, the machine, dust and
// chips; then a light map multiplied over everything under the ground (darker with depth, never black, warm lamps);
// then what glows; then the signal's edge, the build ghost and floating numbers.
import { W, H, G, N, SUB, SW, HQ, P, BACK, DT, hash2 } from '../sim/defs.js';
import { rockTexture, lumpSprite, drawOre, TEX_TILES, mix } from './paint.js';
import * as draw from './draw.js';

const CH = 8, PRESET = {
  low: { light: 'plain', glow: false, particles: 'few', sky: false, detail: false, scale: 0.75, res: 32, dpr: 1 },
  medium: { light: 'soft', glow: true, particles: 'normal', sky: true, detail: true, scale: 1, res: 48, dpr: 1.5 },
  high: { light: 'soft', glow: true, particles: 'many', sky: true, detail: true, scale: 1, res: 64, dpr: 2 },
};
const PART_CAP = { few: 70, normal: 220, many: 420 };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function createView(canvas, { D, reserve = () => ({ top: 0, bottom: 0 }) }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const V = { cam: { x: HQ.start[0] + 0.5, y: HQ.start[1], zoom: 56, free: false }, quality: 'high', gfx: { ...PRESET.high }, draws: 0, parts: [], floats: [], ghost: null, shakeOn: true, time: 0 };
  let sim = null, S = null, cw = 1, ch = 1, px = 1, shake = 0, tread = 0, lastMx = 0, flash = 0, hqFlash = 0, payAcc = 0, payT = 0, payKind = 0;
  let tex = [], texBack = [], texDim = [], sprites = [], chunks = new Map(), seenCopy = new Uint8Array(N), light = mk(4, 4), lctx = light.getContext('2d');
  const trees = [[4.5, 6.6, 1], [11.2, 7.4, 2], [33.6, 7.1, 3], [39.8, 6.3, 4]];

  // ---------------------------------------------------------------- pictures made once
  function makeTextures() {
    const res = V.gfx.res; tex = []; texBack = []; texDim = [];
    for (const r of D.rocks) { if (!r) continue; const t = rockTexture(r, res); tex[r.id] = t;
      const shade = (a, col) => { const c = mk(t.width, t.height), q = c.getContext('2d'); q.drawImage(t, 0, 0); q.fillStyle = col; q.globalAlpha = a; q.fillRect(0, 0, c.width, c.height); return c; };
      texBack[r.id] = shade(0.54, '#0e111c'); texDim[r.id] = shade(0.28, '#10121c'); }
    sprites = D.lumps.map(l => (l ? [0, 1, 2, 3].map(v => lumpSprite(l, v, 48)) : null));
    chunks.clear();
  }
  const lumpAt = (c2, k, x, y, s) => { const im = sprites[k][(k * 7 + ((x * 31) | 0)) & 3]; c2.drawImage(im, x - s / 2, y - s / 2, s, s); };

  // ---------------------------------------------------------------- the earth in blocks
  const openAt = (x, y) => x >= 0 && x < W && y >= 0 && y < H && (S.tile[y * W + x] === 0 || S.tile[y * W + x] === D.rockId.hqwall);
  function paintChunk(cx, cy) {
    const res = V.gfx.res, key = cy * 64 + cx; let c = chunks.get(key);
    if (!c) { c = { canvas: mk(CH * res, CH * res), dirty: true, used: 0 }; chunks.set(key, c); }
    const q = c.canvas.getContext('2d'); q.clearRect(0, 0, CH * res, CH * res); c.dirty = false;
    const u = res / 64, R = res * 0.26;
    for (let ty = 0; ty < CH; ty++) for (let tx = 0; tx < CH; tx++) {
      const x = cx * CH + tx, y = cy * CH + ty; if (x >= W || y >= H) continue;
      const cell = y * W + x, t = S.tile[cell], dx = tx * res, dy = ty * res, sxT = (x % TEX_TILES) * res, syT = (y % TEX_TILES) * res;
      if (t === D.rockId.hqwall || (y < G && !t)) continue;
      const seen = S.seen[cell];
      if (y >= G && (!t || y > G)) { const b = S.base[cell] || D.rockId[D.layers[D.layerAt(y)].rock]; q.drawImage(texBack[b], sxT, syT, res, res, dx, dy, res, res); }
      if (!t) {
        // a dug-out tile: the back wall, shaded where it meets rock, so the cut reads as deep
        const sh = (x0, y0, x1, y1, rx, ry, rw, rh) => { const g = q.createLinearGradient(dx + x0 * res, dy + y0 * res, dx + x1 * res, dy + y1 * res); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(dx + rx * res, dy + ry * res, rw * res, rh * res); };
        if (!openAt(x, y - 1)) sh(0, 0, 0, 0.4, 0, 0, 1, 0.4); if (!openAt(x - 1, y)) sh(0, 0, 0.3, 0, 0, 0, 0.3, 1); if (!openAt(x + 1, y)) sh(1, 0, 0.7, 0, 0.7, 0, 0.3, 1); if (!openAt(x, y + 1)) sh(0, 1, 0, 0.8, 0, 0.8, 1, 0.2);
        continue;
      }
      const oN = openAt(x, y - 1), oS = openAt(x, y + 1), oW = openAt(x - 1, y), oE = openAt(x + 1, y);
      const rNW = oN && oW ? R : 0, rNE = oN && oE ? R : 0, rSE = oS && oE ? R : 0, rSW = oS && oW ? R : 0, round = rNW || rNE || rSE || rSW;
      const path = () => { q.beginPath(); q.moveTo(dx + rNW, dy); q.lineTo(dx + res - rNE, dy); if (rNE) q.arcTo(dx + res, dy, dx + res, dy + rNE, rNE); else q.lineTo(dx + res, dy); q.lineTo(dx + res, dy + res - rSE); if (rSE) q.arcTo(dx + res, dy + res, dx + res - rSE, dy + res, rSE); else q.lineTo(dx + res, dy + res); q.lineTo(dx + rSW, dy + res); if (rSW) q.arcTo(dx, dy + res, dx, dy + res - rSW, rSW); else q.lineTo(dx, dy + res); q.lineTo(dx, dy + rNW); if (rNW) q.arcTo(dx, dy, dx + rNW, dy, rNW); else q.lineTo(dx, dy); q.closePath(); };
      q.save(); if (round) { path(); q.clip(); }
      q.drawImage(seen ? tex[t] : texDim[t], sxT, syT, res, res, dx, dy, res, res);
      const tint = hash2(x, y, 5); q.fillStyle = tint < 0.5 ? `rgba(0,0,0,${(0.5 - tint) * 0.08})` : `rgba(255,255,255,${(tint - 0.5) * 0.05})`; q.fillRect(dx, dy, res, res);
      if (seen && S.ore[cell]) drawOre(q, D.lumps[S.ore[cell]], S.rich[cell], dx, dy, res, cell * 31 + 7);
      // the cut faces: a dark crust on every open side, a lit lip on floors
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh, a) => { const g = q.createLinearGradient(dx + x0 * res, dy + y0 * res, dx + x1 * res, dy + y1 * res); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(dx + rx * res, dy + ry * res, rw * res, rh * res); };
      if (oS) edge(0, 1, 0, 0.72, 0, 0.72, 1, 0.28, 0.6); if (oW) edge(0, 0, 0.2, 0, 0, 0, 0.2, 1, 0.42); if (oE) edge(1, 0, 0.8, 0, 0.8, 0, 0.2, 1, 0.42);
      if (oN) { const g = q.createLinearGradient(0, dy, 0, dy + res * 0.2); g.addColorStop(0, 'rgba(255,240,210,.34)'); g.addColorStop(1, 'rgba(255,240,210,0)'); q.fillStyle = g; q.fillRect(dx, dy, res, res * 0.2); }
      q.restore();
      if (oN || oS || oW || oE) { q.lineWidth = 3 * u; q.strokeStyle = 'rgba(14,11,8,.9)'; q.lineJoin = 'round'; q.lineCap = 'round';
        const ln = (ax, ay, bx, by) => { q.beginPath(); q.moveTo(dx + ax, dy + ay); q.lineTo(dx + bx, dy + by); q.stroke(); }, e = 1.5 * u;
        const arc = (ccx, ccy, r, a0) => { q.beginPath(); q.arc(dx + ccx, dy + ccy, r - e, a0, a0 + Math.PI / 2); q.stroke(); };
        if (oN) ln(rNW, e, res - rNE, e); if (oS) ln(rSW, res - e, res - rSE, res - e); if (oW) ln(e, rNW, e, res - rSW); if (oE) ln(res - e, rNE, res - e, res - rSE);
        if (rNW) arc(rNW, rNW, rNW, Math.PI); if (rNE) arc(res - rNE, rNE, rNE, -Math.PI / 2); if (rSE) arc(res - rSE, res - rSE, rSE, 0); if (rSW) arc(rSW, res - rSW, rSW, Math.PI / 2);
      }
      if (y === G && oN && !D.rocks[t].fixed) {   // grass on the surface
        q.fillStyle = '#4d8a3a'; q.beginPath(); q.moveTo(dx + rNW * 0.3, dy + res * 0.14); for (let k = 0; k <= 8; k++) q.lineTo(dx + k * res / 8, dy - (2 + hash2(x * 8 + k, 3, 1) * 5) * u); q.lineTo(dx + res - rNE * 0.3, dy + res * 0.14); q.closePath(); q.fill();
        q.fillStyle = '#6aa84a'; for (let k = 0; k < 6; k++) { const bx = dx + (0.08 + k * 0.16 + hash2(x, k, 9) * 0.06) * res; q.beginPath(); q.moveTo(bx - 2.5 * u, dy + 2 * u); q.lineTo(bx + (hash2(x, k, 4) - 0.5) * 5 * u, dy - (5 + hash2(x, k, 2) * 6) * u); q.lineTo(bx + 2.5 * u, dy + 2 * u); q.fill(); }
      }
    }
    if (V.gfx.detail && cy * CH + CH > G) {   // bands of strata across the whole cut, drawn only where there is ground
      q.save(); q.globalCompositeOperation = 'source-atop'; q.lineWidth = 2.5 * u;
      for (let band = Math.floor((cy * CH - 1) / 1.7); band * 1.7 < cy * CH + CH + 1; band++) { const by = band * 1.7 + 0.4; if (by < G + 0.6) continue; q.strokeStyle = band % 3 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.1)'; q.beginPath(); for (let k = 0; k <= CH * 4; k++) { const wx = cx * CH + k / 4, wy = by + Math.sin(wx * 0.37 + band * 1.3) * 0.32 + Math.sin(wx * 0.11 + band) * 0.5; q.lineTo(k / 4 * res, (wy - cy * CH) * res); } q.stroke(); }
      q.restore();
    }
    return c;
  }
  function dirtyAt(c) { const x = c % W, y = (c / W) | 0; for (const [ox, oy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) { const k = chunks.get((((y + oy) / CH) | 0) * 64 + (((x + ox) / CH) | 0)); if (k) k.dirty = true; } }
  function checkSeen() {
    const m = S.m, r = 11; for (let y = Math.max(G, m.y - r); y <= Math.min(H - 1, m.y + r); y++) for (let x = Math.max(0, m.x - r); x <= Math.min(W - 1, m.x + r); x++) { const c = y * W + x; if (S.seen[c] !== seenCopy[c]) { seenCopy[c] = S.seen[c]; const k = chunks.get(((y / CH) | 0) * 64 + ((x / CH) | 0)); if (k) k.dirty = true; } }
  }

  // ---------------------------------------------------------------- camera
  const zmin = () => Math.max(26, Math.min(cw, ch) / px / 22), zmax = () => Math.min(110, Math.max(64, cw / px / 6));
  function clampCam() {
    const cam = V.cam, z = cam.zoom, vw = cw / px / z, r = reserve(), top = r.top / z, bot = r.bottom / z, vh = ch / px / z;
    cam.zoom = Math.max(zmin(), Math.min(zmax(), cam.zoom));
    cam.x = vw >= W ? W / 2 : Math.max(vw / 2, Math.min(W - vw / 2, cam.x));
    cam.y = Math.max(vh / 2 - top - 0.3, Math.min(H - vh / 2 + bot, cam.y));
  }
  const origin = () => { const z = V.cam.zoom * px, r = reserve(); return { z, ox: cw / 2 - V.cam.x * z, oy: ch / 2 + (r.top - r.bottom) * px / 2 - V.cam.y * z }; };
  V.resize = () => {
    const g = V.gfx; px = Math.min(g.dpr, window.devicePixelRatio || 1) * g.scale;
    cw = canvas.width = Math.max(2, Math.round(canvas.clientWidth * px)); ch = canvas.height = Math.max(2, Math.round(canvas.clientHeight * px));
    const ls = g.light === 'soft' ? 10 : 20; light.width = Math.ceil(cw / ls) + 2; light.height = Math.ceil(ch / ls) + 2; clampCam();
  };
  V.setSim = s => { sim = s; S = s.S; chunks.clear(); seenCopy.set(S.seen); V.parts.length = 0; V.floats.length = 0; V.ghost = null; const m = S.m; V.cam.x = m.x + 0.5; V.cam.y = m.y + 0.5; V.cam.free = false; clampCam(); };
  V.setGraphics = g => { const base = PRESET[g.base] || PRESET.high; V.quality = g.base; const next = { ...base }; for (const k of Object.keys(next)) if (g[k] !== undefined && k !== 'res' && k !== 'dpr') next[k] = g[k]; const remake = next.res !== V.gfx.res || !tex.length; V.gfx = next; if (remake) makeTextures(); else chunks.clear(); V.resize(); };
  V.follow = () => { V.cam.free = false; };
  V.pan = (dx, dy) => { V.cam.free = true; V.cam.x -= dx / V.cam.zoom; V.cam.y -= dy / V.cam.zoom; clampCam(); };
  V.zoomBy = (f, cx, cy) => { const cam = V.cam, before = cx == null ? null : V.tileAt(cx, cy); cam.zoom = Math.max(zmin(), Math.min(zmax(), cam.zoom * f)); if (before) { const after = V.tileAt(cx, cy); cam.x += before[0] - after[0]; cam.y += before[1] - after[1]; } clampCam(); };
  V.tileAt = (clientX, clientY) => { const b = canvas.getBoundingClientRect(), o = origin(); return [((clientX - b.left) * px - o.ox) / o.z, ((clientY - b.top) * px - o.oy) / o.z]; };
  V.cellAt = (clientX, clientY) => { const [tx, ty] = V.tileAt(clientX, clientY), x = Math.floor(tx), y = Math.floor(ty); return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; };
  V.project = (tx, ty) => { const b = canvas.getBoundingClientRect(), o = origin(); return [b.left + (tx * o.z + o.ox) / px, b.top + (ty * o.z + o.oy) / px]; };
  V.fit = () => { const cam = V.cam, cssW = cw / px, cssH = ch / px; cam.zoom = cssW < cssH ? cssW / 8 : Math.max(52, Math.min(72, cssW / 20)); clampCam(); };

  // ---------------------------------------------------------------- dust, chips, numbers
  function puff(x, y, n, cols, o = {}) {
    const cap = PART_CAP[V.gfx.particles]; n = Math.ceil(n * (V.gfx.particles === 'few' ? 0.4 : V.gfx.particles === 'many' ? 1.4 : 1));
    for (let i = 0; i < n && V.parts.length < cap; i++) { const a = Math.random() * 6.283, sp = (o.speed || 2.5) * (0.3 + Math.random()); V.parts.push({ x: x + (Math.random() - 0.5) * (o.spread || 0.5), y: y + (Math.random() - 0.5) * (o.spread || 0.5), vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp - (o.up || 1), g: o.g ?? 14, life: 0, max: (o.life || 0.6) * (0.6 + Math.random() * 0.8), col: cols[(Math.random() * cols.length) | 0], s: (o.size || 0.07) * (0.6 + Math.random() * 0.9), soft: !!o.soft }); }
  }
  V.float = (text, x, y, col = '#fff') => { V.floats.push({ text, x, y, col, life: 0 }); if (V.floats.length > 12) V.floats.shift(); };
  V.events = evs => {
    for (const e of evs) switch (e.type) {
      case 'chip': { const m = S.m, x = (e.c % W) + 0.5 - m.ddx * 0.45, y = ((e.c / W) | 0) + 0.5 - m.ddy * 0.45; puff(x, y, 3, D.rocks[e.rock].col, { speed: 3.5, vx: -m.ddx * 2.5, up: 1.5 + m.ddy * 2, size: 0.06 }); if (e.ore) puff(x, y, 1, D.lumps[e.ore].col, { speed: 3, size: 0.05 }); break; }
      case 'dug': dirtyAt(e.c); puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.5, e.by === 'drill' ? 7 : 5, D.rocks[e.rock].col, { speed: 3, spread: 0.8, size: 0.09 }); puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.5, 3, ['rgba(190,170,140,.5)'], { speed: 0.8, g: -0.5, life: 0.9, size: 0.3, soft: true, spread: 0.7 }); if (e.by === 'drill') shake = Math.max(shake, 0.05); break;
      case 'gravelfall': shake = Math.max(shake, 0.16); puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.8, 5, ['rgba(200,190,170,.5)'], { speed: 1, g: -0.6, life: 1.1, size: 0.34, soft: true }); break;
      case 'blast': { const x = (e.c % W) + 0.5, y = ((e.c / W) | 0) + 0.5; flash = 1; shake = Math.max(shake, 0.5); puff(x, y, 26, ['#ffd27a', '#ff8a2a', '#6b6258', '#3a342e'], { speed: 9, spread: e.r * 2, size: 0.12, life: 0.9 }); puff(x, y, 10, ['rgba(120,110,100,.55)'], { speed: 2, g: -1, life: 1.6, size: 0.6, soft: true, spread: e.r * 2 }); for (let c = 0; c < N; c++) { const dx = (c % W) - (e.c % W), dy = ((c / W) | 0) - ((e.c / W) | 0); if (Math.abs(dx) <= e.r + 1 && Math.abs(dy) <= e.r + 1) dirtyAt(c); } break; }
      case 'land': if (e.n >= 2) { shake = Math.max(shake, Math.min(0.3, e.n * 0.04)); puff(S.m.x + 0.5, S.m.y + 0.95, 6, ['rgba(190,170,140,.5)'], { speed: 1.5, g: -0.3, life: 0.7, size: 0.25, soft: true, up: 0.2 }); } break;
      case 'deliver': { const sx = (e.i % SW) / SUB, sy = ((e.i / SW) | 0) / SUB; hqFlash = 0.25; payAcc += e.v; payKind = e.k; if (!payT) payT = 0.45; puff(sx, sy, 2, D.lumps[e.k].col, { speed: 1.5, size: 0.05, life: 0.4 }); break; }
      case 'placed': puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.7, 4, ['rgba(210,200,180,.5)'], { speed: 1, g: -0.3, life: 0.5, size: 0.2, soft: true }); break;
      case 'removed': case 'wreck': puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.6, 7, ['#4b5460', '#f2b233', '#2b3038'], { speed: 3.5, size: 0.08 }); if (e.back) V.float(`+${e.back}`, (e.c % W) + 0.5, ((e.c / W) | 0) + 0.3, '#ffd76a'); break;
      case 'sunk': { const sx = (e.i % SW) / SUB, sy = ((e.i / SW) | 0) / SUB; puff(sx + 0.16, sy + 0.3, 4, ['rgba(160,170,110,.8)'], { speed: 0.6, g: -1.5, life: 0.6, size: 0.06 }); break; }
      case 'burnt': puff((e.c % W) + 0.5, ((e.c / W) | 0) + 0.6, 8, ['rgba(40,36,34,.7)', '#ff7a1e'], { speed: 1.2, g: -2, life: 1.2, size: 0.2, soft: true }); break;
      case 'recall': flash = 0.5; break;
      case 'hq': puff(HQ.cx + 0.5, G - 3, 30, ['#ffd76a', '#7fe9ff', '#ff8a5a', '#fff'], { speed: 7, spread: 3, size: 0.09, life: 1.4, g: 6 }); break;
      case 'overheat': puff(S.m.x + 0.5, S.m.y + 0.3, 8, ['rgba(255,255,255,.6)'], { speed: 1.5, g: -3, life: 0.9, size: 0.25, soft: true }); break;
      default: break;
    }
  };

  // ---------------------------------------------------------------- a frame
  const sees = (x0, y0, x1, y1, fn) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(x, y, y * W + x); };
  function ambient(d) {   // the light colour at a depth in tiles: daylight for three tiles, then the layer's own dark colour
    const li = D.layerAt(Math.max(G, Math.floor(d) + G)), L = D.layers[li], a = L.dark, c = parseInt(L.tint.slice(1), 16), day = Math.max(0, 1 - d / 3.5);
    const ch3 = s => { const tintv = ((c >> s) & 255) * a, cool = [34, 42, 78][s === 16 ? 0 : s === 8 ? 1 : 2] * (1 - a) * 0.75; return Math.round(Math.min(255, (tintv + cool) * (1 - day) + 255 * day)); };
    return `rgb(${ch3(16)},${ch3(8)},${ch3(0)})`;
  }
  V.draw = (alpha, dt) => {
    if (!S) return; const g = V.gfx, m = S.m, T = sim.T, K = sim.K;
    V.time += dt; V.draws = 0; const t = V.time;
    // the machine's drawn place, between tiles
    const spd = m.mode === 'fall' ? Math.min(16, T.fallSpeed + m.falls * 3) : K.val('tracks'), pp = m.mode === 'idle' ? 1 : Math.min(1, m.p + alpha * spd * DT), mx = m.fx + (m.x - m.fx) * pp, my = m.fy + (m.y - m.fy) * pp;
    tread += (mx - lastMx); lastMx = mx;
    if (!V.cam.free) { const k = 1 - Math.exp(-dt * 9); V.cam.x += (mx + 0.5 - V.cam.x) * k; V.cam.y += (my + 0.5 - V.cam.y) * k; }
    clampCam(); checkSeen();
    shake = Math.max(0, shake - dt * 1.4); flash = Math.max(0, flash - dt * 3); hqFlash = Math.max(0, hqFlash - dt);
    const o = origin(), z = o.z, sk = V.shakeOn ? shake : 0, ox = Math.round(o.ox + Math.sin(t * 73) * sk * z * 0.25), oy = Math.round(o.oy + Math.cos(t * 61) * sk * z * 0.25);
    const x0 = Math.max(0, Math.floor(-ox / z)), x1 = Math.min(W - 1, Math.floor((cw - ox) / z)), y0 = Math.max(0, Math.floor(-oy / z)), y1 = Math.min(H - 1, Math.floor((ch - oy) / z)), gy = G * z + oy;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // sky, sun, clouds, far hills
    if (gy > 0) {
      const sky = ctx.createLinearGradient(0, gy - 9 * z, 0, gy); sky.addColorStop(0, '#5aa7e0'); sky.addColorStop(0.6, '#a9d8f2'); sky.addColorStop(1, '#f6e7c4'); ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, Math.min(ch, gy + 1));
      if (g.sky) {
        const sxp = cw * 0.78 - V.cam.x * z * 0.02, syp = gy - 5.6 * z; const sg = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, z * 2.6); sg.addColorStop(0, 'rgba(255,250,220,1)'); sg.addColorStop(0.22, 'rgba(255,244,190,.9)'); sg.addColorStop(0.3, 'rgba(255,236,170,.32)'); sg.addColorStop(1, 'rgba(255,236,170,0)'); ctx.fillStyle = sg; ctx.fillRect(sxp - z * 3, syp - z * 3, z * 6, z * 6);
        for (let k = 0; k < 6; k++) { const cxp = ((k * 9.7 + t * 0.12 * (1 + k % 3 * 0.3)) % 60 - 8) * z - V.cam.x * z * 0.12 + cw * 0.1, cyp = gy - (4.4 + (k * 37 % 30) / 10) * z; ctx.fillStyle = 'rgba(255,255,255,.78)'; for (const [bx, by, br] of [[0, 0, 0.62], [0.7, 0.1, 0.5], [-0.7, 0.12, 0.44], [0.25, -0.3, 0.46]]) { ctx.beginPath(); ctx.ellipse(cxp + bx * z, cyp + by * z, br * z * 1.5, br * z * 0.74, 0, 0, 6.3); ctx.fill(); } }
        for (const [par, col, hgt, f, ph] of [[0.25, '#9db7a8', 2.3, 0.21, 1], [0.5, '#7fa27a', 1.5, 0.33, 4]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, gy); for (let sx = 0; sx <= cw + 24; sx += 24) { const wx = (sx - ox * par) / z; ctx.lineTo(sx, gy - (0.5 + (Math.sin(wx * f + ph) * 0.5 + 0.5) * hgt + Math.sin(wx * f * 2.7 + ph) * 0.2) * z); } ctx.lineTo(cw, gy); ctx.closePath(); ctx.fill(); }
      }
      ctx.setTransform(z, 0, 0, z, ox, oy);
      for (const [tx, th, seed] of trees) if (tx > x0 - 4 && tx < x1 + 4) draw.tree(ctx, tx, G, th, seed, g.sky ? t : 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (gy < ch) { ctx.fillStyle = '#0d0f16'; ctx.fillRect(0, Math.max(0, gy), cw, ch - Math.max(0, gy)); }
    // the earth
    let painted = 0; const res = g.res;
    for (let cy = (y0 / CH) | 0; cy <= (y1 / CH) | 0; cy++) for (let cx = (x0 / CH) | 0; cx <= (x1 / CH) | 0; cx++) {
      let c = chunks.get(cy * 64 + cx); if (!c || (c.dirty && painted < 3)) { c = paintChunk(cx, cy); painted++; }
      c.used = t; ctx.drawImage(c.canvas, 0, 0, CH * res, CH * res, cx * CH * z + ox, cy * CH * z + oy, CH * z + 0.5, CH * z + 0.5); V.draws++;
    }
    if (chunks.size > 40) for (const [k, c] of chunks) if (t - c.used > 6) chunks.delete(k);
    ctx.setTransform(z, 0, 0, z, ox, oy);
    if (y0 < G) draw.hq(ctx, S.hq.level, t, { flash: hqFlash });
    // the rig: back wall pieces, then the main pieces
    const per = K.val('beltspeed'), beltPhase = (S.beltTick + ((S.tick % per) + alpha) / per) / 3, steel = K.val('steel') > 0;
    sees(x0, y0, x1, y1, (x, y, c) => { const b = S.back[c]; if (b & BACK.rail) draw.rail(ctx, x, y); if (b & BACK.relay) draw.relay(ctx, x, y, { on: relayOn(c) }); if (b & BACK.lamp) draw.lamp(ctx, x, y); });
    const beltish = id => id === P.belt || id === P.sorter || id === P.splitter;
    sees(x0, y0, x1, y1, (x, y, c) => {
      const id = S.piece[c]; if (!id) return; const ob = S.objs.get(c); V.draws++;
      if (beltish(id)) { const dead = !S.sig[c]; draw.belt(ctx, x, y, { dir: ob.dir, phase: dead || ob.burnt ? 0 : beltPhase, endL: !beltish(S.piece[c - 1]), endR: !beltish(S.piece[c + 1]), burnt: ob.burnt, dead }); if (id !== P.belt) draw.sorterBox(ctx, x, y, ob); if (S.hot[c] && !steel && !ob.burnt && Math.sin(t * 9 + x) > 0.3) { ctx.fillStyle = 'rgba(255,120,30,.8)'; ctx.fillRect(x + 0.1, y + 0.66, 0.8, 0.03); } }
      else if (id === P.deck) draw.deck(ctx, x, y);
      else if (id === P.chute) draw.chute(ctx, x, y, ob);
      else if (id === P.lift) { const head = S.piece[c - W] !== P.lift; draw.liftFrame(ctx, x, y, { boot: ob.boot, head, dir: liftDir(c) }); if (!ob.boot) for (const sd of [-1, 1]) if (!(head && sd === liftDir(c)) && feeds(c + sd, -sd)) draw.liftMouth(ctx, x, y, sd); }
    });
    // lumps
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ls = z / SUB, size = ls * 1.14, mudLim = (T.mudTime * 30) >> 2, { lk, lv, ldx, ldy, lmt, ldur, lrest } = S;
    for (let sy = y0 * SUB; sy < (y1 + 1) * SUB; sy++) for (let sx = x0 * SUB, i = sy * SW + sx; sx < (x1 + 1) * SUB; sx++, i++) {
      const k = lk[i]; if (!k) continue;
      let fx = sx + 0.5, fy = sy + 0.5; if (ldur[i]) { const el = ((S.tick - lmt[i]) & 255) + alpha; if (el < ldur[i]) { const f = 1 - el / ldur[i]; fx += ldx[i] * f; fy += ldy[i] * f; } }
      if (lrest[i]) { const s = lrest[i] / mudLim; fy += s * 0.45; ctx.globalAlpha = 1 - s * 0.6; }
      ctx.drawImage(sprites[k][lv[i] & 3], fx * ls + ox - size / 2, fy * ls + oy - size / 2, size, size); ctx.globalAlpha = 1;
    }
    ctx.setTransform(z, 0, 0, z, ox, oy);
    const lumpU = (c2, k, x, y, s) => lumpAt(c2, k, x, y, s);
    // pieces drawn over the lumps: hoppers, tubes, lift buckets
    sees(x0, y0, x1, y1, (x, y, c) => { const id = S.piece[c]; if (id === P.hopper) { const ob = S.objs.get(c); draw.hopper(ctx, x, y, { fill: ob.store.length / K.val('hoppers'), rate: ob.rate, col: ob.store.length ? D.lumps[ob.store[0]].col[0] : null }); }
      else if (id === P.tube) { const ob = S.objs.get(c), ins = []; [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy], side) => { const nb = S.objs.get(c + dy * W + dx); if (nb && nb.id === P.tube && (nb.dir + 2) % 4 === side) ins.push(side); }); draw.tube(ctx, x, y, { dir: ob.dir, k: ob.k, p: ob.p, ins, open: !ins.length }, lumpU); } });
    for (const l of S.lifts) { const lx = l.boot % W, ly = (l.boot / W) | 0; if (lx < x0 - 1 || lx > x1 + 1 || ly - l.len > y1 || ly < y0) continue; draw.liftRun(ctx, lx, ly, l.len, l.state === 'run' ? Math.min(1, l.ph + alpha * K.val('liftspeed') / 30) : l.ph, S.objs.get(l.boot).dir || 1, l.b, lumpU, l.state, t); }
    for (const chg of S.charges) { const x = chg.c % W, y = (chg.c / W) | 0, left = (chg.at - S.tick) / 30; ctx.fillStyle = '#b3261e'; ctx.strokeStyle = draw.OUT; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.rect(x + 0.36, y + 0.62, 0.28, 0.36); ctx.fill(); ctx.stroke(); ctx.fillStyle = Math.sin(t * (6 + (3 - left) * 6)) > 0 ? '#ffe27a' : '#4a1a14'; ctx.beginPath(); ctx.arc(x + 0.5, y + 0.58, 0.06, 0, 6.3); ctx.fill(); }
    draw.machine(ctx, mx, my, { t, dx: m.dx, ddx: m.ddx, ddy: m.ddy, drilling: m.drilling, vert: false, head: m.head, tread, thrust: m.thrust, heat: m.heat, stun: m.stun > 0, plough: K.val('plough') > 0 });
    // particles
    for (let n = V.parts.length - 1; n >= 0; n--) { const p = V.parts[n]; p.life += dt; if (p.life >= p.max) { V.parts[n] = V.parts[V.parts.length - 1]; V.parts.pop(); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const f = 1 - p.life / p.max; ctx.globalAlpha = p.soft ? f * 0.7 : Math.min(1, f * 2); ctx.fillStyle = p.col; if (p.soft) { ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.4 - f * 0.6), 0, 6.3); ctx.fill(); } else ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    ctx.globalAlpha = 1;

    // ---- the light under the ground
    if (y1 >= G) {
      const lw = light.width, lh = light.height, lsx = lw / cw, lsy = lh / ch;
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over';
      const grad = lctx.createLinearGradient(0, 0, 0, lh), dTop = (0 - oy) / z - G, dBot = (ch - oy) / z - G;
      for (let k = 0; k <= 12; k++) { const d = dTop + (dBot - dTop) * k / 12; grad.addColorStop(k / 12, d <= 0 ? '#fff' : ambient(d)); }
      lctx.fillStyle = grad; lctx.fillRect(0, 0, lw, lh);
      lctx.globalCompositeOperation = 'lighter'; lctx.setTransform(z * lsx, 0, 0, z * lsy, ox * lsx, oy * lsy);
      const glowAt = (x, y, r, col, a = 1) => { if (y < G - 1) return; const gr = lctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); lctx.globalAlpha = a; lctx.fillStyle = gr; lctx.fillRect(x - r, y - r, r * 2, r * 2); };
      glowAt(mx + 0.5 + m.dx * 0.3, my + 0.45, K.val('lamp'), 'rgba(255,238,205,.95)');
      const soft = g.light === 'soft', lr = T.lightLamp, rr2 = T.lightRelay;
      sees(Math.max(0, x0 - 5), Math.max(G, y0 - 5), Math.min(W - 1, x1 + 5), Math.min(H - 1, y1 + 5), (x, y, c) => {
        if (S.back[c] & BACK.lamp) glowAt(x + 0.5, y + 0.33, lr, 'rgba(255,214,150,.9)');
        const id = S.piece[c]; if (S.back[c] & BACK.relay && relayOn(c)) glowAt(x + 0.5, y + 0.2, rr2, 'rgba(120,225,255,.55)');
        if (!soft) return;
        const tl = S.tile[c]; if (tl === D.rockId.hotrock) glowAt(x + 0.5, y + 0.5, 1.5, 'rgba(255,120,40,.5)', 0.8 + Math.sin(t * 1.3 + x * 2 + y) * 0.2);
        else if (tl && S.seen[c] && S.ore[c] && D.lumps[S.ore[c]].glow) glowAt(x + 0.5, y + 0.5, 1.3, 'rgba(110,255,235,.5)');
        else if (tl === D.rockId.crystal && S.seen[c] && hash2(x, y, 77) > 0.86) glowAt(x + 0.5, y + 0.5, 1.6, 'rgba(90,220,230,.3)');
      });
      for (const chg of S.charges) glowAt((chg.c % W) + 0.5, ((chg.c / W) | 0) + 0.6, 1.6, 'rgba(255,90,60,.6)', 0.5 + Math.sin(t * 10) * 0.4);
      if (flash > 0) { lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalAlpha = flash; lctx.fillStyle = '#fff'; lctx.fillRect(0, 0, lw, lh); }
      lctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true; ctx.drawImage(light, 0, 0, lw, lh, 0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over'; V.draws++;
      ctx.setTransform(z, 0, 0, z, ox, oy);
      // ---- what glows, over the dark
      if (g.glow) {
        ctx.globalCompositeOperation = 'lighter';
        const halo = (x, y, r, col) => { const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
        halo(mx + 0.5 + m.dx * 0.33, my + 0.52, 0.45, 'rgba(255,240,180,.6)');
        if (m.thrust) halo(mx + 0.5, my + 1.05, 0.8, 'rgba(255,140,40,.5)');
        sees(x0, Math.max(G, y0), x1, y1, (x, y, c) => {
          if (S.back[c] & BACK.lamp) halo(x + 0.5, y + 0.33, 0.55, 'rgba(255,225,150,.75)');
          const id = S.piece[c]; if (S.back[c] & BACK.relay && relayOn(c)) halo(x + 0.5, y + 0.17, 0.3 + Math.sin(t * 4 + x) * 0.06, 'rgba(120,235,255,.8)');
          const tl = S.tile[c]; if (tl === D.rockId.hotrock) halo(x + 0.5, y + 0.5, 0.8, 'rgba(255,90,20,.13)');
          else if (tl && S.seen[c] && S.ore[c] && D.lumps[S.ore[c]].glow) halo(x + 0.5, y + 0.5, 0.6, 'rgba(120,255,240,.35)');
        });
        ctx.globalCompositeOperation = 'source-over';
      }
      // ---- the signal: a veil over where it does not reach, a dashed line along its edge
      ctx.lineWidth = 0.05; ctx.setLineDash([0.16, 0.12]); ctx.lineDashOffset = -t * 0.3; ctx.strokeStyle = 'rgba(120,230,255,.85)'; ctx.beginPath();
      sees(x0, Math.max(G, y0), x1, y1, (x, y, c) => {
        if (S.sig[c]) return; ctx.fillStyle = 'rgba(6,8,20,.42)'; ctx.fillRect(x, y, 1.01, 1.01);
        if (x > 1 && S.sig[c - 1]) { ctx.moveTo(x, y); ctx.lineTo(x, y + 1); } if (x < W - 2 && S.sig[c + 1]) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + 1); } if (y > G && S.sig[c - W]) { ctx.moveTo(x, y); ctx.lineTo(x + 1, y); } if (y < H - 1 && S.sig[c + W]) { ctx.moveTo(x, y + 1); ctx.lineTo(x + 1, y + 1); }
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (g.glow && y0 < G) { ctx.globalCompositeOperation = 'lighter'; for (const [x, y, r, col] of draw.hqLights(S.hq.level, t)) { const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); } ctx.globalCompositeOperation = 'source-over'; }
    // ---- the build ghost
    const gh = V.ghost;
    if (gh && gh.c >= 0) {
      const x = gh.c % W, y = (gh.c / W) | 0, col = gh.remove ? '#ff7a62' : gh.ok ? '#7de69a' : '#ff7a62';
      if (gh.key && !gh.remove) { ctx.globalAlpha = gh.ok ? 0.75 : 0.4; V.pieceAt(ctx, gh.key, x, y, gh.dir); ctx.globalAlpha = 1; }
      ctx.lineWidth = 0.06; ctx.strokeStyle = col; ctx.setLineDash([0.2, 0.1]); ctx.lineDashOffset = -t * 0.6; ctx.strokeRect(x + 0.03, y + 0.03, 0.94, 0.94); ctx.setLineDash([]); ctx.fillStyle = col; ctx.globalAlpha = 0.12; ctx.fillRect(x, y, 1, 1); ctx.globalAlpha = 1;
      if (gh.key === 'relay' && gh.ok) { ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, K.val('relay'), 0, 6.3); ctx.lineWidth = 0.04; ctx.strokeStyle = 'rgba(120,230,255,.7)'; ctx.stroke(); }
    }
    // ---- numbers that float up
    if (payT > 0) { payT -= dt; if (payT <= 0) { V.float(`+${payAcc}`, HQ.intakes[0] + 0.5 + (Math.random() - 0.5) * 0.4, G - 1.6, D.lumps[payKind].col[1]); payAcc = 0; payT = 0; } }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 0.42px "Barlow Condensed", system-ui, sans-serif';
    for (let n = V.floats.length - 1; n >= 0; n--) { const f = V.floats[n]; f.life += dt; if (f.life > 1.3) { V.floats.splice(n, 1); continue; } const a = Math.min(1, (1.3 - f.life) * 2.5), yy = f.y - f.life * 0.9; ctx.globalAlpha = a; ctx.lineWidth = 0.09; ctx.strokeStyle = 'rgba(10,8,6,.85)'; ctx.strokeText(f.text, f.x, yy); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, yy); }
    ctx.globalAlpha = 1;
  };
  /** Does the piece in tile c deliver into its neighbour on side `to` (1 right, -1 left)? */
  const feeds = (c, to) => { const o = S.objs.get(c); if (!o) return false; if (o.id === P.belt || o.id === P.sorter || o.id === P.splitter || o.id === P.chute) return o.dir === to; if (o.id === P.tube) return o.dir === (to > 0 ? 0 : 2); return false; };
  const relayOn = c => { for (const r of S.relays) if (r.c === c) return r.on; return false; };
  const liftDir = c => { let b = c; while (S.piece[b + W] === P.lift && !S.objs.get(b).boot) b += W; return S.objs.get(b)?.dir || 1; };

  /** One piece drawn in a tile (the ghost and the tray's pictures use it). */
  V.pieceAt = (c2, key, x, y, dir = 1) => {
    switch (key) {
      case 'belt': draw.belt(c2, x, y, { dir: dir || 1, phase: V.time * 0.4 }); break;
      case 'lift': draw.liftFrame(c2, x, y, { boot: true, head: true, dir: dir || 1 }); break;
      case 'chute': draw.chute(c2, x, y, { dir: dir || 1 }); break;
      case 'hopper': draw.hopper(c2, x, y, { fill: 0.6, rate: 1 }); break;
      case 'deck': draw.deck(c2, x, y); break;
      case 'relay': draw.relay(c2, x, y, { on: true }); break;
      case 'sorter': draw.belt(c2, x, y, { dir: dir || 1 }); draw.sorterBox(c2, x, y, { id: P.sorter }); break;
      case 'splitter': draw.belt(c2, x, y, { dir: dir || 1 }); draw.sorterBox(c2, x, y, { id: P.splitter }); break;
      case 'tube': draw.tube(c2, x, y, { dir: dir | 0, k: 0, p: 0, ins: [], open: true }, lumpAt); break;
      case 'rail': draw.rail(c2, x, y); break;
      case 'lamp': draw.lamp(c2, x, y); break;
      default: break;
    }
  };
  const iconCanvas = fn => { const c = mk(96, 96), q = c.getContext('2d'); q.setTransform(76, 0, 0, 76, 10, 10); fn(q); return c; };
  V.icon = key => iconCanvas(q => { V.pieceAt(q, key, 0, key === 'deck' ? 0.45 : 0, key === 'tube' ? 0 : 1); if (key === 'deck') { lumpAt(q, D.lumpId.copper, 0.3, 0.3, 0.32); lumpAt(q, D.lumpId.coal, 0.62, 0.3, 0.32); } if (key === 'belt' || key === 'sorter' || key === 'splitter') { lumpAt(q, D.lumpId.copper, 0.3, 0.52, 0.34); if (key === 'belt') lumpAt(q, D.lumpId.coal, 0.66, 0.52, 0.34); } if (key === 'lift') draw.liftRun(q, 0, 0, 1, 0.2, 1, [[D.lumpId.copper]], lumpAt, 'still', 0); if (key === 'chute') { lumpAt(q, D.lumpId.iron, 0.2, 0.2, 0.32); lumpAt(q, D.lumpId.copper, 0.55, 0.52, 0.32); } });
  V.lumpIcon = kind => iconCanvas(q => lumpAt(q, kind, 0.5, 0.5, 0.92));
  V.machineIcon = head => iconCanvas(q => draw.machine(q, -0.06, 0.02, { t: 0, dx: 1, ddx: 1, ddy: 0, drilling: false, head, tread: 0, thrust: false, heat: 0, plough: false }));
  /** The whole claim, small: rock by its colour, ore where it has been seen, the rig, the signal, the machine. */
  V.mapCanvas = (s = 4) => {
    const c = mk(W * s, H * s), q = c.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, t = S.tile[i]; let col;
      if (y < G && !t) col = '#9fd0ee'; else if (!t) col = '#1c1f2b'; else if (t === D.rockId.hqwall) col = '#e9ecef'; else if (!S.seen[i]) col = mix(D.rocks[t].col[2], '#101018', 0.55); else col = S.ore[i] ? D.lumps[S.ore[i]].col[0] : D.rocks[t].col[0];
      q.fillStyle = col; q.fillRect(x * s, y * s, s, s); if (y >= G && !S.sig[i]) { q.fillStyle = 'rgba(0,0,10,.45)'; q.fillRect(x * s, y * s, s, s); }
      const id = S.piece[i]; if (id || S.back[i]) { q.fillStyle = S.back[i] & BACK.relay ? '#7fe9ff' : id ? '#f2b233' : '#9199a4'; q.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); } }
    q.fillStyle = '#fff'; q.strokeStyle = '#d8304a'; q.lineWidth = 2; q.fillRect(S.m.x * s - 1, S.m.y * s - 1, s + 2, s + 2); q.strokeRect(S.m.x * s - 2, S.m.y * s - 2, s + 4, s + 4);
    return c;
  };

  makeTextures(); V.resize();
  return V;
}
