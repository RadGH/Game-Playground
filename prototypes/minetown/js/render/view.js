// Mine Town: the picture. A cut-away of the ground drawn on one 2D canvas: the sky and town (town.js), the rock in
// cached chunks (painted textures, edges shaded, dug walls dark behind), water, lava and gas, everything the player
// built, lumps, the miner; then the light map (darker with depth, warm round lamps) multiplied over it and the glows
// added on top. The Graphics menu's switches each turn one of these parts off (game-standards 16.4).
import { W, H, N, G, F, ST, WATER, LAVA, REST, FALL, MOVE, YARD, lampOf, depthM } from '../sim/defs.js';
import { makeTextures, TEX, PT, mk, rng, css, rgb, mix } from './textures.js';
import * as SP from './sprites.js';
import { createSurface, dayOf } from './town.js';

const CH = 12;                                                   // tiles a chunk side
const SLOT = [[0.2, 0], [0.5, 0], [0.8, 0], [0.35, 1], [0.65, 1], [0.5, 2], [0.22, 2], [0.78, 2]];
const hsh = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const GFX_PRESETS = {
  low: { light: 'plain', glow: false, particles: 'few', water: false, sky: false, life: false, detail: false, scale: 0.75 },
  medium: { light: 'soft', glow: true, particles: 'normal', water: true, sky: true, life: true, detail: true, scale: 1 },
  high: { light: 'soft', glow: true, particles: 'many', water: true, sky: true, life: true, detail: true, scale: 1 },
};

export function createView(canvas, { D, reserve = () => ({ top: 0, bottom: 0 }) }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const Tx = makeTextures(D), surface = createSurface(D);
  const V = { canvas, cam: { x: YARD.x0 + 1.5, y: G - 3, zoom: 40, free: false }, vw: 1, vh: 1, k: 1, gfx: { ...GFX_PRESETS.medium }, quality: 'medium', time: 0, shake: 0, shakeOn: true, ghost: null, select: -1,
    parts: [], floats: [], draws: 0, surface, textures: Tx, sim: null };
  const chunks = new Map(); let S = null, K = null, Tn = null, prev = { x: 0, y: 0 }, prevObj = new WeakMap(), alpha = 1;

  // ---- baked helpers: edge shading and glow discs
  const edge = [0, 1, 2, 3].map(side => { const c = mk(TEX, TEX), x = c.getContext('2d'); const g = side === 0 ? x.createLinearGradient(0, 0, 0, 9) : side === 1 ? x.createLinearGradient(TEX, 0, TEX - 9, 0) : side === 2 ? x.createLinearGradient(0, TEX, 0, TEX - 9) : x.createLinearGradient(0, 0, 9, 0); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, TEX, TEX); return c; });
  const ao = [0, 1, 2, 3].map(side => { const c = mk(TEX, TEX), x = c.getContext('2d'); const g = side === 0 ? x.createLinearGradient(0, 0, 0, 16) : side === 1 ? x.createLinearGradient(TEX, 0, TEX - 16, 0) : side === 2 ? x.createLinearGradient(0, TEX, 0, TEX - 16) : x.createLinearGradient(0, 0, 16, 0); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, TEX, TEX); return c; });
  const stain = col => [0, 1, 2, 3].map(side => { const c = mk(TEX, TEX), x = c.getContext('2d'), d = TEX * 0.85; const g = side === 0 ? x.createLinearGradient(0, 0, 0, d) : side === 1 ? x.createLinearGradient(TEX, 0, TEX - d, 0) : side === 2 ? x.createLinearGradient(0, TEX, 0, TEX - d) : x.createLinearGradient(0, 0, d, 0); g.addColorStop(0, `rgba(${col},0.62)`); g.addColorStop(0.5, `rgba(${col},0.22)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, TEX, TEX); return c; });
  const STAIN = { wet: stain('24,70,130'), gas: stain('176,196,44'), hot: stain('255,96,24') };
  const glowDisc = col => { const c = mk(96, 96), x = c.getContext('2d'), g = x.createRadialGradient(48, 48, 0, 48, 48, 48); g.addColorStop(0, `rgba(${col},0.9)`); g.addColorStop(0.3, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, 96, 96); return c; };
  const GLOW = { warm: glowDisc('255,190,110'), white: glowDisc('225,240,255'), red: glowDisc('255,96,40'), blue: glowDisc('140,215,255'), green: glowDisc('190,230,90'), gold: glowDisc('255,214,130') };

  // ---- size
  V.resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (V.gfx.scale || 1);
    V.vw = canvas.clientWidth || innerWidth; V.vh = canvas.clientHeight || innerHeight; V.k = dpr;
    const w = Math.max(2, Math.round(V.vw * dpr)), h = Math.max(2, Math.round(V.vh * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (V.cy == null) V.cy = V.vh / 2;
  };
  V.setGraphics = g => { const base = GFX_PRESETS[g.base] || GFX_PRESETS.medium; const was = V.gfx.detail; V.gfx = { ...base, ...g }; delete V.gfx.base; V.quality = g.base || 'medium'; if (was !== V.gfx.detail) for (const c of chunks.values()) c.dirty = true; V.resize(); };
  V.setSim = sim => { S = sim.S; K = sim.K; Tn = K.T; V.sim = sim; chunks.clear(); V.parts.length = 0; V.floats.length = 0; prev = { x: S.miner.x, y: S.miner.y }; prevObj = new WeakMap(); V.cam.x = S.miner.x; V.cam.y = S.miner.y - 2; V.cam.free = false; };
  const X = x => (x - V.cam.x) * V.cam.zoom + V.vw / 2, Y = y => (y - V.cam.y) * V.cam.zoom + V.cy;
  V.project = (x, y) => [X(x), Y(y)];
  V.cellAt = (px, py) => { const x = Math.floor((px - V.vw / 2) / V.cam.zoom + V.cam.x), y = Math.floor((py - V.cy) / V.cam.zoom + V.cam.y); return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; };
  V.zoomBy = (f, px = V.vw / 2, py = V.vh / 2) => { const z0 = V.cam.zoom, z1 = Math.max(16, Math.min(84, z0 * f)); if (z1 === z0) return; if (V.cam.free) { const wx = (px - V.vw / 2) / z0 + V.cam.x, wy = (py - V.cy) / z0 + V.cam.y; V.cam.x = wx - (px - V.vw / 2) / z1; V.cam.y = wy - (py - V.cy) / z1; } V.cam.zoom = z1; };
  V.pan = (dx, dy) => { V.cam.free = true; V.cam.x -= dx / V.cam.zoom; V.cam.y -= dy / V.cam.zoom; clampCam(); };
  V.follow = () => { V.cam.free = false; };
  function clampCam() { const hw = V.vw / 2 / V.cam.zoom, hh = V.vh / 2 / V.cam.zoom; V.cam.x = W > hw * 2 ? Math.max(hw, Math.min(W - hw, V.cam.x)) : W / 2; V.cam.y = Math.max(hh - 3, Math.min(H - hh * 0.6, V.cam.y)); }

  // ---- chunks of rock
  const dirty = c => { if (c < 0 || c >= N) return; const x = c % W, y = (c / W) | 0; for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) { const k = chunks.get(((y + dy) / CH | 0) * 1000 + ((x + dx) / CH | 0)); if (k) k.dirty = true; } };
  V.dirtyCell = dirty;
  function bake(ch) {
    const c2 = ch.ctx, x0 = ch.cx * CH, y0 = ch.cy * CH, { tile, ore, rock0, seen } = S; c2.clearRect(0, 0, CH * TEX, CH * TEX); ch.dirty = false;
    for (let y = y0; y < y0 + CH && y < H; y++) for (let x = x0; x < x0 + CH && x < W; x++) {
      const c = y * W + x, px = (x - x0) * TEX, py = (y - y0) * TEX;
      if (y < G) { if (y === G - 1) grass(c2, x, px, py); continue; }
      const sx = (x % PT) * TEX, sy = (y % PT) * TEX;
      if (!seen[c]) { c2.drawImage(Tx.rocks[rock0[c] || 1].front, sx, sy, TEX, TEX, px, py, TEX, TEX); continue; }   // (not seen yet: plain rock of that depth; ore and pockets show once a lamp has reached them)
      if (tile[c] === 0) c2.drawImage(Tx.rocks[rock0[c] || 1].back, sx, sy, TEX, TEX, px, py, TEX, TEX);
      else { c2.drawImage(Tx.rocks[tile[c]].front, sx, sy, TEX, TEX, px, py, TEX, TEX); if (ore[c]) c2.drawImage(Tx.ores[ore[c] - 1][(hsh(x, y) * 4) | 0], px, py); }
    }
    if (!V.gfx.detail) return;
    const shown = n => (seen[n] ? tile[n] : rock0[n]);          // what the picture shows at a tile: the real thing once seen, plain rock before
    const lips = (rk, x, y, s, px, py, n, shade) => { for (let i = 0; i < n; i++) { const t = (i + hsh(x * 11 + i, y * 3 + s)) / n, r = 2.5 + hsh(x * 5 + i, y * 9 + s) * 5; let bx, by; if (s === 0) { bx = px + t * TEX; by = py; } else if (s === 2) { bx = px + t * TEX; by = py + TEX; } else if (s === 1) { bx = px + TEX; by = py + t * TEX; } else { bx = px; by = py + t * TEX; }
      c2.fillStyle = css(mix(hsh(x + i * 7, y + s) < 0.5 ? rk.base : mix(rk.base, rk.dark, 0.6), [0, 0, 0], shade)); c2.beginPath(); c2.ellipse(bx, by, s % 2 ? r * 0.8 : r * 1.45, s % 2 ? r * 1.45 : r * 0.8, 0, 0, 6.3); c2.fill(); } };
    for (let y = Math.max(G, y0); y < y0 + CH && y < H; y++) for (let x = x0; x < x0 + CH && x < W; x++) {
      const c = y * W + x, px = (x - x0) * TEX, py = (y - y0) * TEX, me = shown(c), open = me === 0;
      const nb = [y > 0 ? c - W : -1, x < W - 1 ? c + 1 : -1, y < H - 1 ? c + W : -1, x > 0 ? c - 1 : -1];
      for (let s = 0; s < 4; s++) {
        const n = nb[s]; if (n < 0) continue; const o = n < G * W ? 0 : shown(n);
        if (!open && o && o !== me && o < me) lips(Tx.rocks[o], x, y, s, px, py, 5, 0);          // two kinds of rock meet: a ragged seam, not a ruled line
        else if (!open && !o) { c2.drawImage(edge[s], px, py); if (s === 0) { c2.fillStyle = 'rgba(255,245,220,0.2)'; c2.fillRect(px, py, TEX, 2); } }
        else if (open && o) { c2.drawImage(ao[s], px, py); lips(Tx.rocks[o], x, y, s, px, py, 4, s === 0 ? 0.35 : 0.12); }   // a ragged lip of the wall's rock round every opening
      }
    }
  }
  function grass(c2, x, px, py) {
    const t = S.tile[G * W + x]; if (!t) return; const yard = x >= YARD.x0 && x <= YARD.x1;
    for (let i = 0; i < (yard ? 9 : 4); i++) { const bx = px + hsh(x * 13 + i, 5) * TEX, h = 4 + hsh(x + i * 7, 9) * (yard ? 9 : 5), lean = (hsh(x * 3 + i, 2) - 0.5) * 6; c2.fillStyle = hsh(x + i, 4) < 0.5 ? '#4f8a3a' : '#6aa646'; c2.beginPath(); c2.moveTo(bx - 1.6, py + TEX); c2.lineTo(bx + lean, py + TEX - h); c2.lineTo(bx + 1.6, py + TEX); c2.fill(); }
    if (yard && hsh(x, 77) < 0.3) { c2.fillStyle = ['#f4e36a', '#f0f0f0', '#e88aa0'][(hsh(x, 3) * 3) | 0]; c2.beginPath(); c2.arc(px + hsh(x, 8) * TEX, py + TEX - 7, 1.8, 0, 6.3); c2.fill(); }
  }
  function chunkAt(cx, cy) { const key = cy * 1000 + cx; let ch = chunks.get(key); if (!ch) { if (chunks.size > 48) { let far = null, fd = -1; for (const [k, c] of chunks) { const d = Math.abs(c.cx * CH - V.cam.x) + Math.abs(c.cy * CH - V.cam.y); if (d > fd) { fd = d; far = k; } } chunks.delete(far); } const cv = mk(CH * TEX, CH * TEX); ch = { cx, cy, cv, ctx: cv.getContext('2d'), dirty: true }; chunks.set(key, ch); } return ch; }

  // ---- light
  let lw = 0, lh = 0, lx0 = 0, ly0 = 0, lr = null, lg = null, lb = null, dist = null, lcan = null, lctx = null, limg = null, lightAt = -1, queue = new Int32Array(4096);
  const lights = [];
  function addLight(cx, cy, r, col) {
    const sx = Math.floor(cx) - lx0, sy = Math.floor(cy) - ly0; if (sx < -r || sy < -r || sx >= lw + r || sy >= lh + r) return;
    const { tile } = S; let qh = 0, qt = 0; const R = Math.ceil(r) + 1, bx0 = Math.max(0, sx - R), bx1 = Math.min(lw - 1, sx + R), by0 = Math.max(0, sy - R), by1 = Math.min(lh - 1, sy + R);
    for (let y = by0; y <= by1; y++) dist.fill(1e9, y * lw + bx0, y * lw + bx1 + 1);
    if (sx < 0 || sy < 0 || sx >= lw || sy >= lh) return;
    dist[sy * lw + sx] = 0; queue[qt++] = sy * lw + sx;
    while (qh < qt) {
      const i = queue[qh++], d = dist[i], ix = i % lw, iy = (i / lw) | 0;
      const wc = (iy + ly0) * W + ix + lx0; if (d > 0 && wc >= 0 && wc < N && (S.tile[wc] !== 0 || !S.seen[wc]) && iy + ly0 >= G) continue;       // rock takes light but does not pass it on
      for (let k = 0; k < 8; k++) {
        const nx = ix + (k === 0 || k === 4 || k === 5 ? 1 : k === 1 || k === 6 || k === 7 ? -1 : 0), ny = iy + (k === 2 || k === 4 || k === 6 ? 1 : k === 3 || k === 5 || k === 7 ? -1 : 0);
        if (nx < bx0 || nx > bx1 || ny < by0 || ny > by1) continue;
        const nw = (ny + ly0) * W + nx + lx0, solid = nw >= 0 && nw < N && (tile[nw] !== 0 || !S.seen[nw]) && ny + ly0 >= G;
        const nd = d + (k < 4 ? 1 : 1.414) * (solid ? 2.2 : 1), j = ny * lw + nx;
        if (nd < dist[j] && nd <= r) { dist[j] = nd; if (qt < queue.length) queue[qt++] = j; }
      }
    }
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const j = y * lw + x, d = dist[j]; if (d > r) continue; const f = Math.pow(1 - d / r, 1.35); lr[j] += col[0] * f; lg[j] += col[1] * f; lb[j] += col[2] * f; }
  }
  function computeLight(x0, y0, x1, y1, day) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w !== lw || h !== lh) { lw = w; lh = h; lr = new Float32Array(w * h); lg = new Float32Array(w * h); lb = new Float32Array(w * h); dist = new Float32Array(w * h); lcan = mk(w, h); lctx = lcan.getContext('2d'); limg = lctx.createImageData(w, h); if (queue.length < w * h * 4) queue = new Int32Array(w * h * 4); }
    lx0 = x0; ly0 = y0; const { tile, seen, back, struct, fluid, ftype, ore } = S, sun = day.light;
    for (let y = 0; y < h; y++) { const wy = y + y0, d = wy - G; for (let x = 0; x < w; x++) { const j = y * w + x, wx = x + x0, c = wy * W + wx; let r, g, b;
      if (wx < 0 || wx >= W || wy < 0 || wy >= H) { r = g = b = 0.3; }
      else if (wy < G) { r = sun[0]; g = sun[1]; b = sun[2]; }
      else { const a = Math.max(0.15, 0.28 - d / 232 * 0.14), hotk = d > Tn.heatFrom ? Math.min(1, (d - Tn.heatFrom) / 50) : 0, top = d === 0 ? 0.92 : d === 1 ? 0.5 : d === 2 ? 0.24 : d === 3 ? 0.1 : 0; r = a * 0.85 + sun[0] * top + hotk * 0.1; g = a * 0.92 + sun[1] * top + hotk * 0.02; b = a * 1.25 + sun[2] * top - hotk * 0.04; }
      lr[j] = r; lg[j] = g; lb[j] = b; } }
    lights.length = 0;
    // daylight down open shafts
    if (y0 <= G + 1) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) if (tile[G * W + x] === 0) lights.push([x, G, 9, [sun[0] * 0.8, sun[1] * 0.8, sun[2] * 0.8]]);
    const m = S.miner, lamp = K.lvl('lamp'), li = S.town.upg.lamp || 0, fl = 0.93 + Math.sin(V.time * 11) * 0.04 + Math.sin(V.time * 27) * 0.03;
    const mcol = li === 0 ? [1.0 * fl, 0.78 * fl, 0.48 * fl] : li === 1 ? [1.0, 0.86, 0.6] : [0.95, 0.98, 1.0];
    const my = prev.y + (m.y - prev.y) * alpha, mxx = prev.x + (m.x - prev.x) * alpha;
    if (my > G - 0.5) lights.push([mxx - 0.5, my - 0.95, lamp.light + 2, [mcol[0] * 1.25, mcol[1] * 1.25, mcol[2] * 1.25]]);
    const pad = 9;
    for (let wy = Math.max(G - 4, y0 - pad); wy <= Math.min(H - 1, y1 + pad); wy++) for (let wx = Math.max(0, x0 - pad); wx <= Math.min(W - 1, x1 + pad); wx++) {
      const c = wy * W + wx, bk = back[c];
      if (bk & F.LAMP) { const kind = lampOf(bk), def = D.byLamp[kind]; if (kind === 1) { const f = 0.9 + Math.sin(V.time * 12 + wx * 3) * 0.06 + Math.sin(V.time * 29 + wy) * 0.04; lights.push([wx, wy, def.light, [1.0 * f, 0.66 * f, 0.3 * f], 'warm']); } else if (kind === 2) lights.push([wx, wy, def.light, [1.0, 0.82, 0.5], 'warm']); else if (K.ratio(c) > 0.05) lights.push([wx, wy, def.light, [0.92, 0.97, 1.0], 'white']); }
      if (fluid[c] && ftype[c] === LAVA && lights.length < 90 && (tile[c - W] === 0 && !fluid[c - W] || hsh(wx, wy) < 0.25)) lights.push([wx, wy, 4, [1.0, 0.36, 0.1], 'red']);
      const st = struct[c];
      if (st === ST.ENGINE) { const o = S.objs.get(c); if (o && o.run) lights.push([wx, wy, 3, [1.0, 0.5, 0.15], 'red']); }
      else if (st === ST.COOLER && K.ratio(c) > 0.3) lights.push([wx, wy, 4, [0.4, 0.7, 1.0], 'blue']);
      else if (st === ST.CHARGE) lights.push([wx, wy, 2.5, [1.0, 0.7, 0.3]]);
      if (ore[c] && seen[c] && lights.length < 110) { const gl = D.goods[ore[c] - 1].glow; if (gl && (tile[c - 1] === 0 || tile[c + 1] === 0 || tile[c - W] === 0 || tile[c + W] === 0)) lights.push([wx, wy, 2.6, [gl[0] * 0.55, gl[1] * 0.55, gl[2] * 0.55], gl[0] > 0.9 ? (gl[1] > 0.6 ? 'gold' : 'red') : 'blue']); }
    }
    if (y0 < G + 2) surface.lights(V.town, lights);
    for (const L of lights) addLight(L[0], L[1], L[2], L[3]);
    const a = limg.data;
    for (let j = 0, i = 0; j < w * h; j++, i += 4) { a[i] = Math.min(255, lr[j] * 235); a[i + 1] = Math.min(255, lg[j] * 235); a[i + 2] = Math.min(255, lb[j] * 235); a[i + 3] = 255; }
    lctx.putImageData(limg, 0, 0);
  }

  // ---- effects
  const cap = () => ({ few: 110, normal: 280, many: 600 }[V.gfx.particles] || 280);
  function puff(x, y, n, o = {}) {
    const k = V.gfx.particles === 'few' ? 0.4 : V.gfx.particles === 'many' ? 1.4 : 1; n = Math.max(1, Math.round(n * k));
    for (let i = 0; i < n && V.parts.length < cap(); i++) { const a = o.dir != null ? o.dir + (Math.random() - 0.5) * (o.spread ?? 1.2) : Math.random() * 6.283, sp = (o.speed ?? 2) * (0.4 + Math.random() * 0.8);
      V.parts.push({ x: x + (Math.random() - 0.5) * (o.r ?? 0.3), y: y + (Math.random() - 0.5) * (o.r ?? 0.3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.g ?? 14, life: (o.life ?? 0.6) * (0.6 + Math.random() * 0.7), t: 0, size: (o.size ?? 0.07) * (0.6 + Math.random() * 0.8), col: o.col || '#888', kind: o.kind || 'chip', glow: !!o.glow }); }
  }
  const rockCol = id => { const r = D.rocks[id]; return r ? r.col[Math.random() < 0.5 ? 0 : 2] : '#888'; };
  V.float = (text, x, y, col = '#ffe08a') => { V.floats.push({ text, x, y, col, t: 0 }); if (V.floats.length > 12) V.floats.shift(); };
  V.events = evs => {
    for (const e of evs) {
      const cx = e.c >= 0 ? (e.c % W) + 0.5 : 0, cy = e.c >= 0 ? ((e.c / W) | 0) + 0.5 : 0;
      switch (e.type) {
        case 'chip': { const m = S.miner; puff((cx + m.x) / 2, (cy + m.y - 0.45) / 2, 3, { col: rockCol(e.rock), speed: 3, size: 0.06 }); if (e.ore) puff(cx, cy, 1, { col: D.goods[e.ore - 1].col[2], speed: 2.5, size: 0.05, glow: true, g: 6 }); break; }
        case 'dug': dirty(e.c); puff(cx, cy, 9, { col: rockCol(e.rock), speed: 3.2, r: 0.7 }); puff(cx, cy, 5, { col: 'rgba(190,175,150,0.5)', kind: 'dust', g: -0.6, speed: 0.8, life: 1.1, size: 0.22, r: 0.7 }); break;
        case 'cavein': { dirty(e.from); dirty(e.to); const tx = (e.to % W) + 0.5, ty = ((e.to / W) | 0) + 0.5; puff(tx, ty, 16, { col: rockCol(e.rock), speed: 3.5, r: 0.8 }); puff(tx, ty, 12, { col: 'rgba(170,155,135,0.55)', kind: 'dust', g: -0.4, speed: 1.6, life: 1.6, size: 0.3, r: 1 }); V.shake = Math.max(V.shake, 0.35); break; }
        case 'blast': for (const c of e.cells || []) { dirty(c); if (Math.random() < 0.5) puff((c % W) + 0.5, ((c / W) | 0) + 0.5, 4, { col: Math.random() < 0.5 ? '#ffb040' : '#ffe9a0', speed: 5, life: 0.5, size: 0.12, g: -2, glow: true }); } puff(cx, cy, 30, { col: '#ffb040', speed: 7, life: 0.7, size: 0.13, g: 4, glow: true }); puff(cx, cy, 16, { col: 'rgba(90,85,80,0.6)', kind: 'dust', g: -0.8, speed: 2.5, life: 2, size: 0.4, r: 1.5 }); V.shake = Math.max(V.shake, 0.7); V.flash = 0.5; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) dirty(e.c + dy * W + dx); break;
        case 'steam': dirty(e.c); puff(cx, cy, 10, { col: 'rgba(235,240,245,0.6)', kind: 'dust', g: -2.2, speed: 1.4, life: 1.5, size: 0.3 }); break;
        case 'shatter': puff(cx, cy + 0.3, 12, { col: '#dff4ff', speed: 4, size: 0.05, glow: true }); break;
        case 'wreck': puff(cx, cy, 10, { col: '#8f5f37', speed: 3.5 }); break;
        case 'deliver': V.float(`+${e.n}`, YARD.depot0 + 1.5, G - 2.2, '#bff0a0'); break;
        case 'placed': puff(cx, cy + 0.3, 5, { col: 'rgba(200,185,160,0.5)', kind: 'dust', g: -0.3, speed: 0.8, life: 0.7, size: 0.18 }); break;
        case 'removed': puff(cx, cy, 5, { col: '#8f5f37', speed: 2.5 }); break;
        case 'thud': puff(cx, cy + 0.5, 6, { col: 'rgba(190,175,150,0.5)', kind: 'dust', g: -0.2, speed: 1.2, life: 0.6, size: 0.18, dir: -1.57, spread: 3 }); V.shake = Math.max(V.shake, 0.12); break;
        case 'burn': puff(cx, cy, 6, { col: '#ff9a2e', speed: 2, g: -3, glow: true }); break;
        case 'bored': puff(cx, cy, 6, { col: 'rgba(170,160,150,0.5)', kind: 'dust', g: -0.3, speed: 1, life: 0.9, size: 0.22 }); break;
        case 'tube': puff(cx, cy - 0.4, 3, { col: '#e8fbff', speed: 6, dir: -1.57, spread: 0.2, g: 0, life: 0.3, size: 0.05, glow: true }); break;
        case 'knock': V.shake = Math.max(V.shake, 0.3); break;
        case 'settle': puff(cx, cy + 0.5, 3, { col: 'rgba(190,175,150,0.4)', kind: 'dust', g: 0.5, speed: 0.4, life: 0.8, size: 0.12 }); break;
        case 'built': { const pl = surface.plots[e.key]; if (pl) for (let i = 0; i < 5; i++) puff(pl.x0 + Math.random() * pl.w, G - 0.3, 6, { col: 'rgba(200,185,160,0.55)', kind: 'dust', g: -0.5, speed: 1.2, life: 1.6, size: 0.35 }); break; }
        default: break;
      }
    }
    if (S.seenNew.length) { if (S.seenNew.length >= 6000) for (const k of chunks.values()) k.dirty = true; else for (const c of S.seenNew) dirty(c); S.seenNew.length = 0; }
  };
  /** Called before each sim step: remember where things were, to draw between steps. */
  V.capture = () => { prev.x = S.miner.x; prev.y = S.miner.y; for (const o of S.objs.values()) if (o.y != null) prevObj.set(o, o.y); for (const k of S.carts) prevObj.set(k, k.x); };

  const lumpAt = (c2, g, x, y, size, i = 0) => { const im = Tx.lumps[g][i % 3]; c2.drawImage(im, x - size / 2, y - size / 2, size, size); };
  const look = () => { const li = S.town.upg.lamp || 0, pi = S.town.upg.pick || 0; return { cap: K.lvl('bag').cap, lampCol: li === 0 ? '#ffd27a' : li === 1 ? '#ffe9a0' : '#eaf6ff', pick: ['#939ba6', '#c9a04a', '#b8c0c8', '#9db0c0', '#bfefff'][pi] }; };

  // ---- one frame
  V.draw = (a, dt) => {
    alpha = a; V.time += dt; V.draws = 0;
    const res = reserve(), m = S.miner, mx = prev.x + (m.x - prev.x) * a, my = prev.y + (m.y - prev.y) * a, Z = V.cam.zoom;
    V.cy = res.top + (V.vh - res.top - res.bottom) * 0.5;
    if (!V.cam.free) { const k = 1 - Math.exp(-dt * 7); V.cam.x += (mx - V.cam.x) * k; V.cam.y += (my - 0.6 - V.cam.y) * k; }
    clampCam();
    let shx = 0, shy = 0; if (V.shake > 0.01 && V.shakeOn) { shx = (Math.random() - 0.5) * V.shake * 10; shy = (Math.random() - 0.5) * V.shake * 10; } V.shake *= Math.exp(-dt * 6);
    ctx.setTransform(V.k, 0, 0, V.k, shx * V.k, shy * V.k); ctx.imageSmoothingEnabled = true;
    const day = dayOf(S.time, Tn.dayLength);
    V.town = { time: S.time, dayLength: Tn.dayLength, tick: S.tick, built: S.town.built, job: S.town.job, ended: S.town.ended, open: k => K.projectOpen(k) };
    const env = { X, Y, S: Z, vw: V.vw, vh: V.vh, cam: V.cam, time: V.time, state: V.town, gfx: V.gfx };
    const gy = Y(G);
    if (gy > 0) surface.draw(ctx, env);
    const x0 = Math.max(0, Math.floor(V.cam.x - V.vw / 2 / Z) - 1), x1 = Math.min(W - 1, Math.ceil(V.cam.x + V.vw / 2 / Z) + 1), y0 = Math.max(0, Math.floor(V.cam.y - V.cy / Z) - 1), y1 = Math.min(H - 1, Math.ceil(V.cam.y + (V.vh - V.cy) / Z) + 1);
    if (gy < V.vh) { ctx.fillStyle = '#0c0d12'; ctx.fillRect(0, Math.max(0, gy), V.vw, V.vh - Math.max(0, gy)); }
    // rock chunks (a few re-bakes a frame at most)
    let baked = 0; ctx.imageSmoothingEnabled = Z < TEX;
    for (let cy = (Math.max(y0, G - 1) / CH) | 0; cy <= (y1 / CH) | 0; cy++) for (let cx = (x0 / CH) | 0; cx <= (x1 / CH) | 0; cx++) {
      const ch = chunkAt(cx, cy); if (ch.dirty && (baked < 3 || !ch.once)) { bake(ch); ch.once = true; baked++; }
      const px = Math.round(X(cx * CH) * V.k) / V.k, py = Math.round(Y(cy * CH) * V.k) / V.k, pw = Math.round(X(cx * CH + CH) * V.k) / V.k - px, ph = Math.round(Y(cy * CH + CH) * V.k) / V.k - py;
      ctx.drawImage(ch.cv, px, py, pw, ph); V.draws++;
    }
    ctx.imageSmoothingEnabled = true;
    const { tile, struct, sdir, back, fluid, ftype, gas, seen } = S, t = V.time;
    // tells on the rock: damp beside water, stained beside gas, glowing cracks beside lava; creaking roofs; the dig
    for (let y = Math.max(G, y0); y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = y * W + x; if (!tile[c] || !seen[c]) continue;
      let wet = 0, gs = 0, hot = 0; const px = X(x), py = Y(y);
      for (let s = 0; s < 4; s++) { const n = s === 0 ? c - W : s === 1 ? c + 1 : s === 2 ? c + W : c - 1; if (n < 0 || n >= N || tile[n]) continue; if (fluid[n]) { if (ftype[n] === WATER) { wet = 1; ctx.drawImage(STAIN.wet[s], px, py, Z, Z); } else { hot = 1; ctx.globalAlpha = 0.75 + Math.sin(t * 2 + x + y) * 0.2; ctx.drawImage(STAIN.hot[s], px, py, Z, Z); ctx.globalAlpha = 1; } } if (gas[n] >= 2) { gs = 1; ctx.drawImage(STAIN.gas[s], px, py, Z, Z); } }
      if (!(wet || gs || hot)) continue;
      if (wet) { ctx.fillStyle = 'rgba(150,210,255,0.5)'; for (let i = 0; i < 3; i++) { const dx = hsh(x * 3 + i, y) * Z, ph = (t * 0.5 + hsh(x, y * 7 + i)) % 1; ctx.fillRect(px + dx, py + ph * Z, Math.max(1, Z * 0.03), Z * 0.12); } if (V.gfx.particles !== 'few' && Math.random() < 0.01) puff(x + Math.random(), y + 1, 1, { col: '#9fd4ff', speed: 0.2, g: 12, life: 0.7, size: 0.04, dir: 1.57 }); }
      if (gs) { if (Math.random() < 0.02) puff(x + 0.5, y + 0.5, 1, { col: 'rgba(200,220,80,0.45)', kind: 'dust', g: -1, speed: 0.4, life: 1.2, size: 0.14, r: 1 }); }
    }
    for (const [r, left] of S.creaks) { const x = r % W, y = (r / W) | 0; if (x < x0 || x > x1 || y < y0 || y > y1) continue; const px = X(x) + Math.sin(t * 40 + x) * Z * 0.02, py = Y(y); ctx.strokeStyle = 'rgba(15,10,6,0.85)'; ctx.lineWidth = Math.max(1.5, Z * 0.05); ctx.beginPath(); ctx.moveTo(px + Z * 0.15, py + Z); ctx.lineTo(px + Z * 0.35, py + Z * 0.55); ctx.lineTo(px + Z * 0.55, py + Z * 0.7); ctx.lineTo(px + Z * 0.7, py + Z * 0.2); ctx.moveTo(px + Z * 0.55, py + Z * 0.7); ctx.lineTo(px + Z * 0.85, py + Z); ctx.stroke(); ctx.fillStyle = `rgba(255,200,60,${0.12 + 0.12 * Math.sin(t * 9)})`; ctx.fillRect(px, py, Z, Z); if (Math.random() < 0.25) puff(x + Math.random(), y + 1.05, 1, { col: 'rgba(190,170,140,0.6)', kind: 'dust', g: 3, speed: 0.3, life: 0.8, size: 0.09, dir: 1.57 }); void left; }
    if (m.dig) { const x = m.dig.c % W, y = (m.dig.c / W) | 0, px = X(x), py = Y(y), p = m.dig.p; ctx.strokeStyle = 'rgba(10,8,6,0.8)'; ctx.lineWidth = Math.max(1.2, Z * 0.04); ctx.beginPath(); const R = rng(m.dig.c); for (let i = 0; i < 2 + p * 5; i++) { let ax = px + Z * 0.5, ay = py + Z * 0.5, an = R() * 6.283; ctx.moveTo(ax, ay); for (let s = 0; s < 3; s++) { an += (R() - 0.5) * 1.2; ax += Math.cos(an) * Z * 0.16 * (0.5 + p); ay += Math.sin(an) * Z * 0.16 * (0.5 + p); ctx.lineTo(ax, ay); } } ctx.stroke(); ctx.fillStyle = `rgba(255,255,255,${0.05 + p * 0.1})`; ctx.fillRect(px, py, Z, Z); }
    // fluids and gas
    for (let y = Math.max(G, y0); y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = y * W + x; if (tile[c] || !seen[c]) continue; const px = X(x), py = Y(y);
      if (fluid[c]) { const lvl = fluid[c] / 8, above = c - W >= 0 && fluid[c - W] > 0 && !tile[c - W], full = above || lvl >= 1, hgt = full ? Z : lvl * Z, top = py + Z - hgt;
        if (ftype[c] === WATER) { ctx.fillStyle = 'rgba(44,120,196,0.56)'; ctx.fillRect(px, top, Z + 0.5, hgt + 0.5); if (!above) { const wv = V.gfx.water ? Math.sin(t * 2.6 + x * 1.3) * Z * 0.03 : 0; ctx.fillStyle = 'rgba(190,232,255,0.75)'; ctx.fillRect(px, top + wv, Z + 0.5, Math.max(1.5, Z * 0.045)); } }
        else { let dp = 0; while (dp < 4 && c - W * (dp + 1) >= 0 && fluid[c - W * (dp + 1)] && !tile[c - W * (dp + 1)]) dp++;
          const shade = d => (d <= 0 ? '#ffd76a' : d < 0.35 ? '#ff9a26' : d < 1.2 ? '#ee6a14' : d < 2.4 ? '#cf4410' : '#a82f0c');
          const gr = ctx.createLinearGradient(0, top, 0, top + hgt); gr.addColorStop(0, shade(dp)); gr.addColorStop(dp ? 0.5 : 0.3, shade(dp + 0.4)); gr.addColorStop(1, shade(dp + 1)); ctx.fillStyle = gr; ctx.fillRect(px, top, Z + 0.5, hgt + 0.5);
          if (!dp) { ctx.fillStyle = 'rgba(255,244,190,0.85)'; ctx.fillRect(px, top + (V.gfx.water ? Math.sin(t * 1.3 + x * 0.9) * Z * 0.02 : 0), Z + 0.5, Math.max(1.5, Z * 0.05)); } if (V.gfx.water) { ctx.fillStyle = 'rgba(255,240,170,0.7)'; const bx = hsh(x, y) * Z, ph = (t * 0.4 + hsh(x * 5, y)) % 1; ctx.beginPath(); ctx.arc(px + bx, top + hgt * (1 - ph) * 0.9 + Z * 0.05, Z * 0.05 * (0.5 + ph), 0, 6.3); ctx.fill(); } }
      }
      if (gas[c]) { ctx.fillStyle = `rgba(180,205,60,${0.07 + gas[c] / 8 * 0.3 + Math.sin(t * 1.7 + x * 0.9 + y) * 0.03})`; ctx.fillRect(px, py, Z + 0.5, Z + 0.5); }
    }
    // the wall layer, then machines
    const cell = (x, y, fn) => { ctx.save(); ctx.translate(X(x), Y(y)); ctx.scale(Z, Z); fn(); ctx.restore(); V.draws++; };
    const hoists = [], warn = [];
    const pipeAt = n => n >= 0 && n < N && ((back[n] & F.PIPE) || struct[n] === ST.PUMP), wireAt = n => n >= 0 && n < N && ((back[n] & F.WIRE) || D.powered.has(struct[n]) || D.makers.has(struct[n]) || lampOf(back[n]) === 3);
    const electric = K.era() >= 3;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = y * W + x, bk = back[c]; if (!bk || !seen[c]) continue;
      if (bk & F.PROP) cell(x, y, () => SP.drawProp(ctx));
      if (bk & F.PIPE) cell(x, y, () => SP.drawPipe(ctx, { l: x > 0 && pipeAt(c - 1), r: x < W - 1 && pipeAt(c + 1), u: pipeAt(c - W) || y <= G, d: pipeAt(c + W) }));
      if (bk & F.WIRE) cell(x, y, () => SP.drawWire(ctx, { l: x > 0 && wireAt(c - 1), r: x < W - 1 && wireAt(c + 1), u: wireAt(c - W), d: wireAt(c + W) }, electric, K.ratio(c) > 0 ? t : 0));
      if (bk & F.LADDER) cell(x, y, () => SP.drawLadder(ctx));
      if (bk & F.LAMP) { const kind = lampOf(bk); cell(x, y, () => SP.drawLamp(ctx, kind, t + x, kind !== 3 || K.ratio(c) > 0.05)); }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = y * W + x, st = struct[c]; if (!st || st === ST.DEPOT || !seen[c]) continue;
      const o = S.objs.get(c), def = D.byId[st], ratio = def.power ? K.ratio(c) : 1, dir = sdir[c] ? 1 : -1;
      cell(x, y, () => SP.drawStruct(ctx, st, o, { t, ratio, dir, speed: Tn.beltSpeed * K.lvl('belts').mult * ratio, top: struct[c - W] !== ST.BELTLIFT, spin: o && o.y != null ? o.y * 3 : 0, filterCol: st === ST.SORTER && o ? D.goods[o.filter].col[0] : null, lumpAt }));
      if ((def.power && ratio <= 0.02) || (o && o.status && /^(Out of|Nowhere|Needs|Stopped|The tip|The tile|Flooded|The pipe)/.test(o.status))) warn.push([x, y]);
      if (st === ST.ENGINE && o && o.run && Math.random() < 0.3) puff(x + 0.2, y, 1, { col: 'rgba(120,115,110,0.5)', kind: 'dust', g: -1.6, speed: 0.5, life: 1.4, size: 0.22, r: 0.1 });
      if (st === ST.COOLER && ratio > 0.3 && Math.random() < 0.15) puff(x + 0.5, y + 0.5, 1, { col: 'rgba(200,240,255,0.6)', kind: 'dust', g: 0.4, speed: 1.2, life: 1, size: 0.08 });
    }
    // ropes, buckets and cages: for every hoist whose shaft crosses the view
    for (const [c, o] of S.objs) { const def = D.byId[struct[c]]; if (!def || !def.hoist) continue; const hx = c % W, hy = (c / W) | 0; if (hx >= x0 && hx <= x1 && hy <= y1 && (o.bottom ?? hy) >= y0 && seen[c]) hoists.push([c, o, def]); }
    for (const [c, o, def] of hoists) { const hx = c % W, hy = (c / W) | 0, py0 = prevObj.get(o) ?? o.y, by = py0 + (o.y - py0) * a; ctx.strokeStyle = def.id === ST.WINCH ? SP.PAL.rope : '#2a2d33'; ctx.lineWidth = Math.max(1, Z * 0.035); ctx.beginPath(); ctx.moveTo(X(hx + 0.5), Y(hy + 0.45)); ctx.lineTo(X(hx + 0.5), Y(by + 0.03)); ctx.stroke(); if (o.bottom !== hy) cell(hx, by, () => SP.drawBucket(ctx, def.id, o.load, Math.round(def.hoist.cap * K.lvl('bucket').mult), lumpAt, o.rider)); }
    for (const k of S.carts) { const px0 = prevObj.get(k) ?? k.x, kx = px0 + (k.x - px0) * a; if (kx < x0 - 1 || kx > x1 + 1 || k.y < y0 || k.y > y1) continue; ctx.save(); ctx.translate(X(kx), Y(k.y + 0.9)); ctx.scale(Z, Z); SP.drawCart(ctx, k.load, Math.round(D.struct.cart.cap * K.lvl('carts').mult), kx * 5, lumpAt); ctx.restore(); if (/Needs|blocked/.test(k.status || '')) warn.push([Math.floor(kx), k.y]); }
    // lumps
    const fallV = Tn.fallSpeed / 30 * a, ls = Z * 0.44;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const l = S.cells.get(y * W + x); if (!l) continue; if (!seen[y * W + x]) continue; let ri = 0; const c = y * W + x, st = struct[c];
      for (const it of l) { if (it.dead) continue; let ix, iy;
        if (it.mode === REST) { const s = SLOT[ri % 8], lift = Math.floor(ri / 8) * 0.5; ix = x + s[0]; iy = y + 0.86 - s[1] * 0.19 - lift - (st === ST.RAIL || st === ST.TIP ? 0.1 : 0); ri++; }
        else if (it.mode === FALL) { ix = x + 0.3 + ((it.id * 37) % 40) / 100; iy = y + Math.min(1, it.t + fallV) - 0.15; }
        else { const mv = K.moverAt(c); if (!mv) continue; const tt = Math.min(1, it.t + mv.speed / 30 * a); if (mv.dy === 0) { ix = x + (mv.dx > 0 ? tt : 1 - tt); iy = y + (st === ST.BELTLIFT ? 0.2 : 0.62); } else if (mv.dy > 0) { ix = x + (mv.dx > 0 ? 0.1 + tt * 0.9 : 0.9 - tt * 0.9); iy = y + 0.05 + tt * 0.9 - 0.12; } else { ix = x + 0.5; iy = y + 1 - tt; } }
        lumpAt(ctx, it.g, X(ix), Y(iy), ls, it.id); }
      V.draws++;
    }
    // the miner
    ctx.save(); ctx.translate(X(mx), Y(my)); ctx.scale(Z * (m.face || 1), Z); SP.drawMiner(ctx, m, look()); ctx.restore();
    // dust in the lamplight: the air of a mine is never quite still
    if (my > G + 1 && V.gfx.particles !== 'few' && Math.random() < 0.35) { const dx = mx + (Math.random() - 0.5) * 6, dy = my - 0.5 + (Math.random() - 0.5) * 3.4, dc = Math.floor(dy) * W + Math.floor(dx); if (dc >= 0 && dc < N && !tile[dc] && seen[dc]) puff(dx, dy, 1, { col: 'rgba(255,226,170,0.55)', kind: 'dust', g: -0.04, speed: 0.18, life: 3.2, size: 0.028, r: 0, glow: true }); }
    if (m.hot && Math.random() < 0.3) puff(mx, my - 0.9, 1, { col: 'rgba(255,255,255,0.5)', kind: 'dust', g: -1.5, speed: 0.4, life: 0.8, size: 0.08 });
    // chimney smoke on the surface
    if (gy > -Z * 8 && V.gfx.life && V.gfx.particles !== 'few') for (const [sx, sy, s] of surface.smokers(V.town)) { if (sx < x0 - 2 || sx > x1 + 2) continue; if (Math.random() < 0.18 * s) puff(sx, sy, 1, { col: `rgba(${day.night > 0.5 ? '70,74,90' : '150,150,150'},0.42)`, kind: 'dust', g: -1.4, speed: 0.35, life: 3.2, size: 0.3 * s, r: 0.1, dir: -1.3, spread: 0.6 }); }
    // particles under the light
    drawParts(dt, false);
    // the light map: multiplied over everything from the grass down
    if (y1 >= G - 1) {
      if (V.time - lightAt > 0.045 || lx0 !== x0 - 1 || ly0 !== y0 - 1) { computeLight(x0 - 1, y0 - 1, x1 + 1, y1 + 1, day); lightAt = V.time; }
      ctx.save(); ctx.beginPath(); ctx.rect(0, Math.max(0, gy - 1), V.vw, V.vh); ctx.clip(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = V.gfx.light === 'soft'; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(lcan, X(lx0), Y(ly0), lw * Z, lh * Z); ctx.restore(); ctx.imageSmoothingEnabled = true;
    }
    // glows on top
    if (V.gfx.glow) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const L of lights) { if (!L[4]) continue; const r = L[2] * Z * 0.55, cx = X(L[0] + 0.5), cy = Y(L[1] + 0.45); ctx.globalAlpha = L[4] === 'warm' ? 0.5 : 0.4; ctx.drawImage(GLOW[L[4]], cx - r, cy - r, r * 2, r * 2); }
      if (my > G - 0.5) { const li = S.town.upg.lamp || 0, r = Z * (1.5 + (li ? 0 : Math.sin(t * 9) * 0.06)); ctx.globalAlpha = li ? 0.5 : 0.44 + Math.sin(t * 11) * 0.07 + Math.sin(t * 23) * 0.05; ctx.drawImage((S.town.upg.lamp || 0) >= 2 ? GLOW.white : GLOW.warm, X(mx + 0.13 * m.face) - r, Y(my - 0.85) - r, r * 2, r * 2); }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    if (gy > 0) surface.glow(ctx, env);
    drawParts(0, true);
    if (V.flash > 0.01) { ctx.fillStyle = `rgba(255,236,190,${V.flash})`; ctx.fillRect(0, 0, V.vw, V.vh); V.flash *= Math.exp(-dt * 9); }
    // warnings over machines that have stopped
    if (warn.length && Math.sin(t * 5) > -0.3) for (const [x, y] of warn) { const px = X(x + 0.5), py = Y(y - 0.05), s = Math.max(9, Z * 0.26); ctx.fillStyle = '#ffb547'; ctx.beginPath(); ctx.moveTo(px, py - s); ctx.lineTo(px + s * 0.9, py + s * 0.55); ctx.lineTo(px - s * 0.9, py + s * 0.55); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#1d1200'; ctx.fillRect(px - s * 0.09, py - s * 0.5, s * 0.18, s * 0.6); ctx.fillRect(px - s * 0.09, py + s * 0.2, s * 0.18, s * 0.18); }
    // the build ghost and the chosen tile
    if (V.select >= 0) { const x = V.select % W, y = (V.select / W) | 0; ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2; ctx.strokeRect(X(x) + 1, Y(y) + 1, Z - 2, Z - 2); }
    if (V.ghost && V.ghost.c >= 0) {
      const gh = V.ghost, x = gh.c % W, y = (gh.c / W) | 0, def = D.struct[gh.key];
      ctx.fillStyle = gh.ok ? 'rgba(120,230,150,0.16)' : 'rgba(255,90,70,0.2)'; ctx.fillRect(X(x), Y(y), Z, Z); ctx.strokeStyle = gh.ok ? '#7de69a' : '#ff6a55'; ctx.lineWidth = 2; ctx.strokeRect(X(x) + 1, Y(y) + 1, Z - 2, Z - 2);
      if (def) { ctx.globalAlpha = gh.ok ? 0.8 : 0.45; cell(x, y, () => drawDef(ctx, def, gh.dir, t)); ctx.globalAlpha = 1; }
      if (def && def.hoist && gh.ok) { let n = 0; while (n < def.hoist.len && y + 1 + n < H && tile[(y + 1 + n) * W + x] === 0) n++; ctx.strokeStyle = 'rgba(125,230,154,0.7)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(x + 0.5), Y(y + 1)); ctx.lineTo(X(x + 0.5), Y(y + 1 + n)); ctx.stroke(); ctx.setLineDash([]); }
      if (def && def.reach) { ctx.strokeStyle = 'rgba(125,230,154,0.5)'; ctx.setLineDash([5, 5]); ctx.strokeRect(X(x - def.reach), Y(y - def.reach), (def.reach * 2 + 1) * Z, (def.reach * 2 + 1) * Z); ctx.setLineDash([]); }
    }
    // words that float up from where something happened
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 ${Math.max(13, Math.min(20, Z * 0.42))}px Barlow, system-ui, sans-serif`;
    for (let i = V.floats.length - 1; i >= 0; i--) { const f = V.floats[i]; f.t += dt; if (f.t > 1.4) { V.floats.splice(i, 1); continue; } const px = X(f.x), py = Y(f.y - f.t * 0.9); ctx.globalAlpha = Math.min(1, (1.4 - f.t) * 2); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,10,14,0.8)'; ctx.strokeText(f.text, px, py); ctx.fillStyle = f.col; ctx.fillText(f.text, px, py); }
    ctx.globalAlpha = 1;
  };
  function drawDef(c2, def, dir, t) {
    if (def.layer === 'wall') { if (def.flag === F.LADDER) SP.drawLadder(c2); else if (def.flag === F.PROP) SP.drawProp(c2); else if (def.flag === F.WIRE) SP.drawWire(c2, { l: 1, r: 1 }, K ? K.era() >= 3 : false, t); else SP.drawPipe(c2, { u: 1, d: 1 }); }
    else if (def.layer === 'lamp') SP.drawLamp(c2, def.lamp, t, true);
    else if (def.layer === 'cart') { c2.save(); c2.translate(0.5, 0.9); SP.drawCart(c2, [], 10, 0, lumpAt); c2.restore(); }
    else { SP.drawStruct(c2, def.id, null, { t, ratio: 1, dir, lumpAt, filterCol: '#2a2a30', speed: 1 }); if (def.hoist) { c2.save(); c2.translate(0, 0.9); c2.scale(0.9, 0.9); c2.restore(); } }
  }
  function drawParts(dt, glowPass) {
    const Z = V.cam.zoom; if (glowPass) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; }
    for (let i = V.parts.length - 1; i >= 0; i--) {
      const p = V.parts[i];
      if (!glowPass) { p.t += dt; if (p.t >= p.life) { V.parts.splice(i, 1); continue; } p.vy += p.g * dt; if (p.kind === 'dust') { p.vx *= Math.exp(-dt * 2); p.vy *= Math.exp(-dt * 1.2); } p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'chip') { const c = Math.floor(p.y) * W + Math.floor(p.x); if (c >= 0 && c < N && S.tile[c] && p.y > G) { p.vy *= -0.3; p.vx *= 0.6; p.y -= 0.03; } } }
      if (glowPass !== p.glow) continue;
      const k = 1 - p.t / p.life, px = X(p.x), py = Y(p.y); if (px < -20 || py < -20 || px > V.vw + 20 || py > V.vh + 20) continue;
      ctx.globalAlpha = p.kind === 'dust' ? k * 0.9 : Math.min(1, k * 2); ctx.fillStyle = p.col;
      if (p.kind === 'dust') { const r = p.size * Z * (1.4 - k * 0.6); ctx.beginPath(); ctx.arc(px, py, r, 0, 6.3); ctx.fill(); } else { const s = p.size * Z; ctx.fillRect(px - s / 2, py - s / 2, s, s); }
    }
    ctx.globalAlpha = 1; if (glowPass) ctx.restore();
  }

  /** A small picture of a structure, for the build tray and the inspector. */
  V.icon = (key, size = 56) => { const def = D.struct[key], cv = document.createElement('canvas'); cv.width = cv.height = size * 2; const c2 = cv.getContext('2d'); c2.scale(size * 2, size * 2); c2.translate(0.06, 0.06); c2.scale(0.88, 0.88); drawDef(c2, def, 1, 0.3); return cv; };
  V.goodIcon = (key, size = 28) => { const g = D.good[key]; const cv = document.createElement('canvas'); cv.width = cv.height = size * 2; cv.getContext('2d').drawImage(Tx.lumps[g.id][0], 0, 0, size * 2, size * 2); return cv; };
  /** The whole mine on one small picture (the map window): what has been seen, by rock, ore, water and what is built. */
  V.mapImage = () => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c2 = cv.getContext('2d'), img = c2.createImageData(W, H), a = img.data, { tile, ore, seen, struct, back, fluid, ftype, gas, rock0 } = S;
    for (let c = 0, i = 0; c < N; c++, i += 4) { let col;
      if (c < G * W) col = [118, 170, 214]; else if (!seen[c]) col = [20, 22, 28];
      else if (struct[c] || (back[c] & (F.LADDER | F.WIRE | F.PIPE))) col = [240, 196, 90];
      else if (fluid[c]) col = ftype[c] === WATER ? [60, 140, 220] : [255, 110, 30];
      else if (gas[c] >= 2) col = [170, 200, 60];
      else if (!tile[c]) col = mix(rgb(D.rocks[rock0[c] || 1].col[1]), [8, 9, 14], 0.6);
      else if (ore[c]) col = rgb(D.goods[ore[c] - 1].col[ore[c] - 1 === D.good.coal.id ? 2 : 0]);
      else col = rgb(D.rocks[tile[c]].col[0]);
      a[i] = col[0]; a[i + 1] = col[1]; a[i + 2] = col[2]; a[i + 3] = 255; }
    c2.putImageData(img, 0, 0); return cv;
  };
  V.depthM = () => depthM(Math.floor(S.miner.y - 0.45));
  V.resize();
  return V;
}
